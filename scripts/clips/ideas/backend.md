# backend: clips, stills and page faults

Source: `src/main/java/com/rutik/systemdesign/backend/`. Paths below are relative to it.
Strength: A = the page is hard to understand without the clip, B = the clip helps.
"Rests on" is copied from the page. "Same idea" names a page that can show the same clip. A clip with an owner in another section is only named here, with a marker for this page.

## api_contracts_and_schema_governance/api_contracts_and_schema_governance.md

Clips

- **readers-first-or-writers-first** (A)
  - Heading: 5, Producer/consumer compatibility direction
  - Idea: the compatibility mode decides which side you deploy first, because one side must read messages in a shape that it was not built for.
  - Rests on: "BACKWARD compatibility is the one that lets you deploy new *consumers* first"
  - Steps: 1 writer v1, queue with v1 messages, reader v1. 2 mode BACKWARD: the new schema drops a field. 3 wrong order: the writer goes first, a v2 message has no such field, the old reader fails. 4 start again: the reader goes to v2 first. 5 it still reads the v1 messages in the queue. 6 now the writer goes to v2, all messages are read. 7 FORWARD is the mirror: writer first.
  - Numbers: v1 and v2 only. The change comes from 4.3 "Safe changes: remove a field".
  - Diagram: adds to the BACKWARD and FORWARD flowchart. Keep it.
  - Same idea: `kafka_deep_dive`, `event_driven_fundamentals`, `hld/microservices` rename-a-field-in-three-steps (field in an API, not in a queue).
- **each-step-safe-the-sum-is-not** (B)
  - Heading: 4.3, TRANSITIVE variants
  - Idea: each new version agrees with the one before it, and version 4 still breaks a reader of version 1.
  - Rests on: "three small pairwise-compatible changes in a row can still leave version 4 incompatible with version 1"
  - Steps: 1 four versions in a row, a slow reader stays on 1. 2 the check compares 2 with 1: ok. 3 3 with 2: ok. 4 4 with 3: ok. 5 a message of version 4 reaches the reader on 1: it fails. 6 start again: the transitive check compares 4 with 3, 2 and 1. 7 the pair 4 and 1 fails, so 4 is refused.
  - Numbers: versions 1 to 4 from the page. The writer needs a concrete example, such as a field that gets a default in 2 and goes away in 4.
  - Diagram: none on the page, new.

Stills

- 6.5: a time line with three marks: 1 December 2025 `Deprecation: @1764547200`, six months to move, 1 June 2026 `Sunset`, then 410 Gone. The state diagram has no dates.

Page faults

- 5, "The gate as a PR check": the diagram publishes the contract from the open PR, before the merge. Section 10 and 14 say that the publish step runs "on every merge to main". A PR that is never merged would then be in the registry. Fix: move "Publish new version" to a run after the merge.
- 14, "How it was found": the partner "began silently dropping the two newly-optional-but-documented-as-required fields". A client that sends fields which became optional does not fail, and section 10 says the lost data was the six added response fields. Fix: name the six added fields.

## api_gateway_patterns/api_gateway_patterns.md

Clips

- **four-calls-or-one-page-call** (A)
  - Heading: 8, Tradeoffs, "Walk one example" (page built two ways), and 6, API Composition Example
  - Idea: a gateway asks four services at once inside the data centre, so a phone pays one slow trip and the wait of the slowest service only.
  - Rests on: "Ask all four services at the same time, then wait for whichever one is slowest"
  - Steps: 1 a phone needs four parts of a product page. 2 it asks catalog, waits 60 + 40. 3 then pricing, inventory and reviews, each with its own 60. 4 sum 410 ms. 5 start again: one call to the gateway, 60 + 20. 6 the gateway asks all four at once. 7 three answers wait for reviews at 90. 8 one page after 170 ms.
  - Numbers: 60 ms trip, 20 ms hop, 40, 25, 15, 90 ms, 410 and 170 (worked example).
  - Diagram: adds to the API Composition flowchart, which has no time.
  - Same idea: `graphql/graphql.md`, `modular_monolith_and_service_boundaries`. Close to `hld/api_design` rest-round-trips-add-up, where each call needs the answer of the one before it.
- **caller-gives-up-before-the-last-try** (B)
  - Heading: 6, Spring Cloud Gateway Configuration, retry ladder
  - Idea: the gateway still tries again when the client has stopped to wait, so the last good answer reaches nobody.
  - Rests on: "a client timeout set below it will fire *while the gateway is still retrying*"
  - Steps: 1 a client waits 1000 ms at most. 2 try 1 takes 200 ms, 503. 3 wait 50, try 2, 503. 4 wait 100, try 3, 503. 5 wait 200, try 4 starts at 950. 6 at 1000 the client gives up. 7 try 4 succeeds at 1150, nobody reads it. 8 fix: fewer tries, so that the total is below the wait of the client.
  - Numbers: 200, 50, 100, 200, 1150 from the ladder. The 1000 ms client wait is an example, 950 = 3 x 200 + 350.
  - Diagram: none, new. A bar that fills with time.
  - Same idea: `fault_tolerance_patterns`, `latency_budgets_and_slo_math`, `hld/resilience_patterns` time-budget-shrinks.
- **forged-user-id-is-removed** (B)
  - Heading: 6, JWT Authentication Global Filter
  - Idea: services trust the user header, so the gateway must drop the one from outside before it writes its own.
  - Rests on: "Strip client-supplied identity headers first, or a caller can forge X-User-Id"
  - Steps: 1 user 7 sends a token and the header X-User-Id: 1. 2 a gateway that only passes headers on: the service believes user 1. 3 start again: the gateway drops the header. 4 it checks the token, which says 7. 5 it writes X-User-Id: 7. 6 the service serves user 7.
  - Numbers: 7 and 1 are example values.
  - Diagram: adds to "Spring Cloud Gateway Internals", which has only the order of the filters.
- Reuse **tokens-fill-the-bucket** (`hld/rate_limiting`) at 6, `replenishRate` and `burstCapacity`.

Stills: none. The cost tiers and the hop tax are clear in the text blocks.

Page faults

- 14, "Architecture after migration": the box "35 Downstream Services" holds UserSvc, OrderSvc, PaySvc, CatalogSvc and "...32 more". That is 36. Fix: "...31 more".
- 14, Phase 1: "Mirror 10% of traffic to the gateway while Nginx handles the rest." A mirror is a copy, and then Nginx still handles all traffic. Fix: "Nginx still serves every request", or say "route 10%".

## api_gateway_patterns/gateway_api_and_modern_proxies.md

Clips

- **accepted-but-not-connected** (B)
  - Heading: 6.2 ReferenceGrant, and 10, first pitfall
  - Idea: the cluster accepts a route to a service of another team, but the gateway does not connect it before that team says yes.
  - Rests on: "The grant lives in the *target* namespace (`payments`), not the source"
  - Steps: 1 team shop has a route, team payments has the service pay-api. 2 shop applies the route, the cluster says accepted. 3 a client calls, the gateway has no link, answer 500. 4 the status of the route says RefNotPermitted. 5 team payments adds a grant for routes from shop. 6 the gateway checks again and draws the link. 7 the next call reaches pay-api.
  - Numbers: 500 (section 10).
  - Diagram: adds to "Gateway API resource graph". Keep it.
- **copy-goes-to-the-new-version** (B)
  - Heading: 12, "What is the request-mirroring filter for"
  - Idea: a mirror gives the new version real requests, and its errors never reach a user, while a split of 5% does reach some.
  - Rests on: "the mirror's response is discarded"
  - Steps: 1 users, v1 answers all. 2 split 95 to 5: v2 has a bug, 5 of 100 users see it. 3 start again with a mirror: each request goes to v1 and a copy to v2. 4 v1 answers the user. 5 v2 fails, its answer is dropped, you see it in the logs. 6 v2 repaired, now start the split.
  - Numbers: 95 and 5 (6.1).
  - Diagram: adds to "Canary via weighted backendRefs".
  - Same idea: `devops/deployment_strategies` canary, `service_mesh_and_service_discovery`, `case_studies/design_microservices_migration`. One clip.
- Reuse **queue-and-cache-aware-picker** (`serving_ai_workloads`) at 5, "Inference-gateway routing decision".

Stills: none.

Page faults

- 14 Case Study: "the original Ingress had pointed at a `payment-api` Service living in a separate `payments` namespace, a pattern the old NGINX Ingress controller allowed with no special configuration at all". An Ingress has no namespace field for its backend, and the Kubernetes API says "The service must exist in the same namespace as the Ingress object" (kubernetes/api `networking/v1/types.go`, checked). Fix: the old setup used an `ExternalName` Service in the `checkout` namespace, and the team wrote the new route with a direct reference. Correct also the audit step at the end, 6.2 ("any controller-wide configuration could point anywhere") and the row "Cross-namespace backend reference" in section 8.
- 14: the client gets `503`. Section 10 and 12 say `500`, and the Gateway API spec says that a refused reference MUST give 500 (`httproute_types.go`, checked). Fix: 500.
- 4, last paragraph: "§6.9 below only covers". This page has no 6.9. The text is in 6.5.

## async_and_concurrency_patterns/async_and_concurrency_patterns.md

Clips

- **one-core-serves-eleven-waiters** (A)
  - Heading: 6.4, Thread Pool Configuration, "What this actually says"
  - Idea: a task computes for 5 ms and waits for 50, so one core can serve 11 of them in turn before the first one needs it again.
  - Rests on: "a waiting thread costs a slot but no CPU"
  - Steps: 1 one core, one thread: 5 ms of work, then 50 ms of wait, the core is idle. 2 a second thread uses the first 5 ms of that gap. 3 more threads fill the gap. 4 at thread 11 the row is full. 5 at 55 ms the first answer is back and thread 1 runs again. 6 a 12th thread finds no free core and waits. 7 8 cores x 11 = 88 threads. 8 with no wait at all one thread fills a core.
  - Numbers: 5, 50, 55, 11, 88 (worked example).
  - Diagram: none, new. Rows of bars on a time axis.
  - Same idea: `java/` thread pools, `os_and_io_performance`, `connection_pooling_deep_dive`.
- **waiting-thread-leaves-its-carrier** (A)
  - Heading: 5, Virtual Threads vs Platform Threads, and 6.2, Virtual Threads and Pinning
  - Idea: a virtual thread gets off the real thread when it waits, so the real thread runs the next one, and a native call keeps it on.
  - Rests on: "A virtual thread cannot unmount while a native frame sits on its stack"
  - Steps: 1 one carrier (a real thread), three virtual threads in line. 2 VT 1 runs and asks the database. 3 it leaves the carrier and waits aside. 4 VT 2 runs in the free place. 5 the answer comes, VT 1 gets on again. 6 VT 3 makes a native call: it cannot leave, the carrier stands still. 7 fix: a separate real thread does the native call, VT 3 leaves and waits.
  - Numbers: ~100 ns against ~1-10 us, few KB against ~1 MB as text.
  - Diagram: joins the two flowcharts of 5 and 6.2. Keep both.
  - Same idea: `java/` virtual threads, `spring/`, `go/` goroutine scheduler (same picture, other names). Java is the better owner if its list has this clip.
- **longer-queue-only-later-answers** (A)
  - Heading: 6.4, "The idea behind it" (88 threads, queue of 1000)
  - Idea: a pool does the same work per second with any queue, so a long queue only makes each answer late.
  - Rests on: "the bounded queue does not add capacity, it only decides how long doomed requests wait"
  - Steps: 1 88 threads finish 1600 requests a second. 2 1800 arrive, 200 too many each second. 3 the queue of 1000 fills. 4 a new request waits 0.625 s, then runs: 0.680 s. 5 the caller gave up, the work is wasted. 6 start again with 50 places. 7 a request waits 0.031 s, the others get "no" at once. 8 both do 1600 a second.
  - Numbers: 88, 1600, 1800, 1000, 0.625, 0.680, 50, 0.031 (worked example).
  - Diagram: none, new.
  - Same idea: `queueing_theory_for_capacity`, `fault_tolerance_patterns`, `hld/resilience_patterns` newest-first-when-full and outage-stays-after-the-cause.
- **reader-asks-for-three-more** (B)
  - Heading: 6.3 Reactive Backpressure
  - Idea: the reader says how many items it can take, and the sender never sends more.
  - Rests on: "Publisher never sends more than requested"
  - Steps: 1 fast sender, slow reader. 2 no limit: the buffer grows until memory ends. 3 start again: the reader asks for 3. 4 three items come, the sender stops. 5 the reader finishes two, asks for 2 more early. 6 two come, the buffer never holds more than 3.
  - Numbers: 3 and 2 are example values for N.
  - Diagram: adds to the sequence diagram.
  - Same idea: `hld/resilience_patterns` full-queue-slows-the-sender (a full queue, here a count). gRPC and HTTP/2 flow control on `http_protocols`.
- Reuse **slow-service-takes-all-threads** (`hld/resilience_patterns`) at 5, Bulkhead. Reuse **four-calls-or-one-page-call** (`api_gateway_patterns`) at 14.
- An idle worker that takes the oldest task of another worker (12, work stealing) belongs to `java/` or `rust/`. One marker here if they make it.

Stills: none.

Page faults: none. The pool, queue and memory sums are right. Small leftover in 4.2: "The first four map directly", but the table has only four rows.

## auth_and_authorization_systems/auth_and_authorization_systems.md

Clips

- **right-comes-through-the-folder** (A)
  - Heading: 6, ReBAC with OpenFGA
  - Idea: nobody gave Anne a right on the document. The check walks from the document to its folder and finds her there.
  - Rests on: "One graph traversal that stops at the first satisfying path"
  - Steps: 1 question: may anne view document roadmap. 2 the check looks at the document: no direct viewer. 3 owner: none. 4 it follows the link parent to folder product. 5 the viewers of the folder: anne. 6 path found, the check stops, yes. 7 remove anne from the folder: the same walk ends without a path, no.
  - Numbers: none. The two tuples come from the page.
  - Diagram: none on the page for the walk, new.
  - Same idea: `authorization_frontier.md`, `spring/spring_security_architecture` authorization at scale.
- **removed-user-read-from-an-old-copy** (A)
  - Heading: 4, Authorization Models, the new-enemy problem
  - Idea: a check that reads a late copy still says yes to a user who was just removed, and a token that names the write makes the check wait for it.
  - Rests on: "letting a just-removed user through for a short window"
  - Steps: 1 the rights on a main copy and a late copy: bob is viewer. 2 the owner removes bob on the main copy. 3 bob asks, the check reads the late copy: yes. 4 start again: the write returns a token. 5 the check carries the token. 6 the late copy is older than the token, so it waits for the change. 7 now the answer is no.
  - Numbers: none.
  - Diagram: none, new.
  - Same idea: `hld/scaling_reads_and_writes` own-write-missing-on-replica (same late copy, here it is a security fault).
- **token-says-do-not-check** (B)
  - Heading: 6, alg:none Attack
  - Idea: a server that reads the check rule from the token lets the attacker choose the rule.
  - Rests on: "parser sees alg=none, skips signature verification"
  - Steps: 1 a token in three parts: RS256, role user, signature. 2 the attacker writes role admin: the signature no longer fits, refused. 3 he also writes alg none and removes the signature. 4 a server that obeys the header skips the check: admin. 5 start again: the server has its own rule, RS256 only. 6 the token says none, so 401.
  - Numbers: none.
  - Diagram: adds to "JWT Structure and Validation".
- **revoked-list-empties-itself** (B)
  - Heading: 6, Token Revocation with Blocklist
  - Idea: a revoked token stays on the list only until its own end time, so the list keeps one size.
  - Rests on: "A revoked token only needs to be remembered until the moment it would have expired on its own"
  - Steps: 1 a user logs out, the token has 9 minutes left. 2 its ID goes on the list for 9 minutes. 3 a request with this token: on the list, refused. 4 more logouts arrive, the first entries end and leave. 5 5,000 an hour and 15 minutes give 1,250 entries. 6 with one fixed long time the list only grows.
  - Numbers: 5,000 per hour, 15 min, 1,250 (page). 9 minutes is an example.
  - Diagram: none, new.
- Reuse from `hld/security_and_auth`: **stolen-code-is-useless** at 5 (PKCE flow), **refresh-token-used-twice** at 5 (Refresh Token Rotation), **fake-site-gets-no-signature** at 5 (WebAuthn), **blocked-user-still-gets-in** at 4 (Opaque Tokens vs JWT).

Stills

- 6, after "Refresh load at 1,000,000 active users": one chart with two lines over the token life of 5, 15, 30 and 60 minutes. The theft window rises 5, 15, 30, 60 minutes, the refresh calls per 8 h session fall 96, 32, 16, 8.

Page faults

- 6, Refresh Token Rotation, code: the comment says "Atomically delete old token and issue new one", but the code reads the key first and deletes it later. Two requests with the same token at the same time both read "valid", and both get new tokens. Fix: use the result of the delete as the check (`if (!Boolean.TRUE.equals(redis.delete(redisKey)))` then revoke), or `getAndDelete`.
- 4 and 12, new-enemy problem: "OpenFGA and SpiceDB both expose the same idea", a token that pins a read. OpenFGA has no such token. It has the modes `MINIMIZE_LATENCY` and `HIGHER_CONSISTENCY`, and its docs list zookies under "Future work" (openfga.dev, `interacting/consistency`, checked). Fix: name the mode for OpenFGA and the ZedToken for SpiceDB. Section 8 has it in "solved with a zookie/ZedToken".
- 4, below the first PKCE diagram: "Six steps ... step 6's hash check". The diagram has 11 messages and no numbers. Fix: "the hash check in the last step".
- 14: the text names `@TenantFilter`, but the code has no such annotation. It passes `tenantId` in the query.

## auth_and_authorization_systems/authorization_frontier.md

Clips

- **show-the-age-hide-the-address** (A)
  - Heading: 4.5 SD-JWT, and 5, SD-JWT Disclosure Structure
  - Idea: the issuer signs only fingerprints, so the holder can open one line and leave the other lines closed, and the signature still fits.
  - Rests on: "anything not disclosed is simply absent, not merely hidden"
  - Steps: 1 the issuer has two facts, age and address, each with a random salt. 2 each fact becomes a fingerprint. 3 the issuer signs the two fingerprints. 4 the holder keeps the signed page and the two open facts. 5 at the bar the holder sends the page and only the age. 6 the bar computes the fingerprint of the age again. 7 it is on the signed page, so the age is true. 8 the other fingerprint tells nothing about the address.
  - Numbers: 2 facts (diagram).
  - Diagram: adds to the SD-JWT flowchart. Keep it.
- **each-hop-asks-for-a-smaller-token** (A)
  - Heading: 5, Token Exchange Delegation Chain
  - Idea: each service trades the token for a smaller one, and the new token names the user and every service on the way.
  - Rests on: "Every hop narrows scope and adds itself to the `act` chain"
  - Steps: 1 alice calls the gateway, her token can do everything. 2 wrong way: the gateway passes it on, each service can act as alice. 3 start again: the gateway trades it: sub alice, actor gateway, orders:read. 4 it calls orders. 5 orders trades again: sub alice, actors order-service and gateway, inventory:read. 6 it calls inventory. 7 a stolen last token can only read the stock, and the log names the whole way.
  - Numbers: none.
  - Diagram: adds to the flowchart, the clip shows the order.
- **leaked-token-dies-outside** (B)
  - Heading: 4.9 Transaction Tokens, and 10, Pitfall 4
  - Idea: the public token stops at the gateway, and the inner token has no value outside, so a copy from a log is useless.
  - Rests on: "the external access token never travels past the gateway"
  - Steps: 1 a user token, valid 60 minutes, goes through gateway to 9 services. 2 one service writes it in a log. 3 a thief copies it and calls the public API: it works. 4 start again: the gateway trades it at the token service for an inner token, valid for 5 minutes. 5 this one goes through all services. 6 it lands in the log. 7 the thief calls the public API: refused, wrong audience.
  - Numbers: 60 min and 9 services (Pitfall 4), 300 s (6).
  - Diagram: adds to the ASCII picture of 4.9. Keep it.
- **sign-in-on-the-other-device** (B)
  - Heading: 4.4 CIBA
  - Idea: the terminal starts the login, the phone of the user finishes it, and the terminal only asks "done yet?".
  - Rests on: "authenticating a user on a device other than the one making the request"
  - Steps: 1 an agent in a call centre needs to know the caller. 2 the terminal asks the login server with the number of the user. 3 it gets a ticket. 4 the server sends a request to the phone. 5 the terminal asks: pending. 6 the user says yes on the phone. 7 the terminal asks again and gets the token.
  - Numbers: none.
  - Diagram: none on the page, new. The device flow in the parent page is close (there the user types a code).

Stills

- 4.1: a small table or two-lane picture. Plain redirect: the address line holds 6 or more parameters that pass the browser. PAR: the address line holds `client_id` and `request_uri` only. (The sequence diagram hides this point.)

Page faults

- 4.1: "RFC 9126 recommends 60 seconds". It does not. The text says "typically be relatively short (e.g., between 5 and 600 seconds)" (RFC 9126 section 2.2, checked). Fix: quote this range. The FAPI 2.0 profile asks for less than 600 seconds.
- 12: two answers disagree. "How does SD-JWT let a holder disclose only some claims" ends with "the verifier has no way to even know it exists". "An SD-JWT holder discloses two of eight claims" says that the verifier can count the closed claims, because each one has a digest in `_sd`. The second one is right. Fix the first one: it cannot learn the name or the value.
- 14: "the FAPI 2.0 test suite specifically probes for a token's `authorization_details` being present but unenforced". The FAPI 2.0 Security Profile names RAR only in a note and does not require it (checked in the final text), so a certification does not test this. Fix: the own acceptance test of the team found it. Correct also the last sentence, "confirmed both the mandatory-PAR enforcement and the `authorization_details` amount/creditor matching".

## backend_security_owasp/backend_security_owasp.md

Clips

- **foreign-page-uses-your-cookie** (A)
  - Heading: 6, CSRF Protection with SameSite Cookies
  - Idea: the browser adds the login cookie to a request that another site made, and only a token that the other site cannot read stops it.
  - Rests on: "Since the browser automatically includes cookies, the server cannot distinguish the legitimate user from the attacker's forged request."
  - Steps: 1 a user logs in to the bank, the browser keeps a cookie. 2 he opens evil.com in another tab. 3 that page sends a transfer to the bank. 4 the browser adds the cookie by itself, the bank pays. 5 start again: the bank puts a random token in its own form. 6 its own page sends cookie and token: ok. 7 evil.com sends only the cookie: refused. 8 SameSite is a second wall: the browser keeps the cookie back.
  - Numbers: none.
  - Diagram: none on the page, new.
  - Same idea: `spring/spring_security_architecture`, `frontend_platform/` security. One clip.
- **name-moves-after-the-check** (A)
  - Heading: 6, SSRF Prevention, and 10, Pitfall 5
  - Idea: the server asks for the address of a name twice, and the attacker changes the answer between the check and the call.
  - Rests on: "DNS rebinding works by having a name resolve to a public IP during the allowlist check and to an internal IP when the socket is actually opened"
  - Steps: 1 the attacker gives a URL with his own name. 2 the server looks it up: a public address, check passed. 3 the attacker changes the name to 169.254.169.254. 4 the server looks it up again to connect: the internal address. 5 it fetches the keys of the machine and hands them over. 6 start again: look up once, check, keep the address. 7 the server connects to that address, the change does not matter.
  - Numbers: 169.254.169.254, record life 0 s (Pitfall 5).
  - Diagram: adds to the two SSRF diagrams, which do not show the second lookup.
- **question-is-fixed-before-the-value** (B)
  - Heading: 5, SQL Injection
  - Idea: in a joined text the input becomes part of the command, and with a placeholder the command is complete before the input comes.
  - Rests on: "the query structure itself never changes in the fixed path"
  - Steps: 1 a query text with a gap, the input ' OR '1'='1. 2 the text slides into the gap. 3 the database reads the whole: an OR that is always true. 4 all rows leave. 5 start again with a ?: the database reads the command first. 6 the input comes later and stays one value in a box. 7 no user has that mail: 0 rows.
  - Numbers: 0 rows (diagram).
  - Diagram: could replace the flowchart "Broken vs Fixed" if all labels are kept.
- Reuse **token-says-do-not-check** (`auth_and_authorization_systems`) at 10, Pitfall 4.

Stills

- 6, "Two limits worth stating precisely": a small grid with three pairs. evil.com to app.example.com: other site, Strict keeps the cookie back. evil.example.com to app.example.com: same site, the cookie goes. app.example.com to api.example.com: other origin, same site, the cookie goes.

Page faults

- 10, Pitfall 6, and 12, "How do you prevent log injection attacks", with its Short line: they name `log.info("User logged in: {}", username)` as the fix. The placeholder puts the text in as it is, with its line breaks, so the false line still appears (OWASP Logging Cheat Sheet asks to clean CR and LF). Fix: replace `\r` and `\n`, or write JSON logs. The placeholder form is only a style point.
- 10, Pitfall 5: "validated the hostname against an allowlist", and then the domain of the attacker "passed the allowlist check". His domain is not on a list of allowed hosts. Fix: the application checked that the resolved address was public.
- 6, Rules for secrets: "Use environment variables or file mounts". The Short line in section 12 says "never baked into images or env vars". Choose one: file mounts first.
- 10, Pitfall 4: "it only checked the algorithm after validating the signature was present". The attacker removed the signature, and the diagram below shows that the parser reads `alg` first and skips the check. Fix the sentence to match the diagram.

## backend_testing_strategies/backend_testing_strategies.md

Clips

- **planted-bug-survives-a-weak-test** (A)
  - Heading: 6, Mutation Testing with PIT
  - Idea: the tool puts a small bug into the code, and a test that only asks for "not null" does not see it.
  - Rests on: "A test that only checks return value = non-null will not catch these mutations"
  - Steps: 1 a rule: 10 or more items get a discount, one test: result is not null. 2 the test is green, all lines are covered. 3 the tool changes >= to >. 4 the test runs again: still green, the bug lives. 5 start again with a test at the border: 10 items must get the discount. 6 same bug: the test is red, the bug is dead. 7 the score is dead bugs of all bugs.
  - Numbers: 95% covered and 38% score (section 14) as the last text. The border 10 is an example.
  - Diagram: none, new.
- **random-input-shrinks-to-one** (B)
  - Heading: 6, Property-Based Testing with jqwik
  - Idea: the tool finds a bad input by chance and then makes it smaller until only the cause is left.
  - Rests on: "automatically shrink failing examples to the minimal case"
  - Steps: 1 the rule: a discounted price is never above the price. 2 many random inputs fly in, all green. 3 one fails, a long ugly number. 4 the tool halves it: still fails. 5 smaller again: still fails. 6 one more: passes, so go back. 7 the report shows the smallest failing input.
  - Numbers: example values. The writer must pick a small faulty function and run it.
  - Diagram: none, new.
  - Same idea: `python/testing_with_pytest` (Hypothesis), `rust/` testing. One clip.

Stills

- 5, after the 1,000-test example: two stacked bars on one time axis. Pyramid 3.5 + 600 + 3,000 s = 60 min. Inverted 0.5 + 600 + 21,000 s = 6 h.

Page faults

- 5, "Walk one example": it says that the prices come from the table in section 8, "integration 5-30s, E2E minutes", and then uses 3 s and 30 s. Fix: say that 3 s and 30 s are lower example values, or use 5 s and 60 s and compute again (4,000 + 6,000 s).
- 5: 200 integration tests at 3 s take 600 s, which is 10 minutes. Section 3 and the last paragraph of this example set a budget of "under 5 minutes" for them. Fix: add that they must run in parallel, or lower the count.
- 7: Google "large (any I/O, any time)". The answer in section 12 says that a large test stops at 900 seconds. Fix section 7.
- 14, item 5: "added mutation testing to the CI nightly pipeline; set a gate: merge blocked". A nightly run cannot block a merge. Fix: the gate blocks the next release, or it runs on the changed classes in each pull request.

## batch_processing_and_scheduling/batch_processing_and_scheduling.md

Clips

- **window-that-follows-the-clock** (A)
  - Heading: 5.2 The three clocks, and 10.1 The window computed from now()
  - Idea: a job that asks for "the last 24 hours" reads another day each time it starts, and a job with a named day reads the same data on every run.
  - Rests on: "A job keyed on its interval reads [11-24 00:00, 11-25 00:00) every time."
  - Steps: 1 a time line with two days of events. 2 the run at 02:07 takes the 24 hours before it. 3 the retry at 03:15 takes a window that lies 68 minutes later. 4 both add their rows: the overlap counts twice. 5 start again: the run gets the name of the day, 11-24. 6 02:07 reads this day. 7 the retry at 03:15 reads the same day and replaces the result. 8 a run in March gives the same result.
  - Numbers: 02:07, 03:15, the day 2026-11-24 (page). 68 is math.
  - Diagram: adds to the ASCII time line. Keep it.
  - Same idea: `technologies/apache_airflow` data interval. `hld/data_platform_architecture` retry-counts-day-twice is close (append against replace).
- **bookmark-saved-with-the-chunk** (A)
  - Heading: 6.3, detail 1, and 10.4
  - Idea: when the rows and the bookmark are saved one after the other, a crash between them makes the job count a chunk again.
  - Rests on: "Splitting them into two transactions is the classic double-count bug."
  - Steps: 1 four chunks, a total, a bookmark. 2 chunk 1: rows saved, then the bookmark. 3 chunk 2: rows saved, crash. 4 the job starts again from bookmark 1, adds chunk 2 again: 10,000 rows too many. 5 start again: rows and bookmark in one transaction. 6 crash before the commit: neither is saved. 7 it starts from bookmark 1, chunk 2 counts once.
  - Numbers: 10,000 rows per chunk (page).
  - Diagram: none, new.
  - Same idea: `hld/message_queues` crash-before-offset-saved, `kafka_deep_dive`, `spring/spring_batch`. One clip with this marker on all four is possible.
