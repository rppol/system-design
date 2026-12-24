# Backup, Recovery, and Disaster Recovery

> **See also:** [Logging, Recovery and Checkpointing](../logging_recovery_and_checkpointing/logging_recovery_and_checkpointing.md) (the WAL rules, ARIES redo and undo, checkpoints and group commit); [Temporal and Bitemporal Data](../temporal_and_bitemporal_data/temporal_and_bitemporal_data.md) (valid time vs transaction time, SQL:2011 periods and as-of queries); [Design a Metrics Platform](../case_studies/design_metrics_platform/design_metrics_platform.md) (case study: the TSDB storage layer, head block and WAL, chunk codec, postings index, compaction).

## 1. Concept Overview

Backup and recovery is the discipline of ensuring that a database's data can be restored to a consistent, known-good state after a failure. The failure modes span a wide spectrum: disk failure, operator error (accidental DROP TABLE), software bugs, datacenter disasters, and ransomware. Each requires a different recovery approach. The key metrics are RPO (Recovery Point Objective — how much data loss is acceptable) and RTO (Recovery Time Objective — how long can the service be unavailable).

A streaming replica is not a backup. `DROP TABLE` replicates instantly to all replicas. A true backup is a point-in-time copy that is stored separately and can survive any failure affecting the primary.

---

## 2. Intuition

Backups are like insurance policies: boring and costly to maintain, catastrophic to discover you don't have when you need them. A replica is a live copy of the database — if the original burns down, so does the replica (logically speaking). A backup is a snapshot stored somewhere safe that represents the database as it was at a specific point in time. Recovery is the process of using that snapshot, possibly combined with subsequent logs, to reconstruct any desired point in time.

---

## 3. Core Principles

**RPO and RTO are business requirements**: Engineering chooses techniques to meet them; business defines the acceptable values. Before designing a backup strategy, get explicit answers: how many minutes of data loss is acceptable? How many hours of downtime?

**3-2-1 backup rule**: 3 copies, 2 different media types, 1 offsite. For databases: primary (online), replica (different AZ), cold backup in object storage (S3, GCS) — different datacenter.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph rule["3-2-1: 3 copies, 2 media types, 1 offsite"]
        Primary(["Copy 1: Primary<br/>online, disk"])
        Replica(["Copy 2: Replica<br/>different AZ, disk"])
        S3@{ icon: "logos:aws-s3", form: "square", label: "Copy 3: S3 / GCS<br/>offsite", pos: "b", h: 44 }
    end

    Primary -->|"same media"| Replica
    Primary -.->|"different media,<br/>different datacenter"| S3

    class Primary train
    class Replica frozen
```

The rule made concrete for databases: the online primary and an AZ-local replica are copies 1 and 2, both on disk media in the same region, while the object-storage backup is copy 3 on a different medium in a different datacenter — the only one of the three that survives a full-region failure.

**Backups must be tested**: An untested backup has unknown reliability. Restore drills catch encoding issues, permission problems, and software version mismatches before they occur at 3 AM.

**WAL archiving enables PITR**: Base backup + all WAL since that backup = the ability to replay the database to any point in time. This is the foundation of PostgreSQL point-in-time recovery.

---

## 4. Types / Architectures / Strategies

| Backup Type | Mechanism | Lock? | Size | RTO |
|-------------|-----------|-------|------|-----|
| Logical (pg_dump) | SQL/COPY output | No | Compressed | Hours |
| Physical base | Raw file copy (pg_basebackup) | No | Full DB | Minutes |
| WAL archiving | Continuous WAL segment archive | No | Incremental | Minutes |
| PITR | Base backup + WAL replay | No | Full + WAL | Minutes |
| Snapshot (cloud) | Storage volume snapshot | No | Full disk | Minutes |
| Percona XtraBackup | Hot physical backup MySQL | No | Full DB | Minutes |

---

## 5. Architecture Diagrams

**PostgreSQL PITR Architecture**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Primary(["Primary DB"])

    subgraph cont["Continuous Operation"]
        Replica(["Streaming replica<br/>HA, not backup"])
        WALG["WAL-G / pgBackRest"]
        S3@{ icon: "logos:aws-s3", form: "square", label: "S3 / GCS<br/>bucket", pos: "b", h: 44 }
        WALSeg["WAL segments<br/>16MB, continuous"]
        BaseBkp["Base backup<br/>weekly / daily"]
    end

    subgraph rec["Recovery (PITR)"]
        Restore["1: restore base backup<br/>to new server"]
        Cfg["2: set recovery_target_time"]
        Replay["3: start PostgreSQL,<br/>replay WAL to target"]
        Promoted(["4: promote<br/>to primary"])
    end

    Primary -->|"WAL stream"| Replica
    Primary -->|"WAL archiving"| WALG
    WALG --> S3
    S3 --> WALSeg
    S3 --> BaseBkp
    BaseBkp -.-> Restore
    Restore --> Cfg --> Replay --> Promoted

    class Primary,Promoted train
    class Replica frozen
    class WALSeg,BaseBkp base
    class WALG,Cfg,Replay mathOp
    class Restore req
```

The primary streams WAL continuously to a replica for HA and separately archives WAL to object storage via WAL-G/pgBackRest; recovery restores the latest base backup, replays archived WAL to a target timestamp, and promotes. RPO is roughly the time since the last archived WAL segment (typically seconds); RTO is base-backup restore time plus WAL replay time (typically 30 minutes to 4 hours).

<!-- clip replay-stops-before-the-drop -->

**WAL-G Backup Flow**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    PG(["PostgreSQL"])

    subgraph cont2["Continuous"]
        Seg["WAL segments<br/>16MB, every few min"]
        Push["wal-g wal-push"]
    end

    subgraph daily["Daily"]
        BPush["wal-g backup-push"]
    end

    S3b@{ icon: "logos:aws-s3", form: "square", label: "S3 / GCS<br/>bucket", pos: "b", h: 44 }

    subgraph restore["Restore: PITR to 2h ago"]
        Fetch["wal-g backup-fetch LATEST"]
        Local["restore base backup<br/>locally"]
        WFetch["wal-g wal-fetch segment<br/>on demand"]
        Replay2["replay WAL to target,<br/>then promote"]
    end

    PG -->|"WAL segments"| Seg --> Push --> S3b
    PG -.->|"daily base backup"| BPush --> S3b
    S3b --> Fetch --> Local --> Replay2
    S3b --> WFetch --> Replay2

    class PG train
    class Seg,Push,BPush mathOp
    class Fetch,WFetch,Local req
    class Replay2 train
