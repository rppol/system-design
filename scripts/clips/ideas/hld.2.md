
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

## case_studies/design_leaderboard.md
**Clips**

- **nearby-scores-hide-on-other-shards** (A)
  - Heading: 4.6 "Players Around My Rank" — Efficient Windowed Rank Queries
  - Idea: A player can sit in the middle of their own shard while their closest global neighbours sit inside other shards.
  - Rests on: "this \"nearby ranks\" query returns the player's **local** rank-window, which may differ slightly from their **global** rank-window if other shards have many entries clustered near the player's score."
  - Steps: 1 Deal player cards into two shard columns. 2 Slide the local cards just above and below the centre player into a result tray. 3 Pull the two closest cards from the middle of the other shard into a global column. 4 Slide those cards in next to the centre player and push the local cards farther away.
  - Numbers: The page asks for 5 players on each side. Show one per side first, using scores of 110, 100, and 90 on the local shard and 101 and 99 inside the other shard.
  - Nearest: `each-shard-sends-its-full-top` pulls leaders from the heads of the lists. Here the missing cards sit inside a remote list, around a chosen score.

**Page faults**

- "for players not near a shard boundary, this is sufficient" fails for a global window. A local shard can hold scores 110, 100, and 90 while another holds 101 and 99. The global neighbours of 100 are 101 and 99 even though 100 sits inside its own shard. Shard minima and maxima cannot locate those neighbours.
- "this provides second-level tiebreaker resolution without collision." Two players who reach the same score in the same second get the same composite key. Redis then breaks the tie by member name.
- "~18,800 `ZADD`/sec" is below the stated 20,000 to 30,000/sec envelope. The page calls it the top of that envelope and uses that claim to rule out co-location.
- "at most 100ms or 1,000 entries' worth" describes a flush trigger. A crash can also lose a batch still waiting for the durable write to finish. At an even split, `50,000 × 0.1 ÷ 16 = 312.5` updates per shard on average. One shard can receive more.
- "they are renamed (e.g., `leaderboard:season:12:archived:shard*`) with a multi-day TTL" leaves the original name free. The page already says "In Redis, `ZADD` on a deleted key **silently recreates it**". A stray write to the original name recreates the original key, with no archive marker or inherited TTL.

## case_studies/design_live_streaming.md
**Clips**

- **one-rendition-stops-to-save-the-rest** (A)
  - Heading: (b) Real-Time Transcode Ladder Under a Live Clock
  - Idea: The encoder stops making the costly rendition so the other rendition can keep up with the live clock.
  - Rests on: "The fix costs a small, deliberate quality reduction (a shed rendition, or an occasionally dropped frame within a bounded staleness window) in exchange for a **hard ceiling on how far behind live the stream can ever get**"
  - Steps: 1 Send camera frames into two encode lanes. 2 Feed both lanes from the same pool of encoder time. 3 Send a hard scene through and let frames pile up at the input. 4 Close the costly lane when the queue fills. 5 Send the cheaper pictures to the viewer at the live pace again.
  - Numbers: The worker has 60 queue slots, about 1 second at 60 fps. Its code gives 1080p60 and 480p30 as the two rendition examples.
  - Nearest: `live-queue-falls-behind` drops old frames from a queue. Here an entire output lane stops so the remaining lane can keep moving.

- **last-picture-keeps-the-stream-moving** (A)
  - Heading: (g) Stream Health, Reconnect, and Viewer-Side Recovery
  - Idea: When the broadcaster goes quiet briefly, the farm sends copies of the last good frame until fresh frames return.
  - Rests on: "Transcode farm holds the last good frame (repeats it, does not freeze the player mid-frame) rather than ending the stream"
  - Steps: 1 Send distinct frames from the camera through the farm to the player. 2 Break the broadcaster's link and leave gaps on the input belt. 3 Copy the last good picture into successive output slots while the player keeps taking frames. 4 Restore the link and let the next fresh picture replace the repeated one.
  - Numbers: The health table gives 2-3 missed intervals for the hold and 30-60 seconds with no frames for stream end.
  - Nearest: `dead-server-three-checks` counts missed checks before switching paths. Here the same downstream path keeps moving with repeated frames while the input is empty.

**Page faults**

- "**~1.5-3s**" is the stated total. The table gives `500 + 100 + 100 + 500 = 1,200 ms` at the low end and `1,000 + 300 + 300 + 1,000 = 2,600 ms` at the high end.
- "**hard ceiling on how far behind live the stream can ever get**" overstates the code. It checks frame age before `encoder.encode(frame)`. Encoding, packaging, transfer, and playback can still push that frame past the limit.
- "every viewer genuinely needs every video frame." The same page sheds 1080p60 while keeping 480p30 and explicitly skips stale frames. A viewer can play at 30 fps without receiving all 60 source frames each second.
- "the eviction logic (§4.c) handles an arbitrary window length without modification." It can keep future segments longer. It cannot put evicted segments back in the playlist, so a mid-broadcast increase from 30 minutes to 4 hours cannot by itself restore rewind to the start.

## case_studies/design_local_delivery_service.md
**Clips**

- **the-bridge-moves-the-delivery-zone** (A)
  - Heading: War Story 2: The River
  - Idea: A nearby warehouse loses a neighbourhood when the service area follows driving routes around the river.
  - Rests on: "A neighbourhood 2.5 km away across a river, reachable only by a bridge 6 km upstream, was \"in zone\"."
  - Steps: 1 Expand a radius from the warehouse until it covers the homes across the river. 2 Drive a courier upstream to the bridge and back down the other bank. 3 Replace the circle with cells reached by road within the delivery limit. 4 Send the homes' orders to the other warehouse and show its courier reaching them by road.
  - Numbers: The war story gives a 4 km radius, 2.5 km straight-line distance, a bridge 6 km upstream, and 38 minutes actual against a 20-minute promise.
  - Nearest: `driver-across-the-cell-edge` finds a driver just outside the search cell. Here a river keeps a point inside the radius far away by road.

- **one-missing-item-moves-the-cart** (A)
  - Heading: (e) Multi-DC Carts and the Single-Courier Constraint
  - Idea: An item missing at the primary warehouse can move the whole cart to a second warehouse that has every item.
  - Rests on: "The cart is always single-DC at checkout, which keeps the reservation single-shard (§3)."
  - Steps: 1 Send a cart toward the primary warehouse. 2 Add an item and show its bin empty there. 3 Check the second warehouse's bins for every item already in the cart. 4 Move the whole cart to that warehouse. 5 Send one bag from its pick queue to one courier.
  - Numbers: The page gives two candidate warehouses and a `+6 min` switch. Show three cart items for the example.
  - Nearest: `three-nights-or-none` takes back earlier holds when a later one fails. Here the whole cart changes warehouses before any hold is placed.

- **stock-in-the-van-cannot-be-sold** (A)
  - Heading: (i) Replenishment and Inter-DC Transfers
  - Idea: Stock leaves one warehouse's sellable supply at loading and joins the other warehouse's supply only when scanned off the van.
  - Rests on: "Stock in the van belongs to neither DC's sellable count, which is correct: it cannot be picked."
  - Steps: 1 Move boxes off the source shelf into a van. 2 Send the van toward the destination while a picker at each warehouse reaches for those boxes and finds none. 3 Unload the boxes and pass them through the receiving scanner. 4 Move them onto the destination shelf, where its picker can take them.
  - Numbers: The page gives two warehouse movements and a check after 24 hours for shipments with no receipt. Show three boxes for the example.
  - Nearest: `hold-money-until-the-bill` takes money out of one spendable pool until billing. Here physical stock leaves one sellable pool and joins a different one only on receipt.

**Page faults**

- "**Travel time** from the zone table's ETA band." The builder stores `etaBand(etaMin + zone.prepMinutes())`. Adding prep time to that band counts prep twice.
- "The response carries the table **version**." The next sentence says checkout rejects an address that dropped out of the current zone. War Story 5 says checkout honours the cart's older version for up to 10 minutes. The page gives two outcomes for a cart in that interval.
- "**Sellable** = `on_hand - reserved - safety`." The display buckets omit negative values. With one on hand, one reserved, and one safety unit, sellable is `−1`.
- "the secondary can fulfil the whole current cart." `chooseDc` only checks whether each bucket is visible. A visible bucket with one unit passes for a cart line that needs two.
- "it is a two-step process with an in-transit state" describes shipped stock. The source SQL inserts `TRANSFER_OUT` and sends `TRANSFER_SHIPPED` even when the stock update affects zero rows. The destination can then add stock that never left.
- "A transfer that never arrives shows up in the reconciliation of `TRANSFER_OUT` against `TRANSFER_IN` per `transfer_id`" covers a missing receipt. The SQL checks only whether a receipt exists, so a shipment of 10 with a receipt of 1 also clears the check.

## case_studies/design_metrics_monitoring.md
**Clips**

- **short-job-leaves-a-sample-behind** (A)
  - Heading: 4.2 Ingestion — Pull (Scrape) vs. Push (Agent)
  - Idea: A short job pushes its sample to a gateway that holds it until the next scrape.
  - Rests on: "This design uses **pull as the primary ingestion path** for the bulk of infrastructure and service metrics (the `up` signal alone is operationally valuable — a target that can't be scraped is itself an alertable condition), with a **push-based gateway** (a Pushgateway-style intermediate target that *is* scraped) for short-lived batch jobs that don't live long enough to be scraped directly."
  - Steps: 1. A scrape sweeps past an empty job slot. 2. A job starts, makes a sample, and exits before the next scrape. 3. The next scrape reaches the empty slot and leaves empty. 4. Repeat with the job sending its sample to the gateway before it exits. 5. The next scrape takes the sample from the gateway to storage.
  - Numbers: The §4.2 table gives a 200 ms lifetime. The scrape interval is 15 seconds.
  - Nearest: `short-span-slips-between-samples`. The gateway holds the sample after its source disappears and hands it to the next scrape.

- **bucket-counts-join-before-the-percentile** (A)
  - Heading: 4.8 Histograms: Why `histogram_quantile()` Is an Approximation, Not an Exact Percentile
  - Idea: Matching histogram buckets join across instances before a single rank marker can find the fleet percentile.
  - Rests on: "Histograms, because the underlying bucket *counts* are additive, can be summed across every instance and *then* have `histogram_quantile` applied once — which is why this design's `sum by (le, service)` in §4.5 sums bucket counts before computing the quantile, not the other way around"
  - Steps: 1. Feed request dots into two sets of latency bins. 2. Send each instance's p99 marker toward a shared tray and leave the request dots behind. 3. Reset and slide bins with matching bounds together. 4. Sweep one rank marker across the joined bins until it enters the 500 ms to 1 s bin. 5. Move the marker 10 of the bin's 18 rank positions to estimate the latency.
  - Numbers: The page gives 1,000 requests, with 980 at or below 500 ms and 998 at or below 1 s. Rank 990 gives `500 + (10 / 18) × 500 ≈ 778 ms`. The split across the two instances is illustrative.
  - Nearest: `nine-to-one-pull-finds-p90`. Separate instances send matching bin counts into one distribution before the fleet rank is selected.

**Page faults**

- "Note that compression and downsampling are *two separate* multipliers, and it is worth keeping them apart: compression alone takes the raw tier from ~26-35 TB/day to ~750 GB/day (§2); **downsampling** is what then takes 2 years of history from ~550 TB (compressed, full resolution) to the ~20 TB three-tier total (§2, §4.4)." The 26 to 35 TB/day estimate uses 10 million points/sec. At that same rate, 1.3 to 2 bytes/sample gives 1.12 to 1.73 TB/day.
- "On-call received **16-24 pages within a 10-minute window, every single morning**, for a condition that had never once required action." At one evaluation every 30 seconds, the rule has at most 21 evaluations in 10 minutes, counting both endpoints. Twelve firing and resolve pairs need 24 evaluations.

## case_studies/design_nearby_friends.md
**Clips**

- **small-steps-add-up-before-the-push** (A)
  - Heading: Further Pitfalls (Briefly)
  - Idea: Each fix refreshes the live store, while successive small moves add up against the position last sent to friends.
  - Rests on: "The fix is comparing against the last *pushed* fix's exact coordinates via haversine distance (§4.e's `haversine_m`), using the cell only as a first-pass filter, never as the sole movement signal."
  - Steps: 1. Send the start fix to the store and a friend's map. 2. Walk 20 m within one cell and send a fix to the store. 3. Walk another 20 m and send another fix to the store. 4. Walk a third 20 m and extend the distance line from the last pushed pin to 60 m. 5. Send the new fix through to the friend's map, and move the start of the distance line to that pin.
  - Numbers: The page gives a geohash-7 cell of about 153 m by 153 m. The three 20 m steps and the 50 m push threshold are illustrative.
  - Nearest: `driver-across-the-cell-edge`. The moving pin stays inside one cell, and the distance from the last push grows while the store accepts each fix.

- **heartbeat-outlives-the-location-gap** (A)
  - Heading: Further Pitfalls (Briefly)
  - Idea: A separate heartbeat keeps a stationary phone online while its next location fix waits.
  - Rests on: "An early implementation reused the location-update send as the heartbeat signal, on the reasoning that "if they're sending a location, they're obviously online" — which meant a stationary user backed off to a 4-minute location interval (§4.b) also silently backed off to a 4-minute presence refresh, well past the 45-second `PRESENCE_TTL` (§4.h), flipping stationary users to "offline" during exactly the state that should be the most stable."
  - Steps: 1. Send a location fix that also renews presence. 2. Hold the next fix at the stationary phone. 3. Let the presence card expire while the fix is still waiting and the socket is still open. 4. Replay with heartbeat pulses on their own path. 5. Each pulse renews the presence card while the next fix is still waiting.
  - Numbers: §4.b caps the location interval at 240 seconds. §4.h gives a 25-second heartbeat and a 45-second expiry. With the shared timer, there are 195 seconds between expiry and the next fix.
  - Nearest: `timeout-too-short`. Here every frame arrives on time. The phone's location schedule alone opens a gap that the separate heartbeat fills.

**Page faults**

- "**Fixed**: `PRESENCE_TTL` widened to 45 seconds against a 25-second heartbeat interval (§4.h's current values) — enough margin that one missed heartbeat no longer flips presence state, while still bounding "how stale can 'online' be" to well under a minute." If the heartbeat at 25 seconds is missed, the next one is due at 50 seconds. Presence expires at 45 seconds, leaving a 5-second gap.
- "This is checked at publish time (§4.b), not filtered out at read time, so an unauthorized recipient's gateway never even subscribes to the channel — there is no "hidden but technically delivered" state to worry about." The ingest code fetches `onlineMutualFriends` but publishes without using it. The page also says, "**A friend removed from someone's sharing list mid-session keeps receiving updates until their gateway processes the unsubscribe.**"
- "Because §4.d holds no durable record and §4.b's ingest path never writes one, a request to delete a user's location data is satisfied by the TTL expiring on its own — there is no durable table to issue a `DELETE` against, no backup to purge, no async job to verify completed." The page later says a cached exact pin can remain on a viewer's device indefinitely unless the client gets a signal to discard it.

## case_studies/design_netflix.md
**Clips**

- **buffer-plays-through-the-source-switch** (A)
  - Heading: War Story 2: Open Connect Appliance (OCA) Failure at an ISP
  - Idea: The player drains its local queue while it connects to a backup appliance, which refills the queue before it runs dry.
  - Rests on: "**TTR**: <30 seconds for new client connections; existing streams continue from chunk buffer (~30s ahead) and seamlessly re-bind to the new OCA."
  - Steps: 1. Send segments from the local appliance into the player's queue. 2. Cut the link to that appliance. 3. Keep moving queued segments onto the screen while the client tries the next appliance. 4. Send the next segment from the backup into the tail of the queue before it empties. 5. Keep playback moving as the backup refills the queue.
  - Numbers: The war story gives about 30 seconds of buffered playback. Use six illustrative 5-second segments, within the page's 2 to 10 second range.
  - Nearest: `uneven-packets-even-sound`. The queue covers the loss of a source while the connection moves to a different server.

**Page faults**

- "Netflix's three fault-injection tools occupy different points on a blast-radius x trigger-mode map — Chaos Monkey attacks single instances continuously and randomly, FIT targets one dependency deliberately, and Chaos Kong simulates a full-region loss on a monthly schedule, never randomly, given the stakes:" The same section names a fourth tool, Chaos Gorilla, for availability-zone failure.

## case_studies/design_notification_system.md
**Clips**

- **one-sdk-call-opens-five-hundred-streams** (A)
  - Heading: 4.5 Broadcast Fan-Out Worked Example
  - Idea: A batch crosses the SDK boundary as one call, then splits into one HTTP request per recipient before it reaches FCM.
  - Rests on: “`sendEachForMulticast` takes up to 500 messages per call, so a worker issues **290 SDK calls/sec** at 145,000 msgs/sec — but since the `/batch` endpoint's retirement (§2) each of those calls expands into 500 separate HTTP requests, so FCM still sees the full **~145,000 requests/sec**, multiplexed as HTTP/2 streams over a pooled set of connections.”
  - Steps: 1. Recipient cards leave the worker. 2. The worker bundles them into one SDK call. 3. The SDK opens the bundle and sends each card into its own HTTP/2 stream. 4. The streams share connections to FCM, where each card arrives as a separate request.
  - Numbers: §4.5 gives 500 messages per full call and 145,000 messages per second. At that rate, 290 full calls per second produce 145,000 HTTP requests per second.
  - Nearest: `ok-answer-hides-failed-messages` opens the reply to find failures. This clip opens the outgoing call to show the load on the wire.
- **the-phone-holds-the-delivered-message** (A)
  - Heading: 4.7 Platform Realities That Change the Numbers
  - Idea: Two pushes reach one phone together, then the phone shows the urgent one and holds the other for its scheduled summary.
  - Rests on: “iOS lets a user route non-time-sensitive notifications into a **scheduled summary** delivered at chosen times rather than on arrival.”
  - Steps: 1. An urgent code and a passive promo reach the phone. 2. The code goes straight to the screen. 3. The promo moves into the summary tray while the clock advances. 4. At the scheduled time, the tray sends the promo to the screen.
  - Numbers: One code and one promo for the clip. §4.7 gives a delay of up to hours in its example and cites a five-minute open-rate measure.
  - Nearest: `resume-rebuilds-the-missed-dates` creates jobs that a paused scheduler never sent. Here the phone already has the message and holds it off the screen.

**Page faults**

- “Safe to skip -- commit the offset and move on.” A worker can take the `SETNX` claim and die before it calls SES. The next worker finds the claim, skips the send, and commits the offset. The user gets no email.
- “**Result**: 100M-user broadcast completes in ~11.5 minutes, FCM never sees more than its sustainable request rate, and the `push.transactional` topic — on separate partitions with its own consumer group — continues serving OTPs and trip alerts at p99 < 5s throughout.” The campaign needs the full 145,000 messages per second to finish in 689.7 seconds. The page calls that a shared peak budget. Any transactional traffic within that budget leaves the campaign less capacity. Separate topics do not reserve provider capacity.
- “SMS gives you "submitted to carrier"; RCS gives read receipts, which means the Status DB gains states SMS never had, and campaign metrics computed across a mixed RCS/SMS audience are comparing two different definitions of success unless you normalise them.” §4.6 already lists Twilio's `delivered` callback. The RCS distinction here is the read receipt.
- “For users whose quiet hours were configured as `22:00-08:00`, the off-by-one-hour calculation meant the system believed it was, say, 7am (just past `quiet_end`) when it was actually 6am local time — **marketing notifications that were supposed to be held until 8am started going out at 6-7am** for an entire region's worth of users, immediately following the DST transition, until each user happened to update their preferences (which recalculated and stored a fresh offset) or an engineer noticed the support-ticket spike ("why am I getting promotional notifications at 6am?!").” At 7am the computed time is still inside quiet hours. A clock one hour ahead reaches the 8am cutoff at 7am local time. The heading's 3am also falls outside this example.

