# React clips, stills, and page faults

## accessible_component_patterns/accessible_component_patterns.md

### Clips

**combobox-virtual-focus** (A)
- Place 6.3, The combobox, the hardest common widget.
- Idea. The choice moves down the list while keyboard focus and the caret stay in the input.
- Quote. “Arrow keys move a virtual cursor while DOM focus stays on the input, Escape closes before it clears, and Enter must call preventDefault or the form submits.”
- Steps.
  1. Move the Tab focus ring to the empty input.
  2. Send typed letters into the input. Open the list below it and place the highlight on the first option.
  3. Send ArrowDown to the input. Move the highlight to the second option. Leave the caret and focus ring in the input.
  4. Send the highlighted option to the screen reader.
  5. Send Enter to the input. Move the chosen text into the input and fold the list away.
- Numbers. Two letters, 12 options, and position 2 of 12 from the sequence diagram.
- Diagram. Add to The combobox contract, one keystroke at a time.

**live-region-loses-announcement** (A)
- Place 6.5, Live regions under concurrent rendering.
- Idea. An announcement can reach the DOM before the screen reader starts listening.
- Quote. “Screen readers register live regions when they appear and then watch them for mutations.”
- Steps.
  1. Move a result-count message from the search into a new region.
  2. Send the filled region to the DOM, then move the screen reader's listener onto it. Keep the speech lane empty.
  3. Reset. Send an empty region to the DOM and move the listener onto it first.
  4. Move the result-count message from the next search into the region.
  5. Send the text change from the listener into the speech lane.
- Numbers. “12 results” in 6.5.
- Diagram. Add to Why an announcement disappears inside a transition.

B. `roving-focus-tab-stop` shows the Tab stop and DOM focus moving together when the active toolbar item is removed.
B. `modal-focus-return` follows focus from a trigger into a modal and back to the trigger or a stable container.

### Stills

- 6.7, useId for label association. Map the label and input links to the input, hint, and error IDs. Show the error and its reference together.

### Page faults

- 6.2 gives 3.1:1 for `#8a8a8a` on `#2c313a`. Relative luminance gives 3.784:1.
- 6.3 and 6.8 disagree. Typing starts at option index 0, so ArrowDown selects index 1. The test expects the first option. The code sets `hidden={!open}`, so Escape hides the list without removing it from the DOM. The role query can exclude the hidden list, so that assertion does not prove removal.
- 6.3 says `// Tab commits and leaves, no preventDefault`, but that case only calls `setOpen(false)`.
- 6.4 says `showModal()` leaves the background available to a screen reader and advises making the app root inert. Check native modal inertness and the effect on other overlays. needs source.
- 6.5 says a Suspense fallback unmounts an already shown live region. Check hidden content versus unmount. needs source.
- 6.7 says an attribute mismatch throws away server HTML. Its warning says “A tree hydrated but some attributes of the server rendered HTML didn't match the client properties.” Check attribute mismatch recovery. needs source.
- 14 calls the approvals grid both 900 cells and 900 rows. A multi-column grid with 900 rows and one stop per cell needs more than 900 stops. Audit sum checks: 31 + 14 + 11 + 5 = 61, and 12 - 9 = 3.

## case_studies/case_studies.md

### Clips

None. The page is an index. Its case studies contain the worked examples.

### Stills

None. The dependency map covers the reading order.

### Page faults

None found.

## case_studies/design_a_checkout_and_payment_flow.md

### Clips

Reuse `idempotency-key-retry` (hld, 4.3) for the authorized payment whose response is lost. Reuse `same-key-at-same-time` (hld, 4.4) for concurrent confirms.

**checkout-return-and-webhook** (A)
- Place 4.6, The 3DS round trip.
- Idea. The payment provider can trigger order creation while the customer is still away from checkout.
- Quote. “The confirmation page polls `GET /api/orders/by-attempt/:id`, which is populated by the provider's webhook.”
- Steps.
  1. Send the confirm request from checkout to the payment provider. Return the challenge URL and leave the attempt ID in the draft.
  2. Move the customer's browser from checkout to the bank. Keep the checkout screen behind.
  3. Route the authentication result from the bank to the provider. Send the success webhook from the provider through the webhook sink to the order store.
  4. Move the customer back to the return route with the attempt ID. Let the order remain in the store during the return.
  5. Send the poll from the return route to the server. Move the stored order number back into the confirmation page.
- Numbers. Challenge 8 to 45 seconds in the diagram. Attempt ID example `att_7f3c9` in 4.6.
- Diagram. Add to the 3DS sequence diagram, which also carries the abandonment path.

