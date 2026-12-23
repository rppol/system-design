
## artifact_and_registry_management/artifact_and_registry_management.md
**Clips**

- **image-crosses-without-its-signature** (A)
  - Heading: Air-gapped mirroring
  - Idea: An image reaches the isolated registry, but admission blocks it because the copy left its signature behind.
  - Rests on: "Copy the referrers too, or admission policies that require a signature will reject every image."
  - Steps: 1 Put the image and its signature in the connected registry. 2 Load only the image onto the transfer disk. 3 Carry the disk across the gap and unload it. 4 Send the image from the mirror to admission, where it stops. 5 Replay with the signature on the disk too. 6 Pass the same image through admission.
  - Numbers: `1.8.0` and `sha256:4f1c...` come from the ORAS example.
  - Nearest: `sweep-deletes-the-signature`. Here the source keeps the signature while the transfer leaves it behind.

- **mirror-serves-bytes-but-cannot-resolve-tags** (A)
  - Heading: Air-gapped mirroring
  - Idea: A pull-only mirror can deliver image bytes, but a tag still needs a resolver.
  - Rests on: "A host with only `pull` serves content by digest but cannot resolve a tag, which is the safer setting for a mirror you trust less."
  - Steps: 1 Send a tag request from the node. 2 Show the mirror holding the image but unable to turn the tag into a digest. 3 Send the lookup toward the upstream registry and stop it at the air gap. 4 Send a second request with the digest already attached. 5 Return the image bytes from the mirror to the node.
  - Numbers: One tag request and one digest request use the same cached image. Use `1.8.0` and `sha256:4f1c...` from the transfer example.
  - Nearest: `tag-moves-digest-stays`. This shows lookup and byte delivery taking separate paths while the tag stays fixed.

**Page faults**

- "A paid Docker Hub plan raises the limit, but the cache also removes Docker Hub from the build's critical path, so a Docker Hub outage no longer stops CI." A cold cache still needs Docker Hub. The page says the cache "fetches an image from the public registry on the first pull".

## capacity_and_quota_management/capacity_and_quota_management.md
**Clips**

- **the-default-limit-blocks-the-request** (A)
  - Heading: 6.2 LimitRange
  - Idea: Admission adds a default CPU limit below the Pod's explicit request, so the Pod fails validation.
  - Rests on: "A pod that sets `requests.cpu: 700m` with no limit, in a namespace whose LimitRange injects a `500m` CPU limit, is invalid because the request exceeds the limit (§10, pitfall 1)."
  - Steps: 1 Send a Pod form with a 700m request and an empty limit slot. 2 Slide the 500m default into that slot. 3 Pass the form to validation and show the request bar sticking out past the limit. 4 Return the form to its sender. 5 Replay with only a default request configured. 6 Move the Pod past admission with its 700m request.
  - Numbers: The 700m request and 500m limit come from §6.2 and Pitfall 1.
  - Nearest: `quota-refusal-leaves-no-pod`. Here admission adds the field that causes the refusal.

- **the-victim-is-on-the-other-node** (A)
  - Heading: 6.3 PriorityClass and preemption
  - Idea: A Pod waits even though evicting a lower-priority Pod on another node would clear its zone-wide anti-affinity rule.
  - Rests on: "It is single-node: if P would fit only after evicting a pod on a different node (zone-wide anti-affinity), the scheduler will not do it."
  - Steps: 1 Place a batch Pod on node B. 2 Send checkout to node A, its only eligible node. 3 Stretch checkout's anti-affinity rule across both nodes and show it hit the batch Pod. 4 Search A for victims and leave the Pod on B running. 5 Keep checkout in the queue. 6 Replay with the batch Pod on A, where eviction clears the way.
  - Numbers: Priorities 100000 and 1000 come from the tier table. Two nodes in one zone illustrate the rule.
  - Nearest: `preempted-but-not-bound-yet`. Here the scheduler cannot select the victim, so the grace period never starts.

- **finished-jobs-still-fill-the-quota** (A)
  - Heading: 10. Common Pitfalls
  - Idea: Jobs finish and free their execution slots, but their retained objects still fill the quota.
  - Rests on: "A count quota is the last defence, but finished Jobs stay as objects until something deletes them."
  - Steps: 1 Send each scheduled Job through admission and into a worker. 2 As each run finishes, free its worker and move its object into the finished pile. 3 Let the pile reach the quota while the workers sit idle. 4 Bounce the next Job at admission. 5 Delete a finished object and let the next Job through.
  - Numbers: One run per minute comes from Pitfall 7. The 200-Job cap comes from §6.1. With no deletions, the 201st create is refused.
  - Nearest: `log-shipper-keeps-the-job-open`. Here the runs finish and the retained objects block admission.

**Page faults**

- "Quota is checked once, at admission, when the object is created." §6.1 says, "A quota is evaluated on every create and update of a covered object."
- "Cloud quota above autoscaler limits above sum of tenant quotas above AZ-safe capacity." §6.9 puts the tenant total at 900 vCPU, below its stated AZ-safe capacity of 1,026 vCPU.
- "AZ-safe share is 2/3: 1,026 vCPU and 3,853 GiB." With 100 nodes across three zones, the largest zone holds at least 34. Losing it leaves at most 66 nodes, or 1,015.74 vCPU and about 3,814.8 GiB at the stated per-node figures.
- "Pending checkout pods at peak | about 123 | 0" pools the spare CPU across eight nodes. Each node fits at most `floor(15.39 / 1) = 15` whole Pods, so eight nodes fit at most 120.
- "Max launchable nodes | 112 (1,800 / 16, rounded down) | 150 (2,400 / 16); NodePool limit 125" gives the cloud maximum in the After column. The pool can launch at most `2,000 / 16 = 125` nodes.
- "GKE pre-1.37.2 memory formula, 64 GiB node (shares of the bar are to scale)" gives the reserve 11 of 83 interior columns, about 13%. The reserve is `5.58 / 64 = 8.7%`.

