# Connection Pool Management

## 1. Concept Overview

A database connection is expensive: TCP handshake (~0.3ms), TLS negotiation (~1ms), PostgreSQL authentication + session init (~2–5ms) add up to ~5–10ms per connection. Under load, establishing a new connection per request would consume more time than many queries take. A connection pool maintains a pre-established set of connections that are checked out, used, and returned — amortizing the connection overhead across thousands of requests.

At production scale, connection pool sizing and configuration become critical: too few connections cause request queuing; too many connections overwhelm the database server (PostgreSQL: 5–10MB RAM per backend process, plus scheduling overhead). The right pool size is a function of your database server's CPU count, I/O characteristics, and application concurrency.

For sqlx pool configuration in Rust, see [Databases with sqlx and diesel](../../rust/databases_sqlx_and_diesel/databases_sqlx_and_diesel.md) in `rust/`.

---

## 2. Intuition

A connection pool is like a taxi fleet. Each taxi (connection) takes time to summon (connection setup). A pool pre-stations N taxis at the building (pre-established connections). When a passenger (request) arrives, they grab an available taxi instantly. When done, the taxi returns to the station. If all taxis are in use, new passengers wait. Too many taxis idle at the station waste space; too few and passengers queue.

---

## 3. Core Principles

**Pool sizing: small is better than large**: Counter-intuitively, larger pools beyond a certain point reduce throughput. The database processes queries using OS threads or processes. Beyond its concurrency capacity, additional simultaneous connections cause context switching and I/O wait overhead. The HikariCP documentation cites the formula: `(core_count × 2) + effective_spindle_count`.

**Connection validation**: A pooled connection may become invalid (network timeout, DB server restart, idle TCP RST). Pools validate connections before handing them out (test-on-borrow) or periodically (keep-alive heartbeat).

**Pool per service instance**: In Kubernetes with N pods each holding a pool of M connections, the database receives N×M simultaneous connections. With 100 pods and pool size 10, that is 1000 connections to PostgreSQL — which has a default max_connections=100. PgBouncer as a proxy is essential.

---

## 4. Types / Architectures / Strategies

| Layer | Technology | Role |
|-------|------------|------|
| Application pool | HikariCP, c3p0, | Per-application-instance pool |
| | DBCP2 | Java-managed connections |
| External proxy pool | PgBouncer | Multiplexes many app connections |
| | ProxySQL | to few DB connections |
| | Odyssey | |
| Pooling modes | Session pooling | 1 server conn per client session |
| (PgBouncer) | Transaction pooling | Server conn released after each txn |
| | Statement pooling | Server conn released after each stmt |

---

## 5. Architecture Diagrams

**HikariCP Connection Pool — Internal Structure**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    t1(["Threads 1 to 3<br/>one entry each"]) --> bag["ConcurrentBag<br/>lock-free pool"]
    t4(["Thread 4<br/>waits up to<br/>connectionTimeout,<br/>30s"]) -.-> bag
    bag -.->|"none freed<br/>in 30s"| ex(["SQLTransientConnection<br/>Exception"])

    bag --> e1["PoolEntry 1<br/>IN USE"]
    bag --> e2["PoolEntry 2<br/>IN USE"]
    bag --> e3["PoolEntry 3<br/>IN USE"]

    pg@{ icon: "logos:postgresql", form: "square", label: "PostgreSQL<br/>3 backends", pos: "b", h: 44 }
    e1 --> pg
    e2 --> pg
    e3 --> pg

    class t1,t4 req
    class bag mathOp
    class e1,e2,e3 train
    class ex lossN
```

The pool holds three PoolEntries, and three threads have them all checked out of the lock-free `ConcurrentBag`; a fourth thread waits up to `connectionTimeout` (30s) and throws `SQLTransientConnectionException` ("Connection is not available, request timed out after 30000ms") if none free up in time. HikariCP evicts entries in the background via `idleTimeout` (10 min) and `maxLifetime` (30 min), and pings idle connections every `keepaliveTime` (30s in the config below, 2 min by default) so a firewall or the database does not drop them.

**PgBouncer Transaction Pooling — Multiplexing**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    a1(["App Instance 1"]) --> pb["PgBouncer pool"]
    a2(["App Instance 2"]) --> pb
    a3(["App Instance 3"]) --> pb
    aN(["...97 more<br/>app instances"]) --> pb
    pg@{ icon: "logos:postgresql", form: "square", label: "PostgreSQL<br/>Primary", pos: "b", h: 44 }
    pb -->|"10 server<br/>connections"| pg

    class a1,a2,a3,aN req
    class pb mathOp
```

Transaction pooling: Client 1 borrows a server connection, executes its transaction, and returns it; Client 2 immediately gets that same connection for its own transaction. 100 client connections share 10 server connections — a 10:1 multiplexing ratio.

<!-- clip many-clients-one-server-connection -->

**Connection Pool Sizing — Kubernetes Scale-Out Problem**

```mermaid
xychart-beta
    title "PostgreSQL Connections: Pod Scale-Out With vs Without PgBouncer"
    x-axis ["50 pods", "200 pods (peak)"]
    y-axis "PostgreSQL connections" 0 --> 2000
    bar "Without PgBouncer" [500, 2000]
    bar "With PgBouncer" [50, 50]
```

Without PgBouncer, 50 pods at HikariCP pool size 10 already sit at PostgreSQL's `max_connections=500` limit, and scaling to 200 pods during peak asks for 2000 connections, and PostgreSQL refuses each one above 500. With one shared PgBouncer, the same 50-to-200 pod scale-out only grows PgBouncer's client-side connections; `default_pool_size=50` keeps actual PostgreSQL connections flat at 50.

The two bars come from two different arithmetics:

```
  without PgBouncer :  db_connections = pods x pool_size_per_pod
  with PgBouncer    :  db_connections = pgbouncer_instances x default_pool_size
```

**Stated plainly.** "Without a pooler, every pod you add multiplies straight through to the database; with a shared one, the database sees a number that has nothing to do with your pod count."

| Symbol | What it is |
|--------|------------|
| `pods` | Application replicas, set by the HPA — a number that changes on its own during traffic spikes |
| `pool_size_per_pod` | HikariCP `maximum-pool-size` inside each pod |
| `pgbouncer_instances` | PgBouncer processes: one shared instance in this example, or one per Kubernetes node (DaemonSet), which grows with nodes, not pods |
| `default_pool_size` | PgBouncer's cap on real PostgreSQL connections per user+database pair |
| `max_connections` | The PostgreSQL-side ceiling both formulas are measured against |

**Walk one example.** The scale-out drawn in the chart, `pool_size = 10` and `max_connections = 500`:

```
                    pods    pool     db connections     vs max_connections = 500
  without PgBouncer   50  x   10  =        500          exactly at the limit
  without PgBouncer  200  x   10  =       2000          4x over -> refused, crash

  with PgBouncer (default_pool_size = 50, one shared instance)
                      50      --            50          10% of the limit
                     200      --            50          unchanged
```

The difference is that `pods` left the equation. With one PgBouncer per node, the count is `nodes x default_pool_size`: 4 nodes at 50 give 200 connections, and each node that the cluster autoscaler adds brings 50 more. So divide the connection budget by the largest node count and set `default_pool_size` to the result.

**Why the sidecar variant fails.** Running PgBouncer inside each pod rather than per node puts `pods` right back into the formula — `200 pods x default_pool_size 5 = 1000` connections, still double the limit. The multiplexing only pays off when the pooler is *shared*, which is what the DaemonSet placement in Section 6 buys.

---

## 6. How It Works — Detailed Mechanics

### HikariCP Configuration

