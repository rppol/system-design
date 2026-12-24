
## accessibility_and_wcag/accessibility_and_wcag.md
**Clips**
- **tab-enters-a-drawer-the-reader-cannot-see** (A)
  - Heading: Pitfall 2: `aria-hidden` over something focusable
  - Idea: Hiding a drawer from the accessibility tree leaves its controls in the Tab path until the drawer is made inert.
  - Rests on: "This is the most common modal bug in the wild: the background is `aria-hidden`, the user tabs past the last control in the dialog, and focus silently enters content the reader announces as nothing."
  - Steps: 1. Open a dialog over the drawer. 2. Pull the drawer branch out of the accessibility tree. 3. Move focus from the last dialog control into the drawer input, then onto its Search button. 4. Replay with `inert` and pull both controls out of the Tab path as well. 5. Move focus past the drawer without stopping there.
  - Numbers: Two drawer stops in the snippet, the input and Search button. Zero with `inert`.
  - Nearest: `only-the-name-crosses-the-wall`. Here the same controls disappear from one browser path while remaining reachable through another.

- **the-reader-sends-the-arrow-to-the-listbox** (A)
  - Heading: 6.8 Screen readers in practice
  - Idea: A screen reader in browse mode takes the arrow key for itself, while focus mode lets it reach the listbox.
  - Rests on: "The reader switches to **focus mode** automatically when focus lands on a role it recognises as a text field or a composite widget, and then passes keys through."
  - Steps: 1. Move focus to a custom list with no listbox role. 2. Send a down-arrow pulse from the keyboard to the reader's virtual buffer. 3. Advance the reading cursor one line while the list selection stays put. 4. Replay with a recognised listbox in focus mode. 5. Pass the pulse to the listbox handler and move selection to the next option.
  - Numbers: One down-arrow press per replay. The page gives no timing.
  - Nearest: `reply-dies-at-the-stateless-rule`. Here the intercepted input still does work on a separate reading cursor.

- **focus-falls-off-the-old-route** (A)
  - Heading: 6.5 Focus on route change in an SPA
  - Idea: Removing the focused link leaves focus on the body until the app moves it to the new view's heading.
  - Rests on: "A client-side route change does neither: the old link is removed from the DOM, focus falls back to `<body>`, and the next Tab starts from the top of the page with no announcement that anything happened."
  - Steps: 1. Move focus to a route link and activate it. 2. Slide out the old view with the link and drop focus onto the body. 3. Send the next Tab to the first control at the top of the page. 4. Replay and wait for the new view to appear. 5. Move focus to its heading, then Tab onward into the new view.
  - Numbers: One route change per replay. The example focuses an `h1` with `tabindex="-1"`.
  - Nearest: `focus` has no named equivalent in the list. `closed-tab-jumps-over-the-ledger-line` is closest because something disappears mid-flow. Here removing a focused node sends keyboard navigation back to the page start, and the app can place it at the destination.

**Page faults**

- "These thirteen account for the large majority of findings in a typical commercial audit." The table has 13 rows and 14 distinct success criteria. `3.3.1 / 3.3.3` puts two criteria in one row.
- "The other three new criteria have a similarly narrow test." After `3.3.8`, five of the six marked criteria remain. The paragraph covers three and leaves out `2.4.11` and `2.5.8`. It also gives arrow keys alone as an alternative for `2.5.7`, although that row requires a single-pointer alternative.

## auth_in_the_browser/auth_in_the_browser.md
**Clips**
- **one-refresh-revokes-its-own-replacement** (A)
  - Heading: 6.7 Silent refresh without a stampede
  - Idea: Concurrent refreshes reuse a consumed credential and cause the issuer to revoke the replacement it just issued.
  - Rests on: "Each refresh returns a new refresh token and invalidates the old one, so a consumed token presented again means a copy leaked and the issuer revokes the entire family."
  - Steps: 1. Send eight API calls out and return eight `401` responses. 2. Send eight refresh requests carrying copies of the same token. 3. Let the first request trade its copy for a replacement. 4. Let the next copy reach the issuer and revoke the family, including the replacement on its way back. 5. Replay with eight calls waiting on one shared promise. 6. Return one replacement and release the eight waits so the API calls can retry.
  - Numbers: Eight calls from §6.7 and Pitfall 1. One consumes the old token, leaving seven requests carrying it. The fix sends one refresh.
  - Nearest: `cache-stampede-one-refill`. Here a duplicate request invalidates the result that the first request successfully made.

- **logout-fans-out-and-resets-locally** (A)
  - Heading: 6.10 Logging out everywhere, including the tabs you cannot see
  - Idea: Logout invalidates the session on the server and sends a separate reset to the other tabs.
  - Rests on: "`BroadcastChannel` is same-origin and does not fire in the posting tab, so the local reset is explicit."
  - Steps: 1. Bring one of four signed-in tabs forward. 2. Send its logout request to the server and remove the server session. 3. Fan a logout message from the active tab to the three other tabs. 4. Show the three receiving tabs exit the signed-in view. 5. Reset the posting tab directly.
  - Numbers: Four tabs in the diagram heading. Three message recipients and one local reset in §6.10.
  - Nearest: `kill-waits-for-each-phone-to-fetch`. Here one client pushes the reset to its peers and must reset itself separately.

- **the-browser-takes-over-the-sign-in-trip** (A)
  - Heading: 6.14 FedCM: federated sign-in that the browser mediates
  - Idea: FedCM moves the identity provider requests and account chooser out of the embedded frame and into the browser.
  - Rests on: "Federated Credential Management (FedCM) moves the cross-site step into the browser."
  - Steps: 1. Send an embedded sign-in frame toward the identity provider and stop its cookie at the third-party boundary. 2. Replay with the page handing one sign-in request to the browser. 3. Send the browser's discovery and config requests without cookies. 4. Send its accounts request with the provider cookie and bring the account list back to the browser's chooser. 5. Send the selected account to the provider and pass the returned token through the page to its server.
  - Numbers: One page API call and four provider endpoints in §6.14. Two discovery requests omit cookies, then the accounts and assertion requests use them.
  - Nearest: `first-call-asks-for-the-way`. Here discovery is part of a browser handoff that keeps the provider cookie out of the embedded page and pauses for account choice.

**Page faults**

- "The verifier never leaves the tab, so a code stolen from a log, a `Referer` header or a malicious app on the same device cannot be exchanged." The callback sends `tx.verifier` to the issuer as `code_verifier` in the token request.
- The case study reports `Tokens reachable by page script | 2 | 0`. Step 3 says the team "kept the access token in memory". The storage table marks an in-memory JS variable as readable by script, so the stated design leaves one reachable token.

## browser_architecture_and_the_rendering_pipeline/browser_architecture_and_the_rendering_pipeline.md
**Clips**
- **the-lookahead-parser-fetches-past-the-stop** (A)
  - Heading: 6.2 Script loading: the four behaviours
  - Idea: A second parser starts requests for visible markup while the main parser waits for a script.
  - Rests on: "The **preload scanner** is a second, lightweight parser that runs ahead whenever the real one is blocked, looking only for URLs to start fetching."
  - Steps: 1. Feed HTML through the main parser until it reaches a synchronous script. 2. Park the main parser at that tag. 3. Send the scanner ahead to a later preload tag and launch its request. 4. Let the scanner pass the point where a script will later insert an image, with no URL to fetch yet. 5. Resume the main parser and show the inserted image request start later.
  - Numbers: One main parser, one scanner, and two resource requests in the replay. The font preload tag is from §6.1. The inserted image illustrates the limit in §6.2.
  - Nearest: `next-chunk-is-computed-while-this-one-runs`. Here the second pass reads ahead around a blocked parser and can act only on URLs already present in the markup.

- **the-same-slide-takes-two-rendering-paths** (A)
  - Heading: 6.3 Reflow, repaint, composite: which property does which
  - Idea: A compositor can move an existing layer while a geometry change waits for layout and paint on the main thread.
  - Rests on: "Stages are skippable, never reorderable". 
  - Steps: 1. Rasterise two identical cards into tiles. 2. Start a long JavaScript task on the main thread. 3. Queue a `left` update behind that task. 4. Move the other card's composited layer using the tiles it already has. 5. Finish the task and send the queued update through layout, paint, and composite so the first card catches up.
  - Numbers: Two cards. The page uses 40 px for both movement examples and a 52 ms task in the frame diagram.
  - Nearest: `event-loop-freeze`. Here one of two identical moves keeps running because it takes a different rendering path.

- **each-read-pulls-layout-into-the-loop** (A)
  - Heading: 6.4 Forced synchronous layout — the highest-value section in this module
  - Idea: Alternating geometry reads and writes pulls layout into the running script once per dirty read, while grouping the reads lets them share a layout.
  - Rests on: "Reading a layout-dependent property defeats that". 
  - Steps: 1. Start with pending layout work. 2. Send the first height read to layout and hold the script until the result returns. 3. Write the new height and send another dirty mark to layout. 4. Repeat so the script keeps stopping for fresh geometry. 5. Replay with all reads running after one flush, then send all writes to the next render together.
  - Numbers: 500 rows and measured times of 218 ms and 4.1 ms in §6.4. The ratio is about 53.2. The first read flushes only if layout starts dirty.
  - Nearest: `every-check-rereads-all`. Here each write makes the next read pull a deferred browser stage into the current script.

- **one-promoted-layer-pulls-overlaps-with-it** (A)
  - Heading: 6.6 Compositing and layer promotion
  - Idea: Promoting one element can pull overlapping elements onto separate layers to preserve paint order.
  - Rests on: "One hack on a sticky header can promote a hundred list items nobody touched."
  - Steps: 1. Stack a header, overlapping items that paint later, and a few items outside the overlap. 2. Lift the header into its own layer. 3. Lift the later-painted items that would otherwise end up on the wrong side of the header. 4. Send their tile buffers into the memory stack. 5. Scroll and draw the layers back in the original paint order.
  - Numbers: The section uses 100 list items as an example. A layer's estimate comes from width × height × 4 bytes.
  - Nearest: `one-template-edit-rolls-the-whole-fleet`. Here paint order and spatial overlap determine which untouched items move.

- **back-brings-the-frozen-page-out-whole** (A)
  - Heading: 6.9 The back/forward cache: keeping the whole page alive
  - Idea: Back navigation can resume a paused page with its state intact, while an HTTP cache hit still leaves the browser to rebuild it.
  - Rests on: "Back or Forward then resumes that page without parsing, style, layout or script evaluation."
  - Steps: 1. Type into a form and start a timer on the page. 2. Navigate away and slide the page, its form, and the paused timer into the back/forward cache together. 3. Press Back and slide the same page out with its input intact and timer ready to resume. 4. Replay with only cached response bytes. 5. Feed those bytes back through the rendering pipeline and create a fresh script state.
  - Numbers: The page reports one back or forward navigation in 10 on desktop and one in five on mobile.
  - Nearest: `generator-pauses-and-keeps-its-place`. Here navigation parks the whole rendered page, and the replay shows the work that caching only the bytes leaves behind.

**Page faults**

- "It compiles bytes into pixels, and it must finish a full pass every 16.7 ms while a user is looking at it." §3 says stages are skippable, and §6.3 shows a compositor-only change skipping layout and paint. The page also gives 8.3 ms at 120 Hz.
- "The inner `cards.map()` makes the broken version quadratic: 200 iterations times 200 reads is 40,000 rect calls, each flushing because the previous iteration wrote." The 40,000 calls are correct. The code writes once after each batch of 200 reads, so only the first read of each batch can flush pending layout. That is at most 200 synchronous flushes, or 199 if layout starts clean.
- "Forty promoted cards is over 500 MB of GPU memory and an OOM tab." The page's formula gives about 543 MB for 40 phone-sized backing stores and about 332 MB for 40 full-HD backing stores. The claim needs a layer size and a memory limit.