## case_studies/case_studies.md
none

## case_studies/cross_cutting/dra_and_device_plugins.md
**Clips**

- **two-allocators-hand-out-one-card** (A)
  - Heading: 9. When to Use / When NOT to Use
  - Idea: The device plugin and DRA can allocate the same physical GPU because each tracks its own inventory.
  - Rests on: "Two allocators over one physical GPU will both hand it out, and neither will notice."
  - Steps: 1 Draw one physical card and send an inventory entry to each path. 2 Send a Pod with an extended-resource request down the device-plugin path. 3 Assign the card and mark it taken in that path. 4 Send a second Pod's claim down the DRA path, where the same card still looks free. 5 Connect both Pods to the one card.
  - Numbers: One card comes from the warning. Two Pods show one allocation from each path.
  - Nearest: `second-cycle-sees-the-device-already-held`. Here the first allocation has landed, and the other allocator still has a separate inventory.

**Page faults**

- "plugin picks the actual device *after* binding" conflicts with §6.1, which says "`Allocate` receives the device IDs the kubelet chose". The plugin can suggest IDs through `GetPreferredAllocation`.
- The `two-big-gpus` template uses `.isGreaterThan(semver("9.0.0"))`. The only device shown has compute capability `9.0.0`, so it fails the selector. The example also lists one device for a request that needs two.

## case_studies/cross_cutting/gpu_node_lifecycle.md
none

**Page faults**

- "Karpenter applies a startup taint that the GPU Operator removes once GPUs are ready, so nothing schedules onto a half-built node:" Later in §6.1 the page says to wire up taint removal or enable it in the operator. It also says the component that clears the taint must tolerate it.
- "Until all that finishes, the node reports `nvidia.com/gpu: 0` and is useless despite costing money from the moment EC2 bills it." The list puts DCGM and optional MIG after the device plugin. The lifecycle table makes the node schedulable at GPU advertisement, and Pitfall 1 says the plugin can even advertise before the toolkit finishes.
- "a fresh node shows `nvidia.com/gpu: 0` for its first ~70 seconds" mixes two clocks. Pitfall 1 puts kubelet registration at 45s and full readiness at 110s. The gap is 65s after registration.
- "synced to S3 by preStop or a sidecar" is unsupported by the example. The shown script only registers a signal handler, which writes to `/ckpt/latest.pt` when called. It never reads `--to` or uploads to S3, and the Pod shows no sidecar.

## case_studies/cross_cutting/kubernetes_production_hardening.md
none

**Page faults**

- "PodDisruptionBudgets cap *voluntary* disruptions (drains, rollouts)." The capacity page's §6.4 says, "**Rolling updates are not PDB-gated**, though unavailable pods count against the budget."
- "Time-to-restart on liveness failure = `initialDelaySeconds + (failureThreshold × periodSeconds)`." The initial delay applies at startup. For a running Pod with immediate failures at 0s, 10s, and 20s, the third failure lands after 20s. Probe timing and timeouts affect the time from the actual wedge.
- "an `m5.large` supports ~29 IPs without prefix delegation" counts the extra two as Pod IPs. The page's formula gives `3 × 9 = 27` Pod IP slots, plus two host-network Pod slots, for 29 Pods.
- "a pod with no requests at all becomes BestEffort and is the first to go." The §4 table requires that no container set **any request or limit**. The capacity page's §6.3 also ranks node-pressure evictions by usage versus requests and by priority, so QoS alone does not set the order.
- "explicit memory req==lim (Guaranteed-capable), CPU request only" conflicts with the fix directly below it, which sets both the CPU request and the CPU limit to `500m`.
- "the LimitRange's 2Gi per-container maximum meant the leak OOMKilled itself at 2Gi instead of reaching 12" confuses the admitted maximum with the injected limit. With no explicit limit, the shown configuration injects `512Mi`. A container would need to request a `2Gi` limit explicitly for that to be its limit.

## case_studies/cross_cutting/multi_cluster_networking.md
**Clips**

- **exports-join-in-the-clusterset** (A)
  - Heading: 3. Core Principles
  - Idea: Exporting the same Service from two clusters joins their endpoint lists under one clusterset name.
  - Rests on: "A Service is not globally visible by default; you export it (`ServiceExport`) and it becomes importable, scoped to a clusterset."
  - Steps: 1 Place `payments` in clusters A and B, with each endpoint list inside its own cluster. 2 Export `payments` from B and move a copy of B's endpoint list into A's imported view. 3 Export `payments` from A and join A's endpoints to that same view. 4 Send a lookup from A to the clusterset name. 5 Follow a call from the imported Service to one of its backing Pods. Keep an unexported Service inside its source cluster throughout.
  - Numbers: Clusters A and B and `payments.prod.svc.clusterset.local` come from §6. One backing Pod per cluster keeps the illustration short.
  - Nearest: `eject-the-local-pods-then-cross`. This shows how endpoints enter the shared service before any failover occurs.

**Page faults**

- "Needs unique pod CIDRs and a shared cluster ID per cluster." The version anchor and §6 require a unique cluster ID for each cluster.
- "Overlap here is unrecoverable without redeploying the CNI." §3 explicitly allows NAT or egress-gateway translation as an exception to the non-overlap rule.
- "IPv6 Pod CIDRs (see [ipv6_and_dual_stack](../../kubernetes_networking/ipv6_and_dual_stack.md)) avoid overlap problems entirely." The disjoint-range requirement in §3 still applies. Two clusters can receive the same IPv6 prefix.

## case_studies/cross_cutting/prometheus_cardinality_and_scale.md
**Clips**