```yaml
# Spring Boot application.yml — HikariCP settings
spring:
  datasource:
    url: jdbc:postgresql://db:5432/mydb
    username: app_user
    password: ${DB_PASSWORD}
    driver-class-name: org.postgresql.Driver
    hikari:
      # Pool sizing
      maximum-pool-size: 10        # Total connections in pool
      minimum-idle: 5              # Minimum idle connections maintained

      # Connection lifecycle
      connection-timeout: 30000    # Max wait for connection (30s); throw if exceeded
      idle-timeout: 600000         # Idle connections removed after 10 min
      max-lifetime: 1800000        # Connection forcibly replaced after 30 min (prevent stale conns)
      keepalive-time: 30000        # Send keepalive query every 30s to prevent TCP RST

      # Validation
      # connection-test-query: SELECT 1   # only for pre-JDBC4 drivers. Leave unset:
      # pgjdbc supports isValid(), which HikariCP uses when no test query is set

      # Leak detection (development only — high overhead)
      leak-detection-threshold: 60000  # Warn if connection held > 60s

      # Pool name for JMX/metrics
      pool-name: HikariPool-Main
```

**Pool sizing formula**:
```
For a CPU-bound PostgreSQL workload:
  pool_size = (cpu_cores × 2) + effective_spindle_count

  CPU: 8 cores, SSD (spindle_count=1):
    pool_size = 8 × 2 + 1 = 17 (round to 20)

  CPU: 4 cores, active data fully cached in RAM (spindle_count=0):
    pool_size = 4 × 2 + 0 = 8

Note: This is per-database-instance, not per-app-instance.
  If 10 app instances each need to talk to this DB:
  each instance pool_size = 20 / 10 = 2  (very small per-instance!)
  → Justify using PgBouncer instead of per-app pools
```

**In plain terms.** "A database can only genuinely run as many queries at once as it has cores to run them on, plus a couple more to keep the disks busy while the others wait on I/O."

The formula sizes the pool to the *server's* capacity to execute, not to the application's desire to submit. That inversion is the whole point: a pool is a throttle protecting the database, not a buffer serving the app.

| Symbol | What it is |
|--------|------------|
| `pool_size` | Total connections the pool will ever hold open to one database instance |
| `cpu_cores` | Physical cores on the **database** server — not the application server |
| `× 2` | Oversubscription factor. One query runs while a second waits on I/O, so a core sustains about two in-flight queries |
| `effective_spindle_count` | Number of independent disks that can seek in parallel. `0` when the active data is fully cached; this page counts a single SSD or an EBS volume as `1` |
| `+ spindle_count` | The extra connections that stay useful purely because storage can overlap with compute |

**Walk one example.** Three server shapes, same arithmetic:

```
                        cpu_cores x 2      + spindles      pool_size
  8-core, single SSD       8 x 2 = 16          + 1            17      -> round to 20
  4-core, single SSD       4 x 2 =  8          + 1             9      -> round to 10
 16-core, single SSD      16 x 2 = 32          + 1            33

  A 16-core database wants about 33 connections. Not 500.
```

Note how small the answer stays: even 16 cores want only 33 connections, for all pods together. This is why "we added more pods so we raised the pool size" is always the wrong reflex — pool size tracks the database, and the database did not change.

**Why the `× 2` and not `× 1`.** With exactly one connection per core, every time a query blocks on a disk read the core sits idle. The second connection gives the scheduler something to run during that stall. Push to `× 4` or `× 8` and the reverse happens: the runnable set exceeds what the scheduler can usefully rotate, and context-switching plus per-backend memory (PostgreSQL forks a 5-10MB process per connection) eats the capacity you were trying to buy.

### Sizing From Demand — Little's Law

The formula above caps the pool from the database's side. The workload sets the floor from the application's side, and the two must be reconciled:

```
  connections_needed = QPS x avg_query_duration_seconds

  Then apply headroom:
    pool_size = connections_needed x 1.5 to 2.0
```

**What the formula is telling you.** "The number of connections busy at any instant equals how fast requests arrive multiplied by how long each one holds a connection."

This is Little's Law (`L = lambda x W`) applied to a pool: `L` is connections in use, `lambda` is arrival rate, `W` is holding time. Nothing about it is database-specific, which is exactly why it is trustworthy — it is a conservation identity, not a heuristic.

| Symbol | What it is |
|--------|------------|
| `QPS` | Queries per second reaching the database — `request_rate × queries_per_request`, not request rate alone |
| `avg_query_duration_seconds` | How long a connection stays checked out, in seconds. Use p99, not the mean, when the distribution has a slow tail |
| `connections_needed` | Average number of connections in flight. The floor, before any burst headroom |
| `× 1.5 to 2.0` | Headroom multiplier absorbing arrival bursts and duration variance |

**Walk one example.** The same traffic, with a fast query and then a slow one:

```
  Traffic: 1000 req/s, 2 queries per request  ->  QPS = 2000

  fast queries, 5 ms each
    L = 2000 x 0.005 s              =  10 connections busy on average
    pool = 10 x 1.5 .. 10 x 2.0     =  15 to 20

  slow queries, 50 ms each          (10x slower, identical traffic)
    L = 2000 x 0.050 s              = 100 connections busy on average
    pool = 100 x 1.5 .. 100 x 2.0   = 150 to 200
```

Query duration and pool demand move together, one for one. A 10x regression in query latency creates a 10x increase in connection demand from traffic that never changed — which is why a single un-indexed query can exhaust a pool that was correctly sized last week.

**Where the two numbers collide.** The 8-core server above supports about 17 connections; the slow-query workload demands 150. There is no pool size that satisfies both, and raising the pool only moves the queue from the application into the database. The only real fixes are to shrink `W` (fix the query) or add database capacity — a lesson the case study in Section 14 pays for the hard way.

### Pool Sizing With Virtual Threads

Java 21 virtual threads (`spring.threads.virtual.enabled=true` in Spring Boot 3.2+) remove the request-thread cap but not the database cap. On platform threads, Tomcat's default `maxThreads = 200` bounded how many requests could ask HikariCP for a connection at once. With virtual threads every request gets its own thread, so 5,000 concurrent requests become 5,000 callers blocked in `getConnection()` against the same 20-connection pool.

```
  platform threads                          virtual threads
  requests in flight   <= 200 (Tomcat)      requests in flight   = arrival rate x latency
  waiting on pool      <= 180               waiting on pool      = thousands
  failure mode         503 at the edge      SQLTransientConnectionException after
                       when Tomcat queues     connectionTimeout (30 s default) per caller
```

The pool size formula does not change: it is set by database cores and Little's Law, not by thread count. What changes is where the back-pressure lives. Three rules:

1. **Keep `maximumPoolSize` at the database-derived number.** Raising it to match virtual-thread concurrency moves the queue into PostgreSQL, where every extra backend costs memory and lock contention.
2. **Bound concurrency before the pool.** Put a `Semaphore` (or a bulkhead such as Resilience4j) sized slightly above the pool in front of database calls, so excess requests are rejected fast instead of each holding memory for 30 seconds.
3. **Cut `connectionTimeout` to 2 to 5 seconds.** A 30-second wait is harmless when 180 threads can wait; with 5,000 waiters it holds 5,000 request contexts open and turns a slow query into an outage.

Pinning is no longer the main hazard. JDK 24 (JEP 491) lets a virtual thread unmount inside `synchronized`, and pgjdbc 42.6.0 replaced its internal `synchronized` blocks with `ReentrantLock`. On JDK 21 to 23 with an older driver, a virtual thread blocked on socket I/O inside `synchronized` pins its carrier, and with only one carrier per core the whole application can stall behind a few slow queries.