```

WAL segments stream to S3/GCS continuously as they fill (every few minutes under write load) while a full base backup is pushed daily; restoring to two hours ago fetches the latest base backup plus the WAL segments needed to replay forward to the target time, then promotes.

**Backup Verification**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Start(["weekly trigger"]) --> Pull["1: pull latest<br/>base backup from S3"]
    Pull --> Replay3["2: replay WAL to<br/>latest segment"]
    Replay3 --> Checksum["3: checksum query<br/>vs primary"]
    Checksum --> Smoke["4: application<br/>smoke tests"]
    Smoke --> Check{"5: failure or<br/>mismatch?"}
    Check -->|"yes"| Alert["alert PagerDuty"]
    Check -->|"no"| Decom(["6: decommission<br/>test instance"])
    Alert --> Decom

    class Start io
    class Pull,Replay3 req
    class Checksum,Smoke,Check mathOp
    class Alert lossN
    class Decom io
```

The weekly restore drill pulls the latest base backup, replays WAL to the newest archived segment, checksums against the primary, and runs smoke tests before deciding whether to alert on failure; the test instance is torn down either way.

---

## 6. How It Works — Detailed Mechanics

### pg_dump (Logical Backup)

```bash
# Full database dump in custom format (pg_restore can reorder and parallelize it).
# A comment after a trailing backslash ends the command, so comments go above it.
# zstd:6 compresses faster than gzip at a similar ratio (PostgreSQL 16+).
pg_dump \
    --host=localhost \
    --port=5432 \
    --username=postgres \
    --dbname=mydb \
    --format=custom \
    --compress=zstd:6 \
    --no-password \
    --file=/backups/mydb_$(date +%F).dump

# Parallel dump: directory format with 4 worker processes
pg_dump \
    --dbname=mydb \
    --format=directory \
    --jobs=4 \
    --file=/backups/mydb_dir_$(date +%F)/

# Restore with 4 parallel workers
pg_restore \
    --host=new-server \
    --port=5432 \
    --username=postgres \
    --dbname=mydb \
    --jobs=4 \
    /backups/mydb_$(date +%F).dump

# Time for 100GB database:
#   pg_dump: 20-60 minutes (depends on I/O)
#   pg_restore: 30-90 minutes (index rebuilding)
# Limitation: no PITR (only restores to dump time)
```

### WAL-G (Physical Backup with PITR)

```bash
# WAL-G configuration (environment variables or config file)
export WALG_S3_PREFIX=s3://my-db-backups/postgres/production
export AWS_REGION=us-east-1
export PGHOST=localhost
export PGPORT=5432
export PGUSER=postgres

# Configure PostgreSQL to archive WAL to WAL-G:
# postgresql.conf:
#   archive_mode = on
#   archive_command = 'wal-g wal-push %p'
#   wal_level = replica

# Take base backup:
wal-g backup-push /var/lib/postgresql/19/main
# Creates a compressed backup in S3 (encrypted too, if a key is set)

# List available backups:
wal-g backup-list

# Restore to specific point in time:
# 1. Stop PostgreSQL
# 2. Clear data directory
rm -rf /var/lib/postgresql/19/main/*
# 3. Restore base backup
wal-g backup-fetch /var/lib/postgresql/19/main LATEST
# 4. Configure recovery (append: backup-fetch restored the old auto.conf settings)
cat >> /var/lib/postgresql/19/main/postgresql.auto.conf << EOF
restore_command = 'wal-g wal-fetch "%f" "%p"'
recovery_target_time = '2025-12-01 14:30:00 UTC'
recovery_target_action = 'promote'
EOF
# 5. Create recovery signal file
touch /var/lib/postgresql/19/main/recovery.signal
# 6. Start PostgreSQL — it replays WAL and stops at target time
pg_ctl start -D /var/lib/postgresql/19/main
```

### pgBackRest (Enterprise-Grade Backup Tool)

```ini
# /etc/pgbackrest/pgbackrest.conf

[global]
repo1-type=s3
repo1-path=/var/lib/pgbackrest
repo1-s3-bucket=my-backups
repo1-s3-endpoint=s3.us-east-1.amazonaws.com
repo1-s3-region=us-east-1
repo1-s3-key=...
repo1-s3-key-secret=...
# Keep the last 4 full and 7 differential backups.
# Comments go on their own line: pgBackRest does not strip inline comments.
repo1-retention-full=4
repo1-retention-diff=7

# Encryption
repo1-cipher-type=aes-256-cbc
repo1-cipher-pass=supersecretpassword

[mydb]
pg1-path=/var/lib/postgresql/19/main
pg1-user=postgres
```

```bash
# Full backup:
pgbackrest --stanza=mydb backup --type=full

# Differential backup (since last full):
pgbackrest --stanza=mydb backup --type=diff

# Incremental backup (since last any backup):
pgbackrest --stanza=mydb backup --type=incr

# Restore to specific time (--target needs --type=time):
pgbackrest --stanza=mydb restore \
    --type=time \
    --target="2025-12-01 14:30:00" \
    --target-action=promote
```

pgBackRest 2.60.0 (October 18, 2026) checks page checksums during restore. If any restored file has an invalid page checksum, the restore stops with an error and leaves the cluster incomplete, so it must run again. `expire` also refuses to run when the oldest retained backup would contain checksum errors, which blocks WAL expiration in that repository. `checksum-page-error=n` turns both into warnings. A backup with a checksum error is a corrupt page you copied, so fix the source page and take a new full backup rather than switching the check off.

### Percona XtraBackup (MySQL Hot Backup)

```bash
# Install Percona XtraBackup
apt install percona-xtrabackup-84

# Full backup (hot — no table locks)
xtrabackup \
    --user=backup_user \
    --password=... \
    --host=localhost \
    --backup \
    --target-dir=/backups/full_$(date +%F_%H%M)

# Prepare backup (apply redo log — makes it consistent)
xtrabackup \
    --prepare \
    --target-dir=/backups/full_2025-12-01_1400

# Restore
# 1. Stop MySQL
# 2. Clear data directory
rm -rf /var/lib/mysql/*
# 3. Restore
xtrabackup \
    --copy-back \
    --target-dir=/backups/full_2025-12-01_1400
chown -R mysql:mysql /var/lib/mysql
# 4. Start MySQL

# Incremental backup:
xtrabackup \
    --backup \
    --target-dir=/backups/incr_$(date +%F_%H%M) \
    --incremental-basedir=/backups/full_2025-12-01_1400
```

### RPO and RTO Definitions and Testing

```
RPO (Recovery Point Objective):
  Definition: Maximum acceptable data loss measured in time
  Measurement: How old is the most recent recovery point?

  With async replication:         RPO = replication lag (seconds to minutes)
  With WAL archiving:             RPO = time since last archived segment (seconds to minutes)
  With synchronous replication:   RPO = 0 (no committed data loss)
  With daily pg_dump:             RPO = up to 24 hours

RTO (Recovery Time Objective):
  Definition: Maximum acceptable downtime (from failure detection to service restoration)
  Measurement: Time from failure event to full service restoration

  Streaming replica promotion:    RTO = 15-30 seconds (Patroni)
  WAL-G PITR restore (100GB):     RTO = 30-90 minutes (restore + WAL replay)
  pg_dump restore (100GB):        RTO = 60-180 minutes
  Cloud snapshot restore:         RTO = 10-30 minutes

Testing RPO and RTO:
  - Simulate failure: terminate primary, stop archiving at a specific WAL segment
  - Measure: when is the last recoverable point? Calculate RPO.
  - Execute recovery procedure and time it: from failure notification to service restored = RTO
  - Do this quarterly with production-size data; document results; compare against SLA
```