B. `checkout-draft-reload` rejoins the route, session draft, and server cart after refresh.

### Stills

- 4.1, state across refresh. Map URL to step, session draft to address and attempt, and server cart to price and version.

### Page faults

- 4.6 says “the endpoint is authorized by the cart cookie regardless” and later says “the return route can rebuild everything from the server given only that id.” Specify authorization for a cookie-free return.
- 2 and 4.6 equate 948 late or abandoned challenges with roughly 1,000 paid orders. The 948 are 7,900 × 12%, and the abandonment branch explicitly marks them failed. A paid-and-no-return rate is missing.
- 10.1 calls $418,000 saved against 184 MB a “~2,300x” ratio. The quotient is about $2,272 per MB, so a monetary cost for Redis is missing.
- 10.3 gives “40 concurrent confirmation pages at roughly 6 polls each” as “~4/s.” A poll rate needs a per-page time window. 4.6 ramps to one poll per 4 seconds, which gives 10/s for 40 pages still polling.
- 8.2 treats a replay rate below 0.05% as proof of key regeneration. It can also mean fewer retries.

## case_studies/design_a_dashboard_with_server_components.md

### Clips

**suspense-widgets-arrive-separately** (A)
- Place 4.3, One Suspense boundary per widget, and skeletons that do not move.
- Idea. One slow widget holds back work that is ready when all widgets share a boundary.
- Quote. “React streams each one as it completes and the browser inserts it in place, so W1 at 190 ms and W9 at 6.15 s land in the same DOM positions the skeletons occupied regardless of arrival order — the mechanism is a template plus a small inline script that relocates the content, and it is why the flush schedule in §2 is a schedule of independent events rather than a queue.”
- Steps.
  1. Send the shell from the server to the browser. Put one fallback over the two example slots.
  2. Move W1 from its ready query to the server's shared boundary. Hold it there as W9 runs.
  3. Move W9 to the same boundary and send both tiles to the browser together.
  4. Reset with a separate fallback in each slot. Send W1 from the server to its slot as soon as it is ready.
  5. Leave W1 visible while W9 runs. Send W9 to the second slot when it is ready.
- Numbers. Shell 120 ms, W1 190 ms, and W9 6.15 s from 2. Use two representative slots from nine.
- Diagram. Add to the flush schedule and 4.3 code.

### Stills

- 2, client JavaScript. Stack bytes shared by both builds below the runtime or chart code that each alone needs, after correcting the total.

### Page faults

- 2 lists 349 KB of all-client JavaScript. Its rows add to 369 KB. The RSC rows add to 164 KB. The gap is 205 KB, so the 185 KB delta and byte break-even need recalculation.
- 4.1 draws four labeled points in quadrant 2, two in quadrant 3, two in quadrant 4, and two in quadrant 1, including the example live tail. The prose says nine of twelve widgets sit in quadrant 2. Nine server widgets is a different count.
- 4.3 says eleven other widgets had answers inside a second. The table has nine data widgets, and W8 alone takes 3.8 s.
- 10.1 says 264 KB cold plus 7.2 × 61 KB is below 600 KB after subtracting cached JS. The 264 KB already includes the JS once. The total is 703.2 KB.
- 10.3 says the session gap at 72 filter changes is 4.4 MB. With the page's own 20 KB per-render gap and 185 KB one-time saving, it is 73 × 20 - 185 = 1,275 KB.

## case_studies/design_a_data_grid_and_spreadsheet.md

### Clips

**virtual-grid-loses-focus** (A)
- Place 4.4, Selection, keyboard and focus that survive virtualization.
- Idea. A pinned active cell preserves the focus target when the viewport moves past it.
- Quote. “If DOM focus sits on a cell element, it falls to `<body>` and the next arrow key scrolls the page instead of moving in the grid.”
- Steps.
  1. Place DOM focus on a visible grid cell. Move the viewport down past the cell.
  2. Remove that cell from the mounted window. Move the focus ring out to the page body.
  3. Send the next arrow key to the body and move the whole page.
  4. Reset. Put DOM focus on the grid container and draw its active-cell link. Scroll the grid past the active cell again.
  5. Move other off-screen cells out of the mounted set and leave the active cell pinned. Send the next arrow key to the grid and move the active-cell link inside it.
- Numbers. Four PageDown presses in the failure example. The window mounts 35 × 16 = 560 body cells in 2.
- Diagram. Add to the two-axis window sketch in 4.2.

