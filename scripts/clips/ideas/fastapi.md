# Clips, stills and page faults: fastapi

## api_design_and_versioning/api_design_and_versioning.md

### Clips
No A of its own. Uses **offset-counts-keyset-seeks** (6.2 arithmetic, database), **idempotency-key-retry** (6.4, hld), **minute-edge-lets-double-through** (4.4, Q6), **tokens-fill-the-bucket** (Q14).
B: **offset-page-shifts** (6.2, Pitfall 2; name from hld). **each-worker-hands-out-the-full-quota** (Pitfall 3, 1 pod to 10 pods by 4 workers).

### Stills
- 6.2: two lines of rows read against page number, offset rising to 100,000 and keyset flat at 21.

### Page faults
- 6.4: the code does `get` then `set` with no `nx`, so two retries at once both run. The text and Q4 say `SET NX`.
- 6.4: the guard reads the key from the header, the handler stores under `body.idempotency_key`.
- 6.7: down-level with `openapi_version="3.0.3"`, which brings back `nullable`. The parameter changes the version string and leaves the schemas. Q17 repeats it. needs source.
- 6.7: path operation `summary` "is a 3.1-only field". OpenAPI 3.0 has it. The new 3.1 field is `info.summary`.
- 4.2: `Sat, 01 Jan 2027`. That day is a Friday. The case study repeats it.
- 4.2, Pitfall 5: header `Deprecated: true` from RFC 8594. RFC 8594 defines `Sunset`; RFC 9745 defines `Deprecation` with a date value. needs source.
- 6.2: "Page 2500 alone: 50,020 rows", and "OFFSET 50000". The table has 50,000 rows and the offset is 49,980.
- 6.3: a bad `order` raises `ValidationError` inside the dependency, which gives a 500 and no 422.
- 6.5: `slowapi` adds the rate limit headers when storage is Redis. They need `headers_enabled=True`. needs source.
- 6.5: `@app.on_event("startup")` is deprecated in favour of `lifespan`.
- 6.7: comment "Install openapi-generator-cli" above `pip install openapi-python-client`.

## api_design_and_versioning/openapi_31_and_client_generation.md

### Clips

**old-request-climbs-the-chain-and-the-answer-walks-back** (A)
- Place: 5.2, 6.2.
- Idea: an old request changes shape step by step up to the latest one, one handler runs, and the answer changes shape step by step back.
- Rests on: "The request is migrated forward through the chain to the latest shape, handled once, and the\nresponse migrated back."
- Steps: a client on 2023-10 with a `name` field world; one handler knows `first_name` and `last_name`; request passes each change from the oldest up; handler runs once; answer has two fields; the change joins them into `name`; client gets the old shape; a new version adds one box.
- Numbers: versions 2023-10, 2024-01, 2024-06 (5.2).
- Diagram: replaces 5.2 after the order fault is fixed.

### Stills
None. 5.1 and 5.3 show the flow and the lifecycle.

### Page faults
- 5.2: a `2023-10` request runs the 2024-06 change first and the 2023-10 change last. Forward migration starts at the oldest change.
- 14: "Three of the four versions were nearly dead", after `2024-08` and `2025-06` "carried everything else". Two were nearly dead.
- Pitfall 5: `Wed, 01 Jan 2026`. That day is a Thursday.

## async_database_sqlalchemy/async_database_sqlalchemy.md

### Clips

**commit-blanks-the-loaded-fields** (A)
- Place: 10 Pitfall 2, Q3.
- Idea: commit marks every loaded field stale, and the next read needs a query that no line can await.
- Rests on: "In async code, this implicit reload has no `await` and raises `MissingGreenlet`."
- Steps: an object with id and email filled; `commit()`; both fields turn blank; the code reads `user.email`; the ORM must ask the database; there is no `await` there; `MissingGreenlet`; again with `expire_on_commit=False`: the values stay and the read works.
- Numbers: none.
- Diagram: none, new.

**prepared-name-lands-on-another-server-connection** (A)
- Place: 10 Pitfall 6, Q17.
- Idea: a prepared statement lives on one server connection, and transaction pooling hands the next transaction a different one.
- Rests on: "In transaction mode PgBouncer hands you a different server connection per transaction, so the\nstatement your driver believes is prepared may not exist there"
- Steps: two app clients, PgBouncer, two server connections; A prepares `stmt_1` on server 1; A commits; A's next transaction lands on server 2; "does not exist"; B prepares `stmt_1` on server 1; "already exists"; fix: PgBouncer 1.21+ keeps the names per server.
- Numbers: `__asyncpg_stmt_1__`, 1.21, 1.24.
- Diagram: none, new.
- Same idea: **setting-stays-on-the-connection**, **many-clients-one-server-connection** (database).

Uses **n-plus-one-round-trips** (5.2, Pitfall 4, 14), **pool-serves-in-waves** (6.1, backend).
B: **two-tasks-share-one-session** (Pitfall 5: `gather` on one session raises). The reply-before-commit clip belongs to `yield_dependencies_and_scopes`.

### Stills
None. 5.1, 5.2, 5.3 and the tables cover the page.

### Page faults
- Q2: selectinload returns "100 + 100 = 200 rows". It returns 100 users and 5,000 posts.
- 14: `DELETE /tenants/{tenant_id}/users/{user_id}` never uses `tenant_id`, so one tenant can delete another's user.
- Q15: tenacity retries on the same session with no rollback. The note says roll back first, and the dependency rolls back only after the retries.
- BP 11: CI checks that the autogenerated migration "is not empty". A non-empty one is the sign of a missing migration.
- 5.1: the handler calls `commit()`. In 6.3 and 14 the dependency commits after the handler returns.
- 6.3, 14: a commit in dependency exit code can run after the response is sent (FastAPI 0.140). doubt, check against `yield_dependencies_and_scopes`.
- 5.1: the session takes a connection before any query. 3 item 4 says it borrows only for a transaction or query.
- Q11: Celery tasks "run in a thread pool" by default. The default pool is prefork.
- BP 9: `pool_recycle` below `idle_in_transaction_session_timeout`. Pooled idle connections are in no transaction.
- Pitfall 4: an explicit `execute` cannot raise `MissingGreenlet`, as the comment says.
- BP 4: `session.query` is "removed in future versions". needs source.

## authentication_and_security/authentication_and_security.md

### Clips

**public-key-signs-the-forged-token** (A)
- Place: 10 Pitfall 1 second form, Q7.
- Idea: a server that accepts both algorithm families checks a forged HMAC token with its own public key, and it passes.
- Rests on: "An attacker signs a token with HMAC-SHA256 using the\n# PEM bytes as the HMAC secret, sets \"alg\": \"HS256\", and it verifies."
- Steps: server signs with the private key, checks with the public key; public key is published; attacker copies it; writes a token with role admin and `alg: HS256`; signs with the public key bytes; server reads HS256 from the header; runs HMAC with the same bytes; match, admin in; fix: allow RS256 only, refused.
- Numbers: PyJWT 2.14 (library backstop).
- Diagram: none, new.
- Same idea: **token-says-do-not-check** (backend B, `alg: none`).

Uses **refresh-token-used-twice** (5, Q5, Q22; hld B there, worth an A for this page), **three-tabs-one-refresh-token** (Q22, spring), **stolen-code-is-useless** (4.2, Q14), **fake-site-gets-no-signature** (4.6, Q20), **stolen-token-fails-without-the-key** (4.7, 6.12, spring), **foreign-page-uses-your-cookie** (Q13, backend), **blocked-user-still-gets-in** (Q10, hld), **event-loop-freeze** (6.4, bcrypt in an `async def` login).
B: **two-refreshes-both-win** (6.8: `GET` then `DELETE` lets two requests use one token). **logout-leaves-the-access-token-alive** (spring) at 6.9.

### Stills
None.

### Page faults
- 5, Q5: a reused token revokes the whole family. 6.8 only returns 401 and stores no family, so a thief who rotates first keeps the chain.
- 5: "not found" leads to "Revoke entire token family". A deleted or unknown hash names no family.
- 6.8: `redis.get` then `redis.delete` is not atomic, so two requests both pass.
- 6.9: logout blocks by `jti`. `create_access_token` in 6.5 and 6.6 sets no `jti`, so nothing is stored.
- Q10: logout also deletes the refresh token. The 6.9 code does not.
- 6.7: the route needs `admin:read`, and the token from 6.6 has no `scopes`.
- 6.1, 6.3: decode raises `JWTError`. That is python-jose. PyJWT raises `PyJWTError`.
- 6.5: "672 chances for rotation to notice a theft" and one refresh token mints 672 access tokens. With one-time use it mints one.
- 6.5: the 7 day TTL is "The bound on how long a session can be renewed silently". Each rotation sets a new 7 days, so there is no bound.
- 14: the fix compares `user.tenant_id` with the token's own `tenant`. It never compares the tenant of the thing asked for.
- 14: "Three independent trust paths" to the resource service. The diagram shows two.
- 9: use the password flow for a "first-party SPA or mobile app", then "public clients must use PKCE". 4.1 quotes "MUST NOT be used".
- 7: GitHub tokens have a "checksum prefix". The checksum is at the end. needs source.