- **buckets-travel-in-one-series** (A)
  - Heading: 6. How It Works — Detailed Mechanics
  - Idea: A classic histogram sends a separate series for each cumulative bucket, sum, and count, while a native histogram sends the distribution in one series.
  - Rests on: "Native (sparse) histograms store the entire distribution in a single series with dynamically-sized exponential buckets, collapsing the bucket fanout to effectively 1 series."
  - Steps: 1. Send a measured request into both histograms. 2. On the classic side, light its bucket and every higher bucket. 3. Send the bucket totals, sum, and count to separate series. 4. On the native side, pack the bucket counts, sum, and count into one sample. 5. Send that sample to one series.
  - Numbers: Section 6 gives 11 explicit boundaries, 1 `+Inf` bucket, 1 sum, and 1 count. For 200 label combinations, that is 2,800 classic series or 200 native series.
  - Nearest: `one-label-multiplies-the-series`. Here the labels stay fixed and the bucket counts travel together in one sample.

**Page faults**

- "equals the Cartesian product of its label-value cardinalities" gives the upper bound. Section 14 calls the result "potential series". Only combinations that occur form series.
- "Easy to underestimate by 14x at the default 11 boundaries." Forgetting `+Inf`, `_sum`, and `_count` gives 11 instead of 14, an underestimate by a factor of 14 ÷ 11 ≈ 1.27.
- The status class example says five but lists `2xx` through `5xx`, which is four. Including `1xx` gives five.
- "loses ~90 minutes of unpersisted head data" does not follow from an OOM kill. Section 6 says Prometheus replays the WAL to rebuild the head. The case gives no WAL failure.

## case_studies/cross_cutting/slo_error_budget_math.md
none

**Page faults**

- "the rolling window resets it to 100% on day 31." Errors leave a rolling window as they age out. Pitfall 6 assigns the reset cliff to calendar-month windows.
- "Pages immediately." The fast-burn rule sets `for: 2m`. The case study also says a spike that crosses the threshold for 30 to 60 seconds pages instantly, but its rule sets `for: 1m`.
- "the budget is negative from day one." A dependency's 99.9% SLA is a promise, as section 1 says. If it delivers 100% that month, it spends none of the caller's budget.
- "the achievable availability is the product" assumes independent failures. If the 0.05% auth downtime falls inside the same 0.1% downtime shared by inventory and payments, all three are up together 99.9% of the time.
- "false" is not required: the case study says the fast-burn alert pages when the rate "hits 14.4x". Both comparisons use `>`, so exactly 14.4x fails the check.

## case_studies/cross_cutting/supply_chain_security_pipeline.md
**Clips**

- **build-and-provenance-take-separate-paths** (A)
  - Heading: 3. Core Principles
  - Idea: An isolated builder sends the image and creates the provenance on separate paths, then binds both to the same digest.
  - Rests on: "SLSA L3 requires provenance generated *inside* the trusted builder, where the build steps themselves cannot forge it."
  - Steps: 1. Send the source into the build compartment. 2. Send the image from the build to the registry. 3. Pass the image digest and the builder's record to the isolated provenance generator. 4. Have that generator attach signed provenance to the image digest. 5. Bring the image and its provenance together at admission.
  - Numbers: Section 4 lists Build L1 for provenance that can be self-asserted and Build L3 for provenance from the hardened builder.
  - Nearest: `second-builder-catches-the-poisoned-one`. This shows one build and an isolated record writer. The existing clip compares two builds.

**Page faults**

- "Build-time injection caught" credits keyless signing with a check it lacks. Section 1 gives the counterexample of a compromised build server producing a legitimately signed binary.
- "The admission controller is the border guard who refuses entry if any stamp is missing, expired, or signed by the wrong authority." A log-backed signature can still verify after the Fulcio certificate expires if it was signed during the certificate's validity.
- "Only after the cert's issuer, its subject regex, and a matching provenance attestation all also verify does the Pod admit" describes a check missing from the section 6 `ClusterImagePolicy`. The full CI example also attaches only the SBOM. Section 14 shows the missing `attestations` requirement.

## case_studies/cross_cutting/terraform_state_at_scale.md
**Clips**

- **target-leaves-a-dependent-behind** (A)
  - Heading: 10. Common Pitfalls
  - Idea: A targeted apply updates the selected resource and its prerequisites while a dependent keeps its old attachment until a full plan picks it up.
  - Rests on: "Hides drift; the next full apply surprises with unexpected changes because earlier targeted applies skipped dependencies."
  - Steps: 1. Draw the VPC, security group, and instance in dependency order. 2. Send the target marker to the security group and walk back to its VPC. 3. Apply the group change while the instance keeps its old attachment. 4. Run a full plan across all three. 5. Move the outstanding attachment change into the plan for review.
  - Numbers: Section 10 names 1 target, `aws_security_group.web`, and 1 dependent, `aws_instance.web`.
  - Nearest: `failed-upgrade-is-half-applied`. Here the operator selects part of the graph and the apply finishes. The existing clip stops partway through a full upgrade.

**Page faults**

- "`-target` skips the dependency graph" reverses the rule. Terraform follows the target's prerequisites. The instance in the example is a dependent, so targeting the security group can leave it out.
- "only `destroy` actually removes the cloud object." Section 10 shows a regular apply replacing an instance. Replacement also removes a cloud object.
- "run a FULL plan, review the diff, then apply the whole graph atomically." Section 6 describes an apply crashing midway. Cloud changes that already succeeded can remain after that failure.
- "every change serialized behind one lock" conflicts with the case study's backend example, which says "no locking of any kind". The page gives no separate CI lock.

## case_studies/design_autoscaling_platform.md
**Clips**