**In plain terms.** "RPO looks backwards from the failure and asks how much work you lost; RTO looks forwards from the failure and asks how long you were down. They are two different axes, and no single technique optimizes both."

The two metrics fail independently, which is the part teams get wrong. A daily `pg_dump` restored in 20 minutes has an excellent RTO and a catastrophic RPO. A synchronous replica has a perfect RPO and does nothing for an accidental `DROP TABLE`. This is why production systems run two mechanisms, not one.

| Symbol | What it is |
|--------|------------|
| RPO | Data loss budget, measured in **time**. "We can afford to lose the last N minutes of writes" |
| RTO | Downtime budget, measured in **time**. "We can afford to be unavailable for N minutes" |
| recovery point | Timestamp of the newest data you can actually restore to — sets your real RPO |
| archive interval | How often WAL segments reach object storage. Worst-case RPO equals this interval |
| replication lag | Seconds a replica trails the primary. Worst-case RPO for a replica-based recovery |

**Walk one example.** The same failure at 14:37, under four different strategies:

```
  failure at 14:37

  strategy               last recovery point    RPO (data lost)    RTO (downtime)
  daily pg_dump 02:00        02:00                12h 37m           60-180 min
  WAL archive, 5 min lag     14:32                    5m             30-90 min
  async replica, 3s lag      14:36:57                 3s              15-30 s
  sync replication           14:37:00                 0               15-30 s

  Note the ordering flips: pg_dump has the worst RPO AND the worst RTO,
  but sync replication -- best on both -- still cannot undo a DROP TABLE,
  because the DROP is replicated too. Only the WAL archive can rewind.
```

**Why "average data loss" is the wrong number.** With a daily backup, failures are uniformly likely across the day, so the *average* loss is 12 hours — but RPO is a worst-case commitment, and the worst case is 24 hours minus a second. Compliance and SLA language always means the worst case. Quoting the average is how a team promises "about half a day" and then explains a full day to an auditor.

### Restore Time Is Size Divided by Throughput

```
  restore_time  = backup_size / restore_throughput
  replay_time   = wal_window / wal_replay_rate
  RTO           = detection + restore_time + replay_time + promotion + verification
```

**What the formula is telling you.** "Your recovery time is set by physics — how many bytes you must move and how fast the pipe moves them — plus however long the database needs to catch up afterward."

Every RTO improvement is therefore an attack on one of two quantities: fewer bytes to restore, or a shorter WAL window to replay. Tuning anything else is decoration.

| Symbol | What it is |
|--------|------------|
| `backup_size` | Bytes of the base backup, compressed as stored in S3 |
| `restore_throughput` | Sustained MB/s from object storage to the target disk. Usually the binding constraint |
| `wal_window` | Wall-clock time between the base backup and the recovery target — the WAL that must be replayed |
| `wal_replay_rate` | How much WAL-time the recovering server replays per minute of real time. Faster than 1:1 because replay skips planning and concurrency |
| `detection` / `promotion` | Human and orchestration time. Small, but not zero, and often forgotten in RTO math |

**Walk one example.** The 200GB case-study database restoring from S3:

```
  restore
    200 GB = 204,800 MB     at 200 MB/s   ->  1024 s  = 17.07 min
    200 GB = 204,800 MB     at 190 MB/s   ->  1078 s  = 17.97 min   (the observed 18 min)

  replay
    3 h of WAL = 180 min of WAL-time
    replayed in 8 min of real time        ->  22.5 min of WAL per minute

  total
    18 min restore  +  8 min replay       =  26 min   vs 30 min RTO target
```

The replay rate of 22.5:1 is the number worth remembering: a recovering PostgreSQL chews through roughly 22 minutes of history per minute of real time, so a 24-hour WAL window costs about 64 minutes of replay all by itself. That single figure decides your base-backup frequency.

**Walk the base-backup frequency tradeoff.** At the same 22.5:1 replay rate:

```
  base backup every    WAL window     replay time     + 18 min restore = RTO
       24 h              24 h          64.0 min            82.0 min
       12 h              12 h          32.0 min            50.0 min
        4 h               4 h          10.7 min            28.7 min
        1 h               1 h           2.7 min            20.7 min
```

Backing up every 4 hours, six times a day instead of once, cuts replay from 64 minutes to 11 and is what brings the total under a 30-minute SLA. The cost is six times the base-backup storage and six times the daily backup I/O — which is exactly the tradeoff the retention policy below is negotiating.

### Full Versus Incremental Sizing

```
  incremental_size  ~=  full_size x daily_change_rate
  weekly_storage    =  full_size + 6 x incremental_size      (1 full + 6 incrementals)
  restore_volume    =  full_size + sum(incrementals in the chain)
```

**Stated plainly.** "An incremental backup stores only what changed since the last one, so weekly storage collapses toward the size of a single full copy — but restore has to stack the whole chain back up again."

| Symbol | What it is |
|--------|------------|
| `daily_change_rate` | Fraction of the database modified per day. Churn, not write volume — rewriting the same row twice counts once |
| `incremental_size` | Bytes a single incremental backup occupies |
| `restore_volume` | Total bytes read to rebuild the target — full plus every incremental after it |
| `repo1-retention-full=4` | pgBackRest keeps 4 full backups; older fulls and their dependent WAL age out together |
| `--type=diff` vs `--type=incr` | Differential is since the last **full**; incremental is since the last backup **of any type**. Diff restores read 2 files, incr reads the whole chain |

**Walk one example.** A 200GB database, one full plus six incrementals per week:

```
  churn/day   incr size    7 fulls      1 full + 6 incr     storage saved
     2%         4.0 GB     1400 GB          224.0 GB            84.0%
     5%        10.0 GB     1400 GB          260.0 GB            81.4%
    10%        20.0 GB     1400 GB          320.0 GB            77.1%
    20%        40.0 GB     1400 GB          440.0 GB            68.6%

  restore cost at 5% churn, 190 MB/s
    newest full only        200 GB   ->  17.96 min
    full + 6 incrementals   260 GB   ->  23.35 min     (+30% bytes, +5.4 min)
```

Storage savings stay above two-thirds even at 20% daily churn, which is why incrementals are close to free on the storage axis. The bill arrives on the RTO axis: restoring at the end of the chain reads 30% more bytes and takes 5.4 minutes longer than restoring the day a full was taken.

**Why the chain length is a reliability question, not just a speed one.** A differential restore needs two artifacts intact; a six-deep incremental chain needs seven, and any single corrupt link makes every backup after it unrestorable. This is the real reason retention policies pin a full-backup cadence rather than running incrementals indefinitely — and the reason the best-practice list warns never to delete old base backups by hand, since a manual deletion can silently orphan every incremental that depends on it.

