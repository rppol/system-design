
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

## case_studies/design_an_ai_governance_and_model_inventory_platform.md
**Clips**

- **approval-outage-blocks-its-own-repair** (A)
  - Heading: 9. Common Pitfalls & War Stories
  - Idea: A dead policy service blocks both its own replacement and a fraud rollback until the repair path and cached approvals can pass on their own.
  - Rests on: "Fail closed everywhere turns a policy outage into a deploy outage, including the rollback that fixes a bad model."
  - Steps: 1. Remove the policy pods during a node upgrade. 2. Send a replacement policy pod and a fraud rollback to admission. 3. Stop both at the empty policy service while the bad model keeps serving. 4. Send the replacement through the policy namespace exemption. 5. Pass the rollback through the local approval cache while a new high-tier deploy still waits for policy.
  - Numbers: The outage lasted 3 hours 10 minutes and rejected 46 deploys, including the rollback, in §9.
  - Nearest: `dead-webhook-blocks-every-write`. Here, the blocked writes include the webhook's own repair, and a cached approval lets the rollback through before repair finishes.

**Page faults**

- "Every one of these errors moves the coverage number in the wrong direction while it looks better." The renamed key loses a match and lowers reported coverage. The example matches 2 of 5 observations by name and 3 of 5 by key or claim.
- "A case lookup with a decision date prunes to one day's partition of one system: about 6,000 to 90,000 rows for most systems, 35M for card fraud." The stated inputs give the day and `case_id`. The partition also needs `inventory_id`, and the page gives no lookup for it before the scan.
- "Both change, and audits ask about the past, so every change writes a new version row with two time ranges:" The schema stores one range and a `recorded_at` point. The exclusion rule also bars overlapping valid ranges, so the design as written cannot keep both the old belief and a correction for the same period.

## case_studies/design_an_ai_quality_incident_response_program.md
**Clips**

- **fixed-probes-meet-peer-failures** (A)
  - Heading: 4.3 Attribution: ours, provider, or world
  - Idea: Fixed probe prompts and live requests from other features fail behind the same model ID, so their signals join and move traffic to the alternate.
  - Rests on: "The lesson for this program: a pinned id does not freeze serving behavior, so the probe job and the peer-feature check in §4.3 exist for the case where the returned id never changes."
  - Steps: 1. Feed several feature lanes and a fixed deck of probe prompts into the same model. 2. Send clean results back to each lane. 3. Change the serving stack behind the model ID and run the same probe deck again. 4. Send failed probe results and peer alerts to the same model ID. 5. Let the combined signals send the feature lanes to the qualified alternate.
  - Numbers: §2 runs 200 probe prompts per model ID every 30 minutes. The §4.3 example has 5 of 9 peers alarming, above the 30% threshold.
  - Nearest: `fixed-canary-rows-show-the-judge-moved`. Here, fixed probes join independent live peer alerts to find a serving change behind an unchanged model ID.

**Page faults**

- "A cohort split is checked first because it is a contemporaneous comparison: both cohorts saw the same hour's inputs, the same bundle and the same judge, so a gap between them can only come from the model." The code compares raw cohort rates. The same hour can contain different mixes of scanned and native PDFs in each cohort, and §4.2 gives those slices different failure rates.
- "Each feature's sample rate reaches 300 judged tasks in its target window (§2):" The under-100 tier includes features below 12.5 tasks an hour. At 10 tasks an hour, even a 100% sample gives only 240 judgments in 24 hours.

## case_studies/design_an_ai_release_pipeline.md
**Clips**

- **each-candidate-gets-its-own-control-lane** (A)
  - Heading: 4.2 Release Queue, Lanes and the Champion Race
  - Idea: Each A/B candidate gets separate user buckets and a matched champion lane, while the shared traffic cap holds the next release in the queue.
  - Rests on: "A candidate in A/B gets 100 buckets plus a 100-bucket champion control lane of the same size, so the two arms are comparable and other lanes keep running beside it."
  - Steps: 1. Send user buckets to the champion. 2. Move one group to the first candidate and mark an equal group that still goes to the champion. 3. Repeat with separate groups for a second A/B. 4. Move a canary into the remaining exposure space. 5. Hold the next canary in the queue. 6. End the first A/B, return its buckets, and let the waiting canary start.
  - Numbers: §4.2 gives 1,000 buckets, 100 per A/B arm, 20 to 50 per canary, and a 25% cap outside the champion. Two A/B candidates and a 50-bucket canary fill all 250 candidate buckets.
  - Nearest: `hash-keeps-the-talk-on-one-version`. Here, separate candidates each get a champion control, and a shared cap makes the next release wait.

- **shadow-tool-gets-a-fake-receipt**
  - Heading: 4.4 Shadow Allocator and Dry-Run Enforcement
  - Idea: A live request can write a real refund while its shadow copy gets a simulated receipt and sends its answer only to scoring.
  - Rests on: "Side effects are fenced by the tool gateway from the span's `rung` tag, not by the candidate's config: on `shadow` and `dry_run` lanes every tool marked `side_effects: true` returns a simulated result."
  - Steps: 1. Copy one live request into the shadow lane. 2. Send both refund calls to the tool gateway. 3. Pass the live call to the refund service and return its receipt. 4. Turn the shadow call back with a simulated receipt. 5. Send the live answer to the user and the shadow answer to scoring, then drop the shadow answer before history or memory.
  - Numbers: One mirrored request gives two paths in the example. §10 budgets 20,000 requests per dry-run rung.
  - Nearest: `shadow-before-promote`. Here, the tool gateway splits live writes from simulated writes while both model runs finish.

**Page faults**

- "191 concurrent releases is the number that shapes the design." Little's law needs mean time in the system. The table uses medians, so it does not establish 191 as the average.
- "The A/B is dropped when it cannot reach power in 21 days: at 71% task success and a 2-point effect it needs about 7,900 units per arm, so 300 conversations a day would need 53 days (753 a day is the break-even), and the plan records the online effect as unmeasured." The two arms in §4.2 get 20% of feature traffic. At 300 conversations a day, they get 60 a day and need about 263 days. The 21-day break-even is about 3,762 conversations a day.
- "On an 8M-a-day feature 20% for 48 hours is 3.2 million requests, $38,400, where 50,000 requests cost $768 and answer the same question." At $0.012 each, 50,000 requests cost $600. The rounded 0.4% share sends 64,000 and costs $768. The §9 example has the same error. It costs $648 because the rounded share sends 54,000 requests.
- "On features above 400,000 requests a day a broken output format shows in under a minute and a 10x error rate in under 3." The format column uses four requests. At a 10% failure rate, all four pass 65.6% of the time, leaving no failure to detect.

## case_studies/design_an_embedding_model_migration.md
**Clips**

- **unread-chunks-never-cross** (A)
  - Heading: Q: Why can't you re-embed the corpus in place, or lazily as documents are read?
  - Idea: When only reads trigger re-embedding, a chunk the new encoder misses never gets a chance to move into the new space.
  - Rests on: "Lazy re-embedding has the same problem permanently: a chunk that is never read is never migrated and never found."
  - Steps: 1. Send a query through model B into the partly migrated index. 2. Carry a matching B chunk out through the results lane. 3. Show that lane feeding the re-embed worker. 4. Repeat the query while a relevant A chunk stays outside the lane. 5. Send that chunk through a separate backfill lane. 6. Run the query again and carry the missing chunk out with the results.
  - Numbers: One query and two chunks illustrate the mechanism. §1 gives 2.0B chunks for the full backfill.
  - Nearest: `new-query-encoder-old-passage-map` shows the miss. This shows how the miss also keeps the chunk out of the migration.
- **one-acl-patch-reaches-both-spaces** (A)
  - Heading: 5.1 Migration strategy
  - Idea: Putting both vectors on one record gives both search paths the same permission check and delete target.
  - Rests on: "One record holding both vectors means one delete and one ACL patch reach both spaces, which removes most of §4.5."
  - Steps: 1. Put the same chunk in two collections. 2. Split a permission patch into two copies and hold one in transit. 3. Send a search down each lane and show one copy still coming back. 4. Replay with both vectors attached to one record. 5. Apply the patch to the record and stop both searches at its shared permission check. 6. Delete the record and carry both vectors away with it.
  - Numbers: Two vector spaces share one record, one ACL patch, and one delete in §5.1.
  - Nearest: `frozen-old-index-restores-erased-data` shows one copy missing a delete. This shows how one shared record removes the second update path.

**Page faults**