## case_studies/design_object_storage_s3.md
**Clips**

- **nine-shards-fit-but-the-next-zone-loss-wins** (A)
  - Heading: 4.4 Strong Read-After-Write Consistency — The Architectural Shift
  - Idea: Moving a failed zone's share into two surviving zones lets writes finish while leaving new objects unable to survive another zone loss.
  - Rests on: “When a whole AZ is down, its 3 shards go to nodes in the other two AZs, so writes go on with 9 shards.”
  - Steps: 1. A normal write sends three shards to each of three zones. 2. One zone goes dark. 3. The next write sends that zone's three shards into the two live zones and gets its acknowledgment. 4. One more zone goes dark. 5. A read gathers the remaining shards and stops short of a full chunk.
  - Numbers: §4.4 gives nine shards and a six-shard read threshold. A 5/4 split leaves four or five after another zone loss. The normal 3/3/3 layout leaves six after one loss.
  - Nearest: `any-six-of-nine-bring-it-back` reads through a loss in the original layout. This clip shows a new write change the layout and lose zone tolerance while keeping all nine shards at commit.
- **delete-marker-hides-the-default-read** (A)
  - Heading: 4.6 Garbage Collection for Deleted and Overwritten Objects
  - Idea: A delete marker stops a default read, while a read that names the old version still reaches its shards.
  - Rests on: “**Versioned-bucket interaction**: with versioning enabled, a `DELETE` writes a delete marker as the new "latest" version (§4.1) — the *prior* version's shards are **not** GC-eligible at all (they remain a fully-addressable non-current version) unless a separate lifecycle rule (`NoncurrentVersionExpiration`) marks noncurrent versions older than N days as `pendingGc` too.”
  - Steps: 1. A default read follows the top index entry to the stored shards. 2. A delete slips a marker above that entry. 3. The next default read hits the marker and turns back. 4. A version-specific read passes the marker and brings the old bytes back. 5. Later, the expiration rule sends the old entry to the reclaim queue, and the sweep removes its shards.
  - Numbers: One version and one marker in the clip. §4.6 gives nine shard deletes per chunk and leaves the expiration age configurable.
  - Nearest: `delete-now-or-mark-for-later` shows deferred deletion. Here two reads of the same key take different paths while the old bytes are still live.

**Page faults**

- “This is in the *same order of magnitude* as 3x replication's `10^-6`, **despite using half the storage** — the extra shards (9 vs. 3) and the "any 6 of 9" threshold more than compensate for needing more simultaneous failures to cause loss.” The page's no-repair result is about `1.2 × 10^-6` per coded chunk, higher than `1.0 × 10^-6` for the replicated object. An object that needs every chunk has at least the failure risk of one chunk.
- “Because the timestamp is **monotonically increasing**, every new object's key sorted lexicographically *after* every previously-written key for that bucket — meaning every single new write touched the **same lexicographic "end" of the same metadata-index partition**.” The devices write once per second. Two devices can share the same timestamp, and the later arrival can have a device ID that sorts before the earlier one. The advancing timestamp still concentrates writes at the end of the range.

## case_studies/design_offline_first_notes_sync.md
**Clips**

- **reader-cuts-the-link-before-the-file-arrives** (A)
  - Heading: War Story 5: Reader Removed References to Pending Attachments
  - Idea: A reader turns a temporary missing file into a lasting loss by sending a note edit that removes its attachment link.
  - Rests on: “It removed the reference and synced the "cleaned" note.”
  - Steps: 1. The note and its attachment link reach the server while the file stays on the first device. 2. A second device opens the note and gets an empty result from storage. 3. It pulls the link out of the note and sends the edited note back. 4. The file arrives, but the synced note has no link to it. 5. In the fixed path, the link stays in the note and the image appears when the file arrives.
  - Numbers: Two devices and one attachment in the clip. The war story reports that 0.3% of notes with pictures lost a reference in one week.
  - Nearest: `post-waits-for-its-photos` leaves a stale error in a cache. Here the reader writes back a change that removes the reference itself.
- **make-the-new-note-before-removing-the-old-one** (A)
  - Heading: 4.7 Moving Notes and Sharing Notebooks
  - Idea: A move across notebook feeds creates the destination copy first so an interrupted move leaves two visible copies.
  - Rests on: “If it stops between the two steps, the note exists twice, which the user can see and fix.”
  - Steps: 1. Put a note in the source notebook. 2. Send a copy to the target notebook on its own feed. 3. Stop the device before it sends the source delete and show both notebooks with the note. 4. Run the move in reverse order and stop at the same point. 5. Show both notebooks empty.
  - Numbers: One note, two notebooks, and two writes from §4.7.
  - Nearest: `move-tenant-four-steps` keeps one master through a handoff. Here the feeds can show two independent copies after an interrupted move, or zero if the delete goes first.

## case_studies/design_online_auction.md
**Clips**

- **the-private-outbid-message-escapes-the-batch** (A)
  - Heading: (e) Live Price Fan-Out to Watchers
  - Idea: A bidder can lose the lead and gain it back between public updates while the private outbid message still goes out.
  - Rests on: “It goes on the user's private channel and to the notifier.”
  - Steps: 1. Two price-change cards reach the coalescer within one tick. 2. The first card briefly moves the lead away from the bidder and sends an outbid card down the private path. 3. The second card moves the lead back and replaces the first card in the public slot. 4. At the tick, gateways send only the newer public card to watchers.
  - Numbers: Two changes in one illustrative tick. §4.e sets the public interval at 250 ms, or at most four updates per second.
  - Nearest: `one-comment-one-publish` shares one send across viewers. Here the public path drops an intermediate event while a private message from that event still leaves.
- **the-lower-price-must-reach-the-gates-first** (A)
  - Heading: (i) Shill Bidding and Abuse Hooks
  - Idea: Voiding a bid can lower the real price while an old high price at the edge still blocks bids that now qualify.
  - Rests on: “A lower price goes to the edge pre-filter before the auction goes on (§4.d).”
  - Steps: 1. Bids pass the edge filter and raise the price at the owner. 2. A void command reaches the owner, which removes a bid from replay and lowers the price. 3. A new bid clears the owner's new minimum on the diagram but bounces off the edge's old minimum. 4. In the fixed run, the lower price reaches the edge before bidding resumes. 5. The same bid passes both checks.
  - Numbers: Illustrative prices of $40 before replay and $30 after, with a $1 increment from §4.b. A $35 bid clears $31 but fails $41.
  - Nearest: `own-write-missing-on-replica` returns old data to a reader. Here stale data blocks a valid write before it reaches the owner, because replay reversed the direction of the price.

**Page faults**

- “Both are commands to the same owner, so they are serialized: whichever the owner dequeues first wins.” A bid can be dequeued ahead of `CLOSE` at or after `ends_at`. The owner's `serverNow.isBefore(s.endsAt())` check still rejects it.
- “A defends: 25.00 + 1.00, below A's 40.00” The worked sequence uses the $1 increment for B's $25 maximum. The preceding table uses the **current price** to pick the increment. At the prior visible price of $10, that increment is $0.50, which gives $25.50 under the stated rule.

## case_studies/design_online_judge.md
**Clips**

- **capped-user-keeps-their-place** (A)
  - Heading: (b) The Judge Queue: Lanes, Fairness and Fencing
  - Idea: The dispatcher passes a user's queued job while that user is at their in-flight cap, then comes back for it after a slot frees.
  - Rests on: "Weighted round robin across lanes, skipping users already at their cap."
  - Steps: 1. One user's Run enters a worker. 2. More Runs from that user fill the front of the lane. 3. The dispatcher passes those jobs and takes a Run from another user. 4. The first user's running job leaves its worker. 5. Their oldest waiting Run moves into a free slot on the lane's next turn.
  - Numbers: The lane table allows 1 Run in flight per user.
  - Nearest: `workers-skip-locked-rows`. Here the dispatcher passes several free jobs because their owner already has a job running.

- **expected-answer-takes-the-outside-path** (A)
  - Heading: (f) Test Data Distribution and Checkers
  - Idea: The input goes into the box, while the expected answer stays outside and meets the program's output at the checker.
  - Rests on: "After the run, the worker's checker reads the program's `output.txt` from the box directory and compares it with the expected output from the cache."
  - Steps: 1. Split the cached test into an input card and an expected answer card. 2. Move the input into the box beside the binary. 3. Send the expected answer around the box to the checker. 4. Move the program's output from the box directory to the checker. 5. Pair the output and expected answer there.
  - Numbers: One input and one output per box, as shown in the isolation diagram.
  - Nearest: `only-the-name-crosses-the-wall`. Here two paths reunite outside the wall so the checker can compare both answers.

**Page faults**

- "A rejudge enqueues every submission of a problem into a fourth lane, `REJUDGE`, with a weight below `RUN`, so a rejudge of 200,000 old submissions never delays live traffic." A lower weight still lets rejudge jobs take worker slots. A live job that arrives after those slots fill must wait.
- "~4 polls per job, so 1,400 req/s of mostly empty answers" assumes about 4 seconds per job. The stated 4 to 20 second range gives about 4 to 20 polls per job at 1 poll per second. At 350 jobs/s, those endpoints give 1,400 and 7,000 polls/s. The page gives no mean duration to support 1,400.

## case_studies/design_payment_system.md
**Clips**

- **two-books-hold-the-currency-position** (A)
  - Heading: 4.2 Double-Entry Ledger
  - Idea: Two transfers move the merchant's balance between currencies through separate FX accounts, leaving the platform with a position in each currency.
  - Rests on: "The two legs share a `payout_id` so the pair is auditable as one business event, but they are two independent, individually-balanced transactions."
  - Steps: 1. Move $100 from the merchant's USD account into the USD FX account. 2. Pass the payout slip through the stored rate to calculate the EUR amount. 3. Move EUR 92.14 from the EUR FX account to the merchant's EUR account. 4. Join the two transfer slips under the same payout ID. 5. Leave the opposite positions visible in the two FX accounts.
  - Numbers: The worked example converts 10,000 USD cents at 0.92145 to 9,214.5 EUR cents, then floors to 9,214.
  - Nearest: `unclaimed-money-returns-from-escrow`. Here two currency books each balance, and the paired transfers leave opposite positions for treasury.

**Page faults**

- "the payment row, the outbox row, and the idempotency-key claim are written **atomically in one transaction**." The controller calls `claim()` before the orchestrator runs. The shown `initiateCharge()` transaction inserts the payment and outbox rows only.
- "it accumulates in `FX_POSITION_EUR` as a rounding residual and is swept periodically into an `FX_ROUNDING_GAIN` account" conflicts with the shown entries. The EUR transfer posts 9,214 cents on each side. Neither entry records the half-cent, and `BIGINT` cents cannot store it. The entries already balance without a residual.
- "Additionally, the handler was changed to **acknowledge the webhook (200 OK) immediately after claiming the event_id**, then process the ledger write asynchronously" leaves a loss window in the shown design. If the claim commits and the process dies before it durably queues the work, a retry finds the claim and skips the ledger write.

## case_studies/design_proximity_service.md
**Clips**

- **nearby-pins-share-a-shard** (A)
  - Heading: War Story 3
  - Idea: Moving nearby businesses onto the same shards lets a local search send requests only to the shards its search area touches.
  - Rests on: "Every single search request — regardless of how small its candidate set was — had to fan out to all 20 shards, wait for all 20 to respond, and merge the results."
  - Steps: 1. Scatter pins from the same map circle across racks by business ID. 2. Split the query into a request for every rack. 3. Move the same pins into racks by map region. 4. Send the same query only to racks whose regions touch the circle. 5. Slide the circle across a shard boundary and send one more request.
  - Numbers: The war story gives 20 hash shards, typically 1 to 3 geographic shards per query, and 500,000 queries/s. At 20 shards, that is 10 million shard requests/s. An average of 2 to 3 gives 1 to 1.5 million/s.
  - Nearest: `slowest-shard-decides`. Here the same pins move between shards, which changes where the query has to go.

**Page faults**

- "This guarantees that any business within `radiusMeters` of the search point is found" drops the coverage condition from §4.1. The page's precision-6 block is about 3.6 km by 1.8 km. Even from its center, a 2 km circle extends past all four edges. The distance filter can discard extra pins but cannot recover missed ones.
- "it issues `GEOADD` for the new coordinates and `ZREM` for the old geohash entry." In the shown Redis layout, the member is the business ID. `GEOADD` moves that member. A subsequent `ZREM` for that ID removes it from its new location too.
- "With a 1-hour TTL computed from the *previous day's* last cache-write" cannot account for stale results "for **up to an hour into the holiday morning**" from entries written the previous evening. Each entry expires one hour after its write, even if nobody reads it overnight.
- "the **Search/Attributes Index** (Elasticsearch), which returns the final ranked top-20." Section 4.8 says personalization "only ever re-orders the top ~50-100 candidates that Phase 1/Phase 2 already produced". A list cut to 20 cannot supply 50 to 100 candidates.

## case_studies/design_search_autocomplete.md
**Clips**
- **trend-takes-the-short-path** (A)
  - Heading: 4.4 Trending / Real-Time Layer
  - Idea: The same search events feed a slow trie rebuild and a fast regional overlay that puts a rising term in front of the live results.
  - Rests on: "The Typeahead Service overlays (prepends) matching trending entries onto the trie's results **independent of the rebuild cadence**."
  - Steps: 1 Send a burst of search cards from one region into the log. 2 Split copies into the rebuild and trend lanes. 3 Hold the rebuild batch while the trend lane sends one rising term to that region's replica. 4 Walk a prefix request down the old trie. 5 Slide the rising term in front of the returned cards. 6 Send the new trie snapshot from the rebuild lane later.
  - Numbers: About 1 minute for the trend window and 10 minutes for the rebuild cadence, from §4.4 and War Story 2. Regional routing comes from §4.7.
  - Nearest: `closed-shop-still-shows-open`. Here the same events travel down both lanes, and the fast lane inserts a candidate into the slow lane's ranked results.

**Page faults**
- War Story 1 calls the rebuild “in place” but says it “constructed the *new* trie alongside it before swapping references.” The two tries shared a host. The build did not change the live trie in place.

## case_studies/design_stock_exchange.md
**Clips**
- **one-order-leaves-several-feed-packets** (A)
  - Heading: 4.4 Market Data Dissemination — Snapshot + Delta with Sequence Numbers
  - Idea: A separate count for feed messages exposes a lost packet even when the packets around it came from the same order.
  - Rests on: "The order number cannot show gaps: one order can make many messages (a sweep through three price levels) or none (a rejected FOK)."
  - Steps: 1 Send one order through three price levels. 2 Split its changes into feed packets 369, 370, and 371, each carrying the same order number. 3 Drop packet 370 before it reaches one subscriber. 4 Hold packet 371 at that subscriber when it finds the gap. 5 Bring packet 370 in through replay, then apply 370 and 371 in order. 6 Send a rejected FOK through the order lane and show that it adds no hole to the feed.
  - Numbers: Three levels, missing feed sequence 370, and zero messages for a rejected FOK come from §4.4. The adjacent feed numbers follow from the count increasing by one.
  - Nearest: `missed-messages-after-reconnect`. Here a live connection loses one of several packets from the same order, and only the separate feed count exposes the gap.

- **fill-or-kill-walks-the-book-first** (A)
  - Heading: 4.5 Order Types — How Each Interacts with the Book
  - Idea: A fill-or-kill order checks the whole eligible supply before any shares can leave the book.
  - Rests on: "`canFullyFill()` pre-check walks the contra side without mutating it; if the full quantity cannot be filled at the limit price, the order is rejected before any trades are generated."
  - Steps: 1 Send a 1,700-share fill-or-kill buy to the ask side. 2 Move a probe past the 1,000-, 500-, and 100-share orders without moving their shares. 3 Stop the probe at the $101.05 ask and send the buy to the reject tray. 4 Reset the same book and send an immediate-or-cancel buy for the same quantity and limit. 5 Move 1,600 shares into fills and send the last 100 to the cancel tray.
  - Numbers: The $101.04 limit and ask sizes come from §4.1. Eligible supply is 1,000 + 500 + 100 = 1,600 shares, leaving 100 of 1,700 unfilled. The two order types come from §4.5.
  - Nearest: `three-nights-or-none`. Here a read-only pass leaves all stock in place before rejection. The booking clip takes stock and then gives it back.

- **one-edit-keeps-the-queue-place** (A)
  - Heading: 4.6 Pre-Trade Risk Checks — Fast, In-Memory, Before the Sequencer
  - Idea: Cutting an order's size keeps its place, while adding size at the same price sends its replacement behind orders already there.
  - Rests on: "This distinction — \"does this modification preserve queue position?\" — is itself a price-time-priority rule, and getting it wrong (e.g., letting a price-improving modify keep its old time priority) is a subtle but real fairness bug."
  - Steps: 1 Put orders 799 and 803 in that order at $101.04. 2 Take 100 shares off 799 and leave its card at the front. 3 Send a 100-share buy to the queue and fill it from 799. 4 Reset the queue and add 100 shares to 799 instead. 5 Pull 799 out and put its replacement behind 803. 6 Send the same buy and fill it from 803.
  - Numbers: §4.1 gives 799 and 803 sizes of 500 and 100 shares at $101.04. The example edits use 100 shares, making 799 either 400 or 600 shares before the buy.
  - Nearest: `first-in-line-trades-first`. Here an edit can move a resting order to the back before the next trade.

- **halt-keeps-the-order-line-moving** (A)
  - Heading: 4.7 Trading Sessions and Halts — Market-State Transitions
  - Idea: A halt stops trades while numbered orders and cancels still reach the book, then a reopening auction matches the orders left at one price.
  - Rests on: "A trading halt is reachable from any session state and never interrupts the audit trail — the sequencer keeps numbering orders straight through the halt (§4.3), and lifting the halt routes through a re-opening auction rather than resuming continuous trading directly."
  - Steps: 1 Put resting orders on the book and send a halt marker down the log. 2 Move new buys and sells through the sequencer into the halted book. 3 Send a cancel through the same log and pull its resting order out. 4 Send the numbered reopen marker. 5 Bring the surviving old and new orders together into fills at one price.
  - Numbers: One clearing price comes from §4.7. Consecutive input numbers come from the log in §4.3.
  - Nearest: `wait-a-little-match-together`. Here a cancel can remove an old order during the wait, and the surviving orders trade at one clearing price.

**Page faults**
- §4.7 says “lifting the halt routes through a re-opening auction rather than resuming continuous trading directly.” The next paragraph says “often via a re-opening auction,” making the same route optional.

