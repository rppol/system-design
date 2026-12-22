# High-Level Design (HLD) — Master Overview

## What is High-Level Design?

High-Level Design (HLD) describes the **overall architecture** of a system — the major components, how they interact, what technologies are used, and how the system satisfies non-functional requirements like scalability, availability, and performance.

HLD answers: *"What are the components and how do they fit together?"*
LLD answers: *"How is each component implemented internally?"*

---

## Intuition

> **One-line analogy**: HLD is like designing a city — deciding where the roads, bridges, and districts go; LLD is like designing a single building within that city.

**Mental model**: A system design interview starts HLD: What are the services? How do they communicate? Where does data live? How do we scale? Once the blueprint is clear, LLD fills in the implementation: what classes exist within each service, what patterns do they use, how are edge cases handled? You can't skip HLD to get to LLD — you'd be designing rooms without knowing if the building is one floor or ten.

**Why it matters**: HLD failures (wrong database, wrong communication model, wrong sharding strategy) are expensive to fix in production. Getting HLD right is a force multiplier on everything that follows.

**Key insight**: Every HLD decision is a tradeoff — consistency vs availability (CAP), latency vs throughput, storage cost vs query speed. The best HLD answers don't just say "use Redis" — they say "use Redis because the access pattern is 95% reads, data fits in memory, and sub-millisecond latency matters here."

---

## HLD vs LLD

| Aspect | HLD | LLD |
|--------|-----|-----|
| Focus | System architecture | Class/module design |
| Audience | Architects, senior engineers | Developers |
| Output | Architecture diagrams, component specs | Class diagrams, sequence diagrams, code |
| Patterns | Sharding, replication, caching, CDN | Design patterns (GoF), SOLID |
| Questions | "What databases?", "How do we scale?" | "What classes?", "What methods?" |

---

## The System Design Interview Framework

Use this 5-step approach in every system design interview:

### Step 1: Clarify Requirements (5 min)
**Functional requirements** — what the system does:
- Who are the users? What actions can they perform?
- What are the core use cases? (focus on top 3-5)
- What are explicit non-goals?

**Non-functional requirements** — how the system performs:
- Scale: DAU, QPS, data size
- Availability: 99.9%? 99.99%?
- Latency: p50, p99 targets
- Consistency: strong vs eventual
- Durability: can we lose data?

### Step 2: Estimate Scale (3 min)
Back-of-envelope calculations:
- **Users**: DAU → concurrent users → peak QPS
- **Storage**: message size × messages/day × retention
- **Bandwidth**: read QPS × response size + write QPS × payload

Quick reference:
| Metric | Value |
|--------|-------|
| 1M requests/day | ~12 requests/sec |
| 1B requests/day | ~12,000 requests/sec |
| 1KB × 1M users | ~1 GB |
| 1KB × 1B users | ~1 TB |
| Video 1GB/hour, compressed ~100MB/hour | — |

### Step 3: High-Level Design (10 min)
Draw the major components and data flow:
- Client(s) → Load Balancer → API Servers
- API Servers → Databases, Caches, Message Queues
- Background workers, CDN, search indexes

### Step 4: Deep Dive (15-20 min)
Pick 2-3 components to go deep on (interviewer often guides):
- Core algorithm (feed ranking, URL encoding, driver matching)
- Database schema and access patterns
- Bottleneck identification and solutions
- Failure modes and recovery

### Step 5: Wrap Up (5 min)
- Monitoring and alerting strategy
- Failure scenarios and mitigations
- Future scaling (10x traffic)
- What you would do differently

---

## Repository Contents

