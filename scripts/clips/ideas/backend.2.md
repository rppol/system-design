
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

## case_studies/design_microservices_migration/design_microservices_migration.md
**Clips**

- **flattening-loses-the-delete-key** (A)
  - Heading: 4.5 Database per Service via CDC Sync
  - Idea: Flattening a change record to its `after` image removes the old row ID that the consumer needs to delete its copy.
  - Rests on: “To rename in Connect you must first flatten with `ExtractNewRecordState`, which discards the `before` image the consumer below needs for DELETEs.”
  - Steps: 1. Copy an inventory row from the monolith to the new database. 2. Delete the original and send a record with the old row in `before` and an empty `after`. 3. Split the record into two paths. 4. Flatten one copy to `after` and show the ID drop out, leaving the new database row in place. 5. On the other path, pass the whole record to the consumer, which pulls the ID from `before` and removes the matching row.
  - Numbers: One row in the clip. The page gives no count for this example.
  - Nearest: `old-reader-steps-over-the-new-field` skips an unknown field. Here a transform drops the known field that identifies the row to remove.

**Page faults**

- “**Payments** — security-critical and audited; migrated last so the team has five slices of experience before touching money.” The list shows four slices before Payments.

## case_studies/design_multi_tenant_saas_backend/design_multi_tenant_saas_backend.md
**Clips**

- **old-route-slips-between-two-deletes** (A)
  - Heading: 4.2 The Tenant Registry and the Cache-Invalidation-on-Tier-Change Problem
  - Idea: A gateway can put an old route back after the first cache delete, so a second delete clears the late fill.
  - Rests on: “Valkey is not part of the database transaction, and a gateway that read the old row can write it back after the first delete.”
  - Steps: 1. A gateway reads the old route on a cache miss and pauses before filling the cache. 2. The workflow moves the registry route to the silo. 3. Its first delete clears the cache slot. 4. The paused gateway puts the old route into that slot, and the next request takes it to the old cell. 5. The second delete clears the slot again. 6. A later request fetches the silo route and follows it.
  - Numbers: The code waits 500 ms between deletes and gives a cached route a 60 s TTL.
  - Nearest: `second-load-winner-finds-the-filled-cache` shows a fill that another reader can reuse. Here a delayed fill puts stale data back after a delete.

- **open-socket-holds-the-old-write-path** (A)
  - Heading: 4.6 Migrating a Single Live Tenant from Pool to Silo
  - Idea: The workflow drains open sockets and waits for the last copied write before it moves the tenant route.
  - Rests on: “Step 5 (WebSocket drain) is what makes step 6 safe: a client mid-session that kept writing to the old cell through an open socket would race the cutover, so new writes are quiesced *before* the routing flip, not after.”
  - Steps: 1. Connect a client to the pooled cell and copy writes from the pool to the silo. 2. Show a route flip alone sending a fresh request to the silo while the open socket still sends a write to the pool. 3. Replay the cutover with the socket drained and new writes paused. 4. Let the last change reach the silo. 5. Flip the route and let the client reconnect and write to the silo.
  - Numbers: The page calls drain Step 5 and cutover Step 6. It puts the write pause and switch under 2 s.
  - Nearest: `move-tenant-four-steps` shows the tenant data move. Here the old connection still carries writes after a route flip, so it must drain first.

**Page faults**

- “With `N = 10` partitions and `K = 2` assigned per tenant, the number of distinct shard assignments is `C(10,2) = 45`.” There are 45 possible pairs in theory, but the code flips parity at each step. Each pair has one even and one odd partition, so the code can produce at most 25 pairs. The stated `1/45` and `17/45` do not follow from this code.
- “What it buys is a **~44x reduction in worst-case full contention** (479 down to 11) using nothing but a hash function and a partitioned pool, no additional infrastructure.” The calculation gives an expected count under uniform assignment. Every tenant could still land on the same pair. A cell of 479 tenants also has only 478 peers for the saturating tenant.
- “**2. A single per-tenant Micrometer label multiplied Prometheus's series count 45x in three days.**” The stated totals give 1,840,000 ÷ 40,000 = 46. The added series alone were 45 times the starting total.

## case_studies/design_payment_processor/design_payment_processor.md
**Clips**

- **refund-leaves-without-a-charge** (A)
  - Heading: 9. Common Pitfalls & War Stories
  - Idea: A decline can send a real refund out even though no charge came in, and the refund's own postings can still balance.
  - Rests on: “This is the single most instructive payments failure for this design, because the shape is exactly a compensation bug: a *decline* is a step that did not commit, and issuing a refund for it credits real money against a debit that never happened.”
  - Steps: 1. Send a charge to the payment provider. 2. Return a decline and leave the charge slot empty. 3. Send a refund anyway and move money from the processor back to the customer. 4. Place the two refund postings in the ledger and show them cancel out. 5. Match the refund to its charge and leave it unmatched. 6. Replay with the refund gate closed when the charge slot is empty.
  - Numbers: One declined charge, one refund, and two equal and opposite postings in the clip. The page does not give a per-refund amount.
  - Nearest: `saga-undoes-backwards` undoes completed steps. Here an undo sends money out for a step that never completed.

**Page faults**

- “A `CHECK` constraint cannot span rows, so this is a deferred constraint trigger that fires once at commit:” The trigger says `FOR EACH ROW`. Four inserted postings queue four trigger calls.
- “The `GROUP BY currency` above enforces this by making each currency balance independently.” A single transfer with `+100` and `-100` USD and `+100` and `-100` EUR passes the check.
- “A schema that hard-codes `DECIMAL(12,2)` sends `1000 JPY` as `10.00` — off by a factor of 100 — and cannot represent `10.500 KWD` at all.” `10.500` equals `10.50` exactly. `10.501` needs the third decimal place.
- “The API returns `202 Accepted` right after saving the saga as `PENDING`” The code saves `INVENTORY_RESERVING` in the same transaction before it returns the saga. `PENDING` is not the committed status at acceptance.
- “`FOR UPDATE SKIP LOCKED` lets N relay workers share one table with no coordination and no double-publish” The page later shows the same row publishing twice when the broker acknowledges and the relay dies before the database commit.
- “The polling cost is the 50 ms average publish latency” With polls exactly 50 ms apart and uniform arrivals, the average wait for the next poll is 25 ms. The code waits 50 ms *after* each drain, so actual publish latency also depends on drain time and backlog.
- “a refund with no matching capture is a `MISSING_IN_PSP` break on day one” The shown ledger query fetches captures only. It cannot find an unmatched refund, and a refund with two balanced postings passes the sum-to-zero check.
- “A break is never silently auto-corrected.” The fifth story says the Runbook 1 rule “quietly absorbs them.” The proposed cap still permits auto-resolution below the threshold.

## case_studies/design_rate_limiter_service/design_rate_limiter_service.md
**Clips**

- **keys-without-timers-evict-live-keys** (A)
  - Heading: 9. Common Pitfalls & War Stories
  - Idea: Keys left without expiry build up until they push out live counters and reset limits early.
  - Rests on: “Every process restart, every dropped connection between the two calls, leaked one permanent key.”
  - Steps: 1. Send `SET` and then `EXPIRE` to the store for a new counter. 2. Drop a connection after `SET` and show the expiry message never arrive. 3. Repeat as timed keys leave and untimed keys pile up. 4. At the memory cap, evict a live counter while it still has time left. 5. Send the next request for that identity to the empty slot and show it pass with a fresh counter.
  - Numbers: Two store calls per new key in §4.2. The story reports tens of millions of leaked keys and gives no exact count.
  - Nearest: `revoked-list-empties-itself` lets records leave on time. Here records without timers crowd out a live counter before its timer ends.

**Page faults**

- “`burst_allowance    B = number of requests a client may fire instantly`” The example admits 21 requests at the same instant with `B = 20`. Under the stated check, the instant burst is `B + 1`.

## case_studies/design_search_backed_catalog_api/design_search_backed_catalog_api.md
**Clips**

- **one-lagging-row-sends-the-batch-back** (A)
  - Heading: 4.3 BROKEN -> FIXED: Dual Writes, Clock Versions and Resurrected Listings
  - Idea: A change event can reach the indexer before its row reaches the replica, which sends the whole batch back for a retry.
  - Rests on: “If the replica is behind the event's version, the batch retries.”
  - Steps: 1. Send a change from Postgres along two paths, one to the change topic and one to the replica. 2. Let the event reach the indexer first with a batch of other events. 3. Fetch the replica rows and stop the batch at the row that is still old. 4. Let the missing change reach the replica. 5. Retry the batch and send the ready documents to the index.
  - Numbers: The listener code gives concurrency as 8. The clip needs two events to show one lagging row holding back another.
  - Nearest: `removed-user-read-from-an-old-copy` makes one access check wait for a write. Here one lagging row sends a batch of other work back too.

- **delist-takes-a-lane-past-the-bulk-queue** (A)
  - Heading: 4.8 Lanes: Keep the Bulk Seller Out of the Delist Path
  - Idea: A bulk import fills every shared partition, so a delist needs its own topic and consumers to get through.
  - Rests on: “A single topic keyed by `listing_id` spreads the bulk seller's 2,000,000 repricing events across every partition, so every partition's lag grows and a small seller's delist waits behind them.”
  - Steps: 1. Split a stream of repricing events across all shared partitions. 2. Send one delist into a partition and show it wait behind the reprices. 3. Replay with the write API sending reprices and delists to separate topics. 4. Let an urgent consumer take the delist while the bulk queues stay full. 5. Remove the listing from search while reprices keep moving.
  - Numbers: §4.8 gives 2,000,000 repricing events and 4 urgent consumers. §9 gives a 9-minute takedown against a 5-minute commitment.
  - Nearest: `each-company-takes-a-turn` shares workers by tenant. Here the type of operation picks the lane, and dedicated workers serve it.

**Page faults**

- “The search cluster has exactly one writer (the indexer), and the indexer has exactly one input (the ordered change topic).” §4.8 gives the indexer three topics: `listing.urgent`, `listing.normal`, and `listing.bulk`.
- “t=1ms   API instance B: seller sets price 650 (a second tab); Postgres commits first” A has already updated the same listing row inside its open transaction. B's update must wait for A to commit or roll back.
- “The document keeps its version forever, so no late event can ever win against it.” The next sentence says a weekly job hard-deletes tombstones older than 30 days. The tombstone no longer holds the version after that delete.

## case_studies/design_webhook_delivery_service/design_webhook_delivery_service.md
none

**Page faults**

- “retrying it 7 times over 33 hours wastes a slot that a transient failure needs.” The ladder has 7 attempts total, including the immediate attempt. The 6 retry delays add up to 32 h 35 min 30 s before jitter and attempt time.
- “so one tenant's events stay ordered relative to each other in the bus.” The tenant key keeps events on one partition. Two `SKIP LOCKED` relay workers can still publish sequence 2 before sequence 1.
- “A cron job clears `signing_secret_previous` once `previous_secret_expires_at` passes” refers to a field missing from the `webhook_subscriptions` DDL.
- “every in-flight and subsequently-scheduled delivery started failing signature verification on the receiver side” includes requests already signed with the old secret. The receiver still held that secret, so those requests could pass.

## chaos_engineering/chaos_engineering.md
none

**Page faults**

- “the same failure in production would have cost 30 times more.” The page gives 42 error-minutes versus 3.5, which is 12 times as much.
- “The combination of failure modes caused a cascading failure not anticipated by any single fault. Production was down for 2 hours.” Section 6 bills this incident at 60 error-minutes by treating 50% of services killed as 50% of requests affected. A full outage for 120 minutes costs 120 error-minutes, or 277.8% of the 43.2-minute budget.

## connection_pooling_deep_dive/connection_pooling_deep_dive.md
**Clips**

- **returned-connection-goes-to-the-waiter** (A)
  - Heading: HikariCP ConcurrentBag Internals
  - Idea: A borrower tries its local cache, then the shared list, then waits for a connection to be handed back.
  - Rests on: “A `borrow()` call checks the thread's own cache first (lock-free on a repeat hit), then scans the shared list with a single CAS, and only queues on the handoff queue once every connection is checked out; this three-tier design is why borrow/return complete in microseconds with no synchronized blocks.”
  - Steps: 1 A repeat borrower takes a connection from its local cache. 2 Two other borrowers miss their local caches and reach for the same free connection on the shared list. 3 One claims it. 4 The other finds the list exhausted and moves to the handoff queue. 5 A returning borrower hands its connection to the waiting borrower.
  - Numbers: The page gives 3 tiers. Two connections and three borrowers are illustrative.
  - Nearest: `pool-serves-in-waves`. That clip shows how long borrowers wait. This one shows where they look for a connection and how a return reaches a waiter.

**Page faults**

- “how many waiters this pool COULD serve at 200 ms” counts the first 10 threads as waiters. Of the 250 threads served before 5,000 ms, 10 start immediately and 240 wait. The next 10 reach the deadline exactly.

## container_and_deployment_patterns/container_and_deployment_patterns.md
**Clips**

- **lag-wakes-only-the-autoscaled-worker** (A)
  - Heading: Horizontal Pod Autoscaler with Custom Metric (KEDA)
  - Idea: Kafka lag wakes workers that HPA scaled to zero, while a workload paused by hand stays stopped.
  - Rests on: “A Deployment someone set to `replicas: 0` by hand stays paused; the HPA wakes only a workload it scaled down itself.”
  - Steps: 1 HPA takes the last worker out of one lane. 2 An operator takes the last worker out of a second lane. 3 Messages join both queues. 4 Lag signals travel from both queues to their HPAs. 5 Workers return to the first lane and drain its queue while messages keep waiting in the second.
  - Numbers: Both lanes start at 0 replicas. The manifest uses an external Kafka lag target of 100 per replica.
  - Nearest: `queue-only-trigger-shrinks-a-healthy-fleet`. That clip shows a queue signal driving scale-down. This one shows why the same lag can wake one workload at zero and leave another paused.

**Page faults**