- "The point of the comparison is scale: the re-embed is a five-figure line item, not the budget driver." The chosen spot run costs $7,588. The hosted and on-demand estimates are five figures.
- "A manifest is an immutable record, and the routing table maps a tenant to a manifest id." The start runbook freezes and registers the manifest in step 1, then adds the snapshot ID to it in step 6.
- "Every row it carries has a source LSN at or below W." The runbook starts CDC at W and takes the snapshot afterward. A write between those steps can appear in the snapshot with an LSN above W.
- "An upsert applies only if its LSN is newer than both the stored row and any tombstone." The separate key-value check described later leaves a gap. LSN 90 can pass the check, LSN 110 can write, and then LSN 90 can overwrite it.
- "All must hold:" The sample `gate()` can pass without checking the 120 ms retrieval p99 limit or whether all 5,000 ACL probes ran.
- "Write the tenant's routing row back to its v1 manifest." The rollback runbook puts this before the cold shard load. §4.6 says to load the shards before flipping the row.
- "Rule since then: the CDC log is the only path into any index, and a write from any other path fails the writer's producer check." §3 sends snapshot rows into v2 through the backfill writer.
- "The extra vector nodes are 46% of the bill; the backfill is 19%." The hot and cold extra nodes cost $18,470 + $3,494 = $21,964, or 54.5% of $40,300. The hot nodes alone account for 46%.

## case_studies/design_an_on_device_model_delivery_system.md
**Clips**

- **each-appended-chunk-frees-its-space** (A)
  - Heading: 9. Common Pitfalls & War Stories
  - Idea: Deleting each downloaded chunk after it joins the assembled file keeps the staging data from taking up two full copies.
  - Rests on: "Fix: delete each chunk once it is appended to the assembled file, evict the previous base after 7 days or below 4 GB free, and show the model size in the app's own settings with a delete button."
  - Steps: 1. Leave the old base in the active slot. 2. Stack the new chunks beside it. 3. Copy the chunks into the assembled file and leave the originals in place, forming three full stacks. 4. Reset and append the first chunk again. 5. Remove each original as soon as its append ends. 6. Show the chunk stack shrinking as the assembled file grows, with the old base still serving.
  - Numbers: The §3 bundle has a 1.70 GB base in 27 chunks. §2 gives 64 MB per full chunk. For that base, keeping all chunks through assembly uses 5.10 GB for weights at peak. Removing chunks as they are appended uses at most 3.464 GB, excluding other files and file-system overhead.
  - Nearest: `staging-copy-doubles-the-memory` shows the extra copy. This shows each append freeing its source space while the old base stays active.

**Page faults**

- "On phones it is a swap back to the previous slot for 96% of the early cohort and a fresh download for the rest, the two days of data from the first stage describe devices that are no longer treated, and a crash that needs two days of exposure never accumulates on anyone." The page counts 90 phones that stay in treatment. Those phones can keep the downloaded version and continue to accumulate exposure.
- "The holdout is released last, after the 90% stage has held for seven days." The shown `arm()` function sends buckets 9000 to 9999 to holdout before it checks the stage percent. Raising the stage to 100% still leaves those phones on stable.
- "The release controller verifies it, takes the per-file SHA-256 values from the verified statement, writes them into the device manifest as chunk and file digests, and signs the manifest with an Ed25519 key that never leaves the HSM." The statement supplies whole-file digests. The example base has 27 chunks, each of which needs its own digest.
- "The cloud twin runs the same base and adapter digests on vLLM v0.34.0 with multi-LoRA, at BF16." The device base digest identifies the 4-bit `.ptd` weights. The BF16 base uses different bytes.
- "A hash proves the bytes match the manifest; only a signature with a pinned key proves the manifest came from your release controller and is not a replayed old one." An old manifest can still carry a valid signature. §4.5 uses the separate `issued_at` check to reject it.
- "Phones download the new base into the staging slot (needs 2 x 1.7 GB + 1 GB free) while the old base and adapters keep serving." The old base already occupies 1.7 GB. With one staging copy and 1 GB of headroom, the base-only figures give 4.4 GB of total space and 2.7 GB of free space before staging.

## continuous_training_and_refresh_policy/continuous_training_and_refresh_policy.md
**Clips**

- **each-warm-start-adds-more-trees** (A)
  - Heading: 6.4 Warm start vs from scratch
  - Idea: Each warm refresh appends trees that every later prediction must visit until a from-scratch run replaces the ensemble.
  - Rests on: "After 20 weekly refreshes of 50 trees each, a 400-tree model has 1,400 trees, and p99 scoring latency has grown with it."
  - Steps: 1. Send a scoring request through the original row of trees. 2. Feed the row and a fresh training window into a warm run. 3. Attach its new trees to the end of the row. 4. Repeat until requests have to travel through every added group. 5. Build a fresh row from one pinned snapshot. 6. Move traffic to the fresh row and take the old row out of service.
  - Numbers: §6.4 starts at 400 trees and adds 20 × 50 = 1,000, for 1,400 trees.
  - Nearest: `each-tree-closes-a-tenth-of-the-gap` shows trees added during training. This shows old trees carried across refreshes and the longer path each live request takes.
- **rejected-teacher-still-fills-the-label-set** (A)
  - Heading: 10. Common Pitfalls
  - Idea: A distillation job can pick up labels from a candidate teacher before the promotion gate rejects that teacher.
  - Rests on: "The distillation job read the teacher by a "latest" tag, and a candidate that later failed its gate had already relabeled the set."
  - Steps: 1. Move a candidate teacher into the registry while the champion serves. 2. Draw the distillation job to the candidate through the `latest` tag. 3. Send the candidate's labels into the training set. 4. Stop the candidate at the promotion gate while its labels flow into student training. 5. Replay with the job reading the champion alias and show the candidate's labels staying out of the set.
  - Numbers: The pitfall gives no count. §14 gives the scale of a separate refresh, 1.2M listings and 0.84B teacher tokens.
  - Nearest: `bad-dataset-walks-down-to-live-systems` follows bad input through its descendants. This shows the teacher stopped at its own gate after its output has already taken a second path.

**Page faults**

- "A LoRA adapter stops working entirely the day its base model is upgraded." §6.6 says a mismatch can range from slightly worse to unusable. It also keeps the old base serving during the transition.
- `return int(np.quantile(history, completeness))     # 61 days for this portfolio` gives 61 days for the 97% cutoff. The §5 chart already gives 97.1% at 60 days. The code can also round a fractional cutoff down to a day below 97%.

## dataset_and_label_versioning/dataset_and_label_versioning.md
**Clips**

- **one-old-label-splits-into-two-queues** (A)
  - Heading: Support-intent classifier and fine-tune data at a payments company (illustrative)
  - Idea: A class split sends clear cases through a keyword rule and disputed cases to reviewers, while old training runs keep their original labels.
  - Rests on: "The team relabeled the 25,000 items where a v4-trained model disagreed with a keyword mapping ($6,000 at two labels per item), mapped the rest by keyword with a `source = 'migration_rule:v3_to_v4'` tag, and kept v3 labels untouched for reproducing older models."
  - Steps: 1. Copy old `refund` tickets from the v3 archive to a fork. 2. Send each copy through the keyword rule and the v4 model. 3. Send tickets with matching results to the two v4 class bins. 4. Send tickets with conflicting results to reviewers. 5. Move the reviewed tickets into the v4 bins. 6. Feed an old training rerun from the v3 archive.
  - Numbers: The case study starts with 120,000 labels. Reviewers get 25,000 items, and the rule maps the other 95,000.
  - Nearest: `guideline-edit-splits-the-annotators`. This shows one old class feeding two distinct new classes through a review fork, with the old labels still available.

- **clean-piles-share-the-same-row** (A)
  - Heading: 10. Common Pitfalls
  - Idea: Separate dedup passes leave one copy in each split, and a check across the splits catches the pair.
  - Rests on: "3.8% of eval items had an exact duplicate in training, because nobody compared one set against the other."
  - Steps: 1. Send matching tickets into the training and eval piles. 2. Remove repeat copies within each pile. 3. Send the two clean piles toward their own exits. 4. Bring their surviving hashes together at a shared gate. 5. Hold back the matching training rows.
  - Numbers: The pitfall reports 3.8% of eval items with an exact training duplicate.
  - Nearest: `eval-pages-leak-into-training`. This shows why both dedup passes can succeed while a duplicate pair survives across their outputs.

**Page faults**

- "The curve crosses 0.5 near the threshold `(1/16)^(1/8) = 0.707`, catches 94.7% of pairs at Jaccard 0.8, and lets through 6.1% of pairs at 0.5." The given formula yields 64.4% at 0.707 and crosses 50% at about 0.674.
- "When a source is withdrawn (a vendor contract ends, a takedown notice arrives), the lineage query is "every manifest whose license counts include this source", not a grep through notebooks." The manifest counts by license. Its `cc-by-4.0` count of 8,211 gives no `source_id`, so it cannot identify the rows from one withdrawn source.
- The case-study gate "fails the run if more than 0.1% of eval items have a training near-duplicate". The assertion in 6.6 requires `rate < 0.001`. At exactly 0.1%, the case-study rule passes and the assertion fails.