B. `quoted-line-break-splits-row` moves the second half of a quoted clipboard cell onto a false row and shifts rows below it.

### Stills

- 4.7, undo and redo. Show one rectangular paste, the affected addresses, and a command with the prior values at those addresses.

### Page faults

- 2 says the parser “yields every 20,000 rows of input.” 4.6 repeats that slice size. The largest paste is itself 20,000 rows and takes about 400 ms to parse. 10.1 budgets 20 slices, or 1,000 rows and about 20 ms each at an even rate.
- 10.3 loads 2,000 rows first and then 48 × 1,000 rows. At four in flight and 10 Mbps, the remaining 7.68 MB takes about 6.14 s before round trips. The 6.4 s estimate needs a latency assumption.
- 11 says the stretch sheet mounts the same 560 cells. A pinned row or column outside the viewport can increase that count.

## case_studies/design_a_micro_frontend_platform.md

### Clips

**old-shell-loads-new-remote** (A)
- Place 4.3, Version Skew, and Why a Remote Is Content-Addressed, and 9.2.
- Idea. An old shell can use the bundle it chose if the URL still names the same bytes after a deploy.
- Quote. “A Thursday deploy of the video remote changed a named export.”
- Steps.
  1. Send the old shell to a browser tab. Give it a pointer to the video's mutable `latest.js` URL.
  2. Send the deploy's new bundle to that CDN URL and move the old bundle out.
  3. Send the old tab's video request to the CDN. Move the new bundle to the old shell and stop the render at the missing export.
  4. Reset with the old tab holding the old hashed URL. Put the new bundle at a different URL and move the manifest pointer there.
  5. Send the old tab to the old bundle and a fresh tab to the new bundle. Let both arrive at working routes.
- Numbers. 1.2 KB manifest and one year of immutable caching in 9.2. No timing for the exact failure moment.
- Diagram. Add to the 4.3 manifest and chunk flow.

B. `react-copy-dispatcher-miss` routes a render to one React dispatcher and its hook call to the empty dispatcher in the other copy.

Reuse the refresh-rotation race in spring, and `cache-stampede-one-refill` (hld) for the shared in-flight request pattern.

### Stills

- 4.2, duplicate React. Draw the shell renderer and the remote hook import pointing at two module instances, then at the same instance.

### Page faults

- 2.1 gives “13.6 x (1 - 0.47 x 0.55)” as 7.4 PRs/h. It gives 10.08 PRs/h. Also, 1 - 0.88^5 = 0.4723. The stated M/M/1 formula measures total time in system, including service, and batch service needs a separate model.
- 2.4 counts the federation runtime in the 34 KB shell label and separately as 8 KB. Clarify whether the size includes or excludes it.
- 5.1 says “Nothing sits in the top-right quadrant,” but Next.js Multi-Zones is at [0.66, 0.54], quadrant 1.
- 5.4 says support for three contract versions yields 28 deploys of overlap. Deploy count follows from seven days at four per day. The release policy must keep the contract stable across those deploys.
- 4.4 and 11 need independence for 0.999^6, and a separate observation or budget for 99.99% shell availability.

## case_studies/design_a_news_feed_with_infinite_scroll.md

### Clips

Reuse `offset-page-shifts` (hld, 4.1), `same-moment-post-falls-off-the-page` (backend, tied sort keys), and `idempotency-key-retry` (hld, 4.5).

**feed-back-restores-anchor** (A)
- Place 4.4, Scroll restoration on back-navigation.
- Idea. The feed must rebuild pages before it can return the reader to the same post.
- Quote. “First take control: set `history.scrollRestoration = "manual"`, because the browser's automatic restoration fires against a client-rendered document that is still one page tall and silently clamps.”
- Steps.
  1. Move the viewport down to post 37. Send its ID, position inside the row, and page cursors to the ledger as the reader opens the detail page.
  2. Move back. Send the old raw scroll offset to the one-page feed. Stop the scroll marker at the end of that short page.
  3. Bring pages 2 through 4 back. Leave the reader near the top, away from post 37.
  4. Reset to the return. Hold the scroll marker while pages 2 through 4 move into the feed.
  5. Send the anchor ID to the list, move the viewport to post 37, then shift it by the saved offset inside the row.
- Numbers. Post 37 in page 4, pages 2 to 4 restored, from 11.
- Diagram. Add to the state diagram in 4.4.

B. `feed-map-keeps-detached-rows` shows removed rows collecting in a long-lived measurement map.

### Stills

- 4.8, retained memory. Draw the reference path from the measurement map through a detached row to its subtree. Place the numeric-height map beside it.

