# devops: clips, stills and page faults

Section: `src/main/java/com/rutik/systemdesign/devops/`. A = the page is hard to understand without the clip, B = the clip helps.
"Rests on" is copied from the page. "Same idea" names a page or a listed clip that can serve both.

## artifact_and_registry_management/artifact_and_registry_management.md

### Clips

**tag-moves-digest-stays** (A)
- Place: "1. Deploying mutable `latest`/floating tags" in 10 (also Key insight and 14)
- Idea: one tag name points at new bytes after a re-push, so two pulls of the same name run different builds, and a digest does not move.
- Rests on: "the bytes can change underneath you"
- Steps: 1 CI pushes build 1 as app:latest. 2 node A pulls: build 1. 3 CI re-pushes latest: the tag moves to build 2. 4 node B pulls the same name: build 2. 5 "what runs in prod?" has two answers. 6 start again with a digest reference. 7 a re-push adds a new digest. 8 both nodes still get the same bytes.
- Numbers: none. Build names are `example`.
- Diagram: adds to the BROKEN flowchart in 14.
- Same idea: `containers_and_docker`, `gitops_argocd_flux`, `deployment_strategies`. One clip.

**highest-version-wins-from-any-index** (A)
- Place: "Dependency confusion" in 6
- Idea: a build that reads two package indexes takes the highest version, so a public copy of a private name runs on the build machine.
- Rests on: "The resolver sees both and picks the highest version that satisfies the constraint, `99.0.0`."
- Steps: 1 internal index holds acme-billing 1.4.2. 2 the build reads internal and public. 3 attacker publishes 99.0.0 in public. 4 the resolver compares both. 5 99.0.0 wins. 6 its install script runs on the build agent. 7 start again with one index that never takes internal names from public. 8 1.4.2 is installed.
- Numbers: 1.4.2 and 99.0.0 from the page.
- Diagram: none, new.
- Same idea: `devsecops_and_supply_chain_security`. One clip.

**sweep-keeps-shared-layers** (A)
- Place: Q "Why doesn't deleting a tag immediately free up registry storage?"
- Idea: deleting a tag removes only a pointer, and a later mark and sweep pass frees the layers that no tagged image uses.
- Rests on: "a first pass marks every blob still reachable from a tagged manifest, and a sweep pass deletes everything left unmarked"
- Steps: 1 two images share a base layer. 2 delete tag 1: storage is the same. 3 mark: walk tag 2, its layers are marked. 4 the shared layer is marked. 5 sweep: the own layer of image 1 goes. 6 the shared layer stays.
- Numbers: none needed.
- Diagram: none, new.
- Same idea: `case_studies/design_container_registry.md` (it can own it).

**cached-image-needs-no-password** (A)
- Place: "Cached images and `IfNotPresent`" in 6
- Idea: a Pod with no credentials starts a private image that another Pod left on the node, and the 1.35 check stops it.
- Rests on: "a Pod with `imagePullPolicy: IfNotPresent` can start a private image that another Pod already pulled to the node, with no credentials at all"
- Steps: 1 team A Pod has a secret. 2 the node pulls the private image and keeps it. 3 team B Pod has no secret, same node. 4 it starts from the cache. 5 start again with KubeletEnsureSecretPulledImages. 6 the kubelet asks which credentials pulled it. 7 team B has none: a pull is tried and refused.
- Numbers: 1.35 from the page.
- Diagram: none, new.
- Same idea: `kubernetes_security`, `case_studies/design_multi_tenant_platform.md`.

B clips
- **hundred-pulls-gone-in-five-minutes** (B): 400 jobs behind one NAT IP use 100 pulls in 5 minutes, a cache needs about 12 upstream pulls.
- **token-expires-only-new-nodes-fail** (B): 12 hour ECR token in a Secret, old nodes keep running from cache, new nodes get ImagePullBackOff.
- **keep-last-thirty-deletes-the-live-one** (B): push 31 expires an image that a slow region still runs.

### Stills

- "Air-gapped mirroring": left to right, connected registry, `oras cp --include-referrers --to-oci-layout` to disk, a gap crossed by media, `--from-oci-layout` into registry.internal, containerd `hosts.toml` mirror, nodes. Same digest at both ends.

### Page faults

- "Pin and promote by digest" copies with `crane copy "$DIGEST" registry.example.com/prod/app@...` and the diagram says "cluster admission enforces that only signed, scanned digests from that registry are allowed to run". "Air-gapped mirroring" says "Copy the referrers too, or admission policies that require a signature will reject every image." A plain `crane copy` does not copy the signature or the SBOM attestation, so the promoted image would be refused. Fix: `oras cp -r` or `cosign copy`. needs source (that crane copy leaves referrers).

## capacity_and_quota_management/capacity_and_quota_management.md

### Clips

**placeholder-gives-way-then-refills** (A)
- Place: "Placeholder pods" in 6.7
- Idea: low priority pause pods hold room, a real pod takes it at once, and the pushed out placeholder makes the autoscaler add a node.
- Rests on: "When a real pod arrives with no room, the scheduler preempts placeholders; the displaced placeholders go Pending, which makes the node autoscaler add capacity, which they then occupy."
- Steps: 1 two full nodes, one holds a placeholder (priority -10). 2 a real pod arrives, no free room. 3 the placeholder leaves at once. 4 the real pod takes its place. 5 the placeholder is Pending. 6 the autoscaler adds a node. 7 the placeholder moves onto it: spare room is back. 8 the wrong value -100: it stays Pending and no node comes.
- Numbers: -10, -100, grace 0 s from the page.
- Diagram: none, new.
- Same idea: `case_studies/design_autoscaling_platform.md`, `kubernetes_scheduling_and_autoscaling`. One clip.

**preempted-but-not-bound-yet** (A)
- Place: 5.5 "One preemption, on a clock"
- Idea: the waiting pod is only nominated to a node while the victims take their grace time, and it can still end up elsewhere.
- Rests on: "The gap between \"preempted\" and \"scheduled\" is the victims' `terminationGracePeriodSeconds`."
- Steps: 1 nodes full, checkout pod P (100000) Pending. 2 scheduler picks node N and 2 batch pods (1000). 3 P gets nominatedNodeName N, not bound. 4 victims run their 30 s shutdown. 5 a higher pod arrives and takes N first (one case). 6 go back: victims gone at 30 s, P binds to N.
- Numbers: 100000, 1000, 2, 30 s from 5.5.
- Diagram: adds to the 5.5 text timeline.
- Same idea: `kubernetes_scheduling_and_autoscaling`. One clip.

B clips
- **quota-refusal-leaves-no-pod** (B): the 403 goes to the ReplicaSet, no Pod exists, so no scheduler or autoscaler event shows it.
- **shrink-frees-quota-only-when-applied** (B): resize down still charges 3 until the kubelet applies it, so a grow of another pod is refused (9 of 10 CPU).
- **launch-stops-at-account-quota** (B): NodePool says 2,400, account gives 1,800, launches fail at node 112.

Uses a clip of another page
- 5.4 AZ loss: **zone-loss-spare-capacity** (listed) with 143 needed and 3 x 72 = 216.

### Stills

- none: 5.1 to 5.5 and the tables cover the relations.

### Page faults

- 14, Outcome table: "Free vCPU headroom at steady state ... 800 of 2,400 (33%)", but the fix sets `limits: {cpu: "2000"}` on the NodePool. 100 nodes use 1,600, so the pool can add 400 only (2000 - 1600), not 800.
- 2 "Quota is checked once, at admission, when the object is created." 6.1 says "A quota is evaluated on every create and update of a covered object."

## case_studies/case_studies.md

Nothing: an index page with tables and a dependency flowchart that shows the only relation.

## case_studies/cross_cutting/dra_and_device_plugins.md

### Clips

**count-binds-before-the-card-is-known** (A)
- Place: 5, after the sequence diagram (also 2 "Key insight")
- Idea: with a device plugin the scheduler sees only a number and finds the wrong card after binding, with DRA it reads named cards first.
- Rests on: "The device plugin decides *after* the scheduler has already committed to a node; DRA decides *with* the scheduler, before binding."
- Steps: 1 two nodes each show only nvidia.com/gpu: N. 2 a Pod needs 80 GB cards. 3 the scheduler sees only counts and binds to a node. 4 only now the plugin picks a card: too small. 5 the Pod crashes. 6 start again with DRA: each node lists its cards with memory. 7 the selector is tested against each row. 8 the Pod is bound only where a card fits, else it stays Pending.
- Numbers: 8 from the diagram, 80Gi from the claim in 6.3. A small card of 40 GB is `example`.
- Diagram: adds to the sequence diagram and the DRA flowchart.
- Same idea: `ml_platform_and_gpu_infrastructure`, `kubernetes_scheduling_and_autoscaling/device_scheduling_and_dra.md` (it should own it). One clip.

**one-slice-spends-the-shared-counters** (A)
- Place: "Partitionable devices" in 6.4
- Idea: each MIG profile draws from one counter of memory and compute, so taking one profile removes the ones that no longer fit.
- Rests on: "Allocating one `3g.71gb` device automatically makes every overlapping profile unallocatable, because the counters are gone."
- Steps: 1 one H200 with a budget of 141 GB. 2 its profiles are listed as devices, all free. 3 a claim takes 3g.71gb. 4 the counter drops. 5 7g.141gb no longer fits and greys out. 6 a second claim takes 3g.71gb. 7 the larger profiles are gone, no layout was fixed at start.
- Numbers: 141 GB and the profile names from the 6.4 table (at most 2 of 3g.71gb).
- Diagram: none, new.
- Same idea: `device_scheduling_and_dra.md`, `gpu_scheduling_and_inference_ops.md`. One clip.

B clips
- **one-oom-takes-all-four** (B): time slicing shows 4 GPUs for one card, one Pod over-allocates and all four die.
- **lost-checkpoint-node-still-offers-gpus** (B): kubelet restarts with no record, keeps advertising GPUs, admits Pods with no device.
- **plugin-gone-count-zero-pods-still-hold** (B): node reports 0 GPUs while 8 are in use.

### Stills

- none: the two diagrams, the two-column text figure and the tables are enough.

### Page faults

- 6.3: the claim asks `computeCapability.isGreaterThan(semver("9.0.0"))`, but the ResourceSlice above it lists "NVIDIA H200" with `computeCapability: { version: "9.0.0" }`. 9.0.0 > 9.0.0 is false, so the example claim cannot take the example card.
- 3, principle 1: "a Pod requesting one always lands in the Guaranteed-or-Burstable accounting". QoS class comes from CPU and memory only, so a Pod with only a GPU limit looks to be BestEffort. needs source.

## case_studies/cross_cutting/gpu_node_lifecycle.md

### Clips

**taint-holds-the-door-until-gpus-show** (A)
- Place: "Pitfall 1: No readiness gating" in 10, or 6.1
- Idea: the node says Ready long before its GPUs can be used, so without a startup taint a Pod lands in the gap and crashes.
- Rests on: "the kubelet marks the node Ready ~65 seconds *before* the GPUs are actually usable"
- Steps: 1 a GPU node boots, a Pod waits. 2 at 45 s the node is Ready, GPUs: 0. 3 no taint: a Pod binds. 4 no driver yet: it crashes again and again. 5 start again with the taint: the Pod stays out. 6 driver, toolkit, plugin come one after another. 7 at 110 s GPUs: 8, the taint goes. 8 the Pod binds and runs.
- Numbers: 45 s, 110 s, 8 from the bring-up diagram and pitfall 1.
- Diagram: adds to the bring-up sequence diagram, which shows only the good path.
- Same idea: `ml_platform_and_gpu_infrastructure`, `case_studies/design_gpu_training_and_inference_cluster.md`. One clip.

B clips
- **spot-notice-to-saved-checkpoint** (B): 120 s window, cordon, SIGTERM, save, drain, replace. The sequence diagram mostly shows it.
- **ready-node-bad-card** (B): kubelet says Ready while DCGM shows XID 79, alert, cordon, drain, replace.

### Stills

- none.

### Page faults

- 6.3 and the Spot diagram: "a `preStop` hook flush[es] a checkpoint" after SIGTERM. The diagram shows `SIGTERM` and then "preStop hook checkpoints to S3", and the code comment says the SIGTERM handler's file is "synced to S3 by preStop or a sidecar". Kubernetes runs preStop before it sends SIGTERM (`kubernetes_production_hardening.md`: "After preStop, the kubelet sends SIGTERM to PID 1"). So preStop cannot sync the file that the SIGTERM handler writes.

## case_studies/cross_cutting/kubernetes_production_hardening.md

### Clips

Uses a clip of another page
- Termination sequence in 5 and Q "preStop: sleep 5": **keep-serving-until-the-news-arrives** (`backend`).
- Liveness with a DB check (pitfall 2): **database-down-restarts-every-pod** (`backend`).
- Rolling update with readiness: **rolling-update** (built).

B clips
- **two-kill-paths-for-memory** (B): one container over its limit is killed by the kernel, a full node makes the kubelet evict whole pods in order.
- **drain-takes-the-last-replica** (B): the 14 case study, eviction takes two replicas, a drain takes the third, a PDB blocks it.

### Stills

- none.

### Page faults

- 14: "a memory-leaking analytics pod (BestEffort) climbed to 12 GiB" and then the kubelet evicted two `ledger-api` replicas. 2 says a BestEffort pod "is the first to go" and 6 gives "BestEffort → Burstable over request → Guaranteed". The 12 GiB pod would be evicted first, which ends the pressure.
- 14, Outcome: "the LimitRange's 2Gi per-container maximum meant the leak OOMKilled itself at 2Gi". The LimitRange above has `default: { memory: "512Mi" }`, so a container with no limit gets 512Mi and is killed at 512Mi, not 2Gi.

## case_studies/cross_cutting/multi_cluster_networking.md

### Clips

**same-pod-address-never-leaves-home** (A)
- Place: "Overlapping pod CIDRs" in 10, with the state diagram
- Idea: two clusters with one address range report "connected", but a packet for a remote pod stays at home.
- Rests on: "`cilium clustermesh status` reporting \"connected\" only confirms the control-plane tunnel came up, not that pod-to-pod traffic is routable"
- Steps: 1 two clusters, both 10.0.0.0/16. 2 connect: status says connected. 3 pod A sends to 10.0.3.7 in cluster B. 4 cluster A has that address in its own range: the packet goes to its own pod or nowhere. 5 start again with 10.10/16 and 10.20/16. 6 the address now names one cluster. 7 the packet crosses and arrives.
- Numbers: the three ranges from 10. The host address is `example`.
- Diagram: adds to the state diagram, which names the states but not the lost packet.
- Same idea: `multi_cluster_and_fleet_management`, `kubernetes_networking`. One clip.

**eject-the-local-pods-then-cross** (A)
- Place: "Step 5" in 6 and Q "How does failover actually trigger"
- Idea: traffic goes to the far region only after the failing local endpoints are taken out, so without outlier detection it keeps hitting them.
- Rests on: "So failover is the combination of ejection (detect) plus locality failover (redirect)."
- Steps: 1 calls go to local payments pods. 2 the local pods start to return 500. 3 no outlier detection: calls keep going there and fail. 4 start again with it. 5 5 errors in a row, one pod is taken out. 6 the last local pod is taken out. 7 calls cross to eu-west-1, slower by 60-90 ms.
- Numbers: 5, 10 s, 30 s from the DestinationRule, 60-90 ms from the page.
- Diagram: adds to the tier flowchart.
- Same idea: `hld/load_balancing` (**ejection-stops-at-half-the-pool**, a different point).

B clips
- **failover-waits-for-check-and-ttl** (B): about 30 s to fail the health check, then 60 s TTL before all resolvers move, 85 s in the game day.

### Stills

- none.

### Page faults

- 14, fix block: "# Verify before connecting:" above `cilium clustermesh status --wait # expect both clusters, tunnels established`. Before `cilium clustermesh connect` the status cannot show both clusters.

## case_studies/cross_cutting/prometheus_cardinality_and_scale.md

### Clips

Uses a clip of another page
- Series multiply by label values (2, 5, 14): **one-label-too-many** (`hld` list, marked B there; this page needs it as A).
- Churn on rolling deploys (pitfall 3): **new-pods-new-series** (listed).

B clips
- **recording-rule-queries-the-small-series** (B): millions of raw series are added once each 30 s, dashboards read a few hundred.
- **sample-limit-fails-the-whole-scrape** (B): one target sends too much, the scrape is dropped, `up` is 0, the server lives.

### Stills

- 4 "Histograms multiply by bucket count" and 6 native histograms: left, one label pair with 12 `_bucket` lines plus `_sum` and `_count`, right one native series. 200 x 14 = 2,800 against 200. (Skip if `hld/observability` gets this still.)

### Page faults

- 14: "A `sample_limit: 200000` was added to the scrape config as a circuit breaker". The limit is per scrape of one target. The blow up of about 15.7M series over 120 pods is about 131k per pod (9.8M bucket series: about 82k per pod), so the breaker would not trip.
- Pitfall 6: the text says the `+Inf` bucket and `_sum`/`_count` are forgotten, then "Easy to underestimate by 14x". Forgetting them gives 11 in place of 14, not 14x.
- 6, relabel example: "drop the user_id label from every metric (keep the series, lose the dimension)". `labeldrop` does not add series together. Series that differ only in `user_id` then collide, and the duplicates are rejected. needs source.

## case_studies/cross_cutting/slo_error_budget_math.md

### Clips

**two-windows-before-the-page** (A, listed as B in `hld`; this page needs it as A)
- Place: 5, "Multi-window multi-burn-rate alert decision"
- Idea: the long window says the burn is big enough, the short window says it still goes on, so a blip does not page and the alert stops soon after the fault.
- Rests on: "Requiring both the long and short windows to exceed the threshold means the alert clears within minutes of the burn stopping, because the short window reacts fast."
- Steps: 1 errors over time, limit 1.44%. 2 a short blip: the 5m bar goes over, the 1h bar does not, no page. 3 a real fault starts. 4 both bars go over: page. 5 the fault is fixed. 6 the 1h bar stays high. 7 the 5m bar drops, so the alert stops. 8 with the 1h window only it would ring for nearly an hour.
- Numbers: 14.4x, 1h, 5m, 1.44% from 6.
- Diagram: adds to the AND flowchart.
- Same idea: `sre_principles_and_slos`, `visualization_and_alerting`, `case_studies/design_incident_response_system.md`.

B clips
- **budget-drains-by-incidents** (B): 43.2 min, minus 8, a slow drip, minus 15, empty, freeze.
- **old-errors-leave-the-rolling-window** (B): a calendar month resets all at once, a 28 day window gives the budget back day by day.

### Stills

- none: the composite SLO already has its diagram.

### Page faults

- 5, first chart: the last bar is "Day 31 reset" and the text says "then the rolling window resets it to 100% on day 31". A rolling window does not reset. Pitfall 6 says "a rolling 28-day window avoids the artificial reset".
- 4, state diagram: "Graduated: budget at or below 50%" and "Frozen --> Healthy: budget recovers above 25%". At 30% the budget is Healthy by one edge and Graduated by the other.

## case_studies/cross_cutting/supply_chain_security_pipeline.md

### Clips

**attacker-signature-passes-until-the-name-is-pinned** (A)
- Place: "Verifying that something signed, not who signed" in 10
- Idea: a gate that asks only "is it signed" lets the attacker's validly signed image in, and a pinned issuer and subject keep it out.
- Rests on: "An attacker can produce their own valid cosign signature, so a policy with no identity constraint admits malicious images."
- Steps: 1 our release workflow signs our image. 2 the attacker signs a bad image with their own workflow. 3 gate asks "signed?": both enter. 4 pin the issuer: both still pass, same issuer. 5 pin the subject to release.yml on tags. 6 the attacker image is refused. 7 a feature branch build is refused too. 8 ours enters.
- Numbers: none. Repo names acme from 6.
- Diagram: adds to the four-check flowchart.
- Same idea: `devsecops_and_supply_chain_security`, `policy_as_code_and_compliance`, `case_studies/design_container_registry.md`. One clip.

**ten-minute-certificate-and-no-key-to-steal** (A)
- Place: "Step 4" in 6
- Idea: the CI job trades its identity token for a short certificate, signs, writes the event to a public log, and keeps no key.
- Rests on: "cosign exchanges it with Fulcio for a ~10-minute cert, signs the digest, and uploads the entry to Rekor."
- Steps: 1 the job holds an OIDC token that names its workflow. 2 it sends it to Fulcio. 3 a certificate comes back, good for 10 minutes. 4 the job signs the image digest. 5 the signing goes into the Rekor log. 6 signature and certificate go to the registry. 7 10 minutes later the certificate is dead, the log entry stays.
- Numbers: ~10 minutes.
- Diagram: adds to the big flowchart of 5 (which has Fulcio doing steps of cosign, see faults).
- Same idea: `devsecops_and_supply_chain_security`. Possible owner there.

B clips
- **tag-repointed-after-signing** (B): use **tag-moves-digest-stays** with a signature.
- **gate-fails-open-when-webhook-is-down** (B): `failurePolicy: Ignore` admits all images during an outage.

### Stills

- none.

### Page faults

- 5 diagram: arrows go "fulcio -> rekor: log entry" and "fulcio -> registry: sig + cert + attestations". 6 says cosign does both ("uploads the entry to Rekor"). Fulcio only issues the certificate.
- 6: `cosign attest --type slsaprovenance`, but 4 and 14 ask for `predicateType: https://slsa.dev/provenance/v1`. That short name is the v0.2 type in cosign. needs source.
- 6, "the full CI workflow" attests only the SBOM, while the 4-check flowchart and 14 require a provenance attestation, so this image would be refused.
- 6: "removal targets v1.20 (Oct 2026)" for `ClusterPolicy`, while the version anchor says Kyverno v1.20.0 is current and 4 and 11 still name `verifyImages` rules. needs source.

## case_studies/cross_cutting/terraform_state_at_scale.md

### Clips

**dead-run-leaves-the-lock** (A)
- Place: "Lock mechanics" in 6
- Idea: a lock object stops a second writer, a crashed run leaves it behind, and removing it while the holder still runs lets two writers in.
- Rests on: "a run that crashes mid-apply can leave the lock dangling, and it must be cleared with `terraform force-unlock <LOCK_ID>` — only after confirming no apply is actually running."
- Steps: 1 state file in the bucket. 2 run A writes the .tflock object. 3 run B tries, gets 412. 4 A writes a new state version and deletes the lock. 5 B gets the lock. 6 B crashes, the lock stays. 7 run C is refused. 8 check nothing runs, force-unlock, C runs.
- Numbers: 412 PreconditionFailed, TF 1.11.
- Diagram: adds to the sequence diagram and the lock state diagram.
- Same idea: `infrastructure_as_code_terraform`, `terraform_advanced_and_alternatives`. Possible owner there.

B clips
- **one-lock-becomes-ten** (B): three teams queue on one lock, the state splits, they apply side by side and plan time falls.
- **rename-without-moved-destroys** (B): a renamed block plans destroy and create, a `moved` block makes it plan nothing.

### Stills

- none.

### Page faults

- 5 three-way diagram: main.tf m5.large, state m5.large, AWS "m5.LARGE", result "change detected: m5.large to m5.xlarge". No input says xlarge.
- 9, 10, and 12: "`-target` ... bypasses the dependency graph". `-target` still walks the graph and includes what the target depends on, it skips the dependents. needs source.
- 12 "S3 + DynamoDB" answer and the stuck-lock answer ("check the DynamoDB lock item") lead with the store that the version anchor says is only for old binaries.

## case_studies/design_autoscaling_platform.md

### Clips

**pods-in-seconds-nodes-in-forty** (A)
- Place: "Worked scale-up timeline" in 3
- Idea: the pod loop asks for more pods at once, they wait with no node, and the node loop sets the time to serve.
- Rests on: "The tall pole is unambiguous: **steps t=20->58s (node provision) consume ~40 of the 90 seconds.**"
- Steps: 1 nodes full. 2 traffic 10x. 3 t=15 the HPA raises replicas. 4 new pods show as Pending. 5 t=20 Karpenter asks EC2. 6 clock runs, pods still wait. 7 t=58 nodes ready. 8 pods bind, probes, t=78 first one serves.
- Numbers: 15s, 20s, 58s, 78s, 90s from 3.
- Diagram: adds to the timeline sequence diagram.
- Same idea: `kubernetes_scheduling_and_autoscaling`, `case_studies/design_kubernetes_platform.md`. One clip.

**window-keeps-the-highest-count** (A)
- Place: "BROKEN -> FIX: HPA thrashing" in 4.1
- Idea: with no scale-down window the replica count saws up and down, with a window the HPA keeps the highest recent answer and holds.
- Rests on: "Add a scale-down stabilization window (HPA keeps the *max* recommendation over the window) and rate-limit shrink"
- Steps: 1 load per pod over 50%. 2 pods added. 3 load per pod drops. 4 pods removed at once. 5 load jumps again. 6 turn on the 300s window. 7 the low answers stay inside the window. 8 count holds.
- Numbers: 8 to 24 replicas, ~30s, 300s, 10% per 60s.
- Diagram: none there, adds.
- Same idea: `kubernetes_scheduling_and_autoscaling`. One clip.

**drain-takes-the-last-replica** (A here, B in `kubernetes_production_hardening`)
- Place: "consolidation into an outage" in 4.3
- Idea: with no disruption budget a drain removes all replicas, with one the eviction waits for a replacement.
- Rests on: "Karpenter now honors the PDB during drain (it will *not* evict if doing so breaches `minAvailable`) and disrupts at most 10% of nodes at a time"
- Steps: 1 6 pods on light nodes. 2 no PDB: all nodes drain, 0 ready. 3 rewind, add PDB 80%. 4 one pod evicted. 5 second eviction refused. 6 new pod ready. 7 next eviction passes. 8 never below 80%.
- Numbers: 6 replicas, 80%, 10%, 3m40s.
- Diagram: none there, adds.

Uses a clip of another page
- **placeholder-gives-way-then-refills** (this list) for the pause pods in 10.

B clips
- **backlog-wakes-from-zero** (B): KEDA goes 0 to 1 past the activation lag, then by lag/500, then back to 0.
- **stuck-metric-parks-at-max** (B): a dead exporter reports a huge lag, replicas and nodes climb and stay.

### Stills

- none.

### Page faults

- 2: "200 nodes/min = ~5,800 pods/min". 48,000 new pods then take over 8 minutes, against the 90s SLO and "t=58s nodes Ready".
- 3 timeline jumps to 10x in one sync, but 4.1 `scaleUp` allows the larger of +100% or +20 pods per 15s: a 6 pod service goes 26, 52, 60.
- 2: static baseline is "3× = 7800 nodes", three times 2600, but 2600 is already the peak-hour figure (2483 at full packing). The 67% and 83% savings lean on it.
- 4.2: "cold-started ~340 times/hour" with `cooldownPeriod: 30`. One cycle is at least 34s, so about 105 per hour.
- 4.2 fix: activation 50 with 5 to 15 messages a minute, then "keeps a single replica warm (cooldown never elapses)". A drained worker is below 50, so the cooldown does run out. needs source.
- 4.2: first message "in **<10s**" with `pollingInterval: 15`, which alone can take 15s to see it.
- 4.3 diagram: "Pending pods 4 vCPU" put on a c6i.xlarge, which has 4 vCPU total, so less than 4 to give.
- 4.3: "no budget" drains all 40 nodes. Karpenter v1 applies a 10% budget when none is set. needs source.
- 4.4 diagram: "new pod Ready before old terminates". Eviction does not start a spare first. needs source.
- 4.6: cost counts ~6 minutes of spare pods, but the cron holds 120 replicas until 10:30.
- 9.3: max 200 replicas "add ~70 nodes". At 29 pods a node that is 7. And 70 x $0.384 x 48h is about $1,290, not ~$23,000.
- 10: the spike "needs ~1,400 new pods", the block says ~600, 2 says 48,000.
- 10: 130 warm nodes "eliminates the cold-start cliff for the 10x spike", while 3 needs ~1,600 nodes.
- 10: "the policy gate rejects `minAvailable >= replicas`". The 8 Rego has no such rule.
- 10: recycle time uses the 10% budget for `expireAfter`. In Karpenter v1 budgets do not limit expiry. needs source.

