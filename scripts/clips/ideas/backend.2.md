
## api_contracts_and_schema_governance/api_contracts_and_schema_governance.md
**Clips**

- **fresh-sdk-from-a-frozen-spec** (A)
  - Heading: 14. Case Study
  - Idea: A partner generates a fresh SDK from a stale spec, so the SDK drops fields the service now sends.
  - Rests on: “A new partner integration, built entirely against the stale document, silently dropped the six added response fields, because its generated client had no model for them, and separately failed to parse the new Problem Details error shape, because the client expected the old flat structure.”
  - Steps: 1. Move the original spec from the service repo to the portal. 2. Add six fields to the live handler while the portal copy stays put. 3. Feed the portal copy into the partner’s SDK generator. 4. Send a live response through the freshly built SDK and show the six fields fall out before it reaches the app. 5. Send a later handler change through CI to generate a candidate spec. 6. Slide the candidate against the published spec and stop a field removal at the merge gate.
  - Numbers: Six added response fields and 14 months without a spec update, both from the case study.
  - Nearest: `new-producer-old-consumer-cannot-read`. Here the consumer is newly built from an old published copy, and the response arrives with fields missing from its decoded result.

**Page faults**

- “The `alt` branch is the whole point of this diagram: lint and diff both run unconditionally on every PR, but only a clean diff can merge, and the publish step runs after the merge.” The workflow runs only for changes under `contracts/**` or `proto/**`. Its OpenAPI diff step also skips when lint fails.
- “it catches exactly that omission.” The spec-first example describes a handler edit with no spec edit. The shown workflow skips a handler-only PR, and its diff compares two spec files. It never checks the handler.
- “the generated spec is *always* accurate to the code by construction” conflicts with “generation only guarantees the spec matches the code at generation time”. Section 10 gives a generated spec that stayed stale for 14 months.

## api_gateway_patterns/api_gateway_patterns.md
**Clips**

- **shared-ip-spends-both-users-budget** (A)
  - Heading: 10. Common Pitfalls
  - Idea: Two users behind one public IP spend from the same rate-limit bucket until the gateway keys the buckets by authenticated user.
  - Rests on: “Rate limit by authenticated user ID for logged-in endpoints, by API key for partner endpoints, and by IP only for public unauthenticated endpoints.”
  - Steps: 1. Send requests from two laptops through the same NAT. 2. Merge both request paths at the bucket for their public IP. 3. Send the first laptop’s burst through and drain the bucket. 4. Bounce the second laptop’s first request back to it. 5. Replay the same traffic with one bucket per authenticated user. 6. Drain the first bucket and pass the second laptop’s request through its own bucket.
  - Numbers: Two users for the clip. Section 6 supplies 200 tokens per full bucket and 100 tokens per second. The second request arrives before a refill.
  - Nearest: `two-companies-one-cache-key`. Here a shared key lets one user spend another user’s request allowance.

**Page faults**

- “a one-time 200-request cushion for bursts” conflicts with the refill example. An empty bucket recovers all 200 tokens after `200 / 100 = 2` idle seconds.
- “parallel   : max(40, 25, 15, 90)      =  90ms” gives the maximum of four branch p99s. The page p99 needs the maximum for each request before ranking the requests. With 100 requests, one catalog call and one inventory call can each take 150 ms on different requests while leaving all four branch p99s as stated. The page’s nearest-rank p99 is then 150 ms.
- “All three BFFs share one ALB entry point and one Redis-backed rate-limit store” leaves one BFF unaccounted for in the migration. Phase 5 names Mobile BFF and Web BFF.

## api_gateway_patterns/gateway_api_and_modern_proxies.md
none

**Page faults**

- “§6.9 below only covers the one thing that page does not” points to a missing section. The extension policy example is in §6.5.
- “the request-cost variance described in §12” points to a missing section. Section 7 discusses the variance.

## async_and_concurrency_patterns/async_and_concurrency_patterns.md
**Clips**

- **outer-future-finishes-with-an-inner-future** (A)
  - Heading: 6.1 CompletableFuture Pitfalls
  - Idea: `thenApply` hands the caller an unfinished order future inside a finished future, while `thenCompose` keeps the result pending until the order arrives.
  - Rests on: “Use thenCompose for sequential dependent calls.”
  - Steps: 1. Send the user lookup to an executor. 2. Deliver the user to the callback and send the order lookup out. 3. On the `thenApply` path, return the outer box to the caller with a pending inner box inside. 4. Deliver the order to the inner box later. 5. Replay with `thenCompose` and keep the caller’s one result box open until the order comes back. 6. Hand the caller the order.
  - Numbers: Two lookups, from `fetchUser` and `fetchOrderAsync` in §6.1. The two paths expose two nested futures and one composed future, respectively.
  - Nearest: `wait-returns-before-work-registers`. The order lookup has already started here. The outer future completes because its value is the pending inner future.

**Page faults**

- “It is a *blocking coefficient*: it asks what fraction of a task's life the thread is idle-but-occupied.” The page calculates the wait-to-compute ratio as `50 / 5 = 10`. The idle fraction is `50 / 55`, or about 91%.
- “A JVM unmount is roughly two orders of magnitude cheaper than a kernel context switch.” The page’s estimates give a range of 10 to 100 times, from `1 µs / 100 ns` to `10 µs / 100 ns`.
- “every virtual thread unmounts at every wait” conflicts with §6.2, which says a native frame can hold the carrier until the call returns.
- “bounded queue — fail fast if overwhelmed” conflicts with the selected `CallerRunsPolicy`. With a full queue and a running executor, the submitting thread runs the job and waits for it to finish.
- “per-request memory drops from ~1 MB to a few KB” conflicts with the case study’s four calls per request. Phase 3 counts four occupied platform thread stacks at about 1 MB each and four virtual thread stacks at a few KB each.

## auth_and_authorization_systems/auth_and_authorization_systems.md
**Clips**