## browser_security_and_the_client_threat_model/browser_security_and_the_client_threat_model.md
**Clips**
- **the-html-sink-sends-raw-text-back** (A)
  - Heading: 6.5 Trusted Types: making the sink itself refuse a string
  - Idea: Trusted Types makes a protected HTML sink reject a raw string and accept the value returned by the sanitizer policy.
  - Rests on: "Trusted Types moves the enforcement into the DOM: once required, `innerHTML` and friends throw on a plain string."
  - Steps: 1. Send a rich-text fragment straight to `innerHTML` and stop it at the sink. 2. Send the same fragment to the policy. 3. Split the allowed markup from the parts the sanitizer removes. 4. Carry the cleaned fragment to the sink as `TrustedHTML`. 5. Insert the surviving markup into the page.
  - Numbers: One named policy, one sink, and two assignments in the §6.5 example.
  - Nearest: `file-can-be-read-only-after-the-scan`. Here the policy returns a distinct value that the sink requires, and the sanitizer removes parts of the fragment before it reaches the DOM.

- **the-message-waits-for-the-right-document** (A)
  - Heading: 6.8 `postMessage`, sandboxing and cross-origin isolation
  - Idea: An explicit target origin stops a private message from reaching a different document after the target frame navigates.
  - Rests on: "On send, `postMessage(payload, "*")` hands the payload to whatever document occupies the target, so name the origin for anything private."
  - Steps: 1. Place a sender beside a frame with the intended document. 2. Navigate the frame to a different origin while keeping the same frame slot. 3. Send a sealed message with an unrestricted target and show it arrive at the replacement document. 4. Replay with the intended origin specified. 5. Stop the message at the delivery check when the origins differ. 6. Restore the intended document and deliver a fresh message to it.
  - Numbers: One frame slot, two document origins, and one message per send. These are replay counts.
  - Nearest: `name-moves-after-the-check`. Here the frame stays in place while its document changes, and the browser checks the recipient at delivery.

**Page faults**

- "Scripts run, but in an opaque origin: no cookies, no localStorage, no DOM access to the parent, no form submission." The iframe includes `allow-forms`, and the next paragraph says that token grants the capability back.
- "A CSP rollout breaks inline scripts and the fastest fix is `'unsafe-inline'` in `script-src`, which disables the entire injection defence". §6.6 lists `'unsafe-inline'` as a fallback alongside a nonce. A browser enforcing the nonce ignores `'unsafe-inline'` in that directive. The fallback applies to browsers that lack nonce support.
- "Roll it out in Report-Only first, because every third-party script that touches the DOM will violate it." The same section says enforcement rejects plain strings at protected sinks. §4.3 lists DOM APIs such as `textContent` that do not make those assignments.

## case_studies/design_a_client_observability_and_rum_pipeline.md
**Clips**

- **two-sampling-gates-cut-one-trace** (A)
  - Heading: 4.1 Sampling strategy, and the diagnostic cost of each choice
  - Idea: Independent sampling loses the server half of most recorded browser traces, while a shared decision keeps the halves together.
  - Rests on: "On the backend, `ParentBasedSampler` reads the sampled flag from `traceparent`, so every sampled browser trace has its server half."
  - Steps: 1. Send matching click and API cards down two lanes. 2. Keep 2% of the click cards. 3. Keep 1% of the API cards at a separate gate. 4. Slide surviving cards together by trace ID and leave unmatched clicks open. 5. Replay with each sampled flag riding on its API request. 6. Let the flag open the server gate and join the two halves.
  - Numbers: The old rates in §4.1 are 2% and 1%. Together they keep both halves for 0.02% of eligible pairs.
  - Nearest: `half-a-trace-on-each-gateway`. Here the second half is discarded at a sampling gate before it can reach the collector.

- **the-trace-header-slows-its-own-sample** (A)
  - Heading: 4.4 Browser-to-backend trace propagation and the CORS preflight it adds
  - Idea: Adding a cross-origin trace header only to sampled calls makes the measured calls wait longer than otherwise identical calls.
  - Rests on: "The second option was rejected for a reason worth stating in an interview: when only sampled sessions pay the preflight, the traces you collect are from sessions that are slower than the ones you do not collect, by about one round trip per new URL."
  - Steps: 1. Send two price calls toward the API. 2. Attach the trace header to one call and hold it at the browser. 3. Let the other call reach the API while `OPTIONS` goes out and its reply comes back. 4. Release the held call and send only its longer timeline to the trace store. 5. Replay both calls through `/api` on the app origin and let both leave together.
  - Numbers: One extra round trip per new URL. §9.2 reports about 180 ms added at p75 on mobile.
  - Nearest: `body-with-no-type-skips-the-preflight`. Here the preflight goes away for one group only, and that split biases the timing sample.

- **the-slowest-pages-lose-their-beacons** (A)
  - Heading: 9.6 The beacon that was too big
  - Idea: Long-frame records make slow pages' beacons too large to queue, so the p75 calculation loses slow samples.
  - Rests on: "**Impact:** about 6% of beacons from the slowest pages were lost, which removed exactly the samples that set the p75, and INP p75 on two routes looked about 40 ms better than it was."
  - Steps: 1. Drop each long-frame record into its page's beacon. 2. Slide the beacons toward the browser's send queue. 3. Let the small ones through and stop oversized ones at the entrance. 4. Close the pages and sort only the arrivals on a timing rail. 5. Replay with three script records per beacon and let the slow samples reach the rail.
  - Numbers: About 64 KiB in flight, a 16 KB target, three scripts, 6% loss from the slowest pages, and a 40 ms p75 error, all from §9.6.
  - Nearest: `full-log-queue-drops-the-oldest`. Here admission fails by payload size, and size is tied to the latency being measured.

**Page faults**

- "The backend samples 1% on its own, so only 2% x 1% = 0.02% of browser traces have a server half." The 0.02% is the share of all eligible pairs. Among traces already sampled by the browser, 1% have a server half.
- "The sampling decision must be made **once per session**, in the browser, because the browser is the root of every trace." The code keeps the bucket fixed but changes the cutoff from 2% to 25% at checkout. A session can go from unsampled to sampled.
- "A page where 70% of interactions take 80 ms and 30% take 450 ms has a mean INP of about 190 ms, which looks \"good\", and a p75 of about 450 ms, which is \"poor\"." The mean is 191 ms. The page's poor threshold is 500 ms, so 450 ms is above good and below poor.
- "Second, alert on the p75 and on the share of good page views, both computed from merged histograms per route, with a minimum sample count:" The share query has no sample floor. The p75 query uses `> 500`, so exactly 500 views fail the gate despite the code comment saying "at least 500 page views".
- `3 metrics x about 11 series each (9 buckets plus `+Inf`, plus count and sum)` counts 12 series for a nine-bucket histogram. The listed 9, 9, and 7 boundaries give 34 series across the three metrics. Even using the page's factor of 33, `300 × 3 × 4 × 180 × 6 × 33` gives 128,304,000 possible series and about 11.55 million active at 9%, versus the listed 77 million and 6.8 million.
- "That fits the quota with 20% headroom." Using the page's estimate of 100,000 active series and its quota of 120,000 leaves about 16.7% of the quota free.
- "**Fix:** cap the beacon at 16 KB by keeping the top 3 scripts, check the return value, and fall back to `fetch` without `keepalive` while the page is still visible." The code checks string length in UTF-16 code units, which can undercount UTF-8 bytes. It also sends the stripped payload without checking its size again.

## case_studies/govern_the_third_party_scripts_on_a_commercial_site.md
**Clips**

- **hover-starts-the-download-click-opens-the-widget** (A)
  - Heading: 4.3 Facades for interaction-only embeds
  - Idea: Hover or focus starts one widget download, and a click joins that download before the widget takes the button's place.
  - Rests on: "`pointerenter` and `focus` start the download 150 to 300 ms before a typical click, which hides most of the load on a fast connection."
  - Steps: 1. Place the chat button in its reserved box. 2. Move the pointer onto it and send the script request. 3. Click while the script is in flight. 4. Hold the open action at the button while the same download completes. 5. Swap the button for the widget without moving the page around it.
  - Numbers: §4.3 gives a 150 to 300 ms head start, a 214 KB widget, and a 1.8% open rate.
  - Nearest: `lazy-import-runs-at-first-use`. Here intent starts work early, and the later open action joins work already in flight.

- **the-pixel-moves-but-dom-work-comes-back** (A)
  - Heading: 9.4 LoAF blind spot after the Partytown move
  - Idea: Moving a tag to a worker removes its own attribution while its proxied DOM writes still arrive on the main thread.
  - Rests on: "The difference was LoAF's blind spot: worker code has no attribution, and the Partytown main-thread library, which applies the proxied DOM writes, was grouped under \"first-party\"."
  - Steps: 1. Run both pixel blocks on the main-thread lane and send their timing records to the vendor rows. 2. Move both blocks to the worker lane. 3. Send their DOM writes back across the proxy. 4. Run those writes on the main thread and file their timing under first-party. 5. Show the vendor rows empty while the input still waits for some main-thread work.
  - Numbers: §9.4 reports a 240 ms drop in attributed time and a 70 ms improvement in INP p75. These are separate measurements.
  - Nearest: `async-view-still-holds-its-thread`. Here work really moves to a worker, but the remaining work comes back under a different owner.

- **script-trust-stops-at-the-beacon** (A)
  - Heading: 4.5 Generated CSP: `connect-src`, `img-src`, `frame-src`
  - Idea: A tag can inherit permission to run from its loader while the browser still blocks its beacon to an unlisted host.
  - Rests on: "The enforcement moves to the directives that govern where data goes:"
  - Steps: 1. Let the nonce-bearing loader start. 2. Pass script trust to the tag manager and then to the script it creates. 3. Start that script and send its beacon toward a host outside `connect-src`. 4. Stop the beacon at the browser boundary. 5. Send the CSP report to the reporting endpoint and leave the vendor dashboard without that event.
  - Numbers: §4.5 reports detection within 10 minutes after enforcement.
  - Nearest: `the-html-sink-sends-raw-text-back`. Here the script passes the first browser check, and its outbound request meets a separate check.

**Page faults**

- "a tag added in the tag manager but not here is blocked by CSP" conflicts with "After enforcement, a tag published in the tag manager without a registry entry still loads, because it inherits trust through the container, but it cannot send a beacon." The later section also overstates the block. The shown policy lists destinations per template, so a tag can still send to a destination another tag put on that list.
- "Each of the three below has a blind spot, and the blind spots do not overlap." A runtime tag that fires after an unscripted click and sends to an allowed host can escape all three. The HTML scan misses runtime tags, the crawler misses the click, and CSP does not report an allowed request.
- "`pages` limits the tag to templates where its purpose applies: this replay tag loaded on all 38 templates and needs 2." The example lists cart and checkout but sets `"pci": false`. The checkout filter excludes that entry, leaving only cart in the generated policy.
- "Persist the choice, clear its cookies, reload." The shown revocation branch writes the consent cookie and reloads. It contains no step that clears the tag's cookies.

## case_studies/hold_a_core_web_vitals_win_across_four_teams.md
**Clips**

- **the-banner-overtakes-the-product-image** (A)
  - Heading: 4.1 A legitimate CrUX versus lab disagreement, and how to adjudicate it
  - Idea: A stored consent cookie hides a late, larger LCP candidate from the lab.
  - Rests on: "It was the consent banner's text block, which rendered larger than the product image on small viewports and appeared after the consent script loaded."
  - Steps: 1. Load the same product page on two narrow screens. 2. Paint the product image and put the LCP marker on it in both lanes. 3. Let the consent script finish in the lane without the cookie and paint the larger banner text. 4. Move that lane's marker from the image to the text at the later paint. 5. Replay the no-cookie lane with the banner in the server HTML and show its text paint earlier.
  - Numbers: §4.1 gives 1.9 s for lab LCP, 2.7 s for phone RUM p75, and 4.6 s at p75 for the low-memory text segment, which made up 14% of phone views.
  - Nearest: `placeholder-gives-way-then-refills`. Here a separate element overtakes the image as the LCP candidate, and the cookie keeps that element out of one run.

- **the-zero-timer-gets-in-front-of-paint** (A)
  - Heading: 9.9 The INP fix that only worked on the developer's laptop
  - Idea: The same deferred analytics task can run after paint on a fast device and get ahead of paint on a slow one.
  - Rests on: "The deferred callback still ran before the next paint on slow devices, because the timer fired while the frame was still being produced."
  - Steps: 1. Tap Add to cart on two devices. 2. Queue analytics on a zero-delay timer in both lanes. 3. Let the fast lane paint the cart update first. 4. Run analytics before the slow lane can paint its update. 5. Replay with analytics held until after paint and let the slow lane show the update first.
  - Numbers: §9.9 reports 180 to 90 ms on the laptop, 310 to 290 ms at phone p75 with the timer, and 170 ms at phone p75 after the final fix.
  - Nearest: `short-timer-behind-a-long-one`. Here the order to watch is analytics versus the paint that ends the interaction.

