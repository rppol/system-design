
## agent_runtime_and_sandbox_fleet_operations/agent_runtime_and_sandbox_fleet_operations.md
**Clips**

- **needed-page-jumps-the-restore-queue** (A)
  - Heading: 6.6 Snapshot and restore
  - Idea: Once the kernel loads, the app runs and pulls a page it needs ahead of pages still streaming in.
  - Rests on: "`--compression=none` (the default) lets kernel and memory restore run in parallel and is required by two optimizations: `--direct-io` on restore, and background restore, where the application starts as soon as kernel state loads while pages stream in and needed pages are faulted first, which cuts time to first instruction for large processes."
  - Steps: 1 Send kernel state and memory pages from the snapshot to the pod on separate tracks. 2 Start the app when the kernel arrives. 3 Run the app into a gap left by a missing page. 4 Pull that page from the snapshot ahead of the queued pages. 5 Resume the app while the rest keep arriving.
  - Numbers: 25 seconds of screen time, illustrative. The page gives no timings for the individual stages.
  - Nearest: `each-page-fault-is-its-own-network-trip`. Here a needed page cuts into a restore stream already in motion.

- **identity-filter-breaks-a-distant-policy** (A)
  - Heading: 6.9 RL environment fleets as a second tenant
  - Idea: A cluster-wide label filter lets sandbox pods share an identity and breaks a policy in another namespace that needs the excluded label.
  - Rests on: "The fix is a cluster-wide Cilium `labels` exclusion of those keys, with two cautions the example states: every pattern must be an exclusion (`k8s:!^key$`), because one pattern without `!` switches Cilium to allowlist mode and can leave a policy selecting nothing, and the setting is cluster-wide, so a policy that selects an excluded key stops matching in every namespace."
  - Steps: 1 Send a copy of each pod's labels to the identity allocator. 2 Send a separate identity back to each sandbox. 3 Slide one filter across both namespaces so it catches the unique labels on their way to the allocator. 4 Send one shared identity back to otherwise identical sandboxes. 5 In the other namespace, send a policy selector toward its old match and show it coming back empty.
  - Numbers: 80 pods per second in §10. The two namespaces are illustrative.
  - Nearest: `one-label-multiplies-the-series`. Here filtering the label also makes a policy in another namespace lose its match.

**Page faults**

- "A second burst inside the 81 s window meets almost empty pools and cold-starts." At 80 s the model has `339 + (80 - 45) × 100 = 3,839` ready pods, enough for another 3,600 claims.
- "After a burst of `B` claims the pools need `T + B / R` seconds to recover, with `R` summed over all pools (the §5 table: 45 + 3,600 / 100 = 81 s)." The table starts the clock when the burst starts. Recovery takes `81 - 12 = 69` seconds after it ends.
- "Under watch lag of `L` seconds the rule becomes `rate >= claims_per_s x L / pools`, so keep the control plane fast before raising rates." The right side is a count per pool. The left side is a rate.
- "A claim that sets `spec.env` or `spec.volumeClaimTemplates` skips the warm path entirely, even when the pool is full, because those fields cannot be applied to a running pod." The next sentence in §5 sends the reader toward cold fallback, but §6.4 says an `env` claim is rejected unless the template allows it.
- "There are four independent clocks. Set all of them." The table lists two timers, a deletion policy, and an operating mode.
- "At 100,000 sessions a day that is 100,000 dead objects in etcd, at about 10 KB per `Sandbox`." Section 10 says both the claim and the `Sandbox` remain. That is 200,000 objects per day, with about 1 GB from the `Sandbox` objects alone.
- "For short sessions the pool dominates, which is the case for a snapshot, a smaller image, or no pool at all." In the 10-second row, TTL slack is 0.083 sandbox-hours and the pool adds 0.013.

## agent_tool_and_mcp_server_lifecycle/agent_tool_and_mcp_server_lifecycle.md
**Clips**

- **tool-order-passes-the-pin-and-misses-the-cache** (A)
  - Heading: 6.2 Listing digest and drift check
  - Idea: The same tools arrive in a different order, so the sorted digest still matches while the prompt cache misses if the client keeps the new order.
  - Rests on: "Order still matters for cost: the `2026-07-28` tools page says servers should return tools in a deterministic order because the listing sits in the model's context and a reordered prefix misses the prompt cache."
  - Steps: 1 Send a row of tool cards to the client. 2 Copy the row to the digest check and the prompt cache. 3 Send the same cards back in a different order. 4 Sort one copy by name so it passes the digest check. 5 Send the unsorted copy to the prompt cache, where it misses and goes through prefill again.
  - Numbers: Three tool cards, matching the billing allowlist in §6.1. The reorder is illustrative.
  - Nearest: `edited-tool-breaks-the-cache`. Here the cards stay intact, and sorting on one path makes the same change pass one check and miss the other.