- **new-day-appears-in-one-moment** (B)
  - Heading: 4.4 Output commit patterns, stage and swap
  - Idea: the job builds the day beside the live table, and readers see the old day until one commit shows the new one.
  - Rests on: "Readers see the old day or the new day, never a half-written one."
  - Steps: 1 a report reads the live table, day 24. 2 wrong way: the job deletes and fills in place, the report sees a third of the day. 3 start again: the job fills a staging table. 4 the report still reads the old day. 5 one commit replaces the day. 6 the next read shows the full new day.
  - Numbers: none.
  - Diagram: adds to 5.1.
- Reuse: **lock-pause-fencing-token** (`hld/coordination_and_contention`) at 6.2, **lease-ends-before-the-job** (`hld/long_running_tasks_and_workflows`) at 10.3, **offset-counts-keyset-seeks** (`database/sql_query_optimization`) at 6.4, **clock-change-moves-the-job** (`hld`, job scheduler case study) at 6.1, **watermark-closes-window** (`hld/stream_processing`) at 6.6.

Stills: none. 5.1 to 5.5 cover the structure.

Page faults

- 6.9, 12, 13 and 14: the freshness alert fires every night. The metric is the end of the newest finished interval. A run for day d ends at about 02:41 (or 02:24 in section 14) on the next day, so just before each success the age is 26 h 24 min to 26 h 41 min, above the limit of 26 h, for longer than `for: 15m`. Checked by hand. Fix: 24 h period + 2 h lateness + run time + slack, for example 28 h, in the table, the rule, the answer and the case study.
- 14, The incident, point 4: A crashed, "so part of A's window was written and part was not". The broken code is one `INSERT ... SELECT` statement, and a crash rolls it back completely. Then only the rows of B stay and no day is doubled. Fix: let A finish at 02:21, with B at 02:36, and drop the crash, or show code that writes in chunks.
- 14: one day at 1.8 times the true units makes the month about 0.8 / 30 = 2.7% too high, not 34%. Fix: about 3%, or several bad nights.

## benchmarking_methodology/benchmarking_methodology.md

Clips

- **same-code-against-itself** (A)
  - Heading: 5.2 The noise floor, drawn, and 6.1 The A/A test
  - Idea: measure one build against itself many times, and the differences show how small a win you can still believe.
  - Rests on: "identical code both sides, so every bar is noise"
  - Steps: 1 one build, two copies. 2 pair 1: the copy looks 2.1% slower. 3 pair 2: 4.4% faster. 4 all twelve pairs drop in, up and down. 5 a band covers them all. 6 a real change of 5% arrives. 7 it lies inside the band: nobody can tell it from noise. 8 on a quiet machine the band is 0.6%, the 5% stands far outside.
  - Numbers: the 12 values of the chart, 0.60% (6.1).
  - Diagram: adds to the bar chart. Keep it.
- **second-one-runs-on-a-hot-machine** (A)
  - Heading: 6.6 Interleave, never run in sequence, and 10, Pitfall 6
  - Idea: the machine gets slower during the test, so the version that runs second looks worse, and taking turns removes this.
  - Rests on: "Drift now hits both sides equally and cancels"
  - Steps: 1 two versions with the same code. 2 A runs ten times on a fast, cold machine. 3 the machine gets hot and slows down. 4 B runs ten times: 9% slower. 5 start again: A and B take turns. 6 the machine slows down again, both sides get it. 7 the pairs are equal: 0%.
  - Numbers: 9% (page), 10 runs each (page).
  - Diagram: could replace the ASCII block if both orders stay visible.
- **draw-again-from-what-you-measured** (B)
  - Heading: 6.2 A confidence interval on the delta
  - Idea: draw new samples from your own measurements many times, and the spread of the results is the margin of error.
  - Rests on: "it just resamples what you actually observed"
  - Steps: 1 two bags with measured times. 2 draw a full set from each bag and put every value back. 3 the middle of B minus the middle of A gives one dot. 4 again: another dot. 5 after thousands of draws the dots form a hill. 6 cut 2.5% on each side. 7 zero is inside: no change measured. 8 a second example has zero outside: a real change.
  - Numbers: 10,000 draws, 2.5%. The writer runs the script of the page to get the hill.
  - Diagram: none, new.
  - Same idea: `ml/` statistics (bootstrap). One clip.

Stills: none. 5.3 already shows median, mean and p99.

Page faults

- 6.1: "on the shared runner, nothing smaller than an 8% change can be discussed at all". Section 6.4 shows that 64 runs per side find a 3% change on a runner with 6% noise. The floor in 6.1 is for one pair of runs. More pairs make the error smaller. Fix: say "in one pair of runs", here and in section 2 and 5.4.
- 14, Step 2: `16 x (8.1/3)^2 = 117` puts the noise floor in the place of sigma. 8.1 is the 95% edge of the difference of two runs, so sigma of one run is about 8.1 / 1.96 / 1.41 = 2.9%, and n is about 15. The same for 2.0% (sigma 0.7%, n = 1, not 8). Section 6.4 defines sigma as the deviation of one measurement.
- 6.1, `aa_floor.py`: the assert lets n = 40 through, but `int(0.975 * 40)` is 39, the last item, so the upper edge is still the maximum. Fix: ask for more than 40.
- 14: 40,000 messages per second on 1,400 instances is about 29 per instance, and this cannot take 19% of the CPU at 400 bytes each. Fix: 40,000 per second for each instance.

## caching_strategies_deep_dive/caching_strategies_deep_dive.md

Clips

- **last-use-or-number-of-uses** (B)
  - Heading: 12, LRU and LFU eviction
  - Idea: a list of keys that are read once pushes the loved keys out of a cache that looks at the last use, and not out of a cache that counts uses.
  - Rests on: "LFU is better for workloads where a small set of items is accessed extremely frequently (hot keys)."
  - Steps: 1 two caches with four places, A read 50 times, B 40 times. 2 a report reads C, D, E, F once each. 3 left (last use): E pushes A out, F pushes B out. 4 right (count): E pushes C out, F pushes D out. 5 now A is asked again: miss on the left, hit on the right.
  - Numbers: example values. Redis samples 5 keys, so it only comes close to this order.
  - Diagram: none, new.
  - Same idea: `database/redis_internals`. One clip.
- Reuse: **cache-aside-first-read** and **delete-first-lets-the-old-value-back** (`database/database_caching_patterns`) at 4.2 and 5, **cache-stampede-one-refill** and **early-refresh-by-chance** (`hld/caching`) at "Cache Stampede Prevention" and "Decoding the XFetch test", **write-back-loses-writes** (`hld/caching`) at write-behind, **cache-gone-small-database** (`hld/cost_aware_architecture`) at 10, Cache stampede on startup.

Stills

- 10, Hot key: left, one counter on one node with all writes. Right, N counters on N nodes, each write takes one at random, a read adds all. Label with 180k SET/s for one key.

Page faults

- 5, sequence diagram: "Write-Through, synchronous, atomic". Section 4.2, section 8 and the answers say that the two writes are not one transaction. Fix: "synchronous".
- 12, LRU and LFU: LFU "handles cases where an item was accessed frequently historically but is now rarely needed". That is the weak side of LFU: an old high count keeps a dead key in the cache. Redis lowers the counter with time for this reason (`lfu-decay-time`). Fix the sentence.
- 5, XFetch example: "all 1,000 readers in the second AFTER expiry miss at once". With 1,000 reads per second and 0.2 s to rebuild, about 200 readers miss before the value is back.
- 14: the service restarts, and the cache is cold. The cache is in Redis, and a restart of the service does not empty it. Fix: the new model writes under a new key version, so all old keys are of no use.
- 14: 5,000 misses for `recommendations:{userId}` are 5,000 different keys, so a lock per key does not reduce them. The warming and a limit on parallel rebuilds do. Fix: say so in point 2.

## case_studies/case_studies.md

Clips: none. An index page, it names ideas that the case studies own.

Stills: none.

Page faults

- Distributed Transactions & Saga: "idempotency keys scoped to request lifetime". A key must live longer than the request, or a retry finds nothing. Fix: "kept for the retry window, for example 24 hours".

## case_studies/design_booking_system/design_booking_system.md

Clips

- **losers-leave-at-the-door** (B)
  - Heading: 2, The One Seat Everyone Wants
  - Idea: when everybody waits for the lock of one row, other seats get no database connection. When a cheap check in front says no at once, the row stays free of a line.
  - Rests on: "The fast-fail path is what keeps that single hot row from becoming a 100-second-long convoy that starves the connection pool for every OTHER seat too."
  - Steps: 1 one seat, 5,000 buyers, a small set of database connections. 2 each one takes a connection and waits for the row. 3 the row serves 50 per second. 4 all connections wait, a buyer of another seat gets none. 5 start again with a check in front. 6 the first gets the mark and goes in. 7 the others get "no" at once and hold no connection. 8 the buyer of the other seat passes.
  - Numbers: 5,000, 20 ms, 50 per second, 100 s (page).
  - Diagram: none, new.
  - Same idea: `hld/resilience_patterns` slow-service-takes-all-threads. This clip adds the lock.
- Reuse: **last-item-sold-twice** and **seat-hold-runs-out** (`hld/coordination_and_contention`) at 4.3 and 4.4, **waiting-room-lets-in-a-few** (`hld`, flash sale case study) at 5, **same-key-at-same-time** and **outbox-one-transaction** (`hld/distributed_transactions`) at 4.2 and 4.5, **lock-pause-fencing-token** (`hld/coordination_and_contention`) at 5.

Stills: none.

Page faults

- 4.4, `releaseExpiredHolds()` and `confirmBooking()`: both read the booking before they lock the seat, and neither reads its status again. The sweeper loads a PENDING booking, a payment confirms it, then the sweeper gets the seat lock and sets a sold seat to AVAILABLE and the booking to EXPIRED. Fix: lock the booking row, or use `UPDATE bookings ... WHERE status = 'PENDING'` and stop when 0 rows change.
- 4.4: the Redis key is `seat_lock:` + seatId, without the event. Seat 12A of two events shares one lock. The entity `Seat` has the same fault: `@Id` is only `seatId`, but the primary key is `(seat_id, event_id)`. Fix: add the event to both.
- 5: a guarded write with `WHERE fencing_token >= :token` lets the old holder in and keeps the new one out. It must be `fencing_token <= :token`.
- 3, first diagram: the arrow to Kafka starts at Redis. The outbox is in PostgreSQL, so the arrow starts at the PostgreSQL primary (or at a poller).
- 2 and 4.5: the lock is held for about 15 ms, not until the seat is sold. After that a loser gets the lock and asks Postgres, so "the other 4,999" are not all stopped by Redis. The page names a cached check, but the code has none. Fix: add the check to `reserveSeat()`, or say that the losers come one at a time.

## case_studies/design_continuous_performance_platform/design_continuous_performance_platform.md

Clips

- **compare-shares-not-seconds** (B)
  - Heading: 4.7 Differential profiling
  - Idea: when a run takes longer, every function looks slower, and only the shares show which one really grew.
  - Rests on: "a raw subtraction paints *every* frame red at roughly 4.8%"
  - Steps: 1 two bars for before and after, each cut into five functions. 2 subtract the times: all five are red. 3 nobody knows where to look. 4 stretch both bars to the same length. 5 subtract again: four functions are grey. 6 one function is red, its share grew.
  - Numbers: 4.8% (page). The five functions are an example.
  - Diagram: none, new.
  - Same idea: `hld/observability/continuous_profiling`, `performance_profiling`.
- Reuse: **stacks-become-a-flame-graph** (`hld/observability`) at 4.3, the bisect clip of `performance_regression_detection` at 4.6, **one-label-too-many** (`hld/observability`) at 9.4.

Stills

- 9.5: a line that climbs in 14 small steps of 2% to 31%, with the note "each step was accepted". Shape: step chart, x = accepted change 1 to 14, y = 1.02 to the power of x.

Page faults

- 4.5, filter 5: E-Divisive has already dropped all p-values above 0.01, and Benjamini-Hochberg at 5% then keeps every one of them (the largest p-value is at most 0.01, below its limit of 0.05). So the step from 19 to 15 cannot happen. Checked by the BH rule. Fix: give BH the p-values of all tests of the day, or use a lower level.
- 2 and 4.5: 18 commits per service per day give each series 18 new points, so 9,000 series get 162,000 points, not "6 new points a day" and 54,000. The 54,000 rows are without the three metrics, but section 1 asks for one row per metric. Fix both numbers, and the 27 MB per day.
- 9.5: the gate fires at 5%, but the accepted changes were "1.5-4%", which never fire it. And a real change of 12% was "ratchet number nine" of these. Fix: accepted readings of 5 to 9%, with a true mean drift of 2% each.
- 10, storage: debuginfo for 400 days is counted as 2,400 binaries, which are only the ones that run at one moment. With 1,800 merges a day and 30% native services it is about 540 x 400 x 40 MB = 8.6 TB, about $200 a month, not $3. The last answer in 11 repeats it.
- 4.5: "Four filters", but the code and the table have five.
- 2 and 3 plan 8 runners, section 10 pays for 5.

## case_studies/design_event_driven_order_system/design_event_driven_order_system.md

Clips

- **second-relay-overtakes-the-first** (A)
  - Heading: 4.2 The Transactional Outbox
  - Idea: two relay workers skip the locked rows of each other, so the second one can send "shipped" before the first one sends "created".
  - Rests on: "three workers run for HA, not for throughput". The page does not see the problem, see Page faults.
  - Steps: 1 outbox rows in order, order 7 has "created" in row 3 and "shipped" in row 9. 2 worker A locks rows 1 to 5. 3 worker B skips them and locks rows 6 to 10. 4 A waits for the network. 5 B sends "shipped" of order 7. 6 A sends "created" of order 7, too late. 7 start again: only one worker sends, the second waits as a spare. 8 created, then shipped.
  - Numbers: example with 5 rows for each worker (page: 1,000).
  - Diagram: none, new.
  - Same idea: `messaging_patterns`, `distributed_transactions_and_consistency`. One clip.
- Reuse: **outbox-one-transaction** (`hld/distributed_transactions`) at 4.3, **same-key-same-partition** and **crash-before-offset-saved** (`hld/message_queues`) at 4.4 and 4.5, **readers-first-or-writers-first** (`api_contracts_and_schema_governance`) at 4.7, **bad-message-steps-aside** (`messaging_patterns`) at 4.8, **replay-until-caught-up** (`hld/data_platform_architecture`) at 4.9, **rebalance-stops-the-group** (`hld`, queue case study) at 9.2.

Stills: none.

Page faults

- 4.2, 10 and Runbook 4: three relay workers with `SKIP LOCKED` break the order of events for one order (see the clip), and section 1 asks for 100% order. "add relay workers (safe)" makes it worse. Fix: one active worker with a leader lock, or split the rows by a hash of `aggregate_id`.
- 4.3, Case B: "the DB transaction commits, then the process crashes before kafka.send() returns". In the code shown, the commit comes after `kafka.send()` has returned. The loss is real, but for another reason: `send()` only puts the record in a buffer. Fix the sentence.
- 2, CQRS storage: "not 259M distinct rows/month". One order is one row, so 259.2 million orders are 259.2 million new rows each month. The 3.9 TB below counts them in this way.
- 9, story 1: each bad message "burns 7 seconds" of retries. The configuration in 4.8 marks `SerializationException` as not retryable, so it goes to the DLT at once. Fix: say that this setting was missing.
- 11, last question: the backlog drains "without breaching the lag SLO". Section 2 computes 366,720 messages, and the limit is 10,000. Section 2 itself says that it is above the limit for minutes.

## case_studies/design_feed_service/design_feed_service.md

Clips

- **same-moment-post-falls-off-the-page** (B)
  - Heading: 4.4 Cursor-Based Pagination, the tie-break, and 9, Millisecond ties
  - Idea: when the page border lies between two posts with the same time, the next page starts below both, and one is never seen.
  - Rests on: "every remaining post in that millisecond was skipped"
  - Steps: 1 six posts by time, three of them have the same millisecond. 2 page 1 takes three posts and ends in the middle of the group. 3 the cursor is this time minus 1. 4 page 2 starts below the group. 5 two posts are on no page. 6 start again: the cursor is the time and the id of the last post. 7 page 2 starts right after that post, all six are shown.
  - Numbers: example with pages of three (page: 20).
  - Diagram: none, new.
  - Same idea: `rest_api_design`, `query_optimization`, `hld/api_design`. One clip.
- Reuse: **celebrity-fan-out** and **feed-ends-too-early** (`hld/fan_out_and_feeds`) at 4.1 and 4.2, **offset-page-shifts** (`hld/api_design`) at 4.4, **cache-gone-small-database** (`hld/cost_aware_architecture`) at the runbook for node loss.

Stills: none.

Page faults

- 4.4, 5, 9 and 11: "use a Snowflake-style ID ... and store *that* as the score". A Redis score is a double, exact only up to 2^53. A Snowflake ID has up to 63 bits, so the low bits are lost and ties come back. Fix: keep the time as score, and use score plus post id as the cursor (skip ids already seen at the border).
- 3 and 10: "A 95% hydration hit rate means 1 in 20 pages takes a database hop". A page has 20 posts, so at 95% for each post 1 - 0.95^20 = 64% of the pages have a miss. The 2,600 queries per second in section 10 become about 33,000.
- 9, last story, and 11, second answer: the trim "trimmed *correct* entries" when it ran again. `ZREMRANGEBYRANK key 0 -1001` always keeps the newest 1,000, so a second run is safe. Fix: remove the story, or give another reason for the sweeper (one more command for each insert).
- 9, Eviction that ate the warm-up: Redis evicts whole keys, not half of a feed, and a key that was just written has a fresh LRU clock, so it does not go first. The fix does not fit either: the warm-up code sets a TTL, so `volatile-lru` can still evict that feed. And the fan-out code sets no TTL, so the 30-day eviction of 4.6 never happens in the code.
- 2: the total fan-out uses the median of 130 followers. A total needs the mean, and with a long tail the mean is much higher.
- 10: "1,736 x 400 B x 86,400 x 7 x RF 3 = 126 GB" is 1.26 TB. The cost table repeats 126 GB.
- Intuition: from 5,000 to 40,000,000 mailboxes is "three orders of magnitude". It is 8,000 times, almost four.
- 9, "The 200ms p99 that was really 900ms": 38 round trips at about 0.5 ms are about 19 ms, not 900. Fix: name another cause, or a much slower round trip.

## case_studies/design_gdpr_erasure_pipeline/design_gdpr_erasure_pipeline.md

Clips

- **address-book-goes-last** (A)
  - Heading: 4.2 Identity Resolution Before Any Deletion, and 4.3 BROKEN -> FIXED
  - Idea: only the accounts database knows under which name each other store knows the person. Delete it first, and the rest cannot be found any more.
  - Rests on: "Delete store 1 first and the pipeline can no longer find the person anywhere else."
  - Steps: 1 one person in five stores, each with another key: user id, email, customer id, pseudonym, an old email. 2 the accounts row in the middle has a line to each. 3 broken: the accounts row goes first. 4 the lines are gone, the other four still have the data. 5 start again: copy all keys to a locked note. 6 clear the four stores with the note, a receipt from each. 7 then the accounts row. 8 look again in each store, then destroy the note.
  - Numbers: 12 stores and 6 identifiers on the page, five stores in the clip.
  - Diagram: adds to the flowchart in 3.
- **restored-key-opens-old-data** (A)
  - Heading: 4.5 Crypto-Shredding, and 9, The key table restore
  - Idea: destroy one small key and years of data cannot be read. Bring the key back from a backup, and all of it can be read again.
  - Rests on: "a restore of that table on day 34 brings the key back and every shredded ciphertext in a 2-year lake becomes readable again"
  - Steps: 1 each person has a key, the lake has locked rows of all of them. 2 with the key, a row opens. 3 erase Ana: only her key goes. 4 her rows are still in the lake, but nobody can read them. 5 a backup of the key table still has her key. 6 day 34: this backup is restored. 7 her key is back, all her rows open. 8 the fix: key backups live 7 days, and the restore leaves out each person on the erased list.
  - Numbers: 35 days, day 34, 7 days, 2 years (all page).
  - Diagram: none, new.
  - Same idea: `privacy_engineering_and_data_lifecycle`, `hld/event_sourcing_cqrs` (still at pitfall 8), `llm/llm_security`. One clip.
- Reuse: **backups-still-know-the-name** (`database/database_security_and_compliance`) at 4.7, **log-keeps-the-last-value** (`hld` Kafka case study) at 4.6.

Stills: none.

Page faults

- 1: online stores "Erased within 24 h of verification" and keys destroyed within 24 h. The workflow waits 7 days after verification before it deletes anything (3, 4.3, 4.10). Fix: 24 h after the end of the cooling-off time.
- 3 and 4.10: the user has 14 days to confirm, then 7 days of cooling-off. That is day 21, after the page on day 15 and after the 20-day target. Fix: a shorter confirm time, or count the internal days from the confirmation.
- 4.3 code: a `PermanentHandlerException` completes `all` at once, so `finishedInTime` is true, no one is paged, and `all.get()` throws and fails the workflow. 4.11 says "the workflow pages a human on the first permanent one".
- 4.3 and 4.8: for a store under legal hold the workflow writes `HELD`, goes on, deletes the identity store and destroys the request key. After the release nothing can find the person in that store. The state diagram shows another design again (`ON_HOLD` stops the whole request).
- 4.7: the suppression list has the kinds user_id, email, phone and psp_customer. The key table and the lake use the pseudonym, so the restore check of 4.5 cannot match. Fix: add the pseudonym.
- 4.5 code: `keyCache.invalidate` clears the cache of one process. Other processes keep the open key, so "immediately" is not true. Fix: a maximum age for cached keys, or a message to all processes.
- 2: 504,000 hits on 584,000 files touch about 58% of the files (many hits fall on the same file), so about 170 TB, not "close to the whole 292 TB". The daily batch gives 36.9 x 7 = 258 TB for a week. Fix: use one of these numbers in 2, 4.5, 5, 10 and 11.
- 2: "12 store handlers + 4 processor calls = 16". Store 11 is the processors, so it is 11 + 4 = 15.
- 9, story 2: "four new copies", but the story names a topic, a dead letter queue and three logs, which is five.

## case_studies/design_llm_serving_api/design_llm_serving_api.md

Clips

- **reader-leaves-worker-keeps-writing** (A)
  - Heading: 4.1 The SSE Streaming Handler, and 9, The abandoned-generation problem
  - Idea: a user closes the app, but the GPU goes on to write the answer. Only a cancel message that goes all the way back frees the place.
  - Rests on: "the *worker* kept generating tokens into a socket write that would eventually fail"
  - Steps: 1 app, gateway, GPU worker with a few places. 2 words go one by one to the app. 3 the app closes. 4 the worker does not know it and writes on, the words fall away at the gateway. 5 a new user waits, the place is taken. 6 start again: the gateway sees the failed write. 7 it sends cancel to the worker. 8 the place is free, the new user starts.
  - Numbers: about 40% of GPU seconds were lost (page).
  - Diagram: adds to the sequence diagram in 3, which has no cancel path.
  - Same idea: `serving_ai_workloads`, `llm/inference_and_decoding`. One clip.
- **stream-kept-until-the-end** (B)
  - Heading: 9, A buffering CDN broke streaming
  - Idea: a server between app and gateway collects the words and gives them out in one piece, so the user waits for the whole answer.
  - Rests on: "arrived at the client all at once, after the full generation completed"
  - Steps: 1 two rows, both from the same worker: words leave one by one. 2 row 1: each word goes straight to the screen. 3 row 2: the box in the middle keeps them. 4 row 1 shows half a sentence, row 2 is empty. 5 the answer ends. 6 row 2 gets all at once. 7 the total time is the same, the first word is not. 8 turn collecting off, row 2 is like row 1.
  - Numbers: first word 0.3 s, whole answer 12.3 s (from 2).
  - Diagram: none, new.
  - Same idea: `websockets_and_sse`, `serving_ai_workloads`. One clip.
- Reuse: **queue-and-cache-aware-picker** (`serving_ai_workloads`) at 4.3, **longer-queue-only-later-answers** (`async_and_concurrency_patterns`) at 4.2, **hold-money-until-the-bill** (`hld` case study) at 4.4, **quiet-line-is-cut** (`hld/realtime_updates`) at the heartbeat, **same-key-at-same-time** (`hld/distributed_transactions`) at 4.5, **retry-storm-with-jitter** (`hld/resilience_patterns`) at 9, **finish-before-you-stop** (`hld/load_balancing`) at drain. Continuous batching belongs to `llm/inference_and_decoding`.

Stills: none. The state diagram needs a line from STREAMING to FAILED, because 4.1 has an error event in the middle of a stream.

Page faults

- 7: the gateway runs on "Spring WebFlux (Netty)", but the code in 4.1 uses `SseEmitter`, which belongs to Spring MVC on a servlet container. WebFlux returns a `Flux<ServerSentEvent>`. Fix: one of the two.
- 4.1: a handler without a `Last-Event-ID` resume is called wrong, and then this handler has none. It starts a new answer but counts the event ids on from the old one, so a client adds the new answer to the first half of the old one. Fix: start ids at 0 and tell the client to drop the old text, or build the replay.
- 4.3: least in flight "already reflects however expensive each worker's existing requests are". `inFlightRequests` counts requests, and the Intuition says that requests are not equal. Fix: count open tokens, or say that it is only a rough measure.
- 4.4 code: when the budget for the day is used up, `retryAfter` is 30 seconds. The client asks again each 30 seconds until the day ends. Fix: use the remaining life of the key.
- 4.5 code: `resolve` reads the key, and the write comes later in another step. Two calls at the same moment both read nothing and both start. Fix: write `IN_FLIGHT` with set-if-absent in `resolve`.
- 9, 60-second timeout: this balancer did "not" look at the last byte on an open response. Then a heartbeat, which is only one more byte, cannot help, but the page calls it "the primary defense". Fix: say that it was a limit on the total time and raise it, or give another cause (no byte while the request waits in the queue).

## case_studies/design_media_upload_api/design_media_upload_api.md

Clips: none new. The ideas that move are clips of other pages.

- Reuse **storage-says-it-arrived** (`hld/large_blobs_and_media_pipelines`) at 4.3 and 4.4, **big-file-in-parts** (same page) at 4.5 and the multipart sequence diagram, **hold-money-until-the-bill** (`hld` case study) at 4.7 for the quota.

Stills

- 4.9: the two kinds of leftovers: parts with no file (not in a listing, but on the bill, 104 TB in a year) and a whole file in staging with no live session, each with the rule that removes it.

Page faults

- 4.3 code: `/complete` joins the parts only when the state is `UPLOADING`, but nothing on the page writes `UPLOADING` (`create` writes `CREATED`, and section 10 lists `CREATED->UPLOADED`). A multipart upload in `CREATED` skips the join, finds no object and gets 409 each time. Fix: accept `CREATED` too.
- 4.3, broken version, and 9, story 2: a second `/complete` "fires on every retry" and the partners "see it twice". In that code the second call throws at `completeMultipartUpload` before it reaches `publish`. Fix: say that the retry gets a 500 for a file that is ready, or change the code so that it does publish twice.
- 4.3 and 4.7: the quota is adjusted to the real size, but `UploadVerifier` already rejects each upload whose size is not the declared one (sequence diagram: "if size matches"). `ADJUST` is then always 0. Fix: say so, or allow a smaller file.
- 4.6 and 11: "Configure the scanner's stream limit above the product's 5 GiB maximum". The page uses ClamAV, and its sample config says that it cannot scan files greater than 2 GB (clamd.conf.sample, `MaxFileSize`, checked). The default of 100 MB also skips larger files without a warning unless `AlertExceedsMax` is on. Fix: name the limit, and use another scanner or quarantine above 2 GB.
- 8, Runbook 3: "the inventory bytes for its clean prefix". The normal clean key is `clean/{sha256}` with no workspace in it (4.2), so a workspace has no prefix. A shared file is also charged to two workspaces and stored once, so the ledger and the inventory differ by design. Fix: compare through the `files` rows.
- 4.1 and 9: a client with 1 MiB parts "fails at 98%" at the 10,000-part limit. The least part size is 5 MiB (section 2), so S3 also refuses to join each file with smaller parts. Fix: use 5 MiB parts and a larger file as the example.

## case_studies/design_microservices_migration/design_microservices_migration.md

Clips

- **rollback-stops-at-the-network** (A)
  - Heading: 4.1 BROKEN -> FIXED: The Distributed Monolith
  - Idea: a database takes back its own rows. It cannot take back what another service already did.
  - Rests on: "There is now inventory reserved for an order that does not exist."
  - Steps: 1 the order service opens a transaction and writes the order. 2 it calls the stock service, which reserves 2 items and saves this in its own database. 3 it calls the price service. 4 no answer, time is up. 5 the transaction rolls back, the order is gone. 6 the 2 items stay reserved, nobody will free them. 7 start again: write the order as "pending" and a message in one local transaction. 8 the stock service reads the message, reserves, and answers yes or no. 9 the order moves to its next state.
  - Numbers: 40, 35 and 30 ms for the calls (page). The 2 items are an example.
  - Diagram: none, new.
  - Same idea: `distributed_transactions_and_consistency`, `microservices_fundamentals`, `hld/distributed_transactions`. One clip.
- Reuse: **old-system-loses-one-route-at-a-time** (`hld/system_migrations`) at 3 (keep the diagram), **no-way-back-after-the-switch** (same page) at 8, rollback after full cutover, **replication-slot-fills-disk** (`database/postgresql_internals`) at 4.5, **slow-call-holds-the-connection** (`database/connection_pool_management`) at 4.1, **rename-column-two-versions** (`database/database_migrations_zero_downtime`) at 4.6.

Stills: none.

Page faults

- 4.5 and 4.9: "Data ownership never splits across two writers", but the canary sends `/api/inventory/**` with its writes to the new service for 1% to 50% of the users, while the monolith still writes for the rest and CDC copies its rows over the new ones. A flip back to 0% then also loses the writes made in the new service. Fix: move reads by percentage and move all writes in one step, or run a copy in both directions.
- 1 (N2) and 5: rollback of any step takes less than 60 seconds and "costs a flag flip". Section 8 says that after full cutover it is "**not** a flag flip". The state diagram also has Primary back to Canary as a simple step. Fix: limit N2 to the steps before Primary.
- 4.5, step 4: shadow mode "receives writes via monolith delegation". The state diagram in 3 says "new service reads only", and the one in 4.5 says that writes go to the monolith. Fix: one meaning.
- 4.7 code: `Quantity.onHand(-1)` runs before the check for -1, so the special value gets into the new model, which is what the text says it stops. Fix: check first.
- 4.5 and 4.7 code: the row is saved with `legacy_id`, but the delete looks for `before.id`. Fix: the same field in both.
- 10: cost goes up "usually 20-40%", and the table right below gives +81%.
- 9: "six network hops". The code in 4.1 has five reserve calls, one price call and one address call, so seven.
- Intuition and 1: "14 services" and "fourteen slow test suites", but the plan has 6 services.