- **sign-in-sends-two-tokens-on-different-paths** (A)
  - Heading: OpenID Connect (OIDC)
  - Idea: One sign-in gives the app an ID token for the local session and an access token to send with API calls.
  - Rests on: “The authorization server issues an ID token (a JWT) in addition to the access token.”
  - Steps: 1. Send the user from the app to the sign-in server. 2. Return two distinct token cards to the app. 3. Slide the ID card into the local session and show the signed-in user. 4. Attach the access card to an API request and send it to the resource server. 5. Return the resource to the app while the ID card stays in the local session.
  - Numbers: Two tokens from one sign-in, as described in the OIDC section.
  - Nearest: `each-hop-asks-for-a-smaller-token`. The two tokens leave the same issuer together and split by purpose. No service exchanges one for the other.

**Page faults**

- “JWT access tokens are stateless (server needs no DB lookup to validate, but cannot be revoked before expiry).” The page’s Redis blocklist rejects a listed JWT before expiry. Its TTL limits how long Redis keeps the entry.
- “the steady-state resident key count is `5000/60 × 15 = 1,250` keys” assumes each token has 15 minutes left when revoked. The code stores each entry for its remaining lifetime, so 1,250 is an upper bound at the stated rate.
- “Set the TTL to a fixed large value instead of `exp − now` and that same workload grows without limit” is wrong for a finite TTL. At 5,000 revocations per hour, a fixed 24-hour TTL levels off at about 120,000 keys.
- “It does not: `sk_live_` is a constant plus two characters” conflicts with the rest of that sentence. The two stored random characters reveal 12 bits, reducing the unknown part from 256 to 244 bits.
- “it revokes the whole token family and logs both out.” The example deletes refresh keys without revoking issued access tokens. It also issues refresh keys separately from family revocation, so it cannot enforce that claim across concurrent rotations.
- “Repository automatically scopes queries to current tenant” conflicts with the shown repository method. `findByIdAndTenant` uses the caller’s `tenantId` argument and never reads `TenantContext`.

## auth_and_authorization_systems/authorization_frontier.md
**Clips**
- **request-arrives-before-the-browser** (A)
  - Heading: PAR request/response pair (RFC 9126)
  - Idea: The client stores the full request at the authorization server before the browser carries its reference to the same server.
  - Rests on: "The client's browser redirect then carries only `client_id` and `request_uri`, nothing else."
  - Steps: 1. Move the full request from the client to the server on a direct path. 2. Park it in a server slot. 3. Send the reference back to the client. 4. Send the reference and client ID through the browser. 5. Use the reference to pull the parked request into the authorization flow.
  - Numbers: The §6 response gives the reference 90 seconds. The redirect carries two parameters.
  - Nearest: `second-time-only-the-number`. The full request takes a separate path, and the browser carries the reference on its first trip.

- **sign-in-works-after-offboarding-breaks** (A)
  - Heading: 10. Common Pitfalls
  - Idea: One app stops taking account updates from HR, but its separate sign-in path still creates accounts and hides the fault.
  - Rests on: "For eleven months, every *new* hire and every *departure* synced everywhere except that one app; new employees onboarded to it fine (a separate JIT path), but departures left the account active."
  - Steps: 1. Fan a departure update from HR through Okta to the apps. 2. Let it close the account at every app except one, where it bounces. 3. Send a new hire through that app's sign-in door. 4. Let sign-in create an account. 5. Match HR's departure list against the app's active accounts and pull out the matches.
  - Numbers: The pitfall gives 12 apps, one failed connector, 11 months, and 17 active accounts found by the audit.
  - Nearest: `unshare-reaches-the-index-late`. Here the exit path fails while a separate entry path keeps working.

- **one-transaction-token-two-workload-checks** (A)
  - Heading: 4.9 Call-Chain and Workload Identity: Transaction Tokens, ID-JAG, and Pod Certificates
  - Idea: One transaction token moves through the call chain while each caller proves its own workload identity on its link.
  - Rests on: "Every downstream hop forwards that token unchanged in a `Txn-Token` request header; the draft forbids carrying it in `Authorization`."
  - Steps: 1. Send the client token to the gateway. 2. Move it from the gateway to the TTS and bring back a transaction token. 3. Let the gateway prove its identity to orders and hand over the transaction token. 4. Let orders prove its own identity to payments and hand over the same token. 5. Let payments check the transaction token before it processes the charge.
  - Numbers: The §4.9 diagram shows one edge exchange and two internal links. The §6 token lifetime is 1,792,368,300 minus 1,792,368,000, or 300 seconds.
  - Nearest: `each-hop-asks-for-a-smaller-token`. Here the token goes straight through both links, with a separate caller identity on each link.

**Page faults**
- "Nothing sensitive ever appears in the browser-visible redirect — the front channel carries only an opaque `request_uri`, and the resource server enforces the exact transaction the user consented to, not a coarse scope." The §6 redirect also carries `client_id`.
- "An authorization server that relays an `authorization_details` array without checking it understands every `type` degrades RAR into an unenforceable label — the resource server that later reads the token has no earlier opportunity to reject a malformed or unsupported authorization shape, and by then the user has already granted consent to it." Section 4.2 says the authorization server can relay a type it does not understand, and puts enforcement at the resource server.
- "SCIM's `PATCH /Users/{id}` with `active: false` is one HTTP call, but the failure mode isn't "the call errors" — it's "the call never fires," because the HR system's leaver event and the app's SCIM connector are two systems that can drift out of sync with no visible symptom until an audit or an incident finds the gap." Pitfall 1 describes calls that fired and failed after the provisioning token expired.
- "Access is granted and revoked by IdP policy, so offboarding a user removes their agents' access to every connected app at once." The preceding flow gives the client an access token from a separate authorization server. The IdP policy blocks further grants. The flow gives no step that revokes tokens already issued.