### Sharding-Aware Poolers: PgDog and Supavisor

PgBouncer multiplexes connections to one database. Two newer poolers add routing on top:

| Pooler | Language | What it adds | Trade-off |
|--------|----------|--------------|-----------|
| PgDog | Rust | Parses each query with the PostgreSQL parser, extracts the sharding key, routes to one shard, fans out queries with no key and merges results in memory; transaction pooling; resharding through logical replication | Cross-shard merge is partial (`ORDER BY`/`GROUP BY` columns must be in the result, CTEs run on every shard); a parser in the hot path adds CPU per query |
| PgCat | Rust | Earlier pooler by the same author: transaction pooling, replica load balancing, failover, basic sharding by comment or `SET` | Routing hints come from the application |
| Supavisor | Elixir | Multi-tenant: one cluster pools connections for thousands of separate databases, with tenant config in a metadata store; Supabase runs it as its shared pooler | Built for many small tenants, not for sharding one large database |

The sharding-aware pooler moves shard routing out of the application, the job Vitess's `vtgate` does for MySQL. It only works when every query carries the sharding key in a form the parser can see: a `WHERE tenant_id = $1` routes to one shard, while the same filter hidden inside a function call fans out to all of them.

### Direct TLS Negotiation (PostgreSQL 17)

A PostgreSQL TLS connection used to start with a plaintext `SSLRequest` packet and a one-byte `S` reply before the TLS handshake. PostgreSQL 17 adds the libpq option `sslnegotiation=direct`: the client opens with a TLS `ClientHello` carrying the ALPN protocol `postgresql`, saving one round trip. libpq allows it only with `sslmode=require` or stricter, so a client can never fall back to plaintext. At 0.3 ms inside a zone this hardly matters; at 70 ms cross-region it cuts about 70 ms from every new connection, which is why it matters most for serverless functions and connection storms. Both ends must speak it, including any pooler or proxy in between. A middlebox that expects `SSLRequest` will drop the connection, so test the full path before setting it.

```
  postgresql://app@db.example.com/orders?sslmode=verify-full&sslnegotiation=direct
```

### Pool Exhaustion Diagnosis

```java
// HikariCP exposes metrics via Micrometer
// Prometheus metrics:
//   hikaricp_connections_active    → connections in use
//   hikaricp_connections_idle      → idle connections
//   hikaricp_connections_pending   → threads waiting for connection
//   hikaricp_connections_timeout_total → timed-out connection requests

// Alert: hikaricp_connections_pending > 0 for > 30 seconds → pool exhausted
// Alert: hikaricp_connections_timeout_total rate > 0 → requests failing

// JMX monitoring (development):
// Connect JConsole to app → HikariCP MBean → view pool stats
```

**Pool exhaustion causes**:
1. Pool size too small for QPS
2. Slow queries holding connections for too long
3. Connection leak (connection not returned to pool after use)
4. Database slow-down causing queries to take longer, pooling up connections

**Why exhaustion arrives suddenly rather than gradually.** Pool utilization and acquisition wait are related by a queueing law, not a straight line:

```
  utilization  rho = (QPS x avg_query_duration) / pool_size

  acquisition wait grows roughly as   1 / (1 - rho)
```

**Read it like this.** "As the pool approaches fully busy, the wait to get a connection does not creep up — it runs away, because the last sliver of free capacity has to absorb every arrival that shows up at a bad moment."

| Symbol | What it is |
|--------|------------|
| `rho` | Fraction of the pool busy on average. `0.5` = half the connections in use |
| `pool_size` | Connections available to hand out |
| `1 / (1 - rho)` | The blow-up term. At `rho = 0.9` it is `10`; at `rho = 0.99` it is `100` |
| acquisition wait | Time a thread sits in `hikaricp_connections_pending` before it gets a connection |
| total latency | Acquisition wait + the query's own duration — what the caller actually experiences |

**Walk one example.** A 10-connection pool serving 5 ms queries, driven to progressively higher utilization:

```
   rho      busy conns     acquisition wait     total latency (wait + 5 ms query)
  0.50         5.0             0.04 ms                 5.04 ms
  0.70         7.0             0.37 ms                 5.37 ms
  0.80         8.0             1.02 ms                 6.02 ms
  0.90         9.0             3.34 ms                 8.34 ms
  0.95         9.5             8.26 ms                13.26 ms
  0.99         9.9            48.19 ms                53.19 ms

  0.50 -> 0.90 : utilization x1.8, latency x1.7    (feels linear, looks fine)
  0.90 -> 0.99 : utilization x1.1, latency x6.4    (cliff)
```

The last 9% of utilization costs more latency than the first 90% did. This is why a pool dashboard that looks healthy at 90% is not reassuring, and why `hikaricp_connections_pending > 0` is treated as an alert rather than a metric to watch trend upward — by the time the trend is visible, you are already past the knee.

**What breaks without headroom.** Sizing a pool to exactly `connections_needed` puts `rho` at `1.0`, where the formula divides by zero and reality produces an unbounded queue. The `1.5-2.0x` headroom multiplier from Little's Law above exists precisely to hold `rho` near `0.5-0.65`, on the flat part of this curve, where a traffic spike costs microseconds instead of tens of milliseconds.

**Leak detection**:
```java
// Set leak-detection-threshold = 60000 (60s)
// HikariCP logs WARN when a connection is held > 60s with stack trace
// Shows exactly which code path leaked the connection

// Common leak pattern:
Connection conn = dataSource.getConnection();
// ... exception thrown before conn.close() ...
// conn is never returned to pool

// Fix: always use try-with-resources
try (Connection conn = dataSource.getConnection()) {
    // conn auto-closed on exit, even on exception
}
```

### PgBouncer Configuration

```ini
# pgbouncer.ini
[databases]
mydb = host=localhost port=5432 dbname=mydb

[pgbouncer]
listen_addr = 0.0.0.0
listen_port = 6432
auth_type = scram-sha-256
auth_file = /etc/pgbouncer/userlist.txt

# Pooling mode — critical decision
pool_mode = transaction    # Connection returned after each transaction

# Server connection limits
default_pool_size = 20     # Max server connections per user+database pair
max_client_conn = 1000     # Max total client connections accepted

# Server connection lifecycle
server_idle_timeout = 600  # Remove idle server connections after 10 min
server_lifetime = 3600     # Replace server connections after 1 hour
server_connect_timeout = 15

# Client connection
client_login_timeout = 60
query_timeout = 0          # 0 = no timeout (use PostgreSQL statement_timeout)
```

**Transaction pooling vs session pooling**:
```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph SP["Session pooling"]
        direction LR
        c1(["Client connects"]) --> s1["Held for<br/>entire session"] --> r1(["Logout,<br/>conn returned"])
    end

    subgraph TP["Transaction pooling"]
        direction LR
        c2(["Client borrows"]) --> s2["Held for<br/>1 transaction"] --> r2(["Returned<br/>immediately"])
    end

    subgraph StP["Statement pooling"]
        direction LR
        c3(["Client borrows"]) --> s3["Held for<br/>1 statement"] --> r3(["Returned after<br/>each statement"])
    end

    class c1,c2,c3,r1,r2,r3 io
    class s1 train
    class s2 mathOp
    class s3 io
```