## case_studies/design_multi_tenant_saas_backend/design_multi_tenant_saas_backend.md

Clips

- **two-companies-one-cache-key** (A)
  - Heading: 4.3 BROKEN -> FIXED: The Shared Cache Key That Leaks Across Tenants
  - Idea: two companies have a task with the same short number. The cache knows only the number, so the second company reads the text of the first.
  - Rests on: "bob's screen renders Acme's cached title and description"
  - Steps: 1 two companies, each with its own task ENG-123 in the database. 2 Alice of Acme opens ENG-123, the cache is empty. 3 the database answers with the task of Acme, and the cache keeps it under "ENG-123". 4 140 seconds later Bob of Globex opens his ENG-123. 5 the cache has this key and answers. 6 Bob sees the text of Acme, no error. 7 start again: the key is "acme:ENG-123". 8 Bob asks for "globex:ENG-123", finds nothing, and the database gives him his own task.
  - Numbers: 140 s, 10 minutes TTL (page).
  - Diagram: none, new. Adds to the text block.
  - Same idea: `multi_tenancy_and_isolation`, `caching_strategies_deep_dive`, `llm/llm_caching`. One clip.
- Reuse: **shuffle-shard-bad-tenant** (`hld/cell_based_architecture`) at 4.4, **move-tenant-four-steps** (same page) at 4.6, **delete-first-lets-the-old-value-back** (`database/database_caching_patterns`) at 4.2, **one-label-too-many** (`hld/observability`) at 9, story 2.

Stills: none.

Page faults

- 4.3 code: the guard only asks if the SQL text has `tenant_id` anywhere. Hibernate lists all columns of an entity in the `select`, so `select t.id, t.tenant_id ... where t.short_id = ?` passes. The guard does not stop the bug it is made for. Fix: look for the column in the `where` part, or use the tenant filter of Hibernate, and test with a query that Hibernate wrote.
- 4.6: the steps check that both copies are equal while writes go on, and then flip the route. Nothing says: stop writes, wait until CDC has sent the last change, then flip. Without it the last writes are missing in the silo. Fix: add this step.
- 4.6 and 11, rollback: the writes that the silo took stay there, and the old cell takes new ones. These are two different histories, which the page says it avoids. The users also do not see their last writes after the flip back. Fix: say that these writes are missing until the replay and that conflicts are possible, or keep a copy from new to old.
- 4.4: bridge cells use N = 4 and K = 1 for "near-per-tenant isolation". With K = 1 a loud tenant fully shares its partition with a quarter of the cell, about 10 of 40. That is a full overlap of 25%, against 2.2% in the standard cell.
- 8, Runbook 2: a partition alert "narrows this to at most a handful of candidate tenants". With 479 tenants and 2 of 10 partitions each, a partition has about 96 tenants.
- 4.2: the cache delete runs "in the same transaction boundary as the registry update". Valkey is not part of the database transaction, and a gateway that read the old row can write it back after the delete. Fix: delete after the commit, and repeat it or use a version number.
- 3: the three signals come "in priority order: the subdomain, the JWT, mTLS". The code and the next sentences use mTLS first, then the JWT, then the subdomain.
- 4.5: "seven-step" and "step 7", but the code has six steps.
- 10: headroom of about 15% (550 against 479) and about 27% (55 against 40) use two different formulas. With the first one, premium has 37.5%.

## case_studies/design_payment_processor/design_payment_processor.md

Clips: none new. The moving ideas already have a clip.

- Reuse **idempotency-key-retry** (`hld/api_design`) at 4.3 (the lost answer and the second hold), **same-key-at-same-time** (`hld/distributed_transactions`) at 4.2, **outbox-one-transaction** (same page) and **second-relay-overtakes-the-first** (`backend/case_studies/design_event_driven_order_system`) at 4.4, **saga-undoes-backwards** (`hld/distributed_transactions`) at 3 and 4.5. The ledger with two sides belongs to `fintech/double_entry_ledger_design`, the three-way match to `fintech/reconciliation_and_settlement_files`.

Stills

- 4.1: the $38.00 payment as four entries on three accounts: 38.00 into psp_clearing, 38.00 and 1.40 on merchant_payable, 1.40 into fee_revenue, with the merchant left at 36.60. The page has only the table.

Page faults

- 4.3 and 11: after a timeout "do NOT blind-retry the POST. Ask the PSP what it did with this key", with `findChargeByIdempotencyKey`. Stripe has no such lookup and says the reverse: "if a connection error occurs, you can safely repeat the request" with the same key (API reference, Idempotent requests, checked). Fix: repeat the POST with the same key. Ask first only when the key may be older than 24 hours.
- 4.3: a tight loop on 409 "is functionally the same bug". On a concurrent duplicate Stripe does not start the endpoint at all, and the same reference page says "You can retry these requests". The loop wastes the rate limit, but it does not charge twice.
- 4.5 code: the reply listeners do not look at the state of the saga and have no inbox, although 4.4 says that each consumer needs one. A second `PaymentGatewayReply` sends `ConfirmOrder` again and moves a `COMPLETED` saga back to `ORDER_CONFIRMING`. Fix: change the state only from the expected one.
- 4.4, 5 and 10: "`ORDER BY seq`" as the order guarantee, with 2 or 3 relays. With `SKIP LOCKED` a second relay takes the next rows and can send them first. Fix: one relay for each group of saga ids.
- 10: a relay reaches 4,000 events/s. The code waits for the broker after each row (`join`). At 2 ms for each answer that is about 500 events/s. Fix: send the batch, then wait once.
- 1, 3 and 4.5: "authorize and capture" and "capture-after-authorization" are required, but the saga has one step, "charge", and undoes it with a refund that costs the fee. With an authorization the undo is a void without a fee. Fix: add the capture step or change the requirement.
- 9, story 5: the auto-resolve rule "quietly absorbs" gaps of about $1.40. Runbook 1 lets it work only up to one minor unit ($0.01). Fix: say that this team had a looser rule.
- 4.6 code: a "three-way match" with two inputs, and `DUPLICATE_IN_PSP` is never written. The second charge has its own id and comes out as `MISSING_IN_LEDGER`.
- 11, PSP limit: one hour of peak "leaves 3.24M" and "a nine-hour drain". This ignores the normal 125/s, which is more than the 100/s limit, so the queue never empties, as section 2 says.

## case_studies/design_rate_limiter_service/design_rate_limiter_service.md

Clips

- **each-gate-gets-a-small-share** (A)
  - Heading: 4.3 The Distributed Problem and the Hybrid Fix
  - Idea: each gateway decides alone from a small share of the limit, and once a second it gives back what it did not use and takes a new share.
  - Rests on: "an idle pod's unused lease is returned to the shared pool at the next reconciliation and can be re-granted to a busier pod"
  - Steps: 1 three gates, one limit of 1,000. 2 each gate counts alone up to 1,000: 3,000 get through. 3 start again: all gates ask one store for each request, right but slow. 4 start again: the store gives gate 1 a share of 40, gate 2 a share of 15. 5 requests come, each gate takes from its own share and asks no one. 6 one second is over, each gate reports what it used. 7 gate 3 had no traffic and gives its share back. 8 gate 1 gets more.
  - Numbers: 1,000 a minute, shares of 40, 15 and 0, 1 s (page). Three gates in place of 200.
  - Diagram: replaces the flowchart in 4.3.
  - Same idea: `rate_limiting_in_depth`, `hld/rate_limiting`. One clip.
- **one-time-stamp-counts-the-burst** (B)
  - Heading: 4.1 GCRA
  - Idea: each request moves one time stamp a bit into the future. When it is too far ahead of now, the next request is refused.
  - Rests on: "So a burst of exactly B+1 = 21 requests clears instantly, the 22nd is rejected with a 0.6s retry-after"
  - Steps: 1 a time line with "now" and a mark that stands on now. 2 a request comes, the mark moves 0.6 s ahead. 3 more come at once, the mark goes on, 0.6 s each. 4 request 21: the mark is 12 s ahead, still allowed. 5 request 22: more than 12 s ahead, refused, try again in 0.6 s. 6 time goes on, now comes closer to the mark. 7 after 0.6 s one more fits. 8 after a long rest the mark is behind now, and a full burst is possible.
  - Numbers: 100 a minute, 0.6 s, 12 s, 21 and 22 (page).
  - Diagram: none, new. Adds to the text block.
  - Same idea: `rate_limiting_in_depth`.
- Reuse: **lost-update-last-item** (`database/database_fundamentals`) at 4.2 with the count at 999, **retry-storm-with-jitter** (`hld/resilience_patterns`) at 9, story 3, **minute-edge-lets-double-through** (`hld/rate_limiting`) at 9, story 2.

Stills: none.

Page faults

- 2, 10 and 11: "200 ops/sec, regardless of the 1.2M decisions/sec", a "6,000x reduction". These are 200 network calls. Valkey runs one script for each key in the call (sequence diagram: `reconcile.lua(key, ...)`), so the work is 200 pods times the keys that each pod saw in this second. For the many small tenants that is almost one operation for each request. Fix: count keys, and give the saving for busy tenants only.
- 3 and 4.3: the page does not say what a pod does with the first request of a tenant for which it has no share. By the sequence diagram it answers 429. Fix: say that the pod asks the store then, or starts with a small free share.
- 4.3 and 11: "shrink `dt` and the worst case shrinks with it". The formula is N x b, with no `dt` in it. Fix: put `dt` in the formula or drop the sentence.
- 4.2: the bug is called "the lost update", and a burst "can lose dozens of updates". `INCR` never loses a count, and the counter shows 1,001. It is a check that is too old. An update gets lost only in the first branch, where two pods both `SET` the key to 1.
- 9, story 3: 10% turned away becomes "effectively 100%" in four rounds. If the turned-away part comes back each time, the share is about 18, 25, 31 and 36%, and the 90% that fits still gets an answer. Fix: smaller numbers, or say what else broke.
- 1, 2 and 4.1 send the reader to "4.4" for the overshoot and the hybrid design. Both are in 4.3.

## case_studies/design_search_backed_catalog_api/design_search_backed_catalog_api.md

Clips: none new. The moving ideas already have a clip.

- Reuse **deleted-row-comes-back** (`hld/data_platform_architecture`, with the timer of 60 s on the mark) at 4.3, broken version 2, and 9, story 1. **old-build-overwrites-new-document** (`database/case_studies/design_ecommerce_catalog`) at 4.3. **online-table-copy-swap** (`hld/system_migrations`) at 4.5. **long-jobs-fill-the-pool** (`hld/long_running_tasks_and_workflows`, with lanes in place of pools) at 4.8. **searchable-after-refresh** (`database/search_engines`) at 4.4. **offset-counts-keyset-seeks** (`database/sql_query_optimization`) at 4.1. The ranking loop in 4.6 (what was shown gets clicks and is shown again) belongs to `ml/information_retrieval_and_search`.

Stills

- 4.6: a row of positions 1 to 10 with falling click rates, and two listings: one shown at 1 with many clicks and a score below 1, one shown at 8 with few clicks and a score above 1. The page has only the formula.

Page faults

- 4.3 code: on a 409 the indexer does not write `indexed_version`. If it stops between the bulk request and `markIndexed`, the same event comes again, gets 409 for the same version, and the row stays "not indexed". The seller sees "Updating search" for ever, and the drift checker sends the listing again every 5 minutes. Fix: mark it on a 409 too.
- 4.3, time line of version 1: A has run its `UPDATE` and not committed, and B commits an update of the same row before it. A holds the row lock, so B must wait. Fix: let A write to the index after its commit, or let B wait and A roll back.
- 4.1 code: a model re-ranks the first 100 hits, and the next page uses `search_after` with the score. The pages after hit 100 are ranked by another score, so hits can be missing or come twice. Elastic says that for LTR the `window_size` should be at least `from + size` (LTR search usage page, checked). Fix: end the re-ranked list at 100 hits, or keep the re-ranked ids in the cursor.
- 4.5: "the replay then delivers versions 15, 16, 17 and 18", and 15 to 17 get 409. In this design the event has only the id, and the indexer reads the row as it is now, so each of the four events writes version 18.
- 4.5 and 4.3 code: for 48 hours "the live indexer writes to both" indices. The code writes only to the alias, which points to one index. Fix: show the second write.
- 4.2 and 4.8: the SQL writes the priority `normal` for each edit, also when the event is `ListingRemoved`. A delist needs `urgent`.

## case_studies/design_webhook_delivery_service/design_webhook_delivery_service.md

Clips

- **both-signatures-while-the-secret-changes** (A)
  - Heading: 4.4, Rotation with an overlap window
  - Idea: for a day each message carries two signatures, so the receiver can load the new secret at any moment and no message fails.
  - Rests on: "the receiver's verifier passes if the one secret it holds matches either signature"
  - Steps: 1 sender and receiver both hold the old secret, a message passes. 2 the sender changes to the new secret at once: each message fails, and each retry too. 3 start again: the sender keeps the old secret as "previous". 4 each message now has two signatures. 5 the receiver still has the old secret, the second signature fits. 6 the receiver loads the new one, the first fits. 7 after 24 hours the sender drops the old secret, one signature again.
  - Numbers: 24 hours (page).
  - Diagram: none, new.
  - Same idea: `webhooks_and_event_delivery`, `backend_security_owasp`. The page `hld/security_and_auth` (key change with two public keys) can point here.
- Reuse: **slow-service-takes-all-threads** (`hld/resilience_patterns`) at 4.3, with endpoints in place of services and a cap of 4. **outbox-one-transaction** (`hld/distributed_transactions`) at 4.1. **retry-overtakes-the-next-message** (`hld/message_queues`) at 1, On Ordering. **name-moves-after-the-check** (`backend_security_owasp`) at 4.6. **breaker-opens-and-tests** (`hld/resilience_patterns`) at 3. **skip-locked-workers** (`database/case_studies/design_job_queue_on_postgres`) at 4.5.

Stills

- 4.5: a time line of the seven tries (0, 30 s, 5 min, 30 min, 2 h, 6 h, 24 h) with the share that got through so far (88, 94, 97, 98.2, 99, 99.5, 99.8%) from section 2. It shows how little the late tries add.

Page faults

- 4.3 code: when the breaker is open, the code records "skipped" and returns. It sets no new time, so the row stays due and the poller takes it again every 100 ms. The sequence diagram says "schedule next probe". Fix: set the next time in this branch.
- 4.3 code: only a timeout and a refused connection are caught. A connection that breaks while the answer is read is a plain `IOException`: no record, no retry. 4.5 says connection failures are retried. Fix: catch `IOException`.
- 4.3 code and 4.6: a 3xx is "a delivery failure". The code counts it as a success for the breaker and does not retry it. No list says which of the two is right. A 404 also counts as a success, so a dead route never opens the breaker.
- 10, Retry Scheduler: it sizes for the 145,800,000 retries only. In 4.2 the first try also goes into `delivery_tasks` with the time "now" and through the same poller. The peak is 34,528/s, so 9 workers, not 2.
- 10: no line for the size of `delivery_tasks`. It gets 600,000,000 rows a day, each with a copy of the payload. At 1 KB that is 600 GB a day, much more than the attempts log, and it is not in the cost table.
- 1: "30 days hot-queryable, 1 year cold". 10 plans 7 days hot and days 8 to 30 cold, and nothing for the rest of the year.
- 10 and 11: "Monthly range partitions" and "`DETACH PARTITION` at the 7-day boundary" do not fit. A month cannot leave after 7 days. 9 says "partition by day", which is right.
- 6, Svix: "8 attempts spanning roughly 32 hours". The waits on the page add up to 27 h 35 min (checked, the schedule itself is right in the Svix docs).
- 9, story 2, and 11: the heading says "double-charged customers" and the question says "charged twice", the story is about shipping labels that were printed twice.

## chaos_engineering/chaos_engineering.md

Clips: none new. The loop and the stages are fine as still pictures. The failures that an experiment starts have their clip where the defence is taught.

- Reuse **slow-service-takes-all-threads** (`hld/resilience_patterns`) at 10, Testing the wrong thing, and 14. **breaker-opens-and-tests** (`hld/resilience_patterns`) at the state diagram in 14. **dead-server-three-checks** (`hld/load_balancing`) at 5, for `t_detect`.

Stills

- 5, Walk one example: a line of time for 10 minutes. A 5% strip is red for the first 10 seconds only, then the pod is out. Under it the same picture with 5 minutes of red (15,000 requests). It shows that the time to notice counts more than the size.

Page faults

- 14: the run goes on for 10 minutes with 35% errors and a p99 of 28 s. The runbook on the page says stop at "error rate > 2% OR p99 > 500ms", and 6 says no run above 5% of the budget. This one cost 8.1%. Fix: let the stop rule end it after about a minute and count again.
- 6, error-rate probe: with no 5xx at all, the upper `sum(rate(...))` has no series, so the query gives nothing and the probe fails on a healthy system. The comment says that it returns one series when healthy. Fix: add `or vector(0)` to the upper part.
- 12, network or application layer: "the 200ms delay used in the §14 ML-API case study" as an example of the network layer. Section 14 uses 2000 ms from a WireMock stub, which is no network fault.
- 13: "Run chaos experiments during business hours". 10 says "during low-traffic hours" and 12 says "during off-peak hours". Fix: one rule, with the reason.
- 6, budget: "50% of services, down 2 hours" is counted as f = 0.5. Section 5 says f is a part of the traffic, not of the machines, and 10 says production was down. That is 120 error-minutes, 278% of the month.
- 6, FIS template: `roleArn` is missing, and the API requires it. 12 says that the stop condition "automatically triggers rollback". It stops the experiment, no more (both checked, AWS FIS docs). Killed tasks come back only because the service starts new ones.

## connection_pooling_deep_dive/connection_pooling_deep_dive.md

Clips

- **pool-serves-in-waves** (A)
  - Heading: 6.4 Pool Exhaustion Scenario
  - Idea: waiting threads are served in groups as big as the pool. With fast queries each group gets its turn in time, with slow ones all of them give up.
  - Rests on: "a 200ms query drains and refills the pool every cycle while a 10s query holds all 10 connections past the 5000ms `connectionTimeout`"
  - Steps: 1 50 threads, 10 connections, a clock. 2 10 go in, 40 wait. 3 after 200 ms these 10 come out, the next 10 go in. 4 after 1 s all are done, the last group waited 800 ms. 5 start again: a query now takes 10 s. 6 10 go in, 40 wait. 7 the clock reaches 5 s, nobody came out, all 40 get an error. 8 a pool of 50 would put all 50 slow queries on the database.
  - Numbers: 50, 10, 200 ms, 10 s, 5 s, 800 ms (page).
  - Diagram: replaces the sequence diagram in 6.4 (keep the metric name in the text).
  - Same idea: `java/case_studies/design_connection_pool`, `spring/`. Close to **littles-law-shop** (`hld/capacity_estimation`), which shows the mean, not the turns.
- Reuse: **slow-call-holds-the-connection** (`database/connection_pool_management`) at 10, Holding connections, **many-clients-one-server-connection** and **setting-stays-on-the-connection** (same page) at 4.3 and 14, **new-pods-lock-each-other-out** (same page) at 7, **quiet-line-is-cut** (`hld/realtime_updates`) at 10, `maxLifetime`. The three places where `borrow()` looks belong to `java/case_studies/design_connection_pool`.

Stills: none.

Page faults

- 6.1: `cachePrepStmts`, `prepStmtCacheSize`, `prepStmtCacheSqlLimit` and `useServerPrepStmts` are settings of the MySQL driver. The URL is PostgreSQL, whose driver has `prepareThreshold` and `preparedStatementCacheQueries` (checked, pgjdbc docs). 4.3 names `useServerPrepStmts` for PgBouncer, same fault.
- 5, Connection Lifecycle, and 6.2: the HouseKeeper thread "checking every 30 seconds" does the keepalive test and `maxLifetime`. In the HikariCP source each connection has its own timer for both. The HouseKeeper only removes connections that are over `idleTimeout` and fills the pool.
- 10, margin: with the default, the source takes a random part of up to 25% off `maxLifetime`, so connections leave between 22.5 and 30 minutes. The "0 ms" collision is the worst case, not the normal one. 6.2 says "Stagger retirement" as if the reader must do it.
- 5 and 6.4, both diagrams, and the table: `ConnectionTimeoutException`. Section 10 says that HikariCP throws `SQLTransientConnectionException` and warns against wrong names. Fix the diagrams.
- 6.4: `hikaricp_connections_pending` "pinned near maximumPoolSize means the query, not the pool, is the real bottleneck". The number of waiters has no link to the pool size, and 12 says that it rises in both cases. Fix: look at the query time.
- 13 and 14: the formula "per application server". 2 says that the cores of the database set the limit for all connections together. 30 x 10 = 300 is far over it, and the 50 real ones for a 4-core server are five times the formula.
- 10, `minimumIdle` 0: "every incoming request must create a new connection". A returned connection stays for `idleTimeout` (10 minutes), so only a request that finds no free one pays.

## container_and_deployment_patterns/container_and_deployment_patterns.md

Clips

- **quota-used-up-then-wait** (A)
  - Heading: 10, CPU limits causing latency spikes
  - Idea: with a CPU limit a program can use up its time early in each 100 ms, and then all its threads stand still until the next 100 ms start, also when the machine is idle.
  - Rests on: "A 500m limit grants 50ms of CPU time per period, so once the threads use that quota, they wait for the next period"
  - Steps: 1 a time line cut in periods of 100 ms, a bar with 50 ms of allowed time. 2 one thread works, 30 ms are used, all fine. 3 a new period: garbage collection starts, four threads work at once. 4 they use 50 ms in 12.5 ms. 5 all four stop, the machine has free cores. 6 a request comes and waits for 87.5 ms. 7 the next period, the bar is full, the work goes on. 8 without a limit: the four threads end their work and the request goes through.
  - Numbers: 500m, 50 ms, 100 ms (page). Four threads, 12.5 and 87.5 ms worked out from them.
  - Diagram: none, new.
  - Same idea: `os_and_io_performance`, `devops/` (Kubernetes resources), `java/` and `go/` (containers). One clip.
- **database-down-restarts-every-pod** (B)
  - Heading: 6, Probe lifecycle
  - Idea: when the restart check asks the database, a short database fault restarts all copies of the service at once.
  - Rests on: "a database outage would restart every pod at once"
  - Steps: 1 three pods, one database, each pod gets two checks. 2 the restart check also asks the database. 3 the database is gone. 4 three failed checks, all pods are restarted. 5 they start cold, fail again and restart again. 6 the database is back, but no pod is ready. 7 start again: only the traffic check asks the database. 8 the pods get no traffic, but they live. 9 the database is back, traffic flows at once.
  - Numbers: 3 checks 10 s apart (page).
  - Diagram: adds to the state diagram.
  - Same idea: `distributed_system_operational_patterns`, `spring/spring_boot_containers_and_kubernetes`, `devops/`.
- Reuse: **rolling-update** (`devops/deployment_strategies`, already made) at 6, **finish-before-you-stop** (`hld/load_balancing`) at 10, No preStop sleep, **no-way-back-after-the-switch** (`hld/system_migrations`) at 10, Blue-green with database migrations. A canary and blue-green clip belongs to `devops/deployment_strategies`.

Stills: none.

Page faults

- 6, probes: the padding of `initialDelaySeconds` "then applies for the container's entire life, so a JVM that deadlocks after an hour of uptime still waits out the full startup grace". It counts from the start of the container, once. After an hour it has no effect. 12, startup probe, says the same ("waits 60 seconds before restarting"). Fix: a hang in the first 60 s is found late, and a start that needs more than 60 s is killed.
- 6 and 12, disruption budget: "voluntary disruptions (node drains, cluster upgrades, rolling updates)". The Kubernetes docs say that Deployments are not limited by the budget in a rolling upgrade (checked). `maxUnavailable` does that.
- 6: the autoscaler has `minReplicas: 3` and the budget `minAvailable: 3` for the same pods. At night no pod may leave and each node drain hangs, the very fault that 12 warns about. Fix: `maxUnavailable: 1`.
- 6: "up to 5 s until the next readiness check + 15 s of failures = 20 s". The first failed check is the one at 5 s, so the third is at 15 s. The time is counted twice.
- 9 and 12: blue-green for "an atomic schema cutover" and for "no two versions running simultaneously". Both sides use one database, and the switch of the selector does not change the schema. 10 shows how this goes wrong and says expand and contract.
- 5, caption of the image build: the order of the layers "is what takes the final image from ~800MB down to ~180MB". The order only helps the cache. The small base image makes it small.
- 5, caption of the canary: "no new pods required either way". The canary has one pod, and it cannot take 50 or 100% of the traffic of three.
- 6: "Section 10 has this exact incident" about container support that is off. The story in 10 is about a fixed `-Xmx2g`.

## database_internals_and_indexing/database_internals_and_indexing.md

Clips: none new. Each moving idea has its clip in `database/`.

- Reuse **btree-range-walk** (`database/indexing_deep_dive`) at 5, B+Tree Structure. **log-first-crash-replay** (`database/`) at 5, WAL and Checkpoint. **mvcc-which-version** (`database/database_fundamentals`) at 5, MVCC Row Versioning. **index-only-scan-visibility-bit** and **brin-skips-block-ranges** (`database/indexing_deep_dive`) at 6.1 and 7. **hot-update-no-index-write** (same page) at 12. **vacuum-frees-dead-rows** and **idle-transaction-blocks-vacuum** (`database/postgresql_internals`) at 6.3 and 10. **old-row-count-picks-the-wrong-join** (`database/sql_query_optimization`) at 10.

Stills

- 10, Left-most prefix rule: a small sorted list with three columns (user, status, date). The rows for user 5 lie together, the rows for status "paid" are spread over the whole list. The page has only text.

Page faults

- 12, heap file and index: "When a row is updated, both the heap and all indexes must be updated", and 2 says the same. The answer on HOT updates on this page says that no index is touched when no indexed column changes. Fix: "unless the update is HOT".
- 6.3, "Check for table bloat (approximate)": the query compares the table with the table plus its indexes. It says nothing about dead rows, so a table with six indexes looks bad and a bloated one can look fine. Fix: use `n_dead_tup` against `n_live_tup`, or `pgstattuple`.
- 10, Outdated statistics: "a hash join that works well at 100K but fails catastrophically at 10M". A hash join gets slower in step with the rows. The plan that breaks is a nested loop picked for few rows.

## database_migrations/database_migrations.md

Clips

- **each-version-has-its-own-view** (B)
  - Heading: 6.4 PostgreSQL Online Schema Tools
  - Idea: the old and the new version of the app see one table through two views, and a trigger fills the column that the other version uses.
  - Rests on: "Each app version reads and writes through its own schema of views, and triggers keep both physical columns in step until `complete` removes the old side."
  - Steps: 1 one table, the old app, the column `email` with an empty value in one row. 2 the tool adds a second column where empty is not allowed. 3 two views: the old one shows column 1, the new one column 2, both named `email`. 4 the old rows are copied, empty becomes "unknown@example.com". 5 the old app writes an empty value, the trigger puts the filler into column 2. 6 the new app writes, the trigger copies it back to column 1. 7 the last old copy of the app is gone. 8 the old view, the trigger and column 1 are dropped.
  - Numbers: none.
  - Diagram: replaces the text drawing in 6.4 (keep the `search_path` names in the text).
  - Same idea: **rename-column-two-versions** (`database/database_migrations_zero_downtime`) without the views. Show that one first.
- Reuse: **rename-column-two-versions** at 5, Expand-Contract, and 14. **ghost-table-catch-up-swap** at 6.3. **waiting-alter-blocks-readers** at 6.2, `lock_timeout`. **check-new-rows-first-old-rows-later** at 6.2, `NOT VALID`. **index-build-while-writes-go-on** at 10. All in `database/database_migrations_zero_downtime`.

Stills: none.

Page faults

- 6.2, 10, 12 and 14: the line `-- flyway:executeInTransaction=false` at the top of the SQL file. Flyway reads this setting only from a file next to it, `V21__index_buyer_name.sql.conf` (checked, Flyway docs and source). In the SQL file it is a comment and does nothing.
- 6.2, 10, 12 and 14: "`CREATE INDEX CONCURRENTLY` in a normal migration fails with `cannot run inside a transaction block`". The PostgreSQL parser of Flyway sees this statement and runs the file without a transaction. It fails only when the file also has other statements. The real trap is another one: the lock of Flyway is itself in a transaction, so the index build can hang. The docs name `flyway.postgresql.transactional.lock=false` for that (checked).
- 12, a migration that fails: "Create a corrected migration with a new version number (do NOT modify the failed migration file)". The failed file is still pending and runs first at the next start, so it fails again. The answer on `flyway repair` says the right thing: clean up, repair, correct the SQL, run again.
- 5, phase 3 and caption: "compatible with the schema at every step". In week 3 the new pods write only `phone_number`, while the old pods still read `phone`, so they show old values. 12 (rename) has the missing step: first read the new column and write both, then stop writing the old one.
- 4.2, flowchart: each change that is no rename, no large MySQL table and no complex move ends at "blue-green DB, risk: high". A new nullable column ends there too. Fix: add "plain ALTER".
- 14: the index on `buyer_name` is built before 200,000,000 rows are filled, so each update also writes the index. Fix: build it after the fill. Rows with an empty `customer_name` stay empty, so "repeat until 0 rows" never ends. Fix: go by ranges of `id`.
- 14: "full rollback capability at each step". After V24 the old column is gone.
- 6.1: `email ... UNIQUE` already makes an index. `idx_users_email` is a second one on the same column.

## database_types_deep_dive/database_types_deep_dive.md

