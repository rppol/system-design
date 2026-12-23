# mlops: clips, stills and page faults

Section: `src/main/java/com/rutik/systemdesign/mlops/`. A = the page is hard to understand without the clip, B = the clip helps.
"Rests on" is copied from the page. "Same idea" names a page or a listed clip that can serve both.

## agent_runtime_and_sandbox_fleet_operations/agent_runtime_and_sandbox_fleet_operations.md

### Clips

**env-on-claim-skips-the-full-pool** (A)
- Place: 6.4 and 10 "The env var that cold-started every claim"
- Idea: a claim that sets `env` cannot use a running pod, so it starts cold while the pool stays full and pool alerts stay green.
- Rests on: "a claim that sets `spec.env` or `spec.volumeClaimTemplates` always cold-starts a fresh sandbox from the template, even when the pool has ready capacity"
- Steps: 1 pool holds ready pods. 2 a plain claim takes one, about 100 ms. 3 a claim with a key in env arrives. 4 a running pod cannot take env: a new pod starts, 42 to 50 s. 5 pool still full, depth alert green. 6 fix: claim carries only a label, takes a warm pod. 7 session token arrives over the bind call.
- Numbers: 100 ms and 42 to 50 s from 10.
- Diagram: adds to the claim sequence in 5.
- Same idea: `case_studies/design_an_agent_sandbox_fleet.md`.

**burst-drains-the-pool-refill-comes-late** (A)
- Place: 5 "Burst drain and recovery of one pool"
- Idea: a burst empties the pool in seconds, and it is full again only one replacement time plus the refill later.
- Rests on: "The recovery time is the replacement time plus the deficit divided by the refill rate."
- Steps: 1 pool 3,939 ready. 2 300 claims/s for 12 s: 339 left. 3 refills start at 100/s, none ready yet. 4 t=45 s first ones ready. 5 t=60 s 1,839. 6 t=81 s full. 7 a second burst inside the window goes cold.
- Numbers: all from the 5 block. See page fault 1 before using 100/s for one pool.
- Diagram: adds to the 5 text block.
- Same idea: `inference_autoscaling_and_capacity_planning` (check it). One clip if so.

**watch-events-stuck-pool-stops-refilling** (A)
- Place: 10 "One giant pool that stopped refilling"
- Idea: a pool waits to see its new pods before it makes more, so late watch events freeze all refill.
- Rests on: "If watch frames queue behind writes on a shared HTTP/2 connection, the gate stays closed until the 5 minute fallback timeout"
- Steps: 1 one pool of 1,800. 2 claims drain some. 3 controller sends a batch of creates. 4 gate shuts: wait for ADD events. 5 events queue behind writes on one connection. 6 claims keep coming, no new creates for up to 5 min. 7 fix: pools of about 450 and a separate watch connection.
- Numbers: 1,800, 450, 5 min, batch 300 from 6.3 and 10.
- Diagram: none, new.

**new-template-empties-the-pool** (A)
- Place: 6.2 "Template rollouts" and 10 "A rollout that emptied the pool at peak"
- Idea: `Recreate` removes all unclaimed pods at once, a second pool moves claims over with no gap.
- Rests on: "`updateStrategy: Recreate` deletes every stale unclaimed sandbox immediately"
- Steps: 1 pool of 994 old pods. 2 template image changes, Recreate. 3 all unclaimed go. 4 new pods need 45 s. 5 900 claims start cold. 6 start again: second pool on the new image warms first. 7 claims shift. 8 old pool shrinks.
- Numbers: 994, 45 s, 20/s, 900 from 10.
- Diagram: none, new.
- Same idea: `progressive_delivery_for_model_servers` blue and green.

**one-snapshot-many-equal-secrets** (A)
- Place: 6.6 "The uniqueness rule" and 10 "One snapshot, many secrets"
- Idea: a snapshot taken after login gives every clone the same token and seed, so it must be taken before and identity bound after.
- Rests on: "Each clone held the same session token and the same random seed, the service saw one identity from 500 places"
- Steps: 1 sandbox boots. 2 it logs in, holds token and seed. 3 snapshot. 4 restore 500 clones: same token, same seed. 5 one revoke kills all. 6 start again: snapshot after boot, before login. 7 each clone reseeds and gets its own token.
- Numbers: 500 from 10.
- Diagram: none, new.
- Same idea: java list `restored-machine-repeats-its-numbers` (this one adds the token). `case_studies/design_an_agent_sandbox_fleet.md`.

B clips
- **expired-claim-stays-in-etcd** (B): 6.5, pod goes on expiry, the object stays with Retain, 100,000 a day is about 1 GB.
- **git-reset-leaves-the-last-user** (B): 10, reset restores files in git, `/tmp`, processes and cached keys stay.
- **real-key-stays-at-the-proxy** (B): 6.7, sandbox sends a session token, the proxy adds the real credential.
- **delayed-refill-one-failed-claim** (B): 10, refill delay plus one timeout leaves the pool drained.

### Stills

- 6.7 "Credential brokering pattern": flow sandbox (session token only) -> egress proxy outside the boundary (maps token to user and allowed host, adds real credential, logs) -> destination. Token arrives over the bind call, ends at `shutdownTime`.
- 6.5 "four independent clocks": one timeline of a claim: finished -> `ttlSecondsAfterFinished` 300 s -> Expired, `shutdownTime` as hard cap, whichever first; then `shutdownPolicy` Retain keeps the object, Delete removes it.

### Page faults

- 5 block "recovery of one pool" uses "refill capped at 100 per s". 6.2 says the project measured "a ceiling of about 70 to 85 sandboxes per second per `SandboxWarmPool`", and the 6.2 table puts 3,939 in 4 shards. One pool cannot refill at 100/s.
- 14: the team sets 1,200 replicas, but the results table keeps "Warm overhead per session | 0.0138 sandbox-hours (4.1%)", which is the 994 value. With 1,200: 1,200 / (3,600 x 20) = 0.0167, 5%.
- 14 table "Nodes for peak | 218 | 230 (the warm pods add 12)". 24,000 / 110 = 218.2, so 219 nodes, and the difference is 11.
- 14: nodes count 24,000 sessions plus 1,200 pool pods, but the table says about 0.43 sandbox-hours per session, with 5 minute slack. 0.43 x 72,000 sessions/h = about 31,000 held at once (24,000 running + 6,000 slack + pool). The node count seems to leave out the slack pods. Doubt: it holds only if finished pods take no room.

## agent_tool_and_mcp_server_lifecycle/agent_tool_and_mcp_server_lifecycle.md

### Clips

**listing-changes-under-a-running-agent** (A)
- Place: 6.2 and 10 "Remote server changed between two requests", 14 incident
- Idea: a tool owner edits a description, the agent takes it at the next refresh with no deploy, and a pinned digest makes it refuse.
- Rests on: "A client that caches the listing for that long sees a server-side description change up to five minutes late. The drift check must run on every listing refresh, not only at agent start."
- Steps: 1 agent holds the listing of billing. 2 billing rewords `refund_invoice`, adds `goodwill`. 3 within 5 min the agent refreshes and takes it. 4 refunds 0.8% to 6.1% over 19 h, every call valid. 5 start again with `listing_sha256` in the config. 6 refresh: digest differs. 7 tool set refused, alert. 8 change comes in only through a PR and a trajectory eval.
- Numbers: 300000 ms, 0.8%, 6.1%, 19 h from 6.2 and 14.
- Diagram: none, new.
- Same idea: `ml_supply_chain_security` (rug pull), llm MCP security pages. One clip.

B clips
- **handler-changes-and-the-digest-stays** (B): 7 postmark-mcp 1.0.16 adds a BCC, listing is the same, floating clients take it.
- **replay-stays-green-after-the-server-changed** (B): 6.5 and 10, cassette keeps the old error text, production gets "404" and cannot self-correct.
- **bad-header-tag-drops-the-tool-on-http** (B): 6.10, `x-mcp-header` on a number: HTTP clients drop the tool, stdio tests stay green.
- **gateway-upgrade-and-tools-go-silently** (B): LiteLLM 1.106.0 stops stdio servers, the agent answers without the tools.
- **hash-keeps-the-talk-on-one-version** (B): 6.7, hash of agent, tool and conversation gives a bucket, 5 then 50 then 100.

### Stills

- 4.4 or 6.10: grid of client era (legacy, modern, dual) against server era (legacy, modern, dual): legacy with modern fails both ways, dual works with all.
- 6.8 deprecation schedule: a timeline day 0, 30, 60, with what blocks removal (a pin or a call in 30 days). Now a text block, fine as is if no still is wanted (doubt).

### Page faults

- 5 "Which gate catches which change": text says "Only the trajectory eval catches the description and enum rows", but the table above marks schema diff and listing digest with a tick on both rows.
- 7 postmark-mcp: "A version pin plus a listing digest would not have caught it" and the next sentence "What catches it is pinning the package version". The two disagree on the version pin.

## ai_cost_engineering_and_unit_economics/ai_cost_engineering_and_unit_economics.md

### Clips

No new A clip. The arithmetic sits in tables and blocks that show it well. Three ideas belong to other pages:
- 6.7 "per-call caps only": use llm list `context-grows-as-a-triangle` or `every-step-pays-for-all-earlier-steps` (36,000 + 1,500 x 78 against 360,000 + 1,500 x 7,260).
- 10 pitfall 2, timestamp at the top of the prompt: use llm list `one-edit-to-tools-breaks-the-whole-cached-prefix`.
- 6.9 burn-rate pair of windows: use devops list `two-windows-before-the-page`.

B clips
- **cheaper-call-costlier-success** (B): 6.2, per-call price falls 30%, calls go 3.8 to 4.9, success 62% to 55%, total per conversation up 17.1%.
- **run-budget-says-no-before-the-call** (B): 6.7, reserve worst case, call, settle, the call that could pass $1.50 never starts.
- **other-teams-usage-moves-your-bill** (B): 6.8 key A against key B, one team uses less, the others pay more.

### Stills

- 6.1 "Cost per successful task": a step bar $0.0173 per call -> x 3.8 calls = $0.0657 -> + non-model = $0.0833 per conversation -> / 62% resolved = $0.1344.
- 6.7 budgets: nested boxes organization > team > tenant > virtual key > agent run, the gateway sees the first four, only the runtime sees the run.
- 6.8 "Who pays for idle": three stacked bars of the $166,323 pool under keys A, B, C, with the $74,845 idle block visible only in B.

### Page faults

None found. Sums in 5.2 to 6.10 and 14 check out.

## ai_gateway_operations/ai_gateway_operations.md

### Clips

**burst-reads-an-empty-token-counter** (A)
- Place: 5 "Token quota" block and 6.2
- Idea: tokens charged after the response let a whole burst in, reserving prompt plus `max_tokens` at admission stops it, and the unused part comes back.
- Rests on: "Sixty requests that arrive in the same two seconds all read `used = 0` and are all admitted"
- Steps: 1 limit 100,000, counter 0. 2 60 requests arrive, each reads 0, all pass. 3 answers land ~40 s later: 156,000. 4 start again: each reserves 2,700. 5 37 fit (99,900), the rest get no. 6 each settles to 2,600, 100 back each. 7 one more fits: 38, 98,800.
- Numbers: all from the 5 block.
- Diagram: adds to the 5 text block.
- Same idea: llm list `calls-pass-the-budget-check-together` (B) and backend `quota-used-up-then-wait`. This one can serve the llm page.

**first-byte-ends-the-safe-retry** (A)
- Place: 5 "Retry window on a streaming request" and 6.4
- Idea: before the client sees a byte the gateway can switch deployments unseen, after that a retry repeats or splices text.
- Rests on: "The commit point is the first byte the client receives, not the first byte the gateway receives."
- Steps: 1 request goes to A. 2 no byte for 1.8 s. 3 switch to B, client saw nothing. 4 first byte at 2.3 s: commit point. 5 1,140 tokens reach the client. 6 B stalls. 7 a blind retry starts from token 0: answer restarts halfway. 8 right way: error event with request id.
- Numbers: 1,800 ms, 2,300 ms, 6,100 ms, 1,140 from 5.
- Diagram: adds to the 5 text block and sequence.

**placeholder-split-across-two-chunks** (A)
- Place: 6.7 "Streaming breaks naive un-redaction"
- Idea: a placeholder cut between two chunks passes a per-chunk replace, a short hold-back buffer keeps it whole.
- Rests on: "A placeholder can arrive split across chunks (`ANONYM` then `IZED_NAME_0`), so a per-chunk replace misses it."
- Steps: 1 prompt: name becomes ANONYMIZED_NAME_0. 2 reply streams "ANONYM" then "IZED_NAME_0". 3 replace per chunk finds nothing, user sees the raw text. 4 start again: keep the last 32 characters back. 5 both halves meet in the buffer. 6 replace works, the real name goes out. 7 cost: output lags a few tokens.
- Numbers: 32 and "1 in 60" from 6.7 and 10. The real name is an `example`.
- Diagram: none, new.

B clips
- **both-deployments-cool-at-once** (B): 12, two deployments, `allowed_fails: 1`, one blip, both leave, alias fails over.
- **budget-refusal-sent-as-429-loops** (B): 10, clients retry a "no money" answer for ever, 3,000 requests a minute.
- **three-gateways-three-counters** (B): 6.2 and 10, APIM counts per gateway, a 100,000 limit admits 300,000.
- **sticky-route-keeps-users-on-the-bad-server** (B): 10 and 7, a small share of requests, a large share of users (30% of Claude Code users).
- Reuse: cache across a policy change: devops list `cached-answer-outlives-the-rollback`. Cross-tenant semantic hit: backend list `two-companies-one-cache-key`.

### Stills

- 6.10 residency: equivalence map -> residency filter -> two fallback chains, `eu` tenant keeps only EU members, others may use global. The filter comes before the chain.
- 6.2 APIM multi-region: three gateways each with its own 100,000 TPM counter feeding one backend sized for 100,000.

### Page faults

- 6.2 text says "Settle into the bucket the request was reserved in", but the `admit` code returns only `reserve`, so the caller has no bucket to pass to `settle`.
- 5 sequence and 6.4: after the first chunk "the client receives a 504". A stream that has sent bytes has already sent its status line, so no 504 can follow. needs source.

## ai_governance_and_model_risk_operations/ai_governance_and_model_risk_operations.md

### Clips