## backend_security_owasp/backend_security_owasp.md
**Clips**
- **request-arrives-response-stops-at-browser** (A)
  - Heading: 4. Types / Architectures / Strategies
  - Idea: Two simple cross-origin reads reach the server, but the browser passes only the response with CORS permission to page script.
  - Rests on: "Note on CORS: a permissive CORS policy is an access-control bug because it lets another origin *read* your responses."
  - Steps: 1. Send two simple reads from page script through the browser. 2. Let both reach the server. 3. Return one response with CORS permission and one without it. 4. Pass the permitted response from the browser to the script. 5. Stop the other response at the browser.
  - Numbers: Two requests and two responses are illustrative. The CORS note gives no counts.
  - Nearest: `preflight-stops-before-the-cors-rules`. Here both requests reach the server, and the browser stops access to one response on the way back.

- **successful-login-replaces-the-old-hash** (A)
  - Heading: Password Hashing with BCrypt
  - Idea: The stored hash sets the work for verification, and a successful login can use the submitted password to write a higher-cost hash.
  - Rests on: "When you raise the application default from 10 to 12, existing cost-10 hashes still verify correctly (the verifier reads the cost from the stored string), and Spring Security's `DaoAuthenticationProvider` re-hashes a user at their next successful login when the encoder's `upgradeEncoding()` reports a weaker hash and a `UserDetailsPasswordService` is configured to store the new one."
  - Steps: 1. Send two login attempts for accounts with old hashes. 2. Bring each stored hash from the database to its verifier. 3. Run both checks at the stored cost. 4. Send the failed attempt back without a write. 5. Send the verified password through the higher-cost encoder and replace that account's stored hash.
  - Numbers: The page uses cost 10 and cost 12, or 1,024 and 4,096 rounds.
  - Nearest: `moved-object-fixed-on-first-read`. Reading the old hash leaves it in place. A successful check supplies the password needed to make its replacement.

**Page faults**
- "**Validate the scheme first** — an allowlist that only inspects the host lets `file:///etc/passwd` through." The shown host allowlist rejects a null host. This URI has no host.
- "Adding 1 doubles the work an attacker must do — and doubles your login time too." The round count doubles. The measured times do not double exactly. Cost 13 to 14 goes from 421 ms to 931 ms. Twice 421 ms is 842 ms.
- "Attackers reached personal data from 13 May 2017 and, per the House Oversight Committee's report, remained undetected for **76 days** until 30 July." Those dates are 78 days apart.
- "BCrypt is for password hashing where you cannot control the input space; a 256-bit random token has no input space to brute-force." A 256-bit random token has \(2^{256}\) possible values.

## backend_testing_strategies/backend_testing_strategies.md
**Clips**
- **consumer-contract-travels-to-provider-ci** (A)
  - Heading: Consumer-Driven Contract Testing with Pact
  - Idea: A contract from the consumer's mock test travels through a broker and becomes a test for the real provider.
  - Rests on: "The consumer and provider never call each other directly — the Pact Broker is the shared source of truth, so a provider change that breaks any consumer's contract fails in CI before it reaches a shared environment."
  - Steps: 1. Send an order-service request to the mock inventory service. 2. Return the expected inventory reply. 3. Move the agreed request and reply into the broker. 4. Pull the contract into provider CI and send its request to the real provider. 5. Compare the real reply with the contract and stop the build if the field type differs.
  - Numbers: The Pact example expects HTTP 200 and integer quantity 10 for `sku-1`. The case study supplies the string-versus-number failure.
  - Nearest: `recorded-refund-calls-stop-the-tool-release`. Here the consumer writes the expected reply and tests its own client against it before provider CI receives the contract.

**Page faults**
- "It is not a style preference — it is the only distribution where a four-figure test count still finishes inside a coffee break." The page's 70/20/10 suite takes 3,603.5 seconds. At the same rates, 990 unit tests, 9 integration tests, and 1 E2E test take 4.95 + 27 + 30 = 61.95 seconds.

## batch_processing_and_scheduling/batch_processing_and_scheduling.md
**Clips**
- **standby-reader-moves-the-cleanup-delay** (A)
  - Heading: 6.5 Reading from the OLTP database without hurting it
  - Idea: A cleanup conflict can cancel a reader on the standby, while standby feedback makes the primary keep the old rows the reader needs.
  - Rests on: "on a hot standby, a long query can conflict with replayed changes and be cancelled; `hot_standby_feedback = on` avoids that by holding back VACUUM on the primary instead"
  - Steps: 1. Start a long read on the standby. 2. Clean up old rows on the primary and send the cleanup record to the standby. 3. Let the record reach the reader and cancel it. 4. Reset and send the reader's snapshot horizon back to the primary. 5. Leave the old rows in place on the primary while the standby reader finishes.
  - Numbers: One primary, one standby, and one reader are illustrative. The table gives no counts for this conflict.
  - Nearest: `idle-transaction-blocks-vacuum`. Here the reader is on a different server, and feedback moves the cost from cancelling that read to delaying cleanup on the primary.

**Page faults**
- "That tuple is the primary key of the run ledger, the partition key of the output, and the argument a backfill passes." The §6.2 primary key is `(job_name, interval_start)`. It omits `interval_end`.
- "The wall-clock start time varies from run to run, and an interval-keyed job ignores it, which is why the retry and the backfill produce identical output." The case study reruns the previous two days to pick up late events. The interval stays fixed, but its rows and totals can change.
- "So `--interval=previous-day-utc` should be computed from that annotation (passed in through the downward API), and the job still checks the run ledger before doing anything." The page puts the annotation on the Job. The downward API reads the Pod's own annotations, so the Job annotation needs a separate transfer step.