Clips: none new. The page is an overview, and each engine has its own page with clips in `database/`.

- Reuse **lsm-flush-and-compact** and **lsm-read-skips-files** (`database/storage_engines_internals`) at 5, LSM-tree. **mvcc-which-version** (`database/database_fundamentals`) and **log-first-crash-replay** (`database/`) at 6, PostgreSQL. **rehash-one-bucket-per-command** and **slot-moves-while-clients-ask** (`database/`, Redis pages) at 6, Redis. **quorum-read-meets-write** (`hld/`) at 6, Consistency levels. **xor-keeps-only-changed-bits** (`database/time_series_databases`) at 6, Prometheus. **searchable-after-refresh** and **every-shard-sends-its-top** (`database/search_engines`) at 6, Elasticsearch. **record-number-is-the-address** (`database/graph_databases`) at 6, Neo4j. **commit-waits-for-the-clock** (`hld/time_clocks_and_ordering`) at 6, Spanner. **ring-one-server-leaves** (`hld/consistent_hashing`, already made) at 12.

Stills: none.

Page faults

- 6, anti-patterns: the fix "partition key = (status, date)" puts all PENDING orders of a day into one partition. 12 warns against keys with few values "like `status='ACTIVE'`". Fix: add a bucket number to the key.
- 10, hot partition: millions of writes a second to one user, and the fix is `(user_id, day)`. All writes of today still go to one partition. A day bucket limits the size, not the rate. Fix: add a shard number, as the DynamoDB part says.
- 10, 12 and 14: metrics that are only inserted "could not keep up with dead tuple accumulation" and "table bloat". An insert makes no dead rows. The real causes are an index that no longer fits in memory, and slow deletes of old data. Fix the reason.
- 12, partition key: "sequential IDs can hot-spot". Cassandra hashes the key, so numbers in a row go to different nodes. This is right for range sharding (MongoDB, HBase).
- 12, consistent hashing: "token ring from 0 to 2^64-1". The Murmur3 partitioner of Cassandra goes from -2^63 to 2^63-1 (from memory).
- 6, limits: "Max row size: 1.6GB". 1,600 columns of 1 GB each are 1.6 TB (both numbers checked in the PostgreSQL limits).
- 6, InnoDB: `ib_logfile0 + ib_logfile1`. MySQL 8.4 keeps 32 files in `#innodb_redo` (checked, MySQL manual).
- 12, index-free adjacency: friends of friends cost "O(n log n)" in a relational database. It is one index search for each friend, so (number of friends) x log n. The page repeats the claim that only the graph store depends on the local size.

## distributed_system_operational_patterns/distributed_system_operational_patterns.md

Clips

- **keep-serving-until-the-news-arrives** (A)
  - Heading: 6, Graceful Shutdown
  - Idea: when a pod must stop, the other machines learn it a few seconds later, so the pod must go on serving for this time, then finish its open work, and close its message sender last.
  - Rests on: "for the 1-5 seconds it takes those iptables rules to propagate across nodes, load balancers are still sending new traffic to a pod that has already begun shutting down"
  - Steps: 1 a pod that must stop, three nodes with a list of pods. 2 the pod stops at once, two nodes still have it on their list, their requests break. 3 start again: the pod waits 5 s and goes on serving. 4 the nodes drop it one by one. 5 no new request comes, now it gets the stop signal. 6 the open requests end, one of them still sends a message. 7 the message sender is emptied and closed. 8 the pod ends with 20 s left of the 60.
  - Numbers: 60, 5, 30, 5 and 20 s (page).
  - Diagram: replaces the state diagram (its order is wrong, see faults). The budget block stays.
  - Same idea: **finish-before-you-stop** (`hld/load_balancing`) has only the drain. `container_and_deployment_patterns`, `spring/spring_boot_containers_and_kubernetes`, `devops/` use this one.
- **safe-switch-not-yet-loaded** (B)
  - Heading: 10, Kill switch read before the flag provider is ready
  - Idea: a new pod answers before it has loaded the switches, so the value written in the code wins, and a feature that was turned off comes back.
  - Rests on: "A rolling deploy brought the broken feature back on every new pod until its provider synced."
  - Steps: 1 three pods, a feature, a switch at a flag server. 2 the feature breaks, on-call turns it off, all three obey. 3 a deploy: a new pod starts and takes traffic at once. 4 it has no switches yet, the code says "on". 5 for 4 to 8 s its users get the broken feature. 6 the switches arrive, it is off. 7 the next new pod does the same. 8 start again: the pod waits for the switches before it takes traffic, and the value in the code is "off".
  - Numbers: 4 to 8 s (page). Three pods are an example.
  - Diagram: none, new.
  - Same idea: `devops/` (feature flags). **config-cache-outage** (`hld/availability_engineering`) is about losing the server, not about the start.
- Reuse: **slow-service-takes-all-threads** (`hld/resilience_patterns`) at 5, Bulkhead, **old-system-loses-one-route-at-a-time** (`hld/system_migrations`) at 5, Strangler Fig, **one-number-through-all-services** (`hld/observability`) at 6, Correlation ID, **retry-storm-with-jitter** (`hld/resilience_patterns`) at 12, retry in two layers, **caller-gives-up-before-the-last-try** (`api_gateway_patterns`) at 12, same answer.

Stills: none.

Page faults

- 6, table, state diagram, caption, and 12: the stop signal "fires together" with the endpoint removal, and the preStop sleep comes after it. Kubernetes runs `preStop` first and sends the signal when it is done. The endpoint removal starts together with `preStop` (checked, Kubernetes docs). So the budget runs from the start of the termination, not "from SIGTERM". The code comment "before SIGTERM" is right.
- 6, shutdown code: "wait up to 5s" at `flush()`. `flush()` has no time limit and waits for each open record (checked, Kafka source), up to `delivery.timeout.ms`, 2 minutes by default. The 5 s hold only for `close`, which sends the open records too. Fix: remove `flush()`.
- 12, correlation ID in a Kafka batch: "record 12 throws, the per-record finally block never runs, and the remaining 488 records log under record 12's correlation ID". A `finally` runs on an exception, and each record sets its own ID at its start. The real case is a record without the header: it keeps the ID of the one before it.
- 6, anti-corruption layer: the fixed `OrderService` still takes a `LegacyOrderDTO`, so the old type is still in the domain. 12 says "your domain never imports legacy types". Fix: translate before the call.
- 6, Config Server: `optional:configserver:` together with `fail-fast: true`. The Spring docs say to leave out `optional:` to get the fail-fast behaviour, and set `retry.enabled=true` for retries (checked). The two settings here say opposite things.

## distributed_transactions_and_consistency/distributed_transactions_and_consistency.md

Clips

- **undo-arrives-before-the-step** (A)
  - Heading: 12, What should a saga participant do when the compensation for a step arrives before the step itself?
  - Idea: the "give it back" message overtakes the "reserve" message. If the store room does nothing with it, the late reserve message takes stock that nobody ever returns.
  - Rests on: "the delayed \"reserve inventory for saga 42\" then arrives and reserves stock that no saga will ever release"
  - Steps: 1 a coordinator, a store room with 5 items. 2 "reserve for order 42" goes out and gets stuck. 3 the coordinator waits too long and sends "release for order 42". 4 release arrives first, nothing is reserved, so nothing happens. 5 the late reserve arrives: stock 4, for good. 6 start again: release finds nothing and writes a note "42 is cancelled". 7 the late reserve finds the note and is refused. 8 stock stays 5, the coordinator gets its answer.
  - Numbers: 42 (page). The stock of 5 is an example.
  - Diagram: none, new.
  - Same idea: `durable_execution_and_workflows`, `fintech/`. **saga-undoes-backwards** (`hld/distributed_transactions`) shows the normal order.
- Reuse: **two-phase-commit-blocks** (`database/distributed_transactions`) or **coordinator-dies-after-votes** (`hld/distributed_transactions`) at 5, crash after PREPARE, **saga-undo-in-reverse** and **half-done-saga-is-seen** (`database/distributed_transactions`) at 5, choreography, and 12, semantic locking, **outbox-one-commit** (`database/distributed_transactions`) at 6.1, **idempotency-key-retry** (`hld/api_design`) at 4.6, **same-key-at-same-time** (`hld/distributed_transactions`) at 10, pitfall 5, **rollback-stops-at-the-network** (`design_microservices_migration`) at 6.4.

Stills

- 12, compensatable, pivot and retriable steps: a row of steps with one line at the card charge. Left: each step has an arrow back (reserve seat, release seat). Right: no arrows back, each step has a loop "again until it works" (email, read model). Below, the wrong order: email in step 2, charge in step 3.

Page faults

- 5, crash diagram: C votes `VOTE_ABORT`, and the text says A and B block. Here they need not: A or B can ask C, and one abort vote settles it (4.1 describes this). Fix: let C vote commit too. Then nobody can know.
- 4.1, lock hold = 2 x RTT, 20 ms, 50 txn/s: a participant holds its locks from its own PREPARE to the decision. That is the vote going back and the decision coming out, one round trip of the slowest voter, so about 10 ms and 100 txn/s with the numbers of the page. The last ack holds no lock at the participant.
- 4.6, step 5: request and key are stored "in a single transaction". Then no other request can see the key while the first one runs, so step 4 (in-flight, 409) can never happen. Fix: first commit a row "in progress", then work.
- 4.2: a participant cannot tell "crashed before deciding" from "decided ABORT". The dangerous case is "decided COMMIT".
- 10, pitfall 4: `fixedDelay = 500` and "overlapping its own runs". Spring counts `fixedDelay` from the end of the last run, so one relay does not overlap itself. It falls behind.
- 6.2: the handlers do not look at the state they are in, and the entity has no `@Version` field. 12 asks for a version column. A second "inventory reserved" reply sets a finished saga back and sends the charge again. Also `COMPENSATING` (diagram, 10, 12, 13) is not in the enum, and there is no handler for a paid order.
- 14, decision 5: after 8 minutes without an answer the saga gives back fare and seat. The card may have been charged by then. The diagram has no refund path. Fix: cancel the charge by its key first.

## durable_execution_and_workflows/durable_execution_and_workflows.md

Clips

- **run-again-from-the-top** (A)
  - Heading: 5, first diagram, and 6.3
  - Idea: after a crash the function starts from line one again, but each finished step only reads its answer from the log. The outside world is not called a second time.
  - Rests on: "if a matching event already exists in the history, the SDK returns the recorded result immediately without doing the work"
  - Steps: 1 a function with four lines, a log, a bank and a store room. 2 line 1 calls the store room, its answer goes into the log. 3 the same for lines 2 and 3. 4 the worker dies in line 4, its memory is gone, the log stays. 5 another worker starts at line 1. 6 lines 1, 2 and 3 take their answers from the log, no call goes out, the variables are back. 7 line 4 has no entry: it calls for real. 8 the answer goes into the log, the function ends.
  - Numbers: 4 steps, 3 of them in the log (5).
  - Diagram: replaces the first flowchart in 5, if the labels stay.
  - Same idea: `technologies/temporal_durable_execution`, `llm/durable_long_running_agents`, `hld/long_running_tasks_and_workflows` (its list gives the clip to this page).
- **new-code-reads-an-old-log** (A)
  - Heading: 6.5
  - Idea: someone swaps two lines of code. A run that is half done has the old order in its log, so the new code and the log no longer agree, and the run fails again and again.
  - Rests on: "now replays against a history whose event order no longer matches the code's command order"
  - Steps: 1 code: A then B. A run has "A" in its log and waits. 2 a new release: B then A. 3 the run wakes up and starts at the top: the code asks for B, the log says A. 4 it fails, starts again, fails again. 40,000 runs do the same. 5 start again: the new code first looks for a mark in the log. 6 the old run has no mark and goes the old way, A then B. 7 a new run writes the mark and goes the new way. 8 when the last old run is done, the old way is deleted.
  - Numbers: 40,000 (10).
  - Diagram: adds to the third flowchart in 5.
  - Same idea: `technologies/temporal_durable_execution`, `technologies/` engines. **rename-column-two-versions** (`database/`) is the same rule for tables.
- **clock-gives-another-answer** (B)
  - Heading: 6.2
  - Idea: a branch looks at the real clock. On the second run the clock shows another time, so the code takes another way than the log.
  - Rests on: "Every one of these bugs is invisible in the original run"
  - Steps: 1 code: before noon do X, after noon do Y. 2 first run at 11:50: X, the log says X. 3 the worker dies. 4 the second run is at 12:10: the code wants Y, the log says X, stop. 5 start again: the code asks the engine for the time. 6 the engine writes 11:50 in the log. 7 at 12:10 the code asks again and gets 11:50. 8 it takes X, the log agrees.
  - Numbers: the times are an example.
  - Diagram: none, new. The code stays.
  - Same idea: `technologies/temporal_durable_execution`.
- Reuse: **saga-undo-in-reverse** (`database/distributed_transactions`) at 6.6, compensation, **idempotency-key-retry** (`hld/api_design`) at 6.3 and 10, double charge.

Stills

- 6.4: one long process as a chain of short logs. Each log is full, a small box "what we carry on" goes to the next, one name over the whole chain. The page has only text.
- 6.6, timer: a line of 30 days. Worker boxes below come and go (deploy, scale down), the entry "wake on day 30" stays in the engine.

Page faults

- 6.5 and 12: a change breaks each run that "has *not yet reached* that point in its history". It is the other way round. A run that is before the point goes on with the new code and no conflict. Runs that have passed the point, or are in the middle of it, break. 10 tells it right.
- 5, third diagram, 6.5 and 12: "Executions that predate the deploy have no marker and take the old branch". `getVersion` gives the new version to any run that reaches the line for the first time, an old run too (checked, Temporal Java SDK: "`maxSupported` when is originally executed"). Only a run that passed the line before takes the old branch.
- 6.2, second fix: `Workflow.randomUUID()` is "recorded once as a marker event". It is not recorded. The SDK computes it from the run id and a counter (checked, `WorkflowStateMachines.java`).
- 6.6, compensation code: the undo is added after the step. A step that worked but whose answer got lost throws, and it is never undone. 6.3 says this case exists. Fix: add the undo before the step, and make it safe when nothing happened.
- 14: no part could say "did this step already run", "which is precisely the property a durable-execution history provides for free". 6.3 says the engine has the same gap: a crash between the charge and the log entry charges again. Only the key fixes it.
- 4.2 and 8.2 put Conductor in the family that replays the whole function. 11 says it runs task graphs "rather than arbitrary replayed code". 11 is right.
- 6.4: a subscription that renews each month grows "for months until it hits the ceiling". A month adds some 10 events, and the limit of Temporal is 51,200 events (from memory). Fix: use the login counter of 10 as the example.

## email_and_notification_delivery/email_and_notification_delivery.md

Clips

- **own-mistake-blocks-good-readers** (A)
  - Heading: 10, Suppressing the whole user base after a DKIM mistake, and 6.5
  - Idea: mail comes back for two reasons, the address is dead or our own signature is broken. A machine that reads both as "dead address" puts good users on the stop list.
  - Rests on: "the bounce handler classified every `5.x.x` as a hard bounce, and 30% of active users were suppressed within an hour"
  - Steps: 1 mail goes out, one comes back "no such address", it goes on the stop list. Right. 2 the signature breaks after a key change. 3 mail to good users comes back "not allowed". 4 each of them goes on the stop list. 5 the key is repaired, but these users still get nothing. 6 start again: the machine reads the code. 5.1.1 goes on the list, 5.7 rings the alarm. 7 too many at once: the list is locked until a person looks. 8 the key is repaired, all users get mail again.
  - Numbers: 30% in one hour, 5.1.1, 5.7.x (page).
  - Diagram: none, new.
  - Same idea: none in `hld/design_email_service`. **two-keys-until-the-mail-is-through** there shows the key change itself.
- **no-answer-then-the-second-provider** (B)
  - Heading: 6.4
  - Idea: provider A does not answer in time. It may have the mail or not. If B sends too, the user may get two, and B cannot know.
  - Rests on: "you cannot ask the second provider to deduplicate against the first"
  - Steps: 1 mail to A, A says no at once: send with B, one mail. 2 mail to A, no answer. 3 A has it in its queue, we cannot see that. 4 send with B: the user gets two. 5 a login code: two are fine, none is bad, so send. 6 an advert: do not send with B, try A later. 7 a receipt: ask A first, then decide.
  - Numbers: none needed.
  - Diagram: adds to the table in 6.4.
  - Same idea: `fintech/` (second payment provider). **idempotency-key-retry** (`hld/api_design`) works only with one provider.
- Reuse: **long-jobs-fill-the-pool** (`hld/long_running_tasks_and_workflows`) at 10, first pitfall, and 14, **two-keys-until-the-mail-is-through** (`hld/design_email_service`) at 6.1, **clock-change-moves-the-job** (`hld/`, job scheduler) at 6.9, **outbox-one-transaction** (`hld/distributed_transactions`) at 5.1.

Stills: none. The alignment grid in 5.3 is good. `hld/design_email_service` has a still for it.

Page faults

- 6.3, code: the key is written before the send. When all providers fail, the code returns `RETRY_LATER`. The next try finds the key and returns `SKIPPED_DUPLICATE`, so the mail is never sent. The text admits only the crash case. Fix: store a state with the key and skip only when it is `SUBMITTED`.
- 6.3, comment: fail over on "5xx before accept". 6.4 puts 5xx under "Treat as ambiguous".
- 5.4: "Every terminal state except `Delivered` writes to the suppression or preference store." `Suppressed` and `Skipped` write nothing there.
- 5.5: the caption says mandatory mail never skips the hard-bounce check. In the diagram the "yes" arrow goes straight to "Send". Fix: put that check first.
- 6.5, code: an unsubscribe event stops all mail that is not transactional. 4.3 and 6.7 say it ends one topic, and the token in 6.6 carries the list id.
- 6.3, code: quiet hours hold only for `MARKETING`. 6.9 and 12 say all messages that are not urgent.

## event_driven_fundamentals/event_driven_fundamentals.md

Clips

- **full-copy-or-only-the-number** (B)
  - Heading: 4, Notification Event and Event-Carried State Transfer, and 10, pitfall 2
  - Idea: a message can carry a full copy of the order or only its number. The copy can be old when it is read. The number is never old, but the reader must call back each time.
  - Rests on: "In that window, the customer updated the shipping address. The notification service sent a confirmation email with the old address."
  - Steps: 1 an order, a queue, a reader that is 30 s behind. 2 a message with the full address goes into the queue. 3 the customer changes the address. 4 the reader opens the message: the old address goes into the mail. 5 start again: the message has only the number. 6 the address changes. 7 the reader calls the order service and gets the new one. 8 the order service is down: with the number the reader must wait, with the full copy it goes on.
  - Numbers: 30 s (page).
  - Diagram: adds to the quadrant chart in 8.
  - Same idea: `messaging_patterns`, `spring/` events, `hld/message_queues`. One clip.
- Reuse: **readers-first-or-writers-first** (`api_contracts_and_schema_governance`) at 6, Backward and Forward Compatibility, **crash-before-offset-saved** (`hld/message_queues`) at 10, pitfall 5, **same-key-same-partition** and **more-consumers-than-partitions** (`hld/message_queues`) at 14, **half-done-saga-is-seen** (`database/distributed_transactions`) at 5, orchestration.

Stills

- 12, causationId: three messages in a row, UserRegistered, WelcomeEmailSent, EmailDeliveryConfirmed. Each has its own id, a `causationId` with an arrow to the one before, and one `correlationId` that is the same in all.

Page faults

- 10, pitfall 6: a field is renamed and "Old consumer versions broke", and the fix is a BACKWARD check. BACKWARD protects a new reader of old data. It allows a deleted field (6 and 12 say so), so a rename with a default passes, and old readers still break. The check that protects old readers is FORWARD or FULL.
- 6, choreography code: the comment says "publishes InventoryReservedEvent or InventoryFailedEvent". The code always publishes the first.
- 6, Event Storming: events are "past tense, verb-noun". All examples are noun, then verb (`OrderPlaced`).

## event_sourcing_and_cqrs/event_sourcing_and_cqrs.md

Clips

- **rebuilt-table-gets-todays-date** (A)
  - Heading: 10, Wall-clock time in a projection handler
  - Idea: a read table is built again from the old events. A handler that asks the clock gives all old orders the date of today.
  - Rests on: "every one of 2 million orders got a `createdAt` inside that 40-minute window"
  - Steps: 1 a log with orders on many days, a table with one bar for each day. 2 a new column is needed: the table is emptied. 3 the log is read again from the start. 4 the handler looks at the wall clock and writes today. 5 all bars are gone, one tall bar stands at today. 6 empty it again: the handler takes the date from the event. 7 the bars come back on their old days. 8 read it a third time: the same table.
  - Numbers: 2 million orders, 40 minutes, one year (page).
  - Diagram: none, new.
  - Same idea: `spring/` Axon or projections, `hld/data_platform_architecture`. **clock-gives-another-answer** (`durable_execution_and_workflows`) is the same rule for a workflow. Keep both, or join them in one.
- **rule-over-two-streams** (B)
  - Heading: 12, Dynamic Consistency Boundary
  - Idea: a course has 30 places and a student may take 10 courses. With one log for each of them no single check sees both. With marks on the events the store checks all events that matter for this one decision.
  - Rests on: "the store rejects the append if any new event matching the query arrived in between"
  - Steps: 1 one log, each event has two marks, course and student. 2 a request: Ana to course C. 3 read all events with the mark C or the mark Ana: 29 places taken, 9 courses. 4 decide yes, remember the last position read. 5 before the write, Ben takes the last place in C. 6 write "if nothing new with C or Ana came": refused. 7 read again: 30, the answer is no. 8 at the same time a write for another course goes through.
  - Numbers: 30 and 10 (page). 29 and 9 are an example.
  - Diagram: none, new.
  - Same idea: **version-check-and-retry** (`hld/event_sourcing_cqrs`) is the simple case with one log. **write-skew-doctors** (`database/database_fundamentals`) is the error that this stops.
- Reuse: **version-check-and-retry** at 6, Optimistic Concurrency Check, **replay-shows-the-past** at 6, Temporal Queries (both `hld/event_sourcing_cqrs`), **own-write-missing-on-replica** (`hld/scaling_reads_and_writes`) at 10, "Order not found", **restored-key-opens-old-data** (`design_gdpr_erasure_pipeline`) at 12, crypto-shredding, **replay-until-caught-up** (`hld/data_platform_architecture`) at 4, catch-up subscription.

Stills

- 6, Snapshot Pattern: a line of events 0 to 120, saved states at 50 and 100. The part that is read (101 to 120) is coloured, the rest is grey. Below, the same line with no saved state, all coloured.

Page faults

- 10, business logic in handlers: "When replaying events for projection rebuild, the pricing service was called". A projection rebuild does not call `@EventSourcingHandler`. That method runs each time an order is loaded for a command (the comment in 6 says so). Fix the trigger in the story.
- 6, `OrderProjection`: 12 asks for handlers that can get an event twice. Here a second `OrderCreatedEvent` writes the whole row again and sets a shipped order back to `PENDING`. An upsert alone does not help. The version check of 12 does.
- 14: "7-year retention" on the account streams. If events older than 7 years go, an old account loses `AccountOpened` and its first deposits, and no balance can be computed. Fix: keep all events, or keep a snapshot from before the cut.
- 6, table: `sequenceNumber` is "the aggregate's event count so far". Axon counts from 0 (the text above says so), so number 49 means 50 events, and the worst case is 50, not 49.

## fault_tolerance_patterns/fault_tolerance_patterns.md

Clips

- **three-tries-on-each-floor** (A)
  - Heading: 6, Retry Amplification Across a Call Chain
  - Idea: each service in a chain tries three times. One click of a user becomes 27 calls at the lowest one.
  - Rests on: "Every layer that retries multiplies the layer below it, so three polite retries at three layers is a 27x hammer at the bottom."
  - Steps: 1 a chain: user, A, B, C, database. One call goes down, a good answer comes up. 2 the database is slow, the call fails. 3 C tries three times: 3 calls. 4 C gives up, B asks C again, three times: 9. 5 B gives up, A asks again: 27. 6 1,000 users each second: 27,000 calls each second, the database cannot get up. 7 start again: only A may try three times, B and C try once. 8 the database gets 3 calls, not 27.
  - Numbers: 3, 9, 27, 1,000 and 27,000 rps (page).
  - Diagram: none, new. Adds to the table in 6.
  - Same idea: `distributed_system_operational_patterns` 12 (9 calls), `service_mesh_and_service_discovery`, `hld/resilience_patterns`. **retry-storm-with-jitter** there is about the moment of the retries, this one about their number.
- **cold-service-fails-every-test** (B)
  - Heading: 10, Pitfall 6
  - Idea: after a restart the service is slow because its cache is empty. The breaker tests it, finds it slow and sends nothing for a minute, so the cache stays empty.
  - Rests on: "The next 60-second wait sent the downstream no traffic, its caches stayed cold, and the same 10 slow probes reopened the breaker again."
  - Steps: 1 a breaker is open, the service behind it starts again with an empty cache. 2 60 s are over, 10 test calls go in. 3 each takes 3 s, the limit is 2 s: all 10 count as slow. 4 open again, no calls for 60 s. 5 the cache is still empty, 10 slow tests, open again. 6 the ring turns for ever. 7 start again: the tests may take 5 s. 8 they pass, traffic fills the cache, calls get fast.
  - Numbers: 60 s, 10, 3 s, 2 s, 80% (page). 5 s is an example.
  - Diagram: none, new.
  - Same idea: **breaker-opens-and-tests** (`hld/resilience_patterns`) is the normal case, `spring/` Resilience4j.
- Reuse: **breaker-opens-and-tests**, **retry-storm-with-jitter**, **slow-service-takes-all-threads**, **time-budget-shrinks** (all `hld/resilience_patterns`) at 5 and 6, **littles-law-shop** (`hld/capacity_estimation`) at 6, Bulkhead, **idempotency-key-retry** (`hld/api_design`) at 10, Pitfall 1.

Stills

- 6, timeouts: one time bar of 21 s with three calls of 7 s (2 s connect, 5 s read), and the 10 s limit drawn over each call, not over the sum.
- 12, adaptive throttling with K = 2: x is the share that the server refuses, y the share that the client drops. It is 0 up to 50% and then goes up.

Page faults

- 6, first code block and Composing: a failed `charge` gets "the last successful payment" or a default answer as fallback. The shop then believes that this payment went through. 14 says it right: "Payment: no fallback". Both blocks also retry the charge after a timeout with no key, which is Pitfall 1. Fix: use a read call as the example.
- 6, Bulkhead, last part, and 12, sizing: 12 calls at once against 10 threads "rejects about 17%". The same config has a queue of 20, and 12 itself says that up to 30 calls fit. Nothing is refused. 2 calls wait.
- 6, thread pool numbers: 10 threads give 50 rps. The config has `coreThreadPoolSize(5)` and a queue of 20. The Java pool starts threads 6 to 10 only when the queue is full (checked, `FixedThreadPoolBulkhead.java` builds a `ThreadPoolExecutor`). Before that it is 25 rps and up to 800 ms in the queue. Fix: core = max.
- 6 (pitfall-5 case) and 10, Pitfall 5: "the other 180 Tomcat threads are parked on the semaphore". They wait at most `maxWaitDuration`: 100 ms in this config, 0 by default (checked, `BulkheadConfig.java`). A semaphore holds 20 threads and refuses the others, so it does protect the pool. The story needs a long wait time.
- 6, Composing: diagram and comment call `Retry` the outermost. The code puts `Bulkhead` around it. So a permit is held during the waits between the tries too. Name it.
- 14, Results: the error rate falls to the share that needs the failed provider, "because every other path has a fallback". Payment has none and each checkout needs it, so with payment down it is still 100%.

## file_upload_and_media_handling/file_upload_and_media_handling.md

Clips

- **append-only-at-the-right-place** (A)
  - Heading: 6.4
  - Idea: each piece of the file says at which byte it starts. The server takes it only when this is where the file ends now, so a piece sent twice does no harm.
  - Rests on: "A duplicated or reordered `PATCH` is therefore harmless: it is an optimistic-concurrency check on the byte offset."
  - Steps: 1 a file of 100, the server has 0. 2 a piece "from 0, 70 long": stored, the server has 70. 3 the answer gets lost, the phone does not know. 4 it sends "from 0" again: refused, "I have 70", nothing changes. 5 the phone asks "how much do you have?": 70. 6 it sends "from 70, 30 long". 7 the server has 100, the file is complete.
  - Numbers: 100, 70 and 30 (page).
  - Diagram: none, new. The HTTP text stays.
  - Same idea: `design_media_upload_api`, `fastapi/design_file_upload_and_media_api`, `hld/large_blobs_and_media_pipelines`. **big-file-in-parts** there sends numbered parts in any order. This one is for one line of bytes.
- **one-small-picture-fells-every-worker** (B)
  - Heading: 6.6, decompression bombs, and 10, Image header bomb
  - Idea: a file of 60 KB says it is 40,000 by 40,000 pixels. The worker takes memory for all of them and dies, and the job goes to the next worker.
  - Rests on: "the job retried on the next worker, which also died, until the whole pool was down"
  - Steps: 1 a small file, three workers with a memory bar. 2 worker 1 opens it, the picture grows to 6.4 GB, the bar is full, it dies. 3 the job goes back to the queue. 4 worker 2 the same, then worker 3. 5 no worker is left, good pictures wait. 6 start again: the worker reads only the first bytes: 40,000 x 40,000. 7 that is over 40 million, refused, no memory used. 8 the next picture is made.
  - Numbers: 60 KB, 40,000, 6.4 GB, 40 million pixels (page). Three workers are an example.
  - Diagram: none, new.
  - Same idea: **bad-message-steps-aside** (`messaging_patterns`) is the same for a bad message.
- Reuse: **storage-says-it-arrived** and **big-file-in-parts** (`hld/large_blobs_and_media_pipelines`) at 5.1, 5.3 and 5.4, **lease-ends-before-the-job** (`hld/long_running_tasks_and_workflows`) at 6.8, **long-jobs-fill-the-pool** (same page) at 12, last answer, **name-moves-after-the-check** (`backend_security_owasp`) at 6.11.

Stills: none.

