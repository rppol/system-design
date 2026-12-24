# HLD — Case Studies

End-to-end system design case studies at the high-level architectural overview depth. These are interview-format studies — start with requirements, estimate scale, draw the architecture, then discuss tradeoffs.

Each follows the 11-section principal template: Requirements Clarification, Scale Estimation, High-Level Architecture, Component Deep Dives, Design Decisions & Tradeoffs, Real-World Implementations, Technologies & Tools, Operational Playbook, Common Pitfalls & War Stories, Capacity Planning, and Interview Discussion Points.

---

## Quick Start

If you only have time for three, read these first. All three need only the foundation modules.

| File | Why |
|------|-----|
| [Design a URL Shortener](design_url_shortener.md) | The simplest well-scoped system design problem. It teaches a 100:1 read/write ratio, ID generation and a cache in front of a key-value store. |
| [Design Twitter](design_twitter.md) | The canonical fan-out problem. It teaches the write-vs-read fan-out tradeoff that recurs in every social and notification system. |
| [Design a Notification System](design_notification_system.md) | Queues, per-provider rate limits, retries and idempotency keys in one design. Most later studies reuse that delivery pattern. |

**Next three**, from Stage 2: [Design Uber](design_uber.md) for geo-matching under a high location-write load, [Design a Payment System](design_payment_system.md) for idempotency, sagas and the outbox, and [Design a Distributed Cache](design_distributed_cache.md) for routing, hot keys and invalidation in the tier every other design leans on.

---

## Full Learning Path

The case studies run in four stages, ordered by the modules they need. Read them in this order. The game's Case Studies track uses the same order. The "Modules it needs" column names the `hld/` modules each study leans on. In Stages 3 and 4, at least one of them is a Phase 4 module from the [Recommended Learning Order](../README.md#recommended-learning-order).

### Stage 1: foundation modules only

These lean on Phases 1 and 2: scaling, capacity math, load balancing, caching, database design, CAP, APIs, queues, realtime updates and rate limiting. Some use a later concept (consistent hashing, CDN edge caching, Snowflake IDs, sharding, circuit breakers). Each study explains it where it first appears and links the module that teaches it.

| Case Study | Primary Concern | Modules it needs | What It Teaches |
|------------|----------------|------------------|----------------|
| [Design a URL Shortener](design_url_shortener.md) | Read-heavy with 100:1 read/write ratio, ID generation | caching, database design, rate limiting | Base62 encoding for short IDs, consistent hashing for distributed KV, Bloom filter to avoid DB lookups on 404s, CDN edge caching for 301 redirects, distributed rate limiting for abuse prevention. |
| [Design a Leaderboard](design_leaderboard.md) | Real-time ranking at a massive read:write ratio | caching, scalability | Redis sorted-set internals (skip list or B+ tree) for O(log N) rank updates; sharding by `hash(playerId)` with a cached global top-N built via k-way merge of per-shard top-K; composite tiebreaker-encoded sort keys for stable ranking; real-time per-shard rank lookups for personal queries vs. cached reads for the global board. |
| [Design a Notification System](design_notification_system.md) | Multi-channel fan-out under third-party provider rate limits | message queues, rate limiting | Per-channel Kafka topics (push/SMS/email/in-app); token-bucket rate limiting per provider (FCM/APNs/Twilio/SES); idempotency keys for exactly-once delivery; circuit breakers for provider outages; cost-driven channel selection (push vs SMS economics). |
| [Design Twitter](design_twitter.md) | Feed fan-out, write amplification vs read amplification | caching, message queues | Fan-out-on-write (push model) vs fan-out-on-read (pull model); celebrity problem; hybrid model; Redis sorted sets for timeline; Snowflake-style distributed ID generation; rate limiting fan-out writes for high-follower accounts. |
| [Design WhatsApp](design_whatsapp.md) | Real-time messaging, end-to-end encryption, online presence | realtime updates, message queues | WebSocket connection management at Erlang/OTP scale (2M connections/server); Signal Protocol (X3DH handshake + Double Ratchet) for end-to-end encryption; group fan-out via sender keys; last-seen/online presence via Redis TTL; multi-device sync. |
| [Design a Web Crawler](design_web_crawler.md) | Planet-scale graph traversal under per-host politeness constraints | message queues, rate limiting | URL frontier with priority + politeness queues; consistent hashing by *domain* (not URL) for frontier sharding — solving load balancing and politeness with one mechanism; scalable/layered Bloom-filter dedup; SimHash near-duplicate detection; frontier checkpointing for crash recovery. |

### Stage 2: core building blocks

These add the Phase 3 modules: CDN, large blobs, consistent hashing, sharding, geospatial and search indexes, distributed transactions, coordination, long-running work and resilience. No Phase 4 module is a prerequisite. Some studies link one as further reading. Grouped by concern.

#### Search and the cache tier

| Case Study | Primary Concern | Modules it needs | What It Teaches |
|------------|----------------|------------------|----------------|
| [Design Search Autocomplete (Typeahead)](design_search_autocomplete.md) | Sub-100ms prefix lookups under massive read amplification | search systems, database sharding, caching | Trie-based prefix index with precomputed top-K, hot-prefix Redis caching with jittered TTLs and single-flight stampede prevention, sharding by `hash(query)` (not prefix) to avoid hot shards, multi-region replication with per-region trending detection, NFKD query normalization and CJK/locale-aware tokenization. |
| [Design a Distributed Cache](design_distributed_cache.md) | A sub-millisecond, sharded cache that is allowed to forget (Memcached / Redis Cluster class) | consistent hashing, coordination and contention, resilience patterns | Key-to-node partitioning and smart-client vs. proxy routing; eviction and memory management; replication and failover; hot keys; fill stampedes and the stale-set race (leases); invalidation and near caching with server-assisted invalidation; resharding and warm-up; multi-region invalidation behind replication lag. Contrasted with the durable, quorum-replicated store in Design a Distributed Key-Value Store (Stage 4). |

#### Media, storage and delivery