## case_studies/design_ci_cd_platform.md

### Clips

**secret-stays-on-the-reused-runner** (A)
- Place: "Ephemeral Runner" 4.2
- Idea: a runner that takes a second job still holds the first tenant's files, a single-use runner is destroyed with them.
- Rests on: "tenant A's checked-out source, leaked env vars,
# Docker layers, and ~/.npmrc creds survive into tenant B's job."
- Steps: 1 clean runner. 2 tenant A's job writes a token file. 3 job ends, runner stays. 4 tenant B's job lands on it. 5 B reads the token. 6 rewind: single use. 7 runner destroyed with the file. 8 B gets a fresh one.
- Numbers: none needed.
- Diagram: adds to the lifecycle state diagram.
- Same idea: `ci_cd_platforms`, `ci_cd_fundamentals`. One clip.

Uses a clip of another page
- **one-tenant-fills-the-single-line** (B in its list, A here): "Global FIFO lets one tenant's 5,000-job monorepo merge starve everyone for 20 minutes." FIFO against weighted round robin.
- **skip-locked-workers** (`database` list) for the scheduler replicas.
- **placeholder-gives-way-then-refills** (this list) for the warm pool, or a plain still.

B clips
- **second-delivery-does-nothing** (B): the same push arrives twice, SETNX lets one through.
- **deploy-waits-for-the-last-shard** (B): 200 shards finish one by one, deploy starts after the last.
- **half-uploaded-cache-wedges-builds** (B): a cut upload becomes a live key, temp key and rename stop it.

### Stills

- none.

### Page faults

- Intuition: the fleet "scales from 200 to 12,000 vCPU". 2 and 10 give 29,000 and 38,667 vCPU.
- 2 and 10: runners are 2 vCPU / 8 GiB, hosts c6i.4xlarge 16 vCPU / 32 GiB. Memory fills at half the CPU. 10,000 x 11.6 GiB / 32 = 3,625 hosts, not 1,813.
- 10: "~600 instances (working-hours average, C≈5,300)". 5,300 x 2.9 / (16 x 0.75) is about 1,280, and 282,750 h / 220 h agrees.
- 10: warm pool of 5% against 222 job starts a second with +200 nodes a minute. The "p95 < 30 s" claim looks wrong in a burst.
- 4.3: "lifecycle rule also expires keys idle > 14 days". S3 `Expiration Days` counts from creation, not last use. needs source.
- 4.3: "Track last-access for LRU" but only `saveCache` writes the score, so a restored key never moves up.
- 4.4: the diagram has the runner log in to Vault. The code has the control plane broker log in and return the token.
- 4.5: "GitHub retries webhook deliveries that do not get a 2xx". GitHub does not redeliver by itself. needs source.
- 4.6: "batching into 10 MiB objects". The key has `job_id`, a job log is ~200 KB and batches flush at 60 s, so objects are tens of KB and the ~99% saving does not follow.
- 9.5: "3,000 repos × 800k daily job_ids × 12 buckets". A job belongs to one repo, so it is 800k x 12, about 9.6M series a day.

## case_studies/design_container_registry.md

### Clips

**sweep-races-a-push** (A)
- Place: "Garbage collection" in 4.4
- Idea: a sweep that runs during a push deletes a layer whose manifest is not written yet, a grace window spares it.
- Rests on: "GC runs in **read-only/maintenance mode** or with a generous grace window, or a push racing the sweep loses its just-uploaded blob."
- Steps: 1 GC marks what tags point at. 2 a push uploads a new layer. 3 no manifest yet, so no mark. 4 sweep deletes it. 5 manifest arrives, points at nothing. 6 pull fails. 7 rewind with a 2h window: the young layer is skipped.
- Numbers: 2h.
- Diagram: none, adds.
- Same idea: `artifact_and_registry_management`.

Uses a clip of another page
- **sweep-keeps-shared-layers** (this list) for the shared base layer war story.
- **tag-moves-digest-stays** (this list) for the gate keyed on tag.
- **attacker-signature-passes-until-the-name-is-pinned** (this list) for 4.3.

B clips
- **push-sends-only-new-layers** (B): HEAD per layer, only the missing ones travel.
- **one-pull-crosses-the-ocean** (B): first node misses, the region cache fetches once, the rest read local.
- **sweep-deletes-the-signature** (B): GC that walks only tags removes the signature of a live image.

### Stills

- none.

### Page faults

- 7 table "S3 (versioning off, lifecycle on)", Runbook 3 "restore the blob from S3 versioning/backup".
- 4.2 `promote.yml` accepts `^https://github.com/myorg/.+`, any workflow on any branch. 8 calls this gate pinned and 4.3 pins `release.yml@refs/heads/main`.
- 4.2 `crane copy` moves the image from `dev/` to `prod/` with no signature copy, then admission checks `prod/*`. The signature may not be there. needs source.
- 4.3 Kyverno `subject:` holds a `*`. Wildcards need `subjectRegExp`, `subject` is exact. needs source.
- 4.4 GC marks tag, layers, config, and referrers, but not the child manifests of a multi-arch index (3 lists the index), so their layers would be swept.

## case_studies/design_gitops_delivery_pipeline.md

### Clips

**third-bad-reading-aborts-the-canary** (A)
- Place: "Argo Rollouts canary" FIX in 4.3
- Idea: the rollout moves up in steps, each 30s reading is judged, and the third bad one sends all traffic back to the stable version.
- Rests on: "the **third** measurement below 95% success **or** above 500ms p99 fails the metric (`failureLimit: 2` tolerates two), aborting the rollout, scaling the canary to 0, and routing 100% back to stable"
- Steps: 1 stable takes 100%. 2 canary 5%. 3 bad reading 1. 4 bad reading 2, goes on. 5 bad reading 3. 6 abort, canary to 0. 7 all traffic on stable. 8 side track: time pauses alone reach 100% in 2 min.
- Numbers: 5, 25, 50%, 30s, 95%, 500ms, ~90s.
- Diagram: adds to the state diagram.
- Same idea: `deployment_strategies`, `gitops_argocd_flux`. One clip.

**self-heal-fights-the-autoscaler** (A)
- Place: Pitfall 6 in 9
- Idea: the HPA raises the count and self-heal puts it back to the number in Git, again and again, until Git stops holding the number.
- Rests on: "ArgoCD self-heal kept resetting `replicas: 3` while HPA scaled to 20 under load"
- Steps: 1 Git says 3, cluster 3. 2 load rises. 3 HPA sets 20. 4 Argo sees drift. 5 sets 3. 6 latency climbs. 7 HPA sets 20 again. 8 remove `replicas` from Git, count holds.
- Numbers: 3, 20, p99 5x, 14 pages.
- Diagram: none, adds.
- Same idea: `gitops_argocd_flux`, `case_studies/design_kubernetes_platform.md`.

**prune-takes-the-copied-claim** (A)
- Place: "Drift detection & self-heal" 4.4
- Idea: a hand-applied copy carries the app's tracking label, so the next sync deletes it and its disk.
- Rests on: "On the next reconcile ArgoCD sees an object it believes it owns that is **not** in Git, marks it extraneous, and **prunes it**"
- Steps: 1 Git and cluster match. 2 in an incident, someone copies the claim manifest and applies it. 3 the copy has the label. 4 sync: not in Git. 5 pruned. 6 volume deleted with it. 7 rewind with `Prune=false` and `Retain`. 8 claim and data stay.
- Numbers: 40 GB, 90 min from 9.
- Diagram: none, adds.
- Same idea: `gitops_argocd_flux`.

Uses a clip of another page
- **rolling-update** (built) for plain replace order.

B clips
- **presync-runs-before-wave-minus-two** (B): the hook phase runs first even with a higher wave number.
- **hand-edit-is-put-back** (B): push CD never sees an edit, pull CD reverts it on the next loop.

### Stills

- none.

### Page faults

- 4.3 FIX query sums all `job="payments"` pods, not the canary. At 5% weight a canary with 100% errors gives success 0.95, which is not `< 0.95`, so it never fails. 8 says `version` is the label "the query splits on".
- 4.3: success `>= 0.99`, failure `< 0.95`. A value of 97% is neither, which Rollouts treats as inconclusive. The state diagram has only pass and fail.
- 1 NFR and Decision 4: bad release reaches "≤ 1% of prod traffic". The first canary step is 5%.
- 1 NFR: "25,000 `Application`-equivalents". 2 counts 2,000 Applications and ~24,000 objects.
- 2, 10, 12: controller shards split Applications ("each shard owning a slice of Applications"). Argo CD shards by cluster. needs source.
- 2 says "10 repo-server replicas", 10 sizes 6.
- 9.4: poll "had been lengthened to 1h", yet the fix sat ~3 hours, and the same item says it "fell back to the 180s poll".

## case_studies/design_gpu_training_and_inference_cluster.md

### Clips

**half-placed-jobs-wait-for-each-other** (A)
- Place: "The broken configuration" 4.3 and war story 1
- Idea: pods placed one by one let three jobs each hold most of what they need, so none can start, while gang admission holds a job outside until all of it fits.
- Rests on: "the default scheduler will have placed workers one at a time and left the job holding most of what it needs while waiting forever for the rest"
- Steps: 1 empty GPU pool. 2 jobs A, B, C submit. 3 workers land one by one. 4 pool full, all three short. 5 dashboard 100% allocated, work 0. 6 rewind with Kueue. 7 A gets all 64 or none. 8 B waits outside, then starts.
- Numbers: A 496 of 512, B 240 of 256, C 56 of 64, 26 h.
- Diagram: none there, adds.
- Same idea: `kubernetes_scheduling_and_autoscaling`, `ml_platform_and_gpu_infrastructure`, `case_studies/design_ml_platform_infrastructure.md`. One clip.

**one-rank-restarts-and-all-wait** (A)
- Place: after the Job manifest in 4.2, war story "Rank 7 restarted alone"
- Idea: one worker restarts alone, the others are inside a step it has left, so all block while GPUs read busy.
- Rests on: "A distributed training job whose rank 7 restarts alone rejoins a collective that has already moved on, and hangs in an all-reduce"
- Steps: 1 ranks in step, loss ticks. 2 all-reduce ring. 3 rank 7 dies. 4 it restarts alone. 5 it is at step 0, others wait. 6 loss stops, GPUs busy. 7 hours pass. 8 rewind: `backoffLimit: 0`, whole gang restarts from checkpoint.
- Numbers: 6 h x 512 GPUs, 15 min checkpoint.
- Diagram: none, adds.

B clips
- **bare-claim-keeps-the-card** (B): doubtful, see faults.
- **lent-quota-comes-back-by-preemption** (B): a queue borrows idle GPUs, the owner returns, borrowers are stopped.
- **memory-runs-out-before-compute** (B): sequences each take 2.6 GB until the node holds ~165.

### Stills

- none.

### Page faults

- 4.1, 4.3, 11: "The 8 GPUs a worker gets may be on different hosts". A pod runs on one node, so its 8 GPUs are on one host.
- 4.3 FIXED: `podset-required-topology: "kubernetes.io/hostname"` puts all 64 pods on one host, which holds one pod. needs source.
- 4.4 HPA `maxReplicas: 24` (8 GPUs each), 10 needs 77 nodes.
- 2: "2:1 on H100, 4.5:1 on B200" sets per-GPU NVLink (900, 1800 GB/s) against per-instance EFA (400 GB/s). Like for like is about 18:1 on H100.
- 2 runs the 70B pretrain as 512 GPUs x 14 days, 10 says 512 GPUs take 33 days.
- 3 table: burst pool has "aggressive consolidation", 4.6 sets `WhenEmpty`.
- 5 decides DRA for training, every training manifest in 4.2 and 4.3 asks `nvidia.com/gpu: 8`.
- 4.2 ClusterQueue covers only `nvidia.com/gpu`, the job also asks EFA and hugepages. needs source.
- 9: checkpoint writes took 4 to 6 min every 15, that is 27 to 40%, not "roughly 20%".
- 9 ResourceClaim story and 11: a claim stays allocated after its pods are gone. Kubernetes frees a claim with empty `reservedFor`. needs source.
- 9 CPU story: "40 minutes of a 25-minute-detection SLO breach" does not read.

## case_studies/design_incident_response_system.md

### Clips

**silence-is-the-alarm** (A)
- Place: "Dead-man's switch" 4.5
- Idea: a heartbeat alert fires all the time, and the outside checker pages when it stops arriving.
- Rests on: "If a cluster's heartbeat *stops* for 5 minutes, the external service pages"
- Steps: 1 cluster sends a ping each minute. 2 checker resets its timer. 3 Alertmanager dies. 4 no alerts, all looks quiet. 5 pings stop, timer runs. 6 at 5 min the checker pages. 7 rerun with 4h repeat: hours of blindness.
- Numbers: 1m, 5m grace, ~6 min, 4h, 4h40.
- Diagram: none, adds.
- Same idea: `visualization_and_alerting`, `observability_metrics_prometheus`, `incident_management_and_oncall`. One clip.

**forty-one-alerts-one-page** (A)
- Place: "Alertmanager" 4.1
- Idea: one dead node fires 41 alerts, grouping batches them and an inhibit rule mutes the children, so one page goes out.
- Rests on: "Result: the node failure now produces **1 page** (`NodeDown`, grouped) instead of 41."
- Steps: 1 node with 40 pods. 2 node dies. 3 41 alerts fire. 4 raw: 41 pages. 5 rewind, wait 30s. 6 same-name alerts fold into groups. 7 NodeDown mutes pod alerts on that node. 8 one page.
- Numbers: 41, 40, 30s, 1.
- Diagram: adds to the gate flowchart.
- Same idea: `visualization_and_alerting`, `incident_management_and_oncall`. One clip.

Uses a clip of another page
- **two-windows-before-the-page** (this list) for 4.2.
- **breaker-opens-and-tests** (`backend` or `hld` list) for the provider failover.

B clips
- **page-climbs-until-an-ack** (B): timer, L1, L2, L3, manager, one ack stops all timers.
- **late-ack-beats-the-timer** (B): the engine reads the state again before it escalates.
- **on-call-changes-between-page-and-escalation** (B): the target is looked up when the timer fires.

### Stills

- none.

### Page faults

- 4.1 FIX: only `severity="critical"` with `slo_burn="fast"` reaches the pager. A `NodeDown` without `slo_burn` falls to `default-ticket`, so the "1 page" never pages.
- 4.1: the 40 muted alerts "are recorded in the incident timeline". Inhibited alerts are not sent to the webhook. needs source.
- 4.2 BROKEN expr divides `rate(...{code=~"5.."})` by `rate(...)` with no `sum`. Each 5xx series matches itself and the ratio is 1.
- D1 buys the paging core. 3, 4.3, 4.4, and 10 design and size an in-house escalation engine and dispatcher with its own carriers, and the cost table has both.
- D3: "3 burn-rate alerts per SLO". 4.2 has 2.

## case_studies/design_internal_developer_platform.md

### Clips

**console-edit-is-put-back** (A)
- Place: 4.3 "Crossplane Composite Resources", war story 3
- Idea: a controller holds the declared value, so each manual console change is undone at its next pass.
- Rests on: "if someone manually flips `publiclyAccessible: true` in the AWS console, Crossplane detects drift on its next 1-minute pass and reverts it."
- Steps: 1 spec says false, cloud says false. 2 engineer flips cloud to true. 3 DB is exposed. 4 next pass compares. 5 reverts. 6 engineer flips again, same result. 7 set `crossplane.io/paused`, edit stays, Terraform would also keep it until apply.
- Numbers: 60s pass, 20 min fight, ~10 min exposed.
- Diagram: replaces the drift stateDiagram.
- Same idea: `gitops_argocd_flux`, `infrastructure_as_code_terraform`, `kubernetes_operators_and_crds`. Possible owner there.

Uses a clip of another page
- **slow-service-takes-all-threads** (`hld` list) war story 2: a slow HR API holds every processing thread and the catalog stops refreshing.

B clips
- **one-form-becomes-a-running-service** (B): repo, XR, catalog entry, CI, database.

### Stills

- none.

### Page faults

- 2: "XRs/day ~30-50 (new DBs, buckets, queues, namespaces)" and "~450 XRs". At 30 a day, 450 is three weeks of work.
- 4.2: "enforced in three places — picker (input), repo protection (creation), CI gate". Branch protection does not check the owner. The gate runs on `pull_request`, but the scaffolder publishes straight to `main`.
- 4.2 CI gate: `grep -q "${OWNER##*/}"` is a substring match, so owner `pay` passes when `team-payments` exists.
- 4.4: the comment says large tier "requires a senior approver group". No rule names one, and the scaffolder rule allows any user when the size is not large.
- 4.3 diagram: arrows go from the XRD to the resources. The Composition creates them; the XRD only defines the API.
- 4.3: a namespaced v2 XR composes `rds.aws.upbound.io` resources, which are cluster scoped. needs source.
- 10: 1800 calls/min against a ~200/min throttle. "5-minute polling" gives 360/min, still over it.
- War story 3: "then forgot" and "kept re-enabling it for 20 minutes" do not fit each other.

## case_studies/design_kubernetes_fleet_upgrade_program.md

### Clips

**each-step-closes-a-way-back** (A)
- Place: 4.6 "Rollback limits"
- Idea: every upgrade step removes one way to return, until only roll forward is left.
- Rests on: "Each step moves the point of no return behind you."
- Steps: 1 gates only, stop costs nothing. 2 control plane at 1.37, way back: EKS rollback or etcd restore. 3 soak. 4 nodes move to a blue-green pool, way back: uncordon old. 5 old pool deleted, arrow gone. 6 CRD storage rewritten, gone. 7 only forward.
- Numbers: 7 days, 72 h soak, 30 min snapshot gap.
- Diagram: replaces the rollback ladder flowchart.
- Same idea: `kubernetes_architecture` (cluster lifecycle). Possible owner there.

**control-plane-waits-for-old-kubelets** (A)
- Place: 3 "Version-skew grid", 4.1, war story 5
- Idea: the control plane moves up one minor at a time and stops when the kubelets are three behind.
- Rests on: "A kubelet at exactly three minors behind is a hazard, not a state: the next control-plane step is blocked until those nodes move."
- Steps: 1 all at 1.34, window drawn. 2 control plane 1.35. 3 1.36. 4 1.37, gap 3. 5 try 1.38, blocked. 6 nodes jump to 1.37. 7 step is free.
- Numbers: 1.34 to 1.37, limit 3, fleet policy 1.
- Diagram: adds to the skew grid.
- Same idea: `kubernetes_architecture` cluster lifecycle. One clip.

**budget-at-zero-stalls-the-drain** (A)
- Place: 4.5 "PDB and drain hygiene"
- Idea: one replica with `minAvailable: 1` can never be evicted, so the node drain waits until the update fails.
- Rests on: "On an EKS node group the BROKEN form fails the whole update at the 15-minute mark"
- Steps: 1 pool of 20, one pod on the last node. 2 nodes replaced one by one. 3 drain asks to evict. 4 budget allows 0. 5 retries, clock runs. 6 at 15 min update fails. 7 pool split across two versions. 8 two replicas, drain passes.
- Numbers: 20, 19, 15 min.
- Diagram: none.
- Same idea: `kubernetes_workloads_and_objects`, `kubernetes_architecture`, `capacity_and_quota_management`; near drain-takes-the-last-replica (other side). One clip.

B clips
- **bad-change-stops-at-four-clusters** (B): waves of 4, 15, 10, 9 with a halt, against all 200 at once.
- **one-new-image-drifts-every-node** (B): `al2023@latest` moves and 30 clusters start to roll.
- **restart-wipes-the-caller-record** (B): the deprecated-API gauge resets, the central series keeps it.

### Stills

- Place: 2 "Wave schedule". Shape: timeline bars. Facts: preflight 14 days, W0 to W4 batch days 2, 4, 5, 5, 5 and soaks 5, 5, 3, 3, 0; 66 of 91 days.

### Page faults

- 4.6: "soak 72 h in production; do NOT replace nodes until the soak passes". 2 gives 5 h a cluster and runs 5 batches of W2 in 5 working days. 77 h a cluster cannot fit.
- 2: "15 clusters x 60 nodes x 10% surge = 90 surge nodes". Pools run serially, 2 nodes per batch, so 15 x 2 = 30.
- 10: "Doubling to 400 clusters ... about 74 working days". Only batch days double: 42 + 16 soak = 58.
- 10 blue-green: 2,150 nodes over 86 clusters is 25 each. The stateful pool is 1 of 3 pools of 20.
- 4.3: the ordering rule names add-ons that support both, only the target, or neither. cert-manager 1.21 supports only the current one, which it does not cover.
- 5 approach table: "About $5,500 surge a year" for the chosen design leaves out $59,443 of blue-green.
- 4.2 PromQL checks `removed_release="1.38"` for a train to 1.37.

## case_studies/design_kubernetes_platform.md

### Clips

**dead-webhook-blocks-every-write** (A)
- Place: 4.4, war story 1, runbook 2
- Idea: a fail-closed webhook that crashes turns every write into an error, so it cannot be argued with until someone breaks the glass.
- Rests on: "Because every policy had `failurePolicy: Fail`, the dead webhook rejected *all* writes — including the kubelet's pod status updates."
- Steps: 1 writes pass through Kyverno. 2 upgrade crash loops. 3 a deploy is rejected. 4 a rollback is rejected. 5 reads still work. 6 flip to Ignore, writes pass unchecked. 7 3 replicas, PDB, skip `kube-system`.
- Numbers: 47 min, 31 tenants, 3 replicas.
- Diagram: none.
- Same idea: `policy_as_code_and_compliance`, `kubernetes_operators_and_crds`; `gate-fails-open-when-webhook-is-down` is the other side. One clip for both.

**runaway-job-fills-the-shared-cluster** (A)
- Place: 4.2 BROKEN and FIX
- Idea: with no quota one tenant's job makes the autoscaler add nodes while the neighbour waits, and a quota rejects the pods at the door.
- Rests on: "With no quota, the scheduler happily places them, Karpenter scales the cluster from 300 to 480 nodes, and `team-search` — sharing the cluster — watches its pods go `Pending`"
- Steps: 1 two tenants, 300 nodes. 2 job asks for 5,000 pods. 3 nodes fill. 4 neighbour Pending. 5 nodes grow to 480. 6 rewind, quota 400 pods. 7 create refused at 400, nodes stay.
- Numbers: 5,000, 300, 480, 400, about $69/h.
- Diagram: none.
- Same idea: `design_multi_tenant_platform` (this section). Possible owner there.

Uses a clip of another page
- **eject-the-local-pods-then-cross** (this list) for the 4.3 global service failover.

B clips
- **parallel-defrag-loses-quorum** (B): three etcd members blocked at once.
- **one-commit-syncs-two-thousand-apps** (B): repo server and Git rate limit fill, syncs queue.
- **node-has-cpu-but-no-address** (B): pod IPs run out first.

### Stills

- none.

### Page faults

- 2: "Total scheduled pods: 600,000" and "Each tenant: ~10 workloads × ~4 pods = 40 pods". 200 tenants x 40 = 8,000.
- 4.2 quota: "the 5,000-pod Job is now rejected at 50". `count/jobs.batch` counts Job objects. One Job passes; the `pods: "400"` line stops it.
- 4.2: under node pressure the kubelet "evicts *other tenants'* `Burstable` pods first". BestEffort pods over their request go first.
- 4.2 and 11: a tenant with a RoleBinding "can `list` namespace metadata they shouldn't". A RoleBinding grants no cluster scope list.
- 4.4: the `:latest` check passes an image with no tag, and skips init containers.
- 8b: the relabel rule rewrites `pod` to drop the suffix, so two pods of one Deployment give the same series and the samples collide.
- 8b and 11: "50 clusters x 12,000 pods x dozens of series each is easily 100M+". 600,000 x 36 = 22M.
- 2 and 4.3: "30% of calls cross an AZ" gives $120k, then "keep 70% of traffic same-AZ" cuts it to $36k. That is the same 30%. Cilium `affinity: local` is per cluster, not per AZ.
- 1: "One cluster failure affects <= 1/50 = 2%". Clusters run to 1,000 of 15,000 nodes, 6.7%.
- 4.1 diagram and text: Crossplane drives the `AWSManagedMachinePool`. That is a CAPA resource.

## case_studies/design_log_aggregation_pipeline.md

### Clips

**oldest-record-races-retention** (A)
- Place: 10 "Surge drain check"
- Idea: during a surge the backlog ages, and if the write side drains too slowly the oldest unread records expire before anyone reads them.
- Rests on: "Kafka deletes by age, so the number that matters is the age of the oldest unread record, and it must stay under the 8 h `retention.ms`"
- Steps: 1 in 600, out 600, no backlog. 2 surge 2.9 GB/s. 3 C=600, oldest record ages. 4 crosses 8 h, records fall off unread. 5 rewind, C=1,200. 6 age peaks at 5.7 h. 7 surge ends, backlog drains in 11 h.
- Numbers: 2,900, 600, 1,200, 8 h, 15.3 h, 5.7 h, 11 h.
- Diagram: adds to the sum.
- Same idea: `event_streaming_operations`, message queue pages (`lag-turns-into-delay`, B there). This one adds the expiry.

**rotation-takes-the-unread-lines** (A)
- Place: 4.1 BROKEN
- Idea: a paused tail leaves lines in a file, and rotation deletes the file before the agent returns to it.
- Rests on: "the 50 MB `Mem_Buf_Limit` fills in minutes on a busy node, `tail` stops, and any log file that rotates while paused loses its tail forever."
- Steps: 1 app writes, tail follows. 2 Kafka stalls. 3 memory buffer fills. 4 tail stops, cursor freezes. 5 file rotates. 6 old file is removed, unread lines gone. 7 with a disk buffer the tail keeps going.
- Numbers: 50 MB, 8 GB, about 97 KB/s a node.
- Diagram: replaces the buffering stateDiagram.
- Same idea: `observability_logging`. One clip.

Uses a clip of another page
- **one-label-too-many** (`hld` list) for `request_id` as a Loki label.

B clips
- **full-disk-buffer-drops-the-oldest** (B, doubt, see faults).
- **lag-is-the-backpressure-signal** (B): see lag-turns-into-delay.

### Stills

- none.

### Page faults

- 3 data flow: a full disk buffer stops `tail`, "no data is lost". Fluent Bit discards the oldest chunk at `storage.total_limit_size`. needs source.
- 4.3 VRL: redaction runs on `.message` only. Fields merged from parsed JSON are never redacted, and the `.dropped` output reaches `logs.dlq` unredacted. 1 says "zero plaintext PII".
- 4.2: keys keep order for "multiline reassembly that hasn't happened yet". 4.3: "Multiline reassembly happens at the *agent*". No multiline parser is in the config.
- 4.1: "`Mem_Buf_Limit` fills in minutes" and the diagram label "fills in seconds". 50 MB at 97 KB/s is 9 minutes.
- 4.1 and 9: loss is counted as the full 580 MB/s. Only rotated files lose lines.
- 4.2: "8 hours of retention at peak". 2.9 GB/s x 8 h / 4 x 3 = 63 TB; 12 i3en.2xlarge hold 60 TB.
- 4.3: the DLQ route needs `service == "unknown"` too, so an unparseable line with an app label goes to `logs.parsed`.
- 9 DEBUG: "~10x that (~$50K/mo versus ~$280K/mo)" is 5.6x.

## case_studies/design_ml_platform_infrastructure.md

### Clips

**cache-key-misses-the-code-change** (A)
- Place: 4.9, war story 8
- Idea: a memoized step keyed only on the data gives the old output after the code is fixed.
- Rests on: "a bug fix to the feature code shipped, but every training run on the existing snapshot hit the cache and trained on the old features"
- Steps: 1 run, key = data URI, cache filled. 2 rerun, hit, 2 h saved. 3 code fixed, new image. 4 same key, hit, old features. 5 eval passes on the same old output. 6 add image digest to key. 7 miss, fresh output.
- Numbers: 2 h, 168h maxAge, 1 MiB.
- Diagram: none.
- Same idea: `ci_cd_platforms` build caches. Possible owner there.