## case_studies/design_tinder.md
**Clips**
- **new-writes-miss-old-searches** (A)
  - Heading: War Story 6: The Shard Mapping Deploy
  - Idea: A location writer using one map can send profiles to shards that a deck reader using the other map never asks.
  - Rests on: "For 20 minutes, users were indexed into new geoshards while decks queried old ones; about **30%** of decks in rebalanced regions came back nearly empty."
  - Steps: 1 Send a profile card and a deck request through the old map to the same shard. 2 Give the writer the new map and send the next profile update to a different shard. 3 Send the next deck request through the old map and return an almost empty deck. 4 Replay the rollout with profile cards filling the new index off to the side. 5 Switch both paths to the new map after the build, then send a deck request to the shard holding the cards.
  - Numbers: 20 minutes and about 30% of decks in rebalanced regions come from War Story 6.
  - Nearest: `page-load-splits-across-two-versions`. Here the version split sends writes and reads to different stores, so the read misses the records.

- **the-screen-spends-the-exposure-budget** (A)
  - Heading: (e) Ranking and Fair Exposure
  - Idea: A profile can pass through ranking many times, but only cards that reach a screen spend its exposure budget.
  - Rests on: "Only this uses up the budget."
  - Steps: 1 Send the same profile card into several ranked candidate lists. 2 Leave some copies below the display cutoff and show that no report comes back for them. 3 Send two copies to screens and send each impression report back to the counter. 4 Stop the next copy at the cap. 5 Move another eligible profile into the free deck slot.
  - Numbers: Two allowed views are an example. The per-hour cap and the count on display come from §4.e.
  - Nearest: `capped-user-keeps-their-place`. Here the budget is spent downstream at display, after ranked copies that never reach a screen have fallen away.

**Page faults**
- “Alice's swipe is acknowledged after two writes (seen-set and log).” The request flow also puts a history write before acknowledgment. The shown `SwipeService` does only the two named writes.
- “if the geoshard is 100 square miles, one query would need to hit 314 geoshards” is low even as an area bound. A 100-mile-radius circle covers about 31,415.93 square miles. Dividing by 100 and rounding up gives at least 315 shards, before counting extra shards along the edge.

## case_studies/design_top_k_heavy_hitters.md
**Clips**

- **same-key-lands-in-different-columns** (A)
  - Heading: 4.2 The Count-Min Sketch: Width, Depth, and the One-Sided Guarantee
  - Idea: Two partitions with different hash seeds put the same key in different columns, so merging by column leaves part of its count out of the lookup.
  - Rests on: "Two CMSes built with the *same* `width`, `depth`, and hash-function seeds can be combined into the sketch for the union of their streams by simple elementwise addition: `merged.table[i][j] = a.table[i][j] + b.table[i][j]`."
  - Steps: 1 Send three blue events to the left sketch and two to the right sketch. 2 Route them into different columns of the same row. 3 Slide both rows onto the merge grid and drop each stack into its matching column. 4 Follow the blue lookup arrow to the left sketch's column and leave two blue events stranded. 5 Replay with matching seeds so all five events land under the lookup arrow.
  - Numbers: Two partitions and one row shown. The clip uses 3 + 2 = 5 events. The page gives the cell-wise merge rule.
  - Nearest: `bucket-counts-join-before-the-percentile`. This shows one key split across misaligned columns before a lookup.

**Page faults**

- "Fix an accuracy target: with probability at least `1 - δ`, no estimate exceeds the true count by more than `ε` times the total event volume `N` seen so far (`‖f‖₁` in the paper's notation, i.e. the L1 norm of the frequency vector)." The stated probability applies to one fixed key. The page gives no bound for all keys at once.
- "The recovered top-10 matches ground truth exactly, key-for-key, with the largest observed overestimate at **0.12%** — far inside the derived `ε·N = 400`-event worst-case bound (the actual error is much tighter than the worst-case guarantee because the guarantee holds even against adversarial hash collisions, while these are ordinary random collisions on Zipfian data)." The bound allows a failure probability. If other keys collide with the queried key in every row, the minimum includes all those collisions and can exceed the 400-event bound.
- "`video_00050` (a long-tail key with a true count of about 942) is reported at **110,611** — an overestimate of **11,642%** — because it shares bucket 1 of 256 with `video_00001`, the true #1 key at 108,959 occurrences." The same table reports `110,612` for `video_00001`. One shared bucket gives both keys the same estimate at the same time. If the heap kept an earlier estimate, the page needs to say so.
- "A ring buffer of 60 per-minute merged sketches (§4.2's mergeability making the sum well-defined) supports both a 5-minute and a 1-hour window for free — each is just "sum the relevant trailing slots," an `O(width × depth)` elementwise-add operation, not a re-scan of raw events." Summing `M` slots from scratch costs `O(M × width × depth)`. With the page's grid, a 5-minute sum takes 108,740 additions, and a 60-minute sum takes 1,603,915.
- "Sampling shrinks the numerator (events processed) without shrinking the denominator (distinct keys that need a counter), which is the dimension §2's memory argument is actually about." In the page's 1-in-100 sample, each singleton has a 1% chance of keeping its counter. A tail of 10,000 singleton keys leaves about 100 distinct keys on average.

## case_studies/design_twitter.md
**Clips**

- **cold-timeline-splits-into-followee-reads** (A)
  - Heading: War Story 2: Timeline Cache Cold Start (Thundering Herd)
  - Idea: When the cached list of tweet IDs disappears, each timeline request splits into reads across the accounts that user follows.
  - Rests on: "Each user login triggers a full fan-out reconstruction."
  - Steps: 1 Send a home request to a warm Redis timeline. 2 Move the returned IDs to the tweet store and bring the page back. 3 Empty Redis and send the next home request down the same path. 4 At the empty cache, split the request into one arrow per followee and let the arrows pile up at the store. 5 Bring the replies back together and refill the timeline.
  - Numbers: The war story gives 200 followees and 4 tweets each, or 800 tweet IDs to rebuild the cache. It compares 200 followee reads with 20 hydration reads, a 10-fold difference per request.
  - Nearest: `cache-gone-small-database`. This shows each miss creating a new set of reads across followees.

**Page faults**

- "**Celebrities (>= 10K followers)**: Use pull model — excluded from push fanout" puts an account with exactly 10,000 followers on pull. "Hybrid model: pull celebrities (>10K followers) at read time" excludes that account.
- "Tweet itself is never lost (durable in Manhattan/MySQL); only the precomputed timeline index needs rebuild." The architecture says "Write path (blue-to-teal) lands tweets in Cassandra and hands off to the Fanout Service via Kafka;" the war story gives a different durable store without naming a variant.

## case_studies/design_uber.md
**Clips**

- **one-outage-makes-every-driver-look-offline** (A)
  - Heading: War Story 1: Driver Location Service Outage
  - Idea: A broken intake can make every driver's expiry clock run out together, so the sweeper pauses and leaves the last known positions available to matching.
  - Rests on: "Without that pause it would have emptied the index after 30 seconds."
  - Steps: 1 Move cars across the map and send pings through ingestion to their pins. 2 Break ingestion and let pings stop at the break while the cars keep moving. 3 Show the unpaused sweeper pull every expired pin off the map. 4 Replay with the sweeper paused and let a ride request reach a faded pin. 5 Reopen ingestion and let fresh pings move the pins to the cars.
  - Numbers: One ping every 4 seconds, a 30-second expiry, and 4 to 8 seconds to refresh the index after recovery. All come from the page.
  - Nearest: `no-data-looks-like-an-empty-road`. This shows a shared intake failure triggering mass removal from a live index, and a pause that keeps the entries matchable.

**Page faults**

- "Cells alternate shape with length: an even-length geohash splits longitude one extra time and comes out 2:1 wide, an odd-length one comes out roughly square." Longitude gets the first bit. Six characters give 30 bits, split 15 and 15. Seven give 35 bits, split 18 for longitude and 17 for latitude. The extra longitude split occurs at odd lengths.
- `# Response: [driver_abc (0.3km), driver_xyz (0.8km), driver_def (1.4km)]` The given points for `driver_abc` and the search center differ by `0.0005°` in each coordinate. Near latitude `40.758°`, that is about 56 m north and 42 m west, or 70 m in total.
- "The multiplier stays flat at 1.0x while supply keeps pace with demand, then steps up in five increments and hard-caps at 3.0x in most markets — a deliberate ceiling so surge never becomes unbounded during extreme demand spikes." With 3 pending requests and 4 available drivers, supply exceeds demand. The ratio is 0.75, and the table gives 1.2x.

## case_studies/design_url_shortener.md
none

**Page faults**

- "With 3.5T possibilities, the birthday bound puts a 50% chance of at least one collision at ~2.2M URLs (1.177 x sqrt(62^7))" uses the Base62 space. The shown `hash[:7]` takes seven hexadecimal characters, which have `16^7 = 268,435,456` possible values.
- "Every click goes through our server → can track all clicks" conflicts with "second request to same PoP is served at edge without origin hit." A cached 302 skips the origin's click logger.
- "If expired, return 410 Gone, and mark `is_active = false`." The cache-aside code groups `url.expired` with `url is None` and returns `404` for both.
- "An attacker creates 10M short URLs all pointing to phishing pages in a 1-hour burst." The same story gives 10,000 IPs and a cap of 100 URLs per IP per hour. That allows 1 million URLs in the hour.

## case_studies/design_video_conferencing.md
**Clips**

- **two-layer-streams-join-one-packet-line** (A)
  - Heading: (d) SFU Forwarding Internals
  - Idea: The SFU joins packets from two independently numbered layers into one continuous line at the receiver.
  - Rests on: "The SFU keeps a per-receiver, per-track offset and rewrites every outgoing packet so the sequence continues from where the last one ended."
  - Steps: 1. Feed packets from two parallel layer tracks toward the SFU. 2. Send high-layer packet 41,200 into the receiver's playout line. 3. Switch tracks and let packet 9,850 fall behind the playout marker. 4. Replay the switch with the SFU sliding that packet into slot 41,201. 5. Feed the next low-layer packet into slot 41,202 and keep the picture moving.
  - Numbers: 41,200 and 9,850 are from §4.d. The raw jump is 31,350 back. Adding 31,351 to the low-layer sequence puts 9,850 in slot 41,201.
  - Nearest: `weak-link-gets-the-small-picture` shows which layer reaches each viewer. This shows how packets from the replacement layer fit into the receiver's existing playout line.

- **new-network-keeps-the-room-seat** (A)
  - Heading: (l) Reconnection and Network Handover
  - Idea: A phone can replace its media path while its seat in the meeting stays in place.
  - Rests on: "The media path recovers with an ICE restart: the client gathers new candidates from its new network and re-runs connectivity checks against the same SFU, without a new join."
  - Steps: 1. Send packets from a phone over Wi-Fi to its tile in the meeting. 2. Cut the Wi-Fi path and freeze the picture in that tile. 3. Send check packets over cellular to the same SFU. 4. Send fresh media along the working path and into the same tile. 5. Replay with no working path and remove the tile when the hold expires.
  - Numbers: §4.l gives a 4-second outage and a 30-second room hold. The clip uses the 4-second example for the successful return.
  - Nearest: `phone-changes-network` sends the phone to a server that does not know it. This shows the room holding the seat while the phone tests a new path to the same server.

**Page faults**

- "400 people x 7 minutes = 46 person-hours lost, in a company-wide meeting, plus a support spike." The product is 2,800 person-minutes, or 46 hours and 40 minutes. The stated 09:00 start and 09:06 restart give 6 minutes, which would be 40 person-hours for 400 people.

## case_studies/design_web_crawler.md
**Clips**

- **duplicate-body-loses-its-copy-but-links-escape** (A)
  - Heading: 4.4 Dedup — Near-Duplicate Content via SimHash
  - Idea: A duplicate page can lead the crawler to a new page even when its body does not get another stored copy.
  - Rests on: "If the new signature's Hamming distance to an existing signature is `<= 3` (a common threshold for 64-bit signatures), the page is treated as a near-duplicate of already-stored content: its outbound links are still extracted and followed (the page might link to *new* content even if its own body is a duplicate), but the content itself is not re-stored — instead, a reference/alias to the canonical copy is recorded."
  - Steps: 1. Put the first article in storage. 2. Fetch a second copy with a different footer. 3. Split its body and links into two paths. 4. Route the body to an alias that points back to the stored article. 5. Send an unseen link to the frontier and fetch the page it points to.
  - Numbers: §4.4 uses 64-bit signatures and a threshold of 3 differing bits. The clip uses two article copies and one unseen link.
  - Nearest: `many-words-vote-for-one-print` builds the fingerprint. This shows the two paths after a match, including the link that still reaches the frontier.

- **separate-site-clocks-feed-one-address** (A)
  - Heading: War Story 3: Cross-Machine Politeness Violation Before Host-Aware Sharding
  - Idea: Requests that pass separate host limits can still arrive together at one shared IP address.
  - Rests on: "One clock per host is not enough for the provider, though: many small sites can share one address, and one polite request to each of them is still a flood for that address."
  - Steps: 1. Put URLs for different hosts in separate queues on different shards. 2. Let each host gate release one request. 3. Merge the requests at their shared IP address. 4. Show the provider block the crawler and stop a request to another site there. 5. Replay with a shared IP gate that holds the combined traffic before it reaches the address.
  - Numbers: The war story uses a host limit of 1 request per second. Three hosts at that limit give 3 requests per second at one address in the clip. The page gives no shared IP limit.
  - Nearest: `one-clock-for-each-site` joins requests for one host at one clock. This shows different hosts passing their own clocks and meeting at a second gate.

- **seen-marks-outlive-the-frontier** (A)
  - Heading: 4.7 Fault Tolerance — Frontier Checkpointing and Crash Recovery
  - Idea: A restart can erase pending URLs while the seen filter still keeps those URLs from coming back.
  - Rests on: "Losing it on a routine restart is not cosmetic: the Bloom filter (§4.3) marked each queued URL as seen when it went into the queue, so each time the Link Extractor finds a wiped URL again, the filter rejects it."
  - Steps: 1. Mark a discovered URL as seen and move it into the frontier. 2. Restart the shard and empty its queue before a worker takes the URL. 3. Find the link again and send it toward the empty queue. 4. Let the surviving seen filter turn it away. 5. Replay the restart with a snapshot and event replay that put the pending URL back in the queue. 6. Let a worker fetch it.
  - Numbers: §4.7 gives about 1,700 hosts per shard and 50 queued URLs per host, or about 85,000 URLs. War Story 5 gives a snapshot interval of 30 to 60 seconds.
  - Nearest: `done-mark-written-too-early-loses-the-message` loses work after marking it done. Here the URL was correctly marked as discovered. Its separate queue entry disappears, and replay restores that entry.

**Page faults**

- "as soon as a URL is dequeued from the frontier (§4.1) and is about to become \"due,\" the fetcher kicks off a DNS resolution for its host *before* the politeness gate even opens, so that by the time `nextAllowedFetchTime[host]` arrives, the IP is already cached" conflicts with §4.1. A fetcher can only dequeue when `now >= nextAllowedFetchTime[H]`. DNS would have to start before dequeue to run ahead of that gate.
- "Each of those 10+ shards independently believed it was the *only* one talking to `tinyblog.example`, and each enforced its own 1 request/sec politeness gate — but combined, the site received on the order of **10 requests/sec**, ten times its configured `Crawl-delay`." The combined rate is about ten times the allowed rate. The interval between requests is about one tenth of the configured delay.

## case_studies/design_whatsapp.md
**Clips**

- **delivery-receipt-beats-the-save-receipt** (A)
  - Heading: Message Flow
  - Idea: One send takes two paths, so Bob's receipt can reach Alice while the save receipt is still on its way.
  - Rests on: "The answers can arrive in another order, because the forward to Bob does not wait for the Kafka write."
  - Steps: 1. Send Alice's message to her chat server. 2. Split it into a Kafka write and a forward to Bob's server. 3. Hold the write while the forward reaches Bob. 4. Send Bob's receipt back through both servers and advance Alice's message to two grey ticks. 5. Release the write and send its late receipt back without moving the message out of the delivered state.
  - Numbers: The page gives one grey tick for the save and two for delivery. The order of the receipts is the example, with no timing assumed.
  - Nearest: `old-answer-lands-last` has old and new requests in flight. This shows how two paths from a single send can let the delivery receipt overtake the save receipt.

- **public-prekey-waits-for-the-first-message** (A)
  - Heading: X3DH Handshake (First Message to a New Contact)
  - Idea: Bob leaves public keys with the server so Alice can send an encrypted first message while his phone is offline.
  - Rests on: "Alice can compute a shared secret using Bob's public keys WITHOUT Bob being online — this is the magic of X3DH."
  - Steps: 1. Move Bob's public keys to the server and keep their private counterparts on his phone. 2. Put Bob's phone offline. 3. Move a bundle with one one-time public pre-key from the server to Alice. 4. Send Alice's first sealed message and public keys into Bob's waiting queue. 5. Bring Bob online and deliver the message. 6. Let Bob select the matching private pre-key and open the message.
  - Numbers: The example uses the three public keys from step 1 of the handshake, including one one-time pre-key. The Key Hierarchy section gives 100+ one-time pre-keys per upload.
  - Nearest: `each-message-its-own-key` shows keys changing during an open session. This shows the first message crossing while one phone is offline, using public keys that arrived earlier.

**Page faults**

- "This is what enables end-to-end encryption: messages exist on servers only transiently, and in encrypted form." The page's **Server's Limited View** section gives the reason the server cannot decrypt the messages. It has no key access. Deleting ciphertext after delivery governs retention.

## case_studies/design_youtube_upload_pipeline.md
**Clips**

- **small-upload-chunks-join-into-storage-parts** (A)
  - Heading: 4.1 Resumable Chunked Upload
  - Idea: The upload service can commit small chunks one at a time, then join them into larger parts for object storage.
  - Rests on: "Only the last part may be smaller than 5 MiB, so the service collects several client chunks into one part, and the part size grows with the declared file size: 4 hours at 100 Mbps are 180 GB, which needs parts of at least 18 MB; the tus-style session layer sits in front of it purely to give the *client* a resumable, checksum-verified handshake, decoupled from whatever the backing store's own multipart mechanics require."
  - Steps: 1. Send a 4 MiB chunk from the phone into durable staging. 2. Return the committed offset to the phone while the chunk waits in staging. 3. Stage the next 4 MiB chunk and return its offset. 4. Join the two chunks into one 8 MiB part and send it to object storage. 5. Send a smaller remainder as the final part.
  - Numbers: The example request carries 4 MiB. Two such chunks make 8 MiB, above the 5 MiB minimum for a nonfinal storage part. The clip uses a small file and a two-chunk grouping.
  - Nearest: `big-file-in-parts` shows retries at one set of boundaries. This shows two sets of boundaries, with client acknowledgments leaving staging before the combined storage part moves.

- **seek-marker-drifts-into-the-wrong-segment** (A)
  - Heading: 9. Common Pitfalls & War Stories
  - Idea: Small timing errors push the advertised boundaries away from the actual frames until a seek selects the wrong part.
  - Rests on: "An early version of the segmenter computed segment boundaries from a rounded frame rate (`30`) rather than the exact rational frame rate (`30000/1001`), causing segment boundary timestamps to drift by 6 ms per 6-second segment — individually invisible, but accumulating to 14 seconds after 4 hours, until a seek to a late timestamp landed on the wrong segment entirely."
  - Steps: 1. Run two aligned strips for the manifest and the source frames. 2. Move the manifest's boundary marks a little ahead of the matching frame boundaries on each cut. 3. Advance both strips to a late seek point where the gap spans whole parts. 4. Send the seek marker through the manifest and pull out the wrong part. 5. Replay with exact frame times and pull out the part that contains the seek point.
  - Numbers: At `30000/1001` fps, 180 frames take 6.006 seconds. At `30` fps, they take 6 seconds. Across about 2,400 parts in 4 hours, the gap reaches about 14.4 seconds.
  - Nearest: `cut-lands-between-full-pictures` shows a cut that makes a part undecodable. This shows a seek picking the wrong part even when every part opens on its own.

