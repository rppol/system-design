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


## concurrent_rendering_and_transitions/concurrent_rendering_and_transitions.md
**Clips**

- **the-caret-passes-the-unfinished-tree** (A)
  - Heading: 6.1 The work loop that can stop
  - Idea: A keystroke sends the caret straight to the screen and sends the list filter through a scratch tree that React can discard.
  - Rests on: "If the keydown handler schedules an update on a higher-priority lane, the next `performWorkUntilDeadline` sees it, and the reconciler discards the half-built transition tree and renders the urgent update first."
  - Steps: 1. Send a keypress into the caret and filter lanes. 2. Move the caret onto the screen. 3. Build the next list in slices beside the old list. 4. Send another keypress through a gap between slices. 5. Drop the partial tree and move the caret again. 6. Build from the root for the last query and slide the finished list onto the screen.
  - Numbers: 9 ms for the caret, 240 ms for the filter, and 12,000 rows from §6.2. The scheduler checks its 5 ms budget between fibers in §6.1.
  - Nearest: `short-job-passes-the-long-one`. Here one keypress forks into two jobs, and the next keypress discards the long job's partial output while the old list stays visible.
- **the-save-returns-on-the-urgent-lane** (A)
  - Heading: 6.3 The async form `[19]` and the rule about `await`
  - Idea: The save keeps its pending signal across `await`, but the returned document takes the urgent lane unless it enters a transition again.
  - Rests on: "React's transition marking lives on the synchronous stack, so a `setState` after the `await` is no longer inside it."
  - Steps: 1. Send the draft out from the transition lane and raise the pending marker. 2. Let keystrokes reach the editor while the save waits. 3. Bring the reply back on a fresh stack outside the transition lane. 4. Send the document render into the urgent lane and queue keystrokes behind it. 5. Replay with an inner transition that sends the returned document into slices. 6. Let keystrokes pass between slices, then commit the document and lower the pending marker.
  - Numbers: The editor example in §7 reports a 900 ms render for a 6,000-node document.
  - Nearest: `binding-gone-when-the-late-task-runs`. Here the pending marker survives the stack change while the update loses its priority, so the reply can still block the editor.
- **one-store-two-reads-one-frame** (A)
  - Heading: 6.6 Tearing, and why `useSyncExternalStore` exists
  - Idea: A store update between two reads puts different versions on one screen, while a snapshot check sends the mixed render back before it reaches the screen.
  - Rests on: "`useSyncExternalStore` forces the read to a synchronous, consistent path and re-renders the whole tree if the snapshot changed mid-render."
  - Steps: 1. Move five counters from the store into the workbench for the header. 2. Pause the render. 3. Drop a sixth counter into the store from the socket. 4. Copy six counters to the chart and slide both sets onto one screen. 5. Replay with a snapshot check that rejects the mixed sets at the screen boundary. 6. Pull six counters for both displays and move them onto the screen together.
  - Numbers: The store goes from 5 to 6 in §6.6.
  - Nearest: `half-copied-snapshot`. Here the store changes as a whole. Two readers sample it at different times and send their results to the same commit.
- **the-hidden-tab-keeps-its-draft** (A)
  - Heading: 6.7 `<Activity>` `[19.2]`
  - Idea: Hiding a tab keeps its draft and scroll position, disconnects its update source, and lets the tab show stale data until it refreshes on return.
  - Rests on: "The subtlety to plan for: because effects unmount, a hidden panel's data goes stale silently, and its `useEffect` fetch re-runs on return."
  - Steps: 1. Put a draft and a scroll marker in the visible tab and feed queue updates into it. 2. Slide the panel behind a cover and unplug its polling connection. 3. Move new updates past the hidden panel. 4. Lift the cover to reveal the same draft, scroll marker, and old queue. 5. Reconnect the panel and carry fresh data into it.
  - Numbers: The support tool in §7 reports a return time of 4,100 ms before `<Activity>` and 40 ms after.
  - Nearest: `feed-back-restores-anchor`. Here the whole panel stays in place while its live connection stops and later restarts.

**Page faults**

- "It says nothing about a network request, a promise, or data freshness." Section 6.3 keeps `isPending` true across `await saveDraft(draft)`, even while the save is waiting.
- "The DOM mutation, the effects, the refs and the browser paint all happen in one uninterruptible commit phase." The §6.1 timeline puts `"style+layout+paint"` in a step marked `"browser, not React"`.
- "2 extra commits per interaction" conflicts with the §6.8 toggle example. It describes 2 commits total, up from 1, so the increase is 1.
- "The Profiler showed one commit per keystroke at 310 ms, all of it inside a single `ShipmentTable` component that mapped 18,000 rows inline." Ten such keystrokes account for 3,100 ms of work. The case study reports 2.9 s total CPU before the fix.
- "Switching from the map tab back to the table lost the filter and the scroll position and took 3.8 seconds to refetch." The broken example keeps `query` in `Dispatch`, which stays mounted across tab switches. The conditional children can lose their state, but the shown filter survives.

## context_and_component_communication/context_and_component_communication.md
**Clips**

- **context-wakes-the-child-through-memo** (A)
  - Heading: 6.2 Propagation: what a context change actually notifies
  - Idea: A context update reaches subscribed leaves past a memoized parent, and splitting the context keeps the update away from leaves that use only callbacks.
  - Rests on: "The subscription path does not travel through props, so the comparison `memo` performs is never asked about the context value."
  - Steps: 1. Send an unchanged prop to a memoized middle component and stop it there. 2. Send a preference update from the provider down the subscription paths. 3. Wake the consumers below the stopped middle component, including the grid. 4. Split the provider into state and callback paths. 5. Send the same update again and wake only the state readers.
  - Numbers: The settings example in §7 goes from 41 renders to 3. Adding `memo` alone leaves the count at 41 in §6.2.
  - Nearest: `broadcast-stops-at-its-own-server`. Here the update reaches a leaf through a parent that skipped rendering, and splitting the subscription changes which leaves receive it.
- **the-drawer-reuses-the-chart** (A)
  - Heading: 6.4 Composition: pass `children`, not props
  - Idea: A drawer rebuilds the chart on each render until the parent builds the chart once and passes the same element through the drawer's layout.
  - Rests on: "`Layout` re-rendering does not re-create it, so reconciliation sees the identical element and bails the subtree out."
  - Steps: 1. Slide the drawer open one increment. 2. Send a fresh chart element from the layout into the render pass and rebuild its rows. 3. Repeat as the drawer moves. 4. Replay with the chart element coming from `App` into the layout slot. 5. Move the drawer through the same increments while the same chart element passes through the slot and its rows stay in place.
  - Numbers: The 400-row dashboard goes from 60 extra renders to 0 in §6.4.
  - Nearest: `copy-keeps-the-number-and-shares-the-list`. Here repeated layout work passes the same child element through and skips the chart render.
- **each-snapshot-read-restarts-the-render** (A)
  - Heading: 6.5 Tearing and `useSyncExternalStore`
  - Idea: Returning a fresh snapshot on every read sends React around the render loop even while the store stays still.
  - Rests on: "`getSnapshot` must return a **cached reference**, and this is the sharpest trap in the API."
  - Steps: 1. Copy the cart items into a fresh tray on the render read. 2. Copy the same items into another tray for the commit check. 3. Send the render back because the trays differ. 4. Repeat while the cart stays still. 5. Move tray creation to the store's write path. 6. Send the same tray to both checks and let the render reach the screen.
  - Numbers: Two reads per illustrated attempt, from the render and pre-commit reads in §6.5. The cart has no writes during the loop.
  - Nearest: `each-read-of-the-list-gets-a-new-type-name`. Here each new reference rejects a pending commit and triggers the next read, so the reader causes its own loop.

**Page faults**