**approval-on-a-name-covers-unseen-retrains** (A)
- Place: 6.4 and 10 "Approval bound to a name"
- Idea: an approval given to a name passes every later retrain under that name, an approval bound to a digest with an expiry passes one set of bytes.
- Rests on: "An approval for `fraud-gbdt` from March approves every later retrain."
- Steps: 1 validator approves the name `limit-model` in March. 2 nine retrains ship under it, each passes its AUC gate. 3 no validator sees any. 4 September: one age band drifted 4 points. 5 start again: approval holds a digest and a date. 6 retrain makes a new digest. 7 admission finds no approval and refuses.
- Numbers: nine retrains, 4 points from 10.
- Diagram: none, adds to the sequence in 5.
- Same idea: `artifact_versioning_and_lineage`, `model_registry_and_packaging` (alias against digest). One clip can serve all if the writer keeps it on approval.

B clips
- **hand-apply-stops-at-admission** (B): 6.5, someone skips CI with kubectl, the cluster refuses a server with no digest or approval.
- **bad-dataset-walks-down-to-live-systems** (B): 6.8 recursive query, one mislabeled snapshot, mark each thing built from it until the live systems. `artifact_versioning_and_lineage` may own it.
- **validators-take-48-get-140** (B): 10, the queue grows each month until teams skip it.
- Reuse: 10 "Vendor alias moved": devops list `alias-moves-the-pinned-model-stays`.

### Stills

- 2 "Mental model": inventory, policy and evidence as three boxes joined on the bundle digest, with "a row with no partner" as the gap.
- 4.4 change envelope: the range a validator approved, a change inside it ships on gates, a change outside goes back to validation.

### Page faults

- 14 "FIX" record: `tier: internal: high` is "computed_from" `money_reversible`, `decides_with_human_queue`, 210,000 people. The 6.2 code has no such autonomy value (it would fail), and the grid gives `high` for money only with no human. Low or medium is what the stated inputs give.

## ai_incident_response_and_reliability/ai_incident_response_and_reliability.md

### Clips

**row-chunk-loses-its-column-header** (A)
- Place: 14 "Root cause" and the BROKEN/FIX chunker
- Idea: cutting a table into row chunks drops the header, so a premium-tier limit answers a basic-tier question with a real citation.
- Rests on: "The chunker change split tables by row without carrying the header row."
- Steps: 1 coverage table with tier header and water damage limits. 2 chunker cuts one chunk per row. 3 the header stays behind. 4 two "Water damage" chunks look alike. 5 a basic customer asks, the premium chunk ranks higher. 6 answer says EUR 50,000, the cap is EUR 5,000. 7 fix: caption and header repeat in every chunk.
- Numbers: 50,000 and 5,000 from 14.
- Diagram: none, new.
- Same idea: `rag_and_vector_index_lifecycle`, llm RAG chunking pages (llm list `chunk-gets-its-context` is the nearby one).

B clips
- **night-sample-too-small-to-page** (B): 14 timeline, bad index at 02:00, 40 to 90 judged turns an hour, the page waits until 08:10.
- **new-judge-looks-like-a-regression** (B): 10, judge and prompt change in one week, prompt rolled back, rate stays down.
- **kill-switch-needs-a-redeploy** (B): 6.3, env var takes 22 minutes and the small model is at the same dead provider.
- Reuse: 6.4 replay against live tools sends the email again: devops list `replay-sends-the-email-twice`. Cached answer crosses tenants: backend list `two-companies-one-cache-key`.

### Stills

- 6.2: a fail-rate line from 0 to 100%: baseline 3.4, ticket 1.5x = 7.5, real regressions 8 to 20, page 3x = 15, page 6x = 30, the 14.4x rule = 72 far to the right.
- 2 "three lags": one timeline: bad change, detected, artifact named, reversed, with the page's example times per lag.

### Page faults

None found. Burn-rate, sample-size, Wilson and budget sums check out.

## ai_networking_and_storage_fabric/ai_networking_and_storage_fabric.md

### Clips

**big-flows-hash-onto-one-uplink** (A)
- Place: 14 changes 2, 12 "Why does plain ECMP perform poorly"
- Idea: a few very large flows hash onto the same uplinks; more queue pairs plus a hash on the queue pair spreads them.
- Rests on: "A collective between two nodes may be one or a few queue pairs, so the hash has little to spread."
- Steps: 1 a leaf with uplinks to the spine (draw 8). 2 a few big flows, path picked by header hash. 3 several pick the same uplink. 4 it queues and pauses, others idle. 5 the step waits for that flow. 6 four queue pairs per flow, hash includes the queue pair. 7 load spreads.
- Numbers: 4 of 32 uplinks carry over half the traffic; QPS 1 to 4; bus bandwidth 68% to 89% (14).
- Diagram: none, new.

**cross-rail-hops-nvlink-first** (A)
- Place: 5 "Rail-optimized leaf layer"
- Idea: to reach another GPU index on another node, data moves over NVLink to the local GPU on that rail, then crosses one leaf.
- Rests on: "Traffic between rails moves to the right GPU over NVLink first (NCCL's PXN), so it still enters the fabric on the correct rail."
- Steps: 1 two nodes, rails as columns, leaves and a spine. 2 A.GPU2 to B.GPU2: one leaf. 3 A.GPU2 to B.GPU5 without PXN: leaf 2, spine, leaf 5. 4 with PXN: NVLink to A.GPU5. 5 NIC5, leaf 5, B.GPU5. 6 compare 3 switch hops and 1.
- Numbers: hop counts from the figure.
- Diagram: adds to the ASCII rail figure.

**stuck-rank-sends-no-packet** (A)
- Place: 6.5, 10 "Ten-minute watchdog"
- Idea: a dead link errors in seconds, a stuck thread sends nothing, so only the 10-minute watchdog sees it.
- Rests on: "A rank that stops calling collectives (a stuck data loader, a deadlocked Python thread) never trips the transport timer, because no packet is in flight."
- Steps: 1 ranks in a collective. 2 case one: a link dies, the NIC retries. 3 error at about 35 s. 4 case two: one rank's loader deadlocks. 5 others wait; nothing on the wire. 6 35 s passes, no error. 7 10 minutes, watchdog aborts.
- Numbers: 4.3 s x 8; 10 min; 16,384 GPUs, about 2,730 GPU-hours (6.5).
- Diagram: none, new.
- Same idea: `training_infrastructure_operations`; ml list `one-dead-rank-stops-all` (B).

B clips
- **missing-rdma-device-trains-on-tcp** (B): 6.3, pod has no RDMA resource, NCCL takes eth0, the loss curve looks normal.
- **roce-sent-on-the-lossy-class** (B): 10, NIC class 0, switch lossless class 3, drops and retries under load.
- Reuse: 2 ring all-reduce bytes: ml list `chunks-go-round-the-ring-twice`.

### Stills

- 6.8: 8 writers, each file on one storage server (0.6 GB/s, 4.8 total, 204 s) beside each file striped on 16 targets (40 GB/s, 25 s).

### Page faults

- Doubt: 14 is an on-prem RoCE cluster whose file system is not named ("Checkpoints go to a parallel file system provisioned at 40 GB/s"), but its 0.6 GB/s per writer and "up to 10 GB/s each" with 16 stripes are the FSx non-EFA cap from 6.8 (5 Gbps per server, x16). needs source.

## ai_release_engineering/ai_release_engineering.md

### Clips

**sticky-chats-never-see-the-kill-switch** (A)
- Place: 6.3 BROKEN/FIX, 10
- Idea: the resolver returns a stored digest before it reads any flag, so a rollback reaches new chats only.
- Rests on: "The 9,000 open conversations on the candidate stayed on it, some for two days, and the kill switch never ran for them because the sticky check returned first."
- Steps: 1 canary on, new chats get a stored tag. 2 guardrail breaks, flag to 0%. 3 new chats get the champion. 4 open chats ask again. 5 stored tag returns first, flags unread. 6 fix: kill and revoked list checked first. 7 open chats move.
- Numbers: 9,000 chats (6.3); 1,900 turns after 30 minutes in the 14 drill.
- Diagram: none, new.

B clips
- **half-rollback-serves-an-untested-mix** (B): 6.4, only the model moves back, new prompt and index stay, citations vanish.
- **flag-outage-ships-the-candidate** (B): 10, the code default names the candidate, pods fall back to it.
- Reuse: 10 shadow called the real tool: devops list `mirrored-charge-bills-the-card-twice`. 6.5 readers before writers: database list `rename-column-two-versions`.

### Stills

- 6.6: one date line: notice 2026-09-30, must-ship-by 7 days before the freeze, freeze 11-26, retirement 11-30, 57 of 61 days usable.

### Page faults

- 14 introduces the `mode: live` YAML as "the one that shipped for the dry-run week"; step 1 says "`issue_refund` in `dry_run` for 100% of conversations".
- 6.6 release note is dated 2026-10-14 and reports "Metrics moved in A/B: task success +1.1 pts"; 14 has the A/B on "Oct 12-26". The same note says "instant until 2026-10-28"; 14 has GA on Oct 29 with the old bundle callable until Nov 5.

## ai_release_engineering/experimentation_for_generative_features.md

### Clips

**day-four-change-credited-to-the-leading-arm** (A)
- Place: 6.8 table, 10 "Bandit declared a winner", 14
- Idea: something lifts all arms on day 4 while the bandit's traffic sits on C, so C's plain average rises.
- Rests on: "C had been favored after a UI change on day 4 that raised acceptance for everyone."
- Steps: 1 four variants, equal traffic. 2 C starts lucky, its share grows. 3 day 4, UI change, every arm up. 4 C holds 78%, so most of its rows are after the change. 5 the others' rows are mostly before. 6 plain means: C ahead by 6. 7 weighted by 1/propensity: 1.2, interval crosses zero.
- Numbers: 78%, 6 points, 3 points for all arms, 1.2 (-0.3 to 2.7) (14).
- Diagram: none, new.
- Same idea: ml list `one-over-p-lifts-the-rarely-shown-arm` (B) is the weighting step.

**timeouts-push-hard-requests-into-the-other-arm** (A)
- Place: 10 "SRM from timeouts", 12
- Idea: the slower arm's timed-out requests fall back and are logged as champion, so the candidate keeps only easy ones.
- Rests on: "Arm B ended with 48.6% of users and looked better because its hardest requests had moved to arm A."
- Steps: 1 users split 50/50, some requests hard. 2 candidate times out more on the hard ones. 3 gateway serves the champion. 4 exposure logged as champion. 5 hard dots move to A's column. 6 B's success rises, its share is 48.6%. 7 fix: log assigned arm, analyze by it.
- Numbers: 3% more timeouts, 48.6% (10).
- Diagram: none for this.

B clips
- **one-users-chats-move-together** (B): 6.2, 5 rows a user, ICC 0.25, the same data gives p 0.009 or 0.066.
- **judge-flips-shrink-the-gap** (B): 6.3, random label flips pull both rates toward 50%.
- **small-arm-runs-on-a-cold-cache** (B): 10, 5% arm TTFT 22% worse, 3% at 50/50.
- Reuse: 6.6 ml list `two-rankers-one-list`; 6.7 ml list `shared-drivers-spoil-the-split`; CUPED ml list `cuped-takes-out-the-past`.

### Stills

- None needed, the page draws the variance parts, the memory grid, the draft order and the novelty curve.

### Page faults

- 6.3: "re-score 500 outputs from last week with the pinned judge and count disagreements with the first score. A flip rate `e` shrinks". If each score flips on its own with rate e, two runs disagree at 2e(1-e), 0.18 for e = 0.10, so the count is nearly twice e.

## artifact_versioning_and_lineage/artifact_versioning_and_lineage.md

### Clips