**Page faults**

- "Chunk size is bounded the same way S3 multipart bounds it" conflicts with the 4 MiB client chunk in the same section. The 5 MiB minimum applies to nonfinal storage parts. The service combines smaller client chunks to meet it.
- §4.2 calls it "correct, spec-following behavior" to retry the same chunk after the response is lost. §4.1 says every resume starts with `HEAD` and sends only from the returned offset. If the chunk already committed, that offset is past it.
- "Because the design routes a hard fingerprint match to `Rejected` (§4.6), those false positives blocked legitimate uploads from ever leaving `Private`, not merely flagged them for later review." §4.7 says only a hard-policy violation blocks publication pending clearance. The incident describes false matches against copyrighted references and gives no separate hard-policy finding.

## cdn/cdn.md
**Clips**

- **old-bundle-builds-the-next-one** (A)
  - Heading: Compression and Shared Dictionaries
  - Idea: The browser uses the bundle it already holds to unpack a small update, while a browser without that bundle needs a standalone response.
  - Rests on: "When the client next fetches `app.v2.js`, it sends `Available-Dictionary` (the SHA-256 hash of `app.v1.js`), and the server replies with `dcb` (dictionary-compressed Brotli) or `dcz` (dictionary-compressed Zstandard), so a small code change ships as a few kilobytes of diff instead of a full bundle."
  - Steps: 1. The first bundle travels to one browser and stays on its shelf. 2. That browser sends a request with a tag copied from its bundle. 3. A small update travels back and unfolds beside the saved bundle. 4. Pieces from the shelf and the update join into the next bundle. 5. A browser with an empty shelf sends the same URL without the tag. 6. A standalone bundle travels to that browser.
  - Numbers: `app.v1.js`, `app.v2.js`, and a few kilobytes of diff come from the page.
  - Nearest: `xor-keeps-only-changed-bits`. This shows how a copy the browser already holds changes what the server sends for the same URL.

**Page faults**

- "Origin RPS: 380k/sec sustained (within 500k budget)" conflicts with the worked example. At peak, `10M × 3.8% = 380,000` requests/s enter Tier-2, and `10M × 0.9% = 90,000` reach origin.
- "The next hour saw 500k RPS hitting origin, exceeding the 500k budget and triggering origin throttling." The stated rate equals the stated budget.
- "15PB ($330k/mo)" and "300TB ($6.6k/mo)" use `$0.022/GB-month`. The worked example uses `$0.023/GB-month`, which gives `$345,000` and `$6,900`.
- "The 10-minute TTL costs 144 origin fetches a day per object, but with a 24-hour stale window not one of those 144 users waits for it." The Pull CDN section says the next request after expiry triggers the fetch. With no requests, there are zero fetches.
- "TLS terminates twice: once at the nearby edge (low latency for the user), and — separately — between edge and origin, which can even be plain HTTP over a private network." If the origin leg uses plain HTTP, TLS terminates once.

## cell_based_architecture/cell_based_architecture.md
**Clips**

- **new-cell-takes-new-orgs** (A)
  - Heading: Step 4 — Build the Router
  - Idea: Adding a cell can divert an existing tenant away from its data if the router recalculates placement on each request.
  - Rests on: "`hash(org_id) mod 12` picks only the initial shared cell for a new org, and the result is then stored per org, so adding a 13th cell does not move existing orgs."
  - Steps: 1. An org's first request goes through the router to slot 1, where its data stays. 2. A new cell rolls into slot 12. 3. In the recalculation path, the org's next request turns into slot 12 and finds an empty shelf. 4. In the stored mapping path, the same request follows its saved route back to slot 1. 5. A new org goes to slot 12, where its first write fills the shelf.
  - Numbers: The page adds a 13th cell to 12. Example hashes use zero-based slots. `25 mod 12 = 1`, `25 mod 13 = 12`, and `38 mod 13 = 12`.
  - Nearest: `new-writes-miss-old-searches`. This shows one router sending an existing org away from its data after the divisor changes, while stored assignments let the added cell take new orgs.

**Page faults**

- "In a cell architecture, the blast radius is `1/n` by construction, where `n` is a number an engineer chose when sizing the fleet (§4.1, §6)." Section 6.1 requires equal traffic shares and exactly one failed cell. Section 6.4 also describes how that loss can overload the survivors.
- "Post-migration, a bad deploy that previously would have taken down all 40,000 organizations now reaches at most one shared cell — roughly 3,500 organizations, about 8.8% of the fleet — and is typically caught during that cell's 30-minute bake window before the second wave ships at all." Step 7 sends the build to three more cells after the bake. A defect that first appears in that wave can already be present in four cells.

## consensus_algorithms/consensus_algorithms.md
**Clips**

- **new-term-entry-seals-the-prefix** (A)
  - Heading: 4.2 Raft
  - Idea: An old entry can reach a majority and still be replaced, while a current-term entry that reaches a majority also commits the entries before it.
  - Rests on: "Entries from prior terms are committed indirectly, once a current-term entry above them is committed."
  - Steps: 1. The term 2 leader sends a red entry to one follower. 2. A term 3 leader puts a blue entry in the same slot on its own log. 3. The red leader returns in term 4 and sends red to a third log. 4. In one branch, the blue node wins term 5 and sends blue over the red entries. 5. Rewind to term 4 and send a fresh entry after red to the same three logs. 6. The commit mark moves past both entries, and voters turn away the blue node when it asks for votes.
  - Numbers: The page cites Raft Figure 8 for the term sequence. The page's five-node example gives the quorum of three.
  - Nearest: `raft-write-becomes-safe`. This shows a majority already holding an entry that can still be lost, followed by a new entry that commits both.

- **prepare-votes-wait-for-commit-votes** (A)
  - Heading: 4.3 PBFT (Practical Byzantine Fault Tolerance)
  - Idea: One replica can finish checking the order before its peers and still has to wait for a second round of messages before it acts.
  - Rests on: "A replica executes only after collecting 2f+1 matching Commit messages."
  - Steps: 1. The leader sends one numbered request to three backups. 2. One backup stays silent while the other two send Prepare messages. 3. The Prepare messages reach one replica first, and it sends Commit. 4. Its execution gate stays shut while the other messages are in flight. 5. The other two active replicas finish preparing and send their Commit messages. 6. Three matching Commit votes open the gate and the request enters execution.
  - Numbers: The worked `f = 1` example gives four nodes and three matching Commit messages, counting the replica's own vote.
  - Nearest: `raft-write-becomes-safe`. This shows replicas sending two rounds of votes to one another, with the execution gate still shut after the first round.

- **snapshot-skips-the-old-log** (A)
  - Heading: 6. How It Works — Detailed Mechanics
  - Idea: A lagging follower installs a copy of the state at a committed point, then takes only the log entries after that point.
  - Rests on: "When the log grows large, the Leader serializes the state machine at `commitIndex=K`, ships it to lagging Followers via the `InstallSnapshot` RPC, and discards log entries up to `K`."
  - Steps: 1. Entries move through the leader's state machine as a follower falls behind. 2. The leader packs the resulting state at `K` into one snapshot. 3. The snapshot crosses to the follower and replaces its stale state. 4. The leader drops the old log prefix. 5. The remaining entries cross and replay from just after `K`.
  - Numbers: The page gives one snapshot transfer in place of thousands of `AppendEntries` and calls the cutoff `K`.
  - Nearest: `raft-log-repair`. This shows a copy of the resulting state crossing the link in place of the old log entries.

**Page faults**

- "The entry is *committed* once a quorum (including the leader) has it." The same section says a leader cannot directly commit an entry from a prior term just because a quorum has it.
- "With Byzantine nodes you must tolerate `f` liars *and* tolerate `f` honest nodes being slow/unreachable simultaneously, while still having a majority of honest responses you can trust." At `f = 1`, one silent liar and one unreachable honest node leave `4 − 1 − 1 = 2` replies. The stated quorum is three.
- "Message complexity is **O(n²)** because every phase is an all-to-all broadcast." The same paragraph says Pre-prepare is a broadcast from the leader. With four nodes it sends three messages. Even an all-to-all phase sends at most `4 × 3 = 12` messages between nodes, so the worked example's 16 counts sends to self.
- "Consensus latency is bounded by the *median* quorum member's RTT, not the slowest, but cross-region medians are still large." The case study has the leader waiting for two of four followers. The second follower to confirm controls that wait, making it the slowest member of the first confirming quorum.
- "Randomizing the timeout is the second half of the fix: identical timeouts make every follower fire in the same millisecond, so even a correct 10:1 ratio would produce split votes without the jitter." The Raft section says each follower resets its timer on receipt. If two followers get the last heartbeat 20 ms apart, equal timeouts also expire 20 ms apart.

## consistent_hashing/consistent_hashing.md
**Clips**
- **new-node-fills-from-several-owners** (A)
  - Heading: Migration with vnodes:
  - Idea: Several old servers send separate slices of data to the same new server at the same time.
  - Rests on: "Each of the new node's 3 vnodes pulls from a different previous owner, so the transfers run concurrently instead of bottlenecking on one source node."
  - Steps: 1. Show three old servers holding keys from three arcs. 2. Drop one marker for the new server into each arc. 3. Split each arc at its new marker. 4. Send keys from the three cut slices down three paths at once. 5. Join all three streams at the new server while the other keys stay in place.
  - Numbers: The page uses 3 new markers and 3 previous owners. This example places one marker in each owner's arc.
  - Nearest: many-points-share-the-load. That clip spreads data from one failed server to several survivors. Here several sources fill one newcomer in parallel.

**Page faults**
- "Consistent hashing moves exactly that share and not one key more." The page's own insertion takes `(100, 150]` from B. On the page's `2^32`-position ring, that is 50 positions out of `2^32`. With uniformly hashed keys, that arc gets about `50 / 2^32` of the keys, far below the `1/4` fair share in a 3-to-4 resize.
- "Data migration happens from V different source nodes in parallel." Two new markers at 110 and 120 both take keys previously owned by B, whose old arc is `(100, 200]`.
- "Every key that gets remapped becomes one cache miss, and every cache miss becomes one database query — so the remap fraction is a direct multiplier on database load during a resize." Under the page's 95% hit rate, 5% of the requests to remapped keys were already misses in its worked model. For the 8-to-9 resize, extra misses are `500,000 × 1/9 × 0.95 ≈ 52,778/s`. Add `25,000/s` normal misses to get `77,778/s`. The table's headroom formula leaves out those normal misses.

## coordination_and_contention/coordination_and_contention.md
**Clips**
- **old-holder-erases-the-new-lock** (A)
  - Heading: 6.1 The Flagship Broken → Fixed Pair: Redis `SET NX PX` Lock → Lease + Storage-Enforced Fencing Token
  - Idea: A client that lost its lease can erase the next client's lock when it runs cleanup.
  - Rests on: "Two bugs compound here: (1) the lock's expiry is disconnected from the protected write — nothing checks, at write time, whether the lock that authorized this write is still the current one; and (2) the unconditional `DELETE` in `finally` can release a lock that a *different* client now legitimately holds, an accidental second split-brain window on top of the first."
  - Steps: 1. Give A a lock and pause A. 2. Let A's lock expire. 3. Give B the same lock and send B into the work area. 4. Wake A and send its cleanup request to the lock store. 5. Remove B's lock while B keeps working. 6. Admit C into the same work area as B.
  - Numbers: The broken code gives the lock 10,000 ms. C is an added caller that shows what the deleted lock admits.
  - Nearest: lock-pause-fencing-token. That clip follows A's stale write to storage. Here A's cleanup reaches the lock store and admits a third caller while B is working.

**Page faults**
- "A single process never has this problem: its own call stack imposes an order." The same page lists "separate threads" as contenders and gives an "in-process mutex" as a fix. Threads in one process can race.
- "In exchange, it closes the window completely: even a caller that is paused for minutes and resumes with full confidence that it still holds the lock cannot corrupt the account, because the account itself — not the lock, not the caller — is the thing that says no." If the account last accepted token 1, it still accepts token 1 after the lease service grants token 2, until the account sees token 2. The SQL checks `1 <= 1`.
- "a paused checkout tab resuming after expiry must not silently commit" The sale `UPDATE` never checks `held_until`. At 8 minutes and 4 seconds, it can still sell the seat if the sweep has yet to clear the hold.
- "the seat inventory never sees more than a few thousand concurrent contenders instead of half a million." A token bucket bounds admission rate and burst size. Admitted shoppers can accumulate while earlier shoppers stay inside. The page shows no separate cap that tracks departures.

## cost_aware_architecture/cost_aware_architecture.md
**Clips**
- **each-thumbnail-pays-for-empty-space** (A)
  - Heading: 6.5 Storage tiers: three ways to lose money on a cheaper tier
  - Idea: Moving tiny files to a cheaper tier raises the bill because each file rents a slot much larger than its contents.
  - Rests on: "A 10 KB object is billed as 128 KB, so its colder copy costs more than the hot one."
  - Steps: 1. Slide thumbnail cards into snug slots in Standard. 2. Move the same cards into separate cold-tier slots with visible empty space around each card. 3. Draw rent coins for the whole cold slot and stack them beside the old rent. 4. Pull the cards out and pack them into larger objects before the move. 5. Slide the packs into cold storage and collect rent on far less empty space.
  - Numbers: The page gives 10 KB per thumbnail and a 128 KB billing floor. Its 2 billion thumbnails occupy 20 TB but are billed for 256 TB after the move. Monthly storage goes from `$460` to `$1,024`, before the move fee.
  - Nearest: small-upload-chunks-join-into-storage-parts. That clip joins chunks to make upload parts. Here the separate cold slots charge rent for empty space, and packing removes that charge.

**Page faults**
- "At 40,000 QPS that is an 18% hit rate." The 18% comes from pricing a fraction of a replica. The page's own model drops a whole `$813` replica when database load falls to `3 × 11,200 = 33,600 QPS`. A `$510` cache first saves money at `(40,000 − 33,600) / 40,000 = 16%`.

## data_platform_architecture/data_platform_architecture.md
**Clips**
- **one-event-crosses-the-day-cut-twice** (A)
  - Heading: 10. Common Pitfalls
  - Idea: A late event can enter both halves of a merged report when the batch and speed paths put it on opposite sides of midnight.
  - Rests on: "The batch path counts by event date in UTC, the speed path by processing time in local time; at the merge boundary numbers jump every night."
  - Steps: 1. Stamp an order just before midnight and hold it in transit. 2. Deliver it just after midnight and split it into the two paths. 3. Send the speed copy into today's tray. 4. Send the batch copy back into yesterday's tray. 5. Join yesterday's batch tray to today's speed tray and show the same order in both.
  - Numbers: The page gives the nightly boundary. Use 23:59 for the order and 00:01 for arrival. Use UTC on both clocks to isolate the two-minute delay.
  - Nearest: trend-takes-the-short-path. Both clips split input into fast and slow paths. Here the same event lands on both sides of the cut and enters a merged report twice.
- **deleted-row-never-makes-the-poll** (A)
  - Heading: 4.6 Ingestion Patterns
  - Idea: A poll carries rows that still exist, so a hard delete leaves the old copy in the report unless the delete itself travels downstream.
  - Rests on: "Deleted listings remain in reports because the incremental loads use `updated_at`."
  - Steps: 1. Send a listing from the source table to the report on a poll. 2. Remove the original listing from the source table. 3. Let the next poll carry other changed rows past the empty slot. 4. Show the old listing still in the report. 5. Send the delete record from the source log to the report and remove the old listing.
  - Numbers: Use one listing and two polls to show the page's hard-delete example.
  - Nearest: deleted-row-comes-back. That clip starts with a delete the copy received, then a late write revives the row. Here the copy never hears about the delete.

**Page faults**
- "Re-running the job any number of times produces the same three partitions." Dynamic overwrite replaces only partitions present in the query output. If every order for one date is marked deleted, `AND NOT is_deleted` emits no output for that date and the old revenue partition can remain.
- "Freshness: Silver about 15 to 20 minutes behind the source, Gold about 1 hour, fraud features about 10 seconds." The same design specifies "15-minute Silver merges, nightly marts". A Gold mart built nightly can wait nearly 24 hours for the next build. The page shows no hourly Gold path.

## database_design/database_design.md
**Clips**
- **replica-timeout-opens-the-ack-gate** (A)
  - Heading: Primary-Replica (Master-Slave)
  - Idea: A stalled replica holds up the client's reply until the timeout lets the primary acknowledge writes while their copies are still in transit.
  - Rests on: "After a timeout (`rpl_semi_sync_source_timeout`, 10 seconds by default) it falls back to asynchronous."
  - Steps: 1 A write travels from the client to the primary. 2 A copy reaches the replica's log, and its receipt opens the gate for the client's reply. 3 The next copy stalls on the link, and the reply waits at the gate. 4 The timeout opens the gate, and the reply reaches the client. 5 The next reply also leaves while its copy is still on the link.
  - Numbers: The page gives a default timeout of 10 seconds and requires confirmation from at least one replica.
  - Nearest: `async-failover-loses-commits`. This clip shows the same primary switching from waiting for a replica to replying ahead of it.

**Page faults**
- "you always get consistent, correct data" conflicts with "Dirty reads possible." A dirty read can return a value that later rolls back.
- "Needs an index on the referencing column or every check is a scan" misstates which check needs that index. A child insert checks the parent's referenced key. A parent delete may have to scan the child table for references.
- "every one of those 512-entry nodes is a page that must be updated on write" overcounts the work. A typical insert changes its target leaf. A split can also change other pages.
- "a page that renders 100 rows spends 100 round trips doing what one round trip could have done" leaves out the list query. The page's formula gives `1 + 100 = 101` trips. The worked example also gives `202 / 4 = 50x`, which is `50.5x`.
- "Zero data loss, zero downtime during cutover (verified by row-count diffs)" claims more than the check proves. One missing row and one extra row give a count difference of zero. Row counts also give no measure of service availability.

## database_sharding/database_sharding.md
**Clips**
- **new-shard-makes-old-shards-swap-rows** (A)
  - Heading: The Resharding Problem
  - Idea: Adding one shard under modulo routing sends rows between old shards as well as to the new one.
  - Rests on: "A key only stays where it is if the old divisor and the new divisor happen to give the same remainder — and that coincidence is rare."
  - Steps: 1 Deal the rows with hashes `0` through `19` into four shard trays by remainder. 2 Slide in an empty fifth tray. 3 Leave hashes `0` through `3` in their trays. 4 Move hashes `4`, `9`, `14`, and `19` into the new tray. 5 Move the other 12 changed rows between the original trays.
  - Numbers: The page's 20-hash cycle gives 4 rows that stay, 4 that move to the new shard, and 12 that move between old shards. `16 / 20 = 80%` move.
  - Nearest: `new-node-fills-from-several-owners`. This clip shows most moved rows crossing between old owners.