- "The auth provider that logged everyone in twice a second." The example describes a 1-second clock and one consumer re-render per second. The clock calls no login function.
- "The fixed version renders 0 consumers per tick instead of 27, because only the components that actually display the countdown subscribe to the clock." The countdown's subscribers still render on a tick. Zero applies to consumers outside the clock subscription.
- "Component renders per filter keystroke: 63 to 2, measured with the Profiler on the same interaction." The investigation and broken example say all 63 consumers render on each of 4 provider renders per keystroke. That gives 63 × 4 = 252 render calls, or 63 distinct consumers.

## effects_and_synchronization/effects_and_synchronization.md
**Clips**

- **the-theme-changes-the-toast-keeps-its-socket** (A)
  - Heading: 6.4 `useEffectEvent` `[19.2]`
  - Idea: The toast reads the current theme when it appears, so changing the theme leaves the chat connection open.
  - Rests on: "A theme toggle should not cost a 240 ms reconnect and a lost message window."
  - Steps: 1. Carry a chat message along the open socket. 2. Flip the theme and unplug the socket in the first run. 3. Drop the message into the gap while a new connection opens. 4. Replay the theme flip with the socket still open and let the message arrive. 5. On a real room change, open the new socket and pass the current theme to its connection toast.
  - Numbers: The unnecessary reconnect takes 240 ms in §6.4 and §7.
  - Nearest: `missed-messages-after-reconnect`. Here a cosmetic input causes the gap, and moving its read to the toast keeps the original connection open.
- **the-tooltip-moves-before-the-frame-leaves** (A)
  - Heading: 6.5 Effect timing
  - Idea: Measuring before paint keeps the tooltip's first position inside the browser and sends only its corrected position to the screen.
  - Rests on: "With `useLayoutEffect` the intermediate position is never composited."
  - Steps: 1. Move the pointer to an anchor with room above it. 2. Place the tooltip below the anchor and send that frame to the screen. 3. Measure the tooltip, move it above, and send a second frame. 4. Replay with the first frame held before paint. 5. Measure and move the tooltip above the anchor, then release the corrected frame.
  - Numbers: One visible intermediate frame with `useEffect`, about 16.7 ms at 60 Hz.
  - Nearest: `button-moves-between-screenshot-and-click`. Here moving the measurement across the paint boundary decides whether the first position ever reaches the screen.
- **deleting-the-tree-reverses-cleanup-order** (A)
  - Heading: 6.8 Cleanup ordering
  - Idea: A dependency change disconnects child before parent and reconnects both after cleanup, while deleting the subtree disconnects parent before child.
  - Rests on: "Inside each pass the walk is depth-first, and the direction depends on why the effect is running:"
  - Steps: 1. Connect the child and then the parent to source 1. 2. Switch to source 2 and pull the child's old plug. 3. Pull the parent's old plug before moving either plug to source 2. 4. Connect the child and then the parent to source 2. 5. Delete the subtree and pull the parent's plug before the child's.
  - Numbers: One parent, one child, and dependency IDs 1 and 2 from the §6.8 trace.
  - Nearest: `last-opened-closes-first`. Here the same pair disconnects in opposite orders on a dependency change and on deletion.

**Page faults**

- "Cleanups run child-first, and all of them finish before any setup runs, also child-first." The §6.8 deletion trace gives `"parent cleanup 2, child cleanup 2"`.
- "Drop the `return`, and 12 room switches during a session leave 12 open WebSockets, all pushing into the same `setMessages`, so every message appears 12 times." The initial mount opens 1 socket. Twelve switches without cleanup leave 1 + 12 = 13. The sockets also subscribe to rooms, so 13 open sockets do not imply 13 copies of each message.
- "A 12 ms layout effect on a list of 200 rows drops that frame outright." At 60 Hz the frame budget is about 16.7 ms. The effect alone leaves about 4.7 ms. The §10 example adds React's commit work to go over budget.
- "After 10 switches: 10 handlers." The `didInit` guard in the shown code returns on each switch after the first setup, leaving 1 handler. Without the guard or cleanup, 10 switches after mount would leave 11.
- "With it on, defect 2 fails on the very first mount, since the double invocation leaves two live subscriptions where there should be one." The fixed code immediately above calls `sub.unsubscribe()` between setups, leaving 1 subscription.

## fiber_and_reconciliation/fiber_and_reconciliation.md
**Clips**

- **ben-inherits-adas-checkbox** (A)
  - Heading: 6.7 Why index-as-key corrupts state
  - Idea: Deleting the first record slides new record names into fixed row slots, leaving Ada's checked box behind for Ben to inherit.
  - Rests on: "React deleted the **last** fiber and re-labelled the first two, because with index keys, key 0 means "the row at position 0" rather than "Ada"."
  - Steps: 1. Put three name cards into three row slots and check Ada's box in the first slot. 2. Remove Ada's card. 3. Slide the other cards up over the fixed slots and drop the last slot. 4. Show Ben in the checked slot. 5. Replay with each slot attached to its record ID, so Ada's card and checkbox leave together and Ben moves with his own box.
  - Numbers: Three rows become two in §6.7. The first slot has key 0. Ada and Ben are the §10 example.
  - Nearest: `survivors-move-down-and-ids-point-elsewhere`. Here the slots keep their DOM state as the records slide across them. Stable keys make each slot move with its record.
- **a-lane-mark-goes-up-before-work-comes-down** (A)
  - Heading: 6.8 Lane arithmetic
  - Idea: An update marks the path from its leaf to the root, then the render follows only branches marked for the selected lane.
  - Rests on: "When you call `setState`, React picks a lane from the current update context, ORs it into `fiber.lanes`, then walks `return` pointers to the root ORing it into every ancestor's `childLanes`."
  - Steps: 1. Place updates of two colors on leaves in different branches. 2. Carry each color up its parent links to the root. 3. Send the render cursor down with one color selected. 4. Stop it at the mouth of the branch that holds only the other color. 5. Follow the matching path to its leaf, then switch colors on the next pass and take the other branch.
  - Numbers: 31 bits in the lane set from §4.3. Section 5 gives a path of about 12 fibers in a 5,000-fiber tree. Two colors illustrate separate lanes.
  - Nearest: `sums-climb-the-tree-then-walk-back-down`. Here the marks go up so the next walk can skip whole branches, including a branch with pending work in a different lane.

**Page faults**

- "Commit is a single pointer swap: `root.current = finishedWork`." Section 6.9 places DOM mutation before the swap and ref attachment and layout effects after it.
- "The second pass runs only on a genuine reorder or a mid-list removal." Inserting `X` into `A B C` to make `A X B C` also causes a key mismatch at `B`, with the old remainder still to match.
- "React marks a *minimal* set of moves" conflicts with the rule that marks any old index below `lastPlacedIndex`. For `A B C` to `C A B`, the old indices arrive as `2, 0, 1`, so the rule marks `A` and `B`. Moving `C` to the front takes one move.
- "the typed text appeared in the row above." With index keys, the note stays in the third DOM slot. After the first record is removed, the old fourth shipment occupies that slot and inherits the note.
- "A commit that changes one leaf in a 5,000-fiber tree visits only the fibers on the path from the root to that leaf, because every sibling branch fails the mask test, which matches what the list gave." The shown loop visits sibling roots to test their masks. It skips their descendants.

## forms_and_validation/forms_and_validation.md
**Clips**

- **one-keystroke-visits-forty-fields** (A)
  - Heading: The keystroke render cost
  - Idea: A controlled form sends each keystroke through React, while an uncontrolled form keeps it in the input until submit.
  - Rests on: "A controlled input is one whose `value` prop comes from React state, so React must re-render to show the character that was just typed."
  - Steps: 1. Send the typed letter from the input to React state. 2. Fan render work out from the form to every field. 3. Send the letter back to the edited input. 4. Repeat on the uncontrolled side and let the letter land directly in the input. 5. Press Submit and gather the values from all the inputs into `FormData`.
  - Numbers: The page measures 41 renders for the controlled form with 40 fields and zero per keystroke for the uncontrolled form. At 9 keystrokes per second and 11-14 ms per commit, that is 99-126 ms per second.
  - Nearest: `the-caret-passes-the-unfinished-tree`. Here render work fans out from a single edit, and the DOM holds the values for a later bulk read.