### PostgreSQL 17 Native Incremental Backup (`summarize_wal`, `pg_combinebackup`)

Before PostgreSQL 17, block-level incrementals needed a third-party tool (pgBackRest, WAL-G delta backups, Barman with rsync). PostgreSQL 17 ships them in core with three pieces:

| Piece | What it does |
|-------|--------------|
| `summarize_wal = on` | Starts the `walsummarizer` background process. It reads WAL as it is written and records, per relation fork, which 8KB blocks changed in each LSN range. Summary files live in `pg_wal/summaries/`. Default `off`; the server refuses to start with it on when `wal_level = minimal` |
| `wal_summary_keep_time` | How long summaries are kept. Default 10 days. An incremental can only be taken against a prior backup whose start LSN is still covered by summaries |
| `pg_basebackup --incremental=<prior backup_manifest>` | The server reads the prior backup's manifest, finds its start LSN, unions the WAL summaries since then, and sends only the changed blocks. A relation file becomes `INCREMENTAL.<relfilenode>` (changed blocks plus the file's truncation length); non-relation files are sent whole |
| `pg_combinebackup full incr1 incr2 -o /restore/data` | Rebuilds a synthetic full data directory from a full backup and its chain of incrementals. It takes the newest copy of each block. It also checks that each incremental was taken from the backup before it, and stops with an error when a link of the chain is missing. The output is what you start the server on. `--clone` and `--copy-file-range` use filesystem reflinks; `-k`/`--link` (PostgreSQL 18) hard-links unchanged files |

```bash
# postgresql.conf on the primary (or a standby; both can summarize)
summarize_wal = on
wal_summary_keep_time = '14d'          # must cover the longest gap between backups

# Sunday full, then daily incrementals, each against the previous manifest
pg_basebackup -D /bk/full_sun -c fast -X stream
pg_basebackup -D /bk/incr_mon --incremental=/bk/full_sun/backup_manifest -X stream
pg_basebackup -D /bk/incr_tue --incremental=/bk/incr_mon/backup_manifest -X stream

# Restore: combine the chain, then start (plus restore_command for PITR past incr_tue)
pg_combinebackup /bk/full_sun /bk/incr_mon /bk/incr_tue -o /pgdata --clone
```

```
  file-level incremental (copy any 1GB segment file that changed)
  orders.1  [x.......................................]  1 block of 131,072 changed -> 1024 MB
  block-level incremental (PostgreSQL 17 WAL summaries)
  orders.1  [x.......................................]  1 block changed            ->  8 KB
```

PostgreSQL splits each relation into 1GB segment files of 131,072 blocks. A file-level tool that sees one changed block re-copies the whole segment; WAL summaries let the server send the single 8KB block. On a 1TB database with 3% daily block churn, the native incremental is about 30GB. A file-level one can approach the full 1TB when updates scatter across every segment.

<!-- clip newest-copy-of-each-block-wins -->

Three limits shape the RTO tradeoff:

1. **Restore always runs `pg_combinebackup` first.** An incremental directory cannot be started. The combine step reads the full plus every incremental in the chain, so restore cost is the `restore_volume` formula above. With `--clone` on XFS or Btrfs, unchanged blocks are reflinked rather than copied, which removes most of the write cost.
2. **A gap in summaries breaks the next incremental.** If `summarize_wal` was off for a while, or `wal_summary_keep_time` expired summaries older than the prior backup's start LSN, `pg_basebackup --incremental` fails. The fix is to take a new full.
3. **It is not PITR on its own.** A combined backup is consistent at its end LSN. Recovery to a later time still needs the archived WAL and `restore_command`, as with any base backup.

pgBackRest (block incremental with `repo1-block=y` and `repo1-bundle=y`, since 2.46) and WAL-G stay useful for what core does not ship: object-storage targets, retention policies, encryption, and parallel delta restore. Core incrementals replace the tool only when the backup target is a filesystem and a team writes its own retention.

### Backup Encryption

```bash
# WAL-G with libsodium (XChaCha20-Poly1305 secretstream).
# The key is 32 random bytes; base64 tells WAL-G how to decode the variable.
export WALG_LIBSODIUM_KEY_TRANSFORM=base64
export WALG_LIBSODIUM_KEY="$(openssl rand -base64 32)"   # store it in Vault, not here

# AWS: use S3 server-side encryption (SSE-S3 or SSE-KMS) as additional layer
# GCS: default encryption at rest; customer-managed keys via CMEK
```

```ini
# pgBackRest with AES-256-CBC (pgbackrest.conf).
# Load the passphrase from Vault or Secrets Manager. pgBackRest also reads
# PGBACKREST_REPO1_CIPHER_PASS from the environment.
repo1-cipher-type=aes-256-cbc
repo1-cipher-pass=CHANGE_ME
```

---

## 7. Real-World Examples

**GitLab** (January 31, 2017): while fixing replication lag, an engineer ran `rm -rf` on the data directory of the primary (db1) when he meant the secondary (db2). Every backup layer then failed. The nightly `pg_dump` had been failing silently because it ran the 9.2 binary against a 9.6 server, and the failure emails were rejected by DMARC. Azure disk snapshots were not enabled for the database servers, and the S3 backup bucket was empty. The restore came from an LVM snapshot taken about 6 hours earlier for staging. About 6 hours of data were lost and recovery took about 18 hours. GitLab published the postmortem, and its main fix was to own and test restores, not only backups.

**Heroku**: built WAL-E, the WAL-archiving tool that WAL-G replaced, to run continuous archiving and PITR for its hosted PostgreSQL fleet. Every Heroku Postgres database is a base backup plus a stream of WAL in object storage, and new followers and forks are made by restoring from that archive.

**Amazon RDS**: automated backups take a daily storage snapshot and upload transaction logs to S3 about every 5 minutes, so the latest restorable time is usually about 5 minutes behind. Retention is 1 to 35 days. A point-in-time restore always creates a new instance, so the RTO includes DNS and connection-string changes as well as the WAL replay.

---

## 8. Tradeoffs

| Method | RPO | RTO | Storage | Complexity |
|--------|-----|-----|---------|------------|
| pg_dump daily | 24 hours | Hours | Low | Low |
| WAL archiving (WAL-G) | Seconds | 30-90 min | Medium | Medium |
| Streaming replica | Seconds | 15-30s | Full DB | Medium |
| Cloud snapshot | 5-60 min | 10-30 min | Full disk | Low |
| Synchronous rep. | 0 | 15-30s | Full DB | Medium |
| Multi-region active | 0 | 0 | 2× DB | Very High |

---

## 9. When to Use / When NOT to Use

**Use pg_dump** for: small databases (< 100GB), selective table restores, cross-version migrations, schema-only exports, periodic archival copies for audit.

**Use WAL archiving (WAL-G / pgBackRest)** for: any production database where RPO < 1 hour and data must survive disk failure. This should be the standard for all production PostgreSQL.