Page faults

- 10, "scanned clean", and 12: a 150 MB file passes as clean by default. The page's own scanner sends the file with `INSTREAM`, and by 6.7 `StreamMaxLength` is also 100M, so the answer is "size limit exceeded" and the code returns `ERROR`. The story holds only when clamd reads the file from disk, or when that limit was raised. Say it.
- 5.5: the text says "A 360p rendition can publish first". In the diagram the one "Package" step waits for all three sizes. Fix: package and publish each size.
- 6.1 and 5.4: the client sends a `sha256`. For a multipart upload nobody checks it. `complete` compares only sizes, and the parts use CRC32C. Fix: let the worker compute it.
- 6.10 and 5.2: the sweeper ends an `UPLOADING` row 15 minutes after `expires_at`, "grant expiry". 5.2 says "session idle past limit". No code moves `expires_at` when a new batch of part URLs is given, so a long upload is ended while it runs.
- 6.8: only `SCANNING` has a lease and a way back. A worker that dies in `PROCESSING` leaves the row there, but 5.2 says that each state has an exit on a timer. The worker in 14 skips `PROCESSING`.
- 6.1: the example uploads a HEIC file. The sniffer in 6.6 has no HEIC, so it is refused as `UNKNOWN`.

## graphql/graphql.md

Clips

- **ten-asks-share-one-trip** (A)
  - Heading: 5, N+1 Problem and DataLoader Solution, and 6.2
  - Idea: ten fields each ask for one department. Nobody goes to the database yet. When all have asked, one trip brings all of them, and each gets its own back.
  - Rests on: "This call is deferred — DataLoader batches all pending loads"
  - Steps: 1 a list of 10 users, each needs its department. 2 with no loader: 10 trips to the database, one after the other. 3 start again: each user puts the number of its department in a tray and gets a ticket. 4 all 10 are in, two of them ask for the same number, it is in the tray once. 5 one trip with all numbers. 6 the rows come back in another order. 7 they are put in the order of the tray. 8 each ticket gets its row: 2 trips, not 11.
  - Numbers: 10, 11, 2 (page), 22 ms and 4 ms at 2 ms a trip.
  - Diagram: adds to the flowchart. It shows the two results, not the waiting.
  - Same idea: `spring/` GraphQL, `fastapi/`, `react/` data loading. **n-plus-one-round-trips** (`database/sql_query_optimization`) and **one-query-per-row** (`hld/database_design`) show only the problem and a join.
- Reuse: **stream-kept-until-the-end** (`design_llm_serving_api`) at 6.5 and 10, `@defer` behind a buffering proxy, **offset-page-shifts** (`hld/api_design`) at 12, pagination, **rest-round-trips-add-up** (`hld/api_design`) at 14.

Stills

- 6.3: a tree with 100 children for each node, one row for each level, with the counts 100, 10,000, 1,000,000 and so on. Next to it the query text of five lines. The page has only the numbers.
- 6.5, `@defer`: two time bars. One answer at 310 ms, or three parts at 40, 120 and 310 ms.

Page faults

- 14, last part: the `AppLaunch` query is cached at the CDN for 30 s. It returns the name, the unread count and the feed of one user, and the key is his `userId`. Hardly any request hits the cache, and anyone who sends the same URL gets the data with no login check. Fix: cache only public queries. Also take the user from the token, not from `$userId`.
- 6.4, diagram: "404 PersistedQueryNotFound". Apollo Server answers this with status 200 and an `errors` entry (checked in `internalErrorClasses.ts`), so a client or proxy that waits for a 404 misses it.
- 6.2: the method `load(List<Long> ids)` is never called and returns the rows in any order, the error that the next method avoids ("Must return results in same order as ids"). Fix: delete it.
- 5, Apollo Federation: the diagram sends the request to the three services at once and joins at the end. `orders` needs the user key and `items` needs the order key, so for this query the calls run one after the other. Fix: number the calls.

## grpc_and_protobuf/grpc_and_protobuf.md

Clips

- **old-reader-steps-over-the-new-field** (A)
  - Heading: 5, Protobuf Wire Format
  - Idea: a program reads a message byte by byte. The first byte of each field says its number and how long the value is, so an old program jumps over a field it does not know.
  - Rests on: "old code reading new messages just steps over the additions"
  - Steps: 1 the bytes 0A 05 41 6C 69 63 65 10 1E in a row, a reader at the start. 2 0A: field 1, a length comes next. 3 05: take 5 bytes, "Alice". 4 10: field 2, a number comes next. 5 1E: 30, done. 6 a new sender adds field 3 with a length. 7 the old reader sees "field 3, a length comes next", does not know it, jumps over it and goes on. 8 the wrong way: number 2 is used again for a text. The old reader sees a kind that it does not expect, and the age is gone.
  - Numbers: 9 bytes, tags 0x0A and 0x10 (page). Field 3 is an example.
  - Diagram: adds to the byte picture, which stays.
  - Same idea: `api_contracts_and_schema_governance`, `python/`, `go/`, `llm/` tool schemas. Steps 1 to 5 also serve any page on binary formats.
- **new-pods-get-no-calls** (A)
  - Heading: 10, L4 load balancer pins every RPC to one pod
  - Idea: each client opened one long line to an old pod and sends all calls on it. New pods start, but nobody opens a new line, so they get nothing.
  - Rests on: "The 7 new pods got almost no traffic, because each client had already opened its one long-lived HTTP/2 connection to an old pod and multiplexed every RPC over it; kube-proxy balances connections, not requests."
  - Steps: 1 three pods, six clients, each with one line to a pod. 2 many calls run on each line, the pods get hot. 3 seven new pods start. 4 the calls stay on the old lines, the new pods are idle. 5 the server closes a line after 5 minutes, that client opens a new one and lands on a new pod. 6 one after the other the lines spread. 7 the other way: the client has a line to each pod and sends each call to the next one. 8 all ten pods have the same load.
  - Numbers: 3, 10, 7, 5 minutes (page). Six clients are an example.
  - Diagram: none, new.
  - Same idea: `http_protocols`, `service_mesh_and_service_discovery`, `hld/load_balancing`, `devops/` Kubernetes networking. **long-requests-pile-up** (`hld/load_balancing`) is another cause.
- Reuse: **time-budget-shrinks** (`hld/resilience_patterns`) at 5, Deadline Propagation, **longer-queue-only-later-answers** or **reader-asks-for-three-more** (`async_and_concurrency_patterns`) at 13, back-pressure and `isReady()`.

Stills

- 4.1: four small pictures, one for each mode, with arrows on a time line. It can replace the quadrant chart, which holds two yes or no questions and no values.

Page faults

- 5, Deadline Propagation: "Client does not wait for the full 1000ms". The deadline is one point in time for all. The database had 600 ms left at that point, so B stops at 1,000 ms, the same moment as the client. The gain is that A, B and the database stop work then, not that the client hears earlier. Fix the note and the sentence below.
- 14: "200 KB JSON to 34 KB protobuf (83% reduction)" does not fit the message shown. One `PricePoint` has two doubles of 9 bytes each, a symbol of 6 and a volume of 4, about 30 bytes. The same in JSON is about 60. So the gain is near 50%, about 100 KB and 5 MB/s.
- 6.3: `RetryInterceptor` retries nothing, it only passes the call on. Fix: remove it and show the service config that 12 describes.
- 6.2: `listUsers` does not stop when the client leaves. It runs over all rows, skips `onNext`, and then calls `onCompleted`. It also never checks `isReady()`, which 13 asks for. So it is the error of the third pitfall in 10.
- 12, retries: `DEADLINE_EXCEEDED` is given as a code to retry. When the client's own deadline is over there is no time left for a second try.

## grpc_and_protobuf/connect_and_browser_rpc.md

Clips

- **last-line-the-browser-cannot-see** (A)
  - Heading: 5, Before and After
  - Idea: gRPC says at the very end, after the data, if the call worked. A browser gets the data but never this last line. gRPC-Web and Connect put it where the browser can read it.
  - Rests on: "A browser can receive the DATA frames but never sees whether the call actually succeeded."
  - Steps: 1 a server, a browser, a line between them. 2 the head comes: 200. 3 the data comes. 4 the last line comes, "failed". It stops at the edge of the browser. 5 the page thinks all is well. 6 gRPC-Web: a helper in the middle packs the last line into the data, now it is read. 7 Connect: the server itself puts it in the status, 503, or for a stream in a last message. 8 no helper is needed.
  - Numbers: 200, 503 (page).
  - Diagram: adds to the two flowcharts. They show the boxes, not the order.
  - Same idea: the parent page, 10 "gRPC-Web vs gRPC" and 12. `react/` and `frontend_platform/` pages on fetching.
- **answer-waits-until-the-upload-ends** (B)
  - Heading: 4.2
  - Idea: in a browser the answer can start only when the request is fully sent. Two programs outside a browser talk at the same time.
  - Rests on: "the response does not start arriving until the request body finishes, even if the server would have replied sooner"
  - Steps: 1 two rows, a Go client and a browser, each with a server. 2 both send message 1. 3 the server answers message 1. 4 the Go client gets it at once. 5 in the browser the answer waits at the door. 6 messages 2 and 3 go out, the answer still waits. 7 the browser ends its sending. 8 all answers come together: no talk in both directions.
  - Numbers: three messages are an example.
  - Diagram: none, new.
  - Same idea: `websockets_and_sse`, `frontend_platform/` fetch streams.

Stills: none.

Page faults

- 12, "What happens if a Connect client calls a plain gRPC server?": `connect-es` with `createGrpcWebTransport` "at an existing, unmodified gRPC server works with no server-side change". That is wrong. This client speaks gRPC-Web, and a plain gRPC server does not know it. The table in 4.1 and the Envoy answer in 12 say so. Fix: name `connect-go` with the gRPC option, or the Node gRPC transport.
- 6.2, 6.5 and 14: Envoy also did CORS. The Connect server in 6.2 has none, so a dashboard on another origin gets its first request refused. Fix: add a CORS handler and say that this work moves to the server.
- 6.4: "not a hypothetical", but the log does not fit the page. The file in 6.1 has no field 2 and no `email`, and line 8 is not the `name` field. Also with the rule set `FILE` a deleted field fails even when it is reserved. The text in 12 says "deleting a field without reserving it".
- 6.5: the `envoy.filters.http.router` filter has no `typed_config`. Current Envoy refuses such a filter (from memory).

## http_protocols/http_protocols.md

Clips

- **one-lost-packet-stops-every-answer** (A)
  - Heading: 12, head-of-line blocking (marker at 2, Key insight)
  - Idea: with HTTP/2 all answers share one line of packets. One is lost, and all that came after it waits, also the packets of other answers. With HTTP/3 only the answer with the hole waits.
  - Rests on: "All HTTP/2 streams stall, even those whose data arrived successfully."
  - Steps: 1 three answers, each with its colour, cut into packets on one line. 2 the packets arrive and go up to the page. 3 a blue packet is lost. 4 red and green packets come in behind it, but the line gives nothing out of order: they wait. 5 the blue one is sent again, all go up together. 6 HTTP/3: the same line, the same loss. 7 each answer has its own order: red and green go up at once. 8 only blue waits.
  - Numbers: three answers are an example.
  - Diagram: none, new.
  - Same idea: `tcp_ip_deep_dive`, `udp_and_quic`, `frontend_platform/` network pages. One clip for all.
- **cancelled-request-still-runs** (A)
  - Heading: 6.6
  - Idea: a client opens a request and cancels it at once. The counter of open requests goes back to zero, but the server has started the work. So the limit never says stop.
  - Rests on: "The stream limit counts protocol state; the attack lives in the work the reset does not cancel."
  - Steps: 1 a server with a counter "open 0 of 100" and a room of workers. 2 a request comes: open 1, a worker starts, 50 ms. 3 the client cancels: open 0, the worker goes on. 4 again and again: the counter goes 1, 0, 1, 0, the room fills. 5 500 workers run, the counter says 0. 6 other users find no worker. 7 the fix: count the workers of this line, and the cancels. 8 too many: close the line.
  - Numbers: 100, 50 ms, 10,000 a second, 500 (page).
  - Diagram: replaces the "protocol view, backend view" picture when all numbers are in.
  - Same idea: MadeYouReset is the same with the server as the one that cancels.
- **second-time-only-the-number** (B)
  - Heading: 5, HPACK Header Compression
  - Idea: the first request sends the long login line and both sides write it in a list. After that only its place in the list is sent.
  - Rests on: "sent in full on request 1 and added to the table, then referenced by a 2-byte index on every request after"
  - Steps: 1 a client and a server, each with an empty list. 2 request 1 goes out with a long login text. 3 both write it at place 62. 4 request 2: only "62" goes out. 5 the server looks at place 62 and has the full text. 6 request 3 the same. 7 a new header comes in, the list moves: the old one is now 63. 8 on a new line both lists are empty again.
  - Numbers: 61 fixed entries, 400 to 800 against 30 to 50 bytes (page). Place 62 comes from the 61.
  - Diagram: adds to the flowchart.
  - Same idea: none found.
- **trips-before-the-first-byte** (B)
  - Heading: 5, TLS 1.2 vs TLS 1.3 (marker at 14)
  - Idea: three phones ask the same far server. One needs four trips for the first answer, one three, one two.
  - Rests on: "TLS 1.3 collapses the handshake from 2 RTTs to 1 by folding the key exchange into the first ClientHello/ServerHello pair"
  - Steps: 1 three rows, one clock, 150 ms a trip. 2 all make the TCP trip: 150. 3 the old one asks "which keys?", the new one sends its key with the first letter. 4 at 300 the new one is ready, the old one makes one more trip. 5 the third one was here before: it sends its question with the first letter. 6 the answers: 300, 450 and 600 ms. 7 a thief sends a copy of the third one's first letter again: the server may do it twice.
  - Numbers: 150 ms, 450, 600 (14). 300 for the third is one trip more than the page says, see the fault below.
  - Diagram: adds to the three sequence diagrams.
  - Same idea: `transport_security_frontier`, `udp_and_quic` (0-RTT), `hld/networking` pages. **rest-round-trips-add-up** (`hld/api_design`) counts requests, not handshakes.
- Reuse: **new-pods-get-no-calls** (`grpc_and_protobuf`) at 10, load balancers, **tcp-congestion-window** (made, `tcp_ip_deep_dive`) at 14, cold windows, **missed-messages-after-reconnect** (`hld/realtime_updates`) at 12, long polling, **full-queue-slows-the-sender** (`hld/resilience_patterns`) at 12, flow control.

Stills: none.

Page faults

- 14: "only 6 of the 8 requests fit in the first wave". The capture says 6 requests go to `api.example.com` and 2 to `cdn.example.com`, and the limit of 6 is per domain. So all 8 fit, there is no second wave, and "before" is 600 ms, not 750. HTTP/2 also needs two connections here. Fix: put all 8 on one domain.
- 14: "Warm start once TLS 1.3 0-RTT resumption applies: 450ms to 150ms, the TCP handshake alone". The 450 counts the trip of the request itself, the 150 does not. With 0-RTT it is TCP plus one trip, 300 ms.
- 6.3 and 12, ALPN: "to negotiate HTTP/1.1 vs HTTP/2 vs HTTP/3 in a single TLS handshake". A TLS handshake over TCP cannot lead to HTTP/3, which runs over UDP. A client learns of it by the `Alt-Svc` header or a DNS record. The page never names `Alt-Svc`.
- 6.3, diagram: "ServerHello, ALPN selects h2 ... before either side has exchanged a single encrypted byte". In TLS 1.3 the choice comes in `EncryptedExtensions`, which is encrypted (RFC 8446, 4.3.1).
- 5, first diagram: HTTP/2 "Stream 1, 2, 3". A client opens only odd streams: 1, 3, 5 (RFC 9113, 5.1.1).
- 7, Spring code: `'"' + product.getVersion() + '"'` uses char signs. If the version is a number, as with JPA `@Version`, this adds the numbers and does not compile. Fix: use strings.

## http_protocols/transport_security_frontier.md

Clips

- **name-in-the-inner-envelope** (A)
  - Heading: 5, ECH outer/inner ClientHello, and 12, encrypted DNS
  - Idea: a browser asks for a secret site. It puts the real name in a closed envelope and writes a harmless name outside. But first it asks DNS for the key, and an open question there gives the name away.
  - Rests on: "Without encrypted DNS, the query fetching the ECH config leaks the same hostname ECH is trying to hide."
  - Steps: 1 a browser, a server, a watcher on the line. 2 today: the first letter carries the site name in the open, the watcher reads it. 3 with ECH: the browser asks DNS for the key of the site. 4 it closes the real name in an envelope and writes "cloudflare-ech.com" on it. 5 the watcher reads only that. 6 the server opens it with its key and finds the real name. 7 go back to step 3: the DNS question was open, the watcher read the name there. 8 with the DNS question closed too, he sees only an address and a harmless name.
  - Numbers: none. The outer name is from the page.
  - Diagram: adds to the flowchart, which has no DNS step.
  - Same idea: `backend_security_owasp`, `osi_model_and_networking` (SNI), `devops/` DNS.
- **reader-stops-after-the-first-packet** (B)
  - Heading: 5, ClientHello exceeds one TCP segment, and 10
  - Idea: the first letter of a connection got too big for one packet. A box in the middle reads only the first packet and waits for an end that is already there.
  - Rests on: "either hangs waiting for a completion that already arrived"
  - Steps: 1 a phone, a box in the middle, a server. 2 the old first letter, 300 bytes, one packet: read, passed on. 3 the new key of 1,216 bytes is added. 4 the letter is cut into two packets. 5 the box reads packet 1, looks for the end, does not find it. 6 packet 2 lies next to it, not read. 7 the phone waits, then the line breaks: no message says why. 8 a mended box puts both together and passes them on.
  - Numbers: 200 to 300, 1,216, 1,460 bytes (page).
  - Diagram: replaces the third picture when the byte counts are in.
  - Same idea: `tcp_ip_deep_dive`, one read is not one message.
- **both-locks-must-break** (B)
  - Heading: 4.1, with 3, harvest now decrypt later
  - Idea: a thief records a closed letter today and waits years for a better machine. With two locks of different kinds the new machine opens only one.
  - Rests on: "Either component failing alone leaves the other standing; both would need to fail for the session to be compromised."
  - Steps: 1 a letter with the old lock goes by, a thief stores a copy. 2 years go by. 3 a new machine opens the old lock: the letter is read. 4 start again with two locks, the thief stores a copy. 5 the new machine opens the old lock, the second holds. 6 the other case: somebody finds an error in the new lock. 7 the old one holds. 8 only with both open is the letter read.
  - Numbers: none.
  - Diagram: adds to the sequence diagram.
  - Same idea: `fintech/` or `cs_fundamentals/` pages on keys. None found in the lists so far.
- **two-roads-at-the-same-time** (B)
  - Heading: 4.3
  - Idea: a phone moves its download from Wi-Fi to the mobile net. This is one road at a time. With multipath both roads carry packets at once, each at its own speed.
  - Rests on: "using two (or more) paths **simultaneously** for the same connection, each with its own congestion-control state"
  - Steps: 1 a phone, two roads to a server, one connection number. 2 packets run on Wi-Fi. 3 Wi-Fi fades, the packets change to the mobile net, the number stays. 4 start again with multipath: both sides say "I can". 5 packets run on both roads. 6 a loss on Wi-Fi slows only that road. 7 Wi-Fi goes away, the other road carries on with no stop.
  - Numbers: none.
  - Diagram: none, new.
  - Same idea: **phone-changes-network** (`hld/load_balancing`) is steps 1 to 3. Use it on `udp_and_quic`.

Stills

- 4.5: four bars, one below the other: 398, 200, 100 and 47 days, with the dates. The table stays.

Page faults

- 6.3: `tune.bufsize 4096` is shown as too small for a first letter of 1.6 KB. 4,096 is more than twice that, so this example does not break. "left at an old, small default" is also wrong, the HAProxy default is 16,384 (checked in its `configuration.txt`). Fix: use a real case from tldr.fail.
- 4.1: "the hybrid is only as weak as its weakest *proven-broken* component". It is the other way round: it is as strong as the stronger part, as the last line of 4.1 says.
- 12, checking a server: the command offers only `X25519MLKEM768`, so the text "if the connection falls back to a classical-only group" cannot happen. It fails. For a fallback test offer both, as 6.1 does.
- 4.4: ML-DSA signatures are "roughly an order of magnitude larger" than P-256 ones of "under 100 bytes". The smallest is 2,420 bytes (FIPS 204), more than 30 times as large.

## kafka_deep_dive/kafka_deep_dive.md

Clips

- **result-and-bookmark-in-one-commit** (A)
  - Heading: 5, Exactly-Once Semantics, and 14
  - Idea: a program reads a message, writes a result, and moves its bookmark. The result and the bookmark become valid together, or neither does.
  - Rests on: "This atomically commits both the result and the offset."
  - Steps: 1 an input line with a bookmark at 40, an output line. 2 the program reads 40 to 42 and writes three results, still grey. 3 it adds "bookmark to 43", also grey. 4 commit: a mark is written, all turn solid at once. 5 the next three: results grey, the program dies. 6 the bookmark still says 43. 7 a new program starts, the grey results are crossed out, readers skip them. 8 it reads 43 to 45 again, commit: each result counts once. 9 a mail sent in step 5 went out twice, the commit does not cover it.
  - Numbers: 40 to 45 are an example.
  - Diagram: adds to the sequence diagram in 5, which has no crash and no bookmark.
  - Same idea: `spring/spring_messaging`, `technologies/` Flink. **crash-before-offset-saved** (`hld/message_queues`) repairs it with a table of done numbers. **marker-saves-every-state** (`hld/stream_processing`) does it with snapshots.
- **more-lines-split-one-customer** (A)
  - Heading: 10, Pitfall 1, last paragraph
  - Idea: the key picks the line by "hash modulo number of lines". Add lines, and the same customer goes to another line while his old messages still wait in the first.
  - Rests on: "Increasing partitions later rehashes keys to different partitions, which breaks per-key ordering"
  - Steps: 1 four lines, a customer with hash 46 goes to line 2. 2 his messages 1 and 2 wait there. 3 four more lines are added, no old message moves. 4 message 3 of the same customer goes to line 6. 5 line 6 is empty, its reader takes message 3 at once. 6 only later message 1 and 2 are read: wrong order. 7 the other way: all lines there from the start, more readers are added later. 8 or: a new topic, read the old one to its end, then switch.
  - Numbers: 4 and 8 lines, a hash of 46 gives line 2 and then line 6. An example.
  - Diagram: none, new.
  - Same idea: **same-key-same-partition** (`hld/message_queues`) is the rule, **one-more-shard-moves-most-keys** (`database/sharding_and_partitioning`) moves the data too. Here the old data stays.
- **many-workers-on-one-line** (B)
  - Heading: 4, Consumer Groups vs Share Groups
  - Idea: in a share group each message is lent to a worker for 30 seconds. If it does not come back in time, another worker gets it.
  - Rests on: "the broker hands out individual records under a lock and each is acknowledged separately"
  - Steps: 1 one line, one reader: long job 1 holds up 2, 3 and 4. 2 a share group: four workers on the same line, each gets one message with a clock of 30 s. 3 worker 2 is done first: accepted, it takes the next. 4 worker 1 says "not now": the message goes to another worker. 5 worker 3 is slow, its clock runs out, worker 4 gets the same message: done twice. 6 worker 3 could have asked for more time. 7 a message fails five times: put aside, the line goes on. 8 the order is gone.
  - Numbers: 30 s, 5 tries (page).
  - Diagram: none, new. The table stays.
  - Same idea: **skip-locked-workers** and **lease-brings-the-job-back** (`database/design_job_queue_on_postgres`), `rabbitmq_deep_dive`, SQS visibility time.
- Reuse at once, all `hld`: **slow-copy-leaves-the-group** (`design_distributed_message_queue`) at 4 `acks=all` and Pitfall 6, **log-keeps-the-last-value** and **rebalance-stops-the-group** (same page) at 5 and 4, **more-consumers-than-partitions**, **crash-before-offset-saved**, **same-key-same-partition** (`message_queues`) at 10 and 5, **idempotency-key-retry** (`api_design`) at 12 `enable.idempotence`, **burst-waits-in-the-queue** (`scaling_reads_and_writes`) at Pitfall 7.

Stills

- 4, Tiered storage: two bars to scale, 1.17 PB on three brokers, against 13 TB on brokers and 389 TB in the object store, with the reader that goes back in time.

Page faults

- 14, consume and produce loop: after `abortTransaction()` the comment says "records will be reprocessed from last committed offset". They are not. The consumer has moved on in memory, the next `poll` gives the next records, and the next commit skips the failed ones. So trades are lost with no error. Fix: seek back to the committed offsets, as the Kafka example `ExactlyOnceMessageProcessor` does.
- 14, sequence diagram: the audit row is written after `commitTx`. A crash between the two leaves no audit row, and the offsets are already saved, so nothing repeats it. The text says "a crash at any point before commitTx" only. Fix: write the audit row first, or read `orders.approved` with a second consumer.
- 6, Poll Loop: `finally` calls `commitSync()`. When `processOrder` throws an error that is not `NonRetryableException`, this commits the whole batch, also the records not yet done. Fix: commit in `finally` only what was processed.
- 10, Pitfall 2: the error was "caught and logged". With `commitSync()` after the batch the record is lost in the same way. The fix is the dead letter topic from section 6. Also auto-commit runs inside `poll`, not on its own timer.
- 10, Pitfall 4: "50 enterprise accounts. All ... events hashed to 3 partitions". 50 random UUIDs spread over nearly all of 12 partitions. Fix: a few very large accounts.
- 10, Pitfall 7: the pitfall says the systems served "6-hour-old state". Its own sum gives a delay of 2,500 s, 42 minutes. The second is near the truth, since the consumers never stopped.
- 4, share consumer code: `acknowledge()` needs `share.acknowledgement.mode=explicit`. The default is implicit, so this code fails (checked in `KafkaShareConsumer`).

## latency_budgets_and_slo_math/latency_budgets_and_slo_math.md

Clips

- **rare-miss-decides-the-p99** (A)
  - Heading: 10, A 95% cache hit rate did nothing for p99 (marker at 12, same question)
  - Idea: a cache makes 95 of 100 requests fast. Put all 100 in a row by time, and place 99 is still one of the five slow ones.
  - Rests on: "at a 95% hit rate the 99th percentile request is a miss by definition"
  - Steps: 1 100 requests as bars, sorted by time, a flag at place 99. 2 a cache is added: bar after bar gets short. 3 95 are short, 5 stay long. 4 they are sorted again, the flag at place 99 stands on a long bar. 5 the mean falls from 180 to 22 ms, the flag does not move. 6 more hits: 97, 98, the flag still stands on a long bar. 7 99 and more: the flag drops. 8 or: make the slow way itself shorter, all five get shorter and the flag with them.
  - Numbers: 95%, 180, 22 and 840 ms (page).
  - Diagram: none, new.
  - Same idea: `caching_strategies_deep_dive`, `hld/caching`, `database/database_caching_patterns`, `performance_engineering_method`.
- **one-bad-pod-lost-in-the-average** (A)
  - Heading: 6.6, and 10, Averaged the p99s across 80 instances
  - Idea: each server gives its own p99, and the board shows the average of these. One server that answers in 11 seconds is lost in it. Put all requests in one heap first and it shows.
  - Rests on: "once more than 1% of traffic is slow the 99th percentile sits inside the bad pod by construction"
  - Steps: 1 eighty servers, each with a small heap of request times. 2 each gives one number. 3 79 give about 150 ms, one gives 11 s. 4 the average: 290 ms, the board is green. 5 go back: pour all heaps into one, sorted into boxes by time. 6 count from the slow end to 1 in 100. 7 the mark lies in the box of the bad server: 10.9 s, the board is red. 8 or only count: how many were under the limit, of how many. This adds up over all servers.
  - Numbers: 80, 11 s, 1.25%, 290 ms, 10.9 s (page). 150 for the others comes from 290 times 80 minus 11,000, over 79.
  - Diagram: none, new. The PromQL stays.
  - Same idea: `observability_and_monitoring`, `benchmarking_methodology`, `tail_latency_and_fan_out`, `devops/sre_principles_and_slos`.
- Reuse: **time-budget-shrinks** (`hld/resilience_patterns`) at 6.3, **slowest-shard-decides** (`hld/database_sharding`) at 5.3 and 10, fan-out, **slow-service-takes-all-threads** (`hld/resilience_patterns`) at 10, every timeout was 30 seconds, **three-tries-on-each-floor** (`fault_tolerance_patterns`) at 10, retries, **caller-gives-up-before-the-last-try** (`api_gateway_patterns`) at 6.4, **trips-before-the-first-byte** (`http_protocols`) at 6.2.

Stills

- 6.1 and 14: one bar of 200 ms with the line items as blocks, pricing and Redis plus Postgres as two rows at the same place. The Sankey in 5.2 shows no order and no parallel work, so the bar can replace it.
- 14: three bars below each other, 497, 188.6 and 143.6 ms, with the line of 200.

Page faults

- 14, Context: 91.2% good against a goal of 99.5% burns the budget 8.8 / 0.5 = 17.6 times too fast. A budget of 30 days is gone in 1.7 days, not "the first four days". Result: 99.71% uses 0.29 / 0.5 = 58% of it, not "about 40%".
- 14, Step 3: auth is called "the single largest saving", 84 to 1.4 ms. Pricing and inventory go from 209 to 60, which is 149 ms.
- 14, Lever 2: "Elasticsearch, pricing and inventory had no data dependency on each other". A few lines later both need the ids from Elasticsearch. The comment "three independent calls" in the code has the same error.
- 6.6 and 12: 9,900 requests at 10 ms and 100 at 10 s, "p99 = 10,000 ms". Place 9,900 of 10,000 is still a fast one, so p99 is 10 ms by the usual count. Fix: 9,800 and 200.
- 6.4: "8 + 12 + max(35, 45) = 65 ms". By 6.1 Redis and Postgres are one branch and pricing is the other: 8 + max(12 + 35, 45) = 55 ms.
- 10, FIXED yaml: "derived from the 200ms budget", but the wait for a connection is 2,000 ms and `connectTimeout` is 1,000 ms, many times the whole budget. 12 says to set it "to fit the hop budget". The lowest value Hikari takes is 250 ms, so the hop needs its own time limit around it.