- **focus-jumps-from-submit-to-summary-to-field** (A)
  - Heading: What a failed submit must actually do
  - Idea: A failed submit moves focus to the error summary, whose links take the user to the fields they need to fix.
  - Rests on: "On a failed submit, render a container at the top of the form, give it `tabIndex={-1}`, and move focus to it."
  - Steps: 1. Move focus down the form to Submit. 2. Fail validation and collect the field errors at the top. 3. Jump focus from Submit to the summary. 4. Activate one summary link and move focus to its input. 5. Fix the input and remove its entry from the summary.
  - Numbers: The government-service example has 3 invalid fields. `tabIndex={-1}` lets code focus the summary without adding a Tab stop.
  - Nearest: `virtual-grid-loses-focus`. Here focus follows a deliberate two-hop path from a failed action to a list of errors and then to the chosen input.

- **back-moves-the-step-and-keeps-the-answers** (A)
  - Heading: 6.8 Wizards, durability and autosave
  - Idea: Browser history moves between steps while a saved draft feeds answers back into the form.
  - Rests on: "Put the step in the URL and the answers in a draft."
  - Steps: 1. Type on step 2 and copy the answers into tab storage after a pause. 2. Advance and push step 3 into browser history. 3. Press Back and bring step 2 into view with its answers. 4. Reload and clear the in-memory form. 5. Rebuild step 2 from the URL and refill its inputs from storage.
  - Numbers: The example saves after a 500 ms pause. Steps 2 and 3 are illustrative steps in the page's 6-step wizard.
  - Nearest: `feed-back-restores-anchor`. Here history selects a step, while a separate draft restores the answers even after a reload.

**Page faults**

- "A form doing custom validation should also carry `noValidate` so the browser's own bubble does not fire first and fight the React error, while the inputs keep `required` and `type="email"` for the no-JS path." The shown form renders `noValidate` in the HTML. It suppresses native submit validation with JavaScript off too.

## hooks_rules_and_the_hook_model/hooks_rules_and_the_hook_model.md
**Clips**

- **the-skipped-update-takes-the-tail-with-it** (A)
  - Heading: The update queue and why `baseQueue` exists
  - Idea: When an urgent render skips an earlier update, React saves the starting state and replays both updates in their original order.
  - Rests on: "The next render at the lower priority starts from `baseState` and replays the whole tail in order."
  - Steps: 1. Queue a slow `+1` and then an urgent `×2` against state 10. 2. Send `+1` to the replay queue and save 10 beside it. 3. Apply `×2` on the urgent path and show 20. 4. Copy `×2` behind `+1` in the replay queue. 5. Feed 10 through both updates and send 22 to the screen.
  - Numbers: `+1` comes from §6.4. The starting 10 and `×2` are illustrative. The urgent pass gives `10 × 2 = 20`. Replay gives `(10 + 1) × 2 = 22`. Applying the skipped update to 20 would give 21.
  - Nearest: `the-caret-passes-the-unfinished-tree`. Here the urgent update goes through twice, and the second pass puts the skipped update back ahead of it.

- **the-timer-keeps-sending-the-first-answer** (A)
  - Heading: A stale closure, one interval, forever
  - Idea: A live interval can keep sending an answer from its first render until it sends an updater that uses the pending state.
  - Rests on: "The interval fires 60 times a minute and writes `1` every time."
  - Steps: 1. Copy the initial `0` into the interval callback. 2. Send a `1` to React on the first tick and show it. 3. Send another `1` on each tick and stop each at the equality check. 4. Switch the callback to send a `+1` updater. 5. Feed the pending count into each updater and pass the new totals to the display.
  - Numbers: The example starts at 0 and ticks every 1,000 ms, or 60 times per minute. The broken callback sends 1 each time. The fixed callback produces 1, 2, and 3 on the first three ticks.
  - Nearest: `the-theme-changes-the-toast-keeps-its-socket`. Here a timer sends repeated updates that hit an equality check, then sends operations for React to apply to pending state.

**Page faults**

- "Production React performs no order check at all; the two order warnings are development-only." Section 6.3 shows that the two hook-count errors survive minification. The hook-type order warning is development-only.
- "Name it `getToggle` and every call inside it is reported as a violation; name a plain helper `useFormatDate` and the linter stops checking that its callers obey the rules." Section 10 says a `useX` name on a plain helper makes the linter enforce hook rules at its call sites.
- "The bailout only applies when the queue was empty, which is why the *second* `setCount(0)` in the same handler still schedules work even though the first one bailed." The shown check tests pending lanes. An eager bailout leaves those lanes empty, so the second identical call can bail too.
- "Header count: frozen at 1 to advancing every 30 seconds, matching the row count exactly." The fixed code adds one to the header per timer tick and adds one row per WebSocket message. It caps the rows at 500 and clears them on a region switch. Neither path keeps the counts equal.

## meta_frameworks_and_routing/meta_frameworks_and_routing.md
**Clips**

- **one-photo-url-opens-two-ways** (A)
  - Heading: 6.3 Parallel and intercepted routes: the modal-URL problem
  - Idea: A photo link opens over the mounted feed during in-app navigation and fills the page when opened directly.
  - Rests on: "A client-side navigation from the feed matches the intercepting route and renders the modal over the still-mounted grid; a hard load of the same URL finds nothing to intercept and renders the full page."
  - Steps: 1. Scroll the feed and select a photo. 2. Push its URL into browser history and slide the photo into the modal slot over the grid. 3. Press Back and lift the modal off the grid at the same scroll position. 4. Open the same URL in a fresh tab. 5. Send it to the full-page route and let the photo fill the screen.
  - Numbers: One photo URL takes two paths. In the file tree, `(..)` reaches one route level up.
  - Nearest: `feed-back-restores-anchor`. Here the same URL visibly opens in two forms depending on how the browser reaches it.

- **hover-sends-queries-before-the-click** (A)
  - Heading: 7. Real-World Examples
  - Idea: Link prefetches can start database queries in the proxy before the user chooses a page.
  - Rests on: "Prefetching made it worse: hovering a nav item triggered a prefetch, which ran the proxy, which ran the query."
  - Steps: 1. Move the pointer over a link and send a prefetch to the proxy. 2. Send a lookup from the proxy to the database. 3. Repeat across the links, then click only one. 4. Replay with a cookie check in the proxy and let the prefetches pass without a database trip. 5. Send the permissions query from the Server Function when the user takes the action that needs it.
  - Numbers: The example has roughly 9 prefetches at 60 ms each, or 540 ms of total database work. The replacement proxy check takes 0.4 ms per call.
  - Nearest: `n-plus-one-round-trips`. Here speculative requests start work for destinations the user may never open.

**Page faults**

- "It works, and it drags every route below it into the client bundle with no warning at all." The shown layout imports `ThemeProvider` and receives route content as `children`. The page's own fix passes `children` through a client provider while keeping them on the server. The import graph sets that boundary.
- "Navigation between two shipment pages: 1.9 s to 240 ms, because three serial queries became one." The reported drop is 1,660 ms. Removing the 340 ms query and reducing the 62 ms lookup to 0.4 ms accounts for about 402 ms. The given query timings leave about 1,258 ms unexplained.

## react_architecture_and_antipatterns/react_architecture_and_antipatterns.md
**Clips**