- “Runs once per container lifetime” conflicts with the startup budget of 30 checks at 10-second intervals. The probe can run repeatedly until its first success.
- “The same JVM, the same 25% default, two different bases:” The first example uses 25% of host memory. The second uses 75% of the container limit.
- “cluster upgrades no longer cause concurrent pod terminations” overstates `minAvailable: 3`. With 5 healthy replicas, the budget can allow 2 concurrent voluntary disruptions.

## database_internals_and_indexing/database_internals_and_indexing.md
**Clips**

- **two-index-maps-merge-before-the-heap** (A)
  - Heading: 6.1 Index Scan Types
  - Idea: Two index scans mark row locations, and the database combines the marks before it fetches heap pages.
  - Rests on: “Multiple bitmap scans can be combined with BitmapAnd/BitmapOr”
  - Steps: 1 Two index scans send marks to separate maps. 2 Marks for the same page and row slot line up. 3 An AND gate keeps only the overlapping marks. 4 A reader visits the surviving heap pages in page order. 5 Replay with OR so marks from either map send the reader to more pages.
  - Numbers: The page names 2 operations. Use 3 sample pages and 1 shared row location to show the difference.
  - Nearest: `few-rows-jump-many-rows-read-on`. That clip compares scattered fetches with a scan. This one shows two index results combining before any heap fetch.

- **one-seek-per-leading-key** (A)
  - Heading: 10. Common Pitfalls
  - Idea: A skip scan hops to the requested status inside each leading `user_id` group.
  - Rests on: “PostgreSQL 18 adds B-tree skip scan (MySQL 8.0.13+ and Oracle have similar index skip scans), which runs one seek per distinct `user_id`, so it pays off only when the leading column has few distinct values; with millions of users it is still a near-full scan.”
  - Steps: 1 Lay out rows in `user_id` groups with status sorted inside each group. 2 A full index scan walks every row and picks out matches. 3 Reset and seek to the matching status in the first group. 4 Hop to the matching status in each remaining group. 5 Add many small groups so the hops crowd together.
  - Numbers: PostgreSQL 18 is the version on the page. Use 3 groups in the first pass and 1 seek per group.
  - Nearest: `or-form-walks-from-the-top`. That clip contrasts one cursor seek with scanning from the top. This one repeats the seek inside each leading-key group.

**Page faults**

- “Internal: 45 >= 40, 45 < 50 → go to [40|50] child” points back to the internal node already reached from the root. The next hop goes to the leaf for keys from 40 up to 50.

## database_migrations/database_migrations.md
**Clips**

- **new-writes-checked-while-old-rows-scan** (A)
  - Heading: 6.2 Safe Zero-Downtime Migration Patterns
  - Idea: A brief lock installs the rule for new writes, then a separate scan checks old rows while traffic flows.
  - Rests on: “Fix: finish with `VALIDATE CONSTRAINT nn`, which scans under SHARE UPDATE EXCLUSIVE and lets traffic continue; use the CHECK-then-`SET NOT NULL` sequence only on PostgreSQL 12 to 17.”
  - Steps: 1 Briefly close the table gate to install the constraint. 2 Reopen it and send a valid write through. 3 Send a null write to the gate and show it bounce. 4 Move a scanner across old rows while reads and valid writes pass. 5 Replay with `SET NOT NULL` and show reads and writes queue behind the scan.
  - Numbers: PostgreSQL 18 and the 400M-row table come from the pitfall. The `2s` in the recipe limits the initial lock wait.
  - Nearest: `waiting-alter-blocks-readers`. That clip shows readers queue behind a waiting DDL lock. This one shows a rule already checking new writes while a separate scan checks old rows.

**Page faults**

- “Entire migration completed over 2 weeks with full rollback capability at each step.” `V24` drops `customer_name`, and the replacement accepts `TEXT`. After that step, rolling back to `VARCHAR(100)` needs a reverse migration and a plan for values longer than 100 characters.

## database_types_deep_dive/database_types_deep_dive.md
**Clips**
- **each-item-takes-whole-blocks** (A)
  - Heading: Walk one example.
  - Idea: Each write takes whole capacity units, so bigger items leave more writes waiting at the same partition.
  - Rests on: "The rounding and the per-partition cap are what turn a capacity number into a latency incident."
  - Steps: 1. Send equal streams of 1 KB and 2.5 KB writes to two identical partitions. 2. At each gate, split each item across 1 KB slots. 3. Give each 1 KB item one slot and each 2.5 KB item three slots, with half the last slot empty. 4. Pass 1,000 items through the first gate and 333 through the second. 5. Leave one slot free at the second gate as the next three-slot item waits.
  - Numbers: The DynamoDB example gives 1,000 WCU per partition and rounds each write up in 1 KB units. `333 × 3 = 999`.
  - Nearest: `one-key-fills-one-shard`. This shows why equal request counts fill identical partitions at different rates.
- **one-key-stops-the-chunk-split** (A)
  - Heading: Sharding
  - Idea: A range split can send distinct keys to two shards, but it cannot divide a chunk whose documents all share one shard key.
  - Rests on: "Jumbo chunks: chunk too large to split (all documents have same shard key value); causes hotspot"
  - Steps: 1. Feed documents with several keys into a chunk. 2. Drop a split bar between two keys and send the two groups to separate shards. 3. Feed the same number of documents with one shared key into another chunk. 4. Slide the split bar across that chunk and show that each cut would divide the same key. 5. Keep the chunk together as more writes reach its shard and the other shard stays idle.
  - Numbers: The page gives no chunk size for this example. Use two shards to show the split.
  - Nearest: `one-key-fills-one-shard`. This shows the attempted split and why it cannot move half the documents to the idle shard.

**Page faults**
- "Max database index: 16 (DB 0-15)" gives the count as the maximum index. The largest listed index is 15.
- "This single partition overwhelmed one node. Fix: use composite partition key `(user_id, time_bucket)` where `time_bucket = floor(timestamp / (24 * 3600))` — daily buckets distribute writes across time." All writes for one user in the same 86,400-second bucket still go to one partition. A daily split does not spread a burst within that day.
- "If the set of nodes you wrote to and the set you read from are guaranteed to overlap in at least one node, then every read is guaranteed to see the latest write." The page says Cassandra picks the newest timestamp. If an earlier write has a higher timestamp than a later write, overlap still lets the earlier value win.

## distributed_system_operational_patterns/distributed_system_operational_patterns.md
none

**Page faults**
- "The preStop sleep ensures no in-flight requests are dropped" conflicts with the page's own example. With a 60 s budget and a 5 s sleep, SIGKILL can cut off a request that needs the full 60 s drain, with 5 s still to go.

## distributed_transactions_and_consistency/distributed_transactions_and_consistency.md
**Clips**
- **precommit-crosses-before-the-cut** (A)
  - Heading: 4.2 Three-Phase Commit (3PC)
  - Idea: A partition can leave one group with the pre-commit message and another without it, so their timeouts can lead to opposite decisions.
  - Rests on: "Worse, its timeout-driven unilateral commit trades safety away: during a network partition two groups can time out and decide different outcomes (split-brain), so 3PC can end up *inconsistent* where 2PC would merely have stalled."
  - Steps: 1. Send prepare messages to three participants and bring their yes votes back. 2. Deliver pre-commit to the first participant. 3. Cut the links before the other two get their copies, then stop the coordinator. 4. Send decision checks from each group and let them stop at the cut. 5. Let the isolated groups time out. 6. Move one group's held writes into committed storage and let the other group discard its held writes.
  - Numbers: Three participants come from the page's 2PC diagram. One gets pre-commit and two miss it in this example. The page gives no 3PC timeout.
  - Nearest: `coordinator-dies-after-votes`. This shows a pre-commit message landing on only one side of a cut, followed by opposite outcomes.
- **published-rows-leave-the-poll-index** (A)
  - Heading: Pitfall 4: Large Outbox Table Causing Read Latency
  - Idea: A partial index keeps pending rows in publish order and drops each entry as its event is sent, even while the outbox table keeps the row.
  - Rests on: "The partial index solves both at once: it indexes `created_at` (giving the ordering for free) and only over the rows matching `published = FALSE` (so it stays roughly the size of the backlog, not the table)."
  - Steps: 1. Drop new rows into the outbox and put their pointers into a time-ordered lane. 2. On one side, walk the table past old rows, pick the pending rows, and sort them. 3. On the other side, pull pointers straight from the head of the index and fetch those rows. 4. Send the events to the broker. 5. Remove their pointers from the index while the published rows stay in the table. 6. Add more rows and show the next poll starting at the head again.
  - Numbers: The pitfall gives 50 million table rows and a 500 ms delay after each poll. It gives no pending row count.
  - Nearest: `or-form-walks-from-the-top`. This shows why completed work leaves a separate ordered index while its rows remain in the table.

**Page faults**
- "Publish latency added by polling" lists `worst    =  500 ms`. The page says `fixedDelay` starts after a poll ends. If an event misses a 2 s poll just after it starts, it can wait almost 2.5 s for the next poll to start.
- "Both instances processed the command concurrently, each checking stock availability and reserving — both succeeded." Redelivery explains why two consumers can try. Both can succeed only if the stock check and update let the second reservation through. For one remaining item, an atomic conditional decrement allows only one.

## durable_execution_and_workflows/durable_execution_and_workflows.md
**Clips**
- **timer-outlives-the-worker-fleet** (A)
  - Heading: A durable timer that survives every deploy in between.
  - Idea: A worker hands a wait to the control plane, which can wake the workflow even after every original worker is gone.
  - Rests on: "A durable timer is server-side state, not a blocked thread."
  - Steps: 1. Run a subscription workflow on a worker. 2. Send its timer to the control plane and free the worker. 3. Remove every worker while the timer stays in place. 4. Let the timer fire and send a task to the queue. 5. Start a worker and let it take the task and continue the workflow.
  - Numbers: The subscription example waits 30 days. The clip compresses that wait.
  - Nearest: `waiting-thread-leaves-its-carrier`. Here the wait survives the loss of the whole worker fleet and wakes through a queue.
- **checkpoint-hands-the-run-to-a-new-build** (A)
  - Heading: The problem pinning does not solve on its own.
  - Idea: A workflow that never ends can leave its pinned build at a checkpoint by passing its saved state into a fresh history on the new build.
  - Rests on: "The only clean answer is to let an execution move to the current build **at its own checkpoint boundary**, exactly the point where its history resets and there is nothing left to replay-diverge."
  - Steps: 1. Run an account workflow on the old build and add login events to its history. 2. Bring up the new build and show the account returning to the old build for each task. 3. At a checkpoint, copy the account ID and login count into a fresh history. 4. Close the old history and send the next task to the new build. 5. Append the next login to the fresh history and retire the old worker once its last run leaves.
  - Numbers: Two builds and two histories show one handoff. The page gives no checkpoint interval.
  - Nearest: `new-code-reads-an-old-log`. This shows the live handoff at a history reset, with the carry-over state reaching the new build.

**Page faults**
- "Each of those roughly 40,000 in-flight executions fails its next decision simultaneously; because failed decisions retry automatically by default, the same executions fail, retry, and fail again in a loop, burning worker CPU and flooding alerting, until an engineer rolls the worker fleet back to the previous build." Section 6.5 says an execution fails "the moment each one's next decision is due." A run waiting on a 30-day timer can fail long after a run whose next task is already queued.

## email_and_notification_delivery/email_and_notification_delivery.md
**Clips**

- **scanner-unsubscribes-before-the-user-looks** (A)
  - Heading: 6.6 One-click unsubscribe (RFC 8058)
  - Idea: A scanner follows a link before the user opens the mail and removes the subscription if a GET can change it.
  - Rests on: "An endpoint that unsubscribes on `GET` silently removes users who never clicked."
  - Steps: 1. A newsletter reaches a mailbox. 2. A scanner pulls the link from the unread message and sends a GET. 3. The endpoint pulls the subscriber off the list, and the next newsletter passes their empty slot. 4. Replay with GET leading to a confirmation page. 5. The user selects unsubscribe, the mailbox sends a POST, and the subscriber leaves the list.
  - Numbers: One subscriber and two sends for the clip. The page gives no count for this example.
  - Nearest: `foreign-page-uses-your-cookie`. Here an automatic link check changes a subscription before the user acts, and GET and POST take different paths.
- **nested-includes-spend-one-lookup-limit** (A)
  - Heading: 6.1 DNS records for a sending domain
  - Idea: Nested SPF includes spend the same lookup allowance as top-level includes, so one vendor can use up the remaining lookups for everyone on the record.
  - Rests on: "Each ESP `include` often expands into several more lookups."
  - Steps: 1. An SPF check moves from the root record into a vendor include. 2. The vendor record sends the check through more DNS lookups. 3. Each lookup takes a token from the same tray. 4. The check returns to the root and enters the next vendor branch. 5. The eleventh lookup reaches an empty tray and the check stops. 6. Replay with each vendor on its own MAIL FROM record, where each check starts with its own tray.
  - Numbers: The limit of 10 comes from section 6.1. The eleventh lookup comes from the common pitfall.
  - Nearest: `five-walks-for-one-address`. Here nested branches spend a shared allowance, and splitting the root records splits that allowance.
- **newsletter-complaints-divert-password-resets** (A)
  - Heading: 10. Common Pitfalls
  - Idea: Complaints about a newsletter damage the shared sender reputation, so later password resets reach the spam folder even after the campaign clears.
  - Rests on: "A 3-million-recipient campaign filled the queue, so reset emails waited behind it for 40 minutes; the campaign's complaint rate then pushed the shared domain into Gmail's spam folder, and resets that did go out landed in spam for days."
  - Steps: 1. A newsletter and a reset pass through the same sender lane into inboxes. 2. Complaint marks travel back from newsletter recipients and collect on that sender lane. 3. The campaign ends, and a reset travels down the empty lane. 4. The mailbox clips it into the spam folder. 5. Replay with two sender lanes. 6. Complaints return to the newsletter lane, and the reset reaches the inbox.
  - Numbers: The pitfall gives 3 million recipients and spam placement lasting days. The clip starts after the queue clears to show the reputation effect.
  - Nearest: `shared-ip-spends-both-users-budget`. Here recipient feedback changes where later mail lands, and the effect persists after the traffic stops.