**Page faults**

- "Four teams ship into the same four templates:" The ownership table names five templates: home, product listing, product detail, cart, and checkout.
- "The field p75 was set by the 14% who saw a different page." The 14% share and that group's 4.6 s p75 do not establish which group supplied the overall p75. If all banner views were slower than all other views, the 75th percentile would still fall within the other 86%.
- "Confirm the two field sources agree." The procedure uses a seven-day RUM p75, but the query's inclusive `BETWEEN` covers eight calendar dates, from seven days ago through today.
- "Four teams ship into the same pages every week, a marketing tool can add a script without a deploy, and the field data that grades you lags by 28 days." The version anchor says the 28-day CrUX window updates daily. Twenty-eight days is the window length. It can take that long for all samples from before a fix to leave the window.

## case_studies/migrate_a_40_package_monorepo_to_vite_8.md
**Clips**

- **the-stylesheet-falls-out-at-the-bundler** (A)
  - Heading: 4.2 Proving parity: inventory diff and chunk-hash stability
  - Idea: One bundler drops a CSS side-effect import, and the byte check passes the output that leaves the date picker unstyled.
  - Rests on: "The byte total went down, which looked like an improvement."
  - Steps: 1. Feed the same date-picker code and CSS into both builds. 2. Keep the CSS in the webpack output and drop it from the Vite output. 3. Pass the smaller output through the byte check. 4. Load both scheduling pages and open both date pickers. 5. Slide their inventories together and leave the dropped CSS card unmatched.
  - Numbers: §4.2 gives 6% fewer bytes against a 10% tolerance. §9.1 records 50 minutes at a 10% canary.
  - Nearest: `rule-that-checks-nothing-stays-green`. Here the check measures real output, and the missing file makes that measurement look better.

- **a-leaf-edit-sends-the-vendor-chunk-back-over-the-wire** (A)
  - Heading: 4.2 Proving parity: inventory diff and chunk-hash stability
  - Idea: Putting an often-edited utility in a vendor chunk makes a local edit force returning browsers to download the vendor code again.
  - Rests on: "The first Vite configuration renamed 46 files for a one-line change, because the function-form `manualChunks` put a frequently edited shared utility into the vendor chunk, so every change to it renamed the 380 KB vendor file."
  - Steps: 1. Put the utility and vendor modules into one chunk and load it into the browser cache. 2. Edit the utility and pass the changed chunk name up through its importers. 3. Send the returning browser's request past the old cache entry to the CDN. 4. Move the utility into an app chunk and replay the edit. 5. Let the app chunk fetch again while the vendor request stops at the cache.
  - Numbers: §4.2 lists 46 renamed files, including nine vendor chunks, before regrouping. It lists seven renames and zero vendor renames after.
  - Nearest: `one-byte-moves-every-cut`. Here the changed name follows import links, and moving the utility stops the vendor download.

**Page faults**

- "**Starting tools:** 4 apps on webpack 5 with `babel-loader`, 2 apps and 1 library on Vite 7, and 31 libraries built with `tsc` or Rollup 4." This accounts for all six apps and only 32 of the stated 34 libraries.
- "In week three, `apps/web` started its dual build, and five gaps appeared in four days:" The schedule lists weeks 6 to 10 for `apps/web` dual build and canary, and §4.8 dates its Vite dev switch to week 6, the point it says an app enters DualBuild.
- "Both bundlers build every migrated package in CI, an edge rule sends a growing share of real traffic to the new output, and a parity check compares module inventories, not total bytes." §4.1 limits the webpack dual build to webpack apps. The Rollup libraries and Vite 7 packages follow separate migration paths.
- "A total rename count above 15 posts a warning on the pull request with the list of renamed files, which is usually enough for the author to see that a shared module landed in the wrong group." The shown script has no warning or posting step. It prints counts and the vendor list, and sets a failure status for vendor renames.
- "It builds the app in memory twice, appends a comment to one leaf module before the second build, and reports which output files changed name:" The code reports old names that disappear. That includes removed files, and the probe can report zero changes if the build strips the comment.

## case_studies/remediate_to_wcag_2_2_aa_under_a_legal_deadline.md
**Clips**

- **the-focused-button-slides-under-the-bar** (A)
  - Heading: 4.3 The six criteria new in 2.2, as they appeared in this product
  - Idea: Focus reaches the Book button, but the scroll that brings it to the viewport edge puts it behind a fixed bar.
  - Rests on: "Tabbing down the class list scrolled the focused "Book" button under the cookie bar, and on short viewports under the sticky header when tabbing back up."
  - Steps: 1. Tab down to a Book button below the viewport. 2. Scroll the button up to the bottom edge, behind the cookie bar. 3. Tab back and watch the list scroll the next focused button behind the header. 4. Replay with padded edges so both buttons stop in the open area. 5. Grow the cookie bar and watch it cover the button again until the padding grows with it.
  - Numbers: CSS starts with a 72 px header, a 112 px cookie bar, and 80 px and 120 px of padding. The later banner is 168 px, which extends 48 px past the old bottom padding.
  - Nearest: `focus-falls-off-the-old-route`. Here focus stays on the right control while scrolling moves it behind another element.

**Page faults**

- "Wave 1 holds the 12 journey blockers, so it starts on day one and runs in parallel across the team." The four Wave 1 rows list 7 + 3 + 3 + 1 = 14 findings, and the table labels them all as blockers.
- "Wave 3 holds the six criteria new in 2.2, which must close before the re-audit." Wave 3 lists four of those criteria. The other two, 2.5.7 and 3.3.8, are in Wave 1.
- "As a weight, a cheap fix with wide reach outscores an expensive blocker: the focus ring (38 templates, 8 days) beats the seat map (2 templates, 40 days) by a factor of 28." The stated reach-per-day ratio is (38 ÷ 8) ÷ (2 ÷ 40) = 95.
- "It lists what fails, with a date for the fix." Section 4.7 says "Fix dates go in the cover letter to customers, which can change without reissuing the report."

## client_memory_and_performance_debugging/client_memory_and_performance_debugging.md
**Clips**

- **two-paths-keep-the-removed-rows-alive** (A)
  - Heading: The trading dashboard that had to be reloaded at lunchtime
  - Idea: The row cache and resize callbacks each keep removed rows reachable, so removing either path alone leaves those rows on the heap.
  - Rests on: "Two independent retainers held the same nodes."
  - Steps: 1. Attach a batch of rows to the table and draw separate links from the cache and resize callbacks. 2. Pull the batch out of the table and slide a fresh batch in. 3. Send the collector past the detached rows while both links hold. 4. Cut the cache links and run the collector again. 5. Remove the old callbacks and watch the detached rows leave the heap.
  - Numbers: The case has 4,000 rows and one resize listener per row in the old code. It reports 40,000 resize listeners after 10 cycles and one after the fix.
  - Nearest: `one-survivor-pins-the-arena`. Here two independent paths reach the same detached nodes, and cutting one path leaves the other in place.
- **the-view-stays-with-the-detached-buffer** (A)
  - Heading: 6.10 The WASM boundary: two heaps, one copy at a time
  - Idea: Growing non-shared Wasm memory detaches the old buffer, leaving a saved JavaScript view on the detached side.
  - Rests on: "A grow on a non-shared memory replaces the `ArrayBuffer`: the old one is detached, and every typed array built on it has length 0."
  - Steps: 1. Aim a JavaScript view at a strip of Wasm bytes. 2. Read a result through it on a small call. 3. Run a larger call that adds a memory page. 4. Move the memory to the replacement buffer and leave the old view attached to the empty shell. 5. Send the next read through a fresh view and bring the result bytes back.
  - Numbers: The page gives 64 KiB per memory page and zero length for the detached view. One added page is enough to show the change.
  - Nearest: `old-bundle-reads-new-memory-after-rollback`. Here memory growth detaches the buffer an existing view points to, so the next read cannot reach the bytes.

**Page faults**

- "The `Map` retained every row ever built." `rowCache.set(d.id, tr)` replaces the previous value for the same ID. The separate resize callbacks keep those replaced rows.
- "And with `replaceChildren` firing 200 times per second on a feed burst, the population grew about 800,000 rows per hour." At the stated burst rate, 4,000 × 200 = 800,000 rows per second. The hourly figure would need a burst duration or a separate average rate.
- "Sorting by retained size puts appState on top, which is where the fix goes." The diagram gives `rows` 4,811,000 retained bytes, but its 4,000 row subtrees alone total 4,816,000 bytes at 1,204 each, before the array's own 131,088 bytes.
- "Total time is what a function plus everything it called cost; self time excludes callees." The example gives `formatCurrency` 890 ms total and 890 ms self while showing a 210 ms child call. With that child inside the 890 ms total, self time can be at most 680 ms.
- "`return heap.slice(ptr, ptr + len);        // empty: heap.buffer is detached`" Calling `slice()` on that detached typed array throws `TypeError`.

## client_storage_and_indexeddb/client_storage_and_indexeddb.md
**Clips**

- **the-idle-tab-holds-the-old-schema-open** (A)
  - Heading: 5.1 A schema upgrade with another tab open
  - Idea: An idle tab can hold an IndexedDB connection open and stall every tab that needs the next schema version.
  - Rests on: "A tab running old code with no `onversionchange` handler blocks every newer tab for as long as it stays open."
  - Steps: 1. Connect an old tab to the database and leave it idle. 2. Send a newer tab's upgrade request to the database. 3. Send `versionchange` back to the old tab and leave the upgrade waiting behind its open connection. 4. Close the old connection. 5. Let the upgrade through and connect the new tab.
  - Numbers: Pitfall 2 gives release 41 and database versions 6 and 7.
  - Nearest: `waiting-alter-blocks-readers`. Here an idle browser tab holds the connection, and the upgrade sends that tab a request to yield.
- **the-record-lands-but-its-index-entry-does-not** (A)
  - Heading: 6.4 Indexes, key ranges and cursors
  - Idea: IndexedDB accepts a record into its store while leaving it out of an index whose key path yields a boolean.
  - Rests on: "A record whose index key path is missing, `null`, a boolean or an object has no valid key, so the record is stored but left out of that index."
  - Steps: 1. Send a task with `done: false` into the store. 2. Send its index key toward the index and let the boolean fall out at the key check. 3. Fetch the task by primary key while an index scan returns no entries. 4. Backfill the numeric flag and let the index entry through. 5. Follow the index entry back to the task.
  - Numbers: Pitfall 1 maps open tasks to `0` and completed tasks to `1`. The example uses one open task.
  - Nearest: `changed-key-is-still-inside-but-not-found`. Here the record stays reachable by primary key, and the secondary index never receives an entry.
- **the-network-reply-misses-the-transaction** (A)
  - Heading: 5.2 Transaction lifecycle
  - Idea: An IndexedDB transaction can commit while a network request is out, leaving the next write aimed at a transaction that has already closed.
  - Rests on: "An `await fetch()` lets the task end, the transaction goes `Inactive`, nothing is pending, and it commits."
  - Steps: 1. Open the transaction and drain its pending requests. 2. Send a fetch out of the page. 3. End the task and let the empty transaction commit. 4. Bring the reply back and bounce its `put()` off the closed transaction. 5. Replay with the fetch first and open the transaction when the write is ready.
  - Numbers: Zero pending database requests at commit, as specified in section 5.2. One fetch and one rejected `put()` illustrate the sequence.
  - Nearest: `lease-ends-before-the-job`. Here the transaction closes when its request queue empties and the task ends. No lease timer has to expire.

**Page faults**

- "The query returned an empty array in every browser, no error anywhere, and a support ticket said the "open tasks" view was blank for all 30,000 users of the release." The shown query passes `false` as a key. That throws `DataError` because booleans are invalid keys. Scanning the empty index with no key filter returns `[]`.
- "The next `put()` threw, the upgrade aborted, and the next open started again." The preceding sentence says the versionchange transaction committed during the EXIF wait. A later `put()` cannot abort that committed upgrade. An exception from the ignored async callback does not rewind the database version.
- "Persistent data is evicted only when the user clears it." The same section says "Do not count on `persist()` to stop Safari's 7-day rule."
- "Every other store is asynchronous and works in workers." The OPFS row in section 4.1 explicitly lists synchronous handles in dedicated workers.