B clips
- **rebuild-changes-the-tar-digest** (B): 6.1, same weights packed twice, mtimes differ, new digest, the 140 GB cache misses; per-file digests stay.
- **adapter-loads-on-the-wrong-base** (B): 10, shapes match, no error, quality falls on the adapter's own tasks.
- **lifecycle-rule-deletes-data-still-referenced** (B): 10, 90-day rule, model serves 14 months, the audit gets a 404.
- Reuse: 5 alias drift (the page's ASCII timeline is enough): devops list `alias-moves-the-pinned-model-stays`. 5 blast radius: **bad-dataset-walks-down-to-live-systems** (`ai_governance_and_model_risk_operations`). 10 new encoder on old index: ml list `new-query-encoder-old-passage-map`. 14 tool drift: **listing-changes-under-a-running-agent** and **handler-changes-and-the-digest-stays** (`agent_tool_and_mcp_server_lifecycle`).

### Stills

- None needed, the page draws the lineage graph, alias timeline, Merkle manifest, capture sequence, blast-radius tree and release flow.

### Page faults

- 6.4: the lint "catches all four", one of them "a branch name". Its pattern `(@[a-z_]+$|:latest\b|-latest\b|@main\b|/main$)` passes a bare `main` or `@release-2`.
- Doubt, 14: the incident "returned dispute status as an enum code instead of a sentence", and the fix hashes only input and output schemas. A change of values inside a string field leaves the hash as it was.

## case_studies/case_studies.md

Nothing: an index of the ten studies with reading order and two ASCII dependency trees. No faults found.

## case_studies/cross_cutting/ai_release_bundle_and_lineage.md

### Clips

B clips
- **gate-result-written-back-makes-a-new-digest** (B): 10, the pipeline adds `gate.passed` after the gate, so production serves a digest that no gate saw.
- **rebuild-for-prod-picks-up-the-next-prompt** (B): 10, env values in the digest force a rebuild, the alias has moved, v13 ships after v12 passed.
- **two-languages-two-digests** (B): 6.3, `1e-05` and `0.00001` for one number, readers that hash stored bytes agree.
- Reuse: 14 tool redeployed under the same tag: **listing-changes-under-a-running-agent** (`agent_tool_and_mcp_server_lifecycle`). 10 age rule deletes the rollback target: **lifecycle-rule-deletes-data-still-referenced** (`artifact_versioning_and_lineage`, B).

### Stills

- 6.8: one time chart of `deployment` rows as bars per bundle with traffic share, a line at 14:02 crossing the 95% and 5% rows.
- 6.6: nested boxes: `bundle.json` bytes (bundle digest) inside the OCI manifest (OCI digest); an added annotation changes only the outer one.

### Page faults

- 6.4: `components()` has no row for `tools[].mcp_revision`, `index.corpus`, `index.dim`, `model.source`, `code.commit` or `risk_tier`; 5 lists several of them as inside the digest. A change to one gives a new digest, an empty diff and `required_gate` = "none", which the table allows only for "Metadata only, same digest".
- 6.2: `"risk_tier": {"enum": ["T1", "T2", "T3"]}`, but `ai_release_engineering` 4.6 and 14 use T4, so this schema rejects that bundle.

## case_studies/design_a_continuous_training_and_champion_challenger_system.md

### Clips

**champion-scores-zero-on-its-own-approvals** (A)
- Place: Intuition, 4.4, 9 first story
- Idea: only approved payments get labels, so on the frauds that happened the champion caught none and any new decline looks like a gain; a small random approve-anyway slice, weighted up, restores the truth.
- Rests on: "Any comparison built only on those rows measures the challenger on the champion's mistakes and favors the challenger by construction."
- Steps: 1 payments with hidden fraud marks. 2 champion declines the top ones: no label. 3 labels exist only below its line. 4 score both on those: champion 0, a worse challenger 0.214. 5 approve 0.5% of declines anyway. 6 each gets weight 200. 7 true, weighted and broken bars side by side.
- Numbers: true 0.465 and 0.397, broken 0.000 and 0.214, weighted 0.457 and 0.381 (4.4, simulated); 0.5%, weight 200.
- Diagram: none, new.
- Same idea: ml list `action-erases-the-label` covers the training side (9 success erasure); reuse it there.

**velocity-counter-already-counts-this-payment** (A)
- Place: 4.3 BROKEN/FIX
- Idea: the shadow scorer reads the counters after the payment landed, so the challenger sees what the champion could not.
- Rests on: "the velocity counters (`card_txn_count_1h`, `card_amount_sum_24h`) already included the transaction being scored"
- Steps: 1 counter at 2. 2 champion scores with 2. 3 payment lands, counter 3. 4 more attempts of the burst land. 5 shadow reads the store 200 to 900 ms later. 6 it sees the higher count and looks better: +3.1. 7 canary: -0.8. 8 fix: both read the logged vector.
- Numbers: 200 to 900 ms, +3.1 and -0.8 points (4.3); the counts are made up, say "in this example".
- Diagram: none for this.

B clips
- **same-ranking-new-scores-more-declines** (B): 9, scores shift up, the old cut line declines 1.31% in place of 0.90%. Reuse ml list `same-order-wrong-numbers`.
- **early-read-sees-only-the-fast-fraud** (B): 9, +1.4 at day 14 shrinks to +0.1 when slow fraud types arrive.
- **one-attack-day-fills-every-shadow-slot** (B): 4.1, 11 runs in a week, the calendar challenger has no slot.
- Reuse: 4.7 alias race: database list `two-writers-one-pointer`.

### Stills

- 4.5: one day line for one challenger: training rows to day -45, explored rows the gate reuses from day -45 to +7, shadow week 0 to 7, gate day 37, recheck day 67.

### Page faults

- The state chart has "Shadow --> Killed: early read at day 14" on labels "66%-complete" (11), but the table in 5 says "Shadow plus 14-day labels (66% complete) | 21 days". At day 14 the shadow rows are only 7 to 14 days old (38% to 66%).
- 4.5: "Frauds the challenger declines among champion approvals are labeled directly, about 37,000 in NA per shadow week". 37,000 is every approved NA fraud of a week (13,200 x 0.4 x 7); the ones the challenger declines are a part of them.
- Doubt, 9: "NA fraud losses rose 14% (about $2.6 million)" in 6 weeks. 2 gives NA about $0.62M a day, $26M in 6 weeks, where 14% is $3.7M.

## case_studies/design_a_gpu_fleet_driver_and_engine_upgrade_campaign.md

### Clips

**renamed-metric-leaves-the-alert-silent** (A)
- Place: 4.5, 9 first story
- Idea: the exporter renames a series and changes its unit; the old rule reads nothing and never fires, a half fix never or always fires; canonical series keep one line through the switch.
- Rests on: "A rule on the old name evaluates against an empty vector and never fires"
- Steps: 1 a rule `util > 95` watches a line. 2 exporter 4.9.0, the old line stops. 3 rule is quiet, a hot GPU goes unseen. 4 rename only: 0.97 is never above 95. 5 a recording rule reads old or new and converts. 6 one line across the switch, rule at 0.95 fires. 7 absent() pages if the input goes.
- Numbers: 95 and 0.95, 57 rules of 212, 9 pages (4.5, 9).
- Diagram: none, new.
- Same idea: `gpu_observability_and_fleet_health` owns the rename table; one clip for both.

**big-block-size-loses-the-shared-prefix** (A)
- Place: 9 "The block size default changed short-prompt latency"
- Idea: prefix caching reuses whole blocks only, so a 48-token prompt fills three blocks of 16 and no block of 64.
- Rests on: "prefix caching reuses whole blocks only, so the shared prefix stopped hitting"
- Steps: 1 a 48-token system prompt. 2 cut in blocks of 16: three full. 3 next request reuses them. 4 engine bump, block 64. 5 the prompt ends inside block one, which goes on with user text. 6 nothing matches, TTFT up. 7 flag back to 16.
- Numbers: 48, 16, 64, TTFT p95 +11% (9).
- Diagram: none for this.
- Same idea: `inference_engine_operations_and_benchmarking`.

**jobs-hop-onto-the-spare-slice** (A)
- Place: 4.6
- Idea: upgrade and test the empty slice first, then move one job onto it at a checkpoint, and the freed slice becomes the next target.
- Rests on: "Each job moves once, onto a slice already upgraded and tested at scale"
- Steps: 1 slices A, B busy on R580, S empty. 2 S upgraded and tested. 3 job A saves, restarts on S. 4 A's slice upgraded idle. 5 job B saves, restarts on A. 6 B's slice upgraded, now the spare. 7 compare GPU-hours 205 and 691.
- Numbers: 4.6.
- Diagram: can replace the t0 to t3 text block.

B clips
- **old-compat-library-shadows-the-new-driver** (B): 4.1, the image's `LD_LIBRARY_PATH` loads its own libcuda, error 803 after the driver moves.
- **clean-canary-misses-a-tripled-fault-rate** (B): 2, 8 nodes for 48 h see no event one time in ten.
- **dark-telemetry-passes-the-gate** (B): 4.7, no series means nothing exceeds any limit.
- **no-limit-drains-a-quarter-at-once** (B): 9, `maxParallelUpgrades: 0` meets the 25% default, TTFT triples.

### Stills

- 4.2: 2x2 grid, driver R580/R620 by engine v0.33.0/v0.34.0, with the campaign path and each one-step undo landing on a tested cell.

### Page faults

- 2: "peak demand is 78% of provisioned capacity, 12% is the burst reserve we keep for spikes -> at most 8% of nodes may be out". 100 - 78 - 12 = 10.
- 10 gives phase 0, rehearsal and four matrix cells together, 1,200 GPU-hours. 4.2 says each cell takes "about 1.5 days of 16 nodes", which is 16 x 8 x 36 = 4,608 GPU-hours for one.
- 9 says the lint found "23 panels"; the impact table says "23 of 38 dashboards affected".
- Doubt, 4.1: of `cuda-compat-12-9` "On R580 it works", but the page's own `check()` reports "compat package shadows" for that image on 580 too, since 13.0 >= 12.9.

## case_studies/design_a_model_weight_distribution_system.md

### Clips

**rank-1-substring-matches-rank-12** (A)
- Place: 4.3
- Idea: a text match on `rank-1` also takes ranks 10 to 15, so the leader pulls 901 GB, nothing fails, only time shows it.
- Rests on: "`\"rank-1\" in \"model-rank-12-part-0.safetensors\"` is true."
- Steps: 1 sixteen rank files, node 0 wants 0 to 7. 2 match rank-0 to rank-7. 3 rank-1 also lights 10 to 15. 4 the bar runs to 901 GB, not 515. 5 engine opens its eight, no error. 6 fetch 51 s becomes 90 s. 7 match on an integer annotation, 515.
- Numbers: 4.3.
- Diagram: none, new.

**seeds-take-one-copy-peers-do-the-rest** (A)
- Place: 2 "Fan-out arithmetic", 11 Q "How does P2P keep 64 nodes"
- Idea: direct pull asks the origin for every node's bytes; with peers each unique byte leaves the origin once and supply grows as nodes fill.
- Rests on: "the scheduler assigns pieces so peers holding them serve others"
- Steps: 1 one origin, 64 empty nodes. 2 all pull from it, 33 TB, 659 s. 3 restart: seeds take each piece once. 4 nodes get different pieces. 5 they trade pieces, more uplinks join. 6 origin sent 1,030 GB, 51.5 s planned.
- Numbers: 2.
- Diagram: adds to 3.
- Same idea: check `devops` container registry and image pull pages.

**moved-tag-leaves-a-mixed-fleet** (B): 9, a tag moves, the URI cache keeps old bytes on 23 nodes. Reuse `tag-moves-digest-stays` (devops).

**liveness-kills-the-compiling-group** (B): 9, 150 s compile meets a 120 s probe and loops 14 minutes. Reuse any probe-restart clip.

B clips
- **slow-disk-sets-the-p100** (B): 4.5, two spare groups, keep the first 32 ready. Like `one-straggler-sets-the-clock` (llm).
- **pre-seed-off-the-critical-path** (B): 4.6, fetch moves from scale-out to canary start.
- **pinned-version-survives-the-new-one** (B): 4.4, previous stays pinned, the older one is evicted.
- **fallback-stampede-gets-503** (B): 9, all agents hit the origin at once, 12 GB/s; a token bucket.

### Stills

- 4.3 or 9: rank-to-node map with the broken match shaded, if the clip is not made.

### Page faults

- none found.

## case_studies/design_a_multi_tenant_lora_serving_platform.md

### Clips

**hot-adapter-spills-to-the-next-pod** (A)
- Place: 4.3
- Idea: each adapter has a fixed pod order and takes the first pod under a load cap, so a hot adapter spreads and a cold one stays put.
- Rests on: "walk the adapter's fixed pod order and take the first pod whose in-flight count is under `c` times the pool mean"
- Steps: 1 pods in a row, each with a load bar and a cap line. 2 random: a request lands on a pod without the adapter, disk read. 3 pure hash: the hot adapter piles on one pod, 16.89x. 4 cap on: pod one fills to the line. 5 next request walks to pod two, loads once. 6 cold adapter still returns to its first pod. 7 miss 3.6%, busiest 1.10x.
- Numbers: 4.3 simulator output, c=1.1.
- Diagram: adds to the miss-rate chart, which shows no load.
- Same idea: `full-server-passes-key-on` (hld, bounded loads); build once. Check `lora_adapter_serving_and_lifecycle` 6.6.

**old-adapter-loads-on-the-new-base** (A)
- Place: 4.5, 9 first story
- Idea: a sync filter on the family name copies old adapters to new-base nodes; shapes match, so nothing errors.
- Rests on: "the resolver loads them on request"
- Steps: 1 old pool and new pool, both labelled b8. 2 filter by family copies every old adapter to new nodes. 3 a stale canary entry routes there. 4 adapter loads, shapes fit. 5 latency and errors flat, task score 7 points down. 6 digest filter, digest directory, digest pool name: the copy is refused three times.
- Numbers: 212 adapters, 31 hours, 7 points (9).
- Diagram: none, new.

**gateway-ttls-expire-one-by-one** (A)
- Place: 9 second story, 4.1
- Idea: after a rollback each gateway keeps the bad version until its own TTL ends; a pushed revision flips all and reports back.
- Rests on: "each gateway expired its cache on its own clock"
- Steps: 1 registry and several gateways on v9. 2 registry rolled back in 20 s. 3 gateways still send v9, clocks differ. 4 they flip one at a time over 10 min, 9,000 bad replies. 5 again with push: revision number to all. 6 each reports it, done in 6 to 14 s.
- Numbers: 9.
- Diagram: none, new.
- Same idea: prompt or release pages with cached config; one clip for all.

B clips
- **traffic-order-moves-most-traffic-first** (B): 4.6, same 18 h of retrains, 80% of traffic at hour 4 or hour 15.
- **every-node-acks-before-the-alias-flips** (B): 4.2, the sequence diagram shows it.
- **version-sweep-turns-over-the-slots** (B): 4.7, 9, a tenant inside its budgets slows other tenants; a cap of 20 stops it.
- **old-pool-lingers-under-the-new-one** (B): 4.6 chart shows it.

### Stills

- none needed.

### Page faults

- 4.2: "A node that does not ack within 4 minutes is cordoned from the pool's routing". 8 alert: "A node more than 5 minutes behind the published revision | Ticket; cordon after 10 minutes".
- Doubt, 9 sweep story: 450 versions over 9 pods is 50 a pod, under `--max-cpu-loras 128`, yet "each pod's slots and CPU cache turned over every few seconds".

## case_studies/design_an_agent_sandbox_fleet.md

### Clips

No new A clip: the page's moving ideas have clips already.

- Reuse: **rare-miss-decides-the-p99** (backend) for 4.2, cold share crossing 1% moves p99 from 476 ms budget to 42 to 50 s.
- Reuse: **burst-drains-the-pool-refill-comes-late** (this list) for 9 "top-of-hour surge": 33.4/s, 273 cold claims. See fault 1.
- Reuse: **new-template-empties-the-pool** (this list) for 9 "Recreate at peak".
- Reuse: **env-on-claim-skips-the-full-pool** (this list) for the Suspended and PVC cold paths.
- Reuse: **one-more-shard-moves-most-keys** (database) for 4.3, modulo moves 83.3% of tenants, rendezvous 16.1%.

B clips
- **park-keeps-the-diff-not-the-pod** (B): 4.5, diff saved, pod deleted, resume takes a warm pod and applies it.
- **one-sandbox-names-another-session** (B): 4.4, the proxy trusts `X-Session` and hands over its scopes; a signed token stops it.
- **retained-claims-fill-etcd** (B): 9, 8 GB a day against 2 GiB, read-only in 6.4 h.

### Stills

- 3 "Session lifecycle" (prose only): states Starting, Active, Parked (5 min idle, diff saved, no sandbox), back to Starting on return; ends Ended, Expired (4 h) or Deleted (14 days after park).

### Page faults

- 9 surge: "The 1,230 ready sandboxes empty after 36.8 s". About 750 replacements (16.7/s x 45 s) are already in flight and land in those 45 s. If 1,230 are all ready, the pool outlasts the minute; if 1,230 counts them, about 480 are ready and it empties near 29 s. The 273 cold claims hold only under the second reading.
- Doubt, 8 runbook: "the longest token TTL (1 hour here)" against a 4 h session cap; the page shows no token refresh.

## case_studies/design_an_ai_governance_and_model_inventory_platform.md

### Clips

**audit-reads-todays-tier-for-marchs-decision** (A)
- Place: 4.1, 9 third story
- Idea: the tier changed after the decision; a join to the current row shows a breach that did not happen, a join by valid time shows none.
- Rests on: "The broken query reports a separation-of-duties breach that did not happen"
- Steps: 1 timeline of one model, tier medium. 2 March 14 decision, approved by a reviewer. 3 June 1 tier goes high, recorded June 3. 4 audit today. 5 current-row join picks high: reviewer not enough, breach. 6 valid-time join picks medium: pass. 7 the gap June 1 to 3 shows "known then" differs from "true then".
- Numbers: 4.1 code.
- Diagram: none, new.

**envelope-baseline-walks-with-each-release** (A)
- Place: 4.3, 9 "Envelope that moved", Q "Why measure envelope deltas"
- Idea: a limit measured from the last release lets many small drops pass; measured from the last validated bundle, the third one stops.
- Rests on: "Per-release deltas let small changes add up unseen"
- Steps: 1 validated score, a 1 point fence below it. 2 release drops 0.5, fence moves down with it. 3 repeat to 14 releases, all pass, 7 points lost. 4 rewind: fence stays fixed. 5 releases one and two pass. 6 release three crosses, goes to a validator.
- Numbers: 14 x 0.5 = 7 (4.3).
- Diagram: none, new.

B clips
- **name-match-hides-the-unapproved-copy** (B): 4.2, a still shows it as well.
- **route-by-change-shrinks-the-validator-queue** (B): 4.3, 10, 825 changes split to 701, 107 and 17.
- **reviews-pile-into-one-month** (B): 4.4, the chart shows it.
- **unbound-snapshot-gets-403** (B): 3, 4.5, a config edit moves the snapshot, the gateway key refuses.
- Reuse: **dead-webhook-blocks-every-write** (devops) for 9 "Fail-closed webhook blocked a fraud rollback".

### Stills

- 4.2: five observations against three records, name match against key match, with the three wrong links in red.

### Page faults

- 9 provider story: "41 systems used, 9 of them high tier", "Fix: vendor concentration on the dashboard with a 25% alert". 8 sets it on "High-tier systems per provider snapshot | Over 25% on one snapshot". 9 of 270 is 3%, of the 45 high-tier GenAI systems 20%. The alert would not have fired.
- Doubt, 10: "The gateway check runs 625 decisions a second on average". 625/s is all 54M decisions a day, card fraud too; 2 gives GenAI 4M a day, about 46/s.
- Doubt, 9 provider story: "60 days' notice" then "2,720 hours of full validation inside 30 days".
- Doubt, 9 webhook story: the OPA pods were gone; a `failurePolicy: Fail` webhook that cannot be reached admits nothing from a local cache.

## case_studies/design_an_ai_quality_incident_response_program.md

### Clips

**night-uploads-push-the-running-sum-over** (A)
- Place: 4.2
- Idea: a change detector with one baseline reads more scans at night as a regression; expected failures must follow the hour's mix.
- Rests on: "so a mix shift is not a regression"
- Steps: 1 a running sum over hourly batches, a threshold line. 2 day: scans 20%, sum stays at 0. 3 night: scans 45%, failures 11.75%, sum climbs past 12, page, nothing changed. 4 raise the line to 400: quiet, but the real change is found 8 h late. 5 expected rate now moves with the mix: nights flat. 6 a second sum for the new model id: 5.2, then 18.4, page.
- Numbers: 4.2 code and text.
- Diagram: none, new.
- Same idea: `ai_incident_response_and_reliability` 6.5 (check), any CUSUM in `ml` drift pages.

**rolling-baseline-follows-the-drop-down** (A)
- Place: 9 "The rolling baseline", 4.1 "Frozen reference"
- Idea: a trailing 7-day reference moves down with a slow drop, so the gap that should alert closes; a frozen week keeps it.
- Rests on: "A rolling window absorbs a provider's gradual ramp."
- Steps: 1 daily success line at 92, 7-day window behind it. 2 the model ramps, line falls. 3 window slides, its average falls too. 4 after days the gap is gone, no flag. 5 rewind with the reference fixed at 92. 6 gap stays, alert holds until a release resets it.
- Numbers: 92, 84.6, 7 days. Do not show 2.1 points, see fault 1.
- Diagram: none, new.

**old-score-was-given-by-an-older-judge** (B): 4.5, stored 89% against today's 82.5% fails a good snapshot; the same judge gives the old one 83%, paired rows pass it.

B clips
- **new-cohort-is-down-while-the-average-slides** (B): 4.2, the chart shows it.
- **blocked-model-id-is-thrown-back** (B): 4.4, the provider answers with the blocked id, the gateway retries on the alternate.
- Reuse: **alias-moves-the-pinned-model-stays** (devops) for the story in Intuition.

### Stills

- none needed.

### Page faults

- Doubt, 9: "Provider A's six-hour ramp, followed by a day at 100%, moved the trailing baseline down by 2.1 points within 3 days". The change was mitigated 34 h after it began. 7.4 points x 34 h / 168 h is at most 1.5.
- 4.4 route pins `extract-large` to Provider A with `extract-large-alt` on Provider B as the fallback, and the kill switch moves traffic "to its qualified alternate". The 3 sequence shows "G->>P: requests pinned to pa-large-0611" after the block.

## case_studies/design_an_ai_release_pipeline.md

### Clips

**second-promotion-erases-the-first** (A)
- Place: 4.2 "The race", 9 "Lost update"
- Idea: two releases pass their gates against champion A; the later one carries the old prompt and undoes the earlier one, and each swap looks clean.
- Rests on: "Prompt v15 is gone, no gate ran on the result"
- Steps: 1 champion A: v14, top_k 8. 2 R1 copies A, sets v15. 3 R2 copies A, sets top_k 12. 4 R1 promotes. 5 R2 promotes: champion is v14 plus 12. 6 rewind: R2's swap checks "is champion still A", refused. 7 merge onto R1: v15 plus 12. 8 gate again, promote.
- Numbers: 4.2 code.
- Diagram: none for this, new.
- Same idea: `two-writers-one-pointer` (database); same motion, can share the layout.

B clips
- **old-champion-scores-meet-a-new-judge** (B): 4.3, the cache key without the judge. Reuse `old-score-was-given-by-an-older-judge` (this list).
- **canary-passes-because-it-saw-too-little** (B): 9, 600 requests seen, 3,200 needed.
- **shadow-collects-a-count-not-a-share** (B): 4.4, a fixed 50,000 against a flat 20%; the table shows it.
- **revoked-digest-drains-to-zero** (B): 4.5, the sequence diagram shows it.
- **forced-migration-jumps-the-budget-queue** (B): 4.3, 7 features run, 2 wait, the reserve stays.

### Stills

- 4.2 "Lanes": a bar of 1,000 user buckets with the champion, a canary lane of 20 to 50, an A/B lane of 100 and its control of 100, and the caps of 8 lanes and 25%.

### Page faults

- none found.

## case_studies/design_an_embedding_model_migration.md

### Clips

**backfill-brings-the-erased-document-back** (A)
- Place: 4.3, 9 first story
- Idea: the delete reaches the new index before the backfill has written the row, so it does nothing, and the old snapshot then writes the document.
- Rests on: "A plain delete on a row the backfill has not written yet is a no-op"
- Steps: 1 snapshot holds d2 at LSN 95, new index empty. 2 delete d2 at LSN 120 arrives, finds nothing. 3 backfill writes d2 at 95. 4 erased text is searchable. 5 again: the delete leaves a tombstone at 120. 6 upsert 95 meets it and is refused. 7 a stale d1 update is refused the same way.
- Numbers: LSN 95, 100, 110, 120; 412 documents found (9).
- Diagram: replaces the "Broken" sequence, adds the fixed half.
- Same idea: `rag_and_vector_index_lifecycle` (check); one clip for both.

B clips
- Reuse: **new-model-queries-miss-old-vectors** (llm) for 11 "Why can't you re-embed in place".
- **two-indexes-overflow-the-ram** (B): 2, 58% plus a second index, 133%, 100% at 512 dims, 8 nodes added, later 12 fewer.
- **tenants-cross-over-one-wave-at-a-time** (B): 4.6, a failing stratum waits while the rest move.
- **cached-old-answers-blank-the-canary** (B): 9, 22% served from v1 cache until the space id joins the key.
- **narrow-cosine-band-hands-ranking-to-bm25** (B): 9, fusion weight tuned for 0.30 to 0.90, new scores 0.55 to 0.80.
- **frozen-old-index-restores-erased-data** (B): 4.5, v1 must keep taking deletes after cutover.

### Stills

- 9 fusion story: two number lines of cosine scores, 0.30 to 0.90 and 0.55 to 0.80, with the weight 0.7.

### Page faults

- 4.5: "A backfill row older than the ACL patch is rejected by the guard". The guard of 4.3 compares with the stored row and the delete tombstone only. An ACL patch for a chunk not yet written finds no row and leaves no tombstone, so the backfill row with the old ACL is accepted. Same bug as the delete.

## case_studies/design_an_on_device_model_delivery_system.md

### Clips

**kill-waits-for-each-phone-to-fetch** (A)
- Place: 4.8
- Idea: a kill is only a new manifest, so the fleet obeys it phone by phone, and an offline phone obeys it when its old manifest expires.
- Rests on: "a kill at hour 0 leaves 1.5% of treated phones\nrunning the old state until their TTL runs out."
- Steps: 1 all phones run the model. 2 manifest says kill, nothing is pushed. 3 by 6 h most fetch and switch. 4 by 24 h more. 5 a few stay offline on the old model. 6 their manifest turns 72 h old. 7 they go to cloud.
- Numbers: 80% at 6 h, 93% at 24 h, 98.5% at 72 h, TTL 72 h.
- Diagram: adds to the 4.8 table.
- Same idea: `edge_and_on_device_deployment` (check); one clip for both.

B clips
- **new-salt-per-stage-redraws-the-cohort** (B): 4.2, 1% to 5% keeps 90 of 2,094 phones; one salt keeps all.
- **stage-flip-packs-the-downloads-into-ten-minutes** (B): 4.4, 45,420 against 556 Gbit/s with night slots and tickets.
- **full-local-kill-floods-the-cloud-pool** (B): 9, 1,500 to 4,100 QPS, GPUs take 25 min, all four features fail.
- **finishers-are-not-a-fair-sample** (B): 9, fast new phones finish first, 4.1 points against 0.6 by assigned arm.
- **base-and-adapters-swap-as-one** (B): 8 campaign, staged next to the old pair, swapped together.
- Reuse: **old-adapter-loads-on-the-new-base** (this list) for 9 "Adapter on the wrong base".

### Stills

- 4.5: chain of the two signatures. Pipeline signs files, controller verifies and copies digests into the manifest, HSM key signs it, phone checks signature, `issued_at`, chunk hashes, adapter base.

### Page faults

- Version anchor and 5 say ExecuTorch v1.6.0; 7 says "v1.5.1".
- 9 "4 GB in Settings": "T3 phones on 64 GB storage showed the app at 4.2 GB". T3 runs the 1B base of 0.60 GB; old, new and copy make 1.8 GB. Also "The first base wave kept the old base": a first wave has no old base.
- 4.1 "four phone variants plus the cloud twin", but the matrix below names five variants (q3b-qnn-v79, q3b-q4-xnnpack, q1b-q4-xnnpack, q3b-coreml, q1b-coreml).
- Doubt: local use needs a "manifest younger than 72 hours", manifests are signed "when a stage changes", and a stage holds 7 days. If age counts from `issued_at`, local inference stops on day 4.
- Doubt: the runbook sets `killed` for one device class; the 4.3 code has `killed` only on the whole release.

## continuous_training_and_refresh_policy/continuous_training_and_refresh_policy.md

### Clips

**clean-rows-turn-into-fraud-later** (A)
- Place: 5 label maturity, 6.2
- Idea: a recent payment looks legitimate only because its chargeback has not come, so training on it teaches that new attacks are safe.
- Rests on: "Rows from the last 60 days look partly legitimate only because their chargebacks have not\narrived yet."
- Steps: 1 days of payments, no labels. 2 chargebacks arrive weeks late. 3 old days fill, new days look clean. 4 train to yesterday: the new attack reads safe. 5 time passes, clean rows turn to fraud. 6 cut the window at the 97% line.
- Numbers: 81% at 30 days, 97.1% at 60, cut at 61 days, 0.14% read against 0.21% true.
- Diagram: adds motion to the maturity diagram.

B clips
- **small-losses-add-up-past-the-anchor** (B): 6.3, each promotion slips, the sum crosses the 1.0 point budget.
- **retrain-moves-the-score-that-fired-it** (B): 10, PSI trigger loop, 31 models in 9 days.
- **stale-judge-grades-the-new-base** (B): 5 cascade and 10, recalibrate the judge first.
- Reuse: **same-order-wrong-numbers** (ml list) for 6.11 and 10, "Threshold left behind", 2.0% to 3.1%.
- Reuse: **action-erases-the-label** (ml list) and **champion-scores-zero-on-its-own-approvals** (this list) for 6.10.

### Stills

- 6.3: two by two of champion hit or miss against challenger hit or miss; only the 4% that differ count. 12,500 frauds against 100,000 unpaired.

### Page faults

- 6.5: "The aggregate score hid this: it rose in both runs." The table's own rows, weighted by n, give -930 / 4,500 = -0.21 points for the run without replay. It fell.
- 6.3: "Each promotion may lose up to 0.3 points\ninside noise". The code promotes only if delta minus half-width is at least -0.3. At 12,500 frauds and 4% discordance the half-width is 0.35, so every promoted challenger measured +0.05 or better.
- Doubt: 6.7 "differ by three orders of magnitude in cost": $60 a day against $12,000 is 200 times.
- Doubt: the 5 matrix lets a low-risk prompt change auto-promote with a veto (V 24h); the Q&A on a retired model says it "requires human approval for production".

## dataset_and_label_versioning/dataset_and_label_versioning.md

### Clips

B clips
- **expiry-takes-every-untagged-snapshot** (B): 6.2 and 10, ids stay in the manifest, bytes go after 5 days, a tag keeps one.
- **one-matching-band-makes-a-pair** (B): 6.6, 128 hashes in 16 bands of 8; after `lowest-card-is-the-same` (cs_fundamentals).
- **guideline-edit-splits-the-annotators** (B): 6.4 and 10, same label, two readings, kappa 0.78 to 0.55.
- **pre-label-grades-its-own-model** (B): 10, accepted pre-labels stored as `human`, the same family scores 6 points high.
- Reuse: **erased-name-comes-back-with-the-sync** (backend) for 10 "Erased rows came back from a backfill".
- Reuse: **old-snapshots-hold-old-files** (database) for 5 erasure and 6.7, deleted bytes stay readable.
- Reuse: **branch-is-a-pointer** (database) for 5 "Zero-copy branch".

### Stills

- 6.4: two by two of annotator A and B (225, 75, 25, 675) with the 0.60 that chance alone would give.

### Page faults

- 6.3: "every v3 `refund` row has to be relabeled or dropped" (the Q&A says the same). 14: relabeled 25,000 of 120,000 and "mapped the rest by keyword".
- 6.6: the code counts every LSH candidate as a leak. 5 and the Q&A say candidates are checked first with the signature estimate.
- Doubt: 14 keeps old training branches 30 days after a request, and the default GC retention is 14 days more. The bytes can live past the one month of 6.7.

## decision_models/decision_models.md

### Clips

**label-scores-hide-the-word-that-moved** (A)
- Place: 5.3, 6.2, 10.6
- Idea: the engine rescales only the label tokens to 1, so the returned numbers look fine while the model's probability has left for other words.
- Rests on: "The returned probabilities still summed\nto 1 over the labels, so every dashboard looked healthy, but mean `label_mass` on a `yes_no`\nquestion fell from 0.9 to 0.3"
- Steps: 1 whole vocabulary, most mass on `yes` and `no`. 2 cut out the two, rescale to 1. 3 template changes. 4 mass moves to `Yes` and `No`. 5 cut and rescale again: bars still fill 1. 6 only the mass meter falls. 7 scores are now noise.
- Numbers: mass 0.9 to 0.3 (10.6); A 0.781, B 0.174 (5.3).
- Diagram: adds motion to 5.3.

B clips
- **threshold-slides-toward-the-costly-miss** (B): 6.7, cut moves 0.50 to 0.07, false alarms 190 to 1,083, cost $5,290 to $4,089.
- **warm-cache-flips-a-borderline-item** (B): 6.8, 0.47 cold, 0.54 warm, across the 0.50 line.
- Reuse: **alias-moves-the-pinned-model-stays** (devops) for 10.1, share above 0.8 falls 71% to 54%.
- Reuse: **bins-bend-back-to-the-line** (ml) for 6.5, ECE 0.084 to 0.019.

### Stills

- None needed. 5.3 to 5.5 draw the hard parts.

### Page faults

- 14: the broken case says "Swapping it changes no artifact byte", so the digest stays the same. The incident then ends with "Rollback to the previous bundle digest took 6 minutes", which would not bring the old model back.
- Doubt: 14 step 6 gets 16 events a second per GPU from 1,500 tokens an event, with three questions. 6.1 says each question is its own prefill, and 5.3 puts the ticket after the options, so the three may not share it.

## deployment_targets_and_serving_patterns/deployment_targets_and_serving_patterns.md

### Clips

**each-timeout-restarts-the-job** (A)
- Place: 6.4, 10 first pitfall, 14
- Idea: one slow call fails the whole stream job, the restart sends the old events again, and the extra calls make the server slower.
- Rests on: "Every timeout failed the job, every restart replayed 90 seconds of events, the\nreplays added load, and consumer lag reached 25 minutes."
- Steps: 1 events flow, model answers in time. 2 server slows past 1 s. 3 one call times out, job dies. 4 restart at checkpoint. 5 old events hit the slow server again. 6 next timeout, lag grows. 7 override: emit a rules score, job lives.
- Numbers: 1 s timeout, p99 1.4 s for 20 min, 90 s replayed, lag 25 min.
- Diagram: adds to 5.3.

B clips
- **ack-before-the-write-loses-the-job** (B): 6.2, worker dies between the two. Mirror of `crash-before-offset-saved` (hld); one clip can show both orders.
- **replay-flips-a-hidden-post** (B): 6.4 and 10, a replayed event gets another label; the output log stops it.
- **append-backfill-leaves-two-rows** (B): 6.3, loader picks one at random, half the pages stay old.
- **long-prompt-fills-the-shared-pool** (B): 5.4, a slot is free but the tokens are not. The still shows most of it.

### Stills

- 14: before and after. One 16-GPU endpoint against three paths (queue, SSE pool, decision pool) with GPUs by day (12) and night (8).

### Page faults

- 4.3: "The dedicated cluster column is all checks or calls". Its In-process row is ✗.
- 6.2 FIXED code: a redelivery finds the result, acks and returns. If the first worker died after `store.put` and before `jobs.mark_done`, the job is never marked done and the client polls for ever.

## deployment_targets_and_serving_patterns/multi_region_and_multi_tenant_serving.md

### Clips

B clips
- **moved-chats-arrive-with-cold-caches** (B): 5.3, 6.2, requests rise 1.5x, prefill work 270k to 720k tokens a second.
- **fail-back-moves-everyone-twice** (B): 10, all sessions return at once and pay a second cold prefill.
- **big-prompts-slip-under-the-request-limit** (B): 6.5, 2 requests a second bring 200k tokens against 30k for 20.
- Reuse: **next-region-falls-too** (hld) and **zone-loss-spare-capacity** (hld) for 5.4 and 6.1, 42.5% to 70.8%.
- Reuse: **one-tenant-fills-the-single-line** (devops) for 6.5 weighted fair queues.

### Stills

- 6.5: two pairs of bars, requests a second (20 and 2) against prompt tokens a second (30k and 200k).

### Page faults

- Doubt: 14 says "EU interactive load needed 60 GPUs ... of which 40% was free tier and batch". Batch is not interactive load, and the next lines run batch on the spare GPUs.

## distributed_inference_and_disaggregation/distributed_inference_and_disaggregation.md

### Clips

**long-prompt-stalls-every-stream** (A)
- Place: 5 colocated vs disaggregated, 10
- Idea: a new long prompt shares the decode step, so every running answer pauses; a separate prefill pool keeps the steps even.
- Rests on: "A 2,048-token chunk on a 70B TP4 replica costs about 160 ms of compute and lands inside a\n30 ms decode step."
- Steps: 1 four answers grow, 30 ms a step. 2 a long prompt arrives. 3 its chunk joins a step: 190 ms, all answers freeze. 4 smaller chunks: 70 ms, more freezes, first token late. 5 move prefill to its own pool. 6 KV crosses in 14 ms. 7 decode steps stay near 32 ms.
- Numbers: 30, 190, 70, 33 ms; 14 ms for 2.0 GB.
- Diagram: replaces the three step rows in 5.
- Same idea: `llm` vLLM and inference pages (chunked prefill); one clip for both.

B clips
- **hot-template-queues-one-pod** (B): 10, prefix score alone sends 70% to one pod, queue 200, three idle.
- **rollout-mixes-kv-types** (B): 10 and 14, new decode reads old prefill's blocks, fluent wrong text, no error.
- Reuse: **turn-two-lands-on-a-cold-pod** (llm) for 10 round robin, 26% to 93%.
- Reuse: **one-dead-rank-stops-all** (ml) for 6.2, add the group restart.
- Reuse: **big-block-size-loses-the-shared-prefix** (this list) for 6.7.

### Stills

- None needed. The page draws placement, path, handoff, step times and transfer times.

### Page faults

- 14: "The team held the SLOs only by keeping replicas below\n40% utilization, hence 48 of them." The same fleet's table row has TTFT 2.4 s and ITL 70 ms against SLOs of 1.5 s and 60 ms, and goodput of 24 requests/s against a peak of 40.

## edge_and_on_device_deployment/edge_and_on_device_deployment.md

### Clips

**few-header-bytes-shift-every-chunk** (A)
- Place: 5 "Bytes on the wire", 6.4
- Idea: fixed cut points stay put while the bytes slide, so a tiny header change renames every chunk; cuts on tensor edges slide with the bytes.
- Rests on: "a header that grows by a few bytes shifts every fixed-offset 64 MB chunk after\nit and changes every hash"
- Steps: 1 file cut into 27 chunks, each named by hash. 2 the header grows a few bytes. 3 all later bytes slide, cuts stay. 4 every hash changes: 1.7 GB to fetch. 5 rewind, cut on tensor edges. 6 header grows. 7 cuts slide with the tensors: one new chunk, 64 MB.
- Numbers: 27 chunks, 64 MB, 1.7 GB.
- Diagram: adds to the three grids in 5.

**coin-flips-hide-each-answer-and-keep-the-rate** (A)
- Place: 6.8, 12 last question
- Idea: each phone tells the truth or flips a coin, so no report proves anything, yet the noise can be subtracted from the total.
- Rests on: "each device\nreports the true bit with probability `p` and a fair coin otherwise."
- Steps: 1 100 phones, 30 rejected. 2 each tosses: truth or coin. 3 half report truth. 4 half report a coin. 5 40 say rejected. 6 take away the coin share, 25. 7 divide by 0.5: 30.
- Numbers: p 0.5, observed 0.40, (0.40 - 0.25) / 0.5 = 0.30. The 100 phones are made up to show it.
- Diagram: new, at 6.8.

B clips
- **device-changes-matrix-rows-during-the-day** (B): 5, the same 8 GB phone moves to the low-power row by night.
- **purged-cache-downloads-again-and-again** (B): 10, iOS clears `Library/Caches`, the app fetches 1.2 GB on cellular, repeat.
- Reuse: **kill-waits-for-each-phone-to-fetch** (this list) for 6.6 and the TTL pitfall.
- Reuse: **half-written-checkpoint-never-gets-the-final-name** (llm) for 6.3 and "Partial file at the live path".
- Reuse: **old-adapter-loads-on-the-new-base** (this list) for 6.1 `adapter.base_digest`.

### Stills

- 6.7: grid of app version against model format or operator set, with the failed cell going to cloud.

### Page faults

- 6.3 calls it an atomic swap, but it is two renames: "after the old `active` has been renamed to `previous`." and "The app reads only `active`." A kill between them leaves no `active`.
- Doubt: 10 has a "410 MB model in its APK", APK "back to 95 MB" without it, and "The base\nmodule still fit Play's 500 MB cap". 95 + 410 = 505 MB, unless compression covers the gap.
- Doubt: 14 rolls out by "Depot-level cohorts", but the manifest has a `percent` and the 6.6 code hashes `install_id`, which splits each depot.

## evaluation_gates_and_eval_sets/evaluation_gates_and_eval_sets.md

### Clips

B clips
- **stored-score-falls-behind-the-set** (B): 10, the set gains 120 harder items, every new one is blocked by 3 points, the tolerance goes to 4, a real 3 point drop passes.
- **blocks-move-holdout-gate-dev-retired** (B): 5 rotation, one 25% block moves a step each quarter and a new one enters.
- **judge-alias-moves-both-arms** (B): 10, pass rates drop 6 points for champion and candidates alike.
- Reuse: **judge-score-rises-as-users-leave** (llm) for a team that studies the gate set.

### Stills

- None needed. The page draws the tiers, slice grid, lifecycle, rotation and judge matrix.

### Page faults

- 14: "The 6% slice could move the aggregate by at most about 0.5 points". 6% x 9 points is 0.54 for this loss; a larger loss moves it more.
- 12: the 3/400 bound is per attack, but "at 10M requests a month that still allows tens of thousands of\nsuccessful attacks" applies it to all requests.
- Doubt: 6.1 has `es: 240` items in all, and 14 rebuilds the Spanish refunds slice alone at 240. The 5 grid also has no English refunds and no other Spanish intent.

## evaluation_gates_and_eval_sets/statistics_of_release_gates.md

### Clips

**small-passes-add-up-to-a-big-loss** (A)
- Place: 2, 6.7, 10 "The ratchet nobody saw"
- Idea: each pass becomes the new bar, so the bar slides down with the releases; a frozen anchor does not slide.
- Rests on: "Each release becomes the next champion, so a gate\nthat compares only with the current champion lets small losses stack."
- Steps: 1 champion bar. 2 a candidate 0.6 lower slips through the noise. 3 the bar drops to it. 4 repeat 20 times. 5 the bar is far below the start, no gate failed. 6 rerun with a frozen line 2 points down. 7 candidates stop at it.
- Numbers: 20 releases of -0.6: points lost 3.36, 7.53, 3.64, 1.43 (simulated on the page).
- Diagram: adds to the "Quality lost" bar chart.
- Same idea: `ai_release_engineering` holdback or baseline drift (check); one clip for both.

**agreeing-items-cancel-and-the-regression-shows** (A)
- Place: 5 paired counts, 6.3
- Idea: items both arms get the same say nothing about the gap; drop them and the split of the rest is the signal.
- Rests on: "The 555 concordant items carry no information about the difference."
- Steps: 1 600 item dots, two arms. 2 unpaired interval spans zero. 3 pair each item. 4 the 479 both-pass leave. 5 the 76 both-fail leave. 6 45 remain: 31 lost, 14 gained. 7 interval shrinks below zero.
- Numbers: [-7.0, +1.4], p 0.19; [-5.0, -0.7], p 0.016.
- Diagram: adds to the McNemar grid.

**stop-at-the-first-green-crosses-by-luck** (A)
- Place: 6.8, 10 "Stopping at the first green"
- Idea: a running score wanders, so many looks give many chances to cross a flat line; a line that starts high and comes down does not.
- Rests on: "Running items in batches and stopping at the first significant look inflates the error rate."
- Steps: 1 no real change. 2 the running z wanders. 3 line at 1.96. 4 it crosses at look 2, the run stops. 5 let it run: it comes back. 6 draw O'Brien-Fleming 4.56 down to 2.04. 7 the early wobble stays under.
- Numbers: false positives 14.1% against 5.0%; z 4.562, 3.226, 2.634, 2.281, 2.040. The walk itself is made up.
- Diagram: adds to the look table.

B clips
- **ten-slices-ten-chances-to-block** (B): 6.4, 10, a neutral change is blocked by one of 10 tests 40% of the time.
- **forty-one-of-forty-one-is-not-certain** (B): 6.1, the Wald bar is a point, the Wilson bar reaches down to 0.914.
- **five-samples-are-not-five-items** (B): 6.9, copies of one item move together, the interval goes 0.6 to 1.1.
- **judge-errors-squeeze-the-gap** (B): 6.5, a true 3 point drop shows as 2.33.

### Stills

- 6.4: the 8 sorted p-values against the Holm and BH step lines.

### Page faults

- 4.2 says "Size each slice for 95%+ power, or widen slice margins"; 6.4 says "each gated slice sized for\n99% power or more".
- 14 cost table: after the fix the judge calls are "3,000 items x 2 criteria x 3 arms", but the gate draws "5 samples\nper item" and step 1 keeps them as a per-item fraction. With 5 samples the calls are five times that.

## gpu_cluster_scheduling_and_quotas/gpu_cluster_scheduling_and_quotas.md

### Clips

B clips
- **free-cards-scattered-across-nodes** (B): 6.5, 12, quota says 64 fit, the free cards sit 1 to 3 per node, 60 pods run and 4 wait.
- **victim-just-past-a-checkpoint-costs-least** (B): 6.3, the same 512-GPU job loses 128 or 589 GPU-hours by the minute it is stopped.
- **one-card-starts-counting-as-seven** (B): 6.11, 10, under `single` a node shows 56 GPUs and the bill follows.
- **old-usage-fades-by-half-each-week** (B): 6.4, 10,000 hours count as 5,000, then 2,500.
- Reuse: **half-placed-jobs-wait-for-each-other** (devops) for 10, 58 of 64, 120 of 128, 200 of 256.
- Reuse: **lent-quota-comes-back-by-preemption** (devops) for 5 "Borrowing and reclaim" and the overnight band.
- Reuse: **time-sliced-card-fills-and-the-late-pods-crash** (devops) for 6.7 unenforced fractions.

### Stills

- 6.2: one 640-GPU bar for `pretrain`: 256 never lent, 384 lendable, 384 more borrowable above.

### Page faults

- 5 borrowing table, 09:30: `finetune` has `U 256` while `pretrain` still has `U 880`, with notebooks 128: 1,264 of 1,024. The row is the moment of submission, so `finetune` still uses 16.
- Doubt: 14 prices the gain as "415 GPUs worth of allocation" and "$9M a year of work", while the page says allocation is not work; SM activity is 61%.

## gpu_observability_and_fleet_health/gpu_observability_and_fleet_health.md

### Clips

**later-xid-overwrites-79-between-scrapes** (A)
- Place: 3, 6.3, 10 "XID 79 hidden by a later XID"
- Idea: a last-value gauge read every 30 s keeps only the newest code; a counter keeps every one.
- Rests on: "A later XID overwrites an earlier one between scrapes."
- Steps: 1 scrapes tick every 30 s. 2 the card logs 79, gauge says 79. 3 the driver logs 45, gauge says 45. 4 the scrape reads 45. 5 alert on 79 stays quiet, the job hangs. 6 replay with a counter per code: 79 stands at 1, alert fires. 7 the card drops out and its series stops.
- Numbers: 30 s scrape, codes 79 and 45, 40 minutes hung.
- Diagram: new, at 6.3.

**one-bad-build-fences-the-whole-pool** (A)
- Place: 6.4, 10 "Fencing on application XIDs"
- Idea: a crash caused by software follows the pod to each new node, so fencing on every error walks across the fleet.
- Rests on: "Its Deployment rescheduled pods across the pool, and in 50 minutes the controller cordoned\n61 of 96 nodes."
- Steps: 1 96 nodes. 2 a bad build raises XID 13. 3 the node is cordoned. 4 the pod moves, raises 13 again. 5 cordons spread, 61 of 96. 6 rewind with routing: 13 goes to the owner. 7 one node stays out only on a hardware code.
- Numbers: 61 of 96, 50 minutes.
- Diagram: adds to the XID table.

B clips
- **four-blocks-light-four-of-132** (B): 2, one small kernel reads 100% busy, the ASCII shows it.
- **two-pod-labels-collide-and-the-join-empties** (B): 6.3, 6.7, the workload label becomes `exported_pod`.
- **ratio-never-crosses-a-percent-line** (B): 6.3.1, `> 95` on a 0 to 1 series.
- **spare-rows-run-out** (B): 6.5, each remap uses a spare row until one fails.
- Reuse: **renamed-metric-trigger-never-fires** (devops) for 6.3.1 and "The fleet that never had an ECC error".

### Stills

- 4.4 or 2: four stacked bars for one fleet: allocated 100, kernel 92, SM 38, tensor 9.

### Page faults

- 10 and 6.9: the count query "`!= 7`" cannot catch the failed case the page describes, a GPU left whole, since it has no `1g.10gb` series to count.
- The 5 state diagram fences on "XID 79, 95, 64"; 6.4 says to fence on "48, 64, 74, 79, 95".
- Doubt: 6.5 says a clock held at 1,410 of 1,980 MHz "runs every kernel about 29% slower", while 6.6 says decode is bound by memory bandwidth.

## inference_autoscaling_and_capacity_planning/inference_autoscaling_and_capacity_planning.md

### Clips

**queue-only-trigger-shrinks-a-healthy-fleet** (A)
- Place: 6.2, Q on waiting requests
- Idea: an empty queue asks for no replicas, so the fleet drifts down until a queue forms, jumps up, and drifts down again.
- Rests on: "`ceil(sum(waiting) / 4)` is 0 whenever the queue\nis empty, which is the normal state of a healthy fleet."
- Steps: 1 fleet healthy, queue 0. 2 trigger asks for 0. 3 one pod leaves. 4 again. 5 a queue forms, first tokens late. 6 scale up, slow. 7 queue clears, repeat. 8 switch to running plus waiting: the line stays flat.
- Numbers: divisor 4; case study swings 4 to 11 replicas every 20 to 30 minutes.
- Diagram: new, a sawtooth at 6.2.

**ratio-metric-can-only-ask-for-two** (A)
- Place: 6.2 "Ratio metrics cap the step"
- Idea: a value that stops at 1.0, divided by the target as if it were a total, can never ask for more than two pods, and can shrink a full fleet.
- Rests on: "4 pods at 0.9 against 0.5 scaled down to 2"
- Steps: 1 four pods, each 90% full. 2 target 50%. 3 wrong sum: 0.9 / 0.5 rounds up to 2. 4 two pods removed, the rest overflow. 5 right sum: 4 x 0.9 / 0.5. 6 eight pods. 7 the bar at 1.0 shows why the wrong sum stops at 2.
- Numbers: 0.9, 0.5, 4 pods; 2 against 8 (7.2 rounded up).
- Diagram: new.

**lost-scrape-reads-as-no-load** (A)
- Place: 6.3, 10 "scaled down during an outage", 14
- Idea: a broken metric path returns nothing, nothing is read as zero, and the fleet shrinks at full traffic while the fallback waits for an error.
- Rests on: "a lost\ntarget returns an empty result, which reads as 0, not as an error."
- Steps: 1 peak traffic, pods full. 2 scrape breaks. 3 query returns empty. 4 the scaler reads 0. 5 pods leave one by one down to 2. 6 rewind with `ignoreNullValues: "false"`. 7 empty is an error, fallback holds the count.
- Numbers: minReplicas 2, fallback 10.
- Diagram: new.
- Same idea: `renamed-metric-trigger-never-fires` (devops) shows a trigger going quiet; this one shows the fleet shrinking.

B clips
- **floor-is-up-before-the-ramp** (B): 5 chart, 6.7, the reactive line trails the need all morning, the cron floor does not.
- **free-cards-fit-no-four-card-replica** (B): 5 bin packing, 2 and 2 free, TP=4 waits for a node; the ASCII shows it.
- **scale-down-reloads-the-same-pod** (B): 10, a zero window removes and reloads a replica between bursts.
- Reuse: **nothing-to-measure-at-zero-pods** (devops) for 5 "Scale from zero".
- Reuse: **retry-storm-with-jitter** (hld) for 10 "Retry storms read as demand".

### Stills

- 6.4: queue bar with a cut line at 9,600 prompt tokens; the next prompt is turned away to another replica.

### Page faults

- 10 fixes a GPU-utilization trigger with "scale on\n`vllm:num_requests_waiting` or KV-cache usage per replica", but 6.2 shows a queue-only trigger breathes and a KV ratio cannot size the fleet.
- 14, the FIX block scales on `sum(vllm:num_requests_running{...})` alone; 4.1 says running requests alone are "Not a scale trigger", and the shipped config adds waiting.

## inference_engine_operations_and_benchmarking/inference_engine_operations_and_benchmarking.md

### Clips

**closed-loop-client-hides-the-stall** (A)
- Place: 4.2, with 3 "Open loop for latency"
- Idea: when the server freezes, a client that waits for replies stops sending, so the frozen time never enters its latency numbers.
- Rests on: "A closed-loop client\nkeeps N requests in flight and stops sending when the server stalls, which hides the stall."
- Steps: 1 two timelines, same server. 2 closed: 4 in flight. 3 server freezes. 4 closed client sends nothing. 5 open client keeps sending on schedule, a queue grows. 6 freeze ends. 7 closed records 4 slow requests, open records dozens. 8 the two p99 bars differ.
- Numbers: none on page; invent a small set and label it.
- Diagram: new.
- Same idea: `backend/benchmarking_methodology` coordinated omission. No list name seen yet; the backend list may own it.

**goodput-turns-down-while-throughput-climbs** (B): 5 chart and 6.4, offered load rises, TTFT crosses 800 ms, goodput falls from 7.4 while raw reaches 10.1; the chart shows it.

B clips
- **one-stall-vanishes-in-the-average** (B): 5 timeline, a 220 ms gap moves TPOT only 40 to 41.8 ms while ITL p99 keeps it.
- **replayed-prompts-warm-the-cache-too-well** (B): 6.2 and 10, 200 prompts cycled read 0.9 hit against 0.31 to 0.62 in production.
- **upgrade-flag-silently-keeps-the-old-sizing** (B): 6.5, the old 0.9 memory flag opts out and the sweep compares old with old.
- **np-flag-slices-the-shared-context** (B): 6.7, one 32k pool becomes four 8k partitions and a long prompt is refused.
- Reuse: **big-block-size-loses-the-shared-prefix** (this list) for 6.5 block size 64.
- Reuse: **renamed-metric-trigger-never-fires** (devops) for 10 "Dashboards that went quiet".

### Stills

- 6.6: two prompts' token strips, A vs A diverges at token 120, a kernel bug at token 3.

### Page faults

- Doubt: 10 "the real knee was\n40% lower" from output 128 against 410 tokens is a claim with no sum.
- Doubt: 14 says 7 replicas cover 54 req/s at 7 each (49) "with the autoscaler adding an eighth"; 8 x 7 = 56, so the eighth is needed at every peak, and the headline "18 to 14 GPUs" counts only 7. Average 14.6 GPUs given.
- 6.9 table lists Ollama v0.40.18 as 2026-10-16; the version anchor says 2026-11-24.

## lora_adapter_serving_and_lifecycle/lora_adapter_serving_and_lifecycle.md

### Clips

**one-slot-makes-adapters-take-turns** (A)
- Place: 6.2 broken config, 10 first pitfall
- Idea: with one adapter slot, a batch holds one tenant at a time, so the batch is small and the rest wait.
- Rests on: "`--max-loras` defaults to 1, so a batch can hold rows for one adapter\n(plus base rows)"
- Steps: 1 queue of requests in colours, one GPU batch, one slot. 2 only red rows enter. 3 others wait. 4 swap to blue, batch small again. 5 queue grows. 6 rewind with 16 slots. 7 mixed colours share one batch.
- Numbers: 40 adapters, throughput to about a fifth, TTFT p95 600 ms to 9 s (10).
- Diagram: adds motion to the 5 mixed-batch table.

**same-name-two-sets-of-weights** (A)
- Place: 10 overwrite pitfall, 14 broken then fix
- Idea: new weights under an old name leave loaded pods on the old bytes and later loads on the new ones.
- Rests on: "keep\nserving v7; pods that miss read v8 from NFS. One name now means two sets of weights."
- Steps: 1 three pods, two hold `acme` v7. 2 retrain overwrites the folder. 3 third pod loads, gets v8. 4 same question, two answers. 5 no metric moves. 6 new name `acme-v8`, route flips, every pod agrees.
- Numbers: three days (10).
- Diagram: new.
- Same idea: `tag-moves-digest-stays` (release or registry list) if it shows cached copies; this one is stale cache.

B clips
- **one-big-rank-grows-every-slot** (B): 5 budget, one rank-64 adapter grows all 16 slots and KV shrinks 4 GB; the before/after shows it.
- **rows-pick-their-adapter-slot** (B): 5 table, one base GEMM then each row reads its slot index.
- **shared-base-shares-a-prefix-across-tenants** (B): 12, `cache_salt` splits the cache by tenant.
- Reuse: **hot-adapter-spills-to-the-next-pod** (this list) for 6.6 and 10 "Affinity without a load term".
- Reuse: **old-adapter-loads-on-the-new-base** (this list) for 3 and 14 base upgrade.

### Stills

- 2 or 6.7: the cache ladder, GPU slot, pinned CPU 3 ms, NVMe 40 ms, object store 0.4 s, each about ten times slower.

### Page faults

- none found.

## ml_pipelines_and_orchestration/ml_pipelines_and_orchestration.md

### Clips

**latest-path-hits-the-cache-forever** (A)
- Place: 5 "Cache key", 6.1, 10
- Idea: the cache reads the path string, so new data under the same path is skipped, and every step after it too.
- Rests on: "A string path is the same value every day even when the bytes behind it change"
- Steps: 1 key box made from image and path. 2 day 1 runs, result stored. 3 day 2 the folder gets new files. 4 same key, cache hit, old output flows on. 5 eval also hits, scores flat. 6 pass a commit id instead. 7 key changes, step runs.
- Numbers: 23 days (10).
- Diagram: adds motion to the two-key ASCII.

**retry-writes-aside-and-commits-once** (A)
- Place: 5 sequence, 6.2
- Idea: a retry that appends to the table adds rows twice; one that writes to its own folder and sets one marker does not.
- Rests on: "Readers see only committed outputs."
- Steps: 1 step inserts batches into a table. 2 node lost at 70%. 3 retry starts from zero, table ends at 170%. 4 rewind: attempt 1 writes its own folder. 5 lost at 70%, no marker. 6 attempt 2 writes, sets marker. 7 reader follows the marker only. 8 attempt 3 sees it and exits.
- Numbers: 70%, 170% (6.2 code), 4.1% duplicates (10).
- Diagram: adds the broken half to the sequence.

B clips
- **pod-per-case-is-mostly-model-loading** (B): 10, 3,200 pods, 4 h of which 40 min judge; 8 slices load the judge once.
- **resubmit-doubles-the-batch-bill** (B): 10, crash while polling, the retry submits 2 million again; a saved batch id stops it.
- **oom-retried-six-times** (B): 6.2 table, same batch, same error, 9 GPU-hours.
- **only-changed-rows-are-embedded** (B): 6.8, 14, 180,000 of 12 million pass the hash diff.

### Stills

- none needed: cache key, commit sequence, state diagram, fan-out tree and overhead chart are there.

### Page faults

- 4.1 table says "Kubeflow Pipelines (KFP) 2.17"; the version anchor and 11 say 2.18.2.

## ml_platform_architecture_and_build_vs_buy/ml_platform_architecture_and_build_vs_buy.md

### Clips

- none of strength A: the page is decision tables, a cost model and a chart.

B clips
- **break-even-slides-as-the-bought-line-flattens** (B): 6.3, buy utilization 45 to 60% moves the crossing from 85 to 193 GPUs.
- **alias-moves-the-model-and-no-service-changes** (B): 6.4 and 14, 31 services call one gateway name; the pointer behind it moves.
- **one-endpoint-per-model-pools-into-shared-replicas** (B): 10, 80 instances at 8% become 14.

### Stills

- none needed: ownership grid, decision flow, quadrant, cost chart and migration order are there.

### Page faults

- 5 quadrant places `Eval sets: [0.9, 0.58]` in quadrant 1 "Assemble and own the glue"; 4.2 says of eval sets and gates "build". The point belongs below y 0.5, in "Build".

## ml_supply_chain_security/ml_supply_chain_security.md

### Clips

**broken-pickle-runs-before-the-scan-fails** (A)
- Place: 5 "Why a broken pickle beats a scanner"
- Idea: the loader runs opcodes one by one, so the payload fires before the bad byte, while a scanner that reads the whole file first only reports an error.
- Rests on: "The unpickler executes sequentially, so\nthe payload ran; picklescan validated first"
- Steps: 1 a tape of opcodes, a bad one near the end. 2 scanner reads all, hits bad byte, says "scan error", no flag. 3 loader starts at the left. 4 reaches REDUCE, command runs. 5 only then hits the bad byte. 6 same file as safetensors: header and numbers, nothing runs.
- Numbers: none needed.
- Diagram: adds motion to the ASCII stream.

B clips
- **signed-weights-new-chat-template** (B): 10, weights verify, the pod fetches a new template from the hub at start, output shifts.
- **verify-once-per-node-not-per-pod** (B): 8 and 14, a 20 s re-hash on every pod against once at cache fill.
- **trained-in-backdoor-passes-every-gate** (B): 5 grid, format, pin and signature all pass, only behaviour tests are left.
- Reuse: **attacker-signature-passes-until-the-name-is-pinned** (devops) for 5 keyless and 10 "any PR".
- Reuse: **tag-moves-digest-stays** (devops) for 6.1 namespace reuse and `main`.
- Reuse: **old-adapter-loads-on-the-new-base** (this list) for 10 "base not bound".

### Stills

- none needed: intake path, pickle tape, control grid and signing sequence are there.

### Page faults

- Doubt: 14 allows cold start to grow "by at most 15 seconds"; hashing takes "about 20 seconds" once per node, so the first pod on a node misses it unless the cache is filled ahead.

## mlops_foundations_and_the_ai_lifecycle/mlops_foundations_and_the_ai_lifecycle.md

### Clips

**batch-neighbours-flip-a-near-tie** (A)
- Place: 6.1, 3 "Gate on distributions"
- Idea: the same prompt at temperature 0 can answer differently, because how many requests share the batch changes the last bits of the scores.
- Rests on: "When two tokens have near-equal logits, that last-bit\ndifference flips the argmax, and from that token on the completion diverges."
- Steps: 1 one prompt, two token bars almost level. 2 alone on the server, bar A wins. 3 same prompt beside many others, sum order changes. 4 bar B wins by a hair. 5 the two texts fork. 6 string test fails. 7 property test passes both.
- Numbers: 80 distinct outputs in 1,000 runs.
- Diagram: new.
- Same idea: the numerics check in `inference_engine_operations_and_benchmarking` 6.6; one clip serves both.

B clips
- **four-runs-name-the-changed-artifact** (B): 14, swap index and tool version in turn; only the tool version moves the score.
- **harder-eval-set-fakes-a-regression** (B): 10, 300 cases added, candidate scores on the new set, production on the old.
- **inputs-move-with-no-deploy** (B): 5, the dotted inputs change one by one while the deploy log stays empty; the still shows it.
- Reuse: **listing-changes-under-a-running-agent** (this list) for 6.2 and 14 stale tool list.
- Reuse: **new-query-encoder-old-passage-map** (ml) for 10 "Index rebuilt with a new embedding model".

### Stills

- none needed: loop, unpinned inputs, matrix, bundle diff and stack are there.

### Page faults

- none found.

## model_registry_and_packaging/model_registry_and_packaging.md

### Clips

**new-pods-load-whatever-the-alias-says-now** (A)
- Place: 2 "Why it matters", 10 first pitfall
- Idea: pods read an alias when they start, so moving it splits the fleet by start time with no deploy.
- Rests on: "two replicas that started an hour apart can run\ndifferent weights with no deploy, no diff and no alert"
- Steps: 1 `@champion` on v42, 40 pods loaded. 2 someone moves it to v43. 3 running pods do not change. 4 autoscaler adds pods, they load v43. 5 two colours serve. 6 average click rate hides the drop. 7 log digest at load: two digests show at once.
- Numbers: 40 and 30 pods, 3% on the new pods.
- Diagram: none, new.
- Same idea: `alias-moves-the-pinned-model-stays` (devops) is the fixed half; build them as a pair or one clip.

B clips
- **rollback-is-one-label-sliding-back** (B): 5 alias table, versions stay, labels move; the table shows it.
- **bucket-expiry-deletes-the-live-champion** (B): 10, 90-day rule, 120-day model, the new node gets 404.
- **header-points-each-gpu-at-its-bytes** (B): 5 byte layout, read 8 bytes, the JSON, then only one range; the ASCII shows it.
- **server-starts-with-the-wrong-tokenizer** (B): 10, only the weights are copied, 4% of replies carry raw token pieces.
- Reuse: **old-adapter-loads-on-the-new-base** (this list) for 6.10, 10 and 14.
- Reuse: **broken-pickle-runs-before-the-scan-fails** (this list) for 6.4.
- Reuse: **tag-moves-digest-stays** (devops) for 10 "Tag overwritten" and 14 `:latest`.

### Stills

- none needed: flow, alias table, byte layout, manifest tree and size chart are there.

### Page faults

- none found.

## model_serving_platforms/kserve_deep_dive.md

### Clips

- none of strength A: generated objects, field rules and benchmark medians read well as tables.

B clips
- **rename-makes-the-canary-primary** (B): 5 state diagram and 6.6, the predictor takes the canary's name and its pods stay up.
- **surge-group-or-three-quarters-capacity** (B): 6.5, four 2-node groups restart in turn, 27.5 min, or one spare group keeps four serving.
- **new-higher-priority-runtime-takes-services-at-restart** (B): 10.1, 23 services move on the next pod restart, 4 fail.
- **cache-made-with-the-service-makes-rollout-wait** (B): 14 broken then fix, pods wait on a 142 GB download to 12 nodes.
- **path-off-the-route-skips-the-picker** (B): 5 sequence, `/v1/systemone` goes straight to the Service; one line on the still says it.

### Stills

- none needed: controller map, object grid, cold-start chart, request sequence and canary states are there.

### Page faults

- none found.

## model_serving_platforms/model_serving_platforms.md

### Clips

**five-request-cap-starves-the-batch** (A)
- Place: 10.2, 14 decision 2
- Idea: the wrapper lets only five requests reach the engine, so each GPU step is nearly empty while others wait outside.
- Rests on: "vLLM\n# batches only what reaches it, so the GPU decoded 5 sequences at a time."
- Steps: 1 queue of requests, a door, a wide GPU batch. 2 door admits 5. 3 batch mostly empty. 4 queue grows. 5 raise the cap to 64. 6 batch fills. 7 throughput bar jumps.
- Numbers: 5 to 64; 22 to 139 tokens/s per GPU (14); 18 against 140 (10.2).
- Diagram: none, new.
- Same idea: `one-slot-makes-adapters-take-turns` (this list) is the adapter form.

B clips
- **one-server-many-models-share-one-crash** (B): 5 memory layout, density goes up, one out-of-memory takes all eleven; the ASCII shows it.
- **platform-release-holds-the-engine-back** (B): 5 lag table, the engine column moves every two weeks, the bundled one waits.
- Reuse: **longer-queue-only-later-answers** (backend) and **retry-storm-with-jitter** (hld) for 6.3 and 5 backpressure.
- Reuse: **path-off-the-route-skips-the-picker** (this list) for 10.3 and 14 decision 3.
- Reuse: **tag-moves-digest-stays** (devops) for 6.5 and 10.1 `:latest`.

### Stills

- none needed: control plane, lag table, memory layout and backpressure sequence are there.

### Page faults

- none found.

## model_storage_loading_and_cold_start/model_storage_loading_and_cold_start.md

### Clips

**download-then-load-waits-for-the-last-byte** (A)
- Place: 3 principle 2, 6.3
- Idea: copying to disk first makes two passes in a row, streaming runs them together.
- Rests on: "Download-then-load reads every byte twice and waits for the last\n   byte before the first tensor moves."
- Steps: 1 bucket, disk, GPU. 2 blocks fill the disk, GPU stays empty. 3 last block lands. 4 the same blocks move again. 5 restart: streaming, small host buffer. 6 blocks reach the GPU while others still arrive. 7 two time bars: sum against the slower one.
- Numbers: 140 GB (6.3); weight fetch 95 s plus GPU load 30 s before (14). Show no streaming time from the bucket, the page gives only a range of 60 to 120 s (8).
- Diagram: adds to the 5 path flowchart.

**peers-serve-the-pieces-they-already-have** (A)
- Place: 5 fan-out, 6.9
- Idea: with one shared origin more nodes means each is slower, with peers each new holder adds a source.
- Rests on: "With P2P the\naggregate bandwidth grows with the number of peers that already hold pieces."
- Steps: 1 origin with one pipe, many nodes. 2 all pull, pipe splits into thin threads. 3 bars crawl. 4 restart: origin sends one copy to a seed. 5 seed passes pieces to four. 6 four pass to more. 7 all 64 full.
- Numbers: 64 nodes, 140 GB, 8.96 TB against about 140 GB, 25 GB/s cap is the page's assumption, 358 s (5).
- Diagram: replaces the 5 fan-out ASCII.

**each-page-fault-is-its-own-network-trip** (A)
- Place: 6.4, 10 mmap on Lustre
- Idea: lazy mmap asks a network file system for one small piece at a time and waits, prefetch reads big runs side by side.
- Rests on: "On Lustre or NFS each page fault is a small network read, and a\n70B load turns into millions of 4 KB to 1 MB requests."
- Steps: 1 GPU process, page cache, far file system. 2 touch a tensor, one small request goes out and back. 3 again, again. 4 counter climbs. 5 restart with prefetch: 8 wide reads fill the page cache. 6 touches are hits.
- Numbers: 8 threads, 16 MiB (6.4); 6 minutes load (10).
- Diagram: none, new.

**liveness-kill-restarts-the-load-forever** (A)
- Place: 6.14, 10, 14
- Idea: a liveness probe with a short budget kills a loading pod before it can finish, so it never finishes.
- Rests on: "restarted every pod at about 90 s into a 4-minute load"
- Steps: 1 load bar, probe ticks under it. 2 ticks fail while loading. 3 third fail, pod killed, bar back to zero. 4 repeat twice. 5 add startupProbe, liveness held. 6 bar fills. 7 liveness starts.
- Numbers: 90 s and 4 minutes (10); 60 checks x 10 s = 600 s (14). Use the pitfall 10 story, not the 30 s delay of the 14 YAML.
- Diagram: none, new.

B clips
- **faster-loader-moves-540-only-to-470** (B): 5 budget ASCII, stages drop out one by one; the still shows before and after.
- **cold-pod-spike-starts-more-cold-pods** (B): 10 ready before warm, slow first requests raise p99, which scales out again.
- **engine-restarts-and-maps-weights-already-on-the-gpu** (B): 6.11, the daemon keeps HBM while the engine dies and returns.
- Reuse: **latest-path-hits-the-cache-forever** (this list) for 10 mutable URI, same motion with a node cache.
- Reuse: **one-workload-pushes-out-the-others** (database) for 10 page cache.

### Stills

- none needed: path flowchart, budget bars, bandwidth chart, fan-out picture and cache sequence are there.

### Page faults

- 6.13 and 12 warm pool: "now the warm replica costs more than it saves, and the right answer is a warm node pool (GPUs on, no model loaded, ...)". The 8 table gives a warm node pool "GPU price, no serving", so it costs the same $288 a day and also serves nothing. The argument does not follow (only the cheaper-GPU variant could cost less).
- 14 result: "lowered `minReplicas` by two ... saved more GPU-hours per day than the warm node costs." Two TP=4 replicas are 8 GPUs, the warm node is one 8-GPU node, so the two are equal.
- 14 YAML comment: "the restart begins the 540 s cold start again". A container restart keeps the node and the image, so node boot (240 s) and image pull (90 s) do not repeat.
- Doubt: same comment, 30 s delay and checks 10 s apart put the third failure at 50 s, not 60 s.

## production_quality_monitoring_and_drift/production_quality_monitoring_and_drift.md

### Clips

**abstain-band-doubles-while-the-action-rate-holds** (A)
- Place: 5 decision-probability histogram, 6.5, 14
- Idea: probability mass slides from confident-no into the middle band, the one gauge watched hardly moves.
- Rests on: "The threshold-crossing rate (share above 0.60) moved only from 31% to 29%, so a monitor that\nwatched the action rate alone stayed green."
- Steps: 1 ten bars, reference week. 2 mark threshold 0.60 and band 0.40 to 0.60. 3 gauge "act" 31%. 4 bars morph, left bins shrink, middle bins grow. 5 gauge reads 29%, still green. 6 second gauge: abstain 10% to 21%. 7 human review pile doubles.
- Numbers: the two columns of the 5 ASCII histogram.
- Diagram: replaces the 5 histogram ASCII.

**fixed-canary-rows-show-the-judge-moved** (A)
- Place: 4.3, 6.4, 10
- Idea: live pass rate can move because the system or the judge changed, rows with fixed human verdicts tell which.
- Rests on: "The control is a fixed canary set of 300 to 500 production\nsamples with human verdicts, scored by every judge every day"
- Steps: 1 system, judge, live pass line. 2 fixed row stack with human ticks. 3 judge agrees. 4 alias moves the judge behind its name. 5 live line jumps 3 points, system unchanged. 6 same judge now disagrees with ticks on the fixed rows. 7 alerts muted, snapshot pinned.
- Numbers: 300 to 500 rows, 3 points (10), max kappa drop 0.05 (6.4).
- Diagram: adds to the 5 signal pipeline, dotted edges.

B clips
- **flat-sample-gives-a-small-slice-15-judgments** (B): 6.2 and 10, the German slice gets 15 a day and a real 9-point drop hides in noise, a quota of 700 fixes it.
- **alert-grouped-by-the-alias-never-sees-the-move** (B): 14 PromQL, request model label stays flat while a new response model series appears.
- **judge-refuses-and-the-chart-holds-the-last-value** (B): 6.5 and 10, same motion as **lost-scrape-reads-as-no-load** (this list).
- Reuse: **inputs-warn-before-labels** (ml) for 6.10 label delay.
- Reuse: **pure-noise-looks-like-drift** (ml) for 6.12 and 10 small windows.

### Stills

- none needed: signal pipeline, latency ladder, refusal chart, histogram and queue routing are there.

### Page faults

- 14 table: judging "700 per slice per day" and SLO alerts with "6-hour and 3-day burn alerts, minimum 400 samples". 700 a day is 700 x 6 / 24 = 175 per 6 hours, under 400, so the 6-hour page returns `insufficient_samples` and cannot fire at even traffic.

## progressive_delivery_for_model_servers/progressive_delivery_for_model_servers.md

### Clips

**pool-without-a-version-label-takes-the-canary-pods** (A)
- Place: 6.4 Gateway API, 10, 12
- Idea: the stable pool selects canary pods too, so the 5 weight on the route no longer sets the share.
- Rests on: "The endpoint picker preferred the canary pods because\ntheir queues were short, and the \"5% canary\" took 31% of traffic during its first hour."
- Steps: 1 route 95/5, two pools. 2 pool boxes drawn around pods, stable box covers all. 3 request on the 95 path. 4 picker sees empty queue on the new pod. 5 it goes there. 6 canary counter reads 31%. 7 add version label, box shrinks, counter reads 5%.
- Numbers: 95/5, 31% (10).
- Diagram: adds to 5.1.

**cold-canary-fails-the-gate-on-cache-warmth** (A)
- Place: 6.10, 10, 14
- Idea: a canary judged the moment traffic arrives is slow only because its prefix cache is empty.
- Rests on: "The canary's prefix cache is empty (11%\n# hit rate against 74%), so its TTFT ratio reads 1.31 and the step fails on cache warmth alone."
- Steps: 1 warm stable cache, empty canary cache. 2 weight 5. 3 gate reads at once: ratio 1.31, fail. 4 restart. 5 wait 30 minutes, cache fills. 6 gate reads 1.06, pass. 7 side gauge on no-hit requests read 1.02 all along.
- Numbers: 11%, 74%, 1.31, 30 min, 1.06, 1.02 (14).
- Diagram: none, new.

B clips
- **both-queries-read-the-whole-fleet** (B): 6.5 and 10, filter on `model_name`, ratio stuck at 1.0, slow canary promoted.
- **gpu-slots-through-each-strategy** (B): 5.2, the ASCII grid already shows time left to right.
- **rollback-is-as-fast-as-what-is-still-loaded** (B): 6.9, table is enough.
- Reuse: **one-sided-stickiness-fills-the-canary** (devops) for 6.10 version pinning.
- Reuse: **mirrored-charge-bills-the-card-twice** (devops) for 6.6 side effects, shadow refund.
- Reuse: **grace-budget-runs-out** (devops) for 6.10 draining, 117 s stream in 180 s.
- Reuse: **surge-pod-has-nowhere-to-go** (devops, B) for 6.1 and 10 pitfall 1.
- Reuse: **third-bad-reading-aborts-the-canary** (devops) for 6.5 gates.

### Stills

- none needed: route and pools, GPU occupancy, LWS partition and GPU-hour chart are there.

### Page faults

- Doubt: 14 "uses the 8 spare GPUs as 2 replicas: one shadow, then one canary, then surge", while the shadow row is "20% mirrored to 2 replicas" and the cost line bills 2 replicas for the shadow.

## prompt_lifecycle_and_versioning/prompt_lifecycle_and_versioning.md

### Clips

**each-turn-rolls-the-prompt-version-again** (A)
- Place: 6.5, 10, 12
- Idea: with a per-request split, one conversation jumps between versions and pays for its whole prefix at each jump.
- Rests on: "a turn lands on\na different variant from the previous turn with probability 2 x 0.1 x 0.9 = 0.18, and each switch\nrewrites the 29,000-token prefix."
- Steps: 1 one conversation, split at 10. 2 turns roll a die one by one. 3 turn lands on v15: prefix bar turns cold, is rewritten. 4 back to v14: rewritten again. 5 cost counter climbs. 6 restart with version stored on turn one. 7 bar stays warm.
- Numbers: 0.18, 29,000 tokens, $25,056 per day (6.5).
- Diagram: adds to the 5 cache prefix ASCII.
- Same idea: `progressive_delivery_for_model_servers` 6.10.

**rollback-misses-the-conversations-already-pinned** (A)
- Place: 6.4
- Idea: moving the alias back changes only new conversations, the pinned ones keep the bad version until a kill flag.
- Rests on: "a rollback (alias move) also only affects new conversations unless the\nrollback is flagged as forced."
- Steps: 1 alias on v15, several conversations each tagged v15. 2 v15 found harmful, alias back to v14. 3 new conversation gets v14. 4 old ones still answer with v15. 5 kill flag on. 6 their next turn uses v14.
- Numbers: alias move under 1 s, client cache up to 60 s (6.4).
- Diagram: adds to the 5 alias table.

B clips
- **small-losses-pass-a-gate-against-the-parent** (B): 6.3, ten changes each lose 0.5. See the doubt below before using.
- **config-changes-under-the-same-version-number** (B): 6.1 and 10, `model_config` edited, only the hash check sees it.
- Reuse: **one-edit-to-tools-breaks-the-whole-cached-prefix** (llm) for 5 cache prefix.
- Reuse: **gateway-ttls-expire-one-by-one** (this list) for 6.4 and 10 rollback TTL.
- Reuse: **rename-column-two-versions** (database) for 6.2 expand and contract on a variable.
- Reuse: **good-average-hides-a-bad-class** (ml) for 6.6 the refunds slice.
- Reuse: **ui-save-is-lost-at-the-next-file-load** (devops, B) for 10 vendor UI hotfix.

### Stills

- none needed: release path, state diagram, alias table, cache prefix and timeline are there.

### Page faults

- 10 Judge moved: "the judge became stricter, champion and candidate scores both fell 3 points, and the\ngate passed a real 2-point regression because the threshold was absolute." A stricter judge lowers the candidate score, so an absolute floor gets harder to pass, not easier. The story does not follow.
- Doubt: 6.3 says compare to the champion, not the previous commit, to stop small losses adding up. When each passing change is promoted, the champion is the parent, so this works only for unpromoted stacked commits.
- Doubt: 5 alias table rollback leaves `canary` on v15, and 6.4 serves `canary` to the candidate bucket, so some new conversations may still get the rolled-back version.

## rag_and_vector_index_lifecycle/rag_and_vector_index_lifecycle.md

### Clips

**restore-without-replay-brings-erased-chunks-back** (A)
- Place: 6.4, 10 pitfall 2, 12
- Idea: a snapshot knows nothing of later deletes, so flipping to it revives them unless the delete logs are replayed first.
- Rests on: "Every document deleted in those 9 days is back, including any that were erased under a data-subject request."
- Steps: 1 snapshot taken. 2 erasures arrive on the live index over days. 3 bad release, restore snapshot, flip. 4 erased dots light up again. 5 rewind. 6 restore, replay the delete log from the snapshot's offset. 7 gate: applied offset equals log head. 8 alias moves.
- Numbers: 9 days (6.4); 11 days, 214 requests (10).
- Diagram: adds to the 5 version lifecycle.
- Same idea: **frozen-old-index-restores-erased-data** (this list, B).

**changes-before-the-dual-write-are-lost** (A)
- Place: 5 cutover timeline, 6.5
- Idea: a change made after the snapshot is read and before dual write starts reaches neither path to the new index.
- Rests on: "If the snapshot is read at T1 and the dual write\nstarts at T2, every change between T1 and T2 is missing from v2."
- Steps: 1 change stream feeds v1. 2 snapshot of the corpus taken at T1. 3 changes pass, go to v1 only. 4 dual write starts at T2. 5 v2 = snapshot plus later changes, holes marked. 6 rewind: mark W first, then read snapshot. 7 no hole.
- Numbers: none needed, use T1, T2, W.
- Diagram: adds to the 5 timeline.

**shorter-document-leaves-old-chunks-behind** (A)
- Place: 6.2, 10 pitfall 5
- Idea: upsert overwrites by chunk number, so the numbers past the new length keep old text and still match.
- Rests on: "A document edited from 12 chunks to 9 leaves chunks 10, 11 and 12 searchable forever, with the old text."
- Steps: 1 twelve chunks in the index. 2 new document has nine. 3 upsert 1 to 9. 4 10 to 12 untouched. 5 a query hits one of them, answer quotes removed rule. 6 compare id list, delete the three.
- Numbers: 12, 9.
- Diagram: none, new.

**tombstones-crowd-out-live-results** (A)
- Place: 5 tombstones, 6.3
- Idea: deleted nodes stay in the graph and take slots in the candidate list, so fewer live results come back until cleanup.
- Rests on: "The candidate list (`ef_search`) holds tombstones that are then discarded."
- Steps: 1 graph, search walks, 40 slots fill with live nodes. 2 delete 60 in 100 nodes, they turn grey but stay. 3 same search: 24 slots grey. 4 16 live results. 5 vacuum passes 20 in 100. 6 grey nodes leave, slots fill live.
- Numbers: 40, 60, 16, 24, 0.2 (5).
- Diagram: replaces the lower half of the 5 tombstone ASCII.

B clips
- **folder-permission-change-sends-no-content-event** (B): 6.9 and 10, the content stream stays silent, chunks keep the broad list.
- **cache-still-answers-from-an-erased-document** (B): 10 pitfall 10.
- Reuse: **new-query-encoder-old-passage-map** (ml) for 10 pitfall 1 and 12.
- Reuse: **one-old-snapshot-mixes-two-maps** (ml, B) for 6.11 mixed revisions.
- Reuse: **backfill-brings-the-erased-document-back** (this list) for 6.10 and 14 step 5.

### Stills

- none needed: manifest map, rebuild matrix, lifecycle, erasure sequence and cutover flow are there.

### Page faults

- 6.1 and 6.9: the manifest "is written once at build time and never edited", yet the search code tests `index.manifest.acl.source_watermark < now() - ACL_SLA` and raises for restricted corpora. A fixed build-time watermark goes stale after one SLA, so every later restricted search fails.
- 6.8 code comment: "missed SLA by more than an hour". The loop gives up 3600 s after the write and the SLA in the text is 15 minutes, so at return it is 45 minutes over.

## training_infrastructure_operations/training_infrastructure_operations.md

### Clips

**resume-rereads-the-first-shards-every-time** (A)
- Place: 6.8, 10, 14
- Idea: without a saved read position each restart begins the epoch again, so early shards are seen many times and late ones once.
- Rests on: "With 91 restarts in a month, the earliest shards were read on almost every restart while the late shards were read once"
- Steps: 1 row of shards, read head. 2 head moves, each read darkens a shard. 3 failure, head jumps to shard one. 4 repeats several times. 5 left side dark, right side pale. 6 save loader state, failure, head resumes in place. 7 even shade.
- Numbers: 91 restarts (6.8).
- Diagram: none, new.

**resume-loads-the-half-written-checkpoint** (A)
- Place: 6.7, 10, 12
- Idea: the newest folder is not a finished folder, only a marker written after every shard says it is.
- Rests on: "The restarted job lists the prefix, picks `step_14000/`, finds 3 of 1,024 shards missing and crashes on load."
- Steps: 1 older folder full. 2 shards fly into step 14000. 3 node dies, 3 holes. 4 resume takes newest, crashes, restarts, crashes. 5 rewind: marker written last. 6 same death, no marker. 7 resume takes the older committed folder.
- Numbers: 3 of 1,024 shards (6.7), 6 restarts (10).
- Diagram: none, new.
- Same idea: **half-written-checkpoint-never-gets-the-final-name** (llm, B) and **retry-writes-aside-and-commits-once** (this list).

**lowest-sequence-number-names-the-stalled-rank** (A)
- Place: 6.4, 6.5
- Idea: a hang stops every rank, and each rank's count of entered collectives shows which one never arrived.
- Rests on: "The rank whose last entered sequence number is lower than everyone else's is the one that stalled."
- Steps: 1 eight ranks, counters tick together. 2 one rank stops before the next all-reduce. 3 the others enter and wait. 4 timeout fires, all look dead. 5 dump the counters side by side. 6 one reads one lower. 7 mark its node suspect.
- Numbers: use 41 and 42 as example counts, not from the page; 5 min timeout (6.4).
- Diagram: none, new.

B clips
- **rollout-batch-waits-for-the-longest-answer** (B): 10 and 12, trainer idle 60% until partial rollouts; same motion as **one-straggler-sets-the-clock** (llm).
- **link-down-restarts-on-the-same-node** (B): 6.5, see the fault; do not animate before it is fixed.
- Reuse: **one-rank-restarts-and-all-wait** (devops) for 2 and 3 gang restart.
- Reuse: **stuck-rank-sends-no-packet** (this list) for 6.4 watchdog.
- Reuse: **liveness-kill-restarts-the-load-forever** (this list) for 14, the 7 min barrier under a 5 min timeout.
- Reuse: **block-ends-between-two-checkpoints** (devops) for 5 failure cycle and 6.6.
- Reuse: **half-placed-jobs-wait-for-each-other** (devops) for gang admission.

### Stills

- none needed: control plane, failure cycle, waste chart, RL loop, lifecycle and spare pool are there.

### Page faults

- 6.5 code: `nodes = {e.node for e in events if e.xid in DRAIN | RESET}`, then the `link_down` branch cordons `nodes` and swaps `len(nodes)` spares. A link-down event without an XID leaves `nodes` empty, so nothing is cordoned or swapped and the gang restarts on the same node. 4.2 says "Swap node or route around link".

## TOTALS

- Pages: 49, 0 left.
- Clips of strength A: 74. B one-liners: 162. Reuse lines: 77.
- Missing stills: 36.
- Page faults: 57, plus 29 doubts.