**Page faults**

- "If the process crashes after the provider accepted the message but before `markSubmitted`, a retry finds the key and skips, which can lose that one email." In this sequence, the provider already has the message. The crash loses the local record of acceptance. A crash after the key insert but before provider acceptance can lose the send.
- "A digest job ran at 07:00 UTC for everyone, which is midnight on the US West Coast and noon in India." India is UTC+05:30, so the time is 12:30. On the US West Coast, it is midnight during daylight time and 23:00 the previous day during standard time.
- "`otp_security`, `transactional`, `bulk`." The queue design puts security mail in `otp_security`, but the code sends only transactional topics that start with `"otp"` there. A transactional `security_alert` goes to `transactional`.

## event_driven_fundamentals/event_driven_fundamentals.md
**Clips**

- **only-one-branch-comes-back-for-undo** (A)
  - Heading: Event-Driven Order Fulfillment Platform
  - Idea: One order event starts three branches, and a payment failure sends an undo only down the branch that reserved inventory.
  - Rests on: "The order event fans out to three independent consumers; only the inventory-payment branch funnels back into a saga state machine that can trigger compensation, while notification and analytics stay fire-and-forget."
  - Steps: 1. The order service sends an event to the broker. 2. The broker sends copies to notifications, analytics, and the saga. 3. Notifications and analytics take their copies and move on. 4. The saga sends a reservation request and receives a confirmation. 5. The payment failure returns to the saga. 6. The saga sends a release request to inventory, which puts the reserved item back.
  - Numbers: Three consumers in the case study. One branch reports back to the saga.
  - Nearest: `saga-undoes-backwards`. Here the initial event splits into branches, and the undo follows only the branch with saga state.

**Page faults**

- "Consumers do not know who produced the event or why." The thin-event section says "Consumer must call back to the producer to fetch the current state." That consumer must know where to reach the producer.
- "Old consumer versions broke immediately on deploy." The pitfall calls this a missed BACKWARD check. The page defines backward compatibility as new readers reading old data. Old readers reading new data is the forward direction.

## event_sourcing_and_cqrs/event_sourcing_and_cqrs.md
**Clips**

- **snapshot-takes-the-place-of-the-prefix** (A)
  - Heading: Snapshot Pattern
  - Idea: A snapshot carries the state from the old part of the stream, so a load starts there and feeds only later events into the aggregate.
  - Rests on: "Next load reads the snapshot, then only the events after its version"
  - Steps: 1. A full load pulls every event card from the log into an empty aggregate. 2. Show a saved state card beside event 100. 3. A second load pulls that card into an empty aggregate. 4. Events 101 through 120 follow it while the earlier cards stay in the log. 5. Both aggregates finish in the same state.
  - Numbers: The worked example uses version 120 and snapshot 100. The full load reads 121 events, from 0 through 120. The snapshot load reads one snapshot and 20 events.
  - Nearest: `replay-shows-the-past`. Here a saved state replaces the prefix of the replay, while the live tail still moves through the aggregate.

**Page faults**

- "Write a snapshot every 50 events." The manual trigger first fires at sequence 50. With zero-based numbering, that is event 51. Across 10,000 events, versions 0 through 9,999, that trigger fires 999, 199, or 19 times at thresholds 10, 50, or 500. The table gives 1,000, 200, and 20.
- "With one, it is bounded by the threshold and never exceeds it, no matter how old the aggregate gets." The manual handler schedules the snapshot at version 50. Until that snapshot is saved, a load at version 50 with no prior snapshot must replay 51 events.

## fault_tolerance_patterns/fault_tolerance_patterns.md
**Clips**

- **one-fallback-gap-trips-two-breakers** (A)
  - Heading: Pitfall 2: Circuit Breaker Without Fallback (Cascading Failure)
  - Idea: A breaker cuts off failed recommendations, but the errors it sends back trip a second breaker that cuts off the healthy catalog too.
  - Rests on: "The 500s triggered the circuit breaker on the API gateway level, which then marked the entire product API as degraded."
  - Steps: 1. Product calls pass through the gateway and split into catalog and recommendation requests. 2. Catalog data comes back while recommendation calls fail. 3. The inner breaker stops recommendation calls, and product errors travel back to the gateway. 4. The gateway breaker closes the road to the product API, and catalog data stops reaching users. 5. Replay with the API returning the catalog after the inner breaker trips. 6. Product responses keep passing through the gateway.
  - Numbers: `500` comes from Pitfall 2. The page gives no trip count for this incident.
  - Nearest: `breaker-opens-and-tests`. Here the first breaker's rejections feed a second breaker and cut off a healthy path.

**Page faults**

- "If it is still above, the circuit returns to OPEN for another wait cycle." The worked example reopens at 5 failures out of 10 probes. That is exactly 50%, so equality counts. The CLOSED description also says "exceeds" where the example trips at equality.
- "Drop `minimumNumberOfCalls` to its default of 100 on a low-traffic service and the opposite failure appears..." The example changes the minimum from 20 to 100. That raises it.
- "`// waitDuration`" is set to one second in the fixed-delay example, whose comment lists retries at `t+1s, t+2s, t+3s`. The page defines `maxAttempts(3)` as three total attempts, so after the original call at `t=0` there are only two retries. The jitter example likewise sums three retry waits for three total attempts. Its first two waits give a 300 ms upper bound and a 150 ms mean under the page's model.
- "The circuit breaker's 2s slow-call threshold must trip before the 5s read timeout" describes a timer firing during the call. The configuration counts completed calls that took over 2 seconds and opens the breaker when enough are slow. The timeout example itself classifies a call that returns in 3 seconds as slow.

## file_upload_and_media_handling/file_upload_and_media_handling.md
**Clips**
- **bulk-bytes-bypass-the-api** (A)
  - Heading: 5.3 Why bytes must bypass the API
  - Idea: A direct upload keeps the client link just as busy but frees the API thread to serve other requests.
  - Rests on: "The API thread cost drops from 800 seconds to milliseconds, and a failure costs one part instead of the whole file."
  - Steps: 1. Send the same file from two phones over equal uplinks. 2. On one path, pass every block through an API thread to storage. 3. On the other, send a small grant request to the API, return the grant, and send the blocks straight to storage. 4. Send a checkout request to each API thread. 5. Let the direct path's thread answer while the other checkout request waits behind the upload. 6. Finish both transfers at about the same time.
  - Numbers: §5.3 uses 1 GB at 10 Mbit/s, so 8,000 Mbit ÷ 10 Mbit/s = 800 s. The grant takes about 20 ms. The checkout request comes from §14.
  - Nearest: `slow-call-holds-the-connection`. The file changes paths here, freeing the API while the same bytes still cross the same slow link.
- **unscanned-file-stops-at-promotion** (A)
  - Heading: 6.7 Malware scanning
  - Idea: A file can leave a scanner without a warning even when it skipped the scan, so the promotion gate must distinguish skipped files from scanned files.
  - Rests on: "Set `AlertExceedsMax yes` and treat that verdict as "unscanned, do not promote", or route large files to a different policy (block, accept only from trusted tenants, or scan with a commercial engine)."
  - Steps: 1. Move a small file from quarantine through the scanner. 2. Move a larger file to the scanner and show it taking the bypass around the scan bed. 3. Let both files through a gate that only looks for warnings. 4. Replay with an unscanned verdict attached to the bypassed file. 5. Let the scanned file reach the serving shelf and send the unscanned file back to quarantine.
  - Numbers: §6.7 gives a `MaxFileSize` of `100M` and a 150 MB file as the skipped example. The small file is illustrative.
  - Nearest: `rule-that-checks-nothing-stays-green`. Here the same scanner checks one file and skips another, and the two paths meet at the promotion gate.

**Page faults**
- "Each new batch of part URLs moves `expires_at` to the expiry of that batch, so the sweeper does not end an upload that still runs." §6.2 says a transfer can continue after its grant expires. If it runs for another 30 minutes, the sweeper in §6.10 can expire its row on a 5-minute sweep after the 15-minute grace period.

## graphql/graphql.md
**Clips**
- **build-fills-the-list-before-requests-arrive** (A)
  - Heading: 6.4 Persisted Queries
  - Idea: An APQ cache fills from live requests, while a trusted-document list fills from the client build and blocks queries it has never seen.
  - Rests on: "Safelisting comes from a separate mechanism: a **persisted query list (trusted documents)**, where a build step extracts the operations your first-party clients actually ship and publishes that list to the server, which then rejects every hash it was not given ahead of time."
  - Steps: 1. Send a query reference to an empty APQ cache. 2. Send the miss back to the client, then bring the full query to the server and store it. 3. On a second path, move a shipped query from the build to the server's trusted list before any requests arrive. 4. Send the same unlisted reference to that server and stop it at the gate. 5. Send the shipped query's reference through the gate to execution.
  - Numbers: Two queries and two paths are illustrative. §6.4 supplies the miss followed by a full-query request.
  - Nearest: `second-time-only-the-number`. Here the source of the table entries determines whether a query can run at all.
- **field-error-rides-inside-a-success-response** (A)
  - Heading: 10. Common Pitfalls
  - Idea: The server packs a successful field and a failed field's error into one response, which a status-only monitor passes without counting the error.
  - Rests on: "Dashboards and circuit breakers keyed on non-2xx miss these errors."
  - Steps: 1. Split a query into two field calls. 2. Return a value from one and an error from the other. 3. Put the value and error inside one response and send it to the client. 4. Let the status monitor read the outside of the response and pass it. 5. Let a second monitor open the response and move the error into its count.
  - Numbers: Two fields and one error are illustrative. §10 supplies the `2xx` status and the `errors` array.
  - Nearest: `last-line-the-browser-cannot-see`. Here the client receives the error, and the monitor misses it because it reads only the HTTP status.

**Page faults**
- "Serve `application/graphql-response+json` so total failures get 4xx/5xx, and count `errors` entries in instrumentation for partial ones." The §6.5 table also allows 294 when the result contains `data: null` and `errors`. The media type alone does not put every execution failure in 4xx/5xx.
- "`pending` announces each deferred or streamed part, `incremental` delivers it (`data` for `@defer`, `items` for `@stream`), and `completed` closes it; the last payload sets `hasNext: false`." The example delivers `orders` and `reviews` as two deferred parts but announces only one part. Both payloads use ID `"0"`.

## grpc_and_protobuf/connect_and_browser_rpc.md
**Page faults**
- "The parent module's gRPC-Web section (§10, "gRPC-Web vs gRPC") describes the disease: browsers cannot read HTTP/2 trailing HEADERS, so gRPC-Web reroutes `grpc-status` into a data frame and needs Envoy or an nginx gRPC-Web module to translate it back into real gRPC on the other side." The page also says the origin can serve gRPC-Web directly: "A gRPC-only client, a gRPC-Web browser client, and a plain Connect client can all hit the identical endpoint; the server auto-detects the protocol from the `Content-Type` header and framing on the way in."

## grpc_and_protobuf/grpc_and_protobuf.md
**Clips**
- **each-hop-gets-only-the-time-left** (A)
  - Heading: Deadline Propagation
  - Idea: A deadline travels with the call, and each hop receives only the time left after the earlier hops.
  - Rests on: "Without propagation, only the client would time out while Service A, Service B, and the database keep working for nothing."
  - Steps: 1. Send a request and its timer from the client to Service A. 2. Use part of the timer at A and pass the rest to B. 3. Use more time at B and slide the remaining time beside the database query. 4. Show the query running past the shared deadline. 5. At that line, stop the query in the chain that honors cancellation. 6. In a second chain with no propagated deadline, let the client leave while the query keeps running.
  - Numbers: The diagram gives a 1,000 ms deadline, 600 ms left, and a 700 ms query. Earlier hops used 400 ms. The query would finish 100 ms late.
  - Nearest: `reader-leaves-worker-keeps-writing`. Here the shrinking budget moves downstream before the client leaves, and every hop can see the same cutoff.

**Page faults**
- "The 700ms database query does not fit in the 600ms that are left, so at the 1000ms mark the client, Service A, Service B and the query all stop." §10 says server work can continue if it ignores cancellation. The query also needs a cancellation path for it to stop at the deadline.
- "Connection overhead: 500 persistent HTTP/2 streams vs 500 * 6 polling connections/minute" Polling every 10 seconds gives 3,000 requests per minute. The example gives no connection reuse policy, so it cannot derive 3,000 connections per minute.

## http_protocols/http_protocols.md
**Clips**
- **headers-wait-for-a-missing-table-entry** (A)
  - Heading: 4.1 HTTP Version Comparison
  - Idea: Independent HTTP/3 streams can still wait for the same missing header table entry while a response that uses no such entry gets through.
  - Rests on: "Transport HoL removed; per-stream loss and QPACK blocked streams remain"
  - Steps: 1. Send a table entry on the encoder stream and hold it in transit. 2. Send two response headers that point to its empty slot. 3. Park both at the decoder. 4. Send a third response with no reference to that slot and let it reach the client. 5. Deliver the entry and release the two waiting responses.
  - Numbers: One delayed entry and three responses are illustrative. §3 supplies the QPACK dependency.
  - Nearest: `one-lost-packet-stops-every-answer`. Here the decoder waits only on responses that name the missing entry, even though all three response streams deliver their own headers.

**Page faults**
- "Uplink header bytes per cold start: **~9.6 KB → ~1 KB**, roughly 90% less, which is also what stops the request wave stalling behind a cold congestion window." Each old connection starts with about 14.6 KB of room, and each request has about 1.2 KB of headers. Even all eight header sets total only 9.6 KB. The case study's own timeline makes the last two requests wait for a free connection.

## http_protocols/transport_security_frontier.md
**Clips**

