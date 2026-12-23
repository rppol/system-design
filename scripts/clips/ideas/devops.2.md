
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

## case_studies/design_ml_platform_infrastructure.md
**Clips**

- **cache-the-pointer-leave-the-data** (A)
  - Heading: 4.9 Pipeline caching: do not re-run a 2-hour preprocess for a hyperparameter change
  - Idea: A preprocess step fails when its output cannot fit in the cache, then succeeds when the cache holds a pointer to the output in S3.
  - Rests on: "The cache lives in a ConfigMap, which is capped at 1 MiB, so memoized steps must output a small pointer (an S3 prefix), never the data itself; a step whose cached output would push the ConfigMap past the limit ends in `Error`."
  - Steps: 1. A dataset enters the preprocess step. 2. The prepared data hits the ConfigMap's size limit and the step stops. 3. Replay with the prepared data going to S3. 4. A small pointer goes into the ConfigMap. 5. The next run takes the pointer past the preprocess step. 6. The prepared data moves from S3 to training.
  - Numbers: The 1 MiB limit applies to the whole ConfigMap. The heading gives two hours for the preprocess step.
  - Nearest: `cache-key-misses-the-code-change` shows a hit on stale data. This clip shows a cache write fail on size, then a hit that sends the next run to S3.

**Page faults**

- “The platform team (say 6 engineers, ~$1.5M/yr loaded) pays for itself in ~5 weeks of savings.” At about $1.4M in monthly savings, $1.5M ÷ 12 is about 2.7 days of savings.
- “22% means you're paying ~3× for the work you get.” At 22% utilization, 1 ÷ 0.22 is about 4.55. The 65% target is about 3× the starting utilization.
- “so most of the 40 models are far lighter than fraud-scorer” does not follow from the fleet average. 22,000 ÷ 120 is about 183 RPS per replica. That mean gives no count of models that handle more than 50 RPS per replica.
- “a team logging metrics one call per step (thousands of HTTP calls per run) is the usual cause” conflicts with §10. One call per step gives 200 calls. One call per metric gives 200 × 25 = 5,000.
- “Rollback is one call that points `@champion` back.” The running service uses the artifact URI pinned in Git. The rollback also needs to change that pin.
- “Promotion lead time (eval pass to 100% traffic)” ends at `@champion` set in the SLO table. The architecture moves that alias before the Git merge and rollout.

## case_studies/design_multi_region_dr_architecture.md
**Clips**

- **reads-cross-while-writes-wait** (A)
  - Heading: 4.3 Failover Orchestration Automation
  - Idea: The surviving region serves reads from its local replica while writes wait for a fenced writer promotion.
  - Rests on: "Pure DNS failover handles *reads*."
  - Steps: 1. Reads enter both regions and reach their local readers. 2. Writes from both regions go to the east writer. 3. East goes dark, and new reads shift west. 4. The west reader keeps answering while west refuses writes. 5. The controller transfers write authority and promotes the west database. 6. A fresh write reaches the west writer and commits.
  - Numbers: §4.2 gives three failed checks at 10-second intervals. Q4 budgets about 60 seconds for writer promotion.
  - Nearest: `failover-waits-for-check-and-ttl` shows clients waiting to find the survivor. This clip shows reads already completing there while writes still hit a closed gate.

**Page faults**

- “Async storage replication keeps p99 lag < 1s, which meets RPO < 1s.” A p99 below one second leaves room for lag above one second. The requirement sets a maximum for hard region loss.
- “measures actual RTO/RPO” overstates the drill. The timer starts at the failover trigger, after any detection delay. The script checks whether one sentinel survived and never uses `PRIMARY_LSN` to measure the missing tail.
- “Re-fence: `acquireWriteAuthority(from=usw2, to=use1)`.” The function requires a lease stale for more than 30 seconds. The healthy west writer renews it every five seconds, so the planned call fails while renewal continues.
- “45s is also the point at which the fence's 30s lease-staleness condition is comfortably satisfied” conflicts with §4.3. A partitioned primary can keep renewing every five seconds throughout that window.
- “Monotonic fencing tokens stamped on every write let the database reject stale-generation writes.” The sample uses `uuid.NewString()`. It can check token equality, but the UUID gives no ordering for Runbook 2.
- “DNS keeps handing clients the dead region for up to an hour.” The broken record is static. After its 3,600-second TTL, a fresh lookup still returns the same address. The fixed alias examples also set no 10-second TTL.
- “If we needed sub-3-min, we'd move to Global Accelerator to remove DNS from the path.” Removing the full 10 + 30 seconds from the stated 265-second budget leaves 225 seconds, or 3 minutes 45 seconds.
- “The secondary must be able to absorb **100% of production load** the instant it becomes primary, even if it idles at 30% warm.” The sizing block allows the app tier 90 seconds to reach 100%.
- “Headroom rule: provision for 2× peak (batch settlement bursts) → plan for ~120 MB/s.” §2 gives peak settlement traffic of about 100 MB/s. Double that is 200 MB/s. The 120 MB/s figure doubles the sustained rate.
- “$6,720 app + $5,250 Aurora” conflicts with the table. Three Aurora instances at $2,100 give $6,300, for a primary total of $13,020.
- “Annualized ≈ **$116K–$132K/year**” uses the earlier monthly estimate. The worked example's $10,400–$11,700 per month gives $124,800 to $140,400 per year.

## case_studies/design_multi_tenant_platform.md
**Clips**

- **pods-wait-at-the-syncer** (A)
  - Heading: (c) Named runbooks
  - Idea: A healthy virtual API accepts Pods that never reach idle host nodes while its syncer falls behind.
  - Rests on: "Tenant reports pods stuck `Pending` inside their virtual cluster while the host namespace shows healthy capacity."
  - Steps: 1. A tenant submits a Pod to the virtual API. 2. The syncer sends a host copy to an open node and it starts. 3. More Pods arrive at the virtual API and wait at the lagging syncer. 4. The host nodes stay empty beside the growing line. 5. The syncer recovers and sends copies to the host. 6. The host scheduler places them on the same nodes.
  - Numbers: One Pod shows the normal path before the burst. The runbook gives no lag duration or burst size.
  - Nearest: `syncer-copies-the-pod-to-the-host` shows which objects cross. This clip shows accepted Pods stuck on the virtual side while the host still has room.

**Page faults**

- “~$151,300/month” for 108 dedicated nodes is off by a factor of five. 36 × 3 × $0.384 × 730 = $30,274.56 per month. At the page's 70% shared-cost assumption, the shared figure is about $21,192 and the premium is about $9,082. The 43% ratio holds.
- “~63 extra pods” in §10 uses the single-replica estimate. §2 says to use 13 × 3 + 8 × 7 = 95 pods for the stated dev and production mix.
- “~6-7 pods” does not match the listed HA components. Two API servers, two or three store replicas, and one syncer add up to five or six. A two-member quorum store also loses quorum when either member fails.
- “2-3x the platform-overhead growth of the held column” compares totals. Growth from Year 0 is 141 versus 21 vCluster pods, about 6.7×, and $657 versus $73 in monthly control-plane fees, 9×.
- “Six of nine rows are "no" or "only if you built the fence yourself."” The table has five **No** rows and two **Only with** rows, for seven.
- “that information is not namespace-scoped and is visible cluster-wide by default.” The same section says a namespace-scoped `edit` binding grants no access to those cluster-scoped types. Listing them needs a separate grant.
- “an empty `egress: []` with no `policyTypes` field silently defaults to `policyTypes: [Egress]` only” reverses the default. Kubernetes defaults to `Ingress` and adds `Egress` only when the policy contains at least one egress rule. The shown manifest denies ingress and leaves egress open.
- “so there is never a window where a namespace exists without both policies” does not follow from one reconciliation. The namespace and policies are separate API writes.
- “`LimitRange`'s `max` field is the line that actually prevents one Job from consuming the whole team's quota” confuses a container cap with a Job cap. Eight containers at the 4-CPU cap can consume the full 32-CPU request quota.
- “new pods `Pending` with `exceeded quota` in events.” §4.2 says admission rejects those Pods. No Pending Pod exists.
- “Any migration touching stateful data (a `PersistentVolumeClaim`) needs an explicit copy step regardless of which two rungs are involved” conflicts with §4.8's namespace-to-node-pool example, which keeps the existing objects and needs no data copy.
- “Only a dedicated cluster closes both simultaneously, which is exactly why it is the most expensive rung.” §4.6 describes a vCluster paired with a dedicated node pool, which also closes both gaps.
- “the lighter `k3s` distro vCluster also supports” conflicts with the version anchor and the same decision's final bullet. The v0.38 chart offers only `k8s`.
- “Is PodSecurityPolicy still usable if a cluster is running an older Kubernetes version?” The answer says no, but the page dates deprecation to v1.21 and removal to v1.25. Clusters before v1.25 can still have the API.

## case_studies/design_observability_platform.md
**Clips**

- **one-dot-opens-one-request** (A)
  - Heading: 4.4 Tempo: trace block store + service graphs
  - Idea: A metric exemplar takes the engineer from a spike to one checkout request, then to the log lines from that request.
  - Rests on: "Closing the loop: metric exemplar → `trace_id` → Tempo trace → `trace_id` in log line → Loki logs."
  - Steps: 1. Checkout requests feed a chart and a log stream. 2. A trace ID rides onto the chart with one point on the spike. 3. A click sends that ID to Tempo. 4. The matching spans come back and join into a trace. 5. The same ID goes to Loki, and matching lines move from the log stream beside the trace.
  - Numbers: Use 600 ms for the example request. It passes the page's `duration > 500ms` filter.
  - Nearest: `one-number-through-all-services` follows an ID through calls. Here the viewer starts at an aggregate chart and uses the ID to fetch one trace and its logs from two stores.

**Page faults**

- "Index is tiny because Loki indexes only labels, not log lines (~1-2% of chunk size → ~2-4 GB/day index in object store)." At 2 TB/day of chunks, 1% to 2% is 20 to 40 GB/day.
- "30 days hot-queryable; 90 days cold in object store" gives 120 days if read as two tiers. The sizing gives 30 hot days plus 60 cold days, or 90 total.
- Runbook 2 says "usually an unbounded LogQL `{}` scan". Section 4.3 says the parser rejects `{}`. The scan in the war story uses `{namespace=~".+"}`.
- "We accept that trace latency for the guarantee that no error trace is lost." At 200,000 traces per gateway and a 30 s wait, a gateway taking more than about 6,667 new traces/s fills its buffer before the first decisions. The page gives no way to retain every error trace once the buffer fills.

## case_studies/design_secrets_management_platform.md
**Clips**

- **shorter-leases-keep-the-same-seats-full** (A)
  - Heading: Read traffic and lease math
  - Idea: Shorter leases make the same clients replace their database users more often, so the lease table stays full while role changes pile up at the database.
  - Rests on: "Shortening the TTL does not shrink your lease table; it multiplies your DDL rate."
  - Steps: 1. Fill two rows of lease slots with the same number of clients. 2. On the one-hour side, expired leases leave their slots and replacement leases move in. 3. On the one-minute side, the same slots empty and refill much faster. 4. Each swap sends one drop and one create to the database. 5. The database queue grows on the one-minute side while both rows stay full.
  - Numbers: Section 2 models a fixed population of 9 million leases. With replacement at expiry, 9 million ÷ 3,600 s = 2,500 replacements/s and 9 million ÷ 60 s = 150,000 replacements/s. Each replacement creates one role and drops one role.
  - Nearest: `relogin-mints-a-new-db-user-each-time` shows extra users piling up after repeated logins. Here each old user leaves as its replacement arrives, so churn rises while the live count stays flat.

**Page faults**

- `active_leases = 2,500 × 3,600 = 9,000,000` requires 2,500 new leases/s for a full hour with no early revocations. The page calls 2,500/s a rollout peak and also includes renewals in that rate. Renewals in place add no new leases.
- "A leaked dynamic cred is valid up to 1h." One hour is the default lease TTL. The same user can stay valid through in-place renewal up to the configured 24-hour maximum.
- Q3 says "revoking the SA or rotating the projected token invalidates access." Section 3 shows that Vault issues its own one-hour token after login. Rotating the projected token does not revoke an already issued Vault token.
- The worked example targets "8 regions" and promises local reads without cross-region latency in Q11. The cost table covers one primary and three read regions. The DR standby adds no read region.

## case_studies/design_zero_downtime_infra_migration.md
**Clips**

- **bulk-copy-takes-its-own-link** (A)
  - Heading: Bulk Backfill: how long to copy 200TB?
  - Idea: Moving the backfill onto its own circuit lets live changes keep crossing while the historical copy runs.
  - Rests on: "The production 10 Gbps circuit is never touched by bulk traffic, so CDC and dual-write keep their headroom."
  - Steps: 1. Send small live changes from source to target on the production link. 2. Add large backfill blocks to that link and show live changes waiting behind them. 3. Open the dedicated link and move the bulk stream onto it. 4. Keep sending live changes on the production link while bulk blocks cross in parallel. 5. Let bulk blocks queue at target ingest while live changes still have room on the production link.
  - Numbers: Section 2 gives 200 TB, a 10 Gbps production link, a 100 Gbps bulk link, and 70% utilization. In decimal units, that is about 63.5 h versus 6.35 h on the wire. The page estimates about 24 h end to end on the dedicated path.
  - Nearest: `unthrottled-move-fills-the-nic` shows bulk traffic starving clients on one link. Here the bulk stream moves onto a second physical link and both streams keep moving.

**Page faults**

- `200 TB = 200 * 1024 * 1024 MB = 209,715,200 MB` mixes binary and decimal units. At 1,250 MB/s, 200 decimal TB takes 44.4 h. At 875 MB/s it takes 63.5 h, and at 8,750 MB/s it takes 6.35 h.
- `Daily WAL/binlog volume = 180 MB/s * 86,400 s ≈ 15.2 TB/day` gives 15.552 TB/day. Six days give 93.312 TB, so the downstream 91 TB estimate is also low. At the stated transfer price, the orders share costs about $2,333/month.
- "Each shift moves at most 1% of a single service's traffic before a soak-and-gate check, and services migrate independently rather than in a flag day." The stated 5% to 25% step moves 20 percentage points. The 50% to 100% step moves 50.
- Section 4.4 says a target-only write is "streamed back to the source before the source resumes authority." The rollback code makes the source authoritative before it calls `reverseCDC.DrainTo`.
- "Any service or data store can revert to source-only in under 10 minutes, at any phase, without data loss." The decommission phase stops reverse CDC and tears down the source.
- The outbox comment says "same source txn". The code calls `source.Upsert` and `outbox.Enqueue` separately and returns success even when enqueue fails. CDC must recover the write in that case.
- Q11 says the parity gate blocks the shift "until divergence is provably zero." The chunk hash covers ID, update time, and payload version. A changed payload with those fields intact can pass the hash and escape the sample.
- `CUTOVER_ALLOWED` requires `target_error_rate <= baseline`. The interview answer allows a target error rate "within +0.1%" of baseline. Those rules give different answers when the target is slightly worse.

## certificate_and_pki_lifecycle/certificate_and_pki_lifecycle.md
**Clips**

- **browser-fetches-the-missing-intermediate** (A)
  - Heading: 6.1 X.509 and chain of trust, as an operator needs it
  - Idea: A browser fetches the missing link in a certificate chain while a client without that lookup stops at the gap.
  - Rests on: "A missing intermediate is the classic \"works in the browser, fails in curl\" bug: some clients can fetch a missing intermediate, server-side clients generally do not."
  - Steps: 1. Both clients send requests to the same server. 2. The server sends the leaf alone to both. 3. Both try to connect it to the root they already hold. 4. The browser fetches the intermediate and slots it into the gap. 5. The browser proceeds while the other client stops.
  - Numbers: One leaf, one missing intermediate, and one trusted root in the clip.
  - Nearest: `new-ca-signs-before-anyone-trusts-it`. Both clients already hold the root. Only one can fetch the missing link.

- **wildcard-sends-the-proof-to-the-wrong-zone** (A)
  - Heading: 6.2 ACME in cert-manager: issuers and solvers
  - Idea: A wildcard DNS alias sends the solver's TXT write to the load balancer name.
  - Rests on: "A `*.example.com CNAME lb.example.org` then sends the TXT write to `lb.example.org`, which fails."
  - Steps: 1. The solver sends a lookup for `_acme-challenge.example.com`. 2. The wildcard returns the load balancer alias. 3. The solver follows it and sends the TXT write to the wrong zone. 4. The write bounces back. 5. Add an explicit challenge alias and replay the write into the dedicated zone.
  - Numbers: One wildcard and one explicit challenge alias from the solver example.
  - Nearest: `first-route-takes-the-payments-page`. Here a DNS answer sends a later write to a different zone.