## benchmarking_methodology/benchmarking_methodology.md
**Clips**
- **same-access-order-new-cache-collisions** (A)
  - Heading: 4.2 The sources of run-to-run variance
  - Idea: A layout shift can make the same accesses evict one another and change which build wins.
  - Rests on: "Changing nothing but the size of the environment block moved measured runtime by several percent and flipped a compiler-flag comparison."
  - Steps: 1. Run two builds with the same input and show which finishes first. 2. Show repeated reads in the first build landing in separate cache slots. 3. Grow the environment block and shift the displayed addresses. 4. Replay the same reads and let both land in one slot. 5. Show each refill evicting the previous entry until the other build finishes first.
  - Numbers: The table gives a 3% to 10% layout effect. The two cache entries are illustrative.
  - Nearest: `same-counts-other-order-more-misses`. Here the access order stays fixed. The addresses move.

- **profiler-charges-for-every-allocation** (A)
  - Heading: 10. Common Pitfalls
  - Idea: An allocation profiler adds work at each allocation and can reverse the order in which two implementations finish.
  - Rests on: "An allocation-heavy implementation and an allocation-free one were compared under an instrumenting allocation profiler."
  - Steps: 1. Send the same work down two lanes. 2. Route each allocation in one lane through an instrumenting gate. 3. Let the lane with no allocations finish first. 4. Reset both lanes and remove the gate. 5. Run the same work and let the allocation-heavy lane finish first.
  - Numbers: Pitfall 4 gives about 90 ns per allocation, a 22% win for the allocation-free version with the profiler, and a 6% win for the allocation-heavy version without it.
  - Nearest: `second-one-runs-on-a-hot-machine`. Here the penalty follows allocations even when the runs change order.

**Page faults**
- "If that A/A delta is 6%, every 5% improvement you have ever reported from that harness was noise." Section 2 says one pair cannot distinguish the effect from noise. That does not prove the effect was zero.
- "One pair of runs on this harness cannot show a 5% regression, and a 5% gate built on one pair will fire on about one clean commit in four." Three of 12 exceed 5% in absolute value. Only two are positive, so a gate for slowdowns would fire on two of 12, about one in six.
- "Nearest-rank percentiles." With 80 sorted values, nearest rank selects the 2nd and 78th values. The code uses those ranks as zero-based indices and selects the 3rd and 79th.
- "The rule is simple and unforgiving: **if the interval contains zero, you have not measured a change.**" The code reports `REAL` for `[-1%, 0%]` because both `lo > 0` and `hi > 0` are false.
- "`None` is not a bug in the detector." With 200 constant samples, the loop skips the fourth complete 50-sample window. The first window has no prior window, so only two can qualify, and the detector returns `None`.
- "real -- the interval excludes zero and clears the 2.0% floor -- but four times smaller than claimed." The interval excludes zero, but its endpoint at -1.6% is inside the 2.0% floor. Section 5.4 applies that floor to a single pair.

## caching_strategies_deep_dive/caching_strategies_deep_dive.md
**Clips**

- **waiters-bypass-the-live-lock** (A)
  - Heading: 6.3 Distributed Cache Stampede Prevention with Lua
  - Idea: The waiters run out of retries and flood the database while the first request still holds the refill lock.
  - Rests on: "Size the retry budget above your p99 rebuild time, or the fallback reintroduces the very stampede the lock exists to prevent."
  - Steps: 1. Four requests reach an empty cache slot. 2. One takes the lock and goes to the database. 3. Three circle between the retry timer and the empty slot. 4. Their retry budgets expire, and all three take the fallback path to the database. 5. The first request brings back the value after the others have started their queries.
  - Numbers: The code waits 10 × 50 ms = 500 ms, plus Redis trips. Show four callers and a 700 ms refill as examples.
  - Nearest: `cache-stampede-one-refill`. Here the waiters bypass a lock that is still held.
- **one-blob-evicts-five-entries** (A)
  - Heading: 10. Common Pitfalls
  - Idea: One large entry needs enough bytes to push several smaller entries out of an LRU cache.
  - Rests on: "When large objects fill the cache, many small objects are evicted to make room."
  - Steps: 1. Five small entries fill the cache. 2. A blob as wide as the cache arrives. 3. The oldest entry slides out, leaving a gap too small for the blob. 4. The other four slide out in LRU order, and the blob moves in. 5. A repeat read for a small entry falls through to the database.
  - Numbers: The blob is 10 MB on the page. Use five 2 MB entries and a 10 MB payload budget for the clip.
  - Nearest: `last-use-or-number-of-uses`. Here one new entry displaces several old ones because of its size.

**Page faults**

- "DB QPS just tripled." The table gives 30 to 100 queries/s, a factor of 3.33.
- "At 1,000 reads/s the first winner therefore shows up around 0.9s before expiry" At the stated rate and recompute time, about 89% of runs already have a winner by that point. The median is about 1.13 s before expiry.
- "Without XFetch, all 1,000 readers in the second AFTER expiry miss at once." With steady arrivals and a 0.2 s refill, about 200 arrive before the first refill completes.
- "A fresh uniform random draw in `[0,1)`, one per reader" includes zero, where `ln(U)` is undefined.
- "a stale entry is served while a background thread refreshes it." The shown code refreshes hot entries on a schedule. It has no path that serves an expired entry.

## case_studies/case_studies.md
none.

**Page faults**

- "share no patterns with the others and can each be read on their own." The LLM Serving API reserves per-tenant budgets, and the Multi-Tenant SaaS Backend also uses per-tenant quotas.

## case_studies/design_booking_system/design_booking_system.md
**Clips**

- **duplicate-key-forces-a-fresh-read** (A)
  - Heading: 4.2 The Idempotency-Key Lifecycle
  - Idea: A duplicate insert waits for the winner to commit, then the loser must roll back before it can read the saved reply.
  - Rests on: "Note the mechanic that trips people up: in PostgreSQL that error puts the whole transaction into an aborted state, and `ROLLBACK` (or `ROLLBACK TO SAVEPOINT`) is the only way to regain control."
  - Steps: 1. Two transactions carry the same request key to an empty slot in the unique index. 2. The first inserts, and the second waits at the slot. 3. The first commits its booking and saved reply. 4. The index rejects the second insert, and the failed transaction blocks its next read. 5. The loser rolls back, opens a fresh transaction, and takes the first reply back to the caller.
  - Numbers: Two attempts, one key, and one saved reply in the race described in §4.2.
  - Nearest: `idempotency-key-retry`. Here the retry reaches an uncommitted key and needs a fresh transaction to get the winning reply.