### Page faults

- 1 says “§2 derives 1.7 MB.” 2 derives about 1.85 MB cold and 1.6 MB warm. The cold rows sum to 1,847 KB.
- 4.4 says a 24% height error over 30 rows gives 3,000 px. That needs 12,500 px total above the anchor, or about 417 px per row. The example does not give the baseline.
- 4.4 says the recovery replays the saved cursors. The code uses only their count and calls `fetchNextPage()` with the current cursor, so a changed or expired ranking session can miss the anchor.
- 8.4 and 9.1 say an expired session gives the clean duplicate metric and explain the residual duplicate rate by expiry, respectively. State which path the metric includes.

## case_studies/design_a_realtime_collaborative_editor.md

### Clips

**editor-edits-cross-in-flight** (A)
- Place 4.2, The CRDT: Identity, Ordering, and Why Tombstones Exist.
- Idea. A delete that carries the letter's identity still finds it after an insert shifts its position.
- Quote. “Bob's delete does not say "remove index 0", it says "mark item `(bob, 12)` deleted" — and that item still exists in Alice's document even though she has inserted before it.”
- Steps.
  1. Put H, A, and T in the same order on Alice's and Bob's screens.
  2. Move C from Alice's input to the start of her word, shifting H aside. Move H out of Bob's visible word and leave its deleted identity in the sequence.
  3. Send Alice's insert and Bob's delete in opposite directions. Cross the packets between screens.
  4. On Alice's screen, follow the delete to H's new position and remove H from view. On Bob's screen, place C at the start.
  5. Align both visible CAT rows. Leave each deleted H as a marker outside the visible text.
- Numbers. The race takes place within 40 ms in Intuition. The item ID is `(bob, 12)` in 4.2.
- Diagram. Add to the HAT convergence diagram. Correct the faulty index example before drawing the failure path.

**editor-reconnect-swaps-diffs** (A)
- Place 4.6, Offline, Reconnect, and the Merge That Must Not Lose Work.
- Idea. Both sides keep their edits and send each other the parts that are missing.
- Quote. “Each side says what it has, each side sends only what the other lacks, and neither side needs to know how long the other has been away.”
- Steps.
  1. Cut the connection. Move one set of typed edits into the local document and its IndexedDB copy. Move the other edits into the server's document.
  2. Restore the connection. Send the client's state vector to the server.
  3. Move the missing remote edits to the client. Send the server's state vector back with them.
  4. Move the missing offline edits from the client to the server.
  5. Join the two sets of edits in both documents. Keep the local caret linked to its original character.
- Numbers. Example in 4.6: two hours, 7,200 offline ops, about 9 KB up and 36 KB down, or about 45 KB of diffs.
- Diagram. Add to the two-way sync handshake in 4.4.

B. `deleted-paragraph-hides-an-edit` shows a remote deletion swallowing a locally edited branch, then restores the text as a new block.

### Stills

- 4.7, comment anchors. Draw comment ID links to its text range in Y.Doc and the comment body in Postgres.

### Page faults

- Intuition gives CAT and ACT from the naive index example. Deleting index 0 from CHAT gives HAT. Inserting C at index 0 in AT gives CAT.
- 4.2 claims deleting H outright would remove Alice's insert origin. The origin in that example is the start of the document. An insert anchored after H would show the missing-origin case.
- 8.2 treats equal state vectors and unequal content as proof of divergence. A delete set can arrive independently of the struct clock. Compare delete sets before classifying lag. needs source.
- 8.5 draws whole accumulated states via `encodeStateAsUpdate`, so the shuffled messages contain earlier operations repeatedly. That differs from testing arbitrary delivery of individual updates.
- 10.2 gives about four joins/s from 3,889 documents churning every 16 minutes. That implies four document opens/s. If each of 12,444 editor connections also churns every 16 minutes, it is about 13 joins/s. Define which join gets a snapshot.

## case_studies/design_a_search_and_typeahead_experience.md

### Clips

Reuse `old-answer-lands-last` (hld, 4.2). This page supplies the missing guard and is a stronger home for the shared clip. Its two packets are `rea` and `react`. The narrower query returns first, the old response overwrites it, and the fixed request guard drops the old response at the component. Reuse `cancelled-request-still-runs` (backend) for server cancellation, `combobox-virtual-focus` (4.6), and `live-region-loses-announcement` (4.8).

B. `typeahead-delays-the-request` sends each key straight to the caret while the request waits for a pause.

### Stills

- 4.4, response contract. Map normalized query, suggestion list, and truncation state to cache reuse, display, and the need for another fetch.