- **cart-handle-crosses-connections** (A)
  - Heading: 6.10 Moving a server fleet from 2025-11-25 to 2026-07-28
  - Idea: A tool returns a cart handle to the caller so a later request can reach the same cart over a fresh connection.
  - Rests on: "A tool that relied on legacy session state (an open browser context, a cart, a transaction) has to return an explicit handle from a creation tool and take it as an argument on later calls."
  - Steps: 1 Send a legacy create call over an open connection and attach the cart to that connection. 2 Send an add call down the same connection into the cart. 3 On the modern path, send a handle back to the caller when the cart is created. 4 Close the first connection and open another. 5 Send the handle with the next item and use it to route the item to the saved cart.
  - Numbers: Two calls and two modern connections in the example. The protocol revisions come from §4.4 and §6.10.
  - Nearest: `login-lost-on-other-server`. Here a creation tool hands the caller a reference to one object, and a later tool call carries that reference back as an argument.

**Page faults**

- "Removing a parameter, narrowing a type, or changing semantics ships as a new tool name or a new server major version, with the old one deprecated on a dated schedule." The fixed classifier returns `behavior` for a type change inside an existing property. Its pipeline sends that class to eval without requiring a new name or major version.
- "No per-agent allowlist: the new enum value reached an agent that was never meant to use it." The fixed config still allows `refund_invoice`. The separate `restrict` rule is what keeps `goodwill` out.

## ai_cost_engineering_and_unit_economics/ai_cost_engineering_and_unit_economics.md
none

**Page faults**

- "Records with a null `task_id` (eval traffic, warmup, orphaned retries) collapse into one pseudo-task per feature and inflate its spend; give them their own `feature` value." Grouping those rows adds one to `COUNT(*)` without changing `SUM(s.usd)`. Moving eval spend to another feature also removes it from the original feature's cost per success, which §4.1 says includes judges.
- "The first two act inside the run (§6.7); the last two feed the burn-rate alert with a `run_id` label so the page names the culprit." Both sides of the shown alert use `sum by (virtual_key)`, which drops `run_id`.
- "No two runs share a cacheable prefix, and the hit rate sits at 22%." The comment gives those same runs a 22% hit rate, which requires cache hits.

## ai_gateway_operations/ai_gateway_operations.md
**Clips**

- **late-refund-opens-the-next-window** (A)
  - Heading: 6.2 RPM, TPM and the reservation problem
  - Idea: A stream that ends after the minute turns can free space in the wrong token bucket.
  - Rests on: "Otherwise a 40-second stream refunds into the next window and lets that window overshoot."
  - Steps: 1. A stream puts a reservation in minute A's bucket. 2. The clock rolls into minute B while the stream is open. 3. Other requests fill B to 97,400. 4. The stream ends and its 100-token refund lands in B. 5. A 2,700-token request fits on the counter, but B has now admitted 100,100 tokens. 6. Replay with the refund sent to A. The request stops at B's gate.
  - Numbers: Section 5 gives the 100,000 limit, 2,700 reserved, and 2,600 used. The 100-token refund is the difference. The example starts B at an illustrative 97,400.
  - Nearest: `burst-reads-an-empty-token-counter` shows a burst arriving before any charge. Here, a refund crosses a minute boundary after a correct reservation.

**Page faults**

- "The broken counter is correct for one blocking request and wrong for any burst." Even serial calls can go over. After 38 calls at 2,600 tokens each, the counter is at 98,800. It admits call 39 and settles at 101,400. A burst of two calls from zero fits.

## ai_governance_and_model_risk_operations/ai_governance_and_model_risk_operations.md
**Clips**

- **one-system-leaves-several-traces** (A)
  - Heading: 6.9 Shadow AI discovery
  - Idea: Discovery combines partial records so duplicate sightings become one system and a system hidden from one source can still surface.
  - Rests on: "Discovery joins several weak signals."
  - Steps: 1. A team's gateway call and repo scan send two slips for the same unlisted system. 2. The slips meet at the inventory and merge into one unmatched record. 3. A vendor scoring feature runs behind an approved product and sends no model-host slip from egress. 4. Its release note sends a slip that opens a separate ticket. 5. Show the full batch split into systems registered, moved onto the gateway, and shut down.
  - Numbers: Section 14 gives 186 sightings and 141 distinct systems, a difference of 45. The outcomes sum to 141: 97 registered, 31 moved, and 13 shut down. Vendor notes found two scoring features.
  - Nearest: `alerts-merge-into-one-incident` groups reports of the same event. Here, each source has a blind spot, and an unmatched sighting can reveal a system the inventory missed.

**Page faults**

- "Separate author, approver and deployer." The §6.4 policy checks the approver against the author and deployer. It still permits the author and deployer to be the same person.
- "With it, the answer is one row per fact and takes milliseconds." The §6.8 query joins all approvals and all gate rows on the digest alone. Two approvals and three gate rows produce six rows for one trace. It can also pick up approvals signed after the decision.
- "For a hosted LLM API that means:" This leads from SR 26-2 vendor requirements to hosted LLM controls. Section 6.10 says "SR 26-2 states that generative and agentic AI models are not within its scope, while saying the organization's own risk management should guide controls for anything the guidance does not cover."