Session pooling holds a server connection for the client's entire session; if 100 clients connect but only 10 are active, 90 server connections sit wasted. Transaction pooling borrows a server connection only for the duration of one transaction (100 clients can share 10 server connections if transactions are short) but breaks anything bound to a single server connection: session-level `SET` variables (except the parameters PgBouncer tracks, which include `search_path` on PgBouncer 1.26+ with PostgreSQL 18+), SQL-level `PREPARE`/`EXECUTE`, temporary tables, and session-level advisory locks (`pg_advisory_lock`). Protocol-level prepared statements survive on PgBouncer 1.21+ with `max_prepared_statements` above 0 (default 200 since 1.24, off before). Statement pooling is the most restrictive mode (connection returned after each statement, no multi-statement transactions) and is rarely used.

### ProxySQL for MySQL

```ini
# proxysql.cnf — MySQL read/write split
mysql_servers:
  - address: primary-host
    port: 3306
    hostgroup: 10   # Write hostgroup

  - address: replica1-host
    port: 3306
    hostgroup: 20   # Read hostgroup

  - address: replica2-host
    port: 3306
    hostgroup: 20   # Read hostgroup

mysql_query_rules:              # Checked in the order of rule_id, first match wins
  - rule_id: 1
    match_pattern: "^SELECT.*FOR UPDATE"
    destination_hostgroup: 10   # A locking read must run on the primary
    apply: 1

  - rule_id: 2
    match_pattern: "^SELECT"
    destination_hostgroup: 20   # Route plain SELECT to read hostgroup
    apply: 1

  - rule_id: 3
    match_pattern: ".*"
    destination_hostgroup: 10   # Route all else to write hostgroup
    apply: 1

# Connection pool per hostgroup
mysql_hostgroup_attributes:
  - hostgroup_id: 10
    max_num_online_servers: 1    # Only one primary
  - hostgroup_id: 20
    max_num_online_servers: 10   # Up to 10 read replicas
```

### Connection Storm on Kubernetes Scale-Out

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    hpa(["K8s HPA scales<br/>10 to 100 pods in 30s"]) --> conns["Each pod: minimum-idle=5<br/>adds 500 new connections"]
    conns --> limit{"over PostgreSQL<br/>max_connections=200?"}
    limit -->|"yes"| estfail["Connection<br/>establishment fails"]
    estfail --> health["Pod health<br/>checks fail"]
    health --> restart["Pods restart"]
    restart -.->|"more connections<br/>attempted"| conns

    class hpa req
    class conns,limit mathOp
    class estfail,health,restart lossN
```

The problem is a feedback loop: an HPA scale-out from 10 to 100 pods adds 500 new connections against a `max_connections=200` ceiling, so connection establishment itself starts failing — which fails pod health checks, which restarts pods, which attempts even more connections, cascading into a full outage.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph DS["Solution 1: PgBouncer DaemonSet"]
        direction LR
        p1(["Pod A"]) --> pb1["Node-local<br/>PgBouncer"]
        p2(["Pod B"]) --> pb1
        p3(["Pod C"]) --> pb1
        pg1@{ icon: "logos:postgresql", form: "square", label: "PostgreSQL<br/>fixed pool", pos: "b", h: 44 }
        pb1 --> pg1
    end

    subgraph SC["Solution 2: PgBouncer Sidecar"]
        direction LR
        p4(["Pod A"]) --> pb2["Sidecar<br/>PgBouncer"]
        p5(["Pod B"]) --> pb3["Sidecar<br/>PgBouncer"]
        pg2@{ icon: "logos:postgresql", form: "square", label: "PostgreSQL<br/>pool 2-5/pod", pos: "b", h: 44 }
        pb2 --> pg2
        pb3 --> pg2
    end

    class p1,p2,p3,p4,p5 req
    class pb1,pb2,pb3 mathOp
```

DaemonSet placement (one PgBouncer per node, shared over a localhost socket by every pod on that node) keeps a fixed server pool per node regardless of pod count: more pods on the same nodes only add PgBouncer clients, and each new node adds one more `default_pool_size`. Sidecar placement (one PgBouncer per pod, `pool_size=2-5`) barely helps: 100 pods × 5 still yields 500 PostgreSQL connections, since each pod's PgBouncer is not shared. DaemonSet is the better default; sidecar rarely reduces connection count.

**Solution 3: Connection ramp-up limit** — set HikariCP `minimum-idle=1` (start with fewer connections) and `initializationFailTimeout=60000` (longer startup tolerance), then deploy pods with a startup delay (Kubernetes `maxSurge=25%`) to distribute connection establishment over time instead of all at once.

---

## 7. Real-World Examples

**Zalando**: Uses PgBouncer in transaction mode in front of every PostgreSQL cluster. Standard setup: 500 PgBouncer client connections → 50 PostgreSQL server connections (10:1 multiplexing). Maximum application pool size per service is set based on service-level concurrency needs, not arbitrary defaults.

**Instagram**: Used Gevent (Python async) + PgBouncer. The async model meant thousands of concurrent requests per process, but each released the DB connection immediately after the query. PgBouncer transaction mode was essential for this pattern.

**GitHub**: Uses ProxySQL in front of MySQL for read/write splitting. ProxySQL routes SELECT statements to replicas automatically, reducing primary write node load by 70% during read-heavy operations.

---

## 8. Tradeoffs

| Concern | No pooling | App-level pool | PgBouncer proxy |
|---------|------------|-----------------|------------------|
| Connection overhead | Per-request | Amortized | Amortized (lower) |
| DB connections held | 1 per active req | pool_size per inst | default_pool_size |
| Prepared statements | Per connection | Per connection | Protocol-level kept (1.21+); SQL `PREPARE` lost in txn mode |
| Session variables | Per connection | Per connection | Lost in txn mode |
| Operational overhead | None | Low | Medium (extra service) |
| Kubernetes compat. | Poor | Medium | Good (DaemonSet) |

---

## 9. When to Use / When NOT to Use

**Always use connection pooling** — no production application should open a new database connection per request.

**Use HikariCP** as the application-level pool for Java/Spring Boot applications. It is the fastest and most widely deployed.

**Add PgBouncer when**: (1) Application instances × pool size exceeds PostgreSQL max_connections, (2) Kubernetes horizontal scaling causes connection storms, (3) Short-lived connections (serverless functions, scripts) that would otherwise connect/disconnect frequently.

**Avoid PgBouncer transaction mode when**: Application issues SQL-level `PREPARE`/`EXECUTE`, takes session-level advisory locks, or uses temporary tables. Use session pooling in those cases. Driver prepared statements (JDBC, libpq, asyncpg) work in transaction mode on PgBouncer 1.21+ with `max_prepared_statements` above 0.

**Do You Need PgBouncer?**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    start(["New DB-backed<br/>service"]) --> pool["Always use an<br/>app-level pool<br/>(HikariCP)"]
    pool --> trigger{"instances × pool<br/>over max_connections,<br/>K8s storm or<br/>short-lived conns?"}
    trigger -->|"no"| direct(["App pool alone<br/>is enough"])
    trigger -->|"yes"| addpgb["Add PgBouncer"]
    addpgb --> feat{"uses SQL PREPARE,<br/>advisory locks, or<br/>temp tables?"}
    feat -->|"yes"| session(["Session<br/>pooling mode"])
    feat -->|"no"| txn(["Transaction<br/>pooling mode"])

    class start io
    class pool train
    class trigger,feat mathOp
    class direct,session,txn io
    class addpgb base