- **public-dns-is-ready-while-the-solver-waits** (A)
  - Heading: 6.2 ACME in cert-manager: issuers and solvers
  - Idea: The CA can see the proof, but the solver keeps the order waiting because its own DNS view cannot see it.
  - Rests on: "cert-manager 1.21 added `waitInsteadOfSelfCheck` (skip the self-check and wait a fixed time) for split-horizon DNS and NAT-hairpin setups where cert-manager cannot see what the CA sees."
  - Steps: 1. The solver writes the proof to public DNS. 2. Its local query returns empty. 3. The order waits while the solver sends another query. 4. Replay with a fixed wait. 5. The order moves to the CA, which finds the proof in public DNS and issues the certificate.
  - Numbers: The retry interval is 10 seconds in section 6.2. The page gives no fixed wait duration.
  - Nearest: `flattened-lookup-picks-the-wrong-edge`. Here the local DNS answer keeps a second party from making its own check.

**Page faults**

- "a 6-day one about 82 times." Renewal every 4 days gives 365 ÷ 4 = 91.25 per year. About 82 applies to the 160-hour profile.
- "it multiplies every ticket, every DNS-01 validation and every deploy-time reload by about 8.4 between 2026 and 2029." The table's 200-day and 47-day rows give 11.65 ÷ 2.74 ≈ 4.25. The 8.4 factor starts at 398 days.
- "the sixth in seven days is refused, with no override available." The table gives one refill about every 34 hours. A sixth request can pass within seven days if a slot has refilled.
- "5,000 pods on 72-hour certificates is about 1,700 issuances a day." At the section's two-thirds renewal point, renewal is every 48 hours. That gives 2,500 issuances per day.
- "the ticket fires when two thirds of that slack is gone (2/9 of the lifetime left), the page when two thirds of what remains is gone (1/9)" The ticket spends one third of the initial slack. The page spends half of what remains at the ticket.
- "28 days and critical at 14 days left, which are the right numbers for a 90-day world and too late for a 47-day one." Both thresholds fire earlier than the page's own 47-day thresholds of 10.4 and 5.2 days left. The 28-day warning also fires before scheduled renewal.
- "`x509_cert_not_after - time() < 30 * 86400` is silent for a 398-day certificate until the last month and permanently firing for a 47-day one." On a 47-day certificate that renews on schedule, the alert fires from day 17 to about day 31.3, then clears.
- "the public estate renews itself at 6.3 events per working day without a person" The 6.3 figure uses 140 certificates at 47 days. The fix selects the 45-day `tlsserver` profile, which gives about 6.5 renewals per working day if the count stays at 140 and the year has 260 working days.

## ci_cd_fundamentals/ci_cd_fundamentals.md
**Clips**

- **outer-queue-drops-a-deploy-before-it-reaches-the-inner-queue** (A)
  - Heading: Parallelism and the dependency graph
  - Idea: The workflow queue drops a pending production run before it can enter the deploy job's longer queue.
  - Rests on: "By default only one run may wait: a newer queued run cancels the older *pending* one."
  - Steps: 1. The first merge enters the workflow and starts deploying. 2. The second merge waits at the workflow gate. 3. The third merge arrives and pushes the second out. 4. The first deploy finishes. 5. The third moves on while the deploy queue never sees the second.
  - Numbers: Three merges show the flow. The default workflow queue holds one pending run. The deploy job can hold up to 100.
  - Nearest: `newer-push-kills-the-half-done-deploy`. The active deploy finishes here. The waiting run disappears at the outer gate.

- **pull-request-cache-returns-only-to-its-own-reruns** (A)
  - Heading: Cache-key design
  - Idea: A PR can pull a cache from its base branch, but its own save stays on its merge ref.
  - Rests on: "A `pull_request` run can also restore from the base branch, and its own saves go to the merge ref `refs/pull/<n>/merge`, so only re-runs of that PR can read them."
  - Steps: 1. Two PR jobs pull copies of the same cache from the base branch. 2. The first PR saves an updated cache on its merge ref. 3. Its rerun pulls that save. 4. The other PR asks for the same key and gets no copy. 5. The base branch still holds its original cache.
  - Numbers: Two PRs and one base branch show who can read each save.
  - Nearest: `fork-run-writes-the-cache-the-release-reads`. Here the saved cache can travel back only to reruns of its own PR.

**Page faults**

- "`queue: max                    # keep up to 100 waiting deploys instead of dropping all but one`" The workflow-level group still has a one-run pending queue. It can drop runs before they reach the deploy job.
- "`# tag by commit SHA -> traceable, immutable`" The page says tags can move. A commit SHA in the tag name does not pin the image digest.
- "which is exactly the difference between the sub-10-minute PR feedback the Best Practices call for and the 40-minute pipeline Pitfall 3 warns gets bypassed." The example saves 342 seconds per run. Applied to 40 minutes, that leaves 34 minutes and 18 seconds.
- "Past the point where the fixed 1.5 minutes dominates, more shards add cost without adding speed." In the page's balanced model, `40 / shards + 1.5` still falls as shards increase. The gains shrink.

## ci_cd_platforms/ci_cd_platforms.md
none

**Page faults**

- "Pipelines are Kubernetes CRDs; each step is a Pod; ideal when your platform *is* Kubernetes." The Tekton example uses one Pod per Task. A Task can contain multiple steps.
- "`autoscaled pool   603 / 3 = 201 node-hours x $0.40 = $80.40`" This assumes full packing. Holding the stated 18 peak nodes and 2 off-peak nodes for their respective periods gives 208 node-hours and $83.20 per day.
- "Docker-in-Docker with `--privileged` defeats every row of this table" Privilege inside a per-job VM still leaves the VM boundary shown in the table.

## cloud_cost_optimization_finops/cloud_cost_optimization_finops.md
none

**Page faults**

- "a 70/30 split does not give you 70% of Spot's discount" The page's own formula gives exactly that. `0.70 × 90% = 63%`, and `0.70 × 70% = 49%`.
- "even downsizing twice leaves the instance mostly empty" Two halvings multiply utilization by four. An instance at 14% CPU and 19% memory passes the idle check and would reach 56% CPU and 76% memory.
- "But it is the only row that keeps burning money after the drop, and on a 3-year term that $1,500/month runs for the rest of the commitment." The 80% row also wastes $500 per month. It bills $4,000 for $3,500 of discounted use.
- "A tag policy in AWS Organizations rejects/flags resources missing required tags." The example sets tag spelling and enforcement scope. It shows no required-tag rule or SCP that rejects an untagged resource.

## cloud_cost_optimization_finops/gpu_and_ai_finops.md
**Clips**

- **booked-gpus-wait-for-late-training** (A)
  - Heading: The purchase instruments, with the GPU-specific rung
  - Idea: A Capacity Block holds a group of GPUs for a fixed window, and the first hours go unused when training starts late.
  - Rests on: "The cost is flexibility: you pay for the booked window whether you use it or not, and the purchase is non-cancelable and non-modifiable."
  - Steps: 1. Reserve eight adjacent GPU slots on a future timeline. 2. The window opens and its first two hours pass with the slots empty. 3. The training job arrives and takes all eight slots together. 4. It runs through the remaining eight hours. 5. The bill collects all ten hours from each slot.
  - Numbers: The page gives eight GPUs per B200 instance and $14.208 per booked GPU-hour. An illustrative 10-hour window with 8 hours used gives 80 booked and 64 useful GPU-hours, or $17.76 per useful GPU-hour.
  - Nearest: `block-ends-between-two-checkpoints`. Here the loss is empty time before training starts. The reserved group is ready when the job arrives.

**Page faults**

- "a Block has no break-even" The page calculates a utilization break-even of `$14.208 ÷ $14.2416 ≈ 99.76%`. The parent's break-even in months does not apply.
- "doubling-and-a-half your efficiency" Moving from 20% to 60% triples efficiency.
- "A card allocated, with almost no framebuffer in use, for an hour, is a notebook someone forgot." `GpuAllocatedButIdle` checks framebuffer and SM activity. It never checks allocation or whether a notebook owns the card.
- "They ran the three-number query for the first time" The case counts finished Job Pods and unowned DRA claims as allocated. The allocation query counts requests from running Pods, so it cannot produce that breakdown.
- "At $113.9328/hr the fleet lists at **$1,330,000 a year** in compute alone" At 16 nodes and 8,760 hours, annual compute is $15,968,821. The stated $1.33M is about one month.
- "`21  = $2,620/day`" At the stated rate, `21 × $14.2416 × 24 = $7,177.77` per day.
- "`$14.2416 / 0.23  =  $61.92 per useful GPU-hour`" This applies the 23% rate to every paid card. The case gives that rate for 99 live cards. Fleet-wide, `128 × $14.2416 ÷ (99 × 0.23) ≈ $80.06` per useful GPU-hour.
- "roughly $610,000 / yr compute before the commitment discount" At 72 cards, `72 × $14.2416 × 8,760 = $8,982,461.95` per year before discounts.

## cloud_fundamentals_and_aws/cloud_fundamentals_and_aws.md
**Clips**

- **each-subnet-takes-five-addresses** (A)
  - Heading: VPC + security group (Terraform)
  - Idea: Splitting the same address block into smaller subnets takes five addresses out of use each time a subnet forms.
  - Rests on: “The fixed 5-address reservation is the term to remember, because it is a *constant* subtracted from an *exponential*: negligible in a /24 but a third of a /28.”
  - Steps: 1 Slide 256 address tiles into one `/24`. 2 Move five to its reserved tray. 3 Reset and split the tiles into four `/26` blocks. 4 Move five from each block to its tray. 5 Reset and split into sixteen `/28` blocks. 6 Move five from each block and compare the three piles left for hosts.
  - Numbers: The page gives 256, 64, and 16 addresses per block and five reserved per subnet. The same `/24` space leaves 251, 236, or 176 usable addresses.
  - Nearest: **pods-eat-the-subnet-before-the-cpu**. This clip shows subnet boundaries taking addresses out of use before any Pod arrives.

- **reader-acks-before-it-can-take-over** (A)
  - Heading: RDS Multi-AZ instance, Multi-AZ cluster, and read replicas
  - Idea: A reader can acknowledge a write before it applies it, so promotion can still wait for that write after the writer fails.
  - Rests on: “The cluster mode runs only on instance classes with local NVMe (`db.m6gd`, `db.r6gd`, `db.r8gd` and similar), and its failover time grows with replica lag, because a reader must apply outstanding transactions before it is promoted.”
  - Steps: 1 Send a transaction from the writer to both readers. 2 Let the first reader return an acknowledgment while its transaction waits in the apply queue. 3 Send the commit reply from the writer to the client. 4 Remove the writer and queue a new write at the writer endpoint. 5 Move the outstanding transaction from the reader’s queue into its database. 6 Promote that reader and send the waiting write to it.
  - Numbers: The page gives one writer, two readers, three AZs, and one reader acknowledgment per commit. The clip follows one transaction.
  - Nearest: **raft-commit-at-second-answer**. This clip follows an acknowledged transaction through the reader’s apply queue after the writer fails.

**Page faults**

- “Without it, the policy blocks IAM and Route 53 for the whole OU.” The preceding sentence puts their global calls in `us-east-1`, which the policy already allows.
- “The effective permission is the intersection of the three policy types.” The page later says, “In the same account, a bucket policy that names an IAM **user** or a role **session** ARN grants access directly, and an implicit deny in the boundary does not stop it.”
- “The legitimate caller makes two calls.” The example makes three HTTP calls. It gets the token, looks up the role name, and then gets the credentials.
- “That is exactly why the redundancy has to cross AZs: two instances in one AZ are parallel on paper and serial in reality.” The instances remain parallel. The AZ is a shared dependency that can take out both.

## cloud_networking_and_cdn/cloud_networking_and_cdn.md
**Clips**

- **service-name-crosses-overlapping-networks** (A)
  - Heading: VPC Lattice and Cloud WAN
  - Idea: A service name directs a request through the Lattice proxy to a remote target whose address overlaps the client’s network.
  - Rests on: “Because nothing is routed between VPCs, **overlapping CIDRs are allowed**.”
  - Steps: 1 Place a local host and a remote service in separate VPCs at the same address. 2 Send a request to that address and let the local host receive it. 3 Send a DNS query for the remote service and return the Lattice endpoint address. 4 Send the request to that endpoint. 5 Let the proxy forward it to the remote target and carry the reply back.
  - Numbers: Pitfall 2 gives two VPCs that both use `10.0.0.0/16`. The matching host addresses are illustrative.
  - Nearest: **same-pod-address-never-leaves-home**. This clip adds the named service path that reaches the remote target despite the address overlap.

**Page faults**

- “At 5 the two are level.” The table gives 10 peerings and 5 attachments at 5 VPCs. The counts tie at 3 VPCs.
- “A cold object is where TTL decides everything: at 0.05 req/s (one request every 20s), a 60s TTL yields only 3 requests per window, so 1 in 3 is a miss and the hit ratio collapses to 66.67%.” The rate alone gives no exact hit ratio. For example, with Poisson arrivals and instant cache fills, each cycle has one miss and three expected hits, so the hit ratio is 75%. The page’s formula also returns a negative hit ratio when `lambda x TTL` is below 1.
- “But note the floor: 60s of blackholed users is still 60s of errors, and no health check anywhere makes it smaller.” The table gives 60 s as the maximum residual cache wait and 30 s as the average. Section 6 also shows how detection can extend the outage to 90 s with a 60 s TTL.
- “Only a Transit Gateway (the hub-and-spoke diagram in section 5) gives every VPC transitive reachability.” The section 4 table also lists Cloud WAN as transitive within a segment.

## configuration_management/configuration_management.md
none

**Page faults**

- “FIX: use an idempotent module that ensures the line exists exactly once.” The shown `lineinfile` task with `state: present` leaves existing duplicates in place. The broken task’s three copies can still be there after the fix runs.
- “the all-at-once outage became impossible (`serial: 10%` rolling)” The example changes eight of the 80 hosts per batch and has no health check between batches. A bad config can still reach all 80.

## container_runtimes_and_oci/container_runtimes_and_oci.md
none

**Page faults**

- “The runtime stack has three layers, standardized by the **OCI (Open Container Initiative)**” The page lists OCI’s image, runtime, and distribution specs. Kubernetes defines CRI, and the pod shim described here is part of containerd.
- “Schedules pods, calls CRI” The scheduler assigns Pods to nodes. As the RuntimeClass section describes, the scheduler chooses an eligible node, and the kubelet on that node calls CRI.

## container_runtimes_and_oci/oci_image_formats_and_lazy_pulling.md
**Clips**

- **smoke-test-prefetch-leaves-serving-files-behind** (A)
  - Heading: 10. Common Pitfalls
  - Idea: eStargz prefetches the files the smoke test opened, so the first real request waits for files the test skipped.
  - Rests on: “`ctr-remote image optimize` orders the prioritised set from an observed startup profile.”
  - Steps: 1 Run a smoke test that opens a health-check file and exits. 2 Move that file to the front of the rebuilt layer. 3 Prefetch it to a fresh node and pass the health check. 4 Send a real request and hold it while its serving files cross from the registry. 5 Repeat with a profile that exercises the serving path. 6 Prefetch those files and let the same request complete from local reads.
  - Numbers: One health-check file and two serving files for the demo. The page gives no file counts or timings for this pitfall.
  - Nearest: **one-file-costs-the-whole-stream**. This clip shows two seekable pulls whose profiles put different files in the prefetch set.

- **weekly-model-update-skips-the-image-push** (A)
  - Heading: Scenario: a model-serving fleet where the GPU was idle for 40% of every scale-out
  - Idea: Mounting the model from a shared volume lets model updates reach serving nodes without changing the runtime image.
  - Rests on: “Pull time roughly halved on its own, and weekly model updates stopped being image pushes at all.”
  - Steps: 1 Send the updated model into the image build as the final layer. 2 Push that layer to the registry and pull it to a serving node. 3 Switch to the runtime image and mount the model from a shared volume. 4 Send the next model update to the volume. 5 Start a serving process from the same runtime image and open the updated model from the mount.
  - Numbers: The case gives a 900 MB model that changes weekly. The image shrank from 5.8 GB to about 2.1 GB after the model move, the runtime base switch, and the removal of build tools.
  - Nearest: **push-sends-only-new-layers**. This clip shows the updated model taking the volume path while the image digest stays fixed.

**Page faults**

- “An OCI layer is a **tar archive, gzip-compressed, addressed by the digest of the compressed blob**.” The media-type list also includes uncompressed tar and zstd-compressed tar.
- “Lazy pulling works inside that constraint rather than replacing it.” The Nydus section says it converts the image into RAFS, with metadata and data in separate blobs.
- “SOCI takes the opposite position: **do not modify the image**.” That describes Index Manifest v1. The page specifies v2, which changes the image manifest and its digest while preserving the layer bytes.
- “a model-serving fleet where the GPU was idle for 40% of every scale-out” The case gives roughly three minutes of image pull in just over four minutes to Ready. The pull alone took roughly three quarters of that baseline scale-out.

## containers_and_docker/containers_and_docker.md
**Clips**

- **only-build-output-boards-the-image** (A)
  - Heading: Multi-stage build (the standard pattern)
  - Idea: A build stage uses source and tools, then passes only selected output into the image that ships.
  - Rests on: "The toolchain, source, and intermediate files never ship."
  - Steps: 1. Source and tools enter the builder. 2. The builder produces `dist/` and installs `node_modules`. 3. Those directories cross into the runtime stage. 4. The builder disappears with the source and tools. 5. The runtime image moves to the registry.
  - Numbers: §5 illustrates a 900 MB toolchain and an approximately 80 MB runtime image.
  - Nearest: `push-sends-only-new-layers`. That clip skips layers the registry already has. Here the toolchain stays behind even on the first push.

