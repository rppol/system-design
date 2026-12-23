
## anti_patterns/Anemic_Domain_Model.md
none

**Page faults**

- "The two `cancelOrder` implementations above differ in exactly one way: who makes the decision." They also return different error messages for a shipped order. The rich version includes the order ID and status.

## anti_patterns/Circular_Dependencies.md
**Clips**

- **each-restart-fails-the-other-check** (A)
  - Heading: Real-World Consequences
  - Idea: Two services restart together and fail each other's startup checks, so both restart again.
  - Rests on: "In production, restarting both services simultaneously caused both to fail their health checks (because each was trying to call the other, which was also restarting) and both entered a crash loop."
  - Steps: 1 Move both services from ready to restarting. 2 Send a check from each service to its peer. 3 Bounce both checks back and send both services to the start of boot. 4 Repeat the failed round. 5 Replay the rollout with one service still ready. 6 Pass the first check, bring that service back, then restart the second.
  - Numbers: Scenario 2 has 2 services. The example deployment took 4 hours instead of 30 minutes, or 8 times as long.
  - Nearest: `two-first-uses-wait-for-each-other`. Here failed checks send both services back to the start of boot, and a restart in turn lets both finish.
- **one-foreign-key-check-waits-for-commit** (A)
  - Heading: Interview Questions with Answers
  - Idea: Moving one foreign key check to commit lets two rows that need each other enter the same transaction.
  - Rests on: "PostgreSQL and Oracle offer a cleaner option: declare one constraint `DEFERRABLE INITIALLY DEFERRED`, insert both rows in one transaction, and the database checks the constraint at commit."
  - Steps: 1 Send row A to table A and bounce it back because B is missing. 2 Try row B first and bounce it back because A is missing. 3 Move A's check to the commit gate and insert A. 4 Send B through its immediate check into table B because A is present in the transaction. 5 At commit, follow A's link to B and release both rows together.
  - Numbers: The example has 2 rows in 2 tables, 2 foreign keys, 1 deferred check, and 1 commit.
  - Nearest: `order-before-its-customer`. Here either insert fails when it goes first, and moving one check to commit lets both links pass.

**Page faults**

- "Neither can be instantiated or tested without the other." The page later says, "A mock lets you build either class alone: `new UserService(userRepo, mock(OrderService.class))` works."
- "This makes the cycle bidirectional and creates a call graph loop." Both calls in `createOrder()` go from `OrderService` to `UserService` and return. The reverse call to `getOrderCount()` comes from a separate `getUserTier()` call.

## anti_patterns/Copy_Paste_Programming.md
none

**Page faults**

- "All three contain identical email and phone validation logic." In the shown code, registration and checkout accept `+` before `@` and allow suffixes longer than 6 letters. Support rejects both.

## anti_patterns/GodObject.md
none

**Page faults**

- "After decomposition each service holds only the collaborators its own methods need, so their dependency graphs don't overlap." All three services depend on `UserRepository`. Authentication and registration also share `PasswordEncoder` and `AuditLogger`.
- "Testing any one method forces you to construct every collaborator, even ones that method never touches." The shown `UserManager` has no constructor that requires all seven. `logout()` uses only `SessionStore` and `AuditLogger`.

## anti_patterns/Golden_Hammer.md
none

**Page faults**

- "The SQL solution works for 100 users and falls apart at 1 million." Even on a two-user graph, a path that starts at user `12` rejects a direct hop to user `2` because `'12' LIKE '%2%'` is true.
- "The recursive term expands every row into up to `b` children per level, so the CTE materializes up to `b^d` candidate rows for average friend count `b` and depth cap `d`." An average does not cap the number of friends per user. With exactly 100 branches per row and no pruning, `100^6` counts depth 6 alone. Depths 0 through 6 total 1,010,101,010,101 rows.

## anti_patterns/Lava_Flow.md
none

**Page faults**

- "This merges strategies 4 and 5 into one decision flow: a method only reaches the feature-flag gate after surviving the callers, log, and git-blame audit, and only gets deleted after surviving a full release cycle behind that flag." Strategy 4 permits direct deletion after a clear audit. The interview answer reserves the flag for "genuinely uncertain cases".

## anti_patterns/Magic_Numbers.md
**Clips**