- **proxy-holds-the-request-through-cold-start** (A)
  - Heading: 4.2 KEDA Scalers + Scale-to-Zero
  - Idea: The proxy holds the first HTTP request and triggers a scale-up, then forwards that same request when the first pod is ready.
  - Rests on: "For latency-critical zero-to-one, KEDA's HTTP add-on holds the request at a proxy while the first pod starts."
  - Steps: 1. Send a request from the client to the proxy while the pod lane is empty. 2. Park the request with its connection to the client open. 3. Send a scale signal from the proxy toward KEDA. 4. Bring up one pod and wait for readiness. 5. Forward the parked request to the pod and return its reply to the client.
  - Numbers: The scale step is 0 to 1 pod. Section 11 gives 1 to 3 seconds of added first-request latency in its example.
  - Nearest: `backlog-wakes-from-zero`. This shows a live HTTP connection waiting at a proxy, with a reply returning to the caller after readiness.

**Page faults**

- "first message is processed in **<10s**, meeting the NFR." A 15-second polling interval can add almost 15 seconds before pod start. With `activationLagThreshold: "10"`, one message alone cannot wake the worker.
- "cold-started ~340 times/hour" cannot follow from the stated cycle. A 30-second cooldown alone caps it at about 120 starts per hour. Adding the stated 4-second drain gives about 106 before startup time.
- "CPU-bound nodes  = ceil(6000 / 7.3)   = 822" gives a lower bound. Section 2 fits 29 whole pods per node, so 24,000 pods need `ceil(24,000 / 29) = 828` nodes before headroom.
- "the policy gate rejects `minAvailable >= replicas`." The gate shown in section 8 checks for the presence of a PDB. It does not compare `minAvailable` with the replica count.
- "a full fleet recycle for a CVE patch completes in **~50 minutes**" assumes ten full batches of 260 nodes at five minutes each. A PDB can allow one eviction per workload and still leave too few nodes eligible for a full batch.
- "**~$23,000 of idle compute over a weekend**" does not match the stated node count and rates. Even 70 extra nodes on demand for 72 hours cost `70 × $0.384 × 72 = $1,935.36`.

## case_studies/design_ci_cd_platform.md
**Clips**

- **runner-pulls-through-the-firewall** (A)
  - Heading: Decision 3 — Pull vs push job dispatch
  - Idea: A live runner claims a queued job over an outbound connection while a dead runner leaves the job in the queue.
  - Rests on: "It also lets runners live in customer VPCs behind firewalls (outbound-only)."
  - Steps: 1. Send a job from the scheduler to the queue. 2. Show a push from the scheduler bounce off the VPC firewall. 3. Let the first runner go dark. 4. Send a claim from the live runner through the firewall to the queue. 5. Send the job back on that connection. 6. Remove the runner after the job ends.
  - Numbers: One job per runner from §4.2. Two runners in the clip to show one offline and one live.
  - Nearest: `listener-turns-jobs-into-pods`. Here the runner reaches out through the firewall to claim work, and a dead runner never takes a job.
- **one-log-two-delivery-speeds** (A)
  - Heading: 4.6 Log Pipeline — real-time tail + durable archive
  - Idea: The same log lines take a fast path to the UI and a slower path to the archive.
  - Rests on: "Logs have two consumers with opposite needs: the UI wants a sub-2-second live tail; storage wants large batched objects, not millions of tiny writes."
  - Steps: 1. Send log lines from a runner to Vector. 2. Fork each line into two buffers. 3. Send the small buffer to the UI when its timer fires. 4. Keep feeding lines to both buffers as more UI batches leave. 5. Send the archive buffer to S3 as one compressed object.
  - Numbers: UI flush at 50 lines or 1 s. Archive flush at 10 MiB or 60 s. Both come from `vector.toml`.
  - Nearest: `batch-leaves-when-full-or-late`. Here each line enters two batches, and the learner sees it reach the UI while its copy still waits for storage.

**Page faults**

- "It scales from 200 to 12,000 vCPU in minutes" conflicts with §2's peak of `10,000 × 2.9 = 29,000 vCPU`, before headroom.
- "With 1.15 headroom: 2,780 instances at peak." At 2,780 × 32 GiB, the fleet has 88,960 GiB. The stated runner mix needs `10,000 × (0.85 × 8 + 0.15 × 32) = 116,000 GiB`, or at least 3,625 instances before headroom.
- "Steady-state avg:      ~600 instances (working-hours average, C≈5,300)" At 75% utilization, 600 instances supply 7,200 usable vCPU. The jobs request 15,370 vCPU, which takes 1,281 instances by the page's formula.
- "We design the fleet ceiling at **10,000 concurrent jobs**; bursts above that queue (with p95 start < 30 s preserved by fast autoscaling)." At four minutes per job, the cap supports about 42 starts/s. A sustained burst at the stated 222 jobs/s adds about 180 jobs/s to the queue even with the fleet at its cap.
- "90-day artifact footprint:   40 TB × 90 × 0.4 (dedup/churn) ≈ 1.44 PB" uses 90 active days. The page budgets 22 active days per month. On that basis, `40 TB × 66 × 0.4 ≈ 1.06 PB`.
- "Decision: Weighted round-robin fair-share across tenants." The dispatch loop gives each eligible tenant one turn per pass. It reads concurrency caps and never reads weights.
- "Job state lives transactionally in Postgres, and replicas claim jobs with `SELECT ... FOR UPDATE SKIP LOCKED`, so two replicas never grab the same row." §4.1 explains that a bare `SELECT` releases the lock and can let two replicas claim the row. Its example puts the lock and state change inside one `UPDATE`.
- "writable work dir is an emptyDir, dies with pod" appears in the Pod template, which declares neither an `emptyDir` volume nor a volume mount.
- "Track last-access for LRU; lifecycle rule also expires keys idle > 14 days." The shown index updates on save. The S3 rule expires objects by age, regardless of the last read.

## case_studies/design_container_registry.md
**Clips**