## load_and_performance_testing/load_and_performance_testing.md

Clips

- **tester-waits-with-the-server** (A)
  - Heading: 6, Percentile Analysis, coordinated omission (marker at 12)
  - Idea: a test program with fixed users sends the next request only when the answer is back. When the server gets slow, the test gets slow too, and the bad time is hardly measured.
  - Rests on: "the moment the server slows down the test quietly stops testing the load you asked for"
  - Steps: 1 two rows, one server each, a goal of 1,000 a second. Top: 50 users that wait. Bottom: a clock that sends all the time. 2 the server answers in 50 ms: both send 1,000. 3 the server gets slow, 450 ms. 4 top: all 50 users stand and wait, only 111 a second go out. 5 bottom: requests keep coming, a line grows in front of the server. 6 the server is quick again. 7 the results: top has few slow points, p99 looks good. 8 bottom has all that waited, p99 is bad, as in real life.
  - Numbers: 50, 50 ms, 450 ms, 1,000, 111 (page).
  - Diagram: none, new. The table stays.
  - Same idea: `benchmarking_methodology`, `tail_latency_and_fan_out`, `workload_characterization_and_load_modelling`, `java/` and `go/` benchmark pages. One clip for all.
- **test-with-fifty-keys-spares-the-database** (B)
  - Heading: 12, unrealistic cache hit rate
  - Idea: a test asks for the same 50 products again and again. The cache soon has all of them, and the database gets nothing to do. Real users ask for a million.
  - Rests on: "The test then reports excellent p99 latency and low DB load, but production sees 20-30% of requests fall through to Postgres"
  - Steps: 1 requests, a cache, a database with room for a few at a time. 2 the test sends 50 keys, the first round goes to the database. 3 from round two on all come from the cache. 4 the report is green. 5 real traffic: many keys, some asked often, most only once. 6 one in four goes past the cache. 7 the database line gets long, all wait. 8 a test with real keys shows it before the start.
  - Numbers: 50, 98 to 99%, 70 to 80% (page).
  - Diagram: none, new.
  - Same idea: `workload_characterization_and_load_modelling` (key skew).
- Reuse: **littles-law-shop** (`hld/capacity_estimation`) at 12, Little's Law, **pool-serves-in-waves** (`connection_pooling_deep_dive`) at 12, last answer, **stacks-become-a-flame-graph** (`hld/observability`) at 12, flame graph.

Stills

- 4: six small curves of load over time, one for each test type: ramp, past the limit, long and flat, spike, flat with big data, ramp until it breaks. The table has only words.

Page faults

- 14: the new query takes 240 ms on average at 500 requests a second. That needs 120 connections at once, so hundreds of requests wait, not "8", and p99 does not stay at 2.8 s in a test with a fixed rate. Fix: lower the query time or say that the test used fixed users.
- 6: the first k6 script uses `stages` with fixed users, the model that the same section warns against and 13 forbids ("Always use constant arrival rate scenarios"). Its limits on p99 then have the fault that the page explains. Fix: `ramping-arrival-rate`.
- 6: `SET log_min_duration_statement = 100;` changes only the own session, so the queries of the service are not logged. Fix: `ALTER SYSTEM SET` and a reload.
- 10, "Testing without warmup": the fix is "run a 2-minute ramp-up", but in k6 the ramp counts in the results too. The next sentence is the real fix, two scenarios.

## messaging_patterns/messaging_patterns.md

Clips

- **bad-message-steps-aside** (A)
  - Heading: 4, Dead letter queue strategies (marker at 12, poison pill)
  - Idea: one broken message stands at the front of the line. It fails each time, and all good messages behind it wait. After a few tries it is put in a side box and the line moves.
  - Rests on: "once retries are exhausted the message moves to the DLQ instead of blocking healthy messages queued behind it"
  - Steps: 1 a line of messages, one worker, number 3 is broken. 2 1 and 2 are done. 3 number 3 fails. 4 the worker waits 1 s, tries again, fails, waits 2 s, 4 s, 8 s: the line behind it grows. 5 after four tries, 15 s, it goes into the side box with a note why. 6 the worker takes 4, 5 and 6 at once. 7 a second broken one: its error can never go away, so it goes aside after the first try. 8 a person mends the cause and sends the box back in small groups.
  - Numbers: 1, 2, 4, 8 s, 15 s, 4 tries (page).
  - Diagram: adds to the state diagram, which has one message and no line.
  - Same idea: `kafka_deep_dive`, `rabbitmq_deep_dive`, `file_upload_and_media_handling` (one-small-picture-fells-every-worker), `spring/spring_messaging`, `event_driven_fundamentals`.
- Reuse: **outbox-one-transaction** (`hld/distributed_transactions`) at 5, Outbox, **second-relay-overtakes-the-first** (`design_event_driven_order_system`) at 6, relay, **crash-before-offset-saved** (`hld/message_queues`) at 5, Inbox, and 14, **readers-first-or-writers-first** (`api_contracts_and_schema_governance`) at 6, Avro, **burst-waits-in-the-queue** (`hld/scaling_reads_and_writes`) at 5, relay ceiling, **retry-storm-with-jitter** (`hld/resilience_patterns`) at 4, jitter, **full-copy-or-only-the-number** (`event_driven_fundamentals`) at 12, claim check, **many-workers-on-one-line** (`kafka_deep_dive`) at 10, share group, **replication-slot-fills-disk** (`database/postgresql_internals`) at 12, Debezium slot.

Stills: none.

Page faults

- 6, relay and inbox do not fit: the relay sends no `messageId` header, so the consumer uses `topic-partition-offset`. When the relay dies after the send and before its commit, it sends the event again, at a new offset. The inbox takes it as new and the stock is taken twice. Fix: send the outbox `id` as the header. Debezium sends it as `id`, not `messageId`.
- 5, relay ceiling: "batch size divided by its poll interval, nothing else". The code in 6 waits for each send with `.get()`, and `fixedDelay` starts after the run ends. With 5 ms for a send, 100 rows take 0.5 s plus 0.5 s pause: 100 a second, not 200. Fix: send all, then wait for all.
- 6, relay: when one send fails, the loop goes on with the next rows. A later event of the same order then goes out first, although the comment says "same partition = ordered". Fix: stop, or skip the rest of that order. The text speaks of `FOR UPDATE SKIP LOCKED`, the code has no lock, so two instances send the same rows.
- 6, Debezium: the topic is `${routedByValue}-events` with the value "Order", so `Order-events`. The consumer and the relay use `order-events`. Names in Kafka differ by case.
- 12, hot partition: "the order ID combined with an event sequence number modulo 4" puts the events of one order on four partitions, so even one order has no order. The hot thing in the example is a customer. Fix: customer id plus hash of the order id modulo 4.
- 12, orphaned blobs: "uploading the blob inside the same outbox transaction". An upload to S3 cannot be part of a database transaction. Fix: remove it, the lifecycle rule is the answer.

## microservices_fundamentals/microservices_fundamentals.md

Clips: no new one. The page is an overview, and other pages own each moving part.

- Reuse: **rollback-stops-at-the-network** (`design_microservices_migration`) at 6, Distributed Transaction Problem, **saga-undoes-backwards** and **outbox-one-transaction** (`hld/distributed_transactions`) at 6 and 12, **old-system-loses-one-route-at-a-time** (`hld/system_migrations`) at 4, Strangler Fig, **four-calls-or-one-page-call** (`api_gateway_patterns`) at 10, Chatty Services, **one-number-through-all-services** (`hld/observability`) at 10, Missing Correlation IDs, **slow-service-takes-all-threads** (`hld/resilience_patterns`) at 10, Distributed Monolith.

Stills

- 10, availability: ten gates in a row, each with 99.9%. Below them a bar that gets shorter at each gate: 99.9, 99.7 after 3, 99.5 after 5, 99.0 after 10, with the hours down in a year, 8.8 to 87.

Page faults

- 6, `placeOrder`: it takes the money first and saves the order after that. If the save fails, the customer has paid and there is no order, and nothing gives the money or the stock back. It also publishes the event after the save, which is the loss that the outbox section below warns of. Fix: save the order as pending with an outbox row, then charge.
- 6 against the next diagram: the code pays and then saves. The diagram says "Order saved, committed" and then "Payment Service fails". Fix: one order for both.
- 14: the stock is reserved by the `order.placed` event, after the payment. Section 6 says that the reservation is synchronous, "need confirmation before proceeding". With the event a paid order can find no stock. Fix: say which one, and what happens when there is none.
- 14, diagram: there is no arrow from Order to Payment. The text says that Order calls Payment synchronously.

## modular_monolith_and_service_boundaries/modular_monolith_and_service_boundaries.md

Clips

- **commits-show-the-real-walls** (B)
  - Heading: 6.6, change coupling (marker at 5.5, matrix)
  - Idea: the plan shows six rooms. Each commit lights the rooms that it changed. After six months two rooms have lit up together so often that the wall between them is in the wrong place.
  - Rests on: "Package diagrams show intended structure. Version control shows actual coupling."
  - Steps: 1 six folders as rooms. 2 a commit lights orders and billing: one line between them. 3 a commit lights only catalog: no line. 4 many commits pass, lines get thicker. 5 count: orders and billing 212, billing and customers 171, orders and inventory 148, catalog and customers 0. 6 a thick line: find the thing that both share. 7 it moves to one owner, new commits light one room.
  - Numbers: 5.5 (the page says they are an example).
  - Diagram: adds to the matrix.
- **same-door-new-house** (B)
  - Heading: 6.8, Extraction, step by step
  - Idea: the callers knock at one door the whole time. Behind the door the module moves out of the big program in small steps, and until the data moves it can come back.
  - Rests on: "Step 4 swaps the in-process implementation of the same Java interface for an HTTP or gRPC client, so callers do not change."
  - Steps: 1 callers, one door, the module inside with its own tables. 2 a second way is built behind the door, to a new service. 3 a copy of the calls goes there, the answers are compared. 4 1%, then 10%, then 100% go the new way. 5 an error: the switch goes back, callers see nothing. 6 the data moves to its own database. 7 after a month end the old code is removed.
  - Numbers: 1, 10, 100% (page).
  - Diagram: adds to 5.4.
  - Same idea: **old-system-loses-one-route-at-a-time** (`hld/system_migrations`), which moves a route at a gateway. If one clip is enough, use that one.
- Reuse: **outbox-one-transaction** (`hld/distributed_transactions`) at 6.5, **one-query-per-row** (`hld/database_design`) at 6.4, **slow-service-takes-all-threads** (`hld/resilience_patterns`) at 10.4.

Stills: none. The page has the matrix, the map and the path. The quadrant chart in 5.1 is correct.

Page faults

- 5.2: billing listens to `OrderPlaced` and orders listens to `InvoicePaid`, "without a cycle". In 6.1 both event classes are in the publisher's `api` package, so billing imports orders and orders imports billing. The cycle rule in 6.2 (`slices` over the first package level) would fail. Fix: one direction only, or the event types in a neutral package.
- 5.2 against 6.4: the code in orders calls `billingApi.findByOrders`, but the map has no arrow from orders to billing.
- 4.3 and 12, shared transaction: "One process and one database make it possible to commit changes in two modules atomically". With one role and one pool for each module (6.3) the two modules use two connections, so one local transaction cannot hold both. Fix: say that the separate pools remove this choice.
- 6.8: step 4 gives the new service "the schema's only write role", and step 5 still sends up to 99% of the traffic through the old code and calls the flag "the rollback". The old code can then not write. Fix: move the write role after 100%.
- 14: "9 of the 25 planned services involved", and the 25 "were merged into 9 modules wherever co-change exceeded 30%". Merging nine services with each other leaves at least 17 modules, not 9. Fix one of the numbers.

## multi_tenancy_and_isolation/multi_tenancy_and_isolation.md

Clips

- **name-tag-left-on-the-worker** (A)
  - Heading: 6.2, the `ThreadLocal` tenant context (markers at 10 and 12)
  - Idea: a worker serves many companies. It keeps the name tag of the last one, because nobody took it off. The next company gets the other company's report, and nothing shows an error.
  - Rests on: "it returns whatever the LAST task that ran on that specific reused"
  - Steps: 1 eight workers, each with a place for a name tag. 2 a job for X: worker 3 puts on tag X. 3 the job breaks, the tag stays on. 4 company A sends a request, its own thread has tag A. 5 the job goes to worker 3, tag A does not go with it. 6 worker 3 reads its tag: X. It fetches the report of X. 7 A sees the data of X, answer 200, no alarm. 8 the mended way: the tag travels with the job, and falls off when the job ends.
  - Numbers: 8 workers, worker 3 (page).
  - Diagram: adds to the code. The sequence chart in 5 shows only the good way.
  - Same idea: **setting-stays-on-the-connection** (`database/connection_pool_management`) is the same fault on a database connection. `java/concurrency` and `spring/` pages on `ThreadLocal` can use this one.
- **each-company-takes-a-turn** (A)
  - Heading: 6.9, fair queueing (marker at 8 and 12)
  - Idea: 500 jobs of A stand in one line, the one job of B is behind them all. With one line for each company, the worker takes from each in turn, and B is served next.
  - Rests on: "a burst of 500 requests from tenant A does not push"
  - Steps: 1 one line, A puts in 500. 2 B comes with one job and is number 501. 3 the worker takes A, A, A, B waits. 4 the same again with one line for each. 5 the worker takes A, then B: B is done. 6 a company with weight 4 gets four turns, one with weight 1 gets one. 7 B has nothing more: its turn goes to A, no worker stands idle.
  - Numbers: 500 and 1, weights 1, 4, 8 (page).
  - Diagram: adds to the fourth diagram in 5.
  - Same idea: `serving_ai_workloads` 4.3, `devops/` (API priority and fairness), `hld/rate_limiting`.
- Reuse: **shuffle-shard-bad-tenant** (`hld/cell_based_architecture`) at 6.7, **move-tenant-four-steps** (`hld/cell_based_architecture`) at 4.3 and 14, **two-companies-one-cache-key** (`design_multitenant_api_gateway`) at 10, search index or cache key, **one-label-too-many** (`hld/observability`) at 6.6, **forged-user-id-is-removed** (`api_gateway_patterns`) at 6.1, **one-import-takes-the-shared-pool** (`database/design_multitenant_saas_database`) at 10, bulk operation, **backups-still-know-the-name** (`database/database_security_and_compliance`) at 10, offboarding.

Stills

- 6.7: a grid of the 28 pairs of 8 workers. One pair is red (100 tenants down), 12 are yellow (1,200 with half), 15 are green (1,500, no change). Beside it four fixed blocks, one red (700 down).

Page faults

- 6.2, `TenantAwareTaskDecorator`: `TENANT_ID.orElse(null)`. In JDK 25, which the page names, `ScopedValue.orElse` does not take null and throws. Source: JEP 506. Fix: `TENANT_ID.isBound() ? TENANT_ID.get() : null`.
- 4.3 and 14: 5% of the tenant's traffic goes to the new stack with its own database, 95% to the old one. Each side takes writes that the other does not have. Fix: canary only with the old database, or with reads, and move the writes in one step after the data copy.
- 6.6: 11 buckets are counted as 11 series. Each label set of a Prometheus histogram also has the `+Inf` bucket, `_sum` and `_count`, so 14. The base is 10,500 and not 8,250. The lesson stays.

## observability_and_monitoring/modern_otel_stack.md

Clips

- **one-dot-leads-to-the-request** (B)
  - Heading: 5, Exemplar Drill Path (marker at 2 and 12)
  - Idea: requests fall into boxes by how long they took. The box keeps only a count, so nobody knows who was slow. One request leaves its number on the box, and with that number you find it again.
  - Rests on: "An aggregated p99 tells you a number; it never tells you which request produced it."
  - Steps: 1 requests fall into boxes, the boxes only count. 2 the chart shows a slow point, 4.1 s. 3 the question "which one?" has no answer. 4 the same again: each box keeps the number of one request, a1b2c3. 5 a dot shows on the chart. 6 a click opens that request with its parts in a row, one part is long. 7 the profile of that moment names the function.
  - Numbers: 4.1 s, a1b2c3 (page).
  - Diagram: adds to the drill path, which starts at the dot and does not show what the count loses.
  - Same idea: `devops/observability_tracing_and_otel`, `observability_and_monitoring`.
- Reuse: **choose-the-trace-at-the-end** (`hld/observability`) at 5, Tail-Sampling, **one-label-too-many** (`hld/observability`) at 14, **rename-a-field-in-three-steps** (`hld/microservices`) at 4, `http/dup`, **sampler-misses-the-hot-loop** and **stacks-become-a-flame-graph** (`hld/observability`) at 4, eBPF.

Stills: none.

Page faults

- 6, collector config: `spanmetrics` is an exporter of the pipeline that runs `tail_sampling` first. So it counts only the kept traces: all errors, all slow ones and 2% of the rest. Request rate, error share and duration are all wrong. Fix: a second traces pipeline without sampling for `spanmetrics`. 13 has the same gap, it only speaks of the filters.
- 5, caption of the buffer: "raising `num_traces` or lowering `decision_wait` to reduce evictions both raise memory pressure". A shorter wait holds fewer traces, so it lowers the memory. The comment in 6 says "shorter window = less memory" but then "more risk of premature eviction", also the wrong way round: the risk is a decision before the last span has come.
- 5 and 12: the gateway is "the only place guaranteed to eventually see every span of every trace". With two or more gateway pods this holds only when the agents send by trace id (`loadbalancing` exporter). The page and its config do not name it.

## observability_and_monitoring/observability_and_monitoring.md

Clips

- **clock-starts-after-the-line** (B)
  - Heading: 12, "Does coordinated omission affect production latency metrics"
  - Idea: people stand in a line before the door. The clock starts only at the desk. The desk says "fast", the people waited for seconds.
  - Rests on: "During a stall those queues are where the requests wait, and the server metric looks fine while users see seconds."
  - Steps: 1 a request goes to the balancer, the accept queue, the work queue, the handler. 2 calm: the lines are empty, both clocks show the same. 3 the server gets stuck, the lines fill. 4 the user's clock runs from the start. 5 the handler's clock starts when the request leaves the line. 6 the handler shows a short time, the user a long one. 7 two clocks side by side: the gap is the line, set the alarm on the gap.
  - Numbers: none on the page. Use examples and say so.
  - Diagram: new.
  - Same idea: **tester-waits-with-the-server** (`load_and_performance_testing`) is the test side, `queueing_theory_for_capacity`, `os_and_io_performance` (accept queue).
- Reuse: **name-tag-left-on-the-worker** (`multi_tenancy_and_isolation`) at 10, MDC leaking, and 12, **one-label-too-many** (`hld/observability`) at 6, Cardinality Trap, **choose-the-trace-at-the-end** (`hld/observability`) at 12, head and tail sampling, **one-number-through-all-services** (`hld/observability`) at 5, **two-windows-before-the-page** (`hld/observability`) at 6, burn rate, **one-bad-pod-lost-in-the-average** (`latency_budgets_and_slo_math`) at 12, healthy dashboards.

Stills

- 6, native histogram: left 70 fixed boxes, each its own line in the store, right one line with narrow boxes that exist only where values fell. 69,000 series against 960.

Page faults

- 14, step 1: the Java agent with `OTEL_EXPORTER_OTLP_ENDPOINT=http://otel-collector:4317`. Since agent 2.0 the default protocol is `http/protobuf`, which goes to port 4318; 4317 is the gRPC port, so nothing arrives. Source: changelog of opentelemetry-java-instrumentation, 2.0.0. Fix: port 4318, or add `OTEL_EXPORTER_OTLP_PROTOCOL=grpc`.
- 6, error budget: "0.1% of time" and "43.2 minutes/month", but the SLI just above counts requests. For it the budget is 0.1% of the requests; 43.2 minutes holds only for a full outage at even traffic. Fix: say so.

## off_cpu_and_ebpf_analysis/off_cpu_and_ebpf_analysis.md

Clips

- **camera-misses-the-waiting** (A)
  - Heading: 5.1, Where the 800ms Went (marker at 6.1)
  - Idea: a camera takes a picture only while a thread runs. The thread runs 4 ms and waits 796 ms, so the picture shows nearly nothing. A second tool stamps the time when the thread leaves the core and when it comes back.
  - Rests on: "The stack is captured on switch-out, the duration on switch-in."
  - Steps: 1 one request, a line of 800 ms. 2 the thread runs, the camera flashes. 3 the thread leaves the core to wait for a connection, the camera is blind. 4 it comes back, waits for the disk, then for another server. 5 the camera's result: 4 ms, nothing hot. 6 the same again with the second tool: at each leave it notes the time and the reason. 7 at each return it takes the difference: 640, 96, 60 ms. 8 4 + 796 = 800. 9 a thread that never comes back: no entry at all.
  - Numbers: 800, 4, 640, 96, 60 ms (page).
  - Diagram: replaces the text picture in 5.1 only if all labels are kept, else adds to it.
  - Same idea: `performance_profiling`, `hld/observability` (continuous profiling), `cs_fundamentals/processes_threads_and_context_switching`.
- **awake-but-no-core-free** (B)
  - Heading: 4.5, Run-Queue Latency (marker at 6.3)
  - Idea: the answer has come and the thread is awake, but it stands in a line for a core. Inside the program nothing happened, so no tool in the program sees it.
  - Rests on: "the interval between a task becoming *runnable* and actually *running*"
  - Steps: 1 a thread sleeps, its data comes. 2 it wakes and stands in line, a clock starts. 3 all cores are busy with others. 4 a core is free, it runs, the clock stops. 5 many threads: each wait falls in a box, most under 1 ms. 6 a pod with a limit: a second hill at 4 to 31 ms. 7 half of the 28,585 waited more than 2 ms at 40% use.
  - Numbers: 6.3 (page).
  - Diagram: adds to 5.2 and 5.4.
  - Same idea: **quota-used-up-then-wait** (`container_and_deployment_patterns`) is one cause. Use that one at 14, defect 2.
- **count-in-the-kernel-send-only-the-sum** (B)
  - Heading: 5.3, The eBPF Pipeline
  - Idea: 200,000 events a second. If each one is sent out, the sending costs more than the work. If each one only adds one to a counter, one small table is read each second.
  - Rests on: "it ships you 24 bucket counters"
  - Steps: 1 a small program is checked: can it end, does it stay in its place. 2 bad: it does not load. 3 good: it is put on the switch. 4 each switch runs it, a counter goes up by one. 5 beside it the other way: each event goes out as a letter, the pile grows. 6 after a second one table of 24 numbers is read.
  - Numbers: 200,000, 24 (page).
  - Diagram: adds to the flowchart in 5.3.
  - Same idea: `technologies/cilium`, `devops/` eBPF pages.
- Reuse: **sampler-misses-the-hot-loop**, **stacks-become-a-flame-graph** (`hld/observability`) at 6.2.

Stills

- 10, story 2: two bars. Before the filter: 25,000 s of idle threads and a line of 12 s for the `fsync`. After the filter: the `fsync` is 61%.

Page faults

- 10, story 1, and 14, defect 1: the pool of 10 cannot be the cause with the page's own numbers. 4,200 requests a second over 60 pods are 70 a second for each pod. With a query of 4 ms that is 0.28 busy connections, 3% of the pool, so nobody waits 640 ms. In 14 it is 67 a second and 6 ms, 0.4 of 10. The fix then makes the pool smaller (4), and the wait goes away. Fix: say what held the connections much longer than the query (for example a call to another service inside the transaction), and mend that.
- 10, story 2: the mended command has `--state 1`, only interruptible sleep. The table in 4.1 puts disk waits in `TASK_UNINTERRUPTIBLE`. So the filter removes the `fsync` that "moved to 61%". Fix: `--state 2` for the disk.
- 14: the profile was taken with `--state 1` and shows 27% with "state R at switch-out". The filter leaves out state R. Fix: a second run without the filter, or take the number from `cpu.stat`.
- 14: the tail comes "every 8-12 seconds and lasted about 100ms", one period in about 100, but `nr_throttled` is 18.8% of the periods, about two in each second. The flush each 8 to 12 s explains only 1%. Fix one of the two.

## os_and_io_performance/os_and_io_performance.md

Clips

- **night-copy-pushes-the-hot-pages-out** (A)
  - Heading: 10, War Story 3 (marker at 6.4 and 14)
  - Idea: memory is a shelf with the books that everybody reads. At night one job carries the whole store past the shelf and leaves each book there. In the morning the good books are gone, and each reader has to walk to the store.
  - Rests on: "Streaming 180 GiB through the page cache evicted the entire hot"
  - Steps: 1 the shelf holds the hot pages, each read takes about 100 ns. 2 at 02:00 the copy starts, new pages come in. 3 each new page pushes an old one out. 4 the shelf is full of pages that nobody reads again. 5 a request looks for its page: not there, 700 us from the disk. 6 page by page the shelf fills with hot pages again, until 03:15. 7 the same night again, the copy goes past the shelf: the hot pages stay.
  - Numbers: 180 GiB, 02:00 to 03:15, 100 ns, 700 us, 40 ms against 600 ms (page).
  - Diagram: new.
  - Same idea: `database/postgresql_internals`, `book/` Database Internals (scan-proof cache), `cs_fundamentals/virtual_memory_and_memory_management`.
- **round-number-means-a-clock** (B)
  - Heading: 10, War Story 1, the two hills
  - Idea: each request falls into a box by its time. Real work makes a wide hill. A second narrow hill at 41 ms with nothing between is made by a clock, not by work.
  - Rests on: "physics does not produce a spike at a round number"
  - Steps: 1 requests fall, a hill at 2 to 4 ms. 2 some fall at 41 ms, nothing from 5 to 38. 3 the code is made faster: only the first hill moves. 4 p99 goes from 47 to 46. 5 the clock is found and taken away. 6 the second hill is gone, p99 is 4 ms.
  - Numbers: page.
  - Diagram: new.
  - Same idea: pairs with **two-good-rules-wait-for-each-other** (`tcp_ip_deep_dive`), which shows where the clock is.
- Reuse: **quota-used-up-then-wait** (`container_and_deployment_patterns`) at 6.7, **two-good-rules-wait-for-each-other** (`tcp_ip_deep_dive`) at 5.3, **trips-before-the-first-byte** (`http_protocols`) at 6.9, connection setup, **group-commit-one-flush** and **fsync-retry-lies** (`database`) at 6.6; the two caches before the disk, and the pick by deadline (EEVDF): `cs_fundamentals` has a clip for each, use at 4.3, 5.2 and 4.7.

Stills: none. The page has a picture for each part.

Page faults

- 6.5, 10 and 12, dirty pages: the writer is said to do "the writeback synchronously" and to block "102 seconds". In the kernel the writer sleeps and the flusher threads write. The wait starts at the middle between the background limit and the hard limit, in pauses of at most 200 ms, one per batch of pages. Source: `mm/page-writeback.c`, `balance_dirty_pages()` and `MAX_PAUSE`. Fix: the writer is slowed to the speed of the disk; no single wait of 102 s.
- 6.8 and 12, huge pages: the page shows `defrag` at its default `[madvise]` and then says that `enabled=always` makes each fault compact memory. With `defrag=madvise` the wait is only for regions that asked for it. Source: kernel doc `transhuge.rst`. Fix: name `defrag=always` as the cause.
- 5.1: the ladder puts "cross-AZ (low end)" at 10 ms. The table in 4.1 has 0.5 to 2 ms.
- 10, story 3 and 14: the fix is `oflag=direct` on the output file. `pg_dump` also makes the server read the whole database, and those reads still go through the page cache and push the hot pages out. Fix: say that this half stays, or dump from a replica.
- 14, defect 1: the wait of 47 s is put on the throttle. With 37% of the periods frozen for 82 ms, about 30% of the time is lost, so 4.2 s become 6 s, not 51 s. The number needs a second cause.
- 14: progress is written "every 10 rows" for 40,000 rows, that is 4,000 commits, not 4,200.

## osi_model_and_networking/osi_model_and_networking.md

Clips

- **small-ones-pass-big-ones-vanish** (A)
  - Heading: 6.1, Path MTU Discovery (markers at 10, 12 and 14)
  - Idea: a tunnel on the way is lower than the road. Small cars go through. A big one is stopped, and the note "too big, 1400" is thrown away by a guard. The sender sends the same big one again and again.
  - Rests on: "block it at the firewall and the sender never learns to shrink its segments"
  - Steps: 1 a small request, 200 bytes, goes through the tunnel and back. 2 a packet of 1500 with the mark "do not cut" comes to the tunnel. 3 it does not fit in 1400, it is dropped. 4 a note goes back: 1400. 5 a guard blocks all ICMP, the note is gone. 6 the sender waits, sends 1500 again, dropped again. Small requests still work. 7 the guard lets this one kind of note pass: the sender gets it. 8 it sends 1400 pieces, all go through.
  - Numbers: 1500, 1400 (page); 200 is an example.
  - Diagram: adds to the flowchart, which cannot show the repeats.
  - Same idea: `tcp_ip_deep_dive`, `udp_and_quic`, `devops/` networking pages.
- **each-try-one-step-further** (B)
  - Heading: 6.2, traceroute (marker at 12)
  - Idea: a packet carries a counter. Each router takes one off. At zero the router throws it away and says who it is. With a counter of 1, 2, 3 you hear from each router in turn.
  - Rests on: "sends packets with TTL=1, then TTL=2, etc."
  - Steps: 1 five routers in a line. 2 a packet with 1: the first router makes it 0, drops it, sends its name. 3 a packet with 2: the second one answers. 4 with 3 and so on. 5 one router does not answer: three stars. 6 the last one reaches the target. 7 the list of names is the road.
  - Numbers: 5 hops (14).
  - Diagram: new.