## background_jobs_and_task_queues/background_jobs_and_task_queues.md

### Clips

**response-leaves-then-the-tasks-die** (A)
- Place: 4.1, 5.1, 10 Pitfall 1, 14.
- Idea: the client already has its OK when the process dies, and the work that sat in that process's memory goes with it.
- Rests on: "If the Uvicorn worker\nprocess is killed (SIGKILL from OOM killer, deploy restart), tasks in the list are lost."
- Steps: a request arrives; two tasks go on a list inside the process; the OK leaves; a deploy kills the process; the list is gone, the client still has its OK; again with a queue: the job goes to Redis first; the process dies; a worker process takes the job and runs it.
- Numbers: none.
- Diagram: replaces 5.1.

Uses **two-keys-until-the-mail-is-through** (6.3, 14 `SET NX` before the send, hld), **lease-ends-before-the-job** (6.1 claim key, hld), **first-worker-takes-the-whole-queue** (Q9 prefetch, backend), **outbox-one-transaction** (4.6, Q11, Q12), **run-again-from-the-top** (4.7, Q13, backend durable execution), **crash-before-offset-saved** (6.6 ack late, hld), **retry-storm-with-jitter** (6.2), **event-loop-freeze** (Pitfall 4, Q16).
B: none.

### Stills
None. 5.1 to 5.4, 6.6 and 9 cover the page.

### Page faults
- 14: `send_order_confirmation` sets the key before the send. If the send fails, the retry prints "skipped duplicate" and the mail is never sent. The rule asks for at-least-once.
- 6.2: `client.post` has no `raise_for_status()`, so `HTTPStatusError` never comes and a 429 counts as sent.
- 8.5: a worker does "1 / 0.2 s = 5.0 jobs/s". Async background tasks of different requests run at the same time. 14 gets 8.3 jobs in flight, so no backlog and no OOM.
- 8.5: "A 30-minute Redis-side stall parks ... 75,000 jobs durably in the broker". A stalled broker takes no jobs.
- 6.4: failed tasks go to a DLQ "automatically" with the two ack settings. Celery has no such step. `check_dlq` reads tasks that workers reserved.
- 6.3: the key is set before the enqueue and never removed. A failed enqueue blocks retries for 24 hours.
- 6.6: the `task_acks_late` box shows the message requeued after SIGKILL. Q3 says it also needs `task_reject_on_worker_lost`.
- 14: "4 processes" in the diagram and Q3, "deploy with 2" in Capacity.
- 14: the job is a "JSON blob". 6.1 says ARQ uses pickle.
- 14: `max_tries` gives "5 attempts before dead-letter". Pitfall 5 says ARQ has no DLQ. A plain exception is also not retried by ARQ. needs source.
- 14 Q2: a 503 makes the client retry, and the retry saves a second order.
- 4.8: Dramatiq async-native "No". 11: "Yes".
- BP 9: "separate Redis databases" against eviction. All databases of one instance share `maxmemory`.
- Pitfall 4: comment says "thread pool", code and the next comment use a process pool.
- Q14: ARQ finishes its jobs on SIGTERM. By default it cancels and requeues them. needs source.

## caching_and_performance/caching_and_performance.md

### Clips

**cached-coroutine-works-only-once** (A)
- Place: 10 Pitfall 1, Q2.
- Idea: `lru_cache` keeps the coroutine object, so the second caller gets one that is already used up.
- Rests on: "The first call caches the coroutine; the second call returns\nthe same exhausted coroutine object"
- Steps: call 1 misses; the function returns a coroutine object, the cache keeps it; `await` runs it and gives the value; call 2 hits; the cache gives back the same object; it has nothing left to run; `RuntimeError`; fix: cache the value.
- Numbers: none.
- Diagram: none, new.

**one-worker-forgets-three-keep-the-old-price** (A)
- Place: 14, Q3, Q17, discussion 1.
- Idea: a write clears the copy in the worker that took it, and the other workers answer with the old value until their copy expires.
- Rests on: "Remove from L2 (other workers' L1 expires naturally in ≤10s)"
- Steps: four workers each hold price 10, Redis too; a write to 12 lands on worker 1; it drops its copy and the Redis key; workers 2 to 4 still answer 10; after 10 s their copies expire; they read 12; fix: a Redis message tells all four to drop.
- Numbers: 4 workers, L1 TTL 10 s, L2 TTL 300 s.
- Diagram: adds to 14 architecture.

Uses **cache-stampede-one-refill** (5, 6.3, Q1, hld), **stale-set-lease** (Q12, 14 invalidate, hld), **early-refresh-by-chance** (Q9, hld B), **lock-held-across-the-fetch** (6.11, python), **same-version-no-body** (6.7, Q5, backend B).
B: **one-lock-queues-every-miss** (Pitfall 3, Q13). **hundred-reads-in-one-trip** (6.5, Q15). **browser-fetches-while-server-works** (6.10, 103 Early Hints).

### Stills
- 14 "Decoding the two hit rates": funnel 50,000 to 11,000 (L1 78%) to 660 (Redis 94% of the rest), with the latency of each tier.

### Page faults
- 14 Results: P99 3 ms. The page's own split sends 1.32% of requests to the 18 ms database, so P99 is at least 18 ms.
- 14 discussion 1: after an update "Redis holds the old price for up to 300 seconds". `invalidate_product()` deletes that key.
- Q17: staleness "bounded to single-digit seconds". L1 is 10 s, CDN 30 s, browser `max-age=60`.
- 6.9: `UserProfile` requires `id`, `name`, and `email`, so "if client only sent name" returns 422.
- 6.1, Q10: 20 and 100 are totals over all workers. `max_connections` is per pool, and each worker has its own.
- 6.3: `delete(lock_key)` with no owner check. A holder that ran past 5 s deletes the next holder's lock.
- Q12: delete the key "In the same DB transaction". Before the commit a reader can put the old value back.
- Pitfall 1 fix uses one global lock, which Pitfall 3 calls broken.
- 6.4 heading "Thread/Async Safe". 4 and Q16 say `TTLCache` is neither.
- Pitfall 2: "JSON parsing fail", then `json.loads(val)  # works`.
- 2: "until it isn't ... nine times more work" for 0.90 to 0.99. That is 9 points at the same saving per point.
- 6.7, 14: the 304 has no `ETag` or `Cache-Control`. RFC 9110 requires them. needs source.

## case_studies/case_studies.md

No clips, no stills: index page.

## case_studies/design_async_task_queue.md

### Clips

No A of its own.
Uses **outbox-one-transaction** (4.2, hld), **skip-locked-workers** (4.2 relay replicas, database), **two-keys-until-the-mail-is-through** (4.3 and 9 war story 4, claim before the work then crash, hld), **retry-storm-with-jitter** (5.3, 9, hld), **bad-message-steps-aside** (9 poison message, backend), **long-jobs-fill-the-pool** (5.6 two queues, hld B), **response-leaves-then-the-tasks-die** (4.1, background jobs page).
B: **check-then-set-sends-two-mails** (4.3 broken `GET` then `SET`; close to hld **same-key-at-same-time**).

### Stills
None.

### Page faults
- 10: 6 workers on `arq:high`. Invoices are 1,113/3 per second at 1.2 s, which is 445 in flight, so 9 workers. 6 give 300 slots.
- 4.4: the claim is released in `except Exception`. A job over `job_timeout` gets `CancelledError`, the claim stays, and the retry says "duplicate".
- 4.3: the claim "survives the crash", so no double decrement. It also skips the retry when SAP never got the call. 9 war story 4 shows this as silent loss.
- 2: the 4% failure rate of the SAP call is applied to all 1,050 tasks/s. SAP is one third, so about 1.02, not 1.06.
- 9: 40,000 retries in 6 hours is under 2 per second, yet it takes 80% of 1,200 slots. At the 30 s timeout that is about 5%.
- 9: `max_jobs=5` for three days grows the queue by 270,000. 24 x 5 / 0.8 = 150/s against an average of 174/s and a peak of 1,050/s gives millions at peak. doubt on the daily shape.
- 4.4: `/dlq/requeue` enqueues on the default queue, also for `generate_invoice`. No worker settings for `arq:high` are shown.
- 8: ARQ cron "would run it N times per tick". ARQ cron jobs are unique by default. needs source.
- 4.4, 8: ARQ drains jobs on SIGTERM up to `job_timeout`. By default it cancels them. needs source.

## case_studies/design_async_web_scraper.md

### Clips

**gather-keeps-every-page-until-the-last** (A)
- Place: 4.1, 9 first story.
- Idea: `gather` hands back nothing until the last request ends, so every page stays in memory.
- Rests on: "none of them can be garbage-collected until `gather` itself returns"
- Steps: 100,000 requests start at once; each answer stays in memory; the pile grows; one slow request holds the end; memory runs out at 43%; nothing was written; again with 50 workers on a queue: at most 50 pages in memory, each written as it lands.
- Numbers: 200 KB a page, 20 GB, 50 workers, 10 MB, 3.5 hours.
- Diagram: none, new.

