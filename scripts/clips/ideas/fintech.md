
## bank_rails_ach_sepa_and_wires/bank_rails_ach_sepa_and_wires.md
**Clips**

- **two-wires-clear-on-the-difference** (A)
  - Heading: 4.3 Wire systems: Fedwire Funds and CHIPS
  - Idea: Two opposite payments clear together with only the difference in funding.
  - Rests on: "On CHIPS, the algorithm releases payments that offset each other, so a bank needs much less liquidity for the same flow."
  - Steps: 1. Send the same two payment slips into both lanes. 2. In the Fedwire lane, stop A's $100 slip at its $10 balance. 3. Slide $90 of credit into A, then send $100 to B and $90 back to A. 4. In the CHIPS lane, slide the two slips together and line up the opposing $90 portions. 5. Move A's $10 across and release both slips together.
  - Numbers: Illustrative payments of $100 and $90 leave $10 net. A needs $90 more to send the first payment in full.
  - Nearest: greedy-pairs-by-size-and-misses-a-zero-sum. Here two payments settle together with only the unmatched amount funded.

- **the-message-crosses-and-the-books-settle** (A)
  - Heading: 4.4 Correspondent banking and SWIFT
  - Idea: The instruction crosses the banks while each bank moves value inside its own books.
  - Rests on: "SWIFT moves messages, not money: each hop settles by debiting and crediting accounts at the banks in the chain."
  - Steps: 1. Send an instruction from Bank A to the correspondent. 2. Return a receipt while the beneficiary's account stays empty. 3. Take value from the payer's account inside Bank A. 4. Inside the correspondent, move value from A's account to B's account. 5. Send the instruction on to B. 6. Credit the beneficiary inside B.
  - Numbers: Three banks from §4.4. Use the illustrative $250,000 from §6.4 and assume no fee deduction.
  - Nearest: client-has-200-before-the-commit-fails. Here the receipt comes back early and the payment still completes through separate entries in three banks.

**Page faults**

- "The fix keeps a risk-based share of the debit unavailable until the return window closes." On January 1, 2027, exactly 60 days after November 2, 2026, §10.1 releases the entire hold. The `<=` in §6.3 still counts a debit as returnable on that same boundary day.

## build_vs_buy_and_licensing_strategy/build_vs_buy_and_licensing_strategy.md
**Clips**

- **the-sweep-balances-the-total-and-breaks-both-banks** (A)
  - Heading: A payouts platform moving from one partner bank to two
  - Idea: A sweep moves cash between banks while the users' claims stay in place, so the pooled check passes and both bank checks fail.
  - Rests on: "Bank A holds $900,000 against $1,000,000 owed to its users, and bank B holds $100,000 that belongs to bank A's users."
  - Steps: 1. Stack each bank's cash beside the claims of its users. 2. Slide $100,000 in cash from A to B while the claims stay put. 3. Combine both cash stacks and both claim stacks. 4. Show the pooled stacks line up. 5. Split the stacks by bank to expose A's hole and B's excess. 6. Slide the cash back from B to A.
  - Numbers: The case study SQL gives $1 million owed at each bank, $900,000 held at A, and $1.1 million at B. The two differences are $100,000 in opposite directions.
  - Nearest: one-bad-pod-lost-in-the-average. Here the missing cash is visible at the other bank and moving it back clears both breaks.

## card_payments_lifecycle/card_payments_lifecycle.md
**Clips**

- **the-hold-grows-and-the-gate-stays-put** (A)
  - Heading: 14. Case Study
  - Idea: Increments add to the original hold, so a long rental needs a fresh authorization before the original capture gate closes.
  - Rests on: "A rental that will outlast the deadline triggers a new estimated authorization a few days before it, and the old one is captured for the charges so far."
  - Steps: 1. Put the pickup hold on the timeline and plant its capture gate 30 days ahead. 2. Drop two increments onto that hold as the rental moves forward. 3. Let the broken lane drag its gate forward with the second increment. 4. Send a late capture toward both lanes and stop it at the real gate. 5. Replay from before the gate closes and send accrued charges through it. 6. Move the rest of the rental onto a fresh hold with its own gate.
  - Numbers: Pickup October 1, 2026, increments October 15 and 28, real deadline October 31, and broken deadline November 27. The example uses a 30-day window and a 3-day renewal margin.
  - Nearest: idle-timer-restarts-at-each-token. Here the arrivals add to a hold under a fixed deadline, and renewal splits the charges across two holds.

- **the-network-approves-while-the-issuer-is-away** (A)
  - Heading: 6.7 Stand-in processing
  - Idea: The network approves an authorization during an issuer outage, then sends the decision back for the issuer to post.
  - Rests on: "For an issuer, stand-in approvals arrive afterwards as advices that must post to the cardholder's ledger, even when the issuer's own rules would have declined."
  - Steps: 1. Send an authorization toward the issuer and stop it at the outage. 2. Divert the request to the network's stand-in processor. 3. Send the approval back to the merchant while the issuer ledger stays empty. 4. Bring the issuer back and send the advice from the network to its ledger. 5. Post the hold even though the issuer's own decision path would have rejected the request.
  - Numbers: One illustrative approval and one advice. §6.7 gives no amount or timeout.
  - Nearest: async-failover-loses-commits. Here an outside processor makes the decision, and the recovered issuer must post it even if its own rules disagree.

**Page faults**

- "A clearing record for a different amount, or with no matching authorization, is a dispute waiting to happen." §6.3 gives a valid final capture of 95.00 against a 100.00 authorization. Clearing can match that capture while a reversal releases the remaining 5.00.

## card_payments_lifecycle/interchange_and_payment_economics.md
**Clips**

- **the-cheaper-lane-drops-the-costlier-sales** (A)
  - Heading: 14. Case Study
  - Idea: The cheaper route saves the same fee on both sale types, but its extra declines cost more on the high-margin sales.
  - Rests on: "The router ranks routes on expected cost, which adds the margin lost to declines."
  - Steps: 1. Run matching streams of low-margin sales down both network lanes. 2. Divert declined sales into side bins while each lane collects its modeled fee. 3. Add the lost margin from each side bin to that lane's fee pile. 4. Route low-margin sales to the lane with the smaller pile. 5. Repeat with high-margin sales and watch the extra declines tip the cost to the other lane. 6. Send new sales of each type down their chosen lanes.
  - Numbers: §6.3 gives fees of 23 and 14.8 cents per attempt and approval rates of 97.5% and 95%. Per 200 attempts, the cheaper lane saves $16.40 in fees and drops 5 extra sales. Those cost $5 at the $1 margin or $60 at the $12 margin.
  - Nearest: cheapest-road-that-joins-two-parts. Here a route drops some of what enters it, and the value of what drops changes which route costs less.

## case_studies/cross_cutting/business_days_cutoffs_and_value_dates.md
**Clips**

- **one-payment-waits-for-two-calendars** (A)
  - Heading: 3. Core Principles
  - Idea: A cross-currency payment waits at two gates until both calendars are open on the same day.
  - Rests on: "A cross-currency movement needs a day that is open on every calendar it touches."
  - Steps: 1. Slide a payment up to the Fedwire and T2 gates on Friday. 2. Open the Fedwire gate and leave the payment waiting at the closed T2 gate. 3. Close both gates for the weekend. 4. Open only Fedwire again on Monday. 5. Open both gates on Tuesday and move the payment through.
  - Numbers: April 3 through 7, 2026, from §4.2. T2 closes on Good Friday and Easter Monday. Both calendars close for the weekend, and both open Tuesday.
  - Nearest: two-hydrogens-wait-for-one-oxygen. Here an earlier opening cannot be saved for later. Both gates must be open together.

- **tuesdays-wire-leaves-on-monday-night** (A)
  - Heading: Fedwire Funds business day for Tuesday 2026-10-13
  - Idea: A wire can leave on a holiday evening when the next business day opens before midnight.
  - Rests on: "A funds-transfer business day starts at 9:00 p.m. ET on the preceding calendar day, even when that day is a holiday, and ends at 7:00 p.m. ET."
  - Steps: 1. Move Monday's clock forward with the Fedwire gate shut. 2. Send an illustrative early wire into the queue. 3. At 21:00, slide Tuesday's processing window across the gate and release the waiting wire. 4. Send the page's 21:30 wire straight through. 5. Drop both wires in Tuesday's settlement tray while the wall clock still shows Monday.
  - Numbers: October 12 and 13, 2026, and 21:00 and 21:30 ET come from the page. The earlier queued wire is illustrative.
  - Nearest: orders-wait-until-the-box-is-full. Here a clock opens the next business day's queue while the local date is still a holiday.

## case_studies/cross_cutting/money_movement_invariants.md
**Clips**

- **each-currency-needs-its-own-pair** (A)
  - Heading: 10.1 A sum check that ignores currency
  - Idea: A mixed-currency entry passes a single sum check, then fails when the postings land in separate currency trays.
  - Rests on: "The fix sums per currency and requires an FX clearing account in each currency."
  - Steps: 1. Slide the USD debit and EUR credit onto opposite sides of one scale. 2. Let the scale level. 3. Split it into a USD scale and a EUR scale, each tipped by its lone posting. 4. Replace the bad entry with the two FX legs. 5. Slide each clearing posting opposite its wallet posting and level both scales.
  - Numbers: §10.1 gives +100,000 USD and −100,000 EUR minor units for the bad entry. The fixed pairs are +100,000 and −100,000 USD, and +92,150 and −92,150 EUR.
  - Nearest: `two-wires-clear-on-the-difference` lets two payments offset. Here two equal numbers fail to offset once the currencies separate.

- **cash-matches-before-the-owner-is-known** (A)
  - Heading: 4.3 Strategies for the hard cases
  - Idea: An unknown bank credit gets a ledger match in suspense before anyone knows which customer owns it.
  - Rests on: "Both transfers keep the same external evidence, and only the first matches the bank line."
  - Steps: 1. Slide a bank line into reconciliation and leave it beside an empty match slot. 2. Post the credit to suspense and snap the first transfer into the slot. 3. Leave the balance in suspense as the aging marker moves. 4. Bring in the customer account and move the balance there through a second transfer. 5. Attach a copy of the rail reference to the second transfer and leave the bank line joined to the first.
  - Numbers: §6.4 supplies one unmatched credit of 4,200 USD cents. Both transfers carry its rail reference. The bank line gets one match.
  - Nearest: `bad-message-steps-aside` moves a problem aside. Here cash gets a ledger match while its owner is unknown, then moves to the customer without taking that match with it.

**Page faults**

- "Available balance is the ledger balance minus holds and pending debits." The floor formula in §4.1 subtracts only holds. As written, a pending debit outside holds reduces available balance under §3 and leaves it unchanged under §4.1.

## case_studies/design_a_broker_order_management_system.md
**Clips**