- **one-public-door-many-rooms** (B)
  - Heading: 5, NAT Traversal (marker at 10, war story)
  - Idea: the gateway gives each connection a number on its one public address and writes it in a table. The answer comes to the number and is sent to the right room. When the numbers for one target are used up, the next caller gets nothing.
  - Rests on: "remembers the mapping in its translation table"
  - Steps: 1 10.0.0.5:49152 goes out, gets number 8000. 2 a row is written. 3 10.0.0.6:49153 gets 8001. 4 an answer to 8000 comes, the row shows the room. 5 1,500 workers with 40 connections each want 60,000 numbers for one target. 6 at 55,000 no number is left, the next one times out. 7 connections are used again: 12,000 are enough.
  - Numbers: page.
  - Diagram: adds to the flowchart.
  - Same idea: **sender-ports-run-out** or its like on `tcp_ip_deep_dive` (ephemeral ports), `devops/` cloud networking.
- Reuse: **name-in-the-inner-envelope** (`http_protocols`, transport security) at 4.1, TLS.

Stills

- 5, encapsulation: one box that grows on the way down (data, +20 TCP, +20 IP, +14 and 4 Ethernet), with the 1500 mark. The flowchart has no sizes.

Page faults

- 6.1, fragments: the table says 3000 is the "Original IP packet size in bytes, header included", and the example says "payload to carry = 3000 bytes". With the header in it the payload is 2980 and the last piece has 20 bytes, not 40. Fix: call it a payload of 3000 (packet of 3020), as the count "3000 + 1 x 20" does.
- 14: `ping` works and all hops of `traceroute` answer, and the cause is a rule "block all ICMP". With this rule ping and the answers of traceroute fail too. Fix: the rule lets echo and time exceeded pass and drops the rest.
- 5, caption of encapsulation: the receiver "strips the matching header in the same order". It is the reverse order: Ethernet first.

## performance_engineering_method/performance_engineering_method.md

Clips

- **each-test-crosses-out-most** (B)
  - Heading: 6.1, The Twenty-Minute Triage (marker at 14)
  - Idea: many suspects stand on a board. Each cheap question crosses out a group of them. A test that is done first and crosses out nobody costs time for nothing.
  - Rests on: "Each step is placed by **discriminating power per minute**"
  - Steps: 1 the board: load, flag, database, GC, CPU, heap, threads, pool. 2 same callers and same sizes as last week: load is out. 3 twenty slow traces: a gap of 2.4 s before the database starts, the database is out. 4 GC 190 ms in a minute: out. 5 CPU 34%, heap 41%, threads 61 of 200: out. 6 the pool: 20 of 20, 38 wait. It stays. 7 a number is said before the fix: 1.35 connections. 8 after the fix nobody waits.
  - Numbers: 14 (page).
  - Diagram: adds to 5.1.
  - Same idea: `performance_incident_playbook`, `devops/` incident pages.
- Reuse: **slow-call-holds-the-connection** (`database/connection_pool_management`) at 14, **rare-miss-decides-the-p99** (`latency_budgets_and_slo_math`) at 10, "Averaged away", the queue curve of `queueing_theory_for_capacity` (**last-free-minutes-cost-the-most**) at 5.2, **tester-waits-with-the-server** (`load_and_performance_testing`) at 6.6.

Stills

- 10, "Fixed the widest bar": one bar for the whole request. 11% of it is CPU, a third of that is JSON. So the small piece is 3.7%, the rest is waiting.

Page faults

- 14 and 4.3: the pool needs 31.5 and has 20, so it serves 71 of the 112.5 requests a second. Such a line grows without end and every request waits, but the page says "p50 was 95ms and healthy". Fix: bursts of slow fraud calls that fill the pool for a while, or a mean hold time below 178 ms.
- 14, comment in the code: "this caps checkout throughput at 20/1.812 = 11 rps" takes the p99 as if each call took so long. With the mean of 0.28 s it is 71.
- 10 and 12: "a busy downstream is the *expected* consequence of an upstream stall". When requests wait for a connection before the database, the database gets less work, not more. The 70% CPU has no cause on the page, and it falls to 47% after the fix. Fix: give a cause, or say that the number was only a coincidence.
- 10, log line: "40,000 calls/s x 5 us" is 20% of one core for all calls together, and the impact says "20% of a core per node across 8 nodes". And a lock that is busy 20% of the time does not block 140 of 200 threads. Fix: a slow disk under the appender.
- 10, widest bar: 70% less of 3.7% is 2.6%, not 2.9%.
- 10 and 14: the bigger database "ran for four months", but in 14 the flag was flipped eight days before.

## performance_incident_playbook/performance_incident_playbook.md

Clips

- **holder-on-the-phone-more-people-in-line** (A)
  - Heading: 14, The root cause (markers at 4.1 Contention and 10, Pitfall 2)
  - Idea: all buyers of one item go through one door, one at a time. The person inside makes a phone call before he comes out. The line grows. More pods bring more people to the line and not one more door.
  - Rests on: "scaling out hurt because it added arrivals to a queue with a fixed service rate"
  - Steps: 1 one row, one lock. A buyer holds it 3.1 ms, up to 323 a second fit, 180 come: no line. 2 a new flag: the holder calls another service and keeps the lock, 15.4 ms. 3 only 65 a second fit. The line grows. 4 the CPU shows 31%: nobody works, all wait. 5 40 pods become 72: the line is longer, the door is as slow as before. 6 back to 40. 7 the call moves out before the lock: 3.2 ms again, the line is gone.
  - Numbers: page (see the fault on 25%).
  - Diagram: new, adds to the table "The arithmetic".
  - Same idea: **slow-call-holds-the-connection** (`database/connection_pool_management`) has the pool in place of the lock. Also for `queueing_theory_for_capacity` and `database/concurrency_control_and_locking`.
- **facts-gone-with-the-restart** (B)
  - Heading: 6.2, Capture before you mitigate
  - Idea: the state that shows the cause lives only in the sick system. A restart heals and wipes it. The illness comes back and nobody knows more than before.
  - Rests on: "A rollback restarts the JVM and the thread dump is gone."
  - Steps: 1 a pool fills up, 198 of 200 threads wait. 2 restart: all is well, the picture is empty. 3 eleven minutes later it is full again. 4 restart again, empty again. 5 this time a photo first, 12 seconds. 6 restart. 7 the photo names the place: `getConnection`.
  - Numbers: 10, Pitfall 1 (page).
  - Diagram: adds to 5.3.
  - Same idea: `devops/incident_management_and_oncall`.
- Reuse: **outage-stays-after-the-cause** (`hld/resilience_patterns`, load shedding) at 10, Pitfall 9, **one-bad-pod-lost-in-the-average** (`load_and_performance_testing`) at Pitfall 5, **camera-misses-the-waiting** (`off_cpu_and_ebpf_analysis`) at Pitfall 4.

Stills

- 12, "Two responders disagree": one curve with two frames on it, 30 minutes and 6 hours. In one it looks like a slope, in the other like a step.

Page faults

- 14, table: `rho` 2.77 counts each buyer with the flag on. At 25% the mean hold time is 0.25 x 15.4 + 0.75 x 3.1 = 6.2 ms, so about 162 a second fit and `rho` is 1.1. The line grows, but much more slowly. The limit is crossed near 20%. Fix: say so, or let the promoted item be all in the flag group.
- 6.3, Rung 5: "If this RATIO falls while concurrency rises, it is contention, not saturation." The page says that with saturation the throughput stays flat. Then the ratio falls there too. Fix: look at the throughput itself: flat or falling.
- 14, `pg_activity.txt`: the holder that waits for its program shows `state = idle in transaction`, `wait_event_type = Client`, `wait_event = ClientRead`, not `active` with `ClientRead` as the type. And with 214 waiters on one row only the first one waits on `transactionid`, the rest wait on `tuple` (PostgreSQL source, `README.tuplock`).
- 4.3 and 5.2: "A ramp is never a deploy." A deploy that brings a leak gives a ramp that starts at the deploy. Pitfall 1 of this page is a leak. Fix: "a ramp is seldom the direct effect of a deploy, look for a change at its foot".

## performance_profiling/performance_profiling.md

Clips: no new one. The moving parts are owned by other pages.

- Reuse: **stacks-become-a-flame-graph** and **sampler-misses-the-hot-loop** (`hld/observability`) at 5, Flamegraph Anatomy, and at 10, Safepoint bias; **camera-misses-the-waiting** (`off_cpu_and_ebpf_analysis`) at 10, "Profiling the wrong thing"; **deadlock-two-transfers** (`database/concurrency_control_and_locking`) at 6.4 has the same circle with rows; **name-tag-left-on-the-worker** (`multi_tenancy_and_isolation`) at 6.3, ThreadLocal.
- Possible owner of a collector clip (short pauses often, long pauses seldom): `java/` garbage collection.

Stills

- 5, Flamegraph Anatomy: a real flame graph. Root at the bottom, bar width equal to the share, a wide flat top marked as the hot method. The drawing on the page has bars with no width.

Page faults

- 5, Flamegraph Anatomy: the drawing has `main` at the top and the leaf at the bottom, and the text says "bottom = thread root, top = leaf". This is the icicle form that the page calls "inverted". Fix: turn the drawing.
- 10, "Profiling the wrong thing": "the thread was WAITING (not RUNNABLE) during the query". A platform thread in a blocking socket read is RUNNABLE in a dump. The table in 4.3 says so itself ("OS I/O (in OS kernel)"). The same fault: 6.4, "Slow dependency: many threads WAITING/BLOCKED", and `performance_engineering_method` 6.4 and its thread state question. Fix: RUNNABLE with `socketRead` or `epollWait` on top; only a virtual thread or a future waits.
- 6.4: "All threads WAITING in pool queue = thread pool exhausted" and "WAITING in pool.take() + many tasks queued". A worker that waits in `take()` has nothing to do, as 4.3 says ("Thread pool idle"). Fix: exhausted means that all workers are busy or blocked in a task while the queue grows.
- 12, JVM flags: in the shell a backslash with a comment after it does not join the lines, so the command ends at `-Xmx2g`. Fix: put the comments above.
- 14: 800 MB/s and a young collection each 1.2 s is 960 MB for one round. At 15 MB/s this is 64 seconds, not 3 minutes.
- 14, step 1: a thread dump shows Java frames, and it is taken when the collector is not at work. A C++ frame of G1 cannot be in it. Fix: take the finding from the GC log.

## performance_regression_detection/performance_regression_detection.md

Clips

- **small-step-shows-after-twenty-points** (A)
  - Heading: 5.1 and 5.3 (marker at 2)
  - Idea: points come in one by one and shake. A fixed line rings for a single high point and is silent for a small lasting step. A cut through the whole row gets clearer with each new point, although no point is special.
  - Rests on: "A single run is a hypothesis test with almost no power. A time series is a hypothesis test with all the power you need."
  - Steps: 1 points come, they shake by 3%. 2 a line 5% above: one clean point crosses it, false alarm. 3 the line goes up to 10%: quiet. 4 the level goes up by 3%. The line says nothing. 5 now try each place for a cut and compare the mean left and right. 6 with one point after the step the best place is a guess. 7 with five it settles. 8 with twenty it stands: this commit.
  - Numbers: 3%, 5%, 4.8%, 10% (6.1), twenty points (6.1).
  - Diagram: replaces the chart in 5.1, which is wrong (see faults); adds to 5.3.
  - Same idea: `ml/` drift detection, `hld/observability`.
- **shuffle-and-see-if-luck-does-it-too** (B)
  - Heading: 6.2, `is_significant`
  - Idea: to know if a cut is real, mix the same points at random many times and look for the best cut each time. When luck almost never gets as good a cut, it is real.
  - Rests on: "how often does shuffled data produce a split this good?"
  - Steps: 1 a row with a cut, score 9. 2 mix the points: best cut scores 2. 3 mix again: 3. 4 many times, a heap of scores grows. 5 9 lies far outside the heap: real. 6 a second row with score 3 lies inside the heap: no alarm.
  - Numbers: 1000 mixes, limit 0.05 (page); the scores are examples.
  - Diagram: new.
  - Same idea: `ml/` statistics and A/B testing.
- **one-wrong-answer-the-wrong-half** (A)
  - Heading: 6.5, Bisecting a statistical regression (marker at 10, Pitfall 2)
  - Idea: each question throws away half of the commits. One wrong answer throws away the half with the guilty one. All later answers are right and still lead to an innocent commit. A third answer, "I do not know, ask again", saves the search.
  - Rests on: "it forces a coin flip and then commits to the wrong half irrevocably"
  - Steps: 1 a row of commits, one is guilty. 2 measure the middle one once: it looks good by luck. 3 the half with the guilty one is thrown away. 4 the search goes on to one commit: only text files changed. 5 again, now eight pairs of runs and a range. 6 the range lies over the line: not sure. 7 twice as many runs, the range is small: bad. 8 the right half stays, the search ends at the guilty one.
  - Numbers: 9 steps, 0.8^9 = 13%, 0.98^9 = 83%, k = 8 then 16 (page).
  - Diagram: adds to 5.4.
  - Same idea: `git bisect` in `devops/`, binary search in `cs_fundamentals/`.
- **both-start-cold-at-the-same-time** (B)
  - Heading: 6.7, canary analysis (marker at 10, Pitfall 5)
  - Idea: a new server is slow because it is cold, not because its code is bad. Beside the old warm fleet it always looks worse. Beside a server with the old code that started in the same minute the difference is the code.
  - Rests on: "Both are freshly started, both take the same live traffic slice, both are the same age"
  - Steps: 1 the fleet is warm and fast. 2 a new server with the same code starts: 15% slower, alarm, rollback. 3 now two new servers, one old code, one new. 4 both start slow and get faster together. 5 the first ten minutes are cut off. 6 same height: pass. 7 with bad code one curve stays above the other: back.
  - Numbers: 12 to 18%, 10 minutes, 5% and 5% (page).
  - Diagram: new.
  - Same idea: `devops/deployment_strategies`.
- Reuse: **same-code-against-itself** and **second-one-runs-on-a-hot-machine** (`benchmarking_methodology`) at 6.4 and 6.5.

Stills

- 10, Pitfall 3: the same points in two orders, by commit time (flat) and by run time (a false step).

Page faults

- 5.1: the raw points are flat at about 100 to the end, and the fitted line says 106 from commit 21. The highest point is 104, so "A threshold at 106 would have fired on commits 8, 14 and 18" is false too. Fix: raise the raw points after 21 by 6.
- 14, step 1: the floor of 8.3% is the 95% spread of A/A pairs, but "about 27%" false failures and "123 per side" put it in as sigma. Sigma of a pair is about 4.2%. The page's own count, 78 failures in six weeks at 40 merges a day, is about 6%, not 27%.
- 14, step 3: 8 pairs of runs at 4 minutes each (step 5) take 64 minutes for a merge. 40 merges a day need 43 hours a day on one host. Fix: a shorter run or more hosts.
- 14, step 6: the rollback came "nine minutes into the deploy" with a score of 41, but the first 10 minutes are thrown away and the window is 45 minutes. Fix: a later time.
- 6.1: "false-alarm rate set by the permutation test's alpha ... per SEGMENTATION, not per run". A new segmentation runs after each merge, so 0.05 is used again and again and false alarms add up. Fix: say so, use a smaller alpha.
- 10, Pitfall 1 has "4 alerts in the first quarter, 3 of them real". 14 has five alerts, four of them slower, for what looks like the same team.

## privacy_engineering_and_data_lifecycle/privacy_engineering_and_data_lifecycle.md

Clips

- **same-list-gives-the-names-back** (A)
  - Heading: 4.1 and 10, SHA-256 "anonymised" analytics (marker at 6.6)
  - Idea: a hash hides the name, but the same name gives the same hash for everybody. Who has a list of names makes all the hashes and lays them side by side. With a secret key in the mix the list does not help.
  - Rests on: "anyone with a list of candidate emails can hash them and match"
  - Steps: 1 emails go into a mill, codes come out. 2 the table has only codes and looks safe. 3 someone has the customer list and the same mill. 4 each email gives a code, line by line. 5 96% match, the names are back. 6 now the mill has a key inside. 7 the list gives other codes: no match. 8 the owner of the key can still do it, so the codes stay personal data.
  - Numbers: 96% (page).
  - Diagram: new.
  - Same idea: `hld/security_and_auth` (salt for passwords), `database/database_security_and_compliance`.
- **erased-name-comes-back-with-the-sync** (B)
  - Heading: 10, Erasure that missed the vendor
  - Idea: the name is deleted at home, but a partner still has it and brings it back in the night. Delete there too, and keep a list at the door.
  - Rests on: "the vendor's next sync re-created the user in the internal marketing table"
  - Steps: 1 a person is in our tables and at the partner. 2 delete: our tables are empty. 3 at night the sync comes, the person is back. 4 now the delete goes to the partner too and brings a receipt. 5 the id goes on a list at the door. 6 a late sync still has the person: the door sends it away.
  - Numbers: none.
  - Diagram: adds to 5.1.
- Reuse: **restored-key-opens-old-data** and **address-book-goes-last** (`case_studies/design_gdpr_erasure_pipeline`) at 5.2 and 6.3, **backups-still-know-the-name** (`database/database_security_and_compliance`) at 6.4 and 10, **log-keeps-the-last-value** (`hld/case_studies`, message queue) at 6.4, Kafka compacted topic.

Stills: none. The table in 5.3 does the work.

Page faults

- 6.2, code: the loop throws at the first store that fails, so all stores after it wait until this one works. One vendor that is down for a week stops the erasure in all stores behind it. 5.1 shows a fan-out. Fix: note the failure, go on, throw at the end.
- 6.2 and 12: "internal SLA well inside one month" with 30 days. A month from January 31 ends on February 28. Fix: 21 days, alert at day 14.
- 14, Problem: "personal data for 41 of them still present somewhere" and "all 50 in a 365-day Kafka topic". Then it is 50 of 50.


## query_optimization/query_optimization.md

Clips: no new A. The main moving ideas have owners in other sections.

- Reuse: **n-plus-one-round-trips** (`database`) at 5 and 6.1, **offset-counts-keyset-seeks** (`database`) and **offset-page-shifts** (`hld`) at 6.3, **index-skip-scan** (`database`) at 4.4, **prepared-plan-sixth-run** (`database`) at 6.5.
- **or-form-walks-from-the-top** (B) 6.3: the row comparison jumps to the cursor, the OR form reads 1,200,001 index rows and drops them, 0.16 ms against 571 ms.
- **two-lists-multiply-the-rows** (B) 10, JOIN FETCH: 100 orders and 20 tags make 2,000 rows where 120 are needed.

Stills

- 10, Cartesian product: a grid of 100 orders by 20 tags (2,000 rows) beside two lists of 100 and 20 rows.
- 5, `loops`: one inner node box "actual time=0.8..0.9, loops=1000" opened into 1,000 runs, total 900 ms.

Page faults

- 5, flow diagram: the node "Seq Scan orders ... no index" is red, and the text just above says that this scan is not the bug and that an index on `user_id` changes nothing. Fix: drop "no index" and the red.
- 14, Problem (doubt): "8 seconds", "roughly once a second for about 200 concurrent managers", so "~200 requests/s". By Little's law that is 200 x 8 = 1,600 requests in flight for 200 managers. A browser that waits for the answer gives about 25 requests/s. Fix: say that the refresh timer fires without waiting, or lower the rate.

## queueing_theory_for_capacity/queueing_theory_for_capacity.md

Clips

- **one-line-or-one-per-till** (A)
  - Heading: 6.4, M/M/c versus c separate M/M/1 queues
  - Idea: with one line per server a request waits behind a busy server while another server does nothing, and one shared line cannot do that.
  - Rests on: "in the split design a request can wait behind a busy server while a peer sits idle"
  - Steps: 1 four servers, each with its own line, 36 requests/s in total. 2 requests are sent to a line by a fixed rule. 3 one line grows, one server has nothing to do. 4 the waiting request cannot move: R = 1000 ms. 5 start again with one line. 6 each free server takes the next one. 7 R = 297 ms on the same servers.
  - Numbers: 100 ms, 36 req/s, 1000 and 297 ms (6.4).
  - Diagram: adds to "One queue of c servers beats c queues of one".
- **uneven-work-makes-the-line** (A)
  - Heading: 6.3, Kingman (cache example)
  - Idea: two servers are busy the same share of time, and the one with a few very long jobs has a far longer wait, because short jobs stand behind a long one.
  - Rests on: "Same lambda. Same S. Same rho. Same hardware.  6x the response time."
  - Steps: 1 two servers, the same jobs per second, both 80% busy. 2 server A: all jobs the same length, the line stays short. 3 server B: most jobs short, one in twenty very long. 4 a long job comes, the short ones stack up behind it. 5 A answers in 35 ms, B in 210 ms. 6 a CPU gauge reads 80% on both. 7 make the long job shorter, not the machine bigger.
  - Numbers: 35 and 210 ms, 80% (6.3). For the picture of one in twenty use the cache: 2 and 100 ms, 5%.
  - Diagram: adds to the Kingman bar chart.
  - Same idea: `tail_latency_and_fan_out`, `load_and_performance_testing` rare-miss-decides-the-p99 (percentile, not the line).
- **blocked-pods-look-idle** (A)
  - Heading: 10, Pitfall 4, and 6.7
  - Idea: when a service behind gets slow, threads wait, CPU falls, and an autoscaler on CPU removes pods when more work is waiting.
  - Rests on: "CPU *fell* — the pods were doing less work per second because they were blocked — so the HPA **scaled the fleet down**"
  - Steps: 1 44 pods, CPU near 70%, 25 ms per request. 2 the service behind goes from 20 to 200 ms. 3 threads wait, requests in flight go from 300 to 2,460. 4 CPU falls. 5 the scaler removes pods: 44 to 26. 6 all pools are full, outage. 7 start again, scale on requests in flight, target 7 per pod. 8 the number rises, pods are added.
  - Numbers: Pitfall 4 and 6.7.
  - Diagram: none, new.
  - Same idea: `devops/` autoscaling, `mlops/inference_autoscaling_and_capacity_planning`.
- **backlog-outlives-the-fix** (B) 6.5: after 60 s of overload, 40% more capacity still needs 60 s to drain 12,000 waiting requests.
- **caller-runs-moves-the-line** (B) 10, Pitfall 3: the accept thread does the job itself, so the line moves into the kernel where no metric sees it.
- Reuse: **littles-law-shop** (`hld`) at 6.1, **longer-queue-only-later-answers** (`async_and_concurrency_patterns`) at 6.8 and Pitfall 2, **newest-first-when-full** (`hld/resilience_patterns`) at 6.8 CoDel and adaptive LIFO.

Stills

- 6.6: the instance count as a chain: 12,000 req/s, 280 per instance, 43, then 66 to survive one of three zones, or 74 if the deploy cannot surge.
- 6.7: a time line of the scale-up delay: scrape 15 to 60 s, sync 15 s, scheduling, JVM warm-up 30 to 120 s, 2 to 4 minutes in total.

Page faults

- 5, curve chart: "Between 50% and 80% busy the response time doubles". The chart goes from 20 to 50 ms, which is 2.5 times.
- 5, pool diagram: "Four M/M/1 queues" shows q1, q2 and q3 only, and only q1 leads to the result.
- 6.2: "The **knee** is where the second derivative peaks". The second derivative of 1/(1-rho) is 2/(1-rho)^3, which only rises. It has no peak. Fix: define the knee by the SLO only, as the next sentence does.
- 10, Pitfall 1: 14,000 req/s on 34 instances of 500 req/s is rho = 0.82, not "0.93".
- 10, Pitfall 1: "shaving S by 12% shaves R by 12%". A smaller S also lowers rho. From rho 0.93, rho becomes 0.82 and R falls from 14.3 S to about 4.8 S. Fix: rewrite the explanation of why nothing changed.
- 10, Pitfall 2 (doubt): 1.6 times a capacity of about 1,050 req/s is 630 extra requests/s. In 14 minutes that is about 530,000, not 340,000.
- 14, Step 4: "S (CPU) after the fix = 9.6 ms". Step 1 has 20 ms of CPU, and the fix joins three database round trips into one. Nothing explains half the CPU. With 20 ms the plan is 66 instances, not 33.
- 14, results table: "Fleet utilization at peak 0.70" with 33 instances. 12,000 / (33 x 833) = 0.44. The value 0.70 is for 21 instances.
- 14, Step 2 (doubt): the single-server formula is used for a pod with 8 vCPU. With 8 servers the wait is much shorter (see 6.4 of this page).

## rabbitmq_deep_dive/rabbitmq_deep_dive.md

Clips

- **short-timer-behind-a-long-one** (A)
  - Heading: 6, "The TTL + DLX delay trick, and the trap in it" (marker at 10, Pitfall 5)
  - Idea: the queue looks only at its first message, so a short timer behind a long one waits for the long one.
  - Rests on: "**message TTL in a queue is evaluated at the head only.**"
  - Steps: 1 one delay queue, no reader. 2 message A enters with 600 s. 3 message B enters behind it with 10 s. 4 the clock passes 10 s, B's time is over, nothing moves. 5 at 600 s A leaves, then B, 590 s late. 6 start again with one queue per delay. 7 each queue has one time for all. 8 B leaves at 10 s.
  - Numbers: 10 and 600 s (Pitfall 5).
  - Diagram: adds to the delay flowchart.
- **first-worker-takes-the-whole-queue** (A)
  - Heading: 6, Prefetch arithmetic, and 10, Pitfall 3
  - Idea: without a limit the broker pushes everything to the first worker, and the other workers have nothing to do.
  - Rests on: "The first pod to connect received the entire 40,000-message backlog into its client-side buffer"
  - Steps: 1 a queue of 40,000, ten workers. 2 no limit: all go to worker 1. 3 nine workers wait, they look healthy. 4 worker 1 runs out of memory and dies. 5 all 40,000 go back, worker 2 takes them all. 6 start again with a limit per worker. 7 each gets a few, and one more for each "done". 8 all ten work.
  - Numbers: 40,000 and 10 (Pitfall 3). A limit of 50 from 14.
  - Diagram: none, new.
  - Same idea: `reader-asks-for-three-more` (`async_and_concurrency_patterns`), `spring/spring_messaging`.
- **two-threads-mix-the-frames** (A)
  - Heading: 6, Channels (marker at 5, Connections and channels, and 10, Pitfall 2)
  - Idea: one publish is three pieces in a row, and two threads on one channel put their pieces between each other.
  - Rests on: "If two threads publish on one channel, their frames interleave and the broker sees a header frame where it expected a body frame."
  - Steps: 1 one message is method, header, body. 2 thread 1 and thread 2 share channel 2. 3 thread 1 sends method and header. 4 thread 2 sends its method in between. 5 the broker waits for a body and gets a method. 6 it closes the connection, and all channels on it die. 7 start again: one channel per thread. 8 the pieces still share the socket, and the channel number sorts them.
  - Numbers: 3 frames.
  - Diagram: adds to "Connections, channels, and where thread-safety lives".
- **timeout-takes-back-the-finished-work** (A)
  - Heading: 6, `consumer_timeout`
  - Idea: one delivery that is too late closes the channel, and all messages not yet acked go back, the finished ones too.
  - Rests on: "Not just the slow one: *every* delivery on that channel, including the ones the consumer had already finished but not yet acked."
  - Steps: 1 a worker holds several messages, one is very slow. 2 the others are done, not yet acked. 3 the clock reaches 30 minutes. 4 the channel closes. 5 all go back to the queue. 6 the done ones run a second time. 7 the slow one is too late again. 8 fix: hold one message at a time.
  - Numbers: 30 min (section 6). Do not use the 20 and 12 of Pitfall 8, see the faults.
  - Diagram: none, new.
  - Same idea: `batch_processing_and_scheduling` lease, **crash-before-offset-saved** (`hld/message_queues`).
- **accepted-and-routed-nowhere** (B) 6, mandatory: the key matches no binding, the broker drops the message and still sends `basic.ack`.
- **full-queue-drops-the-oldest** (B) 6, overflow, and 10, Pitfall 13: the queue looks full and healthy, and the oldest orders are gone.
- **dead-letters-go-round** (B) 10, Pitfall 6: a dead-letter queue points back at its own exchange, the header grows on each round.
- **send-and-wait-or-keep-sending** (B) 6, Transactions: one round trip per message against a stream of messages with grouped acks.
- **read-removes-or-moves-a-mark** (B) 5, "Stream reads are non-destructive": the flowchart shows it, a clip adds three readers that move.
- Reuse: **raft-write-becomes-safe** (`hld/consensus_algorithms`) at 5, Quorum queue write path, **bad-message-steps-aside** (`messaging_patterns`) at 6, Poison messages, **crash-before-offset-saved** (`hld/message_queues`) at 12, exactly-once, **more-consumers-than-partitions** (`hld/message_queues`) at 6, Super streams.

Stills

- 6, "Runbook: a queue that is not draining": a decision tree of the four steps, from `consumers = 0` to the alarm, `flow` and leader checks.
- 6, "Dead-letter exchanges and the four reasons": four arrows with `rejected`, `expired`, `maxlen`, `delivery_limit` into one DLX. The state diagram has no reason names on all arrows.

Page faults

- 6, heartbeats: frames go each 30 s and the peer is lost "after two missed heartbeats", but "60 s means a dead TCP connection can hold unacked messages hostage for two minutes". Two missed beats of 30 s are 60 s.
- 6, prefetch: a prefetch of 250 with 2 s per message keeps work "for over 8 minutes ... and blow consumer_timeout". The timeout is 30 minutes.
- 10, Pitfall 8: 40 minutes per message and a timeout of 30 minutes, but "including the 12 that had already been transcoded and uploaded". No message can be done at minute 30, also with parallel work. Fix: change the times or drop the 12.
- 14, the fix: the commands declare the exchange `orders.unrouted` and its queue, but nothing makes it the alternate exchange of `orders` (no `alternate-exchange` argument or policy). The table says unroutable messages are "Captured in orders.unrouted.q". Fix: add the policy.
- 6, Poison messages (doubt): the broken loop says "The queue never drains and the DLQ stays empty". On a quorum queue the default limit of 20 ends the loop. Fix: say that it is a classic queue.

## rabbitmq_deep_dive/rabbitmq_operations.md

Clips