## decision_models/decision_models.md
**Clips**

- **two-extremes-join-the-slow-queue** (A)
  - Heading: 10.4 A score mean routed as a level
  - Idea: Averaging the two ends of a severity scale sends an uncertain post to the slow queue, where it waits behind medium-severity work.
  - Rests on: "Posts that the model split between "benign" and "severe" (probability about 0.5 on level 0 and 0.5 on level 4) came back as 2.0 and went to the level 2 queue, which reviewers worked within 72 hours instead of 1."
  - Steps: 1. Send a post into the scorer. 2. Drop equal piles of probability onto levels 0 and 4. 3. Send the mean to level 2 and slide the post behind the medium-severity backlog. 4. Run the same post again with the full distribution attached. 5. Use the severe share to send it to urgent review.
  - Numbers: The incident gives `0 × 0.5 + 4 × 0.5 = 2.0`, review windows of 72 hours and 1 hour, and about 600 severe posts delayed.
  - Nearest: `average-of-two-sharp-answers-is-blur`. This shows the mean sending a post into a slower work queue and the severe share sending it to urgent review.

- **three-questions-share-one-prefill** (A)
  - Heading: 6.1 One prefill pass and the label logits
  - Idea: One engine sends the same ticket through prefill for each question, while a joint checkpoint reads it once and fans out the answers.
  - Rests on: "Joint schema checkpoints such as Clef share one prefill and count the state once."
  - Steps: 1. Send a ticket and its questions into the endpoint. 2. Copy the ticket into each question lane. 3. Move each copy through prefill and collect the answers. 4. Run the same request through a joint checkpoint. 5. Move the ticket through one prefill and fan out the answers.
  - Numbers: The case study uses three questions. At one prefill per question, that is three passes. A joint checkpoint uses one pass.
  - Nearest: `copied-history-is-billed-eight-times`. This shows one request returning the same set of answers from a shared prefill.

**Page faults**

- "score question, levels 0..4, both answers return score = 2.0 (rounded)" X gives `1 × 0.15 + 2 × 0.55 + 3 × 0.15 + 4 × 0.10 = 2.10`, which rounds to 2.1 at the displayed precision. Y gives 2.0.
- "A decision endpoint reads the model's probability over the allowed answers in one prefill pass." Section 6.1 says "It runs one prefill pass per question". An SGLang request with three questions can therefore take three passes.
- The vendor chart's "193.6x Faster" and "444.6x Cheaper" headlines disagree with its figures, as the page notes. `8.566 / 0.114 ≈ 75.1` and `0.013880 / 0.000081 ≈ 171.4`.

## deployment_targets_and_serving_patterns/deployment_targets_and_serving_patterns.md
**Clips**

- **new-model-waits-for-the-window-edge** (A)
  - Heading: 6.4 Streaming inference
  - Idea: Stream tasks load a model beside the old one and switch at an event-time boundary so each window uses one model.
  - Rests on: "Three rules: load before switching (never block the event path on a download), switch at an event-time boundary so one window is never scored by two models, and stamp every output with the version that produced it."
  - Steps: 1. Send events through two tasks into the open window. 2. Fan out a model update from the control topic. 3. Move the new model into a spare slot at each task while the old models keep scoring. 4. Close the current window at its time boundary. 5. Send the next window's events through the new models and stamp their outputs.
  - Numbers: Two tasks and two windows are illustrative. Section 6.4 gives no window length.
  - Nearest: `every-node-acks-before-the-alias-flips`. This shows the loaded model waiting for a data-window boundary before it takes work.

**Page faults**

- The SSE row lists "TTFT only" under "Latency seen by user". Section 4.1 also requires "steady inter-token latency", which the user sees as the answer streams.

## deployment_targets_and_serving_patterns/multi_region_and_multi_tenant_serving.md
**Clips**

- **prompt-crosses-inside-a-trace** (A)
  - Heading: 10. Common Pitfalls
  - Idea: The gateway keeps an EU prompt in Frankfurt, but a copy inside the trace crosses into the US.
  - Rests on: "An EU-only tier kept prompts in Frankfurt but exported full traces, prompts included, to a US observability backend."
  - Steps: 1. Route an EU request to Frankfurt. 2. Return the answer through the EU gateway. 3. Copy the prompt into a trace and send it to the US backend. 4. Repeat with the full trace going to an EU store. 5. Send only prompt-free aggregate metrics across the border.
  - Numbers: The pitfall names Frankfurt and a US backend. It gives no trace count.
  - Nearest: `query-gets-the-email-before-redaction`. This shows a request staying inside its allowed region while a second path exports a copy of the same data.

**Page faults**

- "Headroom of 1/N of the fleet in every region (N regions)" puts the fleet-wide reserve in each region. Section 6.1 gives 60 extra GPUs across three equal regions, which is 20 extra per region. One-third of the 180-GPU fleet is 60 GPUs total.

## distributed_inference_and_disaggregation/distributed_inference_and_disaggregation.md
**Clips**

- **queued-decode-keeps-prefill-blocks-alive** (A)
  - Heading: Handoff sequence
  - Idea: Block IDs reach decode first, and heartbeats keep the source blocks alive until decode can pull them.
  - Rests on: "Prefill holds the blocks for `kv_lease_duration` (default 30 s, extended by heartbeats while decode has the request queued)."
  - Steps: 1. Prefill fills GPU cache blocks. 2. Block IDs cross to the decode queue while the blocks stay on the prefill GPU. 3. Heartbeats cross back from decode and renew the lease as the request waits. 4. The request reaches the front of the queue. 5. Decode pulls the blocks across RDMA and starts sending tokens.
  - Numbers: The handoff section gives a 30 s default lease. Section 6.5 gives 6,144 tokens at 327,680 bytes each, or 2.01 GB, and a transfer of about 14 ms on four 400 Gb/s rails at 70% efficiency.
  - Nearest: `lease-ends-before-the-job`. Here the waiting reader sends renewals to the GPU that holds its blocks, then pulls those blocks when a slot opens.

- **short-prompts-skip-the-kv-handoff** (A)
  - Heading: 6.5 KV transfer budget
  - Idea: Short prompts go straight to decode for local prefill, while long prompts pass through the prefill pool and send their KV blocks across.
  - Rests on: "Dynamo v1.5.0 added a conditional disaggregation bypass that sends short requests straight to decode for this reason."
  - Steps: 1. A short prompt and a long prompt reach the router. 2. The long prompt enters the prefill queue. 3. The short prompt goes straight to decode, which builds its KV blocks on site. 4. The long prompt's blocks cross from prefill to decode and enter the decode queue. 5. Both requests send tokens back from decode.
  - Numbers: Section 6.5 gives a 512-token example with 40 ms of prefill and about 4.8 ms of transfer on one 400 Gb/s rail at 70% efficiency, before the second queue. Its 6,144-token example takes 480 ms of prefill and about 14.4 ms of transfer on four rails. These are examples, not a routing cutoff.
  - Nearest: `long-prompt-stalls-every-stream`. Here the router splits short and long requests so only the long requests cross the KV link.

**Page faults**

- "Two problems push inference past one GPU." The table lists three, including insufficient throughput from one replica.
- "Pod `a` holds the whole prefix but is near full; pod `b` holds half of it with an empty queue and wins." The code gives `b` a queue of 2. Pod `c` has the empty queue.

## edge_and_on_device_deployment/edge_and_on_device_deployment.md
**Clips**

- **startup-finds-the-model-between-renames** (A)
  - Heading: 6.3 Chunked download, verify, atomic swap: broken, then fixed
  - Idea: A crash between two atomic renames leaves the active slot empty, so the next launch loads the old model from the previous slot.
  - Rests on: "The app reads `active`, or `previous` when a kill between the two renames left no `active`."
  - Steps: 1. The verified model moves into `staged`. 2. The old model moves from `active` to `previous`. 3. The app dies while `active` is empty. 4. On restart, the loader checks `active`, then opens `previous`. 5. Replay the swap without a crash so `staged` moves into `active` and the loader opens it.
  - Numbers: Section 6.3 gives two activation renames and one gap between them.
  - Nearest: `reader-never-sees-half-a-file`. Here both files are whole. The reader changes slots because the active path is empty between the renames.

**Page faults**

- "The manifest names the runtime ABI, the minimum and maximum app version, and the device requirements." The sample manifest has only `app_version_min`. Neither the device filter nor the server resolver checks a maximum.
- "Generic tasks the OS model covers; zero download" conflicts with "If free space falls below 10 GB after download, Chrome removes the model." The app ships no weights, but the system can still download them.

## evaluation_gates_and_eval_sets/evaluation_gates_and_eval_sets.md
**Clips**