- **moving-files-leaves-the-imports-attached** (A)
  - Heading: One change, two blast radii
  - Idea: Moving files into feature folders leaves the same change paths until the code replaces the imports that cross those boundaries.
  - Rests on: "The folders were right and the graph was unchanged."
  - Steps: 1. Move checkout and search files into separate folders while keeping their import lines attached. 2. Change checkout's internal reducer and follow the import line to a break in search. 3. Run lint and stop the line at checkout's boundary. 4. Reconnect search through checkout's public hook and move the shared formatter into `shared/`. 5. Repeat the reducer change and keep its effects inside checkout.
  - Numbers: The case study found 12 deep imports. It reports 4 moves to `shared/`, 6 duplications, and 2 that led to a feature merge. `4 + 6 + 2 = 12`.
  - Nearest: `import-walks-around-the-check`. Here moving files leaves the old connections intact, and the fix changes where those connections end.

- **the-client-build-follows-imports** (A)
  - Heading: 6.3 The client/server boundary as the primary seam
  - Idea: Moving `"use client"` to the interactive leaf keeps large dependencies used for server rendering out of the browser bundle.
  - Rests on: "The interactive stepper is 4 KB; the summary that renders it is not client code at all."
  - Steps: 1. Start at a client entry and follow its imports into a browser bundle. 2. Lift a currency table into that bundle along an import path. 3. Move the client entry to the stepper and walk the imports again. 4. Leave the table beside the server summary and send the stepper code to the browser. 5. Send the rendered prices and the stepper's inputs to the browser.
  - Numbers: §6.3 gives 210 KB for the currency table and 4 KB for the stepper. These are individual sizes. The case study reports a 400 KB total reduction, from 540 KB to 140 KB.
  - Nearest: `one-file-adds-a-whole-app`. Here the directive changes which import paths cross into the browser while both sides still contribute to one screen.

- **two-routers-write-one-click-twice** (A)
  - Heading: 6.5 Incremental migration
  - Idea: When both routers push the same navigation, Back walks over a duplicate entry before it returns to the previous screen.
  - Rests on: "Two produce duplicate entries and a back button that needs two presses."
  - Steps: 1. Click a link in the nested app. 2. Have each router push the destination onto the browser history stack. 3. Press Back once and land on the duplicate with the same screen still visible. 4. Press Back again and return to the previous screen. 5. Replay with only the outer router writing browser history and return in one press.
  - Numbers: Two browser-history writers produce two entries in the page's failure example. One writer produces one entry for the same navigation.
  - Nearest: `feed-back-restores-anchor`. Here Back steps through an extra history entry before the browser can restore the previous screen.

**Page faults**

- "Only `index.ts` is importable from outside." The workspace package example also exposes `./client`, which resolves to `./src/index.client.ts`.
- "The bundle report traced 310 KB of the 540 to one `\"use client\"` on `app/(dashboard)/layout.tsx`, added eleven months earlier to silence a `createContext is not a function` error, and 90 KB more to `features/checkout/index.ts` re-exporting a client-only stepper, which made the whole barrel client code for the server route importing a type from it." The shown `export type { CartLine } from "./types";` is erased. A type-only import creates no runtime edge that can pull in the stepper.

## react_fundamentals_and_the_render_model/react_fundamentals_and_the_render_model.md
**Clips**

- **the-scroll-reaches-the-old-last-row** (A)
  - Heading: 6.7 Automatic batching and `flushSync`
  - Idea: A scroll command reaches the old last row if it runs before React inserts the new row.
  - Rests on: "Use it for scroll-into-view after an insert, for measuring a just-rendered node, and for printing."
  - Steps: 1. Send a new row to React's queue. 2. Send the scroll command to the DOM, where it finds the old last row. 3. Insert the new row below the scroll target. 4. Replay with `flushSync`, moving the new row into the DOM first. 5. Send the scroll command to the new last row.
  - Numbers: One insert and one scroll per run, from `addRow`.
  - Nearest: `the-tooltip-moves-before-the-frame-leaves`. The scroll command picks a different DOM node when the insert moves ahead of it.

- **the-index-builds-again-and-goes-in-the-bin** (A)
  - Heading: 14. Case Study
  - Idea: An eager initializer rebuilds the tax index on each render and throws away every copy after the first.
  - Rests on: "`buildTaxIndex(taxRules)` is an ordinary call evaluated before `useState` ever runs, so it executed on every render and its output was thrown away after the first."
  - Steps: 1. Feed the tax rules into the builder. 2. Put the first finished index into state. 3. Send another render through the builder and drop its finished index into the bin. 4. Replay with the builder passed to `useState` as a function. 5. Let the next render take the saved index straight from state.
  - Numbers: The case study reports 340 calls per session before the fix and 1 after.
  - Nearest: `each-snapshot-read-restarts-the-render`. Here renders trigger repeat work and discard its output. In the snapshot clip, the fresh output triggers the repeat renders.

**Page faults**

- "Mount time: **412 ms to 34 ms**." The fix still builds the same index once at mount. The page puts that call at 380 ms, so it cannot fit inside a 34 ms mount under the same conditions.
- "Rows walked per delete dropped from 40 re-labelled fibers to 1 deletion." Deleting one row still leaves 39 siblings to match. One deletion counts DOM changes, while 40 counts fibers visited.
- "With a module-level counter the client starts at 0 again while the server ended at 11, so every `htmlFor` mismatches and React logs a client hydration warning and re-renders the subtree from scratch." Both passes produce 0 through 11 if they start at 0 and render the inputs in the same order.
- "Three setters in one handler cost one render and one commit, not three." The `save` example puts its three setters on different sides of two `await`s. If both waits let React flush, the handler can produce three commits.

## react_performance_and_profiling/react_performance_and_profiling.md
**Clips**

- **find-stops-at-the-rendered-rows** (A)
  - Heading: 6.6 List virtualization
  - Idea: Browser Find misses an off-screen ticket because the virtual list has yet to put that row in the DOM.
  - Rests on: "Ctrl-F cannot match text that is not in the DOM."
  - Steps: 1. Slide a window over the ticket list and send only its rows to the DOM. 2. Send Browser Find through those rows and watch it pass the missing ticket's position. 3. Send the same query through the list's own search and pull the matching record from the full list. 4. Move the window to that record and mount its row.
  - Numbers: The example renders 22 of 8,000 rows. It uses item 4,100 as an off-screen target.
  - Nearest: `virtual-grid-loses-focus`. This clip follows a search that cannot reach a row that has yet to mount.

- **the-child-download-waits-for-the-parent** (A)
  - Heading: 6.7 Code splitting
  - Idea: A nested lazy import makes the browser wait for a parent module to reveal the next download.
  - Rests on: "The child's `import()` cannot begin until the parent chunk has arrived and rendered."
  - Steps: 1. Send the first request on navigation. 2. Open the returned module and send the child request it reveals. 3. Open the child to release the third request. 4. Replay with the imports hoisted and send all three requests together. 5. Fit the returned chunks into the same page.
  - Numbers: Section 10 gives three downloads totaling 180 KB on a 290 ms link. Serial loading takes 910 ms and parallel loading takes 340 ms.
  - Nearest: `hover-sends-queries-before-the-click`. Here the navigation starts both runs. Moving the import calls removes the wait between downloads.

**Page faults**

- "Same total jank, same user complaint, completely different fix." The given totals are 47 × 3 ms = 141 ms and 1 × 280 ms = 280 ms.
- "Memoization only addresses the first." Section 7 says one `useMemo` fixed the 288 ms `<RouteMap>` computation, an example of the second cost.
- "`<Activity>` `[19.2]` keeps a hidden subtree's state without paying its render cost." Section 6.5 says hidden updates still render at the lowest priority.
- "any click in it records an INP of at least that." A click 470 ms into a 480 ms hydration task has 10 ms of that task left to wait. The task length alone gives no 480 ms lower bound.

## refs_and_focus_management/refs_and_focus_management.md
**Clips**

