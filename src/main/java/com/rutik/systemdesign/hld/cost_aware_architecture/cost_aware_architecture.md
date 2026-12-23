# Cost-Aware Architecture

How an architecture choice turns into a monthly bill, and how to compare designs in dollars before you build one.

---

## 1. Concept Overview

Cost-aware architecture treats money as a design constraint, next to latency, availability and durability. The practical
output is one number per design: **cost per request** (or per user, per stream, per order), split by the component that
charges it.

Four choices decide most of the bill for a typical web system:

1. **Where bytes cross a boundary.** Internet egress, zone crossings, region crossings and NAT gateways all bill per gigabyte.
2. **Which store answers a read.** A cache, a replica and a shard can each absorb the same load at very different prices.
3. **Which storage tier holds each byte.** S3 Standard costs 5.75 times as much per gigabyte as Glacier Instant Retrieval.
4. **What the unit of billing is.** One PUT per event and one PUT per 5,000 events store the same data at prices 5,000 times apart.

This module owns those design choices. [Cloud Cost Optimization and FinOps](../../devops/cloud_cost_optimization_finops/cloud_cost_optimization_finops.md)
owns the practice around the bill: tagging, commitments, Spot, rightsizing and anomaly alerts. The two act at different times.
FinOps lowers the price of the units you use. Architecture lowers the number of units.
The cost of each extra nine is in [Availability Engineering](../availability_engineering/availability_engineering.md).

All dollar figures in this module are us-east-1, on demand, from the AWS Price List files published between 2026-12-10 and
2026-12-22, unless a line says otherwise. Free tiers and negotiated discounts are left out. Prices change, so refresh them
before you quote a total. The method and the ratios last longer than the numbers.

---

## 2. Intuition

**A cloud architecture is a road network with toll gates.** Compute is the fuel. Most teams watch the fuel gauge, because
instances are visible in the console. The tolls are charged on arrows in the diagram, and nobody draws a price on an arrow.

**Mental model.** For each arrow, write the bytes and the calls per request. For each box, write the hours and the gigabytes
stored. Multiply by the price. The largest product is the only one that deserves design work this quarter.

**Why it matters.** The design fixes the bill for years. A team can rightsize an instance in an afternoon. It cannot
quickly undo a protocol that sends 40 KB where 12 KB would do, or a table layout that needs three copies of 1 TB.

**Key insight.** Cost follows a billing dimension, not a component. "The database is expensive" is not actionable. "We pay
for four copies of the same terabyte to get CPU" is, because it names the dimension to attack.

---

## 3. Core Principles

**Price the arrows, not only the boxes.** In the reference workload in section 6.1, egress, NAT and zone crossings
are 78% of the bill. Compute is 3%.

**Use a unit cost, not a total.** A total that rises 40% means nothing alone. If traffic rose 60%, the unit cost fell. Pick a
unit the business recognizes, and keep it stable across designs so that you can compare them.

**Separate fixed cost from marginal cost.** A Multi-AZ database costs the same at 10 requests per second as at 1,000. The
marginal cost tells you what growth costs. The fixed cost tells you what an idle region or an extra environment costs.

**Find the billing dimension that dominates, then change its count.** Every service bills on two or three dimensions. S3 bills
on gigabytes, requests and retrieval. A design is cheap when its natural unit of work matches a cheap dimension.

**Reliability has a price, so state it as a line item.** The second zone, the standby and the spare capacity are real costs.
Name the failure each one covers. Then a reviewer can decide to keep it, and nobody deletes it by accident in a savings drive.

**Stop when engineering costs more than the saving.** A change that saves $400 per month and takes two engineer-weeks does
not pay for itself in a year at most salaries. Put the engineering estimate next to the saving in the design document.

---

## 4. Types / Architectures / Strategies

### 4.1 The billing dimensions

| Dimension | Example price | What makes it grow | Design lever |
|---|---|---|---|
| Instance hours | m7g.large, $0.0816 per hour | Peak load, zone redundancy | Work per request, statelessness |
| Internet egress | $0.09 per GB for the first 10 TB, $0.05 past 150 TB | Response size, media | Compression, field selection, CDN |
| Zone crossing | $0.01 per GB in each direction | Chatty services, cross-zone reads | Zone-local routing, fewer hops |
| Region crossing | $0.02 per GB, us-east-1 to us-west-2 | Replication, remote reads | Replicate less data, not all data |
| NAT processing | $0.045 per GB plus $0.045 per hour | Private subnets that call public endpoints | Gateway endpoints |
| Storage | $0.004 to $0.25 per GB-month | Retention, copies, indexes | Tiers, expiry, fewer replicas |
| Requests | $0.40 to $25 per million | Small units of work | Batching, coalescing |
| Provisioned memory | About $9.70 per GiB-month in ElastiCache for Valkey | Working-set size | Cache the hot set only |

### 4.2 Egress strategies

- **Send fewer bytes.** Compression, sparse field sets and correct image sizes cut every downstream charge at the same time.
- **Serve from a CDN.** The CDN has its own per-gigabyte and per-request prices. It wins on large objects. On small ones the
  request fee can dominate (section 6.2). [CDN](../cdn/cdn.md) covers hit rates and origin shielding.
- **Choose a store with no egress fee.** Cloudflare R2 charges no egress. Its list price is $0.0185 per GB-month for Standard
  storage and $0.36 per million reads. The trade is a second vendor and a cross-cloud path for your compute.
- **Move bytes over a free path.** S3 and DynamoDB gateway endpoints carry no additional charge. The same traffic through a
  NAT gateway pays $0.045 per GB.