- **unknown-child-keeps-its-slice** (A)
  - Heading: The child order chain
  - Idea: A child order keeps its share of the parent while the broker waits to learn whether the venue received it.
  - Rests on: "If a child is in Unknown state, its quantity counts as open."
  - Steps: 1. Split the parent into three share blocks and send them to three venues. 2. Cut one session after its child leaves and before the acknowledgment returns. 3. Show a replacement for that block stop at the send gate while the other venues return fills. 4. Reconnect and send a status request down the restored session. 5. In a case where the venue confirms the child never arrived, return its block to the parent and send it to another venue.
  - Numbers: §4.1 gives a 1,000-share parent with three children. Their sizes are unspecified. §4.3 gives 2,000 shares as the risk if the full parent quantity is sent twice.
  - Nearest: `cancel-crosses-a-fill` shows a cancel race. Here an unacknowledged child blocks reuse of its slice while the other slices can fill.

- **the-last-cents-follow-the-remainders** (A)
  - Heading: FIX: allocate the street amount by largest remainder
  - Idea: Whole cents go to each account first, then the accounts with the largest fractional remainders take the cents left in the pot.
  - Rests on: "Each line gets the floor of its exact share."
  - Steps: 1. Bring one street share and a tray of cents into the allocation. 2. Split the share among three customers and firm inventory. 3. Slide the whole-cent portions into the four accounts and keep the fractional slips visible. 4. Line up the slips by size. 5. Move the last two cents from the tray to the two accounts with the largest slips.
  - Numbers: §4.4 starts with 18,725 cents and share portions of 0.5, 0.25, 0.125, and 0.125. The floors total 9,362 + 4,681 + 2,340 + 2,340 = 18,723 cents. The last two accounts each get a cent for their 0.625-cent remainders.
  - Nearest: `rounding-debt-moves-to-the-next-weight` carries a rounding error forward. Here the lines finish together and compete for two cents left in one pot.

- **the-missing-copy-decides-whether-to-wait** (A)
  - Heading: 4.5 Fill reconciliation: OMS, drop copy and clearing file
  - Idea: A missing drop copy can wait, while a drop copy with no OMS fill raises an alert at once.
  - Rests on: "A drop copy with no OMS fill is a **hard break** and pages the on-call engineer at once, because the customer's position is wrong and the customer may trade on it."
  - Steps: 1. Send two fills down the OMS and drop-copy paths. 2. Park the first fill's drop copy in transit and put its OMS report in the match tray. 3. Drop the second fill's OMS report and deliver its drop copy. 4. Send an alert from the second tray while the first tray waits. 5. Let the first drop copy arrive and join its OMS report before the timer ends.
  - Numbers: §4.5 gives a 60-second wait for a missing drop copy and an immediate page for a missing OMS fill. The two fills are illustrative.
  - Nearest: `missed-messages-after-reconnect` shows a missing message. Here the same empty match slot causes a wait or a page depending on which path delivered its copy.

**Page faults**

- "The customer now holds 20 shares that no venue sold them, and the cash debit is 20 shares too large." The venue sold 60 shares and the OMS booked 120. The excess position and debit are for 60 shares. The booked fill exceeds the order size by 20 shares.
- "For a US retail broker there are two kinds of destination:" The table lists three: wholesaler, exchange, and ATS.
- "The customer sees a delay of up to 31 seconds on a queued order." Even with an even split, 600,000 ÷ (32 × 600) = 31.25 seconds. Uneven partition queues can take longer.

## case_studies/design_a_card_issuing_platform.md
**Clips**

- **the-decline-arrives-before-the-hold** (A)
  - Heading: 4.1 The authorization decision and its deadline
  - Idea: The network declines a sale at the deadline, then a late issuer decision freezes money for that same sale.
  - Rests on: "No clearing will ever arrive to close the hold, so it lives until it expires."
  - Steps: 1. Send the authorization through the network to the issuer and on to the program gateway. 2. Leave the request at the gateway until the network timer runs out. 3. Send the network's decline to the merchant and let the sale leave the checkout. 4. Bring the late gateway answer back and slide funds into a hold. 5. Leave the clearing slot empty until expiry returns the funds.
  - Numbers: §4.1 gives a 1,000 ms deadline, a 1,900 ms gateway response, and a $64.00 hold.
  - Nearest: `the-network-approves-while-the-issuer-is-away` shows an approval returning for the issuer to post. Here a decline reaches the merchant first and the issuer creates a hold that clearing cannot close.

- **the-tip-frees-part-of-the-hotel-hold** (A)
  - Heading: BROKEN: clearing releases the cleared amount
  - Idea: Using the clearing amount to release a smaller hold exposes money still reserved for another purchase.
  - Rests on: "The 9.00 tip came off the hold total a second time, and the cardholder can now spend 9.00 that is already promised to the hotel."
  - Steps: 1. Put restaurant and hotel holds over two parts of the balance. 2. Send the tipped restaurant bill to the ledger and remove $54.00 from the posted balance. 3. Close the restaurant hold and move $54.00 out of the account's held total. 4. Show $9.00 of the still-open hotel hold spill into spendable funds. 5. Replay with a $45.00 release and leave the whole hotel hold covered.
  - Numbers: §4.2 starts with $200.00 and holds of $45.00 and $54.00. Clearing leaves $146.00 posted. The broken path shows $146.00 minus $45.00 = $101.00 available. The correct path leaves $146.00 minus $54.00 = $92.00.
  - Nearest: `hold-money-until-the-bill` shows a bill using reserved funds. Here one bill removes too much from the held total and exposes funds reserved for a different bill.

- **the-equal-amount-closes-the-wrong-hold** (A)
  - Heading: BROKEN: match by card and amount
  - Idea: A restaurant bill with a tip matches the amount of an unrelated hold, so the matcher releases the wrong purchase.
  - Rests on: "Matching on it closes the wrong hold, which frees money the other merchant will still clear, and keeps a hold the cardholder already paid."
  - Steps: 1. Send two merchants' holds into separate slots on one card. 2. Add the tip to the restaurant bill and send it to clearing. 3. Join it to the equal-sized shop hold and release the shop funds. 4. Leave the restaurant hold open beside its posted bill. 5. Replay with the network reference and send the bill to the restaurant hold.
  - Numbers: §4.5 gives restaurant hold A1 at $45.00, shop hold A2 at $54.00, and restaurant clearing at $54.00 after a $9.00 tip. The fixed example gives them distinct references `NT-1` and `NT-2`.
  - Nearest: `same-key-same-partition` routes on a matching key. Here a mutable amount sends the bill to the wrong hold, while the network reference preserves the link.

- **the-hotel-bill-outlives-the-hold** (A)
  - Heading: 9. Common Pitfalls & War Stories
  - Idea: Early expiry releases hotel money for another purchase, then the hotel bill arrives and pushes the balance below zero.
  - Rests on: "Each hotel clearing became a force post, and 11% of them pushed the balance negative because the cardholder had spent the freed money."
  - Steps: 1. Move part of the balance under a hotel hold. 2. Reach day 7 and lift the hold while the stay continues. 3. Send the freed funds to another purchase. 4. Bring the hotel clearing in after checkout and pass it through the force-post path. 5. Move the uncovered part of the bill into the receivable account.
  - Numbers: §9 gives the broken 7-day expiry, the 30-day lodging authorization window, and the 11% negative-balance rate in the example. The hotel bill amount is unspecified.
  - Nearest: `the-hold-grows-and-the-gate-stays-put` shows a merchant facing a capture deadline. Here the issuer releases the reserve early and later posts the bill after the funds are spent.

**Page faults**

- "On the issuer side, a dispute starts with the cardholder and ends with a network chargeback to the merchant's acquirer." The example raises the chargeback on day 2, takes merchant evidence on day 30, and closes the investigation by day 45.
- "The workflow keeps both clocks as timers, counts Reg E deadlines in business days on the cardholder's calendar, and posts each money step through the ledger entries in §4.6." The same section gives the provisional credit deadline in business days and the longer investigation limits in days. Only the specified business-day deadlines use that count.

## case_studies/design_a_payment_orchestration_layer.md
**Clips**

- **one-challenge-feeds-two-psps** (A)
  - Heading: 4.5 3DS when the challenge and the authorization are separate
  - Idea: The same authentication result travels with a cascade, but only a PSP that can read it gets the next attempt.
  - Rests on: "The orchestrator can then send it to any PSP whose API accepts externally authenticated data."
  - Steps: 1. Send the shopper through the standalone 3DS server. 2. Move its result into the request to PSP A. 3. Bring a soft decline back from A. 4. Show PSP C's request slot reject the result. 5. Send the result with the next attempt to PSP B, with no return trip to the shopper.
  - Numbers: One challenge and two attempts in the clip. PSP B accepts external 3DS and PSP C does not in §4.8.
  - Nearest: `retry-picks-up-a-fresh-token` gets a fresh credential. Here the original result travels between processors and rules one out.
- **captures-go-back-to-the-old-psp** (A)
  - Heading: 4.7 After the authorization: sticky lifecycle and the reconciliation hand-off
  - Idea: Failover moves new authorizations to PSP B while captures still follow their original approvals back to PSP A.
  - Rests on: "Capture, void and refund go to the PSP that holds the approved attempt."
  - Steps: 1. Send an authorization to A and pin its approval there. 2. Switch the new authorization lane to B. 3. Send a capture down that lane and show it come back rejected. 4. Follow the pinned approval to A with the capture. 5. Keep new authorizations moving to B.
  - Numbers: The war story gives a two-day failover, 18,000 failed captures, and 1,100 authorizations past the 10-day window.
  - Nearest: `old-connection-stays-on-the-dead-region` shows a connection stuck on its old route. Here a fresh request must return to the processor that holds the approval.

**Page faults**

- "The vault is the only component in full PCI DSS scope." §4.2 says, "The vault and the forwarding service that builds PSP requests store, process and transmit account data, so they are in full PCI DSS scope under v4.0.1, the only active version (PCI SSC, announced 2024-06-11)."

## case_studies/design_a_payment_reconciliation_platform.md
**Clips**

- **the-payout-joins-the-card-lines-to-cash** (A)
  - Heading: 4.2 Three layers, three kinds of match
  - Idea: The payout links several individually matched card events to one bank credit, and a missing fee line blocks the cash match.
  - Rests on: "If the payout layer fails, every cash-layer result for that payout is suspect, so the matcher runs the payout layer first and blocks the cash match until it passes."
  - Steps: 1. Slide each ledger event beside its matching PSP line. 2. Send the PSP lines into one payout tray. 3. Hold the matching bank credit at the gate while the fee line is missing. 4. Slide in the fee line and balance the tray. 5. Open the gate and pair the payout with the bank credit.
  - Numbers: The §4.8 sample gives `1,000 + 2,550 - 725 - 61 = 2,764` euro cents. Without the fee line, the tray holds `2,825`.
  - Nearest: `two-wires-clear-on-the-difference` nets payments into one cash move. Here individual records pair first, and the verified net then unlocks a separate bank match.

**Page faults**