**Use streaming replication** for: HA and read scaling. Not as a backup — DO replicate drop/truncate.

**Never rely solely on snapshots**: cloud volume snapshots are consistent at a point in time but are stored in the same cloud region. Region failure destroys both DB and snapshot.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Start(["choosing a<br/>backup method"]) --> Q1{"small DB, or need<br/>selective table restore?"}
    Q1 -->|"yes"| PgDump["pg_dump<br/>logical backup"]
    Q1 -->|"no"| Q2{"production, RPO<br/>under 1 hour?"}
    Q2 -->|"yes"| WalG["WAL-G / pgBackRest<br/>WAL archiving + PITR"]
    Q2 -->|"no"| Q3{"only need HA<br/>or read scaling?"}
    Q3 -->|"yes"| Stream["streaming replication<br/>not a backup"]
    Q3 -->|"no"| Snap["cloud snapshot only<br/>same-region risk"]

    class Start io
    class Q1,Q2,Q3 mathOp
    class PgDump req
    class WalG train
    class Stream frozen
    class Snap base
```

Backup-method selection as a decision chain: small databases or selective-restore needs point to logical pg_dump; production systems needing sub-hour RPO and disk-failure survival point to WAL-based PITR; and streaming replication or a lone snapshot are HA/DR tools, not backups, since a replicated DROP TABLE or a region failure takes them down too.

---

## 10. Common Pitfalls

**"We have replicas" mistaken for "we have backups"**: A team drops a large table in production. The DROP TABLE replicates to all replicas within milliseconds. No backup was taken. All data is gone. There is no recovery. Fix: WAL archiving with retention, so you can replay WAL to the point before the DROP TABLE.

**Backup exists, restore was never tested**: Six months after setting up WAL-G, a disk failure requires recovery. The team discovers the backup configuration has a permission error — WAL segments were never actually uploaded to S3. The backup is empty. Fix: automated weekly restore tests that alert on failure.

**RPO/RTO defined by engineering, not by business**: The team sets up WAL archiving, assuming RPO = minutes is fine. After a failure, the business discovers they lost 8 minutes of payment transactions. Compliance requires RPO = 0 for payment data. Fix: RPO and RTO requirements must come from business stakeholders and compliance before the backup strategy is designed.

**Backup encryption key in the backup**: Team encrypts backups and stores the key in the backup directory alongside the backup. Ransomware encrypts both the database and the backup. Neither is accessible without the key. The key is gone with everything else. Fix: encryption keys in a separate system (Vault, AWS KMS, AWS Secrets Manager); the key must survive independent of the database and backups.

**Long PITR replay during RTO window**: A 5TB database whose last base backup is 30 hours old, so it has about 30 hours of WAL to replay. Base backup restore takes 45 minutes with a parallel restore at about 1.9 GB/s (at 200 MB/s it would take about 7 hours); at a replay rate near 20:1, WAL replay takes another 90 minutes. Total RTO = 2.25 hours, exceeding the 1-hour SLA. Fix: use streaming replication as primary HA (15-30s RTO); WAL archiving as backup (high-RPO recovery scenario). Or: take base backups more frequently (every 4 hours) to reduce WAL replay window.

**Weak pgBackRest subkey survives the upgrade**: pgBackRest before 2.59.3 did not check for an error when it generated random data for encryption, so a repository can hold a weak subkey (six or more zero bytes, per the October 4, 2026 security notice). A weak subkey in `archive.info` exposes all WAL in the repository; one in `backup.info` exposes every backup. The team upgrades to 2.59.3 and assumes it is fixed, but the upgrade does not replace an existing subkey, and diff and incr backups keep using their full backup's subkey. Fix: run the notice's check script against each encrypted repository; if a subkey is weak, create the stanza in a new repository, take a new full backup there, and keep the old repository only until its backups age out of retention.

**Put simply.** "The SLA is a budget, the recovery steps are line items, and this team overspent before they finished the first two lines."

| Symbol | What it is |
|--------|------------|
| SLA | The RTO commitment made to the business — the total the line items must fit inside |
| restore line item | Base-backup restore time, `backup_size / restore_throughput` |
| replay line item | WAL replay time — the term that grows with the age of the base backup |
| overspend | Total minus SLA. Negative headroom, not a warning threshold |

**Walk one example.** The 5TB failure against a 1-hour SLA:

```
  SLA budget                              60 min
    base backup restore        45 min  ->  15 min remaining
    WAL replay                 90 min  -> -75 min remaining

  total                       135 min  =  2.25 h   ->  2.25x the SLA

  the replay line item alone (90 min) is 1.5x the entire budget
