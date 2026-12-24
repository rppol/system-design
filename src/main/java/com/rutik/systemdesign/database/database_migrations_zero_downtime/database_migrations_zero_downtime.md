# Database Migrations — Zero Downtime

## 1. Concept Overview

Database migrations are changes to the database schema (adding columns, dropping tables, creating indexes, changing types) applied in a controlled, versioned manner. Zero-downtime migrations allow continuous application deployments without read or write outages. The core challenge: database and application code must be compatible during the deployment transition when both old and new code versions run simultaneously.

---

## 2. Intuition

A production database migration is like changing an airplane engine mid-flight. You cannot stop the plane (downtime), so you must perform changes while traffic flows through. The expand-contract pattern is the fundamental technique: first expand the schema to support both old and new code, then contract once all old code is gone.

- **Key insight**: Most migration failures happen because developers test against their local single-version environment. In production, N replicas may run old code while N replicas run new code simultaneously during a rolling deploy. The schema must satisfy both versions at once.

---

## 3. Core Principles

### Expand-Contract (Parallel Change) Pattern

The canonical zero-downtime migration pattern:

```mermaid
stateDiagram-v2
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    state "Phase 1 — Expand" as Expand
    state "Phase 2 — Migrate Data" as Migrate
    state "Phase 3 — Contract" as Contract
    state "Phase 4 — Clean Up" as CleanUp

    [*] --> Expand
    Expand --> Migrate: additive change deployed<br/>old + new code both work
    Migrate --> Contract: backfill done<br/>app reads/writes both columns
    Contract --> CleanUp: old code refs removed<br/>no old code left deployed
    CleanUp --> [*]: old columns/tables dropped

    class Expand train
    class Migrate mathOp
    class Contract lossN
    class CleanUp frozen
```

Each phase is a one-way gate: expand adds the new schema element so both code versions work simultaneously, migrate backfills and dual-writes, contract retires the old code paths (the riskiest step — see Pitfall 1), and only clean-up physically drops the old columns.

<!-- clip rename-a-field-in-three-steps -->

### Migration Tools

**Flyway**: SQL-first migration tool. Each migration is a versioned SQL file (V1__create_users.sql, V2__add_email_index.sql). On startup, checks which migrations have been applied (stored in `flyway_schema_history`), applies any pending migrations in order. Checksum verification catches file tampering.

**Liquibase**: XML/YAML/JSON/SQL changelogs. Supports rollback (undo) migrations. More flexible change tracking. Can generate SQL for review before applying.

```xml
<!-- Liquibase changeSet example -->
<changeSet id="20240115-add-phone-column" author="dev@company.com">
    <addColumn tableName="users">
        <column name="phone" type="varchar(20)" defaultValue=""/>
    </addColumn>
</changeSet>
```

---

## 4. Types / Architectures / Strategies

### Zero-Downtime DDL by Operation Type

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Op{"DDL operation<br/>type?"} -->|"add column"| AddCol["nullable add,<br/>batched backfill"]
    Op -->|"drop column"| DropCol["remove code refs,<br/>drop later"]
    Op -->|"add index"| AddIdx["CREATE INDEX<br/>CONCURRENTLY"]
    Op -->|"rename column"| Rename["dual-write via<br/>trigger, drop old"]
    Op -->|"change type"| AlterType["gh-ost / pt-osc<br/>shadow table"]

    AddCol --> Safe(["zero downtime"])
    DropCol --> Safe
    AddIdx --> Safe
    Rename --> Safe
    AlterType --> Safe

    class Op mathOp
    class AddCol,DropCol,AddIdx,Rename,AlterType train
    class Safe io
```

The safe technique depends entirely on the operation type: additive changes (add column, add index) are nearly free, while renames and type changes need dual-write or a shadow-table tool to avoid a blocking table rewrite.

**ADD COLUMN — with DEFAULT**:
```sql
-- PostgreSQL 11+: INSTANT for columns with non-volatile defaults
ALTER TABLE users ADD COLUMN phone TEXT DEFAULT '';
-- PostgreSQL < 11: rewrites entire table (hours for large tables)
-- Solution for PG < 11: add nullable first, backfill, add default/constraint later
ALTER TABLE users ADD COLUMN phone TEXT;  -- Instant (nullable, no default)
-- Deploy new code that writes phone
-- Backfill: UPDATE users SET phone = '' WHERE phone IS NULL; (batched)
-- Add NOT NULL without a long ACCESS EXCLUSIVE scan (PG 12+):
ALTER TABLE users ADD CONSTRAINT users_phone_nn CHECK (phone IS NOT NULL) NOT VALID;
ALTER TABLE users VALIDATE CONSTRAINT users_phone_nn;  -- full scan under SHARE UPDATE EXCLUSIVE
ALTER TABLE users ALTER COLUMN phone SET NOT NULL;      -- no scan: the valid CHECK proves no nulls
ALTER TABLE users DROP CONSTRAINT users_phone_nn;
```

**DROP COLUMN — safe approach**:
```sql
-- Step 1: Remove all code references to the column (deploy)
-- Step 2: Confirm no reads remain (pg_stat_statements, query logs, ORM entity scans)
-- Step 3: Drop it. In PostgreSQL this is metadata-only: the column is marked dropped
--         (attisdropped) and old rows keep their bytes until they are rewritten.
SET lock_timeout = '5s';
ALTER TABLE users DROP COLUMN old_field;
-- Do NOT "free the space" with ALTER COLUMN ... TYPE ... USING NULL: that rewrites
-- the whole table under ACCESS EXCLUSIVE. Space returns as rows are updated, or
-- all at once with REPACK (CONCURRENTLY) on PostgreSQL 19.
-- Risk if dropped prematurely: new code deploys fine, old code can't find column → ERROR
```

**ADD INDEX CONCURRENTLY**:
```sql
-- Standard: takes ShareLock, blocks writes
CREATE INDEX idx_users_email ON users (email);  -- BLOCKS writes for hours on large table

-- Concurrent: no write locks, safe in production
CREATE INDEX CONCURRENTLY idx_users_email ON users (email);
-- Takes ~3x longer, but no table lock
-- Risk: if it fails, leaves INVALID index → must DROP INDEX CONCURRENTLY and retry
-- Monitor: SELECT * FROM pg_stat_progress_create_index;