- **timeouts-take-the-rerun-lane** (A)
  - Heading: 10. Common Pitfalls
  - Idea: Sending timeouts through the model-failure lane lets teams rerun real blocks too, while a separate invalid-run lane sends only instrument failures back.
  - Rests on: "Fix: a separate `INVALID` outcome for infra errors above 2%, and a rule that a `BLOCK` cannot be rerun without a code or config change."
  - Steps: 1. Scored pairs and timed-out pairs enter the old gate. 2. Timeouts fall into the failure pile, and the blocked candidate loops back. 3. A real regression takes the same loop and slips through on its third try. 4. In the fixed gate, timeouts enter a separate tray and send the run back when the tray crosses the limit. 5. A valid run with a real regression stops at `BLOCK`.
  - Numbers: The incident had 11% timeouts. The real regression passed on its third run. The fixed gate invalidates runs above 2% infrastructure errors.
  - Nearest: `stop-at-the-first-green-crosses-by-luck`. Here whole runs enter a return lane based on what failed, so a model block cannot take the same route as a timeout.

- **exact-search-follows-the-wrong-neighbors** (A)
  - Heading: 6.7 RAG gates
  - Idea: A new encoder moves irrelevant documents toward the query, so approximate search gets better at copying exact search while both miss relevant documents.
  - Rests on: "An embedding-model change can raise ANN recall to 0.99 while context recall falls 6 points, because the index finds the true nearest neighbors of vectors that are now near the wrong documents."
  - Steps: 1. Give relevant documents a visible mark and place their dots near the query. 2. Exact and approximate search collect partly overlapping groups. 3. Re-embed the query and documents so unmarked dots move close and marked dots drift away. 4. Both searches now collect nearly the same group of unmarked dots. 5. The two result trays match while the marked documents stay outside.
  - Numbers: Section 6.7 gives ANN recall of 0.99 and a 6-point drop in context recall. The index gate uses recall@10 against exact search.
  - Nearest: `new-query-encoder-old-passage-map`. Here exact and approximate search use the same updated map and agree on the wrong documents.

- **repair-loop-hides-the-broken-outputs** (A)
  - Heading: 6.11 Safety, latency and contract gates
  - Idea: Broken outputs take a repair loop and reach the contract gate as valid, so the gate misses both the raw failures and their extra wait.
  - Rests on: "A repair loop that fixes 3% of outputs hides a 3% failure rate that doubles latency for those requests."
  - Steps: 1. Valid and malformed outputs leave the model. 2. Valid outputs go straight to the gate. 3. Malformed outputs loop through repair and arrive later. 4. The gate receives only valid outputs. 5. Move the check before the fork so it catches malformed outputs before they enter repair.
  - Numbers: Section 6.11 gives 3% repaired, 100% validity as the contract target, and twice the latency for repaired requests.
  - Nearest: `validation-error-goes-back-and-the-model-fixes-it`. Here the same repair loop feeds two check positions, and only the upstream check sees what the model first sent.

**Page faults**

- "The 6% slice could move the aggregate by at most about 0.5 points" confuses the observed effect with the maximum. The observed 9-point drop contributes `0.06 × 9 = 0.54` points. A 100-point swing in that slice would move the aggregate by 6 points.
- "At 4% it would pass less than half the time" conflicts with the statistics page's estimate of 57% at 4% discordance for the same case.
- "Smoke runs use 80 items, so they cost 80/2,400 of a full run." That ratio holds with the same arms and criteria. The stated $1.08 full-run calculation covers one arm. The paired gate scores two arms, which costs $2.16 at the stated uncached price with one judgment per criterion per arm.
- "Never delete them." Section 6.4 also says "Record the trace id in the item so an erasure request can find and remove it, then publish a new version." Incident inputs drawn from production traces can fall under both rules.

## evaluation_gates_and_eval_sets/statistics_of_release_gates.md
**Clips**

- **last-passing-rank-pulls-earlier-slices-in** (A)
  - Heading: 6.4 Many slices
  - Idea: Holm walks from the lowest p-value and stops at the first miss, while Benjamini-Hochberg finds the last passing rank and pulls every earlier slice into review.
  - Rests on: "find the largest i with `p_(i) <= i * alpha / k` and flag all slices up to it." 
  - Steps: 1. Sort eight slice cards from lowest to highest p-value. 2. Copy the row into two lanes. 3. In the Holm lane, walk from the low end, send the first two cards to block, and stop at the third. 4. In the review lane, walk from the high end until the fourth card clears its cutoff. 5. Sweep the first four cards into review, including the third card, which missed its own cutoff.
  - Numbers: Use the eight rows and 5% level from section 6.4. For the clip, change `fr / account` from `0.011` to `0.0195`. After sorting, the third p-value is `0.019`, above its BH cutoff of `0.01875`. The fourth is `0.0195`, below its cutoff of `0.025`, so both go to review.
  - Nearest: `ten-slices-ten-chances-to-block`. Here the ranked cards move through two different stop rules, and one passing card pulls an earlier miss into review.

**Page faults**

- "At 2,400 items the three agree to three decimals" conflicts with the table's lower bounds of `0.857` and `0.856`. The Wald interval for 2,088 of 2,400 rounds to `[0.857, 0.883]`. The table gives its upper end as `0.884`.
- The section 6.2 sample-size table rounds down four entries that `paired_n` rounds up. In table order, the required counts are 252 instead of 251, 825 instead of 824, 6,280 instead of 6,279, and 4,947 instead of 4,946.
- "A gate with 10 slices, each tested for harm at one-sided 5%, blocks a truly neutral change with probability `1 - 0.95^10 = 40%`." The product assumes independent test outcomes. The case study tests language and document type on the same items, so 40% is an independence benchmark for that case.
- "Holm blocks on two slices; BH sends four to a human, accepting that about one in twenty flags is noise." The table gives two blocks and four flags. The 5% target bounds the expected false share under the method's assumptions. It gives no false-flag count for those four slices.

## gpu_cluster_scheduling_and_quotas/gpu_cluster_scheduling_and_quotas.md
**Clips**

- **short-job-fits-before-the-reservation** (A)
  - Heading: 6.9 Slurm and Slinky
  - Idea: Slurm fills idle GPU time with a job that can finish before a large reservation starts.
  - Rests on: "Backfill starts small jobs in gaps that a large reservation has not yet claimed, which keeps utilization high while a 512-GPU job waits for its start time."
  - Steps: 1. Put the large job at its reserved start on the timeline. 2. Slide two smaller jobs toward the idle GPUs. 3. The longer job crosses the reservation line and goes back to the queue. 4. The shorter job fits and runs. 5. It releases its GPUs before the large job moves in.
  - Numbers: The page gives 512 GPUs for the reservation. Use an illustrative 20-minute gap and jobs of 10 and 30 minutes.
  - Nearest: `short-job-passes-the-long-one` shows a queue overtake. Here the shorter job must finish before a fixed start time.

- **each-slice-loads-its-own-weights** (A)
  - Heading: 6.10 GPU sharing as capacity: model size and KV headroom per slice
  - Idea: Each MIG replica loads its own weights, so three small replicas can leave less room for chats than one large replica.
  - Rests on: "Three of those per GPU serve 9; one `3g.40gb` pair serves 84; a whole GPU serves 120."
  - Steps: 1. Split one card into three slices. 2. Move a full weight copy into each slice. 3. Feed equal-size chat blocks into the space left until the next chat has to wait. 4. Replay on a whole card and load one weight copy. 5. Send the waiting chats into the space freed by the two missing copies.
  - Numbers: The table gives 16 GB of weights per copy and 3 chats per `2g.20gb` slice, or 9 across three slices. It gives 120 chats on a whole card. At 4,096 tokens and 128 KiB per token, a chat takes 0.5 GiB. The tabulated counts use the listed KV budgets as GiB.
  - Nearest: `np-flag-slices-the-shared-context` cuts a fixed KV pool into partitions. Here each slice must pay for a separate copy of the weights before any chat fits.

- **claim-cuts-a-slice-while-neighbors-run** (A)
  - Heading: 6.11 MIG strategy and Kueue quota per MIG resource name
  - Idea: A partitionable DRA device can make a slice for a waiting claim while other GPUs on the node keep serving.
  - Rests on: "DRA partitionable devices (Beta in Kubernetes 1.37) move partitioning to allocation time, so a slice is created for a claim without a node-wide relabel, when the driver supports it."
  - Steps: 1. Send a claim for a larger slice to a node with a fixed small-slice layout. 2. Hold the claim while serving pods drain and the layout changes. 3. Replay with a partitionable device and a free GPU on the same node. 4. The claim reaches the driver, which cuts a slice from the free GPU. 5. The waiting pod takes it while the other pods keep serving.
  - Numbers: Use `1g.10gb` and `3g.40gb` from the page's MIG layouts. The replay assumes one free GPU.
  - Nearest: `one-card-starts-counting-as-seven` follows how a fixed layout changes quota and billing. Here a claim creates a slice while neighboring work continues.