```

The diagnosis follows directly from which line item is larger. Restore is 45 minutes of byte movement for a 5TB database, even at about 1.9 GB/s, but replay — the bigger item — is entirely a function of how stale the base backup is, and that is a scheduling decision rather than a physical limit. Cutting the base-backup interval shrinks the 90 and leaves the 45 untouched, which is why it is the listed fix. The complementary fix, streaming replication at a 15-30 second RTO, does not shrink either line item; it avoids running this budget at all for the failure modes a replica can cover.

---

## 11. Technologies & Tools

| Tool              | DB           | Purpose                              |
|-------------------|--------------|--------------------------------------|
| WAL-G             | PostgreSQL   | WAL archiving + base backup to S3/GCS|
| pgBackRest        | PostgreSQL   | Enterprise backup with PITR, encryption|
| pg_dump           | PostgreSQL   | Logical backup (SQL/custom format)   |
| pg_basebackup     | PostgreSQL   | Physical base backup                 |
| pg_combinebackup  | PostgreSQL 17+ | Rebuilds a full from a native incremental chain |
| Percona XtraBackup| MySQL/Percona| Hot physical backup with PITR        |
| mydumper          | MySQL        | Fast parallel logical dump           |
| AWS RDS Automated | RDS/Aurora   | Managed PITR, 35-day retention       |
| AWS Backup        | Any on AWS   | Cross-service backup policy          |
| Barman            | PostgreSQL   | Backup and recovery manager          |
| Velero            | Kubernetes   | K8s PVC snapshot backup              |

---

## 12. Interview Questions with Answers

**Q: What is the difference between RPO and RTO and how do you test them?**
**Short:** RPO caps the maximum acceptable data loss window; RTO caps the maximum acceptable downtime to restore service.

RPO (Recovery Point Objective) is the maximum acceptable data loss measured in time: if RPO=1 hour, you can lose at most 1 hour of data. RTO (Recovery Time Objective) is the maximum acceptable service downtime from failure to full restoration. Testing RPO: stop WAL archiving or replication at a known time, wait, then simulate failure and check the timestamp of the most recent recoverable state. Testing RTO: execute the full recovery procedure (including failure detection, notification, and restoration) and measure elapsed time from failure event to service-restored state. Both tests must use production-sized data and production hardware to be meaningful. Run quarterly; document results; compare against SLA commitments.

**Q: Why is a streaming replica not a substitute for backups?**
**Short:** A replica copies destructive changes almost instantly, so only a point-in-time backup can undo them.

A streaming replica is a live copy of the primary database. Any data-destroying operation — `DROP TABLE`, `TRUNCATE`, a bug that `DELETE`s all rows — replicates to the replica within milliseconds. By the time the operator discovers the mistake, all replicas have the same corrupted or empty state. A backup, by contrast, captures the state at a specific point in time and does not change when the live database changes. PITR (point-in-time recovery) enables restoring to any moment before the destructive operation. Keep backups with retention long enough to detect and recover from logical errors (human mistakes typically discovered within days).

**Q: How does WAL archiving enable point-in-time recovery?**
**Short:** WAL archiving preserves every sequential change so a restored base backup can replay forward to any past moment.

WAL (Write-Ahead Log) records every change made to the database in sequential order. WAL archiving copies each 16MB WAL segment to object storage (S3, GCS) as it is filled. A base backup captures the full database files at a specific LSN (log sequence number). To recover to any point in time: (1) restore the base backup that precedes the target time, (2) configure PostgreSQL to fetch WAL segments from archive, (3) set `recovery_target_time` to the desired moment, (4) start PostgreSQL — it replays WAL records up to the target time, then promotes. This can recover to within seconds of any historical moment.

**Q: What is the difference between logical and physical backups?**
**Short:** Logical backups export portable SQL for selective restores; physical backups copy raw files for fast PITR.

Logical backups (`pg_dump`, `mysqldump`) export the database as SQL statements or structured data. They are portable (can restore to different hardware, OS, or PostgreSQL minor version), support selective restore (individual tables), and can restore to a different database name. They are slow to create and restore for large databases (> 100GB). Physical backups (`pg_basebackup`, XtraBackup, volume snapshots) copy the raw database files. They are faster to create (streaming copy) and restore, support PITR when combined with WAL archiving, but must be restored to an identical or compatible database version and storage layout. Use logical backups for migrations and selective restores; physical backups for production PITR recovery.

**Q: How do you verify that a backup is valid?**
**Short:** A backup is proven valid only through regular automated restore testing, never by assuming the backup job succeeded.

Automated restore testing: (1) Daily: verify that WAL segments are being successfully uploaded by checking the archive command exit code and monitoring S3 object counts vs expected WAL segment rate. (2) Weekly: restore the most recent base backup to an isolated test instance, replay WAL to the latest available segment, run `ANALYZE` to rebuild statistics, execute a suite of data integrity queries (row counts, checksum queries on critical tables), compare results against known-good values from the primary. Alert on any mismatch or restore failure. (3) Quarterly: execute a full DR runbook drill — simulate region failure, restore to a different region from S3, run smoke tests, measure RTO against SLA.

**Q: How does pg_dump handle transactions and consistency?**
**Short:** pg_dump reads a REPEATABLE READ snapshot taken at start time, so writes committed during the dump are excluded.

`pg_dump` takes a consistent snapshot of the database by starting a transaction with `REPEATABLE READ` isolation before reading any data. This transaction snapshot ensures that all tables are read as of the same moment, even if the dump takes an hour to complete. Active writes during the dump are not captured in the snapshot — they are committed after the dump's snapshot time, and will not appear in the restored database. This is intentional: `pg_dump` produces a consistent point-in-time snapshot without interrupting write traffic. For a 100GB database, the dump takes 20–60 minutes; the snapshot point is the moment the `pg_dump` command started.

**Q: What is pgBackRest's advantage over WAL-G?**
**Short:** pgBackRest's delta restores and built-in parallel restore make it faster than WAL-G for very large databases.

Both WAL-G and pgBackRest provide PITR-capable PostgreSQL backup to object storage. Key differences: (1) pgBackRest supports delta restores: `restore --delta` compares each file in the existing data directory with the backup manifest by checksum and copies only the files that differ, much faster for large databases. (2) pgBackRest has built-in parallel restore with configurable worker count. (3) pgBackRest supports standby backup, taking the backup from a replica to avoid primary I/O impact. (4) WAL-G is simpler to configure (environment variables) and has broader cloud storage support out of the box. For most use cases, either is appropriate. pgBackRest's delta restore is a significant advantage for databases > 1TB where full restore time would otherwise exceed the RTO. Also weigh maintainer bus factor: pgBackRest's author announced on April 27, 2026 that it was no longer maintained, and work resumed on May 18, 2026 only after AWS, Supabase, pgEdge, Tiger Data, Percona, and Eon.io agreed to fund it. Check who funds and reviews a backup tool before you bet the restore path on it.

**Q: How do you handle backup retention and storage costs?**
**Short:** Tiered retention moves aging backups to cheaper cold storage while WAL retention must cover the oldest kept full backup.

Tiered retention strategy: (1) Keep full backups for 7 days in standard S3 (high access, moderate cost). (2) After 7 days, transition to S3 Infrequent Access or Glacier Instant Retrieval (lower cost, slightly higher retrieval latency). (3) After 30 days, transition to Glacier Deep Archive (lowest cost, 12-hour retrieval — for compliance only). WAL segments: retain at least as long as the oldest full backup you want to use for PITR. If you keep full backups for 7 days, keep WAL for 8 days. pgBackRest `repo1-retention-full=4` keeps 4 full backups and automatically removes older backups and associated WAL. Regularly audit backup storage costs against your RTO/RPO requirements.

**Q: Can you start PostgreSQL directly on a PostgreSQL 17 incremental backup directory?**
**Short:** No; an incremental holds only changed blocks, so you first run pg_combinebackup over the full and every incremental to build a startable data directory.

No. A `pg_basebackup --incremental` directory holds `INCREMENTAL.*` files that carry only the blocks changed since the prior backup, so it is not a valid data directory. Restore runs `pg_combinebackup full incr1 ... incrN -o /pgdata`, which reads the whole chain and writes a synthetic full, and only then do you start the server (with `restore_command` if you need PITR past the last incremental's end LSN). The combine step is part of the RTO: on a 1TB database it reads the full plus every incremental, so a long chain adds minutes. Use `--clone` on XFS or Btrfs (reflinks, no data copy) or `-k`/`--link` on PostgreSQL 18 to cut the write cost, and rehearse the combine in restore drills because a missing link in the chain fails it outright.

**Q: Why would `pg_basebackup --incremental` fail even though the prior backup exists?**
**Short:** The server needs WAL summaries covering everything since the prior backup's start LSN; if summarize_wal was off or wal_summary_keep_time expired them, it refuses.

PostgreSQL 17 builds an incremental by unioning WAL summaries from the prior backup's start LSN to now, and those summaries exist only while `summarize_wal = on` and only for `wal_summary_keep_time` (default 10 days). If the summarizer was disabled for an hour, or the last full is 12 days old, the block map has a hole and the server cannot prove which blocks changed, so it errors rather than produce a silently incomplete backup. The same happens after a failover to a standby that was not summarizing. The fix is a new full backup. Set `wal_summary_keep_time` above the longest interval between a full and its last incremental, enable `summarize_wal` on every node that can become primary, and alert on the summarizer falling behind (`pg_get_wal_summarizer_state()`).

**Q: What is a DR runbook and what should it contain?**
**Short:** A DR runbook is a pre-written, regularly tested, offline-accessible step-by-step service recovery procedure.

A disaster recovery runbook is a step-by-step procedure document for restoring service after a catastrophic failure. It must be: (1) Written in advance, before the emergency. (2) Tested and updated regularly. (3) Accessible offline (not just in the production system that failed). Content: failure detection signals and thresholds; escalation procedure (who to call, in what order); step-by-step recovery commands (exact commands, not descriptions); DNS/load balancer update procedure; verification queries to confirm data integrity; rollback procedure if recovery fails; communication templates for status page and stakeholders. Time the drill to validate RTO assumptions. A runbook not executed in practice is unreliable.

**Q: How does Percona XtraBackup differ from mysqldump for MySQL backup?**
**Short:** XtraBackup copies InnoDB files hot without table locks, making it far faster than mysqldump for large databases.

`mysqldump` is a logical backup: it reads data from MySQL and writes SQL INSERT statements. It locks tables (with some options) or uses transactions for InnoDB consistency. It is slow for large databases (> 100GB can take hours) and creates large output files. Percona XtraBackup is a physical hot backup: it copies InnoDB data files directly from disk while MySQL is running, without taking table locks. It applies the InnoDB redo log during a `--prepare` phase to make the backup consistent. Results: XtraBackup is 5–10× faster for backup and restore of large databases, does not interrupt production writes, and supports incremental backups. Use XtraBackup for production MySQL backups; mysqldump for small databases and selective table restores.

**Q: What is the recovery model for AWS RDS and Aurora?**
**Short:** RDS and Aurora continuously back up to S3 and restore to a new instance at any second within the retention window.

AWS RDS automatically takes daily snapshots and continuously archives transaction logs to S3. RDS supports PITR to any second within the backup retention window (1–35 days). To restore: select the instance, choose "Restore to point in time," specify the target time — RDS creates a new instance and replays transaction logs to the specified moment. RTO for RDS PITR: 10–45 minutes depending on database size. Aurora has continuous backup to Aurora's shared storage layer; snapshots are taken by copying storage layer pointers (instantaneous, no performance impact). Aurora PITR restores to a new cluster. Both RDS and Aurora support cross-region snapshot copies for DR to a different region.

**Q: How do you perform a cross-version PostgreSQL upgrade with minimal downtime?**
**Short:** Logical replication to a new major-version server allows cutover with only a brief pause in writes, not full downtime.

Use logical replication for zero-downtime major version upgrades: (1) Set up a new PostgreSQL 19 server. (2) Create a logical publication on the PG 18 primary for all tables. (3) Create a logical subscription on the PG 19 server. (4) Wait for PG 19 to fully catch up (replication lag < 1 second). (5) Put the application in read-only mode briefly (or use traffic shaping to drain writes). (6) Wait for PG 19 lag to reach 0. (7) Update application database connection string to PG 19. (8) Remove the subscription and publication. Limitation: sequences. PostgreSQL 19 can publish them (`CREATE PUBLICATION ... FOR ALL SEQUENCES`, then `ALTER SUBSCRIPTION ... REFRESH SEQUENCES` at cutover), but a PG 18 publisher cannot, so on this upgrade you still copy each sequence value from PG 18 to PG 19 after writes stop and before cutover. Alternative: `pg_upgrade --link` or `--swap` (PG 18+), which finishes in seconds to minutes on a large cluster but still needs downtime while it runs.

**Q: How do you protect backups from ransomware that also compromises production credentials?**
**Short:** Isolating backups in a separate account with immutable storage stops compromised production credentials from destroying them.

Ransomware that steals production database credentials can reach and destroy backups stored in the same account, so backup isolation must be a first-class security control, not an afterthought. Store backups in a separate cloud account or subscription from production, with IAM policies that prevent the production service account from deleting or overwriting historical backups (S3 Object Lock in compliance mode, or a write-only IAM role for the backup uploader). Enable versioning and MFA-delete on the backup bucket so even a compromised write credential cannot purge existing objects. Combine this with air-gapped or offline copies for the most critical data, and test the restore path from the isolated account quarterly as part of the DR runbook. Treat the backup account's credentials as more sensitive than production's, since it is the last line of defense when production itself is compromised.

**Q: How do you encrypt backups and where should encryption keys be stored?**
**Short:** Encrypt client-side before upload and keep keys in a secrets system outside the backup path; pgBackRest repositories made before 2.59.3 may need a new repo.

Backup encryption uses an authenticated or strong symmetric cipher (WAL-G via libsodium XChaCha20-Poly1305, pgBackRest via aes-256-cbc) applied before or during upload to object storage, with the encryption key managed entirely outside the backup path. Storing the key in the same directory or bucket as the backup is a common mistake: ransomware or an attacker that reaches the backup also gets the key, making the encryption pointless. Keep keys in a dedicated secrets system (HashiCorp Vault, AWS KMS, AWS Secrets Manager) that the backup and restore jobs authenticate to separately from the storage layer, and enable automatic key rotation on a schedule independent of the backup cycle. Layer storage-level encryption (S3 SSE-KMS, GCS CMEK) on top of application-level encryption for defense in depth. Always verify that a restore using only the KMS-stored key succeeds end-to-end during routine restore drills. The tool's own key generation matters too: pgBackRest before 2.59.3 could write weak repository subkeys and salts, and upgrading does not replace them. Treat a subkey with six or more zero bytes as weak, then create the stanza in a new repository with a new full backup, because diff and incr backups reuse their full backup's subkey (pgBackRest security notice, October 4, 2026).

**Q: What went wrong in GitLab's January 2017 data loss incident and what fix did it drive?**
**Short:** GitLab's 2017 outage showed that untested backups are not real backups, since an rm -rf on the primary met a silently failing pg_dump, no disk snapshots and an empty S3 bucket.

GitLab's incident began when an engineer, fixing replication lag, ran `rm -rf` on the primary's data directory instead of the secondary's, and the only usable copy was an LVM snapshot taken about six hours earlier for staging. The team discovered during the actual outage that none of their several backup and replication mechanisms were verified as working, turning a routine mistake into roughly six hours of permanent data loss and an eighteen-hour recovery. The core lesson was that untested backups are not backups at all: the nightly `pg_dump` had been failing silently because a 9.2 binary ran against a 9.6 server, the failure emails were rejected by DMARC, Azure disk snapshots were off, and the S3 bucket was empty. GitLab responded by open-sourcing their incident review and building automated, alerting restore drills as a standing practice rather than a one-time setup step. The postmortem remains one of the most cited examples of why "we have backups" must be proven continuously, not assumed.

**Q: How do you choose backup frequency to bound your worst-case recovery time?**
**Short:** Taking base backups more often shortens the maximum WAL replay window, keeping worst-case recovery inside the RTO budget.

Base backup frequency directly caps the WAL replay window in a PITR recovery, so a database taking daily backups can require replaying up to 24 hours of WAL before it is usable again. For a 5TB database where a single base backup restore already takes 45 minutes at about 1.9 GB/s, a WAL replay that takes 90 minutes pushes total RTO to 2.25 hours, blowing past a 1-hour SLA even though nothing failed except the backup schedule itself. Taking base backups every 4 hours instead of daily bounds the maximum WAL replay to 4 hours' worth of changes, trading additional storage and network cost for a predictable, shorter recovery window. The right frequency is derived backwards from the RTO SLA: divide the acceptable recovery time budget between base-backup restore time and WAL replay time, then pick an interval that keeps replay within budget at worst case. Recalculate this interval whenever write volume grows, since WAL generation rate is what determines how much replay a given interval implies.

---

## 13. Best Practices

- **Test restores automatically and regularly** — a backup that has never been tested is a backup you cannot trust.
- **Archive WAL continuously** — archive_command must succeed on every segment or you will have gaps in PITR coverage.
- **Keep backups in a separate cloud account** — if ransomware compromises your production account, it should not reach your backup account.
- **Encrypt backups with externally stored keys** — keys in KMS or Vault; never alongside backups.
- **Define RPO and RTO before designing the backup strategy** — technical choices follow business requirements.
- **Never delete old base backups manually** — use retention policies in your backup tool; manual deletion risks removing WAL dependencies.
- **Monitor WAL archive success rate** — alert on any archive failure immediately; a silent failure means PITR coverage is broken.
- **Document the runbook and practice it** — the first time you execute a DR runbook should not be during an actual disaster.

---

## 14. Case Study

**Scenario**: A fintech startup has a 200GB PostgreSQL database with 50K TPS. Business requires RPO = 5 minutes, RTO = 30 minutes. Currently uses only pg_dump (daily backup). Last week's drill showed: daily pg_dump restores in 3 hours (violates RTO) and cannot recover to within the last 24 hours (violates RPO).

**New backup architecture**:

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Primary(["Primary DB<br/>200GB, 50K TPS"])

    subgraph c2["WAL-G continuous archiving"]
        WALPush["wal-g wal-push<br/>every 1-5 min"]
        S3wal@{ icon: "logos:aws-s3", form: "square", label: "S3 us-east-1<br/>WAL segments", pos: "b", h: 44 }
    end

    subgraph c3["Daily base backup"]
        Cron["02:00 UTC cron"]
        BackupPush["wal-g backup-push<br/>about 17 min for 200GB"]
    end

    subgraph c1["Streaming replication (HA)"]
        Patroni["Patroni failover"]
        Replica(["Replica<br/>async, lag under 5s"])
    end

    subgraph c4["Weekly restore test"]
        EC2@{ icon: "logos:aws-ec2", form: "square", label: "EC2", pos: "b", h: 44 }
        Verify{"checksum + row count<br/>match primary?"}
        Page["alert PagerDuty"]
        Terminate(["terminate instance"])
    end

    Primary --> WALPush --> S3wal
    Primary --> Cron --> BackupPush
    Primary --> Patroni --> Replica
    S3wal --> EC2
    BackupPush --> EC2
    EC2 --> Verify
    Verify -->|"no"| Page --> Terminate
    Verify -->|"yes"| Terminate

    class Primary train
    class Patroni,WALPush,Cron mathOp
    class Replica frozen
    class BackupPush req
    class Verify mathOp
    class Page lossN
    class Terminate io
```