```

Always start with an application-level pool; only add PgBouncer once one of the three triggers above is true, and only fall back to session pooling when the workload actually needs SQL-level `PREPARE`, advisory locks, or temporary tables; transaction pooling is the default otherwise.

---

## 10. Common Pitfalls

**Pool size too large**: A team sets maximum-pool-size=50 on 20 application instances → 1000 connections to PostgreSQL. PostgreSQL spawns 1000 backend processes (5MB each = 5GB RAM). Context switching degrades query throughput. Database CPU drops to serving background overhead instead of queries. Rule: start with pool_size = (CPU cores × 2) + 1 per database instance, then measure.

**Connection leak with manual `getConnection()`**: Service code calls `dataSource.getConnection()` inside a utility method. An exception path exits without calling `close()`. Connections accumulate in "active" state, eventually exhausting the pool. Fix: always use try-with-resources; enable `leakDetectionThreshold` in HikariCP to catch leaks during testing.

**PgBouncer transaction mode with SQL-level `PREPARE`**: Application sends `PREPARE getUser AS ...` and later `EXECUTE getUser` as SQL text through PgBouncer in transaction mode. PgBouncer passes SQL-level `PREPARE`, `EXECUTE` and `DEALLOCATE` straight through without tracking them, and the next transaction can land on a different server connection, so the `EXECUTE` fails with `prepared statement "getuser" does not exist`. The same failure hits driver prepared statements on PgBouncer older than 1.21 or with `max_prepared_statements = 0`. On 1.21+ with `max_prepared_statements` above 0 (default 200 since 1.24, off in 1.21 to 1.23), PgBouncer tracks protocol-level prepared statements (JDBC `PreparedStatement`, libpq `PQprepare`, asyncpg), renames each to `PGBOUNCER_<id>`, and prepares it on whichever server connection the transaction gets. Fix: keep `max_prepared_statements` above 0 on PgBouncer 1.21+ and move SQL `PREPARE` into driver prepared statements, or use session pooling for that workload; on PgBouncer older than 1.21, set `prepareThreshold=0` in the PostgreSQL JDBC driver.

```mermaid
sequenceDiagram
    participant App as Application
    participant PgB as PgBouncer<br/>transaction mode
    participant S1 as Server Conn A
    participant S2 as Server Conn B

    App->>PgB: BEGIN + PREPARE getUser
    PgB->>S1: forward to Conn A
    S1-->>PgB: statement prepared on Conn A
    PgB-->>App: COMMIT, Conn A returned to pool

    Note over PgB,S2: next transaction may land<br/>on a different server conn
    App->>PgB: EXECUTE getUser
    PgB->>S2: routed to Conn B instead
    S2-->>PgB: ERROR - getUser not found
    PgB-->>App: prepared statement does not exist