- **cold-runner-recovers-the-builder-layer** (A)
  - Heading: Sharing the build cache across CI runners
  - Idea: A fresh runner can reuse an install layer from the builder stage if the previous runner exported it.
  - Rests on: "A cache mount lives on one builder."
  - Steps: 1. A runner builds the install layer. 2. Show two exports. `min` leaves that layer behind, and `max` sends it to the registry cache. 3. The first runner disappears. 4. A fresh runner on each path asks for the install layer. 5. One rebuilds it, and the other pulls it from the registry.
  - Numbers: The case study gives 6 min before and about 40 s after for a code-only rebuild. It attributes the cross-runner hit to registry export and import.
  - Nearest: `source-edit-busts-the-install-layer`. That clip keeps the cache in place. Here the builder disappears, and the export decides which layer survives.

- **lan-reaches-the-container-but-the-host-cannot** (A)
  - Heading: Docker networking modes
  - Idea: A LAN peer can reach a macvlan container while its own host needs a separate macvlan interface to reach it.
  - Rests on: "**A macvlan container cannot talk to its own host.**"
  - Steps: 1. A LAN peer sends a packet to the container. 2. The packet crosses the switch and arrives. 3. The host sends a packet from its parent interface, and the packet stops. 4. Add a macvlan interface on that parent. 5. The host sends through the new interface, and the packet arrives.
  - Numbers: One host, one container, and one LAN peer illustrate the restriction. The page gives no timings.
  - Nearest: `second-hop-on-peering-just-times-out`. That clip loses transit traffic between networks. Here a LAN peer gets through while the container's own host cannot.

**Page faults**

- "Why did the `npm ci` cache mount cut code-only rebuilds from 6 min to ~40 s?" The case study says the fresh runner pulled the cached `npm ci` layer from the registry. The local mount alone could not supply it.
- "a BuildKit secret mount exists only inside that one `RUN` and is gone the moment it exits." The mount does disappear, but the fix writes the token into npm's config and leaves that file in the layer.
- "which is the signal-handling pitfall in §12." The page has no §12.

## continuous_profiling/continuous_profiling.md
**Clips**

- **one-pod-event-goes-to-every-agent** (A)
  - Heading: 10. Common Pitfalls
  - Idea: A cluster-wide watch sends every pod event to every node agent, while node selectors send each event to its own node's agent.
  - Rests on: "Five hundred Alloy pods each ran a cluster-wide pod watch, and API server watch traffic grew with node count times pod churn."
  - Steps: 1. A pod starts on one node. 2. The API server copies its event into every agent's watch. 3. More pods start, and copies fill the same paths. 4. Add the node selectors. 5. A new pod event travels only to the agent on its node.
  - Numbers: The pitfall gives 500 Alloy pods. With one agent per node, one pod event goes from 500 deliveries to one.
  - Nearest: `one-commit-syncs-two-thousand-apps`. That commit starts work in every matching app. Here 499 agents receive an event for a pod they cannot profile.

- **profile-lands-before-its-index-entry** (A)
  - Heading: 5.1 The profiling pipeline on Kubernetes
  - Idea: Profile bytes reach object storage during a metastore outage, and replay makes them findable after recovery.
  - Rests on: "If the metastore is down, segment-writers park metadata in a dead-letter area in object storage and the metastore replays it later."
  - Steps: 1. A segment writer puts profile bytes in object storage. 2. The index entry reaches the offline metastore and stops. 3. The writer parks the entry in object storage. 4. The metastore returns and replays the entry into its index. 5. A query follows that entry to the bytes already in place.
  - Numbers: One segment and one index entry illustrate §5.1. The page gives no outage length.
  - Nearest: `backend-down-logs-wait-on-disk`. That clip holds the log bytes before delivery. Here the profile bytes arrive, and only their index entry waits.

**Page faults**

- "Parca samples at 19 Hz because 19 is prime, and `perf` users pick 99 Hz instead of 100 Hz for the same reason." 99 is `9 × 11`. The shared reason is to avoid alignment with periodic work.
- "Alloy's `pyroscope.scrape` pulls them on a 15 s `scrape_interval` with a 10 s `scrape_timeout`." The next table says the CPU request asks for `15 − 1 = 14 s` of profiling. With both stated defaults, the scrape times out 4 s before the profile can finish.

## deployment_strategies/deployment_strategies.md
**Clips**

- **two-stable-copies-filter-the-shadow-diff** (A)
  - Heading: Traffic shadowing (dark traffic)
  - Idea: Diffy uses differences between two stable replies to filter ordinary variation out of the candidate comparison.
  - Rests on: "Twitter's open-source Diffy runs the request against the candidate and two copies of the current version; differences that also appear between the two current copies (timestamps, random IDs) are noise and get filtered out."
  - Steps: 1. Copy one request to two stable servers and one candidate. 2. Send the three replies to the comparator. 3. Pair the stable replies and lift out their timestamp mismatch. 4. Use that mismatch to remove the timestamp difference from the candidate comparison. 5. Send the candidate's missing field to the report.
  - Numbers: The page gives two stable copies and one candidate. The missing field is an example.
  - Nearest: `mirrored-charge-bills-the-card-twice`. That clip follows copied requests into a shared side effect. Here three replies meet, and one comparison filters another.

**Page faults**

- "during any pause" overstates the §6 manifest. Its only `analysis` step runs after the first pause. Neither shown success query filters for the canary, so either can mix stable and canary results.
- "`failureLimit: 2`" is described as both two failed checks that trigger rollback and two failed checks tolerated before abort. If two are tolerated, the third fails the run. The §14 comment makes the same error with `failureLimit: 1`.
- "blast_radius   = traffic_weight x time_to_abort        (user-minutes of exposure)" gives the wrong unit. `5% × 3 min = 15 %-min`. To get user-minutes, the calculation needs a user count. A 5% request weight also does not cap user exposure at 5%. The page's 20-request example gives `1 − 0.95^20 = 64.2%` of users seeing the canary at least once.
- "The bug only manifested under the *full* traffic mix the canary never saw at 5%." The case then says the same bug would have lowered the success rate in the first 5% step. A metric cannot detect failures the canary never sees.
- "the next latent bug was caught at the 5% step with automatic rollback in under 3 minutes" conflicts with the shown §14 fix if timed from the start of that step. The first analysis starts after a 5 min pause.

## developer_experience_metrics/developer_experience_metrics.md
**Clips**

- **the-failed-deploy-and-the-hotfix-go-to-different-counts** (A)
  - Heading: 6.5 Change fail rate, rework rate and recovery time
  - Idea: A rollback and a hotfix both point back to a failed deployment, but only the hotfix also enters the page's rework count.
  - Rests on: "A failed deploy fixed forward with a hotfix produces one failed deploy and one rework deploy."
  - Steps: 1. Send one deployment down each of two lanes. 2. Each failure sends a marker back to the deployment that caused it. 3. Send a known version back into production in the rollback lane. 4. Send a new hotfix into production in the other lane. 5. Move both original deployment cards into the failure count and only the hotfix card into the rework count.
  - Numbers: The two lanes show two failures and one rework deploy. The page's larger example gives `9 / 120 = 7.5%` failures and `6 / 120 = 5.0%` rework.
  - Nearest: `split-releases-raise-the-count-only`. That clip counts more releases from the same work. Here the cause and its repair are different events that feed different counts.

**Page faults**

- "The difference is the review queue, which is the part a platform team is often asked to shrink." The clocks differ by `31 − 4.5 = 26.5 h`. Review accounts for 24.5 h. Opening the PR and merging after approval account for the other 2 h.
- "observed 3 failed deploys out of N" does not fit the 1,100-deploy row. That row uses 77 failures. `3 / 1,100` is 0.27%.
- "Counting staging, no-op redeploys or rollbacks as new deploys" lists rollbacks as a trap. §6.4 says, "Count it in frequency, and mark the deploy it reversed as `needs_intervention`."
- "p90 = 90 min, max 300 min" uses a different percentile rule from §6.3. Its `percentile_cont(0.9)` gives `90 + 0.2 × (300 − 90) = 132 min`.
- "Each SHA is credited to the **first** production deploy that contained it, so a rollback and redeploy does not reset the clock." The §14 query filters to 30 days before taking `MIN` and groups only by SHA. It can credit a later redeploy and merge records from different services.
- "1,800 (all syncs)" conflicts with "2,400 staging + 1,800 prod" for the same baseline. Those figures give 4,200 syncs across both environments.
- "The 27-point drop in the survey item is far outside both margins, so it is a real change." The margins do not account for who answered. With 90 and 95 nonrespondents, the possible rates across all 300 engineers overlap if nonrespondents answered differently.

## devsecops_and_supply_chain_security/devsecops_and_supply_chain_security.md
**Clips**

- **two-signed-links-disagree-on-one-file** (A)
  - Heading: in-toto layouts and links
  - Idea: Two valid signed links can fail verification when the file one step produced differs from the file the next step read.
  - Rests on: "A file changed between two steps shows up as a hash mismatch, and an extra source file slipped into the build fails the trailing `DISALLOW *` rule."
  - Steps: 1. The clone step sends a source file toward the builder and sends its signed output record to the verifier. 2. The file changes on the way to the builder. 3. The builder sends its signed input record to the verifier. 4. Both signatures pass. 5. The verifier pairs the records by path, and the two digests fail to match.
  - Numbers: The example layout has two steps, `clone` and `build`, with one signer required per step. The clip follows one file.
  - Nearest: `extra-file-slips-past-an-open-rule-list`. That clip follows an unexpected file. Here the expected path is present in both records, and the digests reveal the change.

**Page faults**

- "The only defense is verifiable provenance at every step plus enforcement that fails closed." The page later says a compromised compiler can still produce a valid link. It calls for an independent rebuild to check the resulting artifact.
- "**Dependency pinning** closes the typosquat and dependency-confusion gap." The lockfile example shows that pinning stops a later substitution. It can also preserve a misspelled package that was selected and pinned in the first build.

## devsecops_and_supply_chain_security/regulated_supply_chain.md
**Clips**

- **the-warning-leaves-before-the-evidence** (A)
  - Heading: 10. Common Pitfalls
  - Idea: The early warning can leave while investigators still gather the evidence for the next submission.
  - Rests on: "Teams miss the deadline while assembling severity analysis and impact assessment that are not due until T+72h."
  - Steps: 1. A report reaches security and splits into two lanes. 2. Four fields slide into the warning. 3. In one lane, the warning waits behind the evidence search. 4. In the other, it goes straight to the reporting platform. 5. Severity and impact join the later notification.
  - Numbers: The runbook gives four fields and deadlines of 24 and 72 hours. The case spends 22 − 9 = 13 hours on forensics before sending the warning.
  - Nearest: `reporting-clock-runs-in-the-support-queue` shows the delay before security sees the report. This clip shows two submissions taking separate paths after security sees it.

- **the-same-library-sends-two-findings-apart** (A)
  - Heading: VEX
  - Idea: The same CVE match can send two releases down different paths because only one reaches the affected code.
  - Rests on: "A 400-component SBOM will match hundreds of CVEs, most of which do not apply: the vulnerable function is never called, the affected code path is compiled out, the component ships but is not executed."
  - Steps: 1. The same library and CVE match land beside two release digests. 2. A call enters each release. 3. One call reaches the parser and returns. 4. The other reaches the affected handler. 5. The first match goes to the VEX record with its justification. 6. The second goes to the fix queue.
  - Numbers: The page uses a 400-component SBOM and gives one parser-only example. The second release illustrates a reachable handler.
  - Nearest: `findings-fold-into-26-fixes` groups findings under shared fixes. This clip splits the same match by the code each shipped release reaches.

**Page faults**

- "SBOM AT BUILD TIME. syft reads the build context, not a shipped image." The command reads the image from `ghcr.io` by digest after the build pushes it.
- The anchor gives "14 days after a corrective measure is available". The runbook gives "14 days after a corrective or mitigating measure is available". If mitigation comes first, these start the deadline on different dates.

## disaster_recovery_and_resilience/disaster_recovery_and_resilience.md
**Clips**

- **approvers-open-a-second-restore-path** (A)
  - Heading: 6. How It Works — Detailed Mechanics
  - Idea: A separate account can restore the protected copy after approvers grant access when the vault owner is locked out.
  - Rests on: "The usual layout: the backup plan writes to a standard vault in each workload account and copies to a logically air-gapped vault in a central account in another Region, and a separate recovery account holds the RAM share and is where restore tests run."
  - Steps: 1. A backup moves into the workload vault. 2. A copy crosses to the locked vault in another Region. 3. The owning account loses access. 4. The recovery account's request goes to the approvers. 5. The access grant reaches the recovery account. 6. The protected copy moves from the vault into the recovery environment.
  - Numbers: The example sets retention at 7 to 35 days and names separate vault and recovery accounts.
  - Nearest: `approval-outage-blocks-its-own-repair` shows a repair stuck behind the failed approval path. Here the backup moves through an approval path outside the locked account.

**Page faults**

- "The Salesforce/Hyperforce RTO is deliberately left unquantified (see the section CLAUDE.md)." Section 7 gives a "sub-4-hour RTO contractual commitment".
- "Data replicates bidirectionally (Aurora Global Database, DynamoDB Global Tables)." The Aurora setup in §6 has one writer Region and read-only secondary Regions.
- "This is why the fix uses an ALB alias with `evaluate_target_health`: alias records resolve against AWS's own short TTLs, deleting the term entirely rather than shrinking it." A short TTL still gives clients a cache window.
- The case calls synchronous multi-AZ replication "true RPO 0 on committed transactions". That protects against an AZ loss. Section 6 says an unplanned Region failover can lose writes still in transit to the secondary. The drill measured zero loss for that run.
- "The team now runs the region-evacuation game day monthly, and replication lag is alerted at 500 ms, half the RPO budget, giving headroom before any breach." The stated ledger budget is zero. Half of zero is zero.
- The case says "the drill and a real failover run the same steps in the same order". Its drill uses a switchover that waits for the secondary to catch up. Section 6 says an unplanned failover promotes without that wait.

## event_streaming_operations/event_streaming_operations.md
**Clips**

- **reads-stay-local-while-writes-cross-zones** (A)
  - Heading: 6.1 A durable Strimzi Kafka cluster (KRaft, rack-aware)
  - Idea: A consumer can switch to a local follower while the same leader keeps sending writes across zones.
  - Rests on: "`RackAwareReplicaSelector` is a separate, complementary setting: it lets a consumer read from a same-AZ follower instead of the cross-AZ leader, which cuts inter-AZ data-transfer cost but has nothing to do with where replicas are placed."
  - Steps: 1. Put one replica in each of three zones. 2. Send a write to the leader and copies to both followers. 3. Send a read from the consumer's zone across to the leader and back. 4. Route the next read to the follower beside the consumer. 5. Send the next write across the same two zone boundaries.
  - Numbers: The `orders` example uses replication factor 3 and one replica per zone.
  - Nearest: `reads-cross-while-writes-wait` serves local reads during a writer outage. Here the writer keeps running while only the read path moves.

- **one-partition-hands-out-separate-records** (A)
  - Heading: 9. When to Use / When NOT to Use
  - Idea: A share group lets one worker finish a later record while another worker still holds an earlier record from the same partition.
  - Rests on: "Per-record acknowledgement and work-queue consumption are covered: share groups (KIP-932), production-ready since Kafka 4.2, let many consumers read one partition with per-record ack, redelivery counting and no partition-to-consumer cap."
  - Steps: 1. Put three records in one partition. 2. Show a conventional group assigning the partition to one worker while the second waits. 3. In the share group, send the first two records to separate workers. 4. The second worker acknowledges its record while the first is still busy. 5. The first worker releases its record, which goes back out for another attempt.
  - Numbers: One partition, two workers, and three records make the example. Kafka 4.2 is the version given on the page.
  - Nearest: `more-consumers-than-partitions` leaves the extra worker idle. This clip shows records from the same partition moving to different workers and completing out of order.

**Page faults**

- "A completely dead consumer reaches the retention edge in exactly `retention.ms`, never sooner" assumes zero starting lag. With the page's 0.3 seconds of starting lag, a stopped consumer reaches the idealized edge in 604,800 − 0.3 = 604,799.7 seconds.
- "Disk cost scales with `partitions × retention × throughput × replication factor`." Section 6.2 uses total topic throughput. At that fixed rate, partition count changes how the bytes are split. It adds no multiplier to the retained payload.
- "Alert: lag rising for 10m AND projected to exceed retention". The rule checks whether lag stays above 500,000 for 10 minutes. A flat 600,000 fires too. The rule calculates no retention forecast.
- "With 36 partitions and KEDA lag-based autoscaling, the `orders` group held lag under 30 seconds even at 3× peak (vs 4 hours before), and the freshness SLA held through Black Friday." Section 6.2 applies that same spike at 1,800 MB/s. With its optimistic 25 MB/s ceiling, 36 partitions carry only 900 MB/s.

