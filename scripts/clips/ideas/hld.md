# hld: clips, stills and page faults

Source: `src/main/java/com/rutik/systemdesign/hld/`. Paths below are relative to it.
Strength: A = the page is hard to understand without the clip, B = the clip helps.
"Rests on" is copied from the page. "Same idea" names a page that can show the same clip.

## api_design/api_design.md

Clips

- **idempotency-key-retry** (A)
  - Heading: 14, Companion Case Study: Stripe's Idempotent Payment API
  - Idea: a retry with the same key gets the saved answer, so the card is charged once.
  - Rests on: "On retry with same key, return cached result without re-executing the operation."
  - Steps: 1 client sends a charge of 100 USD, the server charges the card. 2 the answer is lost on the way back. 3 the client sends again with no key: a second charge (wrong way). 4 start again with key ik_4242. 5 the server writes STARTED, then charges once. 6 a retry in that time gets 409, wait. 7 the charge ends, the answer is stored under the key. 8 the next retry gets the stored answer, card charged once.
  - Numbers: 100 USD (6, Idempotency), ik_4242 (diagram), 60 s lock, 24 h TTL, 409 (Key Design Decisions).
  - Diagram: adds to the idempotency flowchart and to the key lifecycle state diagram.
  - Same idea: `case_studies/design_payment_system.md`, `case_studies/design_digital_wallet.md`, `fintech/` idempotent money movement, `backend/` idempotency. One clip can serve all.
- **offset-page-shifts** (B)
  - Heading: 6, Pagination Strategies
  - Idea: a new row at the top moves every row down, so page 2 by offset shows a row again, and a cursor does not.
  - Rests on: "Breaks under concurrent inserts (item skipped or duplicated as page shifts)"
  - Steps: 1 a list of 6 rows, page size 2. 2 the reader gets page 1. 3 a new row arrives at the top, all rows move down one place. 4 offset 2 returns a row that the reader has seen. 5 start again: the cursor remembers the last row, not a count. 6 the new row arrives, the cursor still points to the same row, page 2 is right.
  - Numbers: the page uses limit 20 and offset 40. The small list is an example value.
  - Diagram: none on the page, new.
  - Same idea: `backend/rest_api_design`, `database/` query pages, `fan_out_and_feeds/`. One clip.
- **rest-round-trips-add-up** (B)
  - Heading: 5, GraphQL vs REST Data Fetching
  - Idea: each REST call here needs the answer of the one before it, so the waits add up, and one GraphQL query waits once.
  - Rests on: "The reason these round trips cannot overlap is that they are *dependent*: the client cannot request `/avatars/99` until the first response tells it the avatar ID is 99."
  - Steps: 1 phone asks for user 1. 2 the answer names avatar 99, 100 ms gone. 3 only now it can ask for avatar 99, 200 ms. 4 then the posts, 300 ms. 5 one GraphQL query asks for all three. 6 one answer after 100 ms. 7 the lookups still run, now inside the server.
  - Numbers: 100 ms per trip, 3 x 100 = 300 ms, 1 x 100 = 100 ms (worked example).
  - Diagram: adds to the "REST, N+1" sequence diagram.
  - Same idea: `backend/graphql`. One clip.

Stills

- 6, Pagination Strategies, after "cost ratio": two rows of cells. OFFSET 100,000 walks 100,020 rows to return 20. The keyset jumps in the index and reads 20.
- 6, Webhook Delivery: a flowchart of the receiver checks in order: raw body, HMAC equal or 400, older than 300 s or 400, event ID seen then 200, else put in the queue and 200.

Page faults

- 14, Implementation against the state diagram: the page says that after a crash "the lock expires and the next retry re-executes". The code writes `state=STARTED` into the hash `key` with a TTL of 24 hours, and the first check returns 409 while that hash says STARTED. Only the separate `:lock` key ends after 60 s. So a crashed request answers 409 for 24 hours. Fix: give the STARTED hash the 60 s TTL and set 24 h only with the final state. Checked by reading the code on the page.

## availability_engineering/availability_engineering.md

Clips

- **zone-loss-spare-capacity** (A)
  - Heading: 5.3 Capacity that survives the loss of a zone, and 5.4
  - Idea: spare capacity that already runs carries the load of a lost zone, and servers that you must first start do not come in time.
  - Rests on: "Three zones that each hold half of peak demand can lose one zone with no action."
  - Steps: 1 three zones, demand 90, each carries 30 of 30. 2 zone A fails, its 30 goes to B and C: 45 of 30, overload. 3 they ask the cloud for new servers, everybody asks, the answer is late. 4 start again with room for 45 in each zone. 5 zone A fails, B and C carry 45 of 45. 6 nobody was asked, the spare comes back later.
  - Numbers: 90, 30/30, 45/30, 30/45, 45/45, 135 bought (5.3 table).
  - Diagram: joins the ASCII capacity table and the reactive/stable sequence diagram. Keep both.
  - Same idea: `multi_region_and_data_residency/`, `devops/` disaster recovery. One clip.
- **config-cache-outage** (A)
  - Heading: 6.4 BROKEN -> FIX: a control plane in the request path
  - Idea: a cache with a time limit only delays an outage of its source, and the last good copy removes it.
  - Rests on: "A plain TTL turns an outage of the source into your outage, one minute later."
  - Steps: 1 the service reads its limits from a config server, keeps them 60 s. 2 at second 100 the config server goes down, requests still work. 3 at second 120 the copy is too old, the service asks, no answer, requests fail. 4 they fail until second 500: 36.7% served. 5 start again: a loop in the background refreshes a local copy. 6 the refresh fails at 100, the old copy stays, all requests work. 7 at 500 the refresh works again, 100% served.
  - Numbers: 600 s run, down 100 to 500, TTL 60, `broken 36.7%, fixed 100.0%`. Second 120 is math: fetch at 60 + 60.
  - Diagram: none, new.
  - Same idea: `caching/` stale-while-revalidate is close, but the point here is the outage.
- **shared-cause-stops-all-copies** (B)
  - Heading: 5.2 Replicas stop helping when a cause is shared
  - Idea: copies protect against a fault that hits one of them, and not against a file that all of them read.
  - Rests on: "Shared causes set the limit."
  - Steps: 1 three copies serve users. 2 one machine dies, two still serve. 3 it comes back. 4 a bad config record goes to all three at once. 5 all three crash, more copies do not help. 6 start again: send the record to one copy first. 7 that copy fails, the rollout stops, two still serve.
  - Numbers: 3 copies. 99.95% with 5% shared (6.2 output) as the closing text.
  - Diagram: adds to the bar chart "Minutes of downtime per year".
  - Same idea: `cell_based_architecture/`, `devops/` canary. If cells has the stronger clip, use that one.

Stills

- 6.5 The error budget as a design input: one split bar. 53 min a year: 26 to the five dependencies, 27 left. One full outage and three one-shard outages (1 + 0.2 + 0.2 + 0.2) give 17 min each: 2 detect, 5 respond, 10 fix.
- 14 Case Study: a bar chart that goes down with each change: 1,577 min now, deploys 700 to 65.5, tax 480 to 0, zones 180 to 10, database 120 to 8, region 97 stays, end 180.5 against the limit 263.

Page faults: none found. The composition numbers, the simulation table and the case study sums are right.

## caching/caching.md

Clips

- **cache-stampede-one-refill** (A)
  - Heading: 6, Cache Stampede Prevention
  - Idea: when a hot key ends, every waiting request asks the database, and a lock lets only one of them do it.
  - Rests on: "A mutex turns N simultaneous misses on one key into exactly 1 backend query plus N-1 waiters"
  - Steps: 1 many readers, one hot key, the cache answers all. 2 the key ends, all requests miss at once. 3 1000 queries go to the database, it is too slow. 4 start again with a lock. 5 the key ends, one request takes the lock, the others wait. 6 one query, the key is back. 7 the 999 get the new value from the cache.
  - Numbers: 1000 requests, 1000 queries against 1, 999 wait, lock of 5 s (worked example).
  - Diagram: adds to the "Cache Stampede" flowchart, which shows only the fault.
  - Same idea: `case_studies/design_distributed_cache.md`, `resilience_patterns/`, `backend/caching_strategies_deep_dive`, `database/database_caching_patterns`. One clip for all.
- **stale-set-lease** (A)
  - Heading: 6, Keeping Cache Nodes Coherent, item 3 (also pitfall 3 and the Q&A on invalidating after a write)
  - Idea: a slow reader can put an old value back after the delete, and a token stops it.
  - Rests on: "a reader that missed *before* the write can land its stale value in the cache *after* the delete"
  - Steps: 1 reader B misses and reads the old value from the database, its answer is slow. 2 writer A changes the row. 3 A deletes the key. 4 B now writes the old value into the cache, and it stays. 5 start again: the miss gives B a token. 6 A writes and deletes, the delete ends the token. 7 B comes with the old token, the cache refuses it. 8 the next reader gets the new value.
  - Numbers: none needed. Example values old 1, new 2.
  - Diagram: none on the page, new.
  - Same idea: `case_studies/design_distributed_cache.md`, `backend/caching_strategies_deep_dive`, `database/database_caching_patterns`. One clip.
- **write-back-loses-writes** (B)
  - Heading: 5, Write-Through Flow and Write-Back Flow
  - Idea: write-back answers before the database has the data, so a crash loses what was not yet copied.
  - Rests on: "The application gets an immediate ack from cache; the database write happens later in an asynchronous batch, so throughput is high but a cache crash before flush loses data."
  - Steps: 1 write-through: the write goes to the cache, then the database, then "ok". 2 slow, but both have it. 3 write-back: the cache says "ok" at once. 4 three writes wait in the cache. 5 one batch goes to the database. 6 two more writes, the cache crashes before the next batch. 7 the database never gets them, the app was told "ok".
  - Numbers: small counts are example values.
  - Diagram: joins the two sequence diagrams. Keep both.
  - Same idea: `backend/caching_strategies_deep_dive`, `database/` write-ahead log pages. One clip.
- **early-refresh-by-chance** (B)
  - Heading: 14, Implementation, "What the formula is telling you"
  - Idea: each read rolls a number, and near the end of the key one early reader refreshes it, so nobody sees a miss.
  - Rests on: "the closer the entry is to expiring, the more likely that roll says refresh me now"
  - Steps: 1 a key has 25 s left. 2 reader 1 rolls 0.90, limit 3.16 s: use the copy. 3 reader 2 rolls 0.50, limit 20.79 s: use the copy. 4 reader 3 rolls 0.10, limit 69.08 s: refresh in the background. 5 the reader still gets the old copy at once. 6 the new value lands, the time starts again. 7 the key never ran out, no crowd at the database.
  - Numbers: delta 30, the four rolls and limits, 25 s left (worked example).
  - Diagram: none, new.
  - Same idea: `case_studies/design_distributed_cache.md`, `backend/caching_strategies_deep_dive`.

Uses a clip of another page

- Cache-aside read, miss, fill and hit: **cache-aside-first-read** if `backend/caching_strategies_deep_dive` or `database/database_caching_patterns` makes it. The flowchart here is enough without it.
- LRU order ("On access, move node to head. On eviction, remove tail."): the owner is `lld/` LRU cache or `cs_fundamentals/`.
- Hybrid fan-out for celebrities: **celebrity-fan-out** (`fan_out_and_feeds/`).
- Bloom filter against keys that never existed: the owner is `cs_fundamentals/` or `database/`.

Stills

- 6, Cache Avalanche: two time lines. All keys with a 24 h limit end at one instant and make one tall peak. With 24 h plus or minus 1 h the ends spread over 2 hours and the peak is low.

Page faults

- 10, pitfall 3, and the Q&A "Why can invalidating the cache right after a DB write still leave stale data behind?": both say that thread A writes the database first and B then starts its fetch. A fetch that starts after the write reads the new value, so that order gives no stale entry (only a lagging replica would). Section 6 has the right order: "a reader that missed *before* the write". Fix the two places to: B misses and reads the old value, A writes, A deletes, B stores the old value. Source: "Scaling Memcache at Facebook", NSDI 2013, section 3.2.1 (stale sets).
- 14, Tradeoffs table: the hybrid row says write amplification "O(min(F, 10k))". Decisions 1 and 2 still push for authors with 10k to 1M followers, so the limit is 1M. Checked against the page and its own code (`CELEBRITY_THRESHOLD`).
- 6 and 14, timeline memory: "~12KB" for 800 IDs with "skiplist nodes, hash entry, pointers". That is 15 bytes for each entry, and one skiplist node alone has a score and four pointer-size fields (40 bytes). Redis keeps the compact form only up to 128 entries (`zset-max-listpack-entries`), so 800 entries use the skiplist form and take many times more, unless that limit is raised above 800. Fix: say that the limit must be raised, or size the entry at about 100 bytes. Source: Redis docs, "Memory optimization", default values (read 2026-12-22). `case_studies/design_twitter.md` may use the same figure.

## cap_theorem/cap_theorem.md

Clips

- **partition-old-answer-or-none** (A)
  - Heading: 6, Why Partitions Force a Choice
  - Idea: when the link between two nodes breaks, the cut-off node can give an old answer or no answer, nothing else.
  - Rests on: "There is no third option"
  - Steps: 1 two nodes hold X = 0. 2 the link between them breaks. 3 a client writes X = 1 to node A, the copy to B is lost. 4 another client reads X from B. B cannot know that X changed. 5 choice AP: B says 0, up but old. 6 go back, choice CP: B says "error", right but down. 7 the link comes back, B gets X = 1, both answers are right again.
  - Numbers: X = 0 and X = 1 (page).
  - Diagram: adds to the two sequence diagrams (ZooKeeper, Cassandra), each of which shows one side.
  - Same idea: `cs_fundamentals/distributed_systems_theory`, `database/consistency_models_and_consensus`, `case_studies/design_key_value_store.md`. One clip.

Uses a clip of another page

- R + W > N overlap: **quorum-read-meets-write** (`case_studies/design_key_value_store.md`).
- Split 2 to 1, only the majority side works: **old-leader-without-majority** (`consensus_algorithms/`).
- Hinted handoff: **hinted-handoff** (`failure_detection_and_membership/`).
- Last write wins with a wrong clock: **last-write-wins-clock** (`time_clocks_and_ordering/`).
- Vector clocks: **vector-clock-conflict** (`time_clocks_and_ordering/`).
- Outbox between Spanner and DynamoDB: **outbox-one-transaction** (`distributed_transactions/`).

Stills

- 6, How a System Decides a Partition Is Happening: a time bar of the outage. 10 s to notice, 0.2 s to elect, 10.2 s in total. The page says that detection dominates, and a bar shows it at once.

Page faults

- 5, CP System During Partition: the diagram cuts A from B and also from C, and then says "served - A still holds quorum". A alone is 1 of 3 and has no quorum. Fix: cut only one link in the first case.
- 7, Amazon DynamoDB: "strongly consistent reads (read from a quorum, slower and more expensive)". DynamoDB serves a strongly consistent read from the leader replica, not from a quorum. Source: "Amazon DynamoDB: A Scalable, Predictably Performant, and Fully Managed NoSQL Database Service", USENIX ATC 2022: "Only the leader replica can serve write and strongly consistent read requests" (read as a quote in the blog of Marc Brooker).
- 14, Global Shopping Cart: the page names an OR-Set and then "remove wins" semantics. In an OR-Set a concurrent add wins over a remove. Source: arXiv 1210.3368, "An optimized conflict-free replicated set", and arXiv 1805.06358 (search results). Say "add wins", or name a remove-wins set.
- 14, the same case study: DynamoDB global tables settle a conflict on one item with last writer wins, so a cart that is one item keyed by `user_id` loses one of two concurrent adds. The union needs one item for each cart line. Source: DynamoDB developer guide, global tables, conflict resolution.
- 14, Tradeoffs table: "99.999% in-region" for Spanner only. The Spanner SLA gives 99.99% for a regional instance and 99.999% for dual-region and multi-region ones. Source: cloud.google.com/spanner/sla (read 2026-12-22).

## capacity_estimation/capacity_estimation.md

Clips

- **littles-law-shop** (A)
  - Heading: 3, principle 4, Little's Law (used in 6.4)
  - Idea: how many are inside at once is the arrival rate times the time that each one stays.
  - Rests on: "a coffee shop that serves 30 customers/hour (λ), where each customer spends an average of 10 minutes (W = 1/6 hour) in the shop from order to finish, has on average L = 30 x 1/6 = **5 customers in the shop at any instant**"
  - Steps: 1 an empty shop, one person comes in every 2 minutes. 2 after 10 minutes 5 are inside. 3 now the first one leaves as the next one comes, the count stays 5. 4 each person now stays 20 minutes: the count grows to 10. 5 the door did not get busier, the wait grew. 6 swap people for requests: 66,667 messages a second, 5 ms each, 333 at once.
  - Numbers: 30 an hour, 10 minutes, 5 (page). Every 2 minutes is math: 60 / 30. 20 minutes and 10 people is an example. 66,667 x 0.005 = 333 (6.4).
  - Diagram: none, new.
  - Same idea: `resilience_patterns/`, `backend/performance_engineering`, `database/` connection pools, `java/` thread pools. One clip for all.

Uses a clip of another page

- One write becomes 50 deliveries (5.4, 6.6): **celebrity-fan-out** (`fan_out_and_feeds/`).
- 90% of requests end at the edge (5.7): **edge-first-request** (`cdn/`).

Stills

- 5.2 Latency Ladder: a bar chart on a log scale, from 1 ns (L1) over 100 ns (memory), 16,000 ns (SSD read), 500,000 ns (same data center) to 150,000,000 ns (California to the Netherlands and back). The page says the ratio is the point, and a table of zeros hides it.
- 5.8 Where the Peak Factor Comes From: a bar chart of the 12 hourly shares (1 1 1 2 4 5 6 6 7 9 10 8 percent) with a line at 4.2% and the 20:00 bar at 2.4 times the line. Replaces the ASCII row.

Page faults

- 5.6, the quadrant chart: the labels of two quadrants are swapped. In Mermaid `quadrant-1` is top right (many requests, much data) and `quadrant-2` is top left (few requests, much data). The page puts "Bandwidth / storage bound" top right and "Both axes strained" top left. Source: Mermaid docs, quadrantChart syntax.
- 6.7: "skipping it here would understate the byte-egress figure, and therefore the bill, by 8x". Without the division by 8, 10 Tbps reads as 10 TB/s, and the right value is 1.25 TB/s. So it overstates by 8. Checked with the page's own numbers.
- 14, Pass 1 (and 8): "12.6 PB on S3 Standard ($0.023/GB-month) would be ~$290,000/month". The 12.6 PB already has the 3x copies. S3 bills the logical bytes and keeps the copies itself, so the bill is 4.2 PB x 0.023 = about $97,000. Source: Amazon S3 pricing page and S3 FAQ (redundant storage in at least three zones is part of the price).

## cdn/cdn.md

Clips

- **origin-shield-one-fetch** (A)
  - Heading: 10, pitfall 5, No Origin Shield (also the Q&A on Origin Shield)
  - Idea: each edge site misses by itself, so one middle cache in front of the origin turns many fetches into one.
  - Rests on: "On a cache flush or a new release, hundreds of PoPs fetch the same object at the same moment and the origin receives hundreds of simultaneous requests per object."
  - Steps: 1 four edge sites hold the old file. 2 a new release, all four are empty for it. 3 users ask everywhere, all four ask the origin at once, the origin is overloaded. 4 start again with a shield between them. 5 all four ask the shield. 6 the shield asks the origin once and holds the others. 7 the file goes back to all four, one origin fetch.
  - Numbers: hundreds of sites (page), four in the picture is an example.
  - Diagram: none for this pitfall, new. The case study flowchart shows the tiers without the crowd.
  - Same idea: `case_studies/design_live_streaming.md`, `case_studies/design_netflix.md`, `devops/cloud_networking_and_cdn`. One clip.
- **stale-copy-when-origin-down** (A)
  - Heading: 6, Serving Stale When the Origin Is Down
  - Idea: one rule covers a copy that is only old, another one covers a source that is broken, and you need both.
  - Rests on: "RFC 5861 defines **two** stale-serving extensions, and they cover different failures."
  - Steps: 1 the edge has a fresh copy, limit 600 s. 2 the limit passes, a user asks: `stale-while-revalidate` gives the old copy at once. 3 behind it the edge gets the new copy. 4 the origin goes down, the next refresh fails. 5 without the second rule the user gets an error 503. 6 go back, with `stale-if-error` the user gets the old copy. 7 the origin is back, the refresh works.
  - Numbers: max-age 600, both windows 86400 s (page header example), 500 to 504 (page).
  - Diagram: none, new.
  - Same idea: `backend/http_caching`. One clip.
- **cache-poisoned-by-header** (A)
  - Heading: 12, How would you handle cache poisoning attacks in a CDN? (and 14, pitfall 1)
  - Idea: a header that changes the page but is not in the cache key lets one attacker feed every later visitor.
  - Rests on: "the origin reflects a header such as `X-Forwarded-Host` into the response, but the cache key ignores it, so one poisoned response is served to everyone who requests that URL."
  - Steps: 1 the cache key is the URL only. 2 the attacker asks for a page with a header "evil.com". 3 the origin writes that name into the page. 4 the edge stores the page under the plain URL. 5 a normal user asks for the same URL and gets the bad page. 6 fix: remove the header at the edge, or add it to the key. 7 the attacker's page now has its own key, the user gets the good page.
  - Numbers: none.
  - Diagram: none, new.
  - Same idea: `backend/` web security. One clip.
- **edge-first-request** (B)
  - Heading: 6, Pull CDN
  - Idea: the first user of a region waits for the far origin, and all later users get the copy next door.
  - Rests on: "The first request in a region always misses and populates the cache; every request after that hits until TTL expiry restarts the cycle with a fresh miss."
  - Steps: 1 a user in Tokyo asks for a picture, the Tokyo edge is empty. 2 the edge asks New York, about 150 ms. 3 the edge keeps a copy. 4 the next user in Tokyo gets it in less than 10 ms. 5 a user in London: that edge is empty, it must ask too. 6 the time limit ends in Tokyo, the next user waits again.
  - Numbers: 150 ms, less than 10 ms (1 and 2).
  - Diagram: adds to the Pull CDN flowchart and the DNS sequence diagram.
  - Same idea: `capacity_estimation/` 5.7, `devops/cloud_networking_and_cdn`. One clip.

Uses a clip of another page

- Anycast, a site fails and routes move: **anycast-site-fails** (`global_traffic_management/`).
- Stampede on one hot URL: **cache-stampede-one-refill** (`caching/`).

Stills

- 1, "Walk one example": a curve of average latency against hit rate: 0% 150 ms, 80% 38 ms, 95% 17 ms, 99% 11.4 ms, with a floor at 10 ms. The page calls the floor the thing to notice. `caching/` section 3 can use the same shape (10.9, 4.96, 1.99 ms).
- 13, CDN Metrics: two split bars of the same traffic. By requests 95% from the edge. By bytes 950 GB of 1,150 GB, or 82.6%, when a miss is 4 MB and a hit is 1 MB.

Page faults

- 14, Key Design Decisions 2 against the discussion points: a Worker isolate has "~5ms cold start" in one place and "1ms cold start" in the other. Cloudflare gives about 5 ms. Source: Cloudflare blog, "Eliminating cold starts with Cloudflare Workers", 2020.
- 14, Problem Statement: 8 billion originals in 300 TB is 37.5 KB for each photo, the same as the page's average thumbnail. One of the two numbers is wrong for "originals". Checked by division.

## cell_based_architecture/cell_based_architecture.md

Clips

- **shuffle-shard-bad-tenant** (A)
  - Heading: 5.5 Shuffle-Sharding Assignment Grid, and 6.3
  - Idea: each customer gets its own pair of cells, so one customer that breaks its cells takes almost nobody with it.
  - Rests on: "tenant B  -- shares only cell 1 with A -- degrades to cell 7, keeps serving"
  - Steps: 1 plain way: 8 cells, each customer lives in one cell. 2 a bad customer breaks its cell, all others in that cell are down. 3 start again: each customer gets two of the 8 cells. 4 A has cells 1 and 4, B has 1 and 7, C has 1 and 4, D has 2 and 6. 5 A goes bad, cells 1 and 4 stop. 6 B tries cell 1, no answer, then cell 7 answers. 7 D sees nothing, only C has the same pair and is down: 1 pair of 28.
  - Numbers: 8 cells, 2 each, 28 pairs, 3.6%, the four pairs (5.5).
  - Diagram: adds to the ASCII grid. The grid stays for the three probabilities.
  - Same idea: `resilience_patterns/` 4.9. One clip.
- **move-tenant-four-steps** (A)
  - Heading: 4.5 Cell Migration
  - Idea: a customer moves with no gap, because the old copy stays the master until the new one is complete.
  - Rests on: "each phase leaves the system in a state that's safe to pause in if the next phase has to wait"
  - Steps: 1 the customer's data is in the old cell, requests go there. 2 clone: a copy goes to the new cell, new writes follow. 3 the copy is complete and checked. 4 flip: the new cell is now the master. 5 redirect: the router sends new requests to the new cell. 6 a late request comes to the old cell, it passes it on. 7 forget: nobody asks the old cell, its copy is deleted.
  - Numbers: none.
  - Diagram: adds to the state diagram 5.4, which has only names.
  - Same idea: `database_sharding/` resharding, `system_migrations/`. The router part is different, so keep this one and link it from there.
- **bad-release-stops-at-cell-one** (B)
  - Heading: 6.2 Availability as a Ratio, Not a Boolean
  - Idea: a release that goes cell by cell with a wait shows its fault while only one cell in ten has it.
  - Rests on: "the remaining nine waves never ship, because the bad build was caught during the first cell's bake time"
  - Steps: 1 one big system, the bad build goes out, 100% of users see errors. 2 start again with ten cells. 3 the build goes to cell 1 only, then a wait. 4 errors rise in cell 1, 10% of users. 5 the rollout stops, cell 1 goes back. 6 nine cells never had the build. 7 skip the wait and all ten get it.
  - Numbers: ten cells, 10%, 6 minutes (6.2).
  - Diagram: adds to 5.2, where "one wave at a time" is only a label.
  - Same idea: `devops/deployment_strategies` canary. If devops makes a canary clip, use that one.

Uses a clip of another page

- 4.4 The cells work from a saved map while the control plane is down: **config-cache-outage** (`availability_engineering/`).
- 6.4 Spare room for the loss of one cell: **zone-loss-spare-capacity** (`availability_engineering/`).
- 10 One shared config table stops all cells: **shared-cause-stops-all-copies** (`availability_engineering/`).

Stills

- 3 and 12 Q1, sharding against cells: two pictures next to each other. Left, one app tier and one deploy line in front of ten database shards. Right, ten full stacks behind a thin router. It is the most common confusion on the page and has no picture.

Page faults

- 14, Step 3: "12 shared cells for the remaining ~39,700 organizations and 3 dedicated cells". 40,000 less 3 is 39,997. Checked by subtraction.

## consensus_algorithms/consensus_algorithms.md

The pilot clip **raft-election** is on this page. It is not counted again below.

Clips

- **old-leader-without-majority** (A)
  - Heading: 6, "BROKEN: naive replication ignores term numbers" and the fix below it
  - Idea: after a network split only the side with the majority can save writes, and the old leader steps down when it sees the higher term.
  - Rests on: "a stale leader can never reach quorum in the minority partition"
  - Steps: 1 five servers, A leads in term 3. 2 the network splits: A and B on one side, C, D and E on the other. 3 a client writes to A, only B confirms: 2 of 5, not saved. 4 C hears no leader, asks D and E, and leads in term 4. 5 a write to C gets 3 of 5, saved. 6 the network heals, A hears term 4 and becomes a follower. 7 A drops its unsaved entry and copies the log of C.
  - Numbers: 5 servers, quorum 3, terms 3 and 4 (both flowcharts).
  - Diagram: joins the two flowcharts BROKEN and FIX. Keep both.
  - Same idea: `cap_theorem/` quorum split, `database/consistency_models_and_consensus`, `coordination_and_contention/`. One clip.
- **raft-write-becomes-safe** (A)
  - Heading: 5, Raft Log Replication, and 6, happy path
  - Idea: a write is safe when a majority has it in the log, and only then does the client hear "ok".
  - Rests on: "The entry is *committed* once a quorum (including the leader) has it."
  - Steps: 1 a client sends x = 5 to leader A. 2 A writes it as entry 4, not safe yet. 3 A sends it to B and C, C is slow. 4 B confirms: 2 of 3 have it. 5 A marks it as committed, x becomes 5. 6 the client gets "ok", C is not needed. 7 the next heartbeat tells B that entry 4 is safe, and C catches up.
  - Numbers: x = 5, index 4, 2 of 3 (diagram).
  - Diagram: adds to the sequence diagram.
  - Same idea: `database/replication_and_high_availability`, `case_studies/design_distributed_message_queue.md` (in-sync replicas). One clip for the majority rule.
- **paxos-keeps-old-value** (A)
  - Heading: 4.1 Paxos, "The critical rule"
  - Idea: a second proposer must take over the value that somebody has already accepted, so two values can never both win.
  - Rests on: "in Phase 2 the Proposer must propose the highest-numbered value any Acceptor reported in Phase 1 — not its own value — if any was reported"
  - Steps: 1 three acceptors, proposer P1 asks with number 5. 2 two promise, P1 sends value X. 3 two accept X, so X is chosen. P1 crashes. 4 P2 wants value Y and asks with number 6. 5 one acceptor answers "I have X from 5". 6 P2 must send X, not Y. 7 all accept X with number 6, still one value.
  - Numbers: n = 5, X, 2 of 3 (diagram). Number 6 and Y are examples.
  - Diagram: adds to the Paxos sequence diagram, which shows only the case with no earlier value.
  - Same idea: `database/consistency_models_and_consensus`, `cs_fundamentals/distributed_systems_theory`. One clip.
- **raft-log-repair** (B)
  - Heading: 6, Log repair walk-back
  - Idea: the leader steps back one entry at a time until both logs agree, then writes over the rest.
  - Rests on: "Leader decrements nextIndex to 4, retries prevLogIndex=3, prevLogTerm=2 -> match!"
  - Steps: 1 two rows of log cells, the leader has t1 t1 t2 t3 t3, the follower t1 t1 t2 t2. 2 the leader sends entry 5 and says "before it is a t3". 3 the follower has t2 there and refuses. 4 the leader goes back one place: "entry 3 is t2". 5 that is the same in both. 6 the follower drops its entry 4 and takes t3 t3. 7 both rows are equal.
  - Numbers: the two logs (page).
  - Diagram: replaces the ASCII block only if all lines are in the captions, else adds.
- **paxos-duel** (B)
  - Heading: 4.1 Paxos, Dueling proposers
  - Idea: two proposers with ever higher numbers stop each other, and one leader ends it.
  - Rests on: "two proposers can keep pre-empting each other's proposal numbers, each forcing the other to restart Phase 1, so no value is ever chosen"
  - Steps: 1 P1 asks with number 1, gets promises. 2 P2 asks with number 2, gets promises. 3 P1 sends its value with 1, refused. 4 P1 asks with 3. 5 P2 sends its value with 2, refused. 6 it can go on for ever. 7 one of them waits a random time, the other one finishes.
  - Numbers: 1, 2, 3 are examples.
  - Diagram: none, new.
- **stale-read-from-old-leader** (B)
  - Heading: 6, Linearizable reads (ReadIndex)
  - Idea: a leader that lost its post without knowing it gives old data, so it must ask a majority before it answers.
  - Rests on: "A naive \"read from the leader's local state\" can return stale data if the leader was just deposed but does not yet know it."
  - Steps: 1 A leads, x = 1. 2 A is cut off, the others elect C. 3 C saves x = 2. 4 a client asks A for x and gets 1, an old value. 5 go back: before it answers, A asks the others "am I still the leader?". 6 no majority answers, so A gives no value. 7 the client asks C and gets 2.
  - Numbers: x = 1 and 2 are examples. Cost of about 1 ms (page).
  - Diagram: none, new.
- **two-majorities-at-once** (B)
  - Heading: 6, Membership changes (joint consensus)
  - Idea: a direct change from 3 to 5 voters can give two majorities, and a middle step that needs both groups prevents it.
  - Rests on: "if old and new configurations were active at once, two disjoint majorities could elect two leaders"
  - Steps: 1 three voters 1, 2, 3. 2 two more join, but only 3, 4 and 5 know the new list. 3 servers 1 and 2 are 2 of the old 3 and elect a leader. 4 servers 3, 4, 5 are 3 of the new 5 and elect another. 5 go back: a middle list needs a majority of the old and of the new group. 6 servers 3, 4, 5 have only 1 of the old 3, refused. 7 the middle list is saved, then the new list takes over.
  - Numbers: 3 to 5 (page). The split 1, 2 and 3, 4, 5 is math from the two majorities.
  - Diagram: adds to the flowchart.

Not made: the commit rule of Raft figure 8. The page states the rule but not the steps, and the clip rule needs the facts of every step.

Uses a clip of another page

- Lock holder pauses, fencing token: **lock-pause-fencing-token** (`coordination_and_contention/`).
- Election timeout too short after a pause: **timeout-too-short** (`failure_detection_and_membership/`).

Stills

- 3, Quorum: five servers in a row with two groups of 3 drawn over them. They always share one server. The page calls the overlap "the whole point" and has no picture of it.
- 4.3 PBFT: four servers for f = 1 (one liar, one that cannot be reached, two honest), next to three servers for a crash only. Below it the three phases as a sequence diagram (pre-prepare from the leader, prepare all to all, commit all to all).

Page faults

- 12, 13 and 14, slow disk: the page gives three limits for "elections start": a write of more than 5 ms (13), of about 10 ms (14, discussion points) and of more than 100 ms (12 and 14). Its own settings are a heartbeat of 100 ms and an election timeout of 1000 ms, so 5 or 10 ms cannot stop a heartbeat. In the etcd docs 10 ms is the p99 limit for a healthy disk, not the point where elections start. Source: etcd v3.5 FAQ, `wal_fsync_duration_seconds` (read 2026-12-22).

## consistent_hashing/consistent_hashing.md

The pilot clip **ring-one-server-leaves** is on this page (3 and 4, hash mod 4 to mod 3, then the ring). It is not counted again below.

Clips

- **many-points-share-the-load** (A)
  - Heading: 6, Virtual Nodes, and Migration with vnodes
  - Idea: with one point for each server, a lost server gives all its keys to one neighbour. With many small arcs all servers take a part.
  - Rests on: "each physical node owns many small, spread-out arcs rather than one large arc"
  - Steps: 1 three servers with one point each, the arcs are 60%, 25% and 15%. 2 the big one stops, one neighbour gets its whole arc. 3 start again: each server gets three points, A, B, C in turn. 4 the arcs are small and each server has about a third. 5 server A stops. 6 its three arcs go to the next points, and these belong to different servers. 7 a new server joins and takes a small arc from each one at the same time.
  - Numbers: 60%, 25%, 15%, three points each, about 1/3 (6).
  - Diagram: adds to the ASCII list of nine points. Note: with the strict order A, B, C on the page, the arcs of A all go to B. The clip must use a mixed order (A B C, A C B, ...) to show the spread, so write "example order" in the script.
  - Same idea: `database/sharding_and_partitioning`, `case_studies/design_distributed_cache.md`. One clip.
- **full-server-passes-key-on** (B)
  - Heading: 10, Consistent hashing with bounded loads
  - Idea: each server has a limit just above the average, and a key that lands on a full server walks on to the next one.
  - Rests on: "if the node you land on is already at its ceiling, keep walking to the next node that is not"
  - Steps: 1 a ring with four servers, 8 keys, average 2. 2 one server gets five of them, plain ring. 3 start again with a limit of 1.5 times the average: 3 for each server. 4 keys arrive and fill the server to 3. 5 the next key finds it full and walks clockwise. 6 the next server has room and takes it. 7 one very popular key still sits on one server.
  - Numbers: 1.5 (page). 4 servers and 8 keys are examples.
  - Diagram: none, new.
  - Same idea: `load_balancing/`.

Stills

- 8, Rendezvous hashing: one key, four servers, a score for each server, the highest wins. Below it the same row with the winner gone: the second score wins, no other key moves. The page has only code.
- 6, chart "Load Std Dev": keep it, but draw it again when the fault below is fixed.

Page faults

- 6 against 14: the chart and the table give a spread of 45% for one point and 3% for 256 points. Case Study 2 gives "~100% of mean" for one and "~6%" for 256. The second pair is right for random points: the spread is about 1/sqrt(V), so 100%, 32%, 10% and 6% for 1, 10, 100 and 256. Checked by calculation.
- 14, Case Study 1: "Database comfortably handles this with headroom" for 55,000 misses/sec, but the limit is 50,000. The last paragraph of the same study says that it is above the limit. Delete the first claim.
- 14, Case Study 1, hit rate: a fall "from 95% to ~89%" leaves out the 5% that already miss. With 11% of the keys moved, the hit rate is 0.95 x 8/9 = 84%, about 78,000 database reads/sec. Checked by calculation.
- 14, Case Study 2: 80,000 events/sec is 6.9 billion events a day, and "growing 20 GB/day" then gives 3 bytes for each event. The page's own 50 KB for each user and day and 50M users give about 2.5 TB a day. Checked by calculation.
- 12 and 14, "one node ended up owning 31%" with 8 points on each of 20 nodes: the fair share is 5%, so this is six times the share. In a simulation of 3,000 random rings the largest node had about 9%, at most 15%. Use a smaller cluster or a smaller number.
- 13 against the last Q&A of 14: "The reason is speed, not distribution quality" and "Speed and distribution quality" for Murmur3. Keep the first.

## coordination_and_contention/coordination_and_contention.md

Clips

- **lock-pause-fencing-token** (A)
  - Heading: 5.1 The GC-Pause Split-Brain, and 6.1
  - Idea: a client that sleeps past the end of its lock still writes, and only a number that the storage checks can stop it.
  - Rests on: "the storage layer is the only participant that sees both writes and can compare their tokens"
  - Steps: 1 A gets the lock for 10 s. 2 A stops for 14 s. 3 the lock ends at 10 s, B gets it and writes. 4 A wakes up and writes too, the data of B is lost. 5 go back: each lock comes with a number, A has 101, B has 102. 6 B writes with 102, the storage keeps 102. 7 A writes with 101, that is lower, refused. 8 the data of B is safe.
  - Numbers: 10 s, 14 s, 101, 102 (diagram).
  - Diagram: adds to the sequence diagram, which has the wrong way only as a note.
  - Same idea: `consensus_algorithms/`, `case_studies/design_distributed_job_scheduler.md`, `database/`, `book/` DDIA chapter on faults. One clip, owned here.
- **last-item-sold-twice** (A)
  - Heading: 6.2 Optimistic Concurrency, 10 "Lock in the app, race in the database", and 12
  - Idea: two buyers read "1 left" at the same time and both buy, until the check and the write are one step.
  - Rests on: "check and act are the same statement, so there's no window where both requests can observe `quantity = 1` simultaneously"
  - Steps: 1 one item left, two buyers. 2 both read 1. 3 both write 0, both have an order, one item. 4 go back: one statement, "take 1 if at least 1 is left". 5 the database puts the two in a row. 6 the first finds 1 and leaves 0. 7 the second finds 0, nothing changes, "sold out".
  - Numbers: quantity 1 and 0 (12, Q3).
  - Diagram: none, new.
  - Same idea: `case_studies/design_hotel_reservation.md`, `case_studies/design_flash_sale_ticketing.md`, `database/transactions` (lost update), `spring/`. One clip for all.
- **seat-hold-runs-out** (B)
  - Heading: 4.4 Hold-with-TTL, and 14, parts 2 to 4
  - Idea: a chosen seat is only kept for 8 minutes. After that it goes back, and a payment that comes too late is refused.
  - Rests on: "their payment step took 8 minutes and 4 seconds"
  - Steps: 1 a seat is free. 2 A picks it, status "held", number 1, a clock of 8:00 runs. 3 A does not pay. 4 the clock ends, the sweep sets the seat free. 5 B picks it, number 2. 6 at 8:04 the payment of A arrives with number 1, refused, the money goes back. 7 B pays with number 2, sold.
  - Numbers: 8 minutes, 8:04 (14). Numbers 1 and 2 follow from `fencing_token + 1`.
  - Diagram: adds to the flowchart in 14.
  - Same idea: `case_studies/design_flash_sale_ticketing.md`, `design_hotel_reservation.md`, `design_local_delivery_service.md`. One clip.
- **workers-skip-locked-rows** (B)
  - Heading: 6.4 Postgres Advisory Locks and SKIP LOCKED
  - Idea: workers that skip rows in use each get another job. Without that they all wait for the first row.
  - Rests on: "silently skipping any row another transaction currently holds"
  - Steps: 1 a job table with four waiting rows, three workers. 2 plain way: worker 1 locks row 1. 3 workers 2 and 3 want row 1 also and wait. 4 go back: with skip, worker 2 passes row 1 and takes row 2. 5 worker 3 passes rows 1 and 2 and takes row 3. 6 all three work at the same time. 7 worker 1 is done and takes row 4.
  - Numbers: 4 rows and 3 workers are examples.
  - Diagram: none, new.
  - Same idea: `database/` job queue in PostgreSQL, `case_studies/design_distributed_job_scheduler.md`. One clip.

Uses a clip of another page

- 4.6 Single-flight: **cache-stampede-one-refill** (`caching/`).
- 4.7 Queue as lock: **same-key-same-partition** (`message_queues/`).
- 10 Retry storms: **retry-storm-with-jitter** (`resilience_patterns/`).

Stills

- 8, attempts for each success, 1/(1-p): a line chart with 1%, 10%, 30%, 60%, 90% on the x axis and 1.01, 1.11, 1.43, 2.5, 10 on the y axis, and a flat line for the lock. The numbers are in the table and in 14.
- 6.4: two pictures next to each other. An advisory lock is a number in memory with no row, a row lock sits on a row. The page says that the two are "easy to conflate".

Page faults

- 10 "Compensating actions that aren't commutative", and the Q&A about a refund that runs twice: the fault described is not about order. Adding $10 twice is commutative (the order does not matter), but it is not idempotent (twice is not the same as once). Change the word to "idempotent" in the heading, the text and the Short line. Checked against the definitions of the two words.
- 7, job schedulers: "GoodJob, Solid Queue, River, and Oban (all Postgres-backed job queues)". Solid Queue also runs on MySQL, MariaDB and SQLite, and it limits concurrency with semaphores, not with advisory locks. Source: the README of rails/solid_queue (read 2026-12-22).
- 5.2 against 8: the diagram sends more than 20% to a lock and says that 8 "works the numbers behind" 5% and 20%. The table in 8 has optimistic still ahead at 10% and the change at about 30%, and the text says 20 to 30%. Use one band.

## cost_aware_architecture/cost_aware_architecture.md

Clips

- **cache-gone-small-database** (B)
  - Heading: 6.3 Cache, replica or shard, and 10, pitfall 4
  - Idea: a cache makes it look as if the database can be small, and the day the cache fails shows the real load.
  - Rests on: "A cache failover then sent 40,000 QPS to a database sized for 11,200, and the site was down for 35 minutes."
  - Steps: 1 40,000 reads/sec, one database and three copies. 2 a cache comes in and answers 90%, only 4,000 reach the database. 3 the three copies look idle and are removed, $2,439 saved a month. 4 the cache fails. 5 all 40,000 go to one database that can do 11,200, it stops. 6 go back: keep the copies, or let only one request for each key through and drop the rest. 7 the cache fails again, the site is slow but up.
  - Numbers: 40,000, 90%, 11,200, $2,439, 35 minutes (6.3 and 10). 4,000 is math.
  - Diagram: adds to 5.3, where the last question ("Must the database survive cache loss?") is only a box.
  - Same idea: `caching/`, `scaling_reads_and_writes/`, `case_studies/design_distributed_cache.md`. One clip.

Uses a clip of another page

- 6.6 Crash after the PUT and before the commit: **crash-before-offset-saved** (`message_queues/`). The page's own numbers (batch of 5,000, crash at 5,000) fit as a second example in the text.

Stills

- 6.2, CDN against direct: a line chart, object size 12, 40, 100, 500 KB on the x axis, dollars on the y axis (2,731, 8,158, 16,940, 69,500 and 5,201, 9,985, 17,190, 49,648). The two lines cross at about 110 KB. The page has the table only.

Page faults: none found. I calculated the bill, the storage payback, the cache break-even and the case study again and all agree.

## data_platform_architecture/data_platform_architecture.md

Clips

- **deleted-row-comes-back** (A)
  - Heading: 6.3 Applying CDC to a Lakehouse Table
  - Idea: changes can arrive twice or late, so each row keeps the log position of its last change and older changes are refused.
  - Rests on: "never let an older change overwrite a newer one"
  - Steps: 1 the source log has three changes for one order: 10 created, 11 paid, 12 deleted. 2 they arrive as 10, 12, 11. 3 without a check the last to arrive wins, and the deleted order shows "paid". 4 go back: the row keeps the number of its last change. 5 change 10 makes the row. 6 change 12 deletes it, but a mark with number 12 stays. 7 change 11 is older than 12, refused. 8 the table is equal to the source.
  - Numbers: 10, 11, 12 are examples.
  - Diagram: none, new.
  - Same idea: `technologies/debezium_change_data_capture`, `search_systems/` (index versions), `sync_and_conflict_resolution/` (tombstones). One clip. See the page fault below: the SQL on the page does not keep the mark.
- **retry-counts-day-twice** (B)
  - Heading: 6.2 The Flagship Broken to Fixed Pair
  - Idea: a daily job that adds its result doubles the day on a retry. A job that replaces the day does not.
  - Rests on: "the retry inserts the same rows again and revenue doubles for that day"
  - Steps: 1 at 02:00 the job writes the 24th: 100. 2 it stops before it can say "done". 3 the retry adds 100 again: 200. 4 on the 25th a late order of 10 for the 24th comes and is never counted. 5 go back: the job replaces the last three days each time. 6 a retry writes 100 over 100. 7 the next night the 24th becomes 110.
  - Numbers: 02:00, the 24th, three days (6.2). 100 and 10 are examples.
  - Diagram: none, new.
  - Same idea: `technologies/apache_airflow`, `mlops/`, `design_ad_click_aggregation.md`. One clip.
- **replay-until-caught-up** (B)
  - Heading: 5.2 Lambda vs Kappa, and 6.7
  - Idea: a new version of the job reads all history from the start, catches up with the old one, and then the readers switch.
  - Rests on: "Let v2 catch up: replay rate must exceed live rate."
  - Steps: 1 a long log grows, job v1 reads at its end and fills table v1, readers use it. 2 v2 starts at the first entry and fills table v2. 3 v2 runs at 4 times the live speed while the log still grows. 4 after 10 days 30 days of history are done. 5 both are at the end, the results are compared. 6 the readers switch to table v2. 7 v1 stays for a way back, then goes.
  - Numbers: 4 times, 30 days, 10 days (6.7).
  - Diagram: adds to the Kappa half of 5.2.
  - Same idea: `event_sourcing_cqrs/` (rebuild a read model), `stream_processing/`. One clip.

Uses a clip of another page

- 10 Dual writes: **outbox-one-transaction** (`distributed_transactions/`).
- 6.4 Late data: **watermark-closes-window** (`stream_processing/`).

Stills

- 4.5: warehouse, lake and lakehouse as three stacks next to each other (query engine, table layer, files), with the layer that is missing or belongs to the vendor marked. The page has a table with four rows only.
- 6.5: 2 million files of 4 MB against 16,000 files of 512 MB for the same 8 TB, as two blocks with the number of file opens for one query.

Page faults

- 6.3, 12 (Q6) and 14, part 3: "replaying an old batch changes nothing" and "FIX: source log position decides, deletes are applied". The `MERGE` removes the row on a delete, so the stored position is gone too. An older create or update that comes later finds no row, takes the `WHEN NOT MATCHED ... INSERT` branch and brings the deleted row back. Fix: keep a deleted mark with its `source_lsn` (a soft delete), or keep the deleted keys for the replay window. Checked by running the three changes 10, 12, 11 through the SQL by hand.

## database_design/database_design.md

Clips

- **one-query-per-row** (B)
  - Heading: 10, pitfall 2 and "N+1"
  - Idea: a list page that asks once for each row pays the trip 100 times, and one query for all rows pays it once.
  - Rests on: "a page that renders 100 rows spends 100 round trips doing what one round trip could have done"
  - Steps: 1 app and database, a clock at 0. 2 one query gets the list of 100 rows, 2 ms. 3 now one trip for each row, one after the other. 4 after ten trips 22 ms, after 100 trips 202 ms. 5 start again: the same first query, 2 ms. 6 one query with all 100 ids. 7 the page is ready at 4 ms.
  - Numbers: 100, 2 ms, 202 ms, 4 ms (10).
  - Diagram: none, new.
  - Same idea: `spring/` (JPA), `backend/query_optimization`, `react/`. One clip. It is near to **rest-round-trips-add-up** in `api_design/`, so make only one of the two if the time is short.

Uses a clip of another page

- 5 and 6, read from a copy after a write: **own-write-missing-on-replica** (`scaling_reads_and_writes/`).
- 5 and 6, quorum: **quorum-read-meets-write** (`case_studies/design_key_value_store.md`).
- 6 B-tree: **btree-split** (`database/`, already made).
- 14, pitfall 2, one owner with 12% of the rows: **one-key-fills-one-shard** (`database_sharding/`).
- 14, pitfall 3, table change with a second copy: **online-table-copy-swap** (`system_migrations/`).
- WAL, LSM memtable and flush: the `database/` section owns these. If it makes clips for them, link them from 5 and 12.

Stills

- 6, Composite Index: a sorted list of pairs (col_a, col_b), with the rows for one col_a next to each other and the rows for one col_b spread over the list. The rule is only in words.
- 6, B-Tree: a wide, flat pyramid with 1, 512 and 262,144 nodes and 134 million rows below, three reads for one lookup.
- 4, Normal forms: one orders table with the customer's city on every row, then two tables. One change of the city is three changed cells against one. The page gives only definitions.

Page faults

- 5, ACID Transaction Flow: the order is "WAL persisted to disk, then data pages updated in buffer pool". The pages in memory change first, together with the log record. The log goes to disk before the commit answer, and the pages go to disk later. Fix the third box to "data pages written to disk later". Source: PostgreSQL documentation, chapter "Reliability and the Write-Ahead Log".
- 6, Multi-Primary: "Conflict resolution required" with CockroachDB as an example. CockroachDB agrees on each write with Raft for each range, so there are no conflicting copies to resolve. Cassandra is in this list and in the leaderless list below. Source: CockroachDB docs, "Replication Layer".
- 12 and 14: the text puts `photo_url` in `listings_hot` and gives about 5 GB for the table. The `CREATE TABLE` has no `photo_url`. The 5 GB can only be the size on each of the 16 shards: for all 100M rows it is 50 bytes for each row, too little for a title and a URL. Add "for each shard". Checked by division.

## database_sharding/database_sharding.md

Clips

- **split-shard-while-live** (A)
  - Heading: 5, A Split, Step by Step
  - Idea: a full shard moves half of its rows to a new server while the app keeps writing, with a stop of only seconds at the end.
  - Rests on: "Online resharding is a backfill plus a change stream plus a short write freeze at the cutover"
  - Steps: 1 shard 1 is 80% full, a new empty shard 4 comes in. 2 the old rows of one range are copied. 3 new writes still go to shard 1 and follow over a change stream. 4 the copy catches up, the gap goes to zero. 5 writes to this range stop for some seconds, the last changes go over. 6 the map changes: this range is now on shard 4. 7 writes start again on shard 4. 8 shard 1 keeps the old range for a while as a way back, then drops it.
  - Numbers: 80% (diagram).
  - Diagram: adds to the sequence diagram.
  - Same idea: `system_migrations/`, `cell_based_architecture/` 4.5, `database/sharding_and_partitioning`, `database_design/` 14 (Vitess). One clip.
- **one-key-fills-one-shard** (A)
  - Heading: 6, Hotspot Handling, Key Salting, and 10, pitfall 5
  - Idea: a hash spreads keys, not load. One very hot key stays on one shard until the key itself is cut into parts.
  - Rests on: "every celebrity write -> key \"celebrity:42\" -> one hash -> ONE shard"
  - Steps: 1 four shards, many keys, even bars. 2 one key gets very hot, all its writes hit one shard, 100%. 3 more shards come in, the hot one stays hot. 4 go back: the writes go to 100 names of the key, `:0` to `:99`. 5 these spread, 25 on each shard, 25% each. 6 a read must now ask for all 100 parts and add them. 7 so cut only the hot keys.
  - Numbers: 4 shards, 100 parts, 25%, 100 reads (6).
  - Diagram: none for the fix, new. The bar chart in 3 shows only the hot state.
  - Same idea: `scaling_reads_and_writes/` hot-key toolkit, `consistent_hashing/` 10, `case_studies/design_ad_click_aggregation.md`, `database/`. One clip.
- **slowest-shard-decides** (B)
  - Heading: 6, Scatter-Gather Pattern
  - Idea: a question to all shards is as slow as the slowest one, so more shards make a slow answer more likely.
  - Rests on: "total latency is bounded by the slowest shard, not the sum of all four"
  - Steps: 1 a query with the shard key goes to one shard, one answer. 2 a query without it goes to all four at the same time. 3 three answer fast. 4 the app waits, one shard is still busy. 5 the last answer comes, now the app can sort and answer. 6 for "the 20 newest" each shard sends 20, so 80 rows come and 60 are thrown away. 7 with 100 shards one slow shard is almost always there.
  - Numbers: 4 shards, 20 rows (6). 80 and 60 are math. The times are examples.
  - Diagram: adds to the sequence diagram.
  - Same idea: `search_systems/`, `backend/` (tail latency). One clip.

Uses a clip of another page

- 4, modulo change from 4 to 5, and 6: **ring-one-server-leaves** (`consistent_hashing/`, already made).
- 6, Write Amplification: **celebrity-fan-out** (`fan_out_and_feeds/`).

Stills

- 6, Local vs Global index: two pictures. Left, each shard has its own index and the lookup asks all of them. Right, the index is cut by the looked-up value: one index shard, then one data shard, and a write has to touch two shards. The page has a table and text only.
- 14, logical shards: 10 small boxes in each host, then five of them in a new host, with the formula `user_id % 1000` unchanged above. The point of the case study has no picture.

Page faults

- 14, Problem Statement, decision 2 and Q1: "resharding is a metadata-only operation ... rather than data movement" and "rebalance by remapping shard→host without data movement". The rows of a logical shard are on the old host, so they must be copied before the map can change. The same case study says so in decision 2 ("then move the data"), in Q4 and in the results ("4 hours of data movement"). Fix: the formula and the ids do not change, but the data moves.
- 4, The Resharding Problem: "ONE shard that only buys 20% more capacity". From 4 to 5 shards is 25% more. 20% is the share of the new shard. Checked by division.
- 12, resharding Q&A: "changing N to N+1 shards moves ~80% of data". This is true only for 4 to 5. The page's own rule is N/(N+1). Same page, section 4.
- 14, pitfall 2: one user with "500k follower-feed reads/sec", but the whole system has 200k reads/sec in the problem statement. Checked against the page.
- 14, Architecture Overview: `pg-01` has shards 0 to 9 and `pg-02` has 10 to 19, so 990 to 999 are on `pg-100`, not `pg-99`. Checked by counting.

## distributed_transactions/distributed_transactions.md

Clips

- **coordinator-dies-after-votes** (A)
  - Heading: 5.1 Two-Phase Commit, and 6.1
  - Idea: after a "yes" vote a database can only wait, so when the coordinator dies all locks stay.
  - Rests on: "If the coordinator crashes in this window, the participant is in **doubt**"
  - Steps: 1 a coordinator and three databases, "can you commit?". 2 each one locks its rows, writes "prepared" and says yes. 3 the coordinator says "commit", all save and free the locks. 4 go back to the three yes votes: now the coordinator dies. 5 the databases do not know the result, one of the others could have said no. 6 the locks stay, new requests wait too, and the 50 connections are used up. 7 after 45 minutes the coordinator is back, reads its log and says "commit". 8 the locks go.
  - Numbers: three databases (5.1), 45 minutes, 50 connections (10).
  - Diagram: adds to the sequence diagram.
  - Same idea: `database/distributed_transactions`, `backend/distributed_transactions_and_consistency`, `book/` DDIA. One clip.
- **saga-undoes-backwards** (A)
  - Heading: 4.3, 5.4 and 5.5
  - Idea: each step saves at once, and when a later step fails the earlier ones are undone in reverse order by new actions.
  - Rests on: "on failure, calls compensations in reverse order"
  - Steps: 1 four steps in a row: order, stock, payment, confirm. 2 the order is made and saved. 3 stock is reserved and saved. 4 the card is charged. 5 the last step fails. 6 back: the card gets a refund, a new entry and not a delete. 7 the stock is free again. 8 the order is "cancelled". For a short time others could see the half-done state.
  - Numbers: none.
  - Diagram: adds to 5.4 and 5.5. The orchestration diagram in 5.5 shows only the good way.
  - Same idea: `event_sourcing_cqrs/` 14, `long_running_tasks_and_workflows/`, `microservices/`, `case_studies/design_payment_system.md`, `design_digital_wallet.md`, `technologies/temporal`. One clip for all.
- **outbox-one-transaction** (A)
  - Heading: 5.3 Outbox Pattern, and 4.5
  - Idea: the order and its message are saved in one transaction, so a crash can delay the message but not lose it.
  - Rests on: "with the outbox, they collapse into one local transaction and a relay delivers the event at-least-once"
  - Steps: 1 the service saves an order. 2 it crashes before it can send the message, so the stock service never hears of it. 3 go back: the order and a message row are saved together. 4 crash, the row is still there. 5 a relay reads the row and sends it. 6 the relay crashes before it marks the row, and sends it again. 7 the stock service knows this id and does nothing the second time.
  - Numbers: none.
  - Diagram: adds to the flowchart.
  - Same idea: `microservices/`, `data_platform_architecture/`, `search_systems/`, `backend/messaging_patterns`, `technologies/debezium_change_data_capture`. One clip for all.
- **same-key-at-same-time** (B)
  - Heading: 6.5 Idempotency Key, Race Condition and Fix
  - Idea: two copies of one request come at the same time. If both look first and work later, the card is charged twice.
  - Rests on: "Two concurrent requests for the same new key both see \"not found\" before either has inserted"
  - Steps: 1 two requests with key abc123. 2 both look, both see nothing. 3 both charge $50, the customer paid twice. 4 go back: each tries to insert the key first. 5 the database lets one in, the other gets 0 rows. 6 the first one charges $50 and stores the result. 7 the second reads the result, one charge.
  - Numbers: abc123, $50 (diagram).
  - Diagram: joins the sequence diagram and the flowchart.
  - Same idea: `case_studies/design_payment_system.md`, `fintech/` idempotent money movement. It is the second half of **idempotency-key-retry** (`api_design/`). Make it only when that clip does not show the race.

Uses a clip of another page

- 4.4, 5.2 and 12, TCC hold with a time limit: **seat-hold-runs-out** (`coordination_and_contention/`).
- 4.7 Check-then-act: **last-item-sold-twice** (`coordination_and_contention/`).
- 4.7 and 10, lock time limit: **lock-pause-fencing-token** (`coordination_and_contention/`).

Stills

- 4.2, Three-Phase Commit: the three rounds next to the two rounds of 2PC, with a mark at the point from which a server may decide alone, and one server cut off that commits while the others abort. The page explains it only in words, and it is a common interview question.

Page faults

- 6.3, relay code: `kafka.send(topic=row.event_type, key=row.id, ...)`. The row id is different for each event, so two events of one order go to different partitions and can arrive in the wrong order. The table has `aggregate_id` for this. Use `key=row.aggregate_id` and add the column to the `SELECT`. Source: Debezium docs, "Outbox Event Router" (the aggregate id is the message key so that order is kept).
- 4.7, 10 and 12: optimistic below "roughly 10%" collisions, a lock above. `coordination_and_contention/` 8 and 12 give 20 to 30% for the same choice. Use one number on both pages.

## event_sourcing_cqrs/event_sourcing_cqrs.md

Clips

- **replay-shows-the-past** (A)
  - Heading: 6, BROKEN Design and FIX
  - Idea: an update throws the old value away. A log keeps every change, so any past state can be built again.
  - Rests on: "State = f(events): state is a reduction over the event stream"
  - Steps: 1 one row, status "placed". 2 it is written over: "paid", then "shipped", and the old values are gone. 3 a question: was it on hold before? No answer. 4 go back: each change is added to a list, v1 to v5. 5 read the list from the start, the state builds up to "shipped". 6 stop at v1: this was the order when it was placed. 7 stop at v3: this was the hold.
  - Numbers: v1 to v5 (6). What v2, v3 and v4 are is an example.
  - Diagram: none, new.
  - Same idea: `backend/event_sourcing_and_cqrs`, `book/` DDIA chapter on streams. One clip.
- **version-check-and-retry** (B)
  - Heading: 6, Optimistic Locking
  - Idea: two writers start from the same version. The store takes only one, and the other one reads again and tries again.
  - Rests on: "Thread B's write at v5 collides with Thread A's already-committed v5 and is rejected"
  - Steps: 1 the stream ends at v4. 2 A and B both read v4. 3 A adds v5, saved. 4 B adds v5 also, refused. 5 B reads the stream again, now v5 is there. 6 B checks its command against the new state. 7 B adds v6, saved.
  - Numbers: v4, v5, v6 (diagram).
  - Diagram: adds to the sequence diagram.
  - Same idea: `coordination_and_contention/` 6.2, `database/`, `spring/` (@Version). One clip.

Uses a clip of another page

- 10, pitfalls 3 (own write is not in the read model yet): **own-write-missing-on-replica** (`scaling_reads_and_writes/`).
- 10, pitfall 4, and 12, blue/green rebuild: **replay-until-caught-up** (`data_platform_architecture/`).
- 10, pitfall 5, the same event twice: **crash-before-offset-saved** (`message_queues/`).
- 4.4 and 14, saga: **saga-undoes-backwards** (`distributed_transactions/`).

No clip for snapshots (4.5): the flowchart in 5 shows 52 against 2 events, and nothing more happens over time.

Stills

- 10, pitfall 8, crypto-shredding: one event before and after the key is deleted. Amount and time are readable in both, name and email only in the first. The key store is a box next to it with one key gone.

Page faults

- 6, Event Anatomy: two items at 49.99 are 99.98, not `"totalAmount": 99.99`. Also the event is `OrderPlaced` with `EventVersion: 3`, but in 5 and 6 this event is always v1. Checked by calculation and against the page.
- 10, pitfall 7, against 14 and 6: the page says not to store results such as `discountedTotal`, because the discount rule can change. Its own `OrderPlaced` stores `totalAmount`, and 6 uses exactly this to answer "What was the order total at the time of placement?". What the customer agreed to pay is a fact. If the projection calculates it again with a new rule, old orders change. Fix: store the inputs and the agreed amount.
- 4.2 and 12 (CQRS without event sourcing): the read store is filled "via CDC or dual-write". `distributed_transactions/` 3 calls the dual write "the root cause of most distributed-transaction bugs". Name CDC or an outbox only. The same Q&A says "without eventual consistency complexity", but a store that is filled by CDC also lags.

## failure_detection_and_membership/failure_detection_and_membership.md

Clips

- **swim-asks-other-nodes** (A)
  - Heading: 4.6 and 5.1, One SWIM Probe Round With an Indirect Probe and a Refutation
  - Idea: a node that gets no answer asks others to try, then says "maybe dead", and a live node can still say "I am here".
  - Rests on: "The indirect probe protects against a bad link between A and T; the suspicion period protects against a pause on T itself."
  - Steps: 1 A pings T, only the line between them is broken. 2 A asks B and C to try, T answers them, so T is alive. 3 go back: now T is paused for 2 s. 4 nobody gets an answer. 5 A tells the group "T, maybe dead, number 7". 6 T wakes up and sees this. 7 T says "alive, number 8". 8 the higher number wins, T stays.
  - Numbers: 2 s, 7 and 8 (diagram). A real default asks 3 others (6.3).
  - Diagram: adds to the sequence diagram, which shows only the pause and not the broken line.
- **timeout-too-short** (A)
  - Heading: 10, "Timeouts tuned on an idle cluster", and 2
  - Idea: from outside, a pause and a crash look the same. A short limit throws out healthy servers, and this makes more of them pause.
  - Rests on: "full GC pauses of 3 to 4 s under peak load convict healthy nodes, which triggers rebalancing, which adds load, which causes more pauses"
  - Steps: 1 servers send "I am alive" each second, limit 2 s. 2 one server stops for 3 s to clean its memory. 3 after 2 s it is called dead. 4 its work moves to the others. 5 they have more to do, now a second one pauses too long. 6 it is called dead also. 7 go back: the limit is above the longest pause. 8 the server is back after 3 s, nothing moved.
  - Numbers: 2 s, 3 to 4 s (10).
  - Diagram: none, new.
  - Same idea: `java/` GC pages, `backend/`. One clip.
- **missed-delete-comes-back** (A)
  - Heading: 6.6 Tombstones, Hints and the Grace Period
  - Idea: a delete is a mark. When the mark is thrown away before all copies have it, the old value returns.
  - Rests on: "then the old value on the replica that missed the delete is now the \"newest\" copy"
  - Steps: 1 three copies hold a row. 2 the third one is down. 3 the row is deleted: two copies get a "deleted" mark. 4 the third comes back with the old row, nobody repairs it. 5 after 10 days the marks are thrown away. 6 a repair compares: only one copy has the row. 7 it copies the row to the others, the deleted row is back. 8 go back: a repair before day 10 gives the mark to the third copy.
  - Numbers: 10 days (6.6).
  - Diagram: none, new. The page explains it in a text block.
  - Same idea: `database/` (Cassandra, tombstones), `sync_and_conflict_resolution/`. One clip.
- **hinted-handoff** (B)
  - Heading: 4.8, 6.6 and 10, "Outages longer than the hint window"
  - Idea: another server keeps the writes for a server that is down, but only for a limited time.
  - Rests on: "A node is down for 5 hours; hints stop after 3, so the last 2 hours of writes reach it only through repair."
  - Steps: 1 a write goes to three servers, one is down. 2 a neighbour keeps a note for it. 3 the server is back and gets the notes. 4 go back: now it stays down. 5 after 3 hours no more notes are kept. 6 it is back after 5 hours and gets notes for 3 hours only. 7 a repair fills the last 2 hours. 8 only then it answers reads.
  - Numbers: 3 h, 5 h, 2 h (10).
  - Diagram: none, new.
  - Same idea: `case_studies/design_key_value_store.md`, `book/` DDIA, `database/`. One clip.
- **merkle-tree-finds-the-difference** (B)
  - Heading: 5.3 Merkle-Tree Comparison Between Two Replicas
  - Idea: two copies compare one number for all data, and go down only where the numbers differ.
  - Rests on: "Two replicas find the one divergent range by exchanging five hashes instead of comparing 4,000 keys."
  - Steps: 1 two trees, four ranges of 1,000 keys each. 2 compare the tops: different. 3 compare the two below: left is the same, so all of the left side is done. 4 the right one differs, go down. 5 one of the two ranges differs. 6 only this range is copied. 7 five numbers were compared.
  - Numbers: 4 ranges, 5 hashes, 4,000 keys (5.3).
  - Diagram: adds to the ASCII picture, which shows all levels at once.
  - Same idea: `case_studies/design_key_value_store.md`, `database/`, git in `devops/`. One clip.
- **gossip-reaches-all** (B)
  - Heading: 4.4 and 3, "Cost must not grow with N squared"
  - Idea: each server tells a few others by chance, and after a few rounds all of them know.
  - Rests on: "Gossip and SWIM keep per-node load constant and let information spread in `O(log N)` rounds."
  - Steps: 1 a grid of servers, one of them knows a news item. 2 it tells one other. 3 both tell one other each: 4 know it. 4 then 8, then 16. 5 some hear it twice, no harm. 6 after a few rounds all know it. 7 no server sent more than one message in each round.
  - Numbers: the doubling is an example, one peer in each round as in Cassandra (4.4).
  - Diagram: none, new. The page has no picture of gossip.
  - Same idea: `consistent_hashing/`, `case_studies/design_key_value_store.md`, `database/`. One clip.

Uses a clip of another page

- 6.7, a replica is made primary while the old one still writes: **old-leader-without-majority** (`consensus_algorithms/`) and **lock-pause-fencing-token** (`coordination_and_contention/`).

No clip for phi (5.2): the line chart shows it well.

Stills

- 6.1, Fixed-Timeout Arithmetic: one time line with a mark for each heartbeat, the crash between two marks, the limit T counted from the last mark, and the real detection time as a bracket. It shows where `T - h/2` comes from.

Page faults

- 6.1, table column "Survives a pause of": under 5 s for h = 1 s and T = 5 s. A pause can start just before the next heartbeat. Then 1 s is already gone, and 4 s of pause are enough for "dead". The safe value is T - h: 0.4 s, 4 s, 9 s and 25 s. Checked by calculation (last heartbeat at 0, pause from 0.99 to 5.49, next heartbeat at 5.49, limit at 5).
- 6.1, the text below the table: a JVM with a worst pause of 6 s "will be convicted under a 5 s timeout several times a day". The number of times does not follow from the worst pause. Say "each time that this pause occurs".
- 14, "about 6,000 per second" against 6.3: at one probe and 15 gossip messages for each node, 1,200 nodes send about 19,000. Say in one of the two places what the smaller number leaves out. Checked by calculation.

## fan_out_and_feeds/fan_out_and_feeds.md

Clips

- **celebrity-fan-out** (A)
  - Heading: 6.2 Delivery time and queue isolation, and 1
  - Idea: one post of a very large account fills the queue, and all small posts wait. So large accounts are read, not copied.
  - Rests on: "With one first-in-first-out queue, a student's post to 60 friends waits those 50 seconds."
  - Steps: 1 a small author posts, the post id goes into 60 inboxes at once. 2 a star with 20 million followers posts. 3 the queue is full of copies, 400,000 each second. 4 a small post waits behind them, 50 s. 5 go back: the star's post goes only into the star's own list. 6 the small post goes through at once. 7 a reader opens the feed: own inbox plus the star's list, put together in time order.
  - Numbers: 60, 20 million, 400,000 each second, 50 s (6.1, 6.2).
  - Diagram: adds to the flowchart in 5.1.
  - Same idea: `case_studies/design_twitter.md`, `design_instagram_photo_sharing.md`, `design_notification_system.md`, `database/case_studies/` feed storage, `book/` SDI and DDIA chapter 1. One clip for all.
- **follow-loses-one-post** (A)
  - Heading: 6.4 Follow and unfollow without lost or leaked posts, and 5.4
  - Idea: a new follower reads the old posts first and signs up second. A post that comes between the two is never seen.
  - Rests on: "A post that is stored after that read, and expanded before the edge exists, is in neither place."
  - Steps: 1 Ann wants to follow Bob. 2 her inbox copies Bob's old posts. 3 Bob posts now, and it goes to his followers. Ann is not one yet. 4 Ann is added as a follower. 5 the post is in no place, she will never see it. 6 go back: Ann is added first, then the old posts are copied. 7 Bob posts at any time, and at least one way brings the post. 8 when both bring it, the same id is kept once.
  - Numbers: 3 of 20 orders lose the post (6.4).
  - Diagram: adds to the sequence diagram in 5.4, which shows only the good order.
  - Same idea: snapshot plus change stream in `realtime_updates/`, `sync_and_conflict_resolution/`, `system_migrations/`. One clip.
- **feed-ends-too-early** (B)
  - Heading: 5.3 Inbox floor, and 10, pitfall 2
  - Idea: a list that is cut at 800 entries looks like the end of the feed. One stored number tells the difference.
  - Rests on: "One integer per reader separates \"there are no more posts\" from \"the inbox does not know\"."
  - Steps: 1 an inbox with room for 800 posts. 2 new posts come in at the top, old ones fall out. 3 a reader scrolls down to the end: empty page, "you are all caught up". 4 but years of posts exist. 5 go back: when an entry falls out, its id is written down as the floor. 6 the reader comes to the floor. 7 below it the posts are read from the authors.
  - Numbers: 800 (10), floor 405 (5.3).
  - Diagram: adds to the ASCII picture.
- **late-post-never-asked-for** (B)
  - Heading: 6.5, "Asking for newer posts is the harder direction"
  - Idea: a client that asks only for posts above its newest id misses a post that arrives late.
  - Rests on: "The client never asks for 98 again, because its position is already higher."
  - Steps: 1 posts 98, 99 and 100 are on their way, 98 is slow. 2 the client asks and gets 99 and 100. 3 it notes "I have up to 100". 4 post 98 arrives in the inbox. 5 the client asks for posts above 100: nothing. 6 go back: it asks from a little before 100. 7 98 comes, and the double ones are dropped.
  - Numbers: 98 and 100 (6.5).
  - Diagram: none, new.
  - Same idea: `realtime_updates/`, `sync_and_conflict_resolution/`, CDC with a watermark in `data_platform_architecture/`. One clip.

Uses a clip of another page

- 6.5, offset against cursor: **offset-page-shifts** (`api_design/`).

Stills

- 6.1, the four groups: two bars for each group, share of posts and share of inserts. 100 accounts write 0.01% of the posts and cause 53.7% of the inserts. The table has the numbers, but the gap is the main point of the section.

Page faults: none found. All sums in 6.1, 6.2, 6.5, 10 and 14 were calculated again and are right.

## geospatial_indexing/geospatial_indexing.md

Clips

- **driver-across-the-cell-edge** (A)
  - Heading: 6.5 The neighbor-cell search, and 10, pitfall 1
  - Idea: the nearest driver can be 10 m away in the next cell, so one cell is not enough, and nine cells are too many.
  - Rests on: "A driver sitting 10 metres away, just across the cell's edge, has a geohash string that shares little or no prefix with the rider's"
  - Steps: 1 a map with square cells, a rider stands near an edge. 2 only the rider's cell is searched: one driver, 400 m away. 3 a driver 10 m away is over the edge, not found. 4 go back: take the 8 cells around it as well. 5 now the near driver is found, and also some far ones in the corners. 6 draw the real circle and measure each distance. 7 those outside the circle go out, the near one is first.
  - Numbers: 10 m, 8 neighbours (10, 6.5). The 400 m driver is an example.
  - Diagram: adds to the flowchart in 6.9, and to the P and Q cells in 5.
  - Same idea: `case_studies/design_proximity_service.md`, `design_uber.md`, `design_nearby_friends.md`, `design_tinder.md`, `design_google_maps.md`, `book/` SDI Vol 2. One clip for all.
- **geohash-cuts-the-map** (A)
  - Heading: 6.1 Geohash encoding, step by step
  - Idea: cut the map in two again and again. Each cut gives one bit, and the bits become a short word for the place.
  - Rests on: "Each step bisects the current range for whichever dimension is next in the interleave order (longitude first, then latitude, alternating)"
  - Steps: 1 the whole map with one point. 2 cut left and right: the point is left, write 0. 3 cut the left half into top and bottom: top, write 1. 4 cut left and right again: right, write 1. 5 top and bottom: bottom, write 0. 6 left and right: right, write 1. 7 five bits, 01101, are the letter "e". 8 after 25 cuts the box is 4.9 km wide and the word is "ezs42".
  - Numbers: 42.6 and -5.6, the bits, ezs42 (6.1), 4.9 km (6.2). 01101 is 13, and letter 13 of the alphabet on the page is "e", checked by hand.
  - Diagram: none, new. The page has a text table of the ranges.
  - Same idea: `case_studies/design_proximity_service.md`, `cs_fundamentals/spatial_and_persistent_data_structures`. One clip.
- **quadtree-splits-full-boxes** (B)
  - Heading: 4 Quadtree, and 5
  - Idea: a box is cut in four only when it holds too many points, so a city gets small boxes and the sea stays one box.
  - Rests on: "If a node holds more than a threshold number of points, split it into four quadrants (NW, NE, SW, SE) and recurse."
  - Steps: 1 one empty box. 2 four points come in, it is full. 3 the fifth point: the box is cut in four. 4 more points come, most in the top right. 5 this part is cut again, then again. 6 the other three stay large. 7 a search near one point opens only the boxes that it touches.
  - Numbers: 4 points for each box (`capacity=4` in 6.11).
  - Diagram: adds to the ASCII tree, which has the counts but no map.
  - Same idea: `cs_fundamentals/spatial_and_persistent_data_structures`, `case_studies/design_proximity_service.md`. One clip.
- **zoom-out-until-ten** (B)
  - Heading: 6.7 k-nearest-neighbour via expanding-ring search
  - Idea: when nobody gives a radius, start small and make the cells larger until enough drivers are found.
  - Rests on: "The standard pattern instead starts small and **expands ring by ring** until enough candidates are found"
  - Steps: 1 find the 10 nearest drivers. 2 nine small cells: 2 drivers. 3 larger cells, nine again: 6 drivers. 4 larger again: 14 drivers. 5 measure and sort them, keep 10. 6 the last one is farther away than one cell is wide, so a nearer one can be outside. 7 one more step out, then the answer is exact.
  - Numbers: 10 (6.7). The counts 2, 6 and 14 are examples.
  - Diagram: adds to the flowchart in 6.9.
  - Same idea: `case_studies/design_uber.md`. One clip.

Uses a clip of another page

- 6.9 and 10, hot cell: **one-key-fills-one-shard** (`database_sharding/`).

Stills

- 5, first figure: Z-order and Hilbert as two real lines over the same 4 x 4 grid, side by side. The long jumps of the Z-order line are marked. The figure has numbers in a grid, and the reader must draw the line in the head.

Page faults

- 5, first figure, the labels under "Curve order": they put NW and NE first. In the grid above, 0 to 3 is the bottom left (SW), 4 to 7 the bottom right (SE), 8 to 11 NW and 12 to 15 NE. Checked against the grid.
- 13 and 14, "cutting effective write volume by roughly 60-70%", from "typical urban driving speeds". A car at 30 km/h moves 33 m in 4 s. A straight path through a resolution 8 cell is 0.73 km long on average. So about 5% of the pings change the cell, and about 95% of the writes go away. At 60 to 70% the cars must drive about 200 km/h or more. Checked by calculation (mean path = pi x area / edge length around the cell). The row "Effective index writes 75-100K/sec" changes with it, to about 12K.
- 10, pitfall 3: the code uses `cos` of the middle latitude and is said to be wrong "by kilometres in Reykjavik". At 64 degrees north its error is about 1 mm at 5 km, 0.6 m at 50 km and 0.7 km at 500 km. So for a "nearby" search it is fine there, and only very near a pole or at long distance it fails. Checked by calculation against the page's own Haversine function.
- 6.9: "a few hundred people/km²" against 28,900 is about 100 times, two orders of magnitude, not "three to four". Checked by calculation.
- 1, 7, 9, 11 and 12: `§4.6` does not exist, the headings in 4 have no numbers. Also "§12 Q8" for hexagons is question 7, and "§12 Q13" for the exact filter is question 14.

## global_traffic_management/global_traffic_management.md

Clips

- **next-region-falls-too** (A)
  - Heading: 5.4 and 6.3 BROKEN -> FIX: failover that ignores capacity
  - Idea: when one region fails, all of its users go to the next one, and that one falls too, until nothing is left.
  - Rests on: "`us` fails and `eu` receives 125 units with room for 80."
  - Steps: 1 three regions with load and limit: us 70 of 100, eu 55 of 80, ap 35 of 60. 2 us fails. 3 all its users go to eu: 125 of 80. 4 eu falls. 5 all go to ap: 160 of 60. 6 ap falls, nobody is served. 7 go back: fill eu only to 80, send the rest to ap up to 60. 8 the last 20 get a quick "no". 140 of 160 are served.
  - Numbers: all from 5.4 and 6.3.
  - Diagram: adds to the ASCII table in 5.4, which is hard to read.
  - Same idea: `resilience_patterns/` cascading failure, `multi_region_and_data_residency/`, `devops/` disaster recovery. **zone-loss-spare-capacity** (`availability_engineering/`) shows the room that is needed. This one shows the chain.
- **users-leave-one-by-one** (A)
  - Heading: 6.1 Failover time is a sum, 6.2, and 5.2
  - Idea: after a region dies, users move only when their own stored address runs out, and an open connection does not move at all.
  - Rests on: "With evenly spread caches, the average client waits half the TTL and the last one waits all of it."
  - Steps: 1 twenty users go to region A, each has a stored address with its own time left. 2 A dies. 3 three checks at 10 s each, nobody moves yet: 30 s. 4 the new address is published: 35 s. 5 one user after the other asks again and goes to B. 6 at 65 s half have moved, at 95 s all with a stored address. 7 one user has an open connection and stays, up to one hour. 8 with a proxy in front the address never changes, and all move at 35 s.
  - Numbers: 30, 5, 60, 65, 95 s and 3,600 s (6.1, 6.2).
  - Diagram: adds to the line chart in 5.2.
  - Same idea: DNS pages in `backend/` and `devops/`, `load_balancing/`, `cdn/`. One clip.
- **anycast-site-fails** (B)
  - Heading: 1, 4.1, and 7, "Meta: health logic that removed everything"
  - Idea: many sites share one address. A site that stops announcing it is skipped, but when all stop at once nobody can reach the service.
  - Rests on: "The rule was right for one bad site and wrong for all sites at once."
  - Steps: 1 four sites, one address, each user goes to a site near by. 2 one site loses its data center and stops to announce the address. 3 its users go to the next site, nobody notices. 4 now the line behind all sites breaks. 5 each site follows the same rule and stops. 6 the servers run, but no road leads to them. 7 go back: when all checks fail together, keep announcing.
  - Numbers: October 4, 2021 (7). Four sites are an example.
  - Diagram: none, new.
  - Same idea: `cdn/`, `multi_region_and_data_residency/`, `devops/cloud_networking_and_cdn`, `backend/` DNS. One clip.

Uses a clip of another page

- 6.6 and 10, failback with empty caches: **cache-gone-small-database** (`cost_aware_architecture/`).
- 12, a user writes in one region and reads in another: **own-write-missing-on-replica** (`scaling_reads_and_writes/`).
- 6.4, control plane gone while the data plane goes on: **config-cache-outage** (`availability_engineering/`).

Stills

- 6.5, Residency routing: a decision picture for one request. Home is EU, arrived in the US: send to eu-west-1. eu-west-1 is down: eu-central-1. Both are down: 503, never the US. The page has only code.
- 6.7: control plane in us-east-1 (changes a record) and data plane in many places (answers queries). The arrow "edit the record" goes through the failed region, the arrow "health check fails" does not.

Page faults: none found. The two programs, the chart, 5.4, the spare capacity rule and all sums in 14 were calculated again and are right.

## large_blobs_and_media_pipelines/large_blobs_and_media_pipelines.md

Clips

- **storage-says-it-arrived** (A)
  - Heading: 6.3 Flagship Broken to Fixed: Who Decides the Upload Happened?, and 5.1
  - Idea: the app must not believe the phone that says "done". The storage tells it that the file is there.
  - Rests on: "The client uploads, then the app is killed before the callback. The blob exists, no row points at it, and nothing will ever delete it."
  - Steps: 1 the phone gets a pass and sends the file to the storage. 2 the phone dies before it can say "done": a file with no row. 3 another phone says "done" but sent nothing: a row with no file. 4 go back: the server writes a row "waiting" first. 5 the phone sends the file. 6 the storage sends an event. 7 a worker looks at the file and changes the row to "uploaded". 8 the event comes a second time: no row is "waiting" any more, nothing happens.
  - Numbers: none.
  - Diagram: adds to the sequence diagram in 5.1.
  - Same idea: `design_instagram_photo_sharing.md`, `design_whatsapp.md`, `backend/file_upload_and_media_handling`, `fastapi/case_studies`. One clip. In `design_youtube_upload_pipeline.md` the pieces go through the app's own service, so the clip does not fit there.
- **big-file-in-parts** (B)
  - Heading: 3, "Every byte path is either small or resumable", 4.4 and 10, "Orphaned multipart parts"
  - Idea: a lost connection costs one part and not the whole file. A file that is never finished leaves its parts behind.
  - Rests on: "Large transfers are split into independently retryable parts so a dropped connection costs one part, not the whole file."
  - Steps: 1 a 2 GB video goes up in one piece. 2 the line drops near the end, start again from zero. 3 go back: cut it into 120 parts. 4 four parts go up at a time. 5 the line drops, one part is lost. 6 only this part is sent again. 7 "all here", the parts become one file. 8 a second upload is never finished: its parts stay and cost money until a rule deletes them.
  - Numbers: 2 GB, 120 parts, 16 MiB (5.1), 3 to 4 parts at a time (6.2).
  - Diagram: adds to the sequence diagram in 5.1.
  - Same idea: `case_studies/design_youtube_upload_pipeline.md` 4.1, `design_google_drive.md`, `design_object_storage_s3.md`. One clip for all.

Uses a clip of another page

- 6.4, row and file in two systems: **outbox-one-transaction** (`distributed_transactions/`) shows the same gap between two stores.

No clip for "bytes go around the app" (5.3): the ASCII figure shows both ways and the numbers.

Stills

- 6.4, "create the row before the bytes, delete the bytes before the row": two short time lines, create and delete, with a crash mark after each step and what is left over there. It shows why each order is safe.

Page faults: none found. The S3 numbers (3,500 writes and 11,000 reads for each prefix) are right (AWS, "Optimizing Amazon S3 performance", read on 2026-12-23). All sums in 6.1, 6.2 and 14 were calculated again.

## load_balancing/load_balancing.md

Clips

- **long-requests-pile-up** (A)
  - Heading: 14, Key Design Decisions 2, and 4 Round Robin and Least Connections
  - Idea: "one for you, one for you" gives each server the same number of requests but not the same work.
  - Rests on: "Round Robin equalizes the number of requests each server has received; Least Connections equalizes the amount of work each server is currently holding"
  - Steps: 1 two servers, eight requests: long, short, long, short. 2 in turn: the first server gets all the long ones. 3 its line grows, the other one is idle. 4 3,200 ms of work against 200 ms. 5 go back: each request goes to the server with the fewest open requests. 6 the long ones are split. 7 1,600 ms against 1,800 ms.
  - Numbers: 800 ms, 50 ms, 3,200, 200, 1,600, 1,800 (14).
  - Diagram: none, new. The page has a text block.
  - Same idea: `backend/` load balancing, `llm/` request routing for GPU servers. One clip.
- **dead-server-three-checks** (B)
  - Heading: 5 Health Check Flow, and 6 Health Check Mechanics
  - Idea: a dead server keeps getting requests until enough checks have failed.
  - Rests on: "100 x 30 s = 3,000 requests hit the dead backend before removal"
  - Steps: 1 three servers, requests go to all. 2 one server dies. 3 its requests fail, nobody knows yet. 4 check one fails at 10 s, check two at 20 s. 5 check three fails at 30 s: out of the pool. 6 3,000 requests were lost. 7 the server is back, one good check. 8 a second good check: in the pool again.
  - Numbers: 10 s, 3, 2, 3,000 (6).
  - Diagram: adds to the state diagram.
  - Same idea: `devops/kubernetes` readiness checks. One clip.
- **phone-changes-network** (B)
  - Heading: 4 HTTP/3 and QUIC, Why the 4-Tuple Stops Working
  - Idea: a phone goes from Wi-Fi to 5G, its address changes, and the balancer sends it to a server that does not know it.
  - Rests on: "after migration, the same connection hashes to a different backend, which has none of its state"
  - Steps: 1 a phone on Wi-Fi talks to server B, chosen by its address. 2 the phone goes outside, now 5G, a new address. 3 the balancer computes again and picks server C. 4 C does not know this connection, it breaks. 5 go back: B put a small mark into the connection number. 6 the address changes, the number stays. 7 the balancer reads the number and sends it to B.
  - Numbers: none.
  - Diagram: none, new.
  - Same idea: `backend/` HTTP/3 and networking, `frontend_platform/`. One clip.
- **finish-before-you-stop** (B)
  - Heading: 10, pitfall 5, and 14, pitfall 3
  - Idea: before a server stops, it gets no new requests but finishes the old ones.
  - Rests on: "abruptly stopping it kills in-flight requests"
  - Steps: 1 a server with three open checkouts. 2 a new version comes, the server is stopped at once. 3 three checkouts break, the clients send again, two orders are made. 4 go back: the balancer sends nothing new. 5 the three finish, one after the other. 6 zero open, the server stops. 7 the limit is 30 s.
  - Numbers: 30 s (14). Three checkouts are an example.
  - Diagram: none, new.
  - Same idea: `devops/` Kubernetes shutdown, `backend/` graceful shutdown. The clip rolling-update (`devops/`) is already made. Check first if it shows this step.

Uses a clip of another page

- 4 Consistent Hashing, and 12: **ring-one-server-leaves** (`consistent_hashing/`, already made).
- 12 and 14, pitfall 2, a short pause throws servers out: **timeout-too-short** (`failure_detection_and_membership/`).
- 12, cold servers after scale-out: **cache-gone-small-database** (`cost_aware_architecture/`) is close, one line is enough here.

Stills

- 4 eBPF and XDP: one packet and the layers it goes through: network card, driver, kernel, program. Three ways back out: XDP turns at the driver, iptables and IPVS in the kernel, a proxy at the top. The page explains it only in words.
- 10, pitfall 1, and 12: two load balancers with one shared address, one active and one standby, and the address moves when the first one dies. All diagrams on the page show a single load balancer, which the text calls a fault.

Page faults

- 14, decision 5, the Java code and decision 7: `/health` returns 503 when the database, Redis or the payment service is down. 10, pitfall 3, and 13, point 2, forbid exactly this ("Do not fail it on a dependency that every instance shares, or all instances fail together"). One slow payment service removes all instances at the same time.
- 14, Implementation and Interview Discussion Points: the API group uses `least_outstanding_requests` and also `slow_start = 60s`. AWS does not allow the two together: "You can't enable slow start mode when using the least outstanding requests or weighted random routing algorithms." Source: AWS, "Edit target group attributes for your Application Load Balancer", read on 2026-12-23.
- 12 and 14, pitfall 1: a cookie is said to pin a flash sale "onto the few servers that received them first". On the ALB the first request of each new client goes "to a target (based on the chosen algorithm)", and only later ones stick. So new users are spread evenly. The hot servers need another cause (hash on the product or on the network address, or few users with many requests). Source: the same AWS page, "Duration-based stickiness".
- 12, WebSocket: "Sticky sessions are needed to ensure WebSocket traffic stays on the established backend connection." It is one open connection, and it stays. AWS: "WebSocket connections are inherently sticky." Hashing on the user helps only when the client connects again. The same reason in 14, decision 3, needs this change.
- 14, pitfall 2: threshold 3 gives "30s grace". The page itself says in 6 and 12 that a pause is safe only up to `interval x (N - 1)`, which is 20 s.
- 14, the Java health endpoint: `lastGcEndMs` is set once at the start and never again, so "warming up" is returned only in the first 5 s of the process. During the pause the server cannot answer at all, so this code does not help in the case that it is written for.
- 14, pitfall 1: "6 servers (12% of fleet)". The fleet has 500 instances, so 6 are 1.2%. 12% fits a fleet of 50.
- 14, scale-out: "Time to cover the full 50,000 req/s peak from a cold 50-instance fleet: 16.0 minutes". The 50 instances already take 5,000 req/s. 45,000 / 3,120 = 14.4 minutes.
- 14, decision 6: the title is "Hot-key NLB layer", and the text says that an NLB cannot do this.

## long_running_tasks_and_workflows/long_running_tasks_and_workflows.md

Clips

- **lease-ends-before-the-job** (A)
  - Heading: 5.4 and 6.5
  - Idea: a worker holds a job only for a limited time. If the job takes longer, a second worker starts the same job.
  - Rests on: "A lease shorter than the work turns normal operation, not failure, into duplicate execution."
  - Steps: 1 worker A takes a job of 12 minutes and may hold it for 5. 2 at minute 5 the job is free again, B starts it. 3 at minute 10 C starts it. 4 three runs, three emails to the customer. 5 go back: A says "still working" each minute. 6 the end of the hold always moves 5 minutes ahead. 7 done at minute 12, one email. 8 A dies at minute 7: no more signs, the hold ends at minute 12, one other worker takes over.
  - Numbers: 12, 5, 1 minute (5.4).
  - Diagram: adds to the ASCII time line in 5.4.
  - Same idea: `message_queues/` (visibility timeout), `case_studies/design_distributed_job_scheduler.md`, `backend/` job queues, `technologies/temporal_durable_execution`. One clip.
- **slow-request-runs-three-times** (A)
  - Heading: 10, first pitfall, 5.1 and 14
  - Idea: a request that takes too long is cut off, but the work goes on. Each new try starts one more copy.
  - Rests on: "The gateway cuts the request at 29 seconds, the client sees a 504 and retries, and the first request is still running on the server."
  - Steps: 1 a report needs 90 s, the client waits. 2 the gateway stops waiting at 29 s, the server works on. 3 the client tries again: a second copy. 4 again: a third copy, the database is full of work. 5 go back: the server answers at once, "accepted, job 42". 6 a worker makes the report. 7 the client asks for job 42 now and then. 8 done, here is the link. The same request sent again gets the same job 42.
  - Numbers: 90 s, 29 s (14 and 10).
  - Diagram: adds to the sequence diagram in 5.1.
  - Same idea: `backend/` async APIs, `fastapi/` background tasks. One clip.
- **long-jobs-fill-the-pool** (B)
  - Heading: 10, "One pool for long and short jobs", and 6.7
  - Idea: one customer sends many long jobs, and the short jobs of all others wait behind them.
  - Rests on: "a tenant submits 2,000 hour-long exports and the shared pool of 1,200 slots fills with them"
  - Steps: 1 a pool of slots, short jobs come and go. 2 one customer sends 2,000 long jobs. 3 all slots are taken for an hour. 4 a job of 5 s waits an hour. 5 go back: two pools, one for long and one for short jobs. 6 the 2,000 come again and fill only their own pool. 7 the short job starts at once.
  - Numbers: 2,000, 1,200, 1 hour, 5 s (10).
  - Diagram: none, new.
  - Same idea: `resilience_patterns/` bulkhead. One clip can serve both.

Uses a clip of another page

- 6.2, enqueue inside the same transaction: **outbox-one-transaction** (`distributed_transactions/`).
- 6.1, the ack before or after the work: **crash-before-offset-saved** (`message_queues/`).
- 6.4, retries at the same moment: **retry-storm-with-jitter** (`resilience_patterns/`).
- 6.5, a late worker writes its result: **lock-pause-fencing-token** (`coordination_and_contention/`).
- 6.2, `SKIP LOCKED`: **workers-skip-locked-rows** (`coordination_and_contention/`).
- 6.8, saga: **saga-undoes-backwards** (`distributed_transactions/`).
- 6.6, a workflow starts again and skips the finished steps: the clip belongs to `backend/durable_execution_and_workflows` or `technologies/temporal_durable_execution`.

Stills

- 6.7, fairness: one line with 50,000 jobs of customer A in front of 3 jobs of customer B, next to one line for each customer, served in turn.

Page faults

- 6.2, the FIX code: the claim takes a row only when its status is `QUEUED` or `RETRY_WAIT`. When a worker dies, the row stays `RUNNING`. The message comes back, the next worker gets no row, and the code deletes the message. The job is lost and stays `RUNNING` for ever. 5.2 ("lease expires") and 5.4 ("one other worker retries") say the opposite. Fix: the claim must also take a row that is `RUNNING` with a lease that has ended, and a worker must not delete the message while another worker still has a live lease.
- 6.3: "One 40-minute export holds a slot that could have served 500 ten-second jobs". 40 minutes are 2,400 s, which is 240 jobs of 10 s.
- 6.4: the policy says at most 8 attempts, which gives 7 waits (254 s before jitter). The list of waits has 8 entries (510 s). Say if the first run counts as an attempt.

## message_queues/message_queues.md

Clips

- **crash-before-offset-saved** (A)
  - Heading: 3 Delivery Guarantees, and 10, pitfall 1
  - Idea: a reader does the work and dies before it notes down how far it got. After the restart it does the work again.
  - Rests on: "a payment consumer reads a message, charges the card, then crashes before committing its offset. On restart the message is redelivered and the customer is charged twice."
  - Steps: 1 a line of messages and a mark "done up to 6". 2 the reader takes message 7 and charges the card. 3 it dies, the mark is still at 6. 4 it starts again and reads 7 again: second charge. 5 go back: first write the payment number into a table. 6 crash, restart, message 7 again. 7 the table says "already there", no charge. 8 the mark moves to 7.
  - Numbers: none. The positions 6 and 7 are an example.
  - Diagram: adds to the two sequence diagrams in 3.
  - Same idea: `backend/kafka_deep_dive`, `stream_processing/`, `event_sourcing_cqrs/`, `technologies/apache_flink`. One clip for all.
- **same-key-same-partition** (A)
  - Heading: 6 Message Ordering, and 14, decision 1
  - Idea: messages stay in order only inside one line. The key picks the line.
  - Rests on: "All events for one ride land on the same partition, guaranteeing in-order delivery per ride."
  - Steps: 1 three events of one ride: asked, started, ended. 2 no key: they go to three lines. 3 the readers are not equally fast. 4 "ended" is handled before "started". 5 go back: the ride number picks the line. 6 the three events stand behind each other in one line. 7 other rides use other lines at the same time. 8 each ride is in order.
  - Numbers: none.
  - Diagram: none for the order, new.
  - Same idea: `backend/kafka_deep_dive`, `case_studies/design_distributed_message_queue.md`. One clip.
- **more-consumers-than-partitions** (B)
  - Heading: 6 Consumer Groups and Partitions
  - Idea: each line has one reader in a group, so more readers than lines do nothing.
  - Rests on: "min(6,4) = 4 active, 2 idle. Throughput does not improve at all."
  - Steps: 1 four lines, three readers: one of them has two lines. 2 a fourth reader comes, one line for each. 3 two more come, they get nothing. 4 the backlog does not get smaller. 5 go back: eight lines. 6 all six readers work.
  - Numbers: 4, 3, 6, 8 (6 and 12).
  - Diagram: adds to the diagrams of the groups.
  - Same idea: `backend/kafka_deep_dive`. One clip.
- **retry-overtakes-the-next-message** (B)
  - Heading: 14, pitfall 2, and 12
  - Idea: message 1 fails and is sent again, and message 2 is already there.
  - Rests on: "with multiple in-flight requests the retried message landed behind COMPLETED"
  - Steps: 1 a sender sends "started" and "ended" without waiting. 2 "started" gets lost. 3 "ended" arrives. 4 "started" is sent again and lands behind "ended". 5 the ride opens again. 6 go back: each message has a number. 7 the server gets number 2 while it waits for 1, and says no. 8 the sender sends 1 and then 2.
  - Numbers: none.
  - Diagram: none, new.
  - Same idea: `backend/kafka_deep_dive`. One clip.
- **leader-dies-before-the-copy** (B)
  - Heading: 14, pitfall 4, and 12
  - Idea: the server says "stored" before a second server has a copy, and then it dies.
  - Rests on: "A broker crashed before replicating a batch of 800 payment events; those events were lost permanently."
  - Steps: 1 one leader, two copies. 2 the leader writes 800 events and says "stored". 3 it dies before it sends them on. 4 a copy takes over, the 800 are not there. 5 go back: the leader waits for one copy. 6 then it says "stored". 7 it dies. 8 the copy takes over and has all 800.
  - Numbers: 800 (14), 3 copies and 2 in step (12).
  - Diagram: none, new.
  - Same idea: `database/` replication and failover, `case_studies/design_distributed_message_queue.md`, `scaling_reads_and_writes/`. One clip.
- **unread-messages-deleted** (B)
  - Heading: 13 Backpressure
  - Idea: a log deletes its old end after some time, also when a slow reader has not read it.
  - Rests on: "the log just grows until `retention.ms` or `retention.bytes` evicts the oldest segments"
  - Steps: 1 a long line of messages, new ones at the right. 2 the reader is slow and stays behind. 3 the oldest block is deleted, the reader is just in front of it. 4 the next block is deleted, now the reader stands in the gap. 5 it jumps to another place. 6 the messages between are lost, and nobody saw an error.
  - Numbers: none.
  - Diagram: none, new.
  - Same idea: `backend/kafka_deep_dive`, `technologies/debezium` (a slot that keeps the log). One clip.

Uses a clip of another page

- 10, pitfall 6, database and queue: **outbox-one-transaction** (`distributed_transactions/`).
- 10, pitfall 5, retries: **retry-storm-with-jitter** (`resilience_patterns/`).
- SQS visibility timeout: **lease-ends-before-the-job** (`long_running_tasks_and_workflows/`).

Stills

- 13, how long a backlog takes to go away: a line that climbs to 480,000 messages in 10 minutes and then falls in 40 minutes (with 1,200 for each second) or in 5.7 minutes (2,400).

Page faults

- 14, the consumer code: on a `TransientException` it seeks one partition back and leaves the loop. The records of the other partitions in this batch that were not handled yet stay behind the position of the consumer. The next `commitSync()` commits "offsets returned on the last poll() for all the subscribed list of topics and partitions", so they are lost. Fix: seek each partition back to its first record that was not handled, or commit for each partition. Source: Apache Kafka 4.0 javadoc, `KafkaConsumer`, read on 2026-12-23.
- 14, Case Study 1, and 7 use the city as the partition key. 14, question 1, says that the city "would create extreme hotspots", and decision 1 uses the ride number.
- 14, Case Study 1, decision 4: a ride without a driver goes to the dead letter queue. The DLQ part of the page says that this queue is for messages that could not be processed. "No driver" is a normal result and needs its own event.
- 14: "cutting retention from 7 days to 3 saves the same proportion as dropping RF from 3 to 1". It is 57% against 67%.
- 12 and 14, question 4: 96 partitions for 16 consumers are "roughly 4x headroom". It is 6x, which the table in 14 also says.
- 14, question 3: the reader "skips ahead to the earliest available offset". With the default of `auto.offset.reset` (latest, as 12 says) it jumps to the end. Earliest must be set.
- 11, table: SQS exactly-once is "No". The SQS part of the page says that FIFO queues have it inside a window of 5 minutes.
- 5, cluster diagram: partition 1 has two copies and partition 2 has none. Each producer also writes to one broker only, but the text says that the key picks the partition.
- 14, problem statement: "A producer outage in one consumer" must be "An outage in one consumer". The fraud group has 8 consumers in the diagram and 4 in pitfall 1.

## microservices/microservices.md

Clips

- **rename-a-field-in-three-steps** (A)
  - Heading: 6, "Keeping Contracts Compatible Across Independent Deploys", and 10, War Story 2
  - Idea: the old and the new version run at the same time, so a field can be renamed only in three separate steps.
  - Rests on: "Never change a field in place. Ship the change as three separate deploys"
  - Steps: 1 one service writes `order_total`, three others read it. 2 the field gets a new name in one step. 3 the readers find nothing, the total is empty, no error for 6 hours. 4 go back: write the old and the new field. 5 move the readers one after the other to the new field. 6 each reader works all the time. 7 nobody reads the old field any more, take it away. 8 each step can be undone.
  - Numbers: three readers, 6 hours (10, War Story 2).
  - Diagram: none, new.
  - Same idea: `system_migrations/`, `database/` schema changes without downtime, `backend/` API versions, `devops/`. One clip for all.

Uses a clip of another page

- 6.1 and 14, pitfall 2, one slow service stops the whole site: the clip of `resilience_patterns/` (**slow-service-takes-all-threads**).
- 10, War Story 1, retries: **retry-storm-with-jitter** (`resilience_patterns/`).
- 10, War Story 3, and 14, pitfall 4, many calls one after the other: **rest-round-trips-add-up** (`api_design/`).
- 6.2, saga: **saga-undoes-backwards** (`distributed_transactions/`).
- 14, pitfall 3, a list with dead servers: **dead-server-three-checks** (`load_balancing/`).
- 6, event sourcing: **replay-shows-the-past** (`event_sourcing_cqrs/`).
- Strangler fig: the page has a before, during and after diagram, which is enough.

Stills

- 14, pitfall 4: two time bars. Eight calls one after the other, and the same work with only the dependent calls in a row. Show the names of the calls (User, Auth, Profile, Recs, Catalog, Pricing, DRM, Logging).

Page faults

- 10, War Story 2: the fix is a registry "with backward-compatibility enforcement". The readers were old and the data was new, and the page itself says in 6 that `FORWARD` protects this case. Confluent allows it to remove a field under `BACKWARD`, so a rename with a default value passes. The mode must be `FORWARD` or `FULL`. Source: Confluent, "Schema Evolution and Compatibility", read on 2026-12-23.
- 10, War Story 3: "1,000 x 50 = 50,000 calls in flight against Product". The 50 calls are sequential, so each page load has one call open at a time. 1,000 are in flight, and 50,000 is the total. The symbol table ("Concurrent users x N = in-flight connections") has the same fault.
- 14, pitfall 4: the sum of the p99 values (400 ms) is called "An underestimate of the chain's p99, not an upper bound". For hops that are independent and have usual tails, it is too high. A test with 8 log-normal hops of p99 = 50 ms gave a p99 of 187 ms and 266 ms for the chain (median of a hop 10 and 25 ms). A sum above 400 ms needs hops that become slow together or a very long tail. The page must say so.
- Same place: "parallel : max(50, ...) = 50 ms". By the page's own formula, 7.7% of the requests have at least one slow hop, so the p99 of the parallel version is above 50 ms.
- 12 and 14, pitfall 4: "Netflix measured 1200ms". The box at the start of 14 says that the latency numbers are only examples.
- 14, architecture diagram: all requests go from Zuul through Eureka to the services. Eureka is only the list of addresses. The diagram in 6 shows it right.
- 14, Tradeoffs table: "1000s/day per service". Metrics says 4,000 for each day across all services, and 7.1 says hundreds.
- 6.2, first saga diagram: the steps are numbered 1, 2, 4, 3, and step 3 "never runs (compensated)". A step that never ran is not compensated.
- 6: the headings are 4.1 to 4.6 and then 6.1 to 6.5 inside the same section 6. The text points to "§4" for them, which is another section.

## multi_region_and_data_residency/multi_region_and_data_residency.md

Clips

- **two-regions-edit-one-cart** (A)
  - Heading: 6.2 Conflict Resolution
  - Idea: two regions change the same cart at the same moment. If the later write wins, an item disappears.
  - Rests on: "LOST: sku_B was added and then silently vanishes"
  - Steps: 1 the same cart in Europe and in the US: item A. 2 Europe adds item B. 3 the US sets A to two pieces, a moment later. 4 the two copies meet, the later one wins. 5 item B is gone, no error. 6 go back: keep the changes and not only the result. 7 "add B" and "one more A" meet. 8 both copies have A twice and B once.
  - Numbers: 100 ms and 140 ms (6.2).
  - Diagram: none, new. The page has a text block.
  - Same idea: `sync_and_conflict_resolution/`, `case_studies/design_key_value_store.md` (shopping cart), `database/` multi-leader replication. One clip for all.
- **third-region-keeps-writing** (B)
  - Heading: 6.5 Quorum Placement Across Three Regions
  - Idea: with two regions the loss of one stops all writes. A third one keeps them going.
  - Rests on: "losing either region drops the survivor to 1/2 -> NOT a majority -> writes halt"
  - Steps: 1 two regions, each write needs both. 2 one region dies. 3 the other one has 1 of 2, no more writes. 4 go back: add a third region. 5 a write goes to all and waits for the nearer one, 60 to 80 ms. 6 the farther one answers later. 7 one region dies. 8 two of three are left, writes go on and nothing is lost.
  - Numbers: 60 to 80 ms and 70 to 90 ms (6.5).
  - Diagram: replaces the first text block in 6.5, which has a fault (see below).
  - Same idea: `consensus_algorithms/`, `database/` Spanner and CockroachDB, `case_studies/design_payment_system.md`. One clip.

Uses a clip of another page

- 6.1 and 6.6, writes that were not copied yet are lost: **leader-dies-before-the-copy** (`message_queues/`).
- 6.3, split brain: **old-leader-without-majority** (`consensus_algorithms/`).
- 5.2 and 6.7, DNS keeps the old address: **users-leave-one-by-one** (`global_traffic_management/`).
- 10, pitfall 2, a small standby falls too: **next-region-falls-too** (`global_traffic_management/`).
- 14, step 3, a customer moves to another region: **move-tenant-four-steps** (`cell_based_architecture/`).
- 10, pitfall 3: **rest-round-trips-add-up** (`api_design/`).

Stills

- 6.6: a time line of writes with the last three batches. Batch 250 ms, network 80 ms, apply 20 ms, a mark where the region dies, and the 175 writes that are lost.
- 6.7: one stacked bar for the time until a user is served again: find it 90 s, promote 30 s, change DNS 5 s, old answers 30 s or 300 s.

Page faults

- 5.4, quadrant chart: the four labels are in the wrong corners. Mermaid counts from the top right, against the clock. Low loss with high cost is now "Sweet spot", low loss with low cost is "Cheapest, riskiest", and much loss with low cost is "Overpaying for laxity". Right order: 1 overpaying for laxity, 2 expensive insurance, 3 sweet spot, 4 cheapest and riskiest.
- 7: Netflix has the target to "survive the loss of *any two* of the three regions". A Netflix engineer writes: "we only have enough capacity to evacuate one region at a time". Source: opensource.com, "How Netflix does failovers in 7 minutes flat", 2018-04.
- 6.5, first block: each region has "2 votes worth of data". With three copies each region has one vote, and the majority is 2 of 3.
- 8, table, residency for active-passive: "Satisfied only for whichever region is currently active". The standby holds a full copy, so data of the EU is in the US also when the EU region is the active one.
- 4.5 and 8: the RTO of active-active is "detection only". With DNS the users keep the old address until the TTL ends (5.2 and 6.7), here too.
- 10, pitfall 2: the small standby is there "to save ~$14,000/month". Two lines later it costs $14,000, and the full one $70,000. The saving is $56,000.
- 4.8: the geo-partitioned example comes to 1.55x, and the text says that it is inside the range of 2 to 2.5x.
- 14, step 2 and step 6: the goal is an RTO below 30 minutes. The EU part lives in one region without a standby, and only the US failover is tested. By 4.6 (a) the loss of that region can take hours.
- 6.7: with a TTL of 300 s the text says about 450 s, and the table says about 425 s.
- 5.2: Route 53 sends "promote B to primary" to region B. DNS does not promote a database. 6.8 keeps the two apart.
- 1: "Every AWS, GCP, and Azure region has gone down at least once". No source, and it is a claim about all regions.

## observability/observability.md

Clips

- **choose-the-trace-at-the-end** (A)
  - Heading: 4.3, 5.3 and 14, pitfall 2
  - Idea: if you choose at the start which requests to record, you lose the ones that fail. Wait for the end and then choose.
  - Rests on: "Cheap, but you might discard the one trace that turns out to have an error."
  - Steps: 1 many requests start, 1 of 100 is recorded, chosen by chance. 2 one request fails, and it was not recorded. 3 go back: a collector holds the parts of each request for some time. 4 the request ends. 5 failed: keep. 6 slow, more than 1 s: keep. 7 normal: keep 1 of 100. 8 one part comes after 30 s, but the collector waited only 5 s: this trace is lost. 9 it waits 60 s now.
  - Numbers: 1% and 1,000 ms (5.3), 5 s, 30 s and 60 s (14).
  - Diagram: adds to the flowchart in 5.3.
  - Same idea: `devops/observability_tracing_and_otel`, `llm/` tracing. One clip.
- **one-number-through-all-services** (B)
  - Heading: 5.2, 6.4 and 10, War Story 3
  - Idea: each service writes its own log. One shared number makes the lines of one request easy to find.
  - Rests on: "each of the 8 services in the checkout path logged independently, with its own request ID, none of which were shared"
  - Steps: 1 one request goes through several services, each writes a line with its own number. 2 a second request goes through at the same time, the lines mix. 3 which lines belong together? Three hours of search. 4 go back: the first service makes a number and sends it on. 5 each service writes this number. 6 ask for the number: only the lines of one request. 7 one of them took 4,800 ms.
  - Numbers: 3 hours and 12 minutes (10), 4,800 ms (5.2).
  - Diagram: adds to the sequence diagram in 5.2, which has a fault.
  - Same idea: `microservices/` 6.3, `backend/observability_and_monitoring`, `devops/observability_tracing_and_otel`, `spring/`. One clip.
- **one-label-too-many** (B)
  - Heading: 6.5 and 10, War Story 1
  - Idea: labels multiply. One label with the user in it makes a new line of numbers for each user, until the memory is full.
  - Rests on: "Labels do not add to a metric's cost — they multiply it"
  - Steps: 1 one metric, one line. 2 five status codes: 5 lines. 3 twenty endpoints: 100. 4 thirty services: 3,000, no problem. 5 now the user as a label: each new user adds more lines. 6 the memory fills up. 7 after 6 hours the server dies, with all alerts. 8 go back: take the user out, put it into the trace.
  - Numbers: 5, 20, 30, 3,000, 10 million, 6 hours (6.5 and 10).
  - Diagram: none, new.
  - Same idea: `devops/observability_metrics_prometheus`, `case_studies/design_metrics_monitoring.md`, `database/` time series. One clip.
- **two-windows-before-the-page** (B)
  - Heading: 6.3 SLO Burn-Rate Alerting
  - Idea: a short look and a long look must both be bad before somebody is woken up.
  - Rests on: "require BOTH a short window (5m) and a long window (1h) to exceed the burn-rate threshold, to avoid paging on a single brief blip that self-resolves."
  - Steps: 1 an error rate that runs from left to right, with a window of 5 minutes and one of 1 hour. 2 a short peak: the short window is bad. 3 the long window is still good, nobody is called. 4 the peak is over. 5 now the errors stay. 6 the short window is bad, then the long one too. 7 the phone rings.
  - Numbers: 5 minutes, 1 hour (6.3).
  - Diagram: adds to the flowchart in 6.3.
  - Same idea: `devops/` SRE and SLO, `backend/observability_and_monitoring`. One clip.

Stills

- 6.3: a line chart of the error budget that is left, over 28 days. Normal use is empty at day 28, 2x at day 14, 100x after 6.7 hours.

Page faults

- 5.2, sequence diagram: the gateway sends `span_order` to the order service, and the client sends `span_gw` to the gateway. The header carries the span of the sender (6.4, step 3), so the gateway must send `span_gw`. The page also says that the number starts at the gateway and not at the client.
- 5.2, bar chart: "Span Duration" of the gateway is 5 ms and of the order service 12 ms. A span lasts until its children are done, so both are longer than 4,800 ms. The bars show the own time of each service.
- 6.3: "`40.32` budget-minutes spent at ten times the allowed pace". The pace is 100 times. 403 minutes with 10% errors use 40.3 budget minutes.
- 14, decision 1 and the Tradeoffs table: 99.95% for each of the six services "still meets the end-to-end target" of 99.9%. The calculation below gives 99.70%. Each service needs about 99.983%.
- 14, decision 5: two alerts for each of six services and one for the whole checkout are 13, not 14.

## observability/continuous_profiling.md

Clips

- **stacks-become-a-flame-graph** (A)
  - Heading: 6.4 Flame Graph Construction, and 5.1
  - Idea: a clock takes a snapshot of the call stack again and again. Equal stacks merge into one box, and the box gets wider.
  - Rests on: "frames shared by many samples accumulate a high count at that tree position"
  - Steps: 1 a program runs from left to right, functions call other functions. 2 a clock ticks every 10 ms, each tick takes one stack. 3 the stacks stand in the order of time. 4 the order is given up: equal stacks move together. 5 equal boxes that touch melt into one wide box. 6 a wide box is a function that was seen often. 7 the left and right order says nothing about time.
  - Numbers: 10 ms (100 Hz) (6.1), 55%, 30% and 15% (5.1).
  - Diagram: adds to the ASCII flame graph in 5.1.
  - Same idea: `java/` performance and profiling, `go/` pprof, `backend/modern_otel_stack`, `python/` profiling, `rust/` performance. One clip for all.
- **sampler-misses-the-hot-loop** (A)
  - Heading: 6.2 Safepoint Bias
  - Idea: some profilers can look only when the program reaches a safe place. A loop without such a place is never seen, also when it takes most of the time.
  - Rests on: "the profiler is BLIND to it for that entire 50ms window"
  - Steps: 1 a program runs: a hot loop, then a small function. 2 the clock ticks inside the loop. 3 the profiler must wait for the next safe place. 4 it is in the small function, so the sample is counted there. 5 more ticks, always the same wrong answer. 6 the result: the small function looks slow, the loop is not there. 7 go back: note down the place at the moment of the tick. 8 now the loop is the widest box.
  - Numbers: 50 ms (6.2).
  - Diagram: none, new.
  - Same idea: `java/jvm_internals` and JVM performance pages. One clip.

Stills

- 6.3: one request of 250 ms as a bar (50 ms work, 180 ms wait, 20 ms work) with two rows below: what a CPU profile counts (70 ms) and what a wall-clock profile counts (250 ms).

Page faults

- 10, War Story title: the upgrade "Tripled Fleet-Wide CPU Cost". The text says that the new code is 22% of the CPU time. That is 1.28 times the old cost, and the text also says "a low-double-digit percentage increase".
- 5.3 and 6.5: Jackson goes from 25% to 26% and "is not the regression". The page itself warns that a share is relative. If `chargePayment` did not change (30% to 22%), the whole profile is 1.36 times larger, and Jackson takes about 42% more time than before. The example breaks the rule that it must show. Use 25% to about 18%.
- 6.1: 800 samples each second on 8 cores cost 4 ms, and this is divided by one core-second (0.4%). Eight cores have 8,000 ms in each second, so the overhead is 0.05%. If one core is the base, only 100 samples count.
- 6.4, step 4: "its sample count / N, proportional to the parent's width (not the whole tree's width)". A width of count / N is relative to the whole. Both views give the same picture, so the words in brackets are wrong.

## rate_limiting/rate_limiting.md

Clips

- **tokens-fill-the-bucket** (A)
  - Heading: 4 Token Bucket
  - Idea: tokens drop into a bucket at a steady rate. Each request takes one, and the size of the bucket is the largest burst.
  - Rests on: "You can accumulate tokens up to this limit, enabling short bursts of traffic above the average rate."
  - Steps: 1 a bucket for 50 tokens, 10 new ones each second. 2 a request takes one and goes through. 3 a burst of 100 comes when 10 are there: 10 go through, 90 are refused. 4 the bucket is empty. 5 half a second later: 5 tokens, requests go through again. 6 nobody comes, the bucket fills up. 7 at 50 it is full, more tokens fall over the edge. 8 now a burst of 50 goes through.
  - Numbers: 50, 10 each second, 100, 10, 90, 5 (4, the worked example).
  - Diagram: replaces the bar chart, which shows five moments in time next to each other.
  - Same idea: `backend/rate_limiting_in_depth`, `lld/` rate limiter, `llm/token_economics_and_cost_optimization`, `case_studies/design_ad_serving_rtb.md` (pacing). One clip for all.
- **minute-edge-lets-double-through** (A)
  - Heading: 4 Fixed Window Counter, The Boundary Spike Problem, and Sliding Window Counter
  - Idea: a counter that starts again each minute lets twice the limit through at the edge of the minute.
  - Rests on: "If a user sends requests at the very end of window 1 and the very start of window 2, they can effectively double the allowed rate."
  - Steps: 1 a limit of 100 each minute, a counter. 2 100 requests at 00:59, all allowed. 3 01:00, the counter goes to zero. 4 100 more, all allowed: 200 in 2 seconds. 5 go back: a window of one minute that moves with the clock. 6 at 01:00 the 100 from before are still inside: refused. 7 it moves on, the old ones leave little by little. 8 new ones may come in.
  - Numbers: 100, 200, 2 s (4).
  - Diagram: replaces the bar chart "Boundary Spike".
  - Same idea: `backend/rate_limiting_in_depth`, `lld/` rate limiter. One clip.
- **queue-with-a-steady-drain** (B)
  - Heading: 4 Leaky Bucket
  - Idea: requests come in a burst and leave one by one at the same pace.
  - Rests on: "Water (requests) drains at a constant rate regardless of input."
  - Steps: 1 a queue for 20, an exit that lets 5 out each second. 2 20 requests come at once, the queue is full. 3 number 21 is refused. 4 one after the other leaves. 5 the last one waits 4 seconds. 6 a slow trickle comes in: the exit looks the same.
  - Numbers: 20, 5 each second, 4 s (4).
  - Diagram: adds to the flowchart.
  - Same idea: `backend/rate_limiting_in_depth`, `resilience_patterns/backpressure_and_load_shedding.md`. It can also be the second half of tokens-fill-the-bucket.

Uses a clip of another page

- 12, two requests both read 99: **last-item-sold-twice** (`coordination_and_contention/`).
- 6, Concurrency Limiting, 100 requests each second and an endpoint that gets slow: **littles-law-shop** (`capacity_estimation/`).
- 10, pitfall 6, all clients come back at the same time: **retry-storm-with-jitter** (`resilience_patterns/`).

No clip for "each server counts alone": the flowchart shows it.

Stills

- 6, Rate Limiting Dimensions: one request and the four counters that it must pass (address, user, tenant, route), with one of them full.

Page faults

- 8, quadrant chart: the vertical axis goes from "Poor Burst Control" to "Good Burst Control", and the labels say "smooth" below and "bursty" above. Leaky Bucket is at the bottom, as poor burst control, although it removes all bursts. Fixed Window is there too because it lets 2x through. The axis must say one thing, for example "burst that is allowed".
- 6, Concurrency Limiting, Lua code: each new request sets `EXPIRE` again. While the client keeps sending, the key never expires, so a slot of a crashed caller is lost for ever. This is the fault that the text wants to prevent. Stripe keeps a sorted set with one entry for each request and removes entries that are too old before each check. Source: the gist of Stripe's engineer for "Scaling your API with rate limiters" (ptarjan), read on 2026-12-23.
- 14, NGINX code "response wiring": it uses `proxy_set_header`. nginx docs: "Allows redefining or appending fields to the request header passed to the proxied server." The client never sees these headers. It must be `add_header ... always`. Source: nginx.org, `ngx_http_proxy_module`, read on 2026-12-23.
- 14, "Retry-After tells the client 360 ms" and 36 ms. The header takes whole seconds or a date (RFC 9110, 10.2.3), so both must be 1. Milliseconds need another header or the body.
- 14, the Redis cluster: 6 nodes with two copies of each key are 3 primaries, so one key can load one third and not 16.7%. With 6 primaries there are 12 nodes, and the cost doubles to about $1,800. The throughput (6 x 8k) counts 6 primaries, the cost counts 6 nodes.
- 14, same place: "Sharded by API key hash". The key in the code is `rl:<api key>:<endpoint>` without a hash tag, so the endpoints of one API key are on different shards.
- 10, pitfall 3, and 12: a node with a slow clock "grants tokens the bucket shouldn't have", and 14 says that a negative elapsed time will "mint free tokens". A negative elapsed time takes tokens away, and the next request on a fast node gives them back. A test with 0.5 s of skew and the code of the page let exactly 1,000 through each minute. The limit fails only when the code sets a negative time to 0, and then it lets far more than 10% through (2,400 of 2,400 in the test).
- 4, Token Bucket, Cons: "A fully drained bucket gives no signal about how long until next token". 14 computes exactly this time from the shortfall and the rate.
- 14, scale: the peak of 600 is the average of a holiday (50M / 86,400). The peak of that day is higher. `capacity_estimation/` uses a factor of about 3.
- 14: the check must take less than 1 ms, there are 3 datacenters, and all use one Redis. A call to another datacenter takes longer than that. If each one has its own Redis, a client gets three times the limit. The page must say which one it means.

## realtime_updates/realtime_updates.md

Clips

- **missed-messages-after-reconnect** (A)
  - Heading: 6.5, and 10 pitfall 4
  - Idea: after a new connection the client gets only new messages. The ones in between are missing, and nobody sees an error.
  - Rests on: "there's no error, no visible symptom, just a silent hole in what it has"
  - Steps: 1 messages 41 and 42 arrive. 2 the line drops. 3 43 and 44 go by. 4 a new connection, 45 arrives: a hole. 5 go back: the client says "last I saw 42". 6 the server reads 43 and 44 from its log. 7 then live again. 8 the gap is older than the log: load everything new.
  - Numbers: event ids from 41 (5, the SSE diagram), a log of 5 minutes (6.5).
  - Diagram: adds to the SSE sequence diagram.
  - Same idea: `case_studies/design_whatsapp.md`, `case_studies/design_google_docs.md`, `sync_and_conflict_resolution/`, `backend/websockets_and_sse`. One clip.
- **quiet-line-is-cut** (B)
  - Heading: 6.3, and 10 pitfall 2
  - Idea: a balancer cuts a line on which nobody speaks, and both ends still think that it is open.
  - Rests on: "gets silently closed by the LB the moment it decides the connection is idle"
  - Steps: 1 an open line, nobody speaks. 2 the clock of the balancer runs to 60 s. 3 it cuts. 4 both ends still show "connected". 5 a message goes nowhere. 6 go back: a small ping each 20 s sets the clock to zero. 7 the line stays.
  - Numbers: 60 s, 20 to 25 s (6.3).
  - Diagram: none on the page.
  - Same idea: `backend/websockets_and_sse`. One clip.
- **one-comment-one-publish** (B)
  - Heading: 4.3 and 6.7
  - Idea: with one topic for each viewer the producer sends the same comment a million times. With one topic for the event it sends it once.
  - Rests on: "turning a single event into a million redundant publishes instead of one topic-per-entity publish"
  - Steps: 1 one comment, many viewers, some gateways. 2 one topic for each viewer: the producer sends copy after copy. 3 the count runs to 1,000,000. 4 go back: one topic for the event. 5 one publish. 6 each gateway gets one copy. 7 each gateway sends it to its own viewers.
  - Numbers: 1,000,000 against 1 (4.3).
  - Diagram: adds to the flowchart with the bus.
  - Same idea: `case_studies/design_live_streaming.md` (chat). One clip.
- **slow-phone-blocks-all** (B)
  - Heading: 6.6
  - Idea: one client with a bad network stops the loop that serves all clients.
  - Rests on: "Naively blocking the event loop on that one slow write stalls every other connection sharing the loop"
  - Steps: 1 one loop writes to 5 clients in turn. 2 client 3 does not read, its buffer is full. 3 the loop waits there, clients 4 and 5 get nothing. 4 go back: each client has a small queue. 5 the loop puts the message in the queue and goes on. 6 the queue of client 3 is full: the oldest message goes out. 7 all others are up to date.
  - Numbers: none on the page, show 5 clients and a queue of 3.
  - Diagram: none on the page.
  - Same idea: event-loop-freeze (made) shows the loop that stops. This one shows the queue for each client. full-queue-slows-the-sender is the other answer to a full queue.

Uses a clip of another page

- 10, pitfall 1, all clients come back in step: **retry-storm-with-jitter** (`resilience_patterns/`).
- 10, pitfall 6, a phone changes the network: **phone-changes-network** (`load_balancing/`).
- 5, WebTransport: one lost packet stops all streams of a TCP connection. The owner is the HTTP/3 page in `backend/` or `frontend_platform/`.

Stills

- 4: one time line with three rows (short poll each 5 s, long poll, push) and one event. Show when each client sees the event, and the empty answers.
- 6.1: the memory of one connection as a stacked bar, about 150 KB with default buffers against about 12 KB tuned.

Page faults

- 12, "Why can a plain round-robin load balancer break a WebSocket": a WebSocket is one open connection, so all its frames stay on one gateway. AWS: "WebSocket connections are inherently sticky." Only a new connection or a separate HTTP request can land on another gateway. Source: AWS, "Edit target group attributes for your Application Load Balancer", read on 2026-12-23.
- 14, end: with 10 times more viewers the page says "tens of billions of full-payload sends/sec even with the active/passive split applied". 10 M x 2,000 is 20 billion without the split. With 90% passive it is 2 billion.
- 14: 200 million sends each second over 14 to 20 gateways are 10 to 14 million socket writes each second for one gateway. The page never computes this and calls the work not CPU-bound. It needs batches or a sample of the comments. No viewer reads 2,000 comments each second.
- 14, gap fill: "the last 50 comments" are 25 ms of the stream at 2,000 each second. A gap of 3 s has 6,000.
- 14: a Network Load Balancer with sticky routing by connection id. The AWS page for this balancer knows stickiness by source address only, and "Sticky sessions are not supported for TLS or QUIC listeners." Source: AWS, "Edit target group attributes for your Network Load Balancer", read on 2026-12-23.
- 6.8: the table takes daily active users as if all were online at the same time (1,000 users / 5 s = 200 requests each second). It must say "connected users".
- 6.5, code: `readFrom(lastSeq)` sends the last seen event again. It must start after it.
- 4.4 says "Long polling sits outside this ladder entirely", and 13 puts it on the ladder: "short poll, then long poll, then SSE".

## resilience_patterns/resilience_patterns.md

Clips

- **retry-storm-with-jitter** (A)
  - Heading: 5.3, 6.2, and 10 War Story 2
  - Idea: clients that fail together and wait the same time come back together, and the server falls again.
  - Rests on: "fixed 2,000 ms delay  -> all 3,000 retries land in ~the same instant"
  - Steps: 1 3,000 clients, one server. 2 a short failure, all calls fail together. 3 each client waits 2,000 ms. 4 all come back in the same moment. 5 the server falls again, and again. 6 go back: each one picks a random moment. 7 the calls come in as a thin stream, about 2 each ms. 8 the server recovers.
  - Numbers: 3,000, 2,000 ms, 1,600 ms, 1.88 each ms (6.2).
  - Diagram: adds to the sequence diagram 5.3.
  - Same idea: `realtime_updates/`, `long_running_tasks_and_workflows/`, `message_queues/`, `rate_limiting/`, `microservices/`, `backend/` fault tolerance, `spring/` Resilience4j. One clip for all.
- **slow-service-takes-all-threads** (A)
  - Heading: 5.2
  - Idea: one slow service holds all threads of a shared pool, and services that are healthy get none.
  - Rests on: "all 50 threads<br/>stuck waiting"
  - Steps: 1 a pool of 50 threads, three services. 2 recommendations goes from 50 ms to 30 s. 3 its calls keep their threads. 4 more and more threads are stuck, then all 50. 5 checkout is healthy and gets no thread. 6 go back: each service has its own pool. 7 8 threads are stuck, call 9 fails at once. 8 checkout goes on.
  - Numbers: 50 threads, pools of 10, 15 and 8, 50 ms to 30 s (5.2).
  - Diagram: adds to the flowchart 5.2.
  - Same idea: `microservices/` 14 pitfall 2, `backend/` fault tolerance, `spring/` Resilience4j. One clip. long-jobs-fill-the-pool is close, but its fix is a queue.
- **breaker-opens-and-tests** (A)
  - Heading: 5.1 and 6.1
  - Idea: the breaker looks at the last 20 calls. When half fail it stops all calls, and later it lets a few through as a test.
  - Rests on: "sliding window of 20, 50% failure rate, 30s cooldown, 5 trial calls, 80% trial success to close"
  - Steps: 1 a window over the last 20 calls, all good. 2 failures come in, the window moves: 5 of 20. 3 10 of 20: it opens. 4 calls fail at once, the service gets a rest. 5 30 s are over: 5 test calls. 6 4 are good: it closes. 7 the other way: 3 are good, it opens again for 30 s.
  - Numbers: 20, 50%, 30 s, 5, 80% (5.1).
  - Diagram: adds to the state diagram. The states are there, the window is not.
  - Same idea: `backend/` fault tolerance, `spring/` Resilience4j, `microservices/` 6.1. One clip.
- **time-budget-shrinks** (B)
  - Heading: 6.3
  - Idea: a deadline goes with the request and gets smaller at each hop, so that nobody works for a client that left.
  - Rests on: "The critical property is that the budget only ever shrinks."
  - Steps: 1 four services in a row, each waits up to 2 s. 2 the client leaves after 1 s. 3 the services go on, up to 8 s in total. 4 go back: the client sends "1,000 ms". 5 10 ms at the gateway: 990 are left. 6 each hop passes on what is left. 7 the last hop sees that too little is left and stops.
  - Numbers: 2 s, 8 s, 1,000 ms, 990 ms (6.3, 12).
  - Diagram: adds to the sequence diagram in 6.3.
  - Same idea: `backend/` (deadlines in gRPC), `go/` context, `long_running_tasks_and_workflows/`. One clip.

Uses a clip of another page

- 4.9 and 12, shuffle sharding: **shuffle-shard-bad-tenant** (`cell_based_architecture/`).
- 4.7, failover with DNS: **users-leave-one-by-one** (`global_traffic_management/`).
- 6.4, 10 slots at 200 ms: **littles-law-shop** (`capacity_estimation/`).
- 6.5, the queue grows by 600 each second: **full-queue-slows-the-sender** (`resilience_patterns/backpressure_and_load_shedding.md`).
- 6.6, retry budget: **outage-stays-after-the-cause** (same page). The token bucket is **tokens-fill-the-bucket** (`rate_limiting/`).
- 10, War Story 4, a retry charges twice: **idempotency-key-retry** (`api_design/`).

No clip for the flight search in 14: the two flowcharts (before and after) show it.

Stills

- 12, "retry amplification": a tree with 4 levels, one call becomes 3, 9, 27, 81.
- 14: the response of the 6 airlines as bars on one time line. The line "answer goes out" at 2.2 s, with 4 airlines before it and 2 that fail at 0 ms.

Page faults

- 6.6 and 12: "At a 30% error rate with 3 attempts per call" the service gets "~60% more load". If each attempt fails with 30%, the load is 1 + 0.3 + 0.09 = 1.39, so 39% more. 60% is right only when the same 30% of calls always fail.
- 6.5: the caption says that shedding keeps the delay of checkout "in the low tens of ms". The worked example has 50 / 400 = 0.125 s.
- 14, decision 2: "Fast/moderate airlines get a 600ms timeout (comfortably above their 300-800ms p99s, with margin)". 600 is below 750 and 800, so LH and BA lose more than 1% of the good calls. The results then say that "healthy airlines respond within 800ms".
- 10, War Story 2 and 6.2: "roughly 3,000x the normal per-second rate". 3,000 clients with a timer of 30 s send 100 each second. 3,000 in one second are 30 times that.
- 10, War Story 2, fix: `random(1000, 3000)` is called equal jitter. The definition in 4.3 with 2,000 ms gives 1,000 to 2,000.
- 2: with 50 threads, one request each 40 ms and calls of 2 s, the pool is full after 2 s. "under a second" needs one request each 20 ms.
- 6.1: a window of 1,000 calls at 10 each second "needs 100 seconds of sustained failure before the rate even has a chance to cross the threshold". In a total outage half of the window is bad after 500 calls, 50 s.
- 4.9: "every other tenant loses one of its two cells". Of the 28 pairs 1 is the same, 12 share one cell and 15 share none. The text block below shows it right.
- 4.7: "a lower TTL and a faster health check shorten it more than a faster promotion does". In the numbers above it the health check takes 30 s and the promotion 60 s.
- 12, retry amplification: "each of N hops retries up to R times" with R = 3 gives 4 tries for each hop, so 256 calls. 81 is right for 3 tries in total.

## resilience_patterns/backpressure_and_load_shedding.md

Clips

- **full-queue-slows-the-sender** (A)
  - Heading: 6.4, and 10 War Story
  - Idea: a queue without a limit hides "I am full" until the memory is gone. A small queue passes it back to the sender.
  - Rests on: "An unbounded queue in front of a thread pool is not a buffer, it is a way for a latency problem to become a memory problem"
  - Steps: 1 500 requests come in each second, 20 threads keep up. 2 the service behind gets slow: 5 go out each second. 3 the queue grows by 495 each second. 4 after 70 s about 34,650 wait, the memory is full, the process dies. 5 go back: a queue with 200 places. 6 it is full in less than a second. 7 the sender must do the job itself, so it sends no more. 8 the word "full" goes one hop back, the memory stays flat.
  - Numbers: 500, 5, 495, 70 s, 34,650, 200 (10).
  - Diagram: adds to the flowchart 5.1.
  - Same idea: `java/concurrency` (thread pool), `lld/concurrency_patterns` (producer and consumer), `backend/`, `message_queues/`. One clip for all.
- **outage-stays-after-the-cause** (A)
  - Heading: 5.3 and 6.7
  - Idea: the cause is gone, but the server still works on requests that nobody waits for, and each of them comes again.
  - Rests on: "removing the original trigger does not break the cycle"
  - Steps: 1 1,000 requests come in, the server can do 1,200. 2 for 90 s it can do only 600, a queue grows. 3 the wait is longer than 500 ms: callers leave and ask again. 4 the server still does the old requests, for nobody. 5 the cause is gone, it can do 1,200 again. 6 but 2,000 come in now, first tries and second tries. 7 it stays full. 8 throw the old queue away and take fewer second tries. 9 answers are in time, the second tries end.
  - Numbers: 1,000, 1,200, 600, 90 s, 500 ms (6.7). 2,000 is all first tries plus one second try each. See the page fault on 6.7.
  - Diagram: adds to the state diagram 5.3.
  - Same idea: `backend/`, `caching/` (cold cache). One clip.
- **newest-first-when-full** (B)
  - Heading: 5.2 and 6.6
  - Idea: when the queue is longer than the callers wait, oldest first serves only people who left.
  - Rests on: "FIFO spends capacity finishing work nobody is still waiting for, while LIFO spends the same capacity on work that still has a live caller."
  - Steps: 1 200 come in each second, 100 go out. 2 each one waits 3 s, then leaves. 3 oldest first: at 300 in the queue the next one has just left. 4 from now on all work is for nobody. 5 go back: newest first. 6 the one that just came gets its answer. 7 the old ones leave without work.
  - Numbers: 200, 100, 3 s, 300 (6.6).
  - Diagram: replaces the flowchart 5.2, which has a wrong number (see below).

Uses a clip of another page

- 6.1, wait and queue length: **littles-law-shop** (`capacity_estimation/`).
- 4.1 and 6.2, the receive window gets smaller until the sender stops: the owner is the TCP or HTTP/2 page in `backend/`. tcp-congestion-window (made) is a different window.

Stills

- 6.5: a line chart of the limit over 10 windows, from 50 down to 23, with the response time (20 ms, then 80 ms) above it.
- 14: queue length of one pod in the first 2 minutes, with the lines 120 (browse), 240 (cart) and 400 (pay), and the third pod at 90 s.

Page faults

- 6.7: the numbers do not show a loop that keeps itself alive. The policy is one second try. With 1,900 coming in and 1,200 served, 700 fail, then 500, 300, 100, 0. The outage ends by itself after five rounds. A lasting outage needs work that is wasted: the queue is longer than the timeout, so served requests count as failed too. The page must say this and use 2,000 coming in and almost no useful answers.
- 6.1, 10 and 14: the threshold uses the rate of requests that come in. The wait in a queue is its length divided by the rate that goes out. In 14, 240 / 1,600 is 150 ms, not "at most ~120ms". In the War Story, 75 waiting requests at 5 each second are 15 s, not 150 ms, so the check does not protect the SLO in the incident that it was made for. `resilience_patterns.md` 6.5 divides by the service rate, which is right.
- 14: `pay` is refused only when 400 are in the queue. 400 / 1,600 = 250 ms, plus 25 and 30 is 305 ms, above the SLO of 300.
- 5.2, diagram: request 50 "waited 4s, still within deadline", but the caller of request 1 "gave up at 2s". 6.6 uses 3 s. All three must have the same deadline.
- 10: after the fix "queue filled to its bound within the first second", and below "shed threshold (75) triggers a 503 well before the queue's own 200-item bound is even reached". Only one can be right.
- 6.5: "the limit settles at `queue_size / 0.5 = 8`". The builder of the library has `minLimit = 20`, so with default settings it stops at 20. The formula also misses the factor `rttTolerance` (1.5). Source: `Gradient2Limit.java`, Netflix/concurrency-limits, main branch, read on 2026-12-23.

## scalability/scalability.md

Clips

- **login-lost-on-other-server** (B)
  - Heading: 6 Stateless Design Mechanics
  - Idea: a server that remembers its users ties them to itself. With the memory outside, each server can answer.
  - Rests on: "Next request goes to Server B (different server) — session not found — user appears logged out"
  - Steps: 1 a user logs in, server A remembers it. 2 the next click goes to server B: "who are you?". 3 go back: the session goes into a store that all servers share. 4 server B reads it there and answers. 5 server A dies, nobody is logged out. 6 server D joins and works at once.
  - Numbers: none on the page.
  - Diagram: none on the page.
  - Same idea: `load_balancing/` (sticky sessions), `backend/` sessions, `security_and_auth/`. One clip.
- **more-nodes-more-talk** (B)
  - Heading: 6 Why Throughput Stops Tracking Node Count
  - Idea: each new node brings work, but it must also talk to all others. After a point the talk costs more than the node gives.
  - Rests on: "Throughput peaks" and "every node may have to talk to every other one"
  - Steps: 1 one node, no lines. 2 5 nodes, 10 lines. 3 10 nodes, 45 lines, throughput 7.8 times. 4 50 nodes: 18.4. 5 100 nodes: 20.2, the top. 6 200 nodes: 18.3, less than before. 7 go back: groups that do not talk to each other, the lines between them go.
  - Numbers: 7.8, 18.4, 20.2, 18.3 (6). 10 and 45 lines are N x (N - 1) / 2, not on the page.
  - Diagram: adds to the bar chart, which shows the result and not the reason.
  - Same idea: `backend/` (Universal Scalability Law), `cs_fundamentals/`. One clip.

Uses a clip of another page

- 12 and 14 pitfall 3, 1 M clients reconnect: **retry-storm-with-jitter** (`resilience_patterns/`).
- 12, thundering herd on a cache: **cache-stampede-one-refill** (`caching/`).
- 6, sharding: **split-shard-while-live** (`database_sharding/`). Read replicas: **own-write-missing-on-replica** (`scaling_reads_and_writes/`).
- 10, pitfall 3: **one-query-per-row** (`database_design/`).
- 14, bounded queue for each session: **slow-phone-blocks-all** (`realtime_updates/`).

Stills

- 14, pitfall 2: 500,000 members as a grid of dots, 30,000 of them lit. Naive writes against writes to people who are online, 4 s against 0.24 s.

Page faults

- 14, the reconnect code: the cap comes after the random factor. At attempt 6 the delay is 32 to 96 s, cut to 60 s, so 56% of the clients come back at exactly 60 s. At attempt 7 (64 to 192 s) all of them do. The text says "by attempt 6 every client is spread across the 60 s cap window". The cap must come first and the random part last, as in `resilience_patterns/` 4.3.
- 14, same code: it connects first and waits only after an error. So the first wave after a restart has no random wait at all, and the table for attempt 0 (0.5 s to 1.5 s) does not fit the code.
- 14, decisions 2 and 4: "all members of that guild connect to that shard", and "The gateway LB hashes by user_id". A user has one connection and many guilds, so one connection cannot follow both keys. Discord has a session process for each connection that talks to the guild processes, as the note at the top of 14 says.
- 10, pitfall 9: four servers at 500 each carry 2,000, and the peak is 1,700. So this fleet is not "40% short at 8 p.m.". Two servers (580 / 500) would be 41% short.
- 12, "You are given 10 million daily active users": "a fleet sized for the mean is roughly 40% short". With a peak of 3 times the mean it is 67% short.
- 4: "1,700 QPS x 500 KB ~ 850 MB/s ~ 6.8 Gbps sustained". 1,700 is the peak. The sustained rate is 290 MB/s, 2.3 Gbps.

## scaling_reads_and_writes/scaling_reads_and_writes.md

Clips

- **own-write-missing-on-replica** (A)
  - Heading: 6.2, and 10 pitfall 2
  - Idea: a user saves, then reads from a copy that is a little behind, and the change is gone.
  - Rests on: "A user who writes to the primary and immediately reads from a replica can see their own write missing"
  - Steps: 1 one primary, two replicas, all show the old text. 2 the user saves, the primary has the new text at position 748. 3 the page loads from a replica at position 740: old text. 4 go back: after the save the user keeps the number 748. 5 replica 1 is at 740: not this one. 6 replica 2 is at 750: read here, new text. 7 no replica is that far: read from the primary.
  - Numbers: 40 ms behind (6.2). The positions are my example. On the page they are WAL positions such as `0/16B3748`.
  - Diagram: none on the page, the two code blocks only.
  - Same idea: `database/replication_and_high_availability`, `book/` DDIA 05_replication, `cap_theorem/`, `case_studies/design_twitter.md`. One clip. monotonic-reads (made) is its partner: there one reader goes back in time.
- **burst-waits-in-the-queue** (B)
  - Heading: 6.5, and 10 pitfall 5
  - Idea: a queue holds a burst and gives it out slowly. It does not help when more comes in than goes out all the time.
  - Rests on: "Two conclusions follow. First, the queue made the burst survivable; the store never saw more than 80,000 writes/s."
  - Steps: 1 50,000 come in each second, the store takes up to 80,000, the queue is empty. 2 a burst: 200,000 come in. 3 the level rises, the store works at 80,000. 4 after 60 s 7.2 M wait. 5 the burst is over, the level falls. 6 after 240 s it is empty. 7 the other case: 90,000 come in all the time, the level never falls.
  - Numbers: 50,000, 80,000, 200,000, 60 s, 7.2 M, 240 s (6.5). 90,000 is my example for "A >= D".
  - Diagram: none on the page, a text block.
  - Same idea: `message_queues/`, `capacity_estimation/`, `backend/`. One clip.
- **many-likes-one-write** (B)
  - Heading: 6.6
  - Idea: collect the likes of one second in memory and write one sum for each post.
  - Rests on: "50,000 writes/s on 2,000 posts become at most 2,000 writes/s, batched into one transaction."
  - Steps: 1 likes come in for a few posts. 2 each one is a write, they stand in line for the same row. 3 go back: a counter in memory for each post. 4 likes add up there for one second. 5 one write "+25" for each post. 6 the counters go to zero, the next second starts.
  - Numbers: 50,000, 2,000, 1 s (6.6). 25 is the average.
  - Diagram: none on the page.
  - Same idea: `case_studies/design_ad_click_aggregation.md`, `case_studies/design_youtube_upload_pipeline.md`, `stream_processing/`. One clip.
- **cache-refilled-from-old-replica** (B)
  - Heading: 14 Read-Your-Writes for Sellers
  - Idea: the cache is cleared, but the next reader fills it from a copy that is behind, and the old price stays for five minutes.
  - Rests on: "the stale row is then pinned for the full TTL for every viewer"
  - Steps: 1 price 10 in the primary, the replica and the cache. 2 the seller sets 12, the primary has it. 3 the cache is cleared. 4 a reader misses and asks the replica: 10. 5 10 goes into the cache for 300 s. 6 the replica gets 12, the cache still says 10. 7 go back: a note "at least position 748" stays in the cache. 8 the reader takes a source that is that far: 12.
  - Numbers: 300 s, 60 s (14). The prices are my example.
  - Diagram: none on the page.
  - Same idea: stale-set-lease (`caching/`) shows two readers that race. Here one reader and a late replica are enough. If only one is made, make stale-set-lease.

Uses a clip of another page

- 5.4, 6.4, 10 pitfalls 4 and 7, one hot key: **one-key-fills-one-shard** (`database_sharding/`).
- 4.3, single flight: **cache-stampede-one-refill** (`caching/`).
- 10, pitfall 6: **celebrity-fan-out** (`fan_out_and_feeds/`).
- 4.2 W2, one flush for many commits: the owner is the WAL page in `database/`.
- 10, pitfall 3: **cache-gone-small-database** (`cost_aware_architecture/`).

Stills

- 5.3: a funnel with bars to scale: 200,000 at the edge, 92,000 at the app, 3,680 at the database, 1,227 for each replica. It replaces the text block.
- 6.4: writes for each partition as bars, with the limit of 1,000 as a line, for three keys: the date, the customer, the customer with a suffix.

Page faults

- 14, R0: before the change one page costs 9 ms and the primary carries "2,489 pages per second", but the service has "5,000 read QPS" today. That is twice the capacity. If 5,000 counts queries (11 for each page), the plan for 500,000 must use the same unit.
- 14, the fix with the guard key: "the cache cannot pin a pre-edit row". It still can. A reader that looked up the guard before the edit reads the old row, waits, and writes it after the `delete`. The row then stays for up to 300 s. This is the race of stale-set-lease. A version check on `set` closes it.
- 6.1: three replicas are there "so that losing the cache does not send 92,000 QPS at one primary". 92,000 / 3 is 30,667, above the 22,400 that a node can do. It takes five nodes, or the page must say that the rest is shed.

## search_systems/search_systems.md

Clips: none of its own. The moving ideas of this page have an owner already.

Uses a clip of another page

- 6.2 and 10 pitfall 2, a late old update brings a deleted post back: **deleted-row-comes-back** (`data_platform_architecture/`). On this page the mark lives for 60 s and the old update comes at 95 s. The clip can show the timer on the mark.
- 6.4, 45 or 540 shards for one query: **slowest-shard-decides** (`database_sharding/`).
- 6.3 and 10 pitfall 6, a new index while writes go on: **online-table-copy-swap** (`system_migrations/`).
- 6.1, database and index written one after the other: **outbox-one-transaction** (`distributed_transactions/`).
- 6.5, one request for each letter: **answers-wait-at-every-letter** (`case_studies/design_search_autocomplete.md`).

Stills

- 6.7: 20 results before and after the check of rights. 16 are crossed out, 4 are left. Next to it the filter first, and 20 full rows.
- 6.6: two ranked lists with lines to the fused list. C is second in both and wins with 0.03226 against 0.03178.
- 5.2: the seven stages as bars on one time line up to 10 s, for p50 and p99. It replaces the text block.

Page faults

- 6.4, 12 and 14: a window of 90 days normally touches four calendar months, for example September 24 to December 23. That is 60 shards and not 45. At 60 shards about 45% of the queries meet a slow shard (0.99 to the power of 60 is 0.547), the page says 1 in 3. Say "the last three monthly indices", or count 60.
- 14, the filter: a friends-only post matches only when its author is in `friends`. The code does not add the viewer to this list, so users do not find their own friends-only posts. Add the viewer's id.
- 5.2: the total of 9.0 s at p99 is the sum of seven p99 values. Values at p99 do not add up like this, the sum is an upper estimate. Say so, or give the measured total (14 has 6.8 s).

## security_and_auth/security_and_auth.md

Clips

- **fake-site-gets-no-signature** (A)
  - Heading: 4.7 "Why this kills phishing", and 12
  - Idea: a code can be read out to a fake site and used at the real one. A passkey signs the name of the site, so it is no use there.
  - Rests on: "A passkey signature is bound to the origin the browser actually connected to."
  - Steps: 1 a user on examp1e.com, the page looks right. 2 the user types the 6 digits there. 3 the fake site types them at example.com within 30 s: it is in. 4 go back: a passkey for example.com. 5 the fake site asks for a signature, the phone has no key for examp1e.com. 6 nothing to pass on. 7 on example.com the phone signs the question and the name of the site: in.
  - Numbers: 6 digits, 30 s (12).
  - Diagram: none on the page.
  - Same idea: `backend/auth_and_authorization_systems`, `backend/backend_security_owasp`, `frontend_platform/`. One clip.
- **stolen-code-is-useless** (A)
  - Heading: 5.2 and 6.3
  - Idea: another app catches the login code. It cannot use it, because the first app kept a secret.
  - Rests on: "PKCE binds the code exchange to whichever party generated the original `code_verifier`"
  - Steps: 1 the app sends the user to the login. 2 the login sends a code back. 3 a bad app catches it and swaps it for a token. 4 go back: the app makes a secret and sends only its hash. 5 the login keeps the hash. 6 the bad app catches the code again. 7 the login asks for the secret, the bad app has none: refused. 8 the right app sends code and secret, the hash fits, it gets the token.
  - Numbers: none.
  - Diagram: replaces the two sequence diagrams in 6.3, or adds to the one in 5.2.
  - Same idea: `backend/auth_and_authorization_systems`, `spring/spring_security_jwt_oauth`, `fastapi/`. One clip.
- **refresh-token-used-twice** (B)
  - Heading: 5.4 and 6.2
  - Idea: each refresh token works once. When the same one comes a second time, one of the two is a thief, so all are cut off.
  - Rests on: "the server detects two uses of the same token and can revoke the entire session family as a compromise signal"
  - Steps: 1 the user has token 1, a thief has a copy. 2 the user swaps token 1 for token 2. 3 token 1 is crossed out. 4 the thief sends token 1. 5 the server sees it for the second time. 6 it crosses out token 2 too. 7 both are out, the user logs in again.
  - Numbers: 15 min, 30 days (5.4).
  - Diagram: adds to the sequence diagram 5.4.
  - Same idea: `backend/auth_and_authorization_systems`, `spring/`. One clip.
- **blocked-user-still-gets-in** (B)
  - Heading: 6.2
  - Idea: a signed token is good until its time is over, also when the account is closed one minute after the login.
  - Rests on: "their existing access token still works for 14 more minutes"
  - Steps: 1 login, a token with 15 minutes. 2 each server checks only the signature. 3 minute 1: the account is closed. 4 requests still go through, minute after minute. 5 minute 15: the token is over. 6 the app asks for a new one, here the server looks at the account: no. 7 the other way: a session in a store, deleted in minute 1, the next request fails.
  - Numbers: 15 min, 1 min, 14 min (6.2).
  - Diagram: replaces the state diagram in 6.2.
  - Same idea: `backend/auth_and_authorization_systems`. One clip.

Uses a clip of another page

- 5.1, sessions in a shared store: **login-lost-on-other-server** (`scalability/`).

Stills

- 6.4: what a salt does. Two users with the same password, without a salt the same hash twice, with a salt two different ones. One table of known hashes hits both or none.
- 6.5: one large file, its small key and the root key, nested, with the sizes. Show which part a rotation touches.

Page faults

- 6.1: the list and the flowchart check the signature first and the `alg` last. The library needs to know which algorithm is allowed before it checks a signature. In War Story 1 the token passes at the first box because `alg` is `none`. The paragraph above the flowchart says that the verifier decides the algorithm, so it agrees with this order. Put `alg` first in the list and in the flowchart.
- 10, War Story 2: "exposure = 0" and "removes the attack path entirely" are true for the theft of the token only. A script on the page can still send requests while the page is open, and the browser adds the `httpOnly` cookie to them. Say "the token cannot be stolen", and keep the XSS fix as the first step.
- 6.5, 12 and 14: "rotating the CMK only requires re-encrypting the (small) DEKs". In AWS KMS a rotation does not touch the data keys at all. KMS keeps the old key material and opens old data keys with it. The rotation page says that rotation does not re-encrypt data and does not limit the harm of a data key that leaked. Wrapping the data keys again is a separate step (`ReEncrypt`). Source: AWS KMS Developer Guide, "Rotate AWS KMS keys", search result read on 2026-12-23.

## stream_processing/stream_processing.md

Clips

- **watermark-closes-window** (A)
  - Heading: 4.2 and 6.1
  - Idea: events arrive in the wrong order. A line that trails the newest event decides when a minute is counted, and one that comes later corrects the count or goes to a side list.
  - Rests on: "A window `[t, t+size)` is considered **closed** once the watermark passes `t+size`."
  - Steps: 1 events fall on a time axis in the wrong order, the box for 09:03 to 09:04 fills. 2 a line trails the newest event by 30 s. 3 an older event does not move the line. 4 an event from 09:04:35 comes, the line jumps to 09:04:05. 5 the line passed the end of the box: the count goes out. 6 an event from 09:03:50 comes late, the box opens again, a new count replaces the old one. 7 the line passes 09:06, the box is deleted. 8 an event from 09:03:10 comes now and goes to the side list.
  - Numbers: all from the worked example in 6.1 (30 s, 2 min, the five times).
  - Diagram: replaces the text diagram 5.1, which has two faults (see below).
  - Same idea: `case_studies/design_ad_click_aggregation.md`, `data_platform_architecture/` 6.4, `technologies/apache_flink`. One clip.
- **marker-saves-every-state** (A)
  - Heading: 6.2 Checkpointing
  - Idea: a marker flows with the events. Each worker saves its state when the marker passes, so all saved states belong to the same point.
  - Rests on: "each operator snapshots its own state the moment the barrier passes"
  - Steps: 1 events flow through three workers, each has a count. 2 a marker goes in at the source, the source saves its position. 3 the marker reaches worker 1, it saves its count. 4 events behind the marker are counted but are not in the save. 5 the marker reaches the last worker, the save is complete. 6 a worker stops. 7 all go back to the save, also the source. 8 the events behind the marker are read again, the counts are right.
  - Numbers: none, the counts are examples.
  - Diagram: adds to the sequence diagram 6.2.
  - Same idea: `technologies/apache_flink`, `cs_fundamentals/distributed_systems_theory` (Chandy-Lamport). One clip.
- **quiet-partition-stops-the-clock** (B)
  - Heading: 6.1 and 10, "One idle partition freezes the watermark for the entire job"
  - Idea: the job follows its slowest input. One input with no events holds back all windows.
  - Rests on: "one silent partition freezes it for everyone"
  - Steps: 1 four inputs, each with its own line. 2 the job line is at the lowest one, 09:03:40. 3 all move, the job line moves. 4 input 2 gets no more events, its line stops. 5 the others go on, the job line stays. 6 no window closes, all dashboards stop. 7 after 1 minute without events input 2 is left out. 8 the job line jumps to the next lowest, all waiting windows close.
  - Numbers: four times (6.1), 1 minute (`withIdleness` in 6.1).
  - Diagram: none, new. The page has a text block.
  - Same idea: `technologies/apache_flink`.
- **late-event-joins-two-visits** (B)
  - Heading: 4.1, session windows
  - Idea: a visit ends after 30 quiet minutes. A late event in the gap makes one visit out of two.
  - Rests on: "the engine must be able to **merge** two provisional sessions into one"
  - Steps: 1 09:00 opens a visit. 2 09:10 makes it longer, until 09:40. 3 nothing comes, 09:40 passes, the visit ends. 4 10:05 opens a second one. 5 a late event from 09:35 comes. 6 its 30 minutes touch both. 7 one visit from 09:00 to 10:35, the two old results are taken back.
  - Numbers: all from the text block in 4.1.
  - Diagram: replaces the text block.
  - Same idea: `technologies/apache_flink`.

Uses a clip of another page

- 6.3, crash between the two steps of the sink: **coordinator-dies-after-votes** (`distributed_transactions/`) shows the same two steps.
- 6.6 backpressure: **full-queue-slows-the-sender** (`resilience_patterns/backpressure_and_load_shedding.md`).
- 10, a replay doubles the totals: **retry-counts-day-twice** (`data_platform_architecture/`).

Stills

- 5.2: one row of events on a time axis. Under it the four window shapes as boxes over the same events. The flowchart there has no time axis, so the overlap and the gap do not show.
- 6.2: the walkthrough from 100 ms to 850 ms as three channel bars, once with waiting and once without.
- 14: the 200 ms budget as one bar, with the free part.

Page faults

- 5.1: the diagram marks e3 and e5 as "LATE", the text under it says that e3 is on time. The text also computes the line as 09:00 minus 2 minutes. The newest event at that point is e2 with 09:02, so the line is at 09:00.
- 3, 4.2 and 5.1 call the delay of the watermark "allowed lateness". 6.1 says that these are two different settings. Use the name from 6.1, out-of-orderness bound, in the first three places.
- 6.1: "3 of 4 partitions have already advanced 20-40 seconds past it". The window ends at 09:04:00 and the three are at 09:04:05, 09:04:10 and 09:04:20, so 5 to 20 seconds.
- 6.2 and 6.3: a crash before the commit "rolls back to checkpoint N-1", and "between step 2 and step 5" the write is discarded. That is wrong when all workers have confirmed (after step 4). Then checkpoint N is complete, the job restores N, and the sink commits the waiting write. The paragraph above the list says this correctly. Source: Flink blog, "An Overview of End-to-End Exactly-Once Processing in Apache Flink", which says that Flink restores the state that is pre-committed and always issues a commit on restore (search result read on 2026-12-23).
- 6.2, the unaligned walkthrough: the extra records in the snapshot are "A/B records". The marker already passed on A and B. The records that the marker overtook are on C, the slow channel. The sentence before the walkthrough says "on the other channels", which is right. Source: Flink docs, "Unaligned Checkpointing", fetched on 2026-12-23.
- 6.5: "parallelism can scale up to 128 task instances ... with zero state migration". The lines above it show that half of each range moves. Say "with no change to the savepoint".
- 12, sliding window: "maintains one incrementally updated running aggregate". Section 4.1 and 5.2 say that each event goes into N windows, and the Flink docs agree ("elements are assigned to multiple windows"). A window of 5 minutes with a slide of 10 s keeps 30 results at a time.
- 10 and 12: a dropped late event leaves "no metric". The same bullet names the Flink counter `numLateRecordsDropped`. Say "no error, only a counter that nobody watches".
- 14: three reads of 5 ms "in parallel" take about 5 ms and not 15 ms. Then the total is 75 ms and the margin 125 ms. Or the reads run one after the other.
- 14: decision 1 says that the batch job scores flagged transactions again. The fail-open part says that it "re-scores every transaction". Fail-open is safe only with the second version, because a transaction with no score has no flag.

## sync_and_conflict_resolution/sync_and_conflict_resolution.md

Clips

- **cursor-skips-a-late-row** (A)
  - Heading: 5.3 and 6.1
  - Idea: numbers are given out at the start of a write, rows appear at its end. A reader that saves the highest number can miss a row for ever.
  - Rests on: "Numbers are handed out at `t1` and `t2`, but rows become visible at commit."
  - Steps: 1 writer A takes number 41 and works. 2 writer B takes 42 and is done first. 3 the phone asks for all after 40 and gets 42. 4 it saves 42. 5 now A is done, 41 appears. 6 the phone asks for all after 42: nothing. 41 never arrives, no error. 7 go back: a writer must hold the counter until it is done. 8 B waits for A. 41 appears, then 42. 9 the phone gets both.
  - Numbers: 40, 41, 42 (5.3).
  - Diagram: replaces the text diagram 5.3.
  - Same idea: `database/` (outbox polling, sequences), `data_platform_architecture/` (loads by `updated_at`), `case_studies/design_offline_first_notes_sync.md`. One clip.
- **my-edits-stay-on-top** (A)
  - Heading: 2, 5.1 and 6.3
  - Idea: the device keeps the confirmed data and the own changes in two layers. New data goes under the own changes and does not overwrite them.
  - Rests on: "When a pull changes `base`, the pending changes are applied again on top."
  - Steps: 1 bottom layer: a card, title "Trip", grey. 2 offline the user makes it red: a note in the top layer, number 7. 3 the screen shows both layers together: "Trip", red. 4 the network is back, the server has a new title "Trip to Rome". 5 the bottom layer is replaced, the top layer stays: "Trip to Rome", red. 6 change 7 goes to the server. 7 the server sends the card with red and says "7 is done". 8 the top layer is empty, the screen did not flicker.
  - Numbers: 7 (5.2). The card is an example.
  - Diagram: adds to the flowchart 5.1.
  - Same idea: `case_studies/design_offline_first_notes_sync.md`, `react/` (optimistic updates), `frontend_platform/`. One clip.
- **two-moves-make-a-loop** (B)
  - Heading: 10, "Concurrent moves create a cycle", and 12
  - Idea: two moves that are fine alone can cut a part of the folder tree off when they meet.
  - Rests on: "Together they form a loop that is connected to nothing."
  - Steps: 1 a tree with folders A and B. 2 the laptop is offline and moves A into B. 3 the phone is offline and moves B into A. 4 both sync, both moves are applied. 5 A is in B and B is in A, the pair hangs free, the files are gone from the tree. 6 go back: the server takes one move at a time. 7 A into B: fine. 8 B into A: A is already below B, refused, the phone gets the tree of the server.
  - Numbers: none.
  - Diagram: none, new.
  - Same idea: `case_studies/design_google_drive.md`. One clip.

Uses a clip of another page

- 5.2, one edit and one lost answer: **idempotency-key-retry** (`api_design/`). Here the key is a number for each device.
- 5.5, the device comes back and asks from its last number: **missed-messages-after-reconnect** (`realtime_updates/`).
- 6.5, a delete is forgotten before all devices saw it: **missed-delete-comes-back** (`failure_detection_and_membership/`). The cure is different here: the server refuses the old bookmark and the device loads everything again.
- 6.6, labels on two devices: **two-regions-edit-one-cart** (`multi_region_and_data_residency/`).
- 10, a phone with a wrong clock wins: **last-write-wins-clock** (`time_clocks_and_ordering/`).

Stills

- 6.2, the epoch: a line of numbers with 850 (server after the restore), 900 (bookmark of the device) and the writes 851 to 900 that the device never asks for.
- 4.4, "read badly": two sentences typed at the same place, and the mixed result letter by letter against the result that keeps each sentence together.

Page faults: none found. The sync code, the lock rate and the lease numbers agree with the text.

## system_migrations/system_migrations.md

Clips

- **online-table-copy-swap** (A)
  - Heading: 4.4, 5.3 and 6.1
  - Idea: a table is copied while users write to it. The copy holds a page for a moment and writes it late, so each row needs a version.
  - Rests on: "The backfill held old data for a moment and wrote it late."
  - Steps: 1 the old table is live, the new one is empty. 2 first the stream of changes is switched on. 3 the copy reads a page: order 2 is "placed", version 1. 4 order 2 ships, version 2 goes through the stream to the new table. 5 now the copy writes its page: "placed" replaces "shipped". 6 go back: a row takes only a higher version. 7 version 1 comes late and is refused. 8 the copy ends, both tables are equal. 9 the name points to the new table.
  - Numbers: order 2, versions 1 and 2 (5.3).
  - Diagram: replaces the sequence diagram 5.3.
  - Same idea: `search_systems/` 6.3, `database_design/` 14, `database/database_migrations_zero_downtime`, `database/case_studies/design_10tb_table_migration`. One clip.
- **no-way-back-after-the-switch** (B)
  - Heading: 2, 6.5 and 12
  - Idea: after the switch each new write exists in the new system only. A copy in the other direction keeps the way back open.
  - Rests on: "does the old system have every write that the new one accepted?"
  - Steps: 1 writes go to the old system, the new one follows. 2 the switch: writes go to the new one. 3 orders 101, 102 and 103 are in the new one only. 4 a fault shows up, back to the old one. 5 three orders are missing. 6 go back to the switch: now changes flow from new to old. 7 the same fault. 8 stop writes, let the last changes go over, switch back. Nothing is missing.
  - Numbers: none on the page, the orders are examples.
  - Diagram: adds to the state flowchart 5.1.
  - Same idea: `database/database_migrations_zero_downtime`, `devops/` (rollback). One clip.
- **old-system-loses-one-route-at-a-time** (B)
  - Heading: 4.2 Strangler fig
  - Idea: a gate in front of the old system sends one route after the other to the new one. Each step can be taken back.
  - Rests on: "puts a proxy or interface in front of the old system and moves one capability at a time"
  - Steps: 1 all requests go to the old system. 2 a gate comes in front, nothing else changes. 3 the first route goes to the new system. 4 it has a fault, the gate points it back. 5 fixed, it moves again. 6 more routes move. 7 a nightly report still comes in at the side, not through the gate. 8 it moves too, the old system gets no calls and is deleted.
  - Numbers: none.
  - Diagram: none, new.
  - Same idea: `microservices/`, `backend/` (service extraction), `database/case_studies/design_monolith_to_polyglot_migration`. One clip.

Uses a clip of another page

- 5.4 and 6.4, short stop, last changes, switch: **split-shard-while-live** (`database_sharding/`).
- 4.3, first row, the app writes to both stores: **outbox-one-transaction** (`distributed_transactions/`).
- 4.6, one customer at a time: **move-tenant-four-steps** (`cell_based_architecture/`).
- 12, a server with an old flag still writes: **lock-pause-fencing-token** (`coordination_and_contention/`).

Stills

- 6.4: two bars for the write pause, 3 s with a lag of 5 s and 2 minutes with a lag of 10 minutes.
- 6.2: how many clean comparisons a claim needs, 30,000 and 3,000,000, on a time line of 25 minutes and 42 hours.

Page faults

- 14: a reverse sync of 14 days "covers two weekly cycles and one month-end run". A period of 14 days holds a month end only in about half of the cases. Say "chosen so that it includes a month end", or make it longer.

## time_clocks_and_ordering/time_clocks_and_ordering.md

Clips

- **last-write-wins-clock** (A)
  - Heading: 5.1
  - Idea: the write with the higher time stamp wins. When one clock is fast, the older write wins and the newer one is lost.
  - Rests on: "Every replica converges — on the wrong value."
  - Steps: 1 two servers, the clock of A is 120 ms fast. 2 the user saves "Old St" on A, it gets the stamp .120. 3 50 ms later the user saves "New St" on B, stamp .050. 4 the servers exchange their values. 5 each keeps the higher stamp: .120. 6 both show "Old St". The new address is gone, no error. 7 go back: the row has a version. 8 the second write is based on version 1 and makes version 2. 2 wins, clocks play no part.
  - Numbers: 120 ms, 50 ms and the stamps (5.1).
  - Diagram: replaces the sequence diagram 5.1.
  - Same idea: `cap_theorem/`, `sync_and_conflict_resolution/`, `database/` (Cassandra), `case_studies/design_key_value_store.md`. One clip.
- **vector-clock-conflict** (A)
  - Heading: 4.4 and 6.2
  - Idea: each server counts its own changes. By comparing the counts, a reader sees that neither of two versions knew of the other, and keeps both.
  - Rests on: "Comparing two vectors tells you exactly one of three things"
  - Steps: 1 a cart with one item, count A1 B0. 2 both servers have it. 3 the line between them is cut. 4 server A adds milk: A2 B0. 5 server B adds bread: A1 B1. 6 the line is back, compare: A is higher here, B is higher there. 7 neither saw the other, so both stay. 8 the app joins them: milk and bread, A2 B1. 9 the joined one is higher in both, the two old ones go.
  - Numbers: examples in the form of 6.2. The page has a run with three processes in 5.2.
  - Diagram: adds to the text diagram 5.2.
  - Same idea: `cap_theorem/`, `case_studies/design_key_value_store.md`, `cs_fundamentals/distributed_systems_theory`, `database/`. One clip. **two-regions-edit-one-cart** shows how to join, this one shows how to notice.
- **commit-waits-for-the-clock** (A)
  - Heading: 4.6, 5.3 and 6.4
  - Idea: the clock says "between here and here". The database takes the latest value as the stamp and waits until this time is surely over.
  - Rests on: "Commit wait converts clock uncertainty directly into write latency."
  - Steps: 1 true time runs on a line. 2 the clock shows a band of 7 ms to each side. 3 a write takes the right edge as its stamp. 4 the band moves on, the write waits. 5 the left edge passes the stamp, about 14 ms later. 6 "saved". 7 the next write starts now, on any server its stamp is higher. 8 the same with a band of 250 ms: half a second for each write.
  - Numbers: 7 ms, 14 ms, 250 ms, 500 ms (5.3).
  - Diagram: replaces the text diagram 5.3.
  - Same idea: `database/` (Spanner), `cs_fundamentals/distributed_systems_theory`. One clip.

Uses a clip of another page

- 10, an id generator when the clock steps back: **id-clock-steps-back** (already made).
- 10, a cancel overtakes the create on another partition: **same-key-same-partition** (`message_queues/`).
- 6.6 and 14, a late event finds a higher rank: **deleted-row-comes-back** (`data_platform_architecture/`).
- 10, a lease on a slow clock: **lock-pause-fencing-token** (`coordination_and_contention/`).

Stills

- 4.5 and 6.3, hybrid clock: two servers, the receiver is 3 s slow. Its stamp takes the time of the message and adds one to the small counter. The page has no diagram for this clock.
- 7, leap second: true time, the step and the smear from noon to noon on one chart, with the gap of half a second in the middle.
- 6.5: the 500 ms window above the time of a read. One value under it, one in it, one above it, and what the read does with each.

Page faults

- 14: the incident says "Every replica agreed the order was CANCELLED". Root cause 1 says that the CANCELLED write lost against PAYMENT_CAPTURED. Then the replicas agree on PAYMENT_CAPTURED. Say that some orders lost the cancel and others lost the event.
- 14: the comment "terminal states cannot be overwritten" does not hold. CANCELLED has rank 90 and SHIPPED has 95, so a late SHIPPED replaces CANCELLED. Say what a shipped event on a cancelled order must do.

## case_studies/case_studies.md (index)

Clips: none, a page of links.

Stills: none, the dependency map is there.

Page faults

- Dependency map: "Every arrow points forward", but Twitter points to Notification System, which comes before Twitter in the Stage 1 table. Turn the arrow or change the order.

## case_studies/design_ad_click_aggregation.md

Clips: none of its own. The page applies the ideas of `stream_processing/`.

Uses a clip of another page

- 3 (text diagram), 4.2, 4.3 and War Story 2: **watermark-closes-window** (`stream_processing/`). The evening wave of late phone clicks is a good second example for its caption.
- 4.1 and War Story 1, the same event twice: **crash-before-offset-saved** (`message_queues/`).
- 4.5, unique users in fixed memory: the HyperLogLog clip belongs to `cs_fundamentals/probabilistic_and_streaming_structures`, which explains the registers. This page explains only the merge.

Stills

- 4.3: one hour, three views, one line each over time. Pulse after a minute, corrected after 15 minutes, billing the next morning, and how the number rises.
- 4.8: three overlapping circles for the regions, with 98,500, 61,200 and 142,000 users. The sum is 301,700, the union 292,700.

Page faults

- 3: the diagram takes the watermark as "now" minus 2 minutes. The code in 4.2 and the text in 4.3 take the newest event time minus the delay. `stream_processing/` 5.1 says that the first form is wrong. Change the diagram.
- 9, War Story 1: two tasks owned the same partition at the same time and each counted the event. The fix is a cache inside each task ("per stream task" in 7). Two separate caches do not see each other's events, so this fix does not stop this fault. It needs a shared store, or state that moves with the partition and a fence for the old owner.
- 1 and 4.3: "10-60 seconds" for the pulse view. A window of one minute that is sent out 30 s after its end shows a click after 30 to 90 s. Send early results, or change the target.
- 10: hourly rollups are "50-100 GB/month". The minute rollups are 2.9 TB each day, and one sixtieth is about 48 GB each day, so about 1.5 TB each month. Daily rollups are about 2 GB each day and not "low single-digit GB/year".
- 10, HyperLogLog: "low millions of sketches" for a day of hourly data. The page has 20 million keys that are not zero in one minute, so an hour has at least 20 million keys. At 12 KB that is 240 GB for each hour.
- 4.7: each row of the minute table has a sketch of 12 KB. Section 2 counts 100 bytes for a row, and section 10 says that sketches are not kept for minutes.
- The expected gap between stream and batch is 1 to 5% (Intuition), under 2 to 3% (1), 1 to 2% (8) and 1 to 3% (11). Use one number.

## case_studies/design_ad_serving_rtb.md

Clips

- **hold-money-until-the-bill** (A)
  - Heading: 4.4 and 4.5
  - Idea: a bill comes minutes after the bid. A budget that counts only bills spends too much, so the money is set aside at the bid.
  - Rests on: "It makes the total correct when it is read, but the wins that are not billed yet are not in it."
  - Steps: 1 a campaign has $1,000 left. 2 its ads win auctions, the bills are under way. 3 the counter shows money left, so it bids on. 4 the last bills come in: $120 too much. 5 go back: a server gets a part of the budget as its own. 6 for each bid it sets the full price aside. 7 lost bid: the money comes back. 8 bill: the money is booked. 9 nothing free is left: it stops, and the bills under way are covered.
  - Numbers: $1,000, 400 wins a second, $5 for a thousand, 60 s late, $120 (4.4).
  - Diagram: adds to the state diagram in 4.5.
  - Same idea: `design_digital_wallet.md`, `design_hotel_reservation.md` (hold, release, confirm), `fintech/` (card authorization and capture). A second clip there can stay away.
- **auction-ends-without-the-slow-one** (B)
  - Heading: 4.1 and 6
  - Idea: the auction takes the answers that are there at the deadline. The slow bidder is left out and gets fewer requests.
  - Rests on: "keep what arrived before the deadline and cancel the rest"
  - Steps: 1 one page asks, four bidders get the request. 2 A answers after 10 ms, B after 20, C after 25. 3 D does not answer. 4 without a deadline the page waits 900 ms. 5 go back: at 100 ms the door closes. 6 C wins, the ad shows. 7 D comes too late, its answer is thrown away. 8 the next request goes to A, B and C, D gets few.
  - Numbers: 10, 20, 25, 900 and 100 ms (code in 4.1).
  - Diagram: adds to the sequence diagram in 3.
  - Same idea: `backend/` tail latency and fan-out, `database_sharding/` (**slowest-shard-decides** shows only the wait).

Uses a clip of another page

- 4.7, five tabs read the same count: **last-item-sold-twice** (`coordination_and_contention/`).
- 4.8, the same notice twice: **idempotency-key-retry** (`api_design/`).

Stills

- 4.3: four prices on a scale, $1.00, $0.90, $0.80 and the floor $0.85, with the price that the winner pays in a first-price ($1.00) and in a second-price auction ($0.91).
- 2: the latency budget of 200 ms as one bar, and under it the 120 ms of the bidder with its 50 ms of work.

Page faults

- 2, Money: "This is why §4.7 exists" about counting errors in bills. 4.7 is frequency caps. The bill is 4.8, From Notice to Bill.
- 4.1 and 10 (small): a bidder "receives 200,000 requests per second". By the table in 2 each request goes to 15 of the 60 bidders, so an average bidder gets 50,000. Say that this is a bidder which is always asked. The other sums in 2 and 10 are right.

## case_studies/design_digital_wallet.md

Clips

- **top-up-spent-before-it-arrives** (B)
  - Heading: 4.4 and 9, War Story 3
  - Idea: the wallet shows the money before the bank has sent it. If it is spent in between and the bank then says no, the wallet service pays.
  - Rests on: "initiate a $1,000 ACH top-up from a bank account with a $40 balance"
  - Steps: 1 bank account $40, wallet $0. 2 "add $1,000": the wallet shows $1,000 at once. 3 the owner sends $1,000 to a second wallet, and from there it goes out. 4 two days later the bank answers: not enough money. 5 a new entry takes $1,000 back, the wallet is at minus $1,000 and nobody pays. 6 go back: a new account gets only $100 early. 7 this $100 may not go to a new receiver before the bank says yes. 8 the bank says no: the loss is $100 at most.
  - Numbers: $1,000, $40, $100, 2 to 3 days (War Story 3).
  - Diagram: adds to the flowchart in 4.4.
  - Same idea: `fintech/wallets_stored_value_and_payouts`. One clip.
- **many-senders-three-tries** (B)
  - Heading: 9, War Story 1, and 4.3
  - Idea: when many writers want one row, only one wins each round and the rest try again. With three tries most of them fail, and a queue is better.
  - Rests on: "a large fraction of requests **exhausted all retries and threw `TransferContentionException`**"
  - Steps: 1 eight payments from one wallet, all read version 7. 2 one wins, the version is 8, seven try again. 3 one wins, six try again. 4 one wins, five have no try left: failed. 5 the users press again, the crowd grows. 6 go back: the eight stand in a line. 7 one after the other goes through, none fails.
  - Numbers: 3 tries and version 7 (4.1, 4.3). Eight is an example, 3 of 8 follows from the rule. The story has 2,000 a second, the queue does 125 to 330.
  - Diagram: adds to the first sequence diagram in 4.3.
  - Same idea: `coordination_and_contention/` 6.2, `database/` (optimistic locks under load). One clip.

Uses a clip of another page

- 4.3, two debits of one wallet: **version-check-and-retry** (`event_sourcing_cqrs/`).
- 4.2 and War Story 2, the same payment twice: **idempotency-key-retry** (`api_design/`).
- 4.4, a row and its message in one transaction: **outbox-one-transaction** (`distributed_transactions/`).
- 5, transfer over two shards: **saga-undoes-backwards** (`distributed_transactions/`).

Stills

- 4.1: the ledger after the two transfers of 4.3 as a table with four rows (wallet, debit or credit, amount, balance after: 50, then 20 for Alice), with the sum of zero for each transfer. The page has only the SQL.
- 4.4: a time line of one top-up: credit at 0, "no money" answer by the second banking day, "not my order" answer up to 60 days.

Page faults

- 4.1: `transfer()` debits the sender first and credits the receiver second, with no fixed order of rows. Alice to Bob and Bob to Alice at the same time each hold one row and wait for the other. The database then ends one of them with a deadlock error, and the retry loop does not catch it. 4.3 says of this way "there's nothing to block". Fix: update the two rows in the order of `wallet_id`. Source: PostgreSQL documentation, "Deadlocks" (the best defense is a consistent order), and the page's own link to `PaymentProcessor.md` ("per-account locks in id order").
- 4.1, 4.4 and 11: `CHECK (balance_minor >= 0)` is said to be "relaxed for `REVERSAL` entries". The rule sits on `wallets`, which has no entry type, so the update to a negative balance always fails. Fix: `CHECK (balance_minor >= 0 OR status = 'FROZEN')`.
- 4.2: claim, `transfer` and `complete` are three steps. If the server stops after `transfer`, the key stays IN_PROGRESS and each retry gets 409, though the money moved. Write the result of the key in the same transaction as the transfer, or let an old claim be looked up by its transaction.
- 3 against 4.4: a top-up "writes a `PENDING` ledger entry" against "no ledger entry yet".
- 4.1 and 11 against 4.4: withdrawals are "single-sided", but 4.4 credits a `PENDING_WITHDRAWALS` account, which is the second side.
- 10: the shard is `hash(wallet_id) % 64`, and the figure gives 80% on the same shard with the same formula. The text above says that this formula gives 1.6%. The hint for the place needs a map from wallet to shard.
- 4.3, second diagram: the event goes "outbox to Kafka", but the code in 4.1 writes no outbox row.

## case_studies/design_distributed_cache.md

Clips

- **one-hot-key-many-copies** (A)
  - Heading: 4.5 Hot Keys, and 2, Hot-Key Skew
  - Idea: one key lives on one server, so more servers do not help it. Copies near the readers do.
  - Rests on: "A hot key cannot be fixed by adding nodes, because consistent hashing deliberately keeps a key on one owner."
  - Steps: 1 many keys, all servers have even bars. 2 one post goes viral, 180,000 reads a second for one key. 3 its server is over its network limit, and the other keys on it are slow too. 4 more servers come in, nothing changes. 5 go back: each app host keeps the value for one second. 6 now each host asks once a second: 5,000. 7 still too much? eight copies on eight servers, a reader takes any. 8 a delete must remove all eight.
  - Numbers: 180,000, 29 of 25 Gbps, 5,000 hosts, 1 s, 8 copies (2, 4.5).
  - Diagram: none, new.
  - Same idea: `caching/`, `design_twitter.md`, `design_leaderboard.md`. **one-key-fills-one-shard** (`database_sharding/`) is the same start for writes, its fix is to cut the key into parts. Keep both.
- **delete-lost-in-the-failover** (B)
  - Heading: 4.4, 4.7 and 9, War Story 2
  - Idea: the main copy says yes to the delete and dies. The second copy never heard of it and serves the old price.
  - Rests on: "The delete reached the shard's primary, which acknowledged it and failed 300 ms later before replicating it."
  - Steps: 1 price 49 in the database and in both cache copies. 2 the price changes to 39 in the database. 3 the delete reaches the main copy, "done". 4 it dies before it tells the second one. 5 the second one takes over with 49. 6 readers see 49 for 6 hours. 7 go back: a reader of the database log sends the delete again after 200 ms. 8 49 is gone, the next reader loads 39.
  - Numbers: 49, 39, 300 ms, 6 hours, 200 ms (War Story 2).
  - Diagram: none, new.
  - Same idea: **leader-dies-before-the-copy** (`message_queues/`) loses a message and nothing brings it back. If only one is made, make that one.
- **moved-or-only-ask** (B)
  - Heading: 4.2, Redirect handling during slot migration
  - Idea: while a slot moves, some of its keys are at the old server and some at the new one. "Ask there" is for one question, "moved" is for good.
  - Rests on: "must not update its slot map on an `ASK` (only on `MOVED`, which means the move is final)"
  - Steps: 1 slot 8 is on A, the client's map says A. 2 the keys go to B one by one. 3 the client asks A for a key that is still there: answer. 4 it asks A for a key that has gone: "ask B". 5 it asks B this one time, its map stays at A. 6 the last key goes, the slot is B's. 7 it asks A: "moved to B". 8 it changes its map and asks B from now on.
  - Numbers: slot 8 (4.2).
  - Diagram: none, new.
  - Same idea: `database/redis_internals` (the owner, if it makes one).

Uses a clip of another page

- 4.6, failure 1: **cache-stampede-one-refill** (`caching/`).
- 4.6, failure 2 and the fill token: **stale-set-lease** (`caching/`). The steps are the same as in the sequence diagram here.
- 4.6, early refresh: **early-refresh-by-chance** (`caching/`).
- 4.10, delete before the copy is there: **cache-refilled-from-old-replica** (`scaling_reads_and_writes/`). Same fault, times here 80 ms and 600 ms. The fix here is to delete after the local copy has the change.
- 4.1: **ring-one-server-leaves** (made, `consistent_hashing/`).
- 4.2, 59 of 85 servers: **slowest-shard-decides** (`database_sharding/`).

Stills

- 4.9: hit ratio over time for two moves: 15% of the keys at once, and steps of 1% that wait until the ratio is back. With the database load of 2.7M against the budget.
- 4.4: what a lost `set` and a lost `delete` cost: one more miss, and a wrong value until the TTL ends.

Page faults

- 4.3 against 9, War Story 1: the 50 million keys "all expire in the same second", with a link to the story. In the story they were written over 20 minutes and go out at 42,000 a second.
- 9, War Story 2: "about 1 in 85 product pages (the keys on that shard)" could show a wrong price. Only prices that changed in the 300 ms before the crash lost their delete. The other keys on the shard are right. The orders in the story need another cause or a longer gap.
- 4.5 and 10: "5,000 reads/sec" for a hot key counts one copy for each host. In 2 each host has 8 worker processes, and 3 puts the near cache "in-process". That gives 40,000 a second. It is right only if the router on the host keeps the copy.
- 4.1, `HashSlot.main`: the last line compares `slotFor("foo{}{bar}")` with itself, so it is always true. Compare it with `crc16` of the whole key.
- 2, Hot-Key Skew: the average stays "near 15% utilization". The network is at 1.5 of 25 Gbps, 6%. The Intuition says 20%.
- 4.7: "2M deletes/sec tier-wide". In 2 this number is sets and deletes together.

## case_studies/design_distributed_job_scheduler.md

Clips

- **timer-wheel-turns** (B)
  - Heading: 4.1 The Due-Job Scan
  - Idea: jobs lie in the slots of a ring by their due time. A hand moves one slot for each tick and starts what lies there, so nobody searches a list.
  - Rests on: "a background thread advances a pointer once per tick, firing whatever lands in the current bucket"
  - Steps: 1 a ring with 12 slots, the hand at 0. 2 a job due in 3 ticks goes into slot 3, one step. 3 two more jobs go into slots 5 and 9. 4 the hand moves, slots 1 and 2 are empty. 5 slot 3: the job starts. 6 a job due in 14 ticks goes into slot 5 with "one more round". 7 the hand passes slot 5: the first job starts, the second one waits a round. 8 the process stops: the ring is gone, so the list must also be on disk.
  - Numbers: 12 slots and the times are examples. The cost of one step for insert and tick is on the page.
  - Diagram: none, new.
  - Same idea: `design_online_auction.md` (close timers), `message_queues/` (delayed messages), `backend/`. One clip.
- **clock-change-moves-the-job** (B)
  - Heading: 9, War Story 1
  - Idea: "24 hours later" is not "2 o'clock tomorrow" on the night when the clocks change.
  - Rests on: "computed a `nextRunAt` that landed at 3:00 AM local instead of the intended 2:00 AM"
  - Steps: 1 two time lines, one runs evenly, below it the clock in the town. 2 the job runs at 2:00, next run is 24 hours later. 3 in the night of the change the town clock jumps from 2:00 to 3:00. 4 24 hours later the town clock says 3:00. 5 the next day also 3:00, and so on until autumn. 6 go back: ask for the next 2:00 in this town. 7 in the night of the change there is no 2:00, it runs once at 3:00. 8 the day after: 2:00 again.
  - Numbers: 2:00 and 3:00 (War Story 1).
  - Diagram: none, new.
  - Same idea: `java/` date and time page, `time_clocks_and_ordering/`. One clip.

Uses a clip of another page

- 4.2, two schedulers see the same due job: **last-item-sold-twice** (`coordination_and_contention/`), the same gap between look and act.
- 4.2, pause and token 42 against 43: **lock-pause-fencing-token** (`coordination_and_contention/`).
- 4.1, scanners pass locked rows: **workers-skip-locked-rows** (`coordination_and_contention/`).
- 9, War Story 3: **retry-storm-with-jitter** (`resilience_patterns/`).
- 9, War Story 4: **lease-ends-before-the-job** (`long_running_tasks_and_workflows/`).

Stills

- 2: due jobs for each minute of one hour as bars, 352,500 at minute 0 against 29,400 on average.
- 4.4: a small graph for one run date, two extract jobs that lead to `daily_report`, with the four answers (wait, ready, skip, alert). The page has only the code.

Page faults

- 4.2, `acquireLease`: "Acquires or renews", and each success adds 1 to the token, also a renewal by the same owner. Jobs that this owner claimed a moment before still carry the old number, so its own `recordExecutionStart` is refused. The comment there says "its token still equals the current one". Add 1 only when the owner changes.
- 4.1 and 4.2: the claim moves `next_run_at` and commits, but writes no execution row. If the node stops, or is refused by the token, before `recordExecutionStart`, no other node sees this firing again. 1 says "never silently dropped", and the state diagram has a row in state CLAIMED. Insert that row in the transaction of the claim.
- 4.1, `DueJobScanner`: `pollOwnedPartitions` calls `claimDueJobs` on the same object, so `@Transactional` has no effect and the row locks end with the select. The returned list is also thrown away. Source: Spring Framework reference, "Using @Transactional" (self-invocation).
- 9, War Story 1, and 11: the broken code adds 24 hours to an `Instant`. That moves the local time by one hour. It can not fire twice or leave a day out, as the text says for autumn. Those faults come from code that asks for the local time without a rule for the missing and the double hour.
- 10, table: a lost node means a gap of "the lease TTL (15s) plus one rebalance interval", called "well inside the missed-execution SLO". The goal in 1 is 5 seconds.
- 2 against 10: the peak is gone "within a couple of poll cycles" against "roughly 60-90 seconds". Hourly jobs are all due at second 0, so 1,377 in each partition at 500 for each poll need three polls. The last 27% start after 4 to 6 seconds, over the 5 seconds for p99.
- 4.4, `checkReadiness`: the wait of 2 hours starts at midnight UTC. A job due at 9:00 whose upstream job has no row yet gives TIMEOUT_ALERT at the first look. Count from the due time of the job.

## case_studies/design_distributed_message_queue.md

Clips

- **rebalance-stops-the-group** (A)
  - Heading: 4.4 Consumer Groups and Partition Rebalancing, and 9, War Story 1
  - Idea: when one reader leaves, the old way takes all partitions from all readers. The new way moves only what must move.
  - Rests on: "the other ~90 partitions never stop being processed"
  - Steps: 1 four readers, eight partitions, two for each, all work. 2 one reader restarts. 3 the old way: all eight are taken away, nobody reads. 4 all eight are given out again, work goes on. 5 the next one restarts before it is calm: all stop again, the unread messages pile up. 6 go back: the new way takes only the two of the reader that left. 7 the other six never stop. 8 with a fixed name for each reader, a quick restart moves nothing.
  - Numbers: the page has 96 partitions and 16 readers, about 6 move against 96. Eight and four are an example at the same rule. 300 readers, 10 restarts, 2 million messages (War Story 1).
  - Diagram: none, new. The page has only code.
  - Same idea: `backend/kafka_deep_dive` (section 4, Consumer Group Rebalancing Strategies). One clip.
- **slow-copy-leaves-the-group** (B)
  - Heading: 4.3 Replication and the In-Sync Replica (ISR) Set
  - Idea: only copies that keep up count for a write. A slow one is taken out, catches up, and comes back.
  - Rests on: "it still exists and keeps trying to catch up, but is no longer counted toward durability guarantees until it rejoins"
  - Steps: 1 a leader and two followers, all three in the group, a write waits for all three. 2 follower B gets slow, writes wait for it. 3 after the time limit it is out of the group, writes need only two. 4 it goes on copying. 5 follower A also fails: only one is left, the rule says two, writes are refused. 6 A comes back, writes go again. 7 B has caught up and is in the group again.
  - Numbers: three copies, at least two (4.3).
  - Diagram: none for this, new. The flowchart shows only the vote.
  - Same idea: `backend/kafka_deep_dive`. One clip.
- **log-keeps-the-last-value** (B)
  - Heading: 4.1 (compacted retention) and 4.7, cleaner mechanics
  - Idea: a cleaner goes over the old part of the log and keeps only the last value of each key.
  - Rests on: "retains only the **latest record per key**, garbage-collecting older values for the same key in the background"
  - Steps: 1 a log with A1, B1, A2, C1, A3, B2. 2 new records go to the end. 3 the cleaner reads the old part. 4 A1, A2 and B1 fall out, a newer value is there. 5 C1, A3 and B2 stay, with their old numbers. 6 an empty value for C comes in. 7 the next time also C falls out, later the empty record too.
  - Numbers: the records are an example.
  - Diagram: none, new.
  - Same idea: `backend/kafka_deep_dive`, `event_sourcing_cqrs/`, `database/` (LSM compaction has another aim). One clip.

Uses a clip of another page

- 4.2 and 11, resize from 50 to 100: **same-key-same-partition** (`message_queues/`).
- 1, one reader for each partition: **more-consumers-than-partitions** (`message_queues/`).
- 9, War Story 2: **leader-dies-before-the-copy** (`message_queues/`).
- 11, reader behind retention: **unread-messages-deleted** (`message_queues/`).
- 4.5, lost answer and number 0 again: **idempotency-key-retry** (`api_design/`). The sequence diagram here is enough for the numbers.

Stills

- 4.1, Offset lookups: the sparse index next to the segment file, with the lookup of 150,042: nearest entry before it, jump, short scan. Only in words.
- 2: traffic as bars: 1 GB/s in, 2 GB/s between brokers, 3 GB/s out to three groups.

Page faults

- 4.3, figure "Before Failure / After Broker 2 Fails": broker 2 leads P0 and P1. After the crash P0 has only followers, and the caption says "P0 and P2 are unaffected". P0 needs a new leader too.
- 9, War Story 2, fix 1: `acks=all` "alone would have prevented the 800-event loss". It would not. The group of copies in sync was only the leader, and `min.insync.replicas` was 1, so the leader alone is "all" and says yes. Fix 2 is what refuses the writes. Source: Apache Kafka documentation, producer `acks` and topic `min.insync.replicas`.
- 4.3, table, `acks=1`: the loss needs "an out-of-sync follower" and an unclean election. A follower in the group can also lack the last records, since the leader said yes before any copy. A normal election then loses them too. Source: Apache Kafka documentation, producer `acks` ("should the leader fail immediately after acknowledging the record but before the followers have replicated it then the record will be lost").
- 4.4, `cooperativeRebalance`: it deals all partitions out again in a circle over the new list of readers. I ran it: with 96 partitions and 16 readers, 81 to 96 partitions move, not "~6". Use a sticky assignment that keeps what a reader has.
- 4.6, `isFallingBehind`: the text says that the two limits together catch a reader with 5K behind and growing. The code asks for more than 100,000 AND growth, so it says no. Join them with OR, or compare the time to the retention limit.
- 11, reader behind retention: the choices given are `none` and `earliest`. The default of `auto.offset.reset` is `latest`, which jumps to the end and skips also what is still there. Source: Apache Kafka documentation, consumer configs.

## case_studies/design_distributed_unique_id.md

Clips

- **id-clock-steps-back** (made)
  - Already in the pilot. It covers 4.1, 4.3 and War Story 1. No other clip on the clock is needed here.
- **two-nodes-one-number** (B)
  - Heading: 4.2 and 9, War Story 2
  - Idea: a node that lost its lease does not know it. A new node gets the same number, and both make the same IDs.
  - Rests on: "drew ticket `seq-0000001436`"
  - Steps: 1 node A holds number 412, the register knows it. 2 the line to the register is cut, A works on. 3 after 30 s the register deletes A's entry. 4 a new node comes, ticket 1436, that is 412 again. 5 both make IDs with 412, two IDs are the same. 6 go back: A counts the time since its last contact by itself. 7 it stops before the 30 s are over. 8 the new node takes 412, only one node uses it.
  - Numbers: 412, 1436, 30 s, 45 s (War Story 2).
  - Diagram: adds to the state diagram in 4.2.
  - Same idea: **lock-pause-fencing-token** (`coordination_and_contention/`). There the store refuses the old holder. Here nobody can refuse it, so it must stop itself. If only one is made, make that one.
- **next-block-before-the-first-is-empty** (B)
  - Heading: 4.6 and 9, War Story 3
  - Idea: take IDs in blocks, and fetch the next block while the first still has some left. Then no caller waits for the database.
  - Rests on: "the 1000th request in each range took the database round-trip hit, while the other 999 were served from in-memory state"
  - Steps: 1 a server has the block 1 to 1000. 2 callers take numbers, fast. 3 the block is empty, the next caller waits 10 ms for the database. 4 this comes back at each 1000th call. 5 go back: at 100 left, the server fetches the next block on the side. 6 callers go on with the last 100. 7 the first block ends, the second is there, nobody waits. 8 the server stops: the rest of the block is lost, and that is fine.
  - Numbers: 1000, 100 left, 8 to 15 ms (War Story 3).
  - Diagram: none, new.
  - Same idea: `design_url_shortener.md` (blocks of numbers). One clip.

Uses a clip of another page

- 5, page splits with ordered and random keys: **random-key-splits-everywhere** (`database/`).

Stills

- 4.7: one ID, 323661217608089856, cut into its three parts, with date, node 412 and number 256. I decoded it, the values on the page are right.
- 11, time-ordered IDs as a shard key: four shards with ID ranges, all new writes at the last one. Next to it the same writes by hash.

Page faults

- 4.2, state diagram, and 9, War Story 2, fix 1: the node stops when it sees `KeeperState.Expired`. A client that is cut off gets this event only after it has reached the cluster again. So during the cut it goes on making IDs, which is the fault of the story. It must stop after `Disconnected` plus the session time, by its own monotonic clock. Source: ZooKeeper Programmer's Guide, Sessions ("it will not be notified of the session expiration until/unless it is able to re-establish a connection to the cluster").
- 4.2: with 1,000 of 1,024 numbers in use, a ticket folds to a free number in about 2.4% of the tries. Each miss is "Refusing to start", so a node needs about 40 starts on average. 5 says that it "folds it to a free slot". Try the next free number inside `claimWorkerId`.
- 8, dashboard: pool use is "812/1024 (79.3% -- below 80% warn line)", and below it the count of live nodes is 1,000. By the definition above it is 1,000/1,024, 97.7%, over the limit of 95% that calls a person.
- 11, the question on the batch job with 8 workers: rows with IDs from eight nodes are said to jump "to a different node's numeric range". The time is in the high bits and the node below it, so a node has no range of its own. IDs of the same moment lie next to each other, and nearly sorted rows stay at the right edge. The slow insert comes only if the job writes the full list of one node after the other.
- 4.2 against 4.7 and 11: the allocator gives a flat number from 0 to 1023. The decoder reads its upper five bits as a data center (412 = data center 12), which is then not true.
- 4.2, state diagram: "sequence exceeds MAX_WORKER_ID" leads to Rejected. By the text the count is always above it after the first restarts, and the check is on live nodes.

## case_studies/design_email_service.md

Clips

- **two-keys-until-the-mail-is-through** (A)
  - Heading: 8, Runbook: DKIM Key Rotation, and 9, War Story 3
  - Idea: signed mail is still on its way when the key changes. The old public key must stay in DNS until the last of that mail is checked.
  - Rests on: "breaks verification for any message signed with the *old* key that is still in flight or sitting in a receiver's queue at rotation time"
  - Steps: 1 mail is signed with key A, the receiver reads A in DNS and checks it. 2 some mail waits in a queue. 3 the wrong way: A is replaced by B in DNS at once. 4 the waiting mail arrives, A is gone, the check fails. 5 go back: B is put next to A in DNS. 6 new mail is signed with B, old mail still finds A. 7 the queue is empty after some days. 8 only now A is removed.
  - Numbers: "typically several days" (8). The count of mails is an example.
  - Diagram: none, new.
  - Same idea: signing keys of tokens (JWKS) in `backend/auth_and_authorization_systems`, `spring/spring_security_jwt_oauth`, and `backend/email_and_notification_delivery`. One clip.
- **bookmark-falls-out-of-the-log** (B)
  - Heading: 4 (e) and 9, War Story 2
  - Idea: the server keeps only the last part of its change log. A client that was away for too long finds its place gone and must load the full mailbox.
  - Rests on: "cursor 3 expired -> FULL RESYNC"
  - Steps: 1 a log with room for 5 changes, two clients at 3. 2 client A stays, asks after each change, gets one line. 3 client B goes away. 4 changes 4 to 11 come in, the oldest drop out. 5 B comes back with 3, the log starts at 7. 6 B loads all. 7 an outage of 9 hours with a log of 6 hours: all clients do this at the same moment. 8 a log of 72 hours, and a random wait before a full load.
  - Numbers: 5, 3, 11 (the demo output), 9 h, 6 h, 72 h (War Story 2).
  - Diagram: none, the page shows only text output.
  - Same idea: last step of **missed-messages-after-reconnect** (`realtime_updates/`), `sync_and_conflict_resolution/`. If that clip gets a second half, this one is not needed.

Uses a clip of another page

- 9, War Story 4, all clients connect again in the same second: **retry-storm-with-jitter** (`resilience_patterns/`).
- 9, Further Pitfalls, one attachment with many owners: see `design_google_drive.md`.

Stills

- 4 (c): five mails with the subject "lunch?" as dots, with arrows from `References`. Left all in one box, right two groups of three and two. All facts are in the demo output.
- 4 (f), alignment: one mail with its two sender fields, the hidden `MAIL FROM` and the visible `From:`. Three rows: honest sender, attacker with a domain of its own, mailing list. Show which check passes in each.

Page faults

- 2, Message Size Distribution: the table cannot give the 75 KB average. With the lowest sizes in the table, 9% at 2 MB and 20% at 200 KB already give about 220 KB for each message. With middle sizes it is more than 1 MB. The byte shares do not fit either: at middle sizes, large attachments are above 80%, not 60%.
- 3 against 4 (d) and 5: the diagram in 3 marks the index write as "async", and 8 has a runbook for a queue of the indexer. 4 (d) says "Called synchronously in the MDA's delivery path" and 5 says "synchronous with delivery". 11 uses both.
- 4 (d), `indexOnArrival`: it indexes `msg.subject()` and `msg.bodyPreview()`. A word further down in a mail is never found, but 1 asks for search over "the entire mailbox". The last debug question in 11 misses this cause.
- 1 against 4 (a): 1 says that a mail accepted at the final `.` must never be lost. The sequence diagram scores the mail after that point, before anything is stored, and "Drop, no bounce generated" is one of the results. Keep the SMTP answer open until the score is known, then say `5xx` or store. 4 (g) describes it so for the early layers.
- 9, War Story 3: "every one of those in-flight messages was quarantined or rejected". By 4 (f) and 11 DMARC needs only one of the two checks. Mail with a passing and aligned SPF gets through. The story holds for mail that was forwarded, or for a domain without aligned SPF.
- 10, retention window: 72 hours is said to cover "roughly two full offline-weekend cycles". Friday evening to Monday morning is about 60 hours, so it covers one.
- 4 (c), `threadByReferences`: a reference to a mail that is not in the mailbox is skipped. Two answers to the same missing mail stay apart, though both name it.
- 10, Free-Tier Floor: "multi-dollar-per-year" for one mailbox. 6 GB at $0.276 for a GB and year is $1.66.
- Intuition: the contract was "frozen by RFCs written between 1982 and 2008". The page itself cites RFC 9051 (2021) and RFC 9989 (2026).

## case_studies/design_flash_sale_ticketing.md

Clips

- **waiting-room-lets-in-a-few** (A)
  - Heading: 3, Why the Waiting Room Comes Before Any Stateful Read, and 4 (a)
  - Idea: a crowd comes in a few seconds. A cheap waiting room holds it, and a gate lets in only as many as the shop behind it can serve.
  - Rests on: "deciding, for two million simultaneous strangers, in what order and at what rate they are even allowed to *attempt* a purchase"
  - Steps: 1 before the start nobody is there. 2 at T+0 a crowd comes, 550,000 in 5 s. 3 the wrong way: all go to the shop, it falls. 4 go back: all go to the waiting room and get a number. 5 the gate lets in 2,000 each second, each with a ticket for 4 minutes. 6 the shop checks the ticket by itself and sells. 7 after about 25 s the 50,000 seats are gone. 8 the rest is told "sold out", the shop never saw them.
  - Numbers: 550,000 in 5 s, 2,000 for each second, 50,000 seats, 4 minutes (2 and 4), 25 s (10).
  - Diagram: adds to the flowchart in 3.
  - Same idea: **burst-waits-in-the-queue** (`scaling_reads_and_writes/`) shows a queue in front of a store, with all work done in the end. Here most people leave with nothing. Two clips.
- **first-come-or-by-lot** (B)
  - Heading: 1, fairness policy, 4 (a), 5
  - Idea: by order of arrival the fast programs get all seats. If all who come in one time window are shuffled, a second more or less does not count.
  - Rests on: "arriving one second after T+0 is exactly as good as arriving one second before it"
  - Steps: 1 ten people, three of them programs, four seats. 2 the start: the programs are there after some ms. 3 by arrival: programs take three of four seats. 4 go back: the same arrivals, but all go in one pot until the window closes. 5 the pot is shuffled. 6 the first four get the seats, one program among them. 7 a faster program gains nothing.
  - Numbers: an example. The Nike draw collects for 2 to 15 minutes (6).
  - Diagram: none, new.

Uses a clip of another page

- 4 (b), two buyers and one seat: **last-item-sold-twice** (`coordination_and_contention/`).
- 1 and 11, hold for a chosen seat: **seat-hold-runs-out** (`coordination_and_contention/`).
- 4 (d): **idempotency-key-retry** (`api_design/`).
- 4 (f), order and event: **outbox-one-transaction** (`distributed_transactions/`).
- 9, War Story 3: **retry-storm-with-jitter** (`resilience_patterns/`).

Stills

- 2, The First 60 Seconds: bars for the four windows (110,000, 25,000, 8,700 and 2,300 for each second), a line at 17,000 for the average and one at 2,000 for the gate.

Page faults

- 4 (a), `join`: the bucket is `position / 10,000`, so it is a group of people and not a time window. At 110,000 arrivals each second, a bucket fills in 0.09 s. The 50,000 seats go to the first five buckets, that is to those who came in the first half second. This is the race that 1, 5 and 11 want to remove. Make the bucket from the arrival time, or shuffle all who joined before the start.
- 4 (a), sequence diagram: position 340215 has bucket 34 by that code, not 68043.
- 4 (d) and 4 (f), `checkout`: the idempotency key guards only `purchase`. A second call with the same key gets the stored result and goes on to `paymentService.authorize`, `createPending` and `outbox.publish`. That is a second charge and a second order. The key must cover the full checkout.
- 4 (f): when the payment is refused, nothing gives the seat back. The count is already lower, so the seat stays unsold.
- 4 (d) against 4 (c) and 5: `purchase` calls `purchaseSeatFixed`, which updates the durable store. 4 (c) and 5 put the count in memory for this path, and `reconcile` then subtracts the same sale from the durable store one more time.
- 4 (c), `reconcile`: the update and `markReconciled` are two steps, a crash between them subtracts twice. And if the update changes no row, the event is still marked as done. That hides the oversell it should find.
- 4 (a), 4 (d) and 11, two tabs: `purchase` never calls `claimSingleUse`, a comment only says so. A buyer who is admitted in both tabs also has two tokens with two `jti` values (`UUID.randomUUID()` for each), so the check does not stop the second one. A limit for each account does.
- 8, kill switch level 3: "in-flight tokens no longer verify" after `revokeAll`. The tokens are checked by signature only, without a call (4 (a) and 11). A new key or a check of the sale status is needed.
- 9, War Story 2: about 30,000 buyers are said to read in the same 1 to 2 s after the gate opens. The gate lets in 2,000 each second, so it is 2,000 to 4,000. The 30,000 are there after 15 s.
- 11, last question on oversell, and 9, War Story 2: the count is on a primary with copies. If the primary dies before its last decrements are copied, seats are sold twice. The list of what can still go wrong does not have this. (**delete-lost-in-the-failover** in `design_distributed_cache.md` shows the gap.)
- 10, sizing table: edge and waiting room are planned for 17,000 each second. 2 says that 110,000 "is the number the edge/CDN tier (§3) actually has to be provisioned against, not the smoothed average".
- 5 and 11: "1,000,000 requests/sec" and "the other 998,000/sec". The million is the total of the sale. The rate is 17,000 on average and 110,000 at the top.
- 2: Ticketmaster's ratio is "in the same 5–10x range this design assumes". This design has 1,000,000 buyers for 50,000 seats, 20 to 1.
- 2, Singles' Day: 544,000 orders each second are "roughly 1,000x this design's target rate". Against 2,000 it is about 270.

## case_studies/design_google_docs.md

Clips

- **two-edits-one-text** (A)
  - Heading: 4.1, The Central Problem, and 3, Operation Flow for Two Concurrent Clients
  - Idea: two people type at the same time. Each edit names a place by number, and the number is wrong as soon as the other edit is in. It must be moved first.
  - Rests on: "**wrong, and different from Replica 1**"
  - Steps: 1 two screens with "Hello world". 2 A adds "!" at place 11, B adds "Wonderful " at place 6, each sees only its own. 3 the edits cross. 4 screen A is right: "Hello Wonderful world!". 5 screen B puts "!" at 11: "Hello Wonde!rful world". 6 go back: before B uses the edit of A, it counts the 10 letters that it added before that place. 7 11 becomes 21. 8 both screens are the same.
  - Numbers: 11, 6 and both texts (4.1). 21 is 11 plus the 10 letters of "Wonderful ".
  - Diagram: replaces nothing, stands before the sequence diagram in 3.
  - Same idea: `sync_and_conflict_resolution/` names OT and sends the reader to this page. `backend/websockets_and_sse` also names it. One clip, owned here.
- **letters-with-names** (A)
  - Heading: 4.2, RGA
  - Idea: each letter has a name of its own and says after which letter it stands. So copies can take the edits in any order and still get the same text.
  - Rests on: "without any server needing to "decide" anything"
  - Steps: 1 the word C, A, T, each letter with a name such as (1, a). 2 one user adds S after T, another adds H after C, both offline. 3 the edits arrive in different order on two devices. 4 each finds its place by name, both read CHATS. 5 one user deletes A: the letter turns grey and stays. 6 a late edit says "after A": the place is still there. 7 two letters after the same one: the higher number stands first, on each device.
  - Numbers: the names follow the rule "logical clock, then site" (4.2). The word is an example.
  - Diagram: none, the page has only code.
  - Same idea: `sync_and_conflict_resolution/`, `time_clocks_and_ordering/`, `book/designing_data_intensive_applications/05_replication`. One clip, owned here.
- **typed-inside-a-deleted-word** (B)
  - Heading: 9, War Story 1
  - Idea: one user deletes a word while another types inside it. If the two rules do not agree, the new text stays on one screen and is lost on the other.
  - Rests on: "the word Bob had just typed **vanished from his own screen** while remaining on Alice's"
  - Steps: 1 "quick brown jumps" on two screens. 2 Alice deletes "brown", Bob types NEWWORD after "br". 3 on Alice's screen the new text moves to the start of the gap and stays. 4 on Bob's screen the delete grows from 5 to 12 letters and takes the new text. 5 two different texts, no error. 6 go back: the delete splits in two, "br" and "own". 7 both screens show NEWWORD.
  - Numbers: place 20, length 5, place 22, 12 letters (War Story 1).
  - Diagram: adds to the flowchart in 4.1.

Uses a clip of another page

- 4.5, own edits on top of the server's: **my-edits-stay-on-top** (`sync_and_conflict_resolution/`).
- 4.3, step 2, what the client missed: **missed-messages-after-reconnect** (`realtime_updates/`).
- 4.4 and 4.7, an old version from the log: **replay-shows-the-past** (`event_sourcing_cqrs/`).
- 9, War Story 2: **retry-storm-with-jitter** (`resilience_patterns/`).

Stills

- 4.1, delete against delete: three pairs of bars (apart, partly over each other, one inside the other), before and after. The code is called "the trickiest case" and has no picture.
- 4.7: one line of log entries, with checkpoints, and a revert as a new entry at the end that points back to checkpoint N. Nothing is cut out.

Page faults

- 4.5, the reconnect loop: each buffered edit is moved over the same `opS1` to `opS7`. But `opC2` was made after `opC1`, and `transform()` asks for two edits on the SAME base. The server edits must be moved over `opC1` before `opC2` is compared with them. I ran it: base "abc", the client types XX at 0 and then Y at 3 (it sees XXaYbc), the server adds Q at 2. The loop gives XXabYQc, right is XXaYbQc.
- 4.5, the same loop: when a delete was split in two, the second part counts from the text after the first part. Both parts are compared with the same `serverOp`, so the second can be off.
- 4.2, `insertAfter`: the loop skips only letters with the same left neighbour. It stops at the first letter that hangs on a skipped one. I ran it with S (clock 5), C after S (clock 6) and N (clock 4): one order of arrival gives S N C, two others give S C N. So copies do not agree. It must skip the full group below a skipped letter. The method also makes a new id with `nextId()`, so there is no code for an edit from another site.
- 4.4 against 4.7 and 8: 4.4 deletes or archives the log before the last snapshot, 10 keeps "minutes to tens of minutes". 4.7 restores any checkpoint from "nearestSnapshotAtOrBefore". War Story 4 writes one `latest.snap` and replaces it, so no older snapshot exists. The runbook in 8 also needs an older one. Keep a snapshot for each checkpoint, or the full log.
- 9, War Story 4: the snapshot is on S3-class storage (3, 7). There a write that stops halfway leaves no object, and there is no general rename. Source: Amazon S3 API, PutObject ("Amazon S3 never adds partial objects"). S3 User Guide: `RenameObject` works only in directory buckets (S3 Express One Zone). The story fits a file system. On S3, write under a new name for each sequence number and then update a pointer.
- 2 against 10: 330,000 documents with 1 MB each day are 330 GB a day. 10 has 150 MB each second, that is 13 TB a day at the top. The first number counts only the documents that are open at the peak moment, not all of the day.
- 4.3 against 4.6: "exactly one collab-server shard is the owner at any time", but 4.6 has editors of one document on several instances during a rebalance. Then two servers give out the same sequence numbers. The page has no lease or fencing for this. See `coordination_and_contention/`.
- 3, sequence diagram: B gets the ack for 1002 before the edit 1001. The server should send in the order of the numbers, or B sees a gap.

## case_studies/design_google_drive.md

Clips

- **one-byte-moves-every-cut** (A)
  - Heading: 4.1, Fixed-Size vs. Content-Defined Chunking, and 9, War Story 1
  - Idea: if a file is cut each 4 MB, one new byte at the front moves all later cuts, and all pieces are new. If the content itself says where to cut, only one piece changes.
  - Rests on: "every subsequent chunk gets a different hash, even though most of the file's *content* is unchanged"
  - Steps: 1 a file cut in equal pieces, each with a short code. 2 a byte goes in near the front. 3 all later bytes move by one, the cuts stay. 4 all codes after it change, all pieces are sent again. 5 go back: a small window slides over the bytes and cuts where a pattern stands. 6 the byte goes in. 7 the patterns move with the content, so do the cuts. 8 one code changes, one piece is sent.
  - Numbers: pieces of 4 MB, a window of 64 bytes, 192 MB against 4 to 6 MB (War Story 1).
  - Diagram: none, the page has only code and a table.
  - Same idea: `large_blobs_and_media_pipelines/` 4.6 sends the reader to this page. One clip, owned here.
- **two-offline-edits-two-files** (B)
  - Heading: 4.4 and 9, War Story 2
  - Idea: two devices change the same file offline. The second one sees that the file moved on, and saves its work as a second file.
  - Rests on: "because that would silently discard the intervening edit"
  - Steps: 1 laptop and phone both hold version 5. 2 both go offline and change it. 3 the laptop is back: server at 5, equal, its file is now 6. 4 the phone is back: server at 6, it knows 5. 5 the wrong way: it writes over, the work of the laptop is gone. 6 go back: the phone saves a new file, "report (conflicted copy)". 7 it notes 6 for the first file. 8 without this note it makes one more copy at each sync.
  - Numbers: versions 5 and 6 (War Story 2).
  - Diagram: adds to the flowchart in 4.4.
  - Same idea: `design_offline_first_notes_sync.md`, **version-check-and-retry** (`event_sourcing_cqrs/`) for the check of the number.
- **last-owner-frees-the-piece** (B)
  - Heading: 4.5 and 4.7, Trash and Garbage Collection
  - Idea: one stored piece belongs to many files. It has a count, and only the last one that lets go removes the bytes.
  - Rests on: "**only chunks whose reference count reaches zero** are queued for physical deletion"
  - Steps: 1 a user stores a file, piece B has count 1. 2 a second user stores the same: no new bytes, count 2. 3 a new version keeps B: count 3. 4 the first user deletes, the file waits 30 days in the trash. 5 then the counts go down, B stays. 6 the wrong way: delete B with the first file, the second user has a hole. 7 the last file goes, the count is 0, B is removed.
  - Numbers: 30 days (4.7). The counts are an example.
  - Diagram: adds to the flowchart in 4.5.
  - Same idea: `design_email_service.md` (attachments), `design_object_storage_s3.md`, `large_blobs_and_media_pipelines/`. One clip.

Uses a clip of another page

- 4.7, upload goes on after a break: **big-file-in-parts** (`large_blobs_and_media_pipelines/`).
- 4.2, two moves at the same time: **two-moves-make-a-loop** (`sync_and_conflict_resolution/`). The page does not name this danger.
- 4.3: **cursor-skips-a-late-row** (`sync_and_conflict_resolution/`).

Stills

- 4.6: the folder tree from the root to report.docx, with the entry "Bob, editor" at Work/, and the walk up from the file. The page has it only as text and as a general flowchart.

Page faults

- 4.1, `FileChunker`: the hash is set to 0 at each cut, but `updateRollingHash` still takes out the byte from 64 places back, also when that byte belongs to the piece before. It was never put in, so it stays in the hash for the full piece. The cuts then depend on the start of the piece and not only on the content. I ran the code with pieces of about 1 KB and one new byte: 31 of 46 pieces change on average. With a window that starts with the piece it is 2. So the code does not show what the text says.
- 4.1 and 9: the text says that the cuts fall in place again "within one window's width (64 bytes)". The hash does. The cuts also depend on the smallest size of 2 MB, so they fall in place at one of the next cuts.
- 4.1 and 2: the mean piece is not 4 MB. With a floor of 2 MB, a pattern at each 4 MB and a ceiling of 8 MB it is about 5.1 MB.
- 3 and 4.1, privacy: "the dedup check happens server-side" and a piece in the index "reveals nothing". But the client asks which pieces exist and sends only the new ones. It sees whether someone already stored them. This is a known attack: Harnik, Pinkas, Shulman-Peleg, "Side Channels in Cloud Services: Deduplication in Cloud Storage", IEEE Security & Privacy, 2010. 4.7 warns of the same leak through the quota.
- 4.2 and 11 against 4.2, 4.6 and 7: a move is "one row update, regardless of subtree size". The page also keeps an ancestor index, "maintained on move/rename". A move of a folder changes the ancestors of all files below it, so this table costs a write for each of them.
- 4.6: effective rights are "the union" of all entries up to the root. The next point and the flowchart say that the nearest entry wins and stops the walk. These give different results for a file with a stricter entry.
- 4.7, quota: a new upload raises the count of a piece "by 1, or not at all if the chunk already existed". By 4.1 and 11 it must go up each time (10,000 accounts, count 10,000). Else the first delete removes the bytes.
- 4.7, upload: each piece is sent as one part of a multipart upload, and "complete multipart" makes one object of them. The pieces must be objects of their own, by hash, or no other file can use them (4.1).
- 2, size table: files below 100 KB are 55% of the files and 2% of the bytes. With a mean of 25 MB they would have 0.9 MB each. Files of 100 KB to 5 MB with 15% would have 12.5 MB each. The byte shares of the two lower rows are too high.
- 2: the reads in the 10:1 ratio include the "sync-cursor poll", with 23,000 reads each second. Further down there are 5 to 10 million sync checks each second. 4.3 replaces most of them with a push.
- 9, War Story 1: 192 MB at "a few Mbps" is "over an hour". At 3 Mbps it is about 9 minutes.
- 10, Sync Fleet: 11,250 checks run at the same time, each with 1 to 2 ms of server work, on 23 servers. If this is CPU time, it needs 11,250 cores, about 490 for each server. If it is waiting, 500 for each server is fine.
- Key insight: Drive uses "last-writer-wins plus a conflicted copy". 4.4 rejects last-writer-wins. The heading "Version Vectors" in 4.4 also does not fit, one number from the server is compared.
- 4.5, restore: the pointer moves to v2 and "a new version (v5) is appended". The pointer must go to v5.

## case_studies/design_google_maps.md

Clips

- **both-searches-climb-to-the-highway** (A)
  - Heading: 4.5, Query: Bidirectional Upward Search
  - Idea: each crossing has a rank. One search starts at home, one at the goal, and both may only go up. They meet on a big road after a few steps.
  - Rests on: "**each search only relaxes edges leading to a higher-rank node than the current one.**"
  - Steps: 1 a small map, side streets low, highway high. 2 the plain search spreads as a circle and touches nearly all. 3 go back: a search starts at A and goes only up. 4 another starts at B and goes only up. 5 both reach the highway, two thin cones. 6 they meet at a crossing, the two lengths are added. 7 the best sum is the route. 8 the shortcuts open up into the real streets.
  - Numbers: "a few hundred to a few thousand nodes" against millions (4.5). The map is an example.
  - Diagram: replaces the flowchart in 4.5, which has no map.
  - Same idea: `cs_fundamentals/` (Dijkstra) has the circle. This page owns the ranks.
- **side-street-becomes-a-shortcut** (B)
  - Heading: 4.5, Preprocessing: Node Ordering and Contraction
  - Idea: take away the least important crossing and draw a new line in its place, with the same length. Do this again and again, before the first user asks.
  - Rests on: "this preserves the shortest-path distance between `u` and `w` even though `v` is gone"
  - Steps: 1 five crossings with lengths on the streets. 2 a dead end goes first, nothing is added. 3 the crossing v lies between u and w, 2 and 3. 4 v goes, a new line u to w with 5 comes. 5 the next one: another way is shorter, so no new line. 6 the highway crossings stay to the end and get the highest ranks. 7 all streets and all new lines are put back together, that is the map for the search.
  - Numbers: an example. The rule is in 4.5.
  - Diagram: none, new.
- **no-data-looks-like-an-empty-road** (B)
  - Heading: 4.7 and 9, War Story 2
  - Idea: when the reports of the cars come too late, the roads turn green on the map, just when they are full.
  - Rests on: "treating "no data" and "no congestion" as the same thing"
  - Steps: 1 cars send their speed, a road is red, factor 0.3. 2 a big event: more cars, more reports. 3 the reports wait in a line, 20 minutes long. 4 the entry of the road is too old and drops out. 5 no entry means 1.0, the road turns green. 6 the app says 15 minutes, the trip takes 45. 7 go back: no entry means "as on a usual Tuesday at 8". 8 the road is orange, the time is near the truth.
  - Numbers: 0.3, 20 minutes, 15 against 45 (4.6 and War Story 2).
  - Diagram: none, new.
- **new-name-or-purge** (B)
  - Heading: 4.2, versioned tile URLs, and 9, War Story 3
  - Idea: if all old tiles are thrown out at once, all users ask the origin at once. If the new tiles have a new name, they come in one by one.
  - Rests on: "all 50 million tiles became simultaneous cache misses"
  - Steps: 1 users, a cache with tiles v1234, a small origin with 2,000 asks each second. 2 new map data. 3 the wrong way: all tiles are removed. 4 200,000 asks each second reach the origin, it falls. 5 go back: the new tiles are named v1235. 6 old tiles stay and still serve. 7 each client that asks for v1235 brings one tile in. 8 the origin line goes up a little, the old tiles age out.
  - Numbers: 2,000, 200,000, 50 million, v1234 and v1235 (War Story 3).
  - Diagram: none, new.
  - Same idea: `cdn/`, `caching/`, `frontend_platform/` (files with a hash in the name). One clip.

Uses a clip of another page

- 4.1 and 9, War Story 1: **driver-across-the-cell-edge** and **geohash-cuts-the-map** (`geospatial_indexing/`).
- 4.1, Quadtree: **quadtree-splits-full-boxes** (`geospatial_indexing/`).

Stills

- 4.2: the tile pyramid. Zoom 0 is one tile, 1 has four, 2 has sixteen, with one tile marked through all levels and the counts for 10 and 18.
- 4.6: two roads side by side and a point between them, with an arrow for the heading. The arrow decides, the distance does not.

Page faults

- 4.5, `ContractionHierarchyRouter`: the loop stops when `forwardMin + backwardMin >= bestDist`. This is the rule for a plain search from two sides. When both may only go up, it stops too early. The comment above it has the right rule, both must be above the best. I ran it on 60 random maps with 30 crossings: the sum rule gave a wrong length in 12,615 of 26,100 trips, the rule "the smaller of the two is above the best" in none. 11 repeats the sum rule and calls more search "provably wasted work".
- 4.5, 4.6, 9 War Story 4 and 11: live weights and closed roads are read at query time, and "the search remains both correct and fast". It does not. A shortcut has a fixed length that was added up before, so a closed bridge inside it is not seen. And a shortcut that was left out, because another way was shorter then, is now missing. Small example, checked: u-v-w is 2, u-x-w is 3. Close v-w. With the old shortcut the answer is 2, over the closed road. With the shortcut closed too, the answer is "no way", but the way over x exists. Traffic needs a second step that sets the weights new. OSRM has the MLD pipeline with `osrm-customize` for that. Source: Mapbox Traffic Data guide and the OSRM wiki page "Traffic" (for speed updates in minutes they recommend MLD, not CH). This touches the key insight of the page.
- 9, ingestion: the staged rollout by region is for the tile versions (War Story 3 and the table). In the code, `planRelease` raises the version of all tiles at once, before `scheduleStaged`. The diagram puts the rollout behind the CH rebuild.
- 4.2 and 5: tiles for zoom 0 to 14 are "Always a CDN hit (pre-seeded)", also "on a cold cache". By 2 and 10 they lie in the store behind the CDN, and no edge site holds all. The first ask at an edge is a miss, but a cheap one, without rendering.
- 9, War Story 2, and 11: the alarm at 5 minutes fires "well before the 1-2 minute SLA is meaningfully violated". 8 says "well past the 1-2 minute SLA", which is right.
- 9, War Story 1: any point within the radius is "guaranteed" to be in the 9 cells. This is true only if a cell is at least as wide as the radius.
- 4.1, `QuadTreeNode`: `contains` takes both edges, so a point on a middle line goes into two or four children and is found twice. Five points at the same place split for ever.
- 2 against 4.5 and 5: 20,000 each second is the sum of geocoding, places, routing and ETA. 4.5, 5 and 11 use it as routing alone.
- 4.5 and War Story 4 against 10: the nightly job is a "full CH re-preprocessing", in 10 it is "incremental" and only touches the changed part.

## case_studies/design_hotel_reservation.md

Clips

- **three-nights-or-none** (B)
  - Heading: 4.1 and 4.2, all-or-nothing across nights
  - Idea: a stay of three nights takes one room from three counters. If the third is empty, the first two must get their room back.
  - Rests on: "a `SoldOutException` on night 3 rolls back the decrements already applied to nights 1 and 2"
  - Steps: 1 three boxes, Fri 4, Sat 2, Sun 0. 2 a guest wants all three nights. 3 Fri goes to 3. 4 Sat goes to 1. 5 Sun is 0, no room. 6 the wrong way: stop here, two rooms are gone and nobody sleeps in them. 7 go back: undo, Sat 2, Fri 4. 8 the guest hears "sold out", the counters are as before.
  - Numbers: three nights (4.1). The counts are an example.
  - Diagram: none, new.
  - Same idea: `database/` (a transaction that rolls back). If that list has it, use one clip.

Uses a clip of another page

- 9, War Story 1: **last-item-sold-twice** (`coordination_and_contention/`).
- 4.2, hold with TTL, and 4.3: **seat-hold-runs-out** (`coordination_and_contention/`).

Stills

- 9, War Story 2: two bars over the same 15 minutes. The upper one is the real count, 5 to 0 in the first minute. The lower one is the cache, 5 for all 15 minutes. Mark the 14 minutes in which both differ, and the same with a TTL of 60 s.
- 4.5 and 5, sharding: a grid with hotels as rows and dates as columns, one stay of three nights marked. A cut between rows leaves the stay whole. A cut between columns can go through it.

Page faults

- 2: one search "can imply tens of thousands of inventory-row lookups". By the numbers in the same line it is 50 to 200 hotels, 3 room types and 3 nights, so 450 to 1,800.
- 10, search fleet: about 100 Redis reads for each search, "one per `(hotel_id, room_type_id, date)` combination". By the same numbers it is 450 to 1,800, or 150 to 600 with the key of 4.4, which holds the full date range.
- 10, cache misses: "~850/sec equivalent in hotel-lookups" is 10% of the searches. 10% of the 850,000 reads in the line above is 85,000 each second.
- 2 and 10, writes: the count falls when the hold is made, not when the booking is confirmed. With 4 holds for each booking that is about 280 row writes each second and not 70, plus about 210 when holds end. At the peak it is 1,200 to 1,500, not 500 to 600.
- 4.6, restrictions: they are "evaluated **during search**, not at hold time". Search answers from a cache that may be old, and a client can call `POST /holds` by itself. The hold must check the minimum stay, the closed date and the price again. 4.4 says that the hold is the real check.
- 4.2 against 4.6 and 11: the rate and the rate plan are "recorded on the `holds`/`bookings` row". The `holds` table and `reserveRoom` have no field for either.
- 4.2, point 2: a second call with the same key "returns the *existing* hold". If both calls run at the same time, both find nothing. The second one then fails on the UNIQUE key and the guest sees an error. The rooms stay right.
- 4.5 and 11 against 5 and 11, last question: a search for one city touches "many shards", and then "few shards". It depends on how the shard is chosen. With a hash of `hotel_id` it is many.
- 4.4: the cache "is allowed to be wrong in one direction only", and the next lines give both directions.
- 3, step 5 against 4.4: updates of the hotel "invalidate" the cache, but the rule is "short TTLs, not invalidation".
- 4.2 against 4.7: `EXPIRED` is a status in the table, and `HoldExpired` an event, but no code sets one or writes the other. The outbox "already captures every state transition", but only `confirmHold` writes to it.
- 11, TTL question: 10 to 15 minutes and 30 to 120 s are "within the same order of magnitude". It is 5 to 30 times.
- 2: 40 bytes for a row. The seven fields in 4.1 alone are 44 bytes, without the row header and the index of the database.

## case_studies/design_instagram_photo_sharing.md

Clips

- **post-waits-for-its-photos** (A)
  - Heading: 4.2 The Media State Machine and the Publish Check, and 9, War Story 1
  - Idea: if a post goes out before its photos are ready, a "not found" gets stored near the readers, and the photo stays broken after it is ready.
  - Rests on: "the image stays broken for that viewer's edge even after processing finishes"
  - Steps: 1 the author taps Share, two photos are still in work. 2 the wrong way: the post goes to all followers now. 3 a phone asks the edge for the photo, the edge asks the origin: 404. 4 the edge keeps the 404 for 10 minutes. 5 the photo is ready, the phone asks again and still gets the 404. 6 go back: the post waits, only the author sees it. 7 photo one is ready, the post still waits. 8 photo two is ready, now the post goes out. 9 the phone asks, the photo comes.
  - Numbers: 10 minutes (War Story 1). Two photos are an example.
  - Diagram: adds to the state diagram in 4.2.
  - Same idea: 4.10 (carousel) on the same page. One clip.

Uses a clip of another page

- 4.1, upload event: **storage-says-it-arrived** (`large_blobs_and_media_pipelines/`).
- 4.6, shield: **origin-shield-one-fetch** (`cdn/`).
- 9, War Story 3 (AVIF for all): **cache-poisoned-by-header** (`cdn/`). It is the same fault, a header that changes the answer and is not in the key. There an attacker does it, here a new browser.

Stills

- 4.5, small files: two rows. Old way: read the folder, read the file entry, read the photo, three trips to the disk. Haystack: the place of each photo is in memory (10 bytes), one trip into a 100 GB file.
- 4.8, deletion: one time line with a log scale. Hidden in the app after seconds, public address purged after minutes, private address dead after 6 hours, bytes on the hot tier after days, bytes in the segments after weeks.

Page faults

- 4.2, `tryPublish`: "fan-out happens exactly once". If the server dies between the change to PUBLISHED and `fanout.enqueue`, no feed gets the post. A second call stops at `state != PENDING`. The job for the fan-out must be written in the same transaction (outbox).
- 1 against 4.8: a deleted post must stop at its address after "minutes even for someone who saved them". For private accounts the table and the mass deletion runbook wait for the signature, up to 6 hours. So private photos are slower than public ones. Purge both.
- 3, step 1 against 4.1: the address "allows exactly one `PUT`". 4.1 says that it can be used again until it expires, which is right for S3.
- 4.3 against 4.7: the grid needs "nine 150-pixel thumbnails", 45 KB, 36 times less. 4.7 gives the same grid on a 3x phone the 320 pixel size. That is 135 KB, 12 times less.
- 4.2 and 9, War Story 1: 4,500 each second is photos. With 1.3 photos in a post it is about 3,500 posts. So 540,000 is about 415,000 posts, and 6.7 million is about 5.2 million.
- 4.7, step 2: posts are dropped if their media is not `PUBLISHED`. The code sets only the post to PUBLISHED, the media stay `READY`. As written, no post is shown.
- 4.8 against 4.10: the sweeper takes media "with no post after 24 hours". A carousel with a failed photo has a post, in PENDING, so its media are not found.
- 4.2, state diagram: a photo in `Quarantined` can only go to `Deleted`. A wrong hit that a person clears has no way back.
- 4.5 against 4.6: old addresses "keep returning old bytes" after a new encoding. The origin finds a file by `(media_id, rendition)`, without the format and the hash, so it cannot tell old from new.
- 9, War Story 4: PNG files of "about 10 KB each" with 40,000 x 40,000 pixels of one colour. A PNG cannot be packed that small. I packed the smallest form, 1 bit for each pixel, and got about 195 KB. It works only if the file is cut off after the header.
- 10, processing: 9,000 cores "per region pair". It comes from 2,700, the peak of the whole world. One of three pairs needs a third.

## case_studies/design_key_value_store.md

Clips

- **quorum-read-meets-write** (A)
  - Heading: 4.2 Quorum Reads and Writes, the `W + R > N` rule
  - Idea: write to two of three copies and read from two of three. Then each read finds at least one copy with the new value.
  - Rests on: "strict inequality is what forces every possible read-quorum/write-quorum pair to share a member"
  - Steps: 1 three copies A, B, C, all with v0. 2 the wrong way: a write waits for A only, "done". 3 a read asks C only: v0, old. 4 go back: the write waits for A and B. 5 C is still old. 6 a read asks B and C: v1 and v0, the newer one wins. 7 another read asks A and C: v1 again. 8 try all three pairs, each one has a copy with v1. 9 2 + 2 is more than 3.
  - Numbers: N 3, W 2, R 2, and 1 and 1 for the wrong way (4.2, the walkthrough).
  - Diagram: adds to the table in 4.2. The flowchart in 3 shows the fan-out only.
  - Same idea: `cap_theorem/`, `database_sharding/`, `database/`, `book/` DDIA. One clip. `database/` has **quorum-read-heals-old-copy** for the repair after it.
- **borrowed-node-breaks-the-overlap** (B)
  - Heading: 4.2, sloppy quorum, and 11, "What does `W + R > N` actually guarantee"
  - Idea: if a write goes to a helper outside the three, a later read of two can miss it, although 2 + 2 is more than 3.
  - Rests on: "a read that only contacts the *designated* replicas might not overlap with that write until hinted handoff completes"
  - Steps: 1 copies A, B, C and a helper D. 2 A and B are cut off. 3 a write goes to C and D, two say yes, "done". 4 A and B are back. 5 a read asks A and B: both say v0, old. 6 D gives its note to A. 7 the same read again: A has v1. 8 the strict way: at step 3 the write would fail.
  - Numbers: N 3, W 2, R 2. The names are an example.
  - Diagram: none, new.
  - Same idea: **hinted-handoff** (`failure_detection_and_membership/`) has the same helper, but it shows the time limit of the notes.

Uses a clip of another page

- 4.1: **ring-one-server-leaves** (made) and **many-points-share-the-load** (`consistent_hashing/`).
- 4.3: **vector-clock-conflict** and **last-write-wins-clock** (`time_clocks_and_ordering/`), the last one also for 9, War Story 2.
- 4.4: **merkle-tree-finds-the-difference** (`failure_detection_and_membership/`), and **quorum-read-heals-old-copy** (`database/`) for read repair and War Story 1.
- 4.5: **hinted-handoff** and **gossip-reaches-all** (`failure_detection_and_membership/`).
- 4.6: **lsm-flush-and-compact** and **lsm-read-skips-files** (`database/`).
- 4.7: **missed-delete-comes-back** (`failure_detection_and_membership/`).
- 4.8: **two-regions-edit-one-cart** (`multi_region_and_data_residency/`).

Stills

- 10, rebalance: a new node takes 0.6 TB. On top one arrow from one neighbour with 0.6 TB, below 256 thin arrows with 2.3 GB each from many nodes, both 50 minutes long.

Page faults

- 4.2, strict quorum: it "refuses the operation if fewer than `N` of the *designated* replicas are reachable, even if `W` or `R` of them respond". This is wrong. It refuses if fewer than W or R of the N are reachable. The table in 5 and the answer in 11 have it right.
- 10, node count: it takes the largest of 300, 333 and 445. Reads and writes run on the same nodes. If 9,000 writes or 45,000 reads fill a node, both together need 333 + 445 = 778 nodes. The write floor is not "comfortably satisfied as a byproduct".
- 10 against 3 and the code in 4.2: `get` sends the read to all three copies. That is 30 million reads each second, so 667 nodes and not 445.
- 10: 500 to 550 nodes is "consistent with the ~300-500 nodes range".
- 2 against 4.1: each token range holds "tens of millions of keys". 4.1 has the right number, about 156,000 (up to 520,000 with 300 nodes and 128 points).
- 4.7 against 8: the node failure runbook is said to ask for a full rebuild if a node was down longer than the grace period. It has no such step. It says to run a repair, which is what brings deleted rows back.
- 4.4, 8 and 11: War Story 1 is named as the case where read repair is "the *only* mechanism", or where repair is skipped. In the story read repair is off, and the Merkle job is on but slow.
- 9, War Story 2, fix 2: hybrid clocks "directly close" the fault. They do so only if the slow node has seen the first timestamp. The second write of the customer must carry it, for example from the first answer. Without this the node stamps its own low time again.
- 10, shrinking: with 5 nodes leaving at once, the data for each remaining node "spikes well above" 0.6 TB. It is 3 TB for 495 nodes, about 6 GB each. The risk is that two copies of one range leave at the same time.
- 4.8, table: `EACH_QUORUM` for "a global uniqueness check". Two writers in two regions can both get their quorum. A uniqueness check needs a compare-and-set through consensus, as the text below the table says.
- 4.8, diagram against 10: three lines cross the ocean for one write, which would be 15 GB each second. 10 counts one copy, 5 GB. One node on the other side must take it and pass it on.
- 4.1: 128 to 256 random points bring the share "to within a few percent". I ran it for 300 nodes: with 256 points the spread is 6.6% and the fullest node has 26% too much, with 128 it is 9% and 29%.
- 1: three copies survive the loss of two "without losing the key". A write that only two copies have confirmed is gone if these two die.
- 4.2, code: late answers "feed read repair" and "hinted handoff". `fanOut` drops them, the queue is a local variable.
- 5 and 6: ScyllaDB is called "open-source/commercial" and a user of virtual nodes. Since release 2025.1 it is source-available, 6.2 was the last open source line, and tablets are the default for new keyspaces. Source: ScyllaDB blog "ScyllaDB 2025.1" and the license FAQ.

## case_studies/design_leaderboard.md

Clips

- **rank-by-adding-the-jumps** (A)
  - Heading: 4.1 Skip-List-Backed Sorted Set, `ZRANK`
  - Idea: each long arrow knows how many players it jumps over. So the place of a player is a short sum, and nobody has to be counted one by one.
  - Rests on: "computing a rank is a single top-down traversal summing spans, without walking every element"
  - Steps: 1 seven players in a line, sorted by score. 2 the slow way: count from the start to 9100, five steps. 3 go back: put fast lanes on top, each arrow shows its number. 4 start in the top lane: the next stop is 9500, too far. 5 one lane down: jump to 8700, plus 4. 6 the next stop is too far again, one lane down. 7 jump to 9100, plus 1. 8 4 + 1 = 5, two jumps only.
  - Numbers: 5000 to 9800, spans 4 and 1 (the text block in 4.1).
  - Diagram: replaces the ASCII list in 4.1.
  - Same idea: **skip-list-express-lane** in `lists/database.md` shows how a search goes down the lanes. This one adds the counts on the arrows, which give the rank. Show that one first, or make one clip with two parts.
- **each-shard-sends-its-full-top** (A)
  - Heading: 4.2 Sharding Strategy and Global Top-K Merge
  - Idea: for a top 3 of all, each part must send its own top 3. If each sends less, a good player gets lost.
  - Rests on: "the merge would be **missing 35 players** that genuinely belong in the global top-100"
  - Steps: 1 four parts, each with its own sorted list. We want the best 3. 2 the wrong way: each part sends its best one. 3 the list looks full, but part 2 had the first, second and third. 4 go back: each part sends its best 3. 5 look at the four heads, take the largest. 6 the next one of this part moves up. 7 take the largest again. 8 again, the top 3 is right.
  - Numbers: top 3 and four parts are an example. The page has 100, 4, 25 and 60.
  - Diagram: none, new.
  - Same idea: `design_top_k_heavy_hitters.md`, `search_systems/` (scatter and gather), `cs_fundamentals/dsa_patterns` (k-way merge). One clip.
- **late-write-brings-the-old-key-back** (B)
  - Heading: 9, War Story 3
  - Idea: the old list is deleted, but one server still writes to it. The store makes the list again without an error, and the score is lost.
  - Rests on: "In Redis, `ZADD` on a deleted key **silently recreates it**"
  - Steps: 1 three servers write to the list of season 12. 2 midnight: the list is saved and deleted. 3 the message "write to season 13" goes out. 4 two servers have it, one does not. 5 this one writes to season 12: the list is back, with one score. 6 the player looks at season 13: no score. 7 go back: first all three servers change. 8 then the old list is saved, and only renamed.
  - Numbers: seasons 12 and 13, a few seconds (War Story 3).
  - Diagram: replaces the sequence diagram in War Story 3.

Uses a clip of another page

- 4.5, saved later: **write-back-loses-writes** (`caching/`).
- 9, War Story 1, clients that try again: **retry-storm-with-jitter** (`resilience_patterns/`).
- 7, hot rows of finalists on the read side: **one-hot-key-many-copies** (`design_distributed_cache.md`).
- 11, more shards: **ring-one-server-leaves** (made).

Stills

- 4.6: the ranking as one line of 200 players, coloured by shard. Mark one player, his five neighbours on the same shard, and his five real neighbours. With 16 shards the first five reach about 80 places far.

Page faults

- 4.6, 3 (read path, step 3) and 11: "players around my rank" are read from the own shard only. The shard is chosen by a hash, so each shard holds a random part of all scores, and there is no "adjacent shard". With 16 shards the next player on the own shard is about 16 places away, the fifth one about 80. The list is wrong for nearly all players, not only at an edge. Fix: ask each shard for five above and five below the key, then merge. It is the same work as the top list.
- 1, 5, 9 and 11: the own rank is "always real-time" from one `ZRANK` on the own shard. This is the place among 1/16 of the players. The world rank needs a count on the other 15 shards, as 3 and 4.2 say.
- 10, read load: about 3,125 rank reads each second for a shard. With the count on all shards it is 50,000 for each shard, more than the 20,000 to 30,000 that 10 gives for one instance. Use the merged state, or a histogram of scores.
- 5, 8 and 10: a few finalists on one shard give it "write QPS several multiples of the per-shard average". A shard gets 4,700 writes each second from about 94,000 players. One finalist writes once in 20 s, so ten of them add less than one write each second. They can heat the reads, not the writes.
- 9, War Story 1: 33,000 each second is "well within" one Redis instance. 4.2, 5 and 10 say 20,000 to 30,000.
- 3, 4.3 and 11: the message holds `scoreDelta`, and the API makes the full key from it. For that it needs the old score. Reading and writing in two steps loses points when two updates of one player meet. It needs one atomic step in the store (a script or function).
- 4.3 against 9: the tiebreaker wraps after 194 days, "within one season". War Stories 1 and 2 use the same key for the all-time list. There a later player can win a tie after the wrap.
- 9, War Story 2, and 11: ties are said to come out in a different order from different replicas. Redis sorts equal scores by the member name, on each replica, as the same story says. So the order is stable but means nothing, and only the sort in the client makes it jump. Also a list read from the top turns the names around, so Bob comes before Alice.
- 4.1, `SkipListLeaderboard`: the map has the key alone. Two players with the same key (same score, same second, see 11) overwrite each other, and one is gone from the list. A Redis sorted set keeps both.
- 1 against 4.5: an acknowledged score "must survive a cache-node crash". 4.5 confirms before the score is saved and accepts a loss of about 300 updates for each shard.
- 9, War Story 3, fix 1: all servers change first, then the old list is saved. While they change, scores of the new season still go into season 12 and stay there. The message has the time of the score, so the server can choose the season from it.
- 4.9: a failed `ZADD` is tried again by the write-behind layer. That layer writes to the durable store only (4.5).
- 10, batches: 75 batches each second and 13 ms are for one queue. By 4.5 each shard has its own queue. With 4,700 writes each second the 100 ms come first, about 470 entries, and that is 160 batches each second.
- 10, replicas: they "never receive `ZADD` traffic". A replica runs each write of its primary again. And two replicas add twice the memory of the primaries, so the total is three times.
- 4.2 against 4.5, 9 and 10: the shard comes from a ring with virtual nodes, and then from `hash(playerId) % 16`.

## case_studies/design_live_streaming.md

Clips

- **request-waits-for-the-next-part** (A)
  - Heading: 4.c LL-HLS and LL-DASH, request flow
  - Idea: the player asks for the next piece of video before it exists. The server keeps the question open and answers the moment the piece is ready, so no time goes into asking again.
  - Rests on: "Advertises the URL of the *next* part before it exists; the player opens the request early and the server holds it open until the part is ready, saving a full round-trip"
  - Steps: 1 the encoder makes a part each third of a second. 2 the old way: the player asks, nothing new. 3 the part is ready now, but the player waits for its next turn to ask. 4 it asks again and gets it late. 5 go back: the player asks for part 4 early. 6 the server says nothing and keeps the line open. 7 part 4 is ready: it goes out at once. 8 the answer already names part 5, the player asks for it.
  - Numbers: 0.33 s for a part, 2 s for a segment, parts 4 and 5 (4.c).
  - Diagram: adds to the sequence diagram in 4.c. That one has no slow way to compare with.
  - Same idea: `realtime_updates/` (long polling), `backend/` (HTTP). One clip.
- **live-queue-falls-behind** (B)
  - Heading: 4.b Real-Time Transcode Ladder Under a Live Clock
  - Idea: a queue that keeps every frame never catches up again after one hard scene. A short queue that throws old frames away stays close to live.
  - Rests on: "every frame still gets encoded, correctly, in order"
  - Steps: 1 frames come in, the encoder takes one, the clock shows live. 2 a hard scene: each frame takes longer. 3 the queue grows, the picture is 2 s behind. 4 the scene ends, but the queue stays long. 5 the next hard scene adds more. 6 go back: the queue has room for 60 frames only. 7 it is full: leave out one picture size. 8 a frame older than 1.5 s is thrown away. 9 the picture stays near live.
  - Numbers: 60 frames, 1,500 ms (code in 4.b). "2 s behind" is an example.
  - Diagram: none, new.
  - Same idea: `resilience_patterns/backpressure_and_load_shedding.md` has **newest-first-when-full**. That clip is about requests, this one about a clock that does not stop.

Uses a clip of another page

- 4.d, all players ask at the same moment: **origin-shield-one-fetch** (`cdn/`).
- 4.f, chat: **one-comment-one-publish** (`realtime_updates/`).
- 4.a, when to change to the second line: **timeout-too-short** (`failure_detection_and_membership/`).

Stills

- 4.c, latency budget: one bar with four parts (encode and pack, to the origin, to the edge, player buffer), low and high value for each. Put the ingest leg in front, with its own value for RTMP, SRT and WHIP.
- 4.g, table of the grace period: one time line. First miss, 1.5 s, end of the grace period, 30 to 60 s. Above it what the viewer sees.

Page faults

- 4.c, budget table: the rows add up to 1.2 to 2.6 s, the total says "~1.5-3s". The way from the camera to the platform is missing. With RTMP (4.a: "~1-3s") the sum passes the 3 s target of 1.
- 4.c, code: "roughly 3 parts per segment". A segment of 2 s with parts of 0.33 s has 6. It is 3 parts each second (2 has it right).
- 8, runbook for a full origin, step 3: "shorten the segment/part duration temporarily". Each edge node fetches each part once (4.d, 10). So shorter parts mean more requests to the origin that is already full. Make the parts longer, or turn the low-latency list off.
- 4.a and 8 against 4.g: 4.a changes to the backup after 3 missed beats (1.5 s). In 4.g the same 2 to 3 missed beats only hold the last frame, and the change comes after a grace period of some seconds.
- 4.a, `onFrame`: one single frame on the first line switches back at once. A weak line makes the stream jump between both. It needs a time of good health first.
- 4.c against 9 and 10: the code has `DVR_SECONDS = 4 * 3600`, while War Story 4 and 10 call 30 minutes the default and 4 hours the change.
- 4.b, code: the comment says to drop the most expensive picture size first, the method is `dropLowestPriorityRendition`. The new frame that found the queue full is lost for all sizes, without a count.
- 4.c, code: `EXT-X-SKIP` needs `CAN-SKIP-UNTIL` in the server control line, as the table says. `render_playlist` does not write it. With 4 hours each list has 7,200 segments.
- 10: 70,000 streams at 4 to 6 cores give 280,000 to 420,000 cores, not "tens of thousands". Even one core for each stream is 70,000.
- 4.f: "Client-side batching" is done by the gateway, so it is on the server side.

## case_studies/design_local_delivery_service.md

Clips

- **zone-shrinks-when-orders-pile-up** (B)
  - Heading: 4.f Dispatch, Promise Time and the Zone Controller
  - Idea: a full store gives up its far streets for a while. Fewer new orders come, the queue gets short, and the streets come back. The two limits must be apart, or the edge blinks.
  - Rests on: "The controller runs every 60 s with hysteresis (shrink at 40 minutes, grow back at 30) so the zone does not flap."
  - Steps: 1 a store with rings of cells around it, 6 pickers. 2 orders pile up, the promise climbs to 40 minutes. 3 one limit only: the outer ring goes off. 4 the promise falls a little: the ring is on again, then off, then on. 5 go back: two limits. 6 at 40 the ring goes off. 7 fewer orders come, the queue gets shorter. 8 at 30 the ring comes back.
  - Numbers: 40, 30, 60 s, 6 pickers (4.f), about 78 cells or 14% in the outer ring (10).
  - Diagram: adds to the flowchart in 4.f. That one shows the parts, not the time.
  - Same idea: `resilience_patterns/backpressure_and_load_shedding.md`, `devops/` (autoscaling that swings). The two limits are shown here only.
- **empty-shelf-warns-the-next-orders** (B)
  - Heading: 4.d Shelf Reality
  - Idea: the count says 3, the shelf is empty. Taking away one is not enough, because every order after this one will also find nothing.
  - Rests on: "**one short pick zeroes the system count for that bin**, not just the one missing unit"
  - Steps: 1 the count says 3, three orders wait for it. 2 the picker comes: the shelf is empty. 3 the weak fix: count 3 minus 1 is 2. 4 the next picker walks there: empty too. 5 go back: set the count to 0. 6 the other two orders lose their hold and get another offer now. 7 the app shows "sold out". 8 someone counts the shelf again.
  - Numbers: 3 units (interview answer on the empty bin). The other two orders are an example.
  - Diagram: none, new.

Uses a clip of another page

- 4.c, two carts and one last can: **last-item-sold-twice** (`coordination_and_contention/`).
- 4.c, the 10 minute hold: **seat-hold-runs-out** (`coordination_and_contention/`).
- 4.i, stock moved between two stores: **outbox-one-transaction** (`distributed_transactions/`).

Stills

- 3 and War Story 2: a small map. The store, a river, one bridge 6 km up, the homes 2.5 km away. Draw the 4 km circle and the drive-time zone in cells over it. The homes are in the circle and not in the zone.
- 4.b: one bar for `on_hand`, cut into reserved, safety and sellable. Under it the three signs: 0 hidden, 1 to 3 "Only N left", 4 or more "In stock".

Page faults

- 4.c and 4.j, check 1: the status is on the whole reservation, not on a line. A picker lowers `reserved` line by line while the order is still `COMMITTED`. So check 1 reports a drift for each order that is half picked. `SHORT` and `REFUNDED` are also states of a line. Put the status on `reservation_line`.
- 4.i against 4.j, check 3: the two stores can be on different shards. `TRANSFER_IN` is written on the shard of the target. The query looks for it on the shard of the source, so it reports each such transfer as lost. Send both to one place, or compare by events.
- 4.i, step 1: if the source has too little stock, the `UPDATE` changes no row, but the movement and the outbox event are still written. The transaction must stop when no row changed.
- 4.c, Lua script: it gets the `checkout_id` and does not check it. A retry reserves twice. Also "through an outbox" does not work from here, because the counter is in Redis and the outbox table is in the database. A crash between both loses the record of the hold.
- 4.a against 4.f: the band in the table already has `prepMinutes` in it. 4.f adds the prep time again to "the zone table's ETA band".
- 2, tracking: "1 active order per 10 DAU" is 200,000 for 2 million users, not 60,000. From 60,000 orders in the busiest hour at about 30 minutes each it is about 30,000.
- 4.e, `chooseDc`: it asks only if an item is not hidden. A cart with 3 pieces passes when one is left.
- 4.f: the zone shrinks when the promise passes "for example 45 minutes", three sentences later at 40.

## case_studies/design_metrics_monitoring.md

Clips

- **alert-waits-before-it-rings** (A)
  - Heading: 4.6 Alerting Rule Engine, and War Story 2
  - Idea: a short jump over the line must not wake anyone. The rule waits first. It rings only if the value stays over the line for the full time.
  - Rests on: "the condition must be true continuously for `for` before the alert transitions to `FIRING`"
  - Steps: 1 a line for the error rate, a limit at 5%. 2 a short jump over it: the phone rings. 3 it falls, it jumps again: the phone rings again and again. 4 the engineer turns the sound off. 5 go back: over the line, the rule only starts a clock. 6 the value falls, the clock goes to zero, no call. 7 a real fault: the value stays up, the clock runs. 8 after 5 minutes the phone rings once.
  - Numbers: 5%, a check each 30 s, jumps of 20 to 40 s, 5 minutes (War Story 2).
  - Diagram: adds to the state diagram in 4.6.
  - Same idea: `observability/observability.md` has **two-windows-before-the-page** (burn rate). This one comes first. `devops/` (alerting) can use it too.
- **no-heartbeat-is-the-alarm** (B)
  - Heading: 8, Who Pages When the Pager System Is Down?
  - Idea: a broken alarm is silent, and silence looks like good health. So the alarm sends a small sign all the time, and the missing sign is the news.
  - Rests on: "if on-call *stops* receiving it, every other alert in the system should be considered untrustworthy until the pipeline is restored"
  - Steps: 1 a rule, a sender and a phone in a row. 2 the sender breaks. 3 a real fault comes: the rule fires, the phone stays silent. All looks well. 4 go back: a rule that is always true sends a sign each 5 minutes. 5 sign, sign, sign. 6 the sender breaks: no sign. 7 a second small watcher, on its own path, sees the gap and calls.
  - Numbers: 5 minutes (8).
  - Diagram: none, new.
  - Same idea: `devops/` (monitoring), `failure_detection_and_membership/` (heartbeats between servers). One clip here.

Uses a clip of another page

- 4.1 and War Story 1, one label too many: **one-label-too-many** (`observability/observability.md`), or **new-pods-new-series** (`database/`). Take one for all three pages.
- 4.3, time stamps: **gap-of-gaps-is-zero** (`database/`). Values: **xor-keeps-only-changed-bits** (`database/`).
- 4.4, rollup: **old-points-become-averages** (`database/`).

Stills

- 4.8: two servers, each with its five buckets. Add bucket by bucket, then read the 990th of 1,000 on the sum. Beside it the wrong way: the mean of two p99 values.
- 11, freshness: one time line from the fault to the call. Up to 15 s to the next scrape, some seconds of buffer, up to 30 s to the next check, then the 5 minutes.

Page faults

- 4.4, code and tiers: a bucket of 5 minutes holds 20 samples of 15 s. `ceil(0.99 * 20) - 1` is the last one, so p99 is always the same as max. The 1-hour tier then builds "avg / max / p99" from 5-minute rows. 4.8 says itself that percentiles do not add up.
- 4.4: avg, max and p99 of a counter such as `http_requests_total` say nothing. `rate()` over 30 days needs the counter value and its resets, and the row does not keep them. Thanos keeps five values for each window (count, sum, min, max, counter) for this reason.
- 2, table: a rollup sample is counted with 2 bytes. A row has avg, max, p99 and count. With four values the two rollup tiers need about 21 and 14 TB, not 5.2 and 3.5.
- 4.4, `ingest`: a late sample has an older bucket. The code then closes the open bucket too early and opens the old one again. Both give a second row for the same window.
- 8, runbook step 3, and War Story 1, fix 1: the label is dropped at the scrape. After that one server has up to 300,000 lines with the same labels. They are duplicates and not a sum. The Prometheus docs warn that the metrics must still be uniquely labelled after `labeldrop`. Drop the metric, or fix it in the code.
- 11, last answer: data that is 45 s old gives `for: 1m` "a much smaller real debounce margin". A fixed delay moves the start and the end by the same time. The rule still sees one full minute.
- 4.7: "the system that's supposed to detect 'region X is down' cannot itself live only in region X". In the design each stack watches its own region only, and the global layer pages for nothing. Who watches a region from outside is said only in the table of 8.
- 4.6, code: a label set that is gone from the result counts as healthy. A service that dies and sends nothing sends "resolved" for its own alert.
- 5: the push gateway is the path for "Ephemeral/serverless, client-side/mobile". The Prometheus docs advise it only for batch jobs of a whole service, because it keeps the last value for ever and the `up` sign is lost.
- 4.3: 26 to 35 TB a day is for 10 million points each second, about 750 GB a day for 6.7 million. The two are compared as one saving.
- 10: a rule "never apply backpressure to the thing measuring the outage" is said to be in 8. It is not there.

## case_studies/design_nearby_friends.md

Clips

- **phone-asks-less-when-still** (B)
  - Heading: 4.b Location Ingest, and War Story 1
  - Idea: each look at the position costs battery. A phone that lies still doubles the time between two looks. The first step makes it quick again.
  - Rests on: "exponential back-off while stationary, capped at STATIONARY_INTERVAL_MAX"
  - Steps: 1 a phone on a desk, a battery, a time line. 2 the fixed way: a look each 30 s, always the same place. 3 the battery is empty in the afternoon. 4 go back: no move, so wait 1 minute. 5 then 2 minutes. 6 then 4, and no more than 4. 7 the owner walks off: a look each 30 s again. 8 on the time line: many looks while walking, few on the desk.
  - Numbers: 30 s, 60 s, 120 s, 240 s (code in 4.b), 2,880 looks a day against about 1,200 (War Story 1).
  - Diagram: none, new.
  - Same idea: `resilience_patterns/` (wait longer after each try) uses the same doubling for another reason. Keep both.

Uses a clip of another page

- 4.c, one update for all friends: **one-comment-one-publish** (`realtime_updates/`).
- 4.h and War Story 3, the limit is as long as the beat: **timeout-too-short** (`failure_detection_and_membership/`).
- 4.e, 13 m apart and in two cells: **driver-across-the-cell-edge** (`geospatial_indexing/`).
- 4.j, after a lost line: **missed-messages-after-reconnect** (`realtime_updates/`), in its short form: read the state again.
- 4.f, rounded distances: see **circles-find-the-user** (`design_tinder.md`).

Stills

- 4.f, table: rings around the viewer at 0.1, 1 and 5 miles, and in each ring the text that he sees.
- 4.b, 4.d and 4.h: four clocks on one time line. Heartbeat 25 s, presence limit 45 s, position 30 s to 4 minutes, position record 10 minutes. The page has them in four places, and War Story 3 and one pitfall come from mixing them up.

Page faults

- 4.b and 11: the list `onlineMutualFriends` is made and never used. `publish` goes to everybody who is subscribed. So consent is checked when a friend subscribes, not "at publish time". The answer in 11 ("No, because ... resolved fresh ... on every publish") is wrong, and 9 says the opposite: a removed friend "keeps receiving updates until their gateway processes the unsubscribe".
- 1 against 4.b, 4.d and 8: Ghost Mode takes the person off every map "at once". The code only stops new writes. The record stays up to 10 minutes and the friends get no message. It must delete the record and publish "gone".
- 4.f: rounding "removes the raw material triangulation needs, independent of any rate limit". It does not. A viewer who sends false own positions can look for the point where the shown number changes, and three such points give the exact place. Snap the position to a grid first, then compute the distance. Source: the Bumble report of Robert Heaton, 2021.
- 4.g against 4.a and 4.h: the battery is said to depend on about 1,200 position fixes a day. The heartbeat each 25 s wakes the radio 3,456 times a day and is not counted. A phone in the background also cannot hold the socket open that way.
- 4.h, 4.a and War Story 3: when a presence key runs out, nothing is published. Only `onDisconnect` sends `presence:offline`. So a dead phone stays subscribed, and the flapping of the story cannot unsubscribe anyone with this code.
- 4.h, `onDisconnect`: it deletes the key without a look at the gateway in it. After a quick change to another gateway the late close of the old line marks a connected user as offline.
- 4.a, `onDisconnect`: it unsubscribes the gateway from the channel of the friend, also when other users on this gateway still need it. It needs a count.
- 4.h and 10: 15 `EXISTS` for each update are 2.06 million reads each second. The page calls this cheap, and the sizing table has only the 480,000 writes.
- 1 against 4.f: a friend 8 miles away shows "~8 mi" in 1. In the table above 5 miles only the city is shown. 1 also asks for a map, and a distance alone gives no point on a map.
- 2: 11.9 and 71.3 billion are "in the same order of magnitude" as 3.5 billion. The second is 20 times as much.

## case_studies/design_netflix.md

Clips

- **player-picks-each-piece** (A)
  - Heading: 4, Adaptive Bitrate Streaming, How the Client Selects Quality
  - Idea: a film is cut into short pieces, and each piece exists in several sizes. The player chooses the size again for each piece, from the speed of the line and from what it still has in store.
  - Rests on: "The switch happens chunk-by-chunk, not stream-wide"
  - Steps: 1 a film as a row of pieces, with four lanes of quality. 2 one fixed quality: the line gets slow, the store runs empty, the picture stops. 3 go back: start with a middle size. 4 the store fills to 30 s and the line is fast: take the next piece one lane up. 5 the line gets slow, the store falls. 6 under 10 s: take the next piece from a low lane. 7 small pieces come fast, the store fills again. 8 the line is good: back up. The picture never stopped.
  - Numbers: more than 30 s and 1.5 times the next rate to go up, under 10 s to go down, 2 to 10 s for a piece (flowchart), 0.75, 2, 4.3 and 15.6 Mbps (table).
  - Diagram: replaces nothing. The flowchart in 4 shows the rule, the clip shows the ride.
  - Same idea: `design_youtube_upload_pipeline.md`, `design_live_streaming.md`, `frontend_platform/`, `design_video_conferencing.md` (there the server chooses). One clip.
- **films-move-in-at-night** (B)
  - Heading: 4, Content Pre-Positioning
  - Idea: the films travel at night, when the lines are empty. In the evening they are already in the network of the viewer, and the long line stays free.
  - Rests on: "Netflix does not wait for a cache miss to populate edge nodes"
  - Steps: 1 a long line, a box in the network of the viewer, many homes. 2 the usual way: the first viewer asks, the box is empty, the film comes over the long line. 3 at 20:00 all ask at once and the line is full. 4 go back to 3 in the morning: the line is empty, the best-liked films move in. 5 20:00: all ask, the box answers. 6 the long line is quiet. 7 a rare film is not in the box, one request goes far.
  - Numbers: 3 to 6 in the morning, 120 TB for a box, about 50 PB for all films (4, 10). The second one has a fault, see below.
  - Diagram: adds to the flowchart in 4. That one has no clock.
  - Same idea: `cdn/` (push against pull). One clip.

Uses a clip of another page

- 9, War Story 1, a region goes away: **next-region-falls-too** and **users-leave-one-by-one** (`global_traffic_management/`).
- 4, breaker: **breaker-opens-and-tests** (`resilience_patterns/`).
- 4, two databases for films and money: no clip.

Stills

- 4 and 8, encoding by scene: one time line of a film with calm and wild scenes. Draw the fixed rate as a flat line and the chosen rate as steps. Colour what is wasted in calm scenes and what is missing in wild ones.

Page faults

- 2 and 10: the best variant of a two-hour film has about 15 GB. So 120 variants have at most 1.8 TB, and most of them are far smaller. "~3 TB" for a title, 50 PB for all and 1.5 PB a month do not fit to this.
- 4 (Fallback Hierarchy), 8 (Capacity Crisis) and War Story 2 against 6 and 8: S3 is the third source for viewers, and "AWS-backed fill" takes the overflow. 8 also says AWS serves "only the control plane, never the video itself", and 6 says Open Connect delivers 100%.
- 8, Data Residency: private data of EU users is "stored only in eu-west-1". The same section keeps three copies in each of the three regions, and 10 counts them (about 15 TB). With the first rule the loss of eu-west-1 cannot be answered from another region.
- 4, `viewing_history`: the rows are sorted by `watched_at` first. "Continue watching" needs the position for one `content_id`, and that means reading the whole history. It needs a second table with the title as the first sort key.
- 4, A/B tests: `user_id % N` puts the same people into the test group of each of the hundreds of tests. Use a hash with the name of the test in it.
- 4, A/B tests: a test "runs until the significance test fires". Looking again and again until it fires gives too many false winners. Fix the length first, or use a sequential test.
- 9, War Story 1: Denominator is called a "multi-CDN DNS abstraction". It controls several DNS providers, not CDNs.
- 3 and 4 against 2 and 10: "30+ variants" against about 120.

## case_studies/design_notification_system.md

Clips

- **ok-answer-hides-failed-messages** (B)
  - Heading: 9, War Story 2
  - Idea: one call carries 500 messages, and the call as a whole says "fine". Inside the answer each message has its own result, and the failed ones are lost if nobody looks.
  - Rests on: "marks ALL 500 as sent, regardless"
  - Steps: 1 a bundle of messages goes to the provider. 2 the answer comes back: OK. 3 the wrong way: all get a tick. 4 the phones: about one in three got nothing, and no alarm rings. 5 go back: open the answer, each message has its own mark. 6 the good ones get a tick. 7 "too fast" and "try later" go back into the queue. 8 a dead address is taken off the list. 9 the failed ones go out again, now nearly all phones have it.
  - Numbers: 500 for a call, 68% before, more than 99.5% after (War Story 2, the page says that the numbers are made up for the example).
  - Diagram: none, new.
  - Same idea: bulk calls in `backend/` and `design_email_service.md`. One clip.

Uses a clip of another page

- 4.1 and War Story 1, the same mail three times: **crash-before-offset-saved** (`message_queues/`). It fits only when the claim fault below is repaired, because its table is written after the work.
- 4.3, a code for the login waits behind 100 million adverts: **long-jobs-fill-the-pool** (`long_running_tasks_and_workflows/`).
- 4.4, token bucket: **tokens-fill-the-bucket** (`rate_limiting/`). Breaker: **breaker-opens-and-tests** (`resilience_patterns/`).
- 4.5, the producer slows down when the queue grows: **full-queue-slows-the-sender** (`resilience_patterns/backpressure_and_load_shedding.md`).
- War Story 4, the town clock moves and the saved number does not: **clock-change-moves-the-job** (`design_distributed_job_scheduler.md`).

Stills

- 9, War Story 3: one broken database in the middle, seven services around it, each with an arrow to the users. Next to it the repaired form: seven arrows to one page for the engineer. 2 million false messages in 90 s.
- War Story 4: two clock rows for one night, the real town time and the time that the system believes, one hour apart. The quiet window 22:00 to 8:00 is drawn on both, and the hour from 7:00 to 8:00 is coloured.

Page faults

- 2: "FCM: No hard documented cap on total throughput". The Firebase page "FCM Throttling and Quotas" gives a default of 600,000 messages in a minute for a project, that is 10,000/s, and 429 above it. So 145,000/s in 4.5 is 14.5 times the default. 100 million messages take about 167 minutes, not 11.5, until a higher quota is granted.
- 4.5: the campaign takes 145,000/s, the full peak budget, and shares the FCM project with login codes. The Kafka topics are separate, the quota is not. The campaign needs a lower share.
- 4.1 and War Story 1: the key is claimed before the call. When SES fails or the worker dies after the claim, the second try finds the key and skips. The mail is lost. 1 says "must never be silently dropped". Claim with a short lease and set "done" after the call.
- 4.1, backstop: the row in the Status DB is written after the call (`markSent` in 4.4). Its conflict shows that two mails went out. It does not stop the second one.
- 4.2, code: a normal message in quiet hours returns `SEND_NOW`, the same value as outside quiet hours. The caller cannot see that it must make it silent. The flowchart has a fourth result that the enum does not have.
- 10: 50 to 70 pods read one topic with 24 partitions. In one consumer group at most 24 of them get work. The runbook in 8 (scale out, "not a repartitioning operation") has the same limit.
- 10: 20,250/s is called the "push transactional share". It is all push traffic in 2 (70% of 29,000).
- 8: the page rings at more than 5 minutes of backlog on the transactional topics. The promise is 5 seconds.
- War Story 4: the title says 3am and the text says 6 to 7am. An error of one hour on a window that ends at 8:00 lets messages out from 7:00.
- 11, scheduled sends: "9am user-local-time" is turned into UTC once at enqueue. War Story 4 teaches the opposite: keep the zone name and calculate late.
- 11, Cost Estimate: SMS costs about $150M a year, the rest "low-to-mid six figures". That is more than two orders of magnitude, not one. Email (200 million a day) is not in the sum.

## case_studies/design_object_storage_s3.md

Clips

- **any-six-of-nine-bring-it-back** (A)
  - Heading: 4.2 Durability, and 3, Chunking and Erasure-Coding Layout
  - Idea: a piece of a file is cut into six parts, and three extra parts are calculated from them. Any six of the nine are enough to get the piece back, so a full building can be lost.
  - Rests on: "any 6 of the 9 are sufficient to reconstruct the original chunk"
  - Steps: 1 a 64 MB piece. 2 the simple way: three full copies, 192 MB. 3 go back: cut it into six parts. 4 three extra parts are calculated, 96 MB in all. 5 three parts go into each of three buildings. 6 one building goes dark, three parts are gone. 7 the other six come together and the piece is whole. 8 the lost three are calculated again and stored in new places.
  - Numbers: 64 MB and 10.7 MB for a part (10), 3.0 and 1.5 times the space (4.2), 6 and 3, three zones.
  - Diagram: adds to the flowchart in 3. That one shows where the parts go and not how they come back.
  - Same idea: `database/`, `devops/` storage pages, `cs_fundamentals/` (error correction). One clip.
- **repair-fills-the-road** (B)
  - Heading: 9, War Story 1, and the runbook in 8
  - Idea: when a rack dies, the repair of all its parts uses the same network as the readers. With a limit, and with the most damaged pieces first, the readers do not notice it.
  - Rests on: "p99 read latency for objects with no connection whatsoever to the failed rack spiked roughly 10x"
  - Steps: 1 readers use a network link, there is room. 2 a rack dies. 3 the wrong way: all repairs start at once and fill the link. 4 readers of other files wait ten times as long. 5 go back: repair gets 15% of the link. 6 the queue is sorted: a piece with six parts left goes first, one with eight waits. 7 readers stay fast, the queue gets shorter over hours.
  - Numbers: 10x, 10 to 20% (War Story 1), 15% (10), 6, 7 and 8 of 9.
  - Diagram: adds to the state diagram in 8, Key Metrics.
  - Same idea: `design_distributed_cache.md`, `database/` (rebuild of a replica). No other page shows it.

Uses a clip of another page

- 4.3: **big-file-in-parts** and **storage-says-it-arrived** (`large_blobs_and_media_pipelines/`).
- 11, `If-Match`: **version-check-and-retry** (`event_sourcing_cqrs/`).
- 5, reference counts for shared parts: **last-owner-frees-the-piece** (`design_google_drive.md`).
- War Story 2, all new keys at the end: the clip belongs to `database/sharding_and_partitioning`. The story on this page has a fault, see below.

No clip for 4.4. The sequence diagram already shows that the record comes last.

Stills

- 4.1: a sorted key list cut into shards, once with time as the start of the key (all new keys at the right end) and once with a short hash in front (new keys all over).
- 2: share of objects and share of bytes as two bars, one over the other, with the five size bands.

Page faults

- War Story 2: the key is `telemetry/{deviceId}/{time}`. New keys go to the end of each device's own range, so with tens of thousands of devices they are spread over the full key space. "every new object's key sorted lexicographically after every previously-written key" is wrong for it. The story needs the time in front of the device.
- War Story 2, 8 and 4.1: the index is sharded by `bucketId`. A hash in front of the key moves nothing then, because the bucket stays on one shard. The fix needs a split of the bucket by key range or by hash.
- War Story 2: listing one device does not need 256 scans. The hash comes from `deviceId`, so the reader can calculate the one prefix. Also "2-byte hex prefix" gives 65,536 values, and 256 values are two hex characters.
- 2: 0.5% of the objects are larger than 5 GB. That alone makes the average at least 25 MB, not 512 KB. The 2.5% above 100 MB add 2.5 MB more.
- 2: 1,000,000 PUTs/s make 100 billion objects in 28 hours. The total of 100 billion and the write rate do not fit, unless nearly all objects are deleted within a day.
- 4.4: a write is acknowledged with 6 of 9 parts. At this moment the loss of one part loses the object, and 8 rings the alarm at 6 of 9. Acknowledge at 8 or 9, or say what protects the object until then.
- 4.1, code: `put` without versions calls `versions.clear()`, and `delete` takes the record out before it sets `pendingGc`. The sweep in 4.6 scans the index for this mark, so it never finds the old parts and they stay for ever.
- 4.2 and 10: 1.2 x 10^-6 is the chance without any repair for a full year, but 10 calls it the chance "in the same repair window". It is also a chance for one 64 MB piece and is used as the chance for an object. A 5 TB object has about 78,000 pieces.
- 10: a per-shard chance that is one or two orders smaller makes the loss of four shards 4 to 8 orders smaller, so 10^-10 to 10^-14, not 10^-8 to 10^-11.
- 10 against War Story 1: the queue has "hundreds of millions" of pieces in 9 and "tens of millions" in 10. With 3,750/s, 300 million need 22 hours and not a few.
- 4.3, code: the combined ETag hashes the hex text of the part hashes. S3 joins the 16 raw bytes of each part hash, so the result differs.
- 6: Azure LRS keeps the copies in one data centre, ZRS in three or more zones, and GRS adds a second region (Azure Storage redundancy page). It is no choice between copies and erasure coding, as 6 says twice.
- 4.2: a rack loss costs "at most 1-2 shards". The diagram in 3 puts each part on its own rack, so it is one.

## case_studies/design_offline_first_notes_sync.md

Clips

- **merge-needs-the-old-copy** (A)
  - Heading: 4.1 The Merge: One Rule per Field
  - Idea: two copies of a note changed apart. Only the old copy that both started from shows who changed what, and with it both edits fit into one note.
  - Rests on: "Without it, \"mine has a tag that theirs lacks\" could mean that I added it or that they removed it."
  - Steps: 1 one note on two devices: flights, hotel, visa. 2 the phone changes "flights" to "flights booked". 3 the laptop adds "rail pass". 4 the wrong way: lay the two side by side, nobody can tell an added line from a removed one. 5 go back: put the old copy between them. 6 a line that only one side changed takes the change. 7 both edits are in the note. 8 now both change the same line: their text stays in the note, mine becomes a second note.
  - Numbers: none. The lines are those of the code in 4.1.
  - Diagram: adds to the flowchart of the four cases.
  - Same idea: `sync_and_conflict_resolution/` (**my-edits-stay-on-top** shows the order, not the merge), git merge in `devops/`. One clip.
- **conflict-with-my-own-upload** (B)
  - Heading: 4.5 False Conflict After a Lost Response
  - Idea: the answer to an upload is lost. The phone sends again, the server calls it old, and the phone fights with its own text.
  - Rests on: "The app had a conflict with its own earlier upload."
  - Steps: 1 one phone, a note "milk". 2 it sends "milk, eggs", the server stores it as version 2. 3 the answer is lost in a tunnel. 4 she types one more character. 5 the phone sends again with the old base: "stale". 6 it pulls version 2, does not know it, and makes a conflict copy. 7 go back: the server keeps the answer to batch 5. 8 the phone asks for batch 5 again and gets "ok, version 2". 9 the extra character goes out as a normal edit.
  - Numbers: version 2 (4.5). The batch number is an example.
  - Diagram: none, new.
  - Same idea: it is a special case of **idempotency-key-retry** (`api_design/`). Make it only after that clip.

Uses a clip of another page

- 3, one round of sync, and 4.3: **my-edits-stay-on-top** (`sync_and_conflict_resolution/`).
- 4.2, commit order and feed order: **cursor-skips-a-late-row** (same page).
- War Story 3: **missed-delete-comes-back** (`failure_detection_and_membership/`).
- 4.7, a loop of notebooks: **two-moves-make-a-loop** (`sync_and_conflict_resolution/`).
- 4.6: **storage-says-it-arrived** (`large_blobs_and_media_pipelines/`).

Stills

- War Story 1: one paragraph as one block (two edits hit the same block, conflict) and as three sentences (the edits hit sentence 1 and 3, both fit).

Page faults (I ran the code of section 4: 500 random runs, no line lost)

- 1 against 4.1: "if two edits overlap, both texts remain visible to the user". For the title the other text goes only into the history. Say "both note bodies", or show the lost title.
- 10, Hint Hub: 960,000 connections on 30 nodes are 32,000 for each node, not 50,000. After one node fails about 530 clients reconnect in a second, not 830.

## case_studies/design_online_auction.md

Clips

- **hidden-top-bid-moves-the-price** (A)
  - Heading: 4 (b) Proxy Bidding
  - Idea: each bidder tells the system a secret top price. The highest one leads, and the price that all see is only one step above the second highest.
  - Rests on: "The visible price is the **second-highest maximum plus one increment**, capped at the leader's maximum."
  - Steps: 1 A gives 40 as top price, the price shows 10. 2 B gives 25: A stays in front, the price goes to 26. 3 C gives 40: the same top, A was first, the price is 40. 4 C gives 55: C leads, the price is 41. 5 A gives 41.50: too low, 42 is the least. 6 A gives 60: A leads, the price is 56. 7 all see 56, only A and the system know the 60.
  - Numbers: the table of the worked sequence, steps of 0.50 and 1.00 dollars (4 b).
  - Diagram: adds to the table. The bars for the secret top prices are new.
  - Same idea: `design_ad_serving_rtb.md` (second price), `lld/system_design_problems/OnlineAuction.md`. One clip.
- **old-timer-closes-too-early** (A)
  - Heading: 4 (c) Close Semantics, and 9, War Story 3
  - Idea: a late bid moves the end of the auction. The timer for the old end is still there and closes it at the old time.
  - Rests on: "If it forgets, the old timer fires a close at 19:00:00 against an auction that should still be open."
  - Steps: 1 a time line, end and timer at 19:00:00. 2 a bid at 18:59:50. 3 the end moves to 19:01:50, a second timer is set. 4 the old timer rings at 19:00:00 and the auction closes, although the clock shows 1:50 left. 5 go back: each timer carries the end that it was set for. 6 it rings at 19:00:00, the owner compares: the end is later now, ignore it. 7 the timer of 19:01:50 rings and closes.
  - Numbers: 18:59:50, 19:00:00, 19:01:50, two minutes (War Story 3).
  - Diagram: none, new. The state diagram in 4 (c) does not show the time.
  - Same idea: `design_distributed_job_scheduler.md`, `lld/system_design_problems/OnlineAuction.md`, debounce in `frontend_platform/`. One clip.
- **bid-and-close-in-one-queue** (B)
  - Heading: 3, Why the Close Is Owned by the Same Writer, and 4 (c)
  - Idea: a last bid and the end of the auction come at the same moment. When both go through one queue, one is before the other and there is nothing to argue about.
  - Rests on: "makes \"was this bid before the close\" a comparison of two sequence numbers"
  - Steps: 1 two doors to the row: bids and a separate close job. 2 both arrive in the same moment, the luckier lock wins, one run ends with A and one with B. 3 go back: one queue, one worker. 4 the bid gets number 1,846, the close 1,847. 5 the bid counts, then the auction ends. 6 the next bid gets 1,848: too late. 7 a second run from the list gives the same winner.
  - Numbers: 1,847 (3), 40 ms before the end (4 c). 1,846 and 1,848 are examples.
  - Diagram: adds to the flowchart in 3.
  - Same idea: `design_stock_exchange.md` (sequencer), `database/`. One clip can serve both if it shows orders instead of bids.

Uses a clip of another page

- 4 (a), two bids read the same price: **last-item-sold-twice** (`coordination_and_contention/`). Here the price goes down as well, and the sequence diagram shows it.
- 4 (a), old owner writes after a pause: **lock-pause-fencing-token** (`coordination_and_contention/`).
- 4 (f): **idempotency-key-retry** (`api_design/`).
- 4 (e): **one-comment-one-publish** (`realtime_updates/`). War Story 4: **retry-storm-with-jitter** (`resilience_patterns/`).
- 4 (c), timers: **timer-wheel-turns** (`design_distributed_job_scheduler.md`).

Stills

- 4 (e), what a watcher sees: one time line with 10 price changes in a second and under it the 4 updates that are sent, each with the last price before it.

Page faults

- 4 (a), SQL: the check `fence_token <= :fence_token` compares with a column that no statement ever writes. It stays 0, so an old owner always passes. `SET fence_token = :fence_token` is missing, and the new owner must write it when it takes over. The close has no version check, so there nothing stops the old owner.
- 5, Lua script: "A changed price makes the script reject" is wrong. The script compares the bid with `min_next` from the caller and never reads the price in Redis. It also makes the new bidder the leader without a look at `leader_max`, and it never writes a price. The race of 4 (a) is still there.
- 4 (d) and 11: "Because the price only goes up, a stale cache can only be too low". 4 (i) removes bids of a cheater and calculates the price again, so it can go down. Then the filter refuses good bids. It also refuses a leader who raises the own top by less than one step, which `resolve` accepts.
- 2, fan-out: 600 is the number of attempts in the last minute. About one in four is accepted (2, Bids), so about 150 price changes and 125,000 messages/s, not 500,000. The limit of 4 updates a second then saves nothing on average, only in the last seconds.
- 10, Worked Check: 75 bids reach the owner in 2 s, so at most 75 commits, about 38/s. "At most 400 commits in 2 s = 200/s, which is exactly the ceiling" is wrong, and so is the reason for the own shard.
- 4 (d), event loop: each command changes `live` before `uow.commit()`. When the commit fails, the memory holds bids that the database does not have. The loop needs to throw the state away and load it again.
- War Story 1: the first run had committed `CLOSED`. A bid that comes after it must fail on `status = 'OPEN'`, so it cannot change the leader. The story needs a bid path without this check, or a commit that was lost in the failover.

## case_studies/design_online_judge.md

Clips

- **waiting-time-is-not-run-time** (A)
  - Heading: 4 (d) Measuring Time and Memory So Verdicts Repeat
  - Idea: on a busy machine a program is stopped again and again and waits for its turn. A wall clock counts the waiting, the CPU clock counts only the work.
  - Rests on: "CPU time does not count time the program spent waiting for the CPU, so a busy host does not turn a fast program into a `TLE`."
  - Steps: 1 one program alone on a core, 0.94 s of work, the limit is 1.0 s, passed. 2 the same program next to a neighbour: work, wait, work, wait. 3 the wall clock runs on while it waits and shows 1.06 s: too slow. 4 the same code, two verdicts. 5 go back: a second clock stands still while the program waits. 6 it shows 0.94 s in both runs. 7 a program that only sleeps: the CPU clock stays at 0, so the wall clock keeps a far limit of 4 s.
  - Numbers: 0.94 s, 1.06 s, 1.0 s (Intuition), wall limit 3 times the CPU limit plus 1 s (4 d).
  - Diagram: none, new.
  - Same idea: `cs_fundamentals/` (scheduling), `devops/linux_and_os_fundamentals`, `observability/continuous_profiling.md`. One clip.
- **one-program-becomes-thousands** (B)
  - Heading: 4 (c) The Sandbox, Broken Then Fixed
  - Idea: a hostile program makes copies of itself. Killing the first one does not stop the others. A limit on the whole group does.
  - Rests on: "The grandchildren keep running and take down every other slot on the host."
  - Steps: 1 a host with several slots, one gets a hostile program. 2 it makes two, four, eight copies. 3 the time limit kills the first one only. 4 the copies fill the process table, the other slots stop. 5 go back: a fence around the slot with a limit of one process. 6 the copy is refused. 7 the time is over, all in the fence is killed at once, the neighbours never noticed it.
  - Numbers: 30 slots for a host (2), limit 1 for C++ (table in 4 c).
  - Diagram: adds to the drawing of the rings in 4 (c).
  - Same idea: `devops/linux_and_os_fundamentals`, `devops/container_runtimes_and_oci`, `cs_fundamentals/` (processes). One clip.

Uses a clip of another page

- 4 (b), a slow worker sends an old result: **lock-pause-fencing-token** (`coordination_and_contention/`). A lease that is too short: **lease-ends-before-the-job** (`long_running_tasks_and_workflows/`).
- War Story 3, runs before contest submits: **long-jobs-fill-the-pool** (`long_running_tasks_and_workflows/`), with lanes in place of pools.
- 4 (a): **idempotency-key-retry** (`api_design/`).

Stills

- 4 (c) and (f): the box and its surroundings. In the box: the binary, `input.txt`, `output.txt`. Outside: the expected output, the checker, the network, other boxes. The rings in 4 (c) show the layers and not what is in reach.
- 2, Latency Budget: one bar of about 4 s, with the 3.0 s of the 60 tests as the largest part.

Page faults

- 4 (a), code: the lane is `isContest ? CONTEST : (isRun ? RUN : SUBMIT)`. A Run in a contest goes into the CONTEST lane with the submits. War Story 3 is about exactly these Runs, so the fix does not solve it, and "more than 1 Run in flight" is possible.
- 4 (b): the lease is 60 s and the page names no renewal. 60 tests with a limit of 1 s, each at 0.95 s and run three times (4 d), need 171 s. The lease ends, a second and a third worker start, and an honest slow program ends as `SystemError`.
- 4 (b): the dispatcher is split by `problemId`. A contest has 4 problems, so the opening rush for the easy one meets one instance. The per-user cap is kept in the memory of each instance, so it does not hold over all problems.
- 10, Little's Law: the 450 jobs/s leave out the 300 contest runs/s, but the 1,287 busy cores contain them. Right: about 747 jobs/s, 1.7 core-s for a job, and a queue limit of about 1,500 for 2 s of wait.
- 2, early exit: 40% stop at test 20 and save 40 x 0.05 core-s = 2.0, so 0.8 core-s for a submit on average, not 0.4.
- 3, state diagram: a rejudge moves `Judged` back to `Queued`, and then the update in 4 (b) writes over the verdict. 4 (h) says that a rejudge writes a new row.
- 4 (d) and 11: "Nothing on a host makes a deterministic program finish faster". The table of the same section lists boost, which does. The rule holds only after boost is off and on one class of host.

## case_studies/design_payment_system.md

Clips: none of its own. The big ideas of the page are the subject of other pages, and War Story 1 has a before and after drawing already.

Uses a clip of another page

- 4.1 and War Story 1, charged twice after a lost answer: **idempotency-key-retry** (`api_design/`). This page is the best second home for it. Two retries at once: **same-key-at-same-time** (`distributed_transactions/`).
- 4.4: **outbox-one-transaction** (`distributed_transactions/`). 4.3: **saga-undoes-backwards** (same page).
- War Story 2: **last-item-sold-twice** (`coordination_and_contention/`), with a balance in place of the last item.
- War Story 3, the answer comes too late and the work is done again: **slow-request-runs-three-times** (`long_running_tasks_and_workflows/`).
- 4.2, two transfers in opposite directions wait for each other: **deadlock-two-transfers** (`database/concurrency_control_and_locking`).
- 4.2, a charge as pairs of entries that sum to zero: the clip belongs to `fintech/double_entry_ledger_design`. A payment with an unknown result after a timeout: `fintech/idempotency_and_exactly_once_money_movement`.

Stills

- 4.2, currency bridge: four accounts in two columns, USD and EUR. $100.00 goes from the merchant to the USD position, 92.14 EUR from the EUR position to the merchant. The sum under each column is zero, the half cent stands next to it. The page has it only as four list items.
- 4.2: one charge and one refund as rows of the ledger (clearing, merchant, fee) with the balance after each row.

Page faults

- 4.3, state diagram: `PENDING --> FAILED` for "declined, timeout". A timeout says nothing about the charge. The card may be charged while the order is cancelled. The Key insight of the page says this itself. It needs a state `UNKNOWN`, and the same key must be sent again until the PSP answers.
- 8, PSP outage: the switch to a second PSP is safe only for payments that the first PSP never saw. For an unknown result it charges twice. The runbook says "new charge attempts" and does not name this case.
- 4.1, code: when the server dies after `claim`, or `processCharge` throws, the row stays `IN_PROGRESS`. Every retry gets 409 until the row is deleted after 24 hours. It needs a time limit and a recovery step.
- 3 against 4.1 and 4.4: the key is said to be written "atomically in one transaction" with the payment and the outbox row. The code claims it in a statement of its own before the payment exists.
- 4.6, code: `event_id` is claimed in its own statement, then the ledger is written. A crash between them loses the entry, because the next delivery finds the id and gets 200. War Story 3 makes the gap larger: it answers 200 after the claim and does the work later. Both writes belong in one transaction, or the event must be stored first.
- 4.2, currency bridge: `FX_POSITION_EUR` "is short EUR 92.14". The `CHECK` and the `UPDATE` let only `PSP_CLEARING` go below zero, so step 4 fails with insufficient funds. `FX_POSITION` and `MERCHANT_PAYABLE` are also not in the list of account types.
- 10, pool: 10 connections give "1,000-2,000 transfers/sec". Each charge also updates the one `PLATFORM_FEES` row and holds its lock for the 2 to 5 ms of the transaction. So one row allows 200 to 500 a second, below the peak of 580. Split the fee account or book fees later in one sum.
- War Story 4: rounding errors of `double` are said to reach four figures after 2.4 billion entries. A test with 5 million random amounts gave an error of 0.00001 dollars on a sum of 500 million. Errors of this kind stay far below a dollar here. A four-figure gap needs another cause, such as rounding each amount to a cent in two places.
- 4.1, table `idempotency_keys`: the key alone is the primary key. Two merchants that send the same key hit each other: the second one gets the stored answer of the first or an error. Fix: the key is (merchant, key).
- 4.3 and 11, refund: the full amount goes back from `MERCHANT_PAYABLE`, but the merchant got the amount less the fee, and a payout may have emptied the account. The `CHECK` in 4.2 does not let this account go below zero, so the refund fails. Fix: say who pays, and let the account go below zero or take it from the next payout.
- 4.4, code: each event type has its own topic, and several relays take rows with `SKIP LOCKED`. So `PaymentSucceeded` can be read before `PaymentInitiated`. Fix: one topic with the payment as the key, and one relay for each payment.
- 4.4, comment: consumers must drop a copy by `(aggregate_id, event_type)`. Two partial refunds of one payment have the same pair, so the second is dropped. Fix: use the id of the outbox row.
- 7, 8 and 10 make Redis the place of the key ("critical-path dependency"). 4.1 makes the PostgreSQL row the judge and calls Redis a copy for fast reads. Fix: keep 4.1, then a Redis outage only makes reads slower.
- War Story 4, rule: "use a string or integer minor units in API payloads, never a JSON number". An integer in JSON is a JSON number. Fix: say "never a fraction".

## case_studies/design_proximity_service.md

Clips

- **closed-shop-still-shows-open** (B)
  - Heading: 4.5 "Open Now" freshness, War Story 2
  - Idea: one stored copy holds facts of two speeds. The name of a shop may be old, the open sign may not. Two copies with two time limits, and a push when the owner changes the sign.
  - Rests on: "a long TTL (good for the static 99% of fields) makes "open now" dangerously stale"
  - Steps: 1 a search stores the whole shop card for one hour, sign "open". 2 the owner turns the sign to "closed". 3 the next searcher gets the old card and walks to a locked door. 4 go back: cut the card in two, name and address for hours, sign for 45 seconds. 5 the owner turns the sign. 6 the push throws only the small sign away. 7 the next search reads the sign again: closed. 8 the push is lost: the sign still dies by itself after 45 seconds.
  - Numbers: 1 hour (War Story 2), 45 s (code in 4.5), 30 to 60 s (table in 4.5).
  - Diagram: adds to the table of the two caches. No drawing there.
  - Same idea: `blocked-user-still-gets-in` (`security_and_auth/`) shows an old answer that stays valid. This one adds the split. Keep both only if there is room.

Uses a clip of another page

- 4.1 and War Story 1: **driver-across-the-cell-edge** (`geospatial_indexing/`), with a coffee shop in place of the driver.
- 4.4: **zoom-out-until-ten** (same page). The limits here are 20 and 2,000.
- 4.6: **outbox-one-transaction** (`distributed_transactions/`).
- 4.6, an old update arrives after the delete: **late-write-brings-the-old-key-back** (`design_leaderboard.md`).
- War Story 3, each search waits for all 20 shards: **slowest-shard-decides** (`database_sharding/`).

Stills

- 3 or 4.1: a funnel with the counts, 50 million places, about 1,000 near, the filtered set, 20 shown. Next to each step the store that does it. The page has the counts in text only.
- 4.3, worked example: two stacked bars. A is 0.320 distance, 0.2775 rating, 0.2375 text, 0. B is 0.040, 0.2925, 0.150, 0.05. The eye sees that distance decides.
- War Story 3: one city map twice. On the left the shops have 20 colours at random, the circle of the search touches all. On the right the colours are areas, the circle touches one or two. The bar chart there shows only the result.

Page faults

- 4.2, 4.5: the search index filters by `"open_now": true`, but the owner's change goes only to the Status Cache ("bypasses everything else"). So the filter reads a field that nobody updates in time. A shop that closed stays in the results, and a shop that opened again stays out. The page needs the check after the search with more than 20 results fetched, or a small update of the index.
- War Story 2: the copy was stored "the previous evening" with a one hour limit, so it is gone long before the morning. And the flag was set "well before opening hours". The story works only with a limit of about 12 hours, or with a flag that is set after opening.
- 4.6: the updater "issues `GEOADD` for the new coordinates and `ZREM` for the old geohash entry". In one Redis geo key the member is the business id. `GEOADD` moves it, and `ZREM` of the same id then deletes the shop. `ZREM` is right only when the old place is in another key.
- 4.6, deletes: external versions in Elasticsearch protect against a late update only for a short time, because the version of a deleted document is dropped after `index.gc_deletes`, 60 seconds by default. Redis has no version check at all. Keep the delete mark in the index for longer, or check the version in the consumer.
- 2, 4.4 and 10 name precision 6 for a 2 km search. A block of 3 by 3 such cells is 3.6 by 1.8 km, so it does not hold a circle of 4 km. The code in 4.1 picks precision 5 for 2 km. The answer on the 50 km search says that the cell is "roughly half" the radius, the code asks for a cell of at least twice the radius.
- 4.7: "a replication factor of 2-3 (§10)". Section 10 needs about 750 copies of 20 shards, which is 37 copies each, and says itself that it is not three.
- 4.3: the page warns that with a high weight a 5-star place at 1.9 km would never beat a 2-star place at 100 m. With its own weights that is already so: 0.32 against 0.455, with equal text match.
- 11, long TTL: hours of old data in the Attributes Cache are called "well within the 'minutes'" limit of section 1. They are not. The limit holds only with the push on each change, which 4.5 calls optional.
- 2 and 10: 24 bytes for an entry with geohash text, id, latitude and longitude. The two numbers take 16 bytes and an id 8. A Redis sorted set also adds a list node and a hash entry for each member. The index is several times larger than 1.2 GB. It still fits in one server.
- 4.4: the loop counts places before the filters. A search for open sushi can find 900 places near and only 2 that match, and then it does not widen.

## case_studies/design_search_autocomplete.md

Clips

- **answers-wait-at-every-letter** (A)
  - Heading: 4.1 Trie with precomputed top-K completions
  - Idea: the work is done once, before anybody types. Each word leaves its name on every letter of its path. A key press then only takes one step and reads the list that waits there.
  - Rests on: "the work is paid once here, at build time, for every prefix length" (comment in the code of `insert`, two lines there)
  - Steps: 1 a user types "s", "e", "a". 2 wrong way: at each key the server walks the whole branch below and compares all words. 3 go back, at night: "seattle" goes down its path and leaves its name on each letter. 4 "search" and "seafood" do the same. 5 a letter keeps only the best ten, the weakest name falls out. 6 day: "s" is one step, the list is there. 7 "e", "a": one step each, a list each. 8 key by key, no search.
  - Numbers: 10 names for each letter, 5 million words, 500,000 requests a second (2, 4.1). The three words are in 4.6. The counts of the words are examples, the page gives none.
  - Diagram: new. The page has no picture of the tree.
  - Same idea: `cs_fundamentals` tries, `database/search_engines`. One clip.
- **old-answer-lands-last** (B)
  - Heading: 11, "Why does client-side debounce matter for both UX and backend load?"
  - Idea: answers do not come back in the order of the keys. A late answer for a shorter word can cover the right one.
  - Rests on: "stale responses for shorter prefixes arrive after the request for a longer prefix"
  - Steps: 1 the user types "ne", a request leaves. 2 types "net", a second request leaves. 3 the answer for "net" is back, the list is right. 4 the slow answer for "ne" arrives and covers it. 5 go back: the box waits for a short pause before it asks, so one request leaves. 6 a late answer still comes: the box compares it with the text on the screen and drops it.
  - Numbers: pause of 100 to 150 ms (3).
  - Diagram: new. Step 6 is not on the page. Add the sentence first (see page faults).
  - Same idea: `react/` effects and `frontend_platform/` requests. One clip.

Uses a clip of another page

- 9 War Story 3: **cache-stampede-one-refill** (`caching/`).
- 4.6: **slowest-shard-decides** (`database_sharding/`) and **each-shard-sends-its-full-top** (`design_leaderboard.md`).
- 9 War Story 4: **one-key-fills-one-shard** (`database_sharding/`), with the letter "s".

Stills

- 9 War Story 1: memory of one server over time, two lines. Build on the server: 1.25 GB, then 2.5 GB for some minutes, with the limit above it. Build elsewhere: 1.25 GB with one short peak at the swap.
- 4.4 or War Story 2: a time line from the news event. At 1 minute the fast path shows the word, at 10 minutes the full rebuild shows it.
- 4.6: time bars of a loop over 32 slow shards with 30 ms each, 960 ms, against one shared limit of 30 ms.

Page faults

- 9 War Story 3 and 11: a random time limit is given as the first fix for one hot key. It helps only when many keys expire together. One key expires for all readers in the same instant, with or without the random part. Only one refill at a time, or a refresh before the end, helps here.
- 3, 5, 10: Redis stands in front of the servers for the hot letters. Section 5 says that the tree in memory answers faster than Redis, and section 10 says that connections limit a server and the lookup does not. So the cache makes the hot path slower and saves nothing. A list of ready answers in the memory of each server does the same without the network.
- 4.8, code: all marks of class `Mn` are removed. This is right for "café". It destroys other scripts. A run of the same rule turned Hindi "मुंबई" into "मबई" and Japanese "が" into "か". Section 4.7 has a region in South Asia. Fold the marks for Latin letters only, and keep the original text for the screen, because the tree would show "cafe".
- 4.8: "`AutocompleteTrie` (4.1) is untouched". Its nodes are `Map<Character, TrieNode>`. A key that is a word, a syllable or a code point outside the basic plane does not fit into a `Character`. The key type must change to `String`.
- 4.3: a factor of 0.9 for each 10 minutes is said to keep a query that is "popular every day". Half of the score is gone after 66 minutes, and after one day the factor is 0.0000003. It needs a factor close to 0.999, or two scores, one slow and one fast.
- 4.6 against 5 and 11: for the same case, a corpus that no longer fits, 4.6 names one fix (ask all shards) and section 5 names Redis with one key for each prefix. The second one needs one lookup and no fan-out, because the list for a prefix is ready. 4.6 also does not give the price of its fix: each shard gets the full 500,000 requests a second, so 16 shards need 16 times the servers.
- 2: "even with debouncing" a query of 20 characters makes 20 requests. That is one for each key, so the pause saves nothing in this estimate. Section 11 then calls 20 the number that debouncing gives.
- 9 War Story 5 refuses prefixes of one letter. Section 3 and 10 build the Redis cache for exactly these.
- 4.1: `insert` is called O(length x K) and in the same sentence O(log K) for each letter. The `remove` of an existing entry is O(K).
- 11, debounce: a pause makes late answers rare and does not remove them. The client must also drop an answer that does not belong to the text on the screen.

## case_studies/design_stock_exchange.md

Clips

- **first-in-line-trades-first** (A)
  - Heading: 4.1 Order book data structure, worked example
  - Idea: the best price goes first. At one price the order that came first goes first, also when a later one is larger.
  - Rests on: "always match against the **best price** first (lowest ask for a buy, highest bid for a sell); among orders at that best price, match against the **earliest-arrived** order first"
  - Steps: 1 the sell side has three prices: 101.02 with 1,000, 101.04 with 500 and then 100, 101.05 with 200. 2 a buy of 1,700 up to 101.04 arrives. 3 it takes the 1,000 at 101.02, that price is empty and goes. 4 at 101.04 it takes the 500 that came first. 5 then the 100 behind it. 6 the next price is 101.05, too high: stop. 7 the last 100 stay on the buy side at 101.04, at the end of the line. 8 the best sell price is now 101.05.
  - Numbers: the book in 4.1. The size of 1,700 is new, because the example on the page is wrong (see page faults).
  - Diagram: replaces the text drawing of the book and the six steps.
  - Same idea: `fintech/order_books_and_matching_engines` owns this subject. One clip, made there.
- **lock-race-picks-the-winner** (A)
  - Heading: 4.2 Single writer per symbol, War Story 1
  - Idea: with two workers, the lock decides who is first, and it decides differently on each run. With one worker that reads numbered orders, each run gives the same trades.
  - Rests on: "the relative order in which the two threads acquire the lock determines which order is treated as "first"" (in bold on the page)
  - Steps: 1 order A gets number 100, order B number 101. 2 two workers take one each and run for the lock. 3 A is first: A gets the shares. 4 play the same day again. 5 B is first this time: B gets the shares. 6 same input, two results. 7 go back: one worker, a line of numbers. 8 100, then 101. Play it again: the same.
  - Numbers: 100 and 101 are examples, the log in 4.3 starts at 100.
  - Diagram: adds to the flowchart in 4.2, which shows only the good design.
  - Same idea: `fintech/exchange_architecture_and_determinism`, `java/concurrency`. One clip.

Uses a clip of another page

- 4.3, load the last snapshot and play the log forward: **replay-shows-the-past** (`event_sourcing_cqrs/`).
- 4.4 and War Story 2, a lost message makes the copy of the book wrong: the clip belongs to `fintech/market_data_feeds_and_multicast`. Until it exists, **missed-messages-after-reconnect** (`realtime_updates/`) shows the gap in the numbers.
- 4.2 and 8, an old owner wakes up after its lease: **lock-pause-fencing-token** (`coordination_and_contention/`).

Stills

- 10, latency budget: one order as a time bar. Parse 0.1 to 0.5, risk 0.05 to 0.2, copy to other servers 1 to 10, match 0.1 to 2, report 0.1 to 0.5 microseconds. A mark after the copy says "accepted", a mark at the end says "filled".
- 5: tree against ladder for the same six prices. Left a tree with a path of steps to the best price. Right an array with one cell for each cent and a pointer.
- 11, closing auction: two step lines, shares to buy and shares to sell at each price. The price where the most shares can trade is marked. `fintech/market_microstructure_and_order_types` can own it.

Page faults

- 4.1, worked example: "Best ask is $101.04 (the book's lowest ask price...)". The book above it has 1,000 shares at 101.02. A buy of 1,200 takes 1,000 at 101.02 and 200 of order 799 at 101.04. There is no third trade and nothing rests. All six steps are wrong. The drawing also says that the best ask is "at top", but it stands at the bottom, next to the spread.
- 4.4: each delta carries "the same sequence number assigned by the sequencer", and a client accepts only the last number plus 1. One order can make many deltas, and a rejected FOK order makes none. So a correct client sees repeated numbers and false gaps. The feed needs a count of its own, with the order number as a field.
- 4.1, code: trades take `nextSequenceNum++`, the same number line as the orders. A buy that makes three trades uses the numbers of the next orders. 4.4 then uses this number as the key against double reports.
- 4.1, code: there is no cancel. Section 2 says that 97 to 99% of the messages do not trade, so cancel is the most common work. With `ArrayDeque` it is a search through the line. The book needs a map from order id to a linked list node.
- 4.6: buying power is lowered when a fill occurs. Orders that wait in the book are not counted, so a firm can send ten orders that each use its full limit. The amount must be held when the order is accepted and given back on a cancel.
- 4.7: the orders of a halt are "processed in their original sequence order, exactly as if they'd arrived during continuous trading", and in the same sentence by one auction. An auction trades all at one price, and the order of arrival only breaks ties.
- 4.5 and 4.7: a stop order that fires gets a new number, and a halt ends when a timer runs out. Both come from inside the engine or from a clock. In a replay they happen again or at another place. The page must say that timer events go through the log, and that a fired stop is either logged or computed again, one of the two.
- 2: the top 100 symbols are 40 to 50% of 5 million messages a second, so 20,000 to 25,000 each. The next heading asks for 50,000 to 200,000 sustained for each. This fits only if their peaks do not fall together, and the page does not say so.
- 9, War Story 1: the trades of "every prior day" could not be proven, "before the system went live".
- 9, War Story 2: wrong orders were stopped by "other participants' pre-trade risk checks". In 4.6 the check is a step of the exchange on the order of the sender.

## case_studies/design_tinder.md

Clips

- **two-likes-one-match** (A)
  - Heading: 4(d) Swipes and exactly-once match creation, War Story 1
  - Idea: two people like each other in the same moment. Each one looks first, sees nothing, and writes. Nobody makes the match. One shared card for the two of them, changed one after the other, finds it each time.
  - Rests on: "Two concurrent likes each read "no" before either writes, so the match is lost"
  - Steps: 1 Alice likes Bob: has Bob liked me? No. 2 at the same time Bob asks the same: no. 3 both likes are written, no match. 4 nobody looks again. 5 go back: one card for the pair, always with the smaller number first. 6 Alice ticks her side. 7 Bob waits, then ticks his side. 8 both ticks are there and the match is empty: the match is made, once. 9 the same like arrives again: the match is there, nothing changes.
  - Numbers: within about 100 ms (War Story 1).
  - Diagram: adds to the sequence diagram of the broken way. The fix has only SQL.
  - Same idea: `write-skew-doctors` in `database/` is the same fault in general form. Keep both, the shared card is new here.
- **circles-find-the-user** (A)
  - Heading: 4(h) Location privacy, War Story 5
  - Idea: a distance alone is enough to find a person, if the asker can stand in three places. With a rounded place the circles meet in the middle of a square, and all people in that square look the same.
  - Rests on: "a client that can request the distance repeatedly while pretending to stand at different points can solve for the target's position (trilateration)"
  - Steps: 1 a fake viewer stands at one point and gets a distance: a circle. 2 a second point: two circles, two places left. 3 a third point: one place, the home of the user. 4 go back: the server moves the user to the middle of a square of about 1 km. 5 the same three questions. 6 the circles meet in the middle of the square. 7 the user walks inside the square, the answer stays the same.
  - Numbers: three viewers, about 100 m (War Story 5), square of about 1 km, whole miles, at least 1 mile (4.h).
  - Diagram: new. The page has none for this part.
  - Same idea: `design_nearby_friends.md` uses this clip.
- **cells-poured-into-shards** (B)
  - Heading: 4(a) Geosharding the discovery index
  - Idea: walk over the map in one long line and fill a bucket with the load of each cell. A full bucket is one shard. So a city gives many small shards and the country gives a few large ones.
  - Rests on: "pour each cell's load into a "container" until the next cell would overflow it; then start a new geoshard"
  - Steps: 1 a map in cells, dark cells have many users. 2 wrong way: cut the map in equal areas, the city shard is far too full. 3 go back: one line runs through all cells, next to each other on the map. 4 the first cell pours into the bucket. 5 the next ones follow until one does not fit. 6 the bucket closes and gets a colour on the map. 7 in the city a bucket is full after two cells. 8 in the country it takes twenty. 9 try another bucket size and keep the one with the most equal shards.
  - Numbers: 1,000 ml, 40 to 100 shards, both from Tinder (4.a). The loads and the numbers of cells are examples.
  - Diagram: new. The page has the steps as a list and as code.

Uses a clip of another page

- 4(d), retry after a crash: **crash-before-offset-saved** (`message_queues/`).
- 4(a), 1 slow shard holds up the deck: **slowest-shard-decides** (`database_sharding/`).
- 4(a), a new mapping with two sets of indices: **online-table-copy-swap** (`system_migrations/`).
- 4(b), a user moves to another shard: **driver-across-the-cell-edge** (`geospatial_indexing/`) shows the edge. The table on this page is enough for the order of the two writes.
- 4(c), the filter of seen profiles: the Bloom filter clip belongs to `cs_fundamentals/` or `database/`.

Stills

- 4(a): a map with the circle of the viewer over cells of level 7. The cells it touches have the colours of three shards, the other 52 are grey. The flowchart there has no map.
- 2, S2 levels: one circle with a radius of 50 miles over grids of level 6, 7 and 9: 1, 4 and 63 cells of area, plus the edges. The table gives only areas.

Page faults

- 4(d), code: `applyLike` commits, then `outbox.emit` runs as a second step. If the process dies between them, the replay finds `match_id` set, gets zero rows and emits nothing. The match exists and nobody hears of it. The outbox row must be in the same transaction. The text after the code calls exactly this replay safe.
- 4(h): the server stores a snapped location, "never the raw GPS fix". The code in 4(b) writes the raw `lat` and `lng` to `locationStore`.
- 4(d), table and state diagram: `UNMATCHED` has no column, so chat cannot read it from the pair. `UNLIKE` of 4(i) has no arrow back to `NONE`.
- 4(e), code: `incrementAndGet` runs for each ranked candidate, also for those after place 50 that are not shown. The budget of a profile is used up without a single view. Count when the card is shown.
- 8, regional outage: a swipe that is sent again is called safe because of its swipe id. The history table has the time as its key and no swipe id, so a second send makes a second row.

## case_studies/design_top_k_heavy_hitters.md

Clips

- **smallest-of-four-counters** (A)
  - Heading: 4.2 The Count-Min Sketch, 4.4 Broken to fixed
  - Idea: many keys share a small grid of counters. A quiet key can sit on the counter of a star and look like a star. Four rows with four different places: the smallest of the four numbers is close to the truth.
  - Rests on: "the `min` across rows discards the row-1 accident and returns something close to the true count"
  - Steps: 1 one row of counters, each key has one place in it. 2 the star video adds 108,959 to its counter. 3 a quiet video has the same place and adds its own few. 4 ask for the quiet one: 110,611, it is now second on the list. 5 go back: four rows, in each row a key has another place. 6 the star fills four counters. 7 the quiet one meets it in the first row only. 8 ask: take the smallest of the four. The star falls away. 9 the grid never grows, with any number of keys.
  - Numbers: 108,959 and 110,611 (4.3, 4.4). The true count of the quiet video follows from the page: 110,611 is 11,642% too high, so it is about 942.
  - Diagram: replaces the text drawing in 4.2. The result tables stay.
  - Same idea: `cs_fundamentals/probabilistic_and_streaming_structures`. One clip.
- **new-key-takes-the-smallest-seat** (B)
  - Heading: 4.5 Space-Saving
  - Idea: a table with a few seats. A new key throws out the key with the smallest count and takes over that count plus one. So a count can be too high and never too low, and the big ones never leave.
  - Rests on: "evict the entry with the minimum count**, and insert the new key with count `evicted_min_count + 1`"
  - Steps: 1 four seats with counts. 2 a known key arrives: plus one. 3 a new key arrives and no seat is free. 4 wrong way: it starts at 1, and a key that came back after a break looks new each time. 5 go back: the smallest key leaves, with count 7. 6 the new key takes the seat with 8. 7 next to it stands "up to 7 too high". 8 the big keys at the top are never the smallest, so they stay.
  - Numbers: rule and bound (N divided by the number of seats) from 4.5. The counts are examples.
  - Diagram: new.
  - Same idea: `cs_fundamentals/probabilistic_and_streaming_structures`. One clip.

Uses a clip of another page

- 4.7, the ring of minutes: **last-five-one-minute-buckets** (`database/`).
- 4.9, a short list from each partition: **each-shard-sends-its-full-top** (`design_leaderboard.md`).
- 4.1 and 4.9, one viral key on one partition: **one-key-fills-one-shard** (`database_sharding/`).

Stills

- 2 against 10: bars on a log scale. Exact table for one hour 3.6 GB, one hour of sketches 6.4 MB, one minute 106 KB.
- 9, error in relation to the count: a line of 400 events drawn against the bars of the ranks 1 to 100. It is nothing next to 108,959 and larger than a bar of 90.

Page faults

- 4.9: "loses the majority of the true top-100 at every partition count tested". The table above it says 73, 37 and 0. The advice and the answer in 11 repeat it ("failed badly and consistently"). In the same table a cutoff of 50, also below 100, loses 26 and then 0.
- 4.9, second finding: the reason is given as "dilutes the competing noise". The cause is chance. With few events in each partition the lists differ from each other, so the union is wider. I ran the test of the page again: 512 partitions and a cutoff of 20 lose 41 of 100 with 1 million events and 69 with 6 million. The page plans 24 million events a minute on 512 partitions, so its own test looks better than its real case.
- 4.5 and 5: "§4.3's 106 KB production-sized CMS". The run in 4.3 has 3,398 by 4 counters, which is 53 KB. The 106 KB belong to 5,437 by 5. So "90x smaller" for the same accuracy is about 45x.
- 4.5: "Doubling `m` to 500". From 50 to 500 is ten times.
- 4.2: "a ~34,000x reduction for one window" compares an exact table for one hour with a sketch for one minute. For one hour it is 6.4 MB, about 560 times smaller. The aim in section 2, "500x less", is right.
- 4.4: `video_00050` has "a true count in the low hundreds". 110,611 at 11,642% too high gives 942.
- 3, 4.8, 8 and 10: a partition sends its sketch once a minute in the diagram, and every 15 seconds in the text. If it sends the sketch of the open minute four times and the merge adds all four, each event counts up to four times. The merge must keep the last one of each partition for each minute.
- 5, counter width: 4 bytes are enough for one minute. The "today" view adds a day, 13 billion events. A key with a third of them passes 4.29 billion. The sum needs 8 bytes.
- 11, blocklist: the answer says that the design cannot leave a key out. The sketch cannot, but the list of candidates can: drop the key before the sort. 4.2 also says that a plain sketch allows subtraction.

## case_studies/design_twitter.md

Clips: none of its own. The page applies the ideas of other pages to one product. Each moving part has an owner.

Uses a clip of another page

- 4, Options A to C: **celebrity-fan-out** (`fan_out_and_feeds/`).
- 9, War Story 2, empty cache after a restart: **cache-stampede-one-refill** (`caching/`) and **cache-gone-small-database** (`cost_aware_architecture/`).
- 4, Trending Topics: **smallest-of-four-counters** (`design_top_k_heavy_hitters.md`), **last-five-one-minute-buckets** (`database/`), here with 12 buckets of 5 minutes.
- 4, like counters: **many-likes-one-write** (`scaling_reads_and_writes/`).
- 9, War Story 5: **id-clock-steps-back** (already made).

Stills

- 11, "home timeline" against "user timeline": three authors, each with the list of the own tweets. Below them the home list of one reader, with the same tweets mixed by time, each in the color of its author. The question says that people mix these two up, and the page has no picture of it.
- 9, War Story 3: a line of follower counts with three bands. Below 1,000 write at once. 1,000 to 10,000 write with a limit. Above 10,000 read later. The three rules stand in a list only.

Page faults

- 11, exactly-once push: the key is `hash(tweet_id, recipient_id, notification_type)`. The person who acts is not in it. When a second person likes the same tweet, the key is the same, and the service drops that notification as a copy. The key needs the actor or the event ID.
- 9, War Story 3: "Hot Partition". The home timelines are spread by a hash of the follower. So 100 million writes load all shards alike, and no partition is hotter than another. At the page's own 1.2 million writes a second it takes about 83 seconds. A hot partition comes from the other side: all readers ask for the one row of the star.
- 9, War Story 3: "max 50K writes/sec per tweet" for accounts of 1,000 to 10,000 followers. Such a tweet has at most 10,000 writes, so the limit never acts.
- 9, War Story 3 and 11: tweets of stars arrive "within 5-30 seconds (vs. <1s for normal users)". With the pull path there is no fan-out to wait for. The tweet is there at the next read.
- 9, War Story 2: "33x normal load" divides the storm at the peak (1 million loads a second) by the average (300,000 loads). For the same load it is 200 reads against 20, so 10 times.
- 10: the fleets are sized for the average. 6 million reads a second give 200 nodes. The peak of 1 million loads gives 20 million reads, about 670 nodes at the same rate per node.
- 8, Conflict Resolution: like counters as a G-counter. A G-counter only grows, and a like can be taken back. It needs a PN-counter. Source: Shapiro and others, RR-7506 (from memory, not opened).
- 8, Replication Lag: "it does promise [read-your-writes] within the user's home region via stickiness". The store writes with QUORUM and reads with ONE. With three copies, a read can reach the copy that has not got the write.
- 8, Cross-Region Failover: the last 5 seconds are missing "until restored from snapshot". A snapshot is older than these 5 seconds. They come back only with the lost region or its log. Section 1 says that a posted tweet must not be lost.
- 11, ranked feed: "a Redis sorted set scored by `tweet_id`". Section 4 uses the time in milliseconds. A Redis score is a double and is exact up to 2^53, and a Snowflake ID is larger.
- 4, CDN Strategy: "no purge to coordinate". A deleted or banned picture must leave the edges before the year is over. That needs a purge.

## case_studies/design_uber.md

Clips

- **wait-a-little-match-together** (A)
  - Heading: 6 Real-World Implementations, DISCO. The place for the clip is 4 Matching Algorithm.
  - Idea: the first rider takes the closest car, and the next rider gets a car far away. When the system waits a moment and looks at all riders and cars together, the sum of the waits is smaller.
  - Rests on: "matches several drivers to several riders simultaneously rather than greedily one-at-a-time"
  - Steps: 1 two cars and one rider on a road. 2 the rider asks and gets the closest car, 2 minutes away. 3 a second later another rider asks. 4 only the far car is left: 9 minutes. Sum 11. 5 go back. 6 hold the first request for a moment. 7 now two riders and two cars: try both pairings. 8 the first rider takes the other car, 3 minutes, the second takes the close one, 3 minutes. Sum 6. 9 the price: each rider waits a moment for the answer.
  - Numbers: the minutes are examples. The page gives none.
  - Diagram: new. The flowchart in 4 shows only the one-by-one way.
  - Same idea: a courier with several orders in `design_local_delivery_service.md`. One clip.
- **price-rises-until-drivers-come** (B)
  - Heading: 4 Surge Pricing
  - Idea: the price is a loop. Many requests and few cars raise it, then cars come and some riders wait, and it falls again.
  - Rests on: "raise surge multiplier to incentivize more drivers to come online"
  - Steps: 1 one cell, 10 cars, 4 requests: ratio 0.4, factor 1.0. 2 a concert ends: 25 requests, 10 cars, ratio 2.5. 3 the next minute: factor 2.0. 4 some riders wait. 5 cars from the cells around drive in. 6 next minute: 12 requests, 15 cars, ratio 0.8, factor 1.2. 7 the crowd is gone: 1.0.
  - Numbers: ratios, factors and the one-minute step from the table in 4. The counts are examples.
  - Diagram: adds to the bar chart, which has no time in it.
  - Same idea: **zone-shrinks-when-orders-pile-up** (`design_local_delivery_service.md`) is the same loop with another lever. Keep both.

Uses a clip of another page

- 9, War Story 4, a car across the cell edge: **driver-across-the-cell-edge**, **zoom-out-until-ten** (`geospatial_indexing/`).
- 4 and 9, War Story 6, two requests for one driver: **last-item-sold-twice** (`coordination_and_contention/`).
- 4, trip states with the condition in the write: **version-check-and-retry** (`event_sourcing_cqrs/`).
- 4, lost event after the write: **outbox-one-transaction** (`distributed_transactions/`).
- 4, hold and capture: **hold-money-until-the-bill** (`design_ad_serving_rtb.md`).

Stills

- 9, War Story 4: 1, then 7, then 19 hexagons around the rider, with the circle of 0.8 km on top. Beside it 9 squares with the far corners marked. All numbers are in the text, and the page has no picture of a grid.
- 2: bars on a log scale. 375,000 positions a second at the peak from drivers, 125,000 from riders, 290 ride requests a second. It shows at once which part is hard.

Page faults

- 4 against 9, War Story 1: the sweeper removes each driver after 30 seconds without an update. War Story 1 says that drivers with an update older than 30 seconds stay "still matchable". When the position service is down, the sweeper empties the index in half a minute. The sweeper must stop when all drivers are silent.
- 9, War Story 1: "a full H3 index resync from Kafka replay took 2-3 minutes". Each driver sends a new position every 4 seconds. So the index is full again a few seconds after the start, and a replay of old positions brings nothing.
- 8 and 11, ten times the scale: Kafka "is the first thing that breaks" at 5 million updates a second. Section 6 says that Uber's Kafka carries trillions of messages a day. One trillion a day is 11.6 million a second. 5 million updates of 200 bytes are 1 GB a second.
- 4, Matching Algorithm against 1 and 10: a driver has 10 seconds to answer. The match must be ready "within 5 seconds of request", and "request-to-driver-assignment" under 500 ms. One slow driver breaks both. The page must say which part each number measures.
- 4, same place: the text says that a refusal goes on to the next driver in the ranked list. The diagram sends it back to the search.
- 4, geohash steps 2 and 3: look in the rider's own cell first, and at the 8 around it only when too few are found. This misses a closer car across the edge, the pitfall of War Story 4. Ask all 9 at once.
- 9, War Story 4 and 11: hexagons fix the edge problem. The ring search fixes it, with squares too. A search in one hexagon misses the car across the edge in the same way. "Uniform area per hex" is also wrong: at each resolution the largest cell has 1.99 times the area of the smallest. A geohash cell has 8 neighbors everywhere except at the poles, so "inconsistent neighbor counts at corners" does not hold. Source: h3geo.org, "Tables of Cell Statistics Across Resolutions".
- 10, surge: "~10,000 H3 cells per major city". At resolution 7 that is 51,600 km2 for each city, and 600 such cities are a fifth of all land. A city of 1,600 km2 has about 310 cells.
- 4 against 6 and 11: surge zones are geohash cells of precision 6 (0.7 km2) in 4, and H3 cells of resolution 7 (5.16 km2) later. The key `surge:dr5ru` has five characters, not six.
- 2 against 10: a trip record has 500 bytes, then 5 KB. 12.5 GB a day, then 125 GB.
- 5: trip data is "immutable" and so goes to Cassandra. The state machine in 4 updates the row of the trip at each step.
- 9, War Story 2: "no data loss due to semi-sync". After a timeout, 10 seconds by default, the primary goes on without an answer from a replica. Then a commit can be lost. Source: MySQL manual, "Configuring Semisynchronous Replication".
- 8: "10x Scale (50M Drivers ...)". Ten times 9 million is 90 million, and ten times the 1.5 million online is 15 million.
- 4, "Escrow Model": a hold on a card is not escrow. No third party keeps the money.

## case_studies/design_url_shortener.md

Clips

- **second-click-skips-the-server** (B)
  - Heading: 4 Redirect Mechanism, HTTP 301 vs. 302
  - Idea: with a permanent answer the browser remembers the target. The next click never comes to us, so the counter stands still, and a new target does not reach this browser.
  - Rests on: "Breaks analytics after first click"
  - Steps: 1 a browser clicks the short link, the counter goes to 1. 2 the answer is 301, "moved for good". The browser writes it down. 3 a second click: the browser goes to the target by itself. The counter stays at 1. 4 the owner changes the target. This browser still opens the old one. 5 go back. 6 the answer is 302, "for now", and the browser may not keep it. 7 the second click comes to the server: 2. 8 the new target works at once. The price is one more trip for each click.
  - Numbers: none on the page. The counts are examples.
  - Diagram: adds to the table. The page has no picture of two clicks.
  - Same idea: none found in `lists/backend.md`.

Uses a clip of another page

- 4, ID ranges for each counter server: **next-block-before-the-first-is-empty** (`design_distributed_unique_id.md`).
- 4, Redis nodes on a ring: **many-points-share-the-load** (`consistent_hashing/`) and **ring-one-server-leaves** (already made).
- 9, War Stories 2 and 4: **cache-stampede-one-refill**, **early-refresh-by-chance** (`caching/`), **cache-gone-small-database** (`cost_aware_architecture/`).
- 4, fixed window for the rate limit: **minute-edge-lets-double-through** (`rate_limiting/`).
- 4, two users want one alias: **last-item-sold-twice** (`coordination_and_contention/`).

Stills

- 4, Recommended Approach: three counter values in a row, 1000042, 1000043, 1000044. Left, plain Base62: `0004c9I`, `0004c9J`, `0004c9K`. Right, after the keyed shuffle: three codes far apart. The arrows go one to one. The shuffle is in the text only.
- 4, 301 and 302: three rows (301, 302 with `s-maxage=3600`, 302 without a cache) and three stops (browser, edge, server). Each row shows where the second click ends. The fault below comes from the missing picture.

Page faults

- 4 and 8, analytics: `s-maxage=3600` is said to keep "per-click analytics", because the browser comes back. It comes back to the edge only. The click event is written by the API server, and for an hour it does not see these clicks. The count must come from the logs of the edge. An expired or blocked link also lives up to an hour longer there.
- 4, Option A: `hash[:7]` takes seven hex digits of the MD5. That is 16^7 = 268 million codes, not 3.5 trillion. Half of the time the first collision comes at about 19,300 URLs, not at 2.2 million. The 2.2 million need seven Base62 digits of the hash.
- 8 and 11, ten times the scale: 100 billion redirects a month are 38,600 a second, not "1M redirects/sec average". One million fits 100 billion a day.
- 4, `click_events`: the key is (`short_url`, `clicked_at`), and the time has milliseconds. Two clicks on one link in the same millisecond become one row. A viral link with 100,000 clicks a second has 100 in each millisecond. The key needs an event ID, and the partition needs a time part.
- 4, Background sweep: the job deletes each link that stands in the list of the day. An owner who moves the date in the 30 days of grace is still in the old list, so the link dies. The job must check `expires_at` again before it deletes.
- 4 against 6 and 8: hard delete "frees short_url for reuse". Section 6 calls a short URL a long-term commitment, and section 8 says "Short codes are immutable once assigned". A printed link would open the page of a stranger.
- 9, Pitfall Summary: "Base62 spreads encoded IDs across the key space". Base62 keeps the order, and 4 shows it with `0004c9I` and `0004c9J`. The hash of the key spreads them.
- 4, counter and cache in one Redis: `allkeys-lru` may drop `url:count:...` before the flush to Cassandra. The counters need their own instance or another policy.
- 8, Replication: the lag is fine "because edge cache hides this". A new link has no copy at the edge. A click in another region within the lag gets a 404.
- 8, Conflict Resolution: a custom alias uses "a global lookup before assignment". That is check, then write, which section 11 rejects. The light transaction must run over all regions.
- 9, War Story 3: "~1 hour of creation capacity". With 20 servers (10), half a range of 1 million left on each, and 115 URLs a second, it is about 24 hours.
- 2, 10 and 11: 27 TB for five years. In 2 this is one copy of 182.5 billion URLs. In 10 it is three copies of 18 billion. The list in 11 mixes them: 100 million a day and "27 TB (with RF=3)". With three copies it is 82 TB.
- 4 and 11 against 10: the hot 20% need 4 GB (one day of URLs) or 360 GB (one year of URLs). The list in 11 keeps only "2-10 GB".
- 4, cache-aside code: an expired link gets 404. The diagram and the text say 410.
- 5: with a dead Kafka consumer "click events may be lost temporarily". They wait in Kafka. They are lost only when they get older than the retention time.
- 9, War Story 5: the attacker makes 10 million URLs in an hour. The same text allows 10,000 addresses with 100 each, so 1 million. And 4 gives an address without an account 10 an hour, not 100.

## case_studies/design_video_conferencing.md

Clips

- **weak-link-gets-the-small-picture** (A)
  - Heading: 4 (e) Simulcast, 4 (f) Congestion Control
  - Idea: the sender uploads three sizes once. The server picks one size for each viewer. So one viewer on a bad line gets a small picture, and the others notice nothing.
  - Rests on: "the slowest receiver never sets the sender's bitrate"
  - Steps: 1 one camera, a server in the middle, three viewers. 2 the camera sends three sizes: 1.5, 0.5 and 0.15 Mbps. 3 the server hands on one size for each viewer. 4 the line of the phone gets weak. 5 wrong way: its complaint goes to the camera, the camera sends less, and all three see a bad picture. 6 go back. 7 the complaint stops at the server. 8 the server gives the phone the next smaller size. 9 the other two keep the large one.
  - Numbers: the three rates from 2 and 4 (e).
  - Diagram: adds to the flowchart in 4 (e), which shows only one fixed state.
  - Same idea: **player-picks-each-piece** (`design_netflix.md`) has the same three sizes, but there the player picks. Keep both. `frontend_platform/realtime_in_the_browser` can show this one.
- **picture-flips-between-two-sizes** (A)
  - Heading: 4 (e), Broken Then Fixed
  - Idea: the measured speed of a line jumps around the border between two sizes. A server that follows each jump changes the size all the time. Two borders and a wait stop this: down at once, up only after four calm seconds.
  - Rests on: "separate thresholds for moving up and down, a hold time"
  - Steps: 1 a line with the need of the large size, 1.5 Mbps. 2 the estimate moves: 1.3, 1.6, 1.35, 1.55. 3 wrong way: the picture jumps up and down with it. 4 each jump up needs a full picture, which fills the line and pushes the estimate down. 5 go back: two borders, down below about 1.67, up above about 1.88. 6 the same estimates: the picture stays at the middle size. 7 the line gets better, 2.2. The clock starts. 8 after 4 seconds it goes up, once. 9 the line drops: down at once.
  - Numbers: 1.3 to 1.55, 4 s, factors 1.25 and 0.90 from the page. 1.67 = 1.5 / 0.90 and 1.88 = 1.5 x 1.25 are calculated. 2.2 is an example.
  - Diagram: new. The page has two blocks of code and no picture.
  - Same idea: autoscaling with two borders (`devops/`, `lld/` thermostat or elevator pages). One clip can serve them.
- **uneven-packets-even-sound** (B)
  - Heading: 2 Latency Budget, "Receiver jitter buffer"
  - Idea: sound packets leave at an even pace and arrive at an uneven one. A short wait at the receiver makes them even again. The wait grows on a restless line and shrinks on a calm one.
  - Rests on: "it grows when packet arrival times vary and shrinks when they settle"
  - Steps: 1 packets leave every 20 ms. 2 the net delays some more than others. 3 played at once: gaps and clicks. 4 go back. 5 keep a few packets for 40 ms, then play. 6 a late packet still comes in time. 7 a very late one misses its turn: the wait grows. 8 the line calms down: the wait shrinks, and people hear each other sooner.
  - Numbers: 20 ms packets, wait of 20 to 60 ms (table in 2).
  - Diagram: new.
  - Same idea: `llm/voice_agents`, `backend/udp_and_quic`, `frontend_platform/realtime_in_the_browser`. One clip for all.
- **everyone-asks-for-a-full-picture** (B)
  - Heading: 9, War Story 4: The Keyframe Storm
  - Idea: each viewer who loses a piece asks for a full picture. Full pictures are large, fill the sender's line and cause more loss.
  - Rests on: "Each receiver that lost part of a frame asked the sender for a keyframe, and the SFU forwarded every request."
  - Steps: 1 one sender, a server, many viewers. 2 small pictures of what changed flow. 3 one viewer loses a piece and asks for a full picture. 4 others ask too, 20 a second. 5 the sender sends full pictures back to back, its line is full. 6 more pieces get lost, all freeze. 7 go back. 8 the server keeps the last half second and sends the lost piece again. 9 for the rest it asks the sender at most once a second for all.
  - Numbers: 20 requests a second, 500 ms buffer, one request per 500 to 1,000 ms (4 (d), 9).
  - Diagram: new.
  - Same idea: the loop is that of **retry-storm-with-jitter** (`resilience_patterns/`). The way out is another one. Keep both.

Uses a clip of another page

- 4 (b), two people join an empty room at once: **last-item-sold-twice** (`coordination_and_contention/`). For the old server with the old number: **lock-pause-fencing-token** (same page).
- 4 (f), Pacing: **queue-with-a-steady-drain** (`rate_limiting/`).
- 4 (h), one copy over the ocean, many copies there: **one-comment-one-publish** (`realtime_updates/`).
- 8, drain a server before a new version: **finish-before-you-stop** (`load_balancing/`).

Stills

- 4 (c): three ways from a phone to the server, one below the other. UDP direct. TCP on 443 direct, one lost packet stops all behind it. TLS on 443 over a relay. Each with the wall that it passes and its cost. The page has a table only.
- 4 (d), Why rewriting is needed: two rows of packet numbers. In: ... 41,199, 41,200, then 9,850, 9,851. Out: ... 41,199, 41,200, 41,201, 41,202. The place of the switch is marked.
- 2, Latency Budget: one bar for the lower and one for the upper end, cut into the seven stages, with lines at 150 and 300 ms. The table has the numbers, but not which stage is the largest.

Page faults

- 4 (e), fixed `LayerSelector`: when the estimate falls after the 4 seconds, the `else` branch resets `upEligibleSince`, but `pendingUp` stays set. The next full picture of the large size then switches up, although the line is too weak. The branch must clear `pendingUp` too. Read from the code.
- 4 (e), same class: the step down changes the size at once. Each simulcast size is a stream of its own, and the table above says "Switching streams needs a keyframe on the new layer". So the step down needs a full picture too. Until it comes, only frame rate can go down.
- 4 (e), same class: the comment on `DOWN_MARGIN` says "drop when 10% short". The code goes down when the estimate is less than 11% above the need.
- 4 (g), `ActiveSpeakerTracker`: the score changes only when a packet arrives. Point 3 above the code says that silent people send nothing. So a person who stops talking keeps the old loud score and stays on top. The window must run by time, or missing packets must count as silence. Also, a new person with one loud packet has the average of one packet, so a door slam wins at once.
- 5 against 1 and 3: calls with two people go directly from one to the other. Then each sees the IP address of the other. Section 1 says "Participants' IP addresses are not exposed to each other".
- 4 (c): the table sends "Symmetric NATs" to the relay. The text below says that the direct way to a public server works for almost every NAT that lets UDP out. A symmetric NAT is a problem between two people behind NATs, not here.
- 8, SFU Host Failure: "Clients notice their media and WebSocket to the SFU fail". In this design the WebSocket goes to the signalling tier (3), and 11 uses it to ask for a new server.
- 9, War Story 4, and 4 (e): a new viewer "waits for the next periodic keyframe". A public discussion on the WebRTC list gives 3,000 frames between two of them in Chrome with VP8, so up to 100 seconds at 30 frames a second. Then the join target of 3 seconds needs a request or a set interval. The number is old (2013 and 2019). Check it before the fix.
- 2, Topology table: for 5 people the SFU row counts 4 streams, for 25 people it counts 25 ("1 speaker + 24 tiles"). A person does not get the own picture, so it is 1.5 + 23 x 0.15 = 4.95 Mbps.

## case_studies/design_web_crawler.md

Clips

- **one-clock-for-each-site** (A)
  - Heading: 4.2, "Why sharding the frontier by host hash ...", and 9, War Story 3
  - Idea: each machine is polite by itself, and together they still flood a small site. When all links of one site go to one machine, one clock is enough.
  - Rests on: "each enforced its own 1 request/sec politeness gate"
  - Steps: 1 a small site and ten machines. 2 links to this site come in. 3 wrong way: each link goes to a machine by the hash of the whole link. 4 each machine waits one second between two calls. 5 the site counts: ten calls in one second. It blocks us. 6 go back. 7 now the name of the site picks the machine. All its links stand in one line. 8 one clock opens the gate once a second. 9 the other machines work on other sites.
  - Numbers: 10 machines, 1 a second, about 10 a second in sum (9).
  - Diagram: adds to the flowchart in 3, which has no time.
  - Same idea: **same-key-same-partition** (`message_queues/`) sends one key to one place for the order. Here it is for the pace. Keep both.
- **sites-wait-while-others-load** (B)
  - Heading: 4.1 URL Frontier Internals
  - Idea: a few workers stay busy although each site must rest a second after a page. The queue always gives out the site that is ready first.
  - Rests on: "that host is simply skipped"
  - Steps: 1 four sites, each with a line of links and a time "free at". 2 a worker takes the site that is free first. 3 while it loads, no other worker may take this site. 4 done: "free at" is now plus one second, the site goes back into the row by its time. 5 the worker takes the next site that is free. 6 no site is free: the worker waits a short moment. 7 more workers do not help one big site: it still gets one page a second. 8 more sites do.
  - Numbers: 1 s rest (4.1), about 200 ms for one page (10).
  - Diagram: new. The page has 110 lines of Java for it.
- **many-words-vote-for-one-print** (A)
  - Heading: 4.4 SimHash
  - Idea: each group of words votes for or against each bit. The majority gives the fingerprint. A small change in the text changes a few votes, so the print stays nearly the same.
  - Rests on: "sum +1 if the bit is 1 in the shingle's"
  - Steps: 1 a text and an empty row of 8 bits. 2 the first group of words gives +1 or -1 to each place. 3 more groups, the sums grow. 4 above zero gives 1, else 0: this is the print. 5 change one word: four groups are new. 6 the sums move a little, and one bit near zero flips. 7 compare: 1 of 8 differs, so it is nearly the same text. 8 beside it a normal hash of both texts: about half of the bits differ.
  - Numbers: groups of 4 words, 64 bits, limit of 3 bits from the page. The clip shows 8 bits, as an example.
  - Diagram: new. The page has code only.
  - Same idea: `ml/` and `llm/` pages on cleaning training data. One clip.
- **full-filter-says-seen-to-all** (A)
  - Heading: 9, War Story 4: Bloom Filter Saturation
  - Idea: a Bloom filter never says that it is full. More and more bits are set, until a new link finds all its bits set by others and is dropped without a word.
  - Rests on: "silently dropping them from the frontier forever"
  - Steps: 1 a row of empty bits. 2 a link sets its few bits. 3 the same link comes again: all set, "seen", right. 4 a new link: one bit is empty, so it is new. 5 thousands more go in, half of the bits are set: 1 of 100 new links is lost. 6 four times as many: nearly all bits are set. 7 a new link: all its bits are set by others. "Seen". It is dropped, with no error. 8 now 68 of 100 new links go this way. 9 the way out: count what goes in, and open a second filter at 75%.
  - Numbers: 1%, 16%, 68% at 1, 2 and 4 times the planned number, 7 hashes, 75% (9). Half of the bits set at the planned size: 1 - e^(-0.73) = 0.52, from 4.3.
  - Diagram: adds to the bar chart. The chart shows how much, the clip shows why.
  - Same idea: `cs_fundamentals/probabilistic_and_streaming_structures` owns the plain Bloom filter clip. When it shows the full filter too, one clip is enough.
- **calendar-without-a-last-month** (B)
  - Heading: 9, War Story 1, and 4.5
  - Idea: each page makes a link to the next one, so the line of links for this site never gets empty. A counter for the depth ends it.
  - Rests on: "the frontier for that host never drained"
  - Steps: 1 a small site with a calendar. 2 load month 1: it has a link "next". 3 load 2, 3, 4: each brings one new link. 4 month 13, 200, 5,000. The line is never empty. 5 go back. 6 each link carries its distance from the start page. 7 at 20 the crawler stops to follow. 8 the seat is free for another site.
  - Numbers: depth 20, months 13 and more (9).
  - Diagram: new.

Uses a clip of another page

- 9, War Story 5, and 4.7: **replay-until-caught-up** (`data_platform_architecture/`) for the copy plus the events after it.
- 8, slow down, stop, test with one call: **breaker-opens-and-tests** (`resilience_patterns/`).
- 4.6, add a shard: **many-points-share-the-load** (`consistent_hashing/`).

Stills

- 9, War Story 2: two bars for one page. Before: 100 ms for the name, then 50 to 150 ms for the page. After: the name lookup lies inside the wait for the site, so the worker does only the page.
- 4.7: a line with a copy at 0 s, events after it, a crash at 45 s, and the restart that loads the copy and reads the events again. Below it what gets lost, what is loaded twice, and what is built again (robots.txt, DNS).

Page faults

- 9, War Story 1: "millions of requests" in three days at one request a second. Three days have 259,200 seconds. The step past `month=99999999` would take more than three years.
- 9, War Story 5 and 11: the lost links were "not yet marked" in the Bloom filter. By 4.3 the check runs before a link goes into the queue, and by War Story 4 "crawled, queued, and rejected" links all go in. So the filter does know the lost links, and it blocks them when they are found again. The loss is for good, which is worse than the page says.
- 3, diagram: the "URL seen before?" check comes after the fetcher. By 4.3 it runs in the Link Extractor, before the queue. The check of the content needs the text (4.4), but stands before the parser.
- 9, War Story 5 and 11: a restart "loses at most the last 30-60 seconds of newly-discovered URLs". The restart reads these from Kafka again (4.7), so they are not lost. What happens is that pages loaded after the copy are loaded a second time.
- 4.1, Java: a worker that dies never calls `onFetchComplete`. The site stays in `inFlight` for ever, and its link is gone. It needs a time limit for each task.
- 9, War Story 3: the ban came from a provider with thousands of small sites behind one block of addresses. One clock for each site does not stop many polite calls to the same block at once. The design needs a limit by IP address too.
- 9, War Story 3 against 10: "most hosts have roughly comparable URL counts", then "individual domains vary wildly in size", from 10 to 10 million pages.
- 9, War Story 2 and 11: the DNS cache hits 95% "since the same hosting providers/CDNs back a large fraction". A DNS cache works by the name of the host. Two sites at one provider need two lookups. The hits come from many pages of the same host.
- 10 against 4.2: 200 threads on 10 machines, then 200 machines with 50 threads each. And there are about 3,000 shards, each with its own workers, so more shards than threads.
- 10 against 2: raw pages grow by "multiple petabytes" a year (2), 80 to 100 TB a month (table in 10), and 250 to 350 TB a year (below the table). The last one also needs that the raw bytes of a page stay the same. A page with a date or a token in it has new bytes each time.
- 2, 9 and 10: the filter is planned for 1 billion links. The text gives 1 billion pages a month and tens of billions of links over the years. So it is full after the first month. The advice of 2 to 3 billion is too small too.
- 6, Common Crawl: 83 TiB for 2.1 billion pages "shows" about 170 KB for each page. It gives 43 KB, compressed. The 170 KB need the size before compression, which the page does not name.

## case_studies/design_whatsapp.md

Clips

- **dead-server-still-in-the-list** (A)
  - Heading: 4, WebSocket Connection Management, "Broken, then fixed"
  - Idea: the list says which server holds a phone's line. A server that dies cannot remove its own entries, so each entry must end by itself unless the server renews it.
  - Rests on: "any registry entry describing a live process must be a lease that the process renews"
  - Steps: 1 Bob's phone has a line to server 7, the list says "Bob: 7". 2 server 7 dies, the entry stays. 3 a message for Bob goes to server 7, 5 s of waiting, nothing. 4 go back: each entry has 30 s to live. 5 each sign of life, every 10 s, fills it up again. 6 server 7 dies, no more signs. 7 the entry ends after at most 30 s. 8 the next sender finds no entry: the message is stored and the phone gets a push.
  - Numbers: 30 s, 10 s, 5 s, 800,000 entries for one server (4).
  - Diagram: new, the page has code only.
  - Same idea: **lease-ends-before-the-job** (`long_running_tasks_and_workflows/`) and **lease-brings-the-job-back** (`database/`) hold a job, this one holds an address. Keep this clip. It also fits `realtime_updates/` and service discovery in `microservices/`.
- **each-message-its-own-key** (A)
  - Heading: 4, Double Ratchet, and 11, "How does the Double Ratchet provide forward secrecy"
  - Idea: each message has its own key, made from the last state, and the old key is destroyed. A thief who copies the state cannot open old messages, and the next answer locks him out again.
  - Rests on: "they can decrypt messages going forward (until the next DH ratchet step) but *cannot* decrypt previously sent messages"
  - Steps: 1 a chain state makes key 1. 2 key 1 locks message 1 and is destroyed, the chain moves one step. 3 the same for messages 2 and 3. 4 a thief copies the state of now. 5 he tries message 1: no way back in the chain. 6 he opens message 4. 7 Bob answers, both phones mix in a fresh secret. 8 the thief's copy no longer fits.
  - Numbers: none.
  - Diagram: adds to the flowchart of the ratchet.
  - Same idea: the key exchange clip of `cs_fundamentals/cryptography_fundamentals` shows how two people get one secret. This clip starts after it. **stolen-key-opens-nothing-old** (same page) has a new key for each session, here for each message. Keep both, or let this one serve both pages.
- **no-tick-send-again** (B)
  - Heading: 4, Message Flow, and 9, War Story 1
  - Idea: the phone keeps a message until the first tick. If the server dies, the phone sends it again, and the number on it stops a second copy.
  - Rests on: "Each replayed message carries a client-generated UUID as an idempotency key"
  - Steps: 1 Alice's phone puts the message with a number in its own list. 2 it goes to the server, which dies before it is saved. 3 no tick, the message stays in the list. 4 the phone connects to another server and sends it again. 5 saved: one tick, it leaves the list. 6 Bob's phone says "here": two ticks. 7 Bob opens the chat: blue. 8 a copy with the same number comes late and is dropped.
  - Numbers: 5 s until the phone sees the loss (9).
  - Diagram: adds to the sequence and state diagrams of Message Flow.
  - Same idea: **idempotency-key-retry** (`api_design/`). If only one is made, take that one.
- **one-leaves-all-change-the-lock** (B)
  - Heading: 4, Sender Key Distribution
  - Idea: each member holds the keys of all others. When one leaves, all who stay must make a new key and send it to each other.
  - Rests on: "every remaining member rotates their sender key and re-distributes"
  - Steps: 1 four members, each holds the keys of the other three. 2 one message is locked once and all can read it. 3 one member leaves, he still holds three keys. 4 he could read on. 5 each of the three makes a new key. 6 each sends it to the two others: six sends. 7 the old keys open nothing new. 8 the same with 1,024 members: about a million sends.
  - Numbers: 4 members are an example, 3 x 2 = 6. For 1,024: 1,023 x 1,022 = 1,045,506.
  - Diagram: adds to the bar chart "Sender Key Cost".
  - Source: a search result for the WhatsApp white paper says the same, all members clear their key when one leaves.

Uses a clip of another page

- 4, reconnect and offline queue: **missed-messages-after-reconnect** (`realtime_updates/`).
- 4, one forward for each server: **one-comment-one-publish** (`realtime_updates/`).
- 4 and 5, group messages, write for those online and read later for the rest: **celebrity-fan-out** (`fan_out_and_feeds/`).
- 4, Media Sharing: **storage-says-it-arrived** (`large_blobs_and_media_pipelines/`).
- 9, War Story 2: **hinted-handoff** (`failure_detection_and_membership/`).
- 9, push backlog: **retry-storm-with-jitter** (`resilience_patterns/`).

Stills

- 6, Connection Establishment: phone, server, phone in a row. Two tubes, one around each hop (Noise), one from end to end (Signal). Under it: who can read what.
- 5, backup key: two ways side by side. A password opens a vault that counts wrong tries and then gives the key. A 64-digit key is held by the user alone.

Page faults

- 4, fixed code, `onHeartbeat`: it only calls `EXPIRE`. If the key is gone (a Redis shard was lost, War Story 5), `EXPIRE` does nothing. The phone is connected but counts as offline until its next connect. Fix: write the entry again on each heartbeat. War Story 5 says "no message impact", but the routing entries are in the same Redis.
- 4, fixed code, `onClose`: it deletes without a check. A phone that moves to another server gets a new entry, and the late close of the old server removes it. Fix: delete only if `serverId` and `socketId` are still the same. `HSET` and `EXPIRE` are also two calls, a crash between them leaves an entry that never ends.
- 4, presence: `lastSeen` is inside the key that ends after 30 s. When it ends, there is no value left to write to the User DB. Fix: write the last seen time on a slower beat, or keep it in a key of its own.
- 4, `pending_delivery` has no TTL. A device that never returns keeps its rows for ever, and after 30 days they point at messages that are gone. Fix: the same 30 days.
- 4, comment on `group_members`: a set of 1,024 members "would be rewritten on every join and leave". The Cassandra docs (CQL types) say that inserts on sets "never incur a read-before-write internally". Only a frozen set is written whole. The other half is right, a set is read whole.
- 4, `TimeWindowCompactionStrategy` for rows that are deleted on delivery. The docs recommend it for time series and data that ends by TTL. A delete here is a mark in a later window, so the space comes back late. Fix: say so, or let the TTL do the work.
- 4, fan-out worker: it writes a row in `pending` for each offline device. The text above it and the decision in 5 say that offline members read the group log. Fix one of the two.
- 4, "~1,500 deliveries into ~30 network calls": with the 250 to 500 chat servers of the page and a quarter of the devices online (375), they lie on about 190 to 260 different servers. Fix: use this number. It is still a gain only for the online part.
- 4, "each tick stage requires the previous one first": the forward to Bob does not wait for the save. Bob's answer can come before the first tick. And if Bob has the message and the save failed, the server does not know the second copy. Bob's phone must drop it. Fix: say that the phone shows the highest state.
- 10, fan-out "5 recipients x 0.2" gives "~1.4x": it is 0.8 + 0.2 x 5 = 1.8. And 4 says that large groups alone make 100B deliveries a day, as many as all messages in 10.
- 10, "150B messages resident": 5% are late by one hour, and the page multiplies this by 30 days, as if none of them ever arrived. Fix: messages per day x share x mean waiting time.
- 10, media "Annual cold/archive ~18 PB/year" and its cost line: 5 deletes media after 30 days, about 1.5 PB. Fix: drop the line and the cost.
- 10, a 1 KB text is "four orders of magnitude smaller than a second of video": with 62 KB for a second (same section) it is less than two.
- 4 and 5 give WebSocket as the way of WhatsApp. 6 says a raw TCP line on 443 or 5222 with Noise. Fix: say that the design uses WebSocket and the real app does not.
- 11, order in a group "routing all messages for a group to the same Kafka partition": the forward in 4 goes from server to server and not through Kafka, so the partition does not order what the phone sees. Fix: order on the phone by the server's number.
- 4, the ids are `uuid` in `messages` and `bigint` in `groups` and `group_members`.
- Checked and right: 1.16M and 3.5M messages a second, 100 TB a day, 1.5 PB of media, the cost of traffic.

## case_studies/design_youtube_upload_pipeline.md

Clips

- **lost-answer-doubles-a-piece** (A)
  - Heading: 4.2 Idempotent Chunk Commit, and 9, "The retry storm on chunk upload"
  - Idea: the piece arrives but the answer gets lost. The phone sends the piece again, the server adds it a second time, and all later pieces lie in the wrong place.
  - Rests on: "the committed file now has this chunk **duplicated**, every subsequent byte offset is now wrong, and every later chunk lands at the wrong position"
  - Steps: 1 a file of six pieces, the server has two. 2 piece 3 arrives and is written. 3 the answer gets lost. 4 the phone sends piece 3 again. 5 the server adds it at the end: 1, 2, 3, 3. 6 pieces 4 to 6 lie one place too far, the video is broken. 7 go back: each piece says where it starts. 8 the second piece 3 says "I start after 2", the server is already after 3 and says so. 9 the phone goes on with piece 4.
  - Numbers: six pieces are an example. 4 MiB, from 41,943,040 to 46,137,344 (4.1).
  - Diagram: adds to the sequence diagram in 4.1, which shows the good case only.
  - Same idea: **idempotency-key-retry** (`api_design/`) pays twice, here the harm is the place in the file. **big-file-in-parts** (`large_blobs_and_media_pipelines/`) shows why there are pieces. **append-only-at-the-right-place** (`backend/file_upload_and_media_handling`) is the same idea and shows only the right way. Make one clip for both pages and show the double piece first.
- **cut-lands-between-full-pictures** (B)
  - Heading: 4.3 The Transcoding DAG, "Making the failure visible"
  - Idea: most frames store only what changed since the last one. A part that starts between two full pictures cannot be opened alone.
  - Rests on: "a decoder cannot produce correct frames starting mid-GOP (Group of Pictures) without the preceding keyframe"
  - Steps: 1 a row of frames, some are full pictures, the others only changes. 2 each frame is built on the one before it. 3 cut by the clock, in the middle of a group. 4 worker 1 builds its part. 5 worker 2 starts with a change and has nothing to put it on. 6 go back: move the cut to the next full picture. 7 both workers start with a full picture and work at the same time.
  - Numbers: parts of about 6 s (4.3).
  - Diagram: replaces the ASCII drawing, which has a fault (below).
  - Same idea: **request-waits-for-the-next-part** (live streaming) and **everyone-asks-for-a-full-picture** (video conferencing) need the same first two steps. Draw the frames the same way.
- **bad-video-hangs-each-worker** (B)
  - Heading: 9, "The poison video that killed every worker that touched it", 8 and 11
  - Idea: one bad file hangs the worker that takes it. The scheduler gives it to the next worker, which hangs too.
  - Rests on: "every worker that picked up one of that video's segment-transcode retries hung indefinitely"
  - Steps: 1 eight workers and a line of videos. 2 a bad one goes to worker 1, which never ends. 3 the scheduler thinks it failed and gives it to worker 2. 4 worker 3, worker 4, the line grows. 5 go back: each task has a time limit. 6 the bad one is stopped, worker 1 is free. 7 it is tried again and stopped again. 8 after the third time it goes to a side shelf for a person. 9 the line flows.
  - Numbers: 15% of the work for about 90 minutes (9). Eight workers and three tries are an example, the page says N.
  - Diagram: none, new.
  - Same idea: **bad-message-steps-aside** (`backend/messaging_patterns`) and **one-small-picture-fells-every-worker** (`backend/file_upload_and_media_handling`). Here the worker hangs and does not die, so the time limit is new. One clip can serve all three.
- **more-sizes-when-views-rise** (B)
  - Heading: 4.4 (demand-aware laddering), 4.6 and 5
  - Idea: each new video gets a few cheap sizes at once. The costly sizes are made only for the few that many people watch.
  - Rests on: "a freshly uploaded video with no view history is encoded first into a *minimal* ladder"
  - Steps: 1 ten videos arrive. 2 wrong way: all sizes for all, the workers are full and the next upload waits. 3 go back: two small sizes for each, all can be watched soon. 4 days pass, most have a few views. 5 one climbs and passes 1,000 views a day. 6 now the workers make its large sizes and the second format. 7 the players of this video change to the new sizes. 8 the other nine stay small.
  - Numbers: 1,000 views in 24 hours (4.4). Ten videos are an example.
  - Diagram: adds to the table row in 5.

Uses a clip of another page

- 4.1, going on after a lost line: **big-file-in-parts** (`large_blobs_and_media_pipelines/`).
- 4.5, a 15-second video behind a film of 4 hours: **long-jobs-fill-the-pool** (`long_running_tasks_and_workflows/`). Here the long job is thousands of small tasks, and the cure is a second line and a cap of 24 for one upload.
- 4.3, the player changes the size at the end of a part: **player-picks-each-piece** (`design_netflix.md`).
- 9, the new fingerprint list for all at once: **bad-release-stops-at-cell-one** (`cell_based_architecture/`).

Stills

- 2, worked example: two bars, the share of each size in the bytes and in the CPU time. HEVC has 4.5 of 14.15 Mbps, 32% of the bytes, and 3.9 of 6.07, 64% of the CPU time.
- 4.3: a grid for one video of 6 minutes. 72 parts across, 8 sizes down, 576 cells, the colour is the worker. The flowchart leaves parts 2 to N without arrows.
- 4.6: two lanes over time, "who can see it" above and "which sizes are ready" below, with the scan as the gate between them. The state diagram mixes both.

Page faults

- 2, table: 1080p at 5 Mbps is called "1.0x" of the source, but the source has 20 Mbps (same section). The eight sizes add up to 14.15 Mbps, 0.7x of the source and not 2.8x. So the sizes of one day are about 4.6 PB and not 13 to 20 PB (2, 10). Sizes in 4K would add to it. Fix: count against 20 Mbps.
- 2: the full ladder costs 4 to 6 times one top encode "before accounting for a second codec pass". The table reaches 6.07 only with HEVC. The H.264 sizes alone are 2.17. The worker count in 10 rests on 4 to 6.
- 4.2, fixed code: it first inserts the row, then writes the bytes, then moves the offset. A crash after the insert leaves the row. Each retry finds it, skips the write and does not move the offset, so the upload never goes on. Fix: write the bytes first under their hash, which is safe to repeat, then insert the row and move the offset in one transaction.
- 4.1 and 4.2: the code in 4.1 compares the start of the piece with the committed offset and refuses a second copy. So it does not have the fault that 4.2 says it has. It also returns the offset like a success, while the tus protocol asks for `409 Conflict` when the offsets differ. And it holds the row lock while a slow phone sends the body.
- 4.1 and 5, size of a piece: "each part between 5 MiB and 5 GiB", but the example sends 4 MiB and the advice is 4 to 8 MiB. S3 takes less than 5 MiB only as the last part. 10,000 parts of 8 MiB are 84 GB, and 4 hours at 100 Mbps are 180 GB, so the piece must grow with the file (18 MB here). Fix: collect several pieces into one part.
- 4.3, ASCII drawing: the cut that "lands mid-GOP-2" is drawn directly before the full picture, at the same column as the right cut below. The bar "GOP 1" ends 8 columns after its group. And the part that becomes longer is part 1, not part 2.
- 4.4, `shouldExpandLadder`: growth of 3x has no lower limit. A video that goes from 1 view to 3 gets the full ladder, and most videos have few views. Fix: ask for a minimum of views too.
- 4.5, `nextTask`: the fast line is always first. If it never gets empty, the long jobs get no worker, against the comment "large jobs never lose the worker entirely". Fix: keep a share for the long line.
- 4.6 and 4.8: "visibility and processing completeness are independent axes", but one column `state` holds both. `private` is in 1 and is missing in the diagram and in the table. Fix: two columns.
- 4.8, `publish_transitions`: the key is `(upload_id, to_state)`, so a video can enter each state only once. Public, then unlisted, then public again is dropped without an error. `Rejected` and `TakenDown` have no way back, but 8 and 9 ask for one after a wrong block. Fix: number the changes and check the state before.
- 4.6: the same key does not stop two different changes at one time. "Taken down" and "public" both insert, and the last one wins. Fix: change the row only if it still has the expected state.
- 1, 4.6, 4.7, 10 and 11 put the scan in different places: "before or shortly after" the video is public, between `MinimalReady` and `Public`, or before `MinimalReady`. The way to `Unlisted` has no check, although anyone with the link can watch.
- 8, alerts: the scan may be 15 minutes old before a person is called, but the video must be ready in 3 minutes and waits for the scan.
- 9 and 10 say that captions have "its own dedicated alert (§8)". The table in 8 has no such row.
- 8, "< 99.9% over a rolling hour" for uploads that "eventually complete": an upload may go on hours later (1), so one hour cannot show it. Fix: count uploads by the day they started, and use failed pieces for the fast alert.
- 2, "~83 uploads/sec average is a moderate write rate for the ingest API": the API gets pieces. 75 GB a second in pieces of 4 to 8 MiB are about 9,000 to 18,000 requests a second, each with a write of the offset.
- 2, peak table: "single region ~170-330/sec (2-4x average)" takes the average of the whole world for one region.
- 9, first story: a p99 of 35 to 40 s against a limit of 30 s hits a small share of the pieces, not "Every chunk in that window".
- 9, seek story: `29.97` in place of `30000/1001` is wrong by one part in a million, 14 ms after 4 hours. It cannot give "a few milliseconds per segment". The value 30 can: 6 ms for each part of 6 s.
- 5, quadrant chart: top left is low cost with much control and has the label "Avoid at UGC volume". That label belongs to the bottom right, high cost with little control.
- 10, worker table: the software part is 20% of the work and "the highest-CPU-per-second work", but it gets 20% of the cores. The hardware part is 24,000 to 68,000 cores of work. At 8 to 10 times a core this is 2,400 to 8,500 units, not "low hundreds of hosts", unless each host has many units.
- Intuition: "99%+ of uploads are watched a handful of times". The write-up of a random sample of YouTube (McGrady and others, 2023) says that 13% have more than 1,000 views. The median is 35 to 39. I read search results, not the paper. Fix: give these numbers.
- Checked and right: 720,000 hours, 6.5 PB, 83 uploads a second, 600 Gbps, 576 tasks, 0.7 to 2 million core-hours, the MediaConvert factors (one pass, up to 30 frames a second).

## Totals

- Pages read in full: 80. That is 40 module pages and sub-files, 39 case studies and the case study index.
- Clips: 208, of them 100 with strength A and 108 with strength B.
- Pages with no clip of their own: 5 (`search_systems/search_systems.md`, `case_studies/case_studies.md`, `case_studies/design_ad_click_aggregation.md`, `case_studies/design_payment_system.md`, `case_studies/design_twitter.md`).
- Clips that were made before and are named here: `raft-election`, `ring-one-server-leaves`, `id-clock-steps-back`, `monotonic-reads`, `btree-split`, `tcp-congestion-window`, `rolling-update`. They are not in the count.
- Missing stills: 143.
- Page faults: 554. Most follow from the page itself or from a calculation. Where a fact from outside decides, most entries name the source. A few rest on search results or on a source that was not opened, and say so. Check these before an edit.
- 31 clips here can be one clip with a clip of another list (next table), so the number to draw is lower.

## Same idea in other lists

The lists of `backend` and `cs_fundamentals` were not finished when this table was made (2026-12-23). Compare again when they are.

| Clip here | Clip in another list | Proposal |
|---|---|---|
| `merkle-tree-finds-the-difference` | `merkle-tree-finds-the-difference` (database) | one clip, the names are equal |
| `raft-write-becomes-safe` | `raft-commit-at-second-answer` (database) | one clip |
| `two-majorities-at-once` | `raft-old-and-new-majority` (database) | one clip |
| `raft-log-repair` | `old-term-node-comes-back` (database) | both, one repairs the log, the other has a node that disturbs a healthy leader |
| `old-leader-without-majority` | `lease-stops-two-primaries` (database) | both, one works by votes, the other by a lease |
| `coordinator-dies-after-votes` | `two-phase-commit-blocks` (database) | one clip |
| `saga-undoes-backwards` | `saga-undo-in-reverse` (database) | one clip |
| `outbox-one-transaction` | `outbox-one-commit` (database) | one clip |
| `own-write-missing-on-replica` | `read-your-own-write` (database), `removed-user-read-from-an-old-copy` (backend) | one clip for the first two, the third is the same fault in rights |
| `leader-dies-before-the-copy` | `async-failover-loses-commits` (database) | one clip |
| `last-write-wins-clock` | `last-write-wins-clock-skew` (database) | one clip |
| `commit-waits-for-the-clock` | `spanner-waits-out-the-doubt` (database) | one clip |
| `vector-clock-conflict` | `vector-clock-finds-concurrent-writes` (database), `number-jumps-to-the-letter` (cs_fundamentals) | one clip for the first two, the third is the simple counter |
| `two-regions-edit-one-cart` | `two-primaries-same-row` (database) | one clip |
| `quorum-read-meets-write` | `quorum-read-heals-old-copy` (database) | both, the second adds the repair |
| `online-table-copy-swap` | `ghost-table-catch-up-swap` (database) | one clip |
| `no-way-back-after-the-switch` | `traffic-moves-and-can-come-back` (database) | one clip |
| `rename-a-field-in-three-steps` | `rename-column-two-versions` (database), `readers-first-or-writers-first` (backend) | one clip for the first two, the third is a message in a queue |
| `workers-skip-locked-rows` | `skip-locked-workers` (database) | one clip |
| `lease-ends-before-the-job` | `lease-brings-the-job-back` (database) | one clip |
| `last-item-sold-twice` | `lost-update-last-item` (database) | one clip |
| `version-check-and-retry` | `version-check-retry` (database) | one clip |
| `two-likes-one-match` | `write-skew-doctors` (database) | both, the same race with another story |
| `one-query-per-row` | `n-plus-one-round-trips` (database), `ten-asks-share-one-trip` (backend) | one clip for the first two, the third is the cure in GraphQL |
| `offset-page-shifts` | `offset-counts-keyset-seeks` (database), `same-moment-post-falls-off-the-page` (backend) | all three, rows that move, the cost of counting, equal times |
| `driver-across-the-cell-edge` | `nearest-point-in-the-next-cell` (database) | one clip |
| `one-label-too-many` | `new-pods-new-series` (database) | one clip |
| `slowest-shard-decides` | `ask-all-shards-wait-for-slowest` (database) | one clip |
| `each-shard-sends-its-full-top` | `every-shard-sends-its-top` (database) | both, one is about a wrong answer, the other about the cost of a deep page |
| `one-key-fills-one-shard` | `hot-key-defeats-hashing` (database), `hot-stock-row-split` (database) | one clip with a split of the key |
| `moved-or-only-ask` | `slot-moves-while-clients-ask` (database) | one clip |
| `cursor-skips-a-late-row` | `low-number-commits-late` (database) | one clip |
| `cache-stampede-one-refill` | `each-process-asks-once` (database) | both, one lock for all or one copy in each process |
| `stale-set-lease` | `delete-first-lets-the-old-value-back` (database) | both, the second is the simpler race |
| `retry-storm-with-jitter` | `retries-spread-by-chance` (database), `three-tries-on-each-floor` (backend) | one clip for the first two, the third is about the number of tries |
| `replay-shows-the-past` | `replay-stops-before-the-drop` (database), `rebuilt-table-gets-todays-date` (backend) | all three, the same picture of a log can be used again |
| `any-six-of-nine-bring-it-back` | `lost-disk-comes-back-from-the-rest` (cs_fundamentals) | both, the second has one extra disk only |
| `finish-before-you-stop` | `keep-serving-until-the-news-arrives` (backend) | one clip with the wait before the drain |
| `long-jobs-fill-the-pool` | `each-company-takes-a-turn` (backend), `one-import-takes-the-shared-pool` (database) | both cures, two pools or one line for each customer |
| `newest-first-when-full` | `longer-queue-only-later-answers` (backend) | both, the second shows why a long queue does not help |
| `same-key-same-partition` | `more-lines-split-one-customer` (backend) | both, the rule and how it breaks |
| `more-consumers-than-partitions` | `many-workers-on-one-line` (backend) | both, the rule and share groups |
| `crash-before-offset-saved` | `result-and-bookmark-in-one-commit` (backend), `bookmark-saved-with-the-chunk` (backend) | all three, with one drawing of the bookmark |
| `retry-overtakes-the-next-message` | `second-relay-overtakes-the-first` (backend) | both, the cause is not the same |
| `retry-counts-day-twice` | `window-that-follows-the-clock` (backend) | both, append against replace, moving against fixed day |
| `breaker-opens-and-tests` | `cold-service-fails-every-test` (backend) | both, the normal case and how it gets stuck |
| `time-budget-shrinks` | `caller-gives-up-before-the-last-try` (backend) | one clip can show both |
| `rest-round-trips-add-up` | `four-calls-or-one-page-call` (backend) | both, calls that depend on each other or do not |
| `blocked-user-still-gets-in` | `revoked-list-empties-itself` (backend) | both, the fault and the list that repairs it |
| `cache-poisoned-by-header` | `two-companies-one-cache-key` (backend) | both, a part that is missing in the key |
| `answers-wait-at-every-letter` | `words-share-their-start` (cs_fundamentals) | both, the second is the plain tree |
| `both-searches-climb-to-the-highway` | `nearest-open-place-is-final` (cs_fundamentals) | both, the second is the plain search |
| `lost-answer-doubles-a-piece` | `append-only-at-the-right-place` (backend) | one clip |
| `bad-video-hangs-each-worker` | `bad-message-steps-aside` (backend), `one-small-picture-fells-every-worker` (backend) | one clip |
| `each-message-its-own-key` | `stolen-key-opens-nothing-old` (cs_fundamentals) | both, or this one for both pages |

## Page files on disk against entries

82 Markdown files are on disk in `hld/`, 80 have an entry above. The other two are not content pages.

| File | A | B | Stills | Faults |
|---|---|---|---|---|
| `CLAUDE.md` | rules for agents, no content | | | |
| `README.md` | index of the section, no content | | | |
| `api_design/api_design.md` | 1 | 2 | 2 | 1 |
| `availability_engineering/availability_engineering.md` | 2 | 1 | 2 | 0 |
| `caching/caching.md` | 2 | 2 | 1 | 3 |
| `cap_theorem/cap_theorem.md` | 1 | 0 | 1 | 5 |
| `capacity_estimation/capacity_estimation.md` | 1 | 0 | 2 | 3 |
| `case_studies/case_studies.md` | 0 | 0 | 0 | 1 |
| `case_studies/design_ad_click_aggregation.md` | 0 | 0 | 2 | 7 |
| `case_studies/design_ad_serving_rtb.md` | 1 | 1 | 2 | 2 |
| `case_studies/design_digital_wallet.md` | 0 | 2 | 2 | 7 |
| `case_studies/design_distributed_cache.md` | 1 | 2 | 2 | 6 |
| `case_studies/design_distributed_job_scheduler.md` | 0 | 2 | 2 | 7 |
| `case_studies/design_distributed_message_queue.md` | 1 | 2 | 2 | 6 |
| `case_studies/design_distributed_unique_id.md` | 0 | 2 | 2 | 6 |
| `case_studies/design_email_service.md` | 1 | 1 | 2 | 9 |
| `case_studies/design_flash_sale_ticketing.md` | 1 | 1 | 1 | 14 |
| `case_studies/design_google_docs.md` | 2 | 1 | 2 | 8 |
| `case_studies/design_google_drive.md` | 1 | 2 | 1 | 14 |
| `case_studies/design_google_maps.md` | 1 | 3 | 2 | 9 |
| `case_studies/design_hotel_reservation.md` | 0 | 1 | 2 | 13 |
| `case_studies/design_instagram_photo_sharing.md` | 1 | 0 | 2 | 11 |
| `case_studies/design_key_value_store.md` | 1 | 1 | 1 | 15 |
| `case_studies/design_leaderboard.md` | 2 | 1 | 1 | 15 |
| `case_studies/design_live_streaming.md` | 1 | 1 | 2 | 10 |
| `case_studies/design_local_delivery_service.md` | 0 | 2 | 2 | 8 |
| `case_studies/design_metrics_monitoring.md` | 1 | 1 | 2 | 11 |
| `case_studies/design_nearby_friends.md` | 0 | 1 | 2 | 10 |
| `case_studies/design_netflix.md` | 1 | 1 | 1 | 8 |
| `case_studies/design_notification_system.md` | 0 | 1 | 2 | 11 |
| `case_studies/design_object_storage_s3.md` | 1 | 1 | 2 | 13 |
| `case_studies/design_offline_first_notes_sync.md` | 1 | 1 | 1 | 2 |
| `case_studies/design_online_auction.md` | 2 | 1 | 1 | 7 |
| `case_studies/design_online_judge.md` | 1 | 1 | 2 | 7 |
| `case_studies/design_payment_system.md` | 0 | 0 | 2 | 14 |
| `case_studies/design_proximity_service.md` | 0 | 1 | 3 | 10 |
| `case_studies/design_search_autocomplete.md` | 1 | 1 | 3 | 10 |
| `case_studies/design_stock_exchange.md` | 2 | 0 | 3 | 10 |
| `case_studies/design_tinder.md` | 2 | 1 | 2 | 5 |
| `case_studies/design_top_k_heavy_hitters.md` | 1 | 1 | 2 | 9 |
| `case_studies/design_twitter.md` | 0 | 0 | 2 | 11 |
| `case_studies/design_uber.md` | 1 | 1 | 2 | 14 |
| `case_studies/design_url_shortener.md` | 0 | 1 | 2 | 16 |
| `case_studies/design_video_conferencing.md` | 2 | 2 | 3 | 9 |
| `case_studies/design_web_crawler.md` | 3 | 2 | 2 | 12 |
| `case_studies/design_whatsapp.md` | 2 | 2 | 2 | 16 |
| `case_studies/design_youtube_upload_pipeline.md` | 1 | 3 | 3 | 22 |
| `cdn/cdn.md` | 3 | 1 | 2 | 2 |
| `cell_based_architecture/cell_based_architecture.md` | 2 | 1 | 1 | 1 |
| `consensus_algorithms/consensus_algorithms.md` | 3 | 4 | 2 | 1 |
| `consistent_hashing/consistent_hashing.md` | 1 | 1 | 2 | 6 |
| `coordination_and_contention/coordination_and_contention.md` | 2 | 2 | 2 | 3 |
| `cost_aware_architecture/cost_aware_architecture.md` | 0 | 1 | 1 | 0 |
| `data_platform_architecture/data_platform_architecture.md` | 1 | 2 | 2 | 1 |
| `database_design/database_design.md` | 0 | 1 | 3 | 3 |
| `database_sharding/database_sharding.md` | 2 | 1 | 2 | 5 |
| `distributed_transactions/distributed_transactions.md` | 3 | 1 | 1 | 2 |
| `event_sourcing_cqrs/event_sourcing_cqrs.md` | 1 | 1 | 1 | 3 |
| `failure_detection_and_membership/failure_detection_and_membership.md` | 3 | 3 | 1 | 3 |
| `fan_out_and_feeds/fan_out_and_feeds.md` | 2 | 2 | 1 | 0 |
| `geospatial_indexing/geospatial_indexing.md` | 2 | 2 | 1 | 5 |
| `global_traffic_management/global_traffic_management.md` | 2 | 1 | 2 | 0 |
| `large_blobs_and_media_pipelines/large_blobs_and_media_pipelines.md` | 1 | 1 | 1 | 0 |
| `load_balancing/load_balancing.md` | 1 | 3 | 2 | 9 |
| `long_running_tasks_and_workflows/long_running_tasks_and_workflows.md` | 2 | 1 | 1 | 3 |
| `message_queues/message_queues.md` | 2 | 4 | 1 | 9 |
| `microservices/microservices.md` | 1 | 0 | 1 | 9 |
| `multi_region_and_data_residency/multi_region_and_data_residency.md` | 1 | 1 | 2 | 11 |
| `observability/continuous_profiling.md` | 2 | 0 | 1 | 4 |
| `observability/observability.md` | 1 | 3 | 1 | 5 |
| `rate_limiting/rate_limiting.md` | 2 | 1 | 1 | 10 |
| `realtime_updates/realtime_updates.md` | 1 | 3 | 2 | 8 |
| `resilience_patterns/backpressure_and_load_shedding.md` | 2 | 1 | 2 | 6 |
| `resilience_patterns/resilience_patterns.md` | 3 | 1 | 2 | 10 |
| `scalability/scalability.md` | 0 | 2 | 1 | 6 |
| `scaling_reads_and_writes/scaling_reads_and_writes.md` | 1 | 3 | 2 | 3 |
| `search_systems/search_systems.md` | 0 | 0 | 3 | 3 |
| `security_and_auth/security_and_auth.md` | 2 | 2 | 2 | 3 |
| `stream_processing/stream_processing.md` | 2 | 2 | 3 | 10 |
| `sync_and_conflict_resolution/sync_and_conflict_resolution.md` | 2 | 1 | 2 | 0 |
| `system_migrations/system_migrations.md` | 1 | 2 | 2 | 1 |
| `time_clocks_and_ordering/time_clocks_and_ordering.md` | 3 | 0 | 3 | 2 |