- **the-portal-click-looks-outside** (A)
  - Heading: 6.7 Portals, and the event path that surprises everyone
  - Idea: A click inside a portaled menu belongs to the React parent but falls outside the DOM container checked for dismissal.
  - Rests on: "`containerRef.current.contains(e.target)` is `false` for a click inside your own portal, so the overlay closes on its own content."
  - Steps: 1. Move the menu beyond its clipping container and keep its link to the React parent. 2. Send a click into a menu option. 3. Trace the React path back to the parent and the DOM path past the old container. 4. Let the outside check dismiss the menu. 5. Replay with the portal node included in the check and let the option receive the selection.
  - Numbers: One portal and two ancestry paths, from section 6.7.
  - Nearest: `event-climbs-and-prints-twice`. Here two trees give the same click different ancestors, and one path leads to a false dismissal.

- **the-dialog-returns-focus-to-its-opener** (A)
  - Heading: 6.8 Focus management
  - Idea: A dialog holds keyboard focus while open and uses a saved opener to return focus to the row on close.
  - Rests on: "It does not restore focus reliably across every browser and framework combination, so store and restore it yourself."
  - Steps: 1. Move focus from a row button into the dialog. 2. Tab through the dialog and wrap back to its first control. 3. Close it and let focus fall to `body`, then Tab into the top navigation. 4. Replay and save the row button before opening. 5. On close, send focus to that button and Tab to the next control.
  - Numbers: The case study reports a drop from 31 Tab presses to 1 on the median row.
  - Nearest: `focus-jumps-from-submit-to-summary-to-field`. Here focus loops through a temporary layer and returns to the control that opened it.

- **each-write-makes-the-next-read-wait** (A)
  - Heading: 4.3 Measuring strategies, cheapest correct answer first
  - Idea: Mixing size reads and layout writes makes the browser rebuild layout between rows.
  - Rests on: "The anti-pattern that makes all of these matter is **layout thrashing**: reading a geometry property, writing a style, then reading again inside one loop."
  - Steps: 1. Send the first size read to layout and bring back the measurement. 2. Apply a style write that invalidates layout. 3. Hold the next read while the browser rebuilds layout, then repeat down the rows. 4. Replay with all the reads first so they share one layout. 5. Send the writes as a batch.
  - Numbers: The production profile in section 4.3 gives 40 rows, 96 ms for interleaved reads and writes, and 3 ms for batching.
  - Nearest: `the-tooltip-moves-before-the-frame-leaves`. Here writes force repeated layout work, and moving the reads together removes those repeats.

**Page faults**

- "Render runs before the DOM node exists, so on the first render `ref.current` is `null` for every ref." Section 6.1 initializes `useRef(0)`, whose first `current` is `0`.
- "A concise arrow as a ref callback." Section 10 rejects `ref={(node) => (myRef.current = node)}`, while section 6.4 calls the same assignment form fine.
- "Storing `document.activeElement` before `showModal()` and calling `.focus()` in `onClose` was 2 lines and removed 13 minutes of keypresses from a daily task." The stated traversal cost is 60 × 14 seconds = 840 seconds, or 14 minutes. A 13-minute saving would leave about a minute of keypresses, which the example does not account for.

## rendering_strategies_hydration_and_seo/rendering_strategies_hydration_and_seo.md
**Clips**

- **the-click-moves-its-boundary-to-the-front** (A)
  - Heading: 6.4 Selective and progressive client hydration
  - Idea: A click on server-rendered Filters moves that boundary ahead of Reviews and reaches its handler after hydration.
  - Rests on: "*Selective* client hydration: if the user clicks inside a subtree that is not yet hydrated, React records the event, **prioritises that boundary ahead of the queue**, hydrates it, and replays the event into the freshly attached handler."
  - Steps: 1. Paint Filters and Reviews from the server HTML. 2. Queue Reviews ahead of Filters for hydration. 3. Park a click on the unhydrated filter. 4. Move Filters ahead of Reviews and attach its handler. 5. Replay the parked click into that handler.
  - Numbers: The snippet shows three Suspense boundaries. The clip follows two of them and one click.
  - Nearest: `suspense-widgets-arrive-separately`. Here both widgets are already visible when a click changes which one gets its handler first.

- **one-mismatch-replaces-the-list** (A)
  - Heading: 6.3 Client hydration mismatches
  - Idea: One text mismatch can make React replace the whole list inside the nearest Suspense boundary.
  - Rests on: "It logs the error, then **discards the server HTML for the nearest Suspense boundary and re-renders that whole subtree on the client**."
  - Steps: 1. Paint the server's list inside its boundary. 2. Bring in the client's expected rows and match them to the painted nodes. 3. Stop at the first timestamp that differs. 4. Lift out the whole list and leave the surrounding page in place. 5. Insert the list built by the client.
  - Numbers: Section 7 reports 40 rows in the replaced list and a CLS rise from 0.02 to 0.24.
  - Nearest: `one-store-two-reads-one-frame`. Here React removes DOM that the user has already seen.

- **the-next-link-opens-the-rest-of-the-feed** (A)
  - Heading: Pagination and infinite scroll.
  - Idea: A real next-page link gives a crawler a path through the feed while the browser can use that same link to append rows.
  - Rests on: "Content past page one is invisible unless real URLs exist behind the interaction."
  - Steps: 1. Send the first page to a browser and a crawler. 2. Scroll the browser past the sentinel so more rows join its list. 3. Let the crawler reach the end of the first page with no link to follow. 4. Replay with a next-page anchor and let the crawler follow it to the next document. 5. Intercept the same link in the browser and append those rows in place.
  - Numbers: The jobs-board example reports 43 of 61,000 listings indexed before the change and 48,000 after paginated URLs and a sitemap shipped.
  - Nearest: `one-photo-url-opens-two-ways`. Here the link lets a crawler discover more documents while the browser joins their records into one list.

**Page faults**

- "**CSR's TTFB is the best in the table and its LCP is the worst**". CSR is 40-80 ms. SSG, ISR hits, and PPR are 20-50 ms.
- "**every row's "Interactive" column is within 1.4 s of every other**". The full span is 4.6 s for CSR minus 2.2 s for SSG or ISR, which gives 2.4 s.
- "INP at 2.0 s -> the tap is queued behind script execution, reported over 1,000 ms". The timeline's sequential times add up to 290 + 640 + 480 + 18 = 1,428 ms. It leaves 1,672 ms unexplained before the claimed 3.1 s finish. By the given durations, script execution has ended by 2.0 s.
- "Suppressed at a wrapper it hides real structural mismatches beneath it." The same section says suppression applies to that element's own text and attributes. It does not reach descendants.
- "Four boundaries, four independent client hydration units." The snippet shows three Suspense boundaries. `ProductHeader` sits outside them.
- "A crawler that does not execute JavaScript sees exactly your first byte." Section 6.8 sends crawlers complete HTML through `onAllReady`.
- "`didError` reflects only the errors that happened before the shell flushed." The shown `onError` also sets `didError` after the flush. The status already sent is what stays fixed.
- "A date formatted during server rendering cost 208 KB of duplicated work on every page load". The case study attributes the 208 KB difference to Server Component conversion. The bundle fell from 386 KB to 178 KB. No byte count is given for the mismatch recovery.

## server_components_and_server_functions/server_components_and_server_functions.md
**Clips**

- **server-output-fills-a-client-slot** (A)
  - Heading: 6.5 Composition patterns
  - Idea: The server builds the order list and sends the finished element into a browser-controlled collapsible panel.
  - Rests on: “It can, however, *render* one that was handed to it as a prop.”
  - Steps: 1. Orders move from the database to `OrderList`. 2. `OrderList` builds the rows on the server. 3. The rows cross to the panel's `children` slot while the list code stays on the server. 4. The browser loads the panel code. 5. A click opens the panel and moves the rows into view.
  - Numbers: The example requests up to 25 orders with `take: 25`.
  - Nearest: `the-drawer-reuses-the-chart`. Here, finished content crosses the network into a wrapper whose code ships separately.