| Case Study | Primary Concern | Modules it needs | What It Teaches |
|------------|----------------|------------------|----------------|
| [Design Object Storage (S3)](design_object_storage_s3.md) | Durable blob storage at exabyte scale with a separate metadata index | large blobs, consistent hashing, database sharding | Erasure coding (Reed-Solomon 6+3) vs. 3x replication for an 11-nines durability target; metadata index as a sharded KV store decoupled from blob storage; the S3 Dec-2020 shift to strong read-after-write consistency; hashed-prefix key design to avoid sequential-key hotspots; multipart upload and lifecycle tiering. |
| [Design Netflix](design_netflix.md) | CDN, video streaming, read scalability | CDN, large blobs, microservices | Open Connect CDN architecture, adaptive bitrate streaming, 700+ microservice decomposition with Hystrix/Resilience4j circuit breakers, multi-region active-active deployment. |
| [Design a YouTube Upload Pipeline](design_youtube_upload_pipeline.md) | Resumable ingest and fan-out transcoding | large blobs, long-running tasks, CDN | Chunked resumable upload, a transcode DAG fanned across renditions, why the pipeline is queue-bound not CPU-bound, and how publish-visibility lags the last rendition. |
| [Design Google Drive](design_google_drive.md) | File-level sync, content dedup, and conflict resolution at scale | large blobs, caching, security and auth | Content-addressed chunking with cross-account dedup; metadata tree as adjacency-list + closure table for folder hierarchies; file-level "conflicted copy" resolution contrasted with Google Docs' operation-level CRDT/OT; resumable multipart uploads; dual-counter storage-quota accounting (logical usage vs. chunk reference count); two-phase trash/GC. |
| [Design a Live Streaming Platform](design_live_streaming.md) | Ingest fan-in and CDN fan-out under a live clock | CDN, realtime updates, resilience patterns | RTMP vs. SRT vs. WHIP ingest; real-time transcode ladder; LL-HLS / LL-DASH packaging and the latency budget; segment-boundary thundering herd at the CDN; DVR window; chat fan-out at 1M+ concurrent viewers. |
| [Design an Email Service](design_email_service.md) | SMTP interop, mailbox storage, and deliverability at Gmail scale | database sharding, search systems, security and auth | MSA/MTA/MDA delivery chain; metadata/blob split for mailbox storage; References-first threading; per-user inverted index for search; `historyId`/`modseq` cursor sync; SPF, DKIM, and DMARC; layered spam filtering. |

#### Location

| Case Study | Primary Concern | Modules it needs | What It Teaches |
|------------|----------------|------------------|----------------|
| [Design Uber](design_uber.md) | Real-time geo-matching, location updates, dynamic pricing | geospatial indexing, realtime updates, microservices | Quadtree / geohash / H3 for driver lookup; high-frequency location write load; surge pricing as a feedback loop; trip state machine with LWT/Paxos consistency; multi-region failover for per-city services. |
| [Design a Proximity Service](design_proximity_service.md) | Geo + attribute search at sub-second latency (Yelp/nearby) | geospatial indexing, search systems, caching | Two-phase geo-index + attribute-index search with geohash neighbor-cell expansion; Redis GEO vs. PostGIS vs. Elasticsearch `geo_point` backend tradeoffs; split-TTL caching for "open now" freshness vs. static attributes; dense-vs-sparse adaptive geohash precision; personalization re-ranking layered on top of base ranking. |
| [Design Nearby Friends](design_nearby_friends.md) | Moving points, mutual consent, and one-to-K location fan-out | geospatial indexing, realtime updates | Adaptive-interval location ingest; pub/sub fan-out to mutual friends instead of a geo-search query on the hot path; TTL live-location store; geospatial cell-key lookup; ghost mode and precision reduction; client battery budget. |
| [Design Tinder](design_tinder.md) | Geo-bounded discovery search plus exactly-once mutual matching | geospatial indexing, coordination and contention | Geosharding the discovery index by S2 cell; geoshard migration as users move; deck building (filter, dedup, rank); match creation as a compare-and-set on the unordered pair `(min(id), max(id))`, broken then fixed; fair exposure and hot profiles; distance without revealing position. |
| [Design Google Maps](design_google_maps.md) | Geospatial indexing, route precomputation, live traffic | geospatial indexing, CDN, caching | Geohash vs. Quadtree vs. S2 vs. H3 tradeoffs; Contraction-Hierarchy-based routing with bidirectional search; live traffic-overlay layered on a precomputed graph; tile-pyramid CDN serving; versioned-URL cache invalidation. |

#### Money and contended inventory

| Case Study | Primary Concern | Modules it needs | What It Teaches |
|------------|----------------|------------------|----------------|
| [Design a Payment System](design_payment_system.md) | Exactly-once charges, double-entry ledger | distributed transactions, resilience patterns, security and auth | `Idempotency-Key` for safe retries; saga pattern for multi-step payment flows; outbox pattern for reliable event propagation; double-entry ledger as the system of record; PCI-DSS tokenization; reconciliation against PSP statements. |
| [Design a Digital Wallet](design_digital_wallet.md) | P2P stored-value transfers, optimistic-locking ledger updates | distributed transactions, coordination and contention | Double-entry ledger as the system of record for wallet balances; optimistic concurrency control (version column + retry) for concurrent debits on the same account; idempotency keys for client-retried transfers; top-up/withdrawal vs. instant P2P transfer state machines; KYC/AML checks — contrasted with [design_payment_system](design_payment_system.md)'s merchant/PSP focus. |
| [Design a Hotel Reservation System](design_hotel_reservation.md) | Inventory consistency under concurrent bookings, overbooking prevention | distributed transactions, coordination and contention | Inventory model keyed by `(hotel_id, room_type, date)`; hold-with-TTL + atomic decrement to close the search-to-book race; booking saga (search -> hold -> pay -> confirm); search-cache staleness tradeoffs during flash sales; sharding inventory by `hotel_id`/region. |
| [Design Flash-Sale Ticketing](design_flash_sale_ticketing.md) | Extreme contention on a tiny hot key | coordination and contention, rate limiting, message queues | Why a single inventory row serializes the whole sale, admission control and virtual queueing ahead of the write path, reservation-then-confirm, and the oversell/undersell tradeoff. |

#### Scheduled work

| Case Study | Primary Concern | Modules it needs | What It Teaches |
|------------|----------------|------------------|----------------|
| [Design a Distributed Job Scheduler](design_distributed_job_scheduler.md) | Exactly-once triggering under clock skew and restarts | long-running tasks, coordination and contention | Lease-based ownership, the difference between at-least-once firing and exactly-once effect, catch-up storms after an outage, and why a missed-run policy is a product decision. |

### Stage 3: one or two advanced modules

Each of these adds one or two Phase 4 modules (time and ordering, sync, consensus, cell-based architecture, multi-region, event sourcing or stream processing) to the Stage 2 building blocks.