- **ca-pulls-renewal-forward** (A)
  - Heading: 4. Types / Architectures / Strategies
  - Idea: The CA moves a renewal window forward, and the client that polls renews while the fixed-timer client still waits.
  - Rests on: "ARI also lets the CA pull the window forward to force early renewal after a mass revocation, which a timer-based client never sees."
  - Steps: 1. Put two clients on the same timeline with renewal booked near the end. 2. Move a revocation notice to the CA. 3. Slide the CA's renewal window to an earlier slot. 4. Send a poll from the ARI client and bring back the earlier window. 5. Send that client's renewal request to the CA and bring back its replacement certificate. 6. Advance the clock while the fixed-timer client waits for its original slot.
  - Numbers: The page gives a 45-day Let's Encrypt certificate lifetime. It gives no poll interval or renewal dates for this example.
  - Nearest: `fixed-renewal-job-meets-a-shorter-certificate`. Here the CA moves the renewal window during the same certificate's lifetime, and the new window reaches the client by polling.

**Page faults**

- "As documented across the tldr.fail tracker (§7), the failure mode is not a clear TLS alert — it is a hang or a bare TCP reset, because the middlebox never got far enough into TLS to send a proper error." The supplied page jumps from §6.3 to §10. The §7 reference has no target.

## kafka_deep_dive/kafka_deep_dive.md
**Clips**

- **cold-segments-stay-on-reassignment** (A)
  - Heading: Storage Tiers
  - Idea: A partition move carries the hot segments to the new broker, and an old-offset read takes a separate path to object storage.
  - Rests on: "**Clients need no change** — a consumer that seeks past the local retention window transparently reads remote segments."
  - Steps: 1. Fill the old broker with dated segments. 2. Send closed segments to object storage and let their old local copies expire. 3. Move the partition to another broker and carry only the hot segments across. 4. Send a recent read to the new broker and return its local segment. 5. Move the reader's offset back past the local cutoff and send the new broker to object storage for the old segment.
  - Numbers: §4 keeps 1 day local and 90 days total. At 50 MB/s, 89 days of remote-only data is about 384.5 TB in decimal units.
  - Nearest: `needed-page-jumps-the-restore-queue`. Here the cold data stays in object storage through a broker move, and the reader can take either path after the move.

- **full-ack-after-followers-drop** (A)
  - Heading: Producer Delivery Semantics
  - Idea: As slow followers leave the ISR, the same `acks=all` request can get a reply from the leader alone or be rejected by the replica floor.
  - Rests on: "With a 3-broker cluster, `acks=all` waits for every replica that is in the ISR at that moment, and `min.insync.replicas=1` lets the ISR shrink to the leader alone without rejecting writes."
  - Steps: 1. Send a record to the leader and copies to both followers. 2. Return the producer's ack after both followers reply. 3. Slow the followers and move them outside the ISR boundary. 4. Send another record with the floor at 1 and return an ack from the leader alone. 5. Stop the leader and show the acknowledged record stranded on it. 6. Replay the last write with the floor at 2 and send a rejection back to the producer.
  - Numbers: Replication factor 3 and floors of 1 and 2 come from §4 and Pitfall 6.
  - Nearest: `raft-commit-at-second-answer`. Here the required ack set shrinks as replicas leave, and a separate floor can stop the write.

**Page faults**

- "The staleness and storage estimates mix different quantities." The storage passage calls the remote-only remainder `~389 TB`. At 50 MB/s, 90 days is 388.8 TB. The 89 days outside the local window is 384.48 TB.
- "With 500 records per poll, one poll took 2500 seconds." The preceding sentence says one record triggered the 5-second call. The stated total needs 500 calls at 5 seconds each.
- "`2,315/sec         21,598 s  =  6.0 hours   (just breaking even)`" A surplus of 2,315 records/s drains the backlog. Breaking even gives zero surplus.
- "`lag ÷ consume rate`. How old the data your consumers emit actually is" The division gives the time to process that many records at the stated rate. The age of the record being processed depends on when it was produced. With steady production at 22,315/s and consumption at 20,000/s, 50 million records span about 37 minutes of arrivals, versus about 42 minutes of processing.

## latency_budgets_and_slo_math/latency_budgets_and_slo_math.md
**Clips**

- **each-leaf-adds-a-chance-to-wait** (A)
  - Heading: 5.3 Serial Adds, Parallel Maxes
  - Idea: Each request waits at the join until its last leaf arrives, so a slow leaf stalls more requests as the fan-out grows.
  - Rests on: "BUT the max draws from the tail once PER LEAF:"
  - Steps: 1. Send a row of requests through one leaf each. 2. Let the occasional slow reply hold its request at the join. 3. Replay the row with each request splitting into many leaves at once. 4. Bring most replies back early and strand their requests at joins with one slow reply still out. 5. Release each stranded request when its last reply arrives. 6. Place the two rows side by side so the extra waits are visible.
  - Numbers: §5.3 uses a 1% slow chance per independent leaf. The chance of at least one slow leaf is 1% with one leaf and about 63.4% with 100. A 99% all-fast target needs about 99.99% fast per leaf.
  - Nearest: `four-calls-or-one-page-call`. Here repeated requests show how adding leaves makes a slow last reply more common, even when each leaf has the same slow rate.

**Page faults**

- "`Sum of the p99s .................... 250 ms   <- a conservative upper bound`" and "`True p99 of the sum (independent) .. ~126 ms  <- what you will actually measure`" both need distribution assumptions. Give each independent hop 0 ms on 98% of calls, 50 ms on 1%, and 950 ms on 1%. Each hop has mean 10 ms and p99 50 ms. About 4.9% of requests with five hops take at least 950 ms.
- "`total p99 = MAX = 40 ms`" applies the max rule to percentiles. The max rule applies to each request. The same diagram gives `0.99^4`, about 96.1%, for all four independent leaves to meet their own p99.
- "**Conditional**" gives `T = p*t_hit + (1-p)*(t_hit + t_miss)`. This is the mean. A single request takes either the hit path or the miss path.
- "The parallel `max` in the middle is load-bearing." §5.1 and the §6.1 table omit the 4 ms Redis lookup from the miss branch. As the serial example shows, a miss takes `4 + 35 = 39 ms`. The parallel allocation still uses 45 ms.
- The cold-call example says "**250ms before the server does anything**". Its sum includes a 70 ms request/response trip. The listed DNS, TCP, and TLS setup alone adds to 180 ms.
- "**Retries multiply downward.** Three tiers each retrying three times turns one leaf failure into 27 leaf requests." Three retries plus the first attempt give `4^3 = 64`. The stated 27 comes from three attempts per tier.
- The threshold query uses `le="0.2"` and counts all statuses. The stated SLI requires `status < 500` and `duration < 0.2` over valid requests. The query includes requests at exactly 200 ms and applies neither the status rule nor the valid-request rule.
- The revised table gives `60 ms` for pricing plus inventory, but only pricing has the 60 ms cutoff. Inventory still has 61 ms. Using the stated budgets gives `max(60, 61) = 61 ms`, so the two revised totals are 189.6 ms and 144.6 ms.
- The physical-floor table gives `67 ms` for `~6,750 km`. Its formula gives 67.5 ms, or 68 ms rounded to the nearest whole millisecond. The same-AZ range of `1-2 km` gives 10 to 20 µs.

## load_and_performance_testing/load_and_performance_testing.md
none

**Page faults**

- "`When system slows to 450ms p99, 50 VUs * (1000ms/450ms) = ~111 RPS (not 1000 RPS)`" The calculation needs the mean cycle time. The worked example gets 111 RPS when that time is 450 ms. A 450 ms p99 alone gives no such rate.
- "`// Unlike constant-vus, this sends 100 req/s regardless of response time`" The same code caps the pool at 300 VUs. At 100 iterations/s, a mean iteration time above 3 seconds needs more than 300 VUs. The target also counts iterations, which can contain more than one request.
- "`A p999 of 2100ms means 100 users/second (6,000/minute) at 100K RPS experience`" The arithmetic gives the size of a 0.1% request tail, or 100 requests/s. It gives neither a count of distinct users nor an exact count strictly above 2,100 ms when requests tie at that value.

## messaging_patterns/messaging_patterns.md
none

**Page faults**

- "The mail and the debit are now atomic." The ledger makes the debit and the note atomic. The clerk sends the mail later, and §5 gives a separate publish confirmation step.
- "`publish latency | Worst-case wait before an event reaches Kafka, roughly one interval`" That estimate needs an empty backlog and negligible send time. The page's own 500 events/s example gives a 12-hour wait after eight hours of buildup.
- "Larger batches cost you nothing per event but raise worst-case publish latency to a full interval" At the same interval, raising the batch limit cannot make a row wait for a later poll in the stated zero-send-time model. In the actual relay, the page says each send takes time and `fixedDelay` starts after the batch ends.
- "The code below uses a ladder of the same shape with a 72-hour deadline." The code checks the deadline before it picks the delay. At hour 71, a 12-hour delay can schedule the next try for hour 83.
- "`// BROKEN: kafkaTemplate.send() is OUTSIDE the @Transactional boundary`" The call is inside the annotated method. The Kafka send and the database commit are separate operations, as the next comment says.
- "The outbox relay ran but forgot to delete or mark processed events." The same example says every publish `UPDATE` left a dead tuple. Setting `published_at` in those updates marks the rows as processed.

## microservices_fundamentals/microservices_fundamentals.md
none

**Page faults**

- “A partial failure between the order commit and the payment call leaves the system inconsistent; Saga (choreography or orchestration) and the outbox pattern are the three standard fixes.” The outbox commits the order and its event together. The payment call still happens outside that transaction.
- “`hops × per-hop latency` when sequential; `max(hops)` when parallel” takes the maximum of a hop count. The example uses the maximum hop latency, 20 ms.

## modular_monolith_and_service_boundaries/modular_monolith_and_service_boundaries.md
**Clips**

- **event-breaks-the-build-cycle** (A)
  - Heading: 3. Core Principles
  - Idea: Orders replaces its call to Billing with an event, so Billing still gets the order and only one build dependency remains.
  - Rests on: “Break cycles with events (the dependent side publishes, the other subscribes) or by moving the shared concept into the module that owns it.”
  - Steps: 1. A checkout enters Orders. 2. Orders calls Billing, and Billing reaches back to the Orders API. 3. The two build arrows close into a loop and both modules stop at the build gate. 4. Pull out the Orders-to-Billing call and put an event channel in its place. 5. Orders sends `OrderPlaced` into the channel, and Billing takes it. 6. The two modules pass the build gate in dependency order.
  - Numbers: Two modules and two initial dependencies from the Orders and Billing example. One dependency remains after the swap.
  - Nearest: `only-one-branch-comes-back-for-undo` shows a payment failure routing an undo. This shows an event removing a build dependency while work still reaches its recipient.

**Page faults**

- “Dashed arrows are events, which invert the dependency: `billing` reacts to `OrderPlaced` without `orders` knowing `billing` exists, and `orders` reacts to `InvoicePaid` without a cycle.” Section 6.1 puts `OrderPlaced` in `orders.api` and `InvoicePaid` in `billing.api`. With typed listeners on both sides, each module depends on the other's API and the build cycle returns.

## multi_tenancy_and_isolation/multi_tenancy_and_isolation.md
**Clips**

- **interceptor-error-leaves-the-message-moving** (A)
  - Heading: 6.3 Propagating tenant context into a Kafka message
  - Idea: Kafka logs an interceptor error and sends the record, while a check before `send` stops the record at the publisher.
  - Rests on: “Kafka catches and only logs an exception thrown from ProducerInterceptor.onSend, then sends the record anyway, so the fail-loud check lives in one publishing path, not an interceptor.”
  - Steps: 1. A record without a tenant tag enters the Kafka producer. 2. The interceptor throws, and Kafka sends the error to the log. 3. The record keeps moving to the broker and reaches the consumer without its tag. 4. Replay the same event with the check at the publisher. 5. The publisher stops the untagged event before it enters Kafka. 6. A tagged record crosses the broker and the consumer binds the tag for its handler.
  - Numbers: One untagged event replayed in two runs, plus one tagged event to show the path in the §6.3 code.
  - Nearest: `cancelled-request-still-runs` shows a client cancel after the server has started work. This shows a producer hook fail during send while Kafka still forwards the record.

**Page faults**

- “TenantContext.set() was never called on that thread, so TenantContext.get() inside it does not return null and fail loudly” conflicts with the example that follows. An earlier task called `TenantContext.set("tenant-x")` on worker 3. Without that earlier write, an unset `ThreadLocal` returns `null`.
- “Two of the three silo triggers from §9 fire simultaneously.” The three triggers are in §4.1. The case study's “well past” claim also overstates the numbers. Traffic approaching 15% falls within the 10-20% guide.

## observability_and_monitoring/modern_otel_stack.md
**Clips**

- **same-stack-samples-follow-two-requests** (A)
  - Heading: Exemplar Drill Path: Metric → Trace → Profile
  - Idea: Two requests run the same code, and each stack sample follows the span active on its thread when the sample was taken.
  - Rests on: “It sees CPU cycles by stack frame; it does not see the user ID or the business operation that stack frame was serving, unless something else correlates the two.”
  - Steps: 1. Two requests enter separate threads and reach the same function. 2. The kernel takes a stack sample from each thread. 3. The samples line up under the same function in the profile. 4. Match each sample to the active span by thread and sample time. 5. Follow the exemplar to one request and pull only its matching sample into view.
  - Numbers: Two requests, two threads, and two samples are illustrative. §6 gives the thread-to-span link.
  - Nearest: `one-dot-leads-to-the-request` follows an exemplar to a request. This shows the next join, where two samples from the same code go to different request spans.

**Page faults**

- “Every span of every open trace sits in RAM for the whole `decision_wait` window” conflicts with §10, where the full buffer evicts undecided traces. The same sentence says lowering `decision_wait` raises memory pressure. The §6 config says “shorter window = less memory, more risk of premature eviction”.
- “A routine rebuild picked up a version that had stabilized HTTP semantic conventions and began emitting `http.request.method` instead of `http.method`.” The migration section says an unset `OTEL_SEMCONV_STABILITY_OPT_IN` keeps the old names. The example gives no opt-in or later major version that dropped them.
- “Adding a `transform` processor ahead of `spanmetrics` to drop the raw `url.path` attribute wherever `http.route` was already populated (the config in §6) left only the 25 real templates in the dimension set” conflicts with the stated setup. The route was inconsistently populated, and the rule leaves raw paths in place when the route is missing. The 600-series result needs those spans handled too.