- **push-finishes-while-promotion-waits** (A)
  - Heading: 4.2 Scan pipeline (Trivy) + promotion gate
  - Idea: A slow scanner leaves pushes free to finish in dev while releases wait at the prod gate.
  - Rests on: "Every push triggers an async scan; the gate reads `scan_status` at promotion time and blocks any digest carrying a CRITICAL finding **that has a fix available**."
  - Steps: 1. Send two images from CI to dev and return both push receipts. 2. Send their scan requests to SQS. 3. Move both promotion requests to the prod gate, where they wait. 4. Let a stalled worker hold the scans as another push reaches dev. 5. Send a clean scan result to the gate and move the first image into prod. 6. Send a finding with an available fix to the gate and turn the second image back.
  - Numbers: Scans take 20 to 40 s in §2 and Decision 3. Two images show the two gate outcomes.
  - Nearest: `file-can-be-read-only-after-the-scan`. Here pushes finish and images reach dev while the scanner holds the separate path to prod.
- **critical-images-cross-before-the-pull** (A)
  - Heading: Decision 4: Pull-through cache vs full mirror replication
  - Idea: The origin sends critical images ahead of demand and sends other images only where a pull asks for them.
  - Rests on: "Pull-through for the long tail (cache only what's pulled); eager replication only for prod-critical images that must be locally present before a regional failover."
  - Steps: 1. Place a critical image and two dev images at the origin. 2. Copy the critical image to both remote regions. 3. Send a pull for one dev image from one remote region across to the origin. 4. Return its bytes to that region and serve a second pull there from cache. 5. Cut the origin link and serve the critical image from the other region. 6. Leave the unrequested dev image at the origin.
  - Numbers: Three regions from §1, with two replication destinations in §3. Three images in the clip show eager copy, copy on demand, and no copy.
  - Nearest: `one-pull-crosses-the-ocean`. Here critical bytes cross before any request, while an image that nobody asks for never crosses.

**Page faults**

- "95% of every \"pull\" is just re-confirming bytes a node already has." §2 gives six of eight layers already on the node and 50 MB of new bytes out of 200 MB. Both imply 75% reuse.
- "manifests are mutable pointers" conflicts with §11, which says manifests are "immutable by digest" and identifies tags as mutable.
- "A `HEAD blob` mount lets a push skip layers already present (cross-repo blob mount via `?mount=<digest>`)." §4.1 shows `HEAD` checking for a blob and `POST` mounting it across repos.
- "The real enforcement point is the promotion gate and the admission controller, which refuse to move or run an image whose digest hasn't passed scan." The admission policy in §4.3 checks signatures and never reads `scan_status`. The promotion gate in §4.2 reads it and excludes findings with no available fix.
- "GC must treat them as live whenever their subject is live" conflicts with the code's claim to preserve the full referrer. The sweep marks each referrer's manifest and layers but omits its config blob, which the page lists as part of a manifest.

## case_studies/design_gitops_delivery_pipeline.md
**Clips**

- **overlay-joins-only-matching-clusters** (A)
  - Heading: 4.1 App-of-apps + ApplicationSet (fan-out generation)
  - Idea: Each environment overlay pairs with matching clusters and creates one Application per pair.
  - Rests on: "A matrix generator crosses a `clusters` generator (every cluster matching a label selector) with a `list` or `git` generator (the overlay paths), templating one `Application` per combination."
  - Steps: 1. Send dev and prod overlay cards from Git into ApplicationSet. 2. Send cluster cards with matching color marks from the cluster list. 3. Pair each overlay with its matching cluster and send each pair into the template. 4. Send the two generated Applications to their clusters. 5. Add another prod cluster card and send one more prod Application to it.
  - Numbers: One Application per match from §4.1. Two initial pairs and one added pair in the clip. §2 sizes the fleet at 500 apps × 4 targets = 2,000 Applications.
  - Nearest: `one-file-adds-a-whole-app`. Here overlay and cluster cards meet at a label filter, and a new cluster generates only the Applications whose overlays match.

**Page faults**

- "All **500 apps × 50 clusters** ≈ 25,000 `Application`-equivalents reconciled within one interval" conflicts with §2's 2,000 Applications across four targets per app. About 25,000 is the count of managed Kubernetes objects.
- "A bad release reaches ≤ 1% of prod traffic before metric gate can abort" conflicts with the first 5% weight in §4.3, before analysis starts.
- "Pass → next step." The fixed YAML uses timed pauses and background analysis. A timer advances the weight without waiting for a passing result.
- "Required labels: `app`, `version` (stable vs. canary — this is the dimension the query splits on), `cluster`, `rollout_step`." The queries in §4.3 sum across versions. At 5% canary weight, a fully failing canary and an error-free stable version give 95% combined success. That does not meet the strict `< 0.95` failure condition.
- "Worst case that is three 30s intervals ≈ 90s from first breach to abort, inside NFR6's 2-minute rollback." The same paragraph says failures are cumulative. If bad readings come at 0, 90, and 180 s, the third arrives three minutes after the first.
- "Root cause: AnalysisRun always `Successful` with no condition." The broken Rollout shown in §4.3 never references the AnalysisTemplate, so it creates no AnalysisRun.
- "`CRDs → namespaces → DB migrations → Deployments → ingress`" puts the CRD before the migration. In the §4.2 example, the PreSync migration runs before the Sync-phase CRD.
- "change-detection requests ≈ number of pushes (~300/day)" excludes fallback polling. At 300 s, the page's one-request-per-app poll model still gives `2,000 × 86,400 ÷ 300 = 576,000` requests per day.
- "A hotfix sat unmerged-to-cluster for ~3 hours." The stated one-hour fallback can account for at most one hour before a successful poll. The story gives no other cause for the extra two hours.

## case_studies/design_gpu_training_and_inference_cluster.md
**Clips**