### Page faults

- 4.2 starts the second request after the first and says the correct results last “290ms.” If 380 ms and 90 ms are measured from their own starts, the gap is 290 ms minus the time between requests.
- 4.2 says abort releases the socket immediately and cuts server work. Check fetch cancellation, pooled connections, and whether the server and its downstream work observe cancellation. needs source.
- 4.8 calls the shown timer a “500 ms trailing throttle.” Its cleanup cancels and resets the timer on state change, so the behavior is trailing debounce.
- 1 and 8.1 target p95 below 400 ms. The cold request estimate is 16 + 200 + 250 + 40 + 35 = 541 ms. The page needs a measured overall p95 or assumptions about cache hits and tail overlap.
- 8.1 calls zero aborts proof that cancellation broke. Typing pauses, cache hits, and fast responses can leave zero requests to cancel.
- 10.4 gives $207 for 207M requests at $0.01 per 10k. The result is $207. Other rows round to $333 total from $120 + $207 + $6.

## case_studies/design_an_ai_chat_streaming_ui.md

### Clips

**chat-burst-waits-for-one-frame** (A)
- Place 4.2, Backpressure Into the DOM.
- Idea. A burst of stream events can wait in one buffer and update the visible text once on the next frame.
- Quote. “When the server flushes a buffered burst of 200 tokens in one TCP read — which happens on every reconnect replay and whenever a proxy holds a chunk — the naive version schedules 50 commits in a single tick and the frame budget is gone.” 
- Steps.
  1. Hold groups of tokens on the network path and release them together to the stream reader.
  2. Send each group from the reader into its own render task. Show the tasks pile up on the main thread ahead of a Stop click.
  3. Reset. Send the same burst to one buffer. Send only the first arrival's frame request to the scheduler.
  4. On the next frame, move the joined text from the buffer into the live message tail.
  5. Drain the buffer and move the waiting click through the main thread.
- Numbers. 200 tokens ÷ 4 per event = 50 events. One scheduled frame callback for the burst, from 4.2 and 5.2.
- Diagram. Add to the 4.2 token-buffer sequence, which also shows block formatting.

Reuse `reader-leaves-worker-keeps-writing` (backend) in 4.7, `missed-messages-after-reconnect` (hld) in 4.9, and `idempotency-key-retry` (hld) in 9.6.

B. `chat-scroll-breaks-away` leaves the reader's viewport in place while new text extends the message below it.

### Stills

- 4.4, incomplete Markdown. Show two settled blocks and one plain-text tail, with the open fence in the tail and no formatted code block until close.

### Page faults

- 2 and 4.2 mix 600 token writes with 150 four-token event writes. One parse per event scans about 150 × 151 ÷ 2 × 14.4 = 163,080 characters. The 649,080 figure is for a parse per token. Check the benchmark's actual input.
- 4.2 and 9.1 label 384 ms both p75 INP and the average Stop delay. Identify whether those are distinct measurements.
- 4.3 says “Once a markdown block is settled, it can never change.” Reference definitions can affect earlier text, and later lines can change interpretation. Define the supported subset and settlement rule. needs source.
- 4.9 calls a multiplier in [0.5, 1.5) “full jitter” and says 8 s is the cap. The shown delay can reach nearly 12 s.
- 10.2 sizes 30-minute retained deltas from concurrent streams. At 400,000 turns/day, a 30-minute interval contains about 8,333 turns on average. At 22 KB each, that is about 183 MB before replication.

## client_state_management/client_state_management.md

### Clips

Reuse `external-store-restarts-torn-render` from Context and Component Communication in 6.3.

B. `store-selector-filters-updates` sends one change to subscribed selectors and sends render work only to the consumer whose read changed. The 5 diagram covers the fan-out.

### Stills

- 6.5, Valtio. Draw the write through the mutable proxy, the immutable snapshot, and the separate read tracking proxy. Show the badge's link to `items.length`.

### Page faults

- 6.2 and 10 describe an unstable Zustand v5 selector as an extra render on every update. An uncached snapshot can also cause repeated renders without another store update. needs source.
- 6.3 says React “throws” the cached-snapshot message. Check the warning separately from the failure of an ensuing update loop. needs source.
- 14 says mutation invalidation bugs disappeared “since invalidation became a key change.” The shown key changes with URL filters. A mutation can leave that key unchanged, so the write still needs a cache update or invalidation.
- 7's render count checks: 220 × 40 = 8,800/s before, and about 6 × 40 = 240/s after.