- "A match group links items in one layer, and a constraint trigger proves that each group nets to zero in one currency." Rung 2 auto-matches a pair off by one minor unit. That pair sums to `1` or `-1`. The page gives no balancing member for the group.

## case_studies/design_a_perpetual_futures_risk_engine.md
**Clips**

- **the-funding-tick-stays-in-the-log** (A)
  - Heading: 4.7 Determinism beside the sequencer
  - Idea: A tick in the event log charges the same open positions on replay, while a wall clock moves the charge ahead of the trades.
  - Rests on: "Every replica and every replay settles funding at that number."
  - Steps: 1. Feed trades 1 through 3 into the live engine and open positions. 2. Move funding cash at the boundary before event 4. 3. Replay with the wall clock past the boundary and send funding to the empty position tray before trade 1. 4. Replay with a tick fixed between events 3 and 4. 5. Watch cash follow the same paths as in the live run.
  - Numbers: The example puts events 1, 2, and 3 at 300, 200, and 100 ms before 08:00 UTC, and event 4 at 100 ms after.
  - Nearest: `replay-shows-the-past` replays stored events. Here a clock outside the log moves a cash transfer ahead of the positions it should charge.
- **a-liquidation-triggers-the-next-liquidation** (A)
  - Heading: 4.4 The liquidation engine
  - Idea: One large liquidation clears levels from a thin book and triggers more liquidations, while slicing makes part of the order wait.
  - Rests on: "A large position sent to the book at once can sweep many price levels and push the mark down, which liquidates the next account."
  - Steps: 1. Send the full position into the book. 2. Clear successive bid levels. 3. Move the mark down through other accounts' thresholds. 4. Send those accounts' liquidation orders into the same book. 5. Rewind and send only the first slice. 6. Park the remainder during the cooldown.
  - Numbers: The war story gives a 2,000 BTC-equivalent position, 60 levels, a 3% mark move, and 300 further accounts. The cited large-position rule sends 20% first, or 400 BTC-equivalent in this example, with a 30-second cooldown.
  - Nearest: `order-sweeps-the-price-levels` shows one order taking several levels. Here the sweep sends new forced sellers into the same book.
- **the-backstop-runs-out-and-the-winners-close** (A)
  - Heading: 4.6 ADL ranking
  - Idea: When the fund cannot take a bankrupt position, the engine pairs it with positions from the opposite side and closes them by rank.
  - Rests on: "When the fund cannot take a bankrupt position, the engine closes positions on the other side, which are in profit, against it."
  - Steps: 1. Send the bankrupt position to the book and leave an unfilled piece. 2. Move that piece to the fund and show it turned away. 3. Bring opposing positions into rank order. 4. Pair the bankrupt piece with the first position and remove the matched size from both sides. 5. Pass any remainder to the next position.
  - Numbers: The ranking example gives account 30 `0.50 × 10 = 5.00`. Account 31 has `2.00 × 2 = 4.00` and wins its tie with account 32 by account ID.
  - Nearest: `first-in-line-trades-first` fills resting orders by queue order. Here a failed backstop forces opposing traders to close positions by risk rank.

**Page faults**

- "Drop a constituent that is too far from the median of the rest (1% here, an assumption), so one bad venue cannot move the index." The code computes `median(fresh)` with the quote under test still in the set.
- "If it trades below, shorts pay longs." The worked example has a negative premium of `-0.040%` and a positive funding rate of `0.010%`. Longs still pay shorts.
- "It never fills below the price at which the trader's equity is zero." That is the limit for selling a long. To close a short, the engine buys, so the bankruptcy price is the upper limit.
- "Both put the opposing positions with the largest profit and the highest leverage first." The page's Binance example puts 50% profit ahead of 200% profit. The combined rank decides.

## case_studies/design_a_subscription_billing_engine.md
**Clips**

- **late-usage-takes-two-paths** (A)
  - Heading: 4.2 Late events and the invoice clock
  - Idea: Usage that arrives after finalization goes back to its original period for reporting and forward to the next invoice for billing.
  - Rests on: "This design chooses to bill late usage on the next invoice instead of dropping it, because the customer did use the service."
  - Steps: 1. Send October usage into October's rollup. 2. Let the grace period end and seal the invoice. 3. Bring in another October event and split its reporting and billing paths. 4. Send the reporting copy back to October's rollup. 5. Send the charge to a separate October usage line on the November invoice.
  - Numbers: §4.2 gives a one-hour grace period, a 35-day acceptance limit, and the October and November example.
  - Nearest: `load-date-finds-the-late-order` finds an old event by its arrival date. Here one event takes two paths to different periods.
- **one-more-call-reprices-all-the-others** (A)
  - Heading: 4.3 Rating: aggregate first, price once, round once
  - Idea: Crossing a tier sends only the extra calls to a cheaper rate under graduated pricing and sends every call there under volume pricing.
  - Rests on: "Volume tiers price every unit at the rate of the tier the total lands in: 12M x 0.0002 = 2,400.00."
  - Steps: 1. Fill both pricing lanes with the same 10 million calls. 2. Split the graduated lane into its first and second tiers. 3. Send the next call into the third tier. 4. In the volume lane, pull the whole stack through the third tier with that call. 5. Show the graduated bill hold at cent precision while the volume bill drops.
  - Numbers: The rates are `0.0004`, `0.0003`, and `0.0002` dollars per call. One more call after 10 million gives `3,100.00` graduated and `2,000.00` volume after rounding. At 12 million the totals are `3,500.00` and `2,400.00`.
  - Nearest: `the-cheaper-lane-drops-the-costlier-sales` sends sales down different routes. Here one extra call sends all prior calls back through a different price tier.
- **february-steals-the-billing-anchor** (A)
  - Heading: 4.4 Billing anchors and period arithmetic
  - Idea: February's short calendar pulls chained renewals onto the 28th, while a fixed January anchor restores the intended date in March.
  - Rests on: "Chained, it loses the 31st for good, and every customer anchored on the 29th, 30th or 31st drifts to the 28th after February."
  - Steps: 1. Send two boundary markers from January 31. 2. Move both back to February 28 when they run out of dates. 3. Carry the chained marker from February 28 to March 28. 4. Send the fixed-anchor marker from January 31 to March 31. 5. Repeat in April and land on the 28th and 30th.
  - Numbers: §4.4 gives the 2026 dates for January through April.
  - Nearest: `old-timer-closes-too-early` shows an early close. Here a shortened month changes the starting point of every later calculation.

**Page faults**

- "Finalization assigns the next invoice number, commits the tax transaction, writes the revenue schedule and changes the status to `open` in one database transaction." §4.7 describes a remote tax call and a crash window between that call and the database commit.
- "It assigns the invoice number, commits the tax transaction and freezes every line." On update, `freeze_invoice_lines()` checks only `NEW.invoice_id`. A line's finalized source invoice is unchecked if its destination is a draft.
- "The `FOR UPDATE` on the invoice row serializes two credit notes for the same invoice, so two agents who each issue a credit at the same moment cannot both pass the check." Two `500`-cent credits against a `12,000`-cent invoice both pass in sequence.
- "1,200.00 over 365 days is 3.2876 a day." The quotient is `3.287671…`, which rounds to `3.2877` at four decimal places.
- "Each lost 1 to 3 days of service a month, and the support queue filled with "why was I charged early"." The page's chained March 28 to April 28 period has 31 days. Its anchored March 31 to April 30 period has 30. An earlier billing date does not cut every period short.

## ccp_clearing_and_settlement/ccp_clearing_and_settlement.md
**Clips**

- **three-way-loop-clears-at-the-ccp** (A)
  - Heading: 2. Intuition
  - Idea: The CCP splits each bilateral promise into two and nets a three-member loop, leaving only the delivery to the fourth member.
  - Rests on: "With a CCP, each trade becomes two trades against the CCP."
  - Steps: 1. Send share promises from A to B, B to C, C to A, and C to D. 2. Split each arrow at the CCP. 3. Slide each firm's incoming and outgoing promises into its netting tray. 4. Cancel equal amounts in each tray. 5. Move the remaining shares from C through the CCP to D.
  - Numbers: The diagram shows four promises of 100 XYZ shares each. A and B net to zero, C delivers 200 − 100 = 100, and D receives 100.
  - Nearest: `two-wires-clear-on-the-difference`. Here three firms form a loop with no opposite pair of payments, and the CCP replaces the original counterparties before netting.

- **cash-and-shares-cross-together** (A)
  - Heading: 6.5 DvP at the CSD
  - Idea: A missing delivery leg stops the funded leg too, so the buyer keeps its cash when the seller's shares are missing.
  - Rests on: "At settlement the CSD moves securities from the delivering account to the receiving account, and the cash leg moves through the settlement bank, so that neither moves without the other."
  - Steps: 1. Move the buyer's cash to the settlement bank's gate. 2. Send the seller's delivery instruction to the CSD, where the shares are missing. 3. Stop the cash at its gate and keep both account balances intact. 4. Move the missing shares into the seller's CSD account. 5. Send the shares to the buyer and the cash to the seller together.
  - Numbers: Two linked legs from the page. The 100 shares and $5,000 are from the first XYZ trade in §6.2: 100 × 5,000 cents.
  - Nearest: `one-payment-waits-for-two-calendars`. Here two assets cross in opposite directions as one exchange. Either missing asset blocks both transfers.

- **default-loss-drains-funds-in-order** (A)
  - Heading: 6.6 The default waterfall
  - Idea: A close-out loss drains the defaulter's funds and the CCP's tranche before reaching the other members' fund.
  - Rests on: "Each layer is used only when the one above is exhausted."
  - Steps: 1. Send the close-out bill into the waterfall. 2. Empty the defaulter's initial margin into the bill and pass the rest down. 3. Empty the defaulter's default fund contribution into the bill. 4. Empty the CCP's capital tranche into the bill. 5. Draw the last part from the other members' fund and stop before assessments.
  - Numbers: The example gives a $61.5 million loss. The draws are $40 million + $8 million + $5 million + $8.5 million = $61.5 million. Assessments pay zero.
  - Nearest: `the-backstop-runs-out-and-the-winners-close`. Here cash from several owners pays one loss in order. No opposite positions are closed to absorb the remainder.

**Page faults**

- "Cash and securities from a trade become usable on the settlement date, computed in business days on the right calendar." §14 gives the release trigger as "Released on the CSD's settlement confirmation". A failed delivery can reach its scheduled date without making the proceeds available.
- "A surviving member's systems must book that $8.5 million share as a loss and replenish its contribution on the CCP's timetable." The example draws $8.5 million from the whole non-defaulter fund. It gives no allocation that makes $8.5 million one member's loss.
- The §14 table says the prior calendar used "Hard-coded weekends". The broken function calls `tradeDate.plusDays(cycleDays)` and returns Saturday for a Friday T+1 trade.

## crypto_custody_and_onchain_operations/crypto_custody_and_onchain_operations.md
**Clips**