- **credit-runs-out-back-to-the-sender** (A)
  - Heading: 6.4, and 5
  - Idea: each step inside the broker may send only what the next step allowed, so a slow disk stops the steps one by one until the publisher cannot write.
  - Rests on: "When a queue process cannot keep up, it stops granting credit to the channel, which stops granting credit to the reader, which stops reading from the socket."
  - Steps: 1 publisher, reader, channel, queue, disk in a row. 2 each step holds a few tokens from the next one. 3 the disk gets slow. 4 the queue gives no more tokens to the channel. 5 the channel has none left and stops. 6 then the reader, the socket fills. 7 the publisher waits, the state shows `flow`. 8 the disk catches up, tokens come back.
  - Numbers: 3 tokens per step as an example.
  - Diagram: adds to the credit flowchart.
  - Same idea: **full-queue-slows-the-sender** (`hld/resilience_patterns`), `tcp_ip_deep_dive` flow control.
- **one-full-node-stops-all-publishers** (B) 6.5: one node passes the memory line, publishers on all nodes stop, readers go on, and the drain ends the alarm.
- **argument-beats-the-policy** (B) 6.1: a policy changes, the queue keeps its old limit of 1,000. A still or the text is enough.
- Reuse: **one-more-shard-moves-most-keys** (`database`) at 6.2, resharding.

Stills: none.

Page faults: none found.

## rate_limiting_in_depth/rate_limiting_in_depth.md

Clips

- **client-drops-its-own-requests** (A)
  - Heading: 4, Adaptive Throttling (marker at 5, 6 and 12)
  - Idea: the client counts what it asked and what was accepted, and when most is refused it stops some of its own requests before they leave.
  - Rests on: "as the server's rejection rate rises, `throttle_probability` climbs and a per-request random draw decides whether to self-throttle"
  - Steps: 1 a client, a server, two counters: asked and accepted. 2 all accepted: chance to drop is 0. 3 the server accepts only part. 4 asked passes 2 x accepted, the chance goes above 0. 5 some requests stop at the client. 6 asked 100, accepted 20: the chance is about 0.59. 7 the server gets well, accepted rises, the chance goes back to 0.
  - Numbers: K = 2 and the formula (page). 100 and 20 are an example, (100 - 40) / 101 = 0.59.
  - Diagram: adds to the flowchart.
  - Same idea: `hld/resilience_patterns` retry-storm-with-jitter (another cure).
- **old-window-fades-out** (B) 4, Sliding Window Counter: the view moves, and the count of the old window weighs 100, 75, 50, 25, 0 percent. It can be the second half of minute-edge-lets-double-through.
- **all-read-999-then-all-add** (B) 10, Pitfall 1: 50 threads read 999, all pass, the count ends at 1,049. **last-item-sold-twice** (`hld`) is the same race.
- Reuse: **tokens-fill-the-bucket**, **minute-edge-lets-double-through**, **queue-with-a-steady-drain** (`hld/rate_limiting`) at 4, **retry-storm-with-jitter** (`hld/resilience_patterns`) at 10, Pitfall 3, **longer-queue-only-later-answers** (`async_and_concurrency_patterns`) at 10, Pitfall 6, **each-gate-gets-a-small-share** (`case_studies/design_rate_limiter_service`) at 12, many data centers.

Stills: none.

Page faults

- 4 and 12, sliding window counter: "it over-counts, so it fails closed". This is true only when the old traffic came early. If all 80 came at the end of the old window, at 0.75 the formula counts 20 where 80 are inside, and it lets too much through.
- 6, Nginx config: the regex location `^/api/(users|orders|payments)` wins over `location /api/`, so these paths get only `write_limit`. Its key is empty for GET, so reads there have no limit at all, and writes lose `api_limit` and `ip_limit`. Fix: repeat both `limit_req` lines in the regex location.
- 6, Spring filter: the script is a sliding log, but `resetAt` and `Retry-After` are the edge of a fixed window. A client that waits this long can still be refused. Fix: use the oldest entry plus the window.
- 12, many data centers: each enforces "total_limit / num_datacenters" with no cross-DC call, and then "clients can exceed the global limit by up to (N-1) / N * limit". Fixed shares add up to the limit, so they cannot be passed.
- 14, Results: "Nginx `limit_req` caught the residue". The case study has Cloudflare, an ALB and the app, and no Nginx.

## rest_api_design/rest_api_design.md

Clips: no new A. The moving ideas of this page have owners.

- Reuse: **offset-counts-keyset-seeks** (`database`) at 4.4, **offset-page-shifts** (`hld/api_design`) at 4.4, "silently skips or duplicates rows", **idempotency-key-retry** (`hld/api_design`) at 6.1 and 14, **same-key-at-same-time** (`hld/distributed_transactions`) at 14, the lock, **version-check-and-retry** (`hld`) at 12, `If-Match` and 412, **rename-a-field-in-three-steps** (`hld/microservices`) at 12, breaking changes.
- **same-version-no-body** (B) 5, caching: the client sends its ETag, the item is unchanged, only a 304 comes back. The sequence diagram is enough for most readers.
- **written-again-fails-the-signature** (B) 6.5: the receiver parses the body and writes it again, the key order changes, and the signature no longer matches. Own it on `webhooks_and_event_delivery`.

Stills

- 6.4: the gate as a chain: lint, diff against main, bundle and publish, generate clients, with a red stop at lint and at diff.

Page faults

- 6.1, sequence diagram (doubt): it looks for the key, then processes, then stores it. Two calls with one key at the same time both find nothing and both process. Section 14 adds a lock for this. Fix: reserve the key first in the diagram.

## search_integration_patterns/search_integration_patterns.md

Clips

- **delete-note-expires-and-the-item-returns** (A)
  - Heading: 5.3, delete case, and 10, "Deleted products came back"
  - Idea: the index remembers a delete for only 60 s, so an old write that comes later finds nothing to lose against and makes the item again.
  - Rests on: "a delete's version is kept only for `index.gc_deletes` (60s default), so a stale write delayed past that window recreates a deleted document."
  - Steps: 1 the index has a product, version 18 is still waiting for a retry. 2 the delete, version 19, arrives. 3 the item goes, a note "19" stays with a 60 s timer. 4 start: a late 18 at 30 s is refused. 5 start again: the retry waits 70 s. 6 the note is gone. 7 version 18 is accepted, the product is back. 8 fix: write "deleted" as a normal document with version 19, which stays.
  - Numbers: 17 to 19, 60 s, 70 s (5.3).
  - Diagram: replaces the second half of the ASCII time line in 5.3, keep it.
  - Same idea: **deleted-row-comes-back** (`hld/data_platform_architecture`) keeps its note for ever. The end of the note is the new part.
- **two-saves-reach-the-index-in-turn-about** (B) 5.2: A commits, B commits, B writes the index first, so the index keeps the older price. The sequence diagram shows it.
- Reuse: **old-build-overwrites-new-document** (`database/case_studies/design_ecommerce_catalog`) at 5.3, external versions, **outbox-one-transaction** (`hld/distributed_transactions`) at 6.2, **online-table-copy-swap** (`hld/system_migrations`) at 6.6 and 10, "The reindex lost two hours", **searchable-after-refresh** and **every-shard-sends-its-top** (`database/search_engines`) at 6.7 and 6.10, **replication-slot-fills-disk** (`database/postgresql_internals`) at 10, **merkle-tree-finds-the-difference** at 6.8 (same idea, buckets for a tree).

Stills

- 6.8: the 4,096 buckets of both stores side by side as count and checksum, two buckets differ, only their ids are compared and sent again.
- 6.9: positions 1 to 10 with falling click rates, and the same clicks divided by how often each position is looked at.

Page faults

- 6.4 and 5.1: for a hard-deleted row the indexer does `continue` with the comment "the reconciler handles it". The reconciler puts ids back into the same indexer, which skips them again, so the old document stays for ever. Fix: send a delete when the row is missing.
- 6.4 against 10 and 13: the indexer sends a real `DeleteOp` for a deleted row, and 13 says to "Soft-delete searchable entities, or index deletion as a versioned status". Section 14 does the second. Fix: index a status in the code of 6.4 too.
- 6.8 (needs source): the index side takes a `sum` of 64-bit row hashes. An Elasticsearch `sum` is a double, so it cannot match the exact sum from Postgres. Fix: use smaller hashes or another check.

## service_mesh_and_service_discovery/ambient_mesh_and_workload_identity.md

Clips: no A. Paths, attestation and proxy counts are stills that the page already has.

- **moved-policy-denies-everything** (B) 10 and 14: a rule with an HTTP method works with sidecars, the namespace moves to ambient with no waypoint, and every call that it covers is denied.
- **canary-waypoint-takes-a-share** (B) 6.4: a share of connections goes to the second waypoint, then more. The canary clips of other pages show the same.

Stills

- 10 and 14: three panels of one L7 rule: sidecar reads the request and allows the POST; ambient with no waypoint, ztunnel cannot read it and denies all; with a waypoint it allows the POST again.

Page faults

- 12, HBONE and CNI-agnostic question: "A mesh that controls the CNI (the previous question) can skip that hop". The previous question is about SPIRE. Fix: name the Cilium question.
- 10 and 12 (needs source): after the namespace label, an injected pod is said to run "both proxies" and on restart to "additionally be captured by the node's ztunnel". Istio leaves a pod with a sidecar out of ambient capture, as far as I know, and a restart with injection still on adds the sidecar again.

## service_mesh_and_service_discovery/service_mesh_and_service_discovery.md

Clips: no new A.

- **ejection-stops-at-half-the-pool** (B) 6, outlier detection: hosts that fail are taken out one by one, then the cap stops it, so half stay even if all are bad.
- **dead-address-lives-in-three-copies** (B) 6, Eureka: a dead instance leaves the server list after 90 s, the fetched copy after 30 s more, the balancer copy after 35 s more. A time line still shows it as well.
- Reuse: **database-down-restarts-every-pod** (`container_and_deployment_patterns`) at 10, first pitfall, **new-pods-get-no-calls** (`http_protocols` or its owner) at 12, gRPC and ClusterIP, **keep-serving-until-the-news-arrives** (`container_and_deployment_patterns`) at 12, pod shutting down, **dead-server-still-in-the-list** (the lease) at 6, Eureka.

Stills

- 6, Eureka: a time line 0 to 155 s with three bars, 90, 30 and 35, and below it 90, 5 and 5.
- 6, health checks: two layers for one pod that is Ready: the kubelet keeps it in the Service for all, while the sidecar of one caller has taken it out of its own pool.

Page faults

- 6, table and walk (needs source): "Up to one full `interval` after the fifth error - the sweep is periodic, not event-driven". Envoy ejects on consecutive errors as soon as the count is reached; the interval is for the other checks and for letting hosts back.
- 12, sidecar cost: "The `5-10ms per hop` figure ... is high by roughly 6-12x". The page gives 1.7 ms p90 and 2.7 ms p99 for both proxies of a call. 5 / 2.7 = 1.9 and 10 / 1.7 = 5.9, so about 2 to 6 times.

## serving_ai_workloads/serving_ai_workloads.md

Clips: no new A. The case study `design_llm_serving_api` and other pages own the moving ideas.

- Reuse: **reader-leaves-worker-keeps-writing** (`design_llm_serving_api`) at 5.4, 6.4 and 10, **stream-kept-until-the-end** (`design_llm_serving_api`) at 10, buffering proxy, **missed-messages-after-reconnect** (`hld/realtime_updates`) at 6.3, **hold-money-until-the-bill** (`hld` case study) at 6.5, reserve then settle, **longer-queue-only-later-answers** (`async_and_concurrency_patterns`) at 6.1 and 14, **retry-storm-with-jitter** (`hld/resilience_patterns`) at 10.
- **queue-and-cache-aware-picker** (B) 5.3: the picker sends a request to the worker that has its prompt start in cache, until that worker's line is too long. Other entries name this page as its owner. The diagram in 5.3 is enough.
- **one-tenant-fills-the-single-line** (B) 4.3: with one line, a burst of tenant A delays the one request of tenant B. With a line for each tenant, B goes next.
- **slow-reader-keeps-the-slot** (B) 10: the model is done early in the client's time, but the slot stays taken while words leave slowly.

Stills

- 4.4: one request with two hops, prefill pool, cache handoff, decode pool, under one deadline bar and one cancel arrow back to both.
- 6.6: a time line of one answer: wait and prefill up to the first token (200 to 800 ms), then a token each 20 to 50 ms. Two brackets, TTFT and TPOT.

Page faults

- 6.2 and 14: the semaphore is "Slot held for the life of the stream", so it counts running and waiting requests together, but it is sized as a queue bound, `12 req/s * 4s = 48`. At 12 requests a second and, for example, 8 s for each answer, 96 streams are open at once, so 48 slots halve the rate to 6 a second. Fix: size the semaphore as running slots plus queue bound.
- 5.2: the text says the curve "steepens sharply" near saturation. The chart gives 0.17 s per queued request from 20 to 40 and 0.14 s from 40 to 80, so it does not steepen. A fixed completion rate also gives a straight line.
- 12, heartbeat question: "Why must an SSE endpoint send heartbeats even while tokens are actively streaming... or specifically during gaps between them?" The question is garbled.

## tail_latency_and_fan_out/tail_latency_and_fan_out.md

Clips

- **second-copy-after-a-short-wait** (A)
  - Heading: 6.3 Hedged requests, and 10 pitfall 2
  - Idea: when one copy of a server is slow, a second request goes to another copy after a short wait, and the first answer wins. A wait that is too short sends nearly everything twice.
  - Rests on: "Send to replica 2 after waiting the p95 of the operation; take whichever answers first"
  - Steps: 1 two copies, a stream of requests to the first, a timer at p95 on each. 2 most answer before the timer. 3 one hangs, the timer rings, the same request goes to the second copy. 4 the second answers, the first is cancelled. 5 count: about 5 of 100 were sent twice. 6 the servers slow down, the timer stays fixed: now many ring, the load grows and they slow down more. 7 a limit of 50 a second: the extra load stops there.
  - Numbers: p95, about 5%, 50 a second, 20 ms fixed timer, 40,000 to 78,000 a second (pitfall 2).
  - Diagram: replaces the "Hedged" half of the flowchart in 5, else adds to it.
- **first-to-start-cancels-the-other** (A)
  - Heading: 6.4 Tied requests
  - Idea: the request waits in two queues at once, and the server that starts it first tells the other to drop its copy.
  - Rests on: "Whichever server DEQUEUES the request first (i.e. is about to start work) sends \"started\" to its peer"
  - Steps: 1 two servers, each with a queue of other work. 2 one request goes into both, each copy knows the other. 3 server B has the shorter queue and reaches it first. 4 B sends "started" to A. 5 A drops its copy, B answers. 6 rare: both start within one network trip, work is done twice. 7 across regions the message needs 80 ms, both finish before it arrives.
  - Numbers: under 1% twice, 80 ms (6.4).
  - Diagram: replaces the "Tied" half of the flowchart in 5, else adds to it.
- **slow-server-gets-copies-only** (B) 4 and 12: a slow server gets no live requests, only copies, until the copies are fast again.
- **answer-without-the-last-shard** (B) 6.2: wait for 95 of 100 and answer, the slow ones are dropped.
- Reuse: **slowest-shard-decides** (B, `database` or `hld`) at 2 and 6.2, the bar chart is enough here, **one-bad-pod-lost-in-the-average** (`observability_and_monitoring`) at 6.1 and pitfall 1, **newest-first-when-full** (`hld/resilience_patterns`) at 6.6, **longer-queue-only-later-answers** (`async_and_concurrency_patterns`) at pitfall 5, **retry-storm-with-jitter** (`hld/resilience_patterns`) at pitfall 4, **quota-used-up-then-wait** (`performance_profiling` or its owner) at pitfall 3, CPU limit, **camera-misses-the-waiting** (`performance_profiling`) at pitfall 3, **time-budget-shrinks** (`hld/resilience_patterns`) at 12, deadlines.

Stills

- 6.4 or 8: one time line with the three cases: no help, second copy at p95, two copies at time 0.
- Pitfall 6: one request as a bar: accept queue, TLS, pool wait, handler. Two brackets: 340 ms at the balancer, 9 ms in the handler.

Page faults

- 6.6: "after 5 seconds the request at the head has been waiting 5 seconds". At 1,400 in and 1,000 out, 5,000 are served by then, and request 5,000 arrived at 5,000 / 1,400 = 3.6 s. The head has waited 1.4 s, inside the 2 s timeout. It passes 2 s at 7 s. Pitfall 5, "goodput was zero from five seconds into the spike", has the same error: 2,000 deep is the wait of the newest request, not of the one being served. Fix: 7 s.
- 5 caption: hedging "cannot help a request that was going to be slow from the first microsecond" (the same in 12, tied requests). Such a request is the one a hedge saves, and 6.3 shows 1800 ms cut to 74 ms. Fix: it cannot bring a request below the p95 wait.
- 6.3, pitfall 2 and 12: a fixed delay below a drifted p95 "hedges every request". A p95 of 24 ms with a 20 ms delay means that more than 5% are hedged, not all. To get all, every request must take over 20 ms. Fix: "many more than 5%", or give the share.
- 14, steps 1 and 4: 1,180 ms is the measured shard p99.99 in step 1 and the "Shard p999" before fix 1.

## tcp_ip_deep_dive/tcp_ip_deep_dive.md

Clips

- **two-waits-make-forty-ms** (A)
  - Heading: 6.3 Nagle's Algorithm, and 14
  - Idea: the sender holds the second small piece until the first is confirmed, and the receiver holds the confirmation to send it later, so both sit and wait 40 ms.
  - Rests on: "Nagle waits for an ACK that delayed ACK is deliberately withholding."
  - Steps: 1 sender with two small writes, headers and body. 2 the headers leave at once. 3 the body waits: something is not confirmed yet. 4 the receiver gets the headers and waits too: it may have a reply to carry the confirmation. 5 a clock runs, nothing moves. 6 at 40 ms the confirmation leaves. 7 the body leaves. 8 again with TCP_NODELAY: the body follows the headers at once.
  - Numbers: 146 and 892 bytes, 40.003 ms, p95 42 to 4 ms (14).
  - Diagram: adds to the flowchart, which shows one side only.
  - Same idea: `os_and_io_performance`, `cs_fundamentals/` networking. One clip.
- **window-used-up-sender-waits** (A)
  - Heading: 5 Sliding Window Flow Control
  - Idea: the sender may have only one window of bytes on the way, so on a long road it sends, then sits, and a fast line stays nearly empty.
  - Rests on: "it is limited by how many bytes it is allowed to leave unacknowledged while it waits one round trip"
  - Steps: 1 a long pipe between sender and receiver, a window of blocks. 2 the sender puts the whole window into the pipe. 3 it stops, most of the pipe is empty. 4 after one round trip the first confirmation comes. 5 the window slides, one more block leaves. 6 count: 64 KB each 80 ms. 7 a window of 4 MB: the pipe is much fuller. 8 the receiver's room is full: window 0, the sender only asks now and then.
  - Numbers: 64 KB, 80 ms, 6.6 Mbps, 4 MB, 419 Mbps (5).
  - Diagram: replaces the ASCII window drawing (see fault), else adds to it.
  - Same idea: `cs_fundamentals/` networking, `udp_and_quic` flow control. One clip.
- **sender-ports-run-out** (B) 6.2: each closed call keeps its port for 60 s, and above 470 calls a second no port is left.
- **full-accept-queue-drops-the-finish** (B) 6.6: handshakes finish faster than the program takes them, the queue fills, and the last step of the next handshake is dropped.
- Reuse: **tcp-congestion-window** (this page, made), **old-packet-in-a-new-call** (`cs_fundamentals`) at 6.2 and 12, **quiet-line-is-cut** at 6.4 and 10, firewalls, **one-lost-packet-stops-every-answer** (`http_protocols`) at 12, out-of-order delivery.

Stills

- 6.6: the two queues as two rows of boxes with the handshake steps entering each. The flowchart is a decision chain.
- 4.1 or 12: ECN, three boxes: router marks the IP header, receiver echoes ECE, sender answers CWR.

Page faults

- 5, window drawing: `cwnd` spans "sent, not ACK'd" and `rwnd` spans "can send now", side by side. The line below says "Effective window = min(cwnd, rwnd)". Both windows start at the oldest unconfirmed byte and cover both parts. Fix: one window over both, its size the smaller of the two.

## udp_and_quic/udp_and_quic.md

Clips

- **lost-position-is-skipped-lost-hit-is-resent** (A)
  - Heading: 14 Case Study
  - Idea: in a game, a lost position is old at once and is not sent again, while a lost hit is sent again. One strict order, as in TCP, would make all newer positions wait.
  - Rests on: "A 100ms TCP retransmit would stall delivery of 6 state updates, causing visible jitter worse than 2% random loss."
  - Steps: 1 positions flow, 60 a second, to a screen, the figure moves. 2 one is lost. 3 with TCP the next ones arrive and wait. 4 100 ms later the lost one comes, six jump at once. 5 again with UDP: the lost one is skipped, the next one moves the figure. 6 a "hit" message is lost. 7 no confirmation in 50 ms: it is sent again. 8 it arrives twice, the second is dropped by its number.
  - Numbers: 60 a second, 100 ms, 6, 50 ms, 3 tries, 2% (14).
  - Diagram: adds to the flowchart in 14.
  - Same idea: `hld/` game or realtime pages. One clip.
- **short-question-long-answer-to-someone-else** (B) 6.4: a 50-byte question with a false sender address sends 5 KB to the victim, and QUIC stops at 3 times what it got. The sequence diagram is there.
- **one-big-buffer-cut-at-the-bottom** (B) 6.5: 40 packets go down the kernel 40 times, or once as one buffer.
- Reuse: **one-lost-packet-stops-every-answer** (`http_protocols`) at 5, head-of-line, **trips-before-the-first-byte** (`hld` or `http_protocols` TLS) at 5, connection setup, **phone-changes-network** (`http_protocols`) at 5, migration.

Stills

- 6.1: a packet as a box row, with the parts that a middlebox can read in one colour and the encrypted part in another.

Page faults

- 3: "**UDP datagrams**: Fixed-size, self-contained." They vary in size, and 4.1 has a Length field. Fix: "variable-size".
- 5, "4 separate origins and the fresh-connection saving is 4 x 120 ms = 480 ms". The connections open at the same time, so the savings do not add up. Fix: 120 ms, or say that the four are one after the other.
- 14, caption and diagram: "one 8-slot bitfield then cuts the ack rate 4x (60/s to about 15/s)". One ack for 8 packets is 7.5 a second. Fix: 8x and 7.5, or one ack for each 4.
- 10: "Multiple threads cannot read from the same UDP socket without external locking". A receive call on a shared socket is thread safe and returns one whole datagram. The cost is contention. The answer on SO_REUSEPORT in 12 says the same.
- 8: TCP latency "RTT per message" (doubt). A TCP stream does not wait a round trip for each message.

## webhooks_and_event_delivery/webhooks_and_event_delivery.md

Clips: no new A. The case study `design_webhook_delivery_service` and other pages own the moving ideas.

- Reuse: **slow-service-takes-all-threads** (`hld/resilience_patterns`) at 5.2, 10 and 14, with endpoints in place of services, **both-signatures-while-the-secret-changes** (`design_webhook_delivery_service`) at 6.1, 10 and 12, **outbox-one-transaction** (`hld/distributed_transactions`) at 5.1, **name-moves-after-the-check** (`backend_security_owasp`) at 10, SSRF, **idempotency-key-retry** (`hld/api_design`) at 3 and 12, the lost answer and the second send.
- **slow-receiver-makes-its-own-second-copy** (B) 6.6: the receiver does the work before it answers, the sender stops waiting and sends again, and the work runs twice. Close to **timeout-takes-back-the-finished-work** (`rabbitmq_deep_dive`).
- **written-again-fails-the-signature** (B) 6.1 and 12: the receiver parses the body and writes it again, the key order changes, and the signature no longer matches.

Stills

- 5.4 or 6.4: the life of one dead endpoint on one time line: the ten tries, then off at 72 h, then the owner turns it on and sends the dead letters again. The page has the parts in three places.

Page faults

- 6.6 code: the id goes into the dedupe store first, then the event is queued. If `enqueue` fails, the sender retries, the store says "seen", the answer is 200 and the event is lost. Fix: store the id only with the queued event, in one step. The diagram in 5.3 also has no branch for a second copy.
- 10, rotation, 12, and the 6.5 comment "immutable, already-signed payload": queued and retried events are said to carry the signature from the first send. 6.1 rejects a timestamp older than 5 minutes and the ladder runs to 72 h, so each send must be signed again. An already signed redelivery would be refused.
- 6.5 and 10: `existsDelivered` is said to stop a double click. Two clicks before the first one is delivered both pass the check. Fix: one unique pending row for each event and endpoint.
- 10 and 14: a load balancer with a "30-second connect timeout" that accepts connections and never answers. After the connection is open, the connect timeout plays no part. Fix: "30-second response timeout".

## websockets_and_sse/websockets_and_sse.md

Clips: no new A. `hld/realtime_updates` owns the moving ideas.

- Reuse: **missed-messages-after-reconnect** (`hld/realtime_updates`) at 5 SSE and 12, `Last-Event-ID`, **quiet-line-is-cut** (same) at 6.4 and 10, proxy timeout, **slow-phone-blocks-all** (same) at 6.6, **one-comment-one-publish** (same) at 5 Redis and 14, **stream-kept-until-the-end** (`design_llm_serving_api`) at 10, nginx buffering, **one-lost-packet-stops-every-answer** (`http_protocols`) at 4.1, WebTransport, **retry-storm-with-jitter** (`hld/resilience_patterns`) at 12, server restart.
- **old-line-clears-the-new-one** (B) 6.2: a user connects again, then the old connection ends late and its callback removes the new one from the map.

Stills

- 4.3: many sockets in one HTTP/2 connection behind an L4 balancer all land on one server, and behind an L7 proxy they spread.

Page faults

- 6.2 code: `onCompletion`, `onTimeout` and `onError` call `emitters.remove(userId)`. After a reconnect the map holds the new emitter under the same key, and a late callback of the old one removes it. Fix: `emitters.remove(userId, emitter)`.
- 14: "50,000 concurrent traders", and the diagram after the change has three servers with "10k connections" each, which is 30,000. The results use 10k for each server (200k on 20). Fix: five servers.
- 14, deployment (doubt): the old server waits for connections "to timeout or disconnect naturally" and stops after 30 minutes. Trading sockets with heartbeats do not end alone, so the rest are cut. Fix: tell the clients to connect again, a few at a time.

## workload_characterization_and_load_modelling/workload_characterization_and_load_modelling.md

Clips

- **test-with-fifty-keys-spares-the-database** (A, this page is its main home)
  - Heading: 5.2, also 6.3, 10 pitfall 1 and 14
  - Idea: a test with a small set of keys fits in the cache, so the database gets almost no work. Real users ask for far more keys, and many requests reach the database.
  - Rests on: "once the synthetic key space fits in cache, the database disappears from the test entirely, and no amount of extra RPS brings it back."
  - Steps: 1 requests, a cache with room for 100,000, a database behind it. 2 test: 20,000 keys, all fit after one round. 3 the database is idle, 30 queries a second at 5,000 requests. 4 more requests, still idle: the report is green. 5 real traffic: 10.2 million keys, a few asked often, most rarely. 6 one in five misses. 7 1,080 queries a second reach a pool sized for the test. 8 the line grows, p99 goes from 240 ms to 9.1 s.
  - Numbers: 100,000, 20,000, 10.2 million, 99.4% and 78.4%, 30 and 1,080, 240 ms and 9.1 s (page).
  - Diagram: adds to the ASCII picture in 5.2.
  - Same idea: the B line of this name under `load_and_performance_testing`. Write it once, from this entry.
- Reuse: **tester-waits-with-the-server** (`load_and_performance_testing`) at 6.4 and pitfall 6, **uneven-work-makes-the-line** (`queueing_theory_for_capacity`) at 4.3, 6.5 and pitfall 3, **cache-gone-small-database** at 6.6 and pitfall 4, cold start, **retry-storm-with-jitter** (`hld/resilience_patterns`) at 6.5, thundering herd, **one-workload-pushes-out-the-others** (`database/`) at 6.9, the big tenant in the cache.
- **same-counts-other-order-more-misses** (B) 6.3 and 12: two runs ask each key equally often. When the repeats come close together the cache hits, when they are spread out the key is already gone.
- **copy-writes-before-it-is-pointed-away** (B) 6.7 and pitfall 7: mirroring starts while the shadow still writes to the real database, and orders are made twice.

Stills

- 2, key insight: the chain key skew, hit rate, database rate, pool use, p99, with the two values of the page under each box (test and production).

Page faults

- 5.2: rank 1 gets "7.4k" of 1M requests under Zipf 0.91 over 10.2M keys. The sum of k^-0.91 is 36.9, so rank 1 gets about 27,000. The ratios between ranks and the "~56%" are right.
- 6.3: independent draws from the fit give a "71.2% hit rate" with a 100,000 entry cache. With independent draws no cache of that size can beat holding the top 100,000 keys, which is about 56% (5.2 says so). So 71.2% and the gap to 78.4% cannot both come from this law.
- 5.3: title "mean 4,900, peak 16,800". The twelve plotted values have a mean of 7,350, so peak to mean is 2.3, not 3.4. The text says traffic doubles at 08:00 "in 11 minutes", and the chart goes from 4,200 to 8,100 in two hours.
- 6.6: the query has no condition on `status`, but the production plan shows `Filter: (status <> 'CANCELLED')`.
- 14: the "covering index on (tenant_id, created_at, status) INCLUDE (total_cents)" does not hold `id`, which the query selects, so it does not cover.
- 14: 40 connections on each of 24 instances is 960, over `max_connections` of 500 before any scale out (doubt: no proxy is named).
- 14, fixed script: the threshold `checks: ['rate > 0.985']` has no `check()` call to measure.
- 6.2 SQL: `avg(cnt)` averages over request rows, so long sessions count many times and `reqs_per_session` is too high.
- 6.5: "Model it by scheduling the requests at the same wall-clock instant, not by raising an average rate", and the burst scenario above it raises a rate and holds 17,000 a second for 30 s.
- 6.7 table: GET-only mirroring "tests 61% of your traffic". 12: it "tests a minority of the interesting paths". Doubt: the second may mean paths, not requests.

## TOTALS

- Pages: 77, all done.
- Clips: 72 A, 83 B (names counted once).
- Stills: 59.
- Page faults: 371.