## cors_cookies_and_the_same_origin_model/cors_cookies_and_the_same_origin_model.md
**Clips**

- **the-same-error-leaves-two-server-states** (A)
  - Heading: The decision the browser makes on every cross-origin fetch
  - Idea: A failed preflight keeps the write at the browser, while a failed response check can hide the reply after the write lands.
  - Rests on: "An `Allow-Origin` failure means it did happen, and had whatever effect it has on the server."
  - Steps: 1. Put identical order requests in two browser lanes. 2. Send `OPTIONS` in both lanes while the order requests wait. 3. Fail the first preflight and leave its order at the browser. 4. Pass the second preflight and let its order enter the server's order list. 5. Block the second response at the browser and show the same error in both lanes, with an order in only one server list.
  - Numbers: Section 5 gives two round trips for a preflighted call that sends the actual request. The failed-preflight lane makes one round trip.
  - Nearest: `body-with-no-type-skips-the-preflight`. Here both lanes send a preflight, and the point of failure decides whether the server writes the order.
- **the-browser-retries-with-the-first-party-cookie** (A)
  - Heading: 6.9 The Storage Access API: unpartitioned cookies for an embed, on request
  - Idea: A server reply can activate storage access that the user has already granted and make the browser send the request again with the existing first-party cookie.
  - Rests on: "The server can then answer `Activate-Storage-Access: retry; allowed-origin="https://shop.example"`, and the browser retries the request with the unpartitioned cookies."
  - Steps: 1. Leave the first-party cookie in its jar while the embed sends its request without it. 2. Bring the activation reply back from the server. 3. Open the path from that jar to the frame's request. 4. Replay the request with the cookie attached. 5. Return the signed-in widget to the frame.
  - Numbers: Section 6.9 gives Chrome 133 and the `inactive` state. The sequence has one initial request and one retry.
  - Nearest: `retry-picks-up-a-fresh-token`. Here the credential already exists, and the response activates the frame's access to it before the browser retries.

**Page faults**

- "Only the *response* is gated." Section 5 says "A preflight failure means the real request never happened."
- "Every `Access-Control-*` header is set by the server." The browser sends `Access-Control-Request-Method` and, when needed, `Access-Control-Request-Headers` on the preflight request.
- "A CORS error is never a client-side bug you can fix in client-side code." Pitfall 5 gives a client-side fix for a preflight redirect: "Send the client at the final URL."
- "A cross-site `<form method="POST">` needs no CORS approval at all, and under `SameSite=Lax` a top-level navigation still carries the cookie." Section 6.4 excludes cross-site `POST` from the stated Lax rule. The example's own comment uses `SameSite=None`.
- "All four have to hold." Section 6.3 presents `Vary: Origin` as one of the required conditions. Its own header comment gives the actual purpose: `# so caches do not cross wires`. A missing `Vary` can break a later cache hit, but the browser does not require it to accept a response.
- "Three independent defects, each individually sufficient to produce "logged out", and each invisible in the response headers everyone was staring at." The third defect is visible in the response as `Access-Control-Allow-Origin: *`.

## css_animation_and_motion/css_animation_and_motion.md
**Clips**

- **the-card-is-laid-out-before-it-slides** (A)
  - Heading: 6.3 FLIP in full
  - Idea: FLIP moves the card to its final layout slot, offsets its image back to its old slot, then removes the offset during playback.
  - Rests on: "The element never moves in layout terms during playback" 
  - Steps: 1. Mark the card's starting slot. 2. Apply the filter and move its layout outline to the destination. 3. Pull the card image back over the starting mark with the inverse offset. 4. Slide the image to the destination while the outline stays there. 5. Remove the offset at the destination.
  - Numbers: The section 6.3 example uses two geometry reads and 300 ms of playback, about 18 refresh intervals at 60 Hz.
  - Nearest: `the-same-slide-takes-two-rendering-paths`. Here layout finishes first, and the image visibly returns to the old position before playback starts.
- **two-snapshots-play-over-the-swapped-page** (A)
  - Heading: 6.5 The View Transitions API
  - Idea: The browser swaps the live DOM between captures, then animates the captured images over the updated page.
  - Rests on: "A view transition animates a *state change* rather than an element: you hand the browser a callback that updates the DOM, and it cross-fades a snapshot of before against one of after."
  - Steps: 1. Lift the old page image and its named hero out of the live page into an overlay. 2. Hold the old image on screen while the live DOM changes underneath. 3. Capture the new page and hero. 4. Slide and fade the new page in as the old image fades away, and move the hero between its captured positions. 5. Remove the overlay to reveal the live page.
  - Numbers: Section 6.5 shows 90 ms for the old root's fade and 210 ms for the new root's animation. The named hero has its own snapshot pair.
  - Nearest: `back-brings-the-frozen-page-out-whole`. That clip resumes a saved live page. Here the live DOM has already changed while two flat captures animate above it.

**Page faults**

- "Both `getBoundingClientRect()` calls are forced synchronous layouts, deliberately" The code reads the first rectangle before the layout mutation. If layout is already up to date, that read does not force another layout.
- "Reversing a CSS transition restarts it from the declared endpoint at full duration, so a drawer caught 20% open takes the whole 280 ms to close at a visibly wrong speed; `anim.reverse()` reverses from `currentTime` and takes 56 ms." CSS transitions already reverse from the current value and can shorten the return trip. Also, 56 ms is 20% of 280 ms in elapsed time. With easing, 20% open need not mean 20% elapsed.
- "`0.01ms` rather than `0` is deliberate: a zero duration means the animation never runs, so `animationend` and `transitionend` never fire and any code awaiting them deadlocks." A zero-duration CSS animation can still fire `animationend`. A transition with zero duration and zero delay does not start.
- The section 5.1 diagram labels the `left` lane `~33 fps` while showing every second refresh missed on a 60 Hz display. That output is 60 ÷ 2 = 30 fps.
- "`will-change` on 48 cards had promoted 48 layers at 1236 x 2745 x 4 bytes each" conflicts with the same sentence's 340 MB total. The stated layers take 48 × 1236 × 2745 × 4 = 651,421,440 bytes, about 651 MB.

## css_layout_and_the_cascade/css_layout_and_the_cascade.md
**Clips**

- **the-float-stays-and-the-dropdown-escapes** (A)
  - Heading: 5.3 What a block formatting context fixes
  - Idea: A wrapper can enclose a float and still let its dropdown extend past the wrapper's edge.
  - Rests on: "`display: flow-root` buys the containment with none of the side effect."
  - Steps: 1. Put a floated image in a wrapper with no in-flow children. 2. Let the wrapper's bottom edge rise past the image. 3. Apply `overflow: hidden` so the edge drops below the image. 4. Open the dropdown and show its lower part disappear at that edge. 5. Switch to `flow-root` and open it again so the whole dropdown extends past the edge.
  - Numbers: The float-only wrapper starts at zero height in §6.1. The image and dropdown sizes are illustrative.
  - Nearest: `the-focused-button-slides-under-the-bar`. This shows a clipping edge that can be removed while the wrapper still encloses its float.

- **the-tooltip-leaves-the-header** (A)
  - Heading: 6.8 Stacking contexts
  - Idea: The header and tooltip paint as one unit until the tooltip enters the top layer.
  - Rests on: "A stacking context is a self-contained painting unit: its descendants are sorted among themselves, then the whole unit is painted as one atom in its parent's ordering."
  - Steps: 1. Slide the tooltip down from the header into the main panel's area. 2. Pull the layers apart in a side view. 3. Move the tooltip to the front of the header group. 4. Bring the layers together so the main panel still covers the tooltip. 5. Open it as a popover so it moves above both groups.
  - Numbers: The header is `10`, the main panel `20`, and the tooltip `9999` in Pitfall 1.
  - Nearest: `the-focused-button-slides-under-the-bar`. This shows a whole subtree losing the paint order comparison and one child moving to the top layer.

- **the-url-pushes-the-next-cell-out** (A)
  - Heading: Pitfall 2: a flex item that refuses to shrink
  - Idea: An unbreakable URL sets a floor on one flex item's width and pushes its neighbor past the row edge.
  - Rests on: "An item will not shrink below its min-content size, so one unbreakable string, a `<pre>` block or a nested scroll container blows the row wider than its container."
  - Steps: 1. Start with two short cells inside a marked row. 2. Feed a long URL into the first cell. 3. Let that cell widen and push its neighbor past the edge. 4. Apply `min-inline-size: 0` and `overflow-wrap: anywhere`. 5. Move URL fragments down onto more lines as the neighbor slides back inside.
  - Numbers: The example sets a `600px` maximum and a `12px` gap. Its comment reports `340px` of overflow. The URL and cell widths are unspecified.
  - Nearest: `the-card-is-laid-out-before-it-slides`. This shows one item's content pushing a sibling out of bounds until the text can wrap.

- **the-empty-track-gives-its-space-back** (A)
  - Heading: 6.5 Grid: tracks, areas and the two `auto-` keywords
  - Idea: `auto-fit` collapses an empty track and gives its space to the occupied tracks.
  - Rests on: "`auto-fit` collapses empty tracks to zero, so those same three stretch to 389px each."
  - Steps: 1. Lay out four tracks across a fixed container. 2. Slide three cards into the first three tracks. 3. Keep the fourth slot open under `auto-fill`. 4. Switch to `auto-fit` and collapse the empty slot and its gap. 5. Let the three occupied tracks widen to fill the space.
  - Numbers: The page gives `1200px`, a `260px` minimum, and `16px` gaps. Four tracks are `288px` each. Three are about `389.33px` each.
  - Nearest: `placeholder-gives-way-then-refills`. Here an empty slot disappears and the occupied slots share the freed space.

- **the-menu-flips-around-its-anchor** (A)
  - Heading: 6.10 Selectors, scope and positioning that replace JavaScript
  - Idea: An anchored menu follows its trigger and flips above it when there is too little room below.
  - Rests on: "**Anchor positioning ties one element's position to another, in CSS.**"
  - Steps: 1. Open the menu below a trigger in the middle of the viewport. 2. Move the trigger toward the bottom edge. 3. Show the space below shrink until the menu would cross the edge. 4. Place the menu above the same trigger. 5. Move the trigger back up and show the menu return below.
  - Numbers: The example starts at `anchor(bottom)` and uses `flip-block`. The menu height and travel distance are illustrative.
  - Nearest: `the-focused-button-slides-under-the-bar`. Here the menu changes sides around its own moving trigger when the first placement runs out of room.

**Page faults**

- "`auto-fill` creates as many tracks as fit and **keeps the empty ones**, so three cards in a 1200px container sit at 260px each with space to the right." With the shown `1fr` maximum, four tracks share the available width. `(1200 - 3 × 16) / 4 = 288px` per track.
- "`flex: 1`" is listed as giving "all items equal width regardless of content". §6.4 then shows `flex: 1` still overflowing because the automatic minimum can hold one item at its min-content width.
- "Every declaration for a property is collected, then ordered by origin and importance, then layer, then specificity, then source order." §6.10 puts scoping proximity between specificity and source order.
- "The symptom is always the same: a container that is wider than its declared `max-width`, with no rule anywhere in DevTools that explains the width." The example caps the row at `600px`. Its own comment describes the content extending `340px` past the container.

## frontend_delivery_and_observability/frontend_delivery_and_observability.md
**Clips**

- **the-map-and-crash-take-separate-routes** (A)
  - Heading: 6.6 Error tracking and source maps
  - Idea: The build sends the source map to the tracker, where it joins a later crash report by debug ID.
  - Rests on: "The source map is the only thing that turns that back into `at submitOrder (src/checkout/submit.ts:74:11)`."
  - Steps: 1. Split the build output into a bundle and a source map with matching debug IDs. 2. Send the bundle to the CDN and the map to the tracker. 3. Load the bundle in a browser and send a crash frame to the tracker. 4. Join the frame to the stored map at the matching ID. 5. Follow the generated position to the original source line.
  - Numbers: The example maps `app-B7xK2p9q.js:1:48291` to `src/checkout/submit.ts:74:11`.
  - Nearest: `number-jumps-to-the-letter`. This shows two artifacts taking separate routes and joining before the position lookup can happen.

**Page faults**