## ai_incident_response_and_reliability/ai_incident_response_and_reliability.md
**Clips**

- **empty-chunk-stops-the-wrong-clock** (A)
  - Heading: 6.1 The SLO set as code
  - Idea: Headers and an empty event can arrive early while the user still waits for the first text.
  - Rests on: "TTFT is measured at the gateway on the first server-sent event that carries content, not on the HTTP response headers."
  - Steps: 1. A request leaves and both clocks start. 2. Headers reach the gateway and stop the header clock. 3. An empty event passes through and the answer stays blank. 4. The content clock passes the SLO line. 5. Text reaches the gateway, stops the content clock, and appears on screen.
  - Numbers: Section 6.1 sets the target at under 1,500 ms for 99% of requests. Example arrivals are 100 ms for headers, 200 ms for the empty event, and 2,000 ms for text.
  - Nearest: `first-byte-ends-the-safe-retry` marks when a retry becomes visible. Here, packets arrive while the user still has no text, and the two clocks record different waits.

- **restarts-reset-the-run-counter** (A)
  - Heading: 10. Common Pitfalls
  - Idea: Each timeout resets the agent's run counter while spend keeps adding up under the same key.
  - Rests on: "The per-run step limit did not fire because each run was restarted by a scheduler after a timeout."
  - Steps: 1. The agent sends a tool call and gets an empty reply. 2. It sends more calls with slightly different arguments. Each call drops a coin into the key's meter. 3. The run times out below its step limit. 4. The scheduler starts a fresh run with an empty counter. The coins stay. 5. Repeat until the key's breaker trips and slows calls from the next run too.
  - Numbers: Section 10 gives 9 hours, 41,000 tool calls, and $6,300. The example breaker in §6.6 throttles the key to 10% when 15-minute spend exceeds 4 times the trailing 7-day same-hour mean.
  - Nearest: `run-budget-says-no-before-the-call` stops an expensive call inside one run. Here, spend crosses run boundaries while each run gets a fresh limit.

**Page faults**

- "If the flag service is unreachable, the resolver keeps the last-known-good value instead of falling back to a hard-coded default." On a cold start with no cached value, the code returns `"full"`.
- "Each mode names a path with no shared dependency on the one above it." `full` and `secondary` both keep all tools. `read_only_tools` also points back to the same provider and model as `full`.
- "Trigger probes fail on the rollback" is the confirmation listed for a poisoned fine-tune. A successful rollback should stop the probes from eliciting the poisoned behavior.

## ai_networking_and_storage_fabric/ai_networking_and_storage_fabric.md
**Clips**

- **append-funnels-each-shard-to-one-target** (A)
  - Heading: 10. Common Pitfalls
  - Idea: Append mode sends each whole checkpoint shard to one target, while a striped one-pass write splits the shard across targets.
  - Rests on: "A 70B job saved through 8 writer ranks on FSx for Lustre, one file each, created in append mode, so each got stripe count 1."
  - Steps: 1. Eight writers each get a shard. 2. Each opens one file in append mode. 3. Each shard queues behind one target while other targets sit idle. 4. The 30-second mark passes with most bytes still waiting. 5. Replay with a 16-stripe layout and one-pass writes. 6. Pieces of each shard travel in parallel and land before the mark.
  - Numbers: Section 10 gives 980 GB and 8 writers at about 0.6 GB/s each, or 4.8 GB/s and about 204 seconds. The striped case in §14 gives 40 GB/s, so 980 GB takes about 25 seconds.
  - Nearest: `big-flows-hash-onto-one-uplink` spreads network flows across uplinks. Here, file creation decides whether the bytes of a single shard can split across storage targets.

- **checkpoint-burst-delays-the-collective** (A)
  - Heading: 10. Common Pitfalls
  - Idea: A periodic checkpoint flush can slow all-reduce even while the checkpoint writer runs in the background.
  - Rests on: "Checkpoint bursts collided with all-reduce traffic on the same rails, and step time rose by 15% every checkpoint interval."
  - Steps: 1. Gradient packets cross the rails and the GPUs finish a step together. 2. Checkpoint bytes enter the same rails. 3. Gradient packets queue behind storage traffic and the GPUs wait for the last packets. 4. The flush ends and steps return to their old pace. 5. Replay with checkpoint bytes on a separate storage link. Both streams move and the steps stay even.
  - Numbers: Section 10 gives the 15% step-time increase at each checkpoint. It gives no interval for this incident.
  - Nearest: `big-flows-hash-onto-one-uplink` shows persistent collisions between training flows. Here, the slowdown comes and goes with a separate workload that can leave the training fabric.

**Page faults**