**Page faults**

- "at most one `CONFIRMED` booking may ever exist for a given physical seat" conflicts with cancellation and resale. The partial index limits simultaneous active bookings.
- "Distributed Redis lock is required when multiple JVM instances are running." §4.3 and §5 say PostgreSQL preserves correctness without it.
- "The check-and-insert is inside the same transaction as the booking" conflicts with the code. `reserveSeat()` looks up the key before it calls the transactional service. The shown call path also omits the stated rollback and fresh-read retry.
- "other seats are unaffected." Reservations for different seats in one event still update the same `event_inventory` row and can wait there.
- "this is what turns 85% of the on-sale spike's requests (§2) into a sub-millisecond rejection instead of a database round trip." The fast-fail check reads PostgreSQL. Also, 60,000 ÷ 400,000 gives the sale-wide success ceiling, so it cannot establish that 85% of requests fail at that check or at Redis during each peak second.
- "Uncontended total:" shows `~40-60 ms`. Its line items add to 28–53 ms. Steps 4–11 also include the idempotency and outbox writes listed again below them.
- "starts taking longer than its own 60-second interval and effectively stops making forward progress" misstates `fixedDelay`. A slow run can finish and release holds. The 60-second delay starts after it finishes.
- "leaves a `PENDING` booking stranded forever if the webhook is lost" conflicts with `releaseExpiredHolds()`. The sweep expires the booking. The payment can remain unreconciled.
- "Restore the missing partial unique index first, then compensate the later-committing booking by hand and treat the incident as P1." Runbook 4 puts compensation first. PostgreSQL also rejects the unique index build while both conflicting rows remain active. `created_at` records creation time, so it cannot establish commit order.
- "81 needed against a useful ceiling of 33" is followed by a pool of 40–50 server connections. PgBouncer can queue the excess, so this leaves 31–41 of the stated concurrent transactions waiting.

## case_studies/design_continuous_performance_platform/design_continuous_performance_platform.md
**Clips**

- **profiles-get-names-before-queries** (A)
  - Heading: 4.1 Profile ingest
  - Idea: Moving symbol lookup to ingest and packing profiles by service-hour removes repeated lookup and fetch work from each query.
  - Rests on: "66x faster on the same data, from two decisions: symbolize once at write instead of 43,200 times at read, and make the unit of storage the service-hour instead of the pod-minute."
  - Steps: 1. Pods send minute profiles to separate objects. 2. Two queries each pull the same objects through the symbol lookup station. 3. Move that station to the ingest path and send repeated stacks to one dictionary. 4. Pack rows with stack IDs into hourly segments. 5. The same two queries fetch those segments and resolve the stored IDs to names.
  - Numbers: 30 pods × 1,440 minutes = 43,200 objects. One day gives 24 hourly segments. Measured p95 fell from 92 s to 1.4 s, about 66×.
  - Nearest: `copies-merge-then-hours-merge`. Here symbol lookup also moves upstream, so the second query reuses work done before the first query arrived.
- **late-debuginfo-names-saved-frames** (A)
  - Heading: 4.1 Profile ingest
  - Idea: Ingest keeps a profile with raw addresses until compaction can match them to debug data for its build.
  - Rests on: "Storing unsymbolized and re-symbolizing during compaction converts a permanent data loss into a five-minute delay."
  - Steps: 1. A pod sends a profile with addresses and a build ID. 2. Ingest looks up the build ID and finds an empty slot. 3. The profile goes into storage with its addresses intact. 4. CI uploads the matching debug file. 5. Compaction brings the saved profile and debug file together, and named frames reach the flame graph.
  - Numbers: Five minutes is the delay in §4.1.
  - Nearest: `profile-lands-before-its-index-entry`. Here the late file supplies the names for saved addresses.
- **one-runner-change-cuts-many-series** (A)
  - Heading: 11. Interview Discussion Points
  - Idea: An environment change starts a fresh segment for each benchmark, so one runner update cannot pass for thousands of code regressions.
  - Rests on: "The deeper fix is that the results API should treat a comparability-key change as opening a new series segment, so the pre- and post-change points are never compared in the first place."
  - Steps: 1. Benchmark points flow from runners into parallel series. 2. A base-image update shifts the incoming points together. 3. With unbroken series, tickets pour into the team queues. 4. Replay the update and split each series where its environment fingerprint changes. 5. The shifted points start fresh segments. A later jump within one segment still sends a ticket.
  - Numbers: §9.3 gives 9,000 shifted series and 1,900 tickets in 40 minutes.
  - Nearest: `new-judge-looks-like-a-regression`. Here one recorded environment change splits many time series before they can file separate tickets.

**Page faults**

- "`results/day = 120 x 25 x 18`" omits the three metrics. With one row per metric, the estimate is 162,000 rows/day, 81 MB/day, and about 30 GB/year. That is 18 points per series per day. At one test per point and a 1% false-positive rate, the all-null estimate is 1,620 false positives, not 540.
- "Four filters, applied in order" introduces code and a table that both list five.
- "Benjamini-Hochberg across the whole daily batch" conflicts with `tick()`, which applies it to the candidates from each five-minute tick. The claim of "O(1) alerts" also fails. FDR controls an expected fraction of false discoveries and sets no fixed cap on alert count.
- "`MAX_MACHINE_HOURS = 20`" is called a hard budget, but the job gets `hours * 1.5`, up to 30 hours.
- "Fourteen accepted 2% ratchets are a 31% regression" rounds incorrectly. `1.02^14 - 1` is about 31.95%, which rounds to 32%.
- "noise floor is smaller than half the gate threshold" conflicts with `post_result()`. Its `>` check accepts equality.
- "A tenant that has misconfigured its agent to 1,000 Hz is sending 10x the traffic" confuses samples with profiles. The design sends one profile per pod per minute. Sampling produces 10× as many raw samples, but neither the profile count nor the compressed bytes must rise 10×.
- "`~40 ms/profile symbolization at ingest`" applies to 25% of profiles in §4.2. The capacity plan uses 30% native. Using 25% gives 19 ms per profile and about 6.65 cores at 350 profiles/s.
- "Cut the sampling rate, since agent overhead is 49% of the bill and scales linearly with it" fails the stated goal of halving total cost. Halving that line saves about 24.5% of the bill, leaving about $15,100/month.