- "`web-vitals` is at **v6** (6.2.3, 2026-10-05), which reports soft navigations where the browser supports them; the FID export was removed in v5." The paragraph says it was verified on `2026-09-02`, 33 days before the stated release date.
- "Exactly one file may be mutable." §6.2 also publishes a stable `/build.json` whose build ID changes. §6.1 gives `/sw.js` a separate `no-cache` rule.
- "Vitals are one small beacon per page view and are usually kept at 100 percent; a 250-byte beacon at 40,000 page views a day is 10 MB." The sum is right for one beacon per view. The code sends one beacon per metric callback and registers four callbacks. One report from each would yield 160,000 beacons and 40 MB.
- "The reserved `minHeight` is what makes the fallback safe rather than merely faster: even when the bootstrap guess is wrong, the correction swaps content inside a fixed box and contributes no layout shift." `minHeight: 520` sets a floor. A replacement hero taller than `520px` can still grow the box and move content below it.

## frontend_testing_and_ci/frontend_testing_and_ci.md
**Clips**

- **both-headers-pass-in-the-room-with-no-layout** (A)
  - Heading: 6.1 What jsdom does not have
  - Idea: A sticky header and a broken one both pass in jsdom because neither gets a layout position.
  - Rests on: "That assertion is true in jsdom for any header, sticky or not."
  - Steps: 1. Put a sticky header and a regular header in two copies of the table. 2. Send the same scroll command to both jsdom tests. 3. Send both zero measurements to the assertion and show both pass. 4. Repeat in two real browser panes. 5. Scroll the rows up so one header stays at the top and the other leaves with the rows. 6. Send the two measured positions to the same check and show the broken header fail.
  - Numbers: The example sets `scrollTop` to `4,000` and checks for a top coordinate of `0`. Use a borderless scroller at viewport top for the browser comparison.
  - Nearest: `rule-that-checks-nothing-stays-green`. This shows the same check passing two different headers in jsdom, then separating them when the browser lays them out.

- **the-fake-order-bypasses-the-client** (A)
  - Heading: Pitfall 2: mocking the client instead of the network (BROKEN → FIX)
  - Idea: Moving the fake to the request boundary makes the real client handle a rejected request.
  - Rests on: "A team shipped a client that turned every 401 into a blank page while 300 component tests passed, because every one of them mocked `getOrder` directly."
  - Steps: 1. Send a page's order lookup to the module stub. 2. Let the stub hand an order straight back to the page. 3. Move the fake beyond the real client. 4. Send the real request through the client to the interceptor. 5. Send a `401` back through the client's error path and show the blank page. 6. Run the fixed client and show the response lead to the sign-in link.
  - Numbers: The example uses order `o-9` and status `401`. The page reports `300` passing tests.
  - Nearest: `rule-that-checks-nothing-stays-green`. This shows where to move the fake so a response travels through the production branch the stub bypassed.

- **the-reply-waits-for-the-test-to-move-time** (A)
  - Heading: Pitfall 3: fake timers that freeze MSW `delay()` (BROKEN → FIX)
  - Idea: The test waits for a reply whose timer can move only when the test advances it.
  - Rests on: "`delay()` is a plain `setTimeout`, so once `vi.useFakeTimers()` replaces the timer functions the test owns the clock for mocked latency like everything else."
  - Steps: 1. Send the search request to the handler. 2. Park its reply behind the timer. 3. Show the test waiting for the reply as wall time moves and fake time stays still. 4. Restart and let the test keep the pending request without awaiting it yet. 5. Advance the fake clock so the reply leaves the handler and reaches the waiting test.
  - Numbers: The handler waits `300ms`. The fixed example advances fake time by `300ms`.
  - Nearest: `parent-waits-child-waits-pipe-is-full`. This shows the test releasing the reply by advancing a fake clock while the request is pending.

**Page faults**

- "Its false-positive rate multiplies by the number of snapshots per run, so scope decides whether anyone still reads the results." Using the page's formula, `1 - (1 - 0.002)^400` is about `55.1%`. Multiplication gives `80%`.

## http_in_the_browser_and_fetch/http_in_the_browser_and_fetch.md
**Clips**

- **one-body-splits-before-the-first-read** (A)
  - Heading: Pitfall 2: reading the body twice
  - Idea: Cloning before the first read gives the parser and logger separate branches of one response stream.
  - Rests on: "Every one of these consumes the body."
  - Steps: 1. Send response chunks down one stream to the logger. 2. Let the parser reach for that stream after the logger drains it. 3. Replay and split the stream before either reader starts. 4. Send matching chunks into both branches. 5. Let the parser drain its branch, then let the logger drain the queued chunks in the other.
  - Numbers: Pitfall 2 shows two consumers and one response per run. Chunk count is illustrative.
  - Nearest: `one-fetch-brings-eight`. This shows one incoming body feeding two readers that can drain their branches at different times.

- **the-stylesheet-leaves-before-the-html** (A)
  - Heading: 6.10 Requests the browser sends before the page asks: Early Hints and speculation
  - Idea: A server sends a hint that starts the stylesheet fetch while it is still building the HTML.
  - Rests on: "Early Hints let the server name critical resources while it is still building the HTML."
  - Steps: 1. Send a navigation request to the origin. 2. Keep the HTML at the origin while the database and template work proceed. 3. Send the `103` ahead of the HTML. 4. Send the stylesheet request from the browser and bring its bytes back. 5. Deliver the `200` HTML and show it pick up the stylesheet already waiting.
  - Numbers: `103` and `200` come from the example. It gives no fixed server delay.
  - Nearest: `the-lookahead-parser-fetches-past-the-stop`. Here a message from the server starts the fetch while the HTML is still at the origin.

- **the-decoder-fills-the-bar-past-the-end** (A)
  - Heading: 6.9 Compression: gzip, Brotli, zstd and shared dictionaries
  - Idea: The browser counts compressed bytes in the header and hands expanded bytes to the progress code.
  - Rests on: "`Content-Length` counts encoded bytes and the stream yields decoded ones:"
  - Steps: 1. Send compressed chunks and their total length to the browser. 2. Expand each chunk as it passes through the decoder. 3. Feed the expanded chunks into a progress bar sized for the compressed total. 4. Let the fill cross the end while more chunks still arrive. 5. Replay with the encoding header visible and show an indeterminate bar until the stream ends.
  - Numbers: The page measures `153,572` Brotli bytes and `584,202` decoded bytes. The broken bar would end at about `380%`.
  - Nearest: `the-slowest-pages-lose-their-beacons`. That clip shows a payload rejected at a size limit. This one shows a successful transfer counted on opposite sides of a decoder.

**Page faults**

- "`res.ok` (status 200-299) is the check; the rejection is a bare `TypeError` naming no cause." §6.4 gives two counterexamples. Deadline and user cancellation can reject with `DOMException` names `TimeoutError` and `AbortError`.
- "Every other 4xx is excluded: a `400` will be malformed again and a `401` token will be wrong again." The displayed retry set includes `408` and `425` as well as `429`.
- "With plain backoff, 5,000 clients that failed together retry at exactly 300 ms, 600 ms and 1,200 ms" gives three retry points. The shown three-attempt loop allows two retries. Its `300ms` and `600ms` are consecutive waits, so the retry times would be `300ms` and `900ms` with jitter removed and request time ignored.
- "No `res.ok`, so a `503` page reached `res.json()` and threw a `SyntaxError` the `catch` treated as a network error, retrying every 503 through the full ladder." The shown code uses `return res.json()` inside `try`. Its promise rejects after the function returns, so that `catch` misses the parse failure.
- "`max-age=60, stale-while-revalidate=600` took those nine off the network for any load within 11 minutes of the last, cutting steady-state volume by 64%." §6.6 says a request at second `300` serves the cached copy and refreshes it in the background. The stale window removes the wait for those calls, while the refresh still uses the network.

## images_media_and_fonts/images_media_and_fonts.md
**Clips**

- **the-browser-orders-before-the-grid-exists** (A)
  - Heading: 6.1 `srcset` and `sizes` arithmetic
  - Idea: A missing `sizes` sends a desktop card down the full-width download path before layout reveals its small slot.
  - Rests on: "If `sizes` is absent the slot is assumed to be the full viewport width, which is right for a hero and wrong for every card."
  - Steps: 1. Send identical image menus into two browser lanes before either grid appears. 2. Send the viewport width to one picker and the declared slot width to the other. 3. Pull the 1600w and 800w files from the server into their lanes. 4. Slide identical card grids into view. 5. Fit both photos into equal slots while their decoded pixel blocks stay side by side.
  - Numbers: The desktop rows use 1440 CSS px for the viewport, 360 CSS px for the slot, and DPR 2. The requests target 2880 and 720 device px and pick 1600w and 800w. At the same aspect ratio, 1,440,000 pixels versus 360,000 is 4×.
  - Nearest: `picture-flips-between-two-sizes`. Both cards here finish at the same size. The file choice splits before either card is laid out.

- **the-smaller-file-loses-at-decode** (A)
  - Heading: 5.3 Bytes are not the only cost: decode time in Meta's 2021 tests
  - Idea: The smaller AVIF reaches the phone first, then the JPEG passes it on the way from decoder to screen.
  - Rests on: "AVIF on iOS saved about 30% of file size and increased average decode time by 328%, so images loaded slower end to end."
  - Steps: 1. Send two versions of the same photo across equal-speed network lanes. 2. Let the smaller AVIF reach its decoder first. 3. Feed the JPEG into the other decoder. 4. Move the decoded JPEG to the screen while the AVIF is still in its decoder. 5. Bring the AVIF to the screen second.
  - Numbers: Meta's iOS results on the page give AVIF about 70% of the JPEG bytes and 4.28× its average decode time. The clip uses relative lane times.
  - Nearest: `extra-math-outgrows-the-memory-stall`. Here two copies of one image trade places between network arrival and first display.

- **one-letter-fetches-a-second-font-file** (A)
  - Heading: 6.7 Subsetting and `unicode-range`
  - Idea: One letter outside the base range brings a whole second font file across the network.
  - Rests on: "A stray character pulls in a whole file."
  - Steps: 1. Send the letters of an English word past the font-range list. 2. Bring the Latin file from the server and fill the word. 3. Insert a product name with `ł` beside it. 4. Route `ł` to the Latin-ext range while its neighbors use the loaded Latin file. 5. Bring the whole Latin-ext file across and move its `ł` glyph into the name.
  - Numbers: `ł` is U+0142 in the page's example. It falls within U+0100-02AF. The page goes from one font file to two.
  - Nearest: `read-only-the-needed-columns`. A single glyph inside a word pulls a whole second file, then glyphs from both files join in that word.

- **the-font-preload-misses-its-consumer** (A)
  - Heading: 10. Common Pitfalls
  - Idea: A font preload with the wrong request mode finishes, but the later font request cannot reuse it.
  - Rests on: "A preload without `crossorigin` is a no-cors request, so it does not match, and the font downloads twice."
  - Steps: 1. Send the preload request from HTML to the font server. 2. Return the file to the preload cache. 3. Send the CSS font request to that cache and show it pass the completed entry. 4. Bring a second copy from the server into the text. 5. Replay with matching modes and route the first copy straight from the cache into the text.
  - Numbers: The pitfall gives two downloads for the same URL. Matching modes let the later request reuse the one preload.
  - Nearest: `hover-starts-the-download-click-opens-the-widget`. The later consumer here misses a completed download because its request mode differs.

**Page faults**

- "The browser never reads your CSS grid during selection." Section 6.4 gives an exception. A lazy image with `sizes="auto"` can use its laid-out width.
- "Worked example. A product card is 360 CSS px wide on desktop, and the candidates are 400w, 800w, 1200w and 1600w." At the example's 1440 px viewport, the accompanying fix gives `(1440 - 96) / 4 = 336` CSS px. At DPR 2, that is 672 device px.
- "The card images had no `sizes`, so on a 390 px phone at 3x each 2-column card (about 187 CSS px) asked for 1170 device pixels and got the 1600w file, against an 800w need of 561 device pixels." The need is `187 × 3 = 561` device px. `800w` is the candidate width.
- "FIX 2: sizes mirrors the grid, the first row is eager, the rest lazy" The example sets `loading="lazy"` and shows no eager first-row variant.

## internationalization_and_intl/internationalization_and_intl.md
**Clips**