## gcp_and_azure_essentials/gcp_and_azure_essentials.md
**Clips**

- **empty-address-blocks-stop-the-next-node** (A)
  - Heading: Sizing arithmetic that differs per cloud
  - Idea: GKE reserves a whole pod address block for each node, so new nodes can run out of blocks while existing nodes still have unused addresses.
  - Rests on: "GKE gives each node its own block from the subnet's secondary range."
  - Steps: 1. Split the `/16` range into `/24` blocks. 2. Slide one block onto each joining node. 3. Put a few pods on each block and leave the rest of its addresses visible. 4. Stop the next node at the empty block pool. 5. Replay with `/26` blocks so four nodes fit in each former `/24` slot.
  - Numbers: The page's `/16` gives 65,536 addresses. A 110-pod limit uses blocks of 256 and fits 256 nodes. A 32-pod limit uses blocks of 64 and fits 1,024 nodes.
  - Nearest: `each-subnet-takes-five-addresses` removes reserved addresses from each subnet. Here whole blocks move to nodes and their unused addresses remain assigned there.

- **policy-sends-its-own-writer** (A)
  - Heading: Azure Policy and how it differs from RBAC
  - Idea: Azure Policy sends a separate identity to add missing diagnostic settings, and existing resources wait for a remediation task.
  - Rests on: "A `modify` or `deployIfNotExists` assignment runs as a **managed identity** that needs its own RBAC roles, and it fixes existing resources only when you start a **remediation task**."
  - Steps: 1. A user creates a resource and leaves it without a diagnostic setting. 2. The policy detects the gap and sends its managed identity to add the setting. 3. The identity's write stops at RBAC. 4. With the role granted, the setting reaches the resource. 5. A remediation task sends the identity to add the setting to a resource that was already there.
  - Numbers: The example uses two resources, one created after the assignment and one that already existed. The page specifies no delay.
  - Nearest: `audit-finds-the-object-the-gate-never-saw` records an existing object in an audit. This clip shows a separate identity making a write after that discovery.

## gitops_argocd_flux/environment_promotion.md
none

**Page faults**

- "10 measurements, 3 minutes apart" spans (10 − 1) × 3 = 27 minutes from the first measurement to the last. A 30-minute span needs an explicit initial delay or an eleventh measurement.
- "Refuse to promote something that is not immutable." The check accepts any string that begins with `sha256:`, including `sha256:bad`.
- "Current and actively developed in the 2.9 line, not superseded." The version anchor identifies Flux 2.10.1 as current.
- "One promotion path per service instead of forty" counts different things. The case starts with one workflow variant per service. It ends with 28 services on the shared workflow and 12 on Kargo.

## gitops_argocd_flux/gitops_argocd_flux.md
none

**Page faults**

- "Nobody sets `interval: 5m` intending a 6-minute deploy, but that is the ceiling this pair produces." A new Flux source revision queues the dependent `Kustomization`. The 5-minute interval schedules periodic reconciliation, so the stated 6-minute ceiling and 3-minute average do not follow.
- "the cluster can never silently diverge from what's declared." The page's own tradeoff table permits manual drift with self-heal off, and §6 gives a window when a live edit can remain even with reconciliation enabled.

## helm_and_package_management/helm_and_package_management.md
**Clips**

- **release-record-outgrows-the-secret** (A)
  - Heading: Worked example: release history size
  - Idea: A dashboard update fits in the chart, but the encoded Helm release record cannot fit in its Secret.
  - Rests on: "Its payload is base64(gzip(release JSON)), and the JSON holds the rendered manifest, the values and the chart's templates."
  - Steps: 1. Send the chart and rendered manifests into the release record. 2. Pass the record through gzip and base64 into a Secret. 3. Send more dashboards through the same path. 4. Stop the larger record at the Secret limit. 5. Send the dashboards to a ConfigMap managed outside the chart. 6. Pass the smaller release record through.
  - Numbers: The worked example starts at 720 KiB compressed and adds 80 KiB. Base64 takes those totals to 960 KiB and about 1,067 KiB, on opposite sides of the 1,024 KiB cap.
  - Nearest: `one-more-byte-proves-the-body-is-too-large`. Here an encoded copy hits the storage limit, and moving the dashboards off that path lets the record fit.
- **custom-reference-misses-the-new-name** (A)
  - Heading: Kustomize generators: content-hash name suffixes
  - Idea: Kustomize moves a Deployment reference to the generated ConfigMap while a custom resource still points to the unsuffixed name.
  - Rests on: "A custom resource that names a ConfigMap in its own spec keeps the old, unsuffixed name unless you teach Kustomize the field with a `configurations:` entry (a `nameReference` transformer config)."
  - Steps: 1. Draw both references to `web-config`. 2. Send the overlay through the generator and move the ConfigMap to its suffixed name. 3. Follow the rewritten Deployment reference to the new object. 4. Follow the custom reference to an empty slot. 5. Add the custom field to `nameReference` and render again. 6. Follow both references to the generated object.
  - Numbers: Two reference paths, one built-in and one custom. The example overlay changes `LOG_LEVEL` from `info` to `warn`.
  - Nearest: `new-config-hash-rolls-the-pods`. Here both references go through the same render, and only the known field follows the generated name.

**Page faults**

- "A failed upgrade (bad image, failing readiness) can leave some objects updated and others not." This conflicts with the claim that Helm can "upgrade or roll back atomically." The flag waits for failure and then starts a rollback, so a partial update can be visible.
- "Total:                                    ~961 KiB of a 1,024 KiB cap  -> ~94% used" counts metadata against the Secret data limit. The counted payload is 960 KiB, or 93.75%. The 800 KiB case still exceeds the cap after encoding.

## incident_management_and_oncall/incident_management_and_oncall.md
none

**Page faults**

- "The four metrics are consecutive segments of one incident's timeline, not independent numbers: MTTD ends at detection, MTTA at acknowledgement, MTTR at resolution, and MTBF is the gap until the next incident starts." The page defines MTTA and MTTR from the same detection time. In its example, the 2 minutes to acknowledge sit inside the 31 minutes to resolve.
- "worst-case time to a guaranteed human = 10 + 10 = 20 min before the manager is even paged" conflicts with "t = 30 min   no ack       ->  policy exhausted". The manager gets paged at 20 minutes. The policy can end with no acknowledgement.
- The case study's "~120 min total" accounts for about `12 + 90 + 0.5 = 102.5` minutes, leaving about 17.5 minutes unlisted. It also includes detection time, which the page's MTTR definition excludes.
- "Under a 99.9% SLO that is the difference between burning 88% of the month's 43.2-minute budget and burning 23% of it." The 88% comes from the separate 38-minute example. Under the same full-unavailability assumption, 120 minutes alone uses about 278%.

## infrastructure_as_code_terraform/infrastructure_as_code_terraform.md
**Clips**

- **import-links-the-bucket-already-there** (A)
  - Heading: Importing existing resources (bring unmanaged infra under Terraform)
  - Idea: Import connects an existing bucket to a Terraform address so the plan can use that bucket.
  - Rests on: "The state file is a cache plus an identity map — without it, Terraform can't tell "create a new bucket" from "this bucket already exists, leave it alone.""
  - Steps: 1. Show the bucket in AWS and an empty Terraform state. 2. Send its resource block through a plan and show a create action. 3. Feed the existing bucket name through the import block. 4. On apply, connect the Terraform address to the existing bucket in state. 5. Plan again with matching config and show the create action gone.
  - Numbers: One existing bucket, `acme-legacy-logs`, and one Terraform address, `aws_s3_bucket.legacy`, from the import example.
  - Nearest: `rename-reads-as-destroy-and-create`. Import adds a link for an object Terraform never tracked. A rename changes the address of a link it already has.

**Page faults**

- "Delete node[1] (set count=2 and drop it) -> Terraform shifts node[2] to node[1]" conflicts with the resource block. Changing `count` from 3 to 2 retains `node[0]` and `node[1]` and destroys `node[2]`. Every instance in this example has the same `ami`.
- "The only part allowed to increase; where you stop typing sets the ceiling" conflicts with the version table. `~> 6.57` allows both `6.57.3` and `6.58.0`, so the patch can rise too.
- "`plan -refresh-only` is the only step that surfaces the gap" conflicts with the core loop, where ordinary `plan` refreshes against the cloud, and with the nightly drift check that uses `plan -detailed-exitcode`.
- "State stores every attribute in plaintext JSON, and `sensitive = true` only masks CLI output." The same section shows that `password_wo` goes to the provider and stays out of state.

## kubernetes_architecture/cluster_lifecycle_and_fleet_upgrades.md
**Clips**

- **the-same-drain-wait-has-two-endings** (A)
  - Heading: What happens to one node in a surge upgrade.
  - Idea: A zero-disruption budget stalls both drains, then EKS fails the update while GKE eventually forces the eviction.
  - Rests on: "The drain is the only step that can stall, and what happens at the timeout differs by provider: EKS fails the upgrade unless you pass the force flag, GKE force-evicts after an hour."
  - Steps: 1. Bring a replacement node online in each lane. 2. Send an eviction request to each old node. 3. Bounce both requests off the budget while the only replica keeps serving. 4. Stop the EKS update when its timer ends. 5. On GKE, remove the Pod when its timer ends. 6. Start the replacement Pod on the new node and show the gap in service.
  - Numbers: One replica and `minAvailable: 1` from Pitfall 2. EKS waits 15 minutes. GKE honors the budget for up to 60 minutes.
  - Nearest: `budget-at-zero-stalls-the-drain`. Here the same blocked eviction ends in two different actions at the provider timeouts.

**Page faults**

- "a cluster that is not upgraded at least three times a year falls out of support" overstates the cadence. The page gives EKS 14 months of standard support for a minor, so a cluster can spend a full year on a supported minor.
- "A team skips upgrades for eight minors." The pitfall calls this two years. At the page's three minors per year, two years is about six minors.
- "Fix by moving manifests to the served version, then confirm the metric stays at 0 for a full day of normal traffic, since the gauge reflects requests since the API server last started." Once a deprecated request sets the gauge to 1, fixing the caller does not clear it during that API server run.
- "block the upgrade on three clean checks (target version as a variable)" overstates the code. `list-insights` only lists results. The case-study gate also prints deprecated API matches with `|| true`, so those matches cannot block the upgrade.

## kubernetes_architecture/kubernetes_architecture.md
**Clips**

- **metrics-server-sends-permission-back-to-the-hub** (A)
  - Heading: The aggregation layer: other API servers behind one endpoint
  - Idea: The API server forwards the metrics request with the user's identity, and metrics-server calls back for an authorization decision.
  - Rests on: "metrics-server then sends a `SubjectAccessReview` to ask if that user may read the metrics."
  - Steps: 1. Send `kubectl top pods` to the API server. 2. Follow the `APIService` route to metrics-server with the user's identity. 3. Check the front-proxy certificate at metrics-server. 4. Send a `SubjectAccessReview` back to the API server. 5. Return the decision to metrics-server. 6. Send the metrics reply back through the API server to `kubectl`.
  - Numbers: Two API servers, one client request, and one authorization round trip. The example routes `metrics.k8s.io/v1beta1` to port 443.
  - Nearest: `dead-apiservice-holds-the-namespace`. This shows the healthy request path and its permission callback.
- **watch-cache-turns-away-the-restart-rush** (A)
  - Heading: Watch streams and list-watch load
  - Idea: A restarting API server sends watches back to retry while its cache fills, while GETs can still reach etcd.
  - Rests on: "With `ResilientWatchCacheInitialization` (on by default since 1.31, stable since 1.34), a cache that is still warming answers watches and most lists with HTTP 429 instead of hanging them or sending them all to etcd; GETs and unfiltered lists that carry a `limit` still go to etcd."
  - Steps: 1. Restart the API server and show its empty cache. 2. Feed objects from etcd into the cache. 3. Turn incoming watches and ordinary lists back with 429. 4. Send a GET through to etcd. 5. Mark the server Ready once its built-in caches fill. 6. Let the delayed watch retries connect.
  - Numbers: HTTP 429 is the warm-up response. The readiness gate is stable and locked on from 1.37, per the page.
  - Nearest: `cache-waits-for-the-etcd-revision`. That request stays in the server. Here requests leave and retry while a separate read path stays open.
- **the-kubelet-starts-the-missing-api-server** (A)
  - Heading: Static pods: how the control plane starts
  - Idea: A local manifest lets the kubelet start the API server before the cluster can accept a Pod through its API.
  - Rests on: "A **static pod** breaks that loop: the kubelet reads the manifest from a directory on its own disk and runs it with no API server, scheduler, or controller involved."
  - Steps: 1. Send a normal Pod create request toward the offline API server and stop it. 2. Pass `etcd.yaml` and `kube-apiserver.yaml` from disk to the kubelet. 3. Send start requests to the runtime. 4. Bring the API endpoint online. 5. Send the static Pod's mirror record from the kubelet to the API server.
  - Numbers: Two manifest files from the example and one API-server mirror record.
  - Nearest: `deleted-mirror-pod-comes-back`. Here the real Pod starts before the API server can receive its first mirror record.

**Page faults**

- "Even numbers add no fault tolerance and risk split-brain." The page's own majority proof applies to even sizes too. With four members, each majority needs three, so two disjoint majorities cannot form.
- "2x the etcd nodes of N=3, SAME tolerance" gives the wrong ratio. Four nodes are `4 / 3`, or about 1.33 times as many. Both sizes tolerate one failure.
- "quorum loss | Fewer than `quorum` members alive; etcd goes **read-only**, not degraded-writable" omits that linearizable reads also need a quorum. A surviving member can serve stale reads.
- The scheduler and both controller-managers "only watch it" conflicts with the scheduler's binding write and the controllers' `apiserver.Apply(diff)`.
- "1 per patch, even a no-op patch that sets a label to its current value" counts unchanged objects as etcd writes. A patch that leaves the stored object unchanged adds no revision. The loop also sleeps for two seconds *after* its list and patches, so `4,000 / 2` is an upper bound on patch attempts per second, not a measured write rate.
- The cluster "stops accepting writes until a defrag brings the DB back below quota." The runbook says deletes still work and the alarm must be cleared with `etcdctl alarm disarm` after space is reclaimed.

## kubernetes_networking/cilium_and_ebpf_dataplane.md
**Clips**

- **the-real-endpoint-brings-up-the-service-ip** (A)
  - Heading: Installing without kube-proxy
  - Idea: Cilium reaches the API server at its real address so it can program the Service IP that it could not reach at startup.
  - Rests on: "You hand it the real endpoint once, and it programs its way out."
  - Steps: 1. Send the agent's first request toward the `kubernetes` Service IP. 2. Stop it at the empty Service table. 3. Send a request straight to the API server endpoint. 4. Bring Service and endpoint data back to the agent. 5. Write the Service IP mapping into the dataplane. 6. Send a request to the Service IP and follow the new route.
  - Numbers: Two paths to one API server. The install example sets the direct endpoint port to 6443.
  - Nearest: `rewrite-once-at-connect`. That clip uses a mapping already in place. Here the first request bypasses the missing mapping so the agent can create it.

**Page faults**

- The overview says Cilium implements "the entire Kubernetes network dataplane in the kernel" and includes L7 policy. Section 6 says "an L7 rule transparently redirects the flow to a per-node Envoy proxy" in userspace.
- "Add one label to the Pod template and you have created a *new* identity, and a policy written against the old one no longer selects those Pods." Pitfall 1 says `app=checkout` still selects the new Pods. The page also says identity uses security-relevant labels, so an excluded label need not change it.
- `hubble observe --namespace shop --verdict DROPPED --last 20` is shown returning `http-request FORWARDED`. That result does not match the verdict filter.

## kubernetes_networking/ipv6_and_dual_stack.md
**Clips**

- **hidden-ipv4-leaves-with-the-nodes-address** (A)
  - Heading: EKS IPv6 clusters
  - Idea: An EKS Pod sends IPv4 traffic through the node under the node's address and sends IPv6 traffic under its own address.
  - Rests on: "Each Pod also gets a host-local IPv4 address that Kubernetes never sees; outbound IPv4 traffic is SNATed to the node's primary IPv4, and outbound IPv6 leaves with the Pod's own address through an internet gateway or egress-only internet gateway."
  - Steps: 1 The Pod's IPv6 address goes into Kubernetes inventory. 2 An IPv6 packet leaves the node with that address. 3 An IPv4 packet moves from the Pod to the node with the hidden source address. 4 The node swaps in its own IPv4 source and sends the packet on. 5 The reply returns to the node, which sends it back to the Pod.
  - Numbers: The EKS example gives the Pod one Kubernetes-visible IPv6 address and one host-local IPv4 address.
  - Nearest: `dns-invents-an-ipv6-answer`. This clip follows a packet that starts as IPv4 and changes source at the node.

**Page faults**

- "A cluster on the AWS VPC CNI uses one VPC IP per Pod; at a few thousand Pods a /16 is gone, and the fixes (secondary CIDRs, custom networking, prefix delegation) all fight for the same small space." The page gives 65,536 addresses for a `/16`. A few thousand one-address Pods alone cannot exhaust it. The claim needs a smaller usable pool or other address use.
- "The `fd00::/8` ranges above are unique local addresses (RFC 4193); generate a random 40-bit global ID rather than reusing `fd00:10::`, so two clusters never collide." Two independent picks from `2^40` IDs can match. The probability is `1 / 2^40` for a pair.