**alias-moves-the-pinned-model-stays** (A)
- Place: 4.7 "Model promotion with registry aliases"
- Idea: the registry pointer can move at any time, and the running model changes only when a commit pins the new version.
- Rests on: "what runs is pinned and auditable in Git even though the registry pointer is mutable"
- Steps: 1 `@champion` on v7, pod pinned to v7. 2 `@champion` moves to v8. 3 pod restarts, still v7. 4 reconciliation flags the gap. 5 commit pins v8. 6 pod serves v8. 7 rollback moves both.
- Numbers: hourly check.
- Diagram: none.
- Same idea: near `tag-moves-digest-stays` (this section).

Uses a clip of another page
- **half-placed-jobs-wait-for-each-other** (this list) war story 3, 14 of 16.
- **lent-quota-comes-back-by-preemption** (another list, B there) 4.1. Raise it to A: it is the page's main utilization idea. Steps: 64 baseline, borrow 32, owner submits, borrowed jobs checkpoint and requeue.

B clips
- **cold-request-waits-through-three-steps** (B): 40 + 110 + 50 s, the request times out.
- **age-cleanup-deletes-the-serving-model** (B).

### Stills

- none.

### Page faults

- 10: "22,000 RPS / 120 replicas = ~180 RPS/replica on average, so most of the 40 models are far lighter than fraud-scorer". A replica holds 50 (knee 70). 120 replicas carry 6,000 RPS, so 22,000 needs about 440.
- 2: "MORE work for less money" compares 158 GPU equivalents of average use today with 238 at the new peak. The average fleet of 180 x 66% = 119.
- Order of register and eval differs: 3 registers, then evals; the 4.5 DAG runs `eval` before `register`; the 8a chart registers after 100% traffic.
- 3 and 11: Kueue admits "only when all N GPUs are simultaneously available". Kueue admits on quota, not on free nodes. needs source.
- War story 6 and 11 give training an On-Demand fallback. The 4.3 NodePool is still `values: ["spot"]`.
- 11 build vs buy: "modeled savings (~$1M/month here)". 2 says ~$1.4M.

## case_studies/design_multi_region_dr_architecture.md

### Clips

**retry-beats-the-key-across-regions** (A, doubt)
- Place: 4.1 "DynamoDB Global Tables", 3 data flow
- Idea: the idempotency key replicates late, so a retry that lands in the survivor region before the key can charge twice.
- Rests on: "conflicting concurrent writes to the *same* key are vanishingly rare, and LWW with cell-level timestamps is acceptable"
- Steps: 1 charge in us-east-1, key stored. 2 key not yet in us-west-2. 3 region dies. 4 client retries in us-west-2. 5 no key found. 6 charge runs again.
- Numbers: up to about 1 s lag.
- Diagram: none. The page does not show this race; a scripter must flag it.
- Same idea: `hld` idempotency pages.

Uses a clip of another page
- **async-failover-loses-commits** (another list) for RPO as the lag at failure.
- **lock-pause-fencing-token** (`hld` list) for 4.3 and Decision 6.
- **lease-stops-two-primaries** (another list) for the 30 s stale lease.

B clips
- **failover-clock-fills-the-five-minutes** (B): 30+15+10+30+60+90+30 = 265 s; see failover-waits-for-check-and-ttl.

### Stills

- none.

### Page faults

- 4.3 Go: `fenced_token` is `uuid.NewString()`. Decision 6 says "Monotonic fencing tokens" and runbook 2 reads "token ordering". UUIDs have no order. No code shows the database checking it.
- 3 and Decision 1: "active reads" in both regions and "latency-based DNS". The Terraform uses failover routing, so the secondary gets no client traffic until the primary fails.
- 3: the secondary "writes cross-region until failover" and "refuses writes unless it holds that lock".
- 4.2: "the IP is never cached by the client" for an ALIAS, with a "10s TTL". An alias to an ALB serves a 60 s TTL and clients cache it. needs source.
- 8a game day: drills use switchover (RPO 0), so the sentinel RPO check cannot fail. The RTO clock starts at the trigger and leaves out detection.
- 10: "$13K/mo primary stack ($6,720 app + $5,250 Aurora)". The table says $6,300, and 6,720 + 5,250 = 11,970.
- 2 says DR adds $9.7K-$11K a month, 10 says $10.4K-$11.7K, and 10 still annualizes to $116K-$132K.
- 7: only Spanner "offering true RPO-0 global writes". DynamoDB global tables have a strong consistency mode. needs source.

## case_studies/design_multi_tenant_platform.md

### Clips

**one-job-eats-the-quota** (A)
- Place: 4.2 ResourceQuota and LimitRange
- Idea: a quota with no defaults rejects bare pods, the team adds a huge request, one Job takes the namespace.
- Rests on: "one over-provisioned Job (`requests.cpu: \"30\"`) now consumes 94% of the whole namespace's quota by itself"
- Steps: 1 quota 32 CPU lands. 2 pod with no requests is rejected. 3 team hand-adds 30 CPU. 4 Job admitted, meter 94%. 5 next pods refused. 6 LimitRange: default request 100m, max 4 CPU. 7 30 CPU refused, small pods fit.
- Numbers: page YAML.
- Diagram: none for this.
- Same idea: capacity_and_quota_management; `quota-used-up-then-wait` is a different thing.

**syncer-copies-the-pod-to-the-host** (A)
- Place: 4.6 vCluster
- Idea: CRDs and RBAC stay in the virtual API server, but the pod runs on the shared host kernel.
- Rests on: "The syncer translates their `Pod` objects down to real pods in the `vc-fraud-ml` host namespace"
- Steps: 1 tenant installs a CRD, it stays inside. 2 tenant creates a pod. 3 syncer writes it into the host namespace. 4 host quota checks it. 5 it lands on a shared node beside other tenants. 6 control plane walled off, kernel shared.
- Numbers: 3 extra pods per tenant.
- Diagram: adds to 4.6.

B clips
- **deny-all-breaks-name-lookup** (B): egress deny drops DNS, looks like an outage, allow-dns adds the path back. Owner may be kubernetes_networking.
- **toleration-alone-pins-nothing** (B): taint repels, toleration only permits, affinity pins. Owner may be kubernetes_scheduling.
- **syscall-stops-at-the-sentry** (B): same syscall under runc, gVisor, Kata. Owner may be container_runtimes.
- **pool-floor-under-two-quotas** (B): retries within quota fill the shared nodes, search p99 80 ms to 1.4 s.

### Stills

- 5 "Decision framework": 2x2, columns coworker or adversary, rows no CRD need or CRD need. Cells: namespace; namespace plus sandboxed RuntimeClass; vCluster; vCluster plus kernel boundary.

### Page faults

- 2: "36 dedicated node-pool tenants x 3 nodes x $0.384/hr x 730h: ~$151,300/month". The product is $30,275. Shared at 70% is about $21,190 and the premium about $9,080, not $45,400. Also in 10.
- 4.3: "an empty `egress: []` with no `policyTypes` field silently defaults to `policyTypes: [Egress]` only, leaving ingress completely open". Kubernetes always sets Ingress, and sets Egress only if there are egress rules. So ingress is denied and egress is open, the reverse. Repeated in 11 (two Q&As). needs source.
- 4.3 fixed YAML: deny-all, allow-dns and an ingress-only allow-same-tenant. No egress rule lets a tenant's pods call each other, so "a tenant reaches only its own services" fails.
- 4.1: "Nothing stops a tenant with only namespace-level `edit` from calling `kubectl get namespaces` or `kubectl get nodes`" and "visible cluster-wide by default". RBAC denies these with only a RoleBinding. needs source.
- 4.1: "Six of nine rows are \"no\" or \"only if you built the fence yourself.\"" The table has seven.
- 4.2: "`LimitRange`'s `max` field is the line that actually prevents one Job from consuming the whole team's quota". `max` is per container; 8 pods of 4 CPU still take 32. Repeated in 11.
- 4.2: the pod "is scheduled as `BestEffort`" and in the same sentence "is rejected outright at admission".
- 4.5: "no other tenant's pod can land on these nodes at all". Any tenant can write the same toleration; the page shows no admission rule against it.
- Intuition: "An untrusted plugin ... jumps straight to a dedicated cluster even at team size one". 5 puts `marketplace-plugins` on a namespace with a sandbox. 5 also says "node-pool minimum" for an adversary. The 3 flowchart sends untrusted to a dedicated cluster.
- 2 says HA vClusters give 95 pods and that 10 needs that number. 10 uses "~63 extra pods".
- 9: 36 tenants at 3 pods is 108, not "several hundred pods' worth".
- 1 NFR says "≥ 90% of spend mapped"; 7 says namespace allocation "caps accuracy around the 70-80% band".
- 5 quadrant chart: vCluster (0.48, 0.6) falls in quadrant-2, "Rarely reached ideal". The text calls it a middle rung.
- 6: "Cloud Run, and Cloud Functions each run customer code inside gVisor". Later Cloud Run generation uses a microVM. needs source.

## case_studies/design_observability_platform.md

### Clips

**half-a-trace-on-each-gateway** (A)
- Place: 3 data flow step 2, 4.1
- Idea: tail sampling works only if all spans of one trace reach the same gateway.
- Rests on: "so that *all spans of one trace land on the same gateway* — a precondition for tail sampling."
- Steps: 1 trace has three spans from three nodes. 2 plain balancing splits them over two gateways. 3 one sees the error span, the other only fast spans. 4 one keeps, one drops: broken trace. 5 route by hash of trace_id. 6 one gateway waits 30 s. 7 keeps the whole trace.
- Numbers: decision_wait 30 s, keep over 500 ms, 3% baseline, 30 gateways (4.1, 10).
- Diagram: adds to the 4.1 flowchart.
- Same idea: observability_tracing_and_otel; `choose-the-trace-at-the-end` (`hld`) covers the late decision, not the routing.

**series-cap-stops-one-tenant** (A)
- Place: 4.2 "The cardinality bomb"
- Idea: with no cap one tenant's label takes down the shared ingesters; a per-tenant cap refuses only that tenant.
- Rests on: "When the cap is hit, the distributor returns HTTP 429 `per_user_series_limit` for the *offending tenant only*"
- Steps: 1 tenants share ingesters. 2 one adds user_id. 3 series climb. 4 no cap: ingesters OOM, all tenants lose writes. 5 rewind with cap. 6 its new series refused. 7 others keep writing.
- Numbers: 8M to 32M series, cap 2,000,000, 2M users x 12 buckets (4.2, 9).
- Diagram: replaces the 9 bar chart in idea.
- Same idea: starts like `one-label-too-many` (`hld`).

Uses a clip of another page
- **choose-the-trace-at-the-end** (`hld` list) for 4.1 head against tail.
- **silence-is-the-alarm** (this list, incident response) for 8c and 9 story 6.

B clips
- **small-blocks-slow-the-query** (B): compactor falls behind, store-gateway opens thousands of blocks, p99 1.2 s to 9 s.
- **empty-ingester-rejoins-the-ring** (B): delete PVC, the other two replicas cover.
- **catch-all-selector-reads-every-stream** (B): `{namespace=~".+"}` against pinned labels.

### Stills

- none.

### Page faults

- 2 and 10: 20 ingesters are exactly at 1.5M series each for 10M x RF3. The 1 NFR burst of 15M needs 45M in memory, 30 ingesters. The 8b alert at 0.80 of the limit would also fire at steady state.
- 4.4: metrics-generator takes "spans post tail-sample". Errors are kept 100% and OK traces 3%, so the RED rate and error ratio are wrong.
- 4.2 fix: emptying `user_id` by relabel makes many series share one label set; it does not sum them. needs source.
- 4.2: series cap returns "HTTP 429" from the distributor. Mimir series limits come from ingesters, with a 4xx that may be 400. needs source.
- 9 story 1: write path down "across all 120 tenants before shuffle sharding ... contained it". 5.6 says overload "touches only its subset".
- 8c runbook 2: "an unbounded LogQL `{}` scan". 4.3 says `{}` is rejected by the parser.
- 8c runbook 3 and diagram: "the ring re-replicates to restore RF=3". Mimir ingesters do not copy old data to a rejoined member. needs source.
- 8c runbook 4: split-brain as "no pages firing". An Alertmanager partition gives duplicate pages, not silence. needs source.
- 5.3: "the guarantee that no error trace is lost". num_traces cap, memory_limiter and a lost gateway can all drop one.
- 10: gateway memory uses 300 B per span, the compressed size. In memory a span is larger. needs source.
- 4.1: "BROKEN — head sampling in the SDK", and the YAML is an agent collector processor.

## case_studies/design_secrets_management_platform.md

### Clips

**relogin-mints-a-new-db-user-each-time** (A)
- Place: 4.1 lease lifecycle, 9 story 2
- Idea: an app that reads again in place of renewing leaves a live database user behind each time.
- Rests on: "A crash-looping deployment re-authenticated every 3 seconds instead of renewing leases."
- Steps: 1 replica holds one lease. 2 renew at 2/3 TTL, same user. 3 pod starts to crash-loop. 4 each start runs CREATE ROLE. 5 old roles live until TTL, pile grows. 6 200 replicas, 67 roles/s. 7 database 80% CPU.
- Numbers: 3 s, 200 replicas, 67/s, TTL 1 h.
- Diagram: adds to the 4.1 flowchart.
- Same idea: secrets_management. Possible owner there.

**restart-finds-the-kms-door-shut** (A)
- Place: 9 story 4, D5
- Idea: a removed KMS grant does no harm until a node restarts.
- Rests on: "The running cluster was fine — until a routine node replacement restarted a pod that could not unseal, then a deploy rolled the rest."
- Steps: 1 five nodes unsealed. 2 cleanup removes kms:Decrypt. 3 all still serve. 4 one node replaced, stays sealed. 5 deploy restarts the rest one by one. 6 quorum lost, all sealed. 7 restore IAM, unseal.
- Numbers: 5 voters, RTO about 22 min.
- Diagram: none for this.
- Same idea: `token-expires-only-new-nodes-fail` (another list) has the same delayed shape.

**no-audit-record-no-answer** (A)
- Place: 8 runbook 3, 11 Q5
- Idea: Vault answers only if at least one audit device writes.
- Rests on: "Vault succeeds if *any* enabled device writes — but if all fail, it blocks by design"
- Steps: 1 request arrives. 2 written to file and socket, then answered. 3 SIEM down: file writes, answered. 4 disk full too: request refused. 5 fix the disk, answers resume.
- Numbers: 2 devices.
- Diagram: none for this.

B clips
- **rotate-then-rewrap** (B): v3 text still decrypts after v4, rewrap moves it on. Near `new-master-key-rewraps-small-keys`.
- **csi-mount-keeps-the-old-key** (B): key rotated, ESO Secret updates, CSI mount stays. Near `pool-keeps-the-old-password`.
- **leaked-shared-password-against-leased-one** (B): one dies at TTL, one never.

### Stills

- D3: three lanes, how a changed value reaches the pod. ESO polls Vault and writes a k8s Secret. Agent renews the lease and holds it for the app. CSI mounts at pod start, rotation off by default.

### Page faults

- 2: "active_leases = issuance_rate × TTL = ... 9,000,000" uses the 2,500/s peak held for an hour. The same section calls it a peak only, and 4.1 says "each replica holds exactly one lease". 3,000 services would need 3,000 leases each. 10 sizes on it.
- 8b: `deriv(vault_expire_num_leases[5m]) > 1000` never fires for the 9 story 2 storm at about 67/s.
- 9 story 3: SIEM socket down, Vault refused all, "Correct fix was a second file audit device". 2, 3 and runbook 3 already give a file device, with which it would not refuse.
- D6: "A leaked dynamic cred is valid up to 1h." With renewal the same user lives up to `max_ttl` 24h.
- 4.1 FIX syncs dynamic DB creds through ESO with `refreshInterval: 30m`, a new user each refresh and no renew. D3 gives dynamic creds to Vault Agent.
- 10: "$648K/month in API charges" counts all 50k/s. 2 says 70% is transit, which Secrets Manager does not do; KV reads are 12.5k/s.
- 1: 8 regions. 10 topology has a primary and 3 read regions.
- 2: snapshots "on instance NVMe" for `r6i.2xlarge`, which has EBS only. needs source.
- 4.2: reviewer JWT left unset so Vault uses its own token. That cannot review tokens of 40 other clusters. needs source.
- 4.3: `path: "kv"`, version v2 and key `kv/data/payments/stripe` repeat the mount and `data`. needs source.

## case_studies/design_zero_downtime_infra_migration.md

### Clips

**cached-answer-outlives-the-rollback** (A)
- Place: 4.3 BROKEN, 9 story 1
- Idea: after the record is changed back, resolvers keep the old answer until its TTL ends.
- Rests on: "resolvers cache the bad answer for up to an hour. There is no automatic rollback."
- Steps: 1 flip to target, TTL 3600. 2 resolvers cache it at different times. 3 target fails. 4 record set back. 5 resolvers still send users to target. 6 they expire one by one. 7 same with TTL 30: back in seconds.
- Numbers: 58 min rollback, TTL 30 in the fix.
- Diagram: none for this.
- Same idea: `failover-waits-for-check-and-ttl` (B, this list); DNS pages may own it.

Uses a clip of another page
- **replication-slot-fills-disk** (`database` list) for 9 story 3, a paused connector fills the source disk.
- **online-table-copy-swap** (`hld` list) for the version guard and slot-first order.
- **no-way-back-after-the-switch** (`hld` list, B there) 6.5 and Decision 7. Raise to A: reverse CDC is how this page keeps RPO 0.
- **outbox-one-transaction** (`hld` list) for 4.2.

B clips
- **slot-first-then-copy** (B): slot pins L0, else the connector copies 200 TB again.
- **backlog-drains-at-the-net-rate** (B): 15.6 TB at 70 MB/s against 420 MB/s.

### Stills

- none.

### Page faults

- 4.1: `pgoutput` slot and publication on a PostgreSQL 9.6 source (FR2). `pgoutput` came in PostgreSQL 10. needs source.
- 2: catch-up assumes apply at 600 MB/s (4.8 Gbps), but the link gives CDC "~3 Gbps" (375 MB/s). Net drain would be 195 MB/s, about 22 h.
- 9 story 3 fix is a heartbeat. A paused connector sends no heartbeat. Only the disk alert helps.
- 10: target subtotal is called 0.94x, matching the 0.95x "target". It includes DMS, apply workers and transfer (8,480), which 2 counts as the separate 0.10x "CDC infra".
- 1 NFR: "≤ 1% traffic per increment". The steps 1, 5, 25, 50, 100 add up to 50 points at once. 11 also says a bad target affects at most 1%.
- 4.3: "60s is six times our rollback budget per DNS hop". The budget is 10 minutes.
- 4.2 FIX: source write and outbox enqueue are two writes; the comment says a target failure "NEVER loses the mutation". An enqueue failure is only counted.
- 4.4 `Execute`: source takes writes before `DrainTo` brings target changes back, so older target rows can meet newer source rows. RPO 0 needs a write stop first.
- 4.4 checksum hashes only id, updated_at and payload_version, yet 8a treats a match as data parity.
- 2 gives 15.2 TB/day and "~15.6 TB" of backlog for 24 h at the same rate.
- 10: CDC transfer priced at $0.02/GB from on-prem into AWS over Direct Connect. Inbound is not charged. needs source.

## certificate_and_pki_lifecycle/certificate_and_pki_lifecycle.md

### Clips

**new-ca-signs-before-anyone-trusts-it** (A)
- Place: 6.7, pitfall 10
- Idea: switch the issuer only after every verifier has reloaded a bundle with both CAs.
- Rests on: "Step 3 is a measurement, not a timer: the slowest verifier is the one that reads its trust store only at startup"
- Steps: 1 all trust the old CA. 2 switch issuer first. 3 new certs fail at verifiers one by one. 4 rewind: bundle holds old and new. 5 wait, one slow verifier restarts last. 6 switch issuer. 7 wait one leaf lifetime. 8 remove old CA.
- Numbers: 72 h leaf (6.7).
- Diagram: adds to the 6.7 flowchart.

**renewed-on-disk-old-in-memory** (A)
- Place: 6.4, pitfall 4, 6.10
- Idea: the Secret is renewed and shows Ready while the process serves the old key until it expires.
- Rests on: "The cluster says Ready; the endpoint serves the old certificate"
- Steps: 1 process loads cert A. 2 two thirds in, Secret gets cert B. 3 status Ready. 4 handshake still shows A. 5 controller dashboard green. 6 A expires, all clients fail. 7 reload or restart picks up B. 8 outside probe would have seen it.
- Numbers: 47-day lifeline from 5.
- Diagram: none for this.
- Same idea: `pool-keeps-the-old-password` (another list) has the same shape for passwords.

B clips
- **sixth-reissue-is-refused** (B): deleting the Secret spends one of 5 per 7 days.
- **rollout-renews-them-all-together** (B): 5,000 pods start at once, all renew at hour 16.
- **issuer-down-new-pods-stay-pending** (B): csi-driver puts the issuer on the start path.

### Stills

- Pitfall 1: three lifelines (90, 45, 30 days) with the renewal mark for `renewBefore: 720h` against 33%.
- 6.10: grid of the six outage shapes against the three monitoring layers, a mark where a layer sees the shape.

### Page faults

- 6.10: "the ticket fires when two thirds of that slack is gone (2/9 of the lifetime left)". From 3/9 to 2/9 is one third of the slack. The page point at 1/9 is two thirds. The 12 Q&A says "two thirds" for the ticket and "one third" for the page, which is reversed.
- 6.10 and 14: `CertificateRenewalLate` waits 86400 s past renewal time. A 24 h certificate has 8 h left at renewal and a 1 h one has 20 min, so it fires after expiry.
- 6.6: "5,000 pods on 72-hour certificates is about 1,700 issuances a day". With renewal at two thirds (48 h), as the table assumes, it is 2,500.

## ci_cd_fundamentals/ci_cd_fundamentals.md

### Clips

**second-build-pulls-another-library** (A)
- Place: 14 case study, pitfall 1
- Idea: two builds of one commit at different times give two binaries, so the tested one never ships.
- Rests on: "a transitive dependency published a new patch version *between* the two builds"
- Steps: 1 staging builds, gets libfoo 1.4.2. 2 tests pass. 3 1.4.3 is published. 4 prod builds again, gets 1.4.3. 5 prod crashes. 6 rewind: one build, one digest. 7 same digest goes to staging and prod.
- Numbers: 1.4.2, 1.4.3.
- Diagram: replaces the 14 sequence diagram.
- Same idea: ci_cd_platforms, deployment pages.

**newer-push-kills-the-half-done-deploy** (A)
- Place: 6 "Concurrency groups", pitfall 4
- Idea: one cancel rule for everything stops a deploy in the middle of its migration.
- Rests on: "the second run cancels the first while its database migration is half applied"
- Steps: 1 merge A deploys, migration runs. 2 merge B 40 s later. 3 A is cancelled, schema half done. 4 B fails on it. 5 rewind: deploy group, no cancel. 6 B waits, then C: without queue max C replaces B. 7 with queue max both wait in order.
- Numbers: 40 s, 100 pending (6).
- Diagram: none for this.

**fork-run-writes-the-cache-the-release-reads** (A)
- Place: 6 "Cache poisoning"
- Idea: code with no rights saves a cache entry that a trusted job later runs with release credentials.
- Rests on: "If untrusted code can save an entry under a key that a release job restores, it can plant a modified dependency or build tool"
- Steps: 1 fork PR triggers a default-branch context workflow. 2 it checks out fork code. 3 saves an entry under the lockfile key. 4 release job restores it. 5 runs the planted tool with release keys. 6 fix: read-only token, save skipped, clean build.
- Numbers: since 2026-06-26.
- Diagram: none for this.

B clips
- **branch-saves-push-out-main-cache** (B): 1.5 GB per branch, 10 GB, new branches start cold at 390 s.
- **stale-node-modules-skips-the-install** (B): prefix restore, install skipped, tree matches no lockfile.
- **skipped-workflow-blocks-the-merge** (B): a path filter skips it, the required check never reports.

### Stills

- 6 "Test sharding": eight bars, split by file count against split by timing, with the 1.5 min fixed part on each.
- 6 "Scope": which ref can read which cache: default branch, base branch, PR merge ref, other feature branch.

### Page faults

- 6 pipeline YAML: triggers on `pull_request` and no job has a branch condition, so a PR pushes an image and deploys to staging.
- 12 Q&A on sharding: "one shard takes 11 minutes while the others take 3". 11 + 7 x 3 = 32, not 40.
- 6: a cache "deletes whole steps". The same section says `npm ci` "always runs", and the warm run still has npm ci 8 s and docker build 40 s.

## ci_cd_platforms/ci_cd_platforms.md

### Clips

Uses a clip of another page
- **secret-stays-on-the-reused-runner** (this list, CI/CD platform case study) for pitfall 1 and 14.
- **tag-moves-digest-stays** (this list, artifact page) for pitfall 3, the `tj-actions` retag.
- **littles-law-shop** (`hld` list) for runner sizing.

B clips
- **queue-time-hides-outside-the-job** (B): minRunners 0, the burst waits for node boot and image pull, job duration looks normal.
- **listener-turns-jobs-into-pods** (B): the ARC sequence, one Pod per job, then deleted.
- **fork-code-runs-with-base-secrets** (B): `pull_request_target` against `pull_request`.
- **floating-library-breaks-all-pipelines** (B): one merge to the shared library.

### Stills

- 12 `needs:` against stages: two small timelines of the same jobs.

### Page faults

- 6 GitLab example caches `node_modules/` and runs `npm ci`, which deletes `node_modules`. The cache does nothing.

## cloud_cost_optimization_finops/cloud_cost_optimization_finops.md

### Clips

**usage-drops-and-the-commitment-keeps-billing** (A)
- Place: 6 "Savings Plan / RI coverage analysis"
- Idea: committed dollars are billed every month, so a full commitment turns into waste when usage falls.
- Rests on: "you pay the committed dollars whether or not you use them, so committing above your true baseline converts savings back into waste"
- Steps: 1 baseline 10k a month. 2 commit 100%: bill 5,000. 3 usage falls to 7k. 4 bill stays 5,000, value used 3,500. 5 1,500 a month buys nothing. 6 rewind with 70%: commit 3,500, on-demand on top, 6,500. 7 usage falls, bill 3,500, no waste.
- Numbers: 50% off; 10,000, 7,000, 5,000, 3,500, 6,500, 18,000 a year.
- Diagram: adds to the coverage text table.
- Same idea: capacity_and_quota page (idle headroom) is different.

B clips
- **prepaid-line-crosses-on-demand** (B): break-even month (1-d) x T, cancel before it and you paid more.
- **spot-notice-drains-before-reclaim** (B): 120 s notice, 90 s grace, pods move. See `spot-notice-to-saved-checkpoint` (other list).
- **whole-spot-pool-leaves-at-once** (B): the 30% on-demand slice keeps serving.

### Stills

- 4: cumulative on-demand line against the four prepaid amounts, crossings at 7.2, 8.4, 12.2, 10.1 months.

### Page faults

- 6 `rightsize()`: the DOWNSIZE test (CPU under 40, mem under 50) returns first, so STOP_OR_SCHEDULE (under 15 and 20) never runs. The text says "only instances clearing both fall through to OK".
- 6: "one size down roughly doubles utilization, landing under 80%/100%" against "leaves you under 80% loaded". At the 50% memory limit, one step is 100%.
- 14: a Savings Plan on the whole "~$120k/mo" baseline is 100% coverage. 6 says "70-90% of baseline (not 100%)".
- 10 "A tag policy in AWS Organizations rejects/flags resources missing required tags" against 12 "without blocking creation". needs source.

## cloud_cost_optimization_finops/gpu_and_ai_finops.md

### Clips

B clips
- **tiny-kernel-reads-100-percent** (B): GPU_UTIL stays high while one stalled kernel loops, SM_ACTIVE stays low. Possible owner: ml_platform or observability GPU pages.
- **cards-drop-out-between-bill-and-work** (B): 128 paid, 120 allocated, 99 live, about 23 of work.
- **reap-pack-batch-then-commit** (B): 128, 107, 85, 71 cards, the commitment comes last.

### Stills

- 4 "Capacity Block risk model": effective rate against share of booked hours used, with the $14.2416 On-Demand line.
- 14 "what they did instead": falling staircase 128, 107, 85, 71.