- **the-digit-joins-the-name** (A)
  - Heading: 5.5 Bidirectional text and isolation
  - Idea: A trailing digit moves with a right-to-left name until isolation keeps the name in its own run.
  - Rests on: "Isolation makes the inserted name one opaque unit, so the surrounding sentence keeps its order."
  - Steps: 1. Lay the name tiles and the digit out in stored order. 2. Pull the digit into the unisolated right-to-left run. 3. Lay that run out visually, with the digit now to the left of the name. 4. Reset and put an isolate boundary around the name. 5. Lay out the name inside that boundary while the digit stays to its right.
  - Numbers: The page uses `SAMIR` and `5`, with `5 RIMAS` before isolation and `RIMAS 5` after. The text isolate uses U+2068 and U+2069.
  - Nearest: `list-index-shifts-the-neighbours`. The stored order stays fixed here. A run boundary changes where existing tiles appear.

- **the-missing-hour-splits-two-arrivals** (A)
  - Heading: 6.8 Time zone traps
  - Idea: Across the spring clock jump, a calendar-day step and a 24-hour trip leave together and arrive an hour apart.
  - Rests on: "On 2026-03-08 in New York, adding 1 day to 01:30 gives 01:30 the next day, and adding 24 hours gives 02:30."
  - Steps: 1. Place two markers on March 8 at 01:30. 2. Jump the local clock from 02:00 to 03:00, leaving a gap on the wall-clock track. 3. Move the calendar marker to the same clock slot on March 9. 4. Bring the elapsed-time marker to that slot with one hour left to travel. 5. Move it one slot farther, to 02:30.
  - Numbers: The page gives the March 8, 2026 jump and the two March 9 arrival times. The first arrival takes 23 elapsed hours. The second takes 24.
  - Nearest: `id-clock-steps-back`. Here the clock jumps forward, and two operations from the same start land in different slots on the next day.

**Page faults**

- "The locale = negotiate([urlLocale, savedLocale, ...navigator.languages].filter(Boolean));" The actual declaration starts with `const locale`. With the page's `negotiate`, `de` returns `de`, but the checkout's `LOADERS` has no `de` entry. Calling `LOADERS[locale]()` then fails.

## javascript_language_semantics/javascript_language_semantics.md
**Clips**

- **the-getter-keeps-its-original-receiver** (A)
  - Heading: Pitfall 6: forgetting `Reflect` inside a trap
  - Idea: The same inherited getter reads from two different objects depending on whether the proxy forwards the receiver.
  - Rests on: "Vue 3's reactivity system passes the receiver through `Reflect.get(target, key, receiver)` in its proxy handlers for this reason: a getter on a reactive object must see the proxy as `this`, or the dependency on `this.first` is never tracked."
  - Steps: 1. Put `first: "Grace"` on each child and `first: "Ada"` on the target. 2. Send each child's `name` read through its proxy to the target getter. 3. Drop the child receiver at the plain-access trap and carry it through the `Reflect.get` trap. 4. Send each getter's `this.first` read back to its receiver. 5. Return `"Ada"` from the target and `"Grace"` from the child.
  - Numbers: Two paths use the `target`, `bad`, and `good` definitions in the example. Each path adds a read of the child's `name` after setting `first`.
  - Nearest: `self-call-skips-the-proxy`. Both reads here enter a proxy trap. The receiver passed through the trap determines where the getter's next read lands.

- **the-cleanup-stack-changes-hands** (A)
  - Heading: 6.11 Deterministic cleanup: `using`, `await using`, `DisposableStack`
  - Idea: A failed setup drains its own cleanup stack, while a successful setup hands the whole stack to the caller for later.
  - Rests on: "`adopt(value, onDispose)` registers a resource without a disposer, `defer(fn)` registers a bare callback, `use(value)` registers a value that already has `[Symbol.dispose]`, and `move()` hands everything to a fresh stack so the `using` exit does nothing."
  - Steps: 1. Push the abort controller and observer onto both setup stacks. 2. Throw before the timer is registered in one lane and pop its two entries in reverse order. 3. Register the timer in the success lane. 4. Move its three entries together into the caller's stack. 5. Exit setup with an empty local stack. 6. On unmount, pop the timer, observer, and controller from the caller's stack.
  - Numbers: The example registers three cleanup entries. The timer runs every 5,000 ms. Aborting the controller removes the registered resize listener.
  - Nearest: `saga-undoes-backwards`. The success path transfers the whole stack across a scope boundary and drains it later. The failure path drains the partial stack on exit.

- **the-native-method-falls-out-of-the-copy** (A)
  - Heading: Pitfall 2: patching a built-in prototype (SmooshGate, `contains`)
  - Idea: A native method prevents MooTools from adding its own, then the library's copy skips the native method.
  - Rests on: "A native method is non-enumerable, so the copy skipped it, and `Elements` lost `flatten`."
  - Steps: 1. Run the library with an empty `flatten` slot on `Array.prototype`. 2. Fill it with the library method and carry that method through `for...in` to `Elements.prototype`. 3. Reset with the native method already in the slot. 4. Send the library method away at the existence check. 5. Pass the native method over at the copy step and show the call reach an empty slot on `Elements`.
  - Numbers: The page gives Firefox Nightly in 2018 and two paths for the same method name.
  - Nearest: `the-stylesheet-falls-out-at-the-bundler`. Here an existing method stops the fallback from being installed, then enumeration leaves the existing method behind too.

**Page faults**

- `leaf.kind = "leaf";              // creates an OWN property, shadowing mid` The inherited `mid.kind` descriptor omits `writable`, which defaults to `false` under §6.3. The assignment throws in the example's strict mode.
- `tweet.id;                                   // 1050118621198921700, a different tweet` The input ends in `1728` and is a multiple of 128, the spacing between doubles at that magnitude. It is stored exactly. `1050118621198921700` is a shorter decimal rendering of the same double, so this example does not demonstrate rounding during parsing.
- `({}).isAdmin;                                      // true — for every object in the process` The shown assignment changes only the merge target's prototype. A separate `{}` still inherits from `Object.prototype`, which the shown merge never writes to.
- "`get` must report the target's exact value" The two `Object.create` lines in Pitfall 6 assign `first` but never read `name`. Neither invokes the getter or returns the value in its comment. The receiver example needs a `name` read on each child.
- "The diff was 11 lines, and an ESLint `no-var` rule made bugs 1 and 3 unrepeatable." Bug 1 uses `const deps = new Map()`. `no-var` catches the loop declaration in bug 3 and allows the declaration in bug 1.

## linting_formatting_and_code_quality/linting_formatting_and_code_quality.md
**Clips**

- **the-first-type-rule-brings-in-the-program** (A)
  - Heading: 6.2 Syntactic rules versus type-aware rules
  - Idea: The first type-aware rule waits for the checker to assemble the program, then later rules use the same program.
  - Rests on: "Building the program is the same work `tsc` does; a lint run that was 46 seconds syntactic becomes 187 seconds with the first type-aware rule enabled, and adding the next twenty type-aware rules costs almost nothing on top, because they share the program."
  - Steps: 1. Send a source file down two lint lanes. 2. Let the syntax lane inspect its tree and finish. 3. Stop the type-aware rule at `saveCart` and draw the imported files and declarations into the checker. 4. Trace the call to its declaration and carry `Promise<void>` back to the rule. 5. Send the remaining rules to the same assembled program without another file-gathering pass.
  - Numbers: The page gives 46 s and 187 s on 4,200 files, a 141 s increase and about 4.1× the original time. The `saveCart` declaration is three files away in the example. The next 20 rules share the program.
  - Nearest: `each-read-pulls-layout-into-the-loop`. The first type query waits for a build shared by the later rules. The clip follows imports to the declaration that supplies the missing type.

**Page faults**

- "The two lint lanes are a real choice, not a pipeline: teams run the fast one on every save and the slow one in CI, or they run only one." The §6.6 CI script runs both in sequence with `npm run lint:fast && npm run lint`.

## modules_bundling_and_the_build_pipeline/modules_bundling_and_the_build_pipeline.md
**Clips**

- **one-registration-keeps-the-chart-branch** (A)
  - Heading: 5.2 What a side effect does to reachability
  - Idea: A top-level registration keeps an unused chart module and the code its registration needs.
  - Rests on: "The only difference is one top-level call in a file three edges away that `main.ts` never mentions."
  - Steps: 1. Send the same date import into two copies of the barrel. 2. Pull the date module into both outputs. 3. Drop the unused chart branch from the first graph. 4. In the second graph, follow the registration call into the chart library. 5. Move that branch into the second output beside the date code.
  - Numbers: Two import edges to `charts.ts` in the diagram. The diagram labels its example outputs 4.1 KB and 312 KB.
  - Nearest: `the-stylesheet-falls-out-at-the-bundler`. Here, an observable call pulls a branch into the output.
- **an-accepting-parent-stops-the-reload** (A)
  - Heading: 6.5 Dev server versus production build, and HMR
  - Idea: A module update walks up its importers until one accepts it or the entry reloads the page.
  - Rests on: "If no ancestor accepts, propagation reaches the entry and the runtime performs a **full reload**."
  - Steps: 1. Open a dialog and scroll down in both tabs. 2. Send the same edit up both import graphs. 3. Stop one update at an accepting parent and swap the code there. 4. Let the other reach the entry and replace the page. 5. Show the dialog and scroll position survive only in the first tab.
  - Numbers: Two illustrative tabs replay the same edit. The page gives no timing.
  - Nearest: `reload-leaves-the-old-class-behind`. Here, the update travels up the importer graph and can stop before a reload.
- **the-import-map-takes-the-hash-change** (A)
  - Heading: 6.9 Sharing code at runtime, and caching the build itself
  - Idea: A stable import name lets an import map take a file URL change while the importing files stay reusable.
  - Rests on: "Bundlers also use import maps as an output: a build can emit stable names (`app/router.js`) mapped to hashed files, so changing one chunk does not change the hash of every chunk that imports it."
  - Steps: 1. Load and cache a caller and its router in each lane. 2. Edit the router and send its replacement to a new hashed URL. 3. In the direct URL lane, move the new URL into the caller and give the caller a new hash too. 4. In the map lane, move the URL into the map and leave the caller's bytes in place. 5. On return, fetch both files in the first lane and reuse the cached caller in the second.
  - Numbers: One changed router and one caller per lane for the example. `app/router.js` is the page's stable name.
  - Nearest: `a-leaf-edit-sends-the-vendor-chunk-back-over-the-wire`. Here, the files are already split, and the map stops the URL change from spreading to the caller.

**Page faults**

- "The only difference is one top-level call in a file three edges away that `main.ts` never mentions." The diagram shows two import edges from `main.ts` to `charts.ts`, through `utils/index.ts`. It also marks `crypto` as `KEEP` without showing any path from the registration call to that sibling.
- "Measured in a real app: three icons from a 1,412-icon barrel added **298 KB** of minified JavaScript, and the same three by deep path added **1.9 KB**." Pitfall 1 lists 298 KB as the whole output and 296.4 KB as the icon share, leaving 1.6 KB of other code.
- "**\"First load JS\"** counts every byte fetched, parsed and executed before the route is interactive" includes render-blocking CSS later in the same sentence. CSS can delay the route, but its bytes are not JavaScript.

## package_management_and_supply_chain/package_management_and_supply_chain.md
**Clips**

- **the-import-finds-a-neighbours-package** (A)
  - Heading: 6.1 Flattening, and the phantom dependency it invented
  - Idea: An undeclared import can climb into a hoisted package and later follow the same path to a different version.
  - Rests on: "This is a **phantom dependency**: code importing a package it never declared, working entirely by accident of layout."
  - Steps: 1. Move the UI kit's `date-fns` copy to the root during install. 2. Send the app's import up to that copy. 3. Upgrade the UI kit and replace the root copy. 4. Send the unchanged import up the same path to the replacement. 5. Replay with the strict layout and stop the import at the app's missing link.
  - Numbers: Pitfall 1 gives `date-fns@3.6.0` before the UI kit upgrade and `date-fns@4` after it.
  - Nearest: `record-walks-up-to-the-parent-logger`. Here, another package's install changes what the same upward lookup finds.