| Case Study | Primary Concern | Modules it needs | What It Teaches |
|------------|----------------|------------------|----------------|
| [Design a Distributed Unique ID Generator](design_distributed_unique_id.md) | Globally unique, roughly time-ordered IDs with no central bottleneck | time, clocks and ordering, consensus | Snowflake 64-bit layout (timestamp/datacenter/worker/sequence); worker-ID allocation via ZooKeeper/etcd ephemeral znodes; clock-skew detection and NTP slew vs. step; the time-ordered-ID hotspotting tradeoff. |
| [Design a Top-K / Heavy-Hitters Service](design_top_k_heavy_hitters.md) | Finding hot items in an unbounded key space with bounded memory | stream processing | Count-Min Sketch width and depth; Space-Saving / Misra-Gries as the deterministic alternative; sketch-per-minute ring buffer for time windows; merge tier; hot-key skew vs. silent undercounting when partitioning; fast-path / slow-path reconciliation. |
| [Design a Metrics Monitoring System](design_metrics_monitoring.md) | Time-series ingestion, storage, and alerting at massive label cardinality | observability, stream processing | Metric+labels+timestamp+value data model; cardinality = product of label cardinalities (the `user_id`-label trap); pull (Prometheus) vs. push (Datadog/StatsD) ingestion; Gorilla/TSM columnar compression; 3-tier downsampling/retention (15s/15d -> 5m/90d -> 1h/2y); PromQL-style query fan-out; OK -> PENDING -> FIRING -> RESOLVED alert state machine with a "for" duration to suppress flapping. |
| [Design an Online Judge](design_online_judge.md) | Running hostile code fairly and repeatably (LeetCode-style) | long-running tasks, coordination and contention, cell-based architecture | Idempotent, rate-limited submission intake; judge-queue lanes, fairness and fencing; layered sandbox isolation, broken then fixed; measuring CPU time and memory so verdicts repeat; compilation as a separate sandboxed step; test-data distribution and checkers; verdict delivery; contest mode, ranking and rejudge. The trusted-job sibling is [design_distributed_job_scheduler](design_distributed_job_scheduler.md). |
| [Design Instagram Photo Sharing](design_instagram_photo_sharing.md) | A small transactional metadata plane joined to a huge immutable byte plane | large blobs, CDN, multi-region | Upload sessions and a media state machine that gates publish until every rendition exists; rendition ladder and format negotiation; treating uploads as hostile (EXIF stripping, safety scans); blob layout and storage tiering; signed CDN URLs; feed-entry hydration; deletion and Stories expiry across CDN copies; atomic carousels; multi-region uploads. Feed fan-out itself is left to [design_twitter](design_twitter.md). |
| [Design Video Conferencing](design_video_conferencing.md) | Many-to-many real-time media at a few hundred milliseconds one way (Zoom-style) | realtime updates, coordination and contention, multi-region | Mesh vs. MCU vs. SFU topology; signalling and room placement by compare-and-set, broken then fixed; ICE/STUN/TURN NAT traversal; simulcast and SVC layer selection per receiver; two congestion-control loops around the SFU; active-speaker detection; SFU cascading for large meetings; hop-by-hop vs. end-to-end encryption; reconnection and network handover. |
| [Design Google Docs](design_google_docs.md) | Convergent concurrent editing | realtime updates, time, clocks and ordering, event sourcing | Operational Transformation vs. CRDTs; the convergence invariant; operation log as event-sourced source of truth; document-to-shard routing via consistent hashing; WebSocket session lifecycle, presence, and cursors. |
| [Design an Offline-First Notes App](design_offline_first_notes_sync.md) | Multi-device offline edits that merge with no silent loss | sync and conflict resolution, time, clocks and ordering, large blobs | A version per notebook as feed position and write check; three-way merge per field with a conflict-copy fallback; stored batch results so a retry is not a conflict; a tombstone horizon and a resync that keeps unsent edits. |
| [Design an Online Auction](design_online_auction.md) | A contended per-auction total order with a server-clock deadline (eBay-style) | coordination and contention, time, clocks and ordering, event sourcing | Bid acceptance as compare-and-set on one auction, broken then fixed; second-price proxy bidding with increments; hard vs. soft close decided by server ordering, never the bidder's clock; isolating a hot auction in its final minute; live price fan-out to watchers; idempotent bid retries; settlement from hammer price to payment; shill-bidding hooks. Contrasted with the continuous two-sided matching in Design a Stock Exchange (Stage 4). |
| [Design a Local Delivery Service](design_local_delivery_service.md) | Dark-store serviceability and per-store inventory under checkout contention (Gopuff-style) | geospatial indexing, distributed transactions, multi-region, event sourcing | Address to H3 cell to distribution-centre serviceability table; per-DC availability vs. checkout reservation (hold-with-TTL, broken then fixed); short picks and substitutions; the single-courier constraint on multi-DC carts; promise-time dispatch and a zone controller that sheds load; idempotent inventory events and counter reconciliation. |

### Stage 4: several advanced modules

Each of these builds on three or more Phase 4 modules at once, or on another study in this stage. Read them last.

| Case Study | Primary Concern | Modules it needs | What It Teaches |
|------------|----------------|------------------|----------------|
| [Design a Distributed Key-Value Store](design_key_value_store.md) | Tunable consistency under partition (AP system) | CAP, consistent hashing, time, clocks and ordering, failure detection, consensus | Consistent-hash ring with virtual nodes; quorum reads/writes (W+R>N); vector clocks vs. last-write-wins; Merkle-tree anti-entropy and read repair; hinted handoff and gossip-based membership. |
| [Design a Distributed Message Queue](design_distributed_message_queue.md) | Ordered, durable, partitioned event streaming at scale | message queues, consensus, failure detection, event sourcing | Topic/partition/offset model and log-structured storage; producer partitioning (key-hash vs. sticky); leader/ISR replication and `acks` tradeoffs; consumer-group rebalancing (eager vs. incremental cooperative); idempotent/transactional exactly-once delivery. |
| [Design an Ad Click Event Aggregation System](design_ad_click_aggregation.md) | Real-time + batch aggregation of high-volume event streams | stream processing, data platform, multi-region | Lambda vs. Kappa streaming architecture; tumbling-window aggregation with watermarks for late events; HyperLogLog mergeable sketches for approximate unique counts; multi-region ingestion with regional rollups merged into global numbers; exact (billing-path) vs. approximate (dashboard-path) counting tradeoffs. |
| [Design Ad Serving with Real-Time Bidding](design_ad_serving_rtb.md) | An auction in 200 ms with money that is billed later | coordination and contention, resilience patterns, multi-region, stream processing | Partial results at a hard deadline; budget leases and holds with a tested overspend bound; a release curve plus a bid rate for pacing; frequency-cap holds; signed, idempotent billing notices. |
| [Design a Stock Exchange](design_stock_exchange.md) | Deterministic order matching at microsecond latency | consensus, time, clocks and ordering, failure detection, event sourcing | Price-time priority matching via per-symbol `TreeMap` price levels + FIFO order queues; single-writer-per-symbol matching engine fed by a sequencer/durable log for determinism and crash replay; market-data dissemination fan-out; pre-trade risk checks; order types (market/limit/IOC/FOK). |