### Page faults

- 14: "$113.9328/hr the fleet lists at $1,330,000 a year" for 16 nodes. 16 x 113.9328 x 8760 = $15.97M a year. $1.33M is one month. The $2.1M total and "$610,000 / yr" after are wrong too.
- 14: "21 = $2,620/day". 21 x 14.2416 x 24 = $7,178.
- 14: "$14.2416 / 0.23 = $61.92" uses the SM-active of the 99 live cards, but 128 are paid. 14.2416 x 128 / 22.8 = $80.
- 14: "size the commitment on 72 cards" against "1-yr Compute Savings Plan on the 60-card steady floor".
- 14 BROKEN YAML: completed Job Pods' "GPU requests still counted against allocation, so the scheduler treated 5 cards as taken". The scheduler does not count Succeeded Pods. needs source.
- 14: `2g.20gb` MIG slices on B200 cards. B200 profiles look different (23, 45, 90, 180 GB). needs source.
- 6 alert `GpuAllocatedButIdle`: the expression has no allocation join, so it fires on free cards too.
- 6: "doubling-and-a-half your efficiency" for 20% to 60%. That is tripling.
- 7 and 9 say CCFT "is being retired" or "retires" on 2026-06-30. The anchor, dated 2026-11-25, says it "was retired".

## cloud_fundamentals_and_aws/cloud_fundamentals_and_aws.md

### Clips

**one-plain-get-takes-the-role-keys** (A)
- Place: 6 "IMDSv2", pitfall 5
- Idea: a proxy that forwards a URL gets the instance keys on IMDSv1 and gets nothing on IMDSv2.
- Rests on: "An SSRF that can only make a header-less `GET`, or only pass through a proxy that adds `X-Forwarded-For`, never gets a token."
- Steps: 1 attacker sends a URL to the proxy. 2 proxy GETs 169.254.169.254. 3 IMDSv1 answers with keys. 4 rewind, tokens required. 5 same GET: 401. 6 attacker tries the PUT, proxy adds X-Forwarded-For, rejected. 7 app PUTs, gets token, gets keys.
- Numbers: TTL 21600 s, 401.
- Diagram: replaces the IMDS sequence diagram.
- Same idea: secrets and workload identity pages.

**token-reply-dies-at-the-container-bridge** (A)
- Place: 6 "The hop limit and containers"
- Idea: the token reply may cross one hop only, so a bridged container never receives it.
- Rests on: "A container on a bridged network is one more hop from IMDS than the host, so the token packet is dropped."
- Steps: 1 host PUTs, reply TTL 1 arrives. 2 container PUTs. 3 reply reaches host, TTL runs out at the bridge. 4 SDK waits. 5 falls back to v1, or fails if v1 is off. 6 hop limit 2: reply arrives.
- Numbers: hop limit 1, 2.
- Diagram: none for this.

**reply-dies-at-the-stateless-rule** (A)
- Place: 6 "VPC Flow Logs"
- Idea: a security group lets the reply out by itself, a network ACL checks it again and drops it.
- Rests on: "Inbound `ACCEPT`, then outbound `REJECT` for the reply | The NACL has no outbound rule for ephemeral ports."
- Steps: 1 request passes NACL, then SG. 2 log: ACCEPT. 3 server replies from the port to an ephemeral port. 4 SG lets it out. 5 NACL has no outbound rule: drop. 6 log: REJECT. 7 add the rule, reply leaves.
- Numbers: none needed.
- Diagram: adds to the table.
- Same idea / possible owner: cloud_networking, networking_for_devops.

B clips
- **pods-eat-the-subnet-before-the-cpu** (B): a /24 gives 251 addresses, pods stick in ContainerCreating.
- **admin-policy-stays-inside-the-boundary** (B): a developer attaches AdministratorAccess, the boundary still caps it.
- **zone-goes-dark-and-traffic-drains** (B): 14, ALB drains, ASG replaces, RDS fails over in about 90 s.

### Stills

- none. (Availability sums and classes are in text blocks and tables that read well.)

### Page faults

- 5 diagram: the app in AZ-b has an edge to "RDS standby". 6 says the standby is not readable.
- 5 diagram: edge labels sit one hop late. ALB to app says "443 from internet", app to DB says "app port from ALB SG".
- 5 diagram: the Internet Gateway is labelled "egress only", but the public ALB receives traffic through it.
- 6 IAM diagram caption cites "Pitfall 3" for a missing Allow. Pitfall 3 is about wildcard Allow.

## cloud_networking_and_cdn/cloud_networking_and_cdn.md

### Clips

**old-connection-stays-on-the-dead-region** (A)
- Place: 4 "Global LB approaches"
- Idea: after anycast failover, new connections move and an open one stays on the dead endpoint.
- Rests on: "an established TCP connection stays on the failed endpoint until its 340-second idle timeout or until the client reconnects"
- Steps: 1 two clients, one anycast IP, edge sends both to Region 1. 2 Region 1 fails. 3 checks fail 3 times. 4 a new connection goes to Region 2. 5 the old one still points at Region 1. 6 client reconnects, lands in Region 2.
- Numbers: 30 s x 3 = 90 s, or 10 s x 3 = 30 s; 340 s.
- Diagram: none for this.

Uses a clip of another page
- **origin-shield-one-fetch** (`hld` list) for "Origin Shield".
- **two-companies-one-cache-key** (`backend` list) for pitfall 3, the leak half.
- **anycast-site-fails** (`hld` list) for the edge site half of section 4.
- **failover-waits-for-check-and-ttl** (this list) for "How long a failover takes".

B clips
- **flattened-lookup-picks-the-wrong-edge** (B): the DNS server asks, so the edge is near it and far from the user.
- **origin-outage-marks-both-cdns-down** (B): the health path runs through the shared origin.
- **cold-second-cdn-floods-the-origin** (B): failover to an idle CDN, every request misses.
- **second-hop-on-peering-just-times-out** (B): A to C through B is dropped with no error.

### Stills

- none.

### Page faults

- 5 text: "At 5 the two are level." The table below shows 10 peerings against 5 attachments at N=5. They are level at 3.
- 10 pitfall 4: "worst-case client blackhole = TTL" and "bounded below by the TTL". 6 says "interval x threshold + TTL".
- 5 edge diagram: "DNS: latency policy" picks the CDN edge. A CDN picks its own edge. A latency record picks a Region. Doubt, needs source.

## configuration_management/configuration_management.md

### Clips

**second-run-changes-nothing-or-appends-again** (A)
- Place: 5 "Idempotency", pitfall 1, 14
- Idea: "do X" grows the file on every run, "ensure X" changes it once and then stops.
- Rests on: "A non-idempotent script appends a line every run until the file is corrupt; an idempotent task ensures the line exists exactly once."
- Steps: 1 empty file, two lanes: shell echo and lineinfile. 2 run 1: one line each, changed. 3 run 2: shell has two, lineinfile says changed=0. 4 run 3: three against one. 5 30 min timer keeps firing, the left file grows.
- Numbers: 1, 2, 3 lines; changed=1, changed=0.
- Diagram: replaces the 5 state diagram.
- Same idea: shell_scripting_and_automation page.

Uses a clip of another page
- **console-edit-is-put-back** (this list) for 14, the SSH hand fix that the cron run overwrites.

B clips
- **login-stops-at-the-second-server** (B): WinRM double hop, the target has no credential for the file share.
- **check-mode-passes-and-the-run-breaks** (B): shell tasks are skipped in `--check`.
- **bad-config-stops-at-the-first-tenth** (B): `serial: 10%` against all 80 hosts at once.
- **flapping-alert-starts-a-job-each-time** (B): EDA with and without `throttle`.

### Stills

- none.

### Page faults

- 14 FIX: `serial: "10%"` is called a canary "gate on health", but the play has no health check. It stops only on task failure. Doubt.
- 14 FIX says "the all-at-once outage became impossible" and 14 ends on baked AMIs. The playbook pins `nginx=1.30.*`, so two bakes can get different patch versions. 13 says "Pin package/image versions". Doubt.
- 12 "Certificate" transport: 6 says "Basic and Certificate send nothing encrypted on port 5985". Certificate auth needs HTTPS and does not work on 5985. needs source.

## container_runtimes_and_oci/container_runtimes_and_oci.md

### Clips

**daemon-restarts-and-the-shim-keeps-the-app** (A)
- Place: 6 "Why the shim exists"
- Idea: runc leaves and containerd can restart, the shim still holds the running app.
- Rests on: "The shim keeps the process alive through the brief outage and reports its exit status back once containerd returns."
- Steps: 1 kubelet asks containerd over CRI. 2 containerd starts a shim. 3 shim calls runc, runc starts the app and leaves. 4 containerd stops. 5 app keeps running under the shim. 6 containerd returns, shim connects again. 7 app exits, shim reports the status.
- Numbers: none. One shim per pod.
- Diagram: replaces the 6 shim flowchart.

**files-look-ownerless-until-the-mount-translates** (A)
- Place: 6 "User namespaces"
- Idea: a pod's root is a high host UID, so image files owned by host 0 need a copy per pod or a translation at the mount.
- Rests on: "Without idmapped mounts, the runtime must copy the image and `chown` each file for each pod. With them, the kernel translates the owner at the mount"
- Steps: 1 layer files owned by host UID 0. 2 pod root is host UID 131072. 3 files look owned by nobody. 4 old way: copy and chown for pod 1, again for pod 2, disk grows. 5 idmap: one layer, the mount translates for both.
- Numbers: 131072, range 65536.
- Diagram: none for this.
- Same idea / possible owner: kubernetes_security page.

Uses a clip of another page
- **syscall-stops-at-the-sentry** (this list, B there) for 4 and 14.

B clips
- **handler-name-fails-only-on-the-node** (B): Pod, RuntimeClass, containerd table, shim binary, the sandbox fails at the third.
- **old-cdi-file-points-at-gone-libraries** (B): driver upgrade, stale paths, container creation fails.

### Stills

- none.

### Page faults

- 5 caption: "Swapping runc for runsc (gVisor) changes only the isolation layer below the shim". 6 says `runtime_type` selects the shim binary, and runsc uses `containerd-shim-runsc-v1`.
- 4 table: Kata runs "Each container in a lightweight VM". Kata puts one VM around a Pod. needs source.
- 12 last Q on limits: `linux.resources` comes from "pod resource requests". CPU quota and memory limit come from limits.

## container_runtimes_and_oci/oci_image_formats_and_lazy_pulling.md

### Clips

**one-file-costs-the-whole-stream** (A)
- Place: 1, 5, 6 "eStargz"
- Idea: in a gzip tar you read from byte zero to reach a file, an index lets the reader jump to it.
- Rests on: "to decompress byte 900,000,000 you must decompress the 899,999,999 before it"
- Steps: 1 layer as one long stream, the wanted file near the end. 2 cursor reads from the start. 3 container waits. 4 add a TOC, each file its own stream. 5 app opens the file, range request for that span. 6 app runs, prefetch fills the rest.
- Numbers: 900,000,000.
- Diagram: replaces the "CLASSIC PULL / LAZY PULL" ASCII.

**lazy-pod-breaks-hours-after-it-started** (A)
- Place: 10 "The registry outage that took down running pods"
- Idea: lazy pulling leaves files at the registry, so an outage hits a container that already serves.
- Rests on: "a process opening a not-yet-fetched file blocks or fails at *runtime*, hours after start"
- Steps: 1 two pods, classic and lazy. 2 both serve. 3 classic has all files, lazy has some. 4 registry goes down. 5 hours later a request needs a new file. 6 lazy read hangs, classic answers.
- Numbers: none.
- Diagram: none for this.

**rebuilt-image-loses-its-index** (A)
- Place: 10 "The index that silently was not used", 14
- Idea: the index points at one digest, a rebuild makes a new digest with no index and nothing errors.
- Rests on: "the snapshotter finds no referring artifact and does a normal full pull"
- Steps: 1 image digest A, SOCI index with subject A. 2 node asks referrers of A, fast start. 3 pipeline pushes digest B without soci. 4 node asks referrers of B, empty. 5 full pull, no error. 6 cold start back to baseline.
- Numbers: none.
- Diagram: adds to the Image and Artifacts flowchart.

B clips
- **one-file-changes-the-whole-layer-digest** (B): no sharing below a layer.
- **fifty-pulls-choke-one-nat** (B): 3 minutes alone, about 7 together.

### Stills

- 4 "lazy-pull families": where the index lives: inside the blob, beside the image, in zstd frames, separate metadata blob.

### Page faults

- 14: fixed image is "about 2.1 GB compressed" on the runtime base. 1 says that base alone is roughly 3.5 GB compressed.
- 14: broken image is 5.8 GB on the devel base plus a 900 MB model. 1 says devel is about 7 GB alone.
- 14 fixed Dockerfile copies `/install` to `/usr/local`. The pytorch images run Python from conda, so the packages may not be found. needs source.

## containers_and_docker/containers_and_docker.md

### Clips

**source-edit-busts-the-install-layer** (A)
- Place: 2 "Key insight", 6 multi-stage Dockerfile, 10 Pitfall 2
- Idea: one changed input rebuilds its layer and every layer after it, so order decides whether `npm ci` runs again.
- Rests on: "editing source busts only `COPY . .` and `npm run build`, reusing the cached `npm ci`"
- Steps: 1 bad stack: base, COPY all, install. 2 edit one source file. 3 COPY goes red, install goes red too. 4 good stack: manifests, install, source. 5 same edit. 6 only the last two go red.
- Numbers: 14: 6 min to about 40 s.
- Diagram: adds to the first 5 flowchart.

**deleted-file-still-ships-in-the-layer** (A)
- Place: 12 "which layer is actually bloating"
- Idea: a later delete only hides the file, its bytes stay in the earlier layer.
- Rests on: "it still costs space permanently because layers are immutable and additive"
- Steps: 1 layer A adds a big file. 2 layer B deletes it. 3 running view shows no file. 4 pull moves both layers. 5 size is unchanged. 6 multi-stage copy leaves layer A behind.
- Numbers: none.
- Diagram: none for this.

**ufw-never-sees-the-published-port** (A)
- Place: 4 "Published ports", 10 Pitfall 5
- Idea: Docker rewrites the packet in `nat` and forwards it, so it never reaches the INPUT chain that holds the deny rule.
- Rests on: "Docker diverts published-port traffic in the `nat` table before it reaches the `INPUT` chain that `ufw` manages"
- Steps: 1 outside client, host with `ufw deny 5432`. 2 packet hits `nat`. 3 rewritten to container IP. 4 forwarded past INPUT. 5 database answers. 6 bind 127.0.0.1, same packet finds nothing.
- Numbers: port 5432.
- Diagram: none for this.

**check-gives-up-before-the-app-boots** (A)
- Place: 6 HEALTHCHECK, 12 "takes 2 minutes to boot"
- Idea: with no start period, three early fails mark the app unhealthy before it ever serves.
- Rests on: "a service that needs 120 s to boot fails the checks at about 30 s, 60 s and 90 s"
- Steps: 1 timeline, boot bar to 120 s. 2 fail at 30. 3 fail at 60. 4 fail at 90, unhealthy. 5 app ready at 120, too late. 6 add start-period 120 s, fails do not count, first pass is healthy.
- Numbers: 30, 3 retries, 90, 120.
- Diagram: adds to the health state flowchart.

B clips
- **lint-stage-never-runs** (B): the solver walks back from the target, the unused gate stage stays grey.
Also uses **shell-at-pid-1-eats-the-stop-signal** (other list) at 12.
- **app-dials-before-postgres-listens** (B): started is not ready.
- **uid-70000-has-no-mapping** (B): rootless ID ranges, one file falls off the end.

### Stills

- 4 or 10: packet path for a published port against INPUT and `ufw`.

### Page faults

- 12 "cache mount" answer: "`COPY . .`'s input changes, forcing `RUN npm ci` to reinstall from scratch on every code edit". 6 says a source edit reuses the cached `npm ci`. With manifests copied first, 6 is right, so the cache mount is not why code-only rebuilds fell to 40 s.
- 10 Pitfall 1 FIX: `npm config set ...:_authToken="$(cat /run/secrets/npmtoken)"` writes the token to `.npmrc` inside the layer. The line above it says "never stored in a layer". The token stays in the image.

## continuous_profiling/continuous_profiling.md

### Clips

**short-span-slips-between-samples** (A)
- Place: 6.1 "Short spans", 12
- Idea: a 3 ms span rarely holds a 10 ms tick, yet many such spans together show where the CPU goes.
- Rests on: "A span that uses 3 ms of CPU gets 0.3 samples on average, so most such spans show no profile at all."
- Steps: 1 ticks every 10 ms of CPU. 2 one 3 ms span falls between ticks, empty. 3 ten spans, about three catch a tick. 4 thousands of spans. 5 their hits stack into one flame graph. 6 one request alone stays unknown.
- Numbers: 100 Hz, 10 ms, 3 ms, 0.3.
- Diagram: adds to the 5.3 sequence.

Uses a clip of another page
- **camera-misses-the-waiting** (`backend` list) at Pitfalls 2 and 3 (pool wait, CFS throttling).
- **sampler-misses-the-hot-loop** (`hld` list) at 12, why 19 or 99 Hz.
- **stacks-become-a-flame-graph** (`hld` list) at 5.2.

B clips
- **error-bar-narrows-with-more-pods** (B): n goes 1,140 to 456,000, the 2% bar shrinks.
- **one-label-multiplies-the-series** (B): 36,000 becomes 14.4 million with a path tag.

### Stills

- none.

### Page faults

- 6.4 code asks for `ProfileMutexDuration` and `ProfileBlockDuration` but never sets the runtime rates. 6.3 says they are off until the program does, so both come out empty.
- 10 Pitfall 1: after `strip = "debuginfo"` the CI step uploads `target/release/gateway`, the stripped file. The DWARF split into the debug file is not uploaded. needs source.

## deployment_strategies/deployment_strategies.md

A `<!-- clip rolling-update -->` marker is at 6 already, so no rolling clip here.

### Clips

**page-load-splits-across-two-versions** (A)
- Place: 6 "Session affinity", 10 Pitfall 4, 12
- Idea: a weight picks a version per request, so new HTML asks the old version for a file it lacks.
- Rests on: "The HTML from v2 asks for `app.9f3c.js`, the request lands on v1, and v1 answers 404."
- Steps: 1 router 95 to v1, 5 to v2. 2 page request lands on v2. 3 HTML names app.9f3c.js. 4 that request rolls again, lands v1. 5 404, blank page, both versions green. 6 pin the user with a cookie, all requests stay.
- Numbers: 20 requests, 0.95^20 = 35.8%, mix 64.2%.
- Diagram: none for this.

**one-sided-stickiness-fills-the-canary** (A)
- Place: 6 "Stickiness changes the traffic share"
- Idea: if only canary users are pinned, users move one way and the weight stops meaning the share.
- Rests on: "every new request from the other users is another 5% chance to move to the canary, and nobody moves back"
- Steps: 1 100 user dots on stable, dial at 5. 2 request round, 5 cross and stick. 3 next round, more cross. 4 after 20 rounds 64 are on canary. 5 dial still reads 5. 6 pin both sides, share holds at 5.
- Numbers: 1 - 0.95^20 = 64%.
- Diagram: none for this.

**mirrored-charge-bills-the-card-twice** (A)
- Place: 6 "Traffic shadowing", 12
- Idea: the response of v2 is thrown away, its writes are not.
- Rests on: "A mirrored `POST /charge` charges the card twice"
- Steps: 1 caller sends charge. 2 proxy sends to v1 and a copy to v2. 3 v1 answers the caller. 4 v2 answer is dropped. 5 v2 has already called the card network. 6 card shows two charges. 7 point v2 at a sandbox.
- Numbers: mirror 10%.
- Diagram: none for this.

Uses a clip of another page
- **third-bad-reading-aborts-the-canary** (this list) at 6 analysis.
- **rename-column-two-versions** (other list) at 10 Pitfall 1.

B clips
- **leak-shows-only-after-the-long-bake** (B): a 10 minute canary passes, the slow leak trips the alarm in the 12 hour bake.
- **blue-green-flips-and-flips-back** (B): state diagram at 5 has it.

### Stills

- none.

### Page faults

- 14: "5% slice never hit the rare cart type". Then: "With real metric analysis, the bug would have driven `checkout_total{result="ok"}` down within the first 5% step". If the slice never saw the cart, the metric cannot drop.
- 14 FIX manifest pauses 5m before the first analysis. 14 and 12 say rollback "in under 3 minutes". It cannot start before minute 5.
- 6: "drops below 99% during any pause, Argo Rollouts automatically shifts traffic back". The analysis is its own step after the pause, so nothing is measured during the pause.
- 6 and 14: `failureLimit: 2` commented "2 failed checks -> auto-rollback", `failureLimit: 1` "one bad check -> abort". The limit is the number of failures allowed, so it takes one more. needs source.
- 6 and 14 inline `analysis` steps set `interval` with no `count`, which may run without end and hold the rollout. needs source.
- 10 Pitfall 1 FIX: release 2 "reads/writes total_amount only" with no backfill. Old rows are empty, and release 1 pods still read `total` while release 2 stops writing it.

## developer_experience_metrics/developer_experience_metrics.md

### Clips

**squash-merge-restarts-the-lead-clock** (A)
- Place: 6.3 "Squash merges", 10 Pitfall 3
- Idea: squash makes one new commit at merge time, so a clock tied to the SHA loses the days before it.
- Rests on: "A squash merge creates one new commit with a new SHA. If you credit only that SHA, lead time starts at merge."
- Steps: 1 timeline with three PR commits from Monday. 2 review wait. 3 merge folds them into one new dot. 4 clock jumps to that dot. 5 deploy, short bar. 6 keep the first commit time, long bar returns.
- Numbers: 10: lead time fell 60% overnight.
- Diagram: adds to the 5.3 table.

**split-releases-raise-the-count-only** (A)
- Place: 5.5, 10 Pitfall 6
- Idea: cutting one release into five raises the counter while each change reaches users no sooner.
- Rests on: "two teams split each release into five deploys and frequency tripled while lead time stayed flat"
- Steps: 1 one release block, counter 1. 2 leaderboard appears. 3 same block cut in five. 4 counter jumps. 5 finish line unchanged. 6 lead time bar does not move.
- Numbers: five, tripled.
- Diagram: adds to the 5.5 flowchart.

B clips
- **one-old-branch-drags-the-mean** (B): ten lead times, mean 37.3 h, median 5.5 h.
- **interval-narrows-as-deploys-grow** (B): 40 deploys ±8.2 points, 1,100 ±1.5 (5.4 draws it).
- **two-clocks-on-one-change** (B): 31 h from commit, 4.5 h from merge (5.3 table).

### Stills

- 6.1 "Which commits did a deploy carry": commit line, old and new deploy marks, `old..new` range, first deploy gets the credit.

### Page faults

- 6.5: recovery times `8, 11, 14, 19, 22, 35, 41, 90, 300`, "p90 = 90 min". Nearest rank gives 300, `percentile_cont` gives 132.
- 5.4 header says "observed 3 failed deploys out of N". The third row is 77 of 1,100.

## devsecops_and_supply_chain_security/devsecops_and_supply_chain_security.md

### Clips

**expired-certificate-still-verifies** (A)
- Place: 6 "The 10-minute certificate, checked a year later", 12
- Idea: the check asks whether the certificate was alive when the signature was made, and the log supplies that time.
- Rests on: "The verifier asks \"was the certificate valid when the signature was made?\""
- Steps: 1 time line, window 10:00 to 10:10. 2 signature at 10:03:12, log stamps it. 3 certificate dies. 4 a year passes. 5 verifier reads the log time, inside window, pass. 6 thief signs at 10:30 with the stolen key, log time outside, fail.
- Numbers: 10:00:00, 10:10:00, 10:03:12, 2027-12-06.
- Diagram: none for this. Follows **ten-minute-certificate-and-no-key-to-steal** (this list).

**second-builder-catches-the-poisoned-one** (A)
- Place: 5 in-toto, 6 "Reproducible builds", 12
- Idea: a tampered build tool signs true-looking evidence, only a second clean build gives a different digest.
- Rests on: "a compromised compiler that rewrites code in memory still produces a valid link"
- Steps: 1 clean commit enters builder A. 2 bad compiler adds code. 3 signature and provenance are valid, gate passes. 4 builder B builds the same commit. 5 digests differ. 6 diffoscope shows the added bytes.
- Numbers: none.
- Diagram: none for this.

**one-stolen-token-republishes-every-package** (A)
- Place: 6 "Trusted publishing", 7, 12
- Idea: a long-lived publish token lets a worm push new versions everywhere, OIDC publishing leaves nothing to reuse.
- Rests on: "It spread because a stolen long-lived publish token was enough to release a new version."
- Steps: 1 maintainer laptop holds a token. 2 bad package reads it. 3 token publishes poisoned versions of the other packages. 4 next victims install them. 5 spread repeats. 6 with trusted publishing the laptop holds nothing, spread stops.
- Numbers: more than 500 packages.
- Diagram: none, new.

**extra-file-slips-past-an-open-rule-list** (A)
- Place: 6 "in-toto layouts and links"
- Idea: rules eat files from a queue in order, and whatever is left passes unless the last rule forbids it.
- Rests on: "An implicit `ALLOW *` ends every list, so end each list with an explicit `DISALLOW *` or any unexpected file passes."
- Steps: 1 queue of build materials, one extra file. 2 MATCH takes the files that hash the same as clone. 3 extra file remains. 4 implicit ALLOW takes it, pass. 5 add DISALLOW *. 6 same file, fail.
- Numbers: none.
- Diagram: adds to the layout flowchart.

Uses a clip of another page
- **ten-minute-certificate-and-no-key-to-steal** (this list) at 6 step 4.
- **highest-version-wins-from-any-index** (this list) at 10.
- **attacker-signature-passes-until-the-name-is-pinned** (this list) at 10.
- **tag-moves-digest-stays** (this list) at 14, signing `:latest`.

B clips
- **findings-fold-into-26-fixes** (B): 315 findings, one base rebuild removes 240.
- **no-verify-walks-past-the-hook** (B): only the server-side scan stops the push.

### Stills

- none.

### Page faults

- 14: "The next typosquat attempt is caught at the Trivy gate". Trivy matches known CVEs. A fresh malicious package has none. needs source.
- 12: "If unreachable, use `--ignore-unfixed` or a documented VEX statement ... rather than blanket-ignoring". `--ignore-unfixed` hides every unfixed CVE, reachable or not.
- 5 flowchart: the CVE gate has no edge out, so a failed scan does not stop `push`. `cosign sign` and `attest` come before `push`, but they sign an image in a registry.
- 14: provenance is a file the job itself passes to `cosign attest`. 6 step 5 and 13 ask for provenance the job cannot write.

## devsecops_and_supply_chain_security/regulated_supply_chain.md

### Clips

**reporting-clock-runs-in-the-support-queue** (A)
- Place: 14 "Hour 0"
- Idea: the 24 hour clock starts when the company hears, and the report sits in a queue nobody in security reads.
- Rests on: "Awareness is when the manufacturer becomes aware**, and the support queue is the manufacturer."
- Steps: 1 24 h ring. 2 customer report lands in support, ring starts. 3 ticket waits. 4 security sees it at hour 4. 5 forensics to hour 22. 6 early warning sent, 2 h left. 7 with a keyword page, ring and security start together.
- Numbers: 4, 9, 22, 24.
- Diagram: none for this.

**build-record-expires-before-the-product** (A)
- Place: 14 "the evidence problem"
- Idea: evidence kept in CI storage dies on a 90 day timer while the shipped version lives on.
- Rests on: "90-day retention -- v4.2.0 shipped"
- Steps: 1 build writes SBOM to CI artifacts, signature to Rekor. 2 version ships. 3 day 90, SBOM vanishes. 4 month 7, exploit report. 5 only the Rekor entry is left. 6 fix: store by digest and by version.
- Numbers: 90 days, 7 months.
- Diagram: adds to the 5 evidence flowchart.

Uses a clip of another page
- **second-build-pulls-another-library** (this list) at 14, the rebuild of v4.2.0.
- **tag-moves-digest-stays** (this list) at 6 gate and 12.

B clips
- none.