**slot-freed-before-the-fetch-starts** (A)
- Place: 4.2, 11 Q2.
- Idea: a permit given back before the request goes out limits nothing.
- Rests on: "If the semaphore is released as soon as the pacing sleep finishes"
- Steps: 5 slots, a new request every 0.2 s; take a slot, wait, give it back, then fetch for 2 s; the slot is free while the request is open; open requests climb past 5; they settle at 10; hold the slot across the fetch: they stop at 5.
- Numbers: 5, 0.2 s, 2 s, 10.
- Diagram: none, new.

Uses **slow-service-takes-all-threads** (4.2 one shared semaphore, hld), **siblings-run-on-after-the-timeout** (4.7 cancel `join()` and the workers go on, python), **retry-storm-with-jitter** (4.4, hld), **calendar-without-a-last-month** (9 crawler trap, hld B), **two-keys-until-the-mail-is-through** (4.7 URL marked seen before the fetch, hld).
B: **all-five-read-the-same-last-time** (4.2: without the lock they fire together).

### Stills
None.

### Page faults
- 4.8: `WHERE job_id = $1`, but `products` has no `job_id` column in the schema or the insert.
- 4.8: `conn.cursor` of asyncpg needs a transaction. None is opened.
- 4.7: the worker always calls `budget.admit(depth=1)`, so `max_depth` never stops anything. 4.3 says each link carries its depth.
- 4.7: `admit` counts every found link, also ones already seen, so copies use up `max_pages`.
- 4.7: the URL goes into the seen set before the fetch. A crash then loses it, and the restored job skips it. Links found after the last checkpoint are lost too. 4.6 bounds the loss to one interval.
- 2, 10: 200 workers for 28 in flight is "15-20x". It is 7x.
- 9: the frontier grew to 2.3 million URLs, and filled 94% of a 200,000 queue. The queue cannot hold 2.3 million. 4.7 caps it at 100,000.
- 9: a 50x blow-up fetches the same page "hundreds of times".
- 1: `Crawl-delay` must be obeyed. No code calls `crawl_delay()`.
- 11 Q4: a full `queue.put()` gives backpressure. The workers are the only consumers, so if all block on `put` nobody takes. The code avoids it by a size check, not by blocking.
- 10: 2 GB an hour of fetched pages is billed as "egress". Fetched bytes come in. needs source.
- 10: rotate 5 IPs to pass a site's per-IP limit, against the politeness rule of 1 and 6. doubt.
- 4.8: `EventSourceResponse(events())` returned by hand may not format `ServerSentEvent` objects. needs source.

## case_studies/design_file_upload_and_media_api.md

### Clips

**file-can-be-read-only-after-the-scan** (A)
- Place: 4.10, 5 decision 4, 11 (virus scan answer).
- Idea: the file waits where no one can read it and moves to the public side only after a clean scan.
- Rests on: "there is no window in which another user's client could fetch an\nunscanned object"
- Steps: show-first way: the file is public at once; a second user opens it; the scan finds malware; too late. Gate way: the file lands in quarantine; a viewer gets nothing; the scan runs; bad: delete, no one saw it; clean: copy to public, status ready.
- Numbers: scan 1 to 5 s for an image (5).
- Diagram: adds to 3.

Uses **event-loop-freeze** (4.4, built), **storage-says-it-arrived** (3 upload event, hld), **big-file-in-parts** (4.7, 4.8 resume, hld B).
B: **file-part-walks-past-the-size-check** (4.3: a 5,000 byte text field is refused at 1 KB, a 50,000 byte file passes).

### Stills
- 4.3 and 5 decision 2: one form body with text fields and files, and which limit covers what: `max_fields` and `max_files` count, `max_part_size` text only, the body limit every byte.
- 4.7, 4.8: sequence of client, API, S3 for init, part PUTs, a break, `list_parts`, the missing parts, complete. The 3 diagram has one PUT only.

### Page faults
- 4.6, 7, 8, 11: `s3:content-length-range` as a bucket policy condition. It belongs to presigned POST policies, and a presigned PUT cannot use it. needs source.
- 4.6: `declared_size_bytes` is capped at 25 MiB. Videos of up to 5 GB use the same pending upload from 4.7, which only this route makes.
- 4.7, 4.8: no user check on init, complete or resume. Anyone with an `upload_id` gets part URLs.
- 4.7, 4.8: sync boto3 calls inside `async def`, the fault that 4.4 teaches.
- 1: a per-user storage quota is required. No part of the page checks one.
- 4.4: "Starlette runs one coroutine per worker thread's event loop". The next sentence says it blocks every other request on that worker.
- 4.11: a type mismatch returns without removing the local file or the quarantine object.
- 4.11: "ARQ workers run their own event loop per slot". needs source.
- 4.7: a part damaged on the way "fails at completion". The ETag describes what S3 got, so this needs a sent checksum. doubt.
- 6: Slack `files.upload` stopped March 11, 2025. needs source.

## case_studies/design_llm_gateway_fastapi.md

### Clips

**closed-tab-jumps-over-the-ledger-line** (A)
- Place: 9 first story, 4.6.
- Idea: a line after the token loop never runs when the reader leaves, so the provider bills and the ledger stays empty.
- Rests on: "Reconciliation was written after the `async for` loop rather than in a `finally`."
- Steps: tokens flow provider to gateway to reader; a count climbs; the reader closes the tab; the generator ends at its `yield`; the ledger line below is jumped over; the bill shows cost, the ledger 0; put the line in `finally`: the row is written.
- Numbers: median answer 340 tokens, median read under 90, 19% of spend unrecorded.
- Diagram: adds to the 3 sequence.

Uses **hold-money-until-the-bill** (4.2 reserve then settle, hld), **calls-pass-the-budget-check-together** (4.2 broken budget, llm B; this page has full numbers), **one-edit-to-tools-breaks-the-whole-cached-prefix** (9 request id in the prompt, llm), **reader-leaves-worker-keeps-writing** (4.6 cancel goes up to the provider, backend).
B: **bad-request-is-tried-on-every-provider** (9: one 400 is sent three times).

### Stills
None.

### Page faults
- 9 budget story: 40x in nine minutes. After one 9 s call returns, the counter is over the limit and refuses. 4.2 says the overshoot is one request duration of traffic.
- 4.5: `cache_key` has no tenant, and the semantic search has no tenant filter. One tenant can get another's answer.
- 4.5: the semantic path matches the last message only, without model or parameters.
- 10: 5 pods x 64 connections = 320, for 780 open streams.
- 4.3: 5,200 RPM would use up the count quota before the generation quota. At Scale the count limit is 8,000 RPM.
- 8 `temp_increase` writes `budget_bonus`, and the 4.2 script never reads it.
- 4.2: `spend:` never expires, so `budget_period_days` does nothing.
- 4.6 uses `lease.estimated_in`. The `Lease` class has no such field.
- 4.6: if the generator never starts, its `finally` never runs and the reservation stays.
- 4.6: `await lease.settle()` in `finally` is not shielded. A cancelled scope can cancel it too. needs source.
- 4.6: the route returns a generator from a function without `yield` under `EventSourceResponse`. needs source.
- 4.4: "Never fail over on a 4xx that is not 429". `FAILOVER_STATUS` holds 408.
- 4.6 calls `pick_target`, not `dispatch`, and never `lookup`. The served path has no failover and no cache.
- 2: 450 streamed tokens are 2.5 KB with SSE framing. One JSON event per token is far more. doubt.

## case_studies/design_ml_inference_api_fastapi.md

### Clips

**old-drain-timer-empties-the-live-slot** (A)
- Place: 4.7, 8 "model swap gone wrong".
- Idea: a second swap inside the drain window puts the model back in the slot that the first timer will clear.
- Rests on: "swap back immediately with the previous `model_path`"
- Steps: slot 0 live; load B into slot 1; point at 1; a 30 s timer to clear slot 0; B is bad; load A into slot 0, point at 0; the first timer fires; slot 0 is emptied while live; ready check gives 503.
- Numbers: 30 s drain.
- Diagram: adds to the swap chain in 3.

**four-tickets-never-fill-a-batch-of-eight** (A)
- Place: 4.2 with 4.3.
- Idea: the admission limit counts requests, so it also caps the batch.
- Rests on: "A background task drains a queue every 10 ms or once 8 items accumulate"
- Steps: batch with 8 seats; 4 tickets at the door; 12 requests arrive; 4 get in; 4 seats fill; the timer runs the full 10 ms; a half-empty batch goes; the rest wait at the door.
- Numbers: 4 slots, batch 8, 10 ms + 20 ms, so about 133 req/s.
- Diagram: none, new.

**idle-timer-restarts-at-each-token** (A)
- Place: 4.5, 9 first story.
- Idea: a total timeout cannot see a stall, a timer that restarts on each token can.
- Rests on: "Resets on every token, so a slow-but-steady completion never\n            # trips this"
- Steps: tokens arrive; one long total clock runs; a gap timer snaps back at each token; the model stops at token 40; the total clock has far to go; the gap timer runs out after 20 s; stream is closed.
- Numbers: 20 s gap, 120 s total, 40 of 300 tokens.
- Diagram: adds to the `idle-gap` node in 3.