- **data-arrives-before-its-index-entry** (A)
  - Heading: Secondary Indexes: Local vs Global
  - Idea: A global secondary index gives reads a shorter route, but a read can miss a stored row while its index entry is still on the way.
  - Rests on: "A lookup becomes two hops (index shard, then data shard) instead of N."
  - Steps: 1 Split a lookup into requests to all shards with local indexes. 2 Bring the matching row back from one shard. 3 In the global index setup, send a new row to its data shard and hold its index entry on the way to the index shard. 4 Send a lookup to the index shard and return it empty while the row sits in storage. 5 Deliver the index entry. 6 Send the next lookup through the index shard to the data shard, and bring the row back.
  - Numbers: The page gives `N` local-index requests versus 2 global-index hops. The clip uses one row and one delayed index entry to show the gap.
  - Nearest: `searchable-after-refresh`. This clip shows the separate route a lookup must take to find a row on another shard.

**Page faults**
- "The shard key is the only thing that lets the router avoid fanning out." The same page says, "A lookup becomes two hops (index shard, then data shard) instead of N."
- "any structure in how IDs are assigned (sequential signup, region-prefixed IDs, batch-imported blocks) survives the modulo and reappears as a lopsided shard." IDs `1` through `100` give 25 IDs per shard under `% 4`.
- "Raising num_splits from 100 to 1000 still leaves each shard 25%" treats an average as an exact result. For example, 260 of 1,000 sub-keys on one shard give it 26% of the writes under uniform salting.
- "With it, the router shifts and masks — no network hop, no cache miss." The mask gives the logical shard. The page's Redis map still has to resolve that shard to a physical host and can miss.
- "`41` timestamp bits cover `2^41` ms, about `69.7` years from the custom epoch" gives the bit field's full range. The shown code packs a positive ID into a signed PostgreSQL `BIGINT`. At `2^40` ms, about 34.8 years, the packed value reaches `2^63` and no longer fits as a positive `BIGINT`.

## distributed_transactions/distributed_transactions.md
**Clips**
- **pre-commit-message-lets-the-voters-finish** (A)
  - Heading: 4.2 Three-Phase Commit (3PC)
  - Idea: A pre-commit message gives participants a point from which they can finish after the coordinator crashes, provided they can still talk to one another.
  - Rests on: "This removes the indefinite-blocking failure mode of 2PC *under non-partitioned failures*."
  - Steps: 1 In two lanes, send prepare requests from the coordinators to their participants. 2 Send all the yes votes back, and show the participants holding their work. 3 In the 3PC lane, deliver pre-commit to all participants. 4 Remove both coordinators before either sends commit. 5 Let the 3PC participants exchange their state and commit after the timeout while the 2PC participants keep waiting.
  - Numbers: The page gives 2 phases versus 3 and one extra round trip. It gives no timeout value.
  - Nearest: `coordinator-dies-after-votes`. This clip shows the extra message that lets the participants finish after the crash.
- **the-fee-stays-after-the-refund** (A)
  - Heading: Common Pitfalls
  - Idea: The charge sends the booking amount and fee to different places, so a refund of the booking amount leaves the fee behind.
  - Rests on: "When a downstream \"HotelUnavailable\" failure triggered the compensation chain, customers received a \"Booking Cancelled — Refunded\" email but were quietly out $1.50 each."
  - Steps: 1 Move $451.50 out of the customer's account. 2 Split $450 into the booking balance and $1.50 into the processor's fee balance. 3 Send the hotel failure back to the saga. 4 Send the refund from the booking balance back to the customer. 5 Leave the fee with the processor as the refund notice reaches the customer.
  - Numbers: War Story 4 gives a $450 booking and a $1.50 fee. `$451.50 - $450 = $1.50` stays with the processor.
  - Nearest: `saga-undoes-backwards`. This clip shows one completed compensation returning only part of what left the customer.
- **the-credit-beats-the-bank-payment** (A)
  - Heading: Common Pitfalls / Lessons Learned
  - Idea: A repair job can credit the wallet while a valid payment is still in flight, so the wallet gets its money back and the bank gets paid.
  - Rests on: "The reconciliation job's 10-minute \"stuck\" threshold was initially too aggressive relative to the external payment network's documented (but rarely hit) 12-minute worst-case timeout — a transfer still legitimately in flight looked abandoned, so the job occasionally fired compensations for transfers that were about to succeed."
  - Steps: 1 Debit the wallet and send a payment down the bank path. 2 Hold the payment on that path past 10 minutes. 3 Let a scheduled scan reach the pending row before the bank replies, and send a credit back to the wallet. 4 Deliver the original payment to the bank. 5 Replay with the 20-minute threshold, so the payment completes before the scan can send a credit.
  - Numbers: The case study gives a 10-minute old threshold, a 12-minute network timeout, a 20-minute revised threshold, and scans every 15 minutes. The early credit requires a scan between the old threshold and the payment's success.
  - Nearest: `timeout-takes-back-the-finished-work`. This clip shows a separate repair job returning wallet funds while the original bank payment is still in flight.

**Page faults**
- "No lock, no coordination, and correct by construction." The shown PostgreSQL `UPDATE` takes a row lock. A competing update can wait for it.
- "Worst-case wait before an unpublished row is picked up: one full poll interval" omits the current batch's processing time and any queued batches. With 201 eligible rows just after a poll, the last row cannot be picked up in either of the next two polls at `LIMIT 100`.
- "the same ID is threaded through every step (`outbox` payload, `payment_ledger` row, and the external network's idempotency header)." The case study later says the saga uses a 36-character hyphenated UUID, while the processor accepts 1 to 32 alphanumeric characters. The external key needs a compatible representation.
- "there's never a window where the debit exists with zero record of it." The described debit transaction saves the debit and its outbox event. That proves the outbox record exists at commit. It does not establish that the downstream `PENDING` ledger row exists before relay delivery.
- "`RefundCard` now refunds `amount - nonRefundableFee`" needs the input amount defined. The original refund used the $450 booking amount. Subtracting $1.50 from that returns $448.50 and leaves the customer out $3. Subtracting from the $451.50 total charge returns $450.

## event_sourcing_cqrs/event_sourcing_cqrs.md
**Clips**

- **one-log-feeds-three-views** (A)
  - Heading: Three Read Models
  - Idea: Each projector takes different events from one log, so the same order appears in three views with different details.
  - Rests on: "Multiple projections can consume the same event stream, each building a different read model."
  - Steps: 1. Slide an order card into the log. 2. Send copies to the customer and finance views. 3. Slide a reservation card into the log and send it to the warehouse, where the order waits. 4. Send a payment card to the warehouse and finance. 5. Move the paid order to the picking queue while the finance copy is still in transit.
  - Numbers: Three views from the case study. Finance can lag by 30 seconds.
  - Nearest: `one-comment-one-publish` sends the same comment to viewers. Here each projector takes a different set of events, and the warehouse joins two events before picking.

**Page faults**

- "A 100M-event store rebuilds in 3–15 minutes depending on event size and handler complexity." At the stated low rate, 100,000,000 ÷ 100,000 = 1,000 seconds, or 16.7 minutes before fetch overhead. The later line that calls this "exactly this range" repeats the error.
- `speedup = N / replay_cost` divides by zero in the page's 50,000-event example. A snapshot at event 50,000 leaves zero events to replay, but loading the snapshot still takes time. With a snapshot every 500 events, the largest replay is 499 events.
- "Last applied `globalSeq`, saved so a crashed rebuild resumes instead of restarting" conflicts with the rebuild code. It clears the view, sets `checkpoint = 0`, and never loads the saved checkpoint.
- "Snapshots bound the cost of loading one aggregate; only archiving or tiering bounds the cost of replaying the global stream." If a full rebuild still reads every event, moving events to another tier leaves the replay count unchanged.

## failure_detection_and_membership/failure_detection_and_membership.md
**Clips**

- **suspect-traffic-moves-before-keys-do** (A)
  - Heading: Component Deep Dives
  - Idea: Reads detour around a suspect cache node while its keys stay in place, so a quick recovery needs no key move.
  - Rests on: "Clients treat a suspect node as temporarily unavailable: reads for its keys go to the database (or a secondary replica for hot keys), but the ring is unchanged, so the node's keys do not remap."
  - Steps: 1. Send reads to a cache node on the ring. 2. Pause the node and divert its reads to the database. 3. Leave its key range on the ring. 4. Bring the node back and send reads to it again. 5. Show a second node that stays dead. 6. Move that node's keys only after the removal timer expires.
  - Numbers: The case study gives a 2.5-second peak pause and a removal delay of more than 5 minutes after a node is declared dead.
  - Nearest: `timeout-too-short` shows false suspicions that trigger rebalancing. Here reads and key ownership take separate paths, and only one moves on suspicion.
- **witnesses-pull-the-deadline-closer** (A)
  - Heading: 4.6 SWIM and Lifeguard
  - Idea: Independent confirmations pull a suspect node's deadline closer, while a lone suspicion leaves more time for the node to reply.
  - Rests on: "Its Lifeguard extensions (Dadgar, Phillips and Currey, arXiv 2017) address SWIM's false positives under slow message processing: a node that notices missing nack responses slows its own probing (\"local health awareness\"), and the suspicion timeout starts long and shortens as independent confirmations arrive."
  - Steps: 1. Put a suspect node's deadline far down two time tracks. 2. Start the clocks together. 3. Send confirmations from separate peers to one track. 4. Pull its deadline closer as they arrive. 5. Let that clock reach its deadline while the other track still has time for a reply.
  - Numbers: The 1,000-node example gives a base timeout of 12 seconds and an upper limit of 72 seconds. The page gives no intermediate times.
  - Nearest: `swim-asks-other-nodes` uses peers to probe and lets the suspect refute. Here reports after suspicion move a deadline that is already running.

**Page faults**

- "A phi of 1 means about a 10% chance that declaring death now is a mistake, phi 2 about 1%, phi 8 about 0.000001%." Those numbers are the tail probabilities of heartbeat gaps in the fitted model. The formula has no term for the probability that the node is alive given the silence.
- `# 3 s of silence from ONE vantage point` omits the sleeps in the watchdog. Three full 1-second ping timeouts plus two 1-second sleeps take 5 seconds from the start of the first failed ping.
- "Membership packets: from about 2.9 million per second to about 6,000 per second." At the LAN gossip settings in §6.3, 1,200 nodes × 5 rounds/s × 3 peers gives 18,000 outgoing gossip packets/s before probes. The case study gives no lower gossip rate.

## fan_out_and_feeds/fan_out_and_feeds.md
**Clips**

- **one-author-pushes-to-one-reader** (A)
  - Heading: 4.2 The push or pull rule
  - Idea: One author's posts can go straight to a frequent reader's inbox while a rare reader fetches them on demand.
  - Rests on: "A Yahoo Research paper, [Feeding Frenzy](https://sns.cs.princeton.edu/assets/papers/2010-sigmod-silberstein.pdf) (SIGMOD 2010), proves that choosing the cheaper side for each edge separately also gives the lowest total cost."
  - Steps: 1. Link two readers to the same author. 2. Send each new post to both inboxes and watch copies pile up in the rare reader's inbox. 3. Reset and have both readers fetch from the author when they open the feed. 4. Show the frequent reader making more trips than there are posts. 5. Push on the frequent reader's edge and pull on the rare reader's edge.
  - Numbers: §6.1 gives 5 posts/day, 6 opens/day for active readers, and 2.4 opens/day on average. Over 5 days, the example has 25 posts and 30 versus 12 opens. An insert and a read have equal cost in this example.
  - Nearest: `celebrity-fan-out` moves a large author to pull to protect the queue. Here two readers of the same author use opposite paths because they open the feed at different rates.
- **reply-pulls-its-missing-parent** (A)
  - Heading: 6.2 Delivery time and queue isolation
  - Idea: A reply can reach a reader before the original post, so opening the reply fetches the missing post from its source.
  - Rests on: "When a reply arrives without its parent, load the parent at read time."
  - Steps: 1. Send a post toward two inboxes. 2. Deliver the first copy while the second still waits in the fan-out queue. 3. Send a reply from the first reader to the second. 4. Open the reply in the second inbox and follow its parent link to the post store. 5. Bring back the parent and place it above the reply.
  - Numbers: The page gives three participants in the example. Its 20 million deliveries at 400,000 inserts/s take 50 seconds, which gives the reply time to pass the post.
  - Nearest: `retry-overtakes-the-next-message` shows a retry changing arrival order. Here a reply arrives first and pulls in the post it refers to.
- **late-push-passes-the-purge** (A)
  - Heading: 6.4 Follow and unfollow without lost or leaked posts (BROKEN to FIX)
  - Idea: A delivery already in flight can refill a cleared inbox, but the read path checks whether the reader still follows the author.
  - Rests on: "A push that already read the follower list can arrive after the purge."
  - Steps: 1. Copy a reader's address onto a queued delivery. 2. Remove the follow edge and clear the author's entries from the inbox. 3. Let the queued delivery land in the cleared inbox. 4. Open the feed and send the entry through a check against the current follow list. 5. Keep the post off the screen and remove the stored entry on a later trim.
  - Numbers: One author, one reader, and post `1` from the race example.
  - Nearest: `follow-loses-one-post` shows a new follower missing a post. Here an old delivery reaches an inbox after the reader leaves, and the read check keeps it off the screen.
- **pull-stays-until-the-floor-passes** (A)
  - Heading: 4. A threshold that was lowered in one step
  - Idea: When an author moves from pull to push, the old timeline still supplies posts until the inbox floor moves past the switch.
  - Rests on: "Keep pulling the author until the inbox floors pass the time of the switch."
  - Steps: 1. Fetch an author's old posts from the timeline. 2. Mark the switch and route new posts into inboxes. 3. Close the pull path too soon and show an old post disappear from a page that spans the switch. 4. Restore the pull path and merge the old and new posts. 5. Trim the inbox until its floor passes the switch, then close the extra pull path.
  - Numbers: The page gives an 800-entry inbox cap. The reverse switch has no count or duration specified.
  - Nearest: `feed-ends-too-early` uses the floor to find missing older pages. Here the floor also decides when a reader can stop pulling from a switched author's timeline.

**Page faults**

- "The Python blocks are one program. Run them in order with Python 3.10 or later." The `...` excerpts omit `Feeds.publish`, `Feeds.follow`, `Feeds.unfollow`, and `Feeds.page`. The supplied checks call those methods.
- "Ask from `newest - overlap`, where the overlap is longer than the p99 delivery time, and let the client drop repeats." `newest` is a post ID, while the stated overlap is a duration. The subtraction needs a way to map a time cutoff to an ID. A p99 gap also leaves some later deliveries outside the overlap.
- `largest pushed post            50,000 x 40% = 20,000 inserts, under 0.1 s of capacity` conflicts with the rule to pull at 50,000 followers and above. In the stated workload, the largest pushed group has 900 followers per author. At the same 40% assumption, that is 360 inserts per post.

## geospatial_indexing/geospatial_indexing.md
**Clips**

- **the-tenth-driver-comes-from-outside** (A)
  - Heading: 6.7 k-nearest-neighbour via expanding-ring search
  - Idea: A search can find ten drivers and still miss a closer one just outside the cells it fetched.
  - Rests on: "If the k-th candidate is farther than that, a closer entity can sit in a cell the block did not fetch, so widen once more before returning."
  - Steps: 1 Put the rider near the east edge of the center cell. 2 Pull ten drivers from the nine cells into a line ordered by distance. 3 Grow a circle from the rider to the tenth driver and let it cross the east edge of the block. 4 Widen the search and bring in a driver from that uncovered strip. 5 Slide that driver into the line ahead of number ten and move the old tenth driver out.
  - Numbers: Ten drivers and nine cells come from §6.7. Example on a square grid with 100 m cells, with the rider 10 m from the east edge of the center cell. The block ends 110 m east of the rider. A driver 120 m east displaces the tenth driver, 150 m west.
  - Nearest: `zoom-out-until-ten` widens to fill the list. Here the list is full before widening, and a driver already in it loses their place.

- **one-child-crosses-two-parents** (A)
  - Heading: 6.4 H3 resolutions (verified, h3geo.org resolution table)
  - Idea: Two pins in one fine H3 cell can sit on opposite sides of a coarse cell boundary.
  - Rests on: "This has no effect on ring-expansion search (§6.7 never assumes strict parent/child nesting), but it does mean code that assumes "every point in a child cell is inside its parent's boundary" for anything beyond `cellToParent`/`cellToChildren` bookkeeping should verify that assumption rather than take it for granted — S2's quadtree-like cube subdivision (§6.3) has no equivalent quirk."
  - Steps: 1 Lay two neighbouring coarse cells on the map. 2 Lower a fine cell onto their shared edge so a corner sticks across. 3 Move a pin across the coarse edge while it stays inside the fine cell. 4 Send the fine cell's parent lookup to one coarse cell and the pin's direct coarse lookup to the other.
  - Numbers: Use resolutions 9 and 7 from the example in §6.4.
  - Nearest: `geohash-cuts-the-map` puts every finer cell inside its parent. Here a pin crosses the parent boundary without leaving the child.

- **the-box-continues-across-the-dateline** (A)
  - Heading: 6.6 Computing a geohash's 8 neighbors
  - Idea: A search box that crosses the dateline must fetch from both ends of the longitude index.
  - Rests on: "This is also where the antimeridian and pole special-casing (§12 Q4) has to live: "west of the westmost cell" wraps around to `+180°` rather than continuing past `-180°`, and "north of the northmost cell" has no valid neighbor at all (the pole itself has no single geohash cell above it)."
  - Steps: 1 Grow a search box around a pin beside the dateline on a globe. 2 Unroll the globe into a flat map and show the box cut at the map edge. 3 Push the cut strip past the end of the longitude index and let its pins disappear. 4 Move the strip to the other end of the index. 5 Send a lookup to each end and join the results.
  - Numbers: The page gives the cut at ±180°. An example centered at 179° with a 3° longitude span on each side splits into 176° to 180° and -180° to -178°.
  - Nearest: `driver-across-the-cell-edge` fetches an adjacent cell. Here adjacent ground sits at opposite ends of the index, and one box splits into two lookups.

- **far-apart-entries-seed-two-boxes** (A)
  - Heading: 6.10 R-tree insertion and MBR splitting
  - Idea: An overflowing R-tree leaf splits around the two entries that would waste the most space together.
  - Rests on: "If a leaf node exceeds its capacity (a typical `GiST` page fits on the order of dozens to a few hundred entries depending on entry size), it **splits**: the entries are partitioned into two new nodes chosen to minimize the total area of the two resulting MBRs — the "quadratic split" heuristic picks the two entries that would waste the most area if forced into the same rectangle as the two new seeds, then assigns every remaining entry to whichever seed's rectangle grows least."
  - Steps: 1 Drop a fifth point into a full leaf and stretch its box. 2 Draw trial boxes around pairs of points. 3 Move the pair with the largest empty box into two new leaves as seeds. 4 Slide each remaining point into the box that grows least. 5 Replace the old box in the parent with the two smaller boxes.
  - Numbers: Illustrative capacity of four. Use points `(0,0)`, `(1,1)`, `(1,0)`, `(7,7)`, and `(8,8)`. The seed pair encloses 64 square units. The final boxes enclose one square unit each.
  - Nearest: `btree-split` divides sorted entries. Here the geometry picks the seeds and the growth of each box decides where points go.

**Page faults**