## observability_and_monitoring/observability_and_monitoring.md
**Clips**

- **bucket-cap-merges-neighbouring-buckets** (A)
  - Heading: Native Histograms — One Series Instead of N
  - Idea: When a native histogram runs out of bucket slots, nearby buckets merge and their observations share a wider range.
  - Rests on: “Two constraints to plan for: native histograms require the **protobuf** exposition format, which is why the scrape flag exists, and long-lived high-resolution sketches need `nativeMaxNumberOfBuckets` set or a pathological latency distribution will grow the sketch until the client widens the schema under you.”
  - Steps: 1. Latency dots fall into narrow bins along a scale. 2. More dots land in empty ranges and open new bins. 3. The next dot needs a bin after all slots are taken. 4. Adjacent bins slide together and pour their dots into wider bins. 5. The waiting dot lands and the same dots occupy fewer slots.
  - Numbers: The code sets schema 3, about 9% relative bucket width, and a cap of 160 buckets. Show four slots on screen to make the merge visible.
  - Nearest: `one-dot-leads-to-the-request` follows a sample out of a histogram bucket. This shows the buckets themselves merge when storage fills.

**Page faults**

- “SLO = 99.9% → error budget = 0.1% of time” conflicts with the defined SLI, which counts successful requests. The page's own example allows 10,000 failures out of 10 million requests. All 10,000 could fail in one busy minute and spend the budget. The 43.2-minute figure applies to a time-based SLI.

## off_cpu_and_ebpf_analysis/off_cpu_and_ebpf_analysis.md
**Clips**
- **wait-never-reaches-the-profile** (A)
  - Heading: 6.1 `offcputime` — the Whole Mechanism in Twelve Lines
  - Idea: The profiler counts a wait when the thread runs again, so a deadlocked thread can leave no bar.
  - Rests on: "The stack is captured on switch-out, the duration on switch-in."
  - Steps: 1. Two threads leave the CPU for separate locks. 2. The scheduler puts a start time and stack for each thread in a holding map. 3. One lock opens and its thread returns to the CPU. 4. That thread's elapsed time moves from the map into a flame graph bar. 5. The other thread stays at its lock as the report leaves with no bar for it.
  - Numbers: Two threads for the demo, one completed wait, and one map entry still pending. The code adds time only on switch-in.
  - Nearest: `camera-misses-the-waiting` shows a CPU sampler missing waits. Here the off-CPU tracer sees both waits start, but only the one that ends reaches its report.

**Page faults**
- "The blocked duration is only known later, when the same task is scheduled back in. An off-CPU tracer therefore keeps a per-task map of `{tid -> (timestamp, stack_id)}` and emits a record only on the wakeup side." The code adds the duration on switch-in. Section 4.5 shows that wakeup can come before switch-in.
- "`wall = on-CPU + off-CPU` holds per thread, per request, always." The sum holds per thread. If two threads serve a request in parallel, their intervals can overlap. Section 6.2 uses this overlap to explain how 30 seconds can contain 12,000 thread-seconds.
- "**6. Run-queue latency is the one component of off-CPU time that is never the application's fault.**" Section 14 traces run-queue delay to an application flush that runs 14 threads under a 4-core quota.
- "of 28,585 wakeups, 14,263 — roughly 50% — waited more than 2 milliseconds for a CPU that was, by the container's own metrics, only 40% utilized." The count is `28,585 - 14,322 = 14,263`, but it includes all 1,041 entries in the `2 -> 3` bucket. The histogram cannot give an exact count strictly above 2 ms.
- "Two NVMe devices behind the same filesystem, one at 32-127us and one at 2-8ms." The tables also show 402 reads at 128 to 255 µs on the first device and 41 at 256 to 511 µs on the second.
- `# five seconds, count only -- costs nothing, tells you everything` The next comment puts the cost of that entry probe at about 1.3 cores while it runs. `640,823 × 2 µs` is about 1.28 core-seconds per second.
- "Six weeks of CPU profiling correctly measured 34ms and correctly left it at 34ms." The result table gives 33 ms after the fix.

## os_and_io_performance/os_and_io_performance.md
**Clips**
- **one-writer-fills-the-dirty-backlog** (A)
  - Heading: 6.5 Dirty-Page Writeback Stalls
  - Idea: A bulk writer fills the dirty-page backlog faster than the disk drains it, so small writes from another process pause inside `write()`.
  - Rests on: "But as long as the bulk writer keeps the backlog high, every other writer on the host is paused again and again."
  - Steps: 1. A backup sends a stream of dirty pages into RAM. 2. At the first mark, a flusher starts moving pages from RAM to disk. 3. The backup adds pages faster than the flusher removes them, so the pile crosses the second mark. 4. An API write enters the kernel and parks. 5. It wakes, moves another batch, and parks again while the pile stays high. 6. The backup stops, the pile drains, and API writes pass without a pause.
  - Numbers: Section 6.5 gives 256 GiB of RAM, a 10% background mark at 25.6 GiB, a 15% pause mark at 38.4 GiB, and pauses of up to 200 ms per batch.
  - Nearest: `one-full-node-stops-all-publishers` shows a broker alarm stopping publishers across nodes. Here the disk keeps draining dirty pages while an unrelated writer repeatedly sleeps and wakes inside its own writes.
- **one-fault-packs-scattered-free-pages** (A)
  - Heading: 6.8 Memory Pressure — Swap, THP, and the Cliff
  - Idea: A thread that asks for a huge page waits while the kernel moves pages to make one contiguous free block.
  - Rests on: "With `defrag=always`, a page fault that cannot immediately find a free 2 MiB block triggers **synchronous memory compaction** inside the faulting thread."
  - Steps: 1. A request thread touches an unmapped address. 2. A frame the size of a huge page sweeps over RAM and finds live pages in every candidate block. 3. The request stops at the fault. 4. The kernel moves live pages out of one candidate block into free slots elsewhere. 5. The huge page fits in the cleared block and the request moves again.
  - Numbers: Section 6.8 gives 2 MiB huge pages and 4 KiB base pages. One huge page needs 512 contiguous base-page slots.
  - Nearest: `to-wipe-one-page-move-all-others` shows relocation to clear a unit for erasure. Here scattered free RAM already exists, and the faulting thread waits while the kernel gathers it into one contiguous allocation.

**Page faults**
- `1,000 records via io_uring, 32/SQE` The paragraph below says each batch submits multiple SQEs. With one SQE per record, the example needs 32 SQEs per submission and `ceil(1,000 / 32) = 32` submissions.
- `flushing 51.2 GiB at 500 MB/s = 102 SECONDS` With the stated units, `51.2 × 2^30 / 500,000,000` is about 110 s. The case study's 25.6 GiB at 450 MB/s similarly takes about 61 s, versus the stated 57 s.
- `time to first byte, new conn     : 2 RTT` The breakdown counts only the TCP and TLS handshakes. The preceding sentence puts both before the payload moves. A request still has to reach the server and the first response byte has to return.
- `180 MiB at 100 MB/s = 1.8 s` With the stated units, `180 × 2^20 / 100,000,000` is about 1.89 s. The ratio is about 9.0x, versus 9.4x. Both ratios are below the page's stated 10x queue threshold.
- `Batch the progress writes: one fsync per 500 rows instead of per 10.` The case study has 40,000 exported rows and 4,000 progress rows. Batching 500 progress rows gives 8 commits. The stated 80 commits require 500 exported rows per commit, or 50 progress rows.

## osi_model_and_networking/osi_model_and_networking.md
**Clips**
- **each-hop-replaces-the-local-frame** (A)
  - Heading: Packet Encapsulation Lifecycle
  - Idea: A sender adds nested headers, a router replaces the local frame, and the receiver unwraps the packet to recover the request.
  - Rests on: "Each layer adds a header on the way down the sender's stack (encapsulation) and strips the headers in reverse order, Ethernet first, climbing back up the receiver's stack (decapsulation) — the nesting-dolls model from Section 2 made concrete."
  - Steps: 1. An HTTP request moves down to TCP, which wraps it in a segment. 2. IP wraps the segment, then Ethernet encloses the packet in a frame. 3. The frame crosses the first link and the router removes it. 4. The router sends the IP packet across the next link in a fresh frame. 5. The receiver peels off Ethernet, IP, and TCP in order and hands the request to the app.
  - Numbers: One router and two Ethernet links for the demo. The page puts TCP at Layer 4, IP at Layer 3, and Ethernet framing at Layer 2.
  - Nearest: `name-in-the-inner-envelope` shows a hidden name inside a cover name. Here the outer frame ends at each link while the inner segment travels to the receiver.
- **missing-fragment-strands-the-rest** (A)
  - Heading: 6.1 MTU and Fragmentation
  - Idea: A router splits an IPv4 packet, and one lost fragment leaves the receiver unable to use the pieces that arrived.
  - Rests on: "Reassembly happens only at the destination host, never at intermediate routers — each fragment carries the offset shown above so the receiver can reorder the 1480/1480/40-byte pieces back into the original 3000-byte payload."
  - Steps: 1. A packet reaches a router with a smaller outgoing link MTU. 2. The router cuts the payload into three pieces and gives each a fresh IP header. 3. The first and last pieces reach the receiver, which sets them down with a gap between them. 4. On one pass the middle piece arrives late, fills the gap, and the whole payload moves up. 5. On a second pass the middle piece is lost and the receiver eventually discards both pieces it kept.
  - Numbers: `1,500 - 20 = 1,480` payload bytes per full fragment. The pieces are 1,480, 1,480, and 40 bytes. The offsets are `0`, `1,480 / 8 = 185`, and `2,960 / 8 = 370`. Three headers add 40 bytes over the original single header.
  - Nearest: `small-ones-pass-big-ones-vanish` drops an oversized packet at the narrow link. Here the router sends pieces onward, and one lost piece strands the others at the receiver.
- **one-broadcast-keeps-making-copies** (A)
  - Heading: 10. Common Pitfalls
  - Idea: A switch loop floods copies of the same frame until Spanning Tree blocks a link and breaks the loop.
  - Rests on: "Spanning Tree Protocol (STP) prevents loops by blocking redundant links."
  - Steps: 1. A host sends a broadcast into a triangle of switches. 2. The first switch sends copies down both outgoing links. 3. The copies go around the triangle, return, and are flooded again. 4. The links stay busy and an unrelated frame waits. 5. Replay with one redundant link blocked. The broadcast reaches the hosts and no copy returns.
  - Numbers: Three switches, three links, and one blocked link for the demo. The page gives the mechanism without a topology or a traffic rate.
  - Nearest: `dead-letters-go-round` sends a rejected message back through a broker loop. Here each switch can flood a copy onto several ports, and blocking one link stops the circulation.

**Page faults**
- "Every byte transmitted across the internet passes through all layers twice — down the stack at the sender, up the stack at the receiver." Section 2 says real protocols can skip layers.
- "Maximum Transmission Unit (MTU) is the largest frame the data link layer can carry." The next sentence excludes the Ethernet header from the 1,500 bytes. The MTU here limits the IP packet carried inside the frame.
- "If an IP packet exceeds the MTU of a link, IP fragments it:" The PMTUD paragraph gives a counterexample. With DF set, the IPv4 router drops the packet and sends ICMP Fragmentation Needed.
- "Everything left over is address space you can hand out — minus two, because the all-zeros and all-ones addresses are reserved." The same section lists `/32` as a single host. Applying the rule there gives `2^0 - 2 = -1`.
- "Standard practice: lower TTL to 60–300s several hours before a migration, migrate, then restore TTL after confirming success." The preceding sentence gives an old TTL of 86,400 seconds. A resolver that cached the record just before the change can keep it for another 24 hours.

## performance_engineering_method/performance_engineering_method.md
**Clips**
- **profiler-keeps-the-call-outside** (A)
  - Heading: 6.6 Measurement Overhead and the Observer Effect
  - Idea: Profiler probes make a method too large to inline, so the recording shows a call frame that the JIT would otherwise remove.
  - Rests on: "A bytecode profiler adds method entry/exit calls, which pushes methods over the inlining size threshold."
  - Steps: 1. Split the same caller and helper into two lanes. 2. In the first lane, slide the helper body into the caller. 3. In the second, attach a probe to each end of the helper. 4. Move the enlarged helper to the same size gate and stop it there. 5. Send a request through both lanes and drop a separate helper frame into the second lane's recording.
  - Numbers: Two probes per matched method, one at entry and one at exit. The page gives no inlining cutoff.
  - Nearest: `profiler-charges-for-every-allocation`. Here the probes change which call frames exist.

**Page faults**
- "The pool has 20 connections, each request holds one for 280ms, we serve 112 rps per node, so Little's Law says we need 31.5," and "queueing at that shortfall explains ~2.4s of the 3.2s." `112 × 0.28 = 31.36`. The case uses `112.5 × 0.28 = 31.5`. The occupancy calculation alone gives no p99 wait.
- "The pool is a 20-slot semaphore, so this caps checkout throughput at 20/1.812 = 11 rps" uses a p99 duration as a mean. With the stated mean hold time, `20 / 0.28 ≈ 71.4` requests/s per node.
- "Each rung costs roughly 3-10x the one above it, and the population of problems shrinks faster than that." Layers 1 and 2 both take 5 minutes.
- "Latency is transitive: an upstream thread-pool stall inflates every downstream timing." In §14 the upstream delay grew while database p99 stayed at 4 ms.
- "The database was never the cause and never even looked at a query it could not serve in 4ms." The same case gives database spans of 3 to 5 ms.
- "five points above the original baseline" should be two percentage points. DB CPU settled at 47% from a 45% baseline.

## performance_incident_playbook/performance_incident_playbook.md
none