Uses **batch-leaves-when-full-or-late** (4.3, ml), **longer-queue-only-later-answers** (4.2 bare semaphore, backend), **reader-leaves-worker-keeps-writing** (4.5, backend), **one-worker-forgets-three-keep-the-old-price** (8 `-w 4` and one admin call, this list).

### Stills
None.

### Page faults
- 4.7, 8: a swap back within 30 s lets the first drain task empty the live slot.
- 4.2, 4.3: 4 admission slots around the batcher, so a batch never holds more than 4. The "~265 req/s" and the queue depth alert of 8 cannot happen.
- 2: the 265 req/s figure is "derived in §11". 11 has no such sum.
- 4.7, 8: `/admin/update-model` changes one of 4 workers. The other 3 keep the old model.
- 8: "returned 202 but the new model failed to load". The load is awaited before the 202.
- 10: cache "under 1 MB even at full occupancy". `max_scan` caps the scan, not the entries. A 1 h TTL at 100 req/s can hold far more.
- 4.5: each line from `aiter_lines()` counts as a token, blank lines and `[DONE]` too, and the whole line is wrapped in `data:` again.
- 4.5: a hand-built `EventSourceResponse` is fed `ServerSentEvent` objects. needs source.
- 3: the diagram puts generation behind the admission gate. `/v2/generate` has none.
- 4.6: items are awaited one by one, so this route never fills a batch. A 503 after the first line cannot set the status.
- 9: flip and cache clear are "atomic together". The clear is awaited after the flip.
- 1: readiness should cover admission capacity. 4.7 checks only the model.

## case_studies/design_multi_tenant_saas_api.md

### Clips
No A of its own.

Uses **setting-stays-on-the-connection** (5 decision 4 and 9 `SET` against `SET LOCAL`, database), **two-companies-one-cache-key** (9 cache key, backend), **one-tenant-fills-the-single-line** (9 noisy neighbour, backend B).
B: **table-owner-walks-past-the-policy** (9: the policy shows, the owner reads all 500 tenants; `FORCE` stops it).

### Stills
- 4 and 9: grid of role (table owner, other role) against `ENABLE` only or `FORCE`: which cells the policy filters. `BYPASSRLS` passes in all.

### Page faults
- 4: `relationship` has no `passive_deletes` or cascade, so deleting a project with tasks sets `project_id` to NULL, which is not allowed.
- 4: "the ORM models below are the full definition". They have no `ondelete="CASCADE"` and no `(tenant_id, email)` unique rule, both required above.
- 4, 9: the foreign keys are one column, and key checks skip row security. A task can point at another tenant's project.
- 4: heading "missing RLS context causes cross-tenant data leak". The text under it says neither path leaks.
- 11 test: omit the tenant context and get zero rows. 4 says this raises an error.
- Intuition: "A missing filter then returns zero rows". With the context set it returns the tenant's own rows.
- 2: the index sum uses 8 bytes for `tenant_id`. It is a UUID of 16 bytes.
- 2, 5, 11: `search_path` blocks pooling because it is session state. `SET LOCAL` works for it too.
- 3: the diagram says `JWTMiddleware`. The code is a dependency, and 7 says no custom middleware.
- 5 decision 3: an index on `(tenant_id, user_id)`. None is created.
- 8: the code inserts `tier` and sets `status`. `tenants` has neither column.
- 11: pro plan 10,000 requests a minute, 167/s, over the 15% budget of 87/s.
- 4: `get_db` commits after `yield`, so a 201 or 204 can go out before the commit. Depends on the dependency scope. doubt.

## case_studies/design_rate_limited_api_fastapi.md

### Clips

**tenant-check-counts-the-same-key-twice** (A)
- Place: 4.8.
- Idea: the tenant check writes a note that the limiter never reads, so both checks count the same API key.
- Rests on: "request_with_tenant_key.state._tenant_override_key = f\"rate::tenant::{tenant_id}\""
- Steps: one request, two checks; the first sets a tenant note; the limiter reads `X-Api-Key` only; key counter goes to 1, then 2; after 50 requests it reads 100; request 51 gets 429; a second key of the tenant has its own counter; no tenant total exists.
- Numbers: 100 a minute, 50 real requests.
- Diagram: none, new.

Uses **lost-update-last-item** (4.6 read then write, database, as the rate limiter service page does), **minute-edge-lets-double-through** (5 boundary, hld), **tokens-fill-the-bucket** (4.9, hld), **retry-storm-with-jitter** (9 all retry at the window start, hld).
B: **big-first-request-leaves-a-key-forever** (4.4: cost 20 on a new key, `== 1` is false, no expiry). **limiter-fails-open-onto-the-database** (9: Redis fails over, checks pass, 40x reaches the database).

### Stills
None.

### Page faults
- 4.8: the tenant limiter never reads `_tenant_override_key`. It caps no tenant and halves the key limit.
- 4.10: the test reads `json()["rate_limit"]["minute_used"]`. The route returns only `items`.
- 1 and 4.4 say sliding window. The code and 5 use a fixed window.
- 4.4: a refused request still adds its cost. At 90 of 100, one call of cost 20 blocks later calls of cost 1.
- 4.2: a plain `ConnectionPool` raises when all 50 connections are busy, so the limiter fails open under load. needs source.
- 4.6 demo: 200 calls started together all read 0, so 200 pass, not "105-140". doubt.
- 4.5 builds `LuaScriptCache`. 4.7 still calls `eval`.
- 4.3: `RateLimit-Policy` always says 100 a minute, also for the day limit or a custom limit.
- 5 decision 2: `RateLimiter(limit=10, window=60)` does not exist, and a route limiter adds to the router one and does not replace it.
- 6 cites `X-RateLimit-*` headers in 8. 8 has none.
- 9: the missing expiry story cites 4.9 for cost limits (it is 4.4 and 4.7) and counts one key per key and route. Keys have no route, and each window makes a new key.
- 10: "from 4 to 2" for the case with only the key's minute and day windows. That case is 2 to 1.
- 4.9: "never refunds into a negative balance" is garbled. A refund adds tokens.

## case_studies/design_realtime_chat_fastapi.md

### Clips

**evicted-socket-stays-open-and-deaf** (A)
- Place: 4.2 `_redis_subscriber`, with 4.4.
- Idea: a full queue removes the socket from the room but does not close it, so the client looks connected and gets nothing.
- Rests on: "room.pop(ws_id, None)"
- Steps: three clients in a room; one stops reading; its queue fills to 64; it is taken off the room list; it reads again and gets the 64; new messages pass it by; its pings still pass; fix: close the socket, the client connects again and catches up.
- Numbers: queue of 64, ping each 20 s.
- Diagram: adds to the backpressure chart in 4.4.