- **a-replaced-block-sends-a-reversal-to-the-ledger** (A)
  - Heading: 6.2 Confirmations, finality and reorgs
  - Idea: When a credited deposit's block leaves the chain, the indexer adds a reversal to the ledger and keeps the original credit.
  - Rests on: "On a reorg it compares the stored block hash at each height with the canonical one, and for any credited deposit whose block left the chain it writes a reversing entry."
  - Steps: 1. Move a deposit from the mempool into a block. 2. Stack later blocks above it while the credit waits. 3. Send a credit into the journal at the policy depth. 4. Replace that branch and move the deposit back to the mempool. 5. Send an equal reversal into the journal beside the original credit.
  - Numbers: The code credits at depth 6, counting the deposit block and 5 later blocks. Use +0.5 BTC and −0.5 BTC, with the deposit amount from §14.
  - Nearest: `old-primary-goes-back-to-fork`. Here the chain drops a block while a separate append-only ledger keeps its credit and receives an offsetting entry.

- **missing-change-goes-to-the-miner** (A)
  - Heading: 6.3 UTXO coin selection and fee bumping on Bitcoin
  - Idea: The wallet spends both inputs whole, and dropping the change output sends the entire surplus to the miner.
  - Rests on: "The fee is the inputs minus the outputs, so a bug that forgets the change output gives the whole difference to the miner."
  - Steps: 1. Slide both unspent outputs into the transaction. 2. Send the payment to the recipient and the change back to the wallet. 3. Send the small leftover fee to the miner. 4. Replay with the change output missing. 5. Send the same payment to the recipient and the entire surplus to the miner.
  - Numbers: The page gives 0.20 + 0.25 = 0.45 BTC in and 0.30 BTC to the recipient. With an illustrative 0.001 BTC fee, change is 0.149 BTC. Without change, the fee is 0.15 BTC.
  - Nearest: `the-last-cents-follow-the-remainders`. Here whole inputs are consumed, and a missing output sends the full residue to a different recipient.

- **child-fee-pulls-the-parent-into-the-block** (A)
  - Heading: 6.3 UTXO coin selection and fee bumping on Bitcoin
  - Idea: A child spends the pending parent's change and offers a fee that draws both transactions into the same block.
  - Rests on: "Miners include both to collect the child's fee."
  - Steps: 1. Send the parent into the mempool, where it waits. 2. Link a child to the parent's pending change output. 3. Move the child toward the block and stop it at the missing input. 4. Move the parent and child into the block in order. 5. Send the combined fees to the miner and the original payment to its recipient once.
  - Numbers: The page specifies one parent, one child, one original payment, and two fees. It gives no fee amounts.
  - Nearest: `parents-wait-for-children-in-the-queue`. Here the child depends on the parent for its input, and its fee gives the miner a reason to take both.

- **gas-goes-in-before-tokens-come-out** (A)
  - Heading: 6.6 The omnibus ledger and sweeps
  - Idea: The sweeper sends ETH to a token deposit address so that the address can pay to move its tokens into the hot wallet.
  - Rests on: "On EVM chains a token deposit (an ERC-20 transfer) leaves tokens at an address with no ETH to pay gas, so the sweeper first sends gas money to that address, then sweeps."
  - Steps: 1. Move tokens into the deposit address. 2. Stop the outbound sweep at the empty ETH balance. 3. Send ETH from the custodian to the deposit address. 4. Spend ETH on gas and move the tokens into the hot wallet. 5. Send the fee postings to the custodian's books while the customer's balance stays put.
  - Numbers: The page gives zero ETH at the deposit address before funding and two on-chain legs. It gives no amounts.
  - Nearest: `the-sweep-balances-the-total-and-breaks-both-banks`. Here one asset must travel to the source before a second asset can leave it.

**Page faults**

- "The base fee moves at most 12.5% per block, because `BASE_FEE_MAX_CHANGE_DENOMINATOR` is 8, and the block gas target is half the limit (`ELASTICITY_MULTIPLIER` = 2)." The example code applies a minimum increase of 1 wei. At a base fee of 1 wei, a full block takes it to 2 wei, an increase of 100%.

## disputes_chargebacks_and_refunds/disputes_chargebacks_and_refunds.md
**Clips**

- **one-dispute-leaves-three-money-trails** (A)
  - Heading: 6.2 Ledger modelling
  - Idea: The disputed amount leaves, returns, and leaves again, with a separate journal entry for each trip and a fee that stays charged.
  - Rests on: "Dispute financials accompany a Dispute, a Dispute Response and a pre-Arbitration acceptance."
  - Steps: 1. Move the disputed amount from the acquirer settlement account toward the issuer and reduce the merchant payable by the amount plus the fee. 2. Move the disputed amount back to the acquirer settlement account on the response and restore that part of the payable. 3. Move it out again when the acquirer accepts pre-arbitration. 4. Slide the three journal entries beside the three settlement movements and match them in order.
  - Numbers: §6.2 uses amount `A` and fee `F`. The settlement movements are −A + A − A = −A. The merchant payable changes by −(A + F) + A − A = −(A + F).
  - Nearest: `saga-undoes-backwards`. Here the same amount crosses the same boundary three times as the case proceeds, and the original fee stays charged.

**Page faults**

- "When a dispute was won and then lost at pre-arbitration, the row showed "lost, 100" and the ledger had no record that the money came back in between." In §6.2, `WON` is terminal. The path that returns funds and later loses is `RESPONDED` → `PRE_ARBITRATION` → `LOST`.

## double_entry_ledger_design/double_entry_ledger_design.md
**Clips**

- **customer-gets-dollars-before-treasury-buys-them** (A)
  - Heading: 6.6 FX clearing accounts
  - Idea: A wallet conversion gives the customer a dollar balance while the platform still holds euros, so treasury must trade later to close the open position.
  - Rests on: "Together they are the platform's open currency position: it holds 100.00 EUR in `cash:fbo:EUR` and owes the customer 108.57 USD that it has not bought yet."
  - Steps: 1. Move the customer's euro claim from the wallet to the EUR clearing account. 2. Post the USD clearing entry and move the matching dollar claim into the customer's USD wallet. 3. Keep the actual euros in bank cash while both clearing balances wait. 4. Send the euros to treasury's counterparty and receive dollars in bank cash. 5. Close both clearing balances and send the rate difference to FX loss.
  - Numbers: The page gives €100 × 1.0857 = $108.57. An illustrative treasury trade at 1.0850 brings in $108.50, leaving a $0.07 loss.
  - Nearest: `each-currency-needs-its-own-pair`. Here both currency entries already balance, but the platform still has an open position until treasury moves actual cash.

**Page faults**

- "A hold is a pending entry: the same accounts and amounts as the eventual capture, in the `pending` layer." The example holds 2,000 cents and captures 1,800 cents. The amounts differ by 200 cents.

## double_entry_ledger_design/hot_accounts_and_ledger_scaling.md
**Clips**
- **fees-wait-in-clearing** (A)
  - Heading: 6.5 Asynchronous posting behind a reservation
  - Idea: Each customer fee posts at once against clearing, then one batch moves the waiting fees to revenue.
  - Rests on: "Both entries balance when they commit."
  - Steps: 1. Send three fee requests to three customer accounts. 2. Split each fee into a customer debit and a matching clearing credit. 3. Send an answer back to each customer as its pair commits. 4. Gather the three amounts from clearing at the next batch run. 5. Post one debit to empty clearing and one matching credit to revenue.
  - Numbers: Three fees of 2, 3, and 5 units for the clip. The two batch postings are 10 units each.
  - Nearest: `the-payout-joins-the-card-lines-to-cash` matches existing records to a bank credit. This clip shows the ledger create a second balanced entry to move amounts out of a temporary account.
- **a-full-shard-refills-an-empty-one** (A)
  - Heading: A promotion budget that declined with money left
  - Idea: A burst empties one budget shard, so blocked requests walk to other shards while a rebalancer moves whole grants back to the empty shard.
  - Rests on: "A rebalancer moves budget from the richest shard to any shard under a low-water mark, with a balanced entry, in whole grants."
  - Steps: 1. Split the budget into 16 trays. 2. Route the partner burst to one tray and deal out its grants until it empties. 3. Show a request bounce from the empty tray while other trays still hold grants. 4. Send the next blocked request around the trays until one pays it. 5. Move half the gap in whole grants from a full tray to the empty one. 6. Send the next burst request through its home tray again.
  - Numbers: The case starts with 100,000.00 split into 16 shares of 6,250.00. Each share holds 1,250 grants of 5.00. The burst sends 5,000 requests to one shard, so 3,750 fail in the first version and 18,750.00 stays unused. A rebalance between a full and an empty shard moves 625 grants, or 3,125.00.
  - Nearest: `enough-in-the-pot-and-still-no` shows a refusal despite spare capacity. This clip shows the request walk across shards and the budget move back in whole grants.

**Page faults**
- "Every customer, whatever they buy, must pay at that till, so the queue length depends only on how long each payment takes at the till, not on how many shop assistants you hire." Queue length also depends on arrivals. At one payment per second, one arrival per second can clear. Two arrivals per second add one waiting customer per second.

## exchange_architecture_and_determinism/exchange_architecture_and_determinism.md
**Clips**
- **the-second-publisher-keeps-the-stream-moving** (A)
  - Heading: 5.2 Active-active replicas through a failure
  - Idea: Two live replicas race to deliver each output, so the same gate keeps forwarding messages when either replica stops.
  - Rests on: "The publisher had two sources and now has one."
  - Steps: 1. Copy each numbered input from the sequencer to both replicas. 2. Send both copies of the first output to the same gate. 3. Forward A's copy and drop B's late copy. 4. Reverse the arrival order for the next output. 5. Stop A before the third output. 6. Send B's third output through the same gate and into the next slot.
  - Numbers: Output numbers 1 to 3 are for the clip. The gate receives five copies and forwards three.
  - Nearest: `second-copy-after-a-short-wait` sends another copy after a delay. Here both publishers already send every output, and the gate keeps using the same rule after one fails.
- **the-successor-takes-the-expired-orders-place** (A)
  - Heading: 10.6 Reading a `TreeMap` entry after `Iterator.remove`
  - Idea: Removing a tree node with two children lets its successor move into the node, so a saved reference reports the wrong order as expired.
  - Rests on: "When the removed node had two children, `TreeMap` copied the successor's key and value into that node, so the log named the wrong order (the next one in key order) while the right one was removed."
  - Steps: 1. Put order 20 above orders 10 and 30. 2. Hook the expiry iterator's reference onto the node for 20. 3. Remove 20 and slide order 30's key and value into that node. 4. Remove the old node for 30. 5. Follow the saved reference and send an expiry notice for 30 while 30 stays in the book. 6. Replay with a copy of the key taken before removal and send the notice for 20.
  - Numbers: Order IDs 10, 20, and 30 are for the clip. The remaining orders are 10 and 30 in both runs.
  - Nearest: `survivors-move-down-and-ids-point-elsewhere` shows an ID pointing elsewhere after items move. Here the saved reference stays on one tree node while the successor's key moves into it, so the expiry notice names an order still in the book.