**Page faults**
- "Ordered by time-to-effect for the cases where each applies." The 5-second query kill comes ninth, after actions that can take minutes.
- "... 214 rows, 1 on transactionid and 213 on tuple, all the same statement ..." The capture query that wrote `pg_activity.txt` has `LIMIT 50`. That file cannot show 214 rows or establish the full count.
- "# HANDOFF - INC-4471 - resolved 02:34, not root-caused" conflicts with "resolved declared at 02:44". The 10-minute hold starts at 02:34.
- "A dashboard showing fleet mean latency moved from 240ms to 275ms throughout an incident in which 1 of 40 pods served every request in 1.6 seconds." With the stated 2.5% request share, `240 + 0.025 × (1600 − 240) = 274` ms.
- "The load test used uniform random SKUs over a 50,000-SKU catalogue, so no single row ever saw more than 0.06 reservations/s and a lock ceiling of 65/s was unreachable by construction." At 2,900 requests/s, `2,900 / 50,000 = 0.058` per SKU in expectation. Random selection can send several requests to the same SKU in one second.

## performance_profiling/performance_profiling.md
**Clips**
- **sample-marks-now-and-builds-later** (A)
  - Heading: 3. Core Principles
  - Idea: JFR marks the instruction where the sample fires, then builds the stack at the next safepoint.
  - Rests on: "JFR's sampler is also asynchronous: from JDK 25 (JEP 518, cooperative sampling) it records the interrupted thread's program counter and stack pointer, then the thread rebuilds that stack at its next safepoint, so the sample location is not biased toward safepoints."
  - Steps: 1. Move a thread through a tight loop. 2. Fire a sample inside the loop and drop a marker at the interrupted instruction. 3. Keep the marker there as the thread runs to its next safepoint. 4. Build the sampled stack at the safepoint and place it in the recording with the loop marker.
  - Numbers: JDK 25 and JEP 518 from §3. The page gives no fixed time to the next safepoint.
  - Nearest: `sampler-misses-the-hot-loop`. This shows when JFR records the location and when it builds the stack as two separate events.
- **catalog-copies-stop-every-search** (A)
  - Heading: 14. Case Study
  - Idea: Each search copies the same catalog into the heap until GC stops all searches, then the read-only path lets them share one copy.
  - Rests on: "G1 could not keep up, causing Mixed GC pauses that blocked all threads."
  - Steps: 1. Send searches down several lanes to one catalog. 2. Lift a separate copy into the heap for each search. 3. Stop every lane while GC clears space. 4. Resume the lanes and let the copies build up again. 5. Replay with each search reading the shared catalog and remove the repeated mixed-GC stops.
  - Numbers: 50 concurrent searches × 2 MB = 100 MB if each copies once. The case reports 400 to 600 ms mixed pauses and allocation falling from 800 to 15 MB/s.
  - Nearest: `one-writer-fills-the-dirty-backlog`. Here many searches create copies and GC stops every application thread at once.

**Page faults**
- "GC throughput answers *how much of your CPU did the collector take*" conflicts with the formula below it. `50 ms / 2 s = 2.5%` measures elapsed time stopped. It does not measure collector CPU use.
- "But a request landing in a pause is delayed 50ms either way, and the second service opens that trap 15x more often -- 1,800 pauses/hour vs 120." A request arriving 30 ms into a 50 ms pause waits 20 ms for that pause to end.
- "# All threads WAITING in pool queue = thread pool exhausted:" conflicts with §4.3, which lists "Thread pool idle or deadlock" for `WAITING`. Workers waiting for tasks can be idle.
- "Each of the 50 concurrent search requests was allocating 2 MB of JSON nodes per request = 100 MB/request-batch = 800 MB/s allocation rate." The first product gives 100 MB. To get 800 MB/s from those copies requires 8 batches/s, or 400 requests/s. Concurrency alone gives no rate.

## performance_regression_detection/performance_regression_detection.md
**Clips**

- **backfill-moves-into-its-old-slots** (A)
  - Heading: 10. Common Pitfalls
  - Idea: A late backfill makes a false performance step when its results land at the end of the series instead of beside their commits.
  - Rests on: "The dashboard and the detector both ordered by `run_at`, so a backfill of forty old commits appeared as a block of "recent" results at a lower level, and the detector dutifully reported a change point at the boundary."
  - Steps: 1. Recent results fill the right end of a commit row. 2. Older results arrive together after a backfill. 3. The arrival-order chart puts them after the recent results. 4. The detector pins an alert to the join between the groups. 5. The commit-order chart slides the same results into their old slots. 6. The alert at the false boundary disappears.
  - Numbers: The pitfall gives 40 backfilled commits and three false change points that quarter. Show one of the three.
  - Nearest: **two-saves-reach-the-index-in-turn-about**. Here, late results form a false boundary between groups without overwriting any result.

**Page faults**

- "the disabling is rational." The opening claim says a gate that fires on clean commits will be disabled "within a month". The page's example adds the bypass in week seven, makes it the default in week nine, and deletes the gate in month four.
- "Why the same measurement supports a 3% detection in one framing and not in the other" describes the §5.3 diagram. Its means are 100.2 and 106.1, a rise of about 5.9%.
- "Waiting for ten is slow and certain." The page's own 3% example calls for about 20 post-change points at `alpha = 0.05` or about 35 at `alpha = 0.001`.
- "minimum detectable regression is now 10%." Under the page's normal model with 3% standard deviation, a true 3% rise increases the chance of crossing the 10% gate from about 0.043% to 0.98%. A true 10% rise crosses it only half the time.
- "Index maximising the energy statistic, and its value." With 10 points and `min_seg=5`, `range(5, 5)` tests no cuts. The valid 5/5 cut is skipped.

## privacy_engineering_and_data_lifecycle/privacy_engineering_and_data_lifecycle.md
**Clips**

- **plaintext-lands-before-encryption** (A)
  - Heading: 6.3 Crypto-shredding in practice
  - Idea: Encrypting a field after the first Kafka write leaves an earlier readable copy that key deletion cannot erase.
  - Rests on: "A Kafka producer that writes the plaintext email first and an enricher that encrypts it later leaves plaintext in the topic for its whole retention."
  - Steps: 1. The producer sends an open email card into Kafka. 2. The enricher reads it and sends a locked copy downstream. 3. Erasure removes the subject's key. 4. The locked copy stays shut, but a reader still takes out the open card. 5. Replay the write with the lock applied at the producer, before Kafka gets the card. 6. Remove the key and show both readers meet locked copies.
  - Numbers: The Kafka pitfall gives 365 days of retention. One email and two writes make the example visible.
  - Nearest: **restored-key-opens-old-data**. Here, a readable copy survives without the key because it entered storage before encryption.

- **withdrawal-needs-an-audience-replace** (A)
  - Heading: 10. Common Pitfalls
  - Idea: A fresh export can omit a withdrawn user while an append-only sync leaves that user on the vendor's mailing list.
  - Rests on: "A user withdrew marketing consent in settings, but the weekly export to the email platform appended new opt-ins and never removed withdrawals."
  - Steps: 1. Two recipient cards reach the vendor's list. 2. One person withdraws, and their card leaves the next export. 3. The append sync adds a new recipient and leaves the old cards in place. 4. Mail still travels to the person who withdrew. 5. Replay the sync with the fresh export replacing the full list. 6. The old card drops away, and mail goes only to the cards still on the list.
  - Numbers: The pitfall gives a weekly export and four months of unwanted email. The three recipient cards are illustrative.
  - Nearest: **erased-name-comes-back-with-the-sync**. Here, the export omits the withdrawn recipient, but the vendor never removes its old list entry.

**Page faults**

- "One user's email address, 30 days after signup (illustrative inventory)" gives `35` copies in nightly backups. At one backup per night, at most 31 snapshots could contain the address even if both endpoint dates count. The 35 days give the retention period.
- "A repeat audit of 50 requests found zero residual copies in the 12 stores; the Kafka topic now holds only ciphertext for erased users." The ciphertext is still a stored copy. The result can describe zero readable residual copies.

## query_optimization/query_optimization.md
**Clips**

- **order-counts-join-as-totals** (A)
  - Heading: 4.4 PostgreSQL 18 and 19 Changes That Move Plans and Measurements
  - Idea: For an eligible order-count query, grouping orders by customer before the join sends one count per customer through the join.
  - Rests on: "Some aggregation can run before a join, which cuts the rows the join must process"
  - Steps: 1. Six order cards move toward two customer cards. 2. Each order joins its customer, sending six cards through the join. 3. The counter groups those cards into two totals. 4. Replay with the counter before the join so each customer's orders stack into one count card. 5. Two count cards cross the join and produce the same totals.
  - Numbers: The page gives the plan change. The clip uses an illustrative split of four orders and two orders. Both plans give counts of four and two. The join processes six rows or two.
  - Nearest: **two-lists-multiply-the-rows**. Here, grouping shrinks one input before a join to unique customer rows. The result keeps the same counts.

- **one-plan-takes-both-parameter-paths** (A)
  - Heading: 6.5 Prepared Statement Plan Caching
  - Idea: A prepared query can pick a route for each value at first, then reuse one route for values that match very different numbers of rows.
  - Rests on: "Server side: the first 5 executions get custom (parameter-specific) plans; then a generic plan is built and used only if its estimated cost is not much higher than the average custom-plan cost."
  - Steps: 1. A rare value enters the planner and takes the index path to one row. 2. A common value enters the same query and takes the scan path through many rows. 3. More calls finish until five custom runs reach the cost check. 4. The check accepts a generic index plan and puts it in the saved slot. 5. Both values now take the saved path. 6. The rare lookup still leaves after one row, but the common lookup makes repeated trips from the index to the table.
  - Numbers: §6.5 gives five server-side custom executions before the generic plan is considered. One match versus many and the choice to reuse the index plan are illustrative.
  - Nearest: **few-rows-jump-many-rows-read-on**. Here, plan reuse makes two values follow the same path after custom plans sent them down different paths.

**Page faults**

- "A multicolumn index helps only when the query constrains the leading column" contradicts §6.3's `LIMIT 20 OFFSET 0` plan. PostgreSQL 16.9 uses the multicolumn index for order and reads 20 rows without a leading-column filter.
- "(every parent's startup cost exceeds its child's total)" fails at the top of the sample plan. `Limit` starts at 5678.34. Its child `Sort` has a total cost of 5698.34.
- "Double the page size and N+1 doubles its latency; the other three do not move at all." At 500 and 1,000 users, the page's model gives 501 and 1,001 calls for N+1, and 11 and 21 calls for `@BatchSize(50)`.
- "-- Page 100: slow (skip 2000 rows)" and "-- Page 10000: very slow (skip 200000 rows)" are each one page off. With 20 rows per page and page 1 at offset zero, the offsets are 1,980 and 199,980.
- The OR rewrite row gives "1,200,001 `Rows Removed by Filter`" out of 1,200,020 scanned. That leaves 19 rows. Returning 20 would require 1,200,021 scanned or 1,200,000 removed.
- "6x the offset is 6x the time" overstates the measured result. The table gives 399 ms and 71 ms, a ratio of about 5.62.
- "All of them are *derived from the query-count model*, not captured from a server, and it is worth seeing the derivation so you can check the arithmetic rather than trust the figures." The model gives about 157 ms per trip for the original 51-call request. It gives no cost for the new join or cache path, and no latency distribution from which to derive the final 90 ms p99.

## queueing_theory_for_capacity/queueing_theory_for_capacity.md
**Clips**

- **more-app-pods-slow-the-database** (A)
  - Heading: 10. Common Pitfalls
  - Idea: Adding app pods opens more database connections until the database spends more time scheduling and finishes fewer checkouts.
  - Rests on: "Beyond ~350 active connections the database's own scheduling overhead meant additional connections *reduced* total throughput, so the app tier's scale-out made checkout slower, and the last 40 pods spent their time in `connectionTimeout` waits."
  - Steps: 1. Checkouts travel through the app pods to the database and return. 2. More pods join and send new connections to the same database. 3. The database switches between more jobs, and fewer finished orders come out. 4. At the connection cap, new connection attempts wait and time out. 5. Put a shared pool between the pods and the database. App requests take turns on the same connections, and completed orders leave faster.
  - Numbers: Pitfall 6 gives 20 to 90 pods, 10 pool slots each, 200 to 900 requested connections, a slowdown past about 350 active connections, and a cap of 500.
  - Nearest: `holder-on-the-phone-more-people-in-line` shows a line growing behind one held lock. Here, admitting more concurrent work makes the database finish fewer jobs per second.

**Page faults**

- "`ρ = λS/c` is the fraction of time the server is busy, which is the chance an arrival finds it busy and must queue." Section 6.4 gives 90% utilization and about 78.8% of arrivals waiting in the shared pool. There, an arrival waits only when all four servers are busy.
- "`Blocking probability; finite worst-case wait`" in the M/M/c/K row. K bounds the number of jobs. Exponential service times have no finite upper bound, so an admitted job can still wait arbitrarily long.
- "`System A — deterministic work (fixed-size hash + fixed-size write), Ca^2 = 1, Cs^2 = 0.25`" Section 6.3 defines deterministic service as `Cs² = 0`. With its other inputs, that gives 20 ms of wait and 30 ms of response time, so System B is 7x slower.
- "Moving from 95% to 99% saves a further 2% of hardware and multiplies response time by 5 again." The fleet shrinks by `1 - 0.95/0.99 ≈ 4.0%`. The table shows a drop of about 2 percentage points relative to the 50%-utilization fleet.
- "Comfortably inside a 250ms p99 budget once the tail is added." The stated M/M/1 model gives a CPU-side p99 of about `(20/0.30) × ln(100) = 307 ms`, before any DB wait.
- "With 66 instances the AZ budget has no slack left, so the deploy strategy must not remove capacity" One lost AZ leaves 44 instances. Taking one more out leaves `43 × 280 = 12,040 req/s`, above the 12,000 req/s target. The case study also has one pod of slack after an AZ loss. `21 × 583 = 12,243 req/s`.
- "`every dequeued request is 10 s past its deadline`" At 60 s, the request entering now will wait 12 s. At the stated constant rates, the request dequeued now arrived at 50 s and is 8 s past its deadline.
- "Rejecting 17% of traffic in 1ms is strictly better than serving 100% of it 10 seconds late" The overloaded service completes `1,000 / 1,200 = 83.3%` of the current arrival rate. The rest accumulates at 200 requests per second.
- "**A 6x latency improvement at unchanged utilization and unchanged fleet size**, from one query rewrite." Step 3 holds utilization fixed for a model comparison. At fixed traffic and fleet size, the model's service-time drop from 25.08 ms to 11.96 ms moves utilization from 0.833 to about 0.397. The cache example in section 6.3 has the same issue if traffic and server count stay fixed.