Uses **slow-phone-blocks-all** (4.5, 9.2, hld B), **one-comment-one-publish** (4.2 Redis between pods, hld B, as the backend page does), **missed-messages-after-reconnect** (4.7, hld), **retry-storm-with-jitter** (9.1, hld), **dead-server-still-in-the-list** (4.8, 9.5 key with a time limit, hld).
B: **message-stops-at-its-own-pod** (4.1: two pods, only the sender's pod delivers). **socket-hears-the-room-before-it-proves-itself** (5.4 one `connect()` against accept then register).

### Stills
None.

### Page faults
- 4.2: a full queue drops the client from the room with no close. 4.4 says "flag connection for eviction".
- 5.5: "drop-oldest-on-full". The code drops the new message and the client.
- 2: 20 members on about 10 pods is 2 local clients for each pod delivery, so about 100,000 sends a second, not 50,000.
- 4.2: one `pubsub()` for each room on each pod, so one Redis connection each. Thousands of rooms pass the client limit. needs source.
- 4.2: the subscribe runs in a new task. A message sent right after `auth_ok` can be lost.
- 8.4: the subscriber must retry. The code does not, and the dead task stays in the dict, so the room is never subscribed again.
- 3 and 5.3: the sender's own fan-out is "skipped". No code skips it.
- 4.7: live messages carry no `id`, so a client cannot know `last_message_id`. The endpoint never calls `_replay_since`.
- 8.1: `all_connections()` does not exist on `ConnectionManager`.
- 8.1: Uvicorn closes open WebSockets before the lifespan shutdown code runs. needs source.
- 10.1: 4 vCPU asked for each pod, and 4 pods on a node of 8 vCPU.
- 9.1: 180,000 connections on 14 pods, above the 10,000 a pod of 2.
- 9.1 has all pods closed in 2 s. 11 says the same storm came with pods closed one batch at a time.
- 5.1 table: SSE sends "HTTP headers per chunk".

## configuration_and_settings_management/configuration_and_settings_management.md

### Clips
No A of its own: the source order and the cached object show in the page diagrams.
B: **wrong-env-name-falls-to-the-default** (10 pitfall 4: the platform sets `DATABASE_URL`, the app looks for `APP_DATABASE_URL`, takes localhost and starts with no error). **engine-built-before-the-env-arrives** (14 broken, Q13; see the fault below before use).

### Stills
None.

### Page faults
- 14 broken and Q13: a missing `APP_DATABASE_URL` builds a pool with a wrong URL. The field has no default, so `Settings()` raises at import.
- 6.1 and Q9: a missing field fails before any traffic. 6.1 has no lifespan, so `get_settings()` first runs on the first request.
- 4.2: `APP_DB__HOST` maps to `settings.db.host`. That code sets no `env_prefix`, so the name is `DB__HOST`.
- 4.3 commits `.env` and `.env.test`. 13 says "Add `.env*` to `.gitignore`".
- 5 layered diagram: production replaces the base `.env`. The code still loads `.env` when `ENV=production`.
- 13 and 14: `model_dump()` is logged "without leaking secrets". `database_url` is a plain `str` that can hold a password.
- Q4 and 5: env variables are the highest source. Arguments given to `Settings(...)` rank above them.

## dependency_injection_in_fastapi/dependency_injection_in_fastapi.md

### Clips
No A of its own: the setup and teardown order and the cached session have their diagrams.
Uses **slow-call-holds-the-connection** (6.5, the session is held for the whole request), **global-variable-answers-with-the-other-user** (14 broken `_current_user`, devops).
B: **one-session-serves-every-request** (10 pitfall 1: two requests share one session and each breaks the other's transaction). **override-stays-on-for-the-next-test** (10 pitfall 3).

### Stills
None.

### Page faults
- 4.8: `"items:read" not in security_scopes.scopes` reads the scopes the route asks for, not the token's. The check can never fail on this route.
- 14: `_superuser: Superuser = Depends(...)` gives `Depends` in `Annotated` and as default. FastAPI rejects this at import.
- 6.10: `User.model_validate(user)` takes an ORM object, and `User` has no `from_attributes=True`.
- 7.2: `int((now - last_refill) * 2)` drops part of a token on each accepted call. A call each 0.4 s gets 1.25 a second after the burst, not 2.
- 10 pitfall 4 is marked broken, then says "This is NOT a bug".
- 10 pitfall 5: a bare `list[str]` in `__init__` is read from the body, not the query. needs source.
- 6.2: the cache key is `(callable, use_cache)`. FastAPI keys on the callable and its scopes. needs source.
- 14 tests: a session-scoped async fixture with no `loop_scope`. needs source.

## dependency_injection_in_fastapi/yield_dependencies_and_scopes.md

### Clips

**client-has-200-before-the-commit-fails** (A)
- Place: 12, third question, with 6.2.
- Idea: a commit in the teardown runs after the reply has left, so a failed commit cannot change the answer.
- Rests on: "there is nothing left to change: Starlette raises `RuntimeError: Caught handled exception, but response already started.` and the client keeps the 200 it already received."
- Steps: handler adds a user; no commit yet; 200 goes to the client; client shows saved; teardown commits; the database says no; the row is gone, the client still has 200; fix: commit in the handler, or `scope="function"`.
- Numbers: 200 (12).
- Diagram: adds to the one dependency flow in 5.
- Note: this answers the doubt in the `async_database_sqlalchemy` entry: with the default scope the commit is after the reply.

**one-word-moves-the-close-before-the-task** (A)
- Place: 10, pitfall 1.
- Idea: a task that holds the request's session works only while the close comes after it, and `scope="function"` moves the close in front.
- Rests on: "The task now pins a pooled connection for its entire duration"
- Steps: handler loads a record; reply leaves; task uses the session, still open; then the close; it works by chance; add `scope="function"`; close jumps before the reply; task finds it closed and fails; fix: pass the id, the task opens its own session.
- Numbers: none, record id 1.
- Diagram: replaces the two dashed teardown arrows in pitfall 1.

B: **new-pool-for-every-request** (6.3, 100 pools a second against one pool). **swallowed-error-leaves-no-reply** (10 pitfall 4).

### Stills
None.

### Page faults
- 3 rule 5, 4 "Linear chain" and 12: if A needs B needs C, teardown is "C, B, A". C is set up first, so LIFO gives A, B, C. 4 says a shared or diamond base is torn down last.
- 7: "async_sessionmaker's context manager commits on clean exit". `async with Session()` only closes.
- 9: the background task "runs after teardown". 7 and 10 say task first, teardown after.
- 6.5: creates and disposes an engine on every request, the mistake of 6.3.
- 6.8: the comment calls a client per request broken, and the code makes one per request.
- 6.2: `UserOut.model_validate(user)` runs before any flush, so the new user has no id.
- 14: "max 20 concurrent DB connections" and "20 connections shared across all workers". 3 workers have 3 pools each: 60.
- 14: `get_conn` takes a connection and opens a transaction even on a cache hit, and holds it over the HTTP call.
- 10 pitfall 3: runs out of 1024 descriptors. 6.3 has about 50 pools in the making, 5 sockets each, so about 250. doubt.
- 13: an awaited 50 ms commit is said to occupy the event loop. An await frees the loop.

## error_handling_and_validation/error_handling_and_validation.md

### Clips

**error-raised-in-middleware-misses-the-handlers** (A)
- Place: 12, sixth question, with 6.3 and 14.
- Idea: exception handlers sit inside the middleware, so an error raised in middleware never passes them and ends as a 500.
- Rests on: "Exception handlers are registered inside the router (inner ASGI app). Middleware wraps the router."
- Steps: three rings: outer 500 catcher, middleware, handlers by the route; the route raises not found; a handler makes a 404; the 404 passes out through middleware; now auth middleware raises; the error moves out, away from the handlers; the outer ring answers 500.
- Numbers: 404, 500.
- Diagram: adds to the three rings in 2.
- Doubt: it goes against the 14 diagram, which sends middleware errors to the handlers. Check with Starlette before the build. The `middleware_and_lifecycle` page may own this.

B: **missing-field-sends-the-password-back** (6.4 and 12: `input` holds the whole signup body, and the log keeps it). **base-handler-answers-and-drops-retry-after** (6.2, scenario B).

### Stills
- 6.3: the Starlette stack from outside in: `ServerErrorMiddleware`, user middleware, `ExceptionMiddleware`, router. Show where an `Exception` handler runs and where the others run.

### Page faults
- 6.3: handlers are checked before the middleware sees the error. A handler for `Exception` runs in `ServerErrorMiddleware`, outside user middleware. needs source.
- 14 diagram: `AuthMiddleware` errors reach the handler list. 12 says handlers are inside the middleware.
- 14: "eight registered exception types". The code registers four handlers.
- 14 asks for the RFC 9457 content type. The code sends `application/json`.
- 11: `pydantic.ValidationError` is "raised for response models". FastAPI raises `ResponseValidationError`.
- 4.3: the handler joins all of `loc`, with `body`. The text above it says `loc[0]` belongs in its own field.

## fastapi_fundamentals_asgi/fastapi_fundamentals_asgi.md

### Clips

**copy-keeps-the-number-and-shares-the-list** (A)
- Place: 6.3.1, with 12, fifth question.
- Idea: each request gets a shallow copy of the lifespan dict, so a new number stays in the copy and a change to the list is seen by all.
- Rests on: "Rebinding a key changes only that request's copy; mutating a shared object (a list, a pool, a client) is visible to every later request and to every concurrent one."
- Steps: one dict: counter 0, an arrow to an empty list; request 1 gets a copy, same arrow; add 1: its copy says 1, the dict says 0; append: the one list has 1 item; request 2 gets a new copy: counter 0 again; add 1: it says 1; append: the list has 2.
- Numbers: counter 1, 1 and list 1, 2 (measured, 6.3.1).
- Diagram: replaces the code block picture in 6.3.1.

Uses **event-loop-freeze** (10 pitfall 1, built), **slow-service-takes-all-threads** (6.9, the 40 threads).
B: none.

### Stills
None.

### Page faults
- 5 middleware caption: the middleware added last is "innermost". 12, on middleware: last added is outermost.
- 6.1: `while not event.get("more_body", False): break` drains nothing. It never calls `receive` again.
- 10 pitfall 1: 1,000 waits of 50 ms give 20,000 a second. The pool on the page holds 20 connections: 20 / 0.05 = 400.
- 6.9: `(2 x cores) + 1` workers so a core is not idle in a database wait. 6.8 says 1 worker for async apps.
- 14 test: `ASGITransport` sends no lifespan events, so `test_lifespan` never runs and `request.state.db` is missing.
- 6.5 points to "Pitfall 3" for the leak, which is pitfall 2. 5 points to "Pitfall 1" for `SIGKILL`, which is the blocking call.

## http_clients_and_external_apis/http_clients_and_external_apis.md

### Clips
No A of its own.
Uses **breaker-opens-and-tests** (6.4, hld), **retry-storm-with-jitter** (4.3, hld), **slow-service-takes-all-threads** (7.3, a slow provider holds the pool, hld), **idempotency-key-retry** (10 pitfall 2, a POST sent again, hld), **sender-ports-run-out** (9, `TIME_WAIT`, backend, B).
B: **captured-webhook-is-sent-again** (10 pitfall 3). **each-retry-adds-a-full-timeout** (4.2).

### Stills
- 4.2 and 14: a time line of one news call, 3 tries of 5.5 s with waits of 1 and 2 s, against the budget of 3 s.

### Page faults
- 9 and 6.1: closed sockets in `TIME_WAIT` use up the file descriptors. A closed socket holds no descriptor. needs source.
- 9: "consuming 100 file descriptors concurrently". The same section: 100 a second x 0.050 s = 5 in flight.
- 10 pitfall 1: with no timeout the call "hangs forever". 12 says each timeout defaults to 5 s.
- 6.3: `raise_for_status()` "raise on 4xx (not retried)" is inside the `try` that catches `HTTPStatusError`, so a 404 is retried. 14 `_fetch` does the same and counts it as a breaker failure.
- 14 and 7.2: `httpx.Timeout(connect=..., read=...)` with no default and not all four raises `ValueError`. needs source.
- 4.2: `pool + connect + read` as the worst call. `read` is for each read, not for the whole reply, and `write` is left out. needs source.
- 6.4: in half-open `call_allowed` returns True for every caller. The comment and the sum say one probe.
- 6.4: `ReadTimeout` is not caught, so the 5 s failure that the walk counts is never recorded.
- 6.5: `auth_flow` calls `_async_refresh_flow`, which does not exist.
- 6.6: no timestamp check, against 10 pitfall 3, and `create_task` with no reference, against 12.
- 10 pitfall 2 fix: sends a POST again after `ReadTimeout`, which can do the work twice.
- 7.3: plain HTTP with mTLS in the sidecar, then a TLS handshake is priced for the app.

## message_queues_and_event_driven/message_queues_and_event_driven.md

### Clips
No A of its own.
Uses **outbox-one-transaction** (4.4, 6.6, Pitfall 1, hld), **skip-locked-workers** (14 poller on 3 replicas, DQ1, database), **crash-before-offset-saved** (4.2, Pitfall 4, DQ3, hld), **more-consumers-than-partitions** (4.5, 3, 6, 9 and 12 consumers, hld), **backlog-drains-only-on-the-surplus** (Pitfall 5, 1.08 M, never or 12 min, devops), **many-workers-on-one-line** (4.7 share groups, backend B), **bad-message-steps-aside** (4.6, backend), **first-worker-takes-the-whole-queue** (Pitfall 3, backend).
B: **next-commit-swallows-the-failed-message** (6.2: message 5 fails, 6 succeeds, commit passes 5. Only after the page fault below is fixed).

### Stills
None.

### Page faults
- 6.2: "Do NOT commit — message will be redelivered after rebalance / restart". The loop goes on, and the next `commit()` commits past the failed message, so it is lost.
- 14 poller: `key=row.event_type.encode()`. Every row is `order.created`, so all events go to 1 of 12 partitions. DQ4 then gives each of 10 consumers 14 msg/s.
- 14 sizing: ceiling 100 / 0.5 = 200 events/s. The page runs 3 replicas, each with a poller and `SKIP LOCKED`. The sum also leaves out the send time.
- 6.4: `x-dead-letter-exchange: events.dlx` is never declared or bound, so rejected messages are dropped. needs source.
- 6.3: `run_consumer` catches only `CancelledError`. The first handler error ends the consumer task while the app keeps serving.
- 6.5, Pitfall 4, DQ3: the key is set before the charge. A crash or error between them makes the redelivery skip, so no charge.
- 6.6: `str(db_order.id)` is read before `add` and flush, so it is `None` unless the caller passes an id. `BaseModel.__dict__` is not at issue.
- 6.1: `enable_idempotence` works "independently of the `acks` durability setting". It needs `acks="all"`. needs source.
- Pitfall 5: "a consumer processing 400 msg/s accumulates 36 k messages of lag per minute". One consumer short by 100 msg/s gains 6 k. 36 k is all 6 together.
- Q8: threshold = produce rate 500 x 20 s. The page's own formula drains at the spare rate, not the produce rate.
- 11: SQS standard "~3 k msg/s per queue". That looks like the FIFO batch limit. needs source.

## middleware_and_lifecycle/middleware_and_lifecycle.md

### Clips

**middleware-reads-the-body-and-the-handler-waits** (A)
- Place: 10 Pitfall 4, Q14, 14 DQ3.
- Idea: the body can be read once, so a layer that reads it and passes the same channel on leaves the handler waiting for bytes that are gone.
- Rests on: "If it drains `receive()` and\npasses the original callable on, the handler gets no body messages, and on uvicorn its next\n`receive()` waits until the client disconnects."
- Steps: the body waits in the channel as chunks; the middleware takes each one; it logs the size; it passes the same channel on; the handler asks for the body; nothing comes, it waits; the client gives up; again: the middleware hands on a new channel that holds the stored body; the handler reads it.
- Numbers: none.
- Diagram: none, new.

**value-set-in-the-handler-never-comes-back** (A)
- Place: 10 Pitfall 2, Q2, 4.1.
- Idea: `BaseHTTPMiddleware` runs the app in another task with a copy of the context, so a value set there is not in the copy that the middleware reads.
- Rests on: "because the app runs in a separate task with a copied context, a `ContextVar` set in the\nendpoint or a dependency is not visible in `dispatch()`"
- Steps: `user_id` is None; `call_next` starts a new task and copies it; the dependency sets the copy; the answer comes back; the middleware reads its own: None; the log says None; again with pure ASGI: one task, one variable; set; read, the value is there.
- Numbers: none. The user id is an example.
- Diagram: none, new.

Uses **error-raised-in-middleware-misses-the-handlers** (6.7, Q5, this list), **preflight-stops-before-the-cors-rules** (5 CORS, spring), **one-label-too-many** (Q3, hld).
B: **last-added-is-met-first** (6.1, Q1, the 5 diagram mostly does it). **error-answer-misses-the-cors-header** (13, CORS not outermost). **etag-holds-back-the-whole-export** (14, `dispatch` drains the stream).

### Stills
None.

### Page faults
- Pitfall 3: expects Timing to include CORS "but added it last (making it outermost". Outermost does include CORS. The next comment says the developer wanted only business logic.
- 6.2: "four middlewares that case study registers", all `BaseHTTPMiddleware`. 14 registers 5, and only 2 are `BaseHTTPMiddleware`. So 2.00 cores and 1.88 are wrong.
- 14: "Four middlewares wrap the router". The code adds 5. The diagram leaves out GZip.
- 14: title says "rate limiting". No rate limiter in the text or code.
- 7 Stripe: `BaseHTTPMiddleware` "cannot provide the raw bytes to the route handler afterward". Q14 and 10 say it replays them since Starlette 0.28.0.
- 7 Stripe: Stripe sends webhooks; the receiver checks `Stripe-Signature`. needs source.
- 6.7: a handler is used only "for its exact\ntype". Starlette walks the class tree, so a base class handler catches subclasses. needs source.
- Q6 and 14: cleanup "always runs". In 14 Redis is created before `try`, so a Redis failure leaves the DB pool open.

## observability_and_monitoring/observability_and_monitoring.md

### Clips
No A of its own.
Uses **choose-the-trace-at-the-end** (5.4, Q7, 864,000,000 to 9,495,360 traces a day, hld), **one-label-too-many** (6.4, Pitfall 2, Q5, 600 series to 600,000,000, hld), **database-down-restarts-every-pod** (Pitfall 3, Q4, backend), **global-variable-answers-with-the-other-user** (Q3, this list), **renamed-metric-leaves-the-alert-silent** (6.2 `http/dup`, Q19, mlops).
B: none.

### Stills
- Q15 and BP 5: a number line of the default buckets with the SLO 0.2 s between 0.1 and 0.25 (14 uses 300 ms, between 0.25 and 0.5).

### Page faults
- 6.3: without `reset()` request A's id "can leak into request B". Q3 says each task has its own copy.
- Q10: `create_task` and `BackgroundTasks` do not "automatically\ninherit the parent's OTel context". Both keep the context. needs source.
- Pitfall 4: the task "appears as a separate root trace". 4.3 says `BackgroundTasks` spans "stay in the request's trace".
- 3: head sampling at 1 to 5% together with tail sampling for errors. 5.4 says head sampling loses 99% of errors.
- 8.2: pull gives "Yes — scrape fails before OOM". Pitfall 2 says "Prometheus will OOM and crash".
- 14: `tenant_id` is a query parameter and `payment_method` comes from the body, so the metric labels have no bound. The comment says max 200.
- 14: asks for "per-tenant\nlatency breakdown". No latency metric has a tenant label.
- Pitfall 3 fix: comment "503 removes pod", but with no `try` a database error gives 500.
- Q7: "keep\nall traces with p99 > 1 s". One trace has a duration, not a p99.

## production_deployment_and_scaling/production_deployment_and_scaling.md

### Clips

**busy-pods-killed-one-after-another** (A)
- Place: 10 Pitfall 4, Q15, BP probes.
- Idea: a liveness probe that fails on a slow pod kills it, its load goes to the others, and they then fail too.
- Rests on: "a busy pod gets killed, its traffic shifts to the remaining pods, they get busier, and they start failing their own liveness checks too"
- Steps: three pods share the load, each near full; one is slow to answer the probe for 1 s; one failure, it is killed; two pods take its share; the next misses 1 s and dies; the last takes it all and dies; again with 5 s and 3 failures: the slow pod is only taken out of the balancer and comes back.
- Numbers: 1 s and 1 failure; 5 s and 3 failures; readiness 3 s and 2 (page). 3 pods is the page's `replicas`.
- Diagram: none, new.
- Same idea: **database-down-restarts-every-pod** (backend) is another cause.

Uses **rolling-update** (4.2, Q7, built), **keep-serving-until-the-news-arrives** (Pitfall 3, 5.3, Q4, Q5, backend), **grace-budget-runs-out** (Pitfall 3 walk, 5 + 30 s against 30 s, devops), **event-loop-freeze** (14, `predict()`, Q16), **longer-queue-only-later-answers** (6.9, Q20, backend), **new-pods-get-no-calls** (4.4, Q19, one long connection stays on one worker, backend).
B: **two-workers-share-one-socket** (Pitfall 2, Q3; fix the example first).

### Stills
- 6.9, Q20: two gates in a line. OS accept queue (`--backlog` 2048, not seen by the limit), then accept, then `--limit-concurrency` 200, then app or 503.

### Page faults
- 6.8, 14: 0.56 core is called 56% against the 60% HPA target. HPA measures against the request, 250m, so it is 224% and the fleet would grow. needs source.
- 6.8: counts "~2 ms of DB time" as CPU time. A wait uses no CPU.
- Pitfall 1: a crash drops "1 in-flight request" or 4. One async worker holds many requests at once.
- 6.6: `ENV PYTHONUNBUFFERED=1        # ...`. A Dockerfile has no comment at the end of a line, so the build fails. needs source.
- 6.6: the venv is built at `/build/.venv` and copied to `/app/.venv`, so the `uvicorn` script points to a missing Python. needs source.
- 6.4: `/ready` "Fails during startup (before lifespan completes) and during draining". No code fails it in a drain.
- Pitfall 2: `create_async_engine` at import opens no connection, so this code shares no socket. needs source.
- 4.4: only `SO_REUSEPORT` "lets you restart one worker without dropping the listener". The text above does this with the parent's shared socket.
- 6.1: `timeout = 120` is "hard kill after 120s if graceful drain stalls". Gunicorn's `timeout` is for a silent worker. needs source.
- Pitfall 5: `python:3.14-slim` has no `python3.14t`, in the broken and the fixed file. needs source.
- 6.3: `set_event_loop_policy` is deprecated in 3.14. needs source.

## pydantic_v2_deep_dive/pydantic_core_and_performance.md

### Clips
No A. The sequence and flow diagrams in 4.6 and 5 already show each path.
Uses **littles-law-shop** (6.6, L = R x d, 50,000/s x 10 s = 500,000 live, backend).
B: **every-branch-is-tried** (4.6, Pitfall 4, the 4.6 diagram mostly does it).

### Stills
None.

### Page faults
- 7.1, 11: FastAPI "routes through the `validate_json` path" for a JSON body. FastAPI reads `request.json()` and validates the dict. needs source.
- Q3: "approximately 2x for large payloads and 30–40% for small ones". 4.4 says the gain is higher on small ones, 2.1x at 73 B and 1.7x at 2.3 KB.
- 9: use `model_validate_json` when the payload is over 200 bytes. 4.4 and BP 9 say the gain holds for tiny ones.
- 9: use `model_construct` "in a tight loop". 4.5 measures it slower than `model_validate`.
- 2: Rust "JITs it into a native validator". pydantic-core does not compile code at run time. needs source.
- 4.4: 50,000 events/s saves a fifth of a core "per worker". 50,000 is the whole pipeline (14).
- 4.4: the 3.7 us is called the cost of one dict allocation. It also holds the `json.loads` parse.
- Pitfall 2: `Node` refers to itself, so it is always defined by the first call. The failure in the comment cannot happen here.
- 14: the tagged union saves 9.41 us an event. 4.6 gives about 2 us at 5 branches. doubt.
- 14: workers fall "from 6 processes to 3". The page's rates give 3 and 2 at 50,000/s. doubt.

## pydantic_v2_deep_dive/pydantic_v2_deep_dive.md

### Clips
No A. The page is API forms and comparisons, and nothing on it changes over time beyond its diagrams.
Uses **every-branch-is-tried** (6.10, Q8, B in `pydantic_core_and_performance`).
B: none.

### Stills
- 7.3, Q14: a table of three request bodies (no `name`, `"name": null`, a value) against the attribute, `model_fields_set`, `exclude_unset`, `exclude_none` and `MISSING`. `exclude_none` drops the null, so a client cannot clear the field.

### Page faults
- 4.3: model validators "Run after all field validators pass", then lists `before` mode, which runs first.
- 6.2: v1 `@validator` is "not valid in v2". Pitfall 1: it "still works in v2" with a warning.
- 6.9: the flat 3-field model gains "~2.9x". The table and the text above say ~2.7x.
- 6.10 diagram: "Plain Union — O(n) worst case". The text says O(n) "always, not just in the worst case".
- Q5: the nested dict is "passed to `Address.__init__`". The core page (4.3) says Rust does it without a return to Python. needs source.

## python_api_framework_landscape/python_api_framework_landscape.md

### Clips

**async-view-still-holds-its-thread** (A)
- Place: 5.2, 6.3, Pitfall 1.
- Idea: in Flask an `await` frees nothing, because the thread stays with its request until the view ends.
- Rests on: "With 16 Gunicorn worker threads, you can serve 16 concurrent requests — the\nsame as if the view were synchronous"
- Steps: 16 threads; a request takes one, makes a loop, awaits a 2 s call; 16 requests hold all 16; request 17 waits; within one request 8 calls do run at once; again with one ASGI loop: request 1 awaits, the loop takes 2, 17 and more; all wait together.
- Numbers: 16 threads, 2 s, 8 calls (page).
- Diagram: adds to 5.2.
- Same idea: **slow-service-takes-all-threads** (hld) is the thread half.

Uses **n-plus-one-round-trips** (Pitfall 3, 101 queries, database), **event-loop-freeze** (CPU work in `async def`, Q on the wrong tool).
B: none.

### Stills
- 6.2: a tree app, router, handler with `db` on the app and `tenant` on the admin router, and which routes get each.

### Page faults
- Pitfall 3: `joinedload` plus `selectinload` is "3 queries total". The join is part of the first query, so it is 2. needs source.
- 6.6 and 8 give other star counts for the same date 2026-10-19: FastAPI 103,228 and 101,862, Litestar 8,521 and 8,411.
- 6.5: msgspec "0.21.1, 2026-04-12". 11 says 0.22.0.
- 8: `adrf` gives "real" concurrency. 14 Option A rejects it: the server stays WSGI and holds no more connections.
- 7, Q Falcon: the one framework that moves from WSGI to ASGI without a framework change. Django does this too, and 6.4 relies on it.
- Principle 2: the async view runs "on a separate thread". 6.3: "on the worker\nthread handling this request". needs source.
- 5.1: "in the order it should be asked", but the Django path never asks for a profile, which 13 and Q say comes first.
- Pitfall 1: throughput is "identical" after 8 calls run at once. If they ran in turn before, 16 s falls to 2 s and throughput rises. doubt.

## routing_and_request_handling/routing_and_request_handling.md

### Clips

**late-route-reaches-the-reference-not-the-copy** (A)
- Place: 6.10, with 4.3, Q7 and Pitfall 5.
- Idea: a route added after `include_router()` is lost by a copy and served through a reference.
- Rests on: "A route registered on `users` after that call existed only on `users` and returned 404."
- Steps: `users` holds /me; 0.136: include copies /me into the app list; `/{uid}` is added to `users`; GET /v1/users/{uid} is 404; 0.137: the app holds one node that points at `v1`, then `users`; `/{uid}` is added; the version counter goes up; the next request rebuilds the cache and is served.
- Numbers: 0.136 and 0.137 (page).
- Diagram: adds to the two trees in 6.10.

Uses **event-loop-freeze** (Pitfall 2, built), **slow-service-takes-all-threads** (5.4 and Q4, the 40 threads).
B: **me-lands-on-the-id-route** (5.5, Pitfall 1: the request walks the list and the first match takes it); **sent-email-still-holds-a-thread** (14, question 3: the reply is gone, the sync task still holds 1 of 40 threads).

### Stills
None.

### Page faults
- 14, question 2: the export "has no authentication because it is inside a router that has `dependencies=[Depends(get_current_user)]`". That dependency is the authentication.
- 6.7 comment: a sync background task runs "in the same event loop iteration ... NOT in a thread pool". 14, question 3: it runs through `run_in_threadpool`.
- Q4: 500 ms handlers cap at 80 a second "no matter how many workers you run". 40 / 0.5 = 80 is per process.
- 9: use both `body()` and a body model only with care about order. 7.2: they "do not conflict".
- 14 code: `quantity` in a body model takes `Path(ge=1)` with the comment "used as Query below". It is a body field.

## security_hardening_and_owasp/security_hardening_and_owasp.md

### Clips

**body-with-no-type-skips-the-preflight** (A)
- Place: 6, Strict JSON Content-Type, with Q3.
- Idea: a page on another site runs a handler on localhost, because a body with no type needs no preflight.
- Rests on: "The browser blocks the attacker from reading\nthe response, but the server has already run the handler"
- Steps: an evil page and a tool with no auth on localhost; `fetch` with a Blob body sends no `Content-Type`; no preflight; up to 0.131 the body is parsed as JSON and the handler runs; the reply is hidden from the page, the deed is done; 0.132 leaves it as bytes and answers 422.
- Numbers: 0.131, 0.132, 422 (page).
- Diagram: adds to the ASCII flow there.
- Same idea: **foreign-page-uses-your-cookie** (backend) is the cookie form.

Uses **each-worker-hands-out-the-full-quota** (6, 3 workers give 15 a minute, this list), **tokens-fill-the-bucket** (6, hld), **callback-url-aims-at-the-metadata-service** (API7, llm), **name-moves-after-the-check** (6 SSRF, backend).
B: **the-count-catches-the-short-header** (Q17: a client declares a small size and keeps writing; the running count stops it at the cap).

### Stills
None.

### Page faults
- API1, Pitfall 1, Q2, 9 and the diagram caption: 403 for another user's object "to avoid leaking existence". It is reversed. A 403 against a 404 tells the caller that the object exists. 404 for both hides it. The broken comment and the caption state the opposite of what their code does.
- 14 code adds headers, then size limit, then CORS, so CORS runs first and headers last. The 5 and 14 diagrams draw the reverse, so a 413 gets no security headers.
- 14 diagram: BFLA "role in (owner, billing)" on every method. Code: `("admin", "billing")`, on DELETE only.
- 6 SSRF docstring: raises if the URL "resolves to private IP". The code resolves nothing. Q5 asks for it.
- 3: `exclude_unset=True` stops leaks of database fields. It only drops fields that were not set.
- 6 and 14: `5/minute` is read as a token bucket with 1 token every 12 s. SlowAPI's default is a fixed window, as the page's own INCR/EXPIRE diagram draws. needs source.
- 7: CVE-2021-22205 is filed as "BOLA via path traversal". It is code run by ExifTool from a crafted image. needs source.
- Pitfall 2: the risk of `*` is curl clients "that respect the permissive header". curl ignores CORS. Starlette also echoes the origin when credentials are on, so "browsers block" looks wrong. needs source.
- Q14: CI counts routes with `app.routes`. On 0.137+ that is a tree (routing page, Pitfall 5).
- Q18: sequential IDs can be walked "even when authorization checks exist". A working check stops the read.

## serving_llm_and_ai_workloads/mcp_servers_from_fastapi.md

### Clips
No A of its own. Uses **the-call-ends-and-the-retry-carries-the-state** (5.3, 6.6, llm), **dropped-stream-replays-or-starts-over** (4.3, Pitfall 5, llm B), **one-edit-to-tools-breaks-the-whole-cached-prefix** (6.5 tool order, this list), **login-lost-on-other-server** (Pitfall 4: the dict is in one process, hld B).
B: **mounted-app-never-starts** (6.1, Pitfall 1: the parent starts, the sub-app's lifespan is skipped, the call fails).

### Stills
None.

### Page faults
- 14: the missing lifespan was "intermittent in staging", where the process was "warm from a manual call". A call cannot run a lifespan that was never entered, so every call should fail. doubt.
- Pitfall 7 FIX: `Depends(lambda r: require_scope(r, ...))` returns the coroutine of an `async def`, so the scope check may never be awaited. needs source.
- 6.4: a signed handle stops another tenant's results. The code never compares the tenant in the handle with the caller. doubt.

## serving_llm_and_ai_workloads/serving_llm_and_ai_workloads.md

### Clips
No A of its own. Uses **idle-timer-restarts-at-each-token** (5.2, 6.2, this list), **closed-tab-jumps-over-the-ledger-line** (5.3, Pitfall 4, this list), **first-byte-ends-the-safe-retry** (Pitfall 1, mlops), **hold-money-until-the-bill** (6.3 reserve then settle, hld), **one-edit-to-tools-breaks-the-whole-cached-prefix** (6.6, Pitfall 7, this list).
B: **shortest-timeout-cuts-and-the-app-logs-nothing** (Pitfall 3: a 280 s call meets a 60 s balancer; the client gets 504, the app sees a closed socket).

### Stills
None.

### Page faults
- 6.3: `reserved` is input estimate plus `max_tokens`, `actual` sums output chunks only. `settle` gives the input tokens back, so input is never charged.
- Pitfall 1 FIX: when the third try fails to connect, the loop ends and the generator returns nothing, with no error.
- Pitfall 1 BROKEN: "3,000 + 4,000 + 4,000". A second attempt that made all 4,000 would have ended the retries.
- Q on tenant labels: 3 histograms x about 10 series x 500 tenants is about 15,000, not "hundreds of thousands" (6.7 says the same).
- Pitfall 3: "Every generation over 60 seconds dies with a 504". Below it, a stream that emits is not idle and survives.
- 6.1: "a separate feature you is ON by default in v0.27.1". The sentence is broken, and 7 and 11 give 0.32.0.
- Pitfall 4 FIX: an `await` in `finally` "runs on ... GeneratorExit". A disconnect cancels the task, so an unshielded await may not finish. needs source.
- 6.2: `fail_after` wraps the `yield`s of an async generator, which anyio warns against. needs source.
- 14: "the default three attempts" of tenacity. Its default has no stop. needs source.

## testing_fastapi/testing_fastapi.md

### Clips

**pooled-connection-comes-from-another-loop** (A)
- Place: 6.1, Pitfall 6, Q3.
- Idea: the pool outlives a test's loop, so a test borrows a connection tied to a different loop.
- Rests on: "the first test that touches the pool may pass when it happens to\nopen a fresh connection on its own loop, and a later test fails when it gets a pooled\nconnection created on another loop."
- Steps: session loop L0 holds the engine and pool; test_a runs on L1 and opens a new connection; it passes; the connection goes back to the pool; test_b on L2 borrows it; RuntimeError, attached to a different loop; set both loop keys to "session": one loop, all pass.
- Numbers: L0, L1 (6.1); pytest-asyncio 1.4.0.
- Diagram: adds to the ASCII block in 6.1.

Uses **override-stays-on-for-the-next-test** (Pitfall 2, Q15, this list), **row-left-behind-fails-the-next-test** (Pitfall 5, python).
B: **whole-body-read-passes-a-stream-that-never-streams** (6.4.3, Q19: one big chunk at the end looks the same to `get()`).

### Stills
- 6 Decoding block: line chart of wall time against `-n` 1, 2, 4, 8, 16: 11.90, 7.95, 5.98, 4.99, 4.49 s, with the 4 s serial floor.

### Page faults
- 3, 4.2, Pitfall 4, Q1: with `AsyncClient` a background task "may not have run yet". 6.4.3: `ASGITransport` "waits\nfor the app to complete". The task runs inside the app call, so it has run.
- 14 sync tests: `asyncio.get_event_loop().run_until_complete(...)` uses a loop other than the app's, and on 3.14 may raise with no loop set. needs source.
- Pitfall 3, Q6: an expired attribute raises `DetachedInstanceError`. The session is still open there, so async SQLAlchemy would raise `MissingGreenlet`. needs source.
- 14 BROKEN: `redis.from_url` gives `ConnectionRefusedError`. It opens no connection until a command. needs source.

## websockets_sse_and_streaming/websockets_sse_and_streaming.md

### Clips
No A of its own. Uses **slow-phone-blocks-all** (6.2 broadcast loop, 6.8 has 50 in, 10 out, full in 2.5 s, hld B), **message-stops-at-its-own-pod** (Pitfall 1, Q2, this list B), **missed-messages-after-reconnect** (6.5, hld), **idle-timer-restarts-at-each-token** (6.6, Pitfall 5, this list), **reader-leaves-worker-keeps-writing** (Pitfall 6, Q10, backend), **quiet-line-is-cut** (6.9, hld B), **longer-queue-only-later-answers** (6.6 admission, backend).
B: **one-closed-socket-ends-the-broadcast** (Pitfall 2: the uncaught `WebSocketDisconnected` stops the loop, the clients after it get nothing).

### Stills
- 6.6: a sequence of client, endpoint, GPU slot and provider: take a slot or get 503, stream, stall or disconnect, release and record in `finally`.

### Page faults
- Pitfall 6 BROKEN: `BackgroundTasks` run after the response ends. The response drains a queue that the task must fill, so it hangs and generates nothing, not "all 4,000 tokens". needs source.
- 6.6: `chat_stream` does `return llm_tokens(...)`, so it is not a generator that FastAPI would stream. needs source.
- 6.6, Q12: `acquire_slot` raises 503 inside the generator. By then the stream may have sent 200. needs source.
- 14 `router.py` imports `notification_manager` only, then calls `NotificationManager.channel`. The subscriber task dies with `NameError`.
- 14 diagram: `?token=jwt` in the URL. The code takes the token from the first message to keep it "out of logs".
- 6.9, Q7: no pong in 60 s closes the socket. The code never counts a missed pong.
- Best practice 14: test SSE chunk boundaries over `ASGITransport`. The testing page (6.4.3) says it collects the whole body and hangs on endless SSE.
- Q16: `uvicorn --http h2`. needs source.
- 6.9: idle sockets are cut and ASGI hides ping frames. Uvicorn sends WebSocket pings by default. needs source.

## TOTALS
- Pages: 34
- Clips: 27 A, 41 B
- Stills: 13
- Page faults: 314 (some marked doubt or needs source)
