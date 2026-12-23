
## api_design/api_design.md
**Clips**

- **refund-changes-the-order-not-the-receipt** (A)
  - Heading: Interview Discussion Points
  - Idea: A payment retry gets the original receipt, while a fresh read gets the refunded payment.
  - Rests on: "The current state of the resource is queried separately via GET."
  - Steps: 1. Send a POST with a key to the payment service. 2. Copy the charge receipt into the retry cache and send the receipt to the phone. 3. Send a refund to the payment store and mark the payment refunded. 4. Send the same POST to the retry cache and return the original receipt. 5. Send GET to the payment store and return the refunded state beside the receipt.
  - Numbers: Retry within the case study's 24-hour cache window. One payment and one refund for the demonstration.
  - Nearest: `idempotency-key-retry`. The refund makes the saved receipt and the live payment state diverge.

**Page faults**

- “1M payment requests/day, 25 req/sec average, 800 req/sec peak (Black Friday)”. One million divided by 86,400 is 11.57 requests per second. At 25 per second, the daily total is 2.16 million.
- “`3` in the diagram, `1 + N` in the general N+1 case”. `1 + N` counts calls. The page says independent calls can run in parallel, so the 50-item example can finish in two round-trip intervals, or 200 ms at the stated 100 ms per trip.
- “Application-layer idempotency covers the entire request lifecycle.” The code calls the card network before saving the result. A crash in that gap leaves no result to replay, and the retry can charge again.

## availability_engineering/availability_engineering.md
**Clips**

- **same-failure-one-more-request** (A)
  - Heading: 6.1 Composition calculator
  - Idea: The same two failed servers leave enough capacity at one load and too little at the next.
  - Rests on: "Traffic growth lowers availability with no change to the system."
  - Steps: 1. Send three lanes of peak work into a pool of five servers. 2. Take two servers offline and move work to the three survivors. 3. Rewind and add a fourth lane. 4. Take the same two servers offline at the same time. 5. Follow the fourth lane to the queue while the other three keep moving.
  - Numbers: Five servers at 99% availability each. The calculator gives 5.2 minutes of downtime per year when three must work and 515.2 when four must work.
  - Nearest: `zone-loss-spare-capacity`. Here the fleet and the failures stay fixed while demand rises.

**Page faults**

- “In your incident history, divide the minutes in which all copies were down by the minutes in which any copy was down.” The model defines beta against each copy's downtime. For three copies in the example, the suggested calculation gives about 1.7%, even though beta is 5%.
- “With 5 to 10 of them, each can use only a tenth or a twentieth of your budget.” One extra nine gives each dependency a tenth. Ten dependencies at that level use the whole budget under the page's sum.

## caching/caching.md
**Clips**

- **commit-log-clears-shared-caches** (A)
  - Heading: Keeping Cache Nodes Coherent
  - Idea: The database commit log sends cache deletes for writers that never talk to the cache.
  - Rests on: "Facebook's `mcsqueal` daemon reads the MySQL commit log, extracts the deletes implied by each committed statement, and broadcasts them to the memcache tier in every frontend cluster."
  - Steps: 1. Put copies of one row in two cache clusters. 2. Send a direct edit to the database and show both caches still serving the old row. 3. Follow the edit's commit record from MySQL to `mcsqueal`. 4. Split the delete into messages to both clusters. 5. Send the next reads through the empty caches to get the changed row.
  - Numbers: One row and two clusters for the demonstration. The page says the broadcast reaches every frontend cluster.
  - Nearest: `stale-set-lease`. Here the commit log supplies the delete when the writer sends none.

**Page faults**

- “Cache is always consistent with DB; no stale reads after writes.” Steps 1 and 2 put the new value in the cache before the database confirms it. The two stores can differ during that gap.
- “Below 10k followers the tweet is pushed synchronously to every follower's feed; between 10k and 1M it is still pushed but asynchronously and lower-priority; above 1M followers (~1000 accounts) fan-out is skipped entirely and the timeline read merges celebrity tweets live from the L1 cache.” The worker runs from Kafka for the below-10k case too. The middle band still writes once per follower, so the table's `O(min(F, 10k))` cap also fails.
- “We provision 38TB to allow oversize celebrity-merge buffers and inactive user retention (last 30 days).” The metrics list 38 TB used and 50 TB provisioned.

## cap_theorem/cap_theorem.md
**Clips**

- **remove-takes-only-the-add-it-saw** (A)
  - Heading: 14. Case Study: Designing a Global Shopping Cart
  - Idea: A cart remove clears the add it saw, while a concurrent add of the same item survives under a different tag.
  - Rests on: "Each cart item is an OR-Set CRDT: adds and removes are tracked with unique tags"
  - Steps: 1. Copy one tagged item to the US and EU carts. 2. Cut the link. 3. Remove the item in the US cart and attach the old tag to the remove. 4. Add the same item in the EU cart with a fresh tag. 5. Restore the link and send the changes both ways. 6. Match the remove to the old tag and show the fresh tag keeping the item in both carts.
  - Numbers: Two regions from the example. One item, two add tags, and one remove for the demonstration.
  - Nearest: `two-regions-edit-one-cart`. Here the conflict is between an add and a remove of the same item, and the observed tag decides what survives.

**Page faults**

- “All nodes see the same data at the same time.” The page's quorum example commits after A and B acknowledge. C can still hold the old value. Linearizability governs what reads return.
- “For strong consistency: `R + W > N`”. Overlap alone gives no rule for which value to return. If an unfinished write reaches only A, a read of A and B can expose it, followed by a read of B and C that returns the old value.
- “Removes are tracked with "remove wins" semantics: if any region removed an item, it stays removed”. In an observed-remove set, a concurrent add has a tag the remove never saw, so that add survives.
- “Cart is always available, never loses data, eventual consistency is acceptable for the browsing/adding flow.” A region can acknowledge a local update and lose it before replication. The ledger case study names that same risk for asynchronous replication.

## capacity_estimation/capacity_estimation.md
**Clips**

- **open-sockets-fill-the-fleet** (A)
  - Heading: 6.4 Connection Count -> Server Count, via Little's Law
  - Idea: Idle phones keep their socket slots while short messages pass through a separate pool of handlers, so socket slots can run out while handlers sit free.
  - Rests on: “Both constraints must be checked, and the larger of the two server counts is the answer, because a fleet sized for only one of them runs out of the other.”
  - Steps: 1. Draw phones toward two servers and snap their lines into socket slots. 2. Send dots from the phones down the lines into handler slots. 3. Clear each dot when its work ends and leave its line attached. 4. Fill the socket slots and show the remaining phones with loose lines while handler slots keep clearing. 5. Slide in more servers and attach the loose lines to their free slots.
  - Numbers: §6.4 gives 2 million connections, one message per connection per 30 s, and 5 ms per message. That gives about 66,667 messages/s and 333 in flight on average. At 200 handler slots per server, two servers cover that average. At §5.5's illustrative limit of 65,536 socket slots per server, the connections need 31 servers.
  - Nearest: `littles-law-shop`. This adds a second resource that stays occupied after each job leaves.

**Page faults**