### 4.3 Storage-tier strategies

| S3 class | Per GB-month | Retrieval per GB | Minimum duration | Fits |
|---|---|---|---|---|
| Standard | $0.023 (first 50 TB) | None | None | Hot data, short-lived data |
| Standard-IA | $0.0125 | $0.01 | 30 days | Read less than about once a month |
| Glacier Instant Retrieval | $0.004 | $0.03 | 90 days | Read about once a quarter, needs milliseconds |
| Glacier Flexible Retrieval | $0.0036 | $0.01 (standard) | 90 days | Backups that can wait hours |
| Intelligent-Tiering | $0.023, then $0.0125, then $0.004 | None | None | Unknown access pattern, large objects |

Standard-IA and Glacier Instant Retrieval bill at least 128 KB per object. Intelligent-Tiering adds $0.0025 per 1,000 objects
per month for monitoring.

### 4.4 Read-capacity strategies

| Move | What you buy | What you pay for | Buys write capacity? |
|---|---|---|---|
| Cache | Reads on the hot set | Memory, by the gigabyte | No |
| Replica | Reads on any query | CPU plus a full copy of the data | No |
| Shard | Reads and writes | CPU, with the data split and not copied | Yes |
| Index or query fix | Reads and often writes | Engineering time, some storage | Indirectly |

[Scaling Reads and Writes](../scaling_reads_and_writes/scaling_reads_and_writes.md) decides which rung is technically right.
This module puts a price on each rung.

### 4.5 Compute-shape strategies

- **Per-request compute** (Lambda) has no idle cost and a high marginal cost. It fits spiky or rare work.
- **Provisioned compute** has an idle cost and a low marginal cost. It fits steady load.
- **In-process composition** removes per-step charges. When steps run in one process, data moves through memory for free. The
  trade is that the steps now scale and fail together.

---

## 5. Architecture Diagrams

### 5.1 Where the money is charged on a request path

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    user([User]) -->|"$0.09 per GB<br/>on the way out"| alb(Load balancer)
    alb --> app(App in zone A)
    app -->|"$0.02 per GB<br/>both directions"| db[(Database<br/>zone B)]
    app -->|"$0.02 per GB"| cache[(Cache<br/>zone C)]
    app -->|"$0.045 per GB"| nat(NAT gateway)
    nat --> s3[(S3)]
    app -->|"no charge"| gw(Gateway endpoint)
    gw --> s3

    class user io
    class alb,app mathOp
    class db,cache base
    class nat lossN
    class gw,s3 train
```

The two paths from the app to S3 deliver identical bytes. The red one costs $4,500 per month at 100 TB, and the green one
costs nothing.

### 5.2 The reference bill by component

```mermaid
xychart-beta
    title "Monthly cost of the reference workload, USD"
    x-axis ["Egress", "NAT", "Zones", "Database", "LB", "Compute", "Cache"]
    y-axis "USD per month" 0 --> 9000
    bar [8158, 2464, 2102, 1626, 857, 536, 510]
```

The inputs are in section 6.1. The three tallest bars are all charges on arrows, and none of them appears in a list of
running instances.

### 5.3 Choosing between a cache, a replica and a shard on cost

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff

    start([Database is full]) --> q0{"Query CPU<br/>already low?"}
    q0 -->|no| fix(Fix the query<br/>or the index)
    q0 -->|yes| q1{"Writes are<br/>the limit?"}
    q1 -->|yes| shard(Shard)
    q1 -->|no| q2{"Small hot set,<br/>stale reads OK?"}
    q2 -->|no| rep(Add replicas)
    q2 -->|yes| q3{"Must the database<br/>survive cache loss?"}
    q3 -->|no| cache(Cache,<br/>small database)
    q3 -->|yes| both(Cache for latency,<br/>replicas for safety)

    class start io
    class q0,q1,q2,q3 mathOp
    class fix,cache train
    class rep,both frozen
    class shard mathOp
```

The last question is the one teams skip. If the database must carry the full load without the cache, then the cache is a
latency feature and saves no money.

### 5.4 Object size decides whether a colder tier pays

```mermaid
xychart-beta
    title "Months for a Glacier Instant Retrieval move to pay back"
    x-axis "Object size" ["64 KiB", "128 KiB", "256 KiB", "400 KiB", "1 MiB"]
    y-axis "Months" 0 --> 24
    bar [21.8, 8.6, 4.3, 2.8, 1.1]
```

The move fee is per object and the saving is per gigabyte. Small objects therefore take longer to pay back, and below about
22 KiB the move never pays.

---

## 6. How It Works - Detailed Mechanics

### 6.1 A cost model you can run

The model takes traffic and bytes per request, and returns the bill by component. The workload is illustrative: 1,000
requests per second on average, a peak of three times that, 40 KB per response, 60 KB of internal traffic per request, and
20 KB per request read from S3 through NAT gateways.