| Topic | Key Concepts | Difficulty |
|-------|-------------|------------|
| [Scalability](scalability/scalability.md) | Horizontal vs vertical, stateless services, replication | Beginner |
| [Capacity Estimation](capacity_estimation/capacity_estimation.md) | Back-of-the-envelope QPS, storage, bandwidth and connection math | Beginner |
| [Load Balancing](load_balancing/load_balancing.md) | Round-robin, consistent hash, L4 vs L7, health checks | Beginner |
| [Caching](caching/caching.md) | Redis, Memcached, cache-aside, write-through, invalidation | Intermediate |
| [Database Design](database_design/database_design.md) | ACID, CAP, SQL vs NoSQL, indexing, normalization | Intermediate |
| [API Design](api_design/api_design.md) | REST, GraphQL, gRPC, versioning, rate limiting | Intermediate |
| [CAP Theorem](cap_theorem/cap_theorem.md) | Consistency, availability, partition tolerance | Intermediate |
| [Message Queues](message_queues/message_queues.md) | Kafka, RabbitMQ, pub/sub, delivery guarantees | Intermediate |
| [Realtime Updates](realtime_updates/realtime_updates.md) | Polling vs SSE vs WebSockets, connection budgets, fan-out, gap-fill and resume | Intermediate |
| [Microservices](microservices/microservices.md) | Decomposition, bounded contexts, data ownership, inter-service communication | Advanced |
| [Consistent Hashing](consistent_hashing/consistent_hashing.md) | Hash ring, virtual nodes, Dynamo-style | Advanced |
| [Rate Limiting](rate_limiting/rate_limiting.md) | Token bucket, sliding window, distributed | Intermediate |
| [CDN](cdn/cdn.md) | Edge caching, push vs pull, TTL, geographic routing | Intermediate |
| [Database Sharding](database_sharding/database_sharding.md) | Shard key, range vs hash sharding, resharding | Advanced |
| [Geospatial Indexing](geospatial_indexing/geospatial_indexing.md) | Geohash, S2, H3, quadtrees; proximity and k-nearest search | Advanced |
| [Consensus Algorithms](consensus_algorithms/consensus_algorithms.md) | Raft leader election + log replication, Paxos variants, PBFT, etcd/ZooKeeper, fencing tokens | Advanced |
| [Event Sourcing & CQRS](event_sourcing_cqrs/event_sourcing_cqrs.md) | Event sourcing (append-only log, projections, snapshots), CQRS (command/query separation), Saga pattern, eventual consistency | Advanced |
| [Distributed Transactions](distributed_transactions/distributed_transactions.md) | 2PC, 3PC, Saga (orchestration vs choreography), TCC, outbox pattern, idempotency keys | Advanced |
| [Coordination and Contention](coordination_and_contention/coordination_and_contention.md) | Distributed locks, leases, fencing tokens, hot keys | Advanced |
| [Observability](observability/observability.md) | Three pillars (metrics, logs, traces), RED/USE methods, SLI/SLO/error budgets, cardinality, distributed tracing | Intermediate |
| [Security and Authentication/Authorization](security_and_auth/security_and_auth.md) | AuthN vs AuthZ, OAuth2/OIDC, JWT vs sessions, mTLS, RBAC vs ABAC, encryption at rest/in transit | Intermediate |
| [Resilience Patterns](resilience_patterns/resilience_patterns.md) | Circuit breaker, bulkhead, retry with backoff + jitter, timeouts, graceful degradation, failover | Intermediate |
| [Availability Engineering](availability_engineering/availability_engineering.md) | Series and parallel composition, correlated failure, static stability, dependency tiers, budget as a design input, cost per nine | Advanced |
| [Cell-Based Architecture](cell_based_architecture/cell_based_architecture.md) | Cells as blast-radius containment, cell routing, poison-pill isolation | Advanced |
| [System Migrations](system_migrations/system_migrations.md) | Strangler fig, change capture and backfill, shadow reads, fenced cutover, reverse sync and rollback | Advanced |
| [Multi-Region and Data Residency](multi_region_and_data_residency/multi_region_and_data_residency.md) | Active-active vs active-passive, write locality, residency constraints | Advanced |
| [Global Traffic Management](global_traffic_management/global_traffic_management.md) | DNS, anycast and global proxy steering, failover time arithmetic, capacity-aware spill, regional evacuation, residency routing | Advanced |
| [Stream Processing](stream_processing/stream_processing.md) | Watermarks, windowing, exactly-once, state backends | Advanced |
| [Large Blobs and Media Pipelines](large_blobs_and_media_pipelines/large_blobs_and_media_pipelines.md) | Proxy vs presigned upload, multipart and resumable sessions, content-defined chunking and dedup, download strategies, processing pipelines | Intermediate |
| [Scaling Reads and Writes](scaling_reads_and_writes/scaling_reads_and_writes.md) | The read ladder and the write ladder (which rung to climb next and what it costs), plus the hot-key toolkit that breaks both | Intermediate |
| [Cost-Aware Architecture](cost_aware_architecture/cost_aware_architecture.md) | Cost per request, egress and zone-crossing charges, storage-tier payback, cache vs replica vs shard cost | Advanced |
| [Fan-Out and Feeds](fan_out_and_feeds/fan_out_and_feeds.md) | Push, pull and hybrid fan-out, post-weighted write amplification, inbox trimming and floor, follow and unfollow races, cursors, ranking hand-off | Intermediate |
| [Search Systems](search_systems/search_systems.md) | Indexing pipeline and freshness, CDC into the index, query fan-out across shards, ranking stages, typeahead vs full-text | Intermediate |
| [Long-Running Tasks and Workflows](long_running_tasks_and_workflows/long_running_tasks_and_workflows.md) | Sync-with-timeout vs async job (queue, worker pool, job table), database as the queue, poll/push/callback delivery, orchestration vs choreography, workflow engines | Intermediate |
| [Time, Clocks and Ordering](time_clocks_and_ordering/time_clocks_and_ordering.md) | Physical and monotonic clocks, Lamport and vector clocks, hybrid logical clocks, TrueTime-style bounds, last-writer-wins, sequencers | Advanced |
| [Sync and Conflict Resolution](sync_and_conflict_resolution/sync_and_conflict_resolution.md) | Change feeds and cursors, idempotent upload, tombstones and horizons, LWW vs OT vs CRDT vs three-way merge, device lifecycle | Advanced |
| [Failure Detection and Membership](failure_detection_and_membership/failure_detection_and_membership.md) | Heartbeats vs pings, gossip, phi accrual, SWIM and Lifeguard, membership views, anti-entropy and repair, leader leases | Advanced |
| [Data Platform Architecture](data_platform_architecture/data_platform_architecture.md) | Batch vs stream, Lambda vs Kappa, warehouse vs lake vs lakehouse, ingestion patterns, medallion layering, serving layers | Advanced |

---

## Recommended Learning Order

**Phase 1: Foundations** (start here):
1. Scalability — understand why distributed systems are needed
2. Capacity Estimation — QPS, storage, bandwidth and connection math from stated inputs
3. Load Balancing — how traffic is distributed
4. Caching — the most impactful optimization
5. Database Design — SQL vs NoSQL decisions

**Phase 2: Core Concepts**:
6. CAP Theorem — the fundamental tradeoff
7. API Design — how components communicate
8. Message Queues — async communication patterns
9. Realtime Updates — polling vs SSE vs WebSockets, connection budgets, fan-out over pub/sub
10. Rate Limiting — protecting your system

**Phase 3: Building Blocks**:
11. CDN — global content delivery
12. Large Blobs and Media Pipelines — keep gigabytes off the application servers (presigned, multipart, resumable uploads)
13. Consistent Hashing — elegant distributed data placement
14. Database Sharding — scaling writes
15. Scaling Reads and Writes — the read and write ladders: which rung to climb next and what it costs
16. Cost-Aware Architecture: cost per request, and which charge dominates the bill
17. Fan-Out and Feeds: push, pull or hybrid, write amplification, inboxes and cursors
18. Geospatial Indexing — geohash, S2, H3, quadtrees, k-nearest search
19. Search Systems — the system around the search engine: indexing pipeline, freshness, query fan-out, ranking hooks
20. Microservices — large-scale architecture
21. Distributed Transactions — consistency across service boundaries (2PC, Saga, TCC, outbox)
22. Coordination and Contention — distributed locks, leases, fencing tokens, hot keys
23. Long-Running Tasks and Workflows — async jobs, result delivery, orchestration, workflow engines
24. Observability — instrumenting and operating what you've built (metrics, logs, traces, SLOs)
25. Security and Authentication/Authorization — securing the system end-to-end
26. Resilience Patterns — designing for graceful failure (circuit breakers, bulkheads, retries)
27. Availability Engineering: composition, shared causes, static stability, cost per nine

**Phase 4: Distributed-Systems Internals and Platform Architecture**:
28. Cell-Based Architecture — cells as blast-radius containment, cell routing
29. System Migrations: strangler fig, backfill, shadow reads, fenced cutover and rollback
30. Time, Clocks and Ordering — physical vs logical time, HLC, TrueTime-style bounds, last-writer-wins hazards
31. Sync and Conflict Resolution: offline and multi-device copies, change feeds, tombstones, conflict policy per field
32. Failure Detection and Membership — heartbeats, phi accrual, SWIM, membership views, anti-entropy
33. Consensus Algorithms — Raft/Paxos leader election, log replication, quorum sizing, etcd/ZooKeeper
34. Multi-Region and Data Residency — active-active vs active-passive, write locality, residency constraints
35. Global Traffic Management: DNS, anycast and proxy steering, failover time, evacuation
36. Event Sourcing & CQRS — append-only event log, projections, snapshots, command/query separation
37. Stream Processing — watermarks, windowing, exactly-once, stateful rescaling
38. Data Platform Architecture — batch vs stream, Lambda vs Kappa, warehouse vs lake vs lakehouse

**Phase 5: Apply to Case Studies**, in four stages. Each stage needs the modules of the stages before it.

Stage 1, foundation modules only (Phases 1 and 2):
- [Design URL Shortener](case_studies/design_url_shortener.md)
- [Design a Leaderboard](case_studies/design_leaderboard.md)
- [Design a Notification System](case_studies/design_notification_system.md)
- [Design Twitter](case_studies/design_twitter.md)
- [Design WhatsApp](case_studies/design_whatsapp.md)
- [Design a Web Crawler](case_studies/design_web_crawler.md)