**Page faults**
- "Order 10 now expires at the first input whose timestamp is past `t + 30`, on every replica and in every replay." The code uses `<=`, so an input at exactly `t + 30` expires order 10.

## fix_protocol_and_order_entry/fix_protocol_and_order_entry.md
**Clips**
- **a-gap-fill-takes-the-heartbeats-place** (A)
  - Heading: Gap detection and recovery
  - Idea: A gap fill advances the receiver past a missing heartbeat, so queued business traffic can resume without replaying the heartbeat.
  - Rests on: "The gateway resends application messages and replaces administrative ones (a heartbeat at 42 here) with a gap fill."
  - Steps: 1. Send message 44 to the receiver and park it behind the gap. 2. Send a resend request back to the gateway. 3. Move resent report 41 into the delivery lane. 4. Send a gap fill in place of heartbeat 42 and advance the receiver to 43. 5. Deliver resent report 43 and release 44 from the queue.
  - Numbers: The diagram supplies 41 to 44 and heartbeat 42. The gap fill sets `NewSeqNo=43`.
  - Nearest: `missed-messages-after-reconnect` brings missed messages back. Here a control message takes a missing message's place and advances the receiver without delivering that message.
- **the-cancel-follows-the-old-order-id** (A)
  - Heading: Cancel that names an old version
  - Idea: A replace reaches the venue before its acknowledgment reaches the OMS, so a cancel built from the cached ID misses the live order.
  - Rests on: "The venue rejected the cancel, and the order stayed live through a news spike."
  - Steps: 1. Put order `A1` in the venue book and the OMS. 2. Send replace `A2` to the venue and park its acknowledgment on the return path. 3. Send cancel `A3` from the OMS with a link to `A1`. 4. Bounce the cancel at the venue while the order stays in the book. 5. Replay with the cancel waiting at the OMS until the acknowledgment arrives. 6. Send `A3` with a link to `A2` and remove the order.
  - Numbers: Section 6.4 supplies `A1`, `A2`, `A3`, and venue order `V77`. The replace reduces the order from 500 to 300.
  - Nearest: `cancel-crosses-a-fill` shows a cancel losing to a trade. Here the order stays live because the cancel points to the old request ID.

**Page faults**
- '`EndSeqNo=0` means "everything after `BeginSeqNo`".' Section 6.3 sets `BeginSeqNo` to the first missing number. The diagram requests from 41 and resends 41, so the range includes `BeginSeqNo`.
- "The **session layer** delivers messages in order, once, over a long-lived connection." Section 6.3 also says, "It may also gap-fill application messages it chooses not to resend, such as an order that is now stale." A skipped application message gets zero deliveries.

## fraud_and_risk_scoring/fraud_and_risk_scoring.md
**Clips**
- **one-device-joins-the-card-attempts** (A)
  - Heading: 10.1 The counter on the wrong key
  - Idea: Attempts spread across separate card counters pass the rule, but grouping those same attempts by device reveals the burst.
  - Rests on: "Each card has at most one decline, so the rule never fires."
  - Steps: 1. Send 12 distinct cards from one device. 2. Route each attempt to its own card tray. 3. Drop the nine decline marks into separate trays and let every attempt past the rule. 4. Replay the stream into one device tray. 5. Close the gate on attempt 5 when the tray holds five distinct cards and three decline marks. 6. Divert attempts 5 to 12 into the blocked lane.
  - Numbers: The code approves attempts 1, 5, and 9 before the device rule. Attempts 2, 3, and 4 supply the first three decline marks. The card rule blocks zero attempts, and the device rule blocks eight.
  - Nearest: `velocity-counter-already-counts-this-payment` tracks a payment already counted. Here distinct payments stay separate under one key and join under another, which lets the rule see the burst.
- **review-outlasts-the-authorization** (A)
  - Heading: 6.6 Review queues
  - Idea: Review cases arrive faster than analysts can clear them, so authorizations can expire while their cases still wait.
  - Rests on: "A review queue that grows past that window turns into expired authorizations and re-authorizations, which issuers may decline."
  - Steps: 1. Send payment cases and their authorization slips into review. 2. Have each analyst pull cases while a larger wave joins the back of the queue. 3. Repeat across shifts so the queue grows and the waiting slips age. 4. Move an expired slip out of a case still in line. 5. Send that case back for a fresh authorization when an analyst reaches it. 6. Show the issuer send a decline back.
  - Numbers: The page gives 12 analysts × 25 cases per hour × 8 hours = 2,400 cases per shift, or 0.6% of 400,000 payments. A 1% review band in the clip sends 4,000 cases per shift, 1,600 above capacity. The page gives 10 days for the standard authorization window.
  - Nearest: `the-hotel-bill-outlives-the-hold` shows a bill arrive after a hold ends. Here the review backlog causes the delay and sends the case back for a fresh issuer decision.

## idempotency_and_exactly_once_money_movement/idempotency_and_exactly_once_money_movement.md
**Clips**

- **one-event-gets-a-new-transfer-id** (A)
  - Heading: 6.6 The ledger's own idempotency, and TigerBeetle's transient-error rule
  - Idea: A top-up supplies the money for a failed transfer, but the ledger still rejects the old ID, so the same business event needs a new transfer ID.
  - Rests on: "TigerBeetle records a transient failure against the `id`, and later attempts with that `id` return `id_already_failed` even if the balance has since changed."
  - Steps: 1. Send a transfer card from the event row to the ledger. 2. Bounce it at the balance check and file its ID in the failure tray. 3. Move a top-up into the source balance. 4. Send the old card again and bounce it at the failure tray. 5. Send a card with a fresh ID from the same event row. 6. Move the funds through the ledger and link the successful ID back to the event row.
  - Numbers: One event, two distinct transfer IDs, and one successful posting, from the sequence in §6.6.
  - Nearest: `same-signature-pays-once-new-signature-pays-twice`. Here a recorded failure blocks the old ID even after funds arrive, and the fresh ID produces the first payment.
- **the-return-request-carries-no-money** (A)
  - Heading: 6.7 Per-rail undo paths
  - Idea: A FedNow return request crosses back to the receiver while the funds stay put until the receiver sends a separate payment.
  - Rests on: "FedNow's request is a non-value message, and if the receiver agrees, the return is a new value message (`pacs.004`)."
  - Steps: 1. Move the original funds from sender to receiver. 2. Send an empty request envelope along the same route. 3. Split into two outcomes at the receiver. 4. In one, discard the request and leave the funds in place. 5. In the other, send the funds back in a separate payment.
  - Numbers: One original payment, one request, and zero or one return payment, from §6.7.
  - Nearest: `one-dispute-leaves-three-money-trails`. Here the request travels on its own and the receiver controls whether any money follows.

**Page faults**

- "Each one must be derived from the one before and stored before the hop that uses it." In §4.1 the acquirer mints the ARN, and the system learns it from the settlement file.
- "A payment that has succeeded, failed or been reversed cannot be moved to another state by a late message." The guard in §6.2 permits `succeeded` to `reversed` and checks no message age.
- "Every path that moves money again goes through a known outcome first." §6.3 permits a same-key retry while the outcome is unknown. §4.3 says Stripe saves the result once execution begins, so a retry can execute a request that never reached Stripe.
- "Every hop that dedupes on a key keeps it for a limited time." The table in §6.4 lists two permanent keys, for the ledger and TigerBeetle.
- "Stripe may have pruned keys older than 24 hours, so each retry is a new charge." §4.3 says reuse becomes a new request after pruning. A retained key returns the saved result.

## kyc_aml_and_sanctions_screening/kyc_aml_and_sanctions_screening.md
**Clips**

- **two-stakes-block-the-company** (A)
  - Heading: 10.1 Checking each owner on its own
  - Idea: Blocking two owners activates both of their stakes in a company, where the stakes join and reach the blocking threshold.
  - Rests on: "A and B are blocked because X owns 50 percent of each, and their stakes in C add to 50 percent."
  - Steps: 1. Put a block marker on X. 2. Send X's two stake tiles to A and B. 3. Mark both entities blocked when their tiles each reach the threshold. 4. Send A's and B's stake tiles to C. 5. Join the tiles in C's tray and mark C blocked.
  - Numbers: X owns 50% each of A and B. A and B each own 25% of C. The two 25% stakes add to 50%, from §10.1.
  - Nearest: `rank-mass-meets-at-the-bridge`. Here the sum must reach a threshold before an entity can send its own stakes onward.
- **the-new-list-entry-meets-old-customers** (A)
  - Heading: A payouts platform rescreens its sellers on list updates
  - Idea: A list update misses an older customer when the job selects new customers, then catches him when the job sends new entries past the full customer base.
  - Rests on: "Oleg Sidorov, a customer since version 5, matches the UK entry added in version 7 exactly, and the job never looks at him."
  - Steps: 1. File Oleg in the version 5 customer drawer. 2. Add Anna and the UK entry to their separate version 7 drawers. 3. Send only Anna past the full list and return an empty hit tray. 4. Send the new UK entry past every customer drawer. 5. Move the resulting hits for Oleg and Olga to review.
  - Numbers: Oleg joined in version 5. The entry arrives in version 7. The case study gives scores of 1.00 for Oleg and 0.50 for Olga, above their thresholds of 0.50 and 0.35.
  - Nearest: `load-date-finds-the-late-order`. Here the version filter switches sides of a comparison, from customer rows to list entries, to recover the missed pair.

**Page faults**

- "The list-update loop is the one teams forget: it is the only path that catches a customer designated after onboarding." §6.5 also screens originators and beneficiaries during payment screening. A later payment can catch a designation added after onboarding.
- "Sanctions screening against government lists, at onboarding, on every payment and every time a list changes." §6.5 gives card and EU instant-payment exceptions to screening every payment.
- "So the structuring pattern to monitor is the one the CTR rule cannot see: cash split across days, branches or people." The preceding sentence says known same-day transactions by or for the same person are combined. Splitting across branches or among people acting for that person can still meet that rule.

## low_latency_trading_systems/low_latency_trading_systems.md
**Clips**

- **the-application-reads-the-card-ring** (A)
  - Heading: 6.3 What kernel bypass removes
  - Idea: The same packet takes a copy-and-wake route through standard sockets and a direct route from the card's ring to the polling application under kernel bypass.
  - Rests on: "Kernel bypass goes further: the card's rings are mapped into the process, and the application polls them directly."
  - Steps: 1. Land matching packets in two card receive rings. 2. On the socket side, send an interrupt to the kernel and copy the payload into the socket buffer. 3. Wake the sleeping thread, then copy the payload to user space when the thread runs. 4. On the bypass side, move the polling cursor to the occupied ring slot. 5. Let the application read the packet in that slot.
  - Numbers: The illustrative receive budgets in §6.1 are 4,000 ns for tuned kernel and 700 ns for bypass, a difference of 3,300 ns. The socket path in the clip is the standard path in §6.3.
  - Nearest: `one-core-swaps-two-tasks`. Here the packet's route changes too, with the application reading the card's ring directly and leaving the socket copies behind.