```

The `PREPARE` lands on Server Conn A, but PgBouncer returns that connection to the pool as soon as the transaction commits; the next `EXECUTE` can be routed to a completely different server connection (Conn B) where the statement was never prepared, producing the error above.

**`SET search_path` leaks across clients in transaction mode**: A schema-per-tenant app runs `SET search_path = tenant_42` after it connects through PgBouncer in transaction mode. The setting stays on the server connection, and the next client that gets that connection reads and writes tenant 42's tables without an error. PgBouncer 1.26.0 (September 23, 2026) tracks `search_path` by default when the server is PostgreSQL 18+, which reports it through ParameterStatus, and re-applies each client's own value; PgBouncer older than 1.26 or PostgreSQL older than 18 does not. The 1.26.1 release notes (October 14, 2026) still list known bugs in `search_path` tracking. Fix: use `SET LOCAL search_path` inside each transaction or schema-qualify every table name, on any PgBouncer version.

<!-- clip setting-stays-on-the-connection -->

**max_connections exhaustion during deployment restart**: Rolling deployment restarts 100 pods, each establishing connections. Old pods hold connections while new pods establish new ones. During the window, connection count doubles. Fix: use lifecycle hooks to drain connections before pod termination (`preStop: sleep 15s`), and set `minimum-idle=1` to reduce baseline connections.

**idle_in_transaction connections**: A connection is checked out from the pool, begins a transaction, then the application code stalls (waiting for an external API call). The connection sits in `idle in transaction` state in PostgreSQL, holding locks and preventing VACUUM. Set `idle_in_transaction_session_timeout = 30000` (30 seconds) in PostgreSQL to kill stale idle-in-transaction connections. HikariCP's `connection-timeout` does not cover this — it only covers initial acquisition.

<!-- clip slow-call-holds-the-connection -->

---

## 11. Technologies & Tools

| Tool          | Language | Purpose                              |
|---------------|----------|--------------------------------------|
| HikariCP      | Java     | Application-level connection pool    |
| c3p0          | Java     | Older application pool (use HikariCP)|
| DBCP2         | Java     | Apache Commons DB pool               |
| PgBouncer     | C        | PostgreSQL connection pooler/proxy   |
| Odyssey       | C        | PostgreSQL advanced pooler (by Yandex)|
| ProxySQL      | C++      | MySQL-compatible pool + routing      |
| pgpool-II     | C        | PostgreSQL pool + HA (older)         |
| AWS RDS Proxy | Managed  | Managed connection pooler for RDS    |
| PgDog         | Rust     | Sharding-aware PostgreSQL pooler: parses SQL, routes by shard key |
| PgCat         | Rust     | PostgreSQL pooler with replica load balancing and failover |
| Supavisor     | Elixir   | Multi-tenant PostgreSQL pooler (Supabase)|

---

## 12. Interview Questions with Answers

**Q: Why does increasing connection pool size beyond a certain point hurt throughput?**
**Short:** Adding connections past roughly 2x CPU cores wastes throughput on context switching instead of executing queries.

A database server processes queries using OS threads or processes. Each additional concurrent connection beyond the server's natural concurrency capacity (roughly 2× CPU cores for I/O-bound queries) causes increased context switching and memory pressure. PostgreSQL spawns a backend process per connection (~5–10MB RAM each). At 500 simultaneous connections on a 16-core server, the OS scheduler juggles 500 processes but can only run 16 at once — most of the scheduler's time is spent context switching rather than executing queries. Benchmarks consistently show throughput peaking around pool_size = (cores × 2) + 1 and declining with larger pools.

**Q: What is the difference between PgBouncer transaction mode and session mode and why does it matter for prepared statements?**
**Short:** Transaction mode can move a client to another server connection between transactions; PgBouncer 1.21+ re-prepares protocol-level statements for it, but SQL-level PREPARE/EXECUTE still breaks.

Session mode: a client connection maps to a dedicated server connection for its entire lifetime. All session-level features (prepared statements, SET variables, temporary tables, advisory locks) work correctly. Transaction mode: a client connection borrows a server connection only for the duration of each transaction and returns it afterward. The same client connection can execute subsequent transactions on different server connections. Prepared statements are bound to server connections, so PgBouncer 1.21+ tracks protocol-level named prepared statements in transaction and statement pooling when `max_prepared_statements` is above 0 (default 200 since 1.24, off in 1.21 to 1.23): it gives each unique query string an internal name (`PGBOUNCER_<id>`) and prepares it on whichever server connection the client's transaction lands on. JDBC `PreparedStatement`, libpq `PQprepare` and asyncpg all use the protocol path and work. SQL-level `PREPARE`/`EXECUTE` is passed through untracked, so a `PREPARE` on one server connection followed by an `EXECUTE` on another fails with "prepared statement does not exist". Fix: use driver prepared statements and keep `max_prepared_statements` above 0, or session pooling for code that issues SQL `PREPARE`; `prepareThreshold=0` in PostgreSQL JDBC is the workaround only for PgBouncer older than 1.21. Session `SET` has the same problem: the setting stays on the server connection, not the client. PgBouncer 1.26+ tracks every parameter the server reports through ParameterStatus and re-applies the client's value on whichever server connection it gets, which covers `search_path` on PostgreSQL 18+ and `default_transaction_read_only` on 14+; any other `SET` must be `SET LOCAL` inside the transaction.

**Q: How do you handle connection storms during Kubernetes pod scale-out?**
**Short:** A per-node PgBouncer DaemonSet, staggered pod startup, or a managed proxy like RDS Proxy all absorb Kubernetes connection storms.

Three strategies: (1) PgBouncer as DaemonSet: one PgBouncer per Kubernetes node; pods connect to the local PgBouncer (Unix socket or localhost). Each PgBouncer keeps a fixed server pool to PostgreSQL, so more pods on the same nodes add PgBouncer client connections and no PostgreSQL connections; only a new node adds another `default_pool_size`. (2) Slow pod startup: configure HikariCP `minimumIdle=1` so each pod starts with only one connection; connections increase gradually under load rather than all at startup. Use Kubernetes pod readiness probes to stagger traffic cutover. (3) AWS RDS Proxy: managed connection pooler that absorbs connection surges, especially for Lambda-to-RDS scenarios where thousands of function invocations would otherwise create thousands of connections.

**Q: Should you raise HikariCP's `maximumPoolSize` after switching a Spring Boot service to virtual threads?**
**Short:** No; the pool size is set by database capacity, so keep it and bound concurrency in front of the pool, because virtual threads remove the 200-thread cap that used to throttle callers.

Virtual threads remove Tomcat's `maxThreads = 200` limit, so request concurrency becomes arrival rate times latency, and thousands of virtual threads can block in `getConnection()` at once. The database still has the same cores and the same per-backend memory, so the `(cores x 2) + spindles` and Little's Law numbers do not move; raising the pool only shifts the queue into PostgreSQL. The real failure mode is different: with the default 30-second `connectionTimeout`, 5,000 waiters each hold a request context for 30 seconds and then fail together. Put a `Semaphore` or bulkhead sized just above the pool in front of database calls, drop `connectionTimeout` to 2 to 5 seconds, and run JDK 24+ (JEP 491) or pgjdbc 42.6.0+ so blocking I/O inside `synchronized` no longer pins carrier threads.

**Q: What is HikariCP's ConcurrentBag and why is it faster than other pool implementations?**
**Short:** ConcurrentBag avoids lock contention by having each thread check its own thread-local connection list before the shared pool.

ConcurrentBag is HikariCP's custom lock-free data structure for managing pool entries. Traditional pools use blocking queues or synchronized collections that require monitors and context switches for every borrow/return. ConcurrentBag uses thread-local caching: each thread gets a list of connections it has previously used and tries to borrow from its own list first (without any locking). Only if no thread-local connection is available does it check the shared bag (using a compare-and-set operation). This eliminates lock contention on the critical hot path of connection borrow/return. Benchmarks show HikariCP is 10–100x faster than c3p0 or DBCP for high-concurrency borrow/return cycles.

**Q: How do you monitor connection pool health in production?**
**Short:** Pool exhaustion appears as a correlated spike in active, pending, and timeout HikariCP connection metrics.

With Micrometer (Spring Boot Actuator) and Prometheus: (1) `hikaricp_connections_active`: connections currently in use — alert if consistently at maximum. (2) `hikaricp_connections_pending`: threads waiting for a connection — any sustained non-zero value indicates pool exhaustion. (3) `hikaricp_connections_timeout_total`: total connection acquisition timeouts — alert on any occurrence. (4) `hikaricp_connection_acquired_nanos` (P99 and P999): time to acquire a connection — alert if P99 > 500ms. (5) PostgreSQL `pg_stat_activity`: `state = 'idle in transaction'` count — alert if persistent idle-in-transaction sessions. Dashboard these four metrics together; pool exhaustion typically shows as a correlated spike in pending + timeout metrics.

**Q: What happens when a pooled connection becomes invalid (TCP RST, DB restart)?**
**Short:** HikariCP prevents stale-connection errors with keepalive pings and a maxLifetime that proactively replaces aging connections.

Without connection validation, the invalid connection is returned to the pool as apparently idle. The next request checks it out, attempts a query, receives a `Connection reset by peer` or `JDBC Communication link failure`. The application sees a sporadic database error on what should be a healthy request. HikariCP mitigates this: (1) `keepaliveTime`: sends a keepalive query (`SELECT 1`) every N seconds to keep the TCP connection alive. (2) `maxLifetime`: forcibly replaces connections older than N milliseconds to prevent long-lived connections from accumulating state or hitting server-side idle timeouts. (3) `connectionTestQuery` / `isValid()`: validates the connection before handing it to the application. Choose keepalive + maxLifetime over test-on-borrow (which adds latency to every borrow).

**Q: What is the connection overhead of PostgreSQL and why does it matter for serverless workloads?**
**Short:** PostgreSQL connection setup takes 5-10ms, which can exceed a short Lambda invocation's own execution time.

Establishing a PostgreSQL connection requires: TCP three-way handshake (~0.3ms), TLS handshake (~1–2ms), PostgreSQL authentication (scram-sha-256 challenge-response, ~1–2ms), PostgreSQL session initialization (process fork, shared memory setup, pg_hba.conf check, ~2–3ms). Total: 5–10ms per connection establishment. For a Lambda function with a 5ms execution time that establishes a new PostgreSQL connection per invocation, connection setup is 2× the function's own execution time. With 1000 Lambda invocations/second, 1000 connections are established/torn down per second — PostgreSQL forks and kills 1000 backend processes per second, overwhelming the server. Fix: AWS RDS Proxy or a long-lived PgBouncer instance absorbs Lambda connection spikes.

**Q: How does idle_in_transaction_session_timeout protect the database?**
**Short:** idle_in_transaction_session_timeout auto-terminates stalled transactions that would otherwise hold locks and block VACUUM.

A connection in `idle in transaction` state has begun a transaction but is waiting (possibly indefinitely) without executing statements. While waiting, it holds: (1) row-level locks on any rows it has written or locked with `SELECT FOR UPDATE`; (2) transaction ID (XID) open, preventing VACUUM from collecting dead tuples older than this XID. A stalled `idle in transaction` connection can block other transactions and cause table bloat accumulation. Setting `idle_in_transaction_session_timeout = 30000` (30 seconds) in PostgreSQL automatically terminates any connection in this state for longer than 30 seconds, releasing its locks and XID. This is separate from `statement_timeout` (kills running statements) and `lock_timeout` (kills statements waiting for locks).

<!-- clip idle-transaction-blocks-vacuum -->

**Q: How do you right-size a connection pool for a microservice with mixed query types?**
**Short:** Pool size should be derived from QPS times average query duration plus a headroom factor, not picked arbitrarily.

Profile the workload: (1) Measure the average query duration under production load. (2) Calculate required QPS: queries/second = request_rate × queries_per_request. (3) Calculate minimum connections: connections = QPS × avg_query_duration_seconds. Example: 1000 req/s × 2 queries/req × 0.005s avg = 10 connections minimum. (4) Apply headroom factor (1.5–2×): pool_size = 15–20 to absorb bursts. (5) Verify against the database's capacity: if 10 app instances × 20 connections = 200, check PostgreSQL max_connections. For mixed fast (1ms) and slow queries (500ms), the slow queries dominate pool occupancy — profile p99 query duration, not average.

**Q: What is Odyssey and how does it differ from PgBouncer?**
**Short:** Odyssey's multi-threaded, event-driven design handles far more client connections per CPU than PgBouncer's single-threaded model.

Odyssey is a PostgreSQL connection pooler developed by Yandex, designed for higher performance and more advanced routing than PgBouncer. Key differences: (1) Multi-threaded architecture: Odyssey uses event-driven I/O on multiple threads, handling more client connections per CPU than PgBouncer's single-threaded model. (2) Per-user/database pool configuration: fine-grained pool rules per user+database combination. (3) Built-in TLS termination and certificate-based auth. (4) Advanced client routing: route different users or query patterns to different server pools. PgBouncer remains simpler to configure and operate; Odyssey is preferred when PgBouncer becomes a throughput bottleneck (typically > 10K client connections).

**Q: What does a sharding-aware pooler such as PgDog do that PgBouncer cannot?**
**Short:** It parses each SQL statement, extracts the sharding key, and routes the query to the right PostgreSQL shard, fanning out and merging when no key is present; PgBouncer only multiplexes connections to one database.

PgBouncer never looks inside a query: it hands a client's transaction to any free server connection of one database. PgDog runs the PostgreSQL parser on every statement, finds the sharding key in the `WHERE` clause or `INSERT` values, and sends the query to the shard that owns it; a query with no key goes to every shard and the results are merged in memory. It also reshards by copying data to a new cluster with logical replication, then cutting over. That gives PostgreSQL the routing tier `vtgate` gives MySQL in Vitess, without changing application code. The limits come from the parser: a key hidden in a function or a dynamic expression fans out, and cross-shard `ORDER BY` or `GROUP BY` needs the grouped columns in the result set. Supavisor solves a different problem, pooling for thousands of separate tenant databases rather than sharding one.

**Q: What does PostgreSQL 17's `sslnegotiation=direct` save, and what can break when you enable it?**
**Short:** It skips the plaintext SSLRequest exchange and starts TLS at once, saving one round trip per new connection, but every proxy or pooler on the path must accept a direct TLS handshake.

Before PostgreSQL 17, a TLS connection sent an `SSLRequest` packet, waited for a one-byte `S`, and only then started the TLS handshake. With `sslnegotiation=direct` the client sends a TLS `ClientHello` (ALPN `postgresql`) right after the TCP connect, which removes one round trip: negligible at 0.3 ms inside a zone, about 70 ms per connection across regions, where serverless functions and reconnect storms pay it on every cold start. libpq allows it only with `sslmode=require` or stricter, so it cannot fall back to plaintext. The server must be 17+, and any pooler, proxy or load balancer between client and server must understand a direct TLS start; one that waits for `SSLRequest` drops the connection. Enable it per connection string after testing the whole path.

**Q: What is AWS RDS Proxy and when should you use it?**
**Short:** AWS RDS Proxy is a managed pooler that absorbs Lambda connection spikes and preserves connections through Multi-AZ failover.

AWS RDS Proxy is a managed connection pooler that sits between your application and an RDS/Aurora database. It uses IAM authentication for security, stores database credentials in Secrets Manager, and maintains a persistent connection pool to the database. Applications (especially Lambda functions) connect to the Proxy endpoint, which handles pooling transparently. Key features: (1) Absorbs Lambda connection spikes (thousands of function invocations → dozens of database connections). (2) Automatic failover: RDS Proxy preserves client connections during RDS Multi-AZ failover, reducing application-visible downtime. (3) IAM authentication: no database passwords in application code. Use when: Lambda-to-RDS, ECS tasks that scale rapidly, or any workload where managing PgBouncer infrastructure is undesirable.

**Q: How do you configure HikariCP for optimal performance with Spring Data JPA?**
**Short:** Tuning HikariCP for JPA means sizing the pool for real concurrency and disabling Open Session in View to stop connection exhaustion.

Spring Boot auto-configures HikariCP when `spring-boot-starter-data-jpa` is on the classpath. Key settings for JPA: (1) `maximum-pool-size`: match to concurrency needs, not the HikariCP default (10). (2) `max-lifetime = 1800000` (30 min): prevents connections from staling; set it a few seconds shorter than any database, load balancer or firewall connection time limit. (3) `connection-timeout = 20000` (20s): shorter than typical HTTP request timeout to fail fast. (4) Set `auto-commit: false` together with `spring.jpa.properties.hibernate.connection.provider_disables_autocommit=true`: Hibernate then skips the autocommit check at transaction start and takes the connection only at the first statement, so a transaction that does slow non-database work first holds no connection during it. (5) JPA `spring.jpa.open-in-view = false`: prevents holding connections during view rendering (common source of pool exhaustion in web apps). The Open Session in View anti-pattern holds a connection from the start of the HTTP request to the end of view rendering — potentially blocking for seconds while HTML is rendered.

**Q: How does ProxySQL differ from PgBouncer, and when do you need ProxySQL's extra capabilities?**
**Short:** ProxySQL adds query-aware read/write splitting on top of connection pooling, which PgBouncer alone does not do.

PgBouncer is a pure connection pooler for PostgreSQL: it multiplexes client connections onto a smaller pool of server connections but does not inspect or route individual queries. ProxySQL, built for MySQL, does both pooling and layer-7 query routing: it parses each statement and can send plain `SELECT` traffic to read replicas (hostgroup 20) while sending everything else, `SELECT ... FOR UPDATE` included, to the primary (hostgroup 10), all defined declaratively in `mysql_query_rules`. This makes ProxySQL a combined connection pool and read/write splitter, whereas PgBouncer requires a separate tool or application-level logic to achieve read/write splitting. Choose ProxySQL when the read/write split needs to be transparent to the application and query-pattern-aware; choose PgBouncer, paired with a separate router or application routing, when you only need connection multiplexing on PostgreSQL. GitHub's use of ProxySQL to cut primary write-node load by 70% during read-heavy operations is a direct result of this query-routing capability that PgBouncer does not have.

**Q: How does a connection pool behave when the database primary fails over, and what breaks?**
**Short:** Pooled connections held open through a primary failover go stale and must be cycled, since HikariCP does not detect it mid-transaction.

When Patroni or RDS Multi-AZ promotes a replica to primary, every checked-out pool connection still points at the demoted or dead old primary, and reusing it fails silently or hangs. HikariCP does not automatically detect a failover mid-transaction; the application sees a connection error only when it next tries to use that pooled connection, which can be seconds after the actual failover completed. Pools sitting behind a virtual IP or DNS name that Patroni updates on failover recover automatically once idle connections are evicted and re-established, but connections held open through the failover moment must be closed and replaced rather than reused. `max-lifetime` does not solve this: HikariCP accepts no value below 30 seconds and never retires a connection that is in use. Set a socket timeout in the driver (pgjdbc `socketTimeout`, off by default) so a hung read fails; HikariCP then evicts the connection when the driver reports a connection error (SQLState `08...` or `57P01` to `57P03`). List all nodes in the JDBC URL with `targetServerType=primary`, so new connections go only to the promoted node, and keep `connection-timeout` low so callers fail fast in the meantime. AWS RDS Proxy handles this transparently by holding client connections open across a Multi-AZ failover while it re-establishes the backend connection, which is the main reason teams adopt it for Lambda-to-RDS failover resilience.

**Q: What does PgBouncer's SHOW POOLS command tell you, and how do you diagnose pool exhaustion from it?**
**Short:** SHOW POOLS counters reveal whether client demand, server pool sizing, or a connection leak is causing pool exhaustion.

PgBouncer's `SHOW POOLS` reports per-pool counters such as `cl_active`, `cl_waiting`, `sv_active`, and `sv_idle` that reveal whether client demand is outrunning the server-side pool. `cl_active` counts client connections that are linked to a server connection or idle with nothing to send, `cl_waiting` counts clients queued because no server connection is free, `sv_active` counts server connections in use, and `sv_idle` counts server connections sitting ready. A healthy pool keeps `cl_waiting` at zero with a comfortable margin of `sv_idle`; sustained `cl_waiting > 0` means `default_pool_size` needs to grow or queries are holding connections too long. If `sv_active` stays at the pool size while `pg_stat_activity` shows many sessions `idle in transaction`, clients hold their transactions open and do not give the server connections back. Compare `cl_active` to `sv_active` as a multiplexing ratio: many clients mapped to few server connections confirms PgBouncer is working, while a ratio near 1:1 means multiplexing isn't happening at all; feed `SHOW POOLS` into a metrics pipeline on a fixed interval rather than checking it only after something breaks.

**Q: How do you size and isolate connection pools in a multi-tenant database serving many services?**
**Short:** Multi-tenant pool isolation needs per-tenant PgBouncer pools with capped limits so one noisy tenant cannot starve the rest.

Each tenant sharing a single PostgreSQL instance competes for the same fixed `max_connections` budget, so naive per-service pools multiplied across dozens of tenants quickly exceed it. The fix is a shared pooling layer (PgBouncer) with a separate pool per database or per tenant schema, each capped by a `pool_size` (per database in `[databases]`, else `default_pool_size`) proportional to that tenant's actual concurrency needs rather than a uniform default. For noisy-neighbor protection, set `max_db_client_connections` and `max_user_client_connections` (PgBouncer 1.24+) so one high-traffic tenant cannot starve server connections away from smaller tenants, and consider a dedicated PgBouncer instance for tenants with strict latency SLAs. Monitor per-pool `cl_waiting` independently so exhaustion in one tenant's pool is visible without being masked by healthy aggregate metrics across the whole cluster. This isolation mirrors the RLS-based data isolation used elsewhere in multi-tenant systems — connection pooling needs the same per-tenant boundary thinking, not just a bigger shared pool.

---

## 13. Best Practices

- **Never use default pool sizes in production** — the default `maximum-pool-size=10` in HikariCP is rarely correct; calculate based on your concurrency and query duration.
- **Monitor pending connections continuously** — any sustained pool waiters indicate under-provisioning or slow queries.
- **Set `max-lifetime` below the database/firewall idle timeout** — prevents connections from being silently closed by a firewall or DB server timeout.
- **Enable `leak-detection-threshold` in development** — catches connection leaks before they reach production.
- **Deploy PgBouncer before Kubernetes scale-out** — add PgBouncer as infrastructure before your application scales past a handful of instances.
- **Use try-with-resources for all JDBC operations** — prevents connection leaks on exception paths.
- **Set `idle_in_transaction_session_timeout` at the PostgreSQL level** — defend against application bugs that leave transactions open.
- **Run PgBouncer 1.26.1 or later.** 1.26.1 (October 14, 2026) fixes CVE-2026-107350, where a second StartupMessage during SCRAM authentication against a nonexistent database lets a user who knows one `auth_file` password log in as other SCRAM users (1.17.0 to 1.26.0). 1.26.0 fixed CVE-2026-19888 (an unauthenticated SCRAM message without a nonce crashes PgBouncer, present since 1.11.0), CVE-2026-6668 (an oversized pre-auth packet hangs the single-threaded process), and CVE-2026-6669 (an unbounded SCRAM iteration count from the server stalls every client).
- **Run `SHOW POOLS` in PgBouncer regularly** — check the ratio of `cl_active` (client connections that do not wait) to `sv_active` (server connections in use) to verify multiplexing is working.

---

## 14. Case Study

**Scenario**: A Spring Boot e-commerce application with 50 Kubernetes pods, each with HikariCP pool size 20. Total: 1000 connections to PostgreSQL. The team had raised `max_connections` to 1100 so that all of them fit. Developers observe sporadic `SQLTransientConnectionException: Connection is not available, request timed out` errors during peak traffic. Database CPU is 90% even though QPS is only 5K/second (a 4-core database should handle 20K+ QPS).

**Root cause analysis**:
```mermaid
pie showData
    title pg_stat_activity — 1000 connections during peak
    "Idle (not executing)" : 600
    "Active (executing queries)" : 300
    "Idle in transaction (stalled)" : 100
