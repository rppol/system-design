# Dropped ideas

run-again-from-the-top | the clip replay-reads-the-log (llm) shows the same idea; its marker is now in backend/durable_execution_and_workflows/durable_execution_and_workflows.md and technologies/temporal_durable_execution/temporal_durable_execution.md
append-only-at-the-right-place | the clip lost-answer-doubles-a-piece (hld) shows the same idea, and its marker is already in backend/file_upload_and_media_handling/file_upload_and_media_handling.md at 6.4
lost-update-last-item | hld/clips/last-item-sold-twice.clip shows the same race and the same fix; its marker is now also in database/database_fundamentals/database_fundamentals.md (section 14)
prune-takes-the-copied-claim | false with the default tracking of Argo CD (tracking-id annotation); built as prune-takes-the-renamed-claim, which is true in each tracking mode
alias-moves-the-pinned-model-stays | same idea as new-pods-load-whatever-the-alias-says-now (mlops); its marker is on devops/case_studies/design_ml_platform_infrastructure.md 4.7
two-zones-must-already-hold-three | same idea as zone-loss-spare-capacity, marker added to devops/disaster_recovery_and_resilience/disaster_recovery_and_resilience.md (6, Zonal shift)
new-partitions-send-the-key-elsewhere | backend clip more-lines-split-one-customer shows the same idea; its marker is now in event_streaming_operations.md 14 Fix 1
image-crosses-without-its-signature | clear in one sentence ("copy the referrers too"); the rest is a list of what is on the disk
mirror-serves-bytes-but-cannot-resolve-tags | a capability setting in two sentences; the mirror in the page's own example has `resolve`
the-default-limit-blocks-the-request | a comparison of two numbers (700m against 500m), a still
the-victim-is-on-the-other-node | a rule for one special setup that needs anti-affinity explained first
finished-jobs-still-fill-the-quota | does not hold with the defaults: a CronJob keeps 3 successful and 1 failed Job, so finished Jobs do not pile up
two-allocators-hand-out-one-card | one sentence, no timing; two books for one card is a still
exports-join-in-the-clusterset | two lists join under one name, a still
buckets-travel-in-one-series | a comparison of two counts (2,800 or 200)
build-and-provenance-take-separate-paths | a static separation, a flowchart does it
target-leaves-a-dependent-behind | the page says it clearly several times; the later "must be replaced" result has no stated cause
proxy-holds-the-request-through-cold-start | one clear sentence
runner-pulls-through-the-firewall | the direction of a connection, clear in words
one-log-two-delivery-speeds | a fork with two timers, the diagram and the config show it
push-finishes-while-promotion-waits | an async flow, the flowchart at this heading shows it
critical-images-cross-before-the-pull | a choice between two copy modes
overlay-joins-only-matching-clusters | a join of two lists, a still
checkpoint-lands-before-the-archive-copy | a faster store takes the burst, clear in words
bad-card-sends-a-model-to-the-registry | a story, no mechanism with a turn
catalog-walks-back-to-the-callers | a graph lookup, a still
add-ons-cross-on-either-side | an order rule in one sentence; near control-plane-waits-for-old-kubelets, which is on this page
support-deadline-pulls-clusters-out-of-hold | a calendar rule
stack-traces-join-before-kafka | same mechanism as backend/two-threads-mix-the-frames (pieces of two messages mix on a shared line)
query-gets-the-email-before-redaction | the order of two steps, clear in words
hot-sample-leaves-a-full-archive | a filter on one of two copies, a still
cache-the-pointer-leave-the-data | a size limit, clear in words
reads-cross-while-writes-wait | the parts exist: failover-waits-for-check-and-ttl, and hld/lock-pause-fencing-token, which is on this page; the state diagram shows the promotion
pods-wait-at-the-syncer | "a slow copier", the same picture as syncer-copies-the-pod-to-the-host
one-dot-opens-one-request | links between three stores, a flowchart
bulk-copy-takes-its-own-link | a shared link is slower, clear in words
public-dns-is-ready-while-the-solver-waits | a config switch for one setup, one sentence
outer-queue-drops-a-deploy-before-it-reaches-the-inner-queue | newer-push-kills-the-half-done-deploy, on this page, already shows a new run that takes the place of the waiting one; the rest is a page fault, see below
pull-request-cache-returns-only-to-its-own-reruns | an access rule, a table
booked-gpus-wait-for-late-training | arithmetic on utilization
each-subnet-takes-five-addresses | a subtraction, the page shows the sum
service-name-crosses-overlapping-networks | the first half is same-pod-address-never-leaves-home, the second is "a proxy forwards"; a Q&A on the page answers it
smoke-test-prefetch-leaves-serving-files-behind | clear in three sentences; clips on this page already show the wait for a missing file
weekly-model-update-skips-the-image-push | a comparison of two layouts
only-build-output-boards-the-image | the diagram in section 5 shows it
lan-reaches-the-container-but-the-host-cannot | a kernel restriction, the page gives no cause
one-pod-event-goes-to-every-agent | a fan-out count (500 or 1)
profile-lands-before-its-index-entry | a write waits aside and is replayed, one sentence
the-failed-deploy-and-the-hotfix-go-to-different-counts | a counting rule, a table
two-signed-links-disagree-on-one-file | two hashes differ, a still; same look as extra-file-slips-past-an-open-rule-list
the-warning-leaves-before-the-evidence | advice on a deadline, a timeline
the-same-library-sends-two-findings-apart | a classification, a table
approvers-open-a-second-restore-path | a permission flow, a flowchart
reads-stay-local-while-writes-cross-zones | a static fact about two paths
one-partition-hands-out-separate-records | this page names share groups in one sentence; the home is backend/kafka_deep_dive, where many-workers-on-one-line is an idea
empty-address-blocks-stop-the-next-node | same mechanism as llm/kv-reservation-sits-empty-until-pages-come-on-demand (whole blocks are reserved, a new one is refused while most is unused)
policy-sends-its-own-writer | a configuration rule in two parts
release-record-outgrows-the-secret | a sum of sizes
custom-reference-misses-the-new-name | half of new-config-hash-rolls-the-pods, which is on this page; a wrong link is a still
import-links-the-bucket-already-there | same mechanism as rename-reads-as-destroy-and-create (state ties a name to a real object)
the-same-drain-wait-has-two-endings | the state diagram shows both endings, and budget-at-zero-stalls-the-drain is on this page
metrics-server-sends-permission-back-to-the-hub | the sequence diagram shows it
watch-cache-turns-away-the-restart-rush | four request kinds and two version gates, too much to draw
the-real-endpoint-brings-up-the-service-ip | same shape as the-kubelet-starts-the-missing-api-server (a first start that needs itself); the page explains it in two sentences
hidden-ipv4-leaves-with-the-nodes-address | two source addresses, a still
same-node-preference-has-two-fallbacks | the table states it
versions-convert-through-one-hub | a count of arrows, a still
old-invalid-field-can-stay-through-an-edit | a rule with a clear example on the page
late-child-misses-the-foreground-delete-wait | a detail of three-ways-to-delete-a-parent with a weak result
reserved-device-waits-for-the-fabric | Beta, one table row
a-running-pod-waits-to-grow | two conditions, each with a definition in one line
the-node-passes-and-the-process-still-has-to-match | the numbered flowchart shows it
the-project-grant-outlives-the-cluster | same mechanism as mlops/approval-on-a-name-covers-unseen-retrains (a right tied to a name covers what comes later); clear in three places
one-mount-stops-or-every-new-claim-waits | the reach of two faults, the diagram and its caption show it
the-scratch-disk-stays-with-the-pod | a lifetime rule, clear in words
one-mount-cannot-take-two-labels | a static conflict
the-hook-can-reach-the-port-before-it-opens | "started is not ready", clear in words; near check-gives-up-before-the-app-boots
the-leaders-success-stops-the-workers | one sentence
the-slow-pull-holds-off-the-group-restart | same mechanism as mlops/liveness-kill-restarts-the-load-forever (a kill during a slow start, again and again)
one-court-mention-opens-three-paths | a lookup by topic, clear in the code comments
one-edge-counts-for-less-between-hubs | static arithmetic of one formula, and the hub numbers on the page are impossible (two degrees of 18 with 2m = 20)
one-query-finds-nodes-and-edges | two lookups and a join, a flowchart does it
static-scenes-fill-the-frame-queue | comparison of two counts, clear in words
alarm-returns-from-a-blank-transcript | a choice between two indexes, clear in one sentence
different-chats-share-one-search | choice of a cache key, one sentence is enough; the reverse case is backend/two-companies-one-cache-key
every-pr-waits-for-four-catches | one inequality with example numbers, the code block shows it
state-notes-stop-at-different-doors | four scopes, a table does it
the-query-takes-three-roads | wiring of one framework, the code shows it
every-checkpoint-copies-the-blob | size x nodes x runs, a multiplication
wrong-type-stops-the-build | a static type check, no process
the-checker-spawns-another-checker | recursion that the page only supposes, clear in one comment
wrong-turns-make-the-router-look-cheaper | arithmetic of a mix, the block on the page shows it
one-more-token-reprices-the-request | a price step, clear in one sentence
compaction-cannot-reset-the-counter | a bug in the page code, not a lesson of the page; repair the code
the-world-moves-before-the-answer-arrives | clear in words, and llm/new-chunk-must-agree-with-what-already-ran already shows that the world moves while the model plans
the-answer-comes-before-the-question | a method for authors, clear in words
detours-vanish-from-the-step-score | what a denominator leaves out, no motion
off-type-memories-take-the-slots | one line of the page, which gives no steps
timeout-waits-for-the-worker | the page code has this bug and the page does not teach it; repair the code (side note)
parked-run-pages-the-user | a design rule, clear in words
canvas-target-takes-the-vision-path | a fallback route, the flowchart at this heading shows it
parent-waits-for-its-child | weakest of its batch: a parent call that waits for a child is clear in words
one-missing-answer-holds-the-resume | a validation rule, one sentence
approval-card-reads-the-action | clear in one code comment, and the lesson (a yes to one thing, another thing runs) is llm/draft-changes-after-the-yes; the cause differs, so no marker
only-leaf-tasks-reach-the-executor | a tree, the page draws it
root-cause-search-folds-into-one-call | before and after table of a made-up case
a-question-mark-spoils-a-correct-answer | clear in words, no mechanism inside
file-stays-in-the-first-box | two file systems, clear in one sentence
no-category-opens-the-full-catalogue | one routing rule
unfinished-path-beats-the-verified-goal | a bug in the page code; repair the code
note-sentence-jumps-to-its-audio | a product feature, clear in one sentence
contract-clauses-line-up-for-review | a table and a list of steps
hidden-mark-becomes-a-visible-notice | a legal duty in a list
the-length-head-leaves-before-rl | half a sentence in a list of fixes, two heads are a still
shuffled-rows-lose-their-matches | an id made from the position, same mechanism as devops/list-index-shifts-the-neighbours and llm/survivors-move-down-and-ids-point-elsewhere
vendor-labels-return-after-grading | a test procedure, clear in words
wrong-drafts-pass-the-reviewer | definition of a rate, a table does it
the-page-publishes-a-cart-tool | comparison of two call paths of a draft spec
paused-sandbox-keeps-the-files | one sentence on one product; the log half is llm/replay-reads-the-log
missing-grades-make-a-unanimous-vote | a bug in the page code; repair the code
full-foreign-pool-restores-the-eu-route | a bug in the page code (filter order); repair the code
chunks-stamp-one-span | many spans or one, a still shows it
empty-categories-skip-the-gate | clear in one sentence; near devops/rule-that-checks-nothing-stays-green
five-misses-open-a-category | a threshold in a workflow
the-eighth-pass-sends-the-gradients | the send step is in llm/only-one-layer-is-whole-at-a-time on the same page; the rest is "7 times no, then yes", one code comment
rebuilt-activations-meet-gathered-weights | near llm/only-one-layer-is-whole-at-a-time, and the page numbers do not add up (20 GB plus a 32 GB spike is not 78 GB)
one-file-sends-the-pr-to-security | a routing rule
the-same-failing-check-sends-two-prs-back | a policy per tier, the table does it
queue-wait-exposes-the-branch-to-more-edits | the growing wait is devops/one-more-ticket-a-week-doubles-the-wait, the rest is clear in words
the-sibling-only-runs-in-production | the page does not say it: the replay code passes one candidate, a page fault
the-same-tool-gets-two-network-maps | union or intersection, a static choice
failed-delivery-still-posts-a-review | same mechanism as hld/idempotency-key-retry (the answer comes too late, the second try does the work again, a key stops it)
dependency-change-reaches-unchanged-importers | an invalidation rule, one sentence
new-sessions-leave-before-open-sessions | a calendar plan, a table does it
home-memory-crosses-to-away-inference | it shows a contradiction of the page, not a mechanism; repair the text
identity-filter-breaks-a-distant-policy | a configuration rule in two parts (identity churn, then a selector in another namespace), too much to draw
tool-order-passes-the-pin-and-misses-the-cache | the cache half is llm/edited-tool-breaks-the-cache, the digest half is a static "sorted or not"; that clip ends with a Claude API feature, so no marker
cart-handle-crosses-connections | same mechanism as llm/the-call-ends-and-the-retry-carries-the-state (the client carries the reference to the next call); the page is clear in words
one-system-leaves-several-traces | a dedup and a list of outcomes, no motion that carries meaning
restarts-reset-the-run-counter | same mechanism as devops/agent-tries-something-new-and-no-retry-limit-counts-it (a limit per attempt never fires, one counter over all calls does)
checkpoint-burst-delays-the-collective | same result as big-flows-hash-onto-one-uplink on the same page (two loads on one cable, all GPUs wait); the rest is "a shared link is slower"
model-migration-goes-before-the-freeze | a calendar plan, a timeline table does it
one-conversation-writes-the-other-arms-memory | keep old-bundle-reads-new-memory-after-rollback: a row that one version wrote is read by the other version. It takes nothing from this entry; the grid in 4.2 already shows the A/B case
same-job-name-links-the-wrong-model | a wrong edge in a graph is a still, weak
root-span-takes-the-bundle-id-with-it | one missing attribute, clear in words; the incident is also doubtful, because tail sampling decides for a whole trace
older-explored-payments-join-the-gate | sample-size argument with weights, too much to draw
holdback-sends-real-challenges | says what each arm can measure, no mechanism with a turn
uncordon-opens-only-the-first-gate | same mechanism as devops/taint-holds-the-door-until-gpus-show, and the page already links to that page
slow-link-survives-the-split | one sentence, and "a bisection with 2-node runs" does not say which method; the "all wait for one" half exists
gpu-transfer-loses-its-source-at-failover | a reason for a design choice ("no live replica there"), no process
every-adapter-queues-at-each-new-pod | configuration default times big numbers (3,060 x 96)
missing-snapshots-hold-four-gpus | retention shorter than use, same as devops/build-record-expires-before-the-product
approval-outage-blocks-its-own-repair | the clip exists: devops/dead-webhook-blocks-every-write -> case_studies/design_an_ai_governance_and_model_inventory_platform.md, "## 9. Common Pitfalls & War Stories", below "Fail-closed webhook blocked a fraud rollback"
fixed-probes-meet-peer-failures | decision rule over several signals; the fixed-set idea is in fixed-canary-rows-show-the-judge-moved, which is about the judge, so no marker
each-candidate-gets-its-own-control-lane | allocation of buckets, a bar still shows it
shadow-tool-gets-a-fake-receipt | the clip exists: devops/mirrored-charge-bills-the-card-twice -> progressive_delivery_for_model_servers/progressive_delivery_for_model_servers.md, "### 6.6 Shadow traffic by mirroring", below the "Side effects" bullet ("a shadow refund is a real refund"). Not on the release pipeline page: the gateway there returns a simulated result, the clip uses a test bank
one-acl-patch-reaches-both-spaces | an option that the design does not choose; "one record, one patch" needs no motion
each-appended-chunk-frees-its-space | disk arithmetic, clear in one sentence of the page
each-warm-start-adds-more-trees | one growing number, 400 to 1,400
rejected-teacher-still-fills-the-label-set | a job reads a moving name, same family as new-pods-load-whatever-the-alias-says-now
one-old-label-splits-into-two-queues | a routing flow of one project, a flowchart does it
clean-piles-share-the-same-row | clear in one sentence, weak
two-extremes-join-the-slow-queue | arithmetic of a mean (0 and 4 give 2), a still shows it
three-questions-share-one-prefill | comparison of two counts, three passes or one
prompt-crosses-inside-a-trace | static path fact, clear in words
queued-decode-keeps-prefill-blocks-alive | the renewed lease is hld/lease-ends-before-the-job, the handoff is in long-prompt-stalls-every-stream and in the sequence diagram at this heading
short-prompts-skip-the-kv-handoff | a routing rule that rests on a comparison of two times
timeouts-take-the-rerun-lane | an outcome rule (INVALID or BLOCK), a table does it
repair-loop-hides-the-broken-outputs | position of a meter before or after a retry, one sentence of the page is enough
each-slice-loads-its-own-weights | division of memory, the table and a still show it
claim-cuts-a-slice-while-neighbors-run | comparison of two procedures; the feature is Beta and depends on the driver
remove-one-replica-release-one-node | a simple choice, clear in words
three-tokens-leave-in-one-chunk | one ratio (three gaps of 40 ms or one of 120), a tick still shows it; client-parser-adds-a-stall is the stronger clip on this page
last-slot-stays-open-to-the-tail | a cap rule; taking turns in one slot is already one-slot-makes-adapters-take-turns
kv-pages-make-room-for-adapter-weights | one line about an archived system, the page gives no steps
shard-status-leaves-the-workflow-object | a size limit, and the page prefers another fix
only-tensors-leave-the-converter | static isolation, a list of settings
recorded-refund-calls-stop-the-tool-release | a contract test, clear in one sentence
staging-borrows-the-missing-weights-file | a leftover file, clear in three sentences of the page
upstream-fix-misses-the-packed-template | a stale copy, no timing that matters
missing-kv-link-makes-decode-prefill-again | one changelog entry; the correct handoff is in long-prompt-stalls-every-stream
four-shards-cannot-fill-eight-ranks | static layout fact
cloned-weights-let-the-daemon-exit | detail of one load mode
late-labels-test-the-proxy | too much to draw (two lanes, a delay, a UI change, a correlation)
canary-weight-outgrows-its-replica | same mechanism as devops/zone-preference-overloads-the-lone-pod (a fixed share on one pod), and the false verdict is cold-canary-fails-the-gate-on-cache-warmth on this page
suspended-mpi-job-hits-a-sealed-jobset | upgrade note for one version
weight-buckets-bypass-the-shared-file | comparison of 70 s and 4 s; the two halves are download-then-load-waits-for-the-last-byte and seeds-take-one-copy-peers-do-the-rest
one-suffix-token-swaps-per-step | The requested clip would teach an automated jailbreak procedure.
agreeing-items-cancel-and-the-regression-shows | same idea as the finished clip shared-questions-cancel-out (llm), which uses other numbers (198 questions), so no marker here
closed-loop-client-hides-the-stall | same idea as tester-waits-with-the-server of backend-05, which that task file calls one clip for all. When it is made, its marker also fits inference_engine_operations_and_benchmarking.md below the table in 4.2
peers-serve-the-pieces-they-already-have | the same idea is in the clip seeds-take-one-copy-peers-do-the-rest (mlops-03); no marker here, because its last frame has the case-study numbers (33 TB), not the 8.96 TB of this page
rollback-misses-the-conversations-already-pinned | the clip sticky-chats-never-see-the-kill-switch shows the same idea; its marker is now also in mlops/prompt_lifecycle_and_versioning/prompt_lifecycle_and_versioning.md 6.4
tombstones-crowd-out-live-results | not true for the general case: only pgvector counts dead rows in ef_search, and only with iterative scans off (on by default since 1.0.0 of 2026-12-08); Qdrant skips deleted points, hnswlib and Lucene do not count them
callback-waits-until-the-loop-wakes | same story as lld/nearer-task-sleeps-through: a sleeper with a timer, new work comes, nobody wakes it, it runs when the old timer fires, second run with a wake-up. That marker does not fit Q5 (it explains a scheduler, not call_soon)
new-callbacks-wait-for-the-next-tick | python/event-loop-freeze, on the same page, already shows a step that joins the line during a run and runs in the next round, behind the new poll. Only the count ntodo would be new
eight-workers-one-hash-at-a-time | same picture as backend/one-core-serves-eleven-waiters (one part overlaps, the other runs in turns), and native-call-keeps-the-lock shows the lock itself
unheld-task-is-collected | same mechanism and same repair as python/value-dies-on-the-next-line: a weak link does not hold the object, it is freed, a set with a strong link keeps it. That marker does not fit here (it shows a cache, not a task)
lock-held-across-the-fetch | same mechanism as holder-on-the-phone-more-people-in-line (backend): a lock held during a slow call makes all others wait one by one, and the fix is the same, call first and lock after. No marker: that clip shows a database row lock and pods, the page a thread lock in a cache
one-next-call-pulls-one-record | same mechanism as database/volcano-one-row-per-call (the top asks, one row passes per call, no ask no work) and python-04 generator-pauses-and-keeps-its-place; the database clip shows a LIMIT on a join, so no marker on the ETL page
retry-appends-the-same-rows-twice | same as mlops/retry-writes-aside-and-commits-once; its marker is now at War story 4 of python/case_studies/design_a_streaming_etl.md, and database/external-merge-sort is at 4.7