```python
from math import ceil

HOURS = 730                      # AWS bills a month as 730 hours
SECONDS = HOURS * 3600

# USD, us-east-1, on demand, AWS Price List files published 2026-12-10 to 2026-12-22.
PRICE = {
    "m7g.large": 0.0816, "rds.r7g.2xl.multi_az": 1.913, "valkey.r7g.xl": 0.3496,
    "rds_gp3_multi_az_gb": 0.23, "alb_hour": 0.0225, "alb_lcu": 0.008,
    "cross_az_gb": 0.02,         # 0.01 out of one zone plus 0.01 into the other
    "nat_hour": 0.045, "nat_gb": 0.045,
}
INTERNET = [(10_000, 0.09), (40_000, 0.085), (100_000, 0.07), (float("inf"), 0.05)]


def tiered(gb, tiers):
    """Price each slice of volume at its own tier, not the whole volume at the last one."""
    total = 0.0
    for width, rate in tiers:
        used = min(gb, width)
        total += used * rate
        gb -= used
        if gb <= 0:
            break
    return total


def monthly_bill(avg_rps, response_kb, internal_kb, s3_via_nat_kb, *,
                 peak=3, rps_per_node=500, zones=3, db_gb=1_000, cache_nodes=2):
    requests = avg_rps * SECONDS
    gb = lambda kb: requests * kb / 1e6
    # Size for peak after one zone is lost.
    nodes = zones * ceil(avg_rps * peak / rps_per_node / (zones - 1))
    return requests, {
        "internet egress": tiered(gb(response_kb), INTERNET),
        "cross-zone traffic": gb(internal_kb) * (zones - 1) / zones * PRICE["cross_az_gb"],
        "NAT": zones * PRICE["nat_hour"] * HOURS + gb(s3_via_nat_kb) * PRICE["nat_gb"],
        "load balancer": HOURS * PRICE["alb_hour"] + gb(response_kb) * PRICE["alb_lcu"],
        "database": HOURS * PRICE["rds.r7g.2xl.multi_az"] + db_gb * PRICE["rds_gp3_multi_az_gb"],
        "cache": HOURS * PRICE["valkey.r7g.xl"] * cache_nodes,
        "compute": HOURS * PRICE["m7g.large"] * nodes,
    }


def report(**workload):
    requests, bill = monthly_bill(**workload)
    total = sum(bill.values())
    for item, usd in sorted(bill.items(), key=lambda kv: -kv[1]):
        print(f"{item:20s} ${usd:8,.0f}  {usd / total:5.1%}")
    print(f"{'total':20s} ${total:8,.0f}  ${total / (requests / 1e6):.2f} per million requests")
    return total


if __name__ == "__main__":
    before = report(avg_rps=1_000, response_kb=40, internal_kb=60, s3_via_nat_kb=20)
    print()
    after = report(avg_rps=1_000, response_kb=12, internal_kb=15, s3_via_nat_kb=0)
    assert after < before / 2
```

The run prints this bill:

```
  internet egress      $   8,158  50.2%
  NAT                  $   2,464  15.2%
  cross-zone traffic   $   2,102  12.9%
  database             $   1,626  10.0%
  load balancer        $     857   5.3%
  compute              $     536   3.3%
  cache                $     510   3.1%
  total                $  16,255  $6.19 per million requests

  internet egress      $   2,731  43.4%
  database             $   1,626  25.8%
  compute              $     536   8.5%
  cross-zone traffic   $     526   8.3%
  cache                $     510   8.1%
  load balancer        $     269   4.3%
  NAT                  $      99   1.6%
  total                $   6,296  $2.40 per million requests
```

The second run compresses responses to 12 KB, keeps most internal traffic inside one zone, and sends S3 traffic through a
gateway endpoint. The unit cost falls by 61%, and no instance changed.

The model makes three simplifications. It treats the load balancer as billed on bytes only, at one capacity unit per GB per
hour. It assumes that callers pick a zone at random, so two thirds of internal bytes cross a zone. It leaves out logging and
metrics, which can be a large line in practice.

### 6.2 Egress: when a CDN costs more than no CDN

CloudFront pay-as-you-go in North America bills $0.085 per GB for the first 10 TB and $1.00 per million HTTPS requests. The
request fee does not depend on the object size. For 2.628 billion requests per month:

```
  object     direct egress     CloudFront bytes + requests      cheaper
  size       from AWS
  -------    -------------     ---------------------------      ----------
    12 KB      $  2,731          $ 2,573 + $2,628 = $ 5,201      direct
    40 KB      $  8,158          $ 7,357 + $2,628 = $ 9,985      direct
   100 KB      $ 16,940          $14,562 + $2,628 = $17,190      about equal
   500 KB      $ 69,500          $47,020 + $2,628 = $49,648      CloudFront
```

At these list prices the crossover is about 110 KB per response. Below it, a CDN is bought for latency, for origin offload and
for attack absorption, and those are often good reasons. Do not put "saves egress" in the design document for a small-JSON API.
AWS also sells flat-rate CloudFront plans with a fixed monthly price and an allowance, for example $1,000 for 500 million
requests and 50 TB. Check a plan before you model pay-as-you-go.

### 6.3 Cache, replica or shard: the same load, three prices

The load is 40,000 read QPS at peak on 1 TB of data. One db.r7g.2xlarge has 8 vCPUs. At 0.5 ms of CPU per query and a 70%
target, one node serves `8 x 2,000 x 0.7 = 11,200` QPS. These capacity figures are assumptions. Measure your own.

```
  unit                                       monthly price     read QPS     USD per 1,000 QPS
  ---------------------------------------    -------------     --------     -----------------
  replica: $0.956/h + 1 TB at $0.115/GB         $  813           11,200           $ 72.6
  cache: 2 x cache.r7g.xlarge (Valkey)          $  510           36,000           $ 14.2
  shard: Multi-AZ instance, data split          $1,396           11,200           $124.7
```

The shard row has no storage charge because shards divide the data. A replica adds another terabyte. The shard is the dearest
way to buy reads and the only row that also buys writes.