## case_studies/design_event_driven_order_system/design_event_driven_order_system.md
none

**Page faults**

- “Support full-history replay: rebuild the CQRS read model, or backfill a brand-new consumer (e.g., a new fraud-scoring service), by replaying `order-events` from offset zero.” Kafka retains 7 days. `earliest` can be past offset zero, and older events need the archive.
- “`OrderShipped` never observed before `OrderCreated` for the same order” conflicts with §4.8. A consumer can send `OrderCreated` to the DLT and then process `OrderShipped`.
- “A consumer can commit its offset and then crash before finishing its business logic, or vice versa, and Kafka's redelivery on restart will present the same message again regardless of how strong the producer-side guarantee was.” If the consumer committed the offset past that record, restart resumes after it.
- “Deploying producers first would not have broken anything *here* only because the new field carries a default” assigns the default to the wrong read. Old readers skip the added field. New readers use the default when reading old events.
- “The retry ladder (1s, 2s, 4s, three attempts) bounds how long any single bad message can occupy that thread before `DeadLetterPublishingRecoverer` quarantines it to the `.DLT` topic and the consumer advances past the offset.” The initial attempt plus three retries gives four attempts. The 7 s covers the waits alone.
- “aggregate lag across 24 partitions diluted the one-partition spike enough to delay the page” conflicts with the alert on total lag. A partition adding 127 waiting messages/s crosses 10,000 in about 79 s if it stops advancing. The 5-minute hold would put the page at about 6 minutes 19 seconds. The oldest-message alert has a separate 30 s threshold.
- “Run the fixed projection as a new consumer group from `earliest` into a shadow table while the old read model keeps serving, then swap the two when the shadow catches up.” The interview answer for the same fault instead says “run `@ResetHandler` to truncate and replay from `earliest`”.
- “(3,056 + 800) x 750 bytes average x 3 (replication)   ≈ 8.68 MB/s sustained” gives both topics 750-byte events. With §2's 350 bytes for `inventory-events`, the total is `(3,056 × 750 + 800 × 350) × 3 = 7.716 MB/s`.
- “12 x 8,640,000 x 30 x 1.4 KB / (1024^3)                        ≈ 3.9 TB hot” evaluates to about 4.06 with the printed divisor. With the decimal KB and GB used in the preceding estimate, the total is about 4.35 TB.

## case_studies/design_feed_service/design_feed_service.md
**Clips**

- **one-author-two-post-paths** (A)
  - Heading: 4.2 Hybrid Fan-out Strategy
  - Idea: When an author crosses the follower threshold, earlier posts stay in follower feeds and later posts take a different path into the same page.
  - Rests on: “When user X goes from 9,998 to 10,001 followers, their *older* posts are already sitting in followers' feed ZSets while *newer* posts go only to the celebrity timeline.”
  - Steps: 1 Send an early post from X into follower feeds. 2 Add followers until X crosses 10,000. 3 Send the next post into X's own timeline. 4 After the reader's celebrity list refreshes, send a feed request to both stores. 5 Merge both posts into the same page, newest first.
  - Numbers: §4.2 gives 9,998 and 10,001 followers. The routing code uses 10,000 as the cutoff.
  - Nearest: `celebrity-fan-out`. Here one author's history stays split across both stores after the route changes.

- **newest-post-stays-behind-the-cap** (A)
  - Heading: 4.9 Feed Service (Read Path)
  - Idea: The service caps the list of timelines before it reads any posts, so it can miss the newest post before sorting starts.
  - Rests on: “The cap of 50 is what keeps the worst case finite even in the naive form.”
  - Steps: 1 Send 51 timeline IDs toward the reader. 2 Let 50 through the cap and leave one behind. 3 Send reads to the 50 timelines. 4 Move their posts into the merge while the newest post stays in the unread timeline. 5 Send the page back without that post.
  - Numbers: The code caps reads at 50 timelines. The interview question supplies 51 follows. The newest post is an example.
  - Nearest: `answer-without-the-last-shard`. Here the excluded source gets no request, even if it could answer first.

- **rank-change-rewrites-the-copies** (A)
  - Heading: Q: How would you add ranking/relevance scoring instead of pure reverse-chronological order?
  - Idea: A score change moves a post within each saved ranked feed that holds it, while ranking on read does that work when a reader opens a page.
  - Rests on: “The fan-out worker writes the initial score; a background ranker re-scores recent posts periodically using ZADD (which updates the score if the member already exists).”
  - Steps: 1 Send one post into three saved ranked feeds. 2 Send a score update to all three. 3 Move each copy above its neighbors while the feeds sit unopened. 4 Reset with one source post. 5 Open one feed and move the post up as that page is built.
  - Numbers: One post and three feeds are examples. The page describes background `ZADD` updates and ranking on read over up to 1,000 cached candidates.
  - Nearest: `celebrity-fan-out`. Here a post already in the feed moves again after its score changes.

**Page faults**