## kubernetes_networking/kubernetes_networking.md
**Clips**

- **same-node-preference-has-two-fallbacks** (A)
  - Heading: Traffic locality controls on a Service
  - Idea: A request can move from its own node to its zone and then to another zone under `PreferSameNode`, while `internalTrafficPolicy: Local` drops it at the first empty node.
  - Rests on: "Four knobs change that, and they differ in whether locality is a preference or a hard rule."
  - Steps: 1 Both policy lanes send a request to a local Pod. 2 Remove that Pod and send the next requests. 3 The preference lane reaches a second node in the same zone. 4 The hard rule drops its request at the caller's node. 5 Remove the second Pod and send again. 6 The preference lane crosses to the next zone and gets a reply.
  - Numbers: Two zones and three nodes illustrate the table's three choices: same node, same zone, and cluster-wide.
  - Nearest: `eject-the-local-pods-then-cross`. This clip adds a same-zone stop and a parallel lane that drops the request.

**Page faults**

- "Each step of -1 on the mask doubles the ceiling." The table gives 251 to 507, and `2 × 251 = 502`. Each step doubles the total before subtracting five.
- "Prefix delegation hands each ENI a `/28`" and the paragraph says a `/24` "holds only `251 // 16 = 15` whole `/28` prefixes, covering 240 addresses". Division gives an upper bound. The first and last aligned `/28` blocks each contain reserved addresses, leaving 14 fully usable blocks with 224 addresses.
- "External hostnames in app config trigger 4 to 5 failed lookups each, overloading CoreDNS and adding latency." Section 6 shows three failed suffix lookups and one successful lookup. Four is the total for that example.
- "Denying egress without a DNS carve-out silently kills every name lookup in the namespace; the outage looked intermittent only because cached DNS answers kept some calls alive briefly." The shown policy denies all Pod egress. A cached answer gives the caller an address, but a new connection to that address still needs an egress allow rule.

## kubernetes_operators_and_crds/kubernetes_operators_and_crds.md
**Clips**

- **versions-convert-through-one-hub** (A)
  - Heading: Conversion webhooks: hub and spoke
  - Idea: Each spoke converts to and from one hub, so an object can reach another spoke without a direct converter between them.
  - Rests on: "To go from `v1` to `v3`, the webhook converts `v1` to the hub, then the hub to `v3`, so N versions need N - 1 converter pairs."
  - Steps: 1 Draw a pair of arrows between each pair of versions. 2 Pull away the arrows between `v1` and `v3`. 3 Send a `v1` object to `v2`, where its backup value moves into the schedule field. 4 Send the `v2` object through the `v3` converter. 5 Send the result back to the API server.
  - Numbers: For the three versions in the example, direct conversion needs `3 × 2 = 6` directions. The hub needs `2 × 2 = 4`.
  - Nearest: `old-client-write-drops-the-new-field`. This clip shows the route between versions and which converters that route removes.

- **old-invalid-field-can-stay-through-an-edit** (A)
  - Heading: Validation ratcheting when tightening a schema
  - Idea: After a schema tightens, the API server accepts an update that leaves an old invalid field alone and rejects an edit that leaves that field invalid.
  - Rests on: "A user who edits `spec.dbName` must fix it; an operator that only touches `spec.replicas` is not blocked."
  - Steps: 1 Store an object with a name that extends past the future limit. 2 Move the new limit into place. 3 Send a copy with only its replica count edited through validation and back to storage. 4 Send a copy with a longer name and watch it bounce back. 5 Trim the name to the limit and send the update through.
  - Numbers: The page sets `maxLength: 63`. Use 64 characters for the stored name, 65 for the refused edit, and 63 for the accepted edit.
  - Nearest: `audit-finds-the-object-the-gate-never-saw`. This clip shows the same stored object passing or failing based on which field an update changes.

- **late-child-misses-the-foreground-delete-wait** (A)
  - Heading: Garbage collection: ownerReferences and propagation policy
  - Idea: Foreground deletion waits for a blocking child in the garbage collector's cache while a child whose event arrives late can outlast the parent.
  - Rests on: "A child created at the same moment as the delete, or of a type the garbage collector cannot list and watch, does not block."
  - Steps: 1 Send one child's event into the garbage collector's cache. 2 Create another child and hold its event in transit. 3 Send a foreground delete for the parent and hold the parent in place. 4 Remove the known child, then remove the parent. 5 Deliver the late event and show the second child still present after the parent has gone.
  - Numbers: Two illustrative children, with one in the cache when the collector checks.
  - Nearest: `three-ways-to-delete-a-parent`. This clip shows one foreground delete with a child on each side of the parent's removal.

**Page faults**

- "It may change only `metadata.labels` and `metadata.annotations`: a change to `name`, `uid` or `namespace` fails the request, and other metadata changes are ignored." The restriction applies to metadata. The example converter also changes `spec.backup`.
- "Reacting only to "create" events means a controller restart (which replays nothing) leaves resources unmanaged." A restart alone leaves existing CronJobs in place. The backup gap requires a missed creation or a CronJob that goes missing or drifts without repair.
- The case study first names "edge-triggered reconciliation and missing leader election", then names "edge-triggered logic and non-idempotent reconciliation" as the two causes. Those accounts name different second causes.

## kubernetes_scheduling_and_autoscaling/device_scheduling_and_dra.md
**Clips**

- **reserved-device-waits-for-the-fabric** (A)
  - Heading: Fencing and lifecycle
  - Idea: The scheduler holds a device for a claim while the Pod waits for the fabric to report ready.
  - Rests on: "Delays committing the Pod to the node until an external resource (a fabric-attached device, a composable-infrastructure allocation) reports ready, instead of binding and then failing to start."
  - Steps: 1 Move a device from free inventory into the first Pod's claim. 2 Hold the Pod at the bind step while the fabric sets up the device. 3 Send a second claim to the same device and turn it away. 4 Send the ready signal from the fabric to the scheduler. 5 Bind the first Pod and let the kubelet prepare the device for its container.
  - Numbers: One device and two claims illustrate the page's allocation-before-binding order.
  - Nearest: `preempted-but-not-bound-yet`. This clip shows a durable device reservation and a ready signal from outside Kubernetes.

**Page faults**

- "There is no integer anywhere." The template directly above contains `count: 1`.
- "Managed distributions" says `1.34+` means the DRA gate is locked on. The version anchor says the API reached GA in 1.34 and the gate locked on in 1.35.
- "The NVLink constraint made split-domain placement impossible rather than unlikely." The shown constraint covers the eight devices in one claim. Separate Pod claims can still select different domains.
- "Under extended resources those two numbers are the same thing, which is why nobody thought to check." One Pod can request eight GPUs, so GPU allocations and Pod counts use different units. The case's 42 Pods can account for 60 GPUs.
- "Under DRA they diverge exactly when something has gone wrong, so the gap between them is the metric worth alerting on." The scheduling sequence persists allocation before the container starts, so healthy startup can also produce a gap.

## kubernetes_scheduling_and_autoscaling/kubernetes_scheduling_and_autoscaling.md
**Clips**

- **a-running-pod-waits-to-grow** (A)
  - Heading: In-place Pod resize (stable since 1.35)
  - Idea: A Pod can keep running at its old size while its resize waits for capacity on the same node.
  - Rests on: "`PodResizePending` with reason `Infeasible` (cannot fit on this node, ever) or `Deferred` (cannot fit now, the kubelet retries when capacity frees up), and `PodResizeInProgress` while it is being applied."
  - Steps: 1 Run two Pods on a node and send a grow request for the first. 2 Park the request beside the node while both Pods keep working. 3 Show a second lane where the requested size exceeds the whole node. 4 Remove the neighboring Pod in both lanes. 5 Move the deferred CPU into the running Pod and leave the infeasible request pending.
  - Numbers: The page's CPU example grows from `700m` to `800m`, an extra `100m`. The competing Pod and the infeasible request illustrate the two pending reasons.
  - Nearest: `shrink-frees-quota-only-when-applied`. This clip shows the kubelet retrying a grow against node capacity while the Pod keeps running.

**Page faults**

- "`maxUnavailable: "50%"` on the same 3 replicas would permit 1 eviction too". Kubernetes rounds `0.5 × 3` up to 2, so it permits two unavailable Pods. `minAvailable: "50%"` keeps two healthy and permits one eviction.
- The PDB section says it "never *stops* a drain" and later says it can "block drains forever". At two healthy Pods with `minAvailable: 2`, the budget is `2 - 2 = 0`. The drain can wait indefinitely if capacity never returns.
- "Without that band a metric jittering around 70% would issue a scale event every 15s sync forever, and each one would restart the 5-minute scale-down stabilization clock." With 10 replicas and 69% usage, `ceil(10 × 69 / 70) = 10`. That sync needs no scale event even with zero tolerance. The scale-down window looks back at recent recommendations.

## kubernetes_security/kubernetes_security.md
**Clips**

- **later-mutation-sends-the-object-back** (A)
  - Heading: Admission webhook timeout budgets
  - Idea: A later mutation can send the object back to an earlier mutator before validation fans out.
  - Rests on: "**Mutating webhooks are called in serial**, because each one may change the object the next one sees, so their timeouts **add up**: a sidecar injector, a defaults injector and a label mutator at the 10-second default is up to 30 seconds of added latency on one write, and a mutating webhook with `reinvocationPolicy: IfNeeded` can be called once more after a later mutation."
  - Steps: 1 Send a Pod through the sidecar injector, which leaves it alone. 2 Pass it to the defaults injector and then the label mutator. 3 Add a label and send the changed Pod back to the first injector. 4 Attach the sidecar and fan out the resulting Pod to the validators. 5 Join their passing replies and send the Pod to etcd.
  - Numbers: The page gives three serial mutators and three parallel validators at 10 seconds each. One extra mutator call makes the depicted budget `4 × 10 + 10 = 50` seconds if all calls use their full budget.
  - Nearest: `recovery-time-adds-step-by-step`. This clip shows a later change sending the same object back through a stage it already passed.

**Page faults**

- "The worst case for one write is the sum of the mutating timeouts plus the largest validating timeout." The preceding example allows reinvocation. Count timeouts per call: three initial mutating calls plus one repeat and a parallel validation phase can use 50 seconds, compared with 40 seconds for one call per webhook.
- "The most dangerous Kubernetes credential is the **ServiceAccount token** automatically mounted into every Pod." Section 6 shows `automountServiceAccountToken: false`, which disables the automatic mount.
- "External Secrets Operator + Vault" claims the integration "keeps real secrets out of etcd". When the operator syncs a value into a Kubernetes Secret, the API server stores that Secret in etcd, as section 6 describes.

## kubernetes_security/workload_identity_and_federation.md
**Clips**

- **the-node-passes-and-the-process-still-has-to-match** (A)
  - Heading: 5. Architecture Diagrams
  - Idea: SPIRE checks the node first, then checks the process at the other end of the local socket before issuing an identity.
  - Rests on: "Step 3 is the one that carries the weight: the agent determines the caller's identity by inspecting the process on the other end of the socket, so the workload has no opportunity to lie about who it is."
  - Steps: 1. Send the node's proof from the agent to the server. 2. Send the result back to the agent. 3. Send socket calls from two processes on that node. 4. Move each caller's observed properties into the registration check. 5. Return a certificate through the socket to the process whose properties match.
  - Numbers: The section 6 entry checks three selectors and sets a 300 s TTL.
  - Nearest: `handshake-passes-without-permission` checks a peer after it has a credential. This shows two processes on one attested node taking different paths before issuance.

- **the-project-grant-outlives-the-cluster** (A)
  - Heading: 7. Real-World Examples
  - Idea: A replacement GKE cluster can pick up an old project grant when it reuses the namespace and ServiceAccount names.
  - Rests on: "The `PROJECT_ID.svc.id.goog` pool is per project and survives cluster deletion."
  - Steps: 1. Trace the first cluster's workload to a grant in the project pool. 2. Remove the cluster and its workload while the grant stays in place. 3. Bring in a replacement cluster with the same namespace and ServiceAccount names. 4. Follow its request through the surviving grant to the cloud resource.
  - Numbers: One project pool and two successive clusters from the teardown example in section 10.
  - Nearest: `wildcard-subject-lets-every-account-in` widens a rule. Here an exact match still works after the cluster that first used it disappears.

**Page faults**

- "This is the single most common bug in this area and it fails on a schedule: everything works for 48 minutes and then breaks." A 3,600 s token expires at 60 minutes. The file changes at `0.8 × 60 = 48` minutes.
- "The workload never holds a secret it could leak, because it never holds a secret at all." The next sentence gives it a private key, and the format table calls the JWT-SVID a bearer token. Local key generation keeps the key off the wire.
- "The first SPIRE rollout used only namespace and ServiceAccount selectors." The settlement engine is on a TPM-attested VM. The case gives no shared Kubernetes namespace or ServiceAccount that explains why a `reporting` sidecar received its identity.

## kubernetes_storage_and_state/kubernetes_storage_and_state.md
**Clips**

- **one-mount-stops-or-every-new-claim-waits** (A)
  - Heading: 5. Architecture Diagrams
  - Idea: A CSI node plugin failure blocks mounts on its node, while a controller plugin failure blocks new provisioning across the cluster.
  - Rests on: "The kubelet calls the node plugin directly, which is why a dead node plugin strands Pods on one node while a dead controller plugin stalls provisioning cluster-wide."
  - Steps: 1. Route two new claims through the controller to create two volumes. 2. Send mount calls from two kubelets to their local plugins. 3. Stop one node plugin and hold its mount while the other completes. 4. Reset and stop the controller plugin. 5. Send new claims for both nodes and leave both waiting before volume creation.
  - Numbers: Two nodes and two claims for the illustration. Section 6 specifies one node plugin per node.
  - Nearest: `handler-name-fails-only-on-the-node` shows one node failing to start a sandbox. This shows where two different CSI failures stop work and how far each reaches.

- **the-scratch-disk-stays-with-the-pod** (A)
  - Heading: 1. Concept Overview
  - Idea: An `emptyDir` keeps data through a container restart and loses it when the Pod goes away.
  - Rests on: "`emptyDir` is ephemeral (dies with the Pod); other types persist."
  - Steps: 1. Write a row to `emptyDir` and another to a PVC-backed volume. 2. Replace just the containers and read both rows back. 3. Delete both Pods and remove the scratch volume with its Pod. 4. Start replacements and attach the retained volume to its new Pod. 5. Read the durable row while the scratch read comes back empty.
  - Numbers: One row per path for the illustration. Section 6 supplies the two restart cases.
  - Nearest: `scale-down-then-up-comes-back-empty` deletes a claim and its disk through retention policies. This shows the container restarting while the same scratch volume stays attached to its Pod.

- **one-mount-cannot-take-two-labels** (A)
  - Heading: SELinux volume labels: mount option instead of recursive relabel
  - Idea: Two Pods with different SELinux labels can compete for one shared mount, which can carry only one context.
  - Rests on: "A mount carries one context, so two Pods with different SELinux labels that share a volume on one node, which worked under relabeling, can now fail to start."
  - Steps: 1. Send the first Pod's mount call to the shared volume. 2. Attach the first context to the mount and start the Pod. 3. Send the second Pod's call with a different context to the same mount. 4. Stop the second Pod at the mount while the first keeps running.
  - Numbers: Two Pods, one node, and one context per mount from the section's example.
  - Nearest: `every-restart-chowns-every-file` shows a walk that delays startup. This shows the second Pod blocked by an incompatible context on a mount already in use.

**Page faults**

- `# BROKEN: "stateful" workload with ephemeral storage -> all data lost on reschedule/restart.` Section 6 says `emptyDir` survives a container restart. Pod deletion or rescheduling removes it.
- "The PV is provisioned in AZ 1a before scheduling, but the scheduler later places the Pod on a node in 1b; the zonal EBS volume can't attach and the Pod is stuck Pending." The architecture section says the bound volume confines the Pod to `us-east-1a`. The Pod waits for an eligible node in `1a`.
- "`pg-0` (which lived there) goes Pending and never recovers; the app loses its primary." The dead-node section says the original `pg-0` stays `Terminating` and prevents the StatefulSet from creating a replacement.
- `the first CreateVolume succeeds, B has 20 Gi left` needs an assumption about total free space. The example gives `120 Gi` as the largest single volume. Using the preceding YAML's `130Gi` of free capacity leaves `130 - 100 = 30 Gi`.

## kubernetes_workloads_and_objects/kubernetes_workloads_and_objects.md
**Clips**

- **the-hook-can-reach-the-port-before-it-opens** (A)
  - Heading: Lifecycle hooks: `postStart` and `preStop`
  - Idea: The kubelet can call `postStart` before the app listens, and it can hold the next container while the hook is still running.
  - Rests on: "`postStart` races the main process, so the app may not be listening when the hook fires."
  - Steps: 1. Start the app and send the hook request down a separate lane. 2. Let the request reach the closed port and fail. 3. Replay with the port open before the request arrives. 4. Hold the next container while the hook response is in flight. 5. Release the next container when the response reaches the kubelet.
  - Numbers: Port 8080 from the hook manifest. Two timelines illustrate the two arrival orders.
  - Nearest: `app-dials-before-postgres-listens` shows an app reaching a dependency too early. Here the kubelet calls the app during its own boot and holds a later container until the hook returns.