- **one-form-two-return-paths** (A)
  - Heading: 6.6 Server Functions, `useActionState`, `useFormStatus`, `useOptimistic`
  - Idea: Both versions of a form reach the same Server Function, then one response patches the form while the other replaces the document.
  - Rests on: “`useActionState`'s third argument, a `permalink`, tells React which URL the no-JS path should land on.”
  - Steps: 1. The same form arrives in two browsers. 2. One browser's script is still downloading. 3. Both submit, sending the action reference and fields to the same function. 4. The running React app slots the response into the form and keeps the surrounding page in place. 5. The other browser replaces the document with the response at the permalink.
  - Numbers: Section 6.6 gives a 1.2 to 2.5 s gap between first paint and interactivity.
  - Nearest: `checkout-return-and-webhook`. Here, both requests leave from the form, and the difference is how each browser applies the response.

- **the-captured-row-makes-a-round-trip** (A)
  - Heading: 7. Real-World Examples
  - Idea: A Server Function carries its captured row to the browser and back, then a replay shows how carrying the ID lets the server read the row locally.
  - Rests on: “The bound arguments carried `costBasis` and `supplierId` into the browser on every render of the page.”
  - Steps: 1. A product row moves from the database to the server renderer. 2. The renderer packs the row beside the action reference. 3. The packet crosses to the browser and waits behind the button. 4. A click sends it back to the function. 5. Replay with only the ID crossing both ways. 6. The function uses the returned ID to read the row from the database.
  - Numbers: The pricing example gives 41 KB of bound arguments per card before the change and 60 bytes after it.
  - Nearest: `payload-copies-itself-into-every-message`. Here, the initial page sends the data out so a later call can carry it back.

**Page faults**

- “The bundle was four times too large because one file was on the wrong side of a module boundary, and the security hole existed because a function's visibility in the UI was mistaken for its reachability on the network.” The reported sizes give 612 ÷ 108 ≈ 5.67.
- “It works, and it converts the entire subtree to client code with no warning.” Section 6.5 shows why the component tree is too broad a claim. `Providers` receives `children` from the server layout without importing them.

## server_state_and_data_fetching/server_state_and_data_fetching.md
**Clips**

- **the-cache-keeps-data-after-it-goes-stale** (A)
  - Heading: 6.2 `staleTime` and `gcTime` are different clocks
  - Idea: A cached row can lose its fresh status, wait on the shelf after its last viewer leaves, and still reach the screen before a new response.
  - Rests on: “`gcTime` answers *how long is this data kept after nobody is looking*.”
  - Steps: 1. A response fills the cache and sends a row to the screen. 2. The last viewer leaves and starts the eviction clock. 3. The freshness clock expires while the row stays on the shelf. 4. On one replay, the viewer returns before eviction, gets the old row, and sends a refresh in the background. 5. On another, the row drops out before the viewer returns, so the screen waits for the next response.
  - Numbers: The example uses 30 s from the fetch for freshness and 5 min from the last observer leaving for eviction.
  - Nearest: `the-hidden-tab-keeps-its-draft`. Here, separate clocks govern when a shared response can be reused and when it leaves memory.

- **six-views-follow-one-entity** (A)
  - Heading: 6.5 Normalized caching and fragment colocation
  - Idea: The cache pulls copies of the same entity out of separate responses and gives each view a link to one record.
  - Rests on: “A normalized cache splits every response into entities keyed by type and id, stores each once, and rebuilds responses from the graph.”
  - Steps: 1. Six responses carry the same user into six view slots. 2. Pull each user card out of its response. 3. Stack the matching cards into one `User:42` record and route each slot to it. 4. A rename response lands on that record. 5. The updated name travels down the links to all six views.
  - Numbers: Six views and the `User:42` example come from §4.2.
  - Nearest: `equal-strings-end-up-sharing-one-array`. Here, a write to the shared record reaches all the views that read it.

- **a-saved-copy-returns-after-a-failed-like** (A)
  - Heading: 6.3 Mutations, invalidation and optimistic rollback
  - Idea: A like stops an old refresh, parks a copy of the cache entry, and restores that copy if the write fails.
  - Rests on: “Without `cancelQueries`, a refetch that started before the click lands after the optimistic write and overwrites it with the old value.”
  - Steps: 1. Start a refresh and hold its reply on the wire. 2. Click Like, send the write, and put a heart on screen. 3. In the broken run, the old reply lands and sweeps the heart away. 4. Replay with cancellation stopping that reply and a copy of the old entry going into a reserve slot before the heart appears. 5. The write fails and the saved copy returns to the screen. 6. A final refresh asks the server for its value.
  - Numbers: The example adds 1 like. The page gives 8 ms for the optimistic display and 240 ms for the round trip.
  - Nearest: `old-answer-lands-last`. Here, an old read crosses a write, and a saved copy restores the screen when the write fails.

**Page faults**

- “The trap is that suspending components nested inside each other serialize, which is §6.7.” Section 6.7 covers codegen. Section 6.8 covers waterfalls.
- “An inactive entry is still in memory, so navigating back renders instantly from cache while a refetch runs behind it.” The same section says a fresh entry serves the cached value with zero requests. The stated refetch applies to a stale entry.
- The case study labels `setQueryData` as “detail, no refetch”, then invalidates `["orders"]`. The detail key is `["orders", "detail", id]`, so the prefix also refetches that detail when it is mounted.

## styling_and_design_systems/styling_and_design_systems.md
**Clips**

- **the-rule-misses-the-head** (A)
  - Heading: 6.1 The collision, precisely
  - Idea: A rule found during a late render misses the head that has already left, while a compiled stylesheet can start loading with the first chunk.
  - Rests on: “A streamed response flushes in chunks and the `head` goes out first.”
  - Steps: 1. The server sends the head and first HTML chunk to the browser. 2. A later component produces a style rule. 3. The rule reaches the server's flush point after the head has gone. 4. Replay with the build putting that rule into a CSS file. 5. The first chunk carries the link, and the browser starts fetching the CSS while the rest of the HTML travels.
  - Numbers: The overview uses chunk 7 for the late rule. Section 6.1 puts the compiled CSS link in chunk 1.
  - Nearest: `suspense-widgets-arrive-separately`. Here, the first departure closes a place where a later rule could have gone.

- **the-theme-choice-stops-the-parser** (A)
  - Heading: 6.5 Theming, and the flash that React cannot fix
  - Idea: The head script holds the parser before the body until the saved theme reaches the document.
  - Rests on: “`document.documentElement.dataset.theme` has to be set before the browser's first paint.”
  - Steps: 1. In the first run, the body moves through the parser and a white page reaches the screen. 2. The React bundle arrives and the saved dark choice moves from storage to the document. 3. The screen repaints dark. 4. Replay with the head script holding the parser at the body entrance. 5. The dark choice reaches the document and the parser releases the body into its first paint.
  - Numbers: Section 6.5 gives roughly 120 ms for first paint and 430 ms for hydration. The gap is about 310 ms. The inline script is about 380 bytes.
  - Nearest: `the-tooltip-moves-before-the-frame-leaves`. Here, the parser waits for a stored preference before it reaches the body.

- **the-merge-drops-the-default-colour** (A)
  - Heading: 6.6 Composition: merge order, variants, and slots
  - Idea: Two background classes can reach the element in one order and paint in another, so merging drops the default before the browser sees it.
  - Rests on: “`tailwind-merge` fixes it by understanding which utilities conflict and removing the loser from the string entirely:”
  - Steps: 1. Send default blue and padding classes from `Badge`, then red from the caller. 2. Join all three on the element. 3. Apply the matching stylesheet rules in source order, with blue painting over red. 4. Replay through `twMerge`, which sends blue out of the class list and leaves padding in place. 5. Red reaches the element as its sole background class.
  - Numbers: The production example uses `bg-blue-100` and `bg-red-600`. The change removed 14 `!important` declarations.
  - Nearest: `property-override-changes-nothing`. Here, both classes reach the element, and the fix removes the conflicting class before the cascade.