- **the-order-leaves-before-the-feed-ends** (A)
  - Heading: 6.9 FPGA tick-to-trade
  - Idea: A network card can send an order prepared by the host while the tail of the triggering feed message is still arriving.
  - Rests on: "The FPGA parses the feed as bytes arrive, compares fields against the table, and when a rule fires it sends the stored packet, sometimes before the whole feed message has arrived."
  - Steps: 1. Move a rule and its prepared order from the host into the card. 2. Stream the feed bytes into the card. 3. Route the price field to the rule and risk gates while more bytes are on the wire. 4. Release the stored order onto the outbound wire. 5. Let the last feed bytes reach the card after the order has started leaving.
  - Numbers: One feed message and one prepared order, from §6.9. The 450 ns total in §6.1 is illustrative. The page gives no byte count for the early send.
  - Nearest: `download-then-load-waits-for-the-last-byte`. Here the incoming prefix can release a separate outbound packet while input is still arriving.

**Page faults**

- "The quoting thread now writes a fixed binary record (symbol, bid, ask, time) into a preallocated ring of `long` slots, and a logger thread on another core drains it." The sample sets `WIDTH = 3` and writes only symbol, bid, and ask.

## margin_liquidation_and_derivatives_risk/margin_liquidation_and_derivatives_risk.md
**Clips**

- **the-shared-margin-closes-both-positions** (A)
  - Heading: 6.2 Cross margin
  - Idea: A winning position helps carry a losing one in a shared account, then both positions can go to liquidation when the shared equity runs short.
  - Rests on: "A loss on one position uses margin that another position does not need, which delays liquidation, and when liquidation comes it can close more than the losing position."
  - Steps: 1. Feed the wallet balance and both positions into one account tray. 2. Take the BTC loss out of equity and add the ETH gain. 3. Lower the BTC mark to 56,000 and leave both positions behind the maintenance gate. 4. Lower it to 55,800 so equity drops below maintenance. 5. Send both position cards to the close queue.
  - Numbers: At BTC 57,000, §6.2 gives equity of 4,000 - 3,000 + 500 = 1,500 and maintenance of 405. At 56,000, those are 500 and 400. At the added mark of 55,800, they are 300 and 399.
  - Nearest: `the-backstop-runs-out-and-the-winners-close`. Here the winning position shares the losing position's account and props it up before both can close.
- **the-wick-misses-the-liquidation-gate** (A)
  - Heading: 14. Case Study
  - Idea: A brief trade-price drop crosses every liquidation line on the old path, but the middle of three prices stays clear of all four lines on the fixed path.
  - Rests on: "The venue moves the trigger to a mark price built as the median of an index-plus-funding-basis price, an index-plus-moving-average-basis price, and the last traded price, the same shape Bybit publishes."
  - Steps: 1. Send the last-trade marker down from 100 to 92. 2. On the old path, let it cross four trigger lines and send four positions to liquidation. 3. On the fixed path, slide the three price markers into sorted order. 4. Send the middle marker to the same trigger lines. 5. Let the low trade marker end in the chart lane while all four positions stay open.
  - Numbers: §14 gives a last trade of 92 and trigger prices of 93.5, 94.0, 95.2, and 97.1. The other two inputs are 99.8 × (1 + 0.0001 × 3/8) = 99.8037425 and 99.8 + 0.15 = 99.95. The median is 99.8037425.
  - Nearest: `a-liquidation-triggers-the-next-liquidation`. Here the middle of three prices stops the first liquidation before any sell can reach the book.
- **one-fill-closes-and-opens** (A)
  - Heading: 6.8 Real-time position and PnL
  - Idea: A fill that crosses zero splits into a closing piece that realizes PnL and an opening piece that sets the new entry price.
  - Rests on: "Crossing through zero: split the fill into a reduce to zero and a new open at the fill price."
  - Steps: 1. Put two long units in the position tray at entry price 100. 2. Send in a sell fill for three units at 110. 3. Peel off two sell units to close both long units and send their gain to the ledger. 4. Move the last sell unit through zero into a new short tray at entry price 110.
  - Numbers: Illustrative clip inputs applied to §6.8. Selling 3 against a long of 2 leaves a short of 1. The close realizes 2 × (110 - 100) = 20.
  - Nearest: `order-sweeps-the-price-levels`. Here one completed fill splits at the account's zero position, and each piece has a different accounting effect.

**Page faults**

- "When the premium is within 0.05% of the interest rate, the clamp makes F equal to the interest rate." The formula then multiplies by `N / 8` before the cap. At one hour, 0.01% becomes 0.00125%.
- "Funding does: when the contract trades above the index, the rate is positive and longs pay shorts, which makes holding a long more expensive and pulls the price down." The next sentence says the reverse applies below the index. In the page's 8-hour formula, a premium of -0.01% still gives positive funding of -0.01% + 0.02% = 0.01%.
- "Open orders hold IM, and cancelling them can restore the account above MM without any trade." In the cross-margin calculation in §6.2, equity is wallet balance plus unrealized PnL, and maintenance is the sum for open positions. Canceling an unfilled order changes neither value in that calculation.
- "Send liquidation orders into the book, priced no worse than the bankruptcy price." The same example fills the long at 53,600, which is 400 worse than its bankruptcy price of 54,000.

## market_data_feeds_and_multicast/market_data_feeds_and_multicast.md
**Clips**

- **false-gaps-use-up-the-repair-lane** (A)
  - Heading: 10.4 Re-requests faster than the line skew
  - Idea: Requests for packets still on their way use up the server quota, so a packet lost on both lines stays missing.
  - Rests on: "The re-request server throttled the firm, and real gaps then went unfilled."
  - Steps: 1. A later packet reaches the handler on line A and waits behind a hole. 2. A repair request leaves at once. 3. The missing packet arrives on line B and releases the waiting packet. 4. More holes that line B soon fills send requests to the server. 5. A packet disappears from both lines. 6. Its repair request hits the throttle, and later packets stay behind the hole.
  - Numbers: Two lines. A few microseconds of skew and thousands of premature requests come from §10.4. The page gives no throttle limit.
  - Nearest: `a-gap-fill-takes-the-heartbeats-place`. That clip releases a queue by filling a hole. Here packets still in flight cause requests that use up the capacity to repair a real hole.

- **fresh-quotes-send-the-same-instruments-first** (A)
  - Heading: A retail WebSocket gateway that queued every update
  - Idea: Moving each refreshed quote to the back keeps the queue small but can make the same instruments win every send cycle.
  - Rests on: "The queue can never hold more than one entry per instrument."
  - Steps: 1. Deal the incoming quotes into one pending slot per instrument. 2. As each instrument appears again, remove its old quote and put the new one at the back. 3. Send the first ten quotes to the phone. 4. Feed in the next batch in the same order and watch the other forty quotes move behind the first ten again. 5. Repeat the send while forty instruments get no quote on the phone.
  - Numbers: The code cycles through 50 instruments and sends 10 after every 100 arrivals. Each batch visits each instrument twice. The last visits put instruments 1 through 10 at the front every time. Over 100,000 updates, 10 instruments get quotes and 40 get none.
  - Nearest: `full-log-queue-drops-the-oldest`. That queue loses old entries when it fills. Here arrivals replace quotes by instrument and rebuild the same send order on every cycle.

**Page faults**

- "Only a gap on both lines reaches a request, and only a large one or a failed request goes back to a snapshot." §10.4 shows that a request can go out while the missing packet is still on its way on line B.
- "The slow client now sees each instrument's latest price within a few send cycles, and memory per client is bounded by the instrument count." In the example, every send takes instruments 1 through 10. The other 40 get no send cycle.

## market_microstructure_and_order_types/market_microstructure_and_order_types.md
**Clips**

- **iceberg-refill-joins-the-back** (A)
  - Heading: 6.4 Post-only and iceberg in the engine
  - Idea: When the visible part of an iceberg fills, its next slice comes out of reserve and queues behind a later order.
  - Rests on: "On most designs the refreshed peak goes to the back of the queue at its price, so an iceberg cannot hold its place ahead of orders that arrived after it."
  - Steps: 1. Put the iceberg's visible slice at the front and its reserve below the book. 2. Put a rival behind it at the same price. 3. Match the full visible slice and remove it. 4. Lift a new slice out of reserve and put it behind the rival. 5. Send the next fill to the rival.
  - Numbers: The §6.4 example starts with 100 shown and 250 hidden. A 100-share fill leaves 100 shown and 150 hidden after refresh. Priorities run 7 for the first slice, 8 for the rival, and 9 for the refill.
  - Nearest: `first-in-line-trades-first`. That clip shows how queue order sets fills. Here a slice from the same order joins again and gives up its old place.

- **the-close-order-escapes-at-noon** (A)
  - Heading: 10.4 MOC orders in the continuous book
  - Idea: A replacement loses its close-only flag and trades in the afternoon, while a separate auction queue keeps it out of the continuous matcher.
  - Rests on: "Keep auction-only orders in a separate collection that the continuous matcher cannot reach."
  - Steps: 1. Put a flagged close order in the continuous book and let a daytime match pass it by. 2. Replace the order and watch the flag leave with the old card. 3. Let the next daytime order match the bare replacement. 4. Replay the replace inside a separate auction queue. 5. Let daytime orders pass outside the queue, then send the replacement to the closing auction.
  - Numbers: §10.4 gives an afternoon fill. The clip uses one order and one replacement. The page gives no quantities.
  - Nearest: `the-cancel-follows-the-old-order-id`. That clip loses a cancel after an ID changes. Here the replacement reaches the matcher with its auction restriction missing.

**Page faults**

- "No single venue shows the NBBO here: Venue X alone has a 0.03 spread." The next sentence says, "Venue Y happens to hold both best prices, but a router that read only Venue X would see 100.00 by 100.03 and pay 0.01 too much on a buy."
- "The buyer paid half the quoted spread because the fill was at 100.03, inside the 100.04 offer." The buyer paid 0.01 above the 100.02 midpoint, a quarter of the 0.04 quoted spread. The *effective spread* is twice 0.01, which is half the quoted spread. The price improvement against the offer is 0.01.
- "`longValueExact` throws if the text has more decimals than the scale, which is the correct answer for a price finer than the venue allows." At scale 4, `1.10000` converts exactly to `11000`. The page's `100.295` also converts exactly, to `100295`. The tick check rejects it because `100295 % 100` is 95.

## money_representation_and_currency/money_representation_and_currency.md
none

**Page faults**