- **checkpoint-lands-before-the-archive-copy** (A)
  - Heading: 9. Common Pitfalls & War Stories
  - Idea: A fast shared store takes the checkpoint burst so training can resume while the archive copy is still moving.
  - Rests on: "Sixty-four nodes writing ~15 GB simultaneously every 15 minutes produced request-rate throttling, so checkpoint writes took 4-6 minutes instead of 60 seconds, during which the GPUs were idle."
  - Steps: 1. Each worker sends its checkpoint shard toward S3. 2. Shards queue at the S3 write path while the GPUs sit idle. 3. Replay the burst with the workers sending shards to FSx. 4. The last shard lands and the GPUs resume training. 5. A copy moves from FSx to S3 while the next training step runs.
  - Numbers: §2 gives 980 GB across 64 nodes, about 15.3 GB per node. The 60 s write budget calls for about 16.3 GB/s in total. §9 reports 4-6 min for direct S3 writes.
  - Nearest: `checkpoint-burst-delays-the-collective`. This clip shows where the checkpoint lands and how that landing frees the GPUs before archival ends.

- **bad-card-sends-a-model-to-the-registry** (A)
  - Heading: 9. Common Pitfalls & War Stories
  - Idea: A GPU fault can travel through a completed training run into a registered model while the node stays Ready.
  - Rests on: "The job completed, the model was registered, and it failed evaluation with metrics that looked like a training bug."
  - Steps: 1. Training sends work to the GPUs. 2. One card throws XID 95 while the node stays Ready. 3. Suspect results flow from that card back into the run. 4. The completed model moves to the registry. 5. Evaluation pulls the model and returns a failure. 6. The investigation follows the run back to the card and its XID event.
  - Numbers: The §9 fine-tune used 8 GPUs. XID 95 arrived 9 hours into the run.
  - Nearest: `ready-node-bad-card`. This clip follows suspect results into the registry and evaluation.

**Page faults**

- "The 8 GPUs a worker gets may be on different" and "hosts, so every all-reduce that should have crossed NVLink crosses" describe a placement the Pod cannot get. The §11 answer says each worker needs its 8 GPUs on one host. Fabric traffic crosses between workers on different hosts.
- The §4.3 “FIXED” manifest requires `kubernetes.io/hostname` for the whole PodSet. Its 64 workers request 512 GPUs on one host. The stated hosts have 8 GPUs each.
- "`backoffLimit: 0` with gang restart is not a detail." The manifest fails the Job after a worker failure. It shows no controller or resubmission step that starts a fresh gang.
- "The scheduler only ever sees jobs that can be placed." §5 says “admission-only means placement quirks remain.” Quota admission and successful placement are separate checks.
- "an admission webhook now rejects any Pod requesting `nvidia.com/gpu` in the research namespaces without a queue label." The fixed manifest puts the queue label on the Job. Its Pod template has no such label, so the stated Pod check would reject those workers.
- "425 GB / 2.6 GB ~ 165 concurrent 8k-token sequences" rounds too early. The exact figure is 2,621,440,000 bytes per sequence. At 425 GB, 162 whole sequences fit. That gives 47 nodes at saturation and 78 at 60% occupancy.
- "roughly 20% of the run's wall clock spent writing checkpoints" does not match 4-6 min writes every 15 min on a wall-clock schedule. That is about 27-40%. If 15 min means compute time between writes, say so.

## case_studies/design_incident_response_system.md
**Clips**

- **gossip-stops-the-other-pages** (A)
  - Heading: Alertmanager HA gossip sizing
  - Idea: Alertmanager peers share the first send record so each waiting replica can drop its own copy of the page.
  - Rests on: "Alertmanager HA uses a gossip mesh (memberlist) to dedup notifications across replicas (each replica independently could notify; gossip ensures only one does)."
  - Steps: 1. Copies of one alert reach three replicas. 2. Each replica has a page ready to send. 3. The first replica sends its page. 4. Its send record travels to the waiting peers. 5. Both peers drop their copies and one page reaches the phone.
  - Numbers: §10 sizes the cluster at 3 replicas and shows a 15 s `--cluster.peer-timeout`.
  - Nearest: `second-delivery-does-nothing`. That clip uses a shared `SETNX` gate. This clip shows a send record traveling between peers to stop their pending sends.

**Page faults**

- "# BROKEN: no grouping, no inhibition. A single node failure pages 50 times." The last comment in the same example gives 1 node alert + 40 Pod alerts = 41 pages.
- "The 40 dependent alerts are recorded in the incident timeline but never page." §4.1 says only alerts that survive inhibition reach the webhook. The page shows no other path into the timeline.
- "Why \"multi-window\" matters: a single 5m window alone would page on any 90-second blip, and a single 1h window alone would take an hour to confirm a real fast burn" overstates both cases. At steady traffic, a 90 s blip at 2% errors averages 0.6% over 5 min. A 60 s outage at 100% errors averages 1.67% over 1 h. Both compare against the stated 1.44% threshold.
- "a fast 14.4x burn (2% of a 30-day budget in 1 hour) pages immediately, while a 1x slow burn tickets." The fast rule has `for: 2m` and a 5 s `group_wait`. The slow rule uses strict `>`, so exactly 1x does not fire. Its `severity: warning` also routes to `slack-only` in the shown config.
- "If `us-east-1` (where production lives) goes fully dark, the paging path in `us-west-2` still pages the on-call engineer to tell them about it." The normal path starts with a webhook from the failed region. The independent heartbeat checker can page on its absence, on the separate detection budget of up to 6 min.
- "a late ack must win over a racing escalation." `GetIncident` and `Notify` are separate calls. An ack can land after the read and before the send.
- "the page still lands inside the budget even on the very first request that hits a dead provider." Both providers get an 8 s timeout. The first can take 8 s and the second can take nearly 8 s more, exceeding 10 s.
- "so retries across providers never double-page." The code records the key only after `Send` returns success. One provider can send and time out, leaving the next provider free to send again.
- "plus steady-state pages: 50/day fully-escalated worst case ~180 sends/day ≈ 0.002/sec" uses the steady-state estimate as the worst case. Full escalation is 50 × 4 × 3 = 600 sends/day. The 180 estimate assumes 10 pages escalate one level.

## case_studies/design_internal_developer_platform.md
**Clips**