- “How to turn "design a URL shortener" into "12K writes/sec, 4TB/year, 30 app servers" before you draw a single box.” §6.8 gives about 100 peak writes/s and 1.8 TB/year with replication. It gives no app-server count.
- “It's only” is unnecessary to assess the example. The claim “here's the full derivation, chosen deliberately because it's small enough to run in under two minutes end to end and touches all four axes.” §6.8 gives QPS, storage, and bandwidth. It gives no connection estimate.
- “an SSD read is ~100x memory” The §5.2 figures give 16,000 ns ÷ 100 ns = 160x.
- “that's the number that determines server count, not the much larger idle count sitting in the file-descriptor budget above it.” §6.4 says to take the larger count. Its example needs two servers for average processing load and 31 for connections at the §5.5 default.
- “skipping it here would understate the byte-egress figure, and therefore the bill, by 8x.” Reading 10 Tbps as 10 TB/s gives eight times the correct 1.25 TB/s.
- “the 2 million connection count alone (§5.5's file-descriptor ceiling) would suggest a fairly ordinary connection-handling problem, solvable with a few hundred lightweight servers the way §6.4's chat example was.” The ceilings given for the chat example imply two tuned servers or 31 at the default ceiling.
- “this single number is the entire storage estimate's leverage” The next sensitivity row shows that doubling photo size also doubles storage.
- “the three assumptions the sensitivity analysis above flags as load-bearing” The interview answer names DAU, uploads per user, and CDN hit ratio. The sensitivity takeaway names uploads per user, photo size, and reads per user.

## case_studies/case_studies.md
none.

**Page faults**

- “Each of these builds on three or more Phase 4 modules at once, or on another study in this stage.” The Ad Serving row lists two Phase 4 modules, multi-region and stream processing, and gives no Stage 4 prerequisite.
- “Every arrow points forward through the stages, so you can read the map left to right in the order of the Full Learning Path.” The next sentence names Digital Wallet as a reuse destination for patterns from the Stage 2 studies. Digital Wallet is also in Stage 2.

## case_studies/design_ad_click_aggregation.md
**Clips**

- **fraud-credit-leaves-the-click-count** (A)
  - Heading: 11. Interview Discussion Points
  - Idea: A flagged click goes into the count, while a separate credit changes the bill and can be reversed.
  - Rests on: "Why does the design insist that fraud-flagged events are still counted in the billing aggregate, with credits applied separately, rather than simply excluding them?"
  - Steps: 1. Send three click cards into the counter. 2. Send a copy of the flagged card to review as the original joins the other two. 3. Move a credit from review to the invoice and pair it with the flagged click. 4. Pull the credit off the invoice when review clears the click. 5. Slide the invoice out with all three clicks billed and the original count still in place.
  - Numbers: Three clicks and one credit are clip values. The bill goes from 3 to 2 to 3. The raw count stays at 3.
  - Nearest: `refund-changes-the-order-not-the-receipt`. This shows a review signal split from a counted event, then a credit enter and leave the invoice.

**Page faults**

- "Why will the real-time dashboard's click count and the final billing count for the same hour never exactly match, and is that okay?" If 100 distinct clicks all arrive before close and none are redelivered, both paths count 100.
- `Watermark = "now" - allowed lateness (e.g., 2 min)` uses processing time. §4.3 defines `currentWatermark() = maxEventTimeSeen - watermarkDelay`. The two clocks can differ. The diagram also uses `>` where §4.3 and the code use `>=`.
- "Any event whose `event_time` fell more than 30 seconds behind the stream processor's `maxEventTimeSeen` was treated as late" uses the event time as the cutoff. The code checks the window end. If the newest event is at 12:01:05, the watermark is 12:00:35. An event at 12:00:20 is 45 seconds behind, but its window stays open until the watermark reaches 12:01:00.
- "dashboards reflect new events within **10-60 seconds** of ingestion" conflicts with close-only emission. A click ingested at the start of a one-minute window waits 90 seconds with the 30-second pulse watermark, even if event time keeps up.
- "Two consumers of that stream:" lists the nightly job, but the same list says it "reads from the raw event data lake directly". Also, "every event, however late, is present and included in the exact daily aggregate" fails for an event that reaches the lake after the nightly read.
- "any event delivered twice during a rebalance is now silently dropped on its second delivery, with no double-count." The sample cache belongs to one task. A second task can accept the same ID with an empty cache. The size cap can also evict an ID before 30 minutes.
- "raw events never cross regions" conflicts with "per-region raw events feed the global batch job directly" if that job reads from outside the region. The billing runbook describes aggregation inside each region.
- "If it *doesn't* match, check whether a late-correction merge (§4.3) was applied incorrectly" sends a billing dispute to the stream path. §4.4 makes the invoice independent of stream corrections.
- The required event includes `campaign_id` and `placement_id`. The Java `AdEvent` omits `campaign_id`, and `AggregateKey.from` drops `placementId`. Rows that differ only by placement are counted together.
- "With 2x headroom" conflicts with the low end of "400-500 partitions". Twice the stated minimum of 250 is 500. With 400, the factor is 1.6.
- "50-100 GB/month" for hourly rollups and "low single-digit GB/year" for daily rollups do not follow from the stated rates. At 2 GB/minute and the stated 60x and 1,440x reductions, the results are 1.44 TB per 30-day month and 730 GB per year.
- `20,000,000/60 x 12KB` divides a per-minute count by 60 and calls it an hourly count. With sketches for all the same keys, an hour contains at least as many distinct keys as its busiest minute. At 20 million keys, one hourly bucket takes about 240 GB.
- "bounded" error conflicts with "one standard deviation" in §4.5. The 0.81% figure is a standard error. Individual estimates can miss by more.

## case_studies/design_ad_serving_rtb.md
**Clips**

- **idle-server-holds-unspent-budget** (A)
  - Heading: 5.2 Lease Size
  - Idea: An idle bidder can hold money that a busy bidder needs, even before the idle bidder places a bid.
  - Rests on: "A large lease leaves money on servers that receive little traffic."
  - Steps: 1. Send six budget chips from the ledger to an idle server and four to a busy one. 2. Move the busy server's four chips through bids into booked spend. 3. Send its refill request back to the empty ledger. 4. Let more ad requests pass the busy server while the six chips sit idle. 5. Close the idle lease and send its chips back to the ledger, then out to the busy server.
  - Numbers: The 6 and 4 chips are clip values. The lease closes after the 10-second bid window plus the 600-second bill window in §4.5.
  - Nearest: `hold-money-until-the-bill`. This shows money stuck on a server before any bid uses it.

- **bid-rate-spreads-each-release** (A)
  - Heading: 4.6 Pacing
  - Idea: A bid-rate gate spreads a minute's money across requests that arrive throughout that minute.
  - Rests on: "If it were the only control, the bidder would take the first requests of each minute and skip the rest."
  - Steps: 1. Release four chips into each of two lanes. 2. Send the same stream of requests down both. 3. In the first lane, turn the first four requests into paid wins and send the rest past the empty bin. 4. In the second lane, let the bid-rate gate pass some requests and skip others. 5. Spend the last chip on a request near the end of the minute.
  - Numbers: Twelve requests and four equal-price wins per lane are clip values. The sample draw admits requests 2, 5, 8, and 11.
  - Nearest: `tokens-fill-the-bucket`. This shows a second gate declining requests while money is available, so later requests can use the same release.

- **wins-that-never-render** (A)
  - Heading: War Story 1: Counting Wins as Spend
  - Idea: Booking on wins stops a campaign early because some winning ads never render.
  - Rests on: "On one mobile exchange, only 62% of wins were rendered."
  - Steps: 1. Send winning bids toward phones and their win notices toward the bidder. 2. Let some phones close before the ad appears. 3. Send billing notices back only from ads that render. 4. Show the old ledger booking every win and turning away the next bid. 5. Replay with win notices keeping the holds, billing notices booking spend, and expired holds returning unused money for later bids.
  - Numbers: The war story gives 62%. With 100 equal-price wins in the clip, 62 bill and 38 leave unused holds.
  - Nearest: `hold-money-until-the-bill`. This shows the early trigger booking wins that will never produce a bill.

- **impressions-cost-money-before-clicks** (A)
  - Heading: 4.8 From Notice to Bill
  - Idea: Each billable impression costs the platform money, while only the few that lead to a click draw from the advertiser's click budget.
  - Rests on: "A hold for the full click price on each impression would lock hundreds of times too much money."
  - Steps: 1. Send 1,000 billable impression cards past the exchange ledger and pay for each. 2. Send the same cards past a second pot that holds the full click price for every card. 3. Split out three cards that turn into clicks and take their money. 4. Send the other 997 holds back to the pot. 5. Replay with an expected click reserve and show the exchange still getting paid for all 1,000 impressions.
  - Numbers: §2 gives a 0.3% click rate and $2 CPM. §4.8 uses a $0.50 click. The exchange gets $2. The expected click reserve is $1.50. Full holds would lock $500, about 333 times as much.
  - Nearest: `hold-money-until-the-bill`. This shows two budgets draining on different events and why a full hold per impression can tie up the click budget.

**Page faults**

- "The value of wins that are not billed yet is at most $1.16 / 0.85 x 600 s = $819, or 0.8% of the daily budget." The calculation uses average spend. The same paragraph gives a one-hour campaign with 24 times as much in flight, about $19,656.
- "Spend is at most the budget plus the price of impressions billed after their hold was released, and nothing else can pass the limit." With a 10-unit lease, release hold A for 10 by mistake and give those units to hold B. A's late bill for 1 removes all 10 units of lease cover, so the ledger can lend 9 to C. B then bills 10 and C bills 9. Total spend is 20, above `10 + 1 = 11`.
- "the hold amount limits the price that an exchange can report." `BudgetLedger.bill` checks that limit. The separate `Books.record` path verifies the token and inserts `nanos` without comparing it with the hold amount.
- "fraud review, one day later" labels a row at `9_000`. The click is at `130`, so the gap is 8,870 seconds, or 2 hours, 27 minutes, and 50 seconds.

## case_studies/design_digital_wallet.md
**Clips**

- **unclaimed-money-returns-from-escrow** (A)
  - Heading: Interview Discussion Points
  - Idea: One debit funds an escrow account that pays people as they claim shares and returns the rest at expiry.
  - Rests on: "A red envelope is structurally **one immediate debit** from the sender's wallet for the full amount (a normal `WalletLedgerService.transfer()`-style debit, §4.1, crediting an internal `RED_ENVELOPE_ESCROW` account) followed by **N pending claims**, each of which — when a recipient opens the envelope — becomes its own credit ledger entry crediting that recipient's wallet from the escrow account."
  - Steps: 1. Move the full gift from the sender's wallet into escrow. 2. Send three claim cards to three phones. 3. The first phone opens its card, and $5 moves from escrow to its wallet. 4. The second phone opens its card later, and $3 moves to its wallet. 5. The third card expires unopened. 6. Move the remaining $4 from escrow back to the sender.
  - Numbers: Three claim cards and $12 are demo values. $5 + $3 + $4 = $12. The page supplies the single debit, separate claims, and expiry return.
  - Nearest: `hold-money-until-the-bill`. That clip holds funds for a later bill. Here, several people draw from one funded account at different times, and the unused share travels back.

**Page faults**

- "10M transfers/day x 2 rows = **20M ledger rows/day**" applies the two-row P2P rule to every action. The 70% P2P share gives 7M transfers and 14M P2P rows per day. With one row per bank-rail action as stated in §4.1, the total would be 17M rows, or 2.55 GB/day at 150 B per row, before reversals.
- "only marks the funds available once the rail confirms" conflicts with §4.4, which makes ACH funds spendable before settlement. The same request-flow step says it writes a `PENDING` ledger entry before calling the rail. §4.4 says it writes a `topups` row and an `outbox` row, with "no ledger entry yet".
- "there is no saga, no outbox, no \"eventual\" anything on this path" conflicts with §5, which names `outbox -> Kafka -> Notification Service` as the chosen path for P2P notifications. The local money movement and the later delivery are separate parts of the flow.
- "If the user already spent the funds, this reversal can drive `balance_minor` **negative**, which is handled as an explicit exception to the `non_negative_balance` CHECK constraint (§4.1) scoped to `REVERSAL` entries specifically." The shown constraint is `CHECK (balance_minor >= 0)`. It rejects any negative wallet balance and has no entry-type exception.
- "blocks new transfers in or out while investigating, without affecting other wallets on the shard." The §4.1 transfer checks `ACTIVE` on the sender only. Its credit statement can still credit a frozen recipient. It also omits the recipient's balance cap. Two concurrent $100 credits can each pass a check against $900 and bring a Tier 1 wallet to $1,100 against its $1,000 cap.
- "a confirmation event marks shard A's entry `COMPLETED`." The shown ledger has no status column, and §4.4 says the ledger never edits its entries. The design gives no separate record for this status change.
- "Correct via a **new offsetting `REVERSAL` ledger entry** that brings `balance_minor` back into agreement with `SUM(ledger_entries)`" is incomplete. If the ledger shows $90 and the balance shows $100, posting the same $10 reversal to both leaves $80 and $90. The repair needs to restore the missing side.
- "which the server interprets as \"already done\" and returns the **cached response from the first attempt** without calling `transfer()` again." In §4.2, an `IN_PROGRESS` key returns `409`. The controller also completes the key after the ledger transaction returns, so a crash between those calls can leave a committed transfer without a saved response.
- "**Fixed**: Three layered controls, each independently sufficient to have blocked this specific pattern:" The $100 cap reduces the amount at risk. The asynchronous flag sends the case to review. Neither step blocks the transfer by itself.
- "**Shard key**: `hash(wallet_id) % 64`" gives no role to region or signup cohort. The stated 80% same-shard rate assumes affinity-aware placement. The page gives 1/64, about 1.6%, for independently hashed IDs.

## case_studies/design_distributed_cache.md
**Clips**

- **slab-page-changes-size-class** (A)
  - Heading: 4.3 Memory Management and Eviction
  - Idea: One size class throws out useful items while another holds cold items, until a whole memory page moves between classes.
  - Rests on: "memcached can move pages between classes (the `slabs reassign` command, and the `slab_reassign` and `slab_automove` settings for the automatic mover); the operational lesson is to watch per-class eviction rates, not only the global one."
  - Steps: 1. Fill small chunks with small objects. 2. Send larger objects into the other class. 3. As more large objects arrive, push earlier ones out while the untouched small objects stay put. 4. Clear one page of cold small objects and slide the page to the large class. 5. Cut the moved page into large chunks and put the next large objects there.
  - Numbers: The 400-byte and 2 KB classes come from §4.3. One page moves in the demo.
  - Nearest: `free-holes-too-small-for-the-next-block`. Here, the allocator takes a whole page away from one class and cuts it into chunks of another size.

- **delete-follows-the-old-copies** (A)
  - Heading: 4.5 Hot Keys
  - Idea: After a hot key cools, routers with old routing state can still read its former copies, so the delete must reach those copies too.
  - Rests on: "Readers pick one copy at random; writers and invalidators touch all copies."
  - Steps: 1. Send reads from two routers to suffixed copies on several shards. 2. One router switches back to the plain key while the other keeps its old map. 3. An update sends a delete to the plain key only. 4. The router with the old map fetches an old value from a suffixed copy. 5. Replay the update with deletes sent to the plain key and all suffixes. 6. The next lookup on the old route misses and fetches the fresh value.
  - Numbers: The code shows eight suffixes, `#0` through `#7`, plus the plain key. A plain-key delete can leave all eight suffixed copies.
  - Nearest: `one-hot-key-many-copies`. That clip spreads reads. Here, the routers stop using the same map, and a delete has to reach the places they used before.

- **tracking-table-evicts-a-client-copy** (A)
  - Heading: 4.8 Client-Side (Near) Caching with Server-Assisted Invalidation
  - Idea: A full tracking table makes a client discard an unchanged copy so the server can forget who read it.
  - Rests on: "The table has a maximum size; when it is full, the server evicts an entry by sending an invalidation for it as if the key had changed."
  - Steps: 1. Two clients read two keys and keep local copies. 2. The server puts a tracking card for each key in its table. 3. A third key read needs a seat. 4. The server drops the first tracking card and sends an invalidation to the first client. 5. The client throws out its copy while the server's value stays in place. 6. The next local miss goes back to the server for the same value.
  - Numbers: Two tracking seats and three keys are demo values. §4.8 specifies a cap without giving its size.
  - Nearest: `full-cache-evicts-the-limit-counter`. Here, the full table holds tracking records. Evicting a record sends a message that removes a value from a different cache.

**Page faults**

- "a key that was hot an hour ago (8 copies) and is normal now (1 copy) leaves 7 stale copies behind" conflicts with the key names in the code. The plain key and the eight suffixed keys are distinct. Deleting only the plain key leaves eight suffixed copies if they are still present.
- "It also stops stampedes, because only the token holder queries the database." All callers that fail to get the token after three 20 ms waits can call `productDao.load(id)`. They can reach the database together after about 60 ms.
- "automatic 8-way key replication for keys still above 20,000 gets/sec after near caching" cannot trigger under the same story's stated cap of about 5,000 tier reads/sec per key. The 5,000-host, one-refresh-per-host-per-second model gives 5,000/sec.
- "Every TTL gets **jitter**: `ttl x (1 + uniform(-0.1, +0.1))` spreads that expiry across about 4.8 hours." The jitter gives a 4-hour, 48-minute expiry range for keys written at one instant. The 20-minute write batch extends the full possible range to 5 hours, 8 minutes.
- "at 2M deletes/sec tier-wide and 1/85 per shard, about 24k/sec per shard, so a 10-minute outage is about 14M entries per shard" uses the full set-plus-delete rate as the delete rate. About 14M is the all-delete upper bound. An even set/delete mix gives about 7.1M entries in 10 minutes.
- "Every process connecting to every node multiplies to millions of sockets; a pooling router per host or proxy tier collapses that by one to two orders of magnitude." The per-host router reduces 40,000 connections per node to 5,000 to 20,000, a factor of 2 to 8. The central proxy can reach the stated range.
- "Each half missed on the keys the other half had filled, the hit ratio settled at about 52%, and the database received about 8.6M reads/sec of offered miss traffic." The load sum is right: 18M × 48% = 8.64M/sec. The two maps explain the first misses. Each half can then hit its own fills, so a lasting 52% needs a cause such as eviction from holding two copies.
- The §4.11 pool table gives `objects`, `fragments`, `counters`, and `batch` 60%, 20%, 10%, and 10%. That uses 100% of the budget before `hot-config` gets its share.

## case_studies/design_distributed_job_scheduler.md
**Clips**

- **resume-rebuilds-the-missed-dates** (A)
  - Heading: 4.7 Pause, Resume, and What "Missed While Paused" Means
  - Idea: A paused schedule sends nothing to the queue, and `CATCH_UP` rebuilds the missed firings from the calendar when it resumes.
  - Rests on: "a tenant or operator can pause a job (skip future firings without deleting the schedule) and resume it later, optionally catching up on missed firings or explicitly skipping them."
  - Steps: 1. Send a firing from the calendar to a worker. 2. Pause and let dates pass over an empty queue. 3. Split the screen at resume. 4. On the `SKIP` side, move the pointer to the next future date. 5. On the `CATCH_UP` side, lift the missed dates into a backfill lane. 6. Feed that lane to workers in small groups as new firings enter the normal lane.
  - Numbers: Three weeks at the page's 15-minute cadence gives 21 × 24 × 4 = 2,016 missed firings.
  - Nearest: `replay-until-caught-up` reads saved history. Here the calendar makes firing records that never entered the queue, and the skip path leaves those dates behind.

- **success-goes-to-its-own-run** (A)
  - Heading: 4.4 DAG Dependency Resolution
  - Idea: Each report waits for both upstream jobs from its own run date, even if a late success from another date arrives first.
  - Rests on: "a job may declare upstream dependencies within the same logical run (e.g., `daily_report` depends on `extract_sales` and `extract_inventory` for the *same* run date) and must not fire until every upstream dependency has succeeded for that run."
  - Steps: 1. Put two dates in separate calendar lanes, each with a report behind a gate. 2. Send today's sales result to today's gate. 3. Send the late inventory result for yesterday past today's gate into yesterday's lane. 4. Release yesterday's report when its two results meet. 5. Send today's inventory through a retry loop and back to today's lane. 6. Join today's two results and release today's report.
  - Numbers: Two upstream jobs per report come from the page. Two dates show the overlap.
  - Nearest: `dag-task-fires-when-its-inputs-are-ready` shows one gate waiting for its inputs. Here an input arrives from the right job and goes to a different gate.

- **partition-moves-while-the-export-runs** (A)
  - Heading: War Story 4: A Lease TTL Shorter Than the Job's Own Runtime
  - Idea: A scheduler can hand off a partition while the worker keeps its separate lease and finishes the export.
  - Rests on: "A lease's TTL must be scoped to exactly the resource lifetime it protects."
  - Steps: 1. Send an export from Scheduler A to a worker. 2. Show the worker write to one output file and renew its execution lease. 3. Let A's partition lease expire and move the partition to Scheduler B. 4. Send a newly due job from B to another worker while the export keeps writing. 5. Finish the export and release its execution lease.
  - Numbers: War Story 4 gives 15 seconds for the partition lease, 10 seconds between worker renewals, and 20 minutes for the export.
  - Nearest: `lease-ends-before-the-job` shows one expired lease starting a second copy of the job. Here partition ownership moves to a new scheduler while the first worker keeps ownership of the export.

**Page faults**

- “This design guarantees exactly-once *dispatch* of an opaque, external job handler, with idempotency as the handler's own responsibility for the rare fenced-but-still-duplicate edge case.” The same sentence allows duplicate dispatch. One execution row also cannot prove that the queue delivered the job once.
- “a failed enqueue is retried against the durable record rather than silently dropped” The shown retry through `recordExecutionStart()` returns `false` if the first call inserted the row. The page shows no recovery path that sends that recorded firing to the queue after a crash.
- “256 queries each handling ~1,377 rows under `SKIP LOCKED`” At `LIMIT 500`, 1,377 due rows need at least three queries per partition. The cron expressions put those rows due at `:00`. Dividing by 60 gives a minute average, not the load on the first poll.
- “the *next* 2-second poll cycle started before the previous one finished” The shown `fixedDelay` starts the next poll two seconds after the previous poll finishes. A second scheduler can overlap the first.
- “well inside the missed-execution SLO (§1) for a single-node loss” The stated bound is 15 seconds plus about 5 seconds, or about 20 seconds. The normal-load SLO is p99 under 5 seconds.
- “within one rebalance interval with zero duplicate claims recorded” The orphan query has no `ORDER BY`. If A sees `[X, Y]` and B sees `[Y, X]`, both can try `X` and leave `Y` unclaimed that cycle.
- “A redispatch attempt now has to pass recordExecutionStart's fencing check against THIS lease” `recordExecutionStart()` checks `partition_fencing.fencing_token`. It never reads the worker's execution lease.
- “TIMEOUT_ALERT if a dependency has neither succeeded nor failed within the configured window” The code starts the clock at UTC midnight and only checks it for a missing row. A report first checked at 09:00 can alert at once, while a dependency stuck in `RUNNING` can wait indefinitely.
- “a job may declare upstream dependencies within the same logical run” The resolver joins on job ID and UTC date. A 09:00 success can satisfy the check for a missing 10:00 run of that same upstream job.
- “`pause()` (§4.7) leaves `next_run_at` untouched as the anchor for computing missed firings” `resume()` passes `pausedAt()` to `occurrencesBetween()`. It does not use `next_run_at`.
- “2:00 AM happens twice” War Story 1 gives 1:00 to 2:00 AM as the repeated hour. In that example, 2:00 AM occurs once. Adding 24 hours to an `Instant` also gives one next instant, with no choice between two local occurrences.
- “a failed execution is retried according to a per-job policy (max attempts, backoff strategy)” The shown code uses the same attempt limit and backoff constants for every job.
- “Separately, a reconciliation job comparing `COUNT(DISTINCT scheduled_for)` per job against the cron expression's expected firing count for a date range would catch any execution-history row inserted outside the normal dispatch path entirely (e.g., a manual script bypassing `recordExecutionStart`).” A manual insert for the correct timestamp gives the same count as a normal insert.

## case_studies/design_distributed_message_queue.md
**Clips**

- **partition-turns-per-batch** (A)
  - Heading: 4.2 Producer Partitioning
  - Idea: The producer sends a run of unkeyed records to one partition before turning to the next.
  - Rests on: “What sticky partitioning *does* change is **batch efficiency**: by sending `batch.size` bytes' worth of null-key records to the same partition before rotating, it produces fewer, larger, more-compressible batches, directly helping the ~10MB/sec/partition throughput target (§2, §10) without affecting any ordering semantics at all.”
  - Steps: 1 Feed the same three records into two producers. 2 Send one record to each partition on the top track. 3 Send all three to the first partition on the bottom track. 4 Flush both tracks. 5 Feed three more records and repeat, with the bottom track now sending all three to the second partition. 6 Line up the packets sent by each track.
  - Numbers: Three partitions from §4.2. Two rounds of three records are illustrative. Round-robin sends six one-record packets. Sticky routing sends two three-record packets.
  - Nearest: `batch-leaves-when-full-or-late` shows when a batch leaves. This shows how the choice of partition changes what goes into each batch.

- **returning-reader-keeps-its-partition** (A)
  - Heading: 4.4 Consumer Groups and Partition Rebalancing
  - Idea: A stable member ID lets a restarting reader reclaim its partition before the coordinator gives it away.
  - Rests on: “Configuring a stable `group.instance.id` per consumer instance lets the coordinator recognize "this is the same logical member, just reconnecting" within a grace period (`session.timeout.ms`), skipping the rebalance entirely for a clean restart — directly addressed in War Story 1.”
  - Steps: 1 Route two partitions to two readers. 2 Remove one reader and leave its lane attached to its empty slot while the other lane keeps flowing. 3 Return the reader with the same badge before the timer ends and resume the first lane. 4 Replay the restart with the slot still empty at expiry. 5 Move that lane to the surviving reader.
  - Numbers: War Story 1 gives a 45-second timeout. Two readers, two partitions, and returns at 20 and 50 seconds are illustrative.
  - Nearest: `rebalance-stops-the-group` shows how many lanes move during reassignment. This shows a lane waiting for its owner and moving only if the owner fails to return in time.

- **bookmark-crosses-by-record** (A)
  - Heading: 6. Real-World Implementations
  - Idea: A mirrored record can have a different offset, so a reader that switches clusters needs a translated bookmark.
  - Rests on: “It preserves partitioning (a source partition `N` maps to destination partition `N`) and translates consumer-group offsets between clusters via an offset-mapping topic, so a consumer group can **fail over from a primary cluster to a DR cluster** and resume from approximately the right position — directly operationalizing §10's Disaster Recovery table for the "entire cluster unavailable" row, but at the *cross-cluster* rather than *cross-broker* level.”
  - Steps: 1 Copy four colored records from the source strip to a fresh mirror strip with a different starting offset. 2 Move the reader past the first two colors and park its bookmark before the third. 3 Darken the source cluster. 4 Carry the old bookmark straight across and show it landing past the mirror's last record. 5 Follow the offset map to place the bookmark before the third color on the mirror. 6 Read the last two colors.
  - Numbers: Illustrative offsets are 2 through 5 at the source and 0 through 3 at the mirror. The next-read offset 4 maps to 2 in this example. The page says real resumes are approximate.
  - Nearest: `consumer-ahead-of-new-primary` shows a bookmark past the new leader's log. This shows the needed record already on the mirror at a different address.

**Page faults**

- “The broker appends each message to the topic's underlying partitioned log and returns an offset (and partition) once durably written.” The `acks=0` row says the producer gets no broker response, and the write may never reach the leader.
- “A topic-wide total order would require a single writer and a single reader — no horizontal scaling at all.” Section 11 also gives costly cross-partition coordination as an option.
- “Worse, partition count **cannot be decreased**, and increasing it changes `hash(key) % numPartitions` for every existing key, breaking the historical "same key, same partition" guarantee for records produced afterward.” With the page's expansion from 50 to 100 partitions, `12 % 50 = 12 % 100 = 12`.
- “Broker 2 (leader for P0 and P1) crashes; the controller elects Broker 1 — already in P1's ISR — as the new leader for P1 with zero data loss, P0 and P2 are unaffected, and Broker 2 rejoins later as a catching-up follower once it recovers.” If Broker 2 leads P0, its crash also takes down P0's leader.
- “Combining a magnitude threshold with a trend threshold catches the genuinely actionable case — this is the logic underlying the `Page if lag is *growing* for more than 10 minutes` alert in §8.” The code requires lag above 100,000. The §8 rule pages on sustained growth regardless of lag size. At 5,000 lag and 2,000 growth per sample, the code first passes at 101,000, after 48 more samples.
- “Bounded by **number of distinct keys**, independent of update frequency — a key updated 1M times/day still contributes only its latest value.” Section 4.7 says the dirty portion can hold multiple values for the same key between cleaner passes. Those writes take up space until compaction.
- “The operations team kicked off a partition-reassignment plan to rebalance roughly 1,500 partition-replicas onto the new brokers — moving a replica means the destination broker must fully replicate that partition's log from its current leader, from offset 0 to the current end, regardless of retention size (§4.1).” Section 4.1 deletes old segments. If the segment with offsets 0 through 99,999 is gone, the copy starts at the earliest retained offset, which can be 100,000.
- “effectively doubles read-side network load per additional group” holds when the second group joins. By §2's own numbers, the third group takes fetch traffic from 2 GB/s to 3 GB/s, a 50% increase.
- `min(partition_count, throughput_needed / per_consumer_throughput)` can yield a group too small for the target. At §2's 1 million messages/s and 500 messages/s per consumer, the group needs at least 2,000 consumers and 2,000 partitions. With 100 partitions, the formula returns 100 consumers, which can process only 50,000 messages/s.

## case_studies/design_distributed_unique_id.md
**Clips**

- **fresh-ticket-hits-an-occupied-slot** (A)
  - Heading: Q: Walk me through exactly how ZooKeeper's ephemeral sequential znodes guarantee no two nodes get the same worker ID.
  - Idea: A fresh claim ticket can fold onto an occupied worker slot while other slots are free.
  - Rests on: "The correct allocator takes `rawSeq % 1024` and then checks that no *live* child znode folds to the same slot (§4.2): the counter supplies uniqueness of the claim, the live-children check supplies uniqueness of the slot."
  - Steps: 1. Send ticket 412 to slot 412 and keep its worker there. 2. Move later tickets along the top of the slot ring. 3. Send ticket 1436 around the ring to slot 412. 4. Turn it away at the occupied slot while slot 413 stays empty. 5. Send a retry with ticket 1437 into slot 413.
  - Numbers: The layout gives 1024 slots. War Story 2 supplies 412 and 1436. The clip keeps 412 live and uses 1437 as a sample retry.
  - Nearest: `two-nodes-one-number` shows two workers mint with a slot after its lease expires. Here the first lease stays live, and the second worker is turned away despite spare slots.

- **unused-worker-slots-move-to-live-datacenters** (A)
  - Heading: Worked Example: Allocating the 1024-Identity Budget Across Datacenters
  - Idea: Moving the bit boundary gives more worker slots to the four datacenters that use them.
  - Rests on: "Re-splitting to 2-bit-DC + 8-bit-worker (rightmost bar) recovers the full budget for this topology."
  - Steps: 1. Send workers to the four active datacenters. 2. Fill each rack of 32 slots and queue the rest at its door. 3. Move the 28 empty racks from unused datacenters to the four active ones, seven per datacenter. 4. Move the waiting workers into the added slots.
  - Numbers: The worked example gives 32 racks of 32 slots and 1,000 workers across four datacenters. With 250 workers each, usable slots rise from 128 to 1024. Each queue has 218 workers, and each datacenter ends with six spare slots.
  - Nearest: `node-has-cpu-but-no-address` shows a node blocked by address capacity. Here the same slots move from unused groups to the groups with waiting workers.

**Page faults**

- "With no `verifySoleOwnership()` check to catch it, the new instance started happily." ZooKeeper had already deleted `seq-0000000412`. A check of live znodes cannot see that the old worker still uses 412. With a 45-second split, cutting the timeout from 30 to 10 seconds also increases the time between server-side expiry and reconnect from 15 to 35 seconds.
- "The 1,025th live node finds every slot taken and must fail to start, so re-split the datacenter and worker bits, borrow a sequence bit for 2048 IDs, or move to a Sonyflake-style 16-bit node field." A re-split still gives at most `4 × 256 = 1024` slots. It cannot fit 1,500 nodes.
- "Move to a larger ID format entirely" conflicts with the proposed Sonyflake layout. Its fields use `39 + 8 + 16 = 63` bits.
- "the next range is already in hand" fails at the stated traffic spike. At 10,000 requests per second, 100 IDs last 10 ms. A refill can take 15 ms.
- "812/1024" conflicts with the dashboard's "Ephemeral znode count" of 1,000. The metric uses that count, so utilization is 97.7%.
- ">99.99%" theoretical throughput headroom rounds up past the actual value. `100 × (1 - 500 / 4,096,000) = 99.9878%`.
- "ID is always a positive signed long" fails at the custom epoch with node 0 and sequence 0. All fields are zero.
- "Backing store for `[max_id, max_id + step]` range reservations" includes the last reserved ID and gives `step + 1` IDs. §4.6 starts at `old_max_id + 1`.
- "The batch job interleaved IDs from eight nodes, so inserts jumped across the key range and split pages like random keys, and sorting the IDs before the bulk insert fixes it." The page's example already sorts in insertion order. At time `T`, node 3 sorts before node 7, and both sort before any ID at `T+1`.
- "`idA < idB` reliably means "the row behind `idA` was written first"" fails even with synced clocks. Within one millisecond, the node field sorts before the sequence field, regardless of which node wrote first.
- "you'd need to generate 1 billion UUIDs per second for 100 years to have a 50% chance of one collision" overshoots. With 122 random bits, the chance reaches 50% at about 86 years and 61% at 100 years.

## case_studies/design_email_service.md
**Clips**

- **bounce-returns-to-the-list** (A)
  - Heading: (a) Mail Submission and Delivery — MSA, MTA, MDA
  - Idea: A mailing list keeps the author's name on the message and puts its own return address on the envelope, so delivery failures go back to the list.
  - Rests on: "The outbound MTA then signs the message with DKIM (§4.f) and relays it toward each recipient domain's MX servers, retrying with exponential backoff on transient failures (a `4xx` SMTP response) and generating a bounce (a Non-Delivery Report back to the envelope sender) on a permanent failure (`5xx`) — the queue itself is a durable, retryable work queue in the same shape as [`../message_queues/message_queues.md`](../message_queues/message_queues.md), not a fire-and-forget call."
  - Steps: 1. A message moves from the author to the list. 2. The list puts two copies into envelopes with its own return address. 3. One copy reaches an inbox and its envelope peels away, leaving the author's name on the message. 4. The other copy hits a permanent rejection. 5. A bounce follows the return address back to the list.
  - Numbers: Two recipients for the clip. `5xx` means permanent failure in §4.a.
  - Nearest: `dead-letters-go-round`. This clip follows the bounce to the list while the delivered copy still shows the author.

- **reply-links-keep-threads-apart** (A)
  - Heading: War Story 1: Subject-Only Threading Merged Two Customers' Support Tickets
  - Idea: A common subject pulls two conversations into one stack, while reply links join only the messages that belong together.
  - Rests on: "Both messages normalize to the identical subject-bucket key, but neither message's `References`/`In-Reply-To` header (RFC 5322 §3.6.4) points at the other's `Message-ID`, so the union-find graph (§4.c) never merges their roots."
  - Steps: 1. Three blue messages and two orange messages arrive from two pairs of people. 2. All five slide into one tray under their common subject. 3. The five cards move back out of the tray. 4. Each reply sends a line to the earlier message it names. 5. The lines pull the cards into two separate stacks.
  - Numbers: The §4.c demo puts 3 + 2 messages into one bucket, then separates them into stacks of 3 and 2.
  - Nearest: `same-job-name-links-the-wrong-model`. Here each reply carries its own link, and those links pull five cards into two conversations.

- **mail-detours-back-to-its-home-region** (A)
  - Heading: Multi-Region Delivery and Regional Failover
  - Idea: Mail can enter through another region when its usual relay fails, but it still has to reach the same home mailbox.
  - Rests on: "An inbound-MTA-only outage in one region is nearly invisible operationally: DNS-level MX failover routes incoming SMTP connections to a healthy region's MTA fleet, which forwards internally to each recipient's home-region shard exactly as it would from any other region, at the cost of a small added relay hop."
  - Steps: 1. Mail enters region A and reaches its mailbox there. 2. Region A's relay goes dark while its store stays up. 3. The next connection goes to region B. 4. Region B's relay sends the mail back to the same mailbox in A. 5. A's store goes dark, and the next message waits at the relay.
  - Numbers: Two regions for the clip, one home mailbox, and one added relay hop in §8.
  - Nearest: `zone-goes-dark-and-traffic-drains`. Here the detour comes back to the original region's store and stops if that store fails.

**Page faults**

- "The 75 KB blended average above hides a distribution shape that matters for §4.b's design: most messages are small, and a minority of attachment-bearing messages carry almost all the bytes." Using the low end of each typical range gives 0.70 × 5 + 0.20 × 200 + 0.09 × 2,000 + 0.01 × 100 = 224.5 KB. The 9% large-attachment class alone contributes 180 KB.
- "a mailbox's logical footprint is a monotonically increasing function of account age" conflicts with §4.b's `Purged` state. §11 also says users can delete messages.
- "some replica must always be reachable" conflicts with §8. A home-region storage outage makes its mailboxes unreachable until recovery or replica promotion.
- "The envelope (`MAIL FROM`) drives routing and SPF" assigns both jobs to the sender address. In §4.a, the MTA routes toward the recipient domain. `RCPT TO` supplies that recipient. `MAIL FROM` supplies the bounce address and the domain for SPF.
- "use Subject as a sanity check that also happens to catch the no-References edge case." The same section says Gmail requires both compliant reply headers and a matching subject. Its Java demo also has no subject check or fallback.
- "**Search the entire mailbox**, including years of history, with structured operators (`from:`, `has:attachment`, `before:`) layered over full-text search (§4.d)." The shown indexer reads only the subject and body preview, and it writes no `before:` postings.
- "narrowing the candidate set with the cheap structured filter first keeps the more expensive text-relevance scoring pass working over a much smaller set." The code ranks after all intersections. Changing their order can shrink intermediate sets, but the same messages reach the scorer.
- "A message is searchable by the time the next sync poll would even see it" conflicts with §11, which says a delivered message can be visible for seconds before indexing and calls that expected.
- "one mailbox's load" must "never degrade another user's mailbox" under §1. §8 says a large mailbox can overload the shared indexer fleet, and §9 describes unrelated clients affected by shared pool saturation.
- "publishing a new public key and immediately switching all outbound signing to it" does not by itself break verification of mail in transit. In §9 War Story 3, verification fails when the old DNS record is removed.
- "**A `p=reject` DMARC policy adopted before SPF/DKIM coverage is complete silently drops legitimate mail.**" §4.g specifies an SMTP `5xx` rejection. §4.a says a permanent `5xx` sends a bounce to the envelope sender.
- "billions of small rows per large mailbox over a decade" has no matching rate in the sizing model. At 30 messages per day, a decade gives about 109,500 rows. One billion rows would require about 274,000 messages per day for ten years.
- "covers roughly two full offline-weekend cycles with margin" overstates a 72-hour window. Two 48-hour weekends total 96 hours.
- "each free-tier mailbox represents an ongoing multi-dollar-per-year physical storage cost" overstates the listed estimate. At net 1.0×, 6 GB × $0.023 per GB-month × 12 months is about $1.66 per year.

## case_studies/design_flash_sale_ticketing.md
**Clips**

- **position-polls-block-checkout** (A)
  - Heading: War Story 1: The Waiting Room Became the Bottleneck It Was Built to Prevent
  - Idea: Each position poll sends a write into the shared database pool, so waiting buyers can block checkout while the admission gate is still closed.
  - Rests on: "An early waiting-room implementation stored each buyer's queue position as a row in the same relational database used for checkout, updated via a per-buyer `UPDATE` on every position-poll request (§4.a's client polls every 5 seconds)."
  - Steps: 1. Buyers enter the waiting room and stop at the gate. 2. Polls leave the waiting buyers in waves. 3. Each poll sends an update into the shared pool. 4. A checkout query reaches the full pool and waits. 5. Replay with polls routed to separate in-memory counters. 6. The checkout query crosses the free pool.
  - Numbers: War Story 1 gives 1,000,000 buyers polling every 5 seconds, or 200,000 updates per second.
  - Nearest: `slow-service-takes-all-threads`. Here, routine polls from buyers outside the gate become writes that fill the checkout pool.
- **two-tickets-share-an-estimate** (A)
  - Heading: 11. Interview Discussion Points
  - Idea: Two tickets can land on the same estimated queue position and still leave the gate in distinct draw order.
  - Rests on: "One join counter for each 5-second window, the buyer's random draw and an admitted-so-far counter (§4.a) give a position estimate that needs no per-buyer state, close enough to be useful, and cannot itself become a bottleneck."
  - Steps: 1. Four tickets enter one time window. 2. The window closes and the tickets line up by draw. 3. Two tickets send copies to the estimate scale. 4. Both copies land in the same slot. 5. The original tickets pass through the gate one after the other.
  - Numbers: The window lasts 5 seconds in §4.a. With four example draws of 0.10, 0.40, 0.45, and 0.90, the middle two both give `floor(draw × 4) = 1`. Their actual zero-based positions are 1 and 2.
  - Nearest: `first-come-or-by-lot`. Here, the estimate puts two tickets in one slot while the lottery gives them separate places.

**Page faults**

- "A flash sale removes that uncertainty and replaces it with something harder: you know the exact instant demand will exceed supply by two orders of magnitude, and you know it days in advance." The opening example gives 2,000,000 ÷ 50,000 = 40 buyers per seat. The worked example gives 20.
- "This is the layer that must absorb ~99% of the load, because almost none of these 1,000,000 people can be served a seat." The stated rates give about 88% held back at the average rate and 98.2% at the peak. Those are admission figures. Seat supply is a separate count.
- War Story 2 puts "every one of the first wave of ~30,000 concurrently-admitted buyers" in the opening read burst. At 2,000 admissions per second, at most 4,000 buyers can enter in the first 2 seconds after the gate opens. It takes 15 seconds to admit 30,000.
- "Polling load became O(1) per request against memory instead of O(1) database writes per request, and the isolation boundary (§3) was enforced by moving the waiting room to entirely separate infrastructure from checkout, so a waiting-room incident could no longer touch inventory even in principle." `estimate()` sums all earlier window counters, so its work grows with the number of earlier windows.
- "The token's jti claim is checked once with SET NX when it first enters checkout, so the first tab wins the claim and the second tab is rejected before the inventory decrement." The shown purchase method never uses `admissionToken` or calls `TokenReplayGuard`.
- "Idempotency under retry storms: buyers on a spotty connection will double-tap "Buy," and clients will retry on timeout; the same admission token or the same checkout attempt submitted twice must never charge twice or decrement inventory twice." A saved result skips the decrement, but `checkout()` still repeats authorization and order creation. A crash after the decrement and before `record()` also lets a retry decrement again after the 30-second claim expires.
- "A few hundred writes/sec (reconciliation + order writes)" understates the durable store load in the full-rate success case. At 2,000 successful checkouts per second, §4.f creates 2,000 durable order rows per second before reconciliation.
- "Read side by side, the six examples above converge on the same architecture from different starting points" miscounts §6. It has eight bullets, and the last names two products.

## case_studies/design_google_docs.md
**Clips**

- **late-letter-finds-a-deleted-anchor** (A)
  - Heading: 4.2 CRDT Alternative — RGA (Replicated Growable Array)
  - Idea: A deleted letter disappears from the screen but keeps its place so an offline insert can still attach to it.
  - Rests on: "A tombstone flag (deleted characters are marked, not physically removed, so concurrent operations referencing them remain well-defined)."
  - Steps: 1. Show `PQ` on two screens. 2. Cut one screen's connection and slide `X` in after `Q` there. 3. On the online screen, fade `Q` out of the text and leave its anchor below the line. 4. Reconnect and send `X` to that anchor. 5. Send the delete back to the offline screen, where `Q` fades and leaves `PX`.
  - Numbers: Two replicas, two starting letters, one insert, and one delete. The letters are illustrative.
  - Nearest: `letters-with-names`. This shows a late insert attaching to a letter that has already disappeared from the text.

- **revert-goes-to-the-end-of-the-log** (A)
  - Heading: 4.7 Version History and Revert
  - Idea: Restoring a revision sends a new edit down the log so an offline editor can pick it up from its old bookmark.
  - Rests on: "A past version is a replay of the log up to sequence N, and a revert appends that old state as a new forward operation."
  - Steps: 1. Put `A` at checkpoint 1. 2. Append an insert for `B` at 2 and show `AB` on both screens. 3. Disconnect one screen with its bookmark at 2. 4. Pull checkpoint 1 into the compare view and send a delete for `B` to slot 3. 5. Reconnect the offline screen, send it entry 3, and show `A` on both screens with all three entries still in the log.
  - Numbers: Sequences 1, 2, and 3 are illustrative. Sequence 3 changes `AB` back to `A`.
  - Nearest: `replay-shows-the-past`. This shows the reconstructed state producing a new edit that travels to a replica.

**Page faults**

- “any replica can apply any operation in any order and still converge” conflicts with `insertAfter`. If a child arrives before its `leftOriginId`, `indexOf` throws `Referenced element not found: `.
- “advance our clock to be greater than the remote element's clock” overstates `observeRemoteClock`. With local clock 10 and remote clock 12, it sets the clock to 12. The next `nextId()` raises it to 13.
- “replay operations from the log starting at the snapshot's sequence number” replays an edit the snapshot already contains. A snapshot at 500 includes edit 500. Replay starts at 501.
- “log segments containing operations with sequence < N can be archived to cold storage or deleted” conflicts with restoring any prior revision. If snapshots are at 0 and 500, deleting edits 1 through 499 makes checkpoint 250 impossible to reconstruct from those snapshots.

## case_studies/design_google_drive.md
**Clips**

- **one-parent-link-moves-the-folder** (A)
  - Heading: Data Model: Adjacency List with `parent_id`
  - Idea: Moving one parent link takes a whole folder subtree with it.
  - Rests on: "This is the concrete reason "moves are metadata-only operations, regardless of subtree size" holds: moving a 10,000-file folder and moving a single file are both one row update in the adjacency-list model."
  - Steps: 1. Hang `Q3` under `Work` with `report.docx` and `budget.xlsx` under `Q3`. 2. On a copy of the tree that stores full paths, drag `Q3` to `Archive` and send rewrites to both file rows and the folder row. 3. On the parent-link tree, move just the link from `Q3` to `Archive`. 4. Let both files travel with `Q3` and trace a file's links up to `Archive`.
  - Numbers: The page's tree has two files under `Q3`. The move updates three rows with full paths and one with parent links.
  - Nearest: `changed-key-rewrites-all-children`. This adds the other path, where one link carries the subtree and its child links with it.

- **wrong-file-gets-the-sync-bookmark** (A)
  - Heading: War Story 2: Two Devices Stuck in an Infinite Conflicted-Copy Loop — Broken, Then Fixed
  - Idea: A sync bookmark lands on the conflicted copy, so each pass over the original sends another copy into the folder.
  - Rests on: "But due to the bug, Device B's local record for the original `report.docx` still shows `baseVersion=v5`, not v6."
  - Steps: 1. Send device A's edit to the server as v6. 2. Send device B's edit from v5 into a separate conflicted file. 3. Put B's v6 bookmark on the copy's row. 4. Run two more sync passes over the original v5 row and send a stale copy into the folder each time. 5. Replay with the bookmark going to the original row and let the next pass end with an empty upload queue.
  - Numbers: War Story 2 gives v5 as the shared starting version, v6 as A's saved version, and v1 as the first conflicted copy. Two repeat passes are illustrative.
  - Nearest: `two-offline-edits-two-files`. This shows the folder filling with stale copies after the pending edit has already left the original.

**Page faults**

- “mean file size of roughly 25 MB” conflicts with the distribution table. If 55% of files account for 2% of bytes, their mean would be `25 MB × 0.02 ÷ 0.55 ≈ 0.91 MB`. That band ends at 100 KB.
- “1.25 trillion *unique-after-dedup* chunks” uses the pre-dedup count. At 20% dedup, `1.25 trillion × 0.8 = 1 trillion`.
- “or not at all if the chunk already existed” conflicts with the global refcount rule. A new manifest adds one reference even when the chunk's bytes already exist.
- “the union of explicit ACL entries on the file itself and on every ancestor folder up to the root” conflicts with “The nearest explicit entry wins”. A union retains the ancestor's editor grant, while the stated override gives the user viewer access.
- “a small file is a single chunk regardless of chunking strategy” conflicts with the chunker. A 3 MiB file of zero bytes meets the boundary rule at the 2 MiB floor and splits into 2 MiB and 1 MiB.
- “every chunk boundary after byte 5MB was now at a different absolute file offset than before” reverses what moves. Fixed cuts stay at 4, 8, and 12 MB. The inserted bytes shift the content across those cuts.
- “30-40x reduction” understates the upper end of the stated range. `192 ÷ 6 = 32` and `192 ÷ 4 = 48`.
- “rolling back mid-transition would create a *third* set of incompatible boundaries” conflicts with deterministic chunking. Restoring the old parameters restores their cuts for the same bytes.
- “consuming storage quota and chunk-hash-index entries” conflicts with the copies being identical. Each copy can add quota usage and references. Identical chunks reuse the same hash-index entries.

## case_studies/design_google_maps.md
**Clips**

- **hilbert-walk-keeps-each-step-local** (A)
  - Heading: S2 (Google's Production Choice)
  - Idea: A Hilbert walk moves through shared cell edges, while a Z-order walk can jump between distant cells.
  - Rests on: "S2 projects the sphere onto the six faces of a cube, then maps each face to a 2D grid traversed by a **Hilbert curve** (rather than geohash's Z-order curve) and encodes the result as a 64-bit cell ID."
  - Steps: 1. Unfold a cube and enlarge one face into two grids. 2. Send one marker along each grid in its curve order. 3. Follow the Z-order marker as it jumps from `(3,1)` to `(0,2)`. 4. Follow the Hilbert marker through a shared edge on each step. 5. Pull each walk into a strip to show which cells get consecutive positions.
  - Numbers: The page gives 6 faces and 64-bit IDs. Each demo grid has 4 × 4 = 16 cells.
  - Nearest: `cells-poured-into-shards` walks one map order to fill shards. This shows how two orders change the distance between successive steps.
- **one-shortcut-unfolds-into-three-turns** (A)
  - Heading: Query: Bidirectional Upward Search
  - Idea: A route made of nested shortcuts expands into the street segments a driver can follow.
  - Rests on: "**Shortcut unpacking**: the path returned by the search above is expressed in terms of the CH-augmented graph, which includes synthetic shortcut edges that each represent *two or more* original edges."
  - Steps: 1. Send the search result along a shortcut from A to D. 2. Open that shortcut at C into A to C and C to D. 3. Open A to C at B into A to B and B to C. 4. Lay the three segments end to end on the street map. 5. Send the car along them through B and C.
  - Numbers: Demo segment times are 2, 3, and 4 minutes. The inner shortcut costs 5 minutes and the outer one costs 9.
  - Nearest: `side-street-becomes-a-shortcut` folds streets into an edge before the query. This opens nested edges after the query and hands the streets back to the driver.
- **five-pings-pull-the-pin-onto-the-road** (A)
  - Heading: 4.6 Traffic Service
  - Idea: A trail of GPS pings puts a car on the road it followed even when one ping lands closer to a crossing street.
  - Rests on: "A short sliding window of consecutive pings from the same device improves matching confidence (a single ping might be ambiguous; five consecutive pings tracing a consistent line almost always aren't)."
  - Steps: 1. Drive a car north through a crossing. 2. Drop one noisy ping closer to the east-west street. 3. Snap a copy of that ping to the crossing street in the single-ping view. 4. Slide five successive pings into the other view, where they trace a northbound line. 5. Snap the middle ping to the northbound road with the rest.
  - Numbers: The page gives 5-10 m of GPS error and compares one ping with five. The crossing is illustrative.
  - Nearest: `driver-across-the-cell-edge` finds a nearby point across a boundary. This uses the order and direction of moving points to choose between roads.

**Page faults**

- “These are the highest-traffic tiles (most users start zoomed-out), so pre-rendering guarantees the >99% CDN hit rate even on a cold cache.” A pre-rendered tile in the origin store still misses at an empty CDN edge.
- “the underlying bisection-by-bisection difference is a single bit” fails at the equator. The first three latitude bits just south and north can be `011` and `100`. All three differ.
- “any point within `radius` of `(lat, lng)` is guaranteed to fall within the center cell or one of its 8 neighbors” needs a bound on the radius. With 100 m cells, points at 99 m and 201 m are 102 m apart and two cells apart. A 150 m search misses the second point.
- “at 20,000 routing requests/sec peak (§2)” uses the combined peak for routing, ETA, geocoding, and POI search.
- “Mark the edge closed in the live overlay, so the CH search treats it as infinite weight and routes around it with no re-preprocessing.” A shortcut of cost 2 can still hide the closed edge and beat an open route of cost 4. Even blocking that shortcut cannot recover a detour that preprocessing omitted.
- “with the alert threshold from §8's runbook (>5 minutes stale) firing well before the 1-2 minute SLA from §1 is meaningfully violated at scale” reverses the timing. The freshness target is already missed after 2 minutes. §8 also measures the most recent update, while the war story measures the oldest entry.
- “Only the CH-rebuild path gates the staged, region-by-region rollout that War Story 3 made mandatory after its 100x origin traffic spike.” The code queues the rebuild and schedules the rollout without waiting. The stated gate is the previous region's miss rate.

## case_studies/design_hotel_reservation.md
**Clips**

- **expired-room-waits-for-the-worker** (A)
  - Heading: Approach B: Hold-with-TTL (Pessimistic Reservation, This Design's Primary Approach)
  - Idea: The deadline stops a guest from confirming, while a separate worker must return the room to stock.
  - Rests on: "The `WHERE status = 'ACTIVE' AND expires_at > now()` guard closes this window."
  - Steps: 1. Move the last room key from stock into a hold. 2. Let the hold's timer reach expiry while its release waits in the worker queue. 3. Send the late payment reply to confirmation, where it turns back. 4. Send a second guest to the empty stock rack. 5. Run the queued release and move the key back. 6. Let the second guest take it.
  - Numbers: The code sets a 12-minute hold. The demo puts payment at 12:01 and worker release at 13:00, measured from hold creation.
  - Nearest: `seat-hold-runs-out` gives the seat back at expiry. This shows the gap when the first guest has lost the room and the next guest still cannot take it.
- **hotel-key-keeps-the-nights-together** (A)
  - Heading: 4.5 Sharding
  - Idea: A hotel key sends every night of one stay to one database, while a date boundary can split the same hold across two.
  - Rests on: "Sharding by `hotel_id` means the operation that most needs strong consistency (the hold decrement) is **always single-shard**, never a cross-shard transaction."
  - Steps: 1. Send a Friday-to-Monday booking to the inventory service. 2. Split it into Friday, Saturday, and Sunday cards. 3. On the date-sharded side, send Friday and Saturday to one database and Sunday to another. 4. Stretch the hold across both databases while one waits for the other. 5. On the hotel-sharded side, slide all three cards into one database and commit them together.
  - Numbers: The page gives 3 nights and excludes Monday checkout. The demo puts the shard boundary before Sunday, so 2 + 1 = 3 nights.
  - Nearest: `three-nights-or-none` shows two decrements rolling back when the third night is full. This shows how the shard key determines where the decrements run.

**Page faults**

- “a single "search" can imply tens of thousands of inventory-row lookups” outruns the sizing example. At 200 hotels, 3 room types, and 3 nights, the estimate is 1,800 rows.
- “The <10% cache-miss traffic (~850/sec equivalent in hotel-lookups, translating to a smaller number of actual replica queries after batching) hits read replicas” uses searches as lookups. At 10% of 850,000 lookups/sec, the miss rate is 85,000 lookups/sec before batching.
- “The cache is allowed to be wrong in one direction only” is followed by both cases. Stale availability can send a guest to a failed hold. Stale sold-out data can hide a room.
- “Inventory has ALREADY been given back by the expiry worker.” `confirmHold()` can fail after expiry while the worker is behind. It also fails on a repeated confirmation, when the room is booked and a refund would be wrong.
- “a retried `reserveRoom` call (double-click, client timeout-and-retry) with the same `idempotencyKey` returns the *existing* hold” misses an overlapping retry. Both reads can miss. The second call can then see sold out or hit the unique-key constraint.
- “Yes, while the lock is held” overstates the date-range lock. Friday-to-Sunday and Saturday-to-Monday take different locks and both cover Saturday.
- “the rate plan is recorded on the `holds`/`bookings` row” conflicts with the shown hold schema and write path. Neither saves a rate plan or a locked price.
- “inventory was decremented without a corresponding `holds`/`bookings` row (a silent overbooking risk)” reverses the accounting directions. With 40 rooms and one recorded commitment, 38 available hides one room. With 40 available, the system can sell one extra.
- “The fix costs nothing extra in the success case (it's the same number of statements)” conflicts with the example. The old path ran `SELECT` and `UPDATE`. The new path runs one conditional `UPDATE`.
- “the expiry worker must process on the order of **~70-90 expirations/sec average, 300-400/sec at peak**” overstates the average ceiling under the page's own model. At steady state, 93 holds/sec minus 23 confirmations/sec leaves at most 70 expirations/sec, before early releases.

## case_studies/design_instagram_photo_sharing.md
**Clips**

- **turn-the-pixels-then-strip-the-tags** (A)
  - Heading: 4.4 Treating Uploads as Hostile: Privacy and Safety
  - Idea: The worker rotates the pixels before it drops the EXIF block that carries both the turn instruction and the GPS location.
  - Rests on: "Copy the orientation flag into the pixel data (rotate) before stripping, so images do not appear sideways."
  - Steps: 1. A sideways photo enters with a turn arrow and a map pin attached. 2. On one lane, both tags fall into a bin and the sideways photo reaches the phone. 3. On the other lane, the turn arrow moves to the pixel grid and turns it upright. 4. Both tags fall into the bin. 5. The upright photo reaches the phone.
  - Numbers: A quarter turn is an example. The page specifies no angle.
  - Nearest: `query-gets-the-email-before-redaction`. Here one tag acts on the image before it goes into the same bin as the private tag.

- **old-photo-moves-back-to-hot-storage** (A)
  - Heading: 4.5 Blob Storage Layout and Tiering
  - Idea: A burst of origin reads brings an old photo back to the hot tier through the same URL.
  - Rests on: "The tiering job uses age *and* the recent read rate reported by the origin, and the origin promotes a warm photo's renditions back to the hot tier when its read rate crosses a threshold."
  - Steps: 1. A photo moves from hot storage to a warm segment. 2. Requests with the same URL follow its media row to the warm tier. 3. A burst of requests crosses the read-rate line. 4. The photo's renditions copy back to hot storage. 5. The next request with the same URL follows the row to the hot copy.
  - Numbers: The Question to Ask the Interviewer First gives 30 days for the move to warm storage. §4.5 gives no promotion threshold.
  - Nearest: `more-sizes-when-views-rise`. Here demand moves existing renditions between stores and the same URL follows them.

- **two-signed-urls-share-one-cache-entry** (A)
  - Heading: 4.6 Delivery: URLs, CDN and Origin
  - Idea: The edge checks each signed URL, then sends approved requests for the same image to one cache entry.
  - Rests on: "The edge validates the signature, then looks up the cache by path and content hash only."
  - Steps: 1. Two viewers send URLs for one image with different signatures. 2. Each signature passes the edge check. 3. The first image key reaches an empty cache slot and pulls in the bytes. 4. The second image key reaches the same slot and takes a copy. 5. An expired request stops at the check while the image stays in cache.
  - Numbers: §4.6 sets a 6-hour expiry. Two viewers and one image are the example.
  - Nearest: `cache-poisoned-by-header`. Here a check before cache lookup lets distinct URLs share the same bytes safely.

- **encoded-frames-move-into-streaming-parts** (A)
  - Heading: 4.9 Short Video: What Differs from Photos
  - Idea: The streaming packager takes frames from the progressive file and puts them into parts without running the encoder again.
  - Rests on: "Their fix was to stop transcoding the basic adaptive-bitrate (ABR) encodings separately and instead **repackage the frames of the existing progressive encoding into an ABR-capable structure**."
  - Steps: 1. A source clip goes to the encoder and comes out as a progressive file. 2. On the old path, the source goes through a second encode before it reaches the streaming packager. 3. On the replacement path, the encoded frames slide straight out of the progressive file into the packager. 4. The packager groups the frames into parts. 5. The parts and their manifest leave together while the second encoder sits idle.
  - Numbers: §4.9 reports a 23-second clip at 720p, 86.17 CPU seconds to transcode, and 0.36 seconds to package and make the manifest.
  - Nearest: `cut-lands-between-full-pictures`. Here an existing encode supplies a second delivery format and bypasses a second encode.

**Page faults**

- "Upload must survive flaky mobile networks: a dropped connection resumes instead of restarting." §4.1 sends all 500 KB again for a photo. Resume applies only to video.
- "allows exactly one `PUT`" conflicts with §4.1, which says the same presigned URL can be reused and can overwrite its object. Accepting one completion event does not limit the URL to one write.
- "only approved followers may fetch the images, even if a URL is copied out of the app" conflicts with §4.6. The edge checks the signature, and an issued URL works until expiry. The 6-hour expiry also exceeds the deletion requirement of minutes.
- "Only by CDN purge" is the public URL revocation claim in §5. §4.8 leaves the origin bytes in place for days and specifies no origin check for deleted media. A purge clears the cached copy but gives no rule to stop the origin serving it.
- "drop posts whose media is not `PUBLISHED`" conflicts with §4.2. The post reaches `PUBLISHED`. Its media items reach `READY`.
- "If the client never retries, the orphan sweeper (§4.8) collects the whole post's media after 24 hours, including the items that succeeded." §4.8 selects media with no post. These items still belong to a `PENDING` post.
- "about 12.6 million CDN objects (photos times formats and sizes)" implies 6 objects per affected photo. The ladder lists 4 sizes in 2 formats, which gives 16.8 million objects for 2.1 million photos. The story gives no six-variant purge list.
- "provision about **9,000 cores** of processing capacity per region pair." The failure estimate gives 1,500 photos/sec per pair. At that rate, `1,500 × 0.6 ÷ 0.60 × 2 = 3,000` cores per pair. The 9,000 figure uses the global peak rate.

## case_studies/design_key_value_store.md
**Clips**

- **ring-walk-skips-a-repeat-owner** (A)
  - Heading: 4.1 Consistent Hashing Ring with Virtual Nodes
  - Idea: The ring walk skips a second token for the same machine so each replica lands on a different machine.
  - Rests on: "getNodesForKey walks the ring clockwise from hash(key) and collects the first N *distinct physical nodes* it encounters (skipping repeated vnodes of a node already chosen)."
  - Steps: 1. A key lands just before tokens `A1`, `A2`, `B1`, and `C1`. 2. A walk that takes the first three tokens sends two copies to A and one to B. 3. A goes dark and both its copies disappear. 4. Replay the walk and pass `A2` after taking `A1`. 5. Copies reach A, B, and C, so two survive when A goes dark.
  - Numbers: `N = 3` is the page's example. The four token positions are illustrative.
  - Nearest: `many-points-share-the-load`. Here repeat tokens can send two copies to one machine, so the walk counts machines as it picks replicas.

- **second-read-returns-the-older-value** (A)
  - Heading: 11. Interview Discussion Points
  - Idea: Two reads can get newer data and then older data while a write is still waiting for its quorum.
  - Rests on: "It is eventual consistency working as designed: with R less than N, each read can hit a different replica subset before the replicas converge."
  - Steps: 1. A write sends `v1` to A, B, and C. Only A stores it. 2. The first read gets A and B's replies first and returns `v1`. 3. A repair copy heads toward B but is still in flight. 4. The second read gets B and C's replies first and returns `v0`. 5. B stores `v1`, and the write gets its second acknowledgment.
  - Numbers: §4.2 uses `N = 3`, `W = 2`, and `R = 2`. Both reads get two replies. The write has only one acknowledgment when they return.
  - Nearest: `quorum-read-meets-write`. Here the first read sees a write before its quorum forms, then the next read misses it.

**Page faults**

- "each holding tens of millions of keys" conflicts with §4.1. Across 300 to 500 nodes with 128 to 256 tokens each, 20 billion keys give about 156,000 to 521,000 keys per primary range.
- "Returns the fraction of the ring (0.0-1.0) each physical node currently owns." With one token, `ownedFraction` subtracts the token from itself and returns `0.0`. That token owns the whole ring.
- "narrowing down to the specific divergent sub-ranges in `O(log n)` comparisons" applies to one differing leaf in a balanced tree. If all leaves differ, the comparison visits the full tree, which takes `O(n)` comparisons.
- "the very next `get` that fans out to `C` detects the mismatch and repairs it inline." With `R = 2`, A and B can answer first. The coordinator then has no stale reply from C to repair. §4.4 also says the repair write is asynchronous.
- "with `R=2` of `N=3` replicas typically queried -> 20,000,000 replica-reads/sec" is a two-request sizing assumption. The coordinator shown sends to all three and lets the remaining request run. That path sends 30 million replica reads/sec, about 667 nodes at 45,000 reads/sec per node before headroom.
- "500 gossip messages/sec" counts one contact per node per round. At the stated 1 to 3 peers per round, 500 nodes start 500 to 1,500 peer contacts/sec before replies.
