# Database Section — CLAUDE.md

Section root: `src/main/java/com/rutik/systemdesign/database/`
Global conventions (formatting, templates, Q&A rules): see root `CLAUDE.md`.

---

## Module List — 40 Modules (7 Phases)

### Phase 1 — Foundations

| Module | Level | Q&As | Key Concepts |
|--------|-------|------|--------------|
| `database_fundamentals/` | Intermediate | 18 | ACID, BASE, CAP, PACELC, isolation levels, MVCC |
| `storage_engines_internals/` | Expert | 20 | B+tree, LSM-tree, WAL, buffer pool, row vs columnar |
| `indexing_deep_dive/` | Advanced | 19 | B+tree, GIN, BRIN, covering, partial, composite, index bloat |
| `concurrency_control_and_locking/` | Advanced | 18 | MVCC, deadlocks, gap locks, SELECT FOR UPDATE, advisory locks |
| `logging_recovery_and_checkpointing/` | Expert | 20 | UNDO/REDO, STEAL/NO-FORCE, the two WAL rules, LSNs, ARIES analysis/redo/undo and CLRs, checkpoints, group commit, torn pages, fsync failure (CMU 15-445 #21-22) |

### Phase 2 — Relational Databases

| Module | Level | Q&As | Key Concepts |
|--------|-------|------|--------------|
| `postgresql_internals/` | Expert | 18 | VACUUM, autovacuum, EXPLAIN, TOAST, replication slots, partitioning; sub-file: `planner_and_parallel_execution` (18 Q&As) |
| `mysql_innodb_internals/` | Advanced | 16 | Clustered index, redo/undo log, binary log, online DDL, GTID |
| `query_execution_and_join_algorithms/` | Expert | 21 | Volcano vs vectorized vs compiled execution, nested-loop/sort-merge/Grace hash joins, external sort, hash vs sort aggregation, memory grants and spills, morsel-driven parallelism, adaptive joins (CMU 15-445 #11-14) |
| `sql_query_optimization/` | Advanced | 16 | Join algorithms, CBO statistics, keyset pagination, N+1, window functions |
| `schema_design_and_normalization/` | Intermediate | 16 | Normal forms, temporal data, audit trails, multi-tenancy, JSONB — sub-file: `surrogate_vs_natural_keys` (17 Q&As) |
| `temporal_and_bitemporal_data/` | Advanced | 18 | Valid vs transaction time, half-open periods, SQL:2011 period tables, `WITHOUT OVERLAPS` and temporal FKs (PostgreSQL 18), `FOR PORTION OF`, SQL Server/MariaDB system versioning |
| `database_migrations_zero_downtime/` | Intermediate | 19 | Flyway, Liquibase, expand-contract, gh-ost, ADD INDEX CONCURRENTLY |

### Phase 3 — NoSQL Databases

| Module | Level | Q&As | Key Concepts |
|--------|-------|------|--------------|
| `document_databases/` | Advanced | 20 | MongoDB WiredTiger, embedding vs referencing, aggregation, sharding, change streams — the CATEGORY; MongoDB product internals belong in `mongodb_internals/` |
| `mongodb_internals/` | Expert | 19 | WiredTiger cache, MVCC and history store, tickets, journal and checkpoints, oplog, elections and rollback, write/read concern, transactions, balancer and chunk migration, resharding, plan cache, change streams; MongoDB 9.0 |
| `key_value_stores/` | Expert | 20 | Redis data structures, persistence (RDB/AOF), Cluster, Streams, Redlock — the CATEGORY; Redis product internals belong in `redis_internals/`, DynamoDB product internals in `dynamodb_deep_dive/` |
| `redis_internals/` | Expert | 28 | SDS/listpack/quicklist/intset/dict/skiplist encodings, `ae` loop + `io-threads`, the ten eviction policies (`allkeys-lrm`/`volatile-lrm` from 8.6) + approximated LRU/LFU, jemalloc fragmentation, RDB + multi-part AOF, fork/CoW + THP, `PSYNC`/backlog/`replid2`, live resharding + `ASK`, locks and fencing, Functions vs `EVALSHA`, vector sets (`VADD`/`VSIM`, HNSW + filtered ANN), Redis 8 vs Valkey 9 |
| `dynamodb_deep_dive/` | Expert | 21 | Request path, partition replication groups, RCU/WCU arithmetic, per-partition ceilings, burst/adaptive capacity, single-table design, GSI vs LSI, conditional writes and transactions, Streams, TTL, Global Tables (MREC/MRSC), cost model — pinned to AWS docs and us-east-1 prices read 2026-11-25 |
| `wide_column_databases/` | Advanced | 22 | Cassandra ring, partition key, compaction (STCS/LCS/TWCS/UCS), consistency levels, tombstones, SAI vs legacy 2i, `VECTOR` + ANN, trie memtables/BTI, Accord `[6.0-alpha]`, HBase/Bigtable lineage, ScyllaDB shard-per-core |
| `search_engines/` | Advanced | 16 | Inverted index, BM25, Elasticsearch ILM, aggregations, deep pagination |
| `elasticsearch_internals/` | Expert | 38 | Lucene segments and file extensions, refresh/flush/merge, translog durability, block-tree term index, inlined skip data, doc values vs stored vs `_source`, BM25 norms, per-shard IDF, PIT + `search_after`, routing factor and `_split`, seq-no/primary-term checkpoints, voting configuration, `doc_count_error_upper_bound`, logsdb/TSDS, frozen tier, `dense_vector` BBQ — the PRODUCT internals; the category lives in `search_engines/` |
| `graph_databases/` | Intermediate | 21 | Property graph, Neo4j index-free adjacency, Cypher 25, GQL (ISO/IEC 39075:2024), SQL/PGQ (Oracle AI Database 26ai; reverted from PostgreSQL 19 before release), fraud detection; sub-file: `graph_query_languages` (16 Q&As) |
| `time_series_databases/` | Intermediate | 21 | TimescaleDB, InfluxDB, ClickHouse, Prometheus, Gorilla compression |
| `analytical_databases_and_olap/` | Advanced | 18 | Columnar storage, vectorized execution, late materialization, MergeTree parts and the part-count cliff, sparse index granules, sort key vs index, ClickHouse/Druid/Pinot vs warehouses vs DuckDB, HTAP and zero-ETL |
| `data_warehouse_modeling/` | Advanced | 19 | Kimball four-step design, grain, fact table types, additivity, conformed dimensions, SCD types 0-7, Data Vault 2.0, medallion layers, dbt snapshots, data contracts (ODCS v3.2.0) |

### Phase 4 — Emerging Databases

| Module | Level | Q&As | Key Concepts |
|--------|-------|------|--------------|
| `vector_databases/` | Advanced | 18 | HNSW, IVF, PQ, pgvector, hybrid search, multi-tenancy, RAG integration; sub-file: `disk_ann_and_filtered_search` (16 Q&As) |
| `in_memory_databases/` | Intermediate | 16 | Redis vs Memcached, Volt Active Data, Ignite, eviction, durability modes |
| `embedded_and_edge_databases/` | Advanced | 20 | SQLite (WAL, single-writer, `busy_timeout`), DuckDB in-process OLAP, RocksDB/LMDB as libraries, litestream/LiteFS replication, local-first sync and CRDT reconciliation, edge read replicas |
| `lakehouse_and_table_formats/` | Expert | 16 | Metadata-pointer CAS commit, snapshot isolation, time travel and retention cost, column-ID schema evolution, hidden partitioning, CoW vs MoR, deletion vectors, small-file economics, Iceberg vs Delta vs Hudi, the catalog tier |

### Phase 5 — Distributed Database Concepts

| Module | Level | Q&As | Key Concepts |
|--------|-------|------|--------------|
| `replication_and_high_availability/` | Expert | 20 | Sync vs async, Patroni, split-brain, replication slots, multi-region |
| `sharding_and_partitioning/` | Expert | 17 | Consistent hashing, shard key selection, Vitess, hotspot, resharding |
| `distributed_transactions/` | Expert | 20 | 2PC, Saga, outbox pattern, idempotency, XA, distributed locks, Percolator/Spanner/CockroachDB Parallel Commits/Calvin |
| `consistency_models_and_consensus/` | Expert | 19 | Linearizability, Raft, Paxos, CRDTs, vector clocks, fencing tokens |
| `newsql_and_distributed_sql/` | Expert | 16 | Spanner TrueTime, CockroachDB Raft, TiDB, YugabyteDB, global ACID |
| `database_caching_patterns/` | Advanced | 19 | Cache-aside, write-through, write-behind, stampede, hot key, invalidation |

### Phase 6 — Production Operations

| Module | Level | Q&As | Key Concepts |
|--------|-------|------|--------------|
| `connection_pool_management/` | Advanced | 19 | HikariCP internals, pool sizing, PgBouncer, ProxySQL, K8s connection storm |
| `database_performance_tuning/` | Expert | 16 | shared_buffers, work_mem, checkpoint tuning, lock monitoring, slow queries; sub-file: `wait_events_and_benchmarking` (17 Q&As) |
| `backup_recovery_and_disaster_recovery/` | Intermediate | 18 | PITR, WAL-G, pg_basebackup, RPO/RTO, restore drills |
| `database_security_and_compliance/` | Intermediate | 18 | RLS, scram-sha-256, pgAudit, Vault, GDPR and DPDP erasure, TDE |

### Phase 7 — Architecture & Selection

| Module | Level | Q&As | Key Concepts |
|--------|-------|------|--------------|
| `database_selection_framework/` | Expert | 20 | Selection matrix, benchmark traps, TCO, migration risk, vertical vs horizontal |
| `polyglot_persistence_patterns/` | Advanced | 16 | CQRS, CDC (Debezium), dual-write, event sourcing, data mesh |

---

## Learning Paths (Full + Senior + Principal)

`README.md` documents the **Full Path** (all 40 modules and 45 module files, the 7-phase order in
"## Learning Path — 7 Phases" / "## Phase Diagram (ASCII)") plus two curated tiers. The tiers
nest. **Senior** (28 modules, 32 files) is the craft: build it, debug
it at 3am, say why it broke. **Principal** (35 modules, 40 files) is every Senior file plus the
judgment material: which engine at what cost, what failure modes, what migration, what you tell
a team *not* to do. So every file tagged `senior` in the block also carries `principal`.
Principal adds `temporal_and_bitemporal_data`, `data_warehouse_modeling`,
`lakehouse_and_table_formats`, `newsql_and_distributed_sql`, `database_security_and_compliance`,
`database_selection_framework`, `polyglot_persistence_patterns` and
`graph_databases/graph_query_languages.md`. Full alone adds `mysql_innodb_internals`,
`mongodb_internals`, `search_engines`, `in_memory_databases` and `database_caching_patterns`.
Membership is declared ONCE per section, the `<!-- study-paths -->` block in this section's `README.md`, naming every module, every file it owns, and the tiers each file
each tier takes; listing a tier joins it, omitting the tier opts out, and the module page
(`<module>.md`) must always be listed. Order is never declared — it comes from `STUDY_ORDER.database` in
`game/app.js`, so a tier is an ordered subset by construction. **There is no path array
in `app.js` to edit**: `extract.py` walks the markers and emits the gitignored
`questions/paths.json`, which the game fetches at boot. The tier tables in `README.md`
sit between `<!-- study-path-table <tier> -->` markers and are **generated** —
regenerate with `python3 game/extract.py --write-paths`; a hand-edited or stale block
fails `extract.py --strict` and the Pages deploy. Case studies are tiered the same way
in the same `README.md` block (9 senior / 14 principal of the 14, nested the same way),
driving the Level filter on the game's Case Studies tab. The Case Studies track ORDER comes
from the link order of the "Full Learning Path" in `case_studies/case_studies.md`, which runs
in dependency order. Link only to earlier rows there: a link to a later case study pulls it up. The README also carries a Knowledge-Question Map
and a 6-week Study Plan over the Senior Path (prose; no path impact).

---

## Case Studies — 14 Total

`case_studies/` directory. Learning-path index: `case_studies/case_studies.md` (mandatory; update with every new case study).

| Case Study | Key Databases | Level |
|------------|---------------|-------|
| `design_banking_ledger/` | PostgreSQL, Redis | Expert |
| `design_ecommerce_catalog/` | PostgreSQL, Elasticsearch, Redis | Advanced |
| `design_social_media_feed_storage/` | Cassandra, Redis, PostgreSQL | Advanced |
| `design_realtime_analytics_platform/` | ClickHouse, Kafka, Redis | Expert |
| `design_multitenant_saas_database/` | PostgreSQL (RLS), PgBouncer | Advanced |
| `design_monolith_to_polyglot_migration/` | Debezium, dual-write, CDC | Expert |
| `design_global_multiregion_oltp/` | CockroachDB, Spanner | Expert |
| `design_vector_search_platform/` | pgvector, Qdrant, Elasticsearch | Expert |
| `design_chat_message_store/` | Cassandra, PostgreSQL, Redis | Advanced |
| `design_job_queue_on_postgres/` | PostgreSQL (`SKIP LOCKED`) | Advanced |
| `design_10tb_table_migration/` | PostgreSQL, gh-ost, pg_repack | Expert |
| `design_metrics_platform/` | Grafana Mimir (Prometheus TSDB blocks), S3, Memcached | Expert |
| `design_data_warehouse_and_semantic_layer/` | Snowflake, Apache Iceberg, dbt, MetricFlow, Debezium | Expert |
| `design_dynamodb_single_table_order_service/` | DynamoDB | Advanced |

**Ownership notes for the 2026-11-25 pages.** Product vs category follows the Redis and
Elasticsearch precedent: `mongodb_internals/` owns MongoDB engine internals and
`document_databases/` stays the category; `dynamodb_deep_dive/` owns DynamoDB internals and
`key_value_stores/` stays the category. Both product pages match `DEEP_NAME_RE` and are listed in
`PRODUCT_DEEP_DIVES` in `game/build_tech.py`. `logging_recovery_and_checkpointing/` owns WAL
rules, ARIES restart and checkpoints; `storage_engines_internals/` keeps its WAL overview and links
there, and `backup_recovery_and_disaster_recovery/` keeps PITR and DR.
`query_execution_and_join_algorithms/` owns the executor (CMU #11-14) and stops where the planner
starts; plan reading stays in `sql_query_optimization/` and
`postgresql_internals/planner_and_parallel_execution.md`. `data_warehouse_modeling/` owns
dimensional modeling, SCDs and Data Vault; engines stay in `analytical_databases_and_olap/` and
table formats in `lakehouse_and_table_formats/`. `temporal_and_bitemporal_data/` owns valid and
transaction time; warehouse SCD history stays in `data_warehouse_modeling/`. The case studies apply
those modules and do not re-teach them: `design_metrics_platform/` is the storage-engine half only
(the system half is `../hld/case_studies/design_metrics_monitoring.md`).

---

## Cross-Reference Map

| Topic | Primary Module | See Also |
|-------|---------------|----------|
| ACID transactions | `database_fundamentals/` | `distributed_transactions/` |
| B+tree internals | `storage_engines_internals/` | `indexing_deep_dive/`, `postgresql_internals/` |
| WAL, ARIES, checkpoints | `logging_recovery_and_checkpointing/` | `storage_engines_internals/`, `postgresql_internals/`, `mysql_innodb_internals/`, `backup_recovery_and_disaster_recovery/`, `../cs_fundamentals/file_systems_and_persistent_storage/` |
| Join algorithms, executor | `query_execution_and_join_algorithms/` | `sql_query_optimization/`, `postgresql_internals/planner_and_parallel_execution.md`, `analytical_databases_and_olap/` |
| DynamoDB | `dynamodb_deep_dive/` | `key_value_stores/`, `case_studies/design_dynamodb_single_table_order_service/` |
| MongoDB internals | `mongodb_internals/` | `document_databases/`, `replication_and_high_availability/`, `sharding_and_partitioning/` |
| Dimensional modeling, SCDs | `data_warehouse_modeling/` | `analytical_databases_and_olap/`, `lakehouse_and_table_formats/`, `case_studies/design_data_warehouse_and_semantic_layer/` |
| Valid / transaction time | `temporal_and_bitemporal_data/` | `data_warehouse_modeling/`, `../hld/event_sourcing_cqrs/` |
| TSDB storage layer | `time_series_databases/` | `case_studies/design_metrics_platform/`, `../hld/case_studies/design_metrics_monitoring.md` |
| Raft consensus | `consistency_models_and_consensus/` | `newsql_and_distributed_sql/`, `replication_and_high_availability/` |
| Outbox pattern | `distributed_transactions/` | `polyglot_persistence_patterns/` |
| Connection pool | `connection_pool_management/` | `../backend/connection_pooling_deep_dive/` |
| Sharding | `sharding_and_partitioning/` | `../hld/database_sharding/` |
| CAP theorem | `database_fundamentals/` | `../hld/cap_theorem/`, `consistency_models_and_consensus/` |
| Cache patterns | `database_caching_patterns/` | `../backend/caching_strategies_deep_dive/`, `key_value_stores/`, `redis_internals/` |
| Redis internals | `redis_internals/` | `key_value_stores/`, `in_memory_databases/`, `database_caching_patterns/` |
| Vector search | `vector_databases/` | `../llm/embeddings_and_similarity_search/`, `../llm/faiss_deep_dive/` — the in-process library and the library-vs-service argument |
| N+1 query | `sql_query_optimization/` | `../spring/spring_data_jpa/`, `../backend/query_optimization/` |
| Schema migration | `database_migrations_zero_downtime/` | `../backend/database_migrations/` |
| Rust data access and storage | `connection_pool_management/`, `embedded_and_edge_databases/` | `../rust/databases_sqlx_and_diesel/` (the sqlx pool), `../rust/case_studies/design_a_zero_copy_storage_engine.md` (the Rust-specific parts of a redb-shaped store). Pool theory and storage-engine theory stay here |
| Ledger accounting model, hot accounts | `case_studies/design_banking_ledger/` | `../fintech/double_entry_ledger_design/` and its `hot_accounts_and_ledger_scaling.md` own the accounting model and its invariants. Isolation, locking and the Postgres schema stay here |

---

## Database Version Matrix

Checked against official release pages in December 2026.

| Database | Version |
|----------|---------|
| PostgreSQL | 19.0, GA 2026-11-19. JIT off by default, `REPACK (CONCURRENTLY)`, `pg_plan_advice`. SQL/PGQ was reverted from 19 on 7 Sept 2026 |
| MySQL | 9.7 LTS (2026), the last sequential version. Innovation releases use `YY.M` calendar versions: 26.7, then 26.10. Oracle says future LTS lines will use CalVer too, but none has shipped |
| MongoDB | 9.0.8 (9.0.0 on 28 Sept 2026); 8.1/8.2/8.3 were Rapid Releases |
| Redis | 8.12 |
| Valkey | 9.2 |
| Cassandra | 5.0.9 latest patch (5.0 GA Sept 2024); 6.0-alpha2 (2026-08-07), Accord, not production-ready |
| ScyllaDB | 2026.3. Separate C++ shard-per-core codebase, Cassandra wire-compatible, not a Cassandra version |
| Neo4j | 2026.10 (calendar versioning since 2025.01); Cypher 25 is the shipped default from 2026.02 |
| Apache TinkerPop | 3.8.3 |
| GQL | ISO/IEC 39075:2024 (April 2024), the ISO standard graph query language |
| Elasticsearch | 9.5.7, Lucene 10.5.2. OpenSearch 3.10, forked at 7.10.2 |
| ClickHouse | 26.11 stable, 26.8 LTS |
| Apache Druid | 39.0.0 (Java 17 support dropped in 38.0.0) |
| Apache Pinot | 1.6.0 |
| Apache Doris | 4.1.5 |
| StarRocks | 4.1.8 |
| DuckDB | 2.0.1 (2.0 LTS) |
| Apache Arrow | 26.0.1 |
| Delta Lake | 4.4.1 |
| pgvector | 0.8.7 (2026-10-01) |
| Grafana Mimir | 3.0 |
| dbt Core | 1.12.8 |

---

## Adding a New Database Module

1. Create `<module_name>/<module_name>.md` — 14-section template
2. Concrete numbers everywhere (query times, memory, sizes)
3. At least 1 BROKEN→FIX block in §10 (Common Pitfalls) and §14 (Case Study)
4. Update `README.md` module table
5. Add the module dir to `STUDY_ORDER.database` in `game/app.js` at its phase position — a
   module missing from it falls to the 9999 sort (dead-last in Study) and fails `--strict`
6. Add the module and EVERY file it owns to the `<!-- study-paths -->` block in
   this section's `README.md`, tagging each file with the tiers it belongs to (`-` for
   Full path only; the module page must carry every tier the module is in). **Do NOT put
   a block in the module page — content files hold only content.** Then run
   `python3 game/extract.py --write-paths` to regenerate the README's tier tables.
   Put the module stanza under the `@id  Label` area header that fits its topic.
7. Update root `README.md` Database phase table

## Adding a New Database Case Study

1. Write the case study — 11-section principal template
2. Update `case_studies/case_studies.md` — add to correct phase, update dependency map, add interview prep row
3. If it belongs in a tier, add its `<dir>/<dir>.md` to that tier's line in the
   `case_studies` entry in this section's `README.md` `<!-- study-paths -->` block
4. Update `README.md` case study count

---

## Visual Intuition Diagrams

Section 5 (Architecture Diagrams) and any hard-to-picture concept should use an
**ASCII visual intuition diagram** that makes an abstract relationship visible
(constraint grid, before/after-with-delta, stacked flow, routing fan-out, bar
chart, or curve/sketch). Generate and validate them with the
`/visual-intuition-diagrams` skill. The full archetype catalog, conventions
(ASCII only, no tabs, no emojis, widest line <= 100 cols, caption every diagram),
and the `diagram_tools.py` validator live in root `CLAUDE.md` -> "Visual Intuition
Diagrams".

---

## HARD RULE — structure lives in `README.md`, content files hold only content

**The section `README.md` is the single source of truth for this section's file inventory
and study-tier membership.** Its `<!-- study-paths -->` block lists EVERY module, EVERY
file that module owns (the module page AND every deep-dive sub-file), and EVERY case
study, each tagged with the tiers it belongs to — `-` means Full path only. Reading that
one block tells you every file in the section and which paths it is on.

**A content file carries NO structural metadata.** A module page or a deep-dive sub-file
holds the content of its topic and nothing else — no `<!-- study-paths -->` block, no tier
declaration, no path membership. That metadata used to live in each module page; it was
moved here so there is one place to look and one place to change.

**Adding a file? Add its line to the section README's block in the same commit.** A file on
disk that is missing from the block — or listed there and absent from disk — FAILS
`python3 game/extract.py --strict` and takes the Pages deploy red. That check exists
because the old failure was silent: a new sub-file was invisible to the curated paths, or
silently dragged into every tier its parent was in, with a green build either way.

Order is never declared in the block: it comes from `STUDY_ORDER` in `game/app.js`. The
tier TABLES further down the README are GENERATED from the block by
`python3 game/extract.py --write-paths` — never hand-edit them.