- "If one link runs at half speed, the whole step takes 1.1 s." The ring formula gives about 28 GB per GPU. At 25 GB/s, the collective alone takes about 1.12 s. The page also says a step includes a compute phase.
- "Only data-parallel and pipeline traffic crosses the scale-out fabric." Section 4.1 says "On HGX, an MoE model with 64 experts spreads expert-parallel all-to-all across nodes and pays scale-out bandwidth for it."
- "Every one of those choices is printed with `NCCL_DEBUG=INFO`." The §6.2 table gives the default `NCCL_DEBUG_SUBSYS` as `INIT,BOOTSTRAP,ENV` and says to add `NET,GRAPH,TUNING` to see NIC and algorithm choices.

## ai_release_engineering/ai_release_engineering.md
**Clips**

- **model-migration-goes-before-the-freeze** (A)
  - Heading: Releasing a model, prompt and refund tool for a support assistant
  - Idea: The model migration splits from the refund tool so it can pass its gates before the freeze starts and the old provider model shuts down.
  - Rests on: "Bundling the model migration with the new refund tool would make any regression impossible to attribute and would tie a forced deadline to an optional feature."
  - Steps: 1. Move the model and refund tool toward the release gate on one card. 2. Drop the provider retirement marker inside the freeze. 3. Split the card and send the model through the gates to production. 4. Send the tool through dry run and stop it at the freeze before it can move money. 5. Close the old model endpoint while requests flow to the replacement. 6. Open the live refund lane after the freeze.
  - Numbers: The case study gives October 29 for model GA, November 23 to December 4 for the freeze, November 30 for retirement, and December 7 for the live refund canary.
  - Nearest: `forced-migration-jumps-the-budget-queue`. Here, one release splits in two so the optional tool can wait through a freeze that the model cannot wait through.

- **old-bundle-reads-new-memory-after-rollback** (A)
  - Heading: 6.5 Changes that cannot be rolled back
  - Idea: After traffic returns to the champion, candidate memory still reaches its answers until a cleanup job removes or restores the candidate's writes.
  - Rests on: "Rows a candidate writes are read by later bundles."
  - Steps: 1. Send champion writes into the shared memory store. 2. Send candidate writes into the same store with a different digest tag. 3. Route traffic back to the champion. 4. Follow a candidate row from the store into a champion answer. 5. Send the candidate digest to the cleanup job. 6. Remove or restore only rows with that digest.
  - Numbers: Two bundles in the example. Section 6.5 calls for one bundle digest and one schema version per write.
  - Nearest: `saga-undoes-backwards`. Here, the old release reads the new release's data before a cleanup job selects rows by writer digest.

**Page faults**

- "The promotion job refuses three things: a bundle whose gate run is older than the eval set currently pinned for the feature, a bundle that contains any unresolved alias, and a bundle whose risk tier needs more approvers than the record lists." `can_promote` has a fourth refusal for a freeze. Its only freeze exception is a known-good rollback, while §6.8 also allows approved security fixes and some forced migrations.
- "A flag outage freezes state instead of shipping the candidate to everyone." The defaults send new conversations to the champion and turn the kill switch off. The empty revoked list also lets an already pinned conversation use a previously revoked digest.
- "The first draft of the tool flag, and the one that shipped for the dry-run week:" The flag below says `mode: live`. The dry-run account says "`issue_refund` in `dry_run` for 100% of conversations on the champion."
- "T4: support lead plus risk, two named approvers, neither the author." The §4.6 T4 row requires "Two named approvers plus risk or compliance". The case study counts risk as one of the two.
- "Rollback: flag support-assistant.bundle -> sha256:51be, instant until 2026-10-28" Release A says this note shipped, but its GA row says "`sha256:51be` kept callable until Nov 5". GA itself was October 29.

## ai_release_engineering/experimentation_for_generative_features.md
**Clips**

- **one-conversation-writes-the-other-arms-memory** (A)
  - Heading: 4.2 Randomization unit for a conversational feature
  - Idea: One user's A conversation writes a fact that the same user's B conversation retrieves, even though each conversation stays on its assigned arm.
  - Rests on: "When `u1` gets arm B in conversation 2, B reads facts A wrote in conversation 1."
  - Steps: 1. Send the user's first conversation to A. 2. Move a fact from A into the user's memory store. 3. Send the second conversation to B. 4. Pull the fact from the store into B's answer. 5. Replay the same conversations with assignment by user. 6. Route both to A so the fact returns to the arm that wrote it.
  - Numbers: The §4.2 grid assigns `u1`'s four conversations A, B, A, B by conversation, and A, A, A, A by user.
  - Nearest: `treated-invites-lift-the-control-arm`. Here, a stored fact crosses arms between two conversations from the same user.