**Page faults**

- "Only then does kube-scheduler see the pods, so it never places a partial gang." Kueue reserves quota for the group. As §3 explains, the workload can still fail to fit after admission. Pods that fit can start while the others wait.
- The 09:30 borrowing table puts fine-tuning at 256 in use before admission. That row makes usage `880 + 256 + 128 = 1,264` on a 1,024-GPU fleet. Fine-tuning still uses 16 until 09:31. The other 240 are requested.
- "Nominal capacity is returned to its owner on demand by preemption." §6.2 says `Never` makes the owner wait and `LowerPriority` can leave a higher-priority borrower in place.
- "A company ran 192 H100 nodes (1,536 GPUs) for seven teams." The list names six teams: pretraining, two fine-tuning teams, evaluation, notebooks, and serving.
- The chargeback row gives borrowed usage as "`kueue_cluster_queue_resource_usage` minus nominal". With 16 in use and 256 nominal, that gives −240. The borrowing table correctly shows zero borrowed.

## gpu_observability_and_fleet_health/gpu_observability_and_fleet_health.md
**Clips**

- **polling-warps-keep-the-busy-meter-high** (A)
  - Heading: 6.1 What `nvidia-smi` utilization measures
  - Idea: NCCL warps keep SMs busy polling for a late peer while the tensor pipes sit idle.
  - Rests on: "The second row is the reason `SM_UTIL_RATIO` alone is also not enough: NCCL kernels occupy SMs while they wait on the network."
  - Steps: 1. Send data from several ranks toward a shared exchange. 2. Hold one rank's data on its link. 3. Loop the waiting warps through repeated checks while the tensor pipes get almost no work. 4. Show the healthy lane feeding its tensor pipes even with slightly fewer SMs active. 5. Deliver the late data and let the waiting rank resume math.
  - Numbers: The table gives 95% SM and 2% tensor activity for the wait, against 92% SM and 55% tensor activity for healthy training.
  - Nearest: `four-blocks-light-four-of-132` shows a coarse meter hiding idle SMs. Here the SMs really are busy, and the motion shows what they spend their cycles on.

**Page faults**

- "An H100 SXM boosts to 1,980 MHz SM clock; a node held at 1,410 MHz by `hw_power_brake` runs every kernel about 29% slower." The clock falls 28.8%. For a fully clock-bound kernel, elapsed time rises 40.4%. The clock ratio alone gives no slowdown for every kernel.
- The HFU table says "MFU plus recomputed FLOPs". MFU is a ratio. Add recomputed FLOPs to the work numerator before dividing by peak capacity.
- The MIG drift section says "Detect both:" but the actual-count query misses a GPU with zero `1g.10gb` series. The profile filter removes it before `count by (hostname, gpu)` can produce a row, so `!= 7` has nothing to compare.

## inference_autoscaling_and_capacity_planning/inference_autoscaling_and_capacity_planning.md
**Clips**

- **remove-one-replica-release-one-node** (A)
  - Heading: 6.10 Reservations, quotas and bin-packing
  - Idea: A scale-down can release a whole node by removing the last replica on the emptiest node.
  - Rests on: "Packing rules: one replica shape per node pool; headroom counted in free whole-replica slots, not free GPUs (§5); and scale-down that removes the replica on the emptiest node, so whole nodes empty out and can be released instead of half-full nodes that consolidation later evicts pods to fix."
  - Steps: 1. Place four replicas on one node and one on another. 2. Remove a replica from the fuller node and leave both nodes running. 3. Reset and remove the replica on the emptier node. 4. Release that node while the same four replicas keep serving.
  - Numbers: §14 gives 8 GPUs per node and 2 per replica, so four fit. The 4+1 placement is illustrative.
  - Nearest: `consolidation-removes-the-training-node` clears a node through consolidation. Here the scale-down choice clears it without moving a surviving replica.

**Page faults**

- The §6.1 planner prints `'zone_safe': 17, 'nodes': 5` and `'zone_safe': 15, 'nodes': 4`. Five nodes across three zones leave one zone with at most four replica slots. To place 17, another zone must hold at least seven. Losing it leaves at most ten, below the required eleven. With four nodes, a zone must hold at least seven of fifteen, leaving at most eight against the required ten. Both examples need six nodes at four slots per node.
- "The 180 s scale-up period stops the HPA adding a second pod before the first has loaded." The page gives new-node cold starts of 6 to 10 minutes. Another scale-up can happen after three minutes while the first pod is still loading.
- "In-flight requests (running plus waiting) are both: by Little's law they equal arrival rate x time in system, and past saturation they keep rising as the queue grows." §6.4 caps that exact count when `--max-num-queued-reqs` is set. Little's law also uses mean time in system. The §6.1 example uses p50 TTFT as part of that mean.

## inference_engine_operations_and_benchmarking/inference_engine_operations_and_benchmarking.md
**Clips**

- **client-parser-adds-a-stall** (A)
  - Heading: 10. Common Pitfalls
  - Idea: Chunks reach the gateway on time but queue at the load generator, which records the parser delay as a streaming stall.
  - Rests on: "It parsed SSE chunks at 100% CPU, timestamps lagged, and measured ITL p99 was 380 ms against 90 ms seen from the gateway logs."
  - Steps: 1. Send SSE chunks through the gateway toward the test client. 2. Stamp them as they pass the gateway. 3. Feed several streams into one busy client parser. 4. Let chunks pile up before the parser and leave in bursts. 5. Lay the gateway and client timestamps side by side so the extra gaps line up with the parser queue.
  - Numbers: The incident gives 40 requests/s, a 2-vCPU pod, and p99 ITL of 380 ms at the client versus 90 ms at the gateway.
  - Nearest: `closed-loop-client-hides-the-stall` loses samples when the sender waits. Here replies keep arriving and the receiving client adds the delay it reports.

- **three-tokens-leave-in-one-chunk** (A)
  - Heading: 6.1 Latency metrics, exactly as the tools compute them
  - Idea: A server can generate tokens evenly and send them in groups, so the client times the gaps between groups.
  - Rests on: "A client that times chunks reports ITL per chunk, which is larger and less frequent than per token."
  - Steps: 1. Drop tokens into a send buffer at even intervals. 2. Hold the first two until the third arrives. 3. Send the three together in one SSE chunk. 4. Repeat for the next group. 5. Show one client gap spanning three engine gaps.
  - Numbers: Use the 40 ms normal gap from §5. With an illustrative three tokens per chunk, the client sees a 120 ms gap.
  - Nearest: `one-stall-vanishes-in-the-average` hides a real pause by averaging. Here the wire groups evenly timed tokens before the client can measure their gaps.

**Page faults**

- "ITL keeps each gap, so its p99 shows the stall." With 99 gaps of 40 ms and one of 220 ms, nearest-rank p99 is 40 ms and linear interpolation gives 41.8 ms. The maximum is 220 ms.
- "A 20% error in goodput is a 20% error in GPU spend, or a 20% shortfall in capacity at peak." Replica count divides by estimated goodput. A 20% overestimate gives `1 / 1.2 = 83.3%` of the required capacity before rounding. A 20% underestimate gives `1 / 0.8 = 125%` of the required spend.
- "`--request-rate` defaults to `inf`, so all 1,000 requests arrive at once and every latency printed is queueing (the default itself is covered in [vLLM Deep Dive](../../llm/vllm_deep_dive/vllm_deep_dive.md))." The page's own timeline includes prefill in TTFT and decode in end-to-end latency.
- "The same step in the engine-neutral tools:" The vLLM command gates on `tpot:50`. The AIPerf command gates on `inter_token_latency:50`. One uses the mean gap per request and the other uses inter-token gaps.
- "TGI's knee was near 6 req/s (6 x 9 = 54, which is why the fleet had 9 replicas)." Six is offered load. At that step the table gives 5.6 good requests/s per replica, or 50.4 across nine. Even the best listed TGI goodput, 5.9, gives 53.1.
- "The TGI fleet exported no prefix-cache metric, so the team computed the share offline: hash the first 1,100 tokens of each prompt (system prompt plus tool schemas) and count repeats." Counting repeats gives a count of prompts with a matching prefix. The §6.2 definition divides reusable token count by total prompt token count.
- The version anchor gives Ollama v0.40.18 as `2026-11-24`. The §6.9 table gives the same release as `2026-10-16`.

## lora_adapter_serving_and_lifecycle/lora_adapter_serving_and_lifecycle.md
**Clips**