- “At peak, the feed ZSet read alone is 52,000 ops/s.” The page gives 3 sessions per user per day and 2.5 pages per session. That is 3.75 billion page reads/day across 500 million users, or about 130,208/s at 3× peak.
- “Bytes per full feed                              60 x 1,000 = 60 KB” uses 60 bytes as the whole entry. The preceding lines call it overhead and add an 8-byte score and an approximately 18-byte ID. Those figures give about 86 KB per full feed.
- “A 95% hydration hit rate means 1 in 20 pages takes a database hop” mixes post hits with page hits. The code checks 20 post IDs. With independent 95% hits per ID, about 64% of pages have a miss, or about 33,359 DB queries/s at the stated 52,000 pages/s.
- “Follower-list reads for fan-out (keyset, 500/page)   =     450 q/s” assumes full batches. At 1,736 posts/s and 99.9% ordinary posts, the first follower-list query alone costs about 1,734 queries/s.
- “The system classifies accounts as "celebrities" when their follower count exceeds a configurable threshold (default 10,000).” The code uses `>=`, so exactly 10,000 goes to the celebrity path.
- “Lowering it strands already-pushed posts in follower feeds (handled by the merge dedup, §4.2).” The service still reads those feeds. Raising the threshold can hide older pull-only posts if the former celebrity's timeline drops out of the read set.
- “It is the same sort order and removes the collision entirely.” Redis ZSet scores use doubles. The distinct integers `2^53` and `2^53 + 1` round to the same score, so a full Snowflake-style ID can still collide.
- “Uses a PriorityQueue for general N-way merge across all sources.” `mergeSortedLists` concatenates the lists, sorts the result, and then deduplicates.
- “Post details are cached in Redis Hash structures (`post:{postId}`) with a 24-hour TTL.” The code uses `GET` and `SETEX` on serialized strings. Those commands do not read and write Redis hashes.
- “a warm-up job would populate a returning user's 200-entry feed and Redis would evict half of it” conflicts with the storage layout. Redis evicts the whole ZSet key. `volatile-lru` can evict that same key once the warm-up code sets its TTL.
- “reapplying it on a feed that had received other posts in the interim trimmed *correct* entries.” Repeating an unchanged `ZADD` and trimming by rank still keeps the newest 1,000 entries present. A replay that restores a post removed by some other rule needs a separate explanation.

## case_studies/design_gdpr_erasure_pipeline/design_gdpr_erasure_pipeline.md
**Clips**

- **many-erasure-requests-hit-the-same-file** (A)
  - Heading: The Lake Problem in Numbers
  - Idea: A weekly batch merges repeat hits on the same lake file, but deleting one key per user leaves those files in place until routine compaction.
  - Rests on: "That comparison, 170 TB a week against 1,200 row deletes a day, is why §4.5 exists."
  - Steps: 1. Send user requests into a weekly batch. 2. Split each request into marks for the days that user was active. 3. Drop the marks onto lake files so some pile up on the same file. 4. Send each marked file through the rewrite lane once. 5. On a second run, send one key row per user to deletion. 6. Let the routine compactor pick up the files later.
  - Numbers: The model gives 8,400 × 60 = 504,000 hits and estimates that they touch about 58% of files. That is about 169 TB on its 292 TB baseline. The other lane deletes 1,200 key rows per day.
  - Nearest: `small-change-rewrites-the-big-document` shows one small edit rewriting a large object. This shows many requests sharing each rewrite, then removing that rewrite from the request path.

- **held-store-keeps-the-frozen-identifiers** (A)
  - Heading: 4.8 Legal Holds and Retention Exceptions
  - Idea: A legal hold parks one store's task and keeps the identifiers available while the other stores finish and the requester gets a response.
  - Rests on: "Orchestrator records `HELD` for the affected stores, erases everything else, keeps the frozen identifiers and their key, and erases those stores with them when the hold is released"
  - Steps: 1. Split the store tasks at the hold check. 2. Park the held task beside the frozen identifiers and key. 3. Send the other tasks out and collect their receipts. 4. Send the response while the held task stays parked. 5. On release, send the identifiers to the held store. 6. Collect its receipt, verify the store, and destroy the request key.
  - Numbers: One held store for the example. The page gives no fixed hold length.
  - Nearest: `approval-gate-pauses-and-resumes` shows work waiting at a gate. Here one branch waits while the rest finish, and its later return determines when the shared key can go.

- **a-success-receipt-sends-one-store-back** (A)
  - Heading: 4.9 Verification and Evidence
  - Idea: A separate scan finds data after a handler reports success and sends that store back through erasure.
  - Rests on: "The verifier asks each store, independently, whether anything matching the frozen identifiers is still readable."
  - Steps: 1. Send deletion tasks to several stores. 2. Bring back success receipts from all of them. 3. Send a separate scan to each store. 4. Bring back a leftover document from one store. 5. Send only that store another deletion task. 6. Scan again before sending the completion response.
  - Numbers: One leftover document for the example. The workflow pages a human if residue remains after three retry rounds.
  - Nearest: `retries-fail-on-the-same-documents` shows known failures returning to a retry lane. Here an independent scan puts a reported success back in that lane.

**Page faults**

- "512 MB -> 800 files per day, 584,000 files total" implies 409.6 GB/day and 299.008 TB over 730 days. The page uses 400 GB/day and 292 TB with the same file count.
- "Leaves 10 days of buffer for retries, a store outage and human review before the one-month line" assumes a 30-day month. A 28-day span leaves eight days after day 20.
- "day 40   a PITR restore after an unrelated incident brings the account back" requires a restore point before the day-0 deletion. The stated 35-day restore window reaches back to day 5.
- "on day 15 for anything still open" is broader than the workflow code. Its day-15 timer watches the first batch of handlers. Identity deletion and verification can still be open after that timer stops.
- "Setting it to 7 days on personal-data topics makes compaction, and therefore physical removal, happen within a known time that the receipt can state." The settings table bounds the wait for eligibility. It gives no bound for compaction to finish.
- "A receipt states the strategy, the number of items affected, when the data became unusable and when the bytes are expected to be gone." The `Receipt` record has `completedAt` and `physicallyGoneBy`. A key can remain usable in a cache after the handler completes, so neither field records that time.