- **old-cache-spills-into-the-next-test-block** (A)
  - Heading: 6.7 Switchback tests for shared state
  - Idea: After the whole pool switches arms, the first requests still meet the previous arm's cache and queue, so their measurements go to a discard bin.
  - Rests on: "The first 5 minutes of each block are dropped: prefix caches and the autoscaler carry over from the previous arm."
  - Steps: 1. Feed A's requests into the shared pool and fill its cache. 2. Switch all new requests to B at the block boundary. 3. Send B's first requests past A's cache entries and behind work still in the queue. 4. Divert those measurements to the discard bin. 5. Send later measurements to B's block tally.
  - Numbers: The §6.7 schedule uses 30-minute blocks, with 5 minutes dropped and 25 kept. Fourteen days at 48 blocks per day give 672 blocks, about 336 per arm.
  - Nearest: `shared-drivers-spoil-the-split`. Here, shared state crosses a time boundary, and the first measurements after the switch are discarded.

**Page faults**

- "Measuring the judge's flip rate is a one-hour job: re-score 500 outputs from last week with the pinned judge and count disagreements with the first score." The next formula needs errors against the true label. With independent 10% errors on each pass, two scores disagree 18% of the time: `2 × 0.10 × 0.90`.
- "A switchback alternates the whole system between arms in time blocks:" The code draws `rng.choice("AB")` independently for each block. Adjacent blocks have a 50% chance of using the same arm.
- "Unbiased arm mean from bandit logs: weight each reward by 1 / propensity." An arm that wins none of the 2,000 draws has logged propensity zero. Its reward for that decision cannot enter `ipw_mean`, so the claimed unbiasedness requires a positive probability the code does not enforce.
- "Ship the candidate at the steady-state +1.9 points, not the first-week +5.1." The results table gives +5.1 for days 1-3. It gives no first-week result.

## artifact_versioning_and_lineage/artifact_versioning_and_lineage.md
**Clips**

- **same-job-name-links-the-wrong-model** (A)
  - Heading: 10. Common Pitfalls
  - Idea: Two training runs share a job name, so lineage inferred from logs can send an erasure check to the wrong model.
  - Rests on: "A rerun with a different dataset under the same job name produced a wrong edge, and an erasure report listed the wrong model."
  - Steps: 1. Send a dataset snapshot into training and move its adapter into the registry. 2. Send a different snapshot through a rerun under the same job name. 3. Send both logs to the lineage builder and connect the first snapshot to the second adapter. 4. Follow that edge with an erasure request and flag the wrong adapter. 5. Replay with each run sending its input and output IDs in one event. 6. Follow the recorded edge to the first adapter.
  - Numbers: Two runs in the pitfall. The §6.5 event gives snapshot `8812` and adapter `sha256:a41f02...7c` as an example input and output pair.
  - Nearest: `bad-dataset-walks-down-to-live-systems`. Here, the walk follows a false edge, and the clip shows how that edge was made.

**Page faults**

- "A recursive lint over the manifest catches all four:" The regex accepts a moving branch such as `hf://acme/support-7b@release-2`. The recursion also skips string entries in lists.
- "Lineage makes the list complete, which is what an auditor checks first." The example query stops at depth 10. Section 6.8 also says a training job that reads files outside the catalog leaves no row there.
- "The query output is the list of bundles to roll back, sorted by traffic share." The query returns all reachable artifact types and sorts by `dst_digest`, then `depth`. It has no traffic-share field.

## case_studies/case_studies.md
none

**Page faults**

- "Every study uses the 11-section principal template and cites at least 4 `cross_cutting/` files." The page's own citation table lists only two for the agent sandbox fleet: `ai_release_bundle_and_lineage` and `supply_chain_security_pipeline`.

## case_studies/cross_cutting/ai_release_bundle_and_lineage.md
**Clips**

- **root-span-takes-the-bundle-id-with-it** (A)
  - Heading: 10. Common Pitfalls
  - Idea: An error span reaches the trace store after the root span carrying its bundle ID drops out.
  - Rests on: "Tail sampling kept error spans and dropped most root spans, so 70% of the error spans in the trace store had no bundle attribute."
  - Steps: 1. Send a request into a serving pod. 2. Send its root span and error span toward the collector with the bundle stamp on the root. 3. Drop the root and pass the error span into the store. 4. Move the error span to the bundle lookup and leave it waiting. 5. Replay with the pod stamping both spans. 6. Drop the root again and join the error span to its bundle.
  - Numbers: The pitfall reports that 70% of stored error spans lacked the bundle attribute. The fix shown applies to a single-bundle process.
  - Nearest: `trace-id-stays-on-the-first-thread`. Here both spans reach the collector, then the span carrying the bundle ID drops out.

**Page faults**