- **last-slot-stays-open-to-the-tail** (A)
  - Heading: 6.4 SGLang configuration
  - Idea: A cap on pinned adapters leaves one GPU slot where other adapters can take turns.
  - Rests on: "Pinned adapters keep a GPU slot until unloaded, capped at `max-loras-per-batch - 1` so one slot stays free."
  - Steps: 1. Slide seven pinned adapters into eight GPU slots. 2. Send an eighth pin toward the open slot and turn it back. 3. Load a tail adapter into that slot and run its requests. 4. Swap it out for the next tail adapter while the seven pins stay put.
  - Numbers: The SGLang default is eight adapters per batch. The pin cap leaves seven pinned slots and one slot for turnover.
  - Nearest: `one-slot-makes-adapters-take-turns` shows all adapters taking turns. Here only the tail takes turns while seven adapters stay resident.
- **kv-pages-make-room-for-adapter-weights** (A)
  - Heading: 7. Real-World Examples
  - Idea: S-LoRA can reuse the same GPU pages for adapter weights and chat KV blocks.
  - Rests on: "S-LoRA kept all adapters in host memory, paged adapter weights and KV cache in one unified pool, and reported up to 4x throughput over HuggingFace PEFT and vLLM of the time."
  - Steps: 1. Fill part of the GPU pool with chat KV blocks. 2. Finish a chat and clear its blocks. 3. Slide adapter weights from host memory into those same pages. 4. Evict the weights from the GPU and let another chat grow into the freed pages.
  - Numbers: One unified pool from the S-LoRA example. The page gives no page count for this flow.
  - Nearest: `one-big-rank-grows-every-slot` shows a fixed reservation taking space from KV. Here the same pages change hands as work arrives and finishes.

**Page faults**

- "| KV cache                ~46.6 GB     |" The rank-64 side has `72 - 16.1 - 4.0 - 5.37 = 46.53 GB`, which rounds to 46.5 GB.
- "Rank, target modules, format, unsupported PEFT features and base digest are checked when the adapter enters the registry." The check in 6.8 sorts the target-module list and copies the supplied base digest. It validates neither field.
- "Shrink the old pool as adapters leave; delete it when only `exempt` adapters remain, and give those tenants a dated end of support." The preceding step defines `exempt` as "tenant asked to stay". Deleting the pool when only those tenants remain can cut off service before their end date.

## ml_pipelines_and_orchestration/ml_pipelines_and_orchestration.md
**Clips**

- **shard-status-leaves-the-workflow-object** (A)
  - Heading: 6.3 Dynamic fan-out
  - Idea: Moving shard status to a database lets Argo keep the same fan-out without putting all its status in one Kubernetes object.
  - Rests on: "Tens of thousands of nodes overflow it; Argo can offload node status to a database, but the better fix is fewer, larger shards, or moving the fan-out inside one step to Ray."
  - Steps: 1. Split a job into shards and send them to workers. 2. Feed their status records into one Workflow object. 3. Show the API reject a save when the object crosses the size limit. 4. Replay the same fan-out with status records flowing to a database. 5. Send the Workflow object through with a reference to those records.
  - Numbers: The page gives a 1.5 MiB default etcd request limit and says tens of thousands of nodes can exceed it. The limit is in bytes.
  - Nearest: `pod-per-case-is-mostly-model-loading` cuts the task count to avoid repeated model loads. Here the task count stays fixed and the status records move.

**Page faults**

- "| 10 to 40 min | Under 10% | Up to 40 min | Moderate |" At 10 minutes of work and 90 seconds of overhead, the overhead share is `90 / (600 + 90) = 13.0%`.
- "Only the preemption edge loops back." The retry table in 6.2 also retries provider `429` and `5xx` responses and retries a first-collective NCCL timeout once.
- "# another attempt committed first" The code catches every `ClientError` from the marker write. A permission error can leave the shard uncommitted while the task reports success.
- "Plan shards over changed documents only (diff against the previous snapshot's per-document content hashes)." The same section says a model change "forces the full rebuild that a model change requires." A document-only diff leaves unchanged rows out of that rebuild.

## ml_platform_architecture_and_build_vs_buy/ml_platform_architecture_and_build_vs_buy.md
none

**Page faults**

- "Build loses to assemble by $1.1M: its 5 points of extra utilization are worth $0.39M of GPU time, and it costs $1.5M more in people." Six extra engineers at $300,000 cost $1.8M. The $1.5M is the fixed-cost gap after assemble's $300,000 in licenses and add-ons.

## ml_supply_chain_security/ml_supply_chain_security.md
**Clips**

- **only-tensors-leave-the-converter** (A)
  - Heading: 6.2 Converting a pickle checkpoint
  - Idea: An isolated converter keeps the source checkpoint out of serving and passes a new tensor file onward.
  - Rests on: "Run it in a pod with a deny-all egress NetworkPolicy, no service account token, a read-only input volume and no cloud credentials."
  - Steps: 1. Put the checkpoint on the converter's read-only input shelf. 2. Show the converter's outbound path stop at the pod wall. 3. Move the extracted tensors into a fresh safetensors file. 4. Send that file to serving and leave the source checkpoint behind.
  - Numbers: One conversion per source checkpoint, as specified in 6.2.
  - Nearest: `broken-pickle-runs-before-the-scan-fails` shows why a scan can miss a dangerous file. Here the original file stops at the converter and serving receives a different file.

**Page faults**

- "The LFS digest check catches a mirror that serves different bytes than the hub's index, and the header check rejects a malformed safetensors file." The header check only caps the header length and parses JSON. It can accept a valid JSON header that points past the end of the tensor file.
- "Second, the serving engine image and every MCP server image must be signed by the platform's release workflow." The shown policy matches only `registry.internal/serving/*` and `registry.internal/mcp/*`. Images outside those patterns skip that check.
- "Nothing extra beyond node cache plus small-file check, at much higher cost" A full pod re-hash can catch a weight file changed after cache fill. The small-file check skips the weights.

## mlops_foundations_and_the_ai_lifecycle/mlops_foundations_and_the_ai_lifecycle.md
**Clips**

- **recorded-refund-calls-stop-the-tool-release** (A)
  - Heading: Support assistant quality drop with zero deploys
  - Idea: Recorded calls from the live agent reach the tool owner's CI and stop a release that would reject them.
  - Rests on: "Payments' CI runs contract tests built from the support agent's recorded `create_refund` calls; a required-field addition now fails their build."
  - Steps: 1. A refund request travels from the agent to the live tool. 2. A copy of the request goes from the trace store to payments CI. 3. The candidate tool enters CI with an extra required slot. 4. The saved request reaches the candidate with that slot empty and bounces back. 5. The failed test shuts the release gate while live calls keep reaching the old tool.
  - Numbers: `2.3.0` accepted the old calls. `2.4.0` added one required field, `reason_code`. Both come from the case study.
  - Nearest: `replay-stays-green-after-the-server-changed`. This clip sends saved requests through the candidate handler and uses its live rejection to block the release.

**Page faults**

- `if prev["canary_pass"] - cur["canary_pass"] > 0.06:       # 3 of 50 cases` Three cases out of 50 equal exactly 6 points. The strict `>` requires four in exact arithmetic. Floating-point rounding makes exactly three cases behave inconsistently.

## model_registry_and_packaging/model_registry_and_packaging.md
**Clips**

- **staging-borrows-the-missing-weights-file** (A)
  - Heading: 10. Common Pitfalls
  - Idea: A leftover weights file lets an incomplete ONNX package pass staging and fail on a clean production node.
  - Rests on: "Staging passed because the build agent still had `model.onnx.data` in the working directory."
  - Steps: 1. The export splits into a graph and a weights file. 2. Only the graph goes to the registry. 3. The staging loader follows the graph's relative path to the weights left in its workspace. 4. The production loader follows the same path and finds an empty slot. 5. Both files go into the package, and a clean loader joins them.
  - Numbers: The protobuf limit is 2 GB in §6.6. The pitfall's export uses two files, `model.onnx` and `model.onnx.data`.
  - Nearest: `server-starts-with-the-wrong-tokenizer`. This clip shows a leftover file masking an incomplete package in staging, followed by a startup failure on a clean node.

- **upstream-fix-misses-the-packed-template** (A)
  - Heading: 10. Common Pitfalls
  - Idea: An upstream fix leaves the template inside an existing GGUF untouched, so it keeps dropping the system prompt on later turns.
  - Rests on: "The upstream repo fixed a chat-template bug that dropped the system prompt on multi-turn requests."
  - Steps: 1. The converter packs the old template beside the weights. 2. The fix goes into the upstream repo while the packed file stays on the server. 3. A follow-up request passes through the packed template, and its system prompt falls out before the model. 4. The converter packs the fixed template into a replacement file. 5. The next follow-up carries its system prompt through to the model.
  - Numbers: The incident's GGUF was converted in week one. Two turns illustrate the multi-turn bug.
  - Nearest: `signed-weights-new-chat-template`. This clip follows a template sealed inside a converted file and shows what the replacement restores to the request.