### Related: AI-backed systems in `llm/`

`hld/` has no AI-backed case study. The `llm/` section has them at the same 11-section depth. These four are the ones a general system design round asks for. Read them after Stage 2.

| Case Study | Primary Concern | What It Teaches |
|------------|----------------|----------------|
| [Design ChatGPT / an LLM chat product](../../llm/case_studies/design_chatgpt.md) | Conversational serving at consumer scale | Streaming token delivery over SSE, conversation state and context-window budgeting, multi-turn memory, moderation in the request path, and the cost-per-conversation arithmetic that shapes every other decision. |
| [Design a RAG-backed Q&A system](../../llm/case_studies/design_rag_pipeline.md) | Retrieval-augmented generation end to end | Chunking and embedding pipelines, vector plus keyword hybrid retrieval, reranking, grounding and citation, and evaluating retrieval quality separately from generation quality. |
| [Design an LLM inference platform](../../llm/case_studies/design_gpu_inference_platform.md) | GPU fleet economics and serving throughput | Continuous batching, KV-cache memory as the real capacity limit, prefill/decode split, queueing and admission control under a fixed GPU budget, and multi-tenant fairness. |
| [Design an AI API gateway](../../llm/case_studies/design_llm_gateway.md) | Fronting many models behind one contract | Provider routing and fallback, token-based rate limiting and quota accounting, semantic caching, prompt/response logging with PII handling, and per-tenant cost attribution. |


The transfer from this section is direct: an LLM gateway is [rate limiting](../rate_limiting/rate_limiting.md) plus [resilience patterns](../resilience_patterns/resilience_patterns.md) with tokens as the unit instead of requests; RAG is a [search](../../database/search_engines/search_engines.md) and [caching](../caching/caching.md) problem with an expensive tail; and an inference platform is a queueing and capacity problem where the scarce resource is GPU memory rather than CPU or IOPS.

---

## Cross-Cutting / Shared Primitives

Each case study's `## Cross-References` footer points to deep-dive modules in `backend/`, `database/`, `devops/`, and elsewhere in `hld/`. The same primitives recur across studies — read the deep dive once, then recognize the pattern everywhere it resurfaces:

| Primitive | Used By | Role |
|-----------|---------|------|
| [Wide-Column Databases](../../database/wide_column_databases/wide_column_databases.md) | Twitter, Netflix, Uber, URL Shortener, WhatsApp, Distributed Key-Value Store | Primary store for high-write-throughput data: tweets, watch history, trip records, URL mappings, messages, KV-store rows |
| [Kafka Deep Dive](../../backend/kafka_deep_dive/kafka_deep_dive.md) | Twitter, Netflix, Uber, URL Shortener, WhatsApp, Notification System, Distributed Message Queue, YouTube Upload Pipeline, Distributed Job Scheduler | Async pipelines: fan-out delivery, analytics ingestion, location-update streams, offline message queues, per-channel delivery topics, partition/ISR internals |
| [Key-Value Stores (Redis / Wide-Column)](../../database/key_value_stores/key_value_stores.md) | Twitter, Uber, URL Shortener, WhatsApp, Search Autocomplete, Web Crawler, Distributed Key-Value Store, Distributed Unique ID, Ad Click Aggregation, Leaderboard, Metrics Monitoring, Google Drive, Flash-Sale Ticketing, Distributed Cache | Hot-path cache: timelines, redirect cache, driver-location index, presence, hot-prefix suggestions, crawl metadata + DNS cache, KV-store persistence model, ID-segment reservation, real-time OLAP rollup storage, write-behind leaderboard durability, time-series rollup storage (Metrics Monitoring), chunk/metadata lookups (Google Drive); the in-memory cache cluster as the system under design (Distributed Cache) |
| [Sharding & Partitioning](../../database/sharding_and_partitioning/sharding_and_partitioning.md) | Twitter, Uber, URL Shortener, WhatsApp, Distributed Key-Value Store, Distributed Unique ID, Object Storage, Digital Wallet, Hotel Reservation, Metrics Monitoring, Google Drive | Horizontal scaling strategy for the primary datastore; ID-as-shard-key hotspotting; metadata-index sharding for object storage; account-ID sharding for wallet ledgers (Digital Wallet); `hotel_id`/region sharding for room inventory (Hotel Reservation); shard-by-metric-name for time-series writes (Metrics Monitoring); file-tree metadata sharding (Google Drive) |
| [Caching Strategies Deep Dive](../../backend/caching_strategies_deep_dive/caching_strategies_deep_dive.md) + [Database Caching Patterns](../../database/database_caching_patterns/database_caching_patterns.md) + [Caching (HLD)](../caching/caching.md) | Twitter, Netflix, Uber, URL Shortener, Search Autocomplete, Proximity Service, Leaderboard, Hotel Reservation, Google Drive, Distributed Cache, Instagram Photo Sharing, Local Delivery Service, Online Auction | Cache-aside vs. read-through, stampede prevention, TTL design; split-TTL freshness tiers (Proximity Service) and Top-N cache refresh (Leaderboard); search-result caching with staleness tradeoffs during flash sales (Hotel Reservation) and metadata/folder-tree caching (Google Drive); routing, fills and invalidation for the cache tier itself (Distributed Cache), metadata hydration cache (Instagram Photo Sharing) |
| [Consistency Models & Consensus](../../database/consistency_models_and_consensus/consistency_models_and_consensus.md) | Netflix, Uber, WhatsApp, Stock Exchange, Hotel Reservation | Cross-region replication trade-offs, LOCAL_QUORUM vs. strict ordering; strict single-writer ordering for exchange order books (Stock Exchange) and inventory holds (Hotel Reservation) |
| [Fault Tolerance Patterns](../../backend/fault_tolerance_patterns/fault_tolerance_patterns.md) | Netflix, Uber, WhatsApp | Circuit breakers, "let it crash" supervision, multi-region failover |
| [Microservices](../microservices/microservices.md) | Netflix, Uber, WhatsApp | Service decomposition and bounded contexts |
| [Consistent Hashing](../consistent_hashing/consistent_hashing.md) | Twitter, Uber, URL Shortener, Web Crawler, Google Docs, Distributed Key-Value Store, Distributed Message Queue, Object Storage, Leaderboard, Proximity Service, Digital Wallet, Hotel Reservation, Metrics Monitoring, Distributed Cache | Distributing keys/load across nodes without full reshuffle — frontier sharding by domain (Web Crawler), document-to-shard routing (Google Docs), ring placement (KV Store), partition assignment (Message Queue), metadata-shard placement (Object Storage), `playerId`-based shard placement (Leaderboard), A/B-test bucketing (Proximity Service), account-ID shard placement (Digital Wallet), `hotel_id`/date shard placement (Hotel Reservation), metric-name shard placement (Metrics Monitoring); key-to-node ownership for cache shards (Distributed Cache) |
| [Cloud Networking & CDN](../../devops/cloud_networking_and_cdn/cloud_networking_and_cdn.md) | Netflix, URL Shortener, WhatsApp | Edge delivery for media, redirects, and static assets |
| [CDN](../cdn/cdn.md) | Google Maps, Object Storage, Instagram Photo Sharing, Distributed Cache | Tile-pyramid serving with >99% edge cache-hit rate; hot-object GET offload for object storage; signed rendition URLs and deletion across edge copies (Instagram Photo Sharing); bytes through the CDN while the cache holds metadata (Distributed Cache) |
| [Rate Limiting](../rate_limiting/rate_limiting.md) | Twitter, URL Shortener, Notification System, Search Autocomplete, Ad Click Aggregation, Google Drive, Distributed Cache, Online Auction, Online Judge, Tinder, Video Conferencing, Ad Serving | Protecting write paths and third-party providers from abuse and traffic spikes; per-IP/device click-fraud rate limiting; per-account upload/API rate limiting (Google Drive); bid, submission, location-jump and meeting-join limits (Online Auction, Online Judge, Tinder, Video Conferencing); per-bidder request limits (Ad Serving) |
| [Resilience Patterns](../resilience_patterns/resilience_patterns.md) | Notification System, Payment System, Web Crawler, Google Maps, Distributed Key-Value Store, Distributed Message Queue, Proximity Service, Stock Exchange, Metrics Monitoring, Distributed Cache, Local Delivery Service, Video Conferencing, Ad Serving, Offline Notes Sync | Circuit breakers, retries with backoff/jitter, and graceful degradation for provider, host, regional, broker/replica, and search-cluster outages; matching-engine failover and durable-log replay (Stock Exchange); scrape-target and alert-pipeline degradation (Metrics Monitoring); load shedding when the hit ratio falls (Distributed Cache), zone-controller shedding (Local Delivery Service), SFU failover and draining (Video Conferencing); a bulkhead per bidder (Ad Serving), jittered retry after a sync outage (Offline Notes Sync) |
| [Observability](../observability/observability.md) | Notification System, Google Maps, Distributed Key-Value Store, Distributed Unique ID, Distributed Message Queue, Object Storage, Ad Click Aggregation, Digital Wallet, Stock Exchange, Metrics Monitoring, Distributed Cache, Online Judge, Video Conferencing | RED-method metrics, SLI/SLO framing, freshness/lag alerting and runbooks; repair-queue/durability-floor alerting (Object Storage); watermark-lag and discrepancy-% alerting (Ad Click Aggregation); ledger-drift/reconciliation alerting (Digital Wallet); matching-engine latency SLOs (Stock Exchange); the system this case study is itself about (Metrics Monitoring); hit-ratio SLOs (Distributed Cache), queue-wait and determinism alerting (Online Judge), client-reported call quality (Video Conferencing) |
| [Distributed Transactions](../distributed_transactions/distributed_transactions.md) | Payment System, Distributed Key-Value Store, Distributed Message Queue, Ad Click Aggregation, Proximity Service, Digital Wallet, Hotel Reservation, Local Delivery Service, Online Judge, Ad Serving | Saga, TCC, outbox pattern, and idempotency keys for exactly-once charges, exactly-once message delivery, exactly-once click counting, and CDC-based listing-update propagation; optimistic-locking transfer retries (Digital Wallet) and the search -> hold -> pay -> confirm booking saga (Hotel Reservation); why to avoid cross-shard carts (Local Delivery Service) and persist-then-enqueue vs. outbox for submissions (Online Judge); idempotent billing notices (Ad Serving) |
| [Event Sourcing & CQRS](../event_sourcing_cqrs/event_sourcing_cqrs.md) | Payment System, Google Docs, Distributed Message Queue, Ad Click Aggregation, Digital Wallet, Google Drive, Local Delivery Service, Online Auction | Operation/event log as the source of truth, with projections and snapshots; raw click events as the append-only log with rollups as projections; append-only ledger entries as the event log (Digital Wallet); the version-manifest chain as a projection over file-edit events (Google Drive); bid history as an ordered, replayable log (Online Auction) |
| [Security & Auth](../security_and_auth/security_and_auth.md) | Payment System, Google Maps, Object Storage, Digital Wallet, Google Drive, Instagram Photo Sharing, Video Conferencing | PCI-DSS tokenization and secrets management; location-data minimization and retention; bucket policies, object ACLs, and request signing; KYC/AML identity verification (Digital Wallet); ACL-inheritance for shared folders (Google Drive); signed media URLs and signing-key secrets (Instagram Photo Sharing); hop-by-hop vs. end-to-end media encryption (Video Conferencing) |
| [Search Engines](../../database/search_engines/search_engines.md) | Web Crawler, Search Autocomplete, Google Maps, Proximity Service, Tinder, Local Delivery Service | Inverted indexes over crawled content, suggestion FSTs, geocoding address tokens, and Elasticsearch `geo_point` queries; geosharded discovery index (Tinder) and per-DC catalogue search (Local Delivery Service) |
| [Message Queues (HLD)](../message_queues/message_queues.md) | Web Crawler, Google Maps, Distributed Message Queue, Instagram Photo Sharing, Online Auction, Online Judge, Tinder | URL frontier transport; GPS-ping ingestion for the Traffic Service; the conceptual model this case study implements directly; upload-complete and media-ready events (Instagram Photo Sharing), judge lanes (Online Judge), at-least-once swipe consumers (Tinder) |
| [WebSockets & SSE](../../backend/websockets_and_sse/websockets_and_sse.md) | Google Docs, Leaderboard, Google Drive, Online Auction, Video Conferencing | Real-time bidirectional session management for collaborative editing; push delivery for live-viewed leaderboard screens; sync-event push to connected devices (Google Drive); live price fan-out to watchers (Online Auction) and call signalling (Video Conferencing) |
| [Snowflake ID Generator (Java)](../../java/case_studies/design_snowflake_id_generator_java.md) | Twitter, URL Shortener, Distributed Unique ID | Reference implementation for distributed unique ID generation — Distributed Unique ID is its fleet-operations companion |
| [CAP Theorem](../cap_theorem/cap_theorem.md) | Distributed Key-Value Store | AP-vs-CP framing for tunable-consistency stores |
| [Consensus Algorithms](../consensus_algorithms/consensus_algorithms.md) | Distributed Key-Value Store, Distributed Unique ID, Stock Exchange | ZooKeeper/etcd-style coordination for CP metadata and worker-ID allocation; sequencer/leader election for deterministic per-symbol order processing (Stock Exchange) |
| [Storage Engines Internals](../../database/storage_engines_internals/storage_engines_internals.md) | Distributed Key-Value Store, Object Storage, Metrics Monitoring | LSM-tree vs. B-tree tradeoffs for the per-node storage engine, applied here to both the KV store and the object-storage metadata index; columnar TSM/Gorilla-style compression for time-series data points (Metrics Monitoring) |
| [Vector Databases](../../database/vector_databases/vector_databases.md) | RAG Pipeline, AI Search, any retrieval-backed design (AI-Backed Systems above) | Embedding storage and approximate nearest-neighbour search — HNSW/IVF index tradeoffs, recall vs. latency, filtered ANN, and when `pgvector` inside the existing Postgres beats a dedicated store |
| [Scalability](../scalability/scalability.md) | Object Storage, Ad Click Aggregation, Leaderboard, Metrics Monitoring | Horizontal scaling and stateless-tier principles applied to the metadata-index gateway tier, stream-processor parallelism, and the global top-K merger fleet; stateless query-fan-out tier for federated PromQL-style queries (Metrics Monitoring) |
| [Coordination and Contention](../coordination_and_contention/coordination_and_contention.md) | Flash-Sale Ticketing, Distributed Cache, Local Delivery Service, Online Auction, Online Judge, Tinder, Video Conferencing, Ad Serving | Hot keys, leases and fencing tokens: the onsale hot row (Flash-Sale Ticketing), fill leases (Distributed Cache), hold-with-TTL reservations (Local Delivery Service), per-auction compare-and-set (Online Auction), judge-queue fencing (Online Judge), per-pair match serialization (Tinder), room placement (Video Conferencing); budget leases and holds (Ad Serving) |
| [Sync and Conflict Resolution](../sync_and_conflict_resolution/sync_and_conflict_resolution.md) | Offline Notes Sync, Google Drive | Change feeds and cursors, tombstones and horizons, and the conflict policy: per-field three-way merge (Offline Notes Sync), conflicted copies of whole files (Google Drive) |
| [Fan-Out and Feeds](../fan_out_and_feeds/fan_out_and_feeds.md) | Twitter, Instagram Photo Sharing, Notification System | The push, pull or hybrid rule and its write amplification: home timelines (Twitter), feed entries (Instagram Photo Sharing), per-channel delivery (Notification System) |
| [Geospatial Indexing](../geospatial_indexing/geospatial_indexing.md) | Nearby Friends, Local Delivery Service, Tinder | Cell math for moving points (Nearby Friends), address-to-H3 serviceability (Local Delivery Service), S2 geosharding of the discovery index (Tinder) |
| [Realtime Updates](../realtime_updates/realtime_updates.md) | Live Streaming, Nearby Friends, Local Delivery Service, Online Auction, Online Judge, Video Conferencing, Offline Notes Sync | Choosing polling, SSE or WebSockets and budgeting connections: chat and location fan-out, order tracking, live price updates, verdict delivery, call signalling and resume; change hints to open devices (Offline Notes Sync) |
| [Large Blobs and Media Pipelines](../large_blobs_and_media_pipelines/large_blobs_and_media_pipelines.md) | Instagram Photo Sharing, Offline Notes Sync | Presigned and resumable uploads, completion events, orphan GC and metadata-to-blob consistency, applied to photos and short video; note attachments (Offline Notes Sync) |
| [Multi-Region and Data Residency](../multi_region_and_data_residency/multi_region_and_data_residency.md) | Instagram Photo Sharing, Local Delivery Service, Video Conferencing, Ad Serving, Offline Notes Sync | Home-region uploads and read-your-own-upload (Instagram Photo Sharing), each store's inventory ledger homed in its nearest region (Local Delivery Service), nearest-region meeting placement (Video Conferencing); budget leases from a home-region ledger (Ad Serving), a home region per notebook (Offline Notes Sync) |
| [Cell-Based Architecture](../cell_based_architecture/cell_based_architecture.md) | Flash-Sale Ticketing, Live Streaming, Online Auction, Online Judge | Blast-radius containment: isolating a hot listing on its own shard (Online Auction), a dedicated pool per contest (Online Judge) |
| [Capacity Estimation](../capacity_estimation/capacity_estimation.md) | Email Service, Nearby Friends, YouTube Upload Pipeline, Instagram Photo Sharing, Online Judge, Video Conferencing | Back-of-envelope method behind each study's Scale Estimation and Capacity Planning sections |