- “A B-tree index answers "find every row where `id` is between 100 and 200" in `O(log n)` time because `id` is a single, totally-ordered value — every key has an unambiguous "before" and "after," so the tree can discard half the remaining keys at every comparison.” Finding the start is logarithmic. Returning `k` matching rows also takes `O(k)`.
- “Reaching for `SELECT * FROM drivers WHERE lat BETWEEN ... AND lng BETWEEN ...` without a spatial index means a full table scan on every single search, because the underlying B-tree cannot use a two-column range predicate to prune more than one dimension efficiently.” §1 already describes using two indexes and intersecting their results. Even one latitude index can skip rows outside its band.
- “Geohash and S2 cannot do this: their cell size at a given precision is identical everywhere on Earth, so a dense downtown either gets a candidate set 10-50x larger than a rural search at the same precision, or the whole index runs at downtown's fine precision everywhere, wasting cells over the ocean (§10, hot cells).” §6.2 says the east-west width of a geohash cell shrinks by `cos(latitude)`.
- “**Complexity**: encoding and decoding a point are both `O(precision)` (one bisection step per character emitted, typically 5-12 characters — effectively constant time); a lookup by prefix on a B-tree or sorted-set index is `O(log n)`, same as any other indexed range query; an insert or update is a single upsert, `O(log n)`.” §6.1 shows five bisections per character, 25 for five characters. The complexity order still holds.
- “H3 splits each cell into seven children (aperture 7) that only approximately cover the parent, and every resolution keeps 12 pentagons at the icosahedron's vertices, so parent/child cell math is less clean than S2's.” A pentagon has six immediate children. The page's six-neighbour claim also needs a pentagon exception.
- “The loop stops the first time the 9-cell block yields `>= k` post-filter results, or once `precision` bottoms out at 3 (§6.2's coarsest supported precision, ~156km cells — at that point the area genuinely has fewer than `k` entries and no amount of further widening helps, so the loop returns whatever it found rather than spinning forever).” The code sorts without a filter or a coverage check. Reaching precision 3 leaves cells outside the block where more drivers can sit.
- “The one structural difference from §6.11's quadtree traversal: an R-tree's sibling MBRs can legally overlap (§6.10), so a single query can descend into more than one child at the same level, whereas a quadtree's non-overlapping quadrants never require that — the price of fitting bounding boxes to the actual data instead of subdividing a predetermined grid.” A range that straddles a quadtree split can intersect two disjoint children. Both traversal examples allow this.
- “To do the capacity math, the row gives `~15,000-25,000` active H3 cells.” The stated basis, `10,000-15,000 km²` divided by `0.737 km²`, gives about 13,600 to 20,400 cells before restricting to the area where drivers are active. The next row uses division to estimate a mean, even though it labels the result a median.

## global_traffic_management/global_traffic_management.md
**Clips**

- **same-edge-opens-a-different-backend** (A)
  - Heading: 4.1 The three mechanisms
  - Idea: A global proxy can change the backend region for a new connection while the client still reaches the same edge address.
  - Rests on: "The two are separate decisions: anycast picks the **edge**, and the proxy picks the **region**."
  - Steps: 1 Send a client connection to a nearby edge over the shared address. 2 End that connection at the edge and open a second line to the first region. 3 Take the first backend region out of service. 4 Bring a new client connection into the same edge. 5 Open its backend line to the other region.
  - Numbers: Two connection legs, from the Global Accelerator example in §4.1.
  - Nearest: `anycast-site-fails` moves the entry point when a site withdraws its route. Here the entry point stays put and the edge changes the second leg.

- **zero-weight-region-takes-the-failover** (A)
  - Heading: 6.4 Health checks for a region
  - Idea: A region at weight zero can receive traffic when the router runs out of healthy regions with positive weight.
  - Rests on: "**Zero does not mean never.**"
  - Steps: 1 Put one region in service and roll maintenance carts into the region at weight zero. 2 Send requests past the maintenance region into the serving one. 3 Fail the serving region's checks. 4 Let the fallback path carry requests into the maintenance region. 5 Replay with the maintenance region removed from the pool and stop the requests at the gate.
  - Numbers: Weight zero comes from §6.4. Use two regions as in §10, Pitfall 8.
  - Nearest: `next-region-falls-too` overloads a region already open to traffic. Here failover brings a drained stack back into service.

- **the-body-arrives-before-the-redirect** (A)
  - Heading: 6.5 Residency routing
  - Idea: A redirect can send the next request to the right jurisdiction after the original request body has already crossed into the wrong one.
  - Rests on: "A redirect does not store it there, but the client can already have sent the body."
  - Steps: 1 Send an EU customer's phone to the US entry point while the customer travels. 2 Send a write with its body into the US gateway. 3 Return a redirect and send a fresh copy of the write from the phone to the EU. 4 Keep the first body's path visible across the border. 5 Replay with the EU hostname issued at login so the body goes straight to the EU.
  - Numbers: Two jurisdictions and the `307` redirect come from §6.5.
  - Nearest: `mail-detours-back-to-its-home-region` carries the payload through an alternate relay. Here the redirect makes the client resend, and the first payload has already crossed the boundary.

**Page faults**

- The global proxy table says “Detection only, for new connections”. §6.1 adds five seconds to publish the change. The proxy row shows 30 seconds to detect and 35 seconds to move.
- “That leaves no room for growth, so the capacity plan gets a new line: review these numbers each quarter.” The stated fill limit leaves `0.9 × (60 + 25) − 76 = 0.5` thousand requests per second of room.

## large_blobs_and_media_pipelines/large_blobs_and_media_pipelines.md
**Clips**

- **the-file-goes-around-the-worker** (A)
  - Heading: 5.3 Proxy Versus Direct: Where the Bytes Go
  - Idea: Sending file bytes through the app keeps its workers busy for the whole upload, while sending bytes straight to storage frees those workers after small API calls.
  - Rests on: "Bandwidth: every byte crosses your fleet twice (client to app, app to storage)."
  - Steps: 1 Feed several video streams through app workers and out to storage. 2 Keep the workers occupied as the slow streams advance. 3 Replay with phones sending small API calls and getting upload passes back. 4 Move the video streams onto the direct path to storage. 5 Send another small API call through an app worker while the video streams are still moving.
  - Numbers: §6.1 uses 200 MB at 4 Mbps, or 400 seconds per upload. At 10,000 concurrent uploads, the proxy carries 40 Gbps in and 40 Gbps out. Three small calls per upload over that interval average 75 requests per second.
  - Nearest: `storage-says-it-arrived` shows who confirms an upload. Here the same bytes take two different routes, and the slow route holds the app workers.

- **each-thumbnail-starts-another-job** (A)
  - Heading: 10. Common Pitfalls
  - Idea: A broad storage trigger feeds each derivative back into the same processing queue.
  - Rests on: "*Broken:* a function subscribed to every `ObjectCreated` event in a bucket writes thumbnails back into the same bucket, each thumbnail creates an event, and the function runs on its own output until concurrency or the bill stops it."
  - Steps: 1 Drop an original into storage and send its event to a worker. 2 Send the thumbnails back into storage. 3 Let their events loop into the queue and call the worker again. 4 Replay with the trigger gate on the raw path. 5 Let the thumbnails land on the derived path and watch the queue empty.
  - Numbers: Use three outputs per job from the image example in §4.8. If each output starts the same job, one job produces three more, then nine.
  - Nearest: `one-program-becomes-thousands` shows processes copying themselves. Here ordinary output files travel through storage and become fresh jobs.

- **the-row-stays-until-the-last-file-goes** (A)
  - Heading: 6.4 Metadata and Blob Consistency: the Four Disagreements
  - Idea: A hidden row holds the links a replacement worker needs to finish deleting an asset after a crash.
  - Rests on: "On delete, mark the row `DELETED` first (so readers stop seeing it), then delete blobs, then hard-delete the row last, so a crash at any step leaves a row that still points at what must be cleaned up."
  - Steps: 1 Hide an asset from the feed and keep its row linked to the original and thumbnails. 2 Send a worker down the links to delete the original and one thumbnail. 3 Stop the worker mid-job and leave the remaining thumbnails in storage. 4 Bring in a replacement worker and let it follow the retained links to clear the rest. 5 Remove the row after storage is clear.
  - Numbers: One original and three image variants from §14. In this example, two variants remain when the first worker stops.
  - Nearest: `delete-marker-hides-the-default-read` keeps older versions available by name. Here the hidden row keeps cleanup targets reachable until the worker deletes them.

**Page faults**

- “The `WHERE status = 'PENDING'` clause is what makes the at-least-once storage event safe: S3 documents that event notifications are delivered at least once, typically in seconds and sometimes a minute or longer, so the finalizer will see duplicates and must treat a zero-row update as success.” The code updates the row before it enqueues the job. If it crashes between those calls, redelivery updates zero rows and returns. The asset can stay `UPLOADED` without a job.
- “The server chooses the object key (usually from an asset ID or a content hash), and an object is never overwritten in place.” §6.7 says, “Running the step twice overwrites the same key with the same bytes.” The retry preserves the content and still overwrites the object.
- `48.8 TiB max   : 48.8 TiB / 10,000            = 5.0 GiB -> exactly the part ceiling` uses a rounded total as an exact input. The product `10,000 × 5 GiB` is `48.828125 TiB`.

## load_balancing/load_balancing.md
**Clips**
- **packet-turns-at-the-driver** (A)
  - Heading: eBPF and XDP — L4 Load Balancing Below the Network Stack
  - Idea: XDP sends a packet toward its backend from the driver before the kernel builds the packet object used by the usual stack.
  - Rests on: “Forwarding never enters userspace at all.”
  - Steps: 1. Send two matching packets into two network cards. 2. Send the first up through the kernel to a userspace balancer. 3. Send it back down and out toward its backend. 4. At the second card, send the packet through a map lookup at the driver. 5. Turn it toward the backend before it enters the stack.
  - Numbers: Two packets for the comparison. The driver hook and map lookup come from the Katran example.
  - Nearest: `the-file-goes-around-the-worker`. Here the packet takes an earlier turn within the same machine and skips the kernel stack and userspace trip.

- **green-probes-keep-sending-users** (A)
  - Heading: Passive Health Checking (Outlier Ejection)
  - Idea: A backend can keep passing probes while failing user requests, so the balancer uses those failed replies to divert traffic.
  - Rests on: “Active checks catch a process that is gone; passive checks catch a process that is present, answering probes, and useless.”
  - Steps: 1. Send probe pings and shopping requests down separate paths to the same backend. 2. Return green probe replies and red shopping replies. 3. Send another shopper to the backend while its probe light stays green. 4. Feed the red replies back to the balancer. 5. Divert the next shopper to a healthy backend while green probe replies still come back.
  - Numbers: The page gives 2 ms probe replies and 503 user replies. Use three failed replies as an example threshold.
  - Nearest: `dead-server-three-checks`. Here probes keep passing, and replies to real requests change the route.

- **one-grpc-connection-feeds-two-backends** (A)
  - Heading: Interview Discussion Points
  - Idea: An application balancer can send calls from one open HTTP/2 connection to different backends.
  - Rests on: “The ALB then parses each call and routes by package, service, and method, so per-call balancing works instead of pinning every call to one long-lived HTTP/2 connection.”
  - Steps: 1. Open one connection from the client to a transport balancer. 2. Send two call cards down the connection to the same backend. 3. Repeat through the application balancer. 4. Peel the call cards off the shared connection at the balancer. 5. Send them to different backends while the client connection stays open.
  - Numbers: One connection, two calls, and two backends in the example. HTTP/2 comes from the page.
  - Nearest: `many-clients-one-server-connection`. Here calls split from one client connection to several backends.

**Page faults**
- “It runs periodic health checks (TCP ping, HTTP probe) and removes unhealthy instances from rotation immediately.” The health check example waits for three consecutive failures.
- “Detection time also has a floor of `interval x N`, so between probes the LB has no opinion at all.” If failure starts just before a probe, checks at 0, 10, and 20 seconds can detect it at 20 seconds, plus the final probe timeout if it times out. The page also calls 30 seconds the worst case, so it cannot also be the floor.
- “Below that ratio the two algorithms are indistinguishable; above it, Round Robin systematically overloads whichever server drew the long requests.” The example needs the slow and fast requests to alternate. With the same 800 ms and 50 ms durations in slow, slow, fast, fast order, round robin gives each server 850 ms of work per four requests.
- “Time to cover the full 50,000 req/s peak from a cold 50-instance fleet:” The calculation uses the full 50,000 req/s. The first 50 instances already supply 5,000 req/s at the stated rate. The remaining 45,000 ÷ 3,120 is about 14.4 minutes before slow start.
- “Health endpoint validates DB connection + Redis + downstream payment service.” The common pitfalls section says to keep shared dependencies out of LB health checks. The sample also checks the payment breaker state without probing the payment service.
- “When downstream payment p99 > 1s, breaker opens and ALB receives 503; ALB removes the instance from rotation after 3 consecutive 503s.” The shown threshold counts failed `/health` probes. Three 503s from live requests do not satisfy that check.

## long_running_tasks_and_workflows/long_running_tasks_and_workflows.md
**Clips**
- **redelivery-arrives-before-the-row-unlocks** (A)
  - Heading: 6.5 Visibility Timeouts and Heartbeats
  - Idea: A broker can return a job while its database lease still blocks a new worker, so the job goes back into hiding before anyone can claim it.
  - Rests on: “When the job row has its own lease, make it a little shorter than the visibility timeout, or the returned message finds a job that is still leased and waits again.”
  - Steps: 1. Give worker A a queue message and start two lease clocks. 2. Stop A and let both clocks run. 3. Let the queue clock expire first and send the message to B. 4. Stop B at the still-locked row and hide the message again. 5. Replay with the row clock expiring first so B can claim the job on the first redelivery.
  - Numbers: The case study uses a 9-minute row lease and 10-minute visibility timeout. Swap them to show the failure.
  - Nearest: `lease-ends-before-the-job`. Here the first worker is already gone, and an extra lease blocks its replacement.

**Page faults**
- “One 40-minute export holds a slot that could have served 500 ten-second jobs.” `40 × 60 ÷ 10 = 240` jobs.
- “worst-case delays before jitter: 2, 4, 8, 16, 32, 64, 128, 256 s -> 510 s, about 8.5 min” Eight total attempts leave seven waits, which sum to 254 seconds. The listed 510 seconds takes eight retries and nine attempts.
- “Timeouts and replica-unavailable errors retry up to 6 times with full jitter (base 5 seconds, cap 5 minutes); schema errors and permission failures fail immediately with a readable message on the operation.” The next sentence sends the message to the DLQ after six receives. That allows the first attempt and at most five retries.
- “If you use the database as the queue (§4.4), the outbox disappears: workers claim rows with `SKIP LOCKED` and the claim `UPDATE` above is the whole protocol.” The SQL above has no claim `UPDATE`. The worker also calls `db.complete` without showing its guarded update.

## message_queues/message_queues.md
**Clips**
- **one-key-splits-when-a-partition-opens** (A)
  - Heading: Consumer Groups and Partitions
  - Idea: Adding a partition can send a key’s next event to a new line that drains before the old line does.
  - Rests on: “Adding a consumer takes seconds; adding partitions to a live keyed topic changes which partition a key hashes to and breaks per-key ordering across the boundary.”
  - Steps: 1. Send a ride’s first event into a busy partition. 2. Leave it waiting behind older traffic. 3. Open a third partition and change the routing rule. 4. Send the ride’s next event to the empty partition. 5. Deliver it before the first event leaves its queue.
  - Numbers: Two partitions grow to three in the example. With modulo routing, hash `2` goes from partition `0` to `2`.
  - Nearest: `retry-overtakes-the-next-message`. Here both sends succeed on the first try. A partition change lets the second event pass the first.

- **one-partition-feeds-two-share-readers** (A)
  - Heading: The fundamental rule:
  - Idea: A share group can hand records from one partition to separate readers and accept each record’s acknowledgment on its own.
  - Rests on: “Share groups (KIP-932, production-ready in Kafka 4.2.0) remove that cap: consumers share partitions and acknowledge each record, queue-style.”
  - Steps: 1. Put two records on one partition with two readers waiting. 2. Give both records to one reader in the classic group and leave the other reader idle. 3. Reset and give one record to each share reader. 4. Let the second reader finish and send its acknowledgment while the first still works. 5. Accept the first reader’s acknowledgment when it arrives.
  - Numbers: One partition, two readers, and two records in the example. Kafka 4.2.0 comes from the page.
  - Nearest: `more-consumers-than-partitions`. Here the extra reader takes work from the same partition and can finish its record first.

- **the-reference-rides-the-broker** (A)
  - Heading: 7. Fat Messages
  - Idea: A large body goes to object storage while a small reference travels through the broker and only consumers that need the body fetch it.
  - Rests on: “Putting a 5 MB payload in a message multiplies broker storage by the replication factor, blows past default message-size limits, and makes replay expensive.”
  - Steps: 1. Send a large parcel to the broker and copy it to three replicas. 2. Replay it to two consumers and show one set the parcel aside. 3. Replay the send with the parcel going to object storage and a reference going to the broker. 4. Copy the reference to the three replicas and send it to both consumers. 5. Let only the consumer that needs the parcel fetch it from storage.
  - Numbers: 5 MB comes from the pitfall. Three replicas come from the case study, so the full body takes 15 MB across replicas before overhead or compression. Two consumers are illustrative.
  - Nearest: `the-file-goes-around-the-worker`. Here the reference travels through replicated storage and replay, and each reader can decide whether to fetch the body.

**Page faults**
- “min(6,4) = 4 active, 2 idle. Throughput does not improve at all.” The example starts with three active consumers. Four can improve throughput if the reader that held two busy partitions was the bottleneck. A fifth or sixth reader adds no active reader.
- “True exactly-once across heterogeneous systems (queue + database) requires distributed transactions or the outbox pattern.” The outbox alone can publish twice if the relay crashes after publishing and before marking the row sent. The page’s payments example uses an offset or event ID saved with the charge.
- “A producer outage in one consumer must not block ride events from flowing.” The case study assigns the independent read paths to consumers. It later gives slow fraud consumption as the example of a fault that leaves the other readers running.
- “Dead-letter topic per consumer group” and the sample’s `pricing.dlq` conflict with the architecture caption’s claim that only payments failures go to a dead-letter topic.
- “Retention and replication are independent knobs that multiply: cutting retention from 7 days to 3 saves the same proportion as dropping RF from 3 to 1, but only one of those is safe.” Cutting retention saves `4/7`, about 57%. Cutting replication saves `2/3`, about 67%.
- “If the consumer crashes between processing and committing, on restart it re-reads from the last committed offset — replaying the unprocessed message.” The message was processed before the crash. The offset commit was the missing step.

## microservices/microservices.md
**Clips**

- **live-consumer-blocks-the-deploy** (A)
  - Heading: 4.6 Keeping Contracts Compatible Across Independent Deploys
  - Idea: An older consumer still in production can stop a provider deploy even when the newer consumer passes.
  - Rests on: "The deployment gate is `can-i-deploy`, which queries the broker for a successful verification between the version about to be deployed and every version of the integrated applications already live in that environment, exiting non-zero when there isn't one."
  - Steps: 1. Two live consumer versions send their recorded requests and expected replies to the broker. 2. Both sets travel from the broker to the candidate provider's build. 3. The candidate's replies meet the expected replies. The newer check passes, but the older check hits a missing field. 4. Both results travel back to the broker. 5. The passing result reaches the deploy gate, but the failed check stops the candidate before production.
  - Numbers: Two live versions, one candidate, and two checks in the example. The page requires a check against every live version.
  - Nearest: `rename-a-field-in-three-steps`. This shows recorded requests returning to the candidate and a live consumer's failed check stopping the deploy.

**Page faults**

- “99.99% availability target (≤52 min downtime/year)” gives a limit below its own calculation. `525,960 × 0.0001 = 52.596` minutes.
- “downtime      = 525,960 x (1 - 0.99920) = 420.6 min/year” mixes rounded and unrounded values. The displayed inputs give 420.768 minutes. The unrounded `0.9999^8` gives about 420.62 minutes.
- “sequential : 1,000 x 50 = 50,000 calls in flight against Product” counts all calls across the page loads. Each page has at most one sequential Product call in flight, so 1,000 concurrent pages have at most 1,000 such calls in flight. The batch cuts calls per page from 50 to one.
- “Synchronous chain of 8 service calls = 8 × p99 latency” conflicts with the example. `8 × 50 ms = 400 ms`. The stated chain p99 is 1,200 ms. The hop percentiles alone do not give the chain percentile.
- “And a tail is not 50 ms -- it is that hop's p99.9 or worse.” A call can exceed p99 and still fall below p99.9. `1 − 0.99^8 ≈ 7.7%` gives the chance of at least one hop exceeding its p99 under independence. It gives no latency for those calls.
- “Eureka sits between the gateway and every backend service so instances can be added, removed, or fail without the gateway ever holding a stale hostname.” The case study later says clients kept sending requests to dead instances during a 30-second deregistration delay.

## multi_region_and_data_residency/multi_region_and_data_residency.md
**Clips**

- **the-order-follows-the-operator** (A)
  - Heading: 5.3 Residency vs. Sovereignty — Two Independent Axes
  - Idea: Moving stored data into the EU changes where it sits while a legal order still reaches the same operator.
  - Rests on: "Sovereignty is the harder 20%: *who can be legally compelled to produce those bytes*, and that question is about corporate jurisdiction and government legal authority, not disk geography."
  - Steps: 1. A record travels into a foreign storage site. 2. A legal order travels from the foreign authority to the operator, which sends a retrieval request to the site. 3. The record moves into an EU storage site under the same operator. 4. A second order follows the same path to the operator. 5. The operator's retrieval request now crosses into the EU site and brings back a copy. The stored record stays there.
  - Numbers: Two storage sites, one operator, and two orders in the example. The page's grid supplies the two locations and the unchanged operator.
  - Nearest: `the-body-arrives-before-the-redirect`. This shows a separate legal order reaching the operator after storage moves, then a retrieval request reaching the record at its new site.

**Page faults**

- “Six strategies, ordered from cheapest/weakest to most expensive/strongest.” The table lists seven. Cold standby also costs less than warm standby and appears after it.
- “Nothing for regional outage; cheapest possible” conflicts with §4.1. The cross-region backup allows recovery after a regional outage, with a stated RTO of 4 to 12 hours or more.
- “Region A (2 votes worth of data)”, “Region B (2 votes worth of data)”, and “Region C (2 votes worth of data)” give six votes in total. The example specifies three votes and a majority of two, which requires one vote per region.
- “-- the ~10-20ms gap between "wait for one" and "wait for all" is the” gives a gap the shown ranges do not establish. The `60–80 ms` and `70–90 ms` ranges overlap. They allow a tie at 75 ms or a 30 ms gap between 60 and 90 ms.
- “under five minutes of downtime per year” conflicts with `99.999%`. Over 365 days, `525,600 × 0.00001 = 5.256` minutes.
- “Fresh client RTO                                    |   ~120-150 s” conflicts with the phase durations. They add to `90 + 10 + 1 = 101 s` at the low end and `90 + 30 + 5 = 125 s` at the high end. With the same 125-second maximum, TTLs of 30 and 300 seconds give 155 and 425 seconds, respectively.
- “at the cost of moving that 80ms of network transit from "background replication cost" to "every single client-visible write latency,"” counts only the outbound leg. §6.6 defines that transit as one-way. If the return trip also takes 80 ms, the network round trip alone takes 160 ms. The 20 ms standby apply time brings it to 180 ms before other work.
- “geo-partitioned costs 2-2.5x” does not contain the worked example. `$62,000 ÷ $40,000 = 1.55x`. The page describes that example as landing inside the stated range.

## observability/continuous_profiling.md
**Clips**

- **sample-now-walk-at-the-safepoint** (A)
  - Heading: 6.2 Safepoint Bias — Concrete Example
  - Idea: The sampler marks where the thread was running, then the thread walks its stack at the next safepoint and adjusts the trace back to the marked instant.
  - Rests on: "The target thread then walks its own stack at its next safepoint, where the JVM's metadata is valid, and adjusts the trace for the delay."
  - Steps: 1. A thread enters a tight loop. 2. A timer fires inside the loop and sends the program counter and stack pointer to a sample card. 3. The thread leaves the loop while the card waits. 4. At the safepoint, the thread walks its stack. 5. The walk meets the saved card, and the adjusted sample goes into the loop's stack pile.
  - Numbers: §6.2 gives 50 ms between safepoints. Use one timer tick inside that gap.
  - Nearest: `sampler-misses-the-hot-loop`. That clip shows the loop going unseen. This one shows the sample point being saved before the stack walk can happen.

**Page faults**

- `at 100Hz: 0.4% overhead (above), ~800 samples/sec fleet-wide` uses one core as the denominator. Across the stated eight cores, 4 ms / 8,000 ms is 0.05% of host capacity. At 50 Hz, 2 ms / 8,000 ms is 0.025%.
- `Width is the only dimension carrying information` conflicts with `its **vertical position** is stack depth`. Height on the graph shows call depth.
- `Jackson deserialization is flat between the two profiles` conflicts with 25% before and 26% after. That is a gain of 1 percentage point. §6.5's own rule makes it faint red.
- `The regex validator inside it` conflicts with both diagrams. `Jackson` and `regex` appear side by side as siblings.
- `Tripled Fleet-Wide CPU Cost` conflicts with `a low-double-digit percentage increase`. Tripling means a 200% increase. If the new validator accounts for the entire increase and uses 22% of the new total, the increase is 22 / 78 = 28.2%.

## observability/observability.md
**Clips**

- **each-hop-spends-the-same-checkout-budget** (A)
  - Heading: Tradeoffs
  - Idea: Each required service removes some requests from the same stream, so six services can each meet their own target while checkout misses its target.
  - Rests on: "Availability multiplies down a serial call chain, so six services that are each 'three nines' deliver noticeably less than three nines end to end."
  - Steps: 1. Send checkout dots toward six gates. 2. At each gate, send failed dots down a chute and pass the rest to the next gate. 3. Join the six chutes in one tray at the checkout exit. 4. Let the tray overflow its failure allowance. 5. Replay at 99.95% per gate and show less overflow, with the allowance still exceeded.
  - Numbers: §14 gives six required services and a 99.9% SLA. Under its multiplication model, 99.9% per service gives 99.401% end to end, and 99.95% gives 99.700%. Per 100,000 checkouts, that is about 599 or 300 failures against an allowance of 100.
  - Nearest: `rest-round-trips-add-up`. That clip follows a request as it waits at each hop. This one follows a stream that loses requests at each hop.

**Page faults**

- `40.32` budget-minutes `spent at ten times the allowed pace` would take 4.032 minutes if spent at 10 budget-minutes per minute. The worked result uses 0.10 budget-minutes per minute, which is 100 times the allowed rate of 0.001. At that rate, 40.32 / 0.10 = 403.2 minutes.
- `99.95% each) so that 6 services compounding still meets the end-to-end target` conflicts with the worked example. `0.9995^6` is about 99.700%. Six equally reliable required services need about 99.9833% each to reach 99.9% under that model.
- `Total active pages dropped from ~60 rules to 14.` The stated rule count is 6 × 2 + 1 = 13, of which 6 × 1 + 1 = 7 page. The other six create tickets.

## rate_limiting/rate_limiting.md
**Clips**

- **every-arrival-erases-the-drain-credit** (A)
  - Heading: Leaky Bucket
  - Idea: Frequent arrivals reset the drain clock before it earns one whole departure, so a full queue can stay full.
  - Rests on: "Second, note the `int()`: the code floors the leak but then sets `last_leak = now`, silently discarding the `0.5` request of credit."
  - Steps: 1. Fill the queue with 20 requests. 2. Send one more request after 0.1 s. 3. Move half a departure's credit to the drain, discard it, and turn the new request away. 4. Repeat while all 20 queued requests stay put. 5. Replay with a timed drain and show requests leave one at a time, freeing room.
  - Numbers: §4 gives 20 slots and 5 departures per second. The clip uses 0.1 s between arrivals, so each call computes `int(0.1 × 5) = 0`. A timed drain gives one departure every 0.2 s and clears the original 20 in 4 s.
  - Nearest: `queue-with-a-steady-drain`. That clip shows a queue smoothing a burst. This one shows arrivals stopping the drain itself.

- **the-counter-spreads-out-a-burst** (A)
  - Heading: Sliding Window Counter
  - Idea: The sliding log keeps a burst together until its timestamps leave the window, while the two-counter estimate spreads the burst across the old minute and loses part of it early.
  - Rests on: "The whole approximation lives in one assumption — uniform arrival inside the previous window — and everything you need to know about the algorithm's failure mode follows from that."
  - Steps: 1. Send 84 dots into the final second of the old minute. 2. Place the real dots on one track and spread a copy evenly across the old minute on a second track. 3. Slide a 60-second frame forward to 01:15 on both tracks. 4. Bring in the 36 current-window dots. 5. Send the next request to both gates and show it stop at the exact count and pass at the estimate.
  - Numbers: §4 gives 84 old requests, 36 current requests, 15 s elapsed, and a limit of 100. The exact count is 84 + 36 = 120. The estimate is 84 × 45/60 + 36 = 99.
  - Nearest: `minute-edge-lets-double-through`. That clip drops the whole old count at the boundary. This one loses part of a burst that still sits inside the trailing window.

**Page faults**

- `the output rate is` `5/s` is false for the shown code. `add_request()` is the only caller of `_leak()`. With no new arrivals, nothing drains. After 2.5 seconds, one call processes 12 requests together. With calls every 0.1 seconds, the drain can stay at zero.
- `Set it to` `1` `and the previous window never expires` conflicts with `state['prev_count'] = state['curr_count']`. The next rollover replaces that count.
- `t = 02:00   elapsed 60s` conflicts with the code. At 02:00 the new window starts, elapsed time is zero, and the count of 36 rolls into the previous window. The estimate is still 36, from `0 + 36 × 1`.
- `Advance window if needed` also rolls the stale count forward after a gap of two or more windows. If the last request was in the 00:00 window and the next is at 02:00, the 01:00 window had zero requests. The code puts the 00:00 count there.
- `using local clocks would make` `elapsed_sec` `negative under clock skew and mint free tokens` reverses the sign of the shown calculation. At 1,000 tokens/min, an elapsed time of −0.5 s subtracts about 8.33 tokens. The stated 10% increase needs more than the 500 ms skew figure.
- `Retry-After tells the client 360 ms` conflicts with the header's stated unit of seconds. A value of `360` means 360 seconds. In whole seconds, the example rounds up to `Retry-After: 1`.
- `A single rogue key cannot saturate one Redis instance (only consumes that shard's CPU, ~16% of total).` The scale example gives that key one whole shard. With six equal shards, 1/6 of cluster capacity is 100% of that shard's capacity.

## realtime_updates/realtime_updates.md
**Clips**

- **collapsed-panels-get-one-counter** (A)
  - Heading: 14. Case Study: Live-Comments Fan-Out at 1M Concurrent Viewers
  - Idea: A gateway sends each full comment to open panels and folds several comments into one counter update for collapsed panels.
  - Rests on: “Marking those connections "passive" and only pushing full comment payloads to viewers actively scrolled into the feed cuts real fan-out work dramatically at the gateway layer, the same lever that let Discord's large guilds absorb a million-plus concurrent members without every event reaching every connection at full cost.”
  - Steps: 1 Send one comment into the gateway. 2 Fan out full copies to all open panels. 3 Collapse most panels while their connections stay open. 4 Send the next comments in full to the open panels and gather their count at the gateway. 5 Send one counter update to each collapsed panel.
  - Numbers: The §5 diagram has 20 connections. With 2 panels open and 18 collapsed, full sends fall from 20 to 2 per comment, a 90% cut.
  - Nearest: `one-comment-one-publish` cuts duplicate publishes before the gateway. This clip shows the gateway sending different payloads over connections that are already open.
- **one-phone-gets-two-copies** (A)
  - Heading: 10. Common Pitfalls
  - Idea: A phone opens a cellular socket while its Wi-Fi socket still works, so one update reaches the same screen twice.
  - Rests on: “A mobile client moving from WiFi to cellular gets a new IP address mid-session; naive reconnect logic that doesn't first confirm the old connection is actually dead (rather than just switching networks) can end up opening a second connection before the first one has timed out on the server, leaving the server briefly delivering the same events down two sockets to the same user.”
  - Steps: 1 Send a comment down the Wi-Fi socket. 2 Open a cellular socket while the Wi-Fi socket stays open. 3 Split the next comment down both paths. 4 Land both copies in the same feed. 5 Close the old socket and send the next comment down one path.
  - Numbers: Pitfall 6 gives 1 phone, 2 open sockets, and 2 copies of the same update during the overlap.
  - Nearest: `new-network-keeps-the-room-seat` shows a path replacement. This clip shows both paths delivering to the same screen before the old one closes.

**Page faults**

- “its latency floor is exactly the poll interval” is wrong. With a 5-second interval, an update just before a poll waits almost 0 seconds for it. An update just after a poll waits almost 5 seconds.
- “either side periodically sends a ping and expects a pong within a bounded window” includes SSE in its examples. §4.2 says SSE is “Unidirectional (server → client only)”. A pong needs a separate client request.
- “at that point the single-topic-per-event fan-out in §6.7's math becomes tens of billions of full-payload sends/sec even with the active/passive split applied” is wrong for either stated increase alone. At 90% passive, 10,000,000 × 2,000 × 0.1 and 1,000,000 × 20,000 × 0.1 both give 2 billion sends/sec. Raising both gives 20 billion.

## resilience_patterns/backpressure_and_load_shedding.md
**Clips**

- **two-credit-piles-control-one-link** (A)
  - Heading: 6.2 HTTP/2 Flow-Control Window in Practice
  - Idea: Each HTTP/2 stream spends its own credit and shared connection credit, so an empty stream window stops one stream while an empty connection window stops all streams.
  - Rests on: “The per-stream window isolates that; the per-connection window still caps total in-flight bytes across every stream combined.”
  - Steps: 1 Send stream 7 data and take equal credit from its pile and the shared pile. 2 Send a connection update back to refill only the shared pile. 3 Leave stream 7 waiting at its empty pile while streams 9 and 11 send. 4 Let those streams empty the shared pile while each still has its own credit. 5 Hold both at the shared gate. 6 Send another connection update back and let streams 9 and 11 move again.
  - Numbers: §6.2 gives 65,535 bytes per initial window. In the clip, stream 7 spends 65,535. After the shared refill, streams 9 and 11 spend 32,768 and 32,767 bytes, which empty the shared window.
  - Nearest: `window-used-up-sender-waits` shows one window stopping a sender. This clip shows which streams stop as each of two windows runs out.
- **browse-turns-back-before-payment** (A)
  - Heading: 14. Case Study: Flash-Sale Admission Control for a Checkout API
  - Idea: As one checkout queue fills, the gateway turns back browse requests first, then cart requests, while payments can still enter.
  - Rests on: “The gateway sheds `browse` at half the threshold (95 queued) and `cart` at the threshold (190).”
  - Steps: 1 Send browse, cart, and payment requests toward the same queue. 2 Fill it to 95 and turn incoming browse requests back at the gateway. 3 Let cart and payment requests keep joining. 4 Reach 190 and turn cart requests back too. 5 Let payment requests fill the remaining slots. 6 Turn the next payment back when the executor queue is full.
  - Numbers: The case study gives 95 queued for browse, 190 for cart, and 350 slots per executor queue. The cart threshold rounds 1,600 × 0.12 = 192 to about 190. Half of 190 is 95.
  - Nearest: `newest-first-when-full` picks queued work by age. This clip shows request classes losing admission at different queue depths.

**Page faults**

- “FIFO keeps serving requests older than 3s (wasted)” uses 300 queued requests as the tipping point. At 100 req/s, 300 queued means a new arrival faces 3 seconds of waiting. From an empty queue at 200 arrivals/sec, the queue reaches 300 after 3 seconds, when the head is about 1.5 seconds old. The head reaches 3 seconds of age at about 600 queued.
- “From then on each answer comes too late:” leads directly to 2,000 arrivals/sec at the 0.75-second mark. A request that joins at 0.75 seconds waits another 0.5 seconds before it can retry. In the stated model, the retry stream starts around 1.25 seconds.
- “roughly 500 req/s × 90s ≈ 45,000 requests piled into the queue” describes the failed process as if it survived the full blip. It died at roughly 70 seconds. At the page’s net growth rate of 495 req/s, that gives about 34,650 queued requests.
- “accepted checkouts wait at most ~120ms in queue” conflicts with the payment rule. Payments can enter until the 350-slot queue fills. At 1,600 req/s, a payment near the back can wait about 219 ms.

## resilience_patterns/resilience_patterns.md
**Clips**
- **only-retries-pay-at-the-gate** (A)
  - Heading: 6.6 Retry Budgets — Bounding Retries in Aggregate
  - Idea: Failed calls share a retry budget that successful calls refill, while first attempts pass without tokens.
  - Rests on: "Retries spend tokens; successes replenish them; when the bucket empties the client stops retrying entirely and returns the first error, while first attempts continue unaffected."
  - Steps: 1. Send first attempts straight to the dependency. 2. Loop failed calls back through a retry gate. 3. Move tokens from the shared bucket into each admitted retry. 4. When the bucket empties, send retry requests back as errors while first attempts still pass. 5. Move tokens from successful first attempts into the bucket until a retry can pass again.
  - Numbers: The AWS example starts with 500 tokens. A throttling retry costs 5, so 100 such retries spend the bucket if none succeed. Five successful first attempts add 5 tokens.
  - Nearest: `tokens-fill-the-bucket`. Successes refill this bucket, and only retries pass through its gate.

**Page faults**
- "A 2-second slowdown in one downstream service, with no timeout, becomes a 2-second-per-request pile-up in every caller's thread pool — which, if the pool has 50 threads and requests arrive faster than every 40ms, exhausts the pool in under a second." At one request every 30 ms, an empty pool takes 49 × 30 ms = 1.47 s to fill.
- "**Equal jitter**" uses `base * 2^attempt` without applying the stated cap. At attempt 8 with the page's settings, the formula permits waits up to 25,600 ms. The cap is 20,000 ms.
- "With a 1-second base instead of 100ms, the same five attempts sum to ~1+2+4+8+16 = ~31 seconds" uses exponents 0 through 4. The table uses 1 through 5. With its 20 s cap, the sum is 2 + 4 + 8 + 16 + 20 = 50 s.
- "checkout's queueing delay stays in the low tens of ms" conflicts with the worked example's 50 / 400 = 125 ms of waiting.
- "the dependency is nonetheless receiving ~60% more load than the users generated" does not follow from a 30% error rate and three attempts. If each attempt fails independently at 30%, 100 first attempts produce 30 first retries and 9 second retries, or 39% extra load. The result depends on how often retries fail.
- "Synchronized Retries with No Jitter Caused a Recurring Load Spike Every 30 Seconds" conflicts with "This repeated every ~2 seconds". The 30 s interval was for scheduled refreshes.
- "Fast/moderate airlines get a 600ms timeout (comfortably above their 300-800ms p99s, with margin)." The timeout is 200 ms below the cited 800 ms p99.

## scalability/scalability.md
**Clips**
- **offline-members-get-no-packet** (A)
  - Heading: Common Pitfalls / Lessons Learned
  - Idea: A guild sends one stored message only to live sockets, so sends to offline members no longer hold up the next message.
  - Rests on: "A message to a 500k-member guild triggered 500k WebSocket writes in a tight loop, monopolizing the gateway's event loop for 4 seconds during which all other messages stalled."
  - Steps: 1. Move one message into the guild actor and send one copy to storage. 2. Send a copy toward every member, including those with no socket. 3. Let copies to offline members disappear while the next message waits. 4. Replay with the actor taking its recipients from the live socket list. 5. Deliver to the same live sockets and let the next message move sooner.
  - Numbers: The case has 500,000 members and 30,000 live sockets. It skips 470,000 sends, or 94%. At the example's 8 µs per send, 30,000 sends take 240 ms.
  - Nearest: `celebrity-fan-out`. The message still pushes to live recipients. The sends removed are those with no live destination.
- **the-cap-lines-retries-up-again** (A)
  - Heading: Implementation
  - Idea: A hard delay cap moves long random waits onto the same deadline, so clients bunch together again.
  - Rests on: "The doubling drains the herd, the random factor breaks the lockstep, and the cap stops a client from disappearing for an hour after a long outage."
  - Steps: 1. Send a group of failed clients to a retry timer. 2. Spread their random waits between 16 and 48 s on retry index 5. 3. On index 6, move every draw past 60 s back to the 60 s mark. 4. Release that pile together. 5. On index 7, move every draw to 60 s and release the whole group together.
  - Numbers: The formula gives 0.5 × 64 to 1.5 × 64, or 32 to 96 s, at index 6. The cap bunches 36 / 64 = 56.25% of draws at 60 s. At index 7, even the minimum draw is 64 s. Show waits from a shared failure time.
  - Nearest: `retry-storm-with-jitter`. A group forms again even with jitter enabled because the cap maps many draws to one wait.

**Page faults**
- "The fleet is correctly sized for 3 a.m. and 40% short at 8 p.m." At the stated peak of about 1,700 QPS, four 500-QPS servers can serve 2,000 QPS. With one of the four held spare, 1,500 QPS is about 12% short.
- "per-unit ratio = 1 MB / 2 KB = 1,048,576 / 2,048 = 512x" uses binary byte counts, then the totals use decimal conversions. At those byte counts, 19 million stacks take 38.912 GB or 19.923 TB, respectively. Across 200 nodes, that is 194.56 MB or 99.61 GB per node.
- "jitter at the first attempt spreads 1M clients over just one second" conflicts with the code. It calls `openWebSocket` before any delay. The 0.5 to 1.5 s wait follows the first failure.
- "by attempt 6 every client is spread across the 60 s cap window". The formula spreads draws across 32 to 96 s before the cap. After the cap, 56.25% land at exactly 60 s, and the rest land from 32 to under 60 s.
- "Nodes lost before the fleet cannot hold 11M at 12,941 each:" The calculation uses 100,000 connections per surviving node to get 740. At 12,941 per survivor, the fleet has no whole node to spare.

## scaling_reads_and_writes/scaling_reads_and_writes.md
**Clips**
- **cache-hits-leave-at-two-doors** (A)
  - Heading: 5.3 Where Each Read Rung Takes Load Off the Primary
  - Idea: Edge hits go back to readers first, app-cache hits leave at the next tier, and only the remaining misses split across the replicas.
  - Rests on: "Each rung multiplies the effect of the one below it."
  - Steps: 1. Send anonymous and private reads to the edge. 2. Return anonymous edge hits to their readers. 3. Send edge misses and private reads to the app cache. 4. Return app-cache hits to their readers. 5. Split the remaining reads across three replicas.
  - Numbers: The example starts at 200,000 reads/s. The edge returns 200,000 × 60% × 90% = 108,000. The app cache returns 92,000 × 96% = 88,320. The replicas split 3,680, or about 1,227 each.
  - Nearest: `edge-first-request`. This shows two successive exits and the final split, with each exit taking hits only from the traffic that reaches it.
- **every-copy-takes-every-write** (A)
  - Heading: 6.7 When Replicas Stop Helping Reads
  - Idea: Reads split across replicas, but every write goes to every replica and uses space that reads could use.
  - Rests on: "Each replica replays the full write stream."
  - Steps: 1. Split read requests across two replicas. 2. Send each write from the primary to both replicas. 3. Add a replica and send it part of the read stream and the full write stream. 4. Raise the write rate and fill more work slots on all three replicas. 5. Let reads queue at each replica for the slots still free.
  - Numbers: Use 10 work slots per replica to show the page's example. Replay uses 4 of 10, leaving 6 of 10 for reads. The replica count is illustrative.
  - Nearest: `more-nodes-more-talk`. Here the primary sends the same write stream to every copy, and replay competes with reads on each one.

**Page faults**
- "It is `per_partition_limit / share_of_hottest_key`." That is an upper bound. If two keys each carry 8% of writes and land on the same partition, that partition gets 16%. Its 1,000-write/s limit caps total throughput at 6,250 writes/s, even though the hottest-key formula gives 12,500.
- "The guard key makes every refill within 60 s of an edit come from a caught-up source, so the cache cannot pin a pre-edit row". The code deletes the cache entry before it sets the guard. A reader can pass both checks in that gap and refill from a lagging replica with a 300 s TTL. Setting the guard leaves that cached row in place.

## search_systems/search_systems.md
**Clips**

- **the-document-splits-or-the-query-splits** (A)
  - Heading: 5.3 Document-Partitioned vs Term-Partitioned Fan-Out
  - Idea: Where the index splits decides whether one document write stays together or breaks into term updates, and whether a query gets short ranked lists or long posting lists.
  - Rests on: "Document partitioning pays at query time, term partitioning pays at write time and ships huge posting lists over the network for common terms."
  - Steps: 1 Send the same new document into both layouts. 2 Slide the whole document into one document shard. 3 Split the other copy into term cards and send each card to its term shard. 4 Send the same three-word query into both layouts. 5 Send it to all six document shards and merge their short ranked lists at the coordinator. 6 Send each query word to its term shard, pull back the three long lists, and keep the IDs that appear on all three.
  - Numbers: §5.3 uses six document shards and three query terms. A write touches one document shard or one shard per distinct term, with often 50 or more terms in the example.
  - Nearest: `slowest-shard-decides`. This shows how the shard layout changes both the write path and what the coordinator does with the replies.

**Page faults**

- `Sending 4,500 candidates to the reranker instead of 200 would multiply its cost by 22x for a recall gain the per-shard top 100 has mostly already captured.` The candidate ratio is 4,500 / 200 = 22.5.
- `Default query window = last 90 days -> 3 indices x 15 = 45 shards per query` assumes the window touches only three monthly indices. April 15 through July 13 is 90 days inclusive and touches four indices, or 60 shards.
- `The filter runs before scoring, so every returned page is full and counts reflect only visible posts.` The next sentence says hydration removed 0.02% of results. The code takes 20 before hydration and has no refill step. The results table also reports 0.1% short pages with more results available.
- `The version check then always has something to compare to.` The preceding sentence says the rebuild purges soft-deleted documents. A stale update that reaches the rebuilt index after that purge has no stored version to check.

## security_and_auth/security_and_auth.md
**Clips**

- **the-small-key-goes-back-to-kms** (A)
  - Heading: 6.5 Encryption at Rest — Envelope Encryption with KMS
  - Idea: A stored object can stay in place while KMS wraps its data key with new master key material.
  - Rests on: "To wrap old DEKs with the new material, call `ReEncrypt` on them: small keys, not the data."
  - Steps: 1 Seal a large object with its small data key. 2 Send the key to KMS and store the wrapped key beside the object. 3 Rotate the master key material inside KMS. 4 Send the old wrapped key back to KMS while the object stays on its shelf. 5 Return the key under its new wrap and put it beside the same object.
  - Numbers: §6.5 uses one data key per object. The clip uses one object and one rotation. The page gives no byte sizes.
  - Nearest: `two-keys-until-the-mail-is-through`. This shows a stored key making a round trip for a new wrap while the large object stays in place.

**Page faults**

- `The private key never leaves the authenticator and is never transmitted; the server stores only a public key and a credential ID.` The synced-passkey section says the private key is backed up and synced to the user's other devices. The first claim needs to distinguish device-bound credentials from synced ones.
- `A signed JWT with exp: t+15m is valid for 15 minutes no matter what happens server-side` overstates the rule. §6.1 requires a valid signature under a key the verifier trusts. If the verifier removes that key from its trusted set, the token can fail before expiry.
- `Cross-tenant data leak via application bug: caught in staging by RLS rejecting a query missing tenant_id` misstates the stated control. A row policy can filter a `SELECT` to the allowed tenant even when the query omits `tenant_id`. The missing clause alone does not cause a query error.

## stream_processing/stream_processing.md
**Clips**

- **the-checkpoint-takes-the-queue-with-it** (A)
  - Heading: 6.2 Checkpointing — How Fault Tolerance and Exactly-Once State Are Achieved
  - Idea: An aligned checkpoint makes fast inputs wait for a slow barrier, while an unaligned checkpoint saves the records still in flight with the operator state.
  - Rests on: "**Unaligned checkpoints** snapshot immediately on the first barrier seen, and additionally snapshot any in-flight records still buffered ahead of the barrier on the other channels — trading a slightly larger snapshot for a checkpoint that completes in bounded time even when the pipeline is backpressured."
  - Steps: 1 Send three checkpoint barriers down three lanes and put a queue of records ahead of C's barrier. 2 On the aligned side, stop records behind the barriers on A and B. 3 Let C's queued records pass, then save the state when C's barrier arrives and release A and B. 4 Replay the same traffic on the unaligned side. 5 Start saving state at the first barrier and copy the queued pre-barrier records into the checkpoint. 6 After a simulated crash, restore the state and feed the saved records back into the operator.
  - Numbers: Checkpoint 42 in §6.2 uses A and B at 100 ms and C at 850 ms. The aligned operator waits 750 ms after the first barrier. The unaligned snapshot starts at 100 ms.
  - Nearest: `marker-saves-every-state`. This shows what happens to the input queues when barriers reach one operator at different times.

- **fast-replay-crushes-the-time-buckets** (A)
  - Heading: 10. Common Pitfalls
  - Idea: A fast replay packs old events into a few processing-time windows, while event time sends each event back to its original window.
  - Rests on: "Replaying historical data through the same job to backfill or reprocess runs through months of events in minutes, so a one-minute processing-time window during the replay might capture ten thousand events spanning three days of event-time."
  - Steps: 1 Place stored event cards on three days of their original timeline. 2 Run the replay belt and send all the cards past the reader within one minute. 3 Route the cards by the reader's clock into one bucket. 4 Run the same belt again and route the cards by their own timestamps. 5 Watch the cards spread back into their original minute buckets.
  - Numbers: §10 gives 10,000 events across three days in one minute of replay. Three full days have 4,320 possible minute buckets. Only buckets with events receive cards.
  - Nearest: `one-event-crosses-the-day-cut-twice`. This shows replay speed collapsing many historical windows into one, with each event counted once.

**Page faults**

- `the two sessions' gap windows touch  ->  the engine MERGES A and B` conflicts with the stated cutoff of a gap of at least the configured size. The gap from 09:35 to 10:05 is exactly 30 minutes. The example needs a rule that merges touching windows or an event inside both gaps.
- `the watermark computed from the latest event-time seen, minus the out-of-orderness bound, is what actually decides which windows are still open and which are closed for good.` §4.2 says a window can fire again after the watermark passes its end. Allowed lateness decides when its state is discarded.
- `checkpoint 42 duration: ~750ms, dominated entirely by channel C` gives the wait from the first barrier to the last, 850 − 100 = 750 ms. The last barrier arrives at 850 ms on the example clock, before the snapshot is written.
- `checkpoint 42 duration: bounded by A's arrival time (~100ms), independent of how backpressured C is` gives the snapshot start. The checkpoint still has to capture and persist state and in-flight records.
- `parallelism can scale up to 128 task instances (each owning >= 1 key group) with zero state migration` contradicts the worked split. At parallelism 4, one task holds groups 0 through 31. At parallelism 128, those 32 groups must be assigned to 32 tasks.
- `a backfill intended to reproduce "January's daily numbers" emits a small handful of windows total instead of the roughly 44,640 one-minute buckets` compares daily output with minute buckets. January has 31 daily buckets or 44,640 minute buckets.
- `=  15 ms  (5ms each, in parallel)` adds three parallel lookups as if they ran in series. At the stated timings, the lookup stage takes 5 ms, for a total of 75 ms and a margin of 125 ms. If 15 ms is a reserve, it needs that label.
- `the offline Lambda batch path re-scores every transaction` conflicts with decision 1, which says the offline job `re-scores flagged transactions`. The difference matters for transactions the real-time path allows when the feature store times out.

## sync_and_conflict_resolution/sync_and_conflict_resolution.md
**Clips**

- **early-ack-hides-the-edit** (A)
  - Heading: 6.3 The Client: Replay Pending Changes on New State
  - Idea: An acknowledgment can remove a pending edit before the page with its saved result arrives, so the edit vanishes and comes back.
  - Rests on: "If it ran on the first page, a pending edit could disappear from the screen until the page with its result arrives."
  - Steps: 1. Move a new checklist answer into the pending layer so it appears on screen. 2. Send it to the server and save it. 3. Bring in the first page with the acknowledgment and pull the answer out of pending. 4. Let the answer vanish from the screen. 5. Bring in the page with the saved answer and slide it into the base layer.
  - Numbers: Page 1 carries the early acknowledgment in §6.3. Use page 3 for the saved answer, following the paging example in §6.2.
  - Nearest: `my-edits-stay-on-top`. This clip shows the gap that opens when the pending copy leaves before the confirmed copy arrives.

- **restored-feed-reuses-old-positions** (A)
  - Heading: 6.2 The Server: Push, Pull, and Bootstrap
  - Idea: A restore can rewind the server feed behind a device's bookmark, so the device skips fresh writes that reuse old positions.
  - Rests on: "Without an epoch, a device with cursor 900 misses everything that a server restored to 850 writes from 851 to 900."
  - Steps: 1. Move the device bookmark to 900. 2. Restore the server feed to 850 while the bookmark stays put. 3. Slide fresh writes into positions 851 through 900. 4. Send a pull from the bookmark and show it pass over all those writes. 5. Replay the pull with a changed epoch, reject the bookmark, and send a fresh snapshot.
  - Numbers: The page gives 850 and 900. Positions 851 through 900 span 50 writes if each position holds one write.
  - Nearest: `cursor-skips-a-late-row`. This clip shows the server reusing a whole stretch of positions the device has already passed.

- **two-passages-get-woven-together** (A)
  - Heading: 4.4 CRDT vs OT vs LWW
  - Idea: Two passages typed at the same spot can merge into the same jumbled text on both screens.
  - Rests on: "Weidner and Kleppmann describe **interleaving**: two users type a passage at the same position, and the merged text mixes the two passages."
  - Steps: 1. Open the same gap on both screens. 2. Slide a short blue passage into one gap and a short orange passage into the other. 3. Send each passage to the other screen. 4. Weave letters of both colors into the same mixed sequence on both screens. 5. Replay the merge with each passage staying together.
  - Numbers: The page gives two users and one shared position. Three letters per passage is an example for the clip.
  - Nearest: `letters-with-names`. This clip shows both screens agreeing while each user's passage breaks apart.

**Page faults**

- "The loop checks all three because it permutes the updates and includes duplicates." The shown loop permutes a fixed input with two copies each of `a` and `b`. It does not vary grouping to check associativity or compare one copy with two to check idempotence.

## system_migrations/system_migrations.md
**Clips**

- **brownout-exposes-the-hidden-client** (A)
  - Heading: 6.6 Moving the clients
  - Idea: A brief shutdown of the old interface exposes callers that still reach it outside the known routes.
  - Rests on: "Finish with a planned short outage of the old interface, sometimes called a brownout."
  - Steps: 1. Move the known API requests to the new system. 2. Send a scheduled report straight to the old database past the gateway. 3. Close the old database entrance for the test. 4. Send the report's failed request back to its job and show its login in the access log. 5. Reopen the old entrance, then move the report before the final shutdown.
  - Numbers: One report illustrates the direct database caller in §4.2. §6.6 gives no brownout duration.
  - Nearest: `old-system-loses-one-route-at-a-time`. This clip shows a caller outside the router becoming visible when its old path closes.

**Page faults**

- "lag 10 min at 2,000 writes/s = 1,200,000 queued / 10,000 per second = 120 s + 2 s = 2 min" The pause is 122 seconds, or 2 minutes and 2 seconds.
- "An error or a slow response in the new store changes a counter and nothing else." The shown `read()` calls `verdict()` before `return served`, so a slow shadow read delays the caller in this example.
- "Every row updated in those nine hours was stale." A row updated before the backfill reads it can be copied with its new value. The gap affects updates made after a row is read and before capture starts.

## time_clocks_and_ordering/time_clocks_and_ordering.md
**Clips**

- **one-future-event-closes-the-windows** (A)
  - Heading: 10. Common Pitfalls
  - Idea: One event from a phone with a bad clock can push the watermark ahead and make events arriving on time look late.
  - Rests on: "A phone with a wrong date sends events stamped years in the future or in 1970; the stream job puts them in windows that never close or closed long ago, and a watermark based on the maximum event time seen jumps forward and drops every real event as late."
  - Steps: 1. Send clicks into open minute buckets. 2. Send one future-stamped click far to the right. 3. Pull the watermark after it and close the buckets near the present. 4. Send the next valid click toward its bucket and divert it to the late-event bin. 5. Replay with a check at intake that sends the bad click to the bucket for its receipt time.
  - Numbers: §6.8 gives minute buckets. §10 gives an example acceptance range from 24 hours before receipt to 5 minutes after receipt.
  - Nearest: `watermark-closes-window`. This clip shows one bad timestamp pulling the watermark past events that arrive on time.

**Page faults**

- "Comparing two vectors tells you exactly one of three things: A before B, B before A, or **concurrent**." §6.2 has a fourth result, `equal`, when the vectors match.
- "First, `l` never runs behind the local wall clock and stays within the real clock skew of it, so HLC timestamps can be used for "read as of 10:00:00"." If all wall clocks step back 40 ms together, their skew from each other is zero. The shown `max(prev, self.wall())` can still leave `l` 40 ms ahead of the local clock.
- "A host whose clock is 300 ms fast makes its update "win" against any update issued in the following 300 ms." A second update from the same host 50 ms later also gets the 300 ms offset. Its stamp is 50 ms greater, so it wins.
- "Closes the race between cancel and pick start" The stated pick gate leaves time for a cancellation to commit after the version read and before the pick starts.