The cache row holds only while two conditions hold: a 90% hit rate, and a database that need not survive a cold cache. The
next listing makes both explicit, and adds the tier-move calculation for section 6.5.

```python
from math import ceil

GIB = 1024 * 1024                # KiB in one GiB


def read_tier_cost(read_qps, hit_rate=0.0, cache_usd=0, survive_cache_loss=False,
                   node_qps=11_200, primary_usd=1_626, replica_usd=813):
    """Monthly cost of a primary, the replicas the load needs, and an optional cache."""
    db_qps = read_qps if survive_cache_loss else read_qps * (1 - hit_rate)
    replicas = max(0, ceil(db_qps / node_qps) - 1)
    return primary_usd + replicas * replica_usd + cache_usd


def months_to_break_even(object_kib, hot=0.023, cold=0.004, move_usd=0.02 / 1_000, min_kib=128):
    """S3 Standard to Glacier Instant Retrieval. None means the move never pays."""
    saving = object_kib / GIB * hot - max(object_kib, min_kib) / GIB * cold
    return move_usd / saving if saving > 0 else None


if __name__ == "__main__":
    print(read_tier_cost(40_000))                                            # replicas only
    print(read_tier_cost(40_000, hit_rate=0.9, cache_usd=510))               # cache, small DB
    print(read_tier_cost(40_000, hit_rate=0.9, cache_usd=510, survive_cache_loss=True))
    for kib in (10, 64, 128, 400, 1024):
        months = months_to_break_even(kib)
        print(kib, "never" if months is None else f"{months:.1f} months")
    assert months_to_break_even(10) is None
```

The first three results are the important ones:

- Replicas only: **$4,065** per month.
- A cache with a database sized for the misses: **$2,136** per month.
- A cache with a database sized to survive losing the cache: **$4,575** per month, which is more than replicas alone.

The cache starts to beat replicas once it absorbs about 7,000 QPS, because `$510 / $72.6 per 1,000 QPS = 7.0`. At 40,000
QPS that is an 18% hit rate. The saving then arrives in steps, because you can only remove a whole replica.

### 6.4 Does one item deserve cache memory?

The same comparison works for one item. A cache.r7g.xlarge Valkey node costs $0.3496 per hour for 26.32 GiB, so one GiB costs
about $9.70 per month. A 4 KB item read from DynamoDB on demand with eventual consistency costs half of a read unit:

```
  one 4 KB cache slot  = $9.70 / 262,144              = $0.0000370 per month
  one uncached read    = 0.5 x $0.125 per million     = $0.0000000625
  break-even           = 592 reads per month          = one read every 74 minutes
  with a second copy for availability                 = one read every 37 minutes
```

An item that is read more often than that pays for its slot. This gives a TTL and an admission rule with a reason behind them.
[Caching](../caching/caching.md) covers eviction and stampedes.

### 6.5 Storage tiers: three ways to lose money on a cheaper tier

Moving to Glacier Instant Retrieval saves $0.019 per GB-month against S3 Standard. Three fees work against it:

- **The move fee** is $0.02 per 1,000 objects. A 128 KiB object pays it back in 8.6 months, and a 1 MiB object in 1.1 months.
- **The minimum billable size** is 128 KB. A 10 KB object is billed as 128 KB, so its colder copy costs more than the hot one.
  The crossover is `128 x 0.004 / 0.023 = 22 KB`.
- **The retrieval fee** is $0.03 per GB. The saving is gone once you read back 63% of the stored bytes in a month
  (`0.019 / 0.03`). For Standard-IA the same limit is 105% (`0.0105 / 0.01`).

S3 Lifecycle does not move objects smaller than 128 KB by default. You can override that with a size filter, so check the
filter before you trust the default. The usual answer for small objects is to pack them into larger ones first.

### 6.6 BROKEN -> FIX: the unit of work sets the price

An archiver copies 10,000 events per second, 1 KB each, from a durable log to S3. Storage for one month of data costs about $604.

```python
import json

PUT_USD = 0.005 / 1_000          # S3 Standard, us-east-1


class Bucket:
    def __init__(self):
        self.objects, self.puts = {}, 0

    def put(self, key, body):
        self.puts += 1
        self.objects[key] = body


class Log:
    """One partition of a durable log. `committed` survives a consumer crash."""

    def __init__(self, events):
        self.events, self.committed = events, 0


# BROKEN: one object per event. Correct, durable, and priced per event.
def archive_each(log, bucket):
    for offset in range(log.committed, len(log.events)):
        bucket.put(f"p0/{offset:012d}.json", json.dumps(log.events[offset]))
        log.committed = offset + 1


# FIX: one object per batch, and the offset moves only after the PUT succeeds.
def archive_batched(log, bucket, batch=5_000, crash_before_commit_of=None):
    while log.committed < len(log.events):
        start = log.committed
        chunk = log.events[start:start + batch]
        # The key comes from the start offset, so a replay overwrites, never duplicates.
        bucket.put(f"p0/{start:012d}.jsonl", "\n".join(map(json.dumps, chunk)))
        if start == crash_before_commit_of:
            raise RuntimeError("crashed after PUT, before commit")
        log.committed = start + len(chunk)


def stored(bucket):
    return [json.loads(line) for body in bucket.objects.values() for line in body.splitlines()]


if __name__ == "__main__":
    events = [{"id": i} for i in range(20_000)]

    each = Bucket()
    archive_each(Log(events), each)

    batched, log = Bucket(), Log(events)
    try:
        archive_batched(log, batched, crash_before_commit_of=5_000)
    except RuntimeError:
        archive_batched(log, batched)            # restart from the committed offset

    assert stored(each) == stored(batched) == events
    monthly_events = 10_000 * 730 * 3600         # 10,000 events per second
    print(each.puts, batched.puts)               # 20000 5
    print(f"per event: ${monthly_events * PUT_USD:,.0f} per month")
    print(f"batched:   ${monthly_events / 5_000 * PUT_USD:,.2f} per month")
```