Stage 2, adds the Phase 3 building blocks:
- [Design Search Autocomplete (Typeahead)](case_studies/design_search_autocomplete.md)
- [Design a Distributed Cache](case_studies/design_distributed_cache.md)
- [Design Object Storage (S3)](case_studies/design_object_storage_s3.md)
- [Design Netflix](case_studies/design_netflix.md)
- [Design a Video Upload and Transcoding Pipeline](case_studies/design_youtube_upload_pipeline.md)
- [Design Google Drive](case_studies/design_google_drive.md)
- [Design a Live Streaming Platform](case_studies/design_live_streaming.md)
- [Design an Email Service](case_studies/design_email_service.md)
- [Design Uber](case_studies/design_uber.md)
- [Design a Proximity Service](case_studies/design_proximity_service.md)
- [Design Nearby Friends](case_studies/design_nearby_friends.md)
- [Design Tinder](case_studies/design_tinder.md)
- [Design Google Maps](case_studies/design_google_maps.md)
- [Design a Payment System](case_studies/design_payment_system.md)
- [Design a Digital Wallet](case_studies/design_digital_wallet.md)
- [Design a Hotel Reservation System](case_studies/design_hotel_reservation.md)
- [Design a Flash Sale / Ticketing System](case_studies/design_flash_sale_ticketing.md)
- [Design a Distributed Job Scheduler](case_studies/design_distributed_job_scheduler.md)

Stage 3, adds one or two Phase 4 modules:
- [Design a Distributed Unique ID Generator](case_studies/design_distributed_unique_id.md)
- [Design a Top-K / Heavy-Hitters Service](case_studies/design_top_k_heavy_hitters.md)
- [Design a Metrics Monitoring System](case_studies/design_metrics_monitoring.md)
- [Design an Online Judge](case_studies/design_online_judge.md)
- [Design Instagram Photo Sharing](case_studies/design_instagram_photo_sharing.md)
- [Design Video Conferencing](case_studies/design_video_conferencing.md)
- [Design Google Docs](case_studies/design_google_docs.md)
- [Design an Offline-First Notes App with Multi-Device Sync](case_studies/design_offline_first_notes_sync.md)
- [Design an Online Auction](case_studies/design_online_auction.md)
- [Design a Local Delivery Service](case_studies/design_local_delivery_service.md)

Stage 4, builds on several Phase 4 modules:
- [Design a Distributed Key-Value Store](case_studies/design_key_value_store.md)
- [Design a Distributed Message Queue](case_studies/design_distributed_message_queue.md)
- [Design an Ad Click Event Aggregation System](case_studies/design_ad_click_aggregation.md)
- [Design Ad Serving with Real-Time Bidding](case_studies/design_ad_serving_rtb.md)
- [Design a Stock Exchange](case_studies/design_stock_exchange.md)

See [case_studies/case_studies.md](case_studies/case_studies.md) for the full learning path, cross-cutting primitives map, and "Design X" interview shortcuts across all 39 case studies.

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
     The tiers nest: every file tagged senior also carries principal.
     A column-0 `@id  Label` line starts an area. The module stanzas below it are in that area.
     A case study line can end with `@id` or `@id1,id2`. An untagged case study shows in every area.
@foundations  Foundations
scalability
  scalability.md                          senior, principal
capacity_estimation
  capacity_estimation.md                  senior, principal
load_balancing
  load_balancing.md                       senior, principal
caching
  caching.md                              senior, principal
database_design
  database_design.md                      senior, principal
cap_theorem
  cap_theorem.md                          senior, principal
api_design
  api_design.md                           senior, principal
@traffic  Traffic and messaging
message_queues
  message_queues.md                       senior, principal
realtime_updates
  realtime_updates.md                     senior, principal
rate_limiting
  rate_limiting.md                        senior, principal
cdn
  cdn.md                                  senior, principal
large_blobs_and_media_pipelines
  large_blobs_and_media_pipelines.md      senior, principal
@data  Data at scale
consistent_hashing
  consistent_hashing.md                   senior, principal
database_sharding
  database_sharding.md                    senior, principal
scaling_reads_and_writes
  scaling_reads_and_writes.md             senior, principal
cost_aware_architecture
  cost_aware_architecture.md              principal
fan_out_and_feeds
  fan_out_and_feeds.md                    senior, principal
geospatial_indexing
  geospatial_indexing.md                  senior, principal
search_systems
  search_systems.md                       senior, principal
data_platform_architecture
  data_platform_architecture.md           principal
@services  Services and reliability
microservices
  microservices.md                        senior, principal
distributed_transactions
  distributed_transactions.md             senior, principal
coordination_and_contention
  coordination_and_contention.md          senior, principal
long_running_tasks_and_workflows
  long_running_tasks_and_workflows.md     senior, principal
observability
  observability.md                        senior, principal
  continuous_profiling.md                 senior, principal
security_and_auth
  security_and_auth.md                    senior, principal
resilience_patterns
  resilience_patterns.md                  senior, principal
  backpressure_and_load_shedding.md       principal
availability_engineering
  availability_engineering.md             senior, principal
cell_based_architecture
  cell_based_architecture.md              principal
system_migrations
  system_migrations.md                    principal
@distributed  Distributed internals
time_clocks_and_ordering
  time_clocks_and_ordering.md             senior, principal
sync_and_conflict_resolution
  sync_and_conflict_resolution.md         senior, principal
failure_detection_and_membership
  failure_detection_and_membership.md     senior, principal
consensus_algorithms
  consensus_algorithms.md                 senior, principal
multi_region_and_data_residency
  multi_region_and_data_residency.md      principal
global_traffic_management
  global_traffic_management.md            principal
event_sourcing_cqrs
  event_sourcing_cqrs.md                  senior, principal
stream_processing
  stream_processing.md                    senior, principal
case_studies
  design_url_shortener.md                 senior, principal
  design_leaderboard.md                   senior, principal
  design_notification_system.md           senior, principal
  design_twitter.md                       senior, principal
  design_whatsapp.md                      senior, principal
  design_web_crawler.md                   senior, principal
  design_search_autocomplete.md           senior, principal
  design_distributed_cache.md             senior, principal
  design_object_storage_s3.md             senior, principal
  design_netflix.md                       senior, principal
  design_youtube_upload_pipeline.md       senior, principal
  design_google_drive.md                  senior, principal
  design_live_streaming.md                senior, principal
  design_email_service.md                 senior, principal
  design_uber.md                          senior, principal
  design_proximity_service.md             senior, principal
  design_nearby_friends.md                senior, principal
  design_tinder.md                        senior, principal
  design_google_maps.md                   principal
  design_payment_system.md                senior, principal
  design_digital_wallet.md                -
  design_hotel_reservation.md             senior, principal
  design_flash_sale_ticketing.md          senior, principal
  design_distributed_job_scheduler.md     senior, principal
  design_distributed_unique_id.md         senior, principal
  design_top_k_heavy_hitters.md           senior, principal
  design_metrics_monitoring.md            senior, principal
  design_online_judge.md                  senior, principal
  design_instagram_photo_sharing.md       senior, principal
  design_video_conferencing.md            senior, principal
  design_google_docs.md                   senior, principal
  design_offline_first_notes_sync.md      senior, principal
  design_online_auction.md                senior, principal
  design_local_delivery_service.md        principal
  design_key_value_store.md               senior, principal
  design_distributed_message_queue.md     senior, principal
  design_ad_click_aggregation.md          principal
  design_ad_serving_rtb.md                principal
  design_stock_exchange.md                principal