- **the-leaders-success-stops-the-workers** (A)
  - Heading: An Indexed Job with failure and success policies
  - Idea: An Indexed Job can end on the leader's success and stop workers that still have work.
  - Rests on: "For a leader-worker job (MPI, a PyTorch launcher), `successPolicy: {rules: [{succeededIndexes: "0", succeededCount: 1}]}` declares success when index 0 succeeds and terminates the remaining workers."
  - Steps: 1. Send the leader and workers into their running slots. 2. Send a finished worker's result to the Job controller while the others keep working. 3. Send the leader's result to the same controller. 4. Send stop requests back to the unfinished workers and close the Job.
  - Numbers: Index 0 and one required success from the `successPolicy` example.
  - Nearest: `deploy-waits-for-the-last-shard` holds the next step until all shards finish. Here one designated shard ends the Job while other shards are still running.

- **the-client-address-stays-on-the-local-path** (A)
  - Heading: `externalTrafficPolicy: Local`
  - Idea: `Local` keeps the client address visible by sending external traffic through nodes with a local Pod and skipping the cross-node relay.
  - Rests on: "`Local` sends traffic only to Pods on the receiving node and keeps the client source IP, which allow-lists and rate limiters need."
  - Steps: 1. Send a packet with the client's address to a node with no local Pod. 2. Relay it to a Pod on another node under the receiving node's address. 3. Switch to `Local` and remove the empty node from the load balancer's healthy targets. 4. Send the next packet directly to the node with a Pod. 5. Carry the client address through to the Pod.
  - Numbers: Two nodes and one serving Pod for the illustration.
  - Nearest: `same-node-preference-has-two-fallbacks` shows where internal traffic goes when a local endpoint is missing. This shows external health checks changing where traffic enters and which source address reaches the Pod.

**Page faults**

- "With a plain `backoffLimit: 6`, the whole 32-shard Job fails after 6 failed Pods anywhere, so one poisoned shard failing 7 times kills the other 31." The sentence gives two cutoffs. With `restartPolicy: Never`, six failures spend the retry budget and the seventh exceeds it.
- "The two only diverge once `replicas x pct` clears 1" misses the boundary. At four replicas, `4 × 25% = 1`, so `maxUnavailable` is already 1.
- "Wall-clock follows the wave count, so with the manifest's `periodSeconds: 5` readiness probe, a 20-replica rollout at batch 1 waits on at least 20 readiness checks, versus 2 at batch 10." Both rollouts need readiness checks for 20 new Pods. Checks can overlap, and two ideal batches do not establish the elapsed time.
- `peak Pods      = replicas + maxSurge` leaves out terminating Pods. The lifecycle section says an old Pod can hold resources while the next replacement starts.
- "A failed `preStop` kills the container at once, so the 10-second drain delay is gone and the Pod stops while proxies still route to it." The failed hook removes the sleep. The normal stop signal and remaining grace period still apply.

## linux_and_os_fundamentals/linux_and_os_fundamentals.md
**Clips**

- **the-child-exits-and-its-record-waits** (A)
  - Heading: Process creation: fork + exec
  - Idea: A child can finish running while its exit record stays in the kernel until its parent collects it.
  - Rests on: "A process is an entry in the kernel's task list with an address space and credentials."
  - Steps: 1. Fork a child from the shell. 2. Replace the child's program with `ls`. 3. Let `ls` exit and leave its exit record in the task list. 4. Send the record to the parent when it calls `waitpid()` and clear the entry. 5. Replay without a wait call and leave the defunct entry in the list.
  - Numbers: One shell and one child from the `fork()` example. Pitfall 1 supplies the missing-reap case.
  - Nearest: `shell-at-pid-1-eats-the-stop-signal` follows a signal that fails to reach a live child. This follows a dead child's record back to its parent.

**Page faults**

- "This is exactly why average CPU utilization can look low (the process is idle two-thirds of the time by force) while P99 latency nearly doubles, and why `container_cpu_cfs_throttled_periods_total` is the metric that gives it away." The request waits `100 / 220 ≈ 45.5%` of its elapsed time.
- "Two containers in a 1Gi cgroup, plus the guilty allocator:" The three shown memory uses add to `820 + 90 + 40 = 950 Mi`, which leaves 74 Mi below the 1 Gi limit. The example needs more charged memory to explain the kill.
- "Walk one example. Kubernetes CPU requests translated into the two numbers in the file:" The table uses CPU limits. The `cpu.max` file holds the quota and period.
- `# BROKEN: JVM ignores the cgroup limit, sizes the heap from host RAM.` The fix says a modern JDK reads the cgroup limit. The broken example gives no JDK version or setting that explains why the JVM would ignore it.

## ml_platform_and_gpu_infrastructure/gpu_scheduling_and_inference_ops.md
**Clips**

- **the-slow-pull-holds-off-the-group-restart** (A)
  - Heading: Multi-host inference replicas with LeaderWorkerSet
  - Idea: `RecreateGroupAfterStart` holds off a group restart while one of its Pods is still pending.
  - Rests on: "`None` restarts only the failed Pod and suits loosely coupled workers; `RecreateGroupAfterStart` recreates the group only when no Pod in it is still `Pending`, which stops a slow image pull from causing a restart loop."
  - Steps: 1. Start the leader while its worker pulls an image. 2. Let the leader restart and show the default policy removing the worker mid-pull. 3. Replay with `RecreateGroupAfterStart`. 4. Keep the worker in place while the leader restarts. 5. Finish the pull and let the worker leave `Pending`. 6. Show a later Pod restart rebuilding the group.
  - Numbers: One leader and one worker per group from `size: 2` in the manifest.
  - Nearest: `one-rank-restarts-and-all-wait` shows why one failed rank can require a group rebuild. This shows why applying that rebuild during startup can keep a slow peer from ever starting.

**Page faults**

- "Every dollar figure below derives from these five and nothing else." The Capacity Block price comes from a separate price page, and the case study's $214,000 comes from an invoice.
- "Submitting a 32-rank job without a queueing layer means 24 Pods start, occupy 24 GPUs, and block indefinitely on ranks that cannot schedule because the GPUs are held by their own siblings." The worked 32-rank Job has four Pods with eight GPUs each. A partial placement of 24 GPUs is three Pods in that example.
- "Every request lands on a cold replica and recomputes a prefix that was already resident somewhere else." Round-robin returns to replicas it has already used. With the case study's shared prompt, repeated misses require another cause, such as prefix eviction.
- The cost example says "the denominator is what you paid for, not what you used". Its formula divides the price paid by utilization. The price is the numerator.
- The case study says "cost per token fell by roughly two thirds". The monthly list figures show a spend reduction of about `1 - 31,400 / 998,000 = 96.9%`. There are no output token totals or comparable before-and-after invoices to establish the unit-cost change.

## ml_platform_and_gpu_infrastructure/ml_platform_and_gpu_infrastructure.md
**Clips**

- **mig-reprofile-clears-the-node** (A)
  - Heading: 6.3 Enabling MIG (hardware partitioning)
  - Idea: The MIG manager clears GPU Pods from a node before it partitions the cards and advertises the slices.
  - Rests on: "On an A100 80GB, `all-1g.10gb` slices each of 8 GPUs into 7 instances → 56 schedulable MIG devices per node:"
  - Steps: 1. Whole-GPU Pods occupy the cards. 2. A config label reaches the MIG manager. 3. The manager drains the GPU Pods from the node. 4. Each card splits into seven slices. 5. The device plugin sends the slice inventory to the scheduler. 6. Pods that ask for slices enter the node.
  - Numbers: The §6.3 example has 8 cards and 7 slices per card, for 56 devices.
  - Nearest: `claim-cuts-a-slice-while-neighbors-run`. Here the existing GPU Pods leave before the node changes its hardware layout.

**Page faults**

- "MIG does not make the model faster — it makes the *unused* 77 GB schedulable again." With `1g.10gb`, six other slices expose 60 GB. The model's slice still holds 7 GB it does not use, and 10 GB sits outside the seven slices.
- "Four Pods land per card; if one allocates 70 GB the others will OOM." The same section shows Pod B taking the remaining 10 GB. Only C and D fail in that example.
- "**Walk one example.** The actual incident (`1h58m` lost on an 8-GPU run) versus the same interruption after the fix:" With the same start and interruption, 118 minutes leaves 4 minutes after the last 6-minute checkpoint because 118 = 19 × 6 + 4. The table uses the 6-minute worst case. The same event costs about $1.83 at the stated rate.

## multi_cluster_and_fleet_management/multi_cluster_and_fleet_management.md
**Clips**

- **bootstrap-cluster-hands-over-control** (A)
  - Heading: 6.2 Cluster API: upgrades, rollouts, in-place updates and pivoting
  - Idea: A temporary cluster builds its replacement, pauses its controllers, and hands over the objects that let the replacement manage itself.
  - Rests on: "`clusterctl move` pauses reconciliation of each moved `Cluster` in the source and never restores `status` (controllers rebuild it); it was designed and tested for the bootstrap case and is **not** a backup mechanism (`clusterctl move --to-directory` and `--from-directory` exist and carry the same limitations)."
  - Steps: 1. The kind cluster sends machine requests to the provider. 2. The machines form the management cluster. 3. Controllers start there. 4. Reconciliation pauses at the source. 5. The objects move to the management cluster. 6. Its controllers rebuild status from the running machines.
  - Numbers: The bootstrap command asks for 3 control-plane machines and 3 workers.
  - Nearest: `the-kubelet-starts-the-missing-api-server`. Here the cluster that starts the system passes control to the system it built.

- **cloud-takes-the-overflow-and-lets-go-first** (A)
  - Heading: 7. Real-World Examples
  - Idea: Karmada fills the on-premises cluster, sends only the excess replicas to the cloud, and removes cloud replicas first when demand falls.
  - Rests on: "The scheduling guide's third use case fills an on-premises GPU cluster first and overflows the remainder of an inference `Deployment` to two cloud GPU clusters with `overflowAffinities` and `dynamicWeight: AvailableReplicas`, reclaiming replicas from the cloud clusters first when traffic falls."
  - Steps: 1. Four replicas fill the on-premises cluster. 2. Two more arrive at the scheduler. 3. One goes to each cloud cluster. 4. Demand falls by two. 5. The two cloud replicas leave while the four on-premises replicas keep serving.
  - Numbers: The page gives 1 on-premises cluster and 2 cloud clusters. Replica counts are illustrative, with demand going from 4 to 6 and back to 4.
  - Nearest: `first-choice-full-so-take-the-next`. Here one workload stays split across both choices, then shrinks from the fallback side first.

- **local-dns-opens-the-remote-path** (A)
  - Heading: 6.7 Connectivity and service discovery
  - Idea: A local Service with zero local Pods lets DNS answer so the mesh can send the request to a remote Pod it already knows.
  - Rests on: "A client in cluster 2 calls `checkout.shop.svc.cluster.local`, and the lookup fails because cluster 2 has no `Service` named `checkout`, even though the mesh knows the endpoints."
  - Steps: 1. A remote endpoint reaches the mesh. 2. The client's lookup reaches local DNS and comes back empty. 3. A `Service` object enters the client cluster while all backend Pods stay remote. 4. Local DNS returns the Service address. 5. The request crosses the mesh to a remote Pod.
  - Numbers: Pitfall 7 puts the client in cluster 2 with 0 local backend Pods. One remote Pod is illustrative.
  - Nearest: `same-pod-address-never-leaves-home`. Here the request stops before it has an address, and a local DNS entry opens the remote path.

**Page faults**

- "To force exactly N clusters add `spreadConstraints`." The same section says `Aggregated` ignores `spreadConstraints`, as do static weights.
- "A cluster file added without a `wave` value is therefore never upgraded, and nothing fails: the version histogram just keeps one straggler for a year." The shown template uses `missingkey=error` and reads `{{.wave}}`, so a missing key causes a render error. A present value that matches no step gives the silent skip.
- `# Clusters per control-plane version (each cluster's Prometheus adds an external cluster label).` The query counts API server series by version. If all 3 API servers in the §6.1 example are scraped, one cluster contributes 3 to the count.
- "FIX: walk the mesh through every minor: all clusters to 1.19 (one at a time), then all to 1.20, never leaving two connected clusters two minors apart; do the same for `maxConnectedClusters`, which must be identical everywhere and fixed at install." A one-at-a-time change to `maxConnectedClusters` would leave connected clusters with different values.

## networking_for_devops/networking_for_devops.md
**Clips**

- **the-load-balancer-opens-or-forwards-the-envelope** (A)
  - Heading: TLS termination strategies
  - Idea: The same request crosses the load balancer in its original TLS connection, in plaintext, or in a second TLS connection.
  - Rests on: "Only edge termination leaves a plaintext hop (red) inside the network — every other strategy keeps the LB-to-backend leg encrypted, which is exactly the "plaintext inside the network" con called out in the table above."
  - Steps: 1. Three sealed copies leave the client on parallel paths. 2. On the edge path, the load balancer opens the envelope and sends the exposed request to the backend. 3. On the pass-through path, it forwards the sealed envelope for the backend to open. 4. On the re-encryption path, it opens the envelope, then seals the request in a second envelope. 5. The backend opens that envelope and receives the same request.
  - Numbers: Three paths from the table. Pass-through and edge termination each use one TLS leg. Re-encryption uses two.
  - Nearest: `web-rule-detours-through-a-proxy`. Here the visible change is where the request is exposed and where it gets sealed again.

- **one-nat-destination-fills-the-other-keeps-going** (A)
  - Heading: NAT and source-port exhaustion
  - Idea: Two destinations use separate connection pools on the same NAT address, so one can fill while the other still accepts connections.
  - Rests on: "The reason this surprises people is the *per-destination* scoping."
  - Steps: 1. Clients send connections through one NAT address to two destinations. 2. Connections to A fill A's pool and stay open. 3. The next connection to A stalls at the NAT. 4. A connection to B takes a slot in B's pool and reaches B. 5. B's reply crosses the same NAT back to its client.
  - Numbers: The page gives 55,000 slots per destination per NAT IPv4 address. The example sends connection 55,001 to A and connection 1 to B.
  - Nearest: `closed-sockets-refill-the-port-pool-too-slowly`. Here no sockets close. Two destinations get different outcomes at the same gateway.

**Page faults**

- "Kubernetes **1.37** is the current minor (latest patch 1.37.2, released 2026-10-13 per kubernetes.io/releases)." The fleet page gives 1.37.3 as the latest patch on the same anchor date, November 25, 2026.
- "Note that the node count barely matters — the multiplier is pods per node, so raising density from 30 to 60 doubles the IP bill without adding a single instance." In the page's formula, doubling either factor doubles demand. Both 400 × 30 and 200 × 60 give 12,000 Pod IPs.
- "Fan-out traffic to a thousand different endpoints never exhausts anything, because each destination gets its own fresh 55,000-connection pool." One of the thousand can still receive connection 55,001 while its first 55,000 are open.
- "Set `UnhealthyThresholdCount: 1` and one hiccup empties your target group — which is exactly the Pitfall 1 failure mode, reached by a different route." The threshold applies per target. One failed check removes the target that failed. Pitfall 1 shows every target failing.
- "**Outcome:** P99 returned to ~90 ms; the connect-timeout + pooling change capped worst-case at ~1.1 s even when a stale IP was hit, and connection reuse naturally favored the healthy edges." The code sets a 1 s connect timeout and a 2 s read timeout. It shows no retry after a failed connection and no 1.1 s cap on the full request.

## observability_logging/observability_logging.md
**Clips**

- **one-log-builds-two-search-paths** (A)
  - Heading: 5. Architecture Diagrams
  - Idea: EFK builds term pointers to log lines, while Loki groups lines into chunks that a query selects by label and scans for text.
  - Rests on: "EFK pays for arbitrary any-term search by inverted-indexing every log line; Loki indexes only a handful of labels and greps compressed chunks within a label-and-time window, compressing bodies roughly 10x instead of indexing every term."
  - Steps: 1. Copy the same log lines into both stores. 2. On the EFK side, send words into term slots with pointers back to their lines. 3. On the Loki side, pack the lines into chunks and send chunk pointers into label slots. 4. A word query follows the EFK term pointers to matching lines. 5. The Loki query follows a label to its chunks, opens them, and scans for the word.
  - Numbers: Two stores receive identical input. Use four lines and two label groups to show the paths. Those counts are illustrative.
  - Nearest: `catch-all-selector-reads-every-stream`. Here the split starts at ingest and produces two different ways to find the same text.