**Page faults**

- “Marking a styled leaf `"use client"` works, but every ancestor that renders it stays a client component too, and the provider that supplies the theme has to sit above all of them.” The Server Components page shows a server `RootLayout` rendering a client `Providers`. The directive follows imports from the client file.
- “If a class name is computed at render time, it cannot exist in a Server Component and cannot be in the HTML on first paint.” The case study's Server Component calls `badge({ tone })` during render. The emitted rules are static, and the component selects the class at render time.
- “Flipping one attribute restyles the entire document with **zero React re-renders**, because custom properties are resolved by the browser's style engine and inherit down the tree.” The shown toggle also calls `set(next)`, which triggers a render in the component that uses the hook.

## suspense_and_error_boundaries/suspense_and_error_boundaries.md
**Clips**

- **the-fallback-breaks-the-next-boundary** (A)
  - Heading: 6.6 Error boundaries
  - Idea: A widget's error stops at its boundary, then an error from the fallback itself travels higher and replaces more of the screen.
  - Rests on: “A `fallback` that throws, or a `render` that throws, propagates to the *next* boundary up.”
  - Steps: 1. Show a dashboard with nested error boundaries. 2. A widget's error climbs to its own boundary. 3. The boundary slides in a fallback while the other cards stay live. 4. The fallback reads failed data and sends a second error past its own boundary. 5. The outer boundary swaps out the route.
  - Numbers: The case study uses eight widgets and reports seven others live when a failure stays in one card.
  - Nearest: `one-mismatch-replaces-the-list`. Here, a second failure in the replacement makes the affected area grow.

- **retry-hits-the-same-rejected-entry** (A)
  - Heading: 6.7 Combining the two, and resetting
  - Idea: Resetting the boundary sends the child back to the same cached error until the retry also removes the rejected entry.
  - Rests on: “Clearing `failed` state re-renders the children, which read the same cache entry, which is still rejected — so the error boundary trips again instantly and the retry button looks broken.”
  - Steps: 1. A request fails and leaves a rejected entry in the cache. 2. The error moves to the boundary and the retry card appears. 3. A click resets the boundary and sends the child back to the cache. 4. The same error returns and the card stays in place. 5. Replay with the rejected entry removed during reset. 6. The child's read now sends a fresh request, and a good response fills the card.
  - Numbers: The case study reports retry success rising from 0% to 71% after eviction.
  - Nearest: `retries-fail-on-the-same-documents`. Here, the first retry never reaches the server because the cache returns the old failure.

- **the-client-takes-over-the-stuck-widget** (A)
  - Heading: 6.5 Streaming SSR
  - Idea: When the server's render timer runs out, the browser takes over the unfinished boundary while keeping the shell in place.
  - Rests on: “Ten seconds is a common ceiling; the aborted boundaries stream their fallbacks and the client finishes the work, converting an infinite server hang into a normal client-side load.”
  - Steps: 1. The server sends the shell with an empty widget slot filled by a skeleton. 2. Other widgets arrive and move into place. 3. One widget stalls on the server until the timer fires. 4. The browser receives the handoff and starts work for that slot. 5. The browser fills the slot while the rest of the page stays in place.
  - Numbers: The example calls `abort` at 10,000 ms. Section 6.5 gives 90 ms as an example shell time.
  - Nearest: `suspense-widgets-arrive-separately`. Here, the unfinished widget changes where it renders.

**Page faults**

- “Error boundary inside, `Suspense` outside” is called a permanent spinner in §§6.7 and 10. Section 3 gives the matching rule. A rejected read throws an error, which the nearest error boundary catches in either order when it wraps the throwing child.
- “Each level cannot even ask for its data until the level above committed.” In §6.3, `Panel` can start its request during the render that resumes after `getUser` resolves. The shared boundary can still be waiting to commit.
- “Only `orgP` truly depends on the user, and even that overlaps with `feedP`.” At 180 ms per request, `feedP` runs from 0 to 180 ms and `orgP` runs from 180 to 360 ms. The feed overlaps the user request.
- “One swap, zero layout shift.” Section 6.4 gives a 180 px skeleton replaced by a 264 px card. One swap can move the content below it by 84 px.
- “So 375 ms of the 1,900 ms was serialization and the rest was the cohort query gating a single route-level boundary.” The remainder is 1,525 ms. The stated cohort wait of 1,400 ms leaves 125 ms unexplained.

## testing_and_frontend_ci/testing_and_frontend_ci.md
**Clips**

- **click-only-skips-the-menu** (A)
  - Heading: 6.2 `userEvent` over `fireEvent`
  - Idea: A click-only test skips the press event that opens the menu.
  - Rests on: "`fireEvent.click(el)` dispatches one `click` event."
  - Steps: 1. Send a lone `click` to the closed menu trigger. 2. Let it pass the `pointerdown` handler while the menu stays shut. 3. Replay with the pointer pressing the trigger. 4. Send `pointerdown` to the handler and slide the menu open. 5. Move focus to the trigger, then release the pointer and deliver `click`.
  - Numbers: 1 event for `fireEvent.click`. Section 3 lists 6 events from press through click. Section 6.2 adds 3 pointer arrival events.
  - Nearest: `the-click-moves-its-boundary-to-the-front`. This clip shows a test skipping the event that opens a menu.

- **the-response-arrives-after-the-test** (A)
  - Heading: 6.3 `act()` and what the warning is really telling you
  - Idea: An immediate assertion can end the test while the response that updates the DOM is still in flight.
  - Rests on: "It means a `setState` happened outside the window React had been told to batch and flush, so the DOM you are about to assert on may be from before that update."
  - Steps: 1. Send the order request out of the test. 2. Send the immediate query to the empty total slot. 3. End the test as the query fails. 4. Let the response arrive and fill the slot after the test ends. 5. Replay with `findByText` waiting at the slot. 6. Fill the slot and let the assertion pass before the test ends.
  - Numbers: `$412.00` is the example total. Section 6.1 gives the default query timeout as 1,000 ms.
  - Nearest: `read-before-load-returns-the-old-page`. This clip shows the test ending before the update and the awaited query holding it open.

- **the-hook-stub-hides-the-second-post** (A)
  - Heading: 14. Case Study
  - Idea: A hook stub cuts the retry policy out of the test, while a network stub lets the retry reach the request counter.
  - Rests on: "And the mocked hook hid a retry policy that resubmitted an approval on a 502, producing duplicate approvals in production."
  - Steps: 1. Send an approval click to the hook stub. 2. Return a canned result without sending a request. 3. Replay with the real hook and send a POST to the network stub. 4. Return a 502 through the client to the retry policy. 5. Send a second POST to the counter and fail the one-call check.
  - Numbers: The case uses a 502 and expects 1 POST. A single retry brings the count to 2.
  - Nearest: `charged-then-timed-out-same-key`. This clip shows where a test stub can hide the repeat request.

**Page faults**

- "`queryBy*` inside `waitFor` never retries, because `null` is not a throw." In the page's example, `queryByText` returns `null` and `toBeInTheDocument()` throws. `waitFor` retries the callback.
- "`expect(screen.queryByRole("dialog")).not.toBeInTheDocument()` right after a close click passes before the dialog has closed *and* after, so it can never fail." If the dialog is still present, the negated assertion fails.
- "It installs a fake clock advance so that internal delays between the dispatched events do not depend on real time." Section 10 shows that fake timers need an explicit `advanceTimers` option.
- "Suite size: 2,300 tests to 640, plus 18 E2E specs." The case lists 1,700 deletions, 380 snapshot removals, and 22 replacements. That leaves 242 tests. Rewrites preserve the count, so 398 more tests are unaccounted for.