---

## Dependency Map

```mermaid
flowchart LR
    classDef s1    fill:#98c379,stroke:#27ae60,color:#1a1a1a,font-weight:bold
    classDef s2    fill:#61afef,stroke:#2e86c1,color:#1a1a1a
    classDef s3    fill:#d19a66,stroke:#e67e22,color:#1a1a1a
    classDef s4    fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef ext   fill:#c678dd,stroke:#9b59b6,color:#fff

    subgraph ST1["Stage 1 - foundations only"]
        URL(["URL<br/>Shortener"])
        LB(["Leaderboard"])
        NS(["Notification<br/>System"])
        TW(["Twitter"])
        WA(["WhatsApp"])
        WC(["Web<br/>Crawler"])
    end

    subgraph ST2["Stage 2 - core building blocks"]
        SAC("Search<br/>Autocomplete")
        DC("Distributed<br/>Cache")
        OBJ@{ icon: "logos:aws-s3", form: "square", label: "Object<br/>Storage", pos: "b", h: 44 }
        NF("Netflix")
        YT("YouTube<br/>Upload")
        GD("Google<br/>Drive")
        LIVE("Live<br/>Streaming")
        EM("Email<br/>Service")
        UB("Uber")
        PROX("Proximity<br/>Service")
        NFR("Nearby<br/>Friends")
        TIN("Tinder")
        GM("Google<br/>Maps")
        PAY("Payment<br/>System")
        DW("Digital<br/>Wallet")
        HR("Hotel<br/>Reservation")
        FLASH("Flash-Sale<br/>Ticketing")
        JOBS("Job<br/>Scheduler")
    end

    subgraph ST3["Stage 3 - one or two advanced modules"]
        DID("Unique ID<br/>Generator")
        TOPK("Top-K<br/>Heavy Hitters")
        MM("Metrics<br/>Monitoring")
        OJ("Online<br/>Judge")
        IG("Instagram<br/>Photo Sharing")
        VC("Video<br/>Conferencing")
        GDOC("Google<br/>Docs")
        NOTES("Offline<br/>Notes Sync")
        AUC("Online<br/>Auction")
        LDS("Local<br/>Delivery")
    end

    subgraph ST4["Stage 4 - several advanced modules"]
        KV("Key-Value<br/>Store")
        MQ("Message<br/>Queue")
        ADCLK("Ad Click<br/>Aggregation")
        RTB("Ad Serving<br/>RTB")
        SE("Stock<br/>Exchange")
    end

    SNOW("Snowflake<br/>Java Impl")

    %% stage 1 into stage 2
    WC -->|"crawl<br/>corpus"| SAC
    URL -->|"consistent<br/>hashing"| WC
    URL -->|"cache tier<br/>at depth"| DC
    TW -->|"fan-out<br/>model"| NS
    NS -->|"outbound<br/>delivery"| EM
    WA -->|"WebSocket<br/>pattern"| UB
    WA -->|"live<br/>push"| NFR

    %% media and storage
    OBJ -->|"chunked upload<br/>+ multipart"| YT
    OBJ -->|"blob +<br/>multipart"| GD
    NF -->|"transcode ladder<br/>and CDN delivery"| YT
    NF -->|"CDN<br/>delivery"| LIVE
    YT -->|"transcode<br/>ladder"| LIVE

    %% location
    UB -->|"geo-<br/>indexing"| GM
    UB -->|"location<br/>ingest"| NFR
    PROX -->|"geo + attribute<br/>search"| TIN
    UB -.->|"match vs<br/>search"| PROX
    PROX -.->|"geo-index<br/>theory"| GM

    %% money and contention
    PAY -->|"idempotency<br/>key"| DW
    PAY -->|"saga<br/>pattern"| HR
    HR -->|"inventory hold<br/>under contention"| FLASH
    PROX -.->|"split-TTL<br/>echo"| HR
    WC -.->|"rate-limit<br/>echo"| NS

    %% into stage 3
    URL -->|"ID generation<br/>in depth"| DID
    TW -->|"Snowflake<br/>origin"| DID
    DID -->|"impl deep<br/>dive"| SNOW
    OBJ -.->|"hotspot<br/>problem"| DID
    LB -.->|"exact vs<br/>approximate"| TOPK
    LB -.->|"tiering<br/>parallel"| MM
    JOBS -->|"queue, lease,<br/>retry"| OJ
    TW -->|"feed<br/>fan-out"| IG
    OBJ -->|"byte<br/>plane"| IG
    YT -->|"rendition<br/>pipeline"| IG
    DC -->|"metadata<br/>cache tier"| IG
    WA -->|"signalling over<br/>WebSocket"| VC
    LIVE -.->|"broadcast vs<br/>many-to-many"| VC
    WA -->|"WebSocket<br/>sessions"| GDOC
    PAY -->|"event-<br/>sourcing"| GDOC
    GD -.->|"file vs<br/>op-level"| GDOC
    GD -->|"cursor and<br/>conflicted copy"| NOTES
    GDOC -.->|"contrast:<br/>no live session"| NOTES
    FLASH -->|"hot-key<br/>contention"| AUC
    HR -->|"hold-with-<br/>TTL"| AUC
    TIN -.->|"exactly-once<br/>transition"| AUC
    HR -->|"hold-with-<br/>TTL"| LDS
    FLASH -->|"atomic<br/>decrement"| LDS
    UB -->|"courier<br/>dispatch"| LDS

    %% into stage 4
    URL -->|"KV store<br/>internals"| KV
    DC -.->|"may forget<br/>vs durable"| KV
    PAY -.->|"ledger vs<br/>quorum"| KV
    NS -.->|"queue user vs<br/>queue builder"| MQ
    KV -.->|"quorum vs<br/>ISR"| MQ
    MQ -->|"ingestion<br/>layer"| ADCLK
    TOPK -->|"mergeable<br/>sketches"| ADCLK
    MM -.->|"sibling<br/>pipeline"| ADCLK
    LB -.->|"live vs<br/>windowed"| ADCLK
    UB -.->|"location<br/>echo"| ADCLK
    MQ -->|"ordered<br/>log"| SE
    DID -.->|"monotonic<br/>ID echo"| SE
    AUC -.->|"timed close vs<br/>continuous"| SE
    ADCLK -->|"event log<br/>and dedup"| RTB
    AUC -.->|"seconds vs<br/>100 ms"| RTB
    HR -->|"hold and<br/>release"| RTB

    class URL,LB,NS,TW,WA,WC s1
    class SAC,DC,NF,YT,GD,LIVE,EM,UB,PROX,NFR,TIN,GM,PAY,DW,HR,FLASH,JOBS s2
    class DID,TOPK,MM,OJ,IG,VC,GDOC,NOTES,AUC,LDS s3
    class KV,ADCLK,RTB s4
    class SE s2
    class MQ s3
    class SNOW ext
```