**Page faults**

- "The cell marked `*` is the bad promotion: v42 lost a slice on day 10, and rollback is one alias move back to v41, which works only because v41 kept its bytes and its `@previous` label." The `day 10+` row puts `rejected` under v43, though the failed promotion marked `*` is v42.
- "Make these required fields and block alias moves when they are missing." The list includes the model signature. The §6.2 gate checks tags and `gate_result` but never reads the signature before moving the alias.

## model_serving_platforms/kserve_deep_dive.md
**Clips**

- **missing-kv-link-makes-decode-prefill-again** (A)
  - Heading: 7. Real-World Examples
  - Idea: A missing KV connector leaves the first prefill's blocks behind, so decode repeats the work for the same request.
  - Rests on: "Disaggregated deployments built from earlier default templates should be checked for KV transfer, since without it the decode pod recomputes the prefill."
  - Steps: 1. A prompt goes to the prefill pod. 2. Prefill builds KV blocks. 3. The request reaches decode, but the blocks stay at prefill. 4. Decode reads the prompt again and builds its own blocks before sending a token. 5. With the connector in place, the first set of blocks crosses to decode, which uses it to start the answer.
  - Numbers: KServe v0.21.0 changelog entry #6027 names the connector fix. The same request gets two prefills before the fix and one after.
  - Nearest: `short-prompts-skip-the-kv-handoff`. This clip shows a request already prefilled on one pod paying for prefill again because its blocks never cross.

**Page faults**

- "The HPA reads `wva_desired_replicas` through `external.metrics.k8s.io`; with no adapter, the HPA condition went to `Unknown` and the deployment stayed at 2 replicas through a traffic peak." The suggested alert selects `status="false"`, which cannot match the reported `Unknown` status.
- "The fix uses direct KEDA, which queries Prometheus itself, adds a hold value for metric outages, and waits for model load before evaluating triggers:" The YAML sets a 300 s initial cooldown and a 15 s polling interval. The trigger reads queue depth alone and has no model-readiness check.

## model_serving_platforms/model_serving_platforms.md
none

**Page faults**

- "Two platforms with the same engine can give very different latency, cost and upgrade speed, because they differ in the five adapters that are not the engine." The preceding sentence lists six adapters. The engine sits below all six in the diagram.
- `cold load: never` in the dedicated-pod column conflicts with §6.1, where the dedicated predictor's init container downloads weights before the server starts.

## model_storage_loading_and_cold_start/model_storage_loading_and_cold_start.md
**Clips**

- **four-shards-cannot-fill-eight-ranks** (A)
  - Heading: 6.5 Per-rank reads under tensor parallelism
  - Idea: A checkpoint packed for four ranks has the wrong pieces for an eight-rank loader.
  - Rests on: "The cost is one checkpoint per parallelism layout: a TP=4 shard set cannot serve a TP=8 deployment."
  - Steps: 1. The exporter cuts a weight matrix into four pieces and writes one per rank. 2. Four GPUs each pull their own file. 3. An eight-GPU deployment asks the loader for eight narrower pieces. 4. The old files reach the loader and fail its shape check. 5. The exporter cuts the source matrix into eight pieces, which travel to the eight GPUs.
  - Numbers: The pitfall moves from TP=4 to TP=8. For the example matrix, each rank's share goes from one quarter to one eighth.
  - Nearest: `header-points-each-gpu-at-its-bytes`. This clip shows how cutting the files before deployment fixes the layout and forces a new export when the rank count changes.

- **cloned-weights-let-the-daemon-exit** (A)
  - Heading: 6.11 `vllm preload` and `ipc_cache`
  - Idea: Sharing GPU weights keeps their owner alive, while cloning them lets the engine keep running after the daemon frees its copy.
  - Rests on: "In the default `zero_copy` mode the engine shares the daemon's allocations, so the daemon must outlive the engine; `copy` mode clones the tensors and lets the daemon free its memory."
  - Steps: 1. The daemon loads weights into GPU memory. 2. A handle travels over the socket to the engine, which reads the daemon's allocation. 3. The daemon waits for the engine to stop before freeing that allocation. 4. In copy mode, the weights move to a second GPU allocation owned by the engine. 5. The daemon frees its copy and exits while the engine keeps serving.
  - Numbers: The TP=4 command uses one daemon per GPU. Each GPU holds one weight allocation while sharing and two briefly during a clone.
  - Nearest: `engine-restarts-and-maps-weights-already-on-the-gpu`. This clip follows who owns the GPU memory and shows the copy that lets the daemon exit first.

**Page faults**

- "Peer-to-peer distribution or a pre-seeded cache turns that into roughly one origin read." The pre-seeded node cache in §4.3 fetches once per node. For 64 nodes, that is `64 × 140 GB = 8.96 TB` from origin, moved ahead of scale-out.
- "The two largest stages before the fix, node boot and compile, are not weight problems." The chart gives node boot 240 s, weight fetch 95 s, image pull 90 s, and compile 75 s. Weight fetch is second.
- "A streaming loader alone would have cut the 95 s weight fetch to about 25 s and the total only from 540 s to about 470 s." The 470 s sum keeps the 30 s GPU load in series. Using the page's overlap formula with its stated stage times gives `240 + 90 + max(25, 30) + 75 + 10 = 445 s`.
- "The path in the example ends in a digest-named prefix, so a re-upload cannot change what the pod loads." The example passes an S3 path with no digest check or write protection. §6.7 describes the URI as the cache identity and explains that the bytes at a mutable URI can change.

## production_quality_monitoring_and_drift/production_quality_monitoring_and_drift.md
**Clips**

- **late-labels-test-the-proxy** (A)
  - Heading: 6.10 Label delay and proxy metrics
  - Idea: A backtest joins early escalation counts to later outcomes from the same sessions and shows when a UI change breaks the link.
  - Rests on: "The release concern is that a UI or workflow change can cut a proxy's link to the label with no model change (§10), so the backtest reruns after every such change, not only on a schedule."
  - Steps: 1. Split each session into an escalation lane and an outcome lane. 2. Send escalation marks straight to the monitor and hold outcome cards farther down the timeline. 3. Release the old outcome cards and pair them with their original sessions. 4. Hide the human-support button and watch fewer marks reach the monitor. 5. Release the new outcome cards and pair them with their sessions. 6. Show more bad outcomes beside fewer escalation marks, then disconnect the escalation alert.
  - Numbers: Escalations fall 40% in §10. The label-delay example in §6.10 uses 30 to 90 days.
  - Nearest: `empty-shelf-hides-demand`. This clip joins delayed outcomes back to the same sessions to test whether the early signal still works.

**Page faults**

- "Starting the judge span as a child of the stored span context, and setting the id as well, covers both cases:" The code reads `sample["span_id"]` before it uses `response_id`. A missing span ID stops it from recording the event.
- "`insufficient_samples` means the sampler or judge stopped (the §6.5 Langfuse case)." The code also returns it during normal low volume. The case study's 700 daily judgments per slice give 175 per 6 hours at an even rate, below the 400 minimum.
- "Length, refusal, schema, citation and guardrail checks cost nothing per request." §6.6 offers a decision-model `predicate` for refusal checks, and §6.3 gives that API a per-token price.
- "At the §6.3 rates that is $7,000 a day for 1M responses, and the extra samples add no resolution to the head slice." The cost is correct. More independent judgments reduce the slice's sampling error, even after it meets the target.

## progressive_delivery_for_model_servers/progressive_delivery_for_model_servers.md
**Clips**

- **canary-weight-outgrows-its-replica** (A)
  - Heading: 6.5 Argo Rollouts and Flagger gates on TTFT and online-eval scores
  - Idea: Raising the canary weight while its replica count stays fixed creates a queue that makes the same model look slower.
  - Rests on: "If the canary is pinned at 1 replica while the weight climbs to 25%, that one replica carries twice its share, and TTFT rises because of load, not because of the model."
  - Steps: 1. Send requests through a fork to stable and canary. 2. Let the single canary replica clear its 5% share. 3. Open the fork to 25% and let requests pile up at that replica. 4. Watch first tokens reach the gate late. 5. Replay the change with a second canary replica ready. 6. Split the same 25% between the two replicas and watch the queue clear.
  - Numbers: §6.5 sizes from 8 replicas. At 5%, round 0.4 up to 1. At 25%, use 2. One replica carrying 25% has twice the load of either replica in the correctly sized canary.
  - Nearest: `cold-canary-fails-the-gate-on-cache-warmth`. This clip keeps the model and traffic share fixed while a second replica takes half the canary queue.

**Page faults**