- **catalog-walks-back-to-the-callers** (A)
  - Heading: 11. Interview Discussion Points
  - Idea: Catalog ingestion joins references from separate repos so a failure query can walk back from an API to the services that use it.
  - Rests on: "The catalog stores typed edges (`ownedBy`, `dependsOn`, `providesApi`, `consumesApi`) built at ingest time, so blast-radius questions (\"who breaks if `ledger-api` fails?\") are millisecond graph traversals, not manual archaeology."
  - Steps: 1. Separate repo files move into catalog ingestion. 2. The `checkout` references connect to the API, database, and owner nodes they name. 3. A failure marker lands on `ledger-api`. 4. The query walks incoming `consumesApi` edges back to `checkout` and any other callers. 5. Those callers move into the result while unrelated nodes stay in the graph.
  - Numbers: The §4.1 `checkout` example lists 2 consumed APIs, 1 provided API, and 1 database dependency. §2 estimates 4,000 modeled entities.
  - Nearest: `one-query-finds-nodes-and-edges`. This clip shows how repo references become edges before a failure query follows them back to callers.

**Page faults**

- "ingest and index 4000 entities (Components, APIs, Resources, Systems, Domains, Groups, Users)." The §2 breakdown totals 4,000 before adding about 2,000 Users. Including Users gives about 6,000. The opening also calls the 4,000 “services,” while §2 counts about 2,600 Components, including libraries and websites.
- "You collapse a multi-team handoff chain into one declarative transaction." The template publishes the service repo before it opens the infra PR and registers the catalog entry. A later failure can leave the repo behind. The shown flow also has no infra PR merge step.
- "Now a service cannot exist without a valid name and a real owning team." The CI gate uses `grep -q` on the final part of the owner ref. A partial match can pass without any exact Group match.
- "a one-time backfill campaign (catalog query for `spec.owner == null`) re-homed all 310." That query misses non-null invalid owners such as `"payments team"`, which §4.2 gives as an example.
- "provisioning expensive infra (large tier) requires a senior approver group" describes a check the Rego lacks. The rule denies `large` through the template rule and grants a separate platform-team override. It never checks a senior approver group.
- "A second pipeline step" is described but never wired into the shown Composition. Only `patch-and-transform` runs, so the Go function that pins `publiclyAccessible: false` has no effect in that manifest.
- "The Composition writes the connection `Secret` into the XR's own namespace, so the service consumes it as an ordinary namespaced secret with no cross-namespace plumbing." The shown Composition reads an endpoint from a connection secret. It declares no namespaced output Secret or write step.
- "PromQL for the onboarding SLI (fraction of scaffolds completing < 25 min):" The query measures scaffolder task duration among completed tasks. The declared onboarding target runs from intent to CI green. The query does not observe CI green.

## case_studies/design_kubernetes_fleet_upgrade_program.md
**Clips**

- **add-ons-cross-on-either-side** (A)
  - Heading: 4.3 Version skew and the add-on compatibility matrix
  - Idea: An add-on that supports both minors can move first, while a release that supports only the target must wait for the control plane.
  - Rests on: "The ordering rule that comes out of it: add-ons whose support range covers **both** the current and the target minor are upgraded **before** the control plane step; add-ons that only support the target are upgraded **after** it."
  - Steps: 1. Put the cluster on the 1.36 side. 2. Fit the Istio upgrade into its slot while the cluster is still there. 3. Try a target-only add-on in its slot and move it to the waiting lane when it fails to fit. 4. Move the control plane to the 1.37 side. 5. Bring the waiting add-on into its slot.
  - Numbers: The page gives Kubernetes 1.36 to 1.37 and Istio 1.32 support for 1.33 to 1.37. The target-only add-on is unnamed.
  - Nearest: `control-plane-waits-for-old-kubelets` shows one dependency that must move first. Here two add-on releases move on opposite sides of the control-plane step.

- **support-deadline-pulls-clusters-out-of-hold** (A)
  - Heading: 9. Common Pitfalls & War Stories
  - Idea: An expired support grace period lets AKS start upgrades while the team's wave still holds those clusters.
  - Rests on: "From 2027-06-01 AKS upgrades clusters left on unsupported versions after a 60-day grace period, ignoring maintenance windows and deprecated-API usage, possibly overriding a PDB."
  - Steps: 1. Move three exempt clusters into the hold lane. 2. Advance the support clock while the wave gate stays shut. 3. At the end of the grace period, send a provider upgrade to each waiting cluster. 4. Move the clusters through the provider lane while the team lane stays shut. 5. Move a pod past the PDB gate in the case where AKS overrides it.
  - Numbers: The policy gives 60 days and a June 1, 2027 start date. The war story gives three clusters upgraded at 14:00 on a trading day.
  - Nearest: `direct-apply-skips-the-pipeline-check` shows a caller choosing a side path. Here a timer starts a provider action on clusters already held by the team's rollout.

**Page faults**

- `Slack to standard-support end = 426 - 156 = 270 days before any cluster is in danger` mixes release dates. For a cluster leaving 1.36 on the 1.37 train, the 1.36 EKS release predates 1.37 upstream GA by 85 days. The modeled slack is `426 - 85 - 156 = 185` days.
- "control-plane downgrade is never part of the plan." R3 explicitly plans a one-minor EKS rollback if the soak fails.
- The HA peer row marks 1.38 `x` beside 1.37, but gives the rule "within 1 minor of each other". A pair at 1.37 and 1.38 is one minor apart. A peer at 1.36 would make that set span two minors.
- "with the request rate so a one-off kubectl is distinguishable from a hot controller." The query takes the maximum of a gauge. It never reads a request counter.
- "In a 15-cluster batch that is 90 stuck drains" counts PDBs. Multiple PDBs can block the same drain. The page gives no count of affected nodes.
- "A control-plane step does not complete within 90 minutes (assumption: twice the 40-minute model)." Twice 40 is 80.
- "Any cluster over that in `Soaking` halts the wave" uses total monthly spend in the shown rule. The stated SLO applies to upgrade-caused spend on tier-1 clusters per train. The rule filters neither by tier nor by spend since the train began.