-->
## Learning Paths

The section has 38 modules, from scalability fundamentals to consensus, event sourcing and data platform architecture, plus 39 case studies. The browser learning game's **Study** view offers three paths through it as a **Full / Senior / Principal** toggle (Full is the default). The paths nest. Principal holds every Senior file, and Full holds every file.

### Full Path (38 modules)

Every file in the section, from the foundations to the principal material, in the order of [Recommended Learning Order](#recommended-learning-order), with all 39 case studies. Use it for complete coverage. Beyond the Principal Path it adds one file: the Digital Wallet case study, which repeats the ledger and idempotency moves of the Payment System.

<!-- study-path-table senior -->
### Senior Path (32 modules)

| # | Module | Files |
|---|--------|-------|
| 1 | [scalability](scalability/scalability.md) | module page only |
| 2 | [capacity_estimation](capacity_estimation/capacity_estimation.md) | module page only |
| 3 | [load_balancing](load_balancing/load_balancing.md) | module page only |
| 4 | [caching](caching/caching.md) | module page only |
| 5 | [database_design](database_design/database_design.md) | module page only |
| 6 | [cap_theorem](cap_theorem/cap_theorem.md) | module page only |
| 7 | [api_design](api_design/api_design.md) | module page only |
| 8 | [message_queues](message_queues/message_queues.md) | module page only |
| 9 | [realtime_updates](realtime_updates/realtime_updates.md) | module page only |
| 10 | [rate_limiting](rate_limiting/rate_limiting.md) | module page only |
| 11 | [cdn](cdn/cdn.md) | module page only |
| 12 | [large_blobs_and_media_pipelines](large_blobs_and_media_pipelines/large_blobs_and_media_pipelines.md) | module page only |
| 13 | [consistent_hashing](consistent_hashing/consistent_hashing.md) | module page only |
| 14 | [database_sharding](database_sharding/database_sharding.md) | module page only |
| 15 | [scaling_reads_and_writes](scaling_reads_and_writes/scaling_reads_and_writes.md) | module page only |
| 17 | [fan_out_and_feeds](fan_out_and_feeds/fan_out_and_feeds.md) | module page only |
| 18 | [geospatial_indexing](geospatial_indexing/geospatial_indexing.md) | module page only |
| 19 | [search_systems](search_systems/search_systems.md) | module page only |
| 20 | [microservices](microservices/microservices.md) | module page only |
| 21 | [distributed_transactions](distributed_transactions/distributed_transactions.md) | module page only |
| 22 | [coordination_and_contention](coordination_and_contention/coordination_and_contention.md) | module page only |
| 23 | [long_running_tasks_and_workflows](long_running_tasks_and_workflows/long_running_tasks_and_workflows.md) | module page only |
| 24 | [observability](observability/observability.md) | 2 files |
| 25 | [security_and_auth](security_and_auth/security_and_auth.md) | module page only |
| 26 | [resilience_patterns](resilience_patterns/resilience_patterns.md) | module page only |
| 27 | [availability_engineering](availability_engineering/availability_engineering.md) | module page only |
| 30 | [time_clocks_and_ordering](time_clocks_and_ordering/time_clocks_and_ordering.md) | module page only |
| 31 | [sync_and_conflict_resolution](sync_and_conflict_resolution/sync_and_conflict_resolution.md) | module page only |
| 32 | [failure_detection_and_membership](failure_detection_and_membership/failure_detection_and_membership.md) | module page only |
| 33 | [consensus_algorithms](consensus_algorithms/consensus_algorithms.md) | module page only |
| 36 | [event_sourcing_cqrs](event_sourcing_cqrs/event_sourcing_cqrs.md) | module page only |
| 37 | [stream_processing](stream_processing/stream_processing.md) | module page only |

**Not in this path** (6 of 38): `cost_aware_architecture`, `cell_based_architecture`, `system_migrations`, `multi_region_and_data_residency`, `global_traffic_management`, `data_platform_architecture`
<!-- /study-path-table -->

Everything a senior engineer needs to pass a system design round and to run the result in production: build it, debug it, and say why it broke. It is the Full Path in the same order, without the six modules whose subject is a cost, migration or architecture decision at organization scale. Each group below says why it is in the Senior Path.

| Group | Why it's tested |
|-------|-----------------|
| Foundations | The vocabulary every interview opens with — horizontal vs vertical scaling, traffic distribution, cache-aside/write-through, and SQL vs NoSQL schema tradeoffs |
| Core Tradeoffs & Communication | The theorem you must state correctly (CP vs AP, PACELC), how services talk synchronously (REST/gRPC/GraphQL, versioning), and asynchronously (delivery guarantees, DLQ, backpressure) |
| Protecting the System | The two standard "how do you protect and scale reads at the edge" follow-ups — token bucket vs sliding window, push vs pull edge caching |
| Moving Big Bytes | The "users upload photos or video" follow-up — presigned and resumable uploads, and why the application servers never touch the bytes |
| Distributed Data Placement | The standard answer to "how do you scale writes past one machine" — hash ring + virtual nodes, shard-key selection, resharding cost — and the read/write ladder that says which rung to climb first |
| Feeds | The "should a post be copied to every follower" question behind Twitter, Instagram and notification designs: write amplification, the hybrid rule, and cursors that survive new posts |
| Search | The "add search to this" follow-up — getting changes into the index, freshness, and query fan-out across shards |
| Large-Scale Architecture | Service decomposition, bounded contexts, and data ownership — the senior-level "monolith vs microservices, and why" discussion |
| Cross-Service Consistency & Failure Handling | 2PC/Saga/TCC/outbox for consistency across service boundaries, plus circuit breakers/bulkheads/retries for the "what if this call fails" probe every interviewer asks |
| Availability Math | "How do you reach 99.95%?" Composition, shared causes and dependency tiers turn the target into a list of changes |
| Async Work & Ordering | "This takes five minutes, what does the API return?" (job table, polling vs push, workflow engines), and "which write wins?" (clock skew, logical clocks, last-writer-wins) |
| Offline & Multi-Device Sync | The "it must work on a plane" follow-up: change feeds, tombstones, and a conflict policy that loses no edit |
| Location | The Uber, Yelp and nearby-friends questions: geohash, S2 and H3 cells, k-nearest search, and the cell-boundary bug |
| Security | AuthN vs AuthZ, sessions vs JWT, OAuth2/OIDC flows, and mTLS between services. Every design needs an answer to "who can call this" |
| Operating the System | Metrics, logs, traces and SLOs, plus continuous profiling to find the function that burns the CPU in production |
| Cluster Internals | Heartbeats, gossip and phi accrual for "is that node dead", then Raft leader election and quorum sizing for etcd, ZooKeeper and KRaft. The key-value store and message queue case studies need both |
| Event Logs & Streams | The append-only event log with replay and projections, which the Google Docs operation log and the payment ledger use, then watermarks, windows and exactly-once state in stream processing |

<!-- study-path-table principal -->
### Principal Path (38 modules)

| # | Module | Files |
|---|--------|-------|
| 1 | [scalability](scalability/scalability.md) | module page only |
| 2 | [capacity_estimation](capacity_estimation/capacity_estimation.md) | module page only |
| 3 | [load_balancing](load_balancing/load_balancing.md) | module page only |
| 4 | [caching](caching/caching.md) | module page only |
| 5 | [database_design](database_design/database_design.md) | module page only |
| 6 | [cap_theorem](cap_theorem/cap_theorem.md) | module page only |
| 7 | [api_design](api_design/api_design.md) | module page only |
| 8 | [message_queues](message_queues/message_queues.md) | module page only |
| 9 | [realtime_updates](realtime_updates/realtime_updates.md) | module page only |
| 10 | [rate_limiting](rate_limiting/rate_limiting.md) | module page only |
| 11 | [cdn](cdn/cdn.md) | module page only |
| 12 | [large_blobs_and_media_pipelines](large_blobs_and_media_pipelines/large_blobs_and_media_pipelines.md) | module page only |
| 13 | [consistent_hashing](consistent_hashing/consistent_hashing.md) | module page only |
| 14 | [database_sharding](database_sharding/database_sharding.md) | module page only |
| 15 | [scaling_reads_and_writes](scaling_reads_and_writes/scaling_reads_and_writes.md) | module page only |
| 16 | [cost_aware_architecture](cost_aware_architecture/cost_aware_architecture.md) | module page only |
| 17 | [fan_out_and_feeds](fan_out_and_feeds/fan_out_and_feeds.md) | module page only |
| 18 | [geospatial_indexing](geospatial_indexing/geospatial_indexing.md) | module page only |
| 19 | [search_systems](search_systems/search_systems.md) | module page only |
| 20 | [microservices](microservices/microservices.md) | module page only |
| 21 | [distributed_transactions](distributed_transactions/distributed_transactions.md) | module page only |
| 22 | [coordination_and_contention](coordination_and_contention/coordination_and_contention.md) | module page only |
| 23 | [long_running_tasks_and_workflows](long_running_tasks_and_workflows/long_running_tasks_and_workflows.md) | module page only |
| 24 | [observability](observability/observability.md) | 2 files |
| 25 | [security_and_auth](security_and_auth/security_and_auth.md) | module page only |
| 26 | [resilience_patterns](resilience_patterns/resilience_patterns.md) | 2 files |
| 27 | [availability_engineering](availability_engineering/availability_engineering.md) | module page only |
| 28 | [cell_based_architecture](cell_based_architecture/cell_based_architecture.md) | module page only |
| 29 | [system_migrations](system_migrations/system_migrations.md) | module page only |
| 30 | [time_clocks_and_ordering](time_clocks_and_ordering/time_clocks_and_ordering.md) | module page only |
| 31 | [sync_and_conflict_resolution](sync_and_conflict_resolution/sync_and_conflict_resolution.md) | module page only |
| 32 | [failure_detection_and_membership](failure_detection_and_membership/failure_detection_and_membership.md) | module page only |
| 33 | [consensus_algorithms](consensus_algorithms/consensus_algorithms.md) | module page only |
| 34 | [multi_region_and_data_residency](multi_region_and_data_residency/multi_region_and_data_residency.md) | module page only |
| 35 | [global_traffic_management](global_traffic_management/global_traffic_management.md) | module page only |
| 36 | [event_sourcing_cqrs](event_sourcing_cqrs/event_sourcing_cqrs.md) | module page only |
| 37 | [stream_processing](stream_processing/stream_processing.md) | module page only |
| 38 | [data_platform_architecture](data_platform_architecture/data_platform_architecture.md) | module page only |
<!-- /study-path-table -->

The Senior Path plus the judgment material a principal engineer needs: which approach at what cost, which failure domains, which migration, and what to tell a team not to do. The additions are cost-aware architecture (cost per request and what drives it), cell-based architecture (blast-radius sizing), system migrations (cutover and the way back), multi-region and data residency (active-active cost and legal limits), global traffic management (steering and regional evacuation), data platform architecture (Lambda vs Kappa, warehouse vs lakehouse), and the backpressure and load-shedding deep dive (which work to drop under overload). In the case studies it adds Google Maps, Local Delivery, Ad Click Aggregation, Ad Serving with Real-Time Bidding and Stock Exchange.

---

## Knowledge-Question Map

The highest-frequency HLD interview questions mapped to the module that answers them. For *system design* ("design X") questions, use the interview-prep shortcuts in [case_studies/case_studies.md](case_studies/case_studies.md).

| Interview question | Where the answer lives |
|--------------------|------------------------|
| Horizontal vs vertical scaling — why does horizontal scaling dominate at internet scale? | [Scalability](scalability/scalability.md) |
| Round-robin vs least-connections vs consistent-hash balancing — when does each break down? | [Load Balancing](load_balancing/load_balancing.md) |
| L4 vs L7 load balancing — what can an L7 balancer inspect that L4 cannot? | [Load Balancing](load_balancing/load_balancing.md) |
| Cache-aside vs write-through vs write-behind — what are the consistency and latency tradeoffs? | [Caching](caching/caching.md) |
| How do you avoid a thundering herd on cache expiry or invalidation? | [Caching](caching/caching.md) |
| SQL vs NoSQL — what access-pattern signals push you toward each? | [Database Design](database_design/database_design.md) |
| Normalization vs denormalization — when do you trade write complexity for read speed? | [Database Design](database_design/database_design.md) |
| State the CAP theorem precisely — why can't a partitioned system have both consistency and availability? | [CAP Theorem](cap_theorem/cap_theorem.md) |
| What is PACELC, and how does it extend CAP to the no-partition case? | [CAP Theorem](cap_theorem/cap_theorem.md) |
| REST vs gRPC vs GraphQL — how do you choose for a given API? | [API Design](api_design/api_design.md) |
| How do you version an API without breaking existing clients? | [API Design](api_design/api_design.md) |
| At-least-once vs exactly-once vs at-most-once delivery — how do message queues implement each? | [Message Queues](message_queues/message_queues.md) |
| Token bucket vs sliding window vs leaky bucket — how do they behave under bursty traffic? | [Rate Limiting](rate_limiting/rate_limiting.md) |
| Push vs pull CDN, and how does edge cache invalidation work? | [CDN](cdn/cdn.md) |
| How does consistent hashing avoid remapping every key when a node joins or leaves the ring? | [Consistent Hashing](consistent_hashing/consistent_hashing.md) |
| Range vs hash sharding — what does each do to hot-shard risk and range queries? | [Database Sharding](database_sharding/database_sharding.md) |
| How do you reshard a live system without downtime? | [Database Sharding](database_sharding/database_sharding.md) |
| How do you decompose a monolith into microservices — what defines a bounded context? | [Microservices](microservices/microservices.md) |
| 2PC vs Saga vs TCC — how do you keep data consistent across service boundaries? | [Distributed Transactions](distributed_transactions/distributed_transactions.md) |
| Circuit breaker vs bulkhead vs retry-with-backoff — which failure mode does each defend against? | [Resilience Patterns](resilience_patterns/resilience_patterns.md) |
| What availability can this design reach, and which change buys the most minutes? | [Availability Engineering](availability_engineering/availability_engineering.md) |
| How do you replace a live system and keep a way back? | [System Migrations](system_migrations/system_migrations.md) |
| How do you let users upload multi-gigabyte files without routing the bytes through your API servers? | [Large Blobs and Media Pipelines](large_blobs_and_media_pipelines/large_blobs_and_media_pipelines.md) |
| Reads (or writes) are outgrowing the database — which rung do you climb first: index, cache, replica, queue, or shard? | [Scaling Reads and Writes](scaling_reads_and_writes/scaling_reads_and_writes.md) |
| What does this design cost per million requests, and which charge dominates? | [Cost-Aware Architecture](cost_aware_architecture/cost_aware_architecture.md) |
| Should a post be copied to every follower or collected when the feed opens? | [Fan-Out and Feeds](fan_out_and_feeds/fan_out_and_feeds.md) |
| How do changes in the primary store reach the search index, and how fresh can search results be? | [Search Systems](search_systems/search_systems.md) |
| An operation takes minutes — what does the API return, and how does the client learn it finished? | [Long-Running Tasks and Workflows](long_running_tasks_and_workflows/long_running_tasks_and_workflows.md) |
| Why can't you order events across machines by wall-clock timestamp, and what do you use instead? | [Time, Clocks and Ordering](time_clocks_and_ordering/time_clocks_and_ordering.md) |
| How do several offline devices end up with the same data without losing an edit? | [Sync and Conflict Resolution](sync_and_conflict_resolution/sync_and_conflict_resolution.md) |
| How does a cluster decide a node is dead without false positives on every GC pause? | [Failure Detection and Membership](failure_detection_and_membership/failure_detection_and_membership.md) |
| How does a request reach the right region, and how do you move it when that region fails? | [Global Traffic Management](global_traffic_management/global_traffic_management.md) |
| Lambda vs Kappa, warehouse vs lakehouse — where should analytics live relative to the services that produce the data? | [Data Platform Architecture](data_platform_architecture/data_platform_architecture.md) |

---

## Study Plan

A 6-week plan over the Senior Path. Each week covers its modules in learning order and ends with one Senior case study that uses them. The case studies follow the stage order in [case_studies/case_studies.md](case_studies/case_studies.md).

| Week | Focus | Modules | Case study |
|------|-------|---------|------------|
| 1 | Foundations | Scalability, Capacity Estimation, Load Balancing, Caching, Database Design | [URL Shortener](case_studies/design_url_shortener.md) |
| 2 | Core Tradeoffs & Communication | CAP Theorem, API Design, Message Queues, Realtime Updates, Rate Limiting | [Notification System](case_studies/design_notification_system.md) |
| 3 | Edge, Big Bytes & Data Placement | CDN, Large Blobs and Media Pipelines, Consistent Hashing, Database Sharding, Scaling Reads and Writes | [Video Upload and Transcoding Pipeline](case_studies/design_youtube_upload_pipeline.md) |
| 4 | Feeds, Location, Search & Services | Fan-Out and Feeds, Geospatial Indexing, Search Systems, Microservices, Security and Auth | [Proximity Service](case_studies/design_proximity_service.md) |
| 5 | Cross-Service Consistency & Failure Handling | Distributed Transactions, Coordination and Contention, Long-Running Tasks and Workflows, Observability, Resilience Patterns, Availability Engineering | [Payment System](case_studies/design_payment_system.md) |
| 6 | Cluster Internals & Streams | Time, Clocks and Ordering, Sync and Conflict Resolution, Failure Detection and Membership, Consensus Algorithms, Event Sourcing & CQRS, Stream Processing | [Distributed Key-Value Store](case_studies/design_key_value_store.md) |

For the Principal Path, add a seventh week: Cost-Aware Architecture, Cell-Based Architecture, System Migrations, Multi-Region and Data Residency, Global Traffic Management, Data Platform Architecture and the backpressure deep dive, with [Ad Click Event Aggregation](case_studies/design_ad_click_aggregation.md) as the case study.

---

## Key Tradeoffs in System Design

| Decision | Option A | Option B | Deciding Factor |
|----------|----------|----------|-----------------|
| Consistency vs Availability | Strong consistency (SQL) | High availability (NoSQL) | Can users see stale data? |
| Read vs Write optimization | Read replicas | Write sharding | Read-heavy vs write-heavy |
| Sync vs Async | Synchronous API | Message queue | Latency tolerance |
| Push vs Pull | Push notifications | Polling | Frequency, battery, complexity |
| Monolith vs Microservices | Monolith | Microservices | Team size, domain complexity |
| SQL vs NoSQL | Relational DB | Document/KV store | Schema flexibility, scale |
| Cache-aside vs Write-through | Cache-aside | Write-through | Write frequency, consistency need |
| CDN Push vs Pull | Push (pre-populate) | Pull (lazy load) | Content predictability |

---

## Non-Functional Requirements Cheatsheet

### Availability
| SLA | Downtime/Year | Downtime/Month |
|-----|--------------|----------------|
| 99% | 3.65 days | 7.2 hours |
| 99.9% | 8.7 hours | 43 minutes |
| 99.99% | 52 minutes | 4.4 minutes |
| 99.999% | 5.2 minutes | 26 seconds |

```
downtime = (1 - SLA) x period
```

**In plain terms.** "Allowed downtime is just the failure fraction multiplied by the length of the period — every extra nine divides that allowance by ten."

Memorizing the table is fine, but deriving it is faster under interview pressure and works for any window an interviewer names (a quarter, a 28-day SLO period, a single day).

| Symbol | What it is |
|--------|------------|
| SLA | Promised availability as a fraction, e.g. `0.9999` |
| `1 - SLA` | Failure fraction — the share of the period allowed to be down |
| period | Length of the measurement window in minutes |
| downtime | `(1 - SLA) x period` |
| each extra nine | Divides allowed downtime by exactly 10 |

**Walk one example.** Derive the 99.99% row from scratch, then check the ten-fold rule:

```
  minutes in a year  = 365 x 24 x 60 = 525,600
  minutes in a month =  30 x 24 x 60 =  43,200

  99.99% -> failure fraction = 1 - 0.9999 = 0.0001
    per year  = 525,600 x 0.0001 = 52.56 min   -> table says 52 minutes
    per month =  43,200 x 0.0001 =  4.32 min   -> table says 4.4 minutes

  the ten-fold rule, per year:
    99%     : 525,600 x 0.01    = 5,256 min = 3.65 days
    99.9%   : 525,600 x 0.001   =   526 min = 8.76 hours
    99.99%  : 525,600 x 0.0001  =    53 min
    99.999% : 525,600 x 0.00001 =   5.3 min
    each step down the column is the previous value / 10.
```

The practical read: 99.9% leaves room for a single bad deploy per month, while 99.99% leaves 4 minutes — less than most human paging response times, which is why that tier requires automated failover rather than an on-call engineer.

### Latency Targets (typical)
- User-facing APIs: p99 < 200ms
- Internal services: p99 < 50ms
- Database queries: p99 < 10ms
- Cache lookups: p99 < 1ms

### Storage Estimates
```
1 million users × 1 KB profile = 1 GB
1 billion users × 1 KB profile = 1 TB
1 million tweets/day × 300 bytes = 300 MB/day = ~100 GB/year
1 million photos/day × 1 MB = 1 TB/day
```

**What this actually says.** "Storage is count times size — and the only trick worth memorizing is that a million of anything turns bytes into megabytes, and a billion turns them into gigabytes."

Anchoring on those two multipliers means you never do long division on stage; you shift units and read the answer off.

| Symbol | What it is |
|--------|------------|
| count | Number of records — users, tweets, photos |
| record size | Average bytes per record (1 KB profile, 300 B tweet, 1 MB photo) |
| storage | `count x record size` |
| 1e6 shift | A million records moves the unit up two steps (KB -> GB, B -> MB) |
| annualize | `daily x 365` — turn a per-day number into a retention number |

**Walk one example.** Derive the tweet line, the only row that hides a second step:

```
  per day  = 1,000,000 tweets x 300 bytes
           = 300,000,000 bytes = 300 MB/day

  per year = 300 MB x 365 = 109,500 MB = 109.5 GB
           ~ 100 GB/year   (the cheat sheet rounds down)

  same shift on the profile rows:
    1,000,000 users x 1 KB     = 1,000,000 KB = 1 GB
    1,000,000,000 users x 1 KB = 1,000,000,000 KB = 1 TB
    x1,000 the users -> x1,000 the storage. Linear, always.

  and the one that surprises people:
    1,000,000 photos/day x 1 MB = 1 TB/DAY = ~365 TB/year
```

The photo row is the point of the whole table: identical record counts across three workloads produce 1 GB, 300 MB, and 1 TB respectively — record size, not user count, is what decides whether you are sizing a disk or a data centre.

### QPS Estimates
```
1 million requests/day  ÷ 86,400 ≈ 12 RPS
10 million requests/day ÷ 86,400 ≈ 120 RPS
1 billion requests/day  ÷ 86,400 ≈ 12,000 RPS
Peak = 2-3× average
```

**Put simply.** "Divide the daily request count by the ~86,400 seconds in a day to get the average rate, then multiply by 2-3 because real traffic is not spread evenly."

The peak multiplier is the half everyone drops, and it is the half that decides how many servers you provision — average load never sized a fleet.

| Symbol | What it is |
|--------|------------|
| requests/day | Total daily request volume |
| 86,400 | Seconds in a day (`24 x 60 x 60`) — the only constant you must remember |
| average RPS | `requests per day / 86,400` |
| peak factor | 3x, from daily traffic cycles; higher for event-driven spikes |
| peak RPS | `average RPS x peak factor` — the number capacity planning actually uses |

**Walk one example.** Take the 1-billion-per-day row all the way to a provisioning number:

```
  seconds/day  = 24 x 60 x 60                    =    86,400

  average RPS  = 1,000,000,000 / 86,400          =    11,574
                                                 ~    12,000 RPS

  peak RPS     = 12,000 x 3                      =    36,000 RPS

  if one server handles 1,000 RPS:
    sized on average = 12 servers -> browns out every afternoon
    sized on peak    = 36 servers -> survives the daily cycle
    that 3x gap IS the capacity plan.

  sanity-check the smaller rows the same way:
    1,000,000     / 86,400 =     11.6 ~    12 RPS
    10,000,000    / 86,400 =    115.7 ~   120 RPS
```

Note the linearity: 10x the daily requests is exactly 10x the RPS, so one memorized anchor (1M/day ≈ 12 RPS) generates the entire table by shifting the decimal point.

---

## Common Interview Mistakes

1. **Jumping to solutions** — clarify requirements first
2. **Ignoring scale** — always estimate before designing
3. **Not discussing tradeoffs** — every decision has costs
4. **Single point of failure** — always ask "what if X fails?"
5. **Over-engineering** — match the solution to the scale
6. **Forgetting monitoring** — observability is part of the design
7. **Ignoring security** — authentication, authorization, encryption

---

## Deep-Dive Companions

HLD stays at architectural-overview depth. For production-grade implementation details, each HLD concept maps to a richer companion in `backend/` or `database/`:

| HLD Concept | Backend Deep-Dive | Database Deep-Dive |
|-------------|------------------|--------------------|
| Microservices | [Microservices Fundamentals](../backend/microservices_fundamentals/microservices_fundamentals.md), [API Gateway Patterns](../backend/api_gateway_patterns/api_gateway_patterns.md), [Service Mesh](../backend/service_mesh_and_service_discovery/service_mesh_and_service_discovery.md) | — |
| Message Queues | [Kafka Deep Dive](../backend/kafka_deep_dive/kafka_deep_dive.md), [Event-Driven Fundamentals](../backend/event_driven_fundamentals/event_driven_fundamentals.md), [Messaging Patterns](../backend/messaging_patterns/messaging_patterns.md) | — |
| Caching | [Caching Strategies Deep Dive](../backend/caching_strategies_deep_dive/caching_strategies_deep_dive.md) | [Database Caching Patterns](../database/database_caching_patterns/database_caching_patterns.md), [Key-Value Stores](../database/key_value_stores/key_value_stores.md) |
| Database Design | [Database Internals & Indexing](../backend/database_internals_and_indexing/database_internals_and_indexing.md), [Query Optimization](../backend/query_optimization/query_optimization.md) | [Database Engineering (all 40 modules)](../database/README.md) |
| Database Sharding | — | [Sharding & Partitioning](../database/sharding_and_partitioning/sharding_and_partitioning.md) |
| CAP Theorem | — | [Consistency Models & Consensus](../database/consistency_models_and_consensus/consistency_models_and_consensus.md), [Database Fundamentals](../database/database_fundamentals/database_fundamentals.md) |
| Consensus Algorithms | [Kafka Deep Dive](../backend/kafka_deep_dive/kafka_deep_dive.md) | [Consistency Models & Consensus](../database/consistency_models_and_consensus/consistency_models_and_consensus.md) |
| Rate Limiting | [Rate Limiting In Depth](../backend/rate_limiting_in_depth/rate_limiting_in_depth.md) | — |
| API Design | [REST API Design](../backend/rest_api_design/rest_api_design.md), [gRPC & Protobuf](../backend/grpc_and_protobuf/grpc_and_protobuf.md), [GraphQL](../backend/graphql/graphql.md) | — |
| Consistent Hashing | — | [Sharding & Partitioning](../database/sharding_and_partitioning/sharding_and_partitioning.md) |
| [Distributed Transactions](distributed_transactions/distributed_transactions.md) | [Distributed Transactions & Consistency](../backend/distributed_transactions_and_consistency/distributed_transactions_and_consistency.md) | [Distributed Transactions](../database/distributed_transactions/distributed_transactions.md) |
| Event Sourcing / CQRS | [Event Sourcing & CQRS](../backend/event_sourcing_and_cqrs/event_sourcing_and_cqrs.md) | [Polyglot Persistence Patterns](../database/polyglot_persistence_patterns/polyglot_persistence_patterns.md) |
| [Observability](observability/observability.md) | [Observability & Monitoring](../backend/observability_and_monitoring/observability_and_monitoring.md), [Observability: Tracing & OTel](../devops/observability_tracing_and_otel/observability_tracing_and_otel.md), [Observability: Metrics (Prometheus)](../devops/observability_metrics_prometheus/observability_metrics_prometheus.md), [Observability: Logging](../devops/observability_logging/observability_logging.md) | — |
| [Security and Authentication/Authorization](security_and_auth/security_and_auth.md) | [Auth & Authorization Systems](../backend/auth_and_authorization_systems/auth_and_authorization_systems.md), [Backend Security & OWASP](../backend/backend_security_owasp/backend_security_owasp.md), [Spring Security Architecture](../spring/spring_security_architecture/spring_security_architecture.md), [Spring Security: JWT & OAuth2](../spring/spring_security_jwt_oauth/spring_security_jwt_oauth.md) | — |
| [Resilience Patterns](resilience_patterns/resilience_patterns.md) | [Fault Tolerance Patterns](../backend/fault_tolerance_patterns/fault_tolerance_patterns.md), [Resilience4j Patterns](../spring/case_studies/cross_cutting/resilience4j_patterns.md) | — |
| [Large Blobs and Media Pipelines](large_blobs_and_media_pipelines/large_blobs_and_media_pipelines.md) | [File Upload and Media Handling](../backend/file_upload_and_media_handling/file_upload_and_media_handling.md) | — |
| [Scaling Reads and Writes](scaling_reads_and_writes/scaling_reads_and_writes.md) | [Workload Characterization and Load Modelling](../backend/workload_characterization_and_load_modelling/workload_characterization_and_load_modelling.md) | [Indexing Deep Dive](../database/indexing_deep_dive/indexing_deep_dive.md), [Replication and High Availability](../database/replication_and_high_availability/replication_and_high_availability.md) |
| [Search Systems](search_systems/search_systems.md) | [Search Integration Patterns](../backend/search_integration_patterns/search_integration_patterns.md) | [Search Engines](../database/search_engines/search_engines.md), [Elasticsearch Internals](../database/elasticsearch_internals/elasticsearch_internals.md) |
| [Long-Running Tasks and Workflows](long_running_tasks_and_workflows/long_running_tasks_and_workflows.md) | [Durable Execution and Workflows](../backend/durable_execution_and_workflows/durable_execution_and_workflows.md), [Messaging Patterns](../backend/messaging_patterns/messaging_patterns.md) | — |
| [Time, Clocks and Ordering](time_clocks_and_ordering/time_clocks_and_ordering.md) | — | [Consistency Models & Consensus](../database/consistency_models_and_consensus/consistency_models_and_consensus.md) |
| [Failure Detection and Membership](failure_detection_and_membership/failure_detection_and_membership.md) | [Service Mesh & Service Discovery](../backend/service_mesh_and_service_discovery/service_mesh_and_service_discovery.md) | — |
| [Data Platform Architecture](data_platform_architecture/data_platform_architecture.md) | [Privacy Engineering and Data Lifecycle](../backend/privacy_engineering_and_data_lifecycle/privacy_engineering_and_data_lifecycle.md) | [Analytical Databases and OLAP](../database/analytical_databases_and_olap/analytical_databases_and_olap.md), [Lakehouse and Table Formats](../database/lakehouse_and_table_formats/lakehouse_and_table_formats.md) |
| [Cost-Aware Architecture](cost_aware_architecture/cost_aware_architecture.md) | [Cloud Cost Optimization and FinOps](../devops/cloud_cost_optimization_finops/cloud_cost_optimization_finops.md), [Serverless and FaaS](../devops/serverless_and_faas/serverless_and_faas.md) | - |
| [Fan-Out and Feeds](fan_out_and_feeds/fan_out_and_feeds.md) | [Tail Latency and Fan-Out](../backend/tail_latency_and_fan_out/tail_latency_and_fan_out.md), [Feed Service](../backend/case_studies/design_feed_service/design_feed_service.md) | [Social Media Feed Storage](../database/case_studies/design_social_media_feed_storage/design_social_media_feed_storage.md) |
| [Availability Engineering](availability_engineering/availability_engineering.md) | [SRE Principles and SLOs](../devops/sre_principles_and_slos/sre_principles_and_slos.md), [Latency Budgets and SLO Math](../backend/latency_budgets_and_slo_math/latency_budgets_and_slo_math.md), [Chaos Engineering](../backend/chaos_engineering/chaos_engineering.md) | - |
| [System Migrations](system_migrations/system_migrations.md) | [Microservices Fundamentals](../backend/microservices_fundamentals/microservices_fundamentals.md), [Microservices Migration](../backend/case_studies/design_microservices_migration/design_microservices_migration.md), [Deployment Strategies](../devops/deployment_strategies/deployment_strategies.md) | [Zero-Downtime Database Migrations](../database/database_migrations_zero_downtime/database_migrations_zero_downtime.md), [Monolith to Polyglot Migration](../database/case_studies/design_monolith_to_polyglot_migration/design_monolith_to_polyglot_migration.md) |
| [Sync and Conflict Resolution](sync_and_conflict_resolution/sync_and_conflict_resolution.md) | - | [Embedded and Edge Databases](../database/embedded_and_edge_databases/embedded_and_edge_databases.md) |
| [Global Traffic Management](global_traffic_management/global_traffic_management.md) | [Cloud Networking and CDN](../devops/cloud_networking_and_cdn/cloud_networking_and_cdn.md), [Disaster Recovery and Resilience](../devops/disaster_recovery_and_resilience/disaster_recovery_and_resilience.md) | - |