- "Shifting a route weight cuts streams and drops cache hits unless the cutover drains and pins sessions." The case study changes the route and keeps the v15 pods up. Streams already on those pods finish there. §6.10 identifies pod termination as the step that cuts a stream.
- "A real generation returns within the latency target; `/health` answering is not enough." The §6.3 probe allows up to 5 seconds for its generation against the example's 1.2-second target.
- "For large fleets, a canary that grows to 100% gets the same safety with one extra replica." At 100%, the 8 new replicas plus one spare leave room for only 1 old replica. Full blue-green keeps all 8 old replicas warm for rollback.
- "Canary and ramp: about 380 GPU-hours." The listed steps cost `(24 × 1 + 24 × 1 + 12 × 2 + 12 × 4) × 4 = 480` GPU-hours. Skipping the first 5% run gives 384.

## prompt_lifecycle_and_versioning/prompt_lifecycle_and_versioning.md
none

**Page faults**

- "Rollback is a single pointer write; the alias column is the only thing that differs between the two halves." The alias column is identical. The `production` row changes version from `v15` to `v14` and hash from `7f3a91` to `c0de42`.
- "| Total for new conversations | about 61 s |" The same table adds one request interval after expiry. It gives no length for that interval, so 61 seconds does not follow from the alias write and TTL alone.
- "Fixed: hash the canonical unit, including the bytes of every referenced file." The code reads the template and response schema as text. It includes the eval set, judge, and tool set as references.
- "Add the new variable as optional with a default, ship every caller, make it required in the next version, then remove the old variable." The shown renderer never copies schema defaults into `safe`. If an old caller omits `locale` and the template reads it, `StrictUndefined` raises instead of using `en-US`.

## rag_and_vector_index_lifecycle/rag_and_vector_index_lifecycle.md
**Clips**

- **recall-test-starts-on-an-indexed-point** (A)
  - Heading: 6.6 Recall@k gate against exact kNN
  - Idea: Building test queries from indexed chunks puts the test at easy points on the graph and hides misses on real queries between clusters.
  - Rests on: "Corpus chunks sit exactly on indexed points and inflate recall."
  - Steps: 1. Copy a dot from the index into the query lane and drop it back on its original spot. 2. Send the query to both an exhaustive scan and a graph walk. 3. Slide both top-ten lists together and pair their matches. 4. Send a logged query into the gap between clusters. 5. Let the exhaustive scan fill its list from both clusters while the graph walk misses some neighbors. 6. Slide the lists together again and leave the missed neighbors unpaired.
  - Numbers: §10 reports recall@10 of 0.99 for corpus chunks used as queries and 0.93 for logged production queries.
  - Nearest: `exact-search-follows-the-wrong-neighbors`. This clip keeps the encoder and index fixed and moves the test queries to show where the graph walk misses exact neighbors.

**Page faults**

- "Read the matrix left to right: every row to the left of the embedding column pays for the full re-embed." §4.1 limits parser changes to "Re-parse, re-chunk, re-embed affected doc types".
- "That is the only way a rollback to it does not resurrect erased documents." §6.4 shows a second way. Restore the snapshot and replay deletes before the alias moves.
- "The assertion is the gate: the alias does not move until the target has applied every delete up to the log head." The assertion checks the erasure offset only. It never checks the content-delete offset, and a new erasure can arrive after the check and before the flip.
- "Judging only the disagreement set saves money: if two indexes agree on 70% of top-10 results, judging the 30% that differ gives the same verdict as judging everything, at 30% of the cost." If every query pair shares 7 of 10 hits, every pair still disagrees. A judge that scores result lists must review every pair.
- "`# missed SLA by more than an hour`" The probe waits one hour in total. That is 45 minutes past the page's 15-minute target.
- "Store all four in the index manifest and refuse writes that do not match." `guarded_upsert` checks the model ID, revision, and dimension count. It accepts a vector with mismatched normalization.

## training_infrastructure_operations/training_infrastructure_operations.md
**Clips**

- **cheaper-checkpoints-shrink-both-losses** (A)
  - Heading: Wasted fraction vs checkpoint interval, MTTF 1.8 h
  - Idea: Moving checkpoints closer saves more work after a fault, and shorter writes let the job do this with less time spent waiting.
  - Rests on: "Cheap checkpoints move the optimum left and down at the same time."
  - Steps: 1 Step tiles move along a timeline. 2 A checkpoint stops the tiles while it writes. 3 A fault sweeps the tiles since the last checkpoint into a loss bin. 4 Checkpoints slide closer and shrink the lost tail, but more write pauses fill the timeline. 5 The write pauses shrink from 60 seconds to 5 seconds. 6 The checkpoints slide closer again, and the two losses take up less time together.
  - Numbers: §6.6 uses a 108-minute MTTF. The best interval goes from 14.7 to 4.2 minutes and waste goes from 13.6% to 3.9%.
  - Nearest: `checkpoint-gap-is-the-bill`. This clip shows write pauses and lost work moving in opposite directions as checkpoint spacing changes.

- **suspended-mpi-job-hits-a-sealed-jobset** (A)
  - Heading: 6.2.1 Upgrading Kubeflow Trainer to v2.4.0
  - Idea: A suspended MPI job gets stuck when the upgraded controller tries to put new variables into its immutable JobSet.
  - Rests on: "Suspended MPI-plugin TrainJobs created before the upgrade fail to resume, because the immutable JobSet cannot take the new variables"
  - Steps: 1 An MPI TrainJob enters the suspended queue with its JobSet attached. 2 The v2.4.0 controller replaces the old controller while the job waits. 3 A resume request reaches the controller. 4 The controller sends `PRTE_MCA_*` variables toward the existing JobSet, which rejects the update. 5 A recreated job gets a fresh JobSet with the variables already inside and leaves the queue.
  - Numbers: Trainer v2.4.0 and Open MPI 5 come from the upgrade table.
  - Nearest: `old-checkpoint-unreadable-after-upgrade`. Here, a queued job stops when the controller tries to change its existing child spec during resume.

- **weight-buckets-bypass-the-shared-file** (A)
  - Heading: 6.9 RL weight sync from trainer to rollout engines
  - Idea: The trainer gathers one bucket at a time and broadcasts it into waiting engines, replacing a shared file write and a full file read per engine.
  - Rests on: "Each sync writes 140 GB once and reads it once per rollout node."
  - Steps: 1 Trainer shards join in one file on shared storage. 2 Each rollout node pulls the full file while generation waits. 3 On the next sync, trainer shards move into one bucket at a time. 4 Each bucket fans out to the waiting engines and lands in their weight buffers. 5 After the last bucket lands, the engines resume generation.
  - Numbers: §6.9 uses 70B BF16 weights, or 140 GB. Each node takes 70 seconds to read at 2 GB/s. The code uses 1 GiB buckets. §14 reports about 4 seconds for the broadcast.
  - Nearest: `download-then-load-waits-for-the-last-byte`. This clip shows one trainer gathering shards and fanning each bucket out to several engines in the same update.

- **one-rollout-carries-two-weight-versions** (A)
  - Heading: 6.9 RL weight sync from trainer to rollout engines
  - Idea: A rollout that crosses a weight update carries both token spans to the trainer, so a fresh ending cannot hide a stale start.
  - Rests on: "vLLM v0.32.0 releases its weight-transfer communicators without stopping inference, adds weight-transfer metrics, and tags outputs with token-level weight-version spans, so the trainer knows which policy produced which tokens of a rollout that straddled an update."
  - Steps: 1 Tokens from policy `k-1` slide into an open rollout. 2 Policy `k` arrives at the engine before the answer ends. 3 The remaining tokens join the same rollout in a second color. 4 Both spans travel together to the trainer, which is now at `k+1`. 5 A gate that checks every span sends the mixed rollout to the discard bin and lets a `k`-only rollout through.
  - Numbers: §6.9 gives vLLM v0.32.0 and an example limit of one version. In this example, `k-1` is two versions behind and `k` is one behind.
  - Nearest: `new-model-waits-for-the-window-edge`. This clip splits one in-flight answer at the update and shows how both spans affect the trainer's decision.

**Page faults**

- "The Kubeflow Trainer split is the useful idea even if you do not run it: a platform team owns the runtime (image, launcher, NCCL settings, volumes, failure policy), and a researcher's TrainJob supplies only the command, node count and resources." The example TrainJob also supplies `spec.trainer.image`.
- "An application XID (13, 31) means restart the job on the same nodes." §4.2 puts those same XIDs in the application bug row and says "Fail the job; do not auto-retry OOM". §6.5 retries once, then fails the job on a repeat within two hours.
- "With about 3 failures a day and a 24-hour vendor or burn-in turnaround, 3 to 4 validated spares keep the job from ever waiting on a node." Five faults on one day and one on the next still average three per day. With four spares and no return within the first 24 hours, the fifth fault waits.