```

PostgreSQL backend count: 1000 processes × 8MB RAM = 8GB RAM consumed by connections alone; context-switching overhead comes from the scheduler juggling 1000 processes on 4 cores. The 100 idle-in-transaction connections are stalled transactions: application code calls an external payment API with a 30s timeout while holding a DB connection inside a `@Transactional` method, so 100 connections are stuck for 30s each — blocked permanently during high load.

**Fixes applied**:
1. PgBouncer DaemonSet (4 nodes × 1 PgBouncer each):
   - Each PgBouncer: `default_pool_size = 25` → 4 PgBouncer × 25 = 100 PostgreSQL connections
   - App pods connect to node-local PgBouncer (Unix socket)
   - PostgreSQL connections: 1000 → 100

2. HikariCP reconfigured:
   - `maximum-pool-size = 5` (per pod to PgBouncer — PgBouncer handles multiplexing)
   - `connection-timeout = 10000` (fail fast — don't queue for 30s)
   - `leak-detection-threshold = 30000`

3. Application fix:
   - External API calls moved outside `@Transactional` boundary
   - `idle_in_transaction_session_timeout = 10000` added to PostgreSQL

4. PostgreSQL:
   - `max_connections = 200` (sufficient for 100 PgBouncer + 100 direct admin connections)

**Results**:
- PostgreSQL backend processes: 1000 → 100 (90% RAM reduction)
- Database CPU: 90% → 35%
- Connection timeout errors: 0 (during normal operations)
- P99 query latency: 450ms → 25ms (context switching eliminated)

**Put simply.** "Every number in this incident falls out of one multiplication — pods times pool size — and every fix is an attempt to take one of those two factors out of the application's hands."

| Symbol | What it is |
|--------|------------|
| `pods × pool_size` | Connections the database is asked to hold. `50 × 20 = 1000` here |
| `backends × RAM_per_backend` | Memory PostgreSQL burns on connection state alone, before caching a single page |
| `pgbouncers × default_pool_size` | Connections the database actually holds after the fix. `4 × 25 = 100` |
| multiplexing ratio | Client connections ÷ server connections. How many app-side connections each real backend serves |
| `idle_in_txn × stall_duration` | Connection-seconds destroyed by holding a transaction open across a remote API call |

**Walk one example.** The before and after, one line at a time:

```
  BEFORE
    connections   50 pods x 20 pool          = 1000   vs 4 cores x 2 + 1 = 9  -> 111x over
    memory        1000 backends x 8 MB       = 8000 MB = 7.81 GiB of pure connection state
    scheduling    1000 processes on 4 cores  =  250 runnable per core
    of those 1000 : 300 active, 600 idle, 100 idle-in-transaction

  AFTER
    connections   4 PgBouncer x 25           =  100   vs max_connections 200  -> 50% headroom
    memory        100 backends x 8 MB        =  800 MB = 0.78 GiB
    multiplexing  50 pods x 5 = 250 client / 100 server   =   2.5:1

  DELTA
    connections   1000 -> 100                = 90% fewer
    memory        7.81 -> 0.78 GiB           = 7.03 GiB returned to the buffer cache
    p99 latency   450 ms -> 25 ms            = 18x faster
```

**Where the 100 stalled connections came from.** Each `@Transactional` method calling a payment API with a 30 s timeout holds its connection for the full 30 s, so `100 connections × 30 s = 3000 connection-seconds` are consumed per stall wave. At 5 ms a query, the traffic of the scenario needs `5000 QPS × 0.005 s = 25` connections. Those 100 stalled connections are four times the entire legitimate working set — held by code that is not talking to the database at all. This is why moving the external call outside the transaction boundary mattered as much as PgBouncer did: PgBouncer shrinks the connection count, but only the application fix shrinks `W`, and Little's Law says `W` is half the product.