Four independent components close the gap: Patroni promotes a replica in 15-30 seconds for hardware failure; WAL-G archives continuously for a 1-5 minute RPO; a daily 02:00 UTC base backup pushes the 200GB database at roughly 200MB/s, finishing in about 17 minutes; and a weekly restore drill on a fresh EC2 instance verifies checksums and row counts before alerting or tearing down. Retention keeps WAL for 14 days (twice the recovery window) and 7 full backups, transitioning WAL to S3 Infrequent Access after 7 days, which cuts the storage price of that WAL by about 45% ($0.0125 against $0.023 per GB-month in us-east-1).

**DR scenario test results**:
- Simulated: disk failure at 08:00 UTC, after WAL archiving had failed silently since 05:00
- Recovery target: latest archived WAL segment (05:00, 3 hours before the failure)
- Restore: 18 minutes (200GB from S3 to EC2)
- WAL replay: 8 minutes (3 hours of WAL, from the 02:00 base backup to 05:00, at ~22 minutes of WAL/minute)
- Total RTO: 26 minutes (< 30-minute target)
- Data loss: 3 hours (worst case; normal WAL archive lag = 1-5 minutes → RPO = 5 minutes met)
- Action item: add WAL archive failure alerting to catch the 3-hour gap scenario

**Read it like this.** "The drill met the RTO and missed the RPO, and each result has its own condition: the RTO holds only while the target lies a few hours after the base backup, and the RPO holds only while the archive pipeline is healthy."