- **bloom-check-keeps-chunks-closed** (A)
  - Heading: Loki labels — the cardinality rule applies here too
  - Idea: Loki can use a Bloom filter on structured metadata to skip chunks that cannot hold a trace ID, then check the chunks that might hold it.
  - Rests on: "It is what Loki's native OTLP endpoint maps resource/log attributes onto, and it is what bloom-filter chunk-skipping is built over."
  - Steps: 1. An app selector points the query to four chunks. 2. The queried trace ID reaches each chunk's Bloom filter. 3. Two filters rule it out and their chunks stay closed. 4. Two chunks open and their entries pass the exact check. 5. One matching entry leaves as the result. The false positive produces no result.
  - Numbers: The page supplies the `trace_id` filter. Four candidates, two skips, one match, and one false positive are illustrative.
  - Nearest: `brin-skips-block-ranges`. Here a membership check skips chunks without a value range, and a false positive still sends a chunk to the exact check.

**Page faults**

- `warm    (7-30d)         432         30     12,960 GB    25,920 GB     1,296 GB` uses 30 days for a 23-day tier. The warm tier holds 23 × 432 = 9,936 GB raw in this model, or 19,872 GB for ELK and 993.6 GB for Loki. The row shows the cumulative total through day 30.
- `2xx kept` mislabels the sampling table column. With `exclude = '.status >= 400'`, the sampler takes one in ten from every status below 400, including 3xx redirects. The formula uses that full non-error share.

## observability_metrics_prometheus/observability_metrics_prometheus.md
**Clips**

- **labeldrop-makes-samples-collide** (A)
  - Heading: 10. Common Pitfalls
  - Idea: Removing the label that separates two counters makes their samples collide at ingest.
  - Rests on: "The series that are left have the same labels, so Prometheus keeps the first sample of each scrape and drops the others as duplicates, and the count is wrong."
  - Steps: 1. Send two counters from one target with different user tags. 2. Strip both tags at ingestion. 3. Send the first sample into the shared slot. 4. Send the second to the occupied slot and drop it. 5. Replay with both tags intact and combine the two samples at query time.
  - Numbers: Illustrative counters of 4 and 7. The collision leaves 4, while the sum is 11.
  - Nearest: `two-scrapers-one-kept`. Here removing a label makes two distinct counts look like copies, so keeping one loses real work.

- **short-job-leaves-a-result-for-the-next-scrape** (A)
  - Heading: Collection strategies
  - Idea: A job can leave its result in the Pushgateway for a scrape that arrives after the job exits.
  - Rests on: "Job pushes before exit; Prometheus scrapes the gateway."
  - Steps: 1. Start two jobs just after a scrape. 2. Send one job's result to the gateway before both jobs exit. 3. Send the next direct scrape to an empty endpoint. 4. Send the gateway scrape back with the saved result. 5. Replay with cleanup before the scrape and show the gateway return empty.
  - Numbers: The page configures a 15s scrape interval. The jobs finish within one interval in this example.
  - Nearest: `short-event-falls-between-sampled-frames`. The saved result crosses the gap between polls, and early cleanup can take it away again.

- **missing-boundary-loses-one-pods-count** (A)
  - Heading: Histogram quantiles
  - Idea: Summing by bucket boundary drops a pod's contribution wherever that pod lacks the boundary.
  - Rests on: "FIX: choose buckets around your target (`le="0.1","0.3","0.5","1"` for a 300ms SLO) and keep bucket sets consistent across instances so `sum by (le)` is valid."
  - Steps: 1. Send the same fast requests to two pods. 2. Copy each pod's counts onto cards for its bucket boundaries. 3. Join cards with matching boundaries. 4. Show both pods' cards reach 0.1s and 1s, with one card missing at 0.3s. 5. Add the missing boundary and send the second pod's count into that slot.
  - Numbers: Boundaries and the 300ms target come from the page. With 10 requests per pod at or below 0.1s, the merged counts read 20, 10, 20. Matching boundaries give 20 at all three.
  - Nearest: `same-requests-two-different-p99`. Here a pod's count goes missing before interpolation starts, and the cumulative total falls as the boundary rises.

**Page faults**

- "A metric's memory cost is therefore set entirely by how many distinct *values* its labels can take, and is completely unrelated to how many requests per second flow through it." The same example gives 600M possible combinations and 6M observed. At 1.5 KB each, those are about 900 GB and 9 GB. The label value limits give an upper bound.
- "`rate()` draws a straight line through every sample in the window and reports its slope per second; `increase()` reports the same slope multiplied back out over the window." Samples of 100, 100, and 130 at 15s intervals give slopes of 0/s and 2/s. No straight line passes through all three. `rate()` uses the reset-corrected change and extrapolates to the window edges.
- "The comment in the YAML above ("14.4x burns a 30-day budget in ~2 days") is that `720 / 14.4 = 50 h` line, and the AND-pairing exists because a 5-minute window alone would fire on any brief blip that the 1-hour window proves was not sustained." At constant traffic, one minute of 100% errors gives 20% over 5m and about 1.67% over 1h. Both exceed 1.44% and can stay above it through the 2m hold after the burst ends.
- "The multi-window burn-rate alert paged within 2 minutes of the next error spike, and the HA pair plus Thanos meant no data gaps during the incident." For a spike that starts between scrapes, the first evaluation that sees both windows pass comes after the spike starts. The 2m hold starts at that evaluation.
- "FIX: scrape long-lived services directly; reserve Pushgateway strictly for short-lived batch jobs and delete the group on completion." If the job pushes and deletes its group between two 15s scrapes, Prometheus misses the result.

## observability_tracing_and_otel/observability_tracing_and_otel.md
**Clips**

- **the-query-reaches-through-the-payment-span** (A)
  - Heading: Investigating with TraceQL
  - Idea: A descendant search can reach a matching database span through an intermediate payment span, while a direct-child search stops one hop down.
  - Rests on: "The structural operators always return the spans on the right side: `>>` finds descendants, `>` finds direct children, `<<` finds ancestors, and `~` finds siblings."
  - Steps: 1. Grow a failed checkout tree with a payment span and a database span below it. 2. Grow a separate successful checkout tree with another slow query. 3. Send the direct-child search one edge down from the failed checkout and return empty. 4. Send the descendant search through payment to the slow query. 5. Move only that database span into the result tray.
  - Numbers: The page's query uses a 200ms cutoff. The matching database span is two hops below checkout in this example.
  - Nearest: `catalog-walks-back-to-the-callers`. This search starts from a failed request and follows its own span tree down to return a matching database span.

**Page faults**

- "Checkout p99 doubles, and 1% head sampling means the error traces are gone" The case gives 400ms and 1.2s. `1,200 / 400 = 3`.
- `stored      = 30,000 + 970,000 x 0.05 = 30,000 + 48,500 = 78,500` The policy also keeps slow successes at 100%. Each slow success adds 0.95 to the expected stored count above 78,500. The later `30,000 / 78,500 = 38.2%` uses the same assumption of zero slow successes.
- "FIX: use tail sampling in the gateway Collector to keep 100% of error and slow traces and sample only the boring successes." With `decision_wait: 10s`, the gateway can drop a trace before its first error span arrives. An error span that arrives at 11s cannot inform the 10s decision.

## observability_tracing_and_otel/opentelemetry_deep_dive.md
**Clips**

- **late-span-reopens-a-dropped-trace** (A)
  - Heading: 6.20 Tail sampling in the Collector
  - Idea: A late span can start a second sampling decision after the buffer forgets the first, while a cached verdict sends it straight to discard.
  - Rests on: "`tail_sampling` buffers spans by `trace_id`, waits, then evaluates a policy list against the assembled trace."
  - Steps: 1. Matching spans enter the same buffer slot. 2. The timer fires and the sampler drops the trace. 3. New traces displace its record. 4. A late span with the same ID enters an empty slot and starts a new timer. 5. Replay with the decision cache on. The drop verdict moves into the cache, and the late span goes straight to discard.
  - Numbers: The default wait is 30 seconds. The buffer holds 50,000 traces by default. The drop cache defaults to 0 entries.
  - Nearest: `choose-the-trace-at-the-end` shows the first decision. This clip shows a late span starting a second decision after the first is forgotten.

- **the-filter-arrives-after-the-series-exist** (A)
  - Heading: 6.10 Views
  - Idea: An SDK View strips a high-cardinality key before it can create separate series, while a Collector filter sees them after the app has allocated them.
  - Rests on: "Why this and not a Collector-side filter: the Collector filter runs *after* the SDK has already allocated, held and exported the series."
  - Steps: 1. Requests carry different user IDs into two copies of an app. 2. The first app opens a slot for each ID and sends the series to the Collector. 3. The Collector discards those series while the slots stay full in the app. 4. In the second app, a View removes the IDs before the requests reach the slots. 5. Requests with matching remaining attributes enter the same slots, and only those series leave the app.
  - Numbers: The page gives 4 million potential series from one stray `user.id`. The View example keeps method, route, and status.
  - Nearest: `one-label-too-many` shows the series multiplying. This clip shows the same traffic filling or sharing the app's slots based on where the filter sits.

- **the-exemplar-points-to-an-empty-store** (A)
  - Heading: 6.11 Exemplars
  - Idea: An always-on exemplar can reach the chart with a trace ID even when the trace itself was discarded.
  - Rests on: "`OTEL_METRICS_EXEMPLAR_FILTER=always_on` restores them at the cost of recording on unsampled requests, which is only useful if something downstream keeps those traces."
  - Steps: 1. A request sends its duration and trace along separate paths. 2. The exemplar takes a copy of the trace ID to the chart. 3. The sampled trace reaches the store, and the dot opens it. 4. Replay with an unsampled request and the always-on filter. Its dot still arrives, but its trace falls out of the other path. 5. The lookup from the second dot reaches an empty slot.
  - Numbers: The page uses 1% head sampling. The clip follows one kept request and one dropped request to show the two paths.
  - Nearest: `one-dot-opens-one-request` follows a working link. This clip shows how the dot survives while its target disappears.

- **one-baggage-value-leaves-many-copies** (A)
  - Heading: 6.16 Baggage, and why it is a footgun
  - Idea: One email in baggage can branch into downstream calls, leave copies in stored spans, and cross into a third-party service.
  - Rests on: "Baggage crosses trust boundaries that span attributes do not."
  - Steps: 1. The first service puts an email token into an outgoing request. 2. Each downstream call carries a copy. 3. Each span processor copies the token from the request onto a span. 4. The spans carry those copies into the trace store. 5. A separate outbound call carries the same token across the boundary to a payment provider.
  - Numbers: The page gives 40 services copying one `user.email`. The payment provider is its outbound-call example.
  - Nearest: `dropped-span-still-passes-the-id` shows an ID surviving a hop. This clip shows application data branching across calls and leaving separate stored copies.

**Page faults**

- "Profiles is the first signal designed after graduation and is following the same slow path." The maturity table dates public alpha to March 2026. The page dates graduation to May 11, 2026.
- "OTLP: one protobuf schema, three transports, defined retry and throttle behaviour, so every backend can accept the same bytes." Section 6.23 lists two transports. HTTP has two encodings.
- "Second, batch consumption has no single parent: five hundred messages from five hundred traces arrive in one call, so the correct model is one CONSUMER span per message with a **link** to its producer, not a parent edge." Section 6.5 shows one consumer span for the whole batch, with a link to each producer.
- "Delta pushes state into the *receiver*: the backend must remember the previous point to reconstruct a rate, but the sender is stateless and a short-lived process (a Lambda, a batch job, a serverless container) can report meaningfully instead of dying with an unsent partial total." The second delta point already gives 75 events and the interval `(T1, T2]`. That is enough for the interval rate. Converting to a cumulative total needs prior state.
- "That is usually right, and it is also the reason exemplars vanish when you turn head sampling down: at 1% head sampling, 99% of your latency buckets have nothing to point at." The 1% applies to traces. A bucket can receive many measurements. With 100 independent traces in one bucket, the chance that at least one is sampled is about 63%.
- "`max_elapsed_time: 0` means "retry forever" and turns a backend outage into an ever-growing queue that ends as an OOM kill." The config immediately above caps the queue at 1,000 requests and disables blocking on overflow. The queue can fill and reject new entries.
- "redaction before anything leaves" in §6.38. The agent sends spans through `loadbalancing` before the gateway runs `transform/redact`.
- "a built distribution containing eleven components" in §6.35. The manifest lists 1 receiver, 4 processors, 2 exporters, 1 connector, and 2 extensions. That is 10 components.
- "Errors are kept at 100% and successes at 5%." The same case study keeps all 23,100 slow non-error traces. The 5% applies only to the remainder.
- "Derive that number from the sampling policy, then explain why weighting spans by their `ot=th` adjusted count would have produced the right answer even downstream of the sampler." The shown trace counts give 50,400 / 174,825 = 28.83%. `span_metrics` counts spans, so those counts alone give no span error rate. Applying the same head-sampling weight of 2 to every survivor also leaves 28.83%. Correcting the trace rate needs the tail retention rates as well.

## performance_and_load_testing/performance_and_load_testing.md
none

**Page faults**

- "serving an 11k RPS peak needs ≈20 replicas with headroom" in §6.4. At 550 RPS per replica, 20 leaves zero headroom. At the stated 385 RPS target, `ceil(11,000 / 385)` gives 29.
- "The number of requests inside the system right now equals how fast they arrive multiplied by how long each one stays." Little's Law relates averages. The in-flight count includes requests in service and requests in the queue.
- "`constant_throughput` wait time, or a custom `LoadTestShape`" appears in the open-model row. The §6.3 user still finishes its current task before it can start another. Pacing that loop or changing the user count does not schedule arrivals independently of responses.
- "warm-up (discard from analysis)" in §6.1. The thresholds apply to the whole run. The script has no hold-phase filter and no `dropped_iterations` threshold, so it can pass with missed arrivals and includes warm-up in its latency results.
- "9,504,000" bad experiences per day in Pitfall 3. The sum assumes 11,000 RPS for all 86,400 seconds. The page gives 11,000 RPS as a peak.

## platform_engineering_and_idp/ai_workloads_and_agent_operations.md
**Clips**

- **the-client-brings-the-answer-back** (A)
  - Heading: The MCP protocol surface, as of revision 2026-07-28
  - Idea: The server asks for missing input in its reply, and the client brings the answer back in a new request.
  - Rests on: "The server never calls back to the client, so there is no inbound path to the agent to secure"
  - Steps: 1. The client sends a request through the gateway to replica A. 2. A sends an input request and state handle back along the reply path. 3. The user supplies the missing input. 4. The client sends the input and handle through the gateway to replica B. 5. B returns the result.
  - Numbers: Two request and reply pairs illustrate the multi-round-trip flow. Two replicas show that the requests can go to different replicas.
  - Nearest: `callback-waits-until-the-loop-wakes`. Here the client carries the answer back through the gateway on a fresh outbound request.

- **the-job-keeps-going-after-scale-down** (A)
  - Heading: Scenario: an AIOps remediation agent that made an incident worse
  - Idea: Scaling down the agent leaves its spawned Job running, while a shared gateway can stop calls from both.
  - Rests on: "Stopping it took eleven minutes: find the Deployment, scale it to zero, then discover a Job had been spawned that kept running, then delete the RoleBinding."
  - Steps: 1. The agent starts a Job in a second namespace. 2. Both send changes to the API. 3. The operator scales the Deployment to zero and its stream stops. 4. The Job's stream keeps moving until the operator removes the RoleBinding. 5. Replay with both streams through the gateway. 6. One deny stops both streams at the gateway.
  - Numbers: Eleven minutes, three actions, and two namespaces in the incident. One gateway deny in the fix.
  - Nearest: `kill-switch-needs-a-redeploy`. Here a spawned Job keeps sending calls after the parent workload stops.

**Page faults**

- "Loop detection alerted at step 25." The shown rule requires `agent_step_index > 25` for two minutes. The first qualifying step is 26.
- The audit trail says `verb:  patch, delete, update`. The Role shown as authorizing those calls has `patch` and `update` but omits `delete`. The example needs another grant to account for those deletes.

## platform_engineering_and_idp/platform_engineering_and_idp.md
**Clips**

- **the-docs-build-moves-off-the-request-path** (A)
  - Heading: TechDocs build placement.
  - Idea: Moving the TechDocs build to CI removes the builder from the first page request and sends build failures back to the service pipeline.
  - Rests on: "The external model keeps MkDocs and its plugins out of the portal's runtime and fails a broken docs build in the service's own pipeline."
  - Steps: 1. A reader opens a doc and the request goes to Backstage. 2. The first request waits while the local builder turns Markdown into a site. 3. Replay with CI taking the Markdown and uploading a built site before the reader arrives. 4. Backstage fetches that site and sends it to the reader. 5. A broken revision stops at CI before it can replace the published site.
  - Numbers: The first open triggers the local build. The page gives no build times.
  - Nearest: `pre-seed-off-the-critical-path`. Here the builder moves from Backstage to CI, and the failed build moves with it.

**Page faults**

- "Sensitivity: halve the toil estimate (h = 1.5) and the recurring line drops to 2.35 FTE, so the total is 3.75 FTE and the platform team no longer pays for itself on toil alone." Using the stated inputs gives `4,140 / 1,760 + 298 / 220 = 3.7068`, or about 3.71 FTE. The conclusion still holds.

## policy_as_code_and_compliance/policy_as_code_and_compliance.md
**Clips**