## rabbitmq_deep_dive/rabbitmq_deep_dive.md
**Clips**

- **one-disk-log-splits-by-queue** (A)
  - Heading: Quorum queues: the Raft log, the WAL, and segment files
  - Idea: Several quorum queues share one sequential disk log before the broker moves each queue's entries into its own segment files.
  - Rests on: "When the current WAL file reaches its limit (**512 MB** by default) it is flushed into per-queue segment files."
  - Steps: 1. Two queues send entries of different colors toward the same disk. 2. The entries join one line and land in arrival order. 3. The active log fills and closes while incoming entries move to a fresh log. 4. Entries from the closed log fan out into segment files for their own queues.
  - Numbers: The page gives a 512 MB default WAL limit. Two queues are enough to show the split.
  - Nearest: `lsm-flush-and-compact` shows data moving through storage levels. Here, entries from separate queues share one append path and split back into queue-specific files.

- **a-binding-crosses-before-the-orders** (A)
  - Heading: Shovel and Federation
  - Idea: A remote queue's binding travels upstream, then only matching messages take the link back.
  - Rests on: "Shovel when you know both endpoints and the direction; Federation when you want the bindings to decide what crosses the link."
  - Steps: 1. Two kinds of order enter an exchange in one region. 2. A queue in the other region adds a binding for one kind. 3. The binding moves back across the link to the source. 4. Orders of the selected kind now cross to the remote queue. The other orders stay on their local path.
  - Numbers: Two regions and two kinds of order are demo choices. The page gives no traffic counts for this flow.
  - Nearest: `reader-asks-for-three-more` shows credit setting how many items may move. Here, the remote binding sets which items cross, even while both kinds keep arriving.

**Page faults**

- "Durability is three independent switches, and all three must be on." Once a persistent message reaches a durable queue, its survival does not depend on the routing exchange surviving. The page itself describes the exchange as holding nothing and the queue as holding the messages.
- "Publishing one message means writing three frames in order on the same channel id:" The frame list says `Content body frame(s)` and shows the payload can split at `frame_max`. Three describes a publish with one body frame.
- 'the `multiple` flag on an ack means "and every sequence number below this one."' The example uses `headMap(seqNo, true)`, which includes the named sequence number.
- "`prefetch >= (0.001 + 2) / 2 = 1.0005  ->  prefetch 1 or 2 is CORRECT here.`" Only 2 meets the stated inequality. A prefetch of 1 can be a separate choice to keep less work in flight.
- "`Only meaningful on a queue declared with x-max-priority`" contradicts "Quorum queues support priorities too, and 4.3's new state machine added strict priority handling with per-priority message counts, correct redelivery ordering, and priority-aware expiration."
- "Federation links *exchanges* or *queues* across brokers and propagates the topology: a federated exchange on the downstream broker recreates the upstream's bindings so only messages someone actually wants cross the link." The direction is reversed. The source needs the downstream bindings to send only what downstream subscribers want.
- "letting a 4.3 node do it during boot means the migration happens inside your upgrade window" contradicts the earlier rule that `khepri_db` must be enabled before upgrading from 4.2 to 4.3.
- "Fix: gate every restart on `rabbitmq-diagnostics check_if_node_is_quorum_critical` and require it to pass before proceeding" names a different command from the operations block, which gives `rabbitmq-queues check_if_node_is_quorum_critical`.
- "Unroutable messages were acked." The case says the publisher used no `confirm.select` and specifies that the ACK was at the TCP level. The publisher received no AMQP confirm.

## rabbitmq_deep_dive/rabbitmq_operations.md
none

**Page faults**

- "Only one policy applies to a queue" is too broad. The settings table says an operator policy is "Merged into the matching regular policy". The highest-priority rule selects the regular policy.

## rate_limiting_in_depth/rate_limiting_in_depth.md
**Clips**

- **same-counts-opposite-window-errors** (A)
  - Heading: Sliding Window Counter (Hybrid)
  - Idea: Two request batches with the same count fall on opposite sides of the moving window, but the estimate charges both the same amount.
  - Rests on: "The approximation's error comes entirely from the even-spread assumption."
  - Steps: 1. Drop 80 request dots at the start of the old window on one track and at the end on another. 2. Drop 30 dots into each new window. 3. Slide both 60-second frames forward 45 seconds. 4. Send the dots still inside each frame to the exact gate. 5. Feed both old totals through the same quarter-width chute to the estimate gates. 6. Send one new request down each path and show the late-burst request pass the estimate gate but stop at the exact gate.
  - Numbers: The page gives 80 old requests, 30 new requests, and a limit of 100. At 45 seconds, the exact counts are 30 and 110. Both estimates are 80 × 0.25 + 30 = 50.
  - Nearest: `old-window-fades-out` shows the weight falling. This shows two different sets of requests crossing the same moving edge and producing the same estimate.

- **refill-keeps-the-unspent-time** (A)
  - Heading: Token Bucket Implementation (Java)
  - Idea: Each poll turns whole slices of elapsed time into tokens, and moving the refill mark too far throws away time that belongs to the next token.
  - Rests on: "It advances by the time the whole tokens took, not to `now`."
  - Steps: 1. Feed elapsed time into two tracks with refill marks at zero. 2. At the first poll, leave both 99 ms strips in place. 3. At the second poll, cut one 100 ms slice from each strip and drop one token from each. 4. Keep the 98 ms tail on one track and sweep it off the other. 5. Add the next 99 ms strip and show only the track with the saved tail drop another token. 6. Repeat until the token piles differ.
  - Numbers: The page gives 10 tokens/s and polls every 99 ms. Each token costs 100 ms. By 990 ms, saving the tail earns 9 tokens and dropping it earns 5.
  - Nearest: `tokens-fill-the-bucket` shows tokens piling up. This shows where time goes after a poll and why two buckets with the same refill rate earn different amounts.

**Page faults**

- "If they all landed in its *first* second, the true overlap is zero but the formula still charges you 60 at `frac = 0.25`: it over-counts and refuses too early." With the example's 30 current requests and limit of 100, the estimate is 90. It over-counts and still allows the request.
- "Worked example at 01:45 (75% through the 60-second window): the previous window's 80 requests are discounted by 25%, added to the current window's 30, yielding an estimated count of 50 — under the limit of 100, so the request is allowed." A 25% discount gives 80 × 0.75 + 30 = 90. The count of 50 uses 25% of the old count, a 75% discount.
- "The outflow is perfectly smooth — `outflowRate` requests per second, no more, no less." An empty queue sends zero requests. The stated normal load of 30 req/s also cannot sustain an outflow of 50 req/s.
- "Zero race conditions: atomic Lua scripts eliminate all boundary violations" The same page shows that the sliding window counter can admit a request after the true count exceeds the limit, even with no race.

## rest_api_design/rest_api_design.md
**Clips**

- **post-redirect-leaves-a-get-to-reload** (A)
  - Heading: 4.3 HTTP Status Code Reference
  - Idea: A checkout POST creates an order, then a 303 sends the browser to a receipt it can reload without submitting the checkout again.
  - Rests on: "Redirect the client to a *different* resource, to be fetched with GET."
  - Steps: 1. Move a POST with a checkout form from the browser to the order endpoint. 2. Move a new order into the store. 3. Send a 303 with the receipt address back to the browser. 4. Send a GET down the receipt path and bring the receipt back. 5. Reload and run only the receipt path again while the order stays in place.
  - Numbers: The status table gives 303 and GET. One order and two receipt reads are clip counts.
  - Nearest: `idempotency-key-retry` shows a repeated POST reaching the server and reusing a response. This shows why refreshing the receipt sends a different request in the first place.

- **lookahead-row-returns-on-the-next-page** (A)
  - Heading: 6.6 Cursor-Based Pagination Implementation
  - Idea: One extra row tells the server that another page exists, then that row comes back at the front of the next page.
  - Rests on: "size + 1 fetches one extra row purely to detect whether a next page exists."
  - Steps: 1. Seek past row 100 and pull rows 101 through 121 into the server tray. 2. Send rows 101 through 120 to the browser and set row 121 aside. 3. Send a cursor taken from row 120 with the page. 4. Carry that cursor back on the next request. 5. Seek past row 120 and send row 121 at the front of the next page.
  - Numbers: The code gives cursor ID 100, page size 20, and a fetch of 21. Consecutive IDs are illustrative.
  - Nearest: `offset-counts-keyset-seeks` shows how the database reaches the page. This shows how the extra row signals another page without being skipped.

**Page faults**

- "This is also why offset pagination gets *slower as the table grows* even for a fixed page number, and why it silently skips or duplicates rows when items are inserted between requests — the offset counts positions in a result set that shifted underneath it, while a cursor names an actual row that does not move." By the page's own model, page 1,000 at size 20 still walks 19,980 entries and reads 20 results when more rows are added. The offset work grows with page depth.
- "The receiver must be able to prove the request came from you and is not a replay." The sample verifier accepts the same valid signed delivery again inside its 300-second window. It keeps no record of deliveries it already accepted.

## search_integration_patterns/search_integration_patterns.md
**Clips**

- **search-hit-meets-the-current-price** (A)
  - Heading: 6.10 The query API contract
  - Idea: The index picks and highlights the hit, then the database supplies the price that goes out with it.
  - Rests on: "**Hydration:** return ids and highlight fragments from the index, then hydrate price, stock and availability from the database or its cache."
  - Steps: 1. Move a price update into the database and leave its index update waiting. 2. Send a search to the index and bring back the hit with its highlight. 3. Send the hit's ID to the database. 4. Bring the fresh price back and join it to the highlight. 5. Send the joined result to the user while the old index card stays in place.
  - Numbers: Section 5.3 gives the price change from 90 to 80. Section 6.10 uses 2 seconds of index lag.
  - Nearest: `full-copy-or-only-the-number` shows two event payload choices. This shows two stores each supplying part of the same search result while one copy is stale.

**Page faults**

- "It makes ordering irrelevant, because the indexer always reads the newest committed state." The same section says a lagging replica can return an older row. Two primary reads can also finish their index writes in reverse order. Section 6.4 uses external versions to reject the older write.
- "For 40 million products this turns a full comparison into 4,096 numbers plus a handful of bucket scans." Each bucket has a count and a checksum. With all 4,096 buckets populated, that is 8,192 numbers per store.
- "Keep `products_v7` and its consumer running for a rollback window (7 days is a common choice)." Section 6.4 points the first consumer at the `products` alias. Step 7 moves that alias to `products_v8`. Unless the first consumer gets a separate write target, it follows the alias and leaves `products_v7` stale during the rollback window.

## service_mesh_and_service_discovery/ambient_mesh_and_workload_identity.md
**Clips**

- **same-pod-two-paths-through-the-mesh** (A)
  - Heading: 6.4 Adding L7 with a waypoint
  - Idea: Two calls reach the same pod, but only the call addressed to the Service goes through a Service-scoped waypoint.
  - Rests on: "`istio.io/waypoint-for: service` scopes it to Service-level traffic; `all` would also cover pod-to-pod traffic that bypasses a Service."
  - Steps: 1. Send two calls from the same source pod to its ztunnel. 2. Aim one at the Service and one at its pod IP. 3. Route the Service call through the waypoint and then to the destination. 4. Route the pod-IP call straight to the destination ztunnel. 5. Change the waypoint scope to `all` and send both calls through it.
  - Numbers: The waypoint YAML gives HBONE port 15008. Two calls and one destination pod are clip counts.
  - Nearest: `moved-policy-denies-everything` shows a policy failing with no waypoint. This shows how calls to the same pod take different paths even when a waypoint exists.

**Page faults**

- "Existing injected pods keep their sidecar until they are redeployed; a rollout restart is required to actually move them onto the ztunnel path, and until that restart happens the namespace is running both proxies for those pods, not neither." Section 6.3 says the label does not touch existing injected pods. The two proxy types can coexist in the namespace while those pods stay on their sidecar path.
- "Since every request for the namespace or service crosses the waypoint, a bad waypoint config change is an outage for all of it." The same section says a Service-scoped waypoint does not cover calls sent directly to pod IPs.
- The `EnvoyFilter` pitfall says a waypoint "is a real Envoy and does support `EnvoyFilter`". Section 6.4 also describes an agentgateway waypoint and says it does not read `EnvoyFilter`.

## service_mesh_and_service_discovery/service_mesh_and_service_discovery.md
**Clips**

- **ready-pod-loses-one-callers-traffic** (A)
  - Heading: Health Checks and Discovery
  - Idea: One caller stops sending to a pod after seeing errors, while another caller keeps using that same Ready pod.
  - Rests on: "A pod can be Ready and ejected by some callers at the same time."
  - Steps: 1. Send a passing readiness result from the pod to the kubelet. 2. Send the Ready endpoint to two callers' sidecars. 3. Send each caller's requests to the pod. 4. Return five gateway errors to the first caller and successful replies to the second. 5. Move the pod out of only the first caller's pool. 6. Send the next calls and show the second caller still reaching the same pod.
  - Numbers: The example sets the ejection threshold at five consecutive gateway errors. Two callers are illustrative.
  - Nearest: `ejection-stops-at-half-the-pool` shows a cap within one pool. This shows two callers keeping different pools while readiness stays green.

- **health-probe-takes-the-agent-path** (A)
  - Heading: Health Checks and Discovery
  - Idea: Strict mTLS blocks the kubelet's direct health check, but the rewritten probe reaches the app through the local agent.
  - Rests on: "The kubelet has no mesh certificate, so without the rewrite `STRICT` mTLS rejects its probes (see the §10 pitfall)."
  - Steps: 1. Send a kubelet probe toward the app port. 2. Stop it at the sidecar's mTLS gate. 3. Send the rewritten probe to the agent's health port. 4. Move a local check from the agent to the app. 5. Return the result through the agent to the kubelet.
  - Numbers: The page gives agent port 15020 and path `/app-health/<container>/livez`.
  - Nearest: `moved-policy-denies-everything` shows a mesh gate refusing app traffic after migration. This shows a health check going through the agent while the original gate still blocks the direct check.

