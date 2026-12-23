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