-- MySQL equivalent:
ALTER TABLE users ADD INDEX idx_email (email), ALGORITHM=INPLACE, LOCK=NONE;
```

**The idea behind it.** "Paying three times the build time to avoid blocking writes is almost always the right trade, because the blocking version's cost is measured in outage minutes while the concurrent version's cost is measured in nobody noticing."

The `3x` is not overhead in the usual sense. `CONCURRENTLY` makes two full passes over the table instead of one and waits out every transaction older than each pass, precisely so it never holds a lock that a writer needs.

| Symbol | What it is |
|--------|------------|
| standard `CREATE INDEX` | One pass, holds `ShareLock` — reads proceed, **writes block** for the whole build |
| `CONCURRENTLY` | Two passes plus two waits for old transactions to drain. Takes `ShareUpdateExclusiveLock`, which blocks no DML |
| `3x` | Rule-of-thumb multiplier on build time: two passes plus the transaction-drain waits |
| INVALID index | What a failed `CONCURRENTLY` leaves behind. Not used for queries, but still maintained on every write |
| blocked-write time | The number that matters. Zero for `CONCURRENTLY`, equal to full build time otherwise |

**Walk one example.** A build that takes 20 minutes the blocking way:

```
                        build time     writes blocked     effective outage
  CREATE INDEX             20 min          20 min             20 min
  CREATE INDEX
    CONCURRENTLY        20 x 3 = 60 min      0 min              0 min

  cost of the choice:  +40 min of build,  -20 min of outage
```

Trading 40 extra minutes of background work for 20 minutes of write availability is the entire argument, and it only gets more lopsided as the table grows — build time scales with table size, but so does the outage you avoid.

**What the INVALID-index failure mode actually costs.** A half-finished `CONCURRENTLY` leaves an index that the planner ignores but the storage engine still updates on every `INSERT` and `UPDATE`. You get the full write amplification of the index with none of the read benefit, indefinitely, and nothing errors — which is why Pitfall 2 treats detection via `pg_index.indisvalid` as a routine check rather than an incident response step.

**RENAME COLUMN — dual-write period**:
```sql
-- Dangerous: rename column and deploy app simultaneously = downtime if deploy is partial
-- Safe pattern:
-- Step 1: Add new column
ALTER TABLE users ADD COLUMN full_name TEXT;

-- Step 2: Keep both columns in sync via trigger, in BOTH directions.
-- A one-way trigger (NEW.full_name = NEW.name) breaks in step 4: new pods write
-- only full_name, and the trigger overwrites it with the stale or NULL name.
CREATE OR REPLACE FUNCTION sync_name() RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        NEW.full_name := COALESCE(NEW.full_name, NEW.name);
        NEW.name      := COALESCE(NEW.name, NEW.full_name);
    ELSIF NEW.name IS DISTINCT FROM OLD.name THEN
        NEW.full_name := NEW.name;          -- old code wrote name
    ELSIF NEW.full_name IS DISTINCT FROM OLD.full_name THEN
        NEW.name := NEW.full_name;          -- new code wrote full_name
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER sync_name_trigger BEFORE INSERT OR UPDATE ON users
FOR EACH ROW EXECUTE FUNCTION sync_name();

-- Step 3: Backfill (in id-range batches on a large table, see Section 6)
UPDATE users SET full_name = name WHERE full_name IS NULL;

-- Step 4: Deploy new code using full_name
-- Step 5: Deploy to remove trigger, drop old column
DROP TRIGGER sync_name_trigger ON users;
ALTER TABLE users DROP COLUMN name;
```

**ALTER COLUMN TYPE — most dangerous**:
```sql
-- Incompatible type change (e.g., INT → BIGINT) requires table rewrite in most databases
-- Use gh-ost or pt-osc for large tables:

-- gh-ost (GitHub's Online Schema Change):
gh-ost \
  --host=replica-host \
  --database=mydb \
  --table=orders \
  --alter="MODIFY COLUMN user_id BIGINT NOT NULL" \
  --execute

-- gh-ost process (it finds the primary from the replica and migrates there):
-- 1. Creates _orders_gho shadow table with new schema
-- 2. Reads the binlog of the replica (it needs log_bin and log_replica_updates there)
-- 3. Copies rows from orders → _orders_gho in chunks
-- 4. Applies ongoing changes from binlog to shadow table
-- 5. When caught up: RENAME TABLE orders → _orders_del, _orders_gho → orders (atomic, ms)
```

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Orig(["orders table<br/>live writes"]) -->|"binlog stream"| Listener{"gh-ost binlog<br/>listener"}
    Orig -->|"chunked copy,<br/>low priority"| Ghost(["_orders_gho<br/>shadow table"])
    Listener -->|"replay inserts,<br/>updates, deletes"| Ghost
    Ghost -->|"caught up,<br/>lag under 1s"| Rename{"atomic rename,<br/>ms metadata lock"}
    Rename --> NewOrig(["orders<br/>new schema, live"])

    class Orig,NewOrig base
    class Listener,Rename mathOp
    class Ghost train
```

The shadow table is built from a chunked copy plus a live binlog replay so it never falls far behind; the final `RENAME TABLE` swap is the only moment that touches the real table name, and it completes in milliseconds.

### Schema Registry for Event-Driven Systems

When using Kafka/schema-based messaging, the message schema is separate from the database schema. Confluent Schema Registry enforces Avro/Protobuf/JSON schema compatibility.

```
Avro schema evolution compatibility modes:
BACKWARD:  New schema can read data written with old schema (new readers, old writers)
           Adding fields with defaults = backward compatible
           Adding a field without a default = NOT backward compatible
           Removing fields = backward compatible

FORWARD:   Old schema can read data written with new schema (old readers, new writers)
           Adding fields = forward compatible
           Removing fields with defaults = forward compatible
           Removing a field without a default = NOT forward compatible

FULL:      Both backward and forward compatible
           Only add/remove fields with defaults
```

**Stated plainly.** "Compatibility is named after which side is allowed to be new — BACKWARD means the reader may upgrade first, FORWARD means the writer may, and FULL means you no longer have to care about deploy order."

The direction names confuse everyone because they describe *who is reading old data*, not who deploys first. The practical translation is a deployment-ordering constraint, which is the same problem the expand-contract pattern solves at the database level.

<!-- clip readers-first-or-writers-first -->

| Symbol | What it is |
|--------|------------|
| BACKWARD | New schema reads old data. Upgrade **consumers first**, producers after |
| FORWARD | Old schema reads new data. Upgrade **producers first**, consumers after |
| FULL | Both directions hold. Any deploy order works — the only mode safe in a rolling deploy |
| field with default | The reader can fill in a missing value, which is what makes adding a field non-breaking |
| required field | No default, so a reader that does not find it cannot construct the record. The usual compatibility breaker |

**Walk one example.** One change, evaluated in both directions:

```
  change: ADD field "phone" WITH default ""

    new reader, old data     phone absent -> substitute ""     BACKWARD  ok
    old reader, new data     phone unknown -> ignore field      FORWARD  ok
    -> FULL compatible, deploy in any order

  change: ADD field "phone" REQUIRED, no default

    new reader, old data     phone absent -> cannot construct   BACKWARD  FAIL
    old reader, new data     phone unknown -> ignore field       FORWARD  ok
    -> FORWARD only: every producer must ship before any consumer

  change: REMOVE required field "name"

    new reader, old data     extra field -> ignore              BACKWARD  ok
    old reader, new data     name absent -> cannot construct     FORWARD  FAIL
    -> BACKWARD only: every consumer must ship before any producer
```

The default value is doing all the work in the first case. Adding one field with a default gives FULL compatibility and zero coordination; adding the same field without one buys a strict deployment ordering across every team that touches the topic.

**Why this belongs in a database migrations module.** It is the identical constraint as the rolling-deploy problem from Section 2: during the deploy window, both old and new versions run at once, so the format between them must satisfy both. `ADD COLUMN` nullable is the database's FULL-compatible change; `DROP COLUMN` is BACKWARD-only, which is exactly why it must wait for the contract phase.

---

## 5. Architecture Diagrams

```mermaid
timeline
    title Expand-Contract Migration Timeline
    T1 : Code v1.0 : Schema s1.0, only the name column
    T2 : Code v1.0 + v1.1 mixed (rolling deploy) : Schema s1.1, name AND full_name added (both nullable) : v1.0 writes name, trigger syncs full_name
    T3 : Code v2.0 fully deployed : Schema s1.1, full_name used, name ignored
    T4 : Code v2.0 : Schema s2.0, name column dropped
```

At T2, some pods still run v1.0 while others already run v1.1 — both versions work because schema s1.1 carries both columns and the v1.1 trigger keeps `full_name` in sync with every `name` write. Only at T4, once every pod is on v2.0, is it safe to drop `name`.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Blue(["Blue env v1.0<br/>SELECT name"]) -->|"90% to 0%<br/>of traffic"| DB(["shared DB<br/>both columns live"])
    Green(["Green env v2.0<br/>SELECT full_name"]) -->|"10% to 100%<br/>of traffic"| DB

    class Blue io
    class Green train
    class DB base
```

During the cutover the database must satisfy both queries at once: at 10% and 50% traffic on green, `name` and `full_name` both stay populated; only once green carries 100% of traffic can `name` be dropped.

---

## 6. How It Works — Detailed Mechanics

### Flyway Migration Locking

Flyway acquires a distributed lock in the database before running migrations. If multiple application instances start simultaneously, only one runs migrations; others wait.

```sql
-- Flyway schema history table:
CREATE TABLE flyway_schema_history (
    installed_rank INT NOT NULL,
    version VARCHAR(50),
    description VARCHAR(200),
    type VARCHAR(20) NOT NULL,  -- SQL, BASELINE, etc.
    script VARCHAR(1000) NOT NULL,
    checksum INT,
    installed_by VARCHAR(100) NOT NULL,
    installed_on TIMESTAMP NOT NULL DEFAULT now(),
    execution_time INT NOT NULL,
    success BOOLEAN NOT NULL,
    CONSTRAINT flyway_schema_history_pk PRIMARY KEY (installed_rank)
);
```

### NOT NULL Column Addition — PostgreSQL Version Differences

```sql
-- PostgreSQL 11+: ADD COLUMN with constant default = INSTANT
-- PostgreSQL keeps the value for old rows in pg_attribute.attmissingval and adds it
-- each time it reads such a row. Nothing is rewritten.
ALTER TABLE users ADD COLUMN score INT NOT NULL DEFAULT 0;
-- Returns immediately for ANY table size

-- PostgreSQL 10 and below: ADD COLUMN NOT NULL = FULL TABLE REWRITE
-- For a 100M-row table: takes hours, holds AccessExclusiveLock

-- Safe approach for PG < 11:
BEGIN;
ALTER TABLE users ADD COLUMN score INT;  -- Nullable, instant
COMMIT;
-- Backfill in batches (no downtime):
DO $$
DECLARE v_batch_size INT := 10000;
        v_max_id BIGINT;
        v_cursor BIGINT := 0;
BEGIN
    SELECT MAX(id) INTO v_max_id FROM users;
    WHILE v_cursor < v_max_id LOOP
        UPDATE users SET score = 0
        WHERE id BETWEEN v_cursor AND v_cursor + v_batch_size
          AND score IS NULL;
        v_cursor := v_cursor + v_batch_size;
        PERFORM pg_sleep(0.01); -- Throttle to reduce I/O pressure
    END LOOP;
END$$;
-- After backfill: a bare SET NOT NULL scans the whole table under ACCESS EXCLUSIVE.
-- Prove "no nulls" first with a validated CHECK so SET NOT NULL skips the scan (PG 12+):
ALTER TABLE users ADD CONSTRAINT users_score_nn CHECK (score IS NOT NULL) NOT VALID;
ALTER TABLE users VALIDATE CONSTRAINT users_score_nn;  -- scans, but allows reads and writes
ALTER TABLE users ALTER COLUMN score SET NOT NULL;      -- metadata-only now
ALTER TABLE users DROP CONSTRAINT users_score_nn;
-- PG 18: ALTER TABLE users ADD CONSTRAINT users_score_nn NOT NULL score NOT VALID;
--        then VALIDATE CONSTRAINT users_score_nn, with no CHECK detour
```

The loop's runtime is fully determined by three knobs:

```
  batches       = max_id / batch_size
  total_time    = batches x (batch_exec_time + sleep_time)
  duty_cycle    = batch_exec_time / (batch_exec_time + sleep_time)
```

**In plain terms.** "Chop the table into fixed-size slices, and the migration takes as long as one slice does multiplied by the number of slices — with the sleep deciding what fraction of the database you are allowed to consume while it runs."

The batch size is not a performance tuning knob; it is a lock-duration knob. Each `UPDATE` holds row locks and generates WAL for exactly one batch, so the batch size sets the worst-case blocking any concurrent query can suffer. The sleep then sets how much headroom is left for production traffic.

| Symbol | What it is |
|--------|------------|
| `v_batch_size` | Rows per `UPDATE` (10,000 here). Caps lock duration and WAL burst per statement |
| `batches` | Number of loop iterations — `max_id / batch_size`, driven by the **key range**, not the row count |
| `batch_exec_time` | How long one batched `UPDATE` takes. Depends on index quality and row width |
| `pg_sleep(0.01)` | Deliberate idle between batches. The throttle that keeps the backfill from starving live traffic |
| `duty_cycle` | Fraction of wall-clock time the backfill is actually hitting the database. Lower is gentler |

**Walk one example.** A 100M-row table, `batch_size = 10000`, `pg_sleep(0.01)`:

```
  batches = 100,000,000 / 10,000 = 10,000 iterations

  batch_exec    per-iteration    total time         duty cycle
    0.05 s      0.05 + 0.01       600 s = 10.0 min     83%
    0.10 s      0.10 + 0.01      1100 s = 18.3 min     91%
    0.20 s      0.20 + 0.01      2100 s = 35.0 min     95%
    0.50 s      0.50 + 0.01      5100 s = 85.0 min     98%

  cost of the sleep itself: 10,000 x 0.01 s = 100 s = 1.7 min total
```

The sleep adds under two minutes across the entire run, yet it is what keeps the loop interruptible and gives autovacuum room between batches. Notice the duty cycle climbing toward 98% as batches get slower: at `0.5 s` per batch the 10 ms sleep is doing almost nothing, and the throttle needs to scale with `batch_exec_time` rather than stay constant.

**Why the batch key range and the row count are not the same thing.** The loop advances `v_cursor` through `id` values, so `batches` is `max_id / batch_size` — and on a table with heavy deletion history, `max_id` can far exceed the live row count. A table with 100M rows but `max_id = 900M` runs 90,000 iterations, most of them updating nothing, turning a 10-minute backfill into a 90-minute one that looks stalled. Batching by a keyset cursor over actual rows, rather than by an id arithmetic range, is what avoids this.

### Tools Past gh-ost: pgroll, Spirit, and `pg_upgrade --swap`

**pgroll (PostgreSQL 14+, Xata).** pgroll runs expand-contract for you and serves both schema versions at once. `pgroll start` applies the additive half to the physical table, then creates a new Postgres schema (for example `public_02_add_email`) that holds one view per table. For a breaking column change it adds a new physical column, backfills it from the old one in batches, and installs triggers that keep the two columns in sync on every write. Old pods keep `search_path = public_01_initial`; new pods set `search_path = public_02_add_email`. `pgroll complete` drops the old version's views and columns and renames the new ones; `pgroll rollback` drops the new ones instead.

```
                 old pods                          new pods
       search_path=public_01_initial     search_path=public_02_add_email
                     |                                 |
       view users (id, mail)            view users (id, email NOT NULL)
                     \                                 /
                      v                               v
         physical users (id, mail, _pgroll_new_email)
                      ^ trigger: write to mail -> copy to _pgroll_new_email
                      ^ trigger: write to _pgroll_new_email -> copy to mail
```

The two views over one table are what let a rolling deploy run old and new code against the same rows with no dual-write logic in the application. The cost is a trigger on every write to the table while the migration is open, and a second `search_path` that every connection pool must set correctly.

**Spirit (MySQL 8.0+, Block).** Spirit is a reimplementation of gh-ost. It reads the binlog like gh-ost, but copies rows and applies binlog events with several threads, sizes chunks to a target time, writes checkpoints so an interrupted run resumes instead of restarting, and runs a checksum of old against new table before cutover (it refuses to cut over on a mismatch). It first tries `ALGORITHM=INSTANT` and metadata-only `INPLACE`, so an `ADD COLUMN` that MySQL can do instantly never copies a row. gh-ost's single-threaded applier is the reason it can fall behind a hot table for hours (Pitfall 4); Spirit's parallel applier is the fix for that case.

**`pg_upgrade --swap` and kept statistics (PostgreSQL 18).** `pg_upgrade` has five transfer modes: `--copy` (default), `--link`, `--clone`, `--copy-file-range` (PostgreSQL 17), and `--swap` (PostgreSQL 18). `--swap` moves the old cluster's data directories into the new cluster instead of copying or hard-linking each file, and the release notes call it potentially the fastest mode. Like `--link`, it leaves the old cluster unusable once the swap starts. PostgreSQL 18 also carries the planner statistics across the upgrade. Before 18, a freshly upgraded cluster had empty `pg_statistic`, and early traffic ran on default selectivity estimates until `vacuumdb --analyze-in-stages` finished; on a multi-terabyte cluster that pass runs for tens of minutes. Extended statistics (`CREATE STATISTICS`) are still not carried over, so run `vacuumdb --all --analyze-only --missing-stats-only` after the upgrade to fill only those gaps.

**`pg_createsubscriber` (PostgreSQL 17).** For the logical-replication blue-green path, `pg_createsubscriber` converts an existing physical standby into a logical subscriber in place, so the initial copy of a multi-terabyte database is the standby's own data files instead of a `COPY` of every table. See [Replication and High Availability](../replication_and_high_availability/replication_and_high_availability.md) and [PostgreSQL Internals](../postgresql_internals/postgresql_internals.md) for the procedure.

| Tool | Database | Mechanism | Pick it when |
|------|----------|-----------|--------------|
| pgroll | PostgreSQL 14+ | Versioned views + sync triggers | Rolling deploys need old and new schema live at once |
| gh-ost | MySQL | Binlog tail, single applier | Existing runbooks, MySQL 5.7 still in the fleet |
| Spirit | MySQL 8.0+ | Binlog tail, parallel copy and apply, checksum | Large hot tables where gh-ost lags |
| `pg_upgrade --swap` | PostgreSQL 18 target | Directory swap, stats kept | Short maintenance window acceptable, no logical replication |
| `pg_createsubscriber` | PostgreSQL 17+ | Standby turned logical subscriber | Blue-green major upgrade of a large database |

---

## 7. Real-World Examples

- **GitHub**: Uses pt-online-schema-change (pt-osc) and gh-ost for large MySQL schema changes. gh-ost was developed in-house specifically because pt-osc triggers caused production incidents.
- **Stripe**: Expand-contract for every schema change. New code must write both old and new column formats for at least one full deployment cycle.
- **Shopify**: Blue-green deployments with schema compatibility requirements. Any migration that's not backward-compatible requires a separate pre-migration deployment.
- **Airbnb**: Maintains a migration compatibility matrix — every migration labeled as "backward compatible" or "requires expand-contract" before approval.

---

## 8. Tradeoffs

| Migration Approach | Downtime Risk | Speed | Complexity |
|------------------|---------------|-------|------------|
| Standard ALTER TABLE | High (locks) | Fast | Low |
| CREATE INDEX CONCURRENTLY | None | Slow (3x) | Low |
| gh-ost / pt-osc | Very Low | Slow | High |
| Expand-contract | None | Slow (multiple deploys) | High |
| Flyway/Liquibase | Low (schema migration only) | Fast | Low (tool manages it) |
| pgroll | None | Slow (backfill + triggers) | Medium (tool runs expand-contract) |

---

## 9. When to Use / When NOT to Use

**Expand-contract REQUIRED for**:
- Renaming a column or table
- Changing a column's data type incompatibly
- Removing a column/table

**Standard ALTER TABLE safe when**:
- Adding a nullable column (instant in all modern databases)
- Dropping an unused constraint
- Short maintenance window acceptable

**CREATE INDEX CONCURRENTLY**:
- Always use in production for new indexes on tables > 100K rows

**gh-ost / pt-osc**:
- Use for any table rewrite on tables > 1GB in production
- Do not use for small tables (overhead exceeds benefit)

---

## 10. Common Pitfalls

**Pitfall 1: Deploying app and migration simultaneously**
Team deployed a migration (drops old column) simultaneously with the new code (that doesn't use the old column) in a rolling deploy. Old pods (still deployed) failed because the column they read was gone. Fix: order the two steps by the kind of change. Add a column before the code that uses it. Drop a column only after every pod runs code that no longer reads or writes it, in a later release.

**Pitfall 2: INVALID index left after failed CONCURRENTLY**
`CREATE INDEX CONCURRENTLY` failed midway (OOM, timeout). Left an INVALID index that wastes space and slows writes. Detection: `SELECT indexrelid::regclass FROM pg_index WHERE NOT indisvalid`. Fix: `DROP INDEX CONCURRENTLY idx_name` then rebuild.

**Pitfall 3: Flyway checksum mismatch**
A developer edited a past migration file directly to fix a typo. On next deployment, Flyway detected checksum mismatch and refused to start the application. Fix: never edit applied migration files — add a new migration to correct the data. Use `flyway repair` to update the stored checksum if the edit was intentional and safe.

**Pitfall 4: gh-ost running during high write period**
gh-ost reduces lag by pausing chunk copy when binlog lag grows. During a marketing campaign (10x normal write rate), gh-ost paused for 4 hours, keeping the shadow table permanently behind. Fix: schedule large online schema changes during lowest write periods. Set `--max-load="Threads_running=80"` to pause gh-ost when system is under load.

**Pitfall 5: Not testing rollback of migrations**
A migration created a new NOT NULL column. The deployment was rolled back due to a bug in new code. The rollback code (old code) didn't know about the new column and tried to INSERT without providing a value → constraint violation. Fix: test rollback scenarios explicitly. For critical rollbacks, prepare a matching rollback migration or ensure the column has a DEFAULT value that satisfies old code.

---

## 11. Technologies & Tools

| Tool | Use Case |
|------|---------|
| Flyway | SQL-versioned migrations, Spring Boot integration |
| Liquibase | XML/YAML changelogs, rollback support |
| gh-ost | Online MySQL schema changes (GitHub's tool) |
| pt-online-schema-change | Percona's online schema change for MySQL |
| `CREATE INDEX CONCURRENTLY` | PostgreSQL online index creation |
| `REINDEX CONCURRENTLY` | PostgreSQL online index rebuild (PG 12+) |
| `pg_partman` | Automated partition management/creation |
| Atlas | Schema-as-code, drift detection, migration planning |
| Skeema | MySQL schema management as code (git-workflow) |
| pgroll | PostgreSQL expand-contract with versioned schema views (14+) |
| Spirit | Multi-threaded online schema change for MySQL 8.0+ |
| `pg_upgrade` | PostgreSQL in-place major upgrade; `--swap` directory mode and kept planner statistics since 18 |
| `pg_createsubscriber` | PostgreSQL 17+: turn a physical standby into a logical subscriber |

---

## 12. Interview Questions with Answers

**Q: How do you add a NOT NULL column to a 500M-row production table without downtime?**
**Short:** PostgreSQL 11+ adds a NOT NULL column with a constant default instantly by storing the default in the catalog, no table rewrite.

In PostgreSQL 11+: `ALTER TABLE t ADD COLUMN col TYPE NOT NULL DEFAULT value` is instant: PostgreSQL stores the value once in the catalog (`pg_attribute.attmissingval`) and returns it for each existing row that was written before the column existed, without rewriting the table. In PostgreSQL 10 and below, or when the default is volatile, such as `random()`: (1) Add column as nullable (instant). (2) Backfill in batches with commit every 10,000 rows (no long transaction). (3) After all rows are populated, add `CHECK (col IS NOT NULL) NOT VALID` (instant), then `VALIDATE CONSTRAINT`, which scans the table under a SHARE UPDATE EXCLUSIVE lock that does not block reads or writes. (4) Run `SET NOT NULL`: on PostgreSQL 12+ it skips the full-table scan because the valid CHECK constraint already proves there are no nulls (a bare `SET NOT NULL` scans the whole table under ACCESS EXCLUSIVE), then drop the CHECK. PostgreSQL 18 shortens this to `ADD CONSTRAINT ... NOT NULL col NOT VALID` followed by `VALIDATE CONSTRAINT`.

**Q: What is the expand-contract pattern and which schema operations require it?**
**Short:** Expand-contract adds new schema elements before code depends on them and removes the old ones only after every reader has moved off.

Expand-contract: (1) Expand: add new schema elements that both old and new code can coexist with. (2) Contract: remove old elements after all code is updated. Required for: renaming columns (add new name, write both, remove old), changing column type incompatibly (add new column with new type, migrate data, switch reads, drop old), removing columns or tables (stop writing, verify no reads, then drop). Not required for: adding a nullable column, adding an index, adding a new table. The key rule: a migration that can cause existing queries to fail is not zero-downtime without the expand-contract pattern.

**Q: How does gh-ost avoid the full table lock that ALTER TABLE causes?**
**Short:** gh-ost avoids the table lock by copying data into a shadow table via binlog streaming, then swapping tables with a millisecond rename.

gh-ost (GitHub's Online Schema Change) avoids locks by never using `ALTER TABLE` directly. Instead: (1) Creates a "ghost" table with the desired schema. (2) Listens to the binary log for all changes to the original table. (3) Copies data from original → ghost in small chunks at low priority. (4) Applies all binlog changes (new inserts/updates/deletes during copy) to the ghost table in real-time. (5) When the ghost table is fully caught up (< a few seconds behind), executes an atomic `RENAME TABLE original → _original_del, ghost → original`. The rename takes a metadata lock for milliseconds, not the full copy duration. This is safer than pt-online-schema-change which uses triggers (can cause issues with high-write tables and row-based replication).

**Q: What is schema registry and why is it important for event-driven systems?**
**Short:** A schema registry enforces compatibility rules on message schemas so independently deployed producers and consumers don't break each other.

A schema registry (e.g., Confluent Schema Registry) stores the schema definitions for messages produced to a message broker (Kafka). Producers include a schema ID in each message; consumers use the ID to fetch the schema and deserialize. Importance: (1) Enforces schema evolution rules (BACKWARD, FORWARD, FULL compatibility) — rejects incompatible changes at producer time. (2) Enables consumers to handle older and newer message versions gracefully. (3) Eliminates schema embedded in every message (bandwidth savings). (4) Required for zero-downtime microservice deployments where producers and consumers are deployed independently. Without schema registry: a producer schema change breaks all existing consumers immediately.

**Q: What are Flyway and Liquibase and how do they differ?**
**Short:** Flyway is simple SQL-first migrations whose undo files need a paid edition, while Liquibase adds multi-format changelogs and rollback support.

Both are database migration tools that track which migrations have been applied (stored in a version table) and apply pending ones in order. Flyway: SQL-first, simple, each migration is a `.sql` file named with version prefix (V1__, V2__). Very opinionated, minimal configuration, excellent Spring Boot integration. Flyway Community has no rollback: undo migrations (`U__` files) are a paid-edition feature, so most teams write a forward-fix migration instead. Liquibase: supports XML/YAML/JSON/SQL changelog formats, supports rollback tags, more flexible change tracking (each changeSet has an id, author, and checksum). More complex to set up. Liquibase supports "diff" against database to generate migrations. Choice: use Flyway for simplicity in new projects; Liquibase for complex enterprise projects needing rollback or multi-format changelogs.

**Q: How do you handle a migration that must run on a table receiving 50,000 writes per second?**
**Short:** gh-ost self-throttles on replication lag and system load, making it the safe choice for schema changes on a heavy-write table.

For index creation: `CREATE INDEX CONCURRENTLY` — takes 3x longer but allows continuous writes. For column addition (PostgreSQL 11+): instant for constant defaults. For column type changes: on MySQL use gh-ost (or Spirit on 8.0+); on PostgreSQL use an expand-contract column swap or a logical-replication cutover. Deploy gh-ost during the lowest write period. gh-ost self-throttles when replication lag or system load exceeds thresholds — it will pause and resume automatically. For table rebuilds: test gh-ost on a staging environment first. Plan for gh-ost to take 2-4 hours for large tables at high write rates. Communicate expected duration to on-call team. Have a rollback plan (gh-ost creates a separate ghost table — the original is untouched until the final rename, making rollback trivial: just drop the ghost table).

**Q: What happens if a Flyway migration fails midway through?**
**Short:** A failed Flyway migration blocks the app from starting until an operator manually fixes the database and runs flyway repair.

Flyway marks the migration as failed in the `flyway_schema_history` table (`success = false`). On next startup, Flyway sees the failed migration and refuses to start the application (fail-fast behavior). Manual recovery: (1) Assess the state — how much of the migration ran before failure. (2) Manually apply the remaining SQL or roll back the partial changes. (3) After the database is in a consistent state, run `flyway repair` to either mark the migration as successful (if the final state is correct) or delete the failed entry (to allow re-running the migration). (4) Fix the root cause of the failure (disk full, permission error, constraint violation). Lesson: always test migrations against a production-sized database copy before deploying.

**Q: How do you perform a zero-downtime major database version upgrade (e.g., PostgreSQL 17 → 19)?**
**Short:** Logical replication to a new major-version instance lets a database upgrade cut over in seconds instead of a full outage.

Logical replication approach: (1) Set up a PostgreSQL 19 instance (or seed it from a physical standby with `pg_createsubscriber`). (2) Create a logical replication publication on PG17 for all tables. (3) Create a subscription on PG19 — it copies all data and applies ongoing changes. (4) Verify PG19 is caught up (replication lag < 1s). (5) Stop all write traffic to PG17 (maintenance page, load balancer cutover). (6) Wait for PG19 to apply remaining lag (< 1s). (7) Sync sequences: logical replication does not stream sequence values, so set each one on PG19 past the old maximum (a PG19 publisher can publish `ALL SEQUENCES` and the subscriber copies them with `ALTER SUBSCRIPTION ... REFRESH SEQUENCES`; from PG17 you copy them by script). Skip this and the first insert on the new primary fails with a duplicate key. (8) Point the application connection string at PG19. (9) Resume traffic. Downtime: seconds. Alternative: `pg_upgrade --link` (hard links, fast) but requires stopping PG17 first (longer downtime). The logical replication approach enables sub-minute downtime for any table sizes.

**Q: What does PostgreSQL 18 change about `pg_upgrade` downtime and query plans right after the upgrade?**
**Short:** PostgreSQL 18 adds pg_upgrade --swap, which moves data directories instead of copying files, and carries planner statistics across, so plans are sane from the first query.

Two changes. First, `--swap` joins `--copy`, `--link`, `--clone` and `--copy-file-range`: it moves the old cluster's data directories into the new cluster rather than copying or hard-linking each file, which the release notes call potentially the fastest mode; like `--link`, the old cluster cannot be started once the swap begins, so take a backup or keep a standby first. Second, `pg_upgrade` now keeps optimizer statistics. Before 18, the new cluster started with empty `pg_statistic`, so every query ran on default selectivity guesses until `vacuumdb --analyze-in-stages` finished, and on a multi-terabyte database that meant tens of minutes of bad plans after the outage itself ended. Extended statistics from `CREATE STATISTICS` are still not carried, so finish with `vacuumdb --all --analyze-only --missing-stats-only`. The maintenance window is still required; for near-zero downtime use the logical-replication path, seeded with `pg_createsubscriber`.

**Q: How does pgroll let old and new application versions use the same table during a breaking column change?**
**Short:** pgroll exposes each schema version as a Postgres schema of views over one physical table, with triggers syncing old and new columns, and each pod picks its version via search_path.

`pgroll start` adds the new column physically, backfills it in batches, and installs triggers that copy each write between the old and new column. It then creates a schema such as `public_02_add_email` whose views present the table in the new shape, while `public_01_initial` keeps presenting the old shape. Old pods connect with `search_path = public_01_initial`, new pods with `public_02_add_email`, so a rolling deploy runs both versions against the same rows with no dual-write code in the application. `pgroll complete` drops the old views and column; `pgroll rollback` drops the new ones. The costs are a trigger on every write while the migration is open and a per-version `search_path` that every pool and every ad hoc client must set, since a client left on `public` sees the raw physical table with the temporary columns.

**Q: When is Spirit a better choice than gh-ost for a MySQL online schema change?**
**Short:** On MySQL 8.0+ with large hot tables: Spirit copies rows and applies binlog events in parallel, resumes from checkpoints, and checksums before cutover, where gh-ost applies binlog single-threaded.

Spirit is a reimplementation of gh-ost from Block that only supports MySQL 8.0 and later. Both tail the binlog instead of using triggers, but gh-ost applies binlog events with one thread, so on a table taking thousands of writes per second the shadow table can fall further behind than it catches up and the migration never reaches cutover. Spirit runs the row copy and the binlog applier with several threads, sizes chunks to a target time, writes checkpoints so a killed run resumes with about a minute lost, and runs a checksum of old against new before cutover, refusing to cut over on a mismatch. It also tries `ALGORITHM=INSTANT` first, so changes MySQL can apply as metadata never copy a row. Keep gh-ost where MySQL 5.7 is still in the fleet or the team's runbooks depend on its hooks; use Spirit on 8.0+ fleets where gh-ost lag is the bottleneck.

**Q: How do you validate that a migration didn't break anything before rolling it to production?**
**Short:** Validating a migration means replaying it against a production-sized clone and comparing query plans before touching production.

Pre-production validation: (1) Run migration against a production data clone (real data volumes and distributions). (2) Verify query plans didn't regress: capture EXPLAIN output for top-20 queries before and after migration — compare plans. (3) Run the application's test suite (integration tests, acceptance tests) against the migrated schema. (4) Check for INVALID indexes after CONCURRENTLY operations. (5) Run `ANALYZE` and compare row estimates. Production validation: (1) Canary deployment: apply migration to 10% of read replicas, observe error rates and query latency. (2) Monitor `pg_stat_statements` for new slow queries. (3) Check `pg_stat_user_tables` for bloat after migration (large updates can create dead tuples). (4) Alert threshold: rollback if p99 latency increases > 50%.

**Q: What is the minimum downtime approach for renaming a table in production?**
**Short:** Rename the table and create a view with the old name in one transaction; a simple single-table view is auto-updatable, so old code keeps reading and writing.

Renaming a table causes immediate breakage for any query using the old name. Zero-downtime approach: (1) Create a view with the old name pointing to the new table: `CREATE VIEW old_name AS SELECT * FROM new_name`. This allows all SELECT queries to continue working through the view. (2) Deploy new code that writes to `new_name`. (3) For writes through old name: in PostgreSQL (9.3+) and MySQL a single-table `SELECT *` view is automatically updatable, so INSERT, UPDATE and DELETE through `old_name` reach `new_name` with no trigger. An INSTEAD OF trigger is needed only when the view joins or computes columns. (4) After all code updated, drop the view. Run the rename and the view creation in one transaction (`ALTER TABLE old_name RENAME TO new_name; CREATE VIEW old_name AS SELECT * FROM new_name;`) under a short `lock_timeout`, so no query ever sees the old name missing. Caveats: `SELECT *` is expanded when the view is created, so a column added to `new_name` later is invisible through the view until you recreate it, and tools that inspect the catalog (ORM schema validation, some CDC connectors) see a view where they expect a table.

**Q: How do you batch a backfill UPDATE on a large table without harming production?**
**Short:** Backfilling in small primary-key-ordered batches with pauses avoids the bloat and replication lag a single giant UPDATE would cause.

Backfill in primary-key-ordered batches of roughly 1,000-10,000 rows, committing after each batch with a short sleep between them, never as one giant UPDATE. A single 500M-row UPDATE holds one enormous transaction: it blocks vacuum from cleaning dead tuples for its whole duration, produces a dead tuple for every row updated (potentially doubling table size through bloat), inflates the WAL, and can stall replicas. Batching by id range (`WHERE id BETWEEN cursor AND cursor + batch_size`) with a `pg_sleep(0.01)` throttle keeps each transaction short, lets autovacuum keep pace, and bounds replication lag. Monitor `pg_stat_user_tables.n_dead_tup` during the run, and size batches so each one completes in well under a second.

<!-- clip one-big-update-or-small-batches -->

**Q: Why does gh-ost use binlog streaming instead of triggers like pt-online-schema-change?**
**Short:** gh-ost reads the binlog asynchronously and can pause under load, while pt-online-schema-change's synchronous triggers cannot be throttled.

Triggers add synchronous overhead inside every production write transaction and cannot be paused, while gh-ost's binlog stream is asynchronous and fully throttleable. pt-osc installs three triggers (insert/update/delete) on the source table, so every write pays the trigger cost in-line — write amplification and extra lock contention on hot tables, plus no way to suspend the migration without dropping the triggers. gh-ost instead connects like a replica and reads row events from the binary log, so when replication lag or `Threads_running` crosses a threshold it simply pauses copying with zero impact on the application. GitHub built gh-ost precisely because pt-osc triggers had caused production incidents. Prefer gh-ost for high-write MySQL tables; pt-osc remains fine where binlog access is unavailable or row-based binlog format cannot be enabled.

**Q: What happens if CREATE INDEX CONCURRENTLY fails midway, and how do you recover?**
**Short:** A failed CREATE INDEX CONCURRENTLY leaves a useless INVALID index that must be dropped and rebuilt, not automatically rolled back.

A failed CREATE INDEX CONCURRENTLY leaves behind an INVALID index that queries never use but that every write still has to maintain. Because the concurrent build runs in multiple transactions, PostgreSQL cannot simply roll the whole thing back on failure (OOM, deadlock, statement timeout, or a unique violation discovered mid-build), so the half-built index stays in the catalog marked `indisvalid = false` — wasting disk and slowing every INSERT/UPDATE for no benefit. Detect it by joining `pg_index` on `indisvalid = false`; recover with `DROP INDEX CONCURRENTLY idx_name` and retry the build. Track long builds via `pg_stat_progress_create_index`, and make an INVALID-index check a standard post-migration verification step.

**Q: Why should every DDL migration script set lock_timeout, and what value is sensible?**
**Short:** lock_timeout stops a stuck ALTER TABLE from queuing behind a long transaction and blocking every other query on that table.

Setting `lock_timeout` to a few seconds (commonly 5s) makes DDL give up quickly instead of queueing behind a long transaction while every other query queues behind the DDL. The failure mode without it: `ALTER TABLE` requests an AccessExclusiveLock and waits behind a long-running SELECT or an idle-in-transaction session — and PostgreSQL's lock queue means all new queries on that table, even plain reads, wait behind the waiting DDL, turning a "fast" migration into a full table outage. With `lock_timeout = '5s'` the ALTER aborts after 5 seconds and you retry in a loop with backoff until it wins a quiet moment. Pair it with `statement_timeout` as a backstop for runaway statements, but raise or disable that for `CREATE INDEX CONCURRENTLY`, which legitimately runs for hours. Bake both settings into your migration tool's session defaults so no author forgets them.

<!-- clip waiting-alter-blocks-readers -->

**Q: How does logical replication enable a blue-green cutover for risky schema changes?**
**Short:** Logical replication lets a green database with a different schema stay synced from blue, turning a risky migration into a reversible cutover.

You build a green database with the new schema, keep it synchronized from the blue primary via logical replication, and cut traffic over only when lag is near zero. Logical replication decodes row-level changes rather than shipping physical blocks, so blue and green do not need identical physical schemas — green can carry the new column types, indexes, or partitioning (and even a different major version) while still applying blue's stream. Cutover: stop or pause writes, wait for lag under a second, switch the application's connection target, and optionally start reverse replication from green back to blue so you can roll back by pointing traffic back. The costs: double infrastructure for the duration, plus logical replication caveats (DDL is never replicated, and sequence values are not streamed: sync them by script before cutover, or on a PG19 publisher with `FOR ALL SEQUENCES` and `ALTER SUBSCRIPTION ... REFRESH SEQUENCES`). Reserve this pattern for changes too risky to run in place — it converts a dangerous migration into a rehearsable switch with a rollback path.

**Q: How do you add a foreign key or CHECK constraint to a busy table without a long blocking scan?**
**Short:** Adding a constraint as NOT VALID then running VALIDATE CONSTRAINT separately moves the full-table scan off the blocking lock.

Add the constraint as NOT VALID first, then run VALIDATE CONSTRAINT as a separate step — the two-step split moves the full-table scan off the blocking lock. A plain `ALTER TABLE orders ADD FOREIGN KEY (user_id) REFERENCES users(id)` must scan every existing row to verify references while holding locks on BOTH tables — minutes to hours of blocked writes on a large table. With `ADD CONSTRAINT ... NOT VALID`, the ALTER is a metadata-only change that returns instantly, and the constraint is enforced for all NEW inserts and updates immediately; `ALTER TABLE ... VALIDATE CONSTRAINT` then scans existing rows holding only a SHARE UPDATE EXCLUSIVE lock, so reads and writes continue throughout — on 500M rows the scan may run 30+ minutes with zero outage. The same pattern applies to CHECK constraints and (PG 12+) as the preparation step for `SET NOT NULL`. Always split constraint addition into NOT VALID plus an off-peak VALIDATE, and wrap both in the usual lock_timeout discipline.

---

## 13. Best Practices

1. Never edit an already-applied migration file — add a new migration instead.
2. Every migration must be backward-compatible with the previous version of the application code.
3. Test migrations against production-sized data in staging before deploying.
4. Use `CREATE INDEX CONCURRENTLY` for all index operations on tables > 100K rows.
5. For large table alterations (> 10GB), use gh-ost or pt-osc, never direct `ALTER TABLE`.
6. Set `lock_timeout = '5s'` in migration scripts to prevent DDL from blocking indefinitely.
7. Add `CONCURRENTLY` to `REINDEX` operations on production.
8. Include a rollback plan in every migration PR — how to undo the change if needed.
9. Monitor migration execution time in staging and add a circuit breaker (timeout) for production.
10. Use schema version labels in code (e.g., `@Column(name="full_name") -- added V47`) for traceability.

---

## 14. Case Study

**Scenario**: A fintech startup needs to expand their `transactions` table primary key from INT (4 bytes, max 2.1B) to BIGINT (8 bytes) — they've reached 1.8B records and are 90 days from exhaustion. Table: 500GB. Write rate: 30,000 transactions/second. 24/7 system with no acceptable maintenance window.

**Risk**: Standard `ALTER TABLE transactions MODIFY COLUMN id BIGINT` is a copy-algorithm rebuild that blocks every write for ~6 hours on a 500GB table. 6 hours of downtime is unacceptable.

**Solution using gh-ost**:
```bash
# 1. Full test on a replica, to time the copy. gh-ost stops replication at the end,
#    swaps the tables and swaps them back. Run START REPLICA afterwards.
#    (Without --execute it copies no rows.)
gh-ost \
  --host=replica.db.internal \
  --user=ghost \
  --database=fintech \
  --table=transactions \
  --alter="MODIFY COLUMN id BIGINT NOT NULL AUTO_INCREMENT" \
  --test-on-replica \
  --execute

# Took 4.5 hours at the current write rate

# 2. Schedule for lowest write period (2-4 AM, ~15K TPS instead of 30K)
# 3. Execute. gh-ost connects to the replica, finds the primary from it and
#    migrates there. --max-load pauses when the DB is stressed, --chunk-size is rows per
#    copy batch, --default-retries retries failed chunks.
gh-ost \
  --host=replica.db.internal \
  --user=ghost \
  --database=fintech \
  --table=transactions \
  --alter="MODIFY COLUMN id BIGINT NOT NULL AUTO_INCREMENT" \
  --max-load="Threads_running=50" \
  --chunk-size=2000 \
  --default-retries=120 \
  --initially-drop-ghost-table \
  --execute

# 4. Monitor:
# gh-ost prints its progress while it runs: rows copied, percentage, lag, ETA
# Set alert: if gh-ost pauses for > 30 min, page on-call

# 5. Cutover (atomic rename, ~100ms):
# gh-ost auto-executes when caught up
# RENAME TABLE transactions TO _transactions_del, _transactions_gho TO transactions
```

**Result**: Migration completed in 3.2 hours during the low-traffic window. Zero downtime. All 30,000 TPS were served throughout. The old table (`_transactions_del`) was verified for 24 hours then dropped. INT exhaustion crisis averted.

**Lessons learned**:
1. Monitor `AUTO_INCREMENT` exhaustion: `SELECT MAX(id), 2147483647 - MAX(id) AS remaining FROM transactions` — alert when remaining < 100M.
2. Run large gh-ost operations during lowest write periods.
3. Test gh-ost on a production replica first to validate timing estimates.
4. Use BIGINT for all ID columns from the start on high-volume tables.

The two numbers driving every decision here are a deadline and a duration:

```
  runway     = (INT_MAX - MAX(id)) / new_id_rate       how long until keys run out
  migration  = rows / copy_rate                        how long the fix takes
```

**What this actually says.** "You are in a race between a counter that only goes up and a migration that takes hours — and the migration must finish, with margin, before the counter lands on 2,147,483,647."

Framing it as a race is what makes the urgency legible. The table is not slow or bloated; it is approaching a hard wall in a fixed-width integer, and past that wall every `INSERT` fails at once with no degradation warning first.

| Symbol | What it is |
|--------|------------|
| `INT_MAX` | `2,147,483,647` — the largest signed 32-bit integer. The wall |
| `MAX(id)` | Highest key issued so far. `1.8B` here, already 84% of the way |
| `new_id_rate` | Rate of **new id allocation** — inserts per second, not total transactions per second |
| `runway` | Seconds until exhaustion. The alert in Lesson 1 fires when remaining drops below 100M |
| `copy_rate` | gh-ost rows copied per second, throttled by `--max-load` and `--chunk-size` |

**Walk one example.** The runway, at several allocation rates:

```
  remaining = 2,147,483,647 - 1,800,000,000 = 347,483,647 ids left  (16% of the range)

  new_id_rate      runway
     30,000/s      11,583 s  =   0.13 days      migration cannot finish in time
      1,000/s     347,484 s  =   4.02 days      tight; one paused run loses it
        100/s   3,474,836 s  =  40.2  days      workable
         45/s   7,721,859 s  =  89.4  days      the ~90-day figure above

  The 30,000 TPS write rate is transaction throughput; the id-allocation rate is
  the subset of those that INSERT a new row, and it is the only rate this formula
  takes. Conflating the two overstates the emergency by three orders of magnitude.

  The alert threshold: 100,000,000 remaining at 45 ids/s = 25.7 days of warning.
```

**Put simply.** "gh-ost's runtime is just the row count divided by how fast it is allowed to copy, and every throttle you set to protect production shows up directly as a longer migration."

**Walk one example.** The observed migration, back-solved:

```
  1.8B rows copied in 3.2 h

    copy rate      1.8e9 / (3.2 x 3600 s)      = 156,250 rows/s
    data rate      500 GB / (3.2 x 3600 s)     =      44.4 MB/s
    chunks         1.8e9 / chunk-size 2000     =   900,000 chunks
    per chunk      3.2 h / 900,000             =      12.8 ms

  estimate vs actual
    replica test at 30K TPS    4.5 h
    executed at ~15K TPS       3.2 h        -> 28.9% faster
```

Halving the concurrent write load cut the migration by 29%, not 50% — the chunk copy itself is unchanged, and only the binlog-replay and `--max-load` pausing got cheaper. That asymmetry is worth internalizing before promising a schedule: running in the quiet window helps materially, but it does not scale the whole job down with the traffic.

**Why 12.8 ms per chunk is the number to watch.** Each chunk is one short transaction holding locks on 2,000 rows; at 12.8 ms, concurrent queries see a lock they can wait out without noticing. Raise `--chunk-size` to 20,000 to finish sooner and the per-chunk lock stretches toward 128 ms, which is long enough to surface as p99 latency on a 30,000 TPS table. The chunk size trades total migration duration against the tail latency of everything running alongside it — the same lock-duration tradeoff the batched backfill in Section 6 makes.