- **the-hook-reads-the-empty-dispatcher** (A)
  - Heading: 5.4 Two copies of React, one dispatcher
  - Idea: The renderer sets the active dispatcher in one React copy, but the component's hook goes to the other.
  - Rests on: "Two module instances mean two dispatchers: the component renders under one and calls `useState` from the other, and the error names your component even though your component is fine."
  - Steps: 1. Follow the renderer's import to the root React copy. 2. Put the active dispatcher in that copy. 3. Follow the component's hook call to its library's nested copy. 4. Stop the call at the empty dispatcher. 5. Replay with both imports pointing to the root copy and let the hook reach the dispatcher.
  - Numbers: Two copies in §6.3, `19.2.0` at the root and `18.3.1` under the library.
  - Nearest: `same-name-two-sets-of-weights`. Here, one render sends a write and a read to separate copies of module state.

**Page faults**

- "It reads a set of version ranges, picks one version per package satisfying all of them, and writes that solution to disk in a shape the module resolver can walk." §6.3 shows two versions of the same package in one tree, `react@19.2.0` and `react@18.3.1`.
- The `npm ci` Reads cell says "the lockfile only". The error immediately below says `package.json` and `package-lock.json` must be in sync, so the command reads both to check them.
- "**The threat is transitive.** You audit 30 direct dependencies; the attacker publishes to one of the other 1,070." The overview says roughly 1,100 packages, so 1,100 minus 30 leaves roughly 1,070. §6.5 then calls the 1,100 figure "maintainer accounts", while the overview attributes the packages to "several hundred people".

## pwa_service_workers_and_offline/pwa_service_workers_and_offline.md
**Clips**

- **the-cache-miss-goes-around-the-worker** (A)
  - Heading: 6.3 The strategies, in code
  - Idea: A static cache route can answer while the worker sleeps, and a miss goes to the network without waking it.
  - Rests on: "A miss in a `{ cacheName }` source goes straight to the network, never to the `fetch` handler, so route to it only URLs the install step precached."
  - Steps: 1. Send a hashed asset request to the browser's route table. 2. Take the hit from the named cache back to the page. 3. Send a second matching request for a missing asset. 4. Route the miss to the network past the sleeping worker. 5. Send an unmatched navigation through worker startup and into the `fetch` handler.
  - Numbers: The page gives about 50 ms for startup, 250 ms on mobile, and over 500 ms on a slow device.
  - Nearest: `the-lookahead-parser-fetches-past-the-stop`. Here, the route serves the request without waking the code that would normally handle it.
- **disk-pressure-clears-all-three-stores** (A)
  - Heading: 4.2 Quota, eviction and persistence
  - Idea: Disk pressure can remove a site's saved records, cached responses, and files together.
  - Rests on: "Neither number is a promise: storage defaults to the **best-effort** bucket, and under disk pressure the browser evicts least-recently-used origins whole, with no observable event."
  - Steps: 1. Move a note, a cached response, and a file into three stores under one site. 2. Bring another site to the front of the use order. 3. Fill the disk and remove the older site's whole storage block. 4. Reopen that site and send three reads into empty stores. 5. Replay with persistence granted and keep the block in place.
  - Numbers: Three stores share the origin pool in §4.2. Two sites illustrate the eviction order.
  - Nearest: `old-files-drop-whole`. Here, one eviction removes data across three storage APIs at once.

**Page faults**

- "The decisive property is the first column. `localStorage` is the only one that blocks" conflicts with the table, which also lists `sessionStorage` as synchronous.
- The outbox comments say "insertion order = replay order" and "FIFO: order is causality". The store uses random UUIDs as primary keys. `getAll("outbox")` reads in key order, so a rename can go out before its create.
- "The page calls `registration.sync.register(\"outbox\")`; the worker answers a `sync` event with `e.waitUntil(flushOutbox())`, and a rejected promise schedules another attempt." The shown `flushOutbox()` returns normally on a 5xx or a fetch failure. Those paths leave work queued without rejecting the promise that would request a retry.
- The comment "delete ONLY after the 2xx" conflicts with the preceding code, which also deletes on non-409 errors below 500 and after a handled 409.
- The title rule is "last-write-wins by server receipt time, loser kept". The code assigns `local[f]` whenever it treats a title as contested. It never compares receipt times for that field. Its `both` check also uses a record-level timestamp, so a server edit to the body can mark a local title edit as contested.
- "A lost edit is never silent and never unrecoverable" conflicts with "Losing a title silently is acceptable" and with the stated 90-day limit on keeping both copies.

## realtime_in_the_browser/realtime_in_the_browser.md
**Clips**

- **the-event-stream-holds-a-socket-slot** (A)
  - Heading: 6.3 The two real limits of SSE
  - Idea: A live SSE response holds one of the browser's HTTP/1.1 sockets while HTTP/2 can carry images beside it on the same connection.
  - Rests on: "Browsers allow 6 per origin and an open stream holds one for its whole life, so two tabs plus a stream and the third tab's images queue."
  - Steps: 1. Park an SSE response in one HTTP/1.1 socket. 2. Send five short requests into the remaining sockets. 3. Queue the next image until a short request leaves. 4. Replay on HTTP/2 with the SSE response in one stream. 5. Send the image down another stream while SSE stays open.
  - Numbers: Six HTTP/1.1 connections and roughly 100 HTTP/2 streams from §6.3. Five short requests fill the other five slots in the example.
  - Nearest: `slow-call-holds-the-connection`. Here, the event stream stays open in both runs, and multiplexing gives the image a path past it.
- **a-brief-open-cannot-reset-backoff** (A)
  - Heading: 6.6 Reconnect: backoff, jitter, cap, stability
  - Idea: A connection that closes quickly keeps its retry history when only a stable connection can clear it.
  - Rests on: "And a load balancer that accepts a connection then closes it 100 ms later produces a perfect `onopen` every time, so resetting the counter there turns backoff into a tight loop at `BASE`."
  - Steps: 1. Send two clients into the same load balancer. 2. Accept both and start a stability timer in one client. 3. Cut both connections before that timer ends. 4. Send the reset-on-open client around the same short loop and move the other into wider retry windows. 5. Let one connection stay open long enough to clear its retry history.
  - Numbers: 100 ms for the short connection in the prose, 10 seconds for stability, and a 30-second retry ceiling from the code.
  - Nearest: `retry-storm-with-jitter`. Here, one client's brief successes erase its retry history even without a crowd.
- **the-socket-follows-the-tab-lock** (A)
  - Heading: Pitfall 3: one socket per tab instead of one per user
  - Idea: A browser lock gives one tab the socket, and a waiting tab takes over when that tab closes.
  - Rests on: "When that tab closes the lock releases and the next waiting tab immediately becomes leader."
  - Steps: 1. Send three tabs to the same lock. 2. Give the lock and server connection to one tab. 3. Send a server update to that tab and branch it to the two followers. 4. Close the leader and pass the lock to a waiter. 5. Open the replacement socket and fan the next update out from the new leader.
  - Numbers: Three tabs illustrate the handoff. The page's scale example gives 5,000 users × 2.4 tabs = 12,000 separate sockets before sharing.
  - Nearest: `logout-fans-out-and-resets-locally`. Here, a waiting tab takes ownership of the shared connection and becomes the next sender.

**Page faults**

- "The first bar is capped at 30 s, the second is uncapped doubling: by attempt 8 that client is 64 seconds from noticing the server returned." With the shown formula and preincrement, the uncapped attempt 8 ceiling is `0.5 × 2⁸ = 128` seconds. The same formula gives 32 seconds before the cap on attempt 6, so that jitter window is 30 seconds, not 16. Across that window, 40,000 retries average about 1,333 per second.
- "A restart disconnects 40,000 tabs, and 500 ms later all 40,000 arrive together" conflicts with §6.6's first retry ceiling of `500 × 2¹ = 1,000` ms. Pitfall 1 has the opposite mismatch. Its comment says "1 s later 40,000 handshakes arrive inside 80 ms", but its first delay is `1000 × 2¹ = 2,000` ms.
- The comment "~7 min of trying" exceeds even the maximum scheduled wait in §6.6. The 12 retry ceilings sum to `1 + 2 + 4 + 8 + 16 + 7 × 30 = 241` seconds, about four minutes before handshake time. Full jitter averages half that wait.
- "After 6 reconnects" the example claims "every message is rendered 6 times". The code adds the same `pushLocalEdits` callback to the same event target. `addEventListener` deduplicates that registration, and `ws.onmessage` is assigned once per socket.
- "Every affected agent was on a hotspot, whose CGNAT dropped the mapping after 120 seconds of silence" conflicts with the case study's 60-second ALB idle timeout. On the same silent connection, the ALB reaches its limit first. The case needs another fact to explain why the hotspot was the first point of failure.

## the_dom_and_web_apis/the_dom_and_web_apis.md
**Clips**

- **the-div-lands-before-the-table** (A)
  - Heading: 6.1 The DOM is not your HTML
  - Idea: The HTML parser moves a misplaced `div` before the table and inserts a `tbody` around the row.
  - Rests on: "They diverge the moment the parser fixes malformed markup or JavaScript mutates anything."
  - Steps: 1. Feed the opening table tag into the parser. 2. Send the `div` and its text through the parser into a slot before the table. 3. Insert a `tbody` inside the table. 4. Send the row into the `tbody` and the cell into the row. 5. Serialize the tree back into tags so both changes appear in the output.
  - Numbers: One `div` moves and one `tbody` appears in the example in 6.1.
  - Nearest: `the-native-method-falls-out-of-the-copy` drops a method during a copy. This shows the parser moving a node and inserting a parent that both appear in the serialized output.
- **one-click-walks-down-and-back** (A)
  - Heading: 5.2 The three phases of event propagation
  - Idea: One click passes listeners on the way to its target and on the way back, carrying the same target throughout.
  - Rests on: "**Events have three phases** — capture down, target, bubble up — and delegation is the direct consequence of the third."
  - Steps: 1. Press the button and give the event a button-shaped marker. 2. Send it from `window` down through the capture listeners. 3. Run the button's capture listeners, then its other listeners. 4. Send the event back through the bubble listeners. 5. Add a new row and send its button's click up to the existing parent listener.
  - Numbers: The diagram marks four ancestor stops each way and one target stop. The delegation example adds 200 rows without rebinding.
  - Nearest: `record-walks-up-to-the-parent-logger` goes up the tree. This shows the trip down first and the original button marker reaching a shared listener on the way back.
- **the-swipe-waits-for-permission** (A)
  - Heading: 6.6 Passive listeners
  - Idea: A swipe waits while a non-passive listener can cancel it, but moves the page while a passive listener still waits for the main thread.
  - Rests on: "That is the design: a non-passive listener *might* cancel, so the compositor cannot move a pixel until the main thread reports back, and the region becomes a non-fast scroll region."
  - Steps: 1. Start the same swipe on two carousels while both main threads are busy. 2. Send both events to the main-thread queues. 3. Hold one carousel in place while the other follows the finger. 4. Free both queues and run the listeners. 5. Send back the non-passive listener's reply and let its carousel catch up.
  - Numbers: Two listener settings. The page's example reports 90-140 ms faster with the passive setting.
  - Nearest: `the-same-slide-takes-two-rendering-paths` waits for layout and paint. This shows identical scroll work waiting for a listener's reply.

**Page faults**

- "and both fire at step 5 in registration order." The diagram says "TARGET (capture listeners, then bubble)". At the target, capture listeners run first, even if a bubble listener was registered earlier.
- "// BROKEN — 40 forced layouts on every one of ~60 scroll events per second" and "// BROKEN 1 — visibility polled per post, per scroll event: 2,000 forced layouts at 60 Hz" count geometry reads as layout flushes. The first loop writes only for cards in view. The second shows no DOM write between reads, so it cannot establish one flush per post.
- "}                                                    // Three sources of truth, two stale." The example updates `cart` and removes the row. Only the badge stays stale. The page's own count is six required writes minus five made, leaving one missing write.

## the_event_loop_and_scheduling/the_event_loop_and_scheduling.md
**Clips**

- **each-microtask-refills-the-drain** (A)
  - Heading: 6.2 Tasks versus microtasks — the distinction that matters most
  - Idea: A microtask chain keeps refilling the queue that blocks paint, while a timer chain lets the loop reach paint and input between steps.
  - Rests on: "It is drained, not stepped."
  - Steps: 1. Start the same work in two lanes and send a click to each. 2. In one lane, run a microtask and put its successor straight back into the drain. 3. In the other, put the successor into the timer queue and leave the drain empty. 4. Let a frame and the click through the timer lane while they wait in the other lane. 5. Empty the last microtask and let the waiting click and frame through.
  - Numbers: The example uses 500 steps at 1 ms each, or about 500 ms of work in either lane. The timer lane also waits for scheduled timers.
  - Nearest: `event-loop-freeze` shows work holding the loop. This shows the queue rebuilding the freeze one short callback at a time.