- "The two cents of difference are real money, and the customer's receipt and the ledger must use the same rule." In §6.5, each line converts to 0.967155 EUR and rounds to 0.97 EUR, for 2.91 EUR. The total converts to 2.901465 EUR and rounds to 2.90 EUR. The difference is one cent.
- "Only `HALF_EVEN` sends half the ties up and half down." In §5.2, `HALF_UP` also sends three ties up and three down because the examples include both signs. `HALF_EVEN` can send all ties the same way when they have the same even neighbor, as with repeated `0.005` values rounded to cents.
- "Parsing uses `RoundingMode.UNNECESSARY`, so an input with more decimals than the currency allows is an error, not a silent rounding." `Money.parse("10.990", "USD")` can drop the trailing zero exactly and return `1099`.

## order_books_and_matching_engines/order_books_and_matching_engines.md
**Clips**

- **self-match-takes-size-without-a-trade** (A)
  - Heading: 6.3 Self-trade prevention modes in code
  - Idea: A taking order loses size when it meets its own resting order, then carries only the remainder to the next trader.
  - Rests on: "Self-trade prevention removes quantity without a trade, so it emits cancel or decrement events, not fills."
  - Steps: 1. Put a trader's resting order at the head of the queue and another trader's order behind it. 2. Bring in a larger taking order with the head order's owner mark. 3. Pull equal pieces from the two orders into the cancel and decrement path. 4. Leave the trade output empty for that meeting. 5. Move the remainder to the other trader's order, where it can trade.
  - Numbers: The `DC` test uses 300 taking and 100 resting. It removes 100 from each and leaves 200 taking. The next trader's order is illustrative.
  - Nearest: `order-sweeps-the-price-levels`. A sweep consumes resting quantity through fills. Here a same-owner encounter removes quantity from both sides before any trade.

- **two-books-make-a-quote-in-a-third** (A)
  - Heading: 4.5 What the engine emits: MBO, MBP and implied orders
  - Idea: Two resting orders create a quote in a third book, and a hit on that quote executes both source legs together.
  - Rests on: "A resting order in the March outright and one in the March-June spread together imply an order in the June outright."
  - Steps: 1. Put a buy order in March and a buy-June, sell-March order in the spread book. 2. Link their opposite March legs. 3. Send the remaining June buy interest to the June book as a quote. 4. Bring an incoming June sell to that quote. 5. Execute the linked orders together.
  - Numbers: The page names March and June and gives no prices. For one illustrative contract, a March bid of 100 plus a June-minus-March spread bid of 2 implies a June bid of 102.
  - Nearest: `cash-and-shares-cross-together`. That clip links delivery legs of an agreed trade. Here the linked legs create a quote before an incoming order hits it.

- **equal-volume-leaves-a-different-queue** (A)
  - Heading: 6.4 Auction uncrossing, worked
  - Idea: Two auction prices fill the same volume but leave different orders waiting, so the smaller surplus picks the price.
  - Rests on: "Volume ties at 100.00 and 100.01. The smaller surplus picks 100.01."
  - Steps: 1. Collect buys and sells in rows by limit price. 2. At 100.00, move eligible orders into two trays and pair off 1,100 shares, leaving 500 buys. 3. Reset and raise the price one tick. 4. Move the 500 buy shares at 100.00 out of the eligible tray and bring in 400 sell shares at 100.01. 5. Pair off 1,100 again and compare the two leftover piles. 6. Send the selected fills out at 100.01 and leave the 400 sell shares waiting.
  - Numbers: §6.4 gives 1,600 buys against 1,100 sells at 100.00 and 1,100 buys against 1,500 sells at 100.01. The surpluses are 500 and 400.
  - Nearest: `wait-a-little-match-together`. Both collect orders before a match. Here a one-tick move changes which orders can trade, and the leftover piles decide between two prices with equal volume.

- **a-cancel-leaves-the-best-pointer-behind** (A)
  - Heading: 10.2 The best pointer that did not move
  - Idea: Canceling the last order at the best ask leaves a stale pointer on an empty level, so a buy rests across a live ask.
  - Rests on: "When a client canceled the last order at the best level, the pointer stayed on the empty level."
  - Steps: 1. Point to the first occupied ask level. 2. Pull its last order out by cancel and leave the pointer in place. 3. Send a buy down the pointer to the empty row. 4. Rest the buy above an ask that is still live. 5. Replay with the pointer moving to the next occupied row on cancel. 6. Send the same buy to the live ask and match it.
  - Numbers: §5.1 gives asks at 100.02 and 100.03. Clear 100.02 and use an illustrative buy limit of 100.04, one tick above the remaining ask.
  - Nearest: `last-item-slips-behind-the-cursor`. Here a cancel leaves a pointer aimed at an empty price, and the next order crosses a still-live ask.

**Page faults**

- "The floors never add up to the aggressor quantity, so the leftover lots need a written owner." With the §10.1 resting sizes of 5, 3, and 2 and an aggressor of 10, the exact shares and their floors are 5, 3, and 2. They sum to 10, so there is no leftover.
- "Every tie went to buyers." Keeping the lower tied price can agree with the venue's full rule. In §14's equal-volume, equal-surplus test with a reference of 100.00, both methods pick 100.00. That tie produces no discount against the full rule.

## pci_dss_scope_and_tokenization/pci_dss_scope_and_tokenization.md
**Clips**

- **the-nightly-export-copies-the-card-number** (A)
  - Heading: 10.4 The support channel that opened a new entry point
  - Idea: A card number enters through support chat and brings the transcript store and warehouse into PCI scope.
  - Rests on: "The chat vendor stored transcripts, a nightly job copied them to the warehouse, and the warehouse was suddenly a CDE system."
  - Steps: 1 Send a card number from checkout to the PSP and a token back to the merchant. 2 Paste a second card number into support chat. 3 Send the chat message to the vendor's transcript store. 4 Copy the transcript to the warehouse during the nightly job. 5 Extend the PCI scope outline around both stores. 6 Replay the chat with the card number masked before the message leaves the widget.
  - Numbers: One nightly copy, from §10.4. Two card submissions for the animation.
  - Nearest: `copied-folder-takes-stage-settings-to-prod`. Here, the original and the copy put both stores in PCI scope.

**Page faults**

- "The CDE shrank to the PSP's systems plus the checkout page and the pipeline that deploys it." §5.2 puts the checkout page and its deploy pipeline in merchant scope. §6.1 classifies systems that can change a CDE system as security-impacting. The case gives neither merchant component a path that carries PAN.
- "Requirement 3.3.1 forbids storing SAD after authorization, even encrypted." §3 gives issuers a narrow allowance. §10.2 states the merchant rule without that qualifier, and the §6.7 table says "Never, anywhere, after authorization".

## psps_acquirers_issuers_and_networks/psps_acquirers_issuers_and_networks.md
**Clips**

- **three-fees-peel-off-before-payout** (A)
  - Heading: 5.2 The money flow: settlement of the same sale
  - Idea: A settled sale splits into interchange for the issuer, a scheme fee for the network, markup for the acquirer, and the merchant payout.
  - Rests on: "The merchant receives 97.67 and pays a merchant discount of 2.33."
  - Steps: 1 Put the $100 sale at the issuer. 2 Peel off $1.90 into the issuer's fee tray and send $98.10 through the network to the acquirer. 3 Send $0.13 back from the acquirer to the network's fee tray. 4 Move $0.30 into the acquirer's fee tray. 5 Send the remaining $97.67 to the merchant.
  - Numbers: §5.2 uses illustrative USD amounts. $1.90 + $0.13 + $0.30 = $2.33. $100.00 minus $2.33 = $97.67.
  - Nearest: `default-loss-drains-funds-in-order`. Here, one sale splits into four destinations. The existing clip draws from several funds to cover one loss.

**Page faults**

- "Behind it, at least five organizations each hold a different contract, a different ledger and a different liability:" The table counts the cardholder as an organization. §4.1 also puts the network, issuer, and acquirer in one company in the three-party model.

## real_time_payments_and_open_banking/real_time_payments_and_open_banking.md
**Clips**

- **the-freeze-follows-the-money-past-the-first-account** (A)
  - Heading: 4.3 Brazil: Pix
  - Idea: Pix MED 2.0 follows split transfers past the first receiving account so banks can block funds farther along the path.
  - Rests on: "MED 2.0 extends fraud refunds past the first receiving account to the accounts the money moved to next."
  - Steps: 1 Send a payment from the victim to the first receiving account. 2 Split the funds and send one share to each of two other accounts. 3 Show an account-only check reaching the empty first account. 4 Send the MED 2.0 trace along both onward transfers. 5 Lock the funds still in both destination accounts.
  - Numbers: One first receiver and two onward accounts for the animation. §4.3 gives February 2, 2026 as the mandatory date.
  - Nearest: `the-return-request-carries-no-money`. Here, the trace forks along onward transfers and blocks funds in accounts beyond the first receiver.

**Page faults**

- "A timeout moves the payment to an unknown state, and only a status query with the same `EndToEndId` resolves it." §6.1 says "The only allowed exits are a status query or a late status message."
- "Refunds now appear on the bank statement with their own references, reconciliation matches each one to its refund row, and the refund cap stops double refunds when an agent clicks twice." Two refunds of 3,500 pence total 7,000 pence, below the 14,000-pence cap. The code appends both, even if both calls use the same refund ID.
- "The fix makes a refund a new outbound instant payment with its own reference, linked to the original, capped at the amount still refundable, and booked only when the bank accepts it." The code increments `REFUNDED` as soon as it adds the request to `BANK_OUTBOUND`. It never checks for bank acceptance.

## reconciliation_and_settlement_files/reconciliation_and_settlement_files.md
**Clips**

- **one-sale-falls-on-opposite-sides-of-midnight** (A)
  - Heading: A marketplace whose daily totals never agree
  - Idea: Two midnight cutoffs send copies of the same sale into different daily totals.
  - Rests on: "The PSP counts it on November 3 and the ledger on November 4."
  - Steps: 1 Put copies of the three charges on parallel UTC and New York timelines. 2 Slide each charge into its lane's day bin. 3 Watch `ch_2` fall into November 4 on one lane and November 3 on the other. 4 Link the two copies of `ch_2` by charge ID across the bins. 5 Move the ledger's reporting cutoff to New York midnight and send its `ch_2` into November 3. 6 Pair the two November 3 totals and the two November 4 totals.
  - Numbers: §14 gives `ch_2` as 2,500 minor units at 02:30 UTC on November 4, or 21:30 in New York on November 3. UTC bins hold 4,000 and 3,500. New York bins hold 6,500 and 1,000. Both sum to 7,500.
  - Nearest: `late-usage-takes-two-paths`. Here, the same charge arrives on time in both records. The two midnight cutoffs put it on different days.

**Page faults**

- "A break in the first hop is an accounting problem." §5.2 says the same charge can produce two timing breaks that close without action. The first-hop gap can be timing too.
- "Reconciliation rebuilds the bank number from the lines and then compares, so a mismatch points at the line that is wrong, not at the whole payout." A credit of 6,221 against the example's 6,222 shows a one-unit gap. The total alone gives no way to choose between the two charges, the refund, and the bank credit.