## case_studies/design_kubernetes_platform.md
none

**Page faults**

- `Total scheduled pods:     15,000 × 40 = 600,000 pods across the fleet` conflicts with the tenant model. Its 200 teams at about 10 workloads and 4 pods per workload account for about 8,000 pods.
- "Topology-aware hints that keep 70% of traffic same-AZ cut this to ~$36k/month." The baseline already has 70% same-AZ. A 70% cut in the 600,000 cross-AZ calls leaves 180,000 cross-AZ calls per second, or 9% of the 2 million total.
- "the 5,000-pod Job is now rejected at 50" confuses two quotas. `count/jobs.batch: "50"` counts Job objects. `pods: "400"` caps Pod objects.
- "a tenant can `list` namespace metadata they shouldn't." The namespace-scoped `RoleBinding` shown grants no permission to list cluster-scoped Namespace objects.
- `Blast-radius check:     200 < 700 shard threshold → ONE cluster suffices` checks nodes. The stated blast-radius cap checks workloads. Even if the region adds 1,600 workloads to the existing 2,000, one cluster would hold about 44% of the total.
- "$280k/month (~$3.4M/year) if the same 20% win lands across all 50" applies the savings from a 200-worker cluster to the 300-node fleet average. At the page's $42,000 monthly node cost per average cluster, `0.20 × $42,000 × 50 = $420,000/month`.

## case_studies/design_log_aggregation_pipeline.md
**Clips**

- **stack-traces-join-before-kafka** (A)
  - Heading: Q: How do you handle multiline logs like Java stack traces?
  - Idea: The agent joins each file's stack trace before Kafka can interleave messages from the same service.
  - Rests on: "Reassemble at the agent so a full stack trace becomes a single Kafka message, using a start-pattern rule (e.g., lines beginning with a timestamp start a new record; continuation lines without one are appended)."
  - Steps: 1. Send a header from each of two files into one Kafka partition. 2. Send their continuation lines into the same partition and show the two traces interleave. 3. Replay with one open record per file at the agent. 4. Slide each continuation line under its own header. 5. Send the two complete records to Kafka.
  - Numbers: Two files are illustrative. The page specifies one Kafka message per stack trace.
  - Nearest: `same-key-same-partition` shows where records go. This shows which lines must join before a record goes there.

- **query-gets-the-email-before-redaction** (A)
  - Heading: 9. Common Pitfalls & War Stories
  - Idea: A query can return an email while a redaction job waits to clean the index.
  - Rests on: "An auditor found that emails and partial card numbers were *queryable* for up to 24h before the batch ran."
  - Steps: 1. Move a log with a visible email symbol into the index. 2. Send a query to the index and bring the symbol back in the result. 3. Run the batch and remove the symbol from the stored copy. 4. Replay with the redactor before the index. 5. Send the same query and return the log with the symbol covered.
  - Numbers: The page gives up to 24 hours of exposure and 30 days of logs to reindex.
  - Nearest: `file-can-be-read-only-after-the-scan` holds a read until a check passes. Here a read succeeds before cleanup, and moving redaction upstream changes the bytes the index receives.

- **hot-sample-leaves-a-full-archive** (A)
  - Heading: Decision 6: Full retention for ERROR/audit, sampling for DEBUG/INFO under pressure
  - Idea: A DEBUG line missing from the hot index can still be found in the full archive.
  - Rests on: "Mitigated by keeping 100% of DEBUG in the *cold* tier (cheap) while sampling only the hot index."
  - Steps: 1. Send ten DEBUG records and one ERROR record to the fork. 2. Copy them all to the archive. 3. Pass one DEBUG record and the ERROR record into the hot index. 4. Send a query for a skipped DEBUG record to the hot index and return empty. 5. Send it to the archive and bring the record back.
  - Numbers: The page gives a 10% DEBUG sample and 100% cold retention. Ten DEBUG records and one ERROR record illustrate the split.
  - Nearest: `bad-incident-keeps-almost-every-line` shows how log levels change the kept share. Here an omitted record still travels to another store and comes back on a cold query.

**Page faults**

- `0.58 TB per 86.4 ks = 580 MB/s average` has the wrong time unit. At 580 MB/s, 0.58 TB takes about 1 ks.
- "it gives **8 hours of retention at peak**" conflicts with the disk budget. At 2.9 GB/s, 4x compression, and three replicas, 8 hours needs about 62.6 TB. The stated 31 TB buys about 4 hours.
- "the agent simply stops `tail` cursor advancement when the buffer is full" does not describe the shown filesystem output limit. A full `storage.total_limit_size` queue discards its oldest chunks. The FIX also keeps `Skip_Long_Lines On`.
- "Multiline reassembly happens at the *agent* (so a Java stack trace is one Kafka message), and final parsing happens here." Section 3 assigns multiline parsing to the workers. Section 4.2 says reassembly has yet to happen when Kafka picks a partition. The shown Fluent Bit input also has no multiline rule.
- "In-stream redaction centralizes the rules, runs once before fan-out." That covers the successful sink path only. `logs.raw` stores records before redaction, dropped transforms can send original events to `logs.dlq`, and the transform scrubs `.message` only.
- "the \"find one request\" query must open every chunk." An exact `request_id` label selector narrows the streams through the index. The label can still create too many streams.
- "Cold tier in S3 (+ Athena) serves the rare old query at 100x lower storage cost." The page's Loki chunk rate is $0.023/GB-month and its Glacier IR rate is $0.004. That is 5.75x for the same bytes.
- "these are the only places loss can originate." Section 10 shows Kafka deleting unread records at the retention limit. Neither the Fluent Bit drop counter nor the DLQ rate measures that loss.