### Stills

- none.

### Page faults

- 14: "sixteen days after the obligation starts" and "On a Tuesday morning". 2026-09-11 is a Friday, plus 16 days is Sunday 2026-09-27.
- 14: "Plus the change that would have saved thirteen hours on its own" introduces the support queue page. The queue cost 4 hours. The 13 hours were forensics.
- 6 workflow comment: "syft reads the build context, not a shipped image". The command scans `ghcr.io/...@digest`, the pushed image.
- 6 "full evidence set" job archives only `sbom.cdx.json`, not the provenance or signature.
- 11 table "Version (2026-08-26)": Syft v1.51.0, Grype v0.117.0, Trivy v0.74.0. The page anchor of 2026-11-25 says v1.57.2, v0.122.1, v0.76.2.

## disaster_recovery_and_resilience/disaster_recovery_and_resilience.md

### Clips

**failover-waits-for-check-and-ttl** (A)
- Place: 4 "Decoding RTO and RPO", 10 pitfall 3
- Idea: the DNS record moves after 90 s, but a client keeps the old answer until its cache expires.
- Rests on: "Route53 deciding to serve the failover record does nothing for a client that cached the old answer."
- Steps: 1 client caches primary address, TTL 3600. 2 region dies. 3 three checks fail, 90 s. 4 Route53 now answers DR. 5 client still calls the dead one. 6 cache ends at 3690 s, client moves.
- Numbers: 30 s x 3, 3600, 3690 s, 61.5 min, target 3 min.
- Diagram: adds to the 5 sequence.
- Same idea: a B entry of this name is in another list. One clip.

**two-zones-must-already-hold-three** (A)
- Place: 6 "Zonal shift", 12
- Idea: a shift moves traffic at once, so the other zones need the room before it happens.
- Rests on: "zonal shift and autoshift do not wait for Auto Scaling"
- Steps: 1 three zones with load bars at 67% of size. 2 one zone turns sick. 3 shift moves its traffic. 4 two bars reach 100%, hold. 5 replay with bars at 90%. 6 both overflow before new instances boot.
- Numbers: 3 AZs, 150%, 67%.
- Diagram: none for this.

Uses a clip of another page
- **async-failover-loses-commits** (other list) at 4 RPO.
- **old-leader-without-majority** (other list) at 6 failback and 10 split-brain.
- **old-connection-stays-on-the-dead-region** (this list) at 6 long-lived connections.
- **last-write-wins-clock-skew** (other list) at 12 DynamoDB MREC.

B clips
- **recovery-time-adds-step-by-step** (B): detect 90, promote 60, scale 30, only the biggest bar matters.

### Stills

- none.

### Page faults

- 5 diagram and 11 table: S3 CRR "under 15min p99.99". Anchor, 6 and 12: 99.9% of objects within 15 minutes.
- 8 table: Warm Standby "~2-3x", Active/Active "~2x+ full". The scaled-down copy costs more than the full one.
- 4: RTO chain has "scale ASG from 2 to 20 nodes = 30 s". 5 timeline scales from t~120 s to t~180 s, 60 s.
- 14: RPO 0 mandate met by "Aurora Global Database (RPO <1s ...) with sync multi-AZ". Multi-AZ does not survive a region loss. The measured "RPO 0" comes from a switchover, which 6 says is RPO 0 by design. It says nothing about an outage.
- 14: mandate "RPO 0", then the 500 ms lag alert is "half the RPO budget".
- 4: ALB alias "deleting the term entirely". The same sentence says it resolves against short TTLs, so the term shrinks and stays.
- 5 timeline: Route53 health checks lead to the Aurora promotion with no actor. A Route53 record change does not promote a database.

## event_streaming_operations/event_streaming_operations.md

### Clips

**backlog-drains-only-on-the-surplus** (A)
- Place: 6.3 "what 500,000 lag means"
- Idea: a backlog shrinks only by what the group reads above what still arrives.
- Rests on: "Doubling consumer capacity does not halve the recovery time"
- Steps: 1 log fills at 50,000/s, group reads the same. 2 group stops 4 hours, pile grows. 3 restart at 50,000, pile stays. 4 at 60,000, 20 hours. 5 at 100,000, 4 hours.
- Numbers: 720,000,000, 10,000 and 50,000 surplus, 20 h, 4 h.
- Diagram: none for this.

**new-partitions-send-the-key-elsewhere** (A)
- Place: 14 "Fix 1", 6.2
- Idea: after partitions grow, a key lands on a new line while its older events still wait on the old one.
- Rests on: "Increasing partitions is safe for throughput but changes key->partition mapping."
- Steps: 1 key K, 8 lines, events queue on line 3. 2 count goes to 36. 3 next event of K goes to line 20. 4 line 20 is empty, event is read at once. 5 older events on line 3 still wait. 6 order for K broken.
- Numbers: 8, 36.
- Diagram: none for this.

Uses a clip of another page
- **rebalance-stops-the-group** (`hld` list) at 4 and Pitfall 3.
- **more-consumers-than-partitions** (`hld` list) at 14 incident 1.
- **slow-copy-leaves-the-group** (`hld` list) at 3 and Pitfall 1 (`min.insync.replicas`).
- **oldest-record-races-retention** (this list) at 5 retention edge.

B clips
- **unthrottled-move-fills-the-nic** (B): 2 TB at 50 MB/s is 11 h, at line rate clients starve.
- **drained-disk-refills-until-cordoned** (B): new partitions pick the emptiest directory.

### Stills

- none.

### Page faults

- 5 diagram moves "cold segments over 6h old" from 2 TB brokers. 6.2: a 6h window needs 4.32 TB per broker, 2 TB holds 2.78 h.
- 6.3 alert comment: "lag rising for 10m AND projected to exceed retention". The expression is only `> 500000`.
- 6.2: at 3x load 36 partitions are "2x over" the ceiling and partition-bound. 14: 36 partitions held lag under 30 s at 3x. May be two different topics, the page does not say.
- 14 commands name `prod-kafka-0`. 6.1 names the node pool `broker`, so pods are `prod-broker-0`. needs source.
- 14: a cap above 36 "would let KEDA spin up pods that get no partition". The KEDA Kafka scaler may cap at partition count by default. needs source.

## gcp_and_azure_essentials/gcp_and_azure_essentials.md

### Clips

**overlapping-requests-share-one-bill** (A)
- Place: 6 "Cloud Run cost and concurrency"
- Idea: the instance is billed for time it is busy, not for each request in it.
- Rests on: "An instance is billed once while it serves any number of requests"
- Steps: 1 one request, one instance, billed bar runs. 2 concurrency 1: twenty requests, twenty bars. 3 requests slide into one instance. 4 one bar, twenty waits inside. 5 totals: 2,000,000 vs 100,000 seconds. 6 CPU work instead: each request slows.
- Numbers: 200 ms, 20 in flight, $54.50 vs $6.53.
- Diagram: none for this.

Uses a clip of another page
- **pods-eat-the-subnet-before-the-cpu** (other list) at 6 pod range.

B clips
- **perimeter-blocks-a-valid-key** (B): IAM says yes, the perimeter says no. The 4/6 diagram shows it.
- **lower-grant-cannot-take-away** (B): Editor on the folder flows past a narrow grant on the project.
- **owner-is-still-denied-by-policy** (B): request passes RBAC, then fails the Policy gate.

### Stills

- 6 GKE pod range: a /16 bar cut into 256 slabs of /24, one per node, each node using at most 110 of 256. Below, /26 slabs give 1,024.
- 6 Shared VPC: host project with VPC and two subnets, two service projects, each attached to one subnet; network team owns routes, firewall, NAT.
- 6 Azure Policy vs RBAC: one create request through two gates, deny by default then allow by default.

### Page faults

- 14 BROKEN lists "VPC per region" on Azure as a mistake with "mismatched networking". 3 says "AWS/Azure VNets are regional", so a VNet per region is right on Azure.
- 14 moves Aurora to "Azure SQL (== Aurora)" "without rewriting the app" and "with unchanged container images". Azure SQL is SQL Server, Aurora is MySQL or PostgreSQL.
- Q workload identity says "All three (IRSA, Workload Identity)" and names two.
- Q broad grant at a Folder: offers "IAM Conditions" as a way to override an inherited grant. A condition only narrows the binding it is on. needs source.
- 5 anchor lists "A5X (Vera Rubin)" for GCP, table row "Current GPU VMs" omits it.

## gitops_argocd_flux/environment_promotion.md

### Clips

**copied-folder-takes-stage-settings-to-prod** (A)
- Place: 6 "The broken promotion everyone writes first", 14 (eleven hours)
- Idea: a folder copy moves the image and the settings, and every health check stays green.
- Rests on: "Every GitOps health check was green for eleven hours."
- Steps: 1 stage and prod folders: digest, replicas, endpoint. 2 copies for two years differ only in replicas. 3 someone points stage at a test fraud service. 4 copy whole folder. 5 prod gets the test endpoint. 6 sync green, pods healthy. 7 go back: copy only the digest line.
- Numbers: 11 hours, replicas 3 and 30.
- Diagram: adds motion to the ASCII two-axis drawing in 5.

Uses a clip of another page
- **tag-moves-digest-stays** (this list) at 10 and Q tag.
- **hand-edit-is-put-back** (this list) at 6 rollback with `kubectl rollout undo`.

B clips
- **sidecar-promoted-alone** (B): app and sidecar move on two timers, prod runs a pair no stage ran.
- **freight-waits-for-each-stage** (B): the set moves only after the stage before marks it verified. The 5 diagram shows it.

### Stills

- none.

### Page faults

- Anchor: "Flux v2.10.1 ... is current". 4, 7, 11 say "2.9 line". Anchor: "Argo CD 3.6.x is current", 11 says "3.5.x current".
- 6: "The digest check on line 8". In the FIXED script it is line 10.
- 14 "What they would do differently": "the two-line digest check was the fix" for the incident. The incident was a folder copy, which a digest check does not stop.
- 14: the shared workflow does "exactly two things" and then lists four.
- 6: 10 readings 3 minutes apart span 27 minutes, comment says 30. Small.

## gitops_argocd_flux/gitops_argocd_flux.md

### Clips

**hand-edit-is-put-back** (A)
- Place: 10 Pitfall 1 (also 6 "Drift detection and self-heal", 14)
- Idea: a fix typed into the cluster lasts only until the agent compares it with Git again.
- Rests on: "ArgoCD sees drift (Git says 3) and REVERTS to 3 on the next sync"
- Steps: 1 Git says 3, cluster runs 3. 2 load rises, engineer scales to 10. 3 load is served. 4 agent compares: 10 against 3. 5 back to 3, fire again. 6 engineer commits 10 to Git. 7 agent applies, 10 stays.
- Numbers: 3 and 10.
- Diagram: adds motion to the drift sequence diagram in 6.

Uses a clip of another page
- **tag-moves-digest-stays** (this list) at 6 OCI source.
- **prune-takes-the-copied-claim** (this list) for Pitfall 3 and Q prune.
- **self-heal-fights-the-autoscaler** (this list) at Tradeoffs self-heal.

B clips
- **push-waits-for-two-clocks** (B): 6 "two intervals". Do not make before the fault below is checked.
- **one-line-change-hides-forty** (B): one values line renders into forty changed lines in the cluster.
- **one-file-adds-a-whole-app** (B): commit a child Application, root creates it.

### Stills

- 6 retry: tries at 5, 10, 20, 40, 80 s gaps on a time line, then give up.

### Page faults

- 6 "Decoding the two intervals": worst case is the sum of both, 6:00. Flux starts a Kustomization when its source gets a new revision, so the 5m apply interval does not add. needs source. Q polling repeats it.
- 14 YAML comment "drift is impossible" against 6 "the window in which an out-of-band change is live".
- Q retry: says Argo CD "marks the Application degraded". A failed retry fails the sync operation, health is separate. needs source.

## helm_and_package_management/helm_and_package_management.md

### Clips

**new-config-hash-rolls-the-pods** (A)
- Place: 6 "content-hash name suffixes", "The rollout chain", 10 Pitfall 5
- Idea: a config edit restarts nothing until the config's name, and so the pod template, changes.
- Rests on: "The content changes, so the hash changes, so the ConfigMap gets a new name."
- Steps: 1 pods read web-config at start. 2 edit LOG_LEVEL in place. 3 nothing rolls, old value stays. 4 with a hash, edit makes a second object. 5 template now names it. 6 pods replaced one by one. 7 old object stays for undo.
- Numbers: none, names are `web-config-<hash>`.
- Diagram: none for this.

**hook-waits-for-a-secret-that-comes-later** (A)
- Place: 10 Pitfall 4, 6 "Helm hooks"
- Idea: hooks run before the normal resources, so a Job can wait for a thing Helm has not made yet.
- Rests on: "`pre-install` hooks run after rendering but before Helm creates any of the release's normal resources"
- Steps: 1 chart holds Secret and migrate Job hook. 2 staging: Secret already there, Job runs. 3 new namespace: hook starts first. 4 Job waits in CreateContainerConfigError. 5 timeout, install fails. 6 make Secret a hook at weight -10. 7 it is made first, Job at -5 runs.
- Numbers: -10, -5.
- Diagram: none.

Uses a clip of another page
- **fix-reaches-one-copy-of-three** (other list) shows the same copy drift as 14.

B clips
- **upgrade-leaves-the-old-crd** (B): templates move to version 2, the CRD stays at install time.
- **failed-upgrade-is-half-applied** (B): some objects new, some old, the flag puts all back.

### Stills

- 6 "release history size": one bar, 720 KiB to 960 KiB after base64, cap at 1,024; 800 gives 1,067.
- Q values precedence: stack of layers, chart defaults, -f left to right, --set on top.

### Page faults

- 2, 5, Q release: `helm rollback` and upgrade are called "atomic". A release is many API calls, and 10 Pitfall 2 shows a half-applied one. needs source.

## incident_management_and_oncall/incident_management_and_oncall.md

### Clips

Uses a clip of another page
- **page-climbs-until-an-ack** (this list, incident response) at 6 "Escalation policy as code".
- **budget-drains-by-incidents** (this list) at 6 "MTTD / MTTR math".

B clips
- **three-fixes-collide** (B): no commander, three people restart and edit at once, nobody knows what helped (14).

### Stills

- 4 "Walk one example": one time line 14:02 to 14:40 with the marks 14:09, 14:11, 14:14, 14:23 and three brackets: 21, 31, 38 minutes. The 4 diagram has no times.
- 6 "Two ways to count bad": two bars against 43.2 minutes, 38 by time and 1.6 by failed requests.

### Page faults

- 14 "Walk one example": before column 12 + about 0 + about 90 + 0.5 = 102.5 min, total says about 120.
- 6 and 14 are the same payments v2.7.0 outage. 6: MTTD 7m, 38 min, burn-rate page. 14: MTTD 12 min, about 2 hours, vague HighErrorRate page.
- 4 diagram puts MTTR on the edge from "Acknowledged" to "Resolved". The table says MTTR = resolved - detected. Q "segments of one timeline" repeats the diagram's form.
- 6 "Escalation policy" diagram note: "an unanswered page is never silently dropped". The walk ends "t = 30 min no ack -> policy exhausted".
- 10 Pitfall 1, 6: rollback restores service "in ~30s". 6 postmortem: rollback 14:23, resolved 14:40, 17 minutes.

## infrastructure_as_code_terraform/infrastructure_as_code_terraform.md

### Clips

**list-index-shifts-the-neighbours** (A)
- Place: 6 "`count` vs `for_each`", 10 Pitfall 3
- Idea: count keys by position, so a name taken from the middle of a list slides every later one into another slot.
- Rests on: "removing the middle element re-indexes the rest"
- Steps: 1 list api, worker, cron fills slots 0, 1, 2. 2 remove worker. 3 cron slides to slot 1. 4 slot 1 is rebuilt as cron, slot 2 destroyed. 5 rewind with keys. 6 only worker goes, the other two stay.
- Numbers: 3 instances, N-1-k.
- Diagram: adds motion to the count and for_each flowchart. Draw each instance with a name taken from the list, see the first fault.

**rename-reads-as-destroy-and-create** (A)
- Place: Q "wants to destroy and recreate a resource you only renamed"
- Idea: state knows a resource by its address, so a new label looks like one gone and one new.
- Rests on: "Terraform tracks resources by their address in state"
- Steps: 1 state links aws_instance.web to a real server. 2 rename block to frontend. 3 plan: web has no config, frontend has no state. 4 plan says destroy and create. 5 add a `moved` block. 6 the link is relabelled. 7 plan says no change, same server.
- Numbers: none.
- Diagram: none.

**two-laptops-two-states** (A)
- Place: 14 scenario, 10 Pitfall 1
- Idea: two copies of the state each know only half of what was built, so the next apply builds twice and forgets.
- Rests on: "their local states diverge, and the next apply orphans a NAT gateway and double-creates a load balancer"
- Steps: 1 one state file, two laptop copies. 2 engineer A creates a NAT gateway. 3 engineer B creates a load balancer. 4 one file overwrites the other in Dropbox. 5 the gateway has no owner. 6 next apply builds a second load balancer or gateway. 7 one shared state with a lock: B reads A's result.
- Numbers: none.
- Diagram: none for the broken case.

Uses a clip of another page
- **dead-run-leaves-the-lock** (this list) at 5 lock sequence.

B clips
- **replace-takes-the-database** (B): one added attribute turns ~ into -/+, `prevent_destroy` stops it.
- **secret-written-or-passed-through** (B): a plain password lands in state, a write-only one passes by.

### Stills

- 6 "cidrsubnet": a /16 bar cut into 256 /24 blocks, block 1 marked.
- 6 "~>" table: a version line with the two ranges of `~> 6.57` and `~> 6.57.1`.

### Page faults

- 6, 10 Pitfall 3: `count = 3` with one AMI cannot "delete node[1]". Lowering count to 2 destroys only node[2]. The shift happens only when count.index picks from a list. The collateral formula and "rebuilds a single innocent node" rest on this.
- 5 sequence and caption, 10 FIX comment, Q remote state: the second apply "waits". `-lock-timeout` is 0s by default, so it fails at once. needs source.
- 7 "with S3 + DynamoDB per account", 4 table says DynamoDB locking is deprecated.

## kubernetes_architecture/cluster_lifecycle_and_fleet_upgrades.md

### Clips

Uses a clip of another page
- **control-plane-waits-for-old-kubelets** (this list) at 5 upgrade order and 14.
- **budget-at-zero-stalls-the-drain** (this list) at 6 step 4 and Pitfall 2.
- **bad-change-stops-at-four-clusters** (this list) for the waves in 5.

B clips
- **surge-node-has-nowhere-to-launch** (B): 16 of 16 reserved nodes, surge waits for a 17th, drain-first goes to 15 and back.
- **applies-fail-the-morning-after** (B): upgrade succeeds, next apply of the old API version is refused (Pitfall 1).
- **uncordon-takes-you-back** (B): blue-green pool, old nodes stay cordoned until trusted.

### Stills

- 4 "Node pool upgrade strategies": node count over time for surge (N+1), drain-first (N-1), blue-green (2N).
- 14 arithmetic: two plans as version ladders, 120 node-pool drains against 40.

### Page faults

- 10 Pitfall 1 FIX "block the upgrade on three clean checks": `aws eks list-insights` only lists, it never fails the script.
- 14 FIX "gates first": the metric grep ends with `|| true` and `list-insights` only lists, so two of four gates block nothing.
- 10 Pitfall 5 heading "two years behind", text "eight minors". 2 says two years is six minors.

## kubernetes_architecture/kubernetes_architecture.md

### Clips

**one-apply-passes-through-five-loops** (A)
- Place: 5 sequence diagram, Q "what happens when you kubectl apply"
- Idea: no part calls another, each one sees a change in the store and makes the next object.
- Rests on: "no controller ever calls another directly"
- Steps: 1 apply reaches the API server, Deployment stored. 2 Deployment loop makes a ReplicaSet. 3 ReplicaSet loop makes three Pending pods. 4 scheduler writes a node name. 5 kubelet starts the containers. 6 status says Ready. 7 endpoint loop adds the IPs.
- Numbers: 3 replicas.
- Diagram: moving form of the sequence diagram.

**lost-event-still-converges** (A)
- Place: 2 Mental model, 6 reconciliation loop, Q "level-triggered"
- Idea: a controller that reads the current state fixes a change whose event it never saw.
- Rests on: "which is why it self-heals after missed events, restarts, and partial failures"
- Steps: 1 wants 3, has 3. 2 controller goes down. 3 a pod dies, event is lost. 4 controller returns. 5 event-only design: still 2. 6 state design: reads 3 and 2. 7 starts one.
- Numbers: 3.
- Diagram: none for the contrast.

**resume-point-ages-out-of-history** (A)
- Place: 6 "resourceVersion, watch resume and 410 Gone"
- Idea: a watch can resume only while the server still holds what came after its last number.
- Rests on: "Step 3 only works while the server still has the history after that RV."
- Steps: 1 list gives 9041. 2 watch gets events to 9120. 3 link drops. 4 writes go on, history window slides past 9120. 5 resume is refused with 410. 6 cache cleared, list again, 9874. 7 bookmarks: number moves while quiet, resume works.
- Numbers: 9041, 9120, 9874, 5 minutes.
- Diagram: adds the sliding window to the 6 sequence diagram.

**dead-history-fills-the-database** (A)
- Place: 6 "etcd defrag/compaction runbook", Q NOSPACE
- Idea: old versions fill the quota, writes stop, and space returns only after compact, defrag, and disarm in turn.
- Rests on: "the file will not shrink from compaction alone"
- Steps: 1 live keys, each write adds a version. 2 file nears 2 GiB. 3 alarm: writes refused, healing too. 4 compact: versions gone, file same size. 5 defrag: file shrinks. 6 alarm still on. 7 disarm, writes return.
- Numbers: 2 GiB, 8 GiB.
- Diagram: adds to the two-state diagram.

Uses a clip of another page
- **old-leader-without-majority** (other list) at 4 quorum.
- **parallel-defrag-loses-quorum** (this list) at 6 step 2.

B clips
- **relists-pile-up-in-memory** (B): whole lists build in RAM, streaming holds one object each.
- **cache-waits-for-the-etcd-revision** (B): ask revision, wait until cache has it, answer. The 6 diagram shows it.
- **loud-client-waits-in-its-own-queue** (B): APF, one level fills, the control loops keep moving.
- **deleted-mirror-pod-comes-back** (B): static pod keeps running after kubectl delete.
- **dead-apiservice-holds-the-namespace** (B): delete waits on one group that does not answer.

### Stills

- 4 quorum: five members, two groups of three that share one member.

### Page faults

- 14: a patch that changes nothing is said to mint a new etcd revision. The API server does not write an unchanged object. needs source. The "7,200,000 writes an hour" sum rests on it.
- 14: the loop is called 2,000 writes a second. client-go's default client limit (5 QPS) is far below that. needs source.
- 6 APF: the cap is "proportional to the share, not to idle capacity". APF lends idle seats between levels. needs source.
- 5 caption "Seven independent reconciliation loops": the diagram has five (two controllers, scheduler, kubelet, EndpointSlice).
- 6 caption "five checks - two of them gates that can reject it": authentication, authorization, schema and validating admission all reject.
- 4 "quorum loss: etcd goes read-only". Without quorum, linearizable reads fail too. needs source.

## kubernetes_networking/cilium_and_ebpf_dataplane.md

### Clips

**rollout-changes-every-address-rule-holds** (A)
- Place: 2 Key insight, 6 "Identity", Q identity-based policy
- Idea: a rule written on addresses dies at each rollout, a rule written on a number made from labels does not care.
- Rests on: "a rolling deploy that replaces every Pod IP in a namespace changes nothing about the policy state"
- Steps: 1 gateway may call three checkout pods. 2 one rule lists addresses, one names identity 12457. 3 rollout: new addresses. 4 address rule blocks. 5 identity rule passes, map gains new rows. 6 scale to 300, same identity.
- Numbers: 12457, 3 and 300.
- Diagram: none.

**full-nat-table-forgets-without-a-word** (A)
- Place: 6 "maps, and why their sizing", 10 "conntrack map that evicts"
- Idea: a full table drops its oldest entry to take a new one, so an old quiet connection loses its way back and nothing is logged.
- Rests on: "it *evicts the oldest entry*"
- Steps: 1 table with a few slots, one old idle connection. 2 new connections fill it. 3 one more arrives. 4 oldest entry falls out. 5 no error. 6 old connection's reply arrives, no match. 7 it hangs. 8 bigger table, entry stays.
- Numbers: none; the NAT table is at most two thirds of conntrack.
- Diagram: none.

**name-rule-needs-to-see-the-dns-answer** (A)
- Place: 6 toFQDNs, 10, 14 pitfall
- Idea: the rule allows addresses, and it only learns them by watching the DNS answer go by.
- Rests on: "Without it there is no observed answer, so no ipcache entry, so no match."
- Steps: 1 rule says allow api.stripe.com. 2 table of allowed addresses is empty. 3 pod asks DNS, answer passes unseen. 4 pod calls the address, dropped. 5 add the DNS rule. 6 proxy sees the answer, writes the address. 7 call passes.
- Numbers: none.
- Diagram: none.

**slow-rewrite-leaves-a-stale-table** (A)
- Place: 14 "What was actually happening"
- Idea: when rewriting the whole rule set takes longer than changes arrive, nodes send packets to pods that are gone.
- Rests on: "some nodes were running a *stale* Service table for tens of seconds"
- Steps: 1 short rule list, rewrite is quick. 2 list grows to 6,000 services. 3 a pod is removed. 4 rewrite still running, more changes queue. 5 packet goes to the gone pod, times out. 6 one-entry map update instead: table right at once.
- Numbers: 400 nodes, 6,000 services, tens of seconds.
- Diagram: none.

B clips
- **walk-the-chain-or-look-it-up** (B): 5 ASCII bars show it.
- **rewrite-once-at-connect** (B): the address is changed at connect, no later packet is touched. The 5 sequence shows it.
- **web-rule-detours-through-a-proxy** (B): an L7 rule pulls the flow out of the kernel to Envoy and back.

### Stills

- 4 "Where the programs attach": a packet path NIC, XDP, sk_buff, tc/tcx, pod, with the socket hook at connect.

### Page faults

- 6 "a policy written against the old one no longer selects those Pods" after adding a label. Label selectors match a subset, so it still selects them. 10 says both that the `app=checkout` policy still selects them and that others do not.
- 1, 2, 5, 8: iptables mode evaluates the Service chain "per packet". With conntrack only the first packet of a connection walks the nat rules. needs source.

## kubernetes_networking/ipv6_and_dual_stack.md

### Clips

- none of strength A. The page is address plans and settings; the one call path has a sequence diagram.

B clips
- **dns-invents-an-ipv6-answer** (B): DNS64 makes a `64:ff9b::` address, NAT gateway turns it back into IPv4. The 5 sequence shows it.
- **aaaa-record-before-the-app-listens** (B): Service goes dual-stack, IPv6 clients reach a port that only hears IPv4.

### Stills

- 5 caption and Q "EKS IPv6 Pod": two exits from one EKS pod, IPv4 rewritten to the node address, IPv6 keeps its own.

### Page faults

- 6 "a route or firewall rule can match a whole tier with one prefix". With one /64 each for public, app and data (`1a00`, `1a01`, `1a02`) a tier across two zones needs values that sit side by side; the 5 diagram gives `1a01` and `1a02` to the private subnets of two zones, which no prefix covers without `1a00` too.

## kubernetes_networking/kubernetes_networking.md

### Clips

**zone-preference-overloads-the-lone-pod** (A)
- Place: 6 trafficDistribution, 10 pitfall 3, Q PreferSameZone
- Idea: keeping traffic inside a zone saves money and loads the zone with one pod three times as hard.
- Rests on: "With `trafficDistribution: PreferSameZone` and clients spread evenly, each lone pod takes all traffic from its zone's clients, about three times the load of each pod in the busy zone."
- Steps: 1 three zones, pods 3, 1, 1, equal clients. 2 even spread: all pods share, calls cross zones. 3 switch on same zone. 4 crossing stops. 5 lone pods turn red. 6 spread pods 2, 2, 2 and load evens.
- Numbers: 3/1/1, three times; 0.02 USD a GB, about 1,333 USD a month.
- Diagram: none.