**Page faults**

- "Missed heartbeats tolerated = 3." With renewals every 30 seconds and expiry after 90 seconds, the third missed renewal reaches the expiry threshold. Two complete missed intervals fit before it.

## serving_ai_workloads/serving_ai_workloads.md
**Clips**
- **decode-waits-for-the-prompt-state** (A)
  - Heading: 4.4 Prefill/decode disaggregation and its effect on routing
  - Idea: A prompt finishes on one GPU, but the client gets no tokens until its KV cache state reaches a second GPU.
  - Rests on: "A request now has two hops instead of one: it must land on a prefill worker, then the resulting KV cache state must be handed off (over the network, or via a shared cache) to a decode worker before the stream to the client can begin."
  - Steps: 1. Send a prompt from the gateway to the prefill GPU. 2. Pack the prompt state into blocks at that GPU. 3. Move the blocks across the network while the client waits. 4. Feed the blocks into the decode GPU and send tokens to the client. 5. Run the same path again and drop the blocks on the link. The prefill GPU finishes, but the client gets no tokens.
  - Numbers: Section 4.4 gives two worker hops and no transfer time.
  - Nearest: `queue-and-cache-aware-picker`. That clip routes a request to cached state already on a worker. Here the state itself crosses between workers before the first token can leave.

**Page faults**
- "Capped at 48" describes queue depth in §14. The semaphore caps all admitted requests, including those already streaming. With 12 permits held by streams, at most 36 of the 48 can be waiting.
- "About 4s, the target wait the bound was sized for (48 / 12 req/s), plus prefill" is the reported p50 TTFT in §14. For a separate queue with 48 waiting entries, `48 / 12 = 4` seconds estimates the wait at the back. It gives no median.
- "the browser's reconnect-with-`Last-Event-ID` semantics give resumability for free." Section 6.3 needs a server-side event store and replay. The browser sends the last ID it saw.
- "must exceed this" in §6.6 conflicts with the §6.3 emitter timeout. The stated worst case is 300 seconds, and `300_000L` is exactly 300 seconds.

## tail_latency_and_fan_out/tail_latency_and_fan_out.md
**Clips**
- **fresh-requests-pass-the-abandoned-ones** (A)
  - Heading: 6.6 Head-of-line blocking and queue discipline
  - Idea: Under overload, switching which end of the queue feeds the worker lets it answer clients who are still waiting.
  - Rests on: "Under LIFO the freshest arrival is served first, so the requests being served have waited milliseconds and their clients are still there."
  - Steps: 1. Send requests into two copies of the same queue. 2. Let arrivals outrun both workers until the queues grow. 3. Show clients leave when their timers expire, with their requests still in line. 4. Feed the first worker from the oldest end and let its replies reach empty client seats. 5. Feed the second worker from the newest end and let its replies reach clients who are still there. 6. Drop expired requests from the old end of the second queue.
  - Numbers: Section 6.6 gives 1,400 arrivals/s, 1,000 completions/s, and a 2-second timeout. The queue gains 400/s. At 5 seconds it has 2,000 waiting, so a request joining the back waits about 2 seconds before work starts.
  - Nearest: `longer-queue-only-later-answers`. Both workers keep the same pace here, but changing the end they serve changes which replies reach a client.

**Page faults**
- "For independent services the composite p99 is *no greater than* the sum" is false. Give each service a latency of 1 ms on 99% of calls and 101 ms on 1%, independently. Each p99 is 1 ms. The sum exceeds 2 ms on `1 - 0.99² = 1.99%` of calls, so its p99 is 102 ms.
- "correlation makes both tables worse, never better." If all 100 leaves are slow on the same 1% of requests, the chance of any slow leaf is 1%. The independent case gives 63.4%.
- "essentially every request; the p99 is the p50" mixes up the percentiles in the 500-leaf row. Only about 0.66% of parent requests have all leaves at or below the leaf's p99 threshold. That puts the threshold near the parent's p0.66.
- "a percentage-of-current-traffic rule authorises 100% hedging exactly when the fleet cannot take it." A 5% cap on current traffic allows 50 hedges for 1,000 arrivals, even if all 1,000 qualify.
- "up to 100ms per period, ~9 periods/min" and "`container_cpu_cfs_throttled_seconds_total` at 0.9 s/s" use incompatible rates for the same scope. Nine periods of at most 100 ms give at most 0.9 s/min. The counter rate shown is 54 s/min.

## tcp_ip_deep_dive/tcp_ip_deep_dive.md
**Clips**
- **sack-keeps-the-block-past-the-gap** (A)
  - Heading: 6.1 Sequence Numbers and Acknowledgments
  - Idea: The receiver reports a block it saved past a gap, so the sender can resend the missing block and release both in order.
  - Rests on: "Selective Acknowledgment (SACK) option allows the receiver to inform the sender of non-contiguous blocks received, enabling selective retransmission instead of retransmitting everything after a gap."
  - Steps: 1. Send three numbered blocks and lose the middle one. 2. Pass the first block to the app and park the third at the receiver. 3. Send back an ACK that points to the gap and a SACK that marks the parked block. 4. Resend the middle block. 5. Pass the middle and parked blocks to the app in order and send back the new cumulative ACK.
  - Numbers: Section 6.1 gives bytes 0 to 999, missing bytes 1000 to 1999, and saved bytes 2000 to 2999. The cumulative ACK moves from 1000 to 3000 when the gap closes.
  - Nearest: `one-lost-packet-stops-every-answer`. That clip shows which streams wait. This one shows the receiver telling the sender which bytes beyond the gap it already has.

**Page faults**
- "`500 conn/s  x 60 s  =  30,000 sockets     survivable`" exceeds the stated default pool of 28,232 ports by 1,768 for one destination.
- "One full window generates `cwnd/MSS` ACKs" assumes one ACK per segment. Section 6.3 describes delayed ACKs. With one ACK per two segments, the formula shown adds about half an MSS per round trip.

## udp_and_quic/udp_and_quic.md
**Clips**
- **early-request-returns-after-the-handshake** (A)
  - Heading: 6.2 0-RTT Security Considerations
  - Idea: A server can turn back early data while the handshake continues, then accept the retried request once the handshake is done.
  - Rests on: "RFC 8470 gives the tools: a proxy marks forwarded early data with `Early-Data: 1`, and a server answers `425 Too Early` to make the client retry after the handshake."
  - Steps: 1. Send a request with the first handshake flight. 2. Pass the request through the proxy and attach its early-data mark. 3. Send a refusal back from the server while handshake messages keep moving. 4. Park the request at the client until the handshake ends. 5. Send the request again and pass it through to the handler.
  - Numbers: Section 5 gives 0 setup round trips for accepted early data. Section 6.2 gives `Early-Data: 1` and status `425`. It gives no time for the retry.
  - Nearest: `trips-before-the-first-byte`. That clip counts setup trips. Here an application request travels early, turns back, and waits for the handshake before it can go through.

- **space-the-batches-before-the-wire** (A)
  - Heading: 6.5 QUIC CPU Cost and Kernel Offloads (UDP GSO, GRO, Pacing)
  - Idea: A send queue holds small GSO batches until their send times, so the wire gets short bursts with gaps between them.
  - Rests on: "Production stacks reconcile the two by capping the batch size and giving each batch a send time: `SO_TXTIME` (Linux 4.19) with the `fq` qdisc, which honours earliest departure times from Linux 4.20, holds each GSO batch until its timestamp, or `SO_MAX_PACING_RATE` lets `fq` pace the socket as a whole."
  - Steps: 1. Push one large batch through the stack. 2. Split it at the bottom and send all its packets back to back. 3. Send the same packets as several smaller batches into the timed queue. 4. Release each batch when its timer reaches its send time. 5. Show the packets still leave back to back within each batch, with gaps between batches.
  - Numbers: Section 6.5 gives 40 datagrams of 1,200 bytes, or 48,000 bytes. Four batches of 10 are an example split. The page gives no send intervals.
  - Nearest: `one-big-buffer-cut-at-the-bottom`. That clip shows where one buffer splits. This one shows where several buffers wait and how their release times change the bursts on the wire.

**Page faults**
- "a single lost QUIC packet only stalls the stream it belongs to." Section 6.1 puts stream IDs on frames inside packets. One packet can carry frames from several streams, so its loss can make several streams wait.
- "`attacker sends 50 B  ->  server may return at most 150 B`" uses the right multiplier on a datagram the server drops. Section 6.4 later gives the valid minimum Initial size of 1,200 bytes and the corresponding limit of 3,600 bytes before validation.

## webhooks_and_event_delivery/webhooks_and_event_delivery.md
none

**Page faults**
- "return 2xx the moment the event is durably queued" conflicts with the §6.6 handler. It writes the seen ID before enqueueing. If enqueue fails and the seen ID stays, the next delivery skips enqueue and returns `200` with no job in the queue.
- "Checking `existsDelivered` before re-enqueueing is the fix for the double-charge war story in §10" misses concurrent clicks. Both calls can see no delivered attempt before either delivery finishes, so both can enqueue.
- "`Disabled` is the terminal state the retry ladder in §5.4 hands off to" conflicts with the timers in §6.3 and §6.4. A 72-hour final retry with minus 10% jitter can fail at 64.8 hours. The ladder then ends, but the disable check still needs at least 72 hours.
- "the receiver must be able to prove a request came from you and was not forged or replayed" overstates the timestamp check. The §6.1 verifier accepts the same valid signature again within 300 seconds. The separate ID check in §6.6 handles duplicates.

## websockets_and_sse/websockets_and_sse.md
**Clips**

- **one-connection-pins-ten-sockets** (A)
  - Heading: 4.3 WebSocket over HTTP/2 and HTTP/3 (RFC 8441, RFC 9220)
  - Idea: An L4 balancer sends all WebSockets on one HTTP/2 connection to one backend, while an L7 proxy can send each stream to a different backend.
  - Rests on: "With extended CONNECT many sockets ride one connection, so an L4 balancer pins all of them to one backend; only an L7 proxy that terminates HTTP/2 can spread them stream by stream."
  - Steps: 1. Send separate HTTP/1.1 connections from the browser to the L4 balancer. 2. Spread them across the backends. 3. Send the same sockets as streams inside one HTTP/2 connection. 4. Send the whole connection to one backend. 5. Replay it through an L7 proxy that opens the bundle and sends the streams to different backends.
  - Numbers: Ten sockets from the multiplexing example. Three backends for the illustration.
  - Nearest: `new-pods-get-no-calls`. That clip leaves new pods idle because clients reuse old connections. Here one new connection carries many sockets, and opening it at the proxy lets them split.

- **browser-drains-into-a-hidden-queue** (A)
  - Heading: 6.6 Receive Backpressure and WebSocketStream
  - Idea: A slow page fills the browser's event queue with `WebSocket`, while read-driven delivery pushes the wait back to the server with `WebSocketStream`.
  - Rests on: "TCP flow control does not help: the browser drains the socket into its event queue as fast as packets arrive."
  - Steps: 1. Send messages down two sockets at the same pace. 2. Let both pages take messages slowly. 3. Move every arrival on the first socket into the browser event queue. 4. Hold unread data on the second path in the TCP receive buffer until it fills. 5. Stack more data in the server's send buffer. 6. Let a page read free space so the second sender can move again.
  - Numbers: Two paths for comparison. The page gives no message rates or buffer sizes.
  - Nearest: `credit-runs-out-back-to-the-sender`. That clip passes a stall upstream. Here one browser path hides the stall by moving unread work into another queue.

**Page faults**

- “The whole header is two bytes” conflicts with the frame table. The base header is two bytes. The table gives total headers of 2 to 10 bytes from the server and 6 to 14 bytes from the client.
- “clients never receive events until the stream ends” conflicts with the same sentence's “until it fills or the response completes”. A full buffer can release events before the stream ends.
- “Starts as HTTP/1.1, upgrades to WS protocol.” Section 4.3 also shows WebSockets starting with extended `CONNECT` over HTTP/2 or HTTP/3.

## workload_characterization_and_load_modelling/workload_characterization_and_load_modelling.md
**Clips**

- **scheduled-starts-fall-before-the-server** (A)
  - Heading: 6.4 Encoding the distribution in the generator
  - Idea: Rebuilding the key table ties up the load generator's workers, so scheduled starts are dropped before they can reach the server.
  - Rests on: "The generator had achieved 6,850 RPS, not 12,000" 
  - Steps: 1. Send start markers from a steady clock to the generator. 2. Give each available worker a start and show it building a key table before sending a request. 3. Keep the clock sending starts while all workers are busy. 4. Drop those starts at the generator. 5. Show the server returning quick replies to the requests that reach it. 6. Replay the same clock with a shared table and let more starts reach the server.
  - Numbers: Pitfall 6 gives 12,000 RPS scheduled, 6,850 achieved, 4.3M dropped iterations, and 95 ms p99. The achieved rate is about 57% of target.
  - Nearest: `tester-waits-with-the-server`. That tester waits for a reply before it schedules more work. Here the clock keeps scheduling starts, and the generator drops them before sending a request.

**Page faults**

- “The 19 endpoints below the top 6 are 18.6% of requests combined.” The five displayed endpoints already total 81.4% (38.1 + 17.2 + 12.6 + 9.4 + 4.1). The table assigns 18.6% to the other 19.
- “Uniform tenants over 1,000 make per-tenant selectivity 0.1%, so the planner picks a plan production never uses.” Section 6.6 shows the same backward index scan and filter in staging and production. The production scan rejects 2,284,119 rows and reads 97,644 buffers from disk.
- “During an incident where the error rate rose to 9%, error handling consumed 41% of database time and turned a partial failure into a full one.” At the stated cost of six times a success, errors take `(9 × 6) / (91 + 9 × 6)`, or 37.2% of database time. A 41% share would require about 7 times the cost of a success.