- **one-rule-takes-two-registry-lists** (A)
  - Heading: Gatekeeper model
  - Idea: Two namespace-scoped constraints feed different registry lists into the same rule, so the same image can pass in one namespace and fail in the other.
  - Rests on: "This two-layer design lets one template (e.g., "allowed registries") be reused across many constraints."
  - Steps: 1. The template sends the same rule to the prod and dev constraint lanes. 2. Each constraint brings its own registry list. 3. Copies of one Pod request enter the two lanes. 4. Each request meets its namespace's list. 5. The dev copy passes and the prod copy goes back with a denial.
  - Numbers: One template and two constraints from section 5. Dev allowing the image is illustrative.
  - Nearest: `one-rule-tree-filters-in-two-places`. Here the same rule receives different inputs by namespace and gives opposite verdicts for the same image.

- **the-policy-stays-after-its-engine-stops-reading-it** (A)
  - Heading: Kyverno mutate example
  - Idea: A Kyverno upgrade can leave an old policy visible in the API while requests stop going through it.
  - Rests on: "They stay in the cluster and you can read, export and delete them, but they enforce nothing."
  - Steps: 1. A Pod request reaches the old policy and bounces back. 2. The engine upgrades while the policy object stays in the API. 3. A read still returns that object. 4. Another copy of the same Pod request passes the spot where the old check ran. 5. A CEL replacement takes over the check and sends the next copy back.
  - Numbers: The page names 1.19 as the last release that runs the old policy types and 1.20 as the first that leaves them inactive.
  - Nearest: `upgrade-leaves-the-old-crd`. Here the retained object is visible while its check disappears from the request path.

**Page faults**

- "Policy as code evaluates 100% of resources on every change, turning compliance from a periodic event into a continuous property and producing an audit trail for free." The example selects only `Pod` objects in `prod`. Other kinds and namespaces fall outside that check.
- "Written with `containers[0]` instead, the rule would only inspect the first container and a privileged container in second position would sail through" misreads the code's own data type. `containers` is a set. `[0]` tests for the value `0`. `pod[field][0]` would select the first array entry.
- "Sub-second on a 50-pod rollout is why admission enforcement is affordable." The page's upper estimate gives `50 × 50 ms = 2.5 s` of total webhook time. Its `600 ms` figure uses `12 ms` per call. Neither sum gives rollout wall time when calls overlap.

## runtime_security_and_ebpf_observability/runtime_security_and_ebpf_observability.md
**Clips**

- **the-loader-moves-the-field-read** (A)
  - Heading: 6.3 eBPF fundamentals for operators
  - Idea: The loader uses each kernel's field map to point the same eBPF program at the right slot before it runs.
  - Rests on: "Kernel structures change between versions, so the program records which fields it touches and **libbpf patches the offsets at load time using the running kernel's BTF file**."
  - Steps: 1. Two copies of the program travel to two kernels. 2. The same field sits in a different slot on each kernel. 3. Each BTF map feeds its field offset to the loader. 4. The loaders move the read arrows to the matching slots. 5. Both programs run and pick up the same field.
  - Numbers: Two kernel layouts illustrate the version change. The page gives no byte offsets.
  - Nearest: `new-kernel-rejects-yesterdays-program`. Here the loader repairs the field read before either copy runs.

- **the-sensor-keeps-blocking-after-its-reader-exits** (A)
  - Heading: 6.6 Tetragon: TracingPolicy, selectors and enforcement
  - Idea: A pinned kernel program keeps blocking calls during an agent outage, even as the event stream goes quiet.
  - Rests on: "With `--keep-sensors-on-exit` the pinned BPF programs under `/sys/fs/bpf/tetragon` keep enforcing after the agent exits, but you lose events during the gap."
  - Steps: 1. A call reaches the kernel hook and bounces back. 2. Its event travels up to the agent. 3. The agent exits while the program stays pinned. 4. The next call bounces back at the same hook. 5. The event display gets no entry for that call.
  - Numbers: Two calls illustrate the split. The page gives no outage duration.
  - Nearest: `policy-deleted-still-enforced-from-file`. Here enforcement and event delivery split, so the block remains visible at the caller while the event display goes quiet.

- **a-decoy-read-closes-the-network-gate** (A)
  - Heading: 7. Real-World Examples
  - Idea: A decoy file read sets policy state that blocks a later network call.
  - Rests on: "Tetragon's own documentation shows a stateful policy where opening a decoy secret (`/run/secrets/decoy-key`) in a canary Pod sets a state flag, and later `connect(2)` calls from matching Pods fail with `EPERM`."
  - Steps: 1. A connection from the canary crosses the network gate. 2. A file-open call goes to the decoy. 3. The file hook sends a marker to the policy state. 4. A later connection hits the closed gate and returns an error. 5. A connection from outside the policy's match still crosses.
  - Numbers: One decoy read links two kinds of calls. The before and after connections illustrate the documented state change.
  - Nearest: `breaker-opens-and-tests`. Here a file event closes a separate network path.

**Page faults**

- The overhead table calls `194 + 205 = 399 ns` a "Per-event kernel cost". That sum covers one entry hook and one exit hook. Applying it to `falco.evts_rate_sec` requires evidence that each counted event represents that pair. The page gives no such conversion.
- "Block all egress for the pod" conflicts with the same action's `allow_namespaces: [observability]`. That action allows egress to `observability`.

## secrets_management/secrets_management.md
**Clips**

- **the-secret-opens-on-either-side-of-apply** (A)
  - Heading: Sealed Secrets vs SOPS (encrypt-then-commit-to-Git)
  - Idea: Flux opens a SOPS file before it sends the Secret to the cluster, while a SealedSecret crosses the API as ciphertext and opens inside the cluster.
  - Rests on: "Encrypt a normal Secret to the cluster's public key; only the in-cluster controller decrypts."
  - Steps: 1. Two copies of a Secret enter the two encryption paths. 2. Both copies reach Git as ciphertext. 3. On the SOPS path, Flux decrypts the values and sends a Secret through the API. 4. On the Sealed Secrets path, the sealed object crosses the API before the controller opens it. 5. Both paths end with a native Secret in the cluster.
  - Numbers: Two paths and one API boundary from sections 5 and 6. The page gives no timing.
  - Nearest: `secret-written-or-passed-through`. Here both copies enter Git encrypted, then decrypt on opposite sides of the cluster API.

**Page faults**

- "The AWS access keys are deleted entirely: pods authenticate to AWS via IRSA (an IAM role bound to the service account), so there's no key to scrape." The discussion says the leaked key still existed in Git history after the fix. The deployment change removes its use by the Pods. Key revocation is a separate action.
- "Git holds only references, and every secret read is audit-logged in Vault." The same case says the app reads both values from mounted files for each new connection. Vault can log the ESO fetch. The app's file reads stay local.

## serverless_and_faas/serverless_and_faas.md
**Clips**

- **the-bill-pauses-during-the-fetch** (A)
  - Heading: Cloudflare Workers: isolates instead of environments
  - Idea: Workers charges for the CPU work on either side of a backend wait, while Lambda charges through the wait.
  - Rests on: "The Workers bill is the same whether a request waits 20 ms or 2 s for a backend:"
  - Steps: 1 Send identical requests into a Worker and a Lambda. 2 Move both through CPU work and send their calls to the backend. 3 Stop the Worker meter while both requests wait, and keep the Lambda meter running. 4 Return both backend replies and resume CPU work. 5 Replay with a longer wait and show the extra time going only to the Lambda bill.
  - Numbers: The page uses 100 million requests, 7 ms of CPU per request, and waits of 20 ms or 2 s. Workers costs $45.40 either way. At 128 MB, the same requests take at least 27 ms or 2.007 s and cost about $25.63 or $438.13 on x86 Lambda before free tier.
  - Nearest: `bill-runs-after-the-answer` adds a billed tail after the response. This shows one meter pausing during a backend call while both responses are still pending.
- **the-error-pushes-out-the-order-id** (A)
  - Heading: Scenario: A synchronous "do everything in one Lambda" API times out under load
  - Idea: A Step Functions catch can carry the order ID and the error together so the refund can find the charge.
  - Rests on: "Without it the error replaces the whole input." 
  - Steps: 1 Send an order through the charge task and put its payment in the ledger. 2 Send the order ID on to the reservation task, which fails. 3 Send the error alone to the refund task and show its lookup stop at the missing ID. 4 Replay the failure with `ResultPath` and attach the error to the input. 5 Send both to the refund task, which finds the charge and returns the payment.
  - Numbers: One order, one charge, and one failed reservation from the case study.
  - Nearest: `saga-undoes-backwards` shows compensation order. This shows the failed task's error displacing the data the refund needs.

**Page faults**

- “One Lambda invocation runs for at most **30 minutes** (Lambda quotas page, checked on 2026-12-23).” The Managed Instances row gives a 90-minute limit for async and event source mapping invocations.
- “At a duration of 20 ms, the Lambda compute line falls to $4.17 and the total to $24.17, below Workers.” The comparison starts with 20 ms of backend wait and 7 ms of CPU. With those in sequence, the duration is 27 ms and the total is about $25.63. The same mismatch applies to the 2 s wait.

## shell_scripting_and_automation/shell_scripting_and_automation.md
**Clips**

- **the-child-shell-sends-back-output-after-failure** (A)
  - Heading: Where `set -e` does not apply
  - Idea: A command substitution can keep running after a failure and send output back to the parent shell unless it inherits `errexit`.
  - Rests on: "Bash clears `-e` inside command substitution unless `inherit_errexit` (or POSIX mode) is on"
  - Steps: 1 Send `$(false; echo cont)` from the parent into a child shell. 2 Stop at `false` briefly, then let execution reach `echo`. 3 Send `cont` back into `v` and let the parent advance. 4 Replay with `inherit_errexit` and stop the child at `false`. 5 Send status `1` back through the assignment and stop the parent.
  - Numbers: The example uses two child commands. The first returns `1`. The second returns `0` if it runs.
  - Nearest: `die-never-runs-after-a-failed-apply` suppresses `errexit` inside a function used as a condition. This shows a separate shell sending captured output back across the substitution boundary.

**Page faults**

- “Exit on any command returning non-zero” contradicts the `set -e` exceptions table. `f || die` can continue after a command inside `f` fails.
- “Going from 5 to 10 attempts is a 2x change in the parameter and a **34x** change in wall-clock time.” The 34x is `1,022 / 30` for sleep time alone. The command also runs on each attempt.
- “upload verified byte-for-byte” overstates `remote == actual`. The script compares byte counts. Different contents can have the same length.

## sre_principles_and_slos/sre_principles_and_slos.md
**Clips**

- **the-health-check-skips-the-failing-path** (A)
  - Heading: 10. Common Pitfalls
  - Idea: A shallow health check can keep passing while payment requests reach a failing hop and return errors.
  - Rests on: “Measuring availability as "the load balancer health check passed" can read 100% while users get 500s, because the health check doesn't exercise the real path.”
  - Steps: 1 Send probes and payment requests toward the load balancer. 2 Turn the probes back at the shallow health endpoint and send the payments deeper. 3 Return green probe replies while some payment replies come back red. 4 Feed the probe replies into the availability panel and leave the red replies outside it. 5 Move the panel's input to the payment replies and show the measured failures reach the budget.
  - Numbers: The case reports 100% on the health check and about 99.7% real availability against a 99.9% SLO. Per 1,000 requests, that is about three failures against one allowed.
  - Nearest: `copied-folder-takes-stage-settings-to-prod` keeps health checks green after a bad copy. This follows the two request paths and shows which replies reach the SLI.

**Page faults**

- “A 99.9% SLO over 30 days permits `0.1% × 30d = 43.2 minutes` of downtime/errors.” The request SLI counts failed requests. The downtime conversion needs a time-based SLI or constant traffic with all requests failing during downtime.
- “a half-basis-point move” is five basis points. `99.99% - 99.94% = 0.05` percentage points.
- “Service D shows why the metric is allowed to go negative.” The table shows 300% consumed and -200% remaining. Only the remaining budget is negative.
- “A 0.2x hour is worth noticing too: burning *below* 1x is how the budget refills on a rolling window.” At constant traffic, a 0.2x hour replacing a 0x hour spends more budget. The budget refills when more errors leave the window than enter it.
- “Every threshold in this file is that same two-factor product, so changing the SLO means editing exactly one number.” The YAML repeats `0.001` in four comparisons.
- “If budget remains, ship features and take risks.” Section 6 allows the policy to freeze launches with less than 10% still left.
- “100 x (2 / 3)        =    66.7   -> ~67 instances” rounds up the survivors. A `34/33/33` split can lose 34 and leave 66, which serve 79,200 rps. A `34/34/33` split needs 101 instances and leaves at least 67. The naive 67-instance split can lose 23 and leave 44, which serve 52,800 rps.

## terraform_advanced_and_alternatives/terraform_advanced_and_alternatives.md
none

**Page faults**

- “the public-bucket class of incident became impossible (policy gate blocks it pre-apply)” exceeds the shown Rego rule. It checks only `aws_s3_bucket_acl` changes with `acl == "public-read"`. A public bucket policy can pass that rule.
- “Terratest proves the module deploys and the bucket is private.” The test compares the Terraform output `bucket_acl` with `"private"`. It does not read the live bucket's access settings.
- “The CI pipeline now runs `terragrunt run --all plan` → `trivy config` → `conftest test plan.json` → (nightly) Terratest, and only applies via Atlantis after every gate passes.” The shown plan command does not produce `plan.json`. Section 6 shows the missing saved-plan and JSON export steps.

## version_control_and_git_workflows/version_control_and_git_workflows.md
**Clips**

- **the-format-switch-rebuilds-the-object-graph** (A)
  - Heading: Repository formats: SHA-256 objects and the reftable backend
  - Idea: Changing Git's object format rebuilds the links from blobs to trees to commits, and an old-format remote cannot take the new objects.
  - Rests on: "A SHA-256 repository cannot exchange objects with a SHA-1 repository, and converting means rewriting every commit ID, so every tool that parses or stores commit IDs (CI, GitOps controllers, code review, `go mod` pseudo-versions) must support it before you switch."
  - Steps: 1 Show a branch pointing to a commit, then a tree, then a blob. 2 Copy the same file bytes into a blob in the new format. 3 Build a tree pointing to the new blob and commits pointing to the new trees and parents. 4 Move the branch to the rebuilt tip. 5 Send the objects toward an old-format remote and stop them at its entrance.
  - Numbers: The page names four object types and two formats, SHA-1 and SHA-256. Use one blob, one tree, and two commits to show the links.
  - Nearest: `rebase-moves-the-pointer-old-commits-stay` replays selected commits. This rebuilds links even for unchanged files and shows the transfer fail at the old remote.

**Page faults**

- “The deployable artifact is built from a specific SHA, so a deploy is fully reproducible: same SHA → same build → same image.” The commit fixes the repository snapshot. A base image tag or dependency resolved at build time can still change.
- “A merge to `main` is the only deploy trigger” conflicts with the same paragraph's description of drift repair. Flux or Argo CD with self-heal can apply the desired state again without a merge.
- “An API key lands in a commit; even after deletion it lives in history forever and must be treated as compromised.” The fix below says `git filter-repo` can purge it from rewritten history. Copies already made can still contain it.

## visualization_and_alerting/visualization_and_alerting.md
**Clips**

- **the-real-page-lands-in-the-noise** (A)
  - Heading: 1. Concept Overview
  - Idea: Pages about resource spikes train on-call to dismiss notifications, so a real payment outage can go unnoticed in the same stream.
  - Rests on: "The central tension is **alert fatigue**: an alert that fires without requiring human action trains people to ignore alerts, which eventually causes a real one to be missed."
  - Steps: 1 Send successful payments through while CPU and memory spikes send pages to the phone. 2 Show on-call dismissing those pages as they arrive. 3 Turn payment replies red and send the outage page into the same stream. 4 Let that page pass unread while customer reports take another route to on-call. 5 Replay with resource spikes going to the dashboard, then show on-call open the payment page.
  - Numbers: The case reports about 400 pages per week and a 25-minute missed outage. After grouping, routing, and symptom alerts, it reports about 12 pages per week and detection in about 3 minutes.
  - Nearest: `forty-one-alerts-one-page` joins alerts from one failure. This shows unrelated resource pages masking a real outage even when each page arrives on its own.

**Page faults**

- “re-notified at 4h, 8h, 12h  ->  12 / 4 = 3 reminders” omits the update at `5m30s`. With no further changes, repeats fall at `4h05m30s`, `8h05m30s`, and `12h05m30s`. Only two fit in the first 12 hours.
- “51,840 / 2,592,000 = 0.02  ->  one hour just spent 2% of the month. Page.” Exactly 1.44% equals the threshold. The rule requires both ratios to be strictly greater for two minutes.
- “Keeping the budget factored out means one edit re-targets every rule.” The YAML repeats `0.001` four times.
- “because you promised twice the reliability.” The move from 99.9% to 99.95% halves the allowed failure rate from 0.1% to 0.05%.
- “the detection *machinery* got no faster, only quieter.” The case also changes the detection rule. The 25-minute result came from customer reports, while the roughly 3-minute result came from the new burn-rate alert.