- "The schema in §6.2 rejects that state: a provider model must be a dated snapshot id, and the returned model id goes on the trace." The schema accepts `gpt-4`. It rejects IDs ending in `latest`, and the linter also lets `gpt-4` through.
- "The builder checks two of them in code: every `adapters[].base_digest` equals `model.digest`, and `index.dim` equals the output dimension recorded for `index.embedding_model_digest` in the model registry." The shown `build()` checks neither. Its linter only looks for movable references.
- "The same flattening drives a field-level diff, and the diff decides the cheapest gate that still covers the change." Changing only `runtime.engine_version` changes the bundle digest. `components()` omits that field, so the diff is empty and `required_gate()` returns `none`.
- "It pulls the bytes, verifies them, checks every component it can check locally, and stamps the digest it actually loaded." For a provider bundle, the shown `start()` reads `doc["model"]["digest"]`. The provider variant has no such key, so startup stops before stamping.
- "The usual action is a re-gate of the live digest on the new eval set, with no redeploy." The stale-gate query reads the manifest and never checks `gate_result`. It still flags the digest after a passing re-gate.

## case_studies/design_a_continuous_training_and_champion_challenger_system.md
**Clips**

- **older-explored-payments-join-the-gate** (A)
  - Heading: 4.5 Matured paired gate
  - Idea: The gate adds eligible payments from the gap between training and shadow scoring to get more evidence from the decline region.
  - Rests on: "So the gate replays the challenger on every matured explored row it never trained on, from its training cut-off (day -45) to the end of its shadow week (day +7)."
  - Steps: 1. Move older rows into training and close it at day -45. 2. Let explored payments collect in the log after that cutoff. 3. Send the seven shadow days to the gate and show the small stack of explored frauds. 4. Pull explored rows from the gap into a replay lane. 5. Join the replay scores to their mature labels and add them to the gate once.
  - Numbers: Day -45 to day +7 spans 52 days. At the page’s rate of about 240 explored frauds per NA shadow week, 52 days gives about 1,780. The page estimates that this part of the interval narrows from ±1.6 to ±0.6 points.
  - Nearest: `early-read-sees-only-the-fast-fraud`. Here older payments move into the gate. The existing clip waits for more labels on the same payments.

- **holdback-sends-real-challenges** (A)
  - Heading: 4.7 Promotion: lock, canary, holdback
  - Idea: Real payments on both policies can show which cardholders leave when they face an extra challenge.
  - Rests on: "The 5% holdback stays on the previous policy for 30 days after full rollout."
  - Steps: 1. Send a payment down the live path and a copy down the shadow path. 2. Send the shadow challenge to the log while the live payment goes through. 3. After rollout, split incoming payments between the new policy and the holdback. 4. Send real cardholders from both arms to any challenge their policy orders. 5. Let some cardholders leave at the challenge and compare the exits across arms.
  - Numbers: Section 4.7 gives the previous policy 5% of traffic for 30 days. Section 2 names the step-up action as a 3-D Secure challenge.
  - Nearest: `champion-scores-zero-on-its-own-approvals`. Exploration lets some would-be declines through to get fraud labels. The holdback keeps the old policy live to measure how people respond to real actions.

**Page faults**

- "Three slots per region are full at steady state." With a 14-day cadence, C1 leaves at day 37 and C4 arrives at day 42. Only two challengers occupy slots between those days.
- "Pass if the lower bound of the recall change is above -1.0 point" disagrees with `lo < -margin_pts`. A lower bound of exactly -1.0 passes this check.
- "The fix is the exploration slice: a random 0.5% of would-be declines under $150 are approved anyway, with the propensity written to the decision event." The eligibility rule later says "at or under $150". The two rules differ on a payment of exactly $150.

## case_studies/design_a_gpu_fleet_driver_and_engine_upgrade_campaign.md
**Clips**

- **uncordon-opens-only-the-first-gate** (A)
  - Heading: 4.3 Driving the GPU Operator: One Resource Per Wave Group
  - Idea: A second gate holds waiting pods after the Operator uncordons a node with a working driver.
  - Rests on: "The controller adds a `NoSchedule` taint (`campaign.example.com/burn-in`) when the node enters `cordon-required`, so the Operator's uncordon cannot put work on an unverified node."
  - Steps: 1. Move a node out of the serving pool and send its pods away. 2. Close the cordon and burn-in gates. 3. Load and validate the driver, then open the cordon gate. 4. Send a waiting pod toward the node and stop it at the burn-in gate. 5. Run diagnostics and open the second gate on a pass. 6. Place the waiting pod on the node.
  - Numbers: Section 2 gives eight GPUs per node. Section 4.4 gives level 2 diagnostics up to 10.5 minutes on eight GPUs.
  - Nearest: `taint-holds-the-door-until-gpus-show`. Here the GPUs are already advertised and the Operator has uncordoned the node while workloads still wait.

- **slow-link-survives-the-split** (A)
  - Heading: 4.4 Burn-In and Validation
  - Idea: Nodes that pass alone can stall a shared exchange, and smaller test groups narrow down where it stalls.
  - Rests on: "A straggler shows as a slice that misses the floor while every node passes alone, and the response is a bisection with 2-node runs."
  - Steps: 1. Run local exchanges on separate nodes and collect their passes. 2. Join the nodes into a slice and pass chunks between them. 3. Hold one exchange back and show the slice waiting for it. 4. Split the slice and rerun the exchange on smaller groups. 5. Repeat until a two-node run shows the slowdown.
  - Numbers: The spare slice has 128 nodes × 8 ranks = 1,024 ranks. The gate compares bandwidth at 8 GiB to 95% of the same slice’s baseline.
  - Nearest: `one-straggler-sets-the-clock`. This clip starts with passing local tests and follows the slowdown through smaller network tests.