**deny-all-breaks-name-lookup** (A)
- Place: 10 pitfall 2, 14 case study
- Idea: an outbound deny also cuts name lookup, and cached answers make the break look random before it is total.
- Rests on: "the outage looked intermittent only because cached DNS answers kept some calls alive briefly"
- Steps: 1 pods look up names and call. 2 deny-all applied. 3 lookups blocked. 4 pods with a cached answer still call. 5 caches expire one by one. 6 all calls fail. 7 allow port 53, calls return.
- Numbers: port 53.
- Diagram: adds time to the 14 flow.

Uses a clip of another page
- **idempotency-key-retry** (`hld/api_design`) at 6 Gateway retries, a POST that had committed is sent again.

B clips
- **name-tries-every-suffix-first** (B): three misses before the real lookup. The 6 sequence shows it.
- **first-policy-flips-a-pod-to-deny** (B): the 5 before and after diagram shows it.
- **ready-pods-join-old-ones-leave** (B): the endpoint list during a rolling update.
- **pods-eat-the-subnet-before-the-cpu** (B): idle nodes, no address left in a /24.

### Stills

- 7 prefix delegation: a /24 cut into sixteen /28 blocks, with the reserved addresses marked.

### Page faults

- 7 "holds only `251 // 16 = 15` whole `/28` prefixes". A /28 starts on a multiple of 16, so a /24 has 16 blocks; the first and last hold reserved addresses, which leaves 14.
- 10 pitfall 4 "4 to 5 failed lookups each" against 6 and Q ndots: three failed, then the real one.
- 14: "resolution and inter-service calls recovered immediately once DNS egress was allowed", but egress stays denied for all calls except DNS and api to db.

## kubernetes_operators_and_crds/kubernetes_operators_and_crds.md

### Clips

**old-client-write-drops-the-new-field** (A)
- Place: 6 "Conversion webhooks: hub and spoke"
- Idea: a field that the old version cannot carry is lost on one read and write, unless it rides in an annotation.
- Rests on: "Without the annotation, `retentionDays` is lost on that round trip, because `v1` has no field to carry it."
- Steps: 1 stored v2 object has retentionDays 30. 2 old client reads it as v1: field gone. 3 changes replicas. 4 writes back. 5 stored object has no retention. 6 again with annotation: 30 travels along. 7 written back, 30 restored.
- Numbers: 30, replicas 3.
- Diagram: adds a hub and two spokes.

**stale-ready-answers-for-the-old-spec** (A)
- Place: 6 "Status conditions and observedGeneration", Q kubectl wait
- Idea: just after an edit the status still says Ready about the old spec, and a generation number is what exposes it.
- Rests on: "An operator that never sets either field gets no such protection, and `kubectl wait` returns at once on the stale `True`."
- Steps: 1 generation 1, Ready True. 2 spec edited: generation 2. 3 wait asks, sees True, returns. 4 rollout not started. 5 again with observedGeneration 1 on the condition. 6 wait holds. 7 operator writes 2, wait returns.
- Numbers: generations 1 and 2.
- Diagram: none.

**old-versions-stay-on-disk-after-the-switch** (A)
- Place: 6 "Change the storage version", 10 pitfall 4
- Idea: moving the storage flag changes new writes only, so old objects must be rewritten before the old version can go.
- Rests on: "Objects already in etcd stay encoded as `v1` until something rewrites them"
- Steps: 1 four objects stored as v1. 2 storage moves to v2. 3 one new write is v2, three stay v1. 4 removing v1 is refused. 5 migration rewrites each. 6 stored list shows only v2. 7 v1 removed.
- Numbers: none.
- Diagram: none.

**three-ways-to-delete-a-parent** (A)
- Place: 6 "Garbage collection"
- Idea: the policy decides whether the parent goes first, goes last, or goes alone.
- Rests on: "When the owner is deleted, the client's `propagationPolicy` decides what happens to the children:"
- Steps: 1 one parent, three children. 2 Background: parent gone, children follow. 3 reset. Foreground: parent stays marked. 4 children go, then parent. 5 reset. Orphan: links cut. 6 parent goes, children stay.
- Numbers: none.
- Diagram: adds to the table.

Uses a clip of another page
- **dead-webhook-blocks-every-write** (this list) at 10 pitfall 5.
- **lost-event-still-converges** (this list) at 10 pitfall 3 and 14.
- **second-run-changes-nothing-or-appends-again** (this list) at 6 "Idempotency".

B clips
- **finalizer-holds-the-object-until-cleanup** (B): the 6 state diagram shows it.
- **child-in-another-namespace-keeps-vanishing** (B): delete and recreate in a loop.
- **apply-leaves-the-other-writers-fields** (B): whole-object Update overwrites the HPA count, apply does not.
- **dead-converter-blinds-old-clients** (B): stored version works, other versions fail.

### Stills

- 6 conversion: v1 and v3 joined through the v2 hub, against every pair.

### Page faults

- 10 pitfall 3, 12 and 14: "a controller restart replays no events". An informer's first list sends an add for every object. 14 also says the fixed operator "re-reconciles every `Database` on startup". needs source.
- 5 reconcile diagram: "CR exists? no, deleted" leads to "Finalizer cleanup". A finalizer keeps the object in place; cleanup runs while it exists with a deletion time, as the 6 code does.
- 6 finalizer code: the result of `deleteBackups` is not checked, so the finalizer is removed when cleanup fails.
- 6 and 10: "every loop -> another CronJob". A second create with the same name is refused; copies need a new name each time. doubt.

## kubernetes_scheduling_and_autoscaling/device_scheduling_and_dra.md

### Clips

**second-cycle-sees-the-device-already-held** (A)
- Place: 6 "Where it runs inside the scheduler", Q Reserve against Filter
- Idea: a device is free in the store until the write lands, so the scheduler keeps its own note of what it has just given away.
- Rests on: "Reserve closes that window by recording the in-flight allocation locally, so subsequent cycles see the device as taken before PreBind makes it durable."
- Steps: 1 one free device, pods A and B wait. 2 A passes Filter. 3 write not sent yet. 4 without a note: B passes too, two owners. 5 again: A reserves in memory. 6 B sees it taken. 7 PreBind writes, B stays Pending.
- Numbers: one device.
- Diagram: adds the second pod to the 5 sequence.

Uses a clip of another page
- **count-binds-before-the-card-is-known** (this list) at 1 and 14. This page owns it.

B clips
- **bare-claim-keeps-the-card-after-the-pod** (B, doubt, see faults): a hand-written claim stays allocated.
- **first-choice-full-so-take-the-next** (B): firstAvailable tries in order, no scoring.
- **eight-cards-must-share-one-domain** (B): a set split over two NVLink domains is refused.
- **taint-one-card-not-the-node** (B): seven cards keep working.
- **old-requests-served-from-new-inventory** (B): the extended resource bridge.

### Stills

- 1 table: storage and device objects side by side as two chains of four.
- 14 leak sum: 96 cards, 66 allocated, 60 with a pod.

### Page faults

- 10 and 14: a bare ResourceClaim "leaves `status.allocation` intact" after its pod goes. The claim controller is thought to clear the allocation when `reservedFor` empties. needs source. The whole leak story rests on it.
- 6 and 14: `memory >= 80Gi` for 80 GB cards. NVML reports about 81,559 MiB on an H100 80GB, which is under 80 Gi (81,920 MiB), so no card matches. needs source.
- 14 phases 1 and 3: the device plugin and the DRA driver both hand out the same cards. Two allocators can give one card twice. needs source.
- 14 phase 3: the bridge works "when the DeviceClass opts in", but neither DeviceClass sets an extended resource name.

## kubernetes_scheduling_and_autoscaling/kubernetes_scheduling_and_autoscaling.md

### Clips

**requests-fill-the-node-while-cpu-sits-idle** (A)
- Place: 14 "Where the 80-to-40 node count comes from", 2 "Key insight"
- Idea: the scheduler counts what was asked, so a node is full on paper with most of its CPU idle.
- Rests on: "A node holds as many pods as its *tightest* resource allows, and the scheduler measures that against what you asked for, never against what you use."
- Steps: 1 node with 8000m. 2 pods ask 1000m, use 250m. 3 eight fill the book, a ninth waits. 4 use bar at 25%. 5 a new node is added. 6 requests cut to 300m. 7 26 fit, use 81%. 8 memory never binds.
- Numbers: 8000m, 1000m, 250m, 300m, 8 and 26, 25% and 81%.
- Diagram: adds to the 14 cost flow.

Uses a clip of another page
- **half-placed-jobs-wait-for-each-other** (this list) at 4 gang scheduling.
- **drain-takes-the-last-replica** (this list) at 10 pitfall 3 and 14.
- **budget-at-zero-stalls-the-drain** (this list) at 6 PodDisruptionBudget.
- **quota-used-up-then-wait** (another list) at 6 "cgroup quota over period".

B clips
- **small-wobble-is-ignored** (B): ratio inside 0.9 to 1.1 writes nothing. The 6 table shows it.
- **nothing-to-measure-at-zero-pods** (B): a CPU metric cannot wake a workload with no pod.
- **queue-grows-past-the-replica-cap** (B): 50 workers hold 1,000 messages, beyond that only age rises.
- **second-job-shrinks-under-the-autoscaler** (B): VPA moves the request that HPA divides by.
- **taint-repels-toleration-only-permits** (B): 6 taints. Without affinity the GPU pod may land elsewhere.

### Stills

- none.

### Page faults

- 4 DeviceClass selector `device.attributes['gpu.vendor'] == 'nvidia'` does not follow the domain form `device.attributes["DOMAIN"].NAME` that the DRA page uses; as written it matches nothing. needs source.
- 4 Pod example has no `metadata` and the KEDA, NodePool, and PDB examples have no names: shape only, doubt.
- 6 "would permit 1 eviction too, and if you ever scale to 2 replicas the percentage form pins `minAvailable` at 1": the sentence starts on `maxUnavailable: "50%"` and then describes `minAvailable: "50%"`. Hard to follow.
- 6 topology spread and 14 fix: `maxSkew: 1` over zones is said to mean "no zone can ever hold more than one extra Pod". Skew is checked only when a pod is placed; deletes and scale-down can leave a larger gap. needs source.

## kubernetes_security/kubernetes_security.md

### Clips

- none of strength A. The escalation, the contained chain, and the request gates already have diagrams.

Uses a clip of another page
- **dead-webhook-blocks-every-write** (this list) at 6 "failurePolicy".

B clips
- **one-control-cuts-one-link** (B): the same break-in, stopped at token, network, and secret. The two 14 diagrams show it.
- **kms-asked-once-not-per-write** (B): v1 calls out on each write, v2 derives keys from one seed.
- **policy-deleted-still-enforced-from-file** (B): a manifest policy survives kubectl delete.
- **token-renews-before-it-ends** (B): the kubelet swaps a token at 80% of its life.

### Stills

- 6 "User namespaces": two columns, UID inside the container against UID on the node, without and with the mapping, two pods in two ranges of 65,536.
- 6 "Admission webhook timeout budgets": a time bar, three mutating calls end to end (30 s), three validating calls stacked (10 s).

### Page faults

- 6 `etcdctl get ... # base64 -> plaintext` and 10, 12 "base64-encoded" in etcd. The API server stores the object with raw bytes; base64 is the form in API JSON and YAML. needs source.
- 4 and 10 pitfall 2: Restricted is said to enforce a read-only root filesystem. The Restricted profile does not check `readOnlyRootFilesystem`. needs source.
- 6 "KMS v1 ... needed a configurable DEK cache (`cacheSize`) just to keep write latency" bounded, with a fresh key on each write. A cache of keys helps reads, not a key that is new each time. needs source.
- 14 fix comment 3 "default-deny egress": the YAML has a namespace label only, no NetworkPolicy.

## kubernetes_security/workload_identity_and_federation.md

### Clips

**cached-token-outlives-its-own-life** (A)
- Place: 6 "Kubernetes primitive", 10 first pitfall, Q 48 minutes
- Idea: the kubelet puts a new token in the file early, and an app that kept the first copy works until that copy runs out.
- Rests on: "A service reads `/var/run/secrets/tokens/sts-token` once at startup. The kubelet rewrites it at 80% of the TTL."
- Steps: 1 file holds token one, app copies it. 2 calls pass. 3 minute 48: file holds token two. 4 app still sends token one, calls still pass. 5 minute 60: token one ends. 6 calls fail. 7 app that reads the file each time goes on.
- Numbers: 3600 s, 48 min (80%), 60 min. The page puts the failure at 48; see faults.
- Diagram: adds to the 5 token time line.

**issuer-down-and-certificates-run-out** (A)
- Place: Q "operational risk", 8 short TTLs, 14 discussion
- Idea: with the issuer down, running workloads carry on until their certificate ends, then stop one by one, and new pods never start.
- Rests on: "already-running workloads keep working until their current SVID expires"
- Steps: 1 four workloads with life bars, renewed in turn. 2 server goes down. 3 a new pod gets nothing. 4 old pods still talk. 5 bars run out one by one. 6 all calls fail. 7 a longer life would have outlasted the outage.
- Numbers: 5 minutes, 10 minutes.
- Diagram: none.

B clips
- **wildcard-subject-lets-every-account-in** (B): StringLike turns one allowed account into all.
- **only-public-keys-cross-the-border** (B): federation bundle exchange. The 5 sequence shows it.
- **handshake-passes-without-permission** (B): AuthorizeAny lets every workload call.
- **one-shared-key-hides-who-called** (B): eleven services, one name in the audit log.

### Stills

- 6 IRSA against Pod Identity: per-cluster trust policies against one principal with associations.
- 6 selectors: what the agent observes, with all selectors ANDed to one SPIFFE ID.

### Page faults

- 10 and Q "48 minutes": "everything works for 48 minutes and then every call fails with an expired-token error". At 48 minutes the file is rewritten; the old token stays valid to 60.
- 14: a compromised sidecar "in the `reporting` namespace" got the settlement identity because selectors did not tell containers apart. The entries used namespace and ServiceAccount selectors, which a `reporting` pod does not match.
- 6 fixed trust policy: "Without the :aud condition, a token minted for any other audience ... is accepted". IAM also checks the audience against the OIDC provider's client ID list. needs source.

## kubernetes_storage_and_state/kubernetes_storage_and_state.md

### Clips

**dead-node-holds-the-disk-for-twelve-minutes** (A)
- Place: 6 "Why a Pod can get stuck on a dead node (RWO)", Q RWO fail to move
- Idea: three timers run one after another before the disk may move, and only a Deployment gets through.
- Rests on: "The delay is a chain of fixed timers, and the `VolumeAttachment` object that records \"this volume is attached to node-A\" is what blocks the new attach"
- Steps: 1 node A dies, disk marked attached to A. 2 about 50 s: node Unknown, tainted. 3 5:50: old Pod marked for deletion, stays Terminating. 4 new Pod on B waits, Multi-Attach error. 5 11:50: force-detach. 6 disk moves to B. 7 StatefulSet lane: name pg-0 is still held, no new Pod.
- Numbers: 50 s, 300 s, 6 min.
- Diagram: replaces the 4-box flowchart.

**taint-on-a-live-node-makes-two-writers** (A)
- Place: 6 "out-of-service taint"
- Idea: the taint moves a disk at once, which is safe for a node that is off and corrupts data on a node that is only cut off.
- Rests on: "Tainting a live node lets two writers mount one volume."
- Steps: 1 pg-0 stuck on a silent node. 2 node is off: taint, Pod force-deleted, disk detaches, pg-0 runs on B. 3 rewind: node only cut off, still writing. 4 taint. 5 B mounts and writes too. 6 data corrupt. 7 rule: prove it is off first.
- Numbers: none.
- Diagram: adds to the taint flowchart.

**disk-is-born-in-the-wrong-zone** (A)
- Place: 6 StorageClass, 10 Pitfall 2
- Idea: whoever chooses first, disk or Pod, fixes the zone for the other.
- Rests on: "The PV is provisioned in AZ 1a before scheduling, but the scheduler later places the Pod on a node in 1b"
- Steps: 1 claim made. 2 Immediate: disk appears in 1a. 3 the only fit node is in 1b. 4 Pod Pending. 5 rewind, WaitForFirstConsumer: no disk yet. 6 scheduler picks 1b. 7 disk appears in 1b.
- Numbers: zones 1a, 1b.
- Diagram: none.

**subpath-file-never-changes** (A)
- Place: 10 Pitfall 5
- Idea: after a ConfigMap edit a directory mount updates, a subPath file stays old, and only restarted Pods pick up the change.
- Rests on: "half the fleet runs the old config after a partial rollout restarted some Pods but not others"
- Steps: 1 two Pods, one ConfigMap. 2 one mounts the directory, one a subPath file. 3 edit. 4 about a minute: directory file changes. 5 subPath file does not. 6 some Pods restart. 7 the fleet is mixed.
- Numbers: kubelet sync 1 m.
- Diagram: none.

**scale-down-then-up-comes-back-empty** (A)
- Place: 10 Pitfall 4, 6 "StatefulSet PVC lifecycle"
- Idea: two delete settings in a row turn a scale-down into data loss.
- Rests on: "so scaling back to 3 starts `pg-2` on an empty volume"
- Steps: 1 three Pods, claims, disks with data. 2 scale to 2. 3 pg-2 stops. 4 claim deleted (whenScaled Delete). 5 disk deleted (reclaim Delete). 6 scale to 3. 7 new claim, empty disk.
- Numbers: 3, 2, 3.
- Diagram: none.

**first-disk-pins-the-pod-where-the-second-will-not-fit** (A)
- Place: 6 "Worked arithmetic", Race 2
- Idea: disks are created one at a time, so the first can lock the Pod to a node with no room for the second.
- Rests on: "volume 2 (50 Gi) cannot fit on B, and volume 1 now pins the Pod to B"
- Steps: 1 nodes A 300, B 120, C 80. 2 Pod wants 100 and 50. 3 lands on B. 4 100 carved, 20 left. 5 50 does not fit. 6 cannot move to A, disk one is on B. 7 Pending for good.
- Numbers: from the page's code block (assumed values).
- Diagram: none.

B clips
- **two-pods-read-the-same-free-space** (B): race 1, the second create fails and retries.
- **deleted-namespace-takes-the-backups** (B): snapshot deletionPolicy Delete against Retain.
- **every-restart-chowns-every-file** (B): fsGroupChangePolicy Always against OnRootMismatch.
- **symlink-swap-mounts-the-host** (B): CVE-2021-25741 race.

### Stills

- 6 snapshots: VolumeSnapshot, VolumeSnapshotContent, VolumeSnapshotClass, the two controllers and the storage backend.
- 6 retention: PVC retention policy, then PV reclaimPolicy; only Delete plus Delete loses the disk.

### Page faults

- 14 says pg-0 "goes Pending" and "Scheduler places pg-0 on a node in 1b". 6 says a StatefulSet Pod on a dead node stays `Terminating` and no second pg-0 is created. A bound zonal PV also stops the scheduler from placing it in 1b, so line 841 "cross-AZ placement is exactly what strands pg-0" is wrong.
- 6 cloning text: "Cross-namespace data movement needs a snapshot or a backup tool". The table below gives Cross-namespace "No" for snapshot restore too.
- 4 quadrant: "ConfigMap/Secret" at [0.55, 0.78] is in "Shared durable storage", but the caption says "only EFS/NFS reaches the top-right quadrant" and the table gives it Pod lifetime.
- 6: snapshot "validating webhook" must be installed. external-snapshotter 8.x dropped that webhook for CRD rules. needs source.
- Pitfall 1 mounts `postgres:18` at `/var/lib/postgresql/data`; the 18 image moved its data path to `/var/lib/postgresql`. needs source.
- 6 timer chain: the 6-minute force-detach may not start while the old Pod object still exists, so a Deployment could stay stuck past 12 minutes. Doubt, needs source.

## kubernetes_workloads_and_objects/kubernetes_workloads_and_objects.md

### Clips

**grace-budget-runs-out** (A)
- Place: 6 "Worked arithmetic: sizing the grace period"
- Idea: preStop and the app drain spend one budget that starts first.
- Rests on: "the **grace-period countdown starts before `preStop` runs**"
- Steps: 1 bar of 30 s. 2 preStop eats 10. 3 a 25 s request needs more than the 20 left. 4 cut at 30. 5 bar of 45 s: fits, with flush. 6 preStop 60 in 45: 2 s extension, kill at 47.
- Numbers: 10, 25, 3, 30, 45, 47.
- Diagram: replaces the code block.

**log-shipper-keeps-the-job-open** (A)
- Place: 10 Pitfall 4, 4 "Containers inside one Pod"
- Idea: a helper that never exits keeps the Job running, and every later run is skipped.
- Rests on: "`concurrencyPolicy: Forbid` then skips every later run"
- Steps: 1 export and shipper run. 2 export exits 0. 3 Pod stays Running. 4 next nights skipped. 5 rewind: shipper as native sidecar. 6 export exits, kubelet stops shipper, Job done.
- Numbers: 03:12, about a week stale.
- Diagram: none.

**one-bad-shard-spends-the-whole-budget** (A)
- Place: 6 "An Indexed Job", Q 32 shards
- Idea: with one shared retry count a single bad shard stops all shards, with a count per index it fails alone.
- Rests on: "so one poisoned shard failing 7 times kills the other 31"
- Steps: 1 32 shards, 8 run. 2 one shard fails again and again. 3 shared counter passes 6. 4 whole Job stops. 5 rewind: counter per shard. 6 shard fails 3 times, marked. 7 31 finish, Job names the bad index.
- Numbers: 32, 8, 6, 2.
- Diagram: none.

Uses a clip of another page
- **keep-serving-until-the-news-arrives** (`backend`, container_and_deployment_patterns) at 6 "Termination, step by step", 14, Q preStop. This page adds N 8 s, preStop 10 s.
- **database-down-restarts-every-pod** (`backend`, same page) at 10 Pitfall 2.

B clips
- **sh-hook-fails-on-distroless** (B): failed preStop kills at once, the drain delay is gone.
- **two-down-loses-the-majority-mid-rollout** (B): maxUnavailable 2 on 3 members.
- **surge-pod-has-nowhere-to-go** (B): maxUnavailable 0 on a full cluster stalls.
- **unready-pod-guards-itself-from-the-drain** (B): IfHealthyBudget. Close to **budget-at-zero-stalls-the-drain** (this list).

### Stills

- 6 percentage rounding: 25% and 0/1 give the same waves at 3 replicas, 2 against 20 waves at 20.
- 6 externalTrafficPolicy Local: a node with 1 Pod and a node with 4 get the same share; client IP kept.

### Page faults

- 5 rolling update diagram: "remove pod c", then "repeat for b, c". c is already gone; it should be a, b.
- 14 broken timeline has "no readiness probe set" and later "t1 readiness probe passes".
- 6: "With a plain `backoffLimit: 6`, the whole 32-shard Job fails after 6 failed Pods anywhere, so one poisoned shard failing 7 times". The Job fails on the 7th failure, past the limit, not after 6.
- 14 calls `maxUnavailable: 25%` the "aggressive rollout" cause, with no replica count; 6 shows that at 3 replicas 25% equals the zero-downtime setting.

## linux_and_os_fundamentals/linux_and_os_fundamentals.md

### Clips

**small-leak-gets-the-big-neighbour-killed** (A)
- Place: 6 "The OOM killer"
- Idea: when a shared limit breaks, the kernel kills the biggest process, which need not be the one that leaks.
- Rests on: "a well-behaved memory-hungry process is killed for a small leaky neighbour's pressure"
- Steps: 1 a 1 Gi box, big app at 820 Mi, sidecar 90, shipper 40. 2 a small one starts to leak. 3 total climbs to the limit. 4 kernel scores by size. 5 big app dies. 6 leak goes on. 7 the restarted app is killed again.
- Numbers: 1 Gi, 820, 90, 40. The page's example table makes java the leaker, so take the sentence, not the table.
- Diagram: adds to the OOM flowchart.

Uses a clip of another page
- **quota-used-up-then-wait** (`backend`) at 6 "Walk the throttling cost" and Pitfall 3. This page: 120 ms of work, 50 per 100, 220 ms on the clock.
- **keep-serving-until-the-news-arrives** and **grace-budget-runs-out** (`backend`, this list) at 6 signals.
- The `java` list clip with `sh` as PID 1 and SIGTERM that stops there, at 10 Pitfall 1.

B clips
- **every-connection-takes-two-handles** (B): proxy stops at 502 connections under a limit of 1024.
- **pressure-rises-before-the-kill** (B): PSI climbs while oom_kill stays 0.
- **bad-bpf-scheduler-is-thrown-out** (B): watchdog returns all tasks to the fair scheduler.

### Stills

- 6 PSI: time line with task bars; `some` is any waiting, `full` is all waiting.

### Page faults

- 6 throttling: "the process is idle two-thirds of the time by force". The walk shows 100 ms waiting of 220, about 45%.
- 6 says "Kubernetes CPU requests translated into the two numbers"; the table is limits. `cpu.max` comes from the limit.
- 10 Pitfall 1: "exec-form so the app is PID 1 and receives signals directly, plus a tiny init". With `ENTRYPOINT ["/usr/bin/tini","--"]`, tini is PID 1.
- 14: "JVM ignores the cgroup limit, sizes the heap from host RAM" for a plain `java -jar`, heap about 8 Gi. The fix says JDK 11+ is cgroup-aware, which is on by default, so the default heap would be about a quarter of 1 Gi. needs source.
- 10 Pitfall 2 fix "or pod securityContext / sysctls": a Pod has no field for the open-file limit. needs source.

## ml_platform_and_gpu_infrastructure/gpu_scheduling_and_inference_ops.md

### Clips

**cpu-autoscaler-shrinks-the-saturated-fleet** (A)
- Place: 6 "Autoscaling inference", 10 pitfall 1, first Q
- Idea: the CPU stays idle while the GPU is full, so the autoscaler removes replicas and the queue grows faster.
- Rests on: "The HPA sees 10% against a 70% target and scales DOWN."
- Steps: 1 replicas with full GPU, idle CPU. 2 queue grows. 3 HPA reads 10% against 70%. 4 one replica removed. 5 queue splits over fewer. 6 another removed, down to the floor. 7 rewind: scale on queue depth, replicas added.
- Numbers: 10%, 70%, min 2, max 12.
- Diagram: adds to the three-signal chart.

**renamed-metric-trigger-never-fires** (A)
- Place: 6 metric names, 10 pitfall 2, 14 "first week"
- Idea: a trigger on an old metric name returns nothing and raises no error, so one kind of overload is never seen.
- Rests on: "Prometheus returns an empty vector, KEDA reads it as\n# \"no signal\", and the trigger silently contributes nothing."
- Steps: 1 two triggers, queue and cache. 2 long prompts arrive. 3 cache fills, queue stays short. 4 cache trigger asks, gets empty. 5 no scale-up. 6 preemption, slow first token. 7 rename: trigger fires.
- Numbers: threshold 0.85.
- Diagram: none. See the second page fault before you draw a scale-up.

**block-ends-between-two-checkpoints** (A)
- Place: 10 pitfall 6, Q Capacity Blocks
- Idea: a reserved window ends at a fixed time, and work after the last save is lost.
- Rests on: "A job checkpointing every 2 hours against a block that ends at a known time will lose up to 2 hours of work at the boundary."
- Steps: 1 time line with block end. 2 saves every 2 h. 3 drain starts before the end. 4 work since last save is gone. 5 rewind, set the interval from the time left. 6 last save lands just before the drain.
- Numbers: 2 h.
- Diagram: none.

Uses a clip of another page
- **half-placed-jobs-wait-for-each-other** (this list) at 10 pitfall 3, Q partial gang. 24 of 32.
- **one-rank-restarts-and-all-wait** (this list) at 10 pitfall 9, 6 LeaderWorkerSet.
- **queue-and-cache-aware-picker** (`backend`, serving_ai_workloads) at 5 routing sequence, Q Endpoint Picker.

B clips
- **consolidation-removes-the-training-node** (B): a GPU job looks idle on CPU and its node is removed.
- **tiny-kernel-reads-100-percent** (B): GPU_UTIL against SM_ACTIVE, 94% against 19%.
- **smooth-first-token-times-mean-a-cold-cache** (B): round-robin gives one hump, cache routing two.