## regulatory_reporting_and_audit_trails/regulatory_reporting_and_audit_trails.md
**Clips**

- **the-anchor-keeps-the-old-chain-head** (A)
  - Heading: 6.2 Anchoring
  - Idea: A copy of the chain head in a separate store reveals a change that the audit table's own check misses.
  - Rests on: "The check then compares the stored `row_hash` at each anchored `pos` with the anchor."
  - Steps: 1 Feed audit rows into a linked chain. 2 Send a copy of the row 3 digest to a locked store. 3 Add rows 4 and 5 to the live chain. 4 Show the verifier reading a later chain whose internal links all pass. 5 Pull the live row 3 digest and the locked copy into the same comparison slot. 6 Stop the verification when the two digests fail to pair.
  - Numbers: §5.2 shows five rows and an anchor at row 3 at 10:00Z. §6.2 gives an hourly schedule as an example.
  - Nearest: `merkle-tree-finds-the-difference`. Here, a digest saved outside the writer's control detects a change even when every live link agrees.

**Page faults**

- "The table below blocks updates, deletes and truncation for every role, assigns a gapless chain position under a row lock, and hashes a canonical form of each row with the previous hash." In §14, a superuser disables the trigger and updates row 2.
- "An edited row fails `row_ok`, a deleted row fails `gapless` and `link_ok`, and an inserted row in the middle fails `link_ok`." Delete row 5 from the five-row example. Rows 1 through 4 still have consecutive positions and valid links. The query has no row after the deletion to flag.

## strong_customer_authentication_and_3ds/strong_customer_authentication_and_3ds.md
**Clips**

- **the-mandate-takes-the-night-shift** (A)
  - Heading: 14. Case Study
  - Idea: The customer completes SCA at signup, and later renewals carry the stored mandate past the challenge queue.
  - Rests on: "Renewals are MITs that point to the mandate and carry no exemption, using the `card_payment` table from §6.3."
  - Steps: 1. Move both plans from the renewal job to the checkout gate after the customer leaves. 2. Send the cheaper plan through the exemption lane and the dearer plan to an empty challenge booth. 3. Rewind to signup and bring the customer through the booth. 4. Move the authentication reference into the stored mandate. 5. Advance to renewal and send the dearer plan with a link to the mandate down the MIT lane.
  - Numbers: EUR 12.99 and EUR 49.99 from §14. The EUR 30 exemption limit from §4.3 puts the two plans on different paths in the broken flow.
  - Nearest: `one-challenge-feeds-two-psps`. Here the challenge sets up a mandate that later payments reference after the customer leaves.

**Page faults**

- "Everything left gets a challenge." §4.2 gives a frictionless outcome where "The ACS authenticated without a challenge".
- "The constraints make the misclassification impossible to store." The broken job labels renewals `cit`. The shown constraints allow a `cit` row with no mandate.

## subscriptions_billing_and_invoicing/subscriptions_billing_and_invoicing.md
**Clips**

- **the-upgrade-trades-the-unused-days** (A)
  - Heading: 5.3 Proration on one timeline
  - Idea: An upgrade returns the unused part of the old plan and buys the same span on the new plan.
  - Rests on: "A proration covers the part of a period between a change and the period end."
  - Steps: 1. Stretch the old plan across November. 2. Cut the strip at the upgrade and keep the used part on the calendar. 3. Slide the unused part into the credit tray. 4. Fit the same length of the new plan into the gap and send its charge to the debit tray. 5. Bring both lines onto the invoice and cancel the credit against part of the debit.
  - Numbers: §5.3 gives a 2,592,000-second period and 1,246,980 seconds left. The $10 and $20 plans give a 481-cent credit and a 962-cent debit after rounding. The net charge is 481 cents.
  - Nearest: `one-fill-closes-and-opens`. Here the same future span produces both a credit and a charge. The time already used stays in place.

**Page faults**

- "The `CHECK` on `status` and `number` assigns the invoice number at finalization, so a draft that is discarded never consumes a number." The check only tests whether the number is null. It cannot assign a number.
- "It goes onto the next open invoice as an adjustment line that names the original service period." §4.2 defines `Open` as finalized. The adjustment must go onto a draft before it is finalized.

## tax_for_payment_engineers/tax_for_payment_engineers.md
**Clips**

- **vat-waits-for-the-second-check** (A)
  - Heading: A SaaS seller and a VIES outage
  - Idea: When VIES is down, checkout charges VAT and queues the invoices for a second check that sends credit notes only to buyers with valid IDs.
  - Rests on: "A later job re-validates and, when the id turns out valid, issues a credit note for the VAT."
  - Steps: 1. Send two VAT IDs from checkout to VIES. 2. Let both requests time out and move VAT onto both invoices. 3. Put copies of the invoices in the pending queue. 4. When VIES returns, send both IDs through again and split the results. 5. Send a credit note to the buyer with the valid ID and leave the other invoice as issued.
  - Numbers: §14 gives a 40-minute outage and an illustrative 10,000-cent net with 1,900 cents of VAT. Use that basket for both buyers.
  - Nearest: `cash-matches-before-the-owner-is-known`. Here both invoices go out with tax, and later evidence sends a credit note down only one path.

**Page faults**

- "Two questions decide the VAT on an EU digital-services sale: is the buyer a business with a valid VAT id, and is the seller above the EU-wide EUR 10,000 threshold." §6.5 adds a third factor. A seller below the threshold can opt to use the customer's Member State.
- "The last partial refund takes the remainder, so rounding on earlier partial refunds can never make the total reversal exceed the tax charged." With 2 cents of tax on a 10-cent net, three 3-cent net refunds each round 0.6 cents of tax up to 1 cent. The code has already refunded 3 cents before the last refund, for which it returns −1 cent.

## treasury_liquidity_and_fx_operations/treasury_liquidity_and_fx_operations.md
**Clips**

- **the-same-inflow-leaves-a-deeper-low** (A)
  - Heading: 6.2 Sizing a weekend prefund
  - Idea: Moving the same receipt to the last hour leaves the final net outflow unchanged but makes the account need more cash up front.
  - Rests on: "Using the total net outflow instead of the running peak underfunds an account whose inflows arrive late."
  - Steps: 1. Start two payout accounts with the same cash. 2. Send identical hourly payouts from both. 3. Drop the receipt into the first account at hour index 30 and keep it in transit on the second path. 4. Mark the deeper low on the second path just before its receipt lands in the last hour. 5. Bring both balances back together and move the two low-point markers back to Friday to size the prefunds.
  - Numbers: §6.2 has 64 hours, $2.4 million of gross outflows, a $150,000 receipt, and a 20% buffer. Move the receipt from index 30 to 63 for the comparison. Both finish with $2.25 million in net outflows. The peak rises from $2.25 million to $2.34 million, so the prefund rises from $2.7 million to $2.808 million.
  - Nearest: `burst-drains-the-pool-refill-comes-late`. Here identical flows finish at the same balance, and the earlier low point determines how much cash to load.

- **the-wire-waits-and-the-payout-splits** (A)
  - Heading: 14. Case Study
  - Idea: A payout run splits at the confirmed balance while a holiday wire waits upstream.
  - Rests on: "The payout engine now reads `confirmed_cents + credit_cents` before each run, splits a run that exceeds it, and raises a funding action for the gap."
  - Steps: 1. Put confirmed cash at the PHP partner and stop the client wire at the holiday gate. 2. On the broken path, copy the expected wire into the spendable total and send the full run. 3. Show the partner balance go below zero and the next payouts stop. 4. Replay with the wire still upstream and split the run at the confirmed balance. 5. Send the funded part, queue the rest, and send a funding request for the gap.
  - Numbers: §14 gives $700,000 confirmed, $500,000 expected, a $900,000 run, and zero credit in the example. The full run leaves a $200,000 deficit. The split leaves $200,000 waiting. All amounts are USD equivalents.
  - Nearest: `the-sweep-balances-the-total-and-breaks-both-banks`. Here the gap comes from a receipt that has yet to arrive, and the payout run splits at the cash already in place.

**Page faults**

- The quote-and-lock row assigns risk to the platform "for the seconds between quote acceptance and cover". §3 also puts risk on the platform before acceptance. "Between the quote and the customer's acceptance, the customer chooses and the company carries the rate risk."
- "A modified client sends an old timestamp and accepts a quote 20 minutes after it expired, after the currency moved 1.2%." The server time is 15:20:00 and expiry is 15:00:30. The gap is 19 minutes and 30 seconds.

## wallets_stored_value_and_payouts/wallets_stored_value_and_payouts.md
**Clips**

- **each-sales-day-gets-its-own-release** (A)
  - Heading: 6.3 Rolling reserve schedule
  - Idea: Each sales day sends its reserve slice to its own release date while other slices keep waiting.
  - Rests on: "A percentage of each day's sales is held for a fixed number of days, then released."
  - Steps: 1. Feed the first day's sales into a splitter and send its reserve slice to a dated slot. 2. Feed the second day's sales through and send its slice to a later slot. 3. Advance to the first release and move only that slice into the available balance. 4. Advance to the second release and move the remaining slice out.
  - Numbers: §6.3 uses 10% and 90 days. It prints releases of 100,000 cents on October 30, 2026, and 200,000 cents on November 30, 2026. Counting back 90 days gives August 1 and September 1.
  - Nearest: `hold-money-until-the-bill`. Here separate sales batches enter and leave the reserve on their own calendar dates.

- **the-skipped-row-keeps-the-debit** (A)
  - Heading: 14. Case Study
  - Idea: A duplicate payout insert that raises an error sends the debit back, while an insert that silently skips the row leaves the debit in place.
  - Rests on: "Its insert fails on the primary key, and the error rolls back the debit in the same statement."
  - Steps: 1. Move the first debit out of the balance and place its payout row in the table. 2. Send a repeat request with the same ID and move a second debit out. 3. Let the repeat row collide with the first and send the second debit back. 4. Replay with the silent skip and let the repeat row fall away while the debit stays. 5. Put the two balances beside the identical payout tables.
  - Numbers: §14 gives courier 8 a $300 balance and uses $120 per cash-out. Both branches end with one $120 payout row. The error branch leaves $180 available. The silent skip leaves $60.
  - Nearest: `two-posts-one-key`. Here the duplicate row is blocked on both paths, but the second debit survives on one of them.

**Page faults**

- "The cash at the bank must equal the sum of all the user buckets, plus the platform's own money, every day." In §6.2, 250,000 cents have left the user buckets but are still at the bank. The check adds those in-flight payouts to the amount it expects to find.
- "The check compares the sum of what the platform owes users with the bank balance of the FBO or safeguarding account, per currency and per account." The query groups liabilities and in-flight payouts by currency alone. Two FBO accounts in the same currency each get the same currency-wide totals. The inner join also drops a currency when it has no in-flight payout rows.
- "A double tap resends the same `request_id`." The example gives the second tap a different ID and uses the same ID for a resend.