| Symbol | What it is |
|--------|------------|
| RTO target | 30 minutes, met with 26 for a target 3 hours after the base backup. A target 24 hours after it needs 82 |
| RPO target | 5 minutes, met by a 1-5 minute archive lag in normal operation |
| silent archive failure | The 3-hour gap injected by the drill. Turns the RPO from 5 minutes into 3 hours with no alarm |
| headroom | Target minus actual. The number that says whether the result is a design or a coincidence |

**Walk one example.** Both budgets, side by side:

```
  RTO
    restore  200 GB from S3               18 min
    replay   3 h of WAL at 22.5:1       +  8 min
    total                                 26 min   vs 30 min target   ->  4 min spare

  RPO, archive pipeline healthy
    worst-case lag                       1-5 min   vs  5 min target   ->  met

  RPO, archive pipeline silently broken (the drill)
    data lost                              180 min vs  5 min target   ->  36x over
```

The RTO number is predictable: it is bytes over bandwidth plus the WAL since the base backup over a measured replay rate. With a daily base backup it passes 30 minutes when the target is more than about 4.5 hours after 02:00. The RPO number is less predictable: it holds only while `wal-push` keeps succeeding, and nothing in the architecture noticed when it stopped. A 36x miss produced by a component failing quietly is precisely the "backup exists, restore was never tested" pitfall wearing a different hat, which is why the action item is alerting rather than a faster pipeline.

**Where the 4 minutes of headroom actually go.** The 26-minute total counts restore and replay only. Detection, the decision to declare a disaster, instance provisioning, promotion, and application smoke tests all land in the same 30-minute budget in a real incident. Four minutes of spare capacity does not cover them, so this design meets its RTO only in the first hours after a base backup, and only when everything human happens at once. Both point to a base backup every hour or two instead of a daily one: the replay then takes 3 to 5 minutes.