- **the-buffer-crosses-and-the-handle-stays** (A)
  - Heading: 6.7 Web Workers — a second thread, not a second DOM
  - Idea: A transfer moves the buffer to the worker, leaves an empty handle at the sender, and lets the page handle input during the parse.
  - Rests on: "A **transferable** (`ArrayBuffer`, `MessagePort`, `ImageBitmap`, `OffscreenCanvas`) moves ownership instead, at constant cost, leaving the sender's handle detached."
  - Steps: 1. Put the CSV buffer in the main-thread lane. 2. Move it whole through the worker's message slot. 3. Leave the sender's handle in place and show a read fail there. 4. Parse on the worker while the main thread runs a click handler. 5. Send the parsed rows back to the main thread and paint the table.
  - Numbers: The worker example uses a 40 MB CSV and a 1.8 s parse.
  - Nearest: `the-view-stays-with-the-detached-buffer` shows a saved view left behind when Wasm memory grows. This shows the existing bytes moving to a worker and the parsed result coming back.

**Page faults**

- "Only the middle one produces no paint at all, which is why a total freeze is diagnostically useful: it points at a microtask chain, not at slow code." Section 5.1's single 180 ms task also produces no paint while it runs. Section 6.1 says both can starve rendering.
- "// 500 turns, ~2,500 ms wall clock (1 ms work + a >= 4 ms clamp each)." Section 6.8 applies the 4 ms minimum only after nesting exceeds 5. About 2,500 ms is a rough estimate. The clamp does not apply to every step.
- "One yield per 50 ms of work is at most 20 yields per second, and no single task grows into a long task." Section 6.6 defines a long task as 50 ms or more. The loop checks only after processing an item, so a chunk can also exceed 50 ms.
- "// intermediate frame paints and every click is answered within one frame." The preceding line gives chunks of about 18 ms. Section 6.4 gives 16.7 ms per frame at 60 Hz. A click just after a chunk starts can wait more than one frame for the chunk alone.

## the_node_and_edge_runtimes/the_node_and_edge_runtimes.md
**Clips**

- **the-poll-callback-sends-the-timer-around** (A)
  - Heading: 6.2 `setTimeout(fn, 0)` versus `setImmediate(fn)`
  - Idea: When both callbacks start inside poll, `setImmediate` gets the next stop and the timer must wait for the loop to come around.
  - Rests on: "Both outcomes are correct, so \"it depends\" is the right answer for the main module."
  - Steps: 1. At startup, put a timeout in the timer lane and an immediate in the check lane. 2. Show the timer going first when it is already due. 3. Replay with the timer still waiting and let the immediate go first. 4. Move both calls into the file-read callback at poll. 5. Send the immediate to check and carry the timeout around to timers.
  - Numbers: The timeout has a 1 ms minimum. The diagram puts poll at phase 4 and check at phase 5.
  - Nearest: `the-zero-timer-gets-in-front-of-paint` shows a browser timer racing paint. This shows how posting from poll fixes the order of two Node callbacks.
- **the-second-tick-passes-the-waiting-promise** (A)
  - Heading: 6.3 `process.nextTick` jumps the microtask queue
  - Idea: A `nextTick` callback can add another tick ahead of a promise job that was queued first.
  - Rests on: "Node drains **the whole nextTick queue, then the whole microtask queue**, after every callback and between every phase."
  - Steps: 1. Put the promise job into its tray first. 2. Put the first tick into a separate tray and the immediate into check. 3. Run the first tick and send the second tick back into its tray. 4. Run the second tick while the promise still waits. 5. Take the promise job, then move to check for the immediate.
  - Numbers: The page's example runs `sync`, `tick 1`, `tick 2`, `promise 1`, then `immediate`.
  - Nearest: `first-in-line-trades-first` serves the front of a line. This shows a later job from a separate queue passing an earlier job before the loop can move on.

**Page faults**

- "And after every lap libuv recomputes whether any **referenced handle or request** remains — which is why `node script.js` sometimes never exits: one open server, one unref'd interval or one live database pool keeps that count above zero." An `unref()`ed interval does not keep the process alive. Section 6.10 uses `unref()` on the shutdown timer so it cannot do that.
- "// At 20 logins/second the loop is 5 s behind within a second, and Kubernetes restarts the" counts all work that arrives. At 250 ms per login, 20 logins bring 5 s of work, but the thread can serve about 1 s of it during that first second. The backlog is about 4 s of work.

## web_performance_and_core_web_vitals/web_performance_and_core_web_vitals.md
**Clips**

- **the-shift-leaves-two-footprints** (A)
  - Heading: 6.3 How a layout shift score is computed, and how to reserve space
  - Idea: A late image pushes content down, and the shift score uses the union of the content's old and new footprints.
  - Rests on: "A single shift scores `impact fraction x distance fraction`."
  - Steps: 1. Put a full-width text block in the top half of the viewport and leave the image slot collapsed. 2. Send the image bytes into the slot and expand it. 3. Push the text down and leave an outline at its old position. 4. Join the old and new footprints, counting the overlap once. 5. Replay with the image space reserved and let the image fill it while the text stays still.
  - Numbers: On a square viewport, the block moves from 0-50% to 25-75% of its height. The union is 75%, so `0.75 × 0.25 = 0.1875`. The example image dimensions, `1200 × 800`, give a `3:2` ratio.
  - Nearest: `the-banner-overtakes-the-product-image` shows a change in which element wins LCP. This shows one moved element leaving two footprints and how their overlap affects CLS.
- **the-hidden-page-sends-a-visit** (A)
  - Heading: 6.8 Speculation Rules: loading the next page before the click
  - Idea: A prerendered page can send analytics before anyone visits it unless the page holds the call until activation.
  - Rests on: "Delay analytics and ad calls until activation."
  - Steps: 1. Hover over a link and build its page behind the visible page. 2. Run its script and send a visit marker into the analytics inbox. 3. Move away without opening the page and leave the marker in the inbox. 4. Replay with the marker held inside the hidden page. 5. Open the link, swap the prepared page into view, and release the marker.
  - Numbers: The table gives a 200 ms desktop hover trigger and a two-page concurrent prerender limit for `moderate`.
  - Nearest: `hover-starts-the-download-click-opens-the-widget` starts a download before a click. This shows page code running before activation and sending a visit for a page the user never opens.

**Page faults**

- "above that it discards one per 50, so a 150-interaction page reports roughly the third-worst." By that rule, `150 ÷ 50 = 3` discarded interactions. The fourth-worst remains.
- "Never — accumulated over the page lifetime" in the CLS table conflicts with "CLS is the worst window, not the lifetime sum." The page can track shifts throughout its life, but the score uses the worst window.
- "The element paints, or the user interacts" in the LCP table puts the end at a candidate's paint. A larger candidate can still paint afterward. Section 6.1 says the library finalizes LCP on the first interaction.
- "FCP at 780ms to LCP at 1140ms is just the 360ms the image needs." The gap is 360 ms, but the optimized breakdown gives a 550 ms TTFB, a 200 ms load delay, a 210 ms download, and a 180 ms render delay. At FCP, the download has already run for 30 ms. The gap is the remaining 180 ms of download plus 180 ms of render delay.
- "Reading `offsetHeight` or `getBoundingClientRect()` after writing to the DOM forces layout to run immediately, inside your handler, and it lands in INP's presentation delay." Section 6.2 puts time inside the handler in processing duration and puts presentation delay after the handlers.
- "One banner, one shift, already 1.875x the entire 0.1 budget" uses a distance fraction of `0.25` for any viewport. The fraction uses the larger viewport dimension. A move of 25% of the height gives `0.25` only when height is at least as large as width.
- "metric-matched fallback so the Inter swap moves nothing" conflicts with the fix table, which still attributes `0.005` CLS to the font swap.

## web_workers_and_client_threading/web_workers_and_client_threading.md
**Clips**

- **the-chart-keeps-drawing-while-the-pointer-waits** (A)
  - Heading: 6.6 `OffscreenCanvas`
  - Idea: The worker keeps drawing fresh chart frames while pointer input waits on the main thread.
  - Rests on: "The worker draws and the frame presents even while the main thread is stuck in a 300 ms task."
  - Steps: 1. Move canvas control to the worker. 2. Send fresh chart frames from the worker to the same canvas. 3. Start a long task on the main thread. 4. Move the pointer across the chart and queue its position on the main thread. 5. Keep drawing candles while the crosshair stays put. 6. End the task and send the pointer position to the worker. 7. Move the crosshair to the pointer.
  - Numbers: The 300 ms task comes from §6.6.
  - Nearest: `the-same-slide-takes-two-rendering-paths`. That clip moves an existing layer. This one draws fresh frames while the input that controls part of the drawing waits.

- **the-merged-book-comes-back-faster-than-it-can-open** (A)
  - Heading: A market terminal with a frozen chart and a socket per tab
  - Idea: The worker finishes each merge and sends a full book back, but opening those copies on the main thread makes pointer input wait.
  - Rests on: "The team moved parse and merge into a dedicated worker and
    posted `book.rows` back after each message."
  - Steps: 1. Send feed updates to the worker. 2. Merge each update and send a full stack of rows to the main thread. 3. Open each stack there as more stacks arrive behind it. 4. Let a pointer event reach the main thread while it is still opening a stack. 5. On the replay, fold several updates into one frame and send one typed buffer across. 6. Read the buffer and let the pointer event through.
  - Numbers: The case study gives 2,000 rows per post, about 40 updates per second, and 25 to 40 ms of deserialization per post. That demands about 1,000 to 1,600 ms of main-thread time per second. The typed buffer holds 2,000 × 16 = 32,000 bytes. Receive cost fell below 1 ms per frame.
  - Nearest: `the-buffer-crosses-and-the-handle-stays`. That clip sends a buffer away from the page to free it for input. This one shows copies coming back from the worker and blocking the page again.

- **the-file-lock-changes-hands-but-the-cache-stays** (A)
  - Heading: Pitfall 4: two tabs, one OPFS file
  - Idea: An exclusive file handle makes the tabs write in turn, but each tab can still write from its own stale page cache.
  - Rests on: "The first fix, retrying
    until the handle was free, let both tabs write in turns with separate page caches, and the
    database corrupted."
  - Steps: 1. Give two tabs cached copies of the same database page. 2. Give the file handle to the first tab and make the second wait. 3. Write the first tab's change to the file and release the handle. 4. Give the handle to the second tab while its old page stays in memory. 5. Write from that old page and overwrite the first change. 6. Replay with both tabs sending their changes to one writer that keeps one page cache.
  - Numbers: The pitfall supplies two tabs and one file. One page and two writes illustrate how a stale cache can cause damage.
  - Nearest: `two-offline-sales-of-one-item`. Here the tabs take turns under an exclusive handle. The stale page survives the handoff.

**Page faults**

- "The main thread now" would misquote the sentence. The page says "INP got worse, to **470 ms**: the main thread now
  spent 25-40 ms per post deserializing 2,000 row objects, 40 times a second." At 40 posts per second, deserialization alone would take 1,000 to 1,600 ms per second. Even the low end leaves no time for other main-thread work. The 40-per-second figure can describe arriving posts, but it cannot describe sustained deserialization at those costs.
- "Each tab's book worker subscribes to the channel directly,
  because `BroadcastChannel` works inside workers, so frames never touch any main thread." The leader code in §6.7 handles `ws.onmessage` on the leader tab's main thread before it broadcasts. Only the book workers receive the broadcast directly.
- "Safari still needs `require-corp`, so a page that wants
  `SharedArrayBuffer` in Safari must get CORP onto every cross-origin subresource or proxy it." The same section says "any
  third-party resource without CORS or CORP fails under `require-corp`." A cross-origin subresource loaded with CORS can pass without CORP.
- "`worker.terminate()` from the main thread and `self.close()` from inside both
  end the worker at once." `self.close()` discards queued tasks and lets the current task finish. Its `finally` block can still run.