### Stills

- 14 allocated 96, running 96, SM-active 19%, dashboard 94%.
- 4 capacity modes: notice, commitment and price on one row each.

### Page faults

- 14: "cost per token fell by roughly two thirds". The page's sums give $998,000 to $31,400 at list, or $214,000 invoiced to $31,400, a fall of 97% or 85%.
- 6 and 14 KEDA: the queries already take a mean per replica. A KEDA trigger defaults to `AverageValue`, which divides by replicas again; then `avg(kv_cache)` at most 1.0 over 0.85 can never ask for more than 2 replicas. needs source.
- 14: list cost $998,000 a month against an invoice of $214,000 "under an existing commitment", a discount of 79%. Doubt.

## ml_platform_and_gpu_infrastructure/ml_platform_and_gpu_infrastructure.md

### Clips

**time-sliced-card-fills-and-the-late-pods-crash** (A)
- Place: 6.4 "What replicas: 4 does and does not divide"
- Idea: four Pods share one card with no memory limit, so who allocates first decides who crashes, and the scheduler sees nothing.
- Rests on: "Two Pods crash and Kubernetes reports nothing wrong"
- Steps: 1 one 80 GB card, shown as 4 to the scheduler. 2 four Pods placed. 3 A takes 70. 4 B takes 10, card full. 5 C asks 10, out of memory. 6 D too. 7 scheduler still shows 4 of 4. 8 MIG: four hard 20 GB walls.
- Numbers: 80, 70, 10, 20.
- Diagram: adds to the MIG and time-slicing picture.

**leaked-claim-pins-a-card** (A)
- Place: 12 last DRA Q, 13
- Idea: a claim made on its own stays allocated after its Pod is gone, so the card sits idle.
- Rests on: "the pod finishes or is deleted, and the claim stays `Allocated` — pinning a device nothing is using"
- Steps: 1 claim, Pod, card. 2 Pod ends. 3 claim stays. 4 new Pod cannot get the card. 5 rewind with a template: claim is owned by the Pod. 6 Pod ends, claim goes, card free.
- Numbers: about $2,500 a year per A100.
- Diagram: none. Possible owner: `device_scheduling_and_dra` (none made there).

Uses a clip of another page
- **half-placed-jobs-wait-for-each-other** (this list) at 6.6, Pitfall 3. 24 GPUs, $82.32 an hour.
- **block-ends-between-two-checkpoints** (this list) at 14 checkpoint walk: 2 h against 6 min.

B clips
- **checkpoint-gap-is-the-bill** (B): lost work is a saw tooth, 1 h 58 against 6 min.

### Stills

- 6.3 MIG: one A100 cut four ways, whole, 2, 3, or 7 slices with memory each.

### Page faults

- 6.6 diagram says the job "needs 4 GPUs at once" and asks "all 4 GPUs available upfront?". The job is 4 nodes of 8, 32 GPUs.
- 8 caption: "no strategy reaches the top-right corner". MIG at [0.6, 0.75] is in quadrant 1, top right.
- 12 observe Q and Pitfall 4 use `DCGM_FI_DEV_GPU_UTIL` as "SM busy %" and the exec metric. `gpu_scheduling_and_inference_ops` 10.7 says it only shows a kernel was resident and to use SM_ACTIVE.

## multi_cluster_and_fleet_management/multi_cluster_and_fleet_management.md

### Clips

**one-template-edit-rolls-the-whole-fleet** (A)
- Place: 5 blast radius picture, 6.2, 10 Pitfall 1, 14
- Idea: editing a shared class starts every cluster at once, a new class rebased in waves lets the canary fail alone.
- Rests on: "no canary: the first signal that the new type fails a driver check comes from production"
- Steps: 1 60 clusters point at class v1. 2 edit v1. 3 all light up, bad type fails everywhere. 4 rewind: make v2. 5 canary moves. 6 it fails, the rest stay on v1. 7 fixed, waves 14, 15, 15, 15.
- Numbers: 60, 1/14/15/15/15, 23 machines each. Count clusters, not machines in flight (see faults).
- Diagram: replaces the ASCII bars.

**dark-cluster-keeps-its-workload** (A)
- Place: 6.3 "Failure handling", 10 Pitfall 3
- Idea: the taint Karmada adds stops new Pods only, so what was there stays there until someone adds the stronger one.
- Rests on: "It does **not** add `NoExecute` on its own"
- Steps: 1 two clusters with replicas. 2 member2 goes silent. 3 30 s: NoSchedule. 4 new replicas go to member1. 5 old ones stay on member2, nothing moves. 6 add NoExecute. 7 replicas reschedule to member1.
- Numbers: 30 s, 40 s.
- Diagram: none.

**rollout-waits-for-a-condition-nobody-writes** (A)
- Place: 6.4, 10 Pitfall 4
- Idea: the rollout moves on only when a condition turns false, and that condition exists only if you define it.
- Rests on: "If `Progressing` is undefined the rollout treats the work as still progressing and **never advances to the next cluster**"
- Steps: 1 row of clusters. 2 first gets the work, Applied. 3 app runs fine. 4 controller looks for Progressing, finds none. 5 waits for ever. 6 add the CEL rule. 7 condition turns false, next cluster starts.
- Numbers: none.
- Diagram: none.

**missing-health-check-lets-every-wave-through** (A)
- Place: 6.6, 14 traps
- Idea: without a health check for the Cluster kind each step looks Healthy at once and the waves run together.
- Rests on: "advanced through all steps within minutes because the `Cluster` kind had no health check"
- Steps: 1 three steps. 2 step 0 applies, shows Healthy at once. 3 machines still rolling. 4 steps 1 and 2 start too. 5 rewind with the check: Progressing. 6 step 1 waits for Available and MachinesUpToDate.
- Numbers: none.
- Diagram: none.

B clips
- **ten-candidates-are-not-two-copies** (B): affinity is the candidate list, spread caps it.
- **mesh-upgrade-walks-one-minor-at-a-time** (B): Cilium clusters never two minors apart.
- **cluster-without-a-wave-is-never-touched** (B): no step matches, no error.
- **hub-goes-down-clusters-keep-running** (B): pull agents hold the last state.

### Stills

- 6.3, 8 push against pull: who dials whom, where credentials sit, what stops when the hub is down.
- 6.4 rollout types All, Progressive, ProgressivePerGroup over the same groups.

### Page faults

- 6.6 manifest puts waves "2", "3", "4" in one step with `maxUpdate: 20%`, so 9 clusters from any Region move together. 14 says "Waves 2 to 4 are three Regions, so a Region-specific quota failure stops that Region only" and counts 15 per wave.
- 14: "1,380 machines in flight" for the in-place edit, while the same block gives 60 extra instances with maxSurge 1 and 6.2 says machines roll one by one.
- 14: the change is the worker instance type, then "The control-plane replacement is the part that cannot go wrong at fleet scale, and it went wrong everywhere".
- 14: "The fleet-version query from §6.8 caught it ... still on `standard-aws-v1`". The query counts Kubernetes versions, not classes.

## networking_for_devops/networking_for_devops.md

### Clips

**fixed-renewal-job-meets-a-shorter-certificate** (A)
- Place: 4 "Certificate lifetime limits", first Q
- Idea: a job that runs by the calendar is safe until the lifetime gets shorter than its interval.
- Rests on: "A cron job that renews every 60 days worked for 90-day certificates"
- Steps: 1 90-day bar, job at day 60, renewed. 2 64-day bar, 4 days left. 3 45-day bar ends before day 60. 4 site down. 5 rewind: renew at two thirds of the lifetime. 6 same rule works on every bar.
- Numbers: 90, 64, 45, 60.
- Diagram: none.

**closed-sockets-refill-the-port-pool-too-slowly** (A)
- Place: 6 "NAT and source-port exhaustion"
- Idea: each closed connection keeps its port for 60 s, and the pool is per destination, so one busy endpoint fails while others work.
- Rests on: "Fan-out traffic to a thousand different endpoints never exhausts anything"
- Steps: 1 pool of 55,000 for one API. 2 1,000 new a second, each held 60 s. 3 pool fills at 55 s. 4 new calls time out, other destinations fine. 5 VPC endpoint: that traffic leaves the NAT.
- Numbers: 55,000, 60 s, 1,000 a second.
- Diagram: none.
- Same idea: `sender-ports-run-out` (`backend` list, B) on one machine.

Uses a clip of another page
- **reply-dies-at-the-stateless-rule** (this list) at 6 SG and NACL, Pitfall 3.

B clips
- **four-misses-before-the-real-name** (B): ndots. The 7 diagram shows it.
- **strict-check-empties-the-pool** (B): 401 on `/`, every target out, 503.
- **warm-connection-skips-the-dead-address** (B): pooled client against a new one per call.

### Stills

- 6 health check: time line, 3 fails at 15 s to eject, 2 passes to return.
- 6 IPv6: /48, /56, /64 split with the two hex digits for tier and zone.

### Page faults

- 4 TLS caption: "Only edge termination leaves a plaintext hop (red)". In the diagram `be1` is red, and the mTLS row has the client in mTLS only as far as an LB that then opens mTLS again, so it does not show end to end. Doubt, small.
- 7 diagram: three search names, then "try next search domain", then success as "5th query". 4 NXDOMAIN fits a node with an extra search domain, while its label shows name `api.example.com` with "2 dots". Pod default has 3 search domains on a plain cluster. Doubt.
- 14: two of 4 IPs are stale, about 50% of picks, but the scenario says about 30% of requests are slow. Pooling may explain it; the page does not.
- 14 fix says pooling lets "reuse stick to healthy edges" with a new timeout of 1 s connect, then "P99 returned to ~90 ms" while worst case is "~1.1 s". Fine only if under 1% hit it. Doubt.

## observability_logging/observability_logging.md

### Clips

No A clip. The pipeline, the index shapes and the tiers are stills or plain rules.

Uses a clip of another page
- **one-label-too-many** (`hld` list) at 6 Loki labels, Pitfall 4.

B clips
- **bad-incident-keeps-almost-every-line** (B): 1 in 10 sampling with all errors kept, the kept share climbs toward 100% as errors rise.
- **backend-down-logs-wait-on-disk** (B): outage, buffer to 5 GB, then what is lost.

### Stills

- 6 "Decoding the log-volume math": kept volume at 1%, 2%, 5% errors as stacked bars (errors plus 1 in 10 of the rest).
- 4 Loki modes: monolithic, distributed, simple scalable (deprecated) side by side.

### Page faults

- 6 table labels rows "hot (0-7d)", "warm (7-30d)" and "delete (90d)" with 7, 30, 90 days, each a total from day 0, not a stage. The warm row times x2.0 also counts index for tiers that shrink and force merge. Doubt, small.
- 14 "sampling cut volume by ~85%": `rate = 10` keeping errors and warnings cuts at most 90%, and the move to Loki "dropped log storage cost by roughly 70%" while 6 gives Loki 0.1 against ELK 2.0, a 95% cut. Doubt: the 70% may include SIEM kept in ELK.
- 6 Fluent Bit config: `storage.total_limit_size 5G` with no `storage.type filesystem` or `storage.path`, so the buffer stays in memory. needs source.
- 6 ILM `searchable_snapshot` in the cold phase keeps data searchable, while 5 says cold is "restore-to-query".

## observability_metrics_prometheus/observability_metrics_prometheus.md

### Clips

**same-requests-two-different-p99** (A)
- Place: 6 "Histogram quantiles"
- Idea: the server keeps only bucket counts and guesses inside one bucket, so wider buckets move the p99 with the same traffic.
- Rests on: "Nothing about the requests changed between those two blocks; only the boundaries did."
- Steps: 1 10,000 request dots on a time axis. 2 drop them into five buckets, dots forget their place. 3 rank 9,900 falls in 0.5 to 1.0. 4 spread evenly, read 0.833 s. 5 same dots, three buckets. 6 read 0.977 s.
- Numbers: 8000, 9500, 9800, 9950, 10000 and 8000, 9950, 10000.
- Diagram: adds to the text block.

**narrow-window-goes-quiet-on-a-missed-scrape** (A)
- Place: 6 "Counters and rate()"
- Idea: rate needs two samples, so a window of two scrapes goes empty when one is missed and the alert stays silent.
- Rests on: "an alert expression returning no data does not fire"
- Steps: 1 samples every 15 s on a line. 2 a 30 s window slides, holds 2. 3 one scrape fails. 4 window holds 1, result empty. 5 error spike, no page. 6 1 m window holds 3, still answers.
- Numbers: 15 s, 30 s, 60 s, 4x rule.
- Diagram: adds to the text block.

Uses a clip of another page
- **one-label-too-many** (`hld` list) at 2, 4 cardinality, 10 Pitfall 1, 14. This page needs it as A.
- **two-windows-before-the-page** (this list) at 6 burn-rate alert.
- **alert-waits-before-it-rings** (`hld` list) at Q `for:`.
- **new-pods-new-series** (`database` list) at cardinality.

B clips
- **late-sample-is-thrown-away** (B): several Collectors push, an older time arrives after a newer one, rejected until the window is set.
- **new-store-node-leaves-old-disks-full** (B): VictoriaMetrics adds a node, only new samples go there.
- **counter-restarts-and-rate-carries-on** (B): a drop to zero is read as a restart.

### Stills

- 6 "rate()" window against scrape interval: 2, 4, 20 samples.
- 6 XOR2 and disk against RAM: halving the scrape rate halves disk, RAM unchanged.

### Page faults

- 6 burn-rate rules use `job:http_errors:ratio5m` with `ratio:rate1h`, `rate30m`, `rate6h`. The recording rules on the page define only `ratio5m`. 14 uses `ratio:rate5m`. Two names for one series and three undefined.
- 14 FIX 1 drops `user_id` and `tenant_id` with `labeldrop` at scrape. Dropping a label leaves series with the same labels in one scrape, so they clash. It does not add them up. Same in Pitfall 1. needs source.
- 10 Pitfall 1 FIX 2: `action: keep` on `__name__` = `http_requests_total` drops every other metric of the job.
- 14: "active series fell from 6.5M to ~180K" but the baseline before launch was 200K with those labels, and 50 times more traffic. Possible, doubt only: the xychart caption says "landing even below where they started".
- 5 decoding: "600,000,000" series from "5,000 active users" assumes every user hits every route, method, status and pod. It is an upper bound stated as the count.
- 6 OTLP: `out_of_order_time_window` text "watching `prometheus_tsdb_out_of_order_samples_appended_total`" counts samples accepted by the window, which is zero while the window is off (Q OTLP). needs source.

## observability_tracing_and_otel/observability_tracing_and_otel.md

### Clips

**one-client-forgets-the-header** (A)
- Place: 5 context propagation, 10 Pitfall 1 and 5, 14
- Idea: one call without the header starts a new trace, so everything below it hangs on a second tree.
- Rests on: "the downstream service starts a brand-new root trace, splitting one logical request into disconnected fragments"
- Steps: 1 A calls B with a trace id. 2 B passes it to C, one tree grows. 3 rewind: B uses a raw client. 4 header is gone. 5 C starts a new id. 6 two half trees, the slow span is out of sight. 7 inject, one tree.
- Numbers: none needed.
- Diagram: adds to the sequence diagram.

**stored-traces-report-the-wrong-error-rate** (A)
- Place: 6 "Metrics computed from sampled traces are biased"
- Idea: the sampler keeps all failures and few successes, so a ratio counted on the store is far too high.
- Rests on: "a ratio computed from stored spans is wrong by design"
- Steps: 1 100 dots, 3 red. 2 pass the sampler: all red stay. 3 5 of 97 grey stay. 4 count the store: red share jumps. 5 real numbers: 38.2% against 3%. 6 count before the sampler: 3%.
- Numbers: 1,000,000, 30,000, 48,500, 78,500, 38.2%.
- Diagram: adds to the text block.

Uses a clip of another page
- **choose-the-trace-at-the-end** (`hld` list) at 4, 6 head against tail, 10 Pitfall 2, 14.
- **half-a-trace-on-each-gateway** (this list) at 6, 10 Pitfall 3.

B clips
- **client-switches-sampling-on** (B): an outside caller sends the sampled flag or one trace id, ingest and one trace grow.
- **sidecar-cannot-join-the-two-calls** (B): mesh sees in and out as unrelated, two-span traces.
- **drop-comes-after-the-network** (B): all spans still travel to the gateway, two thirds cross zones.

### Stills

- 4 Tempo 3.0 write path: distributor, Kafka, block-builder to object storage, live-store for recent reads.
- 6 pipeline order: memory_limiter, redact, tail_sampling, batch, with span_metrics fed before the sampler.

### Page faults

- 14 "at ~5% overall volume" against 6, which uses the same 3% errors and 5% rest and gets 7.85%.
- 6 completeness: "only `api-gateway` and the queue consumers receive external work", then the rate query excludes only `api-gateway`, so queue consumers count as broken.
- 6 gateway config defines `otlp/jaeger` but the pipeline exports only to `otlp/tempo`, while 5 shows "Jaeger / Tempo". Small.
- 14: the client that drops the header is in `recommendations-svc`, and "the downstream `payment-svc` spans never link to the checkout trace". No page text puts payment below recommendations. Doubt.

## observability_tracing_and_otel/opentelemetry_deep_dive.md

### Clips

**one-threshold-follows-the-trace** (A)
- Place: 5.5, 6.19, Q consistent sampling
- Idea: each trace has one random point, each stage only moves the cut line to the right, so every stage agrees and the weight stays known.
- Rests on: "a second sampling stage downstream can only ever raise the threshold, never re-roll the dice"
- Steps: 1 a number line, traces as points. 2 cut at 50%, left points go. 3 same points at the next service, same answer. 4 Collector moves the cut right. 5 a kept point now stands for more. 6 count with weights, total comes back. 7 contrast: two coin flips give half traces.
- Numbers: T = 0, 50%, 6.25%, ~1%, weights 1, 2, 16, 100.
- Diagram: adds to the ASCII line.

**full-trace-buffer-evicts-before-it-decides** (A)
- Place: 6.20 "eviction trap", Pitfall 6, Q num_traces
- Idea: traces wait for a timer in a fixed ring, and when new ones come faster the oldest is pushed out unjudged.
- Rests on: "it is simply gone, and no policy ever ran"
- Steps: 1 ring of 50,000 slots. 2 new traces at 5,000 a second, each waits 30 s. 3 ring full at 10 s. 4 new one pushes the oldest out. 5 two thirds never judged. 6 an error trace leaves unseen. 7 wait 10 s: ring fits.
- Numbers: 50,000, 5,000/s, 30 s, 150,000.
- Diagram: none.

**crash-loses-the-batch-already-answered-ok** (A)
- Place: 6.27
- Idea: the batch processor says yes to the sender while the data sits only in memory.
- Rests on: "A Collector that is SIGKILLed, OOM-killed, or evicted loses everything buffered, and the sender was told it succeeded."
- Steps: 1 sender gives spans, gets OK, forgets them. 2 they wait in memory. 3 process is killed. 4 gone on both sides. 5 rewind: queue writes disk first. 6 kill again. 7 restart reads the disk and sends.
- Numbers: 8192 items, 200 ms.
- Diagram: adds to the 5.6 state diagram.

**valve-behind-the-buffer-closes-too-late** (A)
- Place: 6.26, Pitfall 3
- Idea: the limiter can only push back if it stands before the steps that take memory.
- Rests on: "the OOM happens in the processor you placed in front of the safety valve"
- Steps: 1 pipeline with limiter after tail sampling. 2 spike comes. 3 buffer fills memory. 4 limiter has not seen it, process dies. 5 limiter first. 6 it refuses at the door, sender waits and retries.
- Numbers: 4Gi, limit 3200, spike 640.
- Diagram: none.

**lost-point-costs-nothing-or-a-whole-window** (A)
- Place: 6.9 temporality
- Idea: a running total repairs a lost report on the next one, a per-window count does not.
- Rests on: "a lost point loses nothing"
- Steps: 1 events arrive, two senders report, total and per window. 2 100, 175, 210 against 100, 75, 35. 3 drop the middle report. 4 total jumps to 210, right. 5 sum of windows 135, wrong. 6 restart: total starts again.
- Numbers: 100, 175, 210; 100, 75, 35.
- Diagram: adds to the text block.

**poll-context-glues-every-message-into-one-trace** (A)
- Place: 5.4, 6.17, Pitfall 16
- Idea: read the context from the message and link it, or all messages hang under the consumer loop.
- Rests on: "extracting from it is how you get one enormous trace containing every message the consumer ever handled"
- Steps: 1 three producers put a header in each message. 2 consumer reads its own loop context. 3 every message hangs under one root that grows. 4 rewind: read each header. 5 one consumer span per message, dashed link to its producer.
- Numbers: 500 in a batch.
- Diagram: adds to the sequence diagram.

Uses a clip of another page
- **half-a-trace-on-each-gateway** (this list) at 5.7, 6.21, Pitfall 4 and 5, case Failure 2.
- **stored-traces-report-the-wrong-error-rate** (this list) at 6.28, Pitfall 7, case Failure 1.
- **choose-the-trace-at-the-end** (`hld` list) at 4.5, 8.2.
- **one-client-forgets-the-header** (this list) at 6.14 and the partner gateway.
- **trace-id-stays-on-the-first-thread** (`java` list) at 6.13 thread pool.
- **rename-a-field-in-three-steps** (`hld` list) at 6.29 database/dup.

B clips
- **bigger-unit-same-number-shrinks-the-queue** (B): sizer to items, 1,000 batches become 1,000 spans.
- **ok-answer-with-rejects-inside** (B): partial success, 148 spans gone, a retry doubles the rest.
- **retry-forever-queue-grows-until-killed** (B): `max_elapsed_time: 0` in an outage.
- **dropped-span-still-passes-the-id** (B): sampled bit 0, logs keep the id.
- **stripped-tracestate-loses-the-threshold** (B): trees join, weights are gone.

### Stills

- 6.3 table has no picture of one OTLP envelope: resource once, scope, spans (6.22).
- 6.34 Operator injection: webhook, init container, shared volume, env vars.
- 14 Failure 1: the split pipeline with tap, forward, and sampled.

### Page faults

- 14 design: "all errors, all >1s" kept at the gateway after 50% head sampling, then the table says "Error traces retained | 100% | 100% (of the 50% head-sampled)", so half the error traces are lost. The Observability row calls it 100%.
- 14 Failure 1: the dashboard figure "31%" against `50,400 / (50,400 + 101,325 + 23,100)` = 28.8%, not 31%.
- 14 Failure 2: "roughly 24 new traces/sec" from 2,100,000 a day. Peak 6x is 146/s, x 30 s = 4,400 traces in the buffer, far under 50,000. The default buffer cannot have been evicting, and removal age 4 s needs about 12,500/s.
- 14 Failure 3 and 6.29: agent upgrade alone "moved 34 services onto the stable database semantic conventions", while 6.29 says unset keeps the old names. needs source.
- 6.24 retryable list includes `CANCELLED`, `OUT_OF_RANGE`, `DATA_LOSS`; the 5.6 diagram names only UNAVAILABLE, ABORTED, DEADLINE_EXCEEDED. Partial list, small.
- 6.27 "with the default `min_size: 8192`, by nearly four orders of magnitude": 1,000 requests of 8,192 items against 1,000 items is 8,192x. Fine, but `min_size: 8192` above `queue_size` is then the problem.
- 8.4 quadrant: "Operator injection", "JVM agent", "Python or Node launcher" at x<0.5, y>0.5 sit in quadrant 2, labelled "Rarely achievable". They are the common easy wins. "Manual protocol spans" at [0.88, 0.35] is quadrant 4, fine. "Instrumentation libraries" [0.45, 0.62] is also in quadrant 2. The caption's "bottom-right" and "top-right" match.
- 1 says semconv v1.45.0, 6.29 says "checked against semconv v1.44.0". 1 says "v0.166.0", 6.35 pins 0.163.0 (the anchor explains that).
- 6.35 manifest `k8sattributesprocessor v1.2.0` while the other contrib lines are v0.163.0. Doubt, needs source.

## performance_and_load_testing/performance_and_load_testing.md

### Clips

**spike-exhausts-the-database-before-new-pods-arrive** (A)
- Place: 14 sequence diagram
- Idea: the surge lands at once, the autoscaler needs 55 s, and the pods that exist have already asked the database for more connections than it allows.
- Rests on: "by then the connection pool is already exhausted and 70% of requests are failing"
- Steps: 1 30 pods, pool cap 1,000. 2 traffic jumps to 12,000. 3 pods ask for 50 each, 1,500. 4 the cap refuses, errors. 5 the autoscaler wakes at 15 s. 6 new pods at 55 s. 7 rewind: 25 each and start early.
- Numbers: 100 to 12,000, 1,500, 1,000, 750, 15 s, 40 s.
- Diagram: replaces nothing, adds to the sequence diagram. Numbers need the fix below (30 replicas before the surge).

Uses a clip of another page
- **tester-waits-with-the-server** (`backend` list) at 2, 5 closed against open, 10 Pitfall 1.
- **one-bad-pod-lost-in-the-average** (`backend` list) at 10 Pitfall 3.
- **test-with-fifty-keys-spares-the-database** (`backend` list) at Q test data.
- **closed-sockets-refill-the-port-pool-too-slowly** (this list) at 10 Pitfall 2.

B clips
- **generator-runs-out-of-free-users** (B): maxVUs below rate times latency, the open test turns closed.

### Stills

- 4 five load profiles (load, stress, spike, soak, capacity) as small rate-against-time lines.
- 6.4 the knee with 385, 550 and the 20 against 29 replicas.

### Page faults