Solid arrows point from the case study that first teaches a pattern to a later one that reuses it. Dotted arrows mark a contrast, or the same idea reached on its own, rather than direct reuse. Every arrow points forward through the stages, so you can read the map left to right in the order of the Full Learning Path. Payment System and Hotel Reservation are the busiest sources in Stage 2: idempotency, sagas and hold-with-TTL reach Digital Wallet, Flash-Sale Ticketing, Online Auction, Local Delivery, Google Docs and Ad Serving. Instagram Photo Sharing is the busiest sink. It reuses the Twitter fan-out, the Object Storage byte plane, the YouTube rendition pipeline and the Distributed Cache tier. Stage 4 takes in the most: Key-Value Store, Message Queue, Ad Click Aggregation, Ad Serving and Stock Exchange each combine patterns from two or more earlier stages.

---

## Interview Prep Shortcuts

| "Design X" Interview Question | Best Case Study |
|-------------------------------|----------------|
| Design a URL shortener / TinyURL | [design_url_shortener](design_url_shortener.md) |
| Design a pastebin | [design_url_shortener](design_url_shortener.md) — same read-heavy KV pattern |
| Design Twitter / social feed | [design_twitter](design_twitter.md) |
| Design Instagram feed | [design_twitter](design_twitter.md) — fan-out patterns identical; for uploads and media delivery see [design_instagram_photo_sharing](design_instagram_photo_sharing.md) |
| Design WhatsApp / messaging system | [design_whatsapp](design_whatsapp.md) |
| Design Slack | [design_whatsapp](design_whatsapp.md) + channel fan-out from [design_twitter](design_twitter.md) |
| Design Signal / Telegram / a secure messaging app | [design_whatsapp](design_whatsapp.md) — §4 (E2E encryption) and §6 (Comparable Systems table) cover the protocol differences directly |
| Design Uber / Lyft | [design_uber](design_uber.md) |
| Design DoorDash dispatch | [design_uber](design_uber.md) — geo-matching core is the same |
| Design Netflix / YouTube | [design_netflix](design_netflix.md) |
| Design a notification / alerting system | [design_notification_system](design_notification_system.md) |
| Design Stripe / a payment system (merchant charges) | [design_payment_system](design_payment_system.md) |
| Design Venmo / PayPal / a P2P digital wallet | [design_digital_wallet](design_digital_wallet.md) — double-entry ledger + optimistic-locking transfers; see also [design_payment_system](design_payment_system.md) for the merchant/PSP side |
| Design Google Docs / a collaborative editor (Figma, Notion) | [design_google_docs](design_google_docs.md) |
| Design Evernote / Apple Notes / an offline-first app with sync | [design_offline_first_notes_sync](design_offline_first_notes_sync.md) |
| Design a web crawler / search engine indexing pipeline | [design_web_crawler](design_web_crawler.md) |
| Design typeahead / search autocomplete | [design_search_autocomplete](design_search_autocomplete.md) |
| Design Google Maps / a navigation app | [design_google_maps](design_google_maps.md) |
| Design Yelp / nearby places search | [design_proximity_service](design_proximity_service.md) — geo + attribute search; see also [design_google_maps](design_google_maps.md) §4.4 for geo-index theory |
| Design a distributed cache / key-value store (Redis, DynamoDB, Memcached) | [design_key_value_store](design_key_value_store.md) for the durable, quorum-replicated store; [design_distributed_cache](design_distributed_cache.md) when the store may forget (Memcached, Redis Cluster as a cache) |
| Design a unique ID generator (Snowflake, distributed counter, ticket server) | [design_distributed_unique_id](design_distributed_unique_id.md) |
| Design a distributed message queue / Kafka / pub-sub system | [design_distributed_message_queue](design_distributed_message_queue.md) |
| Design S3 / a cloud object-storage service (blob layer) | [design_object_storage_s3](design_object_storage_s3.md) |
| Design Dropbox / Google Drive / a file-sync and storage service | [design_google_drive](design_google_drive.md) — content-addressed chunking, dedup, and file-level sync on top of [design_object_storage_s3](design_object_storage_s3.md)'s blob layer |
| Design an ad-click aggregation system / real-time analytics dashboard | [design_ad_click_aggregation](design_ad_click_aggregation.md) |
| Design an ad server / real-time bidding / budget pacing / frequency capping | [design_ad_serving_rtb](design_ad_serving_rtb.md) |
| Design a leaderboard / real-time ranking system (gaming) | [design_leaderboard](design_leaderboard.md) |
| Design a stock exchange / trading platform / order matching engine | [design_stock_exchange](design_stock_exchange.md) — price-time priority matching, single-writer-per-symbol determinism |
| Design Booking.com / Expedia / a hotel (or flight/event-ticket) reservation system | [design_hotel_reservation](design_hotel_reservation.md) — hold-with-TTL inventory model prevents overbooking |
| Design Datadog / Prometheus / a metrics monitoring and alerting system | [design_metrics_monitoring](design_metrics_monitoring.md) — cardinality control, downsampling tiers, alert state machine |
| Design ChatGPT / an LLM chat product | [llm/design_chatgpt](../../llm/case_studies/design_chatgpt.md) — streaming delivery, context-window budgeting, cost per conversation |
| Design a RAG-backed Q&A system / "chat with your docs" | [llm/design_rag_pipeline](../../llm/case_studies/design_rag_pipeline.md) — chunking, hybrid retrieval, reranking, grounding and citation; storage layer in [database/vector_databases](../../database/vector_databases/vector_databases.md) |
| Design an LLM inference platform / a GPU serving fleet | [llm/design_gpu_inference_platform](../../llm/case_studies/design_gpu_inference_platform.md) — continuous batching, KV-cache as the capacity limit, admission control |
| Design an AI API gateway / an LLM proxy | [llm/design_llm_gateway](../../llm/case_studies/design_llm_gateway.md) — provider routing and fallback, token-based quotas, semantic caching, cost attribution |
| Design a video upload / transcoding pipeline | [Design a YouTube Upload Pipeline](design_youtube_upload_pipeline.md) |
| Design a distributed cron / job scheduler | [Design a Distributed Job Scheduler](design_distributed_job_scheduler.md) |
| Design a flash sale / ticket booking system | [Design Flash-Sale Ticketing](design_flash_sale_ticketing.md) |
| Design Gmail / Outlook / an email service | [Design an Email Service](design_email_service.md) |
| Design Twitch / a live streaming platform | [Design a Live Streaming Platform](design_live_streaming.md) |
| Design Facebook Nearby Friends / live friend locations | [Design Nearby Friends](design_nearby_friends.md) |
| Design top-K trending items / heavy hitters | [Design a Top-K / Heavy-Hitters Service](design_top_k_heavy_hitters.md) |
| Design Memcached / a distributed cache tier (hot keys, stampedes, invalidation) | [Design a Distributed Cache](design_distributed_cache.md) |
| Design Instagram / Flickr / a photo-sharing service (upload, renditions, CDN delivery) | [Design Instagram Photo Sharing](design_instagram_photo_sharing.md) — the media pipeline; feed fan-out comes from [design_twitter](design_twitter.md) |
| Design Gopuff / Instacart / a quick-commerce or grocery delivery service | [Design a Local Delivery Service](design_local_delivery_service.md) — courier dispatch itself is in [design_uber](design_uber.md) |
| Design eBay / an online auction / a bidding system | [Design an Online Auction](design_online_auction.md) |
| Design LeetCode / an online judge / a remote code-execution service | [Design an Online Judge](design_online_judge.md) |
| Design Tinder / Bumble / a dating app with swipe matching | [Design Tinder](design_tinder.md) |
| Design Zoom / Google Meet / a video conferencing service | [Design Video Conferencing](design_video_conferencing.md) — one-to-millions broadcast is [design_live_streaming](design_live_streaming.md) |

---

## Back to HLD Section

[HLD Master Index](../README.md)