## case_studies/design_llm_serving_api/design_llm_serving_api.md
**Clips**

- **tokens-reset-one-clock-and-the-other-cuts-the-line** (A)
  - Heading: 9. Common Pitfalls & War Stories
  - Idea: Tokens and heartbeats keep the idle timer from firing while a separate total timer still cuts an active stream.
  - Rests on: "A heartbeat cannot help here, because it does not stop a clock on the total time."
  - Steps: 1. Open a stream and start both clocks at the proxy. 2. Send a heartbeat through while the first token is pending. 3. Reset the idle clock and let the total clock keep moving. 4. Send a steady stream of tokens, each resetting the idle clock. 5. Cut the line at the total deadline while tokens are still coming.
  - Numbers: A 15-second heartbeat from §4.1, tokens every 30-80 ms in the incident, and a 60-second total timeout.
  - Nearest: `idle-timer-restarts-at-each-token` shows each token restart one clock. Here a second clock keeps moving and cuts the line.

**Page faults**

- "even at FP8 (~70 GB) a single card has nothing left for the KV cache." An 80 GB card has about 10 GB left before activations and other overhead. The page gives no figure that accounts for those 10 GB.
- "a 20-token classification and a 4,000-token essay hit the same rate limiter identically but cost 50x different GPU-seconds." The output counts differ by 200×. The page gives no GPU-time calculation for 50×.
- "both are restatements of the same offered load divided by the same per-GPU capacity" misses the 0.3 s of TTFT added only to the concurrency calculation. That term alone adds about six GPUs at 1,737 requests/s and 90 streams per GPU.
- "either way it is a **ceiling**" treats historical p95 as an enforced limit. Output can exceed that estimate, and §1 also requires metering input tokens, which the stated reservation leaves out.
- "the worker stops generating and the slot frees immediately." A lost connection may only be noticed on a later write. The heartbeat write's error branch sets `clientGone` without calling `router.cancel()`.
- "the router falls back to least-in-flight whenever the affine candidate's in-flight count exceeds its soft capacity threshold." The code falls back at equality too.
- "works through every proxy/CDN/LB unmodified" conflicts with §9, where CDN buffering defeats streaming and a proxy timeout cuts healthy streams.

## case_studies/design_media_upload_api/design_media_upload_api.md
**Clips**

- **resume-fills-holes-between-stored-parts** (A)
  - Heading: 4.5 Resume: Ask the Store, Not the Client
  - Idea: A fresh client asks the object store which parallel parts landed and sends only the gaps.
  - Rests on: "The client does not need to remember which parts finished; the object store does."
  - Steps: 1. Send numbered parts down parallel lanes. 2. Drop the connection while an early part is still moving and a later part is already stored. 3. Start a fresh client with the same upload ID. 4. Bring the stored part numbers back from the object store. 5. Send fresh URLs to the client for the gaps. 6. Send those parts to storage and assemble the file in order.
  - Numbers: Four parallel lanes from §4.5. A 5 GiB file has 5,120 ÷ 16 = 320 parts. Each request returns URLs for up to 50 missing parts.
  - Nearest: `append-only-at-the-right-place` resumes from one contiguous byte offset. Here a later part stays saved while the client fills an earlier hole.

- **the-object-list-misses-the-unfinished-parts** (A)
  - Heading: 4.9 Orphans: Two Lifecycle Rules and a Reconciler
  - Idea: An abandoned upload leaves billed parts outside the object list, while a finished but abandoned upload leaves a listed staging object.
  - Rests on: "Abandoned sessions leave two kinds of debris: incomplete multipart uploads (parts that no `ListObjects` shows but that are billed) and complete objects in staging whose session expired before the scan ran."
  - Steps: 1. Send parts from two uploads into staging. 2. Stop one upload before assembly and finish the other. 3. Send an object listing past both and show only the assembled object coming back. 4. Move both sets of bytes onto the storage bill. 5. Send the abort rule to clear the parts and the expiration rule to clear the listed object.
  - Numbers: Sessions last 24 hours. Both lifecycle rules use two days, measured from initiation for incomplete uploads and from creation for finished staging objects.
  - Nearest: `name-gone-file-still-here` shows bytes survive the loss of a name. Here the parts start incurring charges before an object ever appears in the list, and a separate rule clears them.

**Page faults**

- "80 MB video:                   5 parts" conflicts with the single-PUT cutoff. The prose gives 100 MB and the code uses 100 MiB (104,857,600 bytes). An 80 MB file falls below both.
- "multipart bytes/day = 17.6 + 14.0 = 31.6 TB" treats all video bytes as multipart. The mix gives an 80 MB mean, so some videos must be below the cutoff. The 104 TB/year abandonment estimate inherits that assumption.
- "a client that drops mid-part re-sends at most 16 MiB, not the file." That bound is per part. The four parallel uploads in §4.5 can lose up to 64 MiB of work in one interruption.
- "the workspace's storage bill is wrong by 5 GiB per upload" comes from an example that declares 1 KB. That declaration selects a single PUT with a signed length and no multipart upload ID. The example also puts the actual size at 4.9 GiB.
- "integrators see it twice" conflicts with the broken handler shown. The second `CompleteMultipartUpload` throws before execution reaches `outbox.publish`.
- "So the object store's own event is the second, independent path to `UPLOADED`." For multipart, the shown API must first assemble the object in `/complete`. If the client leaves after sending the parts and before calling `/complete`, there is no assembled object to trigger that event.
- "the scan worker computes the SHA-256 while it streams the object to the scanner and quarantines on a mismatch." The shown worker streams to `clamd` and promotes on `Clean`. It has no whole-file SHA-256 comparison.
- "A file is visible to other users only when it is `READY`." The download endpoint also serves `READY_NO_PREVIEW`.
- "downloads of existing files must not depend on it" conflicts with the download endpoint. To issue a fresh URL, it checks access in the database and asks the control plane to sign the redirect.