- **retry-limit-adds-workers** (A)
  - Heading: Interview Questions with Answers
  - Idea: Merging two equal constants lets a retry change add workers.
  - Rests on: “This is the mirror image of the original anti-pattern: magic numbers hide meaning behind a value, and over-eager constant merging hides two meanings behind one name.”
  - Steps: 1. Send a failed job through three retry slots beside a pool of three workers. 2. Join both controls to one setting. 3. Raise it to five and send the job through two extra retries. 4. Show two extra workers walk into the pool. 5. Split the controls and send the extra workers out. The job still gets five retries.
  - Numbers: Both constants start at 3. Raising retries to 5 adds 5 − 3 = 2 workers when they share a setting.
  - Nearest: `same-number-two-meanings` shows services routing the same status differently. Here, joining two controls makes one edit send workers into the pool.

**Page faults**

- “Duplication proves the value is a repeated concept, while small-number status alone says nothing about whether it encodes a decision.” The page gives `MAX_RETRY_ATTEMPTS = 3` and `WORKER_THREAD_COUNT = 3` as unrelated concepts.

## anti_patterns/Premature_Optimization.md
**Clips**

- **rounded-cache-key-breaks-the-result-limit** (A)
  - Heading: Java Violation Example
  - Idea: Rounding result limits before cache lookup lets one request set the list length for another.
  - Rests on: “The result is used as a cache key suffix.”
  - Steps: 1. Send a request for seven results through the rounding gate to cache slot four. 2. On the miss, fetch seven rows and copy them into the slot. 3. Send a request for five through the same gate. 4. Return the seven cached rows and show two spill past its five spaces. 5. Send a request for eight and show it take a separate lane to slot eight. 6. Replay with exact limits as keys and show the request for five fetch five rows.
  - Numbers: Illustrative limits of 5, 7, and 8. The code maps them to 4, 4, and 8. The cache hit returns 7 − 5 = 2 extra rows.
  - Nearest: `two-companies-one-cache-key` shows tenants sharing a cache entry. Here, rounding merges a band of limits, and rows spill past the caller's cap.

**Page faults**

- “A profiler would immediately show that 95% of request latency in this service is spent in `repository.findByQuery()` waiting for a database round trip.” The profiling comment reports 94% for that call.
- “The subtraction-based comparator `b.getRelevanceScore() - a.getRelevanceScore()` can overflow for large integers, producing incorrect sort order” is true in general. The example generates scores from 0 to 7 because 4 + 2 + 1 = 7. Its comparator can only return values from −7 to 7.

## anti_patterns/ServiceLocator.md
none

**Page faults**

- “Why is Service Locator harder to test than constructor injection when both hide the dependency inside the class?” The injected dependencies appear in the constructor signature.
- “Constructor injection remains preferred because it also makes the class impossible to construct in an invalid, partially-wired state.” The shown constructor accepts `null` and stores it without a check.

## anti_patterns/Singleton_Abuse.md
none

**Page faults**

- “A logger that writes to one file and a connection pool also need one instance per application, but they hold state and I/O that tests replace.” The page also says an application can need two pools for two databases.
- “The test always hits the real production database because there's no way to inject a mock connection.” The code points to `localhost`, and the page itself says the connection can fail.
- “Dependency Injection upholds DIP because the consumer declares a dependency (often on an interface) through its constructor, and the composition root decides which concrete implementation to supply, leaving the consumer decoupled from the concrete class.” The refactored `UserRepository` still depends on the concrete `DatabaseConnection` and `AppConfig` classes.

## anti_patterns/Spaghetti_Code.md
none

**Page faults**

- “To test "what happens when inventory is insufficient", you must provide a valid payment token, a real database connection, and a working mail client.” The stock check returns `OUT_OF_STOCK` before the method reads the payment token or calls the mail client.
- “The refactored `OrderProcessingService` fixes this by making each concern an injectable interface that can be mocked independently.” `OrderValidator` is an injected concrete class.

## anti_patterns/anti_patterns.md
**Clips**

- **order-event-cuts-the-count-callback** (A)
  - Heading: 14. Case Study
  - Idea: Sending an order event lets `UserService` track orders without calling back into `OrderService` for a count.
  - Rests on: “`UserService` stopped calling back into `OrderService`, so the two could be tested and extracted apart.”
  - Steps: 1. Send a call from `OrderService` to `UserService`. 2. Send a count request back along a second lane and return the count. 3. Replay with a new order and send its event to `UserService`. 4. Add the order to an illustrative local tally. 5. Remove the count request lane while events keep arriving.
  - Numbers: Two services from the case study. Show one order adding one to the tally.
  - Nearest: `two-first-uses-wait-for-each-other` shows a cycle stalling startup. Here, an event carries the change and removes the return path for a count lookup.

**Page faults**

- “Each one has its own page with a broken Java example, the refactored version, prevention steps and at least 15 interview Q&As.” `Premature_Optimization.md` has 14 interview Q&As.