## the_react_compiler/the_react_compiler.md
**Clips**

- **table-mode-bypasses-the-projection** (A)
  - Heading: 2. Intuition
  - Idea: A cache check inside the chart branch lets new points reach the table without a projection.
  - Rests on: "A `useMemo` must run unconditionally at the top of the function; a compiled cache check sits inside the `if`."
  - Steps: 1. Send fresh points into the manual version with table mode selected. 2. Run the projection, then send the raw points to the table and discard the unused result for that render. 3. Replay in the compiled version and send the points straight to the table. 4. Switch to chart mode and run the projection into the cache. 5. Render the chart again with the same points and pull the result from the cache.
  - Numbers: Section 6.5 gives 18 ms for a projection and 0 ms of projection work on the compiled table path.
  - Nearest: `the-index-builds-again-and-goes-in-the-bin`. This clip shows a branch bypassing both the cache check and the computation.

- **the-map-escapes-before-the-cache** (A)
  - Heading: 6.4 Mutability and aliasing analysis — the part that does the work
  - Idea: The compiler can cache a summary once its local writes end, but a helper that keeps its map can leave a path for later writes.
  - Rests on: "A value can be cached only from the point its mutation range closes."
  - Steps: 1. Feed rows into a loop that fills the total and the owner map. 2. Let the last row leave and put the finished summary in the cache. 3. Replay with the loop handing the helper a reference to the same map. 4. Show a later write following that reference back into the map. 5. Send the build past the cache step for that scope.
  - Numbers: The `Report` example fills 2 summary fields in 1 loop and groups the local work into 1 scope keyed on `rows`.
  - Nearest: `caller-edits-the-cached-object`. This clip shows the compiler detecting the path for a later edit before it emits a cache.

**Page faults**

- "Dependencies and results share one flat array, which is why 4 memoized values cost 6 slots rather than 4 closures." The shown `_c(6)` uses only slots `0` through `4`, with 3 dependency entries and 2 results.
- "Every render projected all 9 datasets because the projections sat in unconditional `useMemo` calls." The calls run on every render. Their projections can reuse cached results when their dependencies stay the same. The stated cause omits the dependency changes.

## typing_react_components/typing_react_components.md
**Clips**

- **the-class-stops-at-the-wire** (A)
  - Heading: 6.8 The Server Function boundary
  - Idea: A plain object and a class instance can pass the same type check, then take different paths at serialization.
  - Rests on: "The type system checks them structurally; React serializes them by value; the two rules do not agree, and only the second one runs in production."
  - Steps: 1. Assemble two objects with matching draft fields and attach a prototype to one. 2. Pass both through the checker. 3. Send the plain object through the serializer to the Server Function. 4. Stop the class instance at the client serializer. 5. Copy its fields into a plain object and send that object through.
  - Numbers: Use the 3 fields from `saveDraft`: `id`, `body`, and `savedAt`. The page lists `Date` as a supported field value.
  - Nearest: `the-captured-row-makes-a-round-trip`. This clip shows matching fields passing one check while the object prototype blocks the next.

**Page faults**

- "The polymorphic primitive that doubled editor latency." The example goes from 90 ms to 780 ms, about 8.7 times the original latency.
- "Destructuring props kills union narrowing." In the shown `ActionProps` union, TypeScript can narrow the destructured `href` and `onClick` from `variant` when the bindings are never reassigned.
- "Serialization froze both at their values at call time, so every saved draft recorded the timestamp of the page load." A getter that calls `Date.now()` at serialization returns the call time. Separate saves do not all get the page-load time.
- "`ComponentProps<typeof Comp>`" is said to break if the props type is unexported in §4.2. Section 6.2 gives the same utility as the way to get an unexported props type.

## view_transitions_and_animation/view_transitions_and_animation.md
**Clips**

- **the-picture-leaves-after-the-node** (A)
  - Heading: Two ways to keep an exiting element on screen
  - Idea: A presence exit keeps a focusable node alive, while a snapshot exit lets its picture move after React removes the node.
  - Rests on: "The bottom path deletes on time, so the React tree, focus and accessibility tree are already correct while the picture fades."
  - Steps: 1. Close a panel with a focusable control. 2. Keep its node mounted during the presence exit and move Tab focus into the sliding panel. 3. Remove the node at the end. 4. Replay by capturing the panel before React removes it. 5. Slide the picture away while Tab goes to the next live control.
  - Numbers: Use 300 ms for both paths in the comparison. Section 6.1 gives 300 ms for the presence exit example.
  - Nearest: `the-dialog-returns-focus-to-its-opener`. This clip shows two exits that look alike while their on-screen controls differ in whether they can take focus.

- **the-skeleton-breaks-the-photo-pair** (A)
  - Heading: 6.5 Shared elements
  - Idea: A fallback commit can remove the thumbnail before its matching hero exists, so the two snapshots never form a pair.
  - Rests on: "If the destination suspends and shows a fallback first, the old side is gone before the new side mounts."
  - Steps: 1. Open a thumbnail while the hero is still loading. 2. Remove the grid and put the skeleton in the hero slot. 3. Bring in the hero after the thumbnail snapshot has gone. 4. Replay with the hero ready. 5. Pair the snapshots by name and grow the thumbnail into the hero.
  - Numbers: 2 commits on the fallback path and 1 when the hero is ready. The case study reports about 75% to 98% morph success after prefetch.
  - Nearest: `suspense-widgets-arrive-separately`. This clip shows a late reveal losing a specific old snapshot it needed to morph.

- **the-running-sort-skips-an-order** (A)
  - Heading: 6.6 Animating a list under concurrent rendering
  - Idea: A running view transition finishes before the next one starts, so two queued sorts can produce one visible move.
  - Rests on: "If A to B is running and updates to C and then D arrive, the next animation goes from B to D, and C never appears."
  - Steps: 1. Start moving cards from order A to B. 2. Send sort C into the queue while the cards move. 3. Send sort D into the same queue. 4. Land the cards in B. 5. Move them from B to D and leave C off screen.
  - Numbers: The page supplies 4 orders, 2 animations, and 1 skipped order.
  - Nearest: `chat-burst-waits-for-one-frame`. This clip shows an animation already in motion reaching its target before the next batch can move the cards.

- **the-overlay-catches-the-second-tap** (A)
  - Heading: 6.11 Routers, `popstate`, and the overlay
  - Idea: A transition overlay can swallow a tap above an unnamed control that is already live.
  - Rests on: "While a view transition runs, the `::view-transition` pseudo-element covers the page and captures pointer events, so a click during a 400 ms slide is lost."
  - Steps: 1. Start a route slide and place the snapshot overlay above the live page. 2. Send a tap toward an unnamed control. 3. Stop the tap at the overlay while the control stays idle. 4. Replay with `pointer-events: none` on the overlay. 5. Let the tap reach the control while the picture still moves.
  - Numbers: The page uses a 400 ms slide. Place the tap halfway through it at 200 ms.
  - Nearest: `the-portal-click-looks-outside`. This clip shows the overlay stopping the click before it reaches the live control.

**Page faults**

- "A wrapper `div` around each item stops per-item motion." With the wrapper inside the keyed boundary, the wrapper itself is the measured DOM node and can move on reorder. Section 6.3's outer-wrapper rule concerns enter and exit.
- "Store each element's rect after every commit, and on the next commit compare." The sample effect only runs when `ids` or `reduce` changes. If callers recreate the ref callbacks on render, the old callbacks also delete the saved rects before the comparison.
- "They get the browser's default cross-fade, which moves no content, verified in Playwright with `page.emulateMedia({ reducedMotion: 'reduce' })`." The shown `share="auto"` still pairs the snapshots. Section 6.5 says the browser interpolates the pair's size and position. The snippet leaves that motion enabled.