- 6.1 text after 5 "Little's Law": "drives 3000 req/s ... at its own 800 ms p99 threshold it needs 2400, over the cap". The sum uses the p99 as if every request took that long. In flight follows the mean (Little's Law), so it overstates the need.
- 5 open-model diagram says "5000 req/s sent", "Reported p99 climbs to 30s", and the closed side "stays ~2s". 30 s has no source on the page.
- 6.4 chart: p99 is 310 ms at 600 RPS with SLO "p99<300ms", yet the safe ceiling is "~550" and "measured ceiling = 550 (step 4 is already past it)". 600 is step 3 and already past the SLO; step 4 is 800. The caption calls "the knee appears at step 4".
- 6.4 caption says the SLO is p99<300ms while 6.1 and 14 gate on p99<800.
- 14 spike is "100 -> 12000" (120x), the scenario says "50x".
- 14 diagram: "30 pods" exist before the spike and HPA then adds new pods; the diagnosis calls prod "30 replicas" but Fix 2 says "schedule 30 replicas at 09:50", as if fewer run before. And 30 x 550 = 16,500 covers 12,000, so more pods were not what was missing.
- 14 FIX: "bound total connections below the DB cap, add a proxy": 30 x 25 = 750 counts only if HPA never passes 40 pods.
- 10 Pitfall 2: 50,000/8 with keep-alive advice is fine; "~28,232" is the port range per destination address and port, not per pod in total. needs source.

## platform_engineering_and_idp/ai_workloads_and_agent_operations.md

### Clips

**injected-ticket-gets-past-the-prompt-and-hits-the-walls** (A)
- Place: 2, 5 request path, 9, Q prompt controls
- Idea: hostile text can talk the model out of its prompt, but not out of RBAC or the network rule.
- Rests on: "Design so that the advisory layer failing completely is survivable."
- Steps: 1 agent with a prompt "never delete". 2 a support ticket carries an order. 3 the model obeys it. 4 delete call: RBAC refuses. 5 send data out: egress refuses. 6 rewind with cluster-admin: the delete goes through.
- Numbers: none.
- Diagram: adds to the 5 flowchart.
- May be shown under `llm/` prompt injection too.

**agent-tries-something-new-and-no-retry-limit-counts-it** (A)
- Place: 14 case study, Q 400 retries
- Idea: each new attempt is a different call, so retry limits stay at one, and only a count per agent stops the run.
- Rests on: "each action was semantically new rather than a retry of the last"
- Steps: 1 partition, nine alerts. 2 rollback. 3 roll back more. 4 restart. 5 scale up. 6 retry counter shows 1 each time. 7 partition heals at minute 6, calls go on to 41. 8 rewind with limits: stop at 12, page a human.
- Numbers: 412, 41 minutes, 6 minutes, 9 namespaces, 4 a minute, 12, 2.
- Diagram: none.

Uses a clip of another page
- **each-hop-asks-for-a-smaller-token** (`backend` list) at 5 token passthrough, 10.
- **deny-all-breaks-name-lookup** (this list) at 6 egress, Pitfall 3.
- **name-rule-needs-to-see-the-dns-answer** (this list) at 6 toFQDNs.

B clips
- **short-token-still-replays-without-an-audience** (B): a stolen token works on any service until the audience check.

### Stills

- 6 one agent trace: invoke_agent span with execute_tool children and step index.
- 14 before and after table as two pictures of what the agent may touch.

### Page faults

- 6 applies `agent-egress` (allows `0.0.0.0/0` on 443) and `agent-fqdn-egress` to the same `role: agent` Pods. Allow rules add up, so the name list narrows nothing. needs source.
- 6 `ValidatingAdmissionPolicy` has no `ValidatingAdmissionPolicyBinding`, so it enforces nothing. needs source.
- 6 second rule refuses any `serviceAccountToken` without `audience`. The auto-mounted API token volume has none, so ordinary agent Pods would be refused. needs source.
- 14 "`distinctNamespacesPerIncident` bound is the one that would have stopped this specific incident at namespace three" and "a rate limit alone would have slowed it down without containing it". The same policy has `mutatingCallsPerIncident: 12`, which also stops it.
- 14 alert reads a metric `agent_step_index`, while 6 only sets a span attribute `agent.step.index`. Nothing shown turns it into a metric.

## platform_engineering_and_idp/platform_engineering_and_idp.md

### Clips

**one-more-ticket-a-week-doubles-the-wait** (A, doubt: a curve also shows it)
- Place: 6 "why ticket-ops slows down suddenly", Q queue
- Idea: near full load the queue has no time to empty, so a few more requests multiply the wait.
- Rests on: "A 3% rise in demand (30 to 31 per week) doubles the wait, which is why a ticket queue feels fine until it suddenly does not."
- Steps: 1 one team, 32 done a week. 2 24 arrive, short line. 3 30 arrive, line of 15. 4 31 arrive, line doubles. 5 add one person, line drains. 6 rewind: self-service, requests skip the line.
- Numbers: 0.6, 2.5, 5 working days, L 15.
- Diagram: none, new. A mean, not one run: show it as averages.

Uses a clip of another page
- **hand-edit-is-put-back** (this list) at 6 reconcile loop, Terraform against Crossplane.

B clips
- **new-scope-cuts-off-every-claim** (B): XRD re-made under v2, 30 repos break at once, then the second-XRD way.
- **composite-request-grows-its-resources** (B): a small XR passes function steps into RDS, subnet group and Secret.
- **blank-owner-makes-orphans** (B): optional field, 7 services with nobody to call.

### Stills

- 6 wait against load curve with the three points.
- 6 business case bars: 4.7 plus 1.4 against 4, and 2.35 plus 1.4.
- 8 the three XRD scopes: where the XR lives and what it may compose.

### Page faults

- 10 FIX comment "DNS-1123 safe, 2-40 chars": the pattern `^[a-z]([-a-z0-9]{1,38}[a-z0-9])?$` allows 1 character and 3 to 40, never 2.
- 6 "reconciles this XR into an RDS instance, subnet group, and a Kubernetes `Secret`": the Composition shown has one resource (`rds`) and no Secret step, while the same section says the Secret "must be composed explicitly by a function step". No step maps `size: medium` either.
- 6 XRD has no `versions` or schema, though it is called the XRD that defines the developer-facing kind. needs source.

## policy_as_code_and_compliance/policy_as_code_and_compliance.md

### Clips

**flip-to-deny-bites-at-the-next-restart** (A)
- Place: 10 enforce before audit, 14 BROKEN, 3 observe first
- Idea: turning on deny changes nothing for running pods; each breaks later, when something makes it start again.
- Rests on: "deny from day one across all namespaces; existing privileged pods now un-redeployable"
- Steps: 1 running pods, some privileged. 2 deny on, all still run. 3 a node drains. 4 the new copy is refused. 5 pods go missing one by one. 6 rewind: dryrun, audit lists 34, fix, then deny.
- Numbers: 23 pods, 11 images, 2 weeks (14).
- Diagram: adds to 4 state diagram.

**rule-that-checks-nothing-stays-green** (A)
- Place: 6 "Walk one example", 10 untested policies, Q testing
- Idea: a rule that looks in the wrong place returns the same empty set as a clean pod, and only a test with a bad pod tells.
- Rests on: "An empty set is indistinguishable from a policy that never fired, so a rule that matches nothing and a rule that is broken look identical in production."
- Steps: 1 three containers, second privileged. 2 rule reads all: one message, deny. 3 rule reads the first only: empty, admit. 4 clean pod: empty too. 5 run the test with a bad pod: red.
- Numbers: 3 containers, count 1 or 0.
- Diagram: replaces the 6 text table.

Uses a clip of another page
- **dead-webhook-blocks-every-write** (this list) at 10 BROKEN, Q failurePolicy.

B clips
- **audit-finds-the-object-the-gate-never-saw** (B): an old pod predates the rule, the 60 s sweep lists it.
- **direct-apply-skips-the-pipeline-check** (B): kubectl goes round Conftest and meets the webhook.

### Stills

- 6 audit against admission on one time line: one check per write, one sweep every 60 s.

### Page faults

- 6 Conftest says `FAIL - deployment.yaml - privileged container not allowed: nginx`, but the only rule shown reads `input.review.object.spec.containers`. A Deployment file has no `review.object` and keeps containers at `spec.template.spec`, so that rule would match nothing and pass. It breaks "the same function runs in CI ... and at the cluster door".
- 6 both Rego rules read `spec.containers` only. A privileged init or ephemeral container, or an init image from any registry, passes.
- 6 Kyverno `add-seccomp` has no condition, while 3 and 4 say "if missing". It may overwrite a profile the pod chose. needs source.
- 6 "removal lands in v1.20. If you are running 1.19 today you are on the final supported release" while the version note says current is "Kyverno v1.20.0". Stale wording; whether 1.20 removed the types needs source.
- 8 "Kyverno ... uniquely supports mutate and generate": Gatekeeper also has mutation. needs source.

## runtime_security_and_ebpf_observability/runtime_security_and_ebpf_observability.md

### Clips

**path-changes-after-the-check** (A)
- Place: 6.3 "Syscall hooks race", 10 Pitfall 3, Q syscall hook
- Idea: the hook reads the path in the program's own memory, the program rewrites it, and the kernel opens the other file.
- Rests on: "If the argument is a pointer into user memory (a path string), user space can change it after your hook ran and before the kernel used it."
- Steps: 1 program holds a path "/tmp/ok". 2 syscall hook reads it, allows. 3 program writes "/etc/shadow" there. 4 kernel copies and opens it. 5 rewind: LSM hook sits after the copy. 6 it sees "/etc/shadow", denies.
- Numbers: none.
- Diagram: adds to the 5 ASCII timing picture.
- Same shape as `name-moves-after-the-check` (`backend` list, a DNS name).

**kill-arrives-and-the-write-still-lands** (A)
- Place: 6.6 action table, Q Sigkill against Override
- Idea: Sigkill ends the process but not the operation already running; Override never lets it run.
- Rests on: "It does **not** guarantee the operation did not complete: a `SIGKILL` during `write()` may still land the data"
- Steps: 1 process calls write. 2 hook fires, kill sent. 3 process dies. 4 bytes are in the file anyway. 5 rewind with Override: error back, file untouched, process alive. 6 both: untouched and dead.
- Numbers: exit 137.
- Diagram: none.

**auto-kill-takes-the-ledger-quorum** (A)
- Place: 14 BROKEN, 6.9 ladder, 9
- Idea: a rule that terminates on any shell fires on the people who open a shell to help, and takes the pods that keep quorum.
- Rests on: "the response killed the debugging session and then the ledger quorum"
- Steps: 1 bad pod opens a shell, alert lost among 1,200. 2 on-call runs exec to look. 3 rule fires, pod gone. 4 exec on a ledger pod, gone. 5 next: 2 of 3 lost, quorum gone. 6 rewind: label, block egress, leave StatefulSets alone.
- Numbers: 1,200 a day, 3 ledger pods, 2 of 3 (14).
- Diagram: replaces the 14 broken flowchart.

**full-ring-buffer-loses-the-attackers-event** (A)
- Place: 6.7, 10 Pitfall 6, Q drops
- Idea: one slow rule slows the single engine, the buffer fills, and the next event has nowhere to go.
- Rests on: "slow rules or heavy outputs on the single-threaded engine fill the ring buffer and cause drops"
- Steps: 1 events go in, engine takes them out. 2 load rises. 3 slow rule, buffer fills. 4 attacker's shell event is thrown away. 5 no alert, drop counter climbs. 6 fix: base syscalls, bigger buffer, fast rules.
- Numbers: 10% threshold, one message in 30 s, 3,000 events a second a CPU.
- Diagram: none; adds to the 5 Falco pipeline.

Uses a clip of another page
- **rule-that-checks-nothing-stays-green** (this list) at 10 Pitfall 5, missing container plugin.

B clips
- **data-leaves-while-the-alert-travels** (B): write done, then Falco, Sidekick, Talon.
- **bare-or-widens-the-whole-rule** (B): appended `or` binds to the whole condition, every busybox event matches.
- **profile-on-three-of-twelve-nodes** (B): the canary passes, pods stick on the other nine.
- **new-kernel-rejects-yesterdays-program** (B): the verifier runs at load on the node.

### Stills

- 6.10 alert budget bars: 8,400 to 420 a week, 280 to 14 hours.
- 4.4 or 6.8 which of the four layers sees one shell: seccomp, LSM, Tetragon, Falco (5 covers most).

### Page faults

- 14 FIX rule keeps `dry_run: true`, but Outcome says "an automatic label plus egress block that isolates the Pod". Dry run changes nothing.
- 14 FIX 4 says "a terminate action that ignores StatefulSets" and the diagram shows the ledger "ignored by guardrail"; the FIX rule shown has only label and egress actions.
- 6.2 step 4 "Roll out in log mode first. Keep the audit action on a canary, watch for `SCMP_ACT_ERRNO` side effects (a `CrashLoopBackOff` on a missing call)". With the log action no call returns ERRNO, so there is no such side effect to watch.
- 10 Pitfall 1 FIX adds `NET_ADMIN` and says to let PSA Baseline guard it. Baseline also refuses added `NET_ADMIN`, so this pod would be rejected. needs source.
- 6.10 sum: "98% benign, 2 minutes each" times all 8,400. The other 2% are real at "20+" minutes, which adds about 50 hours (168 x 20 min = 56 h, less 5.6 h).

## secrets_management/secrets_management.md

### Clips

**env-variable-keeps-the-revoked-password** (A, doubt: it shows a gap in the page's own fix)
- Place: 14 FIX, 6 "Stated plainly", Pitfall 5
- Idea: the Kubernetes Secret gets a new password on each sync, but a running pod still holds the value it read at start.
- Rests on: "Keep `refreshInterval` comfortably below the lease TTL (or let Vault Agent renew the lease directly) so the refresh always lands ahead of expiry."
- Steps: 1 pod starts, reads password one into its env. 2 sync makes password two in the Secret. 3 pod still shows one. 4 one hour: database drops user one. 5 new connections fail. 6 fix: restart on change, or a file the app re-reads.
- Numbers: TTL 1 h, sync 30 min (14).
- Diagram: none.

Uses a clip of another page
- **relogin-mints-a-new-db-user-each-time** (this list) at 6 dynamic credentials.
- **both-signatures-while-the-secret-changes** (`backend` list), same overlap idea as 5 rotation, 10 Pitfall 4, Q rotate.
- **csi-mount-keeps-the-old-key** (this list, B) at Q CSI Driver.
- **pool-keeps-the-old-password** (B, another list) at 12 rotation.

B clips
- **atomic-swap-fails-clients-in-flight** (B): replace at once gives 401s, overlap does not. The 5 state diagram shows it.
- **deleted-commit-still-holds-the-key** (B): the fix removes the line, history and clones keep it.

### Stills

- 6 exposure bars: 720 hours against 1 hour. The table is text only.
- 14 before and after: one password to 12 services against one user per service (the chart shows counts only).

### Page faults

- 14 FIX gives the pod only `DB_PASSWORD` from `app-db-secret`. Vault dynamic credentials have a new username each time, and no username is wired. Env values also stay fixed until a restart, so "\"rotation\" happens continuously and automatically" does not follow.
- 14 ESO syncs every 30m from a generator: each sync mints a new user, while the pod holds the first one, which ends at 1 h.
- 6 "a credential can expire up to a full interval before the K8s Secret is refreshed" with refresh 1h and lease 1h: a credential minted at a sync ends about when the next sync runs, so the gap is near zero unless the interval is longer than the TTL. The `ExternalSecret` shown there also reads a static KV value with no lease.

## serverless_and_faas/serverless_and_faas.md

### Clips

**replay-sends-the-email-twice** (A)
- Place: 6 durable functions, Q two emails
- Idea: after a wait the handler runs again from line one; steps read their saved result, plain code runs again.
- Rests on: "Code outside a step runs on every replay, so every side effect and every non-deterministic value (time, random, UUID) goes inside a step."
- Steps: 1 run one: charge saved. 2 email, outside a step. 3 wait 3 days, function gone. 4 run two starts at the top. 5 charge: read, not run. 6 email: sent again. 7 rewind with email in a step: read, not sent.
- Numbers: 3 days.
- Diagram: replaces the 6 durable flowchart.

**burst-outruns-the-scaling-rate** (A)
- Place: 4 scaling table, Q spare quota
- Idea: quota is free, but new environments arrive only in blocks every 10 s and the rest is refused.
- Rests on: "Each function can add at most 1,000 execution environments every 10 seconds, so going from near zero to 5,000 concurrent requests takes roughly 40 to 50 seconds"
- Steps: 1 quota 10,000, none warm. 2 5,000 arrive. 3 0 to 10 s: 1,000 served, rest 429. 4 2,000. 5 up to 5,000 at 40 to 50 s. 6 rewind with a queue or warm ones.
- Numbers: 1,000 per 10 s, 5,000.
- Diagram: none.

**global-variable-answers-with-the-other-user** (A)
- Place: 10 Pitfall 5
- Idea: one isolate serves two requests; the second writes the shared variable while the first waits.
- Rests on: "request B overwrites currentUser while request A waits for the fetch"
- Steps: 1 one isolate, one box. 2 A writes A, starts fetch. 3 B writes B. 4 A's fetch returns. 5 A replies with user B. 6 local variables: two boxes.
- Numbers: none.
- Diagram: none. Same shape as **shared-strategy-field-overwritten** (`lld` list); one clip may serve both.

**done-mark-written-too-early-loses-the-message** (A)
- Place: 6 idempotency handler
- Idea: if the key is stored before the work, a failed run leaves a mark and the retry skips the message.
- Rests on: "A handler that stores the key first and then fails makes the retry skip a message that was never processed."
- Steps: 1 message arrives. 2 mark saved. 3 work fails. 4 retry sees the mark, skips. 5 message gone. 6 rewind: claim with lease, DONE after work. 7 a crash: lease ends, retry claims.
- Numbers: lease 60 s.
- Diagram: none.

Uses a clip of another page
- **idempotency-key-retry** (`hld` list) at 10 Pitfall 2.
- **bad-message-steps-aside** (`backend` list) at SQS redrive; the stream case is the B below.
- **slow-service-takes-all-threads** (`hld` list), same shape as 6 "slow report generator" and 14 (slow charge API fills 1,000).
- **saga-undoes-backwards** (`database` or `hld` list) at 14 compensation.

B clips
- **one-bad-record-stops-the-shard** (B): ordered batch retried, nothing behind it moves.
- **thumbnail-triggers-itself** (B): writes to the prefix that triggers it; the 10 diagram shows the loop.
- **bill-runs-after-the-answer** (B): extension holds the environment 40 ms more; the sequence diagram shows it.
- **revoked-token-still-works-at-the-edge** (B): KV takes 60 s or more to reach other places.

### Stills

- 6 cost against duration: Lambda and Workers lines crossing near 20 ms (text only).
- 6 Little's law bars: 100, 400, 1,000 against the cap.

### Page faults

- 14 says on a charge failure a refund runs, "so the system never ends up \"charged but no order.\"" Only `ChargePayment` has a `Catch`; `ReserveAndNotify` has none. If reserve fails after a good charge, nothing refunds: the charged-but-no-order case stays.
- 6 the first ASL example has the same gap: a failed `Fulfill` never reaches `RefundAndFail`.
- 6 Terraform comment "512MB ~= 0.33 vCPU": at 1,769 MB per vCPU it is about 0.29. needs source.
- 6 `qualifier = aws_lambda_function.api.version` while the function has no `publish = true`, so the version is `$LATEST`, which provisioned concurrency does not take. needs source.

## shell_scripting_and_automation/shell_scripting_and_automation.md

### Clips

**die-never-runs-after-a-failed-apply** (A)
- Place: 6 "Where set -e does not apply", 10 Pitfall 4, Q
- Idea: calling the function with `||` switches off exit-on-error for every line inside it.
- Rests on: "A function or compound command called in a condition or `&&`/`\|\|` list runs with `-e` suspended for its whole body"
- Steps: 1 `deploy || die`. 2 apply fails, red. 3 next line runs anyway. 4 echo returns 0. 5 die is skipped. 6 `|| return`: the 1 comes out, die runs.
- Numbers: 0 and 1.
- Diagram: none.

**failed-dump-uploads-a-green-backup** (A)
- Place: 14 case study, 10 Pitfall 1
- Idea: the dump fails, the next two stages run on nothing, the last exit code is 0 for 14 nights.
- Rests on: "gzip of an empty stream produces a valid ~20-byte file, so the artifact exists, the upload succeeds, and monitoring is green"
- Steps: 1 three stages in a pipe. 2 variable renamed, dump fails. 3 gzip writes 20 bytes. 4 upload works. 5 exit 0, green. 6 nights add up to 14. 7 pipefail and a size floor: red on night one.
- Numbers: 20 bytes, 14 nights, 1,048,576.
- Diagram: replaces the 14 flowchart.

Uses a clip of another page
- **second-run-changes-nothing-or-appends-again** (this list) at 6 idempotency.
- **retry-storm-with-jitter** (`hld` list) at 6 backoff, Q jitter.
- **shell-at-pid-1-eats-the-stop-signal** (`java` list) at 5, Q `exec "$@"`.

B clips
- **empty-variable-globs-the-root** (B): `DIR=""` turns `$DIR/*` into `/*`, quoted too.
- **second-trap-replaces-the-first** (B): first temp folder stays.
- **local-hides-the-failed-command** (B): status of `local` is 0.

### Stills

- 6 backoff time line: 2, 4, 8, 16 s, and total against attempts (6, 30, 126, 1,022 s).

### Page faults

- 5 the entrypoint sets `trap graceful_shutdown TERM INT` and then runs `exec "$@"`. `exec` replaces the shell, so that handler is gone and never runs.
- 14 says "backups became 0-byte files" and later "gzip of an empty stream produces a valid ~20-byte file".
- 14 question 1 asks "Why did `set -o pipefail` alone not catch the small-but-valid output?" In this case `pg_dump` fails with bad credentials, so pipefail would catch it. The table row "bad creds, empty stream" also reaches the size gate only without pipefail.

## sre_principles_and_slos/sre_principles_and_slos.md

### Clips

No new clip. The moving ideas of this page are already listed.

Uses a clip of another page
- **two-windows-before-the-page** (this list) at 4 "Why the short window has to exist", 5 routing, Q two windows.
- **budget-drains-by-incidents** (this list, B) at 1 and 6 error budget. This page is its natural home; the picker may raise it.
- **old-errors-leave-the-rolling-window** (this list, B) at 6 "burning *below* 1x is how the budget refills on a rolling window" and the state diagram.
- **budget-at-zero-stalls-the-drain** (this list) is close to the freeze, shown on a node drain.
- **two-zones-must-already-hold-three** (this list) at 6 capacity, 67 naive against 100.

### Stills

- 6 capacity: three zones with 67 against 100 instances, before and after one is lost.
- 4 burn rate lines: the budget used up at day 2, 5, and 30.

### Page faults

- 6 "100 instances across 3 AZs" then "lose one AZ ... ~67 instances ... 80,400 rps >= 80,000 rps ok". 100 splits 34/33/33. Losing the 34 leaves 66 x 1,200 = 79,200, short of 80,000.
- 5 says the three burn tiers are "exactly what the alert config in Section 6 implements". The config has only the 14.4x and 6x rules, no 1x ticket.
- 6 the 6x rule has `severity: ticket`, while Q two windows says "5% in 6h is ... `6x` (page, 30m short window)".
- 6 state diagram stays `Healthy` while "budget remaining above 0" and also leaves it at "under 10%".

## terraform_advanced_and_alternatives/terraform_advanced_and_alternatives.md

### Clips

No new A clip. The page compares tools and layers, which tables and stills show.

Uses a clip of another page
- **rule-that-checks-nothing-stays-green** (this list) at 6 "The gotcha the shape hides": a filter matches nothing and the apply passes.

B clips
- **encrypted-state-closes-the-way-back** (B): tofu reads the same state, encryption is turned on, terraform cannot read it (7, Q OpenTofu).

### Stills

- 12 Trivy/Checkov against OPA: source text on one side, plan JSON with resolved values on the other, and what each can see.

### Page faults

- 12 "plan-only checks by default" (Q terraform test, Short line too). A `run` block with no `command` does an apply, as far as I know. needs source.
- 14 "the public-bucket class of incident became impossible". The rule matches only `aws_s3_bucket_acl` with `public-read`. A bucket policy or `public-read-write` passes. 6 says "deny any public S3 bucket" with the same rule.
- 5 "only reaches `apply` once every gate passes", and one gate is "a nightly real-deploy test". A nightly job cannot gate the apply of one PR. 14 and Q pipeline repeat it.
- 5 diagram "Atlantis or CI, Sentinel re-checks". Sentinel runs only in HCP Terraform or Terraform Enterprise (4, 6).
- 6 Sentinel rule reads `rc.change.after.instance_type` for every `aws_instance`. On a delete, `after` is null, so the rule may block a delete. needs source.
- 6 and 14 `terragrunt run --all plan` with a `dependency` block and no `mock_outputs` fails on a fresh environment where `vpc` has no outputs yet. needs source.

## version_control_and_git_workflows/version_control_and_git_workflows.md

### Clips

**background-fetch-lets-the-lease-pass** (A)
- Place: 12 "How does --force-with-lease actually detect a stale remote", also 10 Pitfall 1.
- Idea: the lease compares the remote with your tracking ref, so a fetch you did not read makes the check pass and the push erases a teammate's commit.
- Rests on: "once the tracking ref matches the remote, the lease passes and you clobber the teammate's commit anyway"
- Steps: 1 remote at X, your `origin/branch` at X, you rebase. 2 teammate pushes Y. 3 push with lease: refused. 4 the IDE fetches, `origin/branch` moves to Y. 5 push with lease: passes, Y is gone. 6 again with `--force-if-includes`: refused, Y was never in your branch.
- Numbers: none needed.
- Diagram: new.

**rebase-moves-the-pointer-old-commits-stay** (A)
- Place: 6 merge vs rebase, 6 reflog.
- Idea: a rebase writes new commits and moves the branch label, and the old ones stay until garbage collection, so reflog can point back.
- Rests on: "operations like `rebase` and `amend` create *new* commits and move pointers; the old commits linger (recoverable via `reflog`) until garbage-collected"
- Steps: 1 C on main, D and E on feat/x. 2 main moves on. 3 D' and E' are written on top. 4 the label jumps to E'. 5 D and E have no label, reflog still holds E. 6 reset to E: the label jumps back. 7 much later, gc removes what nothing names.
- Numbers: 30 days unreachable, 90 reachable (Q deleted branch).
- Diagram: adds to the 6 merge/rebase/squash diagram.

Uses a clip of another page
- **hand-edit-is-put-back** (this list) at 14: `kubectl patch` is reverted by ArgoCD.
- **deleted-commit-still-holds-the-key** (this list, B) at 10 Pitfall 2 and the state diagram.
- **one-wrong-answer-the-wrong-half** (`backend` list) is close to 6 bisect.

B clips
- **bisect-stops-at-the-squashed-block** (B): 8 commits, the fifth is bad; halving finds it, after a squash there is one block to test (Q squash).

### Stills

- 4 branching strategies: trunk-based against GitFlow drawn as branch lines over time, with `develop`, `release/*`, `hotfix/*`.

### Page faults

- 12 Q deleted branch, Short line: "`git reflog show HEAD` still lists the commit HEAD pointed to right before the delete". You cannot delete the branch you are on, so HEAD was elsewhere. The tip is there only if the branch was checked out at some time.
- 14 FIX "git push origin main" against 13 "protect it (required reviews, status checks, no direct pushes)".
- 14 "ArgoCD detects drift and REVERTS your patch". That needs self-heal, which is off by default. needs source.
- 14 "`argocd app rollback`" for instant relief. Argo CD refuses a rollback when automated sync is on, and this app syncs on merge. needs source.

## visualization_and_alerting/visualization_and_alerting.md

### Clips

**first-route-takes-the-payments-page** (A)
- Place: 6 Alertmanager config, routes.
- Idea: the routing tree stops at the first match, so the general page route takes the payments page and the team route below never sees it.
- Rests on: "Stop walking the routing tree after this match, so one alert hits one receiver"
- Steps: 1 three routes in order: page, ticket, payments page. 2 an alert with `severity=page`, `team=payments`. 3 it matches the first route. 4 `continue: false`, the walk stops. 5 the general pager rings, the payments pager is silent. 6 move the payments route to the top. 7 the same alert reaches payments.
- Numbers: route order and labels from the 6 config.
- Diagram: adds to the 5 pipeline, which shows `team=payments` as its own branch.

Uses a clip of another page
- **forty-one-alerts-one-page** (this list) at 6 grouping walk, Pitfall 2 and 14.
- **two-windows-before-the-page** (this list) at 6 burn-rate rules.
- **alert-waits-before-it-rings** (`hld` list) at 6 `for: 2m`.

B clips
- **late-pod-waits-for-the-next-group-send** (B): first send at 30 s, a pod at 45 s is told at 5m30s, reminders each 4h (6).
- **ui-save-is-lost-at-the-next-file-load** (B): with `allowUiUpdates: true` the edit is in the database only; Git Sync makes it a commit (Q provisioned).

### Stills

- 6 Alertmanager route tree with matchers, order and the `continue` flag.

### Page faults

- 6 the route `severity="page"` comes before `team="payments", severity="page"`, both without `continue`. The payments route can never match. The 5 diagram and Q routing expect it to.
- 6 walk, blip row: `rate1h` 0.0006 with `rate5m` 0.0250. 5 minutes at 0.025 is already 0.025 x 5/60 = 0.0021 over the hour at steady traffic.
- 6 "with no `repeat_interval` and a 15s eval loop you would instead get ... 2,880 notifications" against "Alertmanager would notify once and go quiet".
- 6 "it pages in `for: 2m`" after a 14.4x burn starts. The 1h ratio needs time to cross 1.44%: at 1.8% errors about 48 minutes.
- 6 "`ConfirmFast` falls back to `Idle`" for a blip that the 1h window never confirms, but the state is entered only on "1h AND 5m".
- 14 "paged within 2 minutes". At 100% errors the 1h ratio crosses after 0.86 minutes, plus `for: 2m` is about 2.9 minutes.
- 4 table says 6x is "page/ticket" and 3x is the slow ticket; 6 names the 6x rule `Slow` with `severity: ticket` and has no 3x rule.
- 12 Q provision from Git: "A UI-edited dashboard that isn't provisioned from Git will be silently overwritten". The provisioner only writes dashboards that it provisions.

## TOTALS

- Pages: 84
- Clips A: 159
- Clips B: 215 (a B that a later page made A counts once, as A)
- Stills: 80
- Page faults: 402