**Page faults**

- "-> at most 8% of nodes may be out at peak, 25% off-peak (22:00 to 06:00 local)" follows 78% demand and a 12% reserve. Those figures leave 10%. The separate 92% capacity floor gives the 8% limit.
- "At one node at a time, `C-infer-a` alone takes `384 x 18 min = 115 hours`, almost 5 days with no soak." That covers the 18-minute step. With up to 10.5 minutes of level 2 diagnostics before each node returns, the serial run can take 384 × 28.5 ÷ 60 = 182.4 hours.
- "W2: 72 nodes x 8 GPUs x 48 h = 27,648 GPU-h" uses 48 hours. The wave plan gives W2 24 hours, or 13,824 GPU-hours before the next wave.
- "So a clean W0 leaves a 10% chance that a tripled fault rate went unseen." The calculation gives the chance of zero events **if** the fault rate tripled. It gives no probability that the rate tripled given zero events.
- "Each campaign axis constrains only its neighbour, which is what allows one axis per wave." The matrix puts DCGM and the exporter between CUDA and the kernel driver, but CUDA still requires driver 580 or newer.
- "Rotation, wait for the periodic checkpoint | 350" includes 145 GPU-hours of lost work. A job that keeps running until the periodic checkpoint saves that work, so only the 205 GPU-hours of restart loss apply.
- "The `absent()` alert guards the failure the rename causes: a rule whose input vanished and which therefore never fires." The shown expressions check whether each metric is absent across the query. If the control still emits it, a missing canary series stays silent.

## case_studies/design_a_model_weight_distribution_system.md
**Clips**

- **gpu-transfer-loses-its-source-at-failover** (A)
  - Heading: 4.6 Pre-seeding and the RDMA option
  - Idea: A new replica can pull weights from live GPUs in region A, but region B starts from weights already on its own disks.
  - Rests on: "Region B has no live replica during a failover, so the case that most needs speed has no source."
  - Steps: 1. In region A, weight blocks cross from live GPUs to the matching GPUs in a new replica. 2. Region A goes dark and traffic moves toward region B. 3. The same pull reaches for a live GPU in region B and finds an empty slot. 4. Pre-seeded blocks move from local NVMe into region B's GPUs. 5. Queued requests enter as the replicas become ready.
  - Numbers: Section 4.6 gives 64.4 GB per GPU at 50 GB/s, or 1.3 s for the transfer. Section 4.1 gives 69.9 s to Ready from pre-seeded NVMe.
  - Nearest: `pre-seed-off-the-critical-path` moves a fetch earlier. This clip shows the live source disappear and the local disks take its place.

**Page faults**

- "The last two rows are the design's cold and common paths, with the same 55 s of fixed stages that keep pre-seeded above 70 s." The code gives `55 + 515 / 40 + 2 = 69.875 s`.
- "Every design choice below exists to push the variable part to zero on the common path and below 60 s on the worst path." The origin fallback takes `8 × 515 / 6 = 686.7 s` to fetch weights for 64 cold nodes.
- "Hold the promotion unless the uncovered nodes are fewer than the hedge (4 per region)." Three uncovered nodes can sit in three different groups. If those groups miss the target, only 31 of 34 groups are ready. The target is 32.
- "Distribute a new `atlas-moe` version (about 1,030 GB in FP8) to every node that may serve it, in both regions, before the version takes traffic." The promotion runbook allows uncovered nodes, and §4.6 says a hotfix can be promoted before seeding finishes.
- "The cost of the design is lost batch progress per failover, bounded by the checkpoint interval at about 43 GPU-hours, plus the NVMe partition and seed traffic." The 10-minute checkpoint interval bounds the loss at `512 × 10 / 60 = 85.3 GPU-hours`. About 43 GPU-hours is the stated average.

## case_studies/design_a_multi_tenant_lora_serving_platform.md
**Clips**

- **every-adapter-queues-at-each-new-pod** (A)
  - Heading: 4.4 Placement Objects: Which Adapters Get One
  - Idea: Omitting `replicas` makes every adapter object send a load to every matching pod, so a scale-up buries new pods in registrations before they can serve.
  - Rests on: "A `ModelAdapter` with `replicas` omitted loads on every matching pod, so 3,060 objects would ask each of 96 pods to register 3,060 adapters, far past a 128-adapter CPU cache, and every pod scale event would touch thousands of EndpointSlices."
  - Steps: 1. A new pod joins the pool. 2. Every adapter object sends a load to it, and route updates queue at the API server. 3. Adapter loads fill the CPU cache and push earlier entries out while requests wait. 4. With explicit replica counts, contract adapters go only to their assigned pods. 5. A tail adapter moves from local NVMe into a pod when its first request arrives.
  - Numbers: Section 4.4 gives 3,060 objects, 96 pods, and 128 cache entries per pod. That is 293,760 requested placements across the pool. Section 9 reports about 25 minutes of registration per new pod in the early design.
  - Nearest: `cache-made-with-the-service-makes-rollout-wait` shows pods waiting for a download. This clip shows adapter objects sending registrations to every new pod and piling route updates onto the API server.

