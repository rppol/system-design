# Dropped ideas

run-again-from-the-top | the clip replay-reads-the-log (llm) shows the same idea; its marker is now in backend/durable_execution_and_workflows/durable_execution_and_workflows.md and technologies/temporal_durable_execution/temporal_durable_execution.md
append-only-at-the-right-place | the clip lost-answer-doubles-a-piece (hld) shows the same idea, and its marker is already in backend/file_upload_and_media_handling/file_upload_and_media_handling.md at 6.4
task-waits-thread-works-on | waiting-thread-leaves-its-carrier (backend) shows the same: the task gets off, the thread runs the next one, the task comes back; its marker is now also in cs_fundamentals/processes_threads_and_context_switching (section 7, Java virtual threads)
old-readers-keep-the-old-page | database/clips/copy-on-write-tree shows the same mechanism step by step (copy, one pointer moves, the old reader goes on in the old version, the old pages are free when it is done), and idle-transaction-blocks-vacuum shows the reader that holds up the cleanup. No marker: the page says that RCU copies the whole structure, the clip copies one path of a tree
sender-waits-for-the-answer | window-used-up-sender-waits (backend) shows the same idea with the same 64 KB window, its marker is on the page already (4.3)
two-writes-wait-for-each-other | two-waits-make-forty-ms (backend) shows the same idea, its marker added to cs_fundamentals/networking_fundamentals (section 13, TCP_NODELAY)
maybe-here-or-surely-not | hld/full-filter-says-seen-to-all shows it (bits of a link, an empty bit is a sure no, all bits set by others is a false yes) and database/lsm-read-skips-files shows no and maybe; marker full-filter-says-seen-to-all added at Pitfall 1 of the page
lost-update-last-item | hld/clips/last-item-sold-twice.clip shows the same race and the same fix; its marker is now also in database/database_fundamentals/database_fundamentals.md (section 14)
read-your-own-write | hld/own-write-missing-on-replica shows it (lost write, position kept, read goes to a copy at that position), and backend/removed-user-read-from-an-old-copy shows the wait at the copy; marker own-write-missing-on-replica added to database/replication_and_high_availability
last-write-wins-clock-skew | hld/last-write-wins-clock shows the same mechanism; its marker is already in section 10 of consistency_models_and_consensus.md
two-phase-commit-blocks | hld/coordinator-dies-after-votes shows the same steps; its marker is now in database/distributed_transactions/distributed_transactions.md section 5
saga-undo-in-reverse | hld/saga-undoes-backwards shows the same mechanism; its marker is now in database/distributed_transactions/distributed_transactions.md section 5
outbox-one-commit | hld/outbox-one-transaction shows the same steps with the second copy; its marker is now in database/distributed_transactions/distributed_transactions.md section 5
one-more-shard-moves-most-keys | hld/ring-one-server-leaves shows the same mechanism (remainder rule against ring); its marker is now in database/sharding_and_partitioning/sharding_and_partitioning.md section 6, and many-points-share-the-load is at "Virtual nodes"
rename-column-two-versions | hld/rename-a-field-in-three-steps shows the same mechanism (add beside the old one, fill both, move the readers one by one, remove); its marker is now in database/database_migrations_zero_downtime/database_migrations_zero_downtime.md section 3, below the state diagram
ghost-table-catch-up-swap | same mechanism as hld/online-table-copy-swap (page of rows plus stream of live writes) and hld/split-shard-while-live (copy, catch up, short stop, switch, old one goes). No marker: they show row versions and shards, which the gh-ost text does not use; the flowchart stays
trigger-for-new-backfill-for-old | same mechanism as hld/online-table-copy-swap and hld/split-shard-while-live (live writes follow, a job copies the old rows, both meet, then the names change); the task file already preferred the ghost table idea, which database-05 dropped for the same reason. No marker: those clips show row versions and shards, which this page does not have
lease-brings-the-job-back | hld/lease-ends-before-the-job shows it (slow worker: the job runs again, "still working" extends the lease, a dead worker: B takes over when the lease ends); its marker is now in database/case_studies/design_job_queue_on_postgres/design_job_queue_on_postgres.md section 4.2
spanner-waits-out-the-doubt | hld/commit-waits-for-the-clock shows it (band, late end as the stamp, wait until the band is past it); its marker is already in database/newsql_and_distributed_sql/newsql_and_distributed_sql.md
copies-far-apart-writes-slow | database/raft-commit-at-second-answer shows the mechanism (the answer of the nearest copy that makes a majority sets the time: 2.5 ms with near copies, 95.5 ms with far ones); its marker is now in database/case_studies/design_global_multiregion_oltp/design_global_multiregion_oltp.md section 2, below the layouts
skip-list-express-lane | hld/rank-by-adding-the-jumps shows the same walk (top lane, too far, one lane down, few stops); its marker is now in database/key_value_stores/key_value_stores.md section 5 and database/redis_internals/redis_internals.md 4.7
two-id-lists-one-walk | database/merge-join-two-marks shows the same walk (two sorted lists, the lower mark moves, equal ones go out, no mark goes back) and cs_fundamentals/two-pointers has the marks too; no marker, because that clip speaks of customers and orders
every-shard-sends-its-top | hld/each-shard-sends-its-full-top shows why a shard must send its full top, and database/offset-counts-keyset-seeks shows the cost of a deep page and the cursor; marker of the first is now in database/search_engines/search_engines.md (Deep Pagination Problem)
cleanup-removes-a-running-write | same mechanism as devops/sweep-races-a-push (a cleanup without an age limit removes a part of an unfinished write, the finished list names a lost file, a limit keeps it). No marker: that clip shows a container registry and its words do not fit pitfall 3
low-number-commits-late | hld/cursor-skips-a-late-row shows the same loss (number 41 commits after 42, the cursor skips it) with a phone that syncs; its marker is now in database/case_studies/design_chat_message_store/design_chat_message_store.md (4.5)
fixed-log-forgets-the-late-reader | database/replica-asks-for-the-missing-part shows the same mechanism step by step (a log of fixed size, a reader that is away too long, a full copy, then a larger log); no marker, because its words are Redis words and it does not fit the MongoDB page
prune-takes-the-copied-claim | false with the default tracking of Argo CD (tracking-id annotation); built as prune-takes-the-renamed-claim, which is true in each tracking mode
alias-moves-the-pinned-model-stays | same idea as new-pods-load-whatever-the-alias-says-now (mlops); its marker is on devops/case_studies/design_ml_platform_infrastructure.md 4.7
two-zones-must-already-hold-three | same idea as zone-loss-spare-capacity, marker added to devops/disaster_recovery_and_resilience/disaster_recovery_and_resilience.md (6, Zonal shift)
new-partitions-send-the-key-elsewhere | backend clip more-lines-split-one-customer shows the same idea; its marker is now in event_streaming_operations.md 14 Fix 1
old-drain-timer-empties-the-live-slot | same mechanism as hld/old-timer-closes-too-early (an old timer acts on a newer state), and the page's code now checks the model before it empties the slot
four-tickets-never-fill-a-batch-of-eight | same idea as mlops/five-request-cap-starves-the-batch, its marker is now in 4.3 of design_ml_inference_api_fastapi.md
fresh-sdk-from-a-frozen-spec | a stale document gives a stale client, clear in the case study; which side moves first is readers-first-or-writers-first, on this page
shared-ip-spends-both-users-budget | what is in the key of the bucket, clear in two sentences; the bucket is hld/tokens-fill-the-bucket
outer-future-finishes-with-an-inner-future | a box in a box, the type in the code shows it (`CompletableFuture<CompletableFuture<Order>>`)
sign-in-sends-two-tokens-on-different-paths | two tokens for two readers, clear in two sentences, a flowchart
request-arrives-before-the-browser | the sequence diagram "PAR + RAR Combined Flow" on the page shows each step
sign-in-works-after-offboarding-breaks | a story of a broken connector, clear in words, no mechanism with a turn
one-transaction-token-two-workload-checks | the drawing in 5 shows the token on both links; the token that changes at each hop is each-hop-asks-for-a-smaller-token, on this page
request-arrives-response-stops-at-browser | keep fastapi/body-with-no-type-skips-the-preflight (planned): the server has done the work, and the browser hides the answer. The page says it in one sentence, and the flowchart in frontend_platform/cors_cookies_and_the_same_origin_model, section 5, shows both places where a call can stop. This is the closest call of the list.
successful-login-replaces-the-old-hash | clear in the paragraph (check at the old cost, then write at the new cost)
consumer-contract-travels-to-provider-ci | a document that goes from one CI to the other, a flowchart
profiler-charges-for-every-allocation | clear in three sentences (90 ns for each allocation, only one side allocates)
waiters-bypass-the-live-lock | the clip exists: hld/cache-stampede-one-refill -> caching_strategies_deep_dive/caching_strategies_deep_dive.md, "### 6.3 Distributed Cache Stampede Prevention with Lua", below the Java block. The clip shows the lock, the one refill, and the others that wait at the cache, as the code does. The page has no clip. That the wait can end too early stays in the code comment, which is clear.
one-blob-evicts-five-entries | one large thing takes the room of five small ones, clear in words
duplicate-key-forces-a-fresh-read | the sequence diagram at this heading shows the two inserts, the violation, the rollback, and the new read
profiles-get-names-before-queries | do the work once at the write, clear from the sums on the page
late-debuginfo-names-saved-frames | keep the raw data and look it up later, one sentence
one-runner-change-cuts-many-series | a new line starts when the machine changes, a still; the cause "it was not the code" is in mlops/fixed-canary-rows-show-the-judge-moved
one-author-two-post-paths | the clip exists: hld/celebrity-fan-out -> case_studies/design_feed_service/design_feed_service.md, "### 4.2 Hybrid Fan-out Strategy", below the paragraph "Celebrity users". The clip shows both paths and the feed that joins inbox and star list by time. The page has no clip. The author who crosses the limit stays in the text.
newest-post-stays-behind-the-cap | a list that is cut at 50, clear in one sentence
rank-change-rewrites-the-copies | work at the write or at the read, clear in words; the copies are in hld/celebrity-fan-out
many-erasure-requests-hit-the-same-file | arithmetic (170 TB or 1,200 rows), the block on the page shows the sum; the erase by key is restored-key-opens-old-data, on this page
held-store-keeps-the-frozen-identifiers | one task waits and the others go on, clear in the table row
a-success-receipt-sends-one-store-back | "do not trust the receipt, look yourself", clear in two sentences
tokens-reset-one-clock-and-the-other-cuts-the-line | keep fastapi/idle-timer-restarts-at-each-token (planned): the same two clocks side by side. When it is built, its marker also fits design_llm_serving_api.md, section 9, "A 60-second response timeout in a proxy killed long generations". It should then also show that the total clock can cut a healthy stream.
resume-fills-holes-between-stored-parts | "ask the store what is missing", clear in one sentence; the lost answer is hld/lost-answer-doubles-a-piece
the-object-list-misses-the-unfinished-parts | what a list shows and what it does not show, clear in one sentence with its two rules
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
mig-reprofile-clears-the-node | the page says it in one code comment: drain, change the cards, advertise again
cloud-takes-the-overflow-and-lets-go-first | fill here first, the rest there, clear in one sentence
the-load-balancer-opens-or-forwards-the-envelope | three paths side by side, a still; the diagram at this heading shows it
one-nat-destination-fills-the-other-keeps-going | closed-sockets-refill-the-port-pool-too-slowly is on this page, and its step 4 shows it: "Calls to API 2 still work, because each destination has its own 55,000 ports."
one-log-builds-two-search-paths | the diagram at this heading shows both paths
bloom-check-keeps-chunks-closed | same mechanism as database/lsm-read-skips-files (ask a small filter first, skip the file)
short-job-leaves-a-result-for-the-next-scrape | clear in one sentence of the table; something short between two looks is short-span-slips-between-samples
the-query-reaches-through-the-payment-span | the meaning of two operators, a tree with one marked path is a still
the-filter-arrives-after-the-series-exist | clear in one sentence (the SDK has already allocated the series)
the-exemplar-points-to-an-empty-store | clear in the sentence that it rests on
one-baggage-value-leaves-many-copies | one value on each call, clear in words
the-client-brings-the-answer-back | the clip exists: llm/the-call-ends-and-the-retry-carries-the-state -> platform_engineering_and_idp/ai_workloads_and_agent_operations.md, "What the 2026-07-28 rewrite changed, and why a platform team cares", below the table with the row "Multi Round-Trip Requests". The clip shows the same exchange, also that another server can take the second call.
the-job-keeps-going-after-scale-down | a story of three actions, clear in one sentence
the-docs-build-moves-off-the-request-path | build before or at the first request, clear in words
one-rule-takes-two-registry-lists | one template, two inputs, a still
the-policy-stays-after-its-engine-stops-reading-it | clear in one sentence: "They stay in the cluster ..., but they enforce nothing."
the-sensor-keeps-blocking-after-its-reader-exits | clear in one sentence, at two places of the page
a-decoy-read-closes-the-network-gate | clear in one sentence; the vendor docs call it "not a production policy"
the-secret-opens-on-either-side-of-apply | the diagram at this heading shows both paths
the-bill-pauses-during-the-fetch | CPU time or wall time, the numbers on the page say it
the-error-pushes-out-the-order-id | one option, clear in one sentence of the case study
the-child-shell-sends-back-output-after-failure | a line of a table of exceptions; die-never-runs-after-a-failed-apply is at this heading
the-health-check-skips-the-failing-path | clear in the one sentence that it rests on
the-format-switch-rebuilds-the-object-graph | new IDs in the whole chain, one sentence; rare in practice
the-real-page-lands-in-the-noise | a story; the page says it in one sentence
refund-changes-the-order-not-the-receipt | clear in the answer ("a receipt, not the live state"); idempotency-key-retry on this page shows the replay from memory
same-failure-one-more-request | same mechanism as zone-loss-spare-capacity, on this page (what is left must carry the load); the new part is two numbers of a table, 5.2 or 515 minutes
commit-log-clears-shared-caches | a log that feeds a fan-out of deletes, clear in one paragraph and no turn; a fan-out is a flowchart
open-sockets-fill-the-fleet | two sums and "take the larger", a comparison of counts; work in progress is littles-law-shop, on this page
fraud-credit-leaves-the-click-count | two numbers kept apart, a bookkeeping rule that is clear in words
idle-server-holds-unspent-budget | clear in one sentence of 5.2, and the page says that the lease ends by itself
bid-rate-spreads-each-release | the chart in 4.6 shows both curves, and one sentence gives the cause
wins-that-never-render | the wrong event is booked, clear in the four lines of the war story; the hold and the bill are hold-money-until-the-bill, on this page
impressions-cost-money-before-clicks | arithmetic on two prices ($1.50 or $500)
unclaimed-money-returns-from-escrow | one debit and many credits, clear in words, no turn
delete-follows-the-old-copies | "delete all copies, also those of before", clear in the paragraph below the code; the copies are in one-hot-key-many-copies, on this page
tracking-table-evicts-a-client-copy | clear in one sentence of 4.8, an edge case of a mode that the page does not choose
resume-rebuilds-the-missed-dates | a choice between two rules, clear in the comments and the text
success-goes-to-its-own-run | a join on the run date, one column of the SQL; the gate that waits for all inputs is dag-task-fires-when-its-inputs-are-ready (planned)
partition-moves-while-the-export-runs | the clip exists: hld/lease-ends-before-the-job -> case_studies/design_distributed_job_scheduler.md, "### War Story 4: A Lease TTL Shorter Than the Job's Own Runtime", below the AFTER block. The clip shows a lease that is shorter than the job, the second run, and the repair of the page: the worker renews its own lease while it works. The clip has a queue and minutes, the page a scheduler and 15 s against 20 minutes; the handover of the partition stays in the text.
partition-turns-per-batch | two layouts and a count of packets, clear in the code comment; the batch that leaves when it is full or late is an idea of ml (batch-leaves-when-full-or-late)
returning-reader-keeps-its-partition | clear in one sentence (back in time, no rebalance); what a rebalance costs is rebalance-stops-the-group, on this page
fresh-ticket-hits-an-occupied-slot | a remainder and a check, the page explains it in 4.2, in War Story 2 and in the answer; two owners of one slot is two-nodes-one-number (B idea on this page)
unused-worker-slots-move-to-live-datacenters | arithmetic (128 or 1,024), the bar chart at this heading shows it
bounce-returns-to-the-list | the page has no mailing list that sets its own return address, only "back to the envelope sender"; a flow with no turn
reply-links-keep-threads-apart | two ways to group five cards, before and after is a still
mail-detours-back-to-its-home-region | one more hop, clear in one sentence
position-polls-block-checkout | same mechanism as slow-service-takes-all-threads (one shared pool, filled by one caller, stops the other); the story is clear in words
two-tickets-share-an-estimate | a rounding detail, the page says "estimate" and gives the formula
late-letter-finds-a-deleted-anchor | letters-with-names, on this page, shows exactly this: R is deleted, keeps its name, and the offline T finds it
revert-goes-to-the-end-of-the-log | "a revert is a new edit", clear in the bullet; the log and the state at a point are replay-shows-the-past
one-parent-link-moves-the-folder | a tree before and after, the drawing at this heading shows it
wrong-file-gets-the-sync-bookmark | one bug of one client (a number saved in the wrong row), and the page tells it step by step; two devices with one file are two-offline-edits-two-files (B idea on this page)
hilbert-walk-keeps-each-step-local | two lines on a grid, a still. It is a good one: Z-order and Hilbert side by side below the first bullet, the page has no picture of them.
one-shortcut-unfolds-into-three-turns | clear in one sentence, and it is side-street-becomes-a-shortcut (B idea on this page) in reverse
five-pings-pull-the-pin-onto-the-road | clear in one sentence of 4.6 (one point can fool you, five in a line do not); a still shows it
expired-room-waits-for-the-worker | a late reply that a check refuses, clear in the paragraph; the race is lld/cancel-crosses-a-fill and hld/old-timer-closes-too-early
hotel-key-keeps-the-nights-together | which row lies on which shard, a still
turn-the-pixels-then-strip-the-tags | the order of two steps, clear in words
old-photo-moves-back-to-hot-storage | a move back at a threshold, clear in one sentence; the page gives no threshold
two-signed-urls-share-one-cache-entry | what is in the cache key, clear in two sentences; a wrong key is backend/two-companies-one-cache-key
encoded-frames-move-into-streaming-parts | one step left out, clear in words with both times (86.17 s or 0.36 s)
ring-walk-skips-a-repeat-owner | "the first N distinct machines", clear in the code and its comment; the ring with many points is many-points-share-the-load
each-restart-fails-the-other-check | the page says it in one sentence; a start that needs itself is static-init-reads-zero on this page and devops/the-kubelet-starts-the-missing-api-server
retry-limit-adds-workers | clear in one sentence of the answer (raise the retries, get two more workers)
rounded-cache-key-breaks-the-result-limit | same mechanism as backend/two-companies-one-cache-key (the key leaves out what makes two requests different)
order-event-cuts-the-count-callback | one line of a list; two arrows or one is a still
address-edit-locks-order-history | clear in words; other work that waits at a lock is backend/holder-on-the-phone-more-people-in-line
seventh-peer-adds-one-link | a count of lines, 15 or 6; the diagram at this heading shows it
undo-deletes-the-neighbor | the clip exists: hld/two-edits-one-text -> behavioral/command/command.md, "### Production Scenario: Collaborative Document Editor — Undo/Redo Command Log (100k ops/hour)", below the Java block with `InsertTextCommand` and `DocumentCommandInvoker`. The code comment there says "shift it first (operational transformation)", and the clip shows that shift. It shows an insert, not an undo.
split-gives-away-the-unread-prefix | a range cut in half for two workers, clear in the code comments; a stream splits before it reads, so the "rows still in the page" case is rare
only-the-editor-opens-the-snapshot | an access rule, clear in words; snapshot-shares-the-live-list is on this page
the-noop-still-opens-a-connection | clear in one sentence
unmatched-event-gets-a-wrapper | a fallback route, one code comment is enough
one-rule-tree-filters-in-two-places | the flowchart at this heading shows it
pass-the-order-drop-the-back-link | a link that is there or not, a still; the two code blocks show it
the-child-hook-skips-the-timer | the broken and fixed code shows it line by line
a-predicate-joins-the-query-tree | a small change in a tree, before and after is a still
one-permit-makes-the-threads-alternate | a token goes back and forth; the sequence diagram and the code pair show it
writers-move-bins-while-readers-follow | keep database/rehash-one-bucket-per-command (planned): a table grows while it works, and each visitor moves one bucket. The note in the moved bucket is the redirect of database/slot-moves-while-clients-ask (planned). This is the closest call of the list.
failed-key-stays-in-the-ready-set | the page says it in one sentence at three places; it does not say why the loop never sleeps, and that is the hard part
readiness-sends-a-notice-completion-sends-data | keep cs_fundamentals/ring-me-or-bring-it (planned), the same two sides; the sequence diagram on this page shows it too
put-and-take-pass-at-opposite-ends | one lock or two, clear in two sentences of the answer
failed-stamp-sends-the-reader-to-the-lock | keep cs_fundamentals/odd-number-means-look-again (planned): read two fields, a writer comes between, the number changed, read again. Only the lock for the second read is new.
read-resolve-swaps-the-copy-for-the-original | clear in words, one object takes the place of another
two-literals-send-threads-to-one-lock | two names for one object, clear in two sentences
empty-queue-reports-full | the clip exists: lld/queue-fills-before-the-pool-grows -> concurrency_patterns/concurrency_patterns.md, "## 10. Common Pitfalls", below "The ThreadPoolExecutor that never scaled". The clip has this case (no limit on the queue, the pool stays small). With it, the Tomcat sentence in section 7 is clear in words.
inner-race-stops-at-its-scope | the parts exist: one-call-fails-the-others-keep-running on this page, and backend/second-copy-after-a-short-wait (first answer wins, the other is cancelled); the scope tree shows the rest
one-factory-supplies-fitting-parts | two parts that fit or do not fit, a still
archers-skip-the-load-queue | pay once, copy often: clear in words, and the diagram shows it
one-clone-closes-the-other-socket | one sentence; two owners of one object is snapshot-shares-the-live-list
the-balance-read-waits-for-the-expiry-check | one limit of a design, clear in one sentence; no steps on the page
the-bus-keeps-the-inner-listener | same mechanism as self-call-skips-the-proxy (the inner object uses `this`, so the call goes past the wrapper); no marker, that clip is about a Spring cache
the-default-method-stops-at-the-wrapper | one call that ends one step too early, clear in two sentences
the-report-reads-the-discount-that-was-charged | fix-reaches-one-copy-of-three is on this page; to store the value of the moment is handler-reads-a-newer-status
swapped-ids-send-money-backwards | clear in one sentence
each-object-makes-its-own-call | the sequence diagram at this heading shows it
the-gift-label-follows-the-order | a story, no mechanism with a turn
debug-takes-the-next-ticket | the code comment says it ("skips a ticket when DEBUG is on")
a-trailing-comma-becomes-required | a slow habit of many people, clear in words
billing-cutoffs-go-around-the-engine | a story of a project
scattered-fields-join-back-into-a-row | three rows or one row, a still; the database list has that still at "EAV Anti-Pattern"
a-side-door-puts-the-newest-item-last | the class diagram and one sentence show it
theater-starts-from-one-button | the sequence diagram shows all seven calls
the-chain-sends-a-command-back | the sequence diagram shows it
two-input-orders-leave-the-same-history | clear in words; what undo needs is in undo-redo-two-stacks and snapshot-shares-the-live-list
one-branch-logs-its-size-request | clear in one sentence (wrap one node, the tree stays as it is); a value that goes up a tree is value-climbs-the-tree
one-recipe-builds-two-houses | the same calls to two builders, a still; the page says it in one sentence
one-event-copy-drops-one-gets-through | one inbox for each observer, the other half of slow-subscriber-holds-the-payment; the drop at a full inbox is one line of a list
same-hub-two-kinds-of-message | copies or an instruction, clear in the one sentence that it rests on
failed-call-skips-the-audit | clear in the code: the event comes after the call returns; the page does not speak of the failed call
two-bean-names-two-shared-instances | two names, two objects, a still
forgotten-mode-swap-keeps-the-music-playing | the page says it in one sentence; the state swap is same-call-new-answer
plugin-enters-but-has-no-visit-slot | a method that is there or not; the answer says it with the method names
new-widget-pulls-both-factories-into-the-build | "Every new widget edits every concrete factory" is enough
payment-leaves-between-polls | ask again and again or be told, clear in words and in the code before and after
jdbc-connection-crosses-the-port | one parameter in a signature, a still
stapler-change-rebuilds-the-print-client | clear in the one sentence of the Xerox story
equal-one-way-stays-separate-the-other | true one way and false the other way, one sentence; no time in it
sentinel-hits-a-fixed-list | the page says it in one sentence
jar-follows-the-child-list | it shows a fault of the page (`executeSafe()` never reads `dependencies()`), so correct the page
connections-wait-while-config-is-shared | shared or lent, clear in one sentence; the wait at an empty pool is database/slow-call-holds-the-connection (planned)
sizing-loads-the-unseen-images | the page does not speak of a layout pass; the idea rests only on one line of code, `width()` calls `load()`
adapter-sends-one-error-back-to-retry | two errors, two routes, clear in the code of the adapter
expiry-leaves-the-minimum-pointer-behind | a saved number that nobody updates, clear in one sentence of the answer
late-return-pushes-cleaning-past-pickup | three times of day, clear in words; cancel-strands-the-next-pickup is on this page
all-exits-close-and-the-draw-never-fires | a call that is missing in `makeMove`; the page says it in one sentence, and the board position is a still
one-pop-completes-two-lines | clear in the answer (the column falls one row, check each disc in it); one variant of one game
hall-panel-groups-passengers-before-boarding | group by floor before boarding, clear in one sentence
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
one-refresh-revokes-its-own-replacement | spring/three-tabs-one-refresh-token shows the same: a second use of the old token ends the family, the new token too; its marker is set in auth_in_the_browser.md 6.7, with 2 sentences on several tabs
one-suffix-token-swaps-per-step | The requested clip would teach an automated jailbreak procedure.
recent-months-look-clean | mlops/clips/clean-rows-turn-into-fraud-later.clip shows the same idea; its marker is now in ml/case_studies/design_fraud_detection.md (2), with one sentence on the 120-day cutoff of that page
one-layer-is-gathered-used-and-freed | llm/only-one-layer-is-whole-at-a-time shows it and is on the page already (ML.md says skip)
same-test-rows-cancel-the-shared-noise | llm clip shared-questions-cancel-out shows the same mechanism (paired comparison on the same items narrows the interval); its marker is in ml/ml_system_design/training_pipeline_design.md 14
top-pair-is-glued-and-the-counts-change | llm clip top-pair-fuses-and-the-counts-move shows the same mechanism (count pairs, glue, recount, the new symbol wins next, order at encode); its marker is in ml/natural_language_processing/tokenization_deep_dive.md (5, merge loop)
many-factors-vanish-or-blow-up | strength B, no clip with this name, the gate clip shows 0.9 over 100 steps
l2-penalty-is-shrunk-for-the-noisy-weight | no finished script by this name; the batch L1/L2 clip covers the shrink steps
good-split-pulls-the-signs-apart | existing clip uses XGBoost gradient sums and gamma rather than this page’s CART impurity example
refit-on-new-samples-and-the-curves-wobble | no finished script by this name
scaled-loss-lifts-tiny-gradients-and-a-blowup-halves-it | same mechanism in loss-scale-slides-small-gradients-into-the-fp16-window; reused on ml/training_deep_networks/training_deep_networks.md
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
one-default-list-fills-up-across-calls | same mechanism and same repair as lld/fresh-bean-handed-over-only-once: one object is made once at set-up, the item of each user lands in it, the fix makes a new one per call. snapshot-shares-the-live-list is close too. No marker: that clip shows Spring
two-threads-both-find-no-instance | same mechanism and same repair as hld/last-item-sold-twice (both read before one writes) and python/key-evicted-between-the-check-and-the-read (switch between check and use, then a lock around both). No marker: they show a stock and a cache
switch-lands-between-read-and-write | same mechanism as lld/two-bits-one-word-one-lost (both threads read, the older copy is written back, one change is lost) and python/key-evicted-between-the-check-and-the-read (the GIL goes over between two steps, then a lock around both); the check point is now in waiting-thread-asks-for-the-lock on this page. No marker: those clips show a Bloom filter and a cache
two-imports-each-hold-one-lock | same mechanism and same repair as database/deadlock-two-transfers (two locks in opposite order, a ring, one side is stopped, then one order for all). No marker: that clip shows two bank accounts