The broken version is correct and durable, and it costs **$131,400** per month in PUT requests. The fixed version costs
**$26.28** for the same bytes. The listing also crashes the fixed version between the PUT and the commit. It then restarts
and checks that no event is lost or duplicated.

Two details carry the correctness. The offset moves only after the PUT succeeds, so a crash replays a batch and loses nothing.
The key comes from the start offset, so the replay writes the same object again. A batch of 5,000 events fills in half a second
at this rate. On a quiet partition, add an age limit so that data does not wait for a full batch.

Batching has a cost too: readers see events later, and a reader that wants one event must fetch a larger object.

### 6.7 Steps, transitions and in-process calls

A Step Functions Standard workflow costs $25 per million state transitions. One transition per order is trivial. A pipeline
that makes three transitions per second for every video stream is different:

```
  3 transitions/s x 2,628,000 s = 7.88 million per month = $197 per stream per month
  1,000 streams                                          = $197,100 per month
```

The same three steps as function calls in one process have no per-step charge. Use a workflow engine for steps that are slow,
rare or need durable state. Do not use one for an inner loop. The decision itself is covered in
[Long-Running Tasks and Workflows](../long_running_tasks_and_workflows/long_running_tasks_and_workflows.md).

### 6.8 Per-request or provisioned compute

A Lambda function with 512 MB that runs for 100 ms costs $1.03 per million requests. One m7g.large costs $59.57 per month. The
two are equal at 57.6 million requests per month, or 22 requests per second on average. With two instances for availability, the
break-even doubles to 44. Below that, idle capacity is the larger waste. Above it, the per-request premium is.
[Serverless and FaaS](../../devops/serverless_and_faas/serverless_and_faas.md) covers cold starts and concurrency limits.

---

## 7. Real-World Examples