- **missing-snapshots-hold-four-gpus** (A)
  - Heading: 9. Common Pitfalls & War Stories
  - Idea: Adapters with expired training snapshots cannot move to the new base, so their requests keep two old replicas in service.
  - Rests on: "When the `b32` campaign started, 41 adapters had no training snapshot and could not be retrained."
  - Steps: 1. The retention timer removes training snapshots from storage. 2. Adapter records enter the retrain queue. 3. Records with snapshots move through training and onto the new pool. 4. Records with empty snapshot slots peel off into the exempt lane, and their requests keep flowing to the old pool. 5. The old pool shrinks to two replicas and stays there for another 90 days.
  - Numbers: Section 9 gives 41 exempt adapters, two TP2 replicas, and 90 extra days. The floor costs `2 × 2 × 90 × 24 = 8,640 GPU-hours`.
  - Nearest: `old-pool-lingers-under-the-new-one` shows the overlap during migration. This clip shows deleted training inputs stop specific adapters from moving and leave their requests on the old pool.

**Page faults**

- "Ordered by traffic, half the traffic has a passing new adapter after 18 minutes and 80% after 4 hours." The first jobs finish at 20 minutes. The displayed `0.3 h` rounds `20 / 60 h`.
- "About 9,000 bad responses went out." At a 4% bad-response rate, that takes 225,000 calls to the bad version. Even at 300 calls/s, the highest listed peak available to any one adapter across the pools, all 620 seconds would yield at most `300 × 620 × 0.04 = 7,440` bad responses.
- "For `b70` the retrain line grows to 400 x 150 GPU-minutes = 1,000 GPU-hours, and the overlap, with the same curve on the 132-GPU pool, to about 14,100 GPU-hours." The retrain line falls from 1,133 GPU-hours for `b8` to 1,000 for `b70`.

## case_studies/design_an_agent_sandbox_fleet.md
**Clips**

- **parked-diff-loses-its-base-commit** (A)
  - Heading: Force-pushed base commit: 1,440 failed resumes a day
  - Idea: A parked diff can survive while a force-push makes the commit it needs unreachable, so a fresh warm sandbox cannot rebuild the workspace.
  - Rests on: "If the user force-pushes the branch while it is parked, the commit can be unreachable when the session resumes, and the clone from the cell mirror fails."
  - Steps: 1. The diff moves from the sandbox to object storage, and the registry keeps the base commit ID. 2. The branch pointer moves to a different history. 3. On resume, a warm sandbox arrives and the diff moves toward it, but the mirror cannot supply the base. 4. Replay the force-push with a session ref still pointing to the old commit. 5. The mirror sends that commit to the sandbox, where the diff joins it.
  - Numbers: Sections 4.5 and 9 give 480,000 resumes per day and an assumed 0.3% failure rate, or `480,000 × 0.003 = 1,440` failures per day. The session ref lasts 14 days.
  - Nearest: `park-keeps-the-diff-not-the-pod` shows the diff moving to a fresh sandbox. This clip shows the diff reach the sandbox while its base is missing, then shows the session ref keep the base reachable.

**Page faults**

- "At `c = 1%` the cold start sets the p99 and no tuning of the warm path helps." With 99 warm starts and one slower cold start, the 99th result is still warm. Under the page's separated warm and cold model, the p99 enters the cold group above 1%.
- "The pool scales linearly with `T`: 161 sandboxes at 5 s, 300 at 10 s, 436 at 15 s, 836 at 30 s, 1,230 at 45 s and 2,398 at 90 s." The mean scales linearly. The Poisson quantile does not. Tripling `T` from 15 s to 45 s gives 1,230 pods, while `3 × 436 = 1,308`.
- "At 800,000 sessions a day per cell and about 10 KB per `Sandbox`, that is 8 GB of growth a day against a default 2 GiB quota, so a cell reaches its quota in about 6.4 hours and etcd stops accepting writes." The 6.4-hour figure starts from empty. With the page's 0.45 GB per-cell baseline, the same growth reaches the quota in `(2.147 − 0.45) / 8 × 24 ≈ 5.1 h`.
- "The proxy verifies signature, expiry, a revoked set and destination scope in constant time, then attaches a short-lived scoped credential." The code checks destination scope by scanning `claims["sc"]`, so that check grows with the number of scopes.