- **Prime Video, stream monitoring (2023).** The team moved a video-quality monitor from Step Functions, Lambda and S3 to one
  process on ECS. It reported a cost reduction of over 90%. The two largest drivers were state transitions and S3 calls that passed
  video frames between steps. The first design also hit a hard limit at about 5% of the expected load. Source:
  [InfoQ summary, May 2023](https://www.infoq.com/news/2023/05/prime-ec2-ecs-saves-costs).
- **Canva, S3 tiering (2023).** Canva held about 230 PB in S3 and moved about 130 PB to Glacier Instant Retrieval. The move
  touched about 80 billion objects. It cost over $1.6 million one time and saves about $3.6 million per year. The team started
  with buckets whose average object was 400 KB or larger, because the move fee is per object. Source:
  [Canva Engineering](https://www.canva.dev/blog/engineering/optimising-s3-savings/).
- **Dropbox, Magic Pocket (2016 to 2017).** Dropbox moved user data from AWS to its own storage. Its S-1 filing, as reported by
  [Data Center Knowledge](https://www.datacenterknowledge.com/cloud/here-s-how-much-money-dropbox-saved-by-moving-out-of-the-cloud),
  shows infrastructure cost falling by $39.5 million in 2016 and $35.1 million in 2017.
- **37signals, cloud exit (2023 to 2024).** The company reported a cloud bill that fell from $3.2 million to $1.3 million per
  year after it bought about $700,000 of servers. All of the remaining $1.3 million was S3, with almost 10 PB stored. Source:
  [37signals, October 2024](https://world.hey.com/dhh/our-cloud-exit-savings-will-now-top-ten-million-over-five-years-c7d9b5bd).

Dropbox and 37signals share a profile: large, steady and predictable load. That profile gets the least value from elastic pricing.
Neither result transfers to a small team with spiky traffic.

---

## 8. Tradeoffs

| Choice | Saves | Costs you |
|---|---|---|
| Zone-local routing | $0.02 per GB on internal traffic | Uneven load per zone, and harder failover |
| Single-zone deployment | Zone crossings and the standby | A zone outage is a full outage |
| Aggressive compression | Egress, load balancer bytes | CPU, some latency on small payloads |
| Cache with a small database | $1,929 per month in section 6.3 | Cache loss becomes an outage |
| Large batches | Request fees | Delay, and larger reads for one record |
| Colder storage tier | Up to 83% of storage price | Retrieval fees, minimum duration, move fee |
| One process instead of many steps | Transition and transfer fees | Shared scaling and shared failure |
| Shorter log retention | Storage and indexing | Less evidence in an incident |
| Second vendor for storage | Egress | Another contract, another failure mode |

| Question | Cache | Replica | Shard |
|---|---|---|---|
| Price per 1,000 read QPS (section 6.3) | $14.2 | $72.6 | $124.7 |
| Extra copies of the data | Hot set only | One full copy each | None |
| Consistency cost | Staleness, invalidation | Replication lag | Cross-shard queries |
| Operational cost | Low | Low | High, and hard to reverse |

---

## 9. When to Use / When NOT to Use

**Use a cost model when:**

- A design review compares two or more architectures. Put the unit cost of each one in the same table.
- A component has a usage-based price and your unit of work is small: events, frames, log lines, function steps.
- Data crosses a region, a zone or the internet at more than about 10 TB per month.
- The system will grow by ten times. Run the model at that size. Fixed costs fade and marginal costs decide.
- You price a product tier. A plan that costs $2 to serve and sells for $1 is an architecture problem.

**Do not optimize for cost when:**

- The product has no users yet. Speed of change is worth more than a $300 saving.
- The saving removes a redundancy that a stated availability target needs.
- The bill is dominated by one line and the proposal is about another.
- A commitment or a rightsizing exercise gives the same saving with no design change. Do that first.

---

## 10. Common Pitfalls

**1. Small objects and per-object fees (illustrative).** A team moved 2 billion thumbnails of 10 KB each to Glacier Instant
Retrieval, with a size filter that overrode the 128 KB default. The move fee was `2 billion x $0.02 / 1,000 = $40,000`. Before
the move, 20 TB in S3 Standard cost $460 per month. Afterwards each object was billed as 128 KB, which is 256 TB, or $1,024 per
month. The team paid $40,000 to more than double the bill. *Fix:* pack thumbnails into larger objects, or leave them in Standard.

**2. S3 traffic through a NAT gateway (illustrative).** A data job in private subnets read 300 TB per month from S3 in the same
region. NAT processing cost `300,000 GB x $0.045 = $13,500` per month. A gateway endpoint carries the same traffic at no
additional charge. *Fix:* add S3 and DynamoDB gateway endpoints to the default network template, so that no team has to remember.

**3. Paying for requests that somebody else sends.** In April 2024 an engineer reported a bill of over $1,300 for a private,
nearly empty S3 bucket. An open-source tool used the same bucket name as its default, and sent nearly 100 million PUT requests
in one day. S3 billed the rejected requests to the bucket owner. AWS waived the bill, and on May 13, 2024 it
[stopped charging owners](https://aws.amazon.com/about-aws/whats-new/2024/05/amazon-s3-no-charge-http-error-codes/) for
unauthorized requests from outside their organization. The general lesson stands: any public, usage-priced endpoint lets a
stranger spend your money. *Fix:* put a rate limit and a budget alarm in front of each one.

**4. A cache that saves money only on paper (illustrative).** A team removed three replicas after a cache reached a 90% hit rate,
and saved $2,439 per month. A cache failover then sent 40,000 QPS to a database sized for 11,200, and the site was down for
35 minutes. *Fix:* decide in the design document whether the database must survive a cold cache. If it must, book the
cache as a latency cost and keep the replicas. Otherwise add request coalescing and load shedding, and test the failure.

**5. An average that hides one expensive tenant (illustrative).** The average cost was $0.90 per account per month, against a price
of $5. One integration customer polled a 2 MB export every 10 seconds. That is `262,800 calls x 2 MB = 526 GB`, or about $47
per month in egress for one $5 account. *Fix:* track unit cost at the 99th percentile of customers as well as the mean, and
give that customer a conditional request or a webhook.

**6. Region copies of data that nobody reads (illustrative).** A second region replicated 200 TB per month of raw events "for
disaster recovery." Transfer cost `200,000 x $0.02 = $4,000` per month, plus a second copy in storage. The recovery plan only
needed the aggregates, which were 2 TB. *Fix:* derive the replicated data set from the recovery plan. See
[Multi-Region and Data Residency](../multi_region_and_data_residency/multi_region_and_data_residency.md).

---

## 11. Technologies & Tools

| Tool | Use in a design review |
|---|---|
| AWS Price List files | Machine-readable prices with a publication date, for a model you can rerun |
| AWS Pricing Calculator | A shareable estimate for one design |
| Infracost | Posts the estimated cost change on an infrastructure-as-code pull request |
| OpenCost | Splits Kubernetes cluster cost by namespace and workload |
| CloudFront, Cloudflare R2 | Two different answers to egress pricing |
| S3 Storage Lens | Shows object counts, sizes and request patterns before a tier move |
| S3 gateway endpoints | Remove NAT processing for S3 and DynamoDB traffic |
| Valkey on ElastiCache | $0.3496 per hour for cache.r7g.xlarge, against $0.437 for the Redis OSS engine |

---

## 12. Interview Questions with Answers

**Q: Which part of a web system's cloud bill do engineers most often miss?**
**Short:** Data movement: internet egress, zone crossings and NAT processing bill per gigabyte and appear on no list of running instances.

Data movement is the line that engineers miss most often. Instances are visible in a console, but a charge on an arrow between two boxes is not. In the worked example in this module, egress, NAT and zone crossings are 78% of the bill and compute is 3%. Draw the request path, write bytes per request on each arrow, and multiply before you discuss instance sizes.

**Q: Does adding a cache always reduce cost?**
**Short:** No. A cache saves money only if the database behind it shrinks; if the database must survive a cold cache, the cache is an added cost.

A cache saves money only when you remove database capacity because of it. In the example here, replicas alone cost $4,065 per month and a cache with a small database costs $2,136. If the database must carry the full load after a cache failure, the total is $4,575, which is worse than no cache. It can still be the right choice for latency. State which of the two reasons you are using.

**Q: How do you calculate cost per request for a design?**
**Short:** Multiply bytes, calls, hours and stored gigabytes per component by their prices, add them up, and divide by monthly requests.

Start from traffic and work through each component's billing dimensions. Write average requests per second, bytes per response, internal bytes per request and calls per request. Size instances for peak plus one lost zone. Then multiply by price and divide by monthly requests, which is average rate times 2.628 million seconds. Report dollars per million requests, because fractions of a cent per request are hard to compare.

**Q: When does a CDN cost more than serving directly from the cloud?**
**Short:** On small objects, because the per-request fee outweighs the per-gigabyte saving; at AWS list prices the crossover is about 110 KB.

A CDN with a per-request fee can cost more when responses are small. CloudFront pay-as-you-go charges $1.00 per million HTTPS requests in North America, whatever the size. For 2.6 billion requests of 40 KB, the CDN costs $9,985 against $8,158 for direct egress. At 500 KB the CDN is about 29% cheaper. For a small-JSON API, justify the CDN by latency, origin offload or protection, and check flat-rate plans.

**Q: Compare a cache, a read replica and a shard on cost.**
**Short:** A cache is cheapest per read, a replica pays for a full data copy, and a shard costs most per read but is the only one that adds writes.

They buy different things at different prices. In the worked example, 1,000 read QPS costs about $14 from a cache, $73 from a replica and $125 from a shard. The cache holds only the hot set and accepts staleness. The replica copies all the data. The shard divides the data and adds write capacity, but it is the hardest to reverse. Fix the query first, since an index often removes the need for all three.

**Q: How do you reduce internet egress cost?**
**Short:** Send fewer bytes first with compression and field selection, then route large objects through a CDN or a store with no egress fee.

Reduce bytes before you change who carries them. Compression, sparse fields, pagination and correct image sizes cut egress, load balancer bytes and client latency at once. Next, serve large objects through a CDN, or keep them in a store with no egress fee such as Cloudflare R2. Conditional requests help when clients poll, because a 304 response has no body. Measure bytes per response by endpoint, since a few endpoints usually dominate.

**Q: Why can moving data to a colder storage tier increase the bill?**
**Short:** Colder tiers add per-object move fees, a minimum billable size, a minimum duration and retrieval fees, which can exceed the storage saving.

The colder tier has a lower storage price and four extra charges. S3 Glacier Instant Retrieval bills at least 128 KB per object, keeps you for 90 days, charges $0.03 per GB retrieved, and costs $0.02 per 1,000 objects to enter. Objects under about 22 KB cost more there than in S3 Standard. Check the size distribution and the read rate before you write the lifecycle rule, not the average age of the data.

**Q: How do you decide whether tiering a bucket is worth it?**
**Short:** Divide the per-object move fee by the monthly saving per object; for Glacier Instant Retrieval, 128 KiB pays back in 8.6 months and 1 MiB in 1.1.

Calculate the payback time from object size, then compare it with how long you keep the data. The move fee is fixed per object and the saving scales with bytes, so object size decides. If the data expires before payback, do nothing. Then check reads: for Glacier Instant Retrieval, the saving is gone once you read back 63% of the bytes in a month. Canva used a 400 KB average object size as its first cut.

**Q: What does cross-zone traffic cost and how do you reduce it?**
**Short:** AWS charges $0.01 per GB in each direction between zones; cut it with zone-local routing, fewer hops and local cache replicas.

A gigabyte that crosses a zone costs $0.02 in total, $0.01 on each side. With three zones and random routing, two thirds of internal traffic crosses. Prefer endpoints in the caller's zone, read from a local replica, and merge chatty calls. Keep a fallback to other zones, because strict locality turns a zone failure into an outage. Do not collapse to one zone to save this charge unless the availability target permits it.

**Q: Why do per-event writes to object storage get expensive?**
**Short:** Object stores bill per request, so 10,000 one-event PUTs per second cost $131,400 a month while batches of 5,000 cost about $26.

The request fee does not depend on object size, so tiny objects pay the full fee for almost no data. Buffer events and write one object per batch. The safe pattern reads from a durable log, writes the object, and only then commits the offset. Derive the key from the start offset so that a replay overwrites the same object. The trade is freshness, so set both a size limit and an age limit.

**Q: When is serverless compute cheaper than instances?**
**Short:** At low or spiky load; a 512 MB, 100 ms Lambda function matches one m7g.large at about 22 requests per second on average.

Serverless wins when idle capacity would be the larger cost. At $1.03 per million requests against $59.57 per month for an m7g.large, the break-even is 57.6 million requests per month. With two instances for availability it is about 44 requests per second. Above that, steady traffic is cheaper on instances if one instance can really serve it. Include operations effort in the comparison, because a small team may accept a premium to run nothing.

**Q: How do you keep a cost cut from damaging reliability?**
**Short:** List each redundancy with the failure it covers and its price, so that a cut is a stated decision to accept that failure.

Make redundancy visible as its own line. For each standby, zone and spare node, write the failure it covers, the monthly price and the availability target that needs it. A proposal to remove one then becomes a proposal to accept a named failure. The person who owns the target can agree or refuse. Cuts go wrong when the spare capacity looks like waste on a utilization chart.

**Q: What is the difference between fixed and marginal cost in an architecture?**
**Short:** Fixed cost is paid at zero traffic, marginal cost is what one more request adds; growth depends on the second, extra regions on the first.

Fixed cost exists before the first request, and marginal cost scales with traffic. A Multi-AZ database and NAT gateway hours are fixed. Egress and request fees are marginal. A design with low fixed cost suits many small tenants or environments, and one with low marginal cost suits growth. Compare designs at present traffic and at ten times that, because the cheaper one often changes.

**Q: How do you decide whether an item should be cached at all, on cost alone?**
**Short:** Compare the monthly price of its memory with the price of the reads it avoids; a 4 KB DynamoDB item breaks even at one read per 74 minutes.

An item belongs in the cache if the reads it avoids cost more than its slot. ElastiCache for Valkey memory costs about $9.70 per GiB-month on a cache.r7g.xlarge, so a 4 KB slot is $0.000037 per month. An eventually consistent DynamoDB read of 4 KB costs $0.0000000625. That gives 592 reads per month as the break-even. Use it to set an admission rule and a TTL, then adjust for the latency you need.

**Q: When would you merge microservice steps into one process for cost reasons?**
**Short:** When steps exchange large data at high frequency and scale together, so transfer and per-step fees exceed the value of separate scaling.

Merge steps when the traffic between them is the main cost and they have the same scaling profile. Prime Video did this for a stream monitor that passed video frames through S3 and made several state transitions per second. It reported a cost reduction of over 90%. Keep steps separate when they scale differently, belong to different teams or need failure isolation. The deployment boundary and the code module boundary can differ, so merge the process and keep the modules.

**Q: When does leaving the public cloud make sense on cost?**
**Short:** When load is large, steady and predictable, storage or egress dominates, and the company can run hardware; spiky or small loads rarely qualify.

It makes sense for large, steady load where elastic pricing buys little. Dropbox and 37signals both fit that profile and both published savings. Count people, hardware refresh, space, power, spare capacity and the migration itself. Try cheaper steps first: commitments, tiering, a CDN contract, or a storage vendor with no egress fee. Move one heavy workload before you plan a full exit.

**Q: A bill rose 40% in a month. How do you find the architectural cause?**
**Short:** Check unit cost first, then find the billing dimension that grew faster than traffic, and trace it to a change in bytes, calls or copies.

Divide the bill by requests before anything else, because growth may explain it. If the unit cost rose, group the bill by usage type rather than by service, and find the dimension that outgrew traffic. A jump in bytes suggests a payload or routing change. A jump in requests suggests lost batching or a retry loop. A jump in gigabyte-months suggests retention or an extra copy. Then compare the date with the deployment history.

---

## 13. Best Practices

- Put a cost table in every design document: unit cost at present load and at ten times that load, for each option.
- Record the price source and its date next to the number. A model with undated prices cannot be checked.
- Write bytes per request on the arrows of the architecture diagram.
- Use average traffic for usage charges and peak traffic for provisioned capacity. Mixing them is the most common modelling error.
- Add gateway endpoints for S3 and DynamoDB to the default network template.
- Batch before you negotiate. A 5,000-fold cut in requests is larger than any discount.
- Read the object-size distribution before you write a lifecycle rule.
- State whether the database must survive a cold cache, and test the answer.
- Track unit cost for the most expensive 1% of customers as well as the average.
- Give every savings proposal an engineering estimate and a payback time.

---

## 14. Case Study

### Cutting an activity-feed API from $6.19 to $2.40 per million requests (illustrative)

**Problem.** A feed API serves 1,000 requests per second on average and 3,000 at peak. It costs $16,255 per month. Leadership asks
for a 50% cut without a lower availability target. The first proposal is to halve the number of instances.

**Analysis.** The bill from section 6.1 rejects that proposal at once. Compute is $536, so removing all of it would save 3%. It
would also remove the zone redundancy.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    start([Bill: $16,255]) --> s1(Gateway endpoint<br/>saves $2,365)
    s1 --> s2(Compress to 12 KB<br/>saves $6,017)
    s2 --> s3(Zone-local calls<br/>saves $1,577)
    s3 --> done([Bill: $6,296])

    class start io
    class s1,s2 train
    class s3 mathOp
    class done base
```

The order is by risk. The endpoint is a routing change. Compression is a configuration change with a CPU check. Zone-local
routing changes failure behaviour, so it comes last and gets a test.

| Step | Change | Monthly saving | Risk and check |
|---|---|---|---|
| 1 | S3 gateway endpoint | $2,365 | Bucket policies that check source IP. Test each bucket. |
| 2 | Compression and sparse fields, 40 KB to 12 KB | $6,017 (egress and load balancer) | CPU rises. Hold the 99th percentile latency. |
| 3 | Prefer same-zone endpoints and merge two internal calls | $1,577 | Uneven zones. Fail one zone in a test. |

**Options that the team rejected:**

- **A CDN for the API.** Responses are private and 12 KB. The CDN would cost $5,201 against $2,731 for direct egress.
- **One zone.** It would save the remaining $526 of zone traffic, and it breaks the availability target.
- **Removing the cache.** It saves $510. The feed query then needs at least one more replica at $813.

**Result.** The bill falls to $6,296, or $2.40 per million requests. The largest line is still egress. The second is the
database at 26%, which is a fixed cost. The next doubling of traffic therefore costs less than double, and the team stops here.

**Discussion questions:**

1. Traffic grows by ten times. Which line grows fastest, and at what response size does a CDN become cheaper?
2. The product adds a second region for latency. Which lines double, and which do not?
3. A customer asks for a bulk export of 50 GB per day. What do you charge, and which path do the bytes take?

---

**Related modules:** [Capacity Estimation](../capacity_estimation/capacity_estimation.md) derives the traffic numbers that feed
this model. [Scaling Reads and Writes](../scaling_reads_and_writes/scaling_reads_and_writes.md) decides which rung is technically
right. [Large Blobs and Media Pipelines](../large_blobs_and_media_pipelines/large_blobs_and_media_pipelines.md) covers direct
upload and download paths. [Token Economics](../../llm/token_economics_and_cost_optimization/token_economics_and_cost_optimization.md)
applies unit cost to model calls.
