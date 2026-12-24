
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

## architecture_patterns/architecture_patterns.md
**Clips**

- **address-edit-locks-order-history** (A)
  - Heading: `10. Common Pitfalls`
  - Idea: A shipping address edit pulls in and locks a customer's entire order history when both belong to one aggregate.
  - Rests on: "A `Customer` aggregate that contains every `Order` the customer has ever placed means loading the customer to update their shipping address also loads and locks their entire order history."
  - Steps: 1. Send an address edit to `Customer`. 2. Pull the customer row and its order rows from storage. 3. Lock the whole group. 4. Send a separate order edit and show it wait at a locked row. 5. Replay with separate aggregates. 6. Load and lock the customer row as the order edit reaches its own row.
  - Numbers: Four orders and two edits are illustrative.
  - Nearest: `one-load-holds-the-whole-cache`. Here the aggregate boundary pulls unrelated rows into the lock.

**Page faults**

- "cannot be unit tested without a database" is too broad. The shown JPA-annotated `Order.cancel()` reads and writes a field and can run in memory with the annotation classes on the classpath.
- "the ONLY class that knows about JPA" also describes `JpaOrderRepositoryAdapter`, which imports `jakarta.persistence.EntityManager`.

## behavioral/behavioral.md
**Clips**

- **seventh-peer-adds-one-link** (A)
  - Heading: `5. Commonly Confused Pairs`
  - Idea: A mediator routes messages between peers through one hub, so a peer can join with one link.
  - Rests on: "Six participants need 15 direct connections without a mediator, growing quadratically as more join; with a mediator the same six need only six connections to the hub."
  - Steps: 1. Draw a direct link for each pair of six peers. 2. Send a message across one link. 3. Bring in a seventh peer and draw six more links. 4. Replay with the six original peers linked to a hub. 5. Send messages from different peers through the hub to their recipients. 6. Bring back the seventh peer and draw its one link.
  - Numbers: The page gives six peers and 15 direct links. A seventh adds six for 21. The hub goes from six links to seven.
  - Nearest: `second-colleague-throws`. Here a new peer joins both topologies, and the viewer sees which links it needs.

**Page faults**

- "the alternative is N-squared direct connections" gives the wrong exact count. The page's own example has `6 × 5 / 2 = 15` bidirectional links. `N²` describes the growth rate.
- "If the graph contains non-serializable fields, open I/O streams, references to external resources, or circular references, `Cloneable` and manual copying both fail silently or incompletely." A manual copy can handle a cycle by recording each copy before following its links, then reusing it when a link returns to that object.

## behavioral/chain_of_responsibility/chain_of_responsibility.md
none

**Page faults**

- "in impure CoR every handler runs and forwards regardless of outcome" conflicts with the page's own servlet example, where omitting `doFilter()` ends the chain. Its auth example also returns at filter 8 and skips filters 9 through 15.

## behavioral/command/command.md
**Clips**

- **undo-deletes-the-neighbor** (A)
  - Heading: `Production Scenario: Collaborative Document Editor — Undo/Redo Command Log (100k ops/hour)`
  - Idea: Another user's insert shifts the text, so undo at the saved position deletes the wrong character.
  - Rests on: "right only while this is the newest edit: when another user has inserted text before `position`, shift it first (operational transformation)"
  - Steps: 1. Start with `AB`. 2. Insert `X` between `A` and `B` and save index 1 in the command. 3. Insert `Z` at the front from another editor, pushing `X` to index 2. 4. Run undo at index 1 and pull out `A`, leaving `ZXB`. 5. Replay with the delete marker shifted to index 2. 6. Pull out `X`, leaving `ZAB`.
  - Numbers: The text is illustrative. One character inserted before index 1 moves the undo target to index 2.
  - Nearest: `editor-edits-cross-in-flight`. Here a saved undo command deletes a neighbor after both edits have landed.

**Page faults**

- "A command has `execute()` + `undo()`; a strategy just has one method." The page defines `undo()` as optional and gives `Runnable` as a command without it.
- "Optionally: trigger async snapshot so oldest state is still recoverable from DB" conflicts with `persistSnapshotAsync(documentId, currentState())`. It saves the state before the incoming edit, after the oldest edit was already applied.
- Both concrete `ProcessOrderCommand` examples omit `commandId()`, which the shown `DocumentCommand` interface requires.

## behavioral/interpreter/interpreter.md
**Clips**

- **parser-recurses-before-reading** (A)
  - Heading: `13. Common Pitfalls`
  - Idea: A left-recursive parser starts the same rule at the same token until the stack runs out.
  - Rests on: "Left-recursive grammar rules (e.g., `expr := expr '+' term`) map to infinite recursion if naively implemented."
  - Steps: 1. Lay out `1 + 2 + 3` with the read cursor on `1`. 2. Start an `expr` frame. 3. Follow its first symbol into another `expr` frame at the same cursor. 4. Stack more frames while all tokens stay unread. 5. Replay with a rule that reads a term first. 6. Move across both `+ term` pairs and join the terms into a tree.
  - Numbers: Five tokens, three terms, and two plus signs in the illustrative input. The broken parser consumes zero tokens.
  - Nearest: `open-calls-fill-the-stack`. Here the token cursor shows why every new call repeats the same work, and the fixed rule advances it.

**Page faults**

- "The recursion bottoms out at the two `VariableExpr` leaves" gives the wrong count for `a=true, b=false, c=true`. The evaluator reads all three. True `a` reaches the `OR`, and false `b` requires reading `c`.

## behavioral/iterator/iterator.md
**Clips**

- **last-item-slips-behind-the-cursor** (A)
  - Heading: `Anti-Pattern 1: ConcurrentModificationException — Modifying During For-Each`
  - Idea: Removing the second-last item slides the last item behind the cursor, so the loop ends before it can check for a change.
  - Rests on: "Removing the second-last element ends the loop early instead, with no exception."
  - Steps: 1. Put `A`, `B`, and `C` in a list. 2. Read `A` and then `B`, moving the cursor to index 2. 3. Remove `B` through the list and slide `C` back to index 1. 4. Show `hasNext()` end the loop with `C` unseen. 5. Replay with `Iterator.remove()` moving the cursor back to index 1. 6. Send `C` to the caller.
  - Numbers: Three illustrative items. After removal, cursor and list size are both 2.
  - Nearest: `remove-trips-the-cursor-check`. Here the last item moves behind the cursor and `next()` never runs.

- **split-gives-away-the-unread-prefix** (A)
  - Heading: `Production Scenario: Custom Spliterator for Lazy Paginated Database Cursor (50M records)`
  - Idea: Once its page is empty, a spliterator can give another worker the unread prefix and move its own cursor past that range.
  - Rests on: "`trySplit()` partitions the key range for parallel stream processing: 8 parallel threads each own a non-overlapping `(lo, hi]` id range."
  - Steps: 1. Load IDs 1 through 1,000 into a page. 2. Try to split with rows still in the page and show the split return empty. 3. Send the remaining rows to the caller. 4. Cut the unread range after ID 5,000. 5. Hand IDs 1,001 through 5,000 to a second worker. 6. Move the original cursor to 5,000 and show both workers fetch from their own ranges.
  - Numbers: The page sets the page size to 1,000. With illustrative IDs 1 through 9,000, the first page leaves 8,000 IDs, split into two ranges of 4,000.
  - Nearest: `one-page-in-memory`. Here range ownership moves to another worker, and both cursors fetch without overlapping.

**Page faults**

- "Memory footprint: ~500 KB (one page in memory at a time; GC'd after processing)" describes one worker. Eight workers can hold eight pages, or about `8 × 500 KB = 4 MB` of row data.
- "50M records; page size 1,000 rows; 50,000 JDBC fetches total" counts only nonempty fetches. The shown code fetches once more per exhausted range to detect the end. One unsplit traversal makes 50,001 queries.
- "that one is safe" refers to the plain `ArrayList` returned by `findAll()`. The first anti-pattern on the same page shows direct removal from a plain `ArrayList` during for-each can fail or skip the last item.
- "with full backpressure" conflicts with "a pull-based `Iterator`/`Spliterator` has no way to model backpressure." The example fetches on demand. It does not show a protocol for slowing a push source.

## behavioral/mediator/mediator.md
none

**Page faults**

- "~20 cross-service edges" does not follow from the given call counts. Eight services each calling three to five others make 24 to 40 directed links. A lower count could count reciprocal calls as one link.
- "An event bus has the same central hub but holds no coordination rules, so it is Observer with a broker in the middle" also describes the production `DefaultOrderMediator`. It sends each event to all subscribers of its class. `InventoryColleague` decides when to reserve inventory.
- "atomic per-key" covers the `computeIfAbsent()` lookup or insertion. The following `apply(e)` runs outside that operation, so two callers can reach `apply(e)` on the same order together.

## behavioral/memento/memento.md
**Clips**

- **only-the-editor-opens-the-snapshot** (A)
  - Heading: 6. How It Works — Step-by-Step
  - Idea: The editor sends a sealed snapshot to the history stack and opens it when it comes back.
  - Rests on: "This separation preserves encapsulation: the Caretaker holds Mementos but cannot read them; only the Originator can interpret them."
  - Steps: 1. Copy the text, cursor, and formatting from the editor into a case. 2. Seal the case and slide it onto the history stack. 3. Move the cursor and edit the live text. 4. Pop the case and slide it back to the editor. 5. Open it inside the editor and move the saved parts back into place.
  - Numbers: One save and one undo from section 6. Three parts from the text editor example.
  - Nearest: `snapshot-shares-the-live-list`. The sealed case travels to a holder that cannot open it and returns to the editor for restore.

**Page faults**

- "Without savepoints, a fraud-flag step at the tail forced full rollback + restart, doubling order latency from 220 ms to 510 ms." Twice 220 ms is 440 ms. The stated increase is about 2.32 times.
- "The database is the Caretaker; the `Savepoint` handle is the Memento; the transaction's internal undo log is the snapshot." Section 7 gives the Caretaker the job of holding the token and requesting restore. In the example, `OrderWorkflow` holds `reserved` and calls `conn.rollback(reserved)`.

## behavioral/null_object/null_object.md
**Clips**

- **the-noop-still-opens-a-connection** (A)
  - Heading: 13. Common Pitfalls
  - Idea: A no-op subclass opens a database connection during construction even though its logging calls do nothing.
  - Rests on: "`class NullAuditLog extends DatabaseAuditLog` runs the parent constructor, which opens a database connection the Null Object never uses."
  - Steps: 1. Send a request to create `NullAuditLog`. 2. Follow construction into `DatabaseAuditLog` and open a line to the database. 3. Send a log event into `NullAuditLog` and let it disappear while the line stays open. 4. Create a separate `AuditLog` implementation with no parent constructor call. 5. Send the same event into it and leave the database untouched.
  - Numbers: One connection from the parent constructor in the example. One sample event per version.
  - Nearest: `base-constructor-calls-child-too-early`. The motion here is the parent opening an external connection that the child never uses.

## behavioral/observer/observer.md
**Clips**

- **unmatched-event-gets-a-wrapper** (A)
  - Heading: Code 2: Guava `EventBus` with `@Subscribe` and Dead-Event Handling
  - Idea: The bus wraps an unmatched event and sends it to the dead-event listener.
  - Rests on: "Dead-event handler: catches any unhandled event type"
  - Steps: 1. Send an `OrderPlacedEvent` to the bus. 2. Route it to the billing subscriber. 3. Send a different event to the bus and show it find no matching door. 4. Slide the original event into a `DeadEvent` wrapper. 5. Route the wrapper to `onDeadEvent` and send a warning to the log.
  - Numbers: Two sample events. The code shows one billing handler and one dead-event handler.
  - Nearest: `request-falls-off-the-end`. Here the unmatched item takes a second route inside a wrapper and reaches a warning log.

**Page faults**

- "one state change notifies all registered observers simultaneously." Section 6 says `notifyObservers()` walks the list and calls each observer in turn.
- "the response does not wait for the subscribers" is false when the queue is full and all 16 workers are busy. The page says `CallerRunsPolicy` then runs a handler on the payment thread, before the response returns.

## behavioral/specification/specification.md
**Clips**

- **one-rule-tree-filters-in-two-places** (A)
  - Heading: Selection through the database: Spring Data JPA
  - Idea: One rule tree supplies a local check and a SQL filter that runs where the rows live.
  - Rests on: "The pattern pays off when both come from the same leaves."
  - Steps: 1. Snap the four win-back rules into one tree. 2. Feed a customer card through the local check and send it to the pass tray. 3. Walk the same leaves to assemble a SQL filter. 4. Send the filter to the database. 5. Run the stored rows through it and send only the passing rows back.
  - Numbers: Four leaves from `CustomerSpecs.winBack()`. The 90-day cutoff comes from `today.minusDays(90)`.
  - Nearest: `value-climbs-the-tree`. The same tree also builds a filter that crosses into the database and screens rows there.

**Page faults**

- "a specification tree has no order and no handler hand-off" conflicts with section 4. Its `and` and `or` use Java's `&&` and `||`, which evaluate the left rule first and can skip the right rule.
- "One rule tree, two interpretations." The shown JPA query has three rules. `CustomerSpecs.winBack()` has four. The JPA query omits `inEu()`.

## behavioral/state/state.md
**Clips**

- **pass-the-order-drop-the-back-link** (A)
  - Heading: Anti-Pattern 3: State Object Holding Context Reference — Serialization Break
  - Idea: Passing the order into a shared state per call lets it act on the order without keeping a link back to it.
  - Rests on: "When ConcreteState objects are stateless (all data in Context), they can be shared as Flyweights."
  - Steps: 1. Follow the serializer from an order to its `PaidState`. 2. Follow the state's stored link back to the same order and repeat the loop. 3. Remove the back link and point two orders to the shared `PAID` constant. 4. Pass one order into `ship()` and return `FULFILLING` to that order alone. 5. Pack the other order's enum name into the output and finish.
  - Numbers: Two sample orders and one shared `PAID` constant. The code declares one constant per state.
  - Nearest: `copy-goes-into-the-book-first`. Here the state receives each order as a temporary argument, so there is no back link for the serializer to follow.

**Page faults**

- "new states can be added without modifying the Context or existing State classes (only a new ConcreteState class is needed)." The `PARTIAL_REFUND` example also edits `CANCELLED` to add the incoming transition.
- "State object per order: ~64 bytes (singleton flyweight states, not per-order instances)" gives the wrong unit. The later table gives about 64 bytes per state constant, or about 512 bytes for eight shared constants, apart from the reference each order holds.
- "Order stays in SHIPPED state; caller believes delivery was recorded." The shown `deliver()` changes `SHIPPED` to `DELIVERED`. The silent return applies to the `CREATED` example.
- "no reference to any State object." `Order.currentState` holds a reference to an `OrderStates` constant. The fix removes the reference from the state back to the order.
- "enum-based implementation cannot override it -- the file would not compile." Declaring `String name()` in `OrderState` needs no override. The enum already inherits a public `name()` method that satisfies the interface.

## behavioral/strategy/strategy.md
none

**Page faults**

- "Each strategy selection: < 0.5 ms (hash-map registry lookup, no I/O)" names a lookup the code does not use. `PaymentStrategySelector` walks a list and calls `supports()` until `findFirst()` gets a match.
- "Zero changes to PaymentService, zero regression risk for existing strategies." A newly registered strategy with an overlapping `supports()` rule can appear earlier in the list and take requests from an existing strategy.

## behavioral/template_method/template_method.md
**Clips**

- **the-child-hook-skips-the-timer** (A)
  - Heading: Anti-Pattern 2: Hook Method With Too Much Mandatory Behavior (Forced super() Call)
  - Idea: Moving the timer from the parent hook onto the fixed query path makes it run even when the child supplies its own hook.
  - Rests on: "Subclass MUST call super.beforeQuery() at exactly the right moment."
  - Steps: 1. Send a query into the base template. 2. Follow `beforeQuery()` into the child override, which sends a line to the debug log. 3. Send the query on to execution while the timer sits idle. 4. Move the timer from the parent hook to the fixed path. 5. Send another query through the timer and into the child query method. 6. Bring the result back through the timer stop.
  - Numbers: Two runs of the same query, one per version. The fixed example has one timer start and one timer stop.
  - Nearest: `base-stops-calling-the-override`. Here the base calls the override, and the override leaves the parent hook idle.

**Page faults**

- "Connection acquisition and release are skipped; connections leak under exception paths." The override acquires a connection with `getConnection()`. It omits release on both the success and exception paths.
- "always runs, even on exception" overstates the timer cleanup. `checkReadPermission()` runs before `try`. If it throws, the timer has started and `stopTimer()` never runs.

## behavioral/visitor/visitor.md
**Clips**

- **a-predicate-joins-the-query-tree** (A)
  - Heading: Production Anchor: Tenant-Filter Visitor for SQL ASTs
  - Idea: The visitor puts a tenant predicate into an empty `WHERE` slot or joins it to the existing condition with `AND`.
  - Rests on: "The production approach: parse the user's SQL into an AST, run a `TenantFilterVisitor` that rewrites every `SelectNode`, then re-serialise."
  - Steps: 1. Unfold two simple `SELECT` statements into trees, one with a `WHERE` branch and one without. 2. Walk from each root to its shared table in `FROM`. 3. Move a tenant predicate into the empty `WHERE` slot. 4. On the other tree, lift the old condition and the tenant predicate under a new `AND` node. 5. Fold both trees back into SQL and send them to JDBC.
  - Numbers: Two sample statements for the two branches of `n.where() == null`. One tenant predicate per example.
  - Nearest: `value-climbs-the-tree`. The walk here adds or joins branches, then emits the changed tree as SQL.

**Page faults**

- "The production approach: parse the user's SQL into an AST, run a `TenantFilterVisitor` that rewrites every `SelectNode`, then re-serialise." The shown visitor checks only the `FROM` table, leaves joins untouched, and never walks the `WHERE` tree to reach nested selects.
- "a new clause (UNION, CTE) cannot be silently skipped the way a missed `instanceof` branch is." Pitfalls 2 and 5 give two ways to skip one silently. The traversal can omit a child, or a catch-all overload can accept the new node type.
- "The naive approach (`String.format(" AND tenant_id=%d", id)`) is a SQL-injection disaster." The shown `%d` formats an integer. It does not interpolate arbitrary SQL text.

## case_studies/case_studies.md
none

**Page faults**

- “Elevator extends the FSM complexity, and Ride Sharing reuses the same Strategy + Observer + State combination on a trip lifecycle.” The pattern matrix notes that Ride Sharing “has a six-state lifecycle but no GoF State” and uses an enum for transition checks.

## concurrency_patterns/ConcurrencyProblemsToolkit.md
**Clips**

- **one-permit-makes-the-threads-alternate** (A)
  - Heading: 6.7 Print FooBar Alternately (LeetCode 1115)
  - Idea: Each thread must receive the permit from the other thread before it can print again.
  - Rests on: "Two threads loop n times each; output must be `foobar` n times."
  - Steps: 1. Send Foo through a mutex to print two tiles. 2. Send Bar through to print two more. 3. Reset and place one permit at Foo; Bar waits. 4. Foo prints one tile and passes the permit to Bar. 5. Bar prints one tile and passes it back. 6. Repeat to make `foobarfoobar`.
  - Numbers: Two threads and one permit from section 6.7. Two turns per thread from the `foofoobarbar` example in section 10.
  - Nearest: `one-pill-passed-down-the-line`. The permit returns to the first thread and keeps both threads running in turn.

- **two-hydrogens-wait-for-one-oxygen** (A)
  - Heading: 6.9 Building H2O (LeetCode 1117)
  - Idea: Separate permits admit two H threads and one O thread before the barrier can release the group.
  - Rests on: "Hydrogen and oxygen threads arrive in any order; they must leave in groups of exactly two H and one O."
  - Steps: 1. Send three H threads toward the gate. 2. Let two take the H permits and wait at the barrier. 3. Stop the third H at the outer gate while the O place stays empty. 4. Send one O through to complete the group. 5. Release the group and refill the permits. 6. Let the waiting H enter the next group.
  - Numbers: Two H permits, one O permit, and a barrier of three from the code. The third H is an example arrival.
  - Nearest: `start-gate-releases-all-threads`. Here, a waiting thread cannot fill the last place because the place requires a different type.

- **writers-move-bins-while-readers-follow** (A)
  - Heading: 6.4 Concurrent hash map
  - Idea: Writers help move bins into the larger table, and readers follow markers left in bins that have moved.
  - Rests on: "The JDK instead resizes incrementally: threads that touch the map during a resize help move bins, and moved bins hold a forwarding node."
  - Steps: 1. Place the larger table beside the old one. 2. Move a bin into the larger table and leave a forwarding marker. 3. Send two writers to the marked bin. 4. Have the writers help move separate bins. 5. Send a reader to the old bin and follow the marker to its new location while the moves continue.
  - Numbers: Two tables during resize. Two writers and one reader are example actors.
  - Nearest: `rehash-one-bucket-per-command`. Two writers move bins in parallel while a reader follows a marker into the new table.

**Page faults**

- “The nine concurrency problems interviewers actually set” conflicts with the table's ten rows. The catalogue lists nine and the table adds Print in Order, which also brings the LeetCode count to five.
- “The invariant: `fooTurn.permits + barTurn.permits == 1` between operations.” After `acquire()` and before the other semaphore's `release()`, both counts are zero. The running thread holds the permit.
- “If each thread released its own permit after `await()`, a fast H from the next molecule could be admitted while a slow O from this molecule is still printing, and the output groups interleave.” Both callbacks run before `await()`. All three prints finish before any thread returns from the barrier.
- “Storing a `CompletableFuture` makes the first caller start the load and every concurrent caller for that key wait on the same future: single-flight, so 40 callers make 1 API call.” After 500 ms, a waiter can remove the future while its load is still running. The next caller can start a second load for the same key.

## concurrency_patterns/CoordinationPatterns.md
**Clips**

- **failed-key-stays-in-the-ready-set** (A)
  - Heading: 14. Case Study: Replacing a Hand-Written NIO Server and Its Shutdown Bug
  - Idea: A failed socket's key stays in the selected set and goes back to its handler on later passes.
  - Rests on: "The selector loop never removed keys from `selectedKeys()` on one error path, so a failed key was redispatched forever."
  - Steps: 1. Send a ready key from the selector to the set. 2. Send it to a handler that fails. 3. Leave the key in the set. 4. Add another ready key on the next pass and send the old key through again. 5. Replay with removal during iteration so the old key leaves before the handler runs.
  - Numbers: One failed key and one later ready key illustrate the error path. The case study reports 100% CPU use on the selector thread.
  - Nearest: `one-bad-record-stops-the-shard`. The socket key stays in a ready set and gets dispatched again when the loop handles later events.

- **readiness-sends-a-notice-completion-sends-data** (A)
  - Heading: 6.6 Proactor
  - Idea: A Reactor wakes the handler to read the bytes, while a Proactor hands the handler a buffer the OS has already filled.
  - Rests on: "In a Proactor the application starts the operation and the OS performs it."
  - Steps: 1. Bring the same bytes to two sockets. 2. On the Reactor side, send a ready notice to the handler while the bytes stay at the socket. 3. Have the handler read the bytes into its buffer. 4. On the Proactor side, send the read request and empty buffer to the OS. 5. Have the OS fill the buffer and send a completion notice. 6. Give the handler the filled buffer.
  - Numbers: One read per side for the comparison. The page gives no byte count.
  - Nearest: `one-receive-refills-its-slot`. This shows who moves the same bytes on each path, and where the handler waits.

**Page faults**

- “No lost work, resources released” conflicts with the shutdown example. `shutdownNow()` returns dropped tasks after the 25-second wait, and the page also gives an example of Kubernetes killing a process during its drain.

## concurrency_patterns/ProducerConsumer.md
**Clips**

- **put-and-take-pass-at-opposite-ends** (A)
  - Heading: Q: Why does LinkedBlockingQueue typically offer higher throughput than ArrayBlockingQueue?
  - Idea: Separate head and tail locks let a put and a take move items at the same time on one queue.
  - Rests on: "LinkedBlockingQueue uses two separate locks for head and tail, letting puts and takes proceed concurrently."
  - Steps: 1. Put several items in each queue. 2. Send a producer to the tail and a consumer to the head. 3. On the one-lock queue, stop the consumer while the producer adds an item. 4. Pass the lock to the consumer and take the head item. 5. On the two-lock queue, move the new item in and the head item out together.
  - Numbers: One lock for `ArrayBlockingQueue` and two for `LinkedBlockingQueue`, as stated on the page. One producer and one consumer show the overlap.
  - Nearest: `one-lock-becomes-ten`. The two locks let work overlap at opposite ends of the same queue.

**Page faults**

- “Producers don't wait for consumers” conflicts with “`put()` blocks the producer thread when full.”
- “Sizing by this rule means the worst case you can ever observe is the worst case you already agreed to.” The example assumes a sustained drain of 5,000 messages per second. If it drops to 2,500, the same 1,000 messages take 400 ms to drain, twice the budget.
- “`memory  worst-case heap = 1000 x 2048 bytes    = 2.05 MB   (bounded, by construction)`” counts 2,048,000 bytes of message data. The sum excludes queue storage and object overhead.
- Both `consume()` examples declare `void` and then use `return buffer.poll();`. A `void` method cannot return a value.

## concurrency_patterns/ReadWriteLock.md
**Clips**

- **failed-stamp-sends-the-reader-to-the-lock** (A)
  - Heading: Q: How does tryOptimisticRead() avoid acquiring a lock at all on the happy path?
  - Idea: A reader discards a pair read across a write, then takes the read lock to read both fields again.
  - Rests on: "It returns a stamp immediately without blocking; the reader validates the stamp afterward to detect a concurrent write."
  - Steps: 1. Send the reader past the lock with a stamp. 2. Copy the old `x` to the reader. 3. Let a writer take the write lock and replace both fields. 4. Copy the new `y` to the reader. 5. Reject the stamp and discard both copies. 6. Queue the reader at the lock until the writer leaves. 7. Copy both new fields under the read lock.
  - Numbers: Two fields from the code. One writer and one reader illustrate a failed validation.
  - Nearest: `odd-number-means-look-again`. After validation fails, this reader queues at a real read lock and holds it across both replacement reads.

**Page faults**

- “Read replicas implement Read-Write Lock at infrastructure scale: many replicas serve concurrent reads while a single primary processes writes.” These reads can overlap a primary write. The page defines the lock as “Allow multiple concurrent readers OR one exclusive writer, but never both simultaneously.”

## concurrency_patterns/ThreadPool.md
none

**Page faults**

- “For queue to handle peak: `queueSize ≥ peak_arrival_rate × acceptable_wait_time`” gives a lower bound, but it allows the page's 2,000-slot example, which takes 2.50 s to drain against a 250 ms budget. The page defines Little's Law in terms of averages. The full-queue calculation uses the drain rate.
- The factory guide says both `newFixedThreadPool()` and `newCachedThreadPool()` “hide the unbounded queue that the warning above calls out.” The table gives the cached pool a `SynchronousQueue` with no storage. Its thread count is unbounded.
- “First, if a core thread is available (fewer than `corePoolSize` are running), the task is assigned straight to a core thread.” The first check counts existing workers, including idle ones. With all core workers started, the executor offers the task to the queue and an idle worker can take it.

## concurrency_patterns/ThreadSafeSingleton.md
**Clips**

- **read-resolve-swaps-the-copy-for-the-original** (A)
  - Heading: Q: What does readResolve() do for a Serializable singleton, and why doesn't Enum need it?
  - Idea: `readResolve()` sends the caller back to the live singleton after deserialization builds a copy.
  - Rests on: "Implementing `protected Object readResolve() { return getInstance(); }` intercepts that process and substitutes the existing singleton, discarding the newly deserialized copy."
  - Steps: 1. Write the singleton to a stream and keep its live object in place. 2. Read the stream and build a second object. 3. Return that copy to the caller on the first run. 4. Replay the read with `readResolve()` and send the new copy aside. 5. Return a reference to the live object.
  - Numbers: One live singleton and one deserialized copy, as in the serialization example.
  - Nearest: `only-the-name-crosses-the-wall`. Here, the reader builds a temporary object and the hook swaps it out before returning to the caller.

- **two-literals-send-threads-to-one-lock** (A)
  - Heading: Mistake 2: Using String Interning as a Lock
  - Idea: Identical string literals in separate classes lead to one monitor, so an unrelated call has to wait.
  - Rests on: "String literals are interned (shared across the JVM), so any class using the same string literal will share the lock."
  - Steps: 1. Send each class's literal to the string pool. 2. Bring both references back from the same `String` object. 3. Let one thread enter its synchronized block. 4. Stop the other at the shared monitor. 5. Replay with one private lock per class and let both threads enter.
  - Numbers: Two classes and two threads illustrate the example. One shared monitor becomes two private monitors.
  - Nearest: `equal-strings-end-up-sharing-one-array`. Here, both references lead to the same lock, and one thread waits for the other.

**Page faults**

- The intuition says eager initialization creates the instance “at class loading, before threads start.” The eager section says “JVM initializes the static field when the class is initialized, on its first active use.” A running thread can trigger that use.
- “At system scale, a Singleton guarantees one instance per JVM process.” The Spring comparison says “Classic Singleton pattern means one instance per **JVM ClassLoader**.” A process can load the same class through more than one defining class loader.

## concurrency_patterns/concurrency_patterns.md
**Clips**

- **empty-queue-reports-full** (A)
  - Heading: 7. Real-World Examples
  - Idea: Tomcat reports a busy pool's empty queue as full so the executor starts another worker.
  - Rests on: "Its `TaskQueue` reports itself full until the pool reaches `maxThreads`, so Tomcat adds threads before it queues work."
  - Steps: 1. Send jobs to four workers in each pool. 2. Send a fifth job to each queue. 3. The JDK queue takes its job. 4. Tomcat's empty queue sends its job back to the executor, which starts a worker for it. 5. Keep sending jobs until Tomcat has eight busy workers. 6. Send the ninth job into Tomcat's queue.
  - Numbers: Four core workers, eight max, and 100 queue slots come from the JDK example. Use the same limits for the Tomcat illustration. The page gives Tomcat's default max as 200.
  - Nearest: `queue-fills-before-the-pool-grows`. Here the empty queue refuses work to make the pool grow first.
- **resize-turns-a-bucket-into-a-loop** (A)
  - Heading: Anti-patterns seen in code review
  - Idea: Two JDK 7 `HashMap` resizes can leave a bucket in a loop that traps a later lookup.
  - Rests on: "HashMap concurrent modification can cause an infinite loop in JDK 7 (a real production incident pattern)."
  - Steps: 1. Put A and B in one bucket, with A pointing to B. 2. Writer 1 steps onto A, saves B as next, and pauses. 3. Writer 2 moves the entries into its new bucket, reversing the link to B → A. 4. Writer 1 resumes and moves A, then B, then A again. 5. Its published bucket now points A → B → A. 6. A lookup for a missing key in that bucket goes round and round.
  - Numbers: Two writers and two entries form the example. The page identifies JDK 7.
  - Nearest: `writers-move-bins-while-readers-follow`. Here the writers reuse the same links and leave a cycle that the reader cannot exit.

**Page faults**

- "After 8 minutes it held about 86,000 requests of roughly 50 KB each, which is about 4.3 GB." `(300 - 120) × 480 = 86,400`. The queue alone uses about 4.32 GB, above the stated 4 GB heap limit. With 1.5 GB already in use, 2.5 GB of headroom lasts about 4 minutes 38 seconds at that rate.
- "A bound turns it into a rejection that the caller can handle." The same page shows `BlockingQueue.put()` waiting when full and `CallerRunsPolicy` running the task on the caller.
- "Every concurrency bug is one of three kinds." The page also gives a pool deadlock where every worker waits for work queued in the same pool. It needs no atomicity, visibility, or ordering bug.

## concurrency_patterns/modern_java_concurrency.md
**Clips**

- **inner-race-stops-at-its-scope** (A)
  - Heading: 6.2 Racing instead of waiting for all
  - Idea: A winning replica cancels its rival inside `priceOrder`, while the outer scope still waits for its other result.
  - Rests on: "`Joiner.anySuccessfulOrThrow()` returns the first success and cancels every other fork, the structured version of "hedge the request across two replicas"."
  - Steps: 1. Fork two tasks inside the outer scope. 2. Split `priceOrder` into two replica calls inside its own scope. 3. Send the first successful reply back to the inner scope. 4. Send cancellation down to the losing call and wait for it to exit. 5. Pass the quote up to the outer scope. 6. Let the other top-level result arrive, then release the combined response.
  - Numbers: Two top-level forks in the scope-tree example in §5. Two replicas in §6.2.
  - Nearest: `one-call-fails-the-others-keep-running`. Here success cancels work inside one branch while its outer sibling keeps running and must return a result.

**Page faults**

- "The pool's 64-thread ceiling caps concurrent requests regardless of how much idle capacity the downstream services actually have, `TENANT_ID.remove()` is a correctness-critical line that is easy to lose in a refactor, and a failed `quoteF` leaves the other two futures running to completion for no reason." The limit is 64 running subtasks, with 200 more slots in the queue. The handler reads `userF` and `ordersF` before `quoteF`, so both have finished when it observes a quote failure. The handler also sets `TENANT_ID` on the caller thread, which does not pass an ordinary `ThreadLocal` to the pool workers.
- "Cancellation and completion both flow bottom-up through this tree; nothing outlives its enclosing `try` block." The race in §6.2 sends cancellation from the scope down to the losing fork.

## creational/abstract_factory/abstract_factory.md
**Clips**

- **one-factory-supplies-fitting-parts** (A)
  - Heading: The Scenario
  - Idea: Separate calls to one factory produce database parts that fit together.
  - Rests on: "Mixing a MySQL Connection with a PostgreSQL Command will fail at runtime."
  - Steps: 1. Move a MySQL connection from one source to the client. 2. Move a PostgreSQL command from another source to the same client. 3. Bring the command to the connection and show it fail to attach. 4. Replay with both requests going to one factory. 5. Return a matching connection and command on separate calls. 6. Attach the command and send it through the connection.
  - Numbers: Two driver families and two of the three product types in the database scenario.
  - Nearest: `base-and-adapters-swap-as-one`. Here separate creation calls yield parts that later meet and must fit.

**Page faults**

- "Abstract Factory enforces product family consistency at the type system level." `CloudStorageFactory` returns plain `ObjectStorage`, `MetadataStore`, and `AuditSink` interfaces. A factory that returns S3 storage and Firestore metadata still satisfies those signatures.
- "Swapping the factory object swaps the entire product family atomically." `NotificationService` saves three products in `final` fields at construction. Selecting another factory changes what a later service instance receives. The existing instance keeps its products.

## creational/builder/builder.md
none

**Page faults**

- "With 8 optional toppings, you'd need dozens of overloads." One overload per topping set would require `2^8 = 256` combinations. Sets with the same parameter types also have the same Java signature.
- "`build()` is the sole place that validates and constructs the immutable `Product`." The `Pizza.Builder` and `OrderEvent.Builder` constructors validate required inputs before `build()` runs.
- "A single Builder instance cannot be reused to build two different Products without resetting all optional fields." The `Pizza.Builder` can build with `extraCheese(true)`, then build with `extraCheese(false)` while keeping its other options.

## creational/creational.md
none

**Page faults**

- "Ensure a class has only one instance globally" conflicts with "A `static` instance is one per class loader, not one per JVM."
- "explicit deep copy" describes `new ArrayList<>(other.params)`. The same page says `new ArrayList<>(other.items)` copies references. A mutable element remains shared by both lists.
- "Spring uses four of the five inside the container:" The table lists Factory Method and Singleton inside the container. It marks Prototype as "name only" and lists Builder on HTTP client APIs.

## creational/factory_method/factory_method.md
none

**Page faults**

- "HikariCP only invokes it when the pool of 10 connections is exhausted" conflicts with the preceding claim that "the factory is called only on pool growth". If all 10 slots are in use at the configured limit, the pool has no room to grow.
- "`@Bean` methods on `@Configuration` classes ARE factory methods" is presented as a GoF example. The page also says "Factory Method requires subclassing the Creator, which may not be possible with final classes or third-party libraries." Registering a bean through a separate `@TestConfiguration` class does not override a Creator method by subclassing.

## creational/prototype/prototype.md
**Clips**

- **archers-skip-the-load-queue** (A)
  - Heading: Production Scenario: Game Engine Entity Prefab System (Java Game Server, 500 enemy spawns/sec)
  - Idea: One archer pays the setup cost, then each clone gets its own AI and physics state while using the same sprite atlas.
  - Rests on: "The 40 ms sprite/AI/DB cost is paid once per entity type at startup; every one of the 500 archer spawns/sec afterward is a sub-microsecond `getClone()` off the registry, never touching disk, AI compilation, or the database again."
  - Steps: 1. Spawn requests queue at disk, script compile, and database stations. 2. Rewind and send one archer through those stations to the registry. 3. Route the spawn requests straight to the registry. 4. Split AI and physics copies into each departing archer. 5. Keep their sprite links on the one atlas as the archers fan out.
  - Numbers: 500 spawns. The scenario gives 20 + 10 + 10 = 40 ms per setup, or 20 s for 500 setups. The stated clone cost adds less than 0.5 ms for 500 clones.
  - Nearest: `copy-keeps-the-number-and-shares-the-list`. Here requests skip three setup stations and leave with separate mutable parts and one shared asset.

- **one-clone-closes-the-other-socket** (A)
  - Heading: When NOT to Use
  - Idea: Two copies hold the same socket, so closing it from one copy cuts off the other.
  - Rests on: "Two copies end up sharing or double-closing it."
  - Steps: 1. A client opens a socket to the server. 2. A copy leaves with a link to the same socket. 3. Traffic from both clients passes through it. 4. The first client closes it. 5. The second client's next message hits the closed socket. 6. Replay with each client opening its own socket so the second message reaches the server.
  - Numbers: Two copies and one shared resource in the warning. The replay uses one socket per client.
  - Nearest: `snapshot-shares-the-live-list`. Here a close cuts off traffic from another owner.

**Page faults**

- "Creating 500 enemy units by constructing each from scratch = 25 seconds of loading." The sprite loads alone cost 500 × 50 ms = 25 s. The physics lookups and behavior tree compilation add time.
- "With Prototype: load once (40ms total), clone 500 times (< 1 microsecond each) = 40ms total." The stated cost is 40 ms plus clone time. The total rounds to 40 ms and is less than 40.5 ms.
- "Recursively copies all nested objects." The sample `deepClone()` shares the mutable `spriteAtlas` array through `this.spriteAtlas = other.spriteAtlas`.
- "or a shared root is reachable from multiple paths" does not imply infinite recursion. Two items can point to the same `PriceRule` with no path back. The example needs the rule's back-references to form a cycle.
- "Compiles unchanged on the Java 17, 21, and 25 LTS releases." `GameEntity` declares `@Override` on `deepClone()` without implementing `EntityPrototype`. The snippet also calls the omitted `BehaviorTree.compile()` and `PhysicsBody.fromDatabase()` methods.

## creational/singleton/singleton.md
none

**Page faults**

- "A JVM Singleton only guarantees one instance per process." The class loader pitfall says two loaders in one JVM can each load the class and create an instance.
- "If the Singleton implements `Serializable`, deserialization creates a new instance, defeating the pattern." The enum example on the same page preserves the instance without `readResolve()`.
- "The lock-free forms (enum, holder idiom, or DCL with `volatile`) cost a plain field read, so at the same rate their overhead is negligible." The table gives DCL a volatile read on every call.

## dependency_injection_and_testability/dependency_injection_and_testability.md
**Clips**

- **the-balance-read-waits-for-the-expiry-check** (A)
  - Heading: 6.6 Functional core, imperative shell
  - Idea: Split the pure decision in two so the shell reads the balance only when the order passes the expiry check.
  - Rests on: "When the decision itself determines what to read next (read A, and only if A says so read B), the pattern either reads B eagerly, splits the core into two steps with the shell in between, or falls back to injecting a port."
  - Steps: 1. The eager shell fetches an order and its balance. 2. Both reach the core, which rejects the expired order and leaves the balance unused. 3. Replay with the shell sending only the order and time. 4. The expired order goes to rejection. 5. A valid order sends a balance request from the core back to the shell. 6. The shell fetches the balance, passes it to the core, and takes the charge decision to the gateway.
  - Numbers: Two reads in the eager example, order and balance. The expired path skips the balance read. Time comes from the clock in both paths.
  - Nearest: `second-query-needs-first-answer`. Here a pure decision sends a request back to the shell or ends the flow before the second read.

**Page faults**

- "`OrderProcessor` looks unremarkable and is completely untestable without a live database, a live clock, and stdout capture:" The code has no database call. The shown test asserts the return value and does not read the log.
- Section 4.1 declares `void charge(String orderId, long amountCents);`. Section 14 assigns its result with `boolean charged = gateway.charge(orderId, amountCents);`. The declared method returns no value.
- "Compare §12's question on mock-heavy suites:" There is no §12. The constructor injection table also points to §12 Q20.

## design_principles/Composition_over_Inheritance.md
**Clips**

- **the-bus-keeps-the-inner-listener** (A)
  - Heading: 10. Common Pitfalls
  - Idea: A listener registers itself before it is wrapped, so bus events take the saved route straight to the inner listener.
  - Rests on: "Events then went to the inner object directly and bypassed the wrapper's logging and rate limiting."
  - Steps: 1. The inner listener sends its own reference to the bus. 2. A wrapper closes around the listener. 3. An event follows the saved reference inside and leaves the wrapper's log empty. 4. Replay with the wrapper registered. 5. The event crosses logging and rate limiting before it reaches the listener.
  - Numbers: One bus, one listener, and one wrapper from the example.
  - Nearest: `self-call-skips-the-proxy`. Here the outside sender uses a reference that the inner listener gave it.

- **the-default-method-stops-at-the-wrapper** (A)
  - Heading: 10. Common Pitfalls
  - Idea: A new interface default runs on a forwarding wrapper and leaves the delegate's override idle.
  - Rests on: "The wrapper inherited the default instead of forwarding to the wrapped object, so the wrapped object's own override never ran."
  - Steps: 1. An old call crosses the wrapper to the delegate. 2. A new default method arrives from the interface while the delegate gets its own override. 3. A caller sends the new call to the wrapper. 4. The call reaches the inherited default and returns from there. 5. Add forwarding for the new method and replay the call through to the override.
  - Numbers: The interface starts with 30 methods and gains one, as stated in the pitfall.
  - Nearest: `base-stops-calling-the-override`. Here an added default gives the wrapper a place to finish a new call before it reaches the delegate.

**Page faults**

- "Structure is flat." The Java I/O example composes `DataInputStream` over `GZIPInputStream` over `BufferedInputStream` over `FileInputStream`.

## design_principles/DRY.md
**Clips**

- **the-report-reads-the-discount-that-was-charged** (A)
  - Heading: 14. Case Study: Premium Discount Rule Copied into Four Services
  - Idea: The pricing service saves the discount on the order, so the report can read the amount used at checkout after the cap changes.
  - Rests on: "The pricing service writes the computed `discount` on each order, and the report reads that field instead of computing it again."
  - Steps: 1. An order passes the old cap and enters the ledger with a discount of 50. 2. The cap moves to 75 and a second order enters with a discount of 75. 3. The old report pulls both order totals through its own cap and counts 50 twice. 4. Replay with the report pulling the saved discounts from the orders. 5. The 50 and 75 join in the report and match the ledger.
  - Numbers: The page gives 10% and caps of 50 and 75. Two example orders of 1,000 each qualify for both caps. The old report totals 100. The ledger and the fixed report total 125.
  - Nearest: `fix-reaches-one-copy-of-three`. Here the amount travels with the order, so the report stops making the decision itself.

**Page faults**

- "The same constant, schema field or configuration value appears in more than one file." The page also says, "Two identical lines that encode two different decisions are not duplicates." A matching value alone does not establish a shared rule.
- "Consistent behavior guaranteed by design." The shared-library example leaves one service on the old version and explicitly says two price rules ran in production at the same time.

## design_principles/GRASP.md
**Clips**

- **swapped-ids-send-money-backwards** (A)
  - Heading: 10. Common Pitfalls
  - Idea: Two raw account IDs can trade places and reverse a transfer, while distinct sender and recipient types stop the swapped call at build time.
  - Rests on: "`new Transfer(fromAccountId, toAccountId, amount)` with both IDs as `long`; a swapped call compiles and moves money the wrong way."
  - Steps: 1. A transfer slip points from account A to B. 2. The two raw IDs cross as they enter the constructor. 3. The call passes the build and money moves from B to A. 4. Replay with distinct sender and recipient types. 5. The swapped IDs stop at the build and the money stays put.
  - Numbers: Two account IDs of type `long` in the example. The page gives no amount.
  - Nearest: `same-number-two-meanings`. Here valid IDs trade positions and reverse the direction of payment.

**Page faults**

- "Change coupling is the practical detector for dynamic connascence: two files in different modules that change in the same commit 80% of the time share meaning or algorithm even if neither imports the other." The table classifies meaning and algorithm as static. The 80% rate shows that edits occur together and does not identify what the files share.
- "The vehicle-type `if` chain became a `sealed interface Vehicle permits Car, Motorcycle, Truck` with a `multiplier()` per type; adding `ElectricCar` was one new record and a compile error in each exhaustive `switch`." The explicit `permits` list also needs an edit before `ElectricCar` can implement `Vehicle`.

## design_principles/KISS.md
none

**Page faults**

- "Same behavior." The original lookup signature returns `T`. The replacement returns `Optional<User>`, so callers handle a different return contract.

## design_principles/LawOfDemeter.md
**Clips**

- **each-object-makes-its-own-call** (A)
  - Heading: Compliant Example
  - Idea: The service asks `Order` for the city, and each object makes the next call through its own direct link.
  - Rests on: "Now `OrderService` only knows about `Order`."
  - Steps: 1. The service asks `Order` for its `Customer`, which comes back to the service. 2. The service asks `Customer` for its `Address`, which also comes back. 3. The service calls `Address` and gets the city. 4. Replay with the service sending one request to `Order`. 5. `Order` calls `Customer`, which calls `Address`. 6. The city alone comes back up to the service.
  - Numbers: Four classes from the example. The service makes three calls in the first path and one in the second.
  - Nearest: `old-request-climbs-the-chain-and-the-answer-walks-back`. Here the return of each intermediate object shows who makes the next call, then the same lookup runs through local links.

- **the-gift-label-follows-the-order** (A)
  - Heading: 14. Case Study: Shipping Label Code Coupled to the Customer Graph
  - Idea: The order carries the gift address from checkout, so the label follows the gift to its recipient.
  - Rests on: "`Order` got a `shippingAddress()` method that returns an `Address` value captured at checkout and owned by the order."
  - Steps: 1. Checkout shows the buyer's home and the gift recipient's address. 2. The old printer walks from the order through the buyer to the home address. 3. The label sends the parcel toward the buyer's home. 4. Replay with checkout saving the gift address on the order. 5. That address goes from the order to the printer, and the parcel goes to the recipient.
  - Numbers: Two addresses in the gift example. The case study reports 63 chain sites, two missed sites, and nine calls to `order.shippingAddress()` after the fix.
  - Nearest: `fix-reaches-one-copy-of-three`. Here the parcel's destination depends on which object owns the address.

**Page faults**

- "Each call returns `this` (the builder)." The shown chain ends in `.build()`, whose result is assigned to `User user`. The setters return the builder.

## design_principles/PrinciplesBeyondSolid.md
**Clips**

- **debug-takes-the-next-ticket** (A)
  - Heading: 10. Common Pitfalls
  - Idea: A debug read takes an invoice number from the same counter that issues invoices.
  - Rests on: "Enabling DEBUG logging, which called it inside a log statement, skipped every second invoice number for a day and broke the gapless numbering an auditor required."
  - Steps: 1. The counter offers ticket 1. 2. The debug call pulls it into the log. 3. The invoice call takes ticket 2. 4. The log takes 3 and the next invoice gets 4. 5. With `peekNextTicket()`, a copy goes to the log and the original goes to the invoice.
  - Numbers: The counter starts at 1 in §6.2. One debug read before each issue sends 1 and 3 to the log and 2 and 4 to invoices.
  - Nearest: `number-is-gone-after-rollback`. Here the debug read takes the ticket before the invoice call starts.

- **a-trailing-comma-becomes-required** (A)
  - Heading: 6.4 Postel's Law and its reassessment
  - Idea: A receiver accepts malformed JSON, senders keep producing it, and a second receiver has to copy the workaround.
  - Rests on: "RFC 9413 (Thomson and Schinazi, IAB, June 2023) records the cost of reading it too generously: lenient receivers let senders ship malformed data, the malformations become de facto requirements that every new implementation must copy, and the protocol's real specification drifts away from its written one."
  - Steps: 1. A sender puts a trailing comma before the closing brace. 2. The first receiver drops the comma and passes the payload. 3. More payloads with the comma follow. 4. The same payload hits a new receiver and bounces back. 5. The comma-dropping step moves into the new receiver, and the payload passes.
  - Numbers: One trailing comma from the page's JSON example. Two receivers show what happens when a new implementation joins.
  - Nearest: `old-reader-steps-over-the-new-field`. Here a syntax workaround spreads from one receiver to another because senders depend on it.

**Page faults**

- "A connection modelled as one class with a status enum and nullable fields admits dozens of combinations; only three are legal:" The table gives 1 + 2 + 2 = 5 legal combinations across three states.
- `"1,234.50" becomes 1.2345` The replacement produces `1.234.50`. `Double.parseDouble` throws before rounding.
- "A `Captured` without an `authCode` cannot exist, so no code checks for it." The record accepts `null` for `authCode`. The connection records also accept `null` for required fields through their shown constructors.
- "14. Case Study: The Shipment Table That Allowed 43 Impossible States" The case has five statuses and eight nullable columns, for 5 × 2⁸ = 1,280 status and null combinations. `SHIPPED` with missing tracking alone gives 2⁷ = 128 invalid combinations. The figure 43 comes from the connection example.
- "A report of "delivered in under one hour" turned out to be shipments with `deliveredAt` set and `shippedAt` null, defaulting to the epoch in the report's arithmetic." Subtracting the epoch from a delivery timestamp decades later gives decades of elapsed time.

## design_principles/ProgramToInterface.md
none

## design_principles/YAGNI.md
**Clips**

- **billing-cutoffs-go-around-the-engine** (A)
  - Heading: 14. Case Study: Tenant Configuration Engine Built Before the Second Tenant
  - Idea: Two of the first three real override requests need code outside the engine built to handle them.
  - Rests on: "The engine could not express two of them (billing cut-off times that depend on the tenant's time zone), so those were written as code anyway."
  - Steps: 1. Four engineers build a rack for 200 settings. 2. The rack waits for the second tenant. 3. Three override cards arrive and one goes into the rack. 4. Two cards with time-zone clocks bounce out and take a side path into code. 5. The team removes the rack and puts a 12-column table in its place.
  - Numbers: Four engineers and three months to build. The second tenant signs nine months later. Three overrides, two outside the engine, and 12 replacement columns. All figures come from the case study.
  - Nearest: `merged-tax-function-grows-flags`. Here the first real requests arrive after the engine is built, and two have to go around it.

- **scattered-fields-join-back-into-a-row** (A)
  - Heading: 10. Common Pitfalls
  - Idea: A report gathers fields stored on separate rows by joining the same table to itself.
  - Rests on: "Every query needed several self-joins, and reports ran about 20 times slower than the same reports over plain columns."
  - Steps: 1. Three fields for one entity land on separate rows in one table. 2. Three scans each pull out one field. 3. Two joins match the entity IDs and assemble the report row. 4. In the plain-column layout, one row carries all three fields straight to the report.
  - Numbers: Three fields and two joins are illustrative. The page reports about 20 times slower.
  - Nearest: `join-doubles-the-revenue`. Here joins assemble one row from scattered fields without multiplying the output.

**Page faults**

- "If the guess is wrong, you pay all four." The page gives two ways the guess can be wrong. The "need never comes" row has no repair cost. Repair applies when the need arrives in a different shape.

## design_principles/design_principles.md
**Clips**

- **a-side-door-puts-the-newest-item-last** (A)
  - Heading: Composition over Inheritance — Stack Example
  - Idea: An inherited list method lets a caller insert the newest item under the stack, so it comes out last.
  - Rests on: "BrokenStack inherits Vector's entire public surface (solid triangle), so callers can still call `add(0, item)` and bypass stack discipline."
  - Steps: 1. Push A, then B, onto the top. 2. Slide C in at index 0 below A. 3. Pop B, A, then C. 4. Try the same side entry on `FixedStack` and stop at its interface. 5. Push C onto the top and pop C, B, then A.
  - Numbers: Index 0 comes from `add(0, item)`. A, B, and C are sample items.
  - Nearest: `setter-allows-illegal-order`. Here an inherited operation puts the newest item at the opposite end from `pop()`.

**Page faults**

- "YAGNI wins at the first duplication; DRY wins at the third." Section 9 gives the test as "whether one rule change must reach both copies". A third copy can still belong to a separate rule.

## oop_and_uml_foundations/oop_and_uml_foundations.md
none

**Page faults**

- "Every relationship type from §4 appears exactly once: composition (`Hotel`/`Room`, rooms don't survive the hotel record), plain association (`Booking`/`Room` and `Booking`/`Guest`, neither side owns the other's lifecycle), dependency (`Booking`/`PaymentGateway`, called through an interface with no stored field), and realization (`StripeGateway`/`RazorpayGateway` implementing `PaymentGateway`)." Section 4 lists six types. The example uses four, with two associations and two realizations. Aggregation and generalization are absent.

## pattern_comparisons/Adapter_vs_Bridge_vs_Facade.md
**Clips**

- **theater-starts-from-one-button** (A)
  - Heading: Facade — Home theater system
  - Idea: One button starts an ordered sequence across four devices, and a second control can still reach the amplifier directly.
  - Rests on: "One `watchMovie("Inception")` call fans out to seven calls across four subsystem objects, in an order `Client` never has to know."
  - Steps: 1. The client sends one call to the facade. 2. A call goes to the lights and dims them. 3. Two calls start the projector and set widescreen mode. 4. Two calls start the amplifier and set its volume. 5. Two calls start the DVD player and play the movie. 6. A separate volume call goes straight from the client to the amplifier.
  - Numbers: One client call. The code makes 1 + 2 + 2 + 2 = 7 device calls across four devices.
  - Nearest: `four-calls-or-one-page-call`. Here the calls start devices in order, and the client can still adjust one device directly.

**Page faults**

- "Each problem statement maps to exactly one pattern." The page gives a combined solution in which a Facade uses Adapters to offer one entry point over incompatible subsystems.

## pattern_comparisons/ChainOfResponsibility_vs_Command.md
**Clips**

- **the-chain-sends-a-command-back** (A)
  - Heading: Can They Work Together?
  - Idea: A ticket travels down the chain, and a command travels back for the orchestrator to execute and store for undo.
  - Rests on: "Use **CoR to route** the request to the right handler, then use a **Command to execute** the action in an undoable, loggable way."
  - Steps: 1. A severity-1 ticket reaches `AutomatedRouter`, which sends back an auto-resolve command. 2. A severity-3 ticket passes through `AutomatedRouter` to `HumanRouter`. 3. An assignment command goes back along the chain to the orchestrator. 4. The orchestrator executes it, and the ticket enters the agent queue. 5. The command moves onto `auditLog`. 6. Rollback pops the command and calls its `undo()`.
  - Numbers: Severity 1 matches the first router. Severity 3 comes from the support example and reaches the second router in the combined code.
  - Nearest: `request-falls-off-the-end`. Here the chain sends back work that the caller executes and stores.

**Page faults**

- "`AutomatedRouter` either resolves the ticket itself (severity 1) or delegates down the chain to `HumanRouter`; either way `SupportOrchestrator` only ever calls `execute()` on whatever `Command` comes back, then logs it so `rollbackLast()` can undo it later." The router constructs the command. The orchestrator executes it and also calls `undo()` on rollback.
- "In Command, execute() is always called (eventually)." A command can stay in a queue or be discarded before execution.
- "A Command is a serializable object capturing exactly what happened, while a CoR request is transient input." The shown commands hold live receiver references and have no serialization contract. A queued command can also describe work that has yet to happen.

## pattern_comparisons/Command_vs_Strategy.md
**Clips**

- **two-input-orders-leave-the-same-history** (A)
  - Heading: Interview Questions with Answers
  - Idea: Two different input orders leave the same sorted array and the same strategy entry, so undo needs the saved input.
  - Rests on: "`SortStrategy.sort(data)` is stateless: it rearranges the array and keeps nothing, so a stack of strategies can only replay "QuickSort ran here" and has no prior order to restore."
  - Steps: 1. Send the sample array to quicksort in one lane and its sorted form to quicksort in another. 2. Watch the first lane's values move until both lanes match. 3. Push the same strategy card onto both history stacks. 4. Pop the cards and show that neither carries the old order. 5. Replay with `SortCommand` and copy each input into its own backup before sorting. 6. Send each backup into its array on undo.
  - Numbers: The demo starts with `5, 3, 8, 1, 9, 2`. Sorting gives `1, 2, 3, 5, 8, 9`, which is also the input to the demo's second sort.
  - Nearest: `snapshot-shares-the-live-list`. Here two different inputs leave identical history entries because the stack only keeps the algorithm.

**Page faults**

- "Strategy is stateless and interchangeable." The page later says "A Strategy is usually stateless." The interface allows implementations to keep state.
- "Once a Context needs a history, the objects it stores have become Commands, and the class should be renamed and reshaped as an Invoker that orchestrates a sequence of reversible operations." The same answer shows that pushing a `SortStrategy` onto a stack leaves it without the receiver state needed for undo.

## pattern_comparisons/Composite_vs_Decorator.md
**Clips**

- **one-branch-logs-its-size-request** (A)
  - Heading: Interview Questions with Answers
  - Idea: A wrapper sends a log entry from one branch while both branches still return sizes to the same parent.
  - Rests on: "Wrap an individual Composite node in a Decorator to add behavior like logging to just that node, without touching the tree structure."
  - Steps: 1. Slide `LoggedComponent` between `project` and `confidential`. 2. Send a size request from `project` down both branches. 3. Send a log slip from the wrapper to the log and pass the request to `confidential`. 4. Send the size from `salaries.csv` back through the wrapper. 5. Send the size from `README.md` straight to `project`. 6. Join the two sizes at `project`.
  - Numbers: The example gives `salaries.csv` 4096 bytes and `README.md` 1024 bytes. The total is 5120 bytes.
  - Nearest: `value-climbs-the-tree`. Here one branch also sends a log slip sideways at its wrapper.

**Page faults**

- "The structural difference: Composite nodes have *multiple* children; Decorator wrappers have exactly *one* wrapped component." A `Directory` starts with an empty list, and `confidential` has one child.

## pattern_comparisons/DecisionFlowchart.md
none

**Page faults**

- The Abstract Factory row lists "Cheap addition of product types, in exchange for cheap addition of families" under what you lose. Below, the page says "**Abstract Factory** makes adding a family cheap and adding a product type expensive".
- The Visitor row lists "Cheap addition of element types, in exchange for cheap addition of operations" under what you lose. Below, the page says "**Visitor** makes adding an operation cheap and adding an element type expensive."

## pattern_comparisons/Decorator_vs_Proxy.md
none

**Page faults**

- "A Virtual Proxy can avoid expensive work entirely if never used, while a Decorator's added behavior always runs at wrap time." The coffee constructors store the wrapped object. The topping text and cost are added when `getDescription()` and `getCost()` run.

## pattern_comparisons/Factory_vs_AbstractFactory_vs_Builder.md
**Clips**

- **one-recipe-builds-two-houses** (A)
  - Heading: Intuition
  - Idea: The same director sends the same build steps to two builders, which assemble different houses.
  - Rests on: "Builder's hallmark is the optional step-by-step configuration that culminates in a `build()` call."
  - Steps: 1. Send the same wall step from the director to both builders. 2. Move each builder's wall set onto its own base. 3. Send the same roof step to both builders. 4. Move each builder's roof onto its walls. 5. Send `build()` to both builders and move the two finished houses out to the client.
  - Numbers: The page gives two outcomes, a simple house and a mansion. Walls and roof are illustrative steps.
  - Nearest: `one-factory-supplies-fitting-parts`. Here the same ordered calls assemble one product per builder before either product leaves.

**Page faults**

- "Abstract Factory picks which family of document components to use; Builder assembles one document from those components step by step." The example's `DocumentFactory.createBuilder(DocumentType.PDF)` selects one builder. It shows no factory calls that produce a family of document components.

## pattern_comparisons/InterviewQuestions.md
**Clips**

- **one-event-copy-drops-one-gets-through** (A)
  - Heading: Medium Questions
  - Idea: Separate observer inboxes let the fast observer get an event even when the slow observer's full inbox drops its copy.
  - Rests on: "Provides back-pressure by bounding queue size (drop or block on overflow)."
  - Steps: 1. Split the first event into two copies and send one to each observer. 2. Let the fast observer finish while the slow observer still holds its copy. 3. Split the second event and leave one copy waiting in the slow inbox while the fast observer finishes its copy. 4. Split the third event and let its slow copy fall at the full inbox. 5. Send its fast copy through the empty inbox to the fast observer.
  - Numbers: Two observers, one waiting slot per inbox, and three events are illustrative. The page supplies the drop policy.
  - Nearest: `slow-subscriber-holds-the-payment`. Here each event splits into copies, and only the copy headed to the full inbox drops.

**Page faults**

- "[Medium Questions (20)](#medium-questions)" lists 20 questions. The section has 18.
- "Follow-up: What are the downsides? (Memory leaks from unregistered observers, notification storms, unpredictable ordering.)" The slow-observer answer identifies observers that "forget to unregister" as the leak risk.
- "Factory Method: `resolve(Class<T> type)` is a factory method that looks up the registered factory and calls it." The design uses a supplier registry. The page defines Factory Method as letting subclasses decide which class to instantiate.

## pattern_comparisons/Observer_vs_Mediator.md
**Clips**

- **same-hub-two-kinds-of-message** (A)
  - Heading: Interview Questions with Answers
  - Idea: An event bus copies an input event to its subscribers, while the login mediator reads both fields and sends the button its own instruction.
  - Rests on: "A bus only fans an event out by type and does not decide what any subscriber does."
  - Steps: 1. Send a username change into each hub. 2. Split the bus event into identical copies and send them to two registered listeners. 3. Send reads from `LoginDialog` to both fields, bring back the filled username and empty password, and send a disable instruction to the button. 4. Send a password change into both hubs and split the bus event again. 5. Bring both filled values back to `LoginDialog` and send an enable instruction to the button.
  - Numbers: Two fields and one button come from `LoginDialog`. Two bus listeners are illustrative.
  - Nearest: `seventh-peer-adds-one-link`. Here the same hub shape carries copies in one case and gathers field values to issue a targeted instruction in the other.

**Page faults**

- "Mediator avoids this by centralizing all logic." The page later shows a checkbox and a text field sending changes back through the mediator until the calls recurse.
- "Adding observers scales linearly with no shared bottleneck; adding components to a Mediator concentrates all new routing logic in one class." `notifyObservers()` calls observers in one loop, so a slow observer delays the ones after it.
- "Adjust session timeout based on checkbox state" describes the `rememberMe` branch. The branch only prints the checkbox state.

## pattern_comparisons/PatternCombinations.md
**Clips**

- **failed-call-skips-the-audit** (A)
  - Heading: 9. Proxy + Observer
  - Idea: The audit event leaves the proxy only after the target returns successfully.
  - Rests on: "Proxy intercepts method calls and fires Observer notifications as a side effect."
  - Steps: 1. A call travels from the client through the proxy to the target. 2. The result returns to the proxy. 3. The proxy sends an event to the audit log and the result to the client. 4. A second call follows the same route, but the target throws. 5. The exception travels back to the client. No event reaches the log.
  - Numbers: Use 2 calls and 1 observer. The code creates 1 event after a normal return and 0 when the target throws.
  - Nearest: `one-branch-logs-its-size-request` logs one tree branch. Here, two calls take the same route and the target's outcome determines which call reaches the log.

**Page faults**

- "Command + Memento gives you a full undo/redo stack." The example only implements undo. `undo()` pops a snapshot and saves nothing for redo.

## pattern_comparisons/Singleton_vs_DI_Container.md
**Clips**

- **two-bean-names-two-shared-instances** (A)
  - Heading: Interview Questions with Answers
  - Idea: A registry sends repeat requests for each bean name to the same instance, while a second name gets its own instance of the same class.
  - Rests on: "A `DataSource` class can back both a `primaryDataSource` bean and a `readOnlyDataSource` bean, each singleton-scoped, each a distinct instance the container constructed once and caches under its own name."
  - Steps: 1. Two bean definitions point to the same `DataSource` class. 2. The container builds one object for each definition and puts it in the named slot. 3. A lookup for `primaryDataSource` returns a reference from the first slot. 4. A lookup for `readOnlyDataSource` returns a reference from the second slot. 5. Repeat both lookups and trace each reference back to its original object.
  - Numbers: The page names 2 beans of 1 class. Show 2 lookups per name and 2 objects in total.
  - Nearest: `first-call-decides-the-client` sends requests for both providers to one static object. Here, repeated requests converge separately at two named slots in one container.

**Page faults**

- "The class is identical either way; only where the "there shall be one" decision lives has moved." The comparison gives the classic class a private constructor and the DI class a public constructor.
- "A classic `getInstance()` Singleton cannot be constructed any other way, ever, by design." The enum answer says reflection or deserialization can break a plain-class Singleton's uniqueness.
- "// The test supplies its own instance — no container, no file on disk" The test passes `fixtures/test-config.properties` to a constructor that opens it with `FileInputStream`.

## pattern_comparisons/Strategy_vs_State.md
**Clips**

- **forgotten-mode-swap-keeps-the-music-playing** (A)
  - Heading: Solution with Strategy (wrong fit — included for comparison)
  - Idea: Playback resumes, but the pause request still goes to the paused strategy when the client forgets to swap it.
  - Rests on: "A Strategy-based media player leaves the mode switch to the client: after `pressPlay()` on `PausedStrategy`, the player stays in `PausedStrategy` until the client remembers to call `setStrategy(new PlayingStrategy())`."
  - Steps: 1. Start two playheads in pause. 2. Send Play to both players and start both playheads. 3. Leave the strategy link pointing to `PausedStrategy` and show `PausedState` hand control to `PlayingState`. 4. Send Pause to both players. 5. The first Pause reaches `PausedStrategy` and the playhead keeps moving. The second reaches `PlayingState`, which stops the playhead and hands control back to `PausedState`.
  - Numbers: Show 2 players and the same 2 presses, Play then Pause. The missed swap comes from the media-player answer.
  - Nearest: `same-call-new-answer` shows a state swap redirecting the next coin. Here, the missing client swap sends Pause to the old handler while playback continues.

**Page faults**

- "If not, it's Strategy." This rule asks whether the current object triggers a transition to a sibling. The table also allows the Context to drive a State transition.

## pattern_comparisons/Template_vs_Strategy.md
none

**Page faults**

- "This hybrid keeps the pipeline structure locked (Template Method) while making each step independently replaceable (Strategy) — the best of both worlds." One `final` strategy supplies all three middle steps. The code has no way to replace one step or swap the strategy on a live processor.
- "By making the template method `final` and only the individual steps (`readData()`, `processData()`) abstract or overridable, the base class guarantees every subclass follows the same sequence: read, process, save." The example also lets `CsvDataProcessor` override `saveData()`.

## pattern_comparisons/Visitor_vs_PatternMatching.md
**Clips**

- **plugin-enters-but-has-no-visit-slot** (A)
  - Heading: The Expression Problem, Framed Honestly
  - Idea: An open interface admits a plugin type, but the classic visitor needs a matching method or a fallback to receive it.
  - Rests on: "In the classic GoF form the visitor interface names one `visitX` per element type, so a third party's new element has no `visitX` of its own to call from `accept()`; designs that must stay open add a generic fallback such as `visitOther(Element)` or use the Acyclic Visitor variant, which tests the visitor for a per-type interface with `instanceof`."
  - Steps: 1. Send `Literal` and `Add` through their matching visitor methods. 2. Send a plugin `Multiply` toward the sealed `Expr` declaration and stop it at `permits`. 3. Send a copy through the open `Expr` interface. 4. Trace `accept()` to the visitor interface, where there is no `visitMultiply()` method. 5. Add a `visitOther()` route and send the plugin element through it.
  - Numbers: The first examples have 2 types. Reuse `Multiply`, the page's third type, as the plugin.
  - Nearest: `new-case-falls-into-default` starts after a type joins the sealed list. This clip shows where an outside type stops and how an open visitor can receive it.

**Page faults**

- "Visitor's `accept()`/`visit()` double dispatch means any class, anywhere, including one you never wrote, can implement the element interface and plug into the existing visitor infrastructure." The expression-problem section says a new type has no matching `visitX()` in the classic interface and needs an extension mechanism.
- "The Java 21 floor covers reference types only: a `switch` on a `long`, `float`, `double`, or `boolean` selector, or a primitive type pattern that tests a narrowing conversion such as `case int i` on a `double`, still needs `--enable-preview` in JDK 27." The page later lists `byte`, `short`, `char`, and `int` as valid Java 21 selectors.
- "A visitor instance holds fields across the whole walk; a switch-based recursive function needs an explicit accumulator parameter threaded through every call." The page's own `eval()` adds results returned by its children. A node count can use the same flow and return `1 + count(left) + count(right)`.

## pattern_comparisons/pattern_comparisons.md
**Clips**

- **new-widget-pulls-both-factories-into-the-build** (A)
  - Heading: 10. Common Pitfalls
  - Idea: Adding a product to the factory interface sends a required change to every existing theme factory.
  - Rests on: "Every new widget edits every concrete factory."
  - Steps: 1. Send a button request through each theme factory and return two themed buttons. 2. Add a slider method to the shared factory interface. 3. Send the new requirement to both factories. 4. Add a slider implementation to the first factory and leave the build waiting on the second. 5. Add the second implementation and send a slider request down both paths.
  - Numbers: The page gives 2 themes and 1 new widget per sprint. Use a slider for the new widget. It takes 2 factory edits.
  - Nearest: `one-new-format-three-new-classes` shows new combinations adding classes. Here, the factory count stays at two and the new method forces edits to both existing factories.

**Page faults**

- "Two removed one (the Singleton and the event mesh), one replaced one (Strategy to State), and one only renamed a class." The table also replaces Observer with Mediator. It shows one pattern removal, two replacements, and one rename.

## refactoring/refactoring.md
**Clips**

- **payment-leaves-between-polls** (A)
  - Heading: Example 3: Polling → Observer
  - Idea: A payment lands between polls, while `markAsPaid()` sends the news to observers as soon as it runs.
  - Rests on: "Following §7 Example 3, each side effect became an `OrderObserver` implementation, registered once at startup."
  - Steps: 1. The old checker sends a query to the database and gets an empty result. 2. A payment reaches the order between ticks. 3. The payment waits on the polling side while its twin reaches `markAsPaid()` on the observer side. 4. Calls walk from the order to email, warehouse, and analytics in turn. 5. The old checker's next query leaves at the next tick.
  - Numbers: The code polls at 0 and 5 seconds. Put payment at 1 second to show a 4-second wait for the next query. The code shows three observers.
  - Nearest: `order-event-cuts-the-count-callback`. This clip shows payment waiting for the next scheduled query and three observers already receiving calls.

**Page faults**

- "`null` customerType silently returns `0.0` rather than throwing" conflicts with Example 1. Its first `customerType.equals("REGULAR")` call throws on `null`.
- "Artificial 5-second delay before action" gives the poll interval as the delay. Payment 1 second after a tick waits 4 seconds for the next poll. If `findPendingOrders()` returns only `PENDING` rows, the loop also misses `PAID` rows entirely.
- "A refactoring changes structure, never observable output." Example 4 changes both log messages. Section 10 itself names log format as observable behavior.

## solid_principles/DependencyInversion.md
**Clips**

- **jdbc-connection-crosses-the-port** (A)
  - Heading: Common Violations in Enterprise Code
  - Idea: A JDBC parameter makes the caller carry a database connection through the interface even when the repository uses an in-memory map.
  - Rests on: "The interface itself must not leak implementation specifics, like a JDBC Connection parameter, into its method signatures."
  - Steps: 1. The caller picks up a user ID and a JDBC connection. 2. Both pass through `UserRepository` to the JDBC repository. 3. An in-memory repository takes its place and receives the same pair, but sets the connection aside. 4. Move the connection source inside the JDBC repository. 5. Send only the ID through the interface, first to JDBC and then to the map.
  - Numbers: `findById(long id, Connection connection)` takes two arguments. `findById(long id)` takes one.
  - Nearest: `new-database-new-adapter-only`. This clip shows a database-specific object crossing the port and where it goes when the contract is fixed.

**Page faults**

- "Unit testing `UserService.registerUser()` requires a running MySQL instance and SMTP server" conflicts with the example. Both concrete methods only print, so the shown call needs neither server.
- "Constructor injection of the `UserRepository` interface makes the dependency visible in the signature, lets Spring wire a single constructor with no annotation at all, and allows the field to be `final` and therefore guaranteed non-null after construction." The shown constructor accepts `null` and stores it. `final` prevents reassignment.

## solid_principles/InterfaceSegregation.md
**Clips**

- **stapler-change-rebuilds-the-print-client** (A)
  - Heading: Definition and Intent
  - Idea: A stapling change sends rebuild work to the print client through a shared contract, then a split stops that rebuild while both clients still use the same `Job`.
  - Rests on: "Their printer software had one `Job` class that every task used, so a change made for one task, such as stapling, forced every other task to rebuild and redeploy."
  - Steps: 1. Print and staple requests reach the same `Job`. 2. A stapling change reaches `Job` and sends rebuild tickets back to both clients. 3. Put `PrintJob` and `StapleJob` in front of the same class. 4. Send the stapling contract change through `StapleJob` and pass a rebuild ticket to the staple client. 5. Send another print request through `PrintJob` to the same `Job`.
  - Numbers: The page names one `Job` class and two task interfaces. With the two clients shown, client rebuilds drop from two to one.
  - Nearest: `new-widget-pulls-both-factories-into-the-build`. This clip follows rebuilds to an unrelated caller, then shows both callers still reaching the same implementation through separate interfaces.

**Page faults**

- "Testing `UserReportService` means mocking two methods instead of four, and the mock can't accidentally call a write method the test never intended to exercise." `generateReport()` calls only `findAll()`. A mock needs one stub with either interface. Two and four count available methods.

## solid_principles/LiskovSubstitution.md
**Clips**

- **equal-one-way-stays-separate-the-other** (A)
  - Heading: LSP Breaks in the JDK
  - Idea: A list-based duplicate check keeps one item or two depending on which of two matching time objects arrives first.
  - Rests on: "`Timestamp.equals` returns `true` only for another `Timestamp`, so `date.equals(ts)` can return `true` while `ts.equals(date)` returns `false`."
  - Steps: 1. Put a `Timestamp` in the first list and a `Date` in the second. 2. Send a `Date` to the first list and a `Timestamp` to the second. 3. Each arriving object calls `equals` on its stored counterpart. 4. The first list rejects the arriving `Date` as a duplicate. 5. The second list admits the arriving `Timestamp` beside its `Date`.
  - Numbers: Use 1,000 ms for both objects. Each list starts with one item. The two comparison directions in the page leave one and two items.
  - Nearest: `equal-keys-land-in-two-buckets`. This clip reverses the equality call to change which item gets through, with no hash or bucket lookup.

**Page faults**

- "Overriding add()/remove() to throw breaks List's contract; the fix is a narrower interface with no mutators." The page later says `List` permits those methods to throw. `ArrayList` is the stronger contract the override breaks.
- "the assertion the caller trusted about `Rectangle` breaks at that instant" conflicts with the shown `new Square()`. Both fields start at zero. Doubling the width gives zero, so the height stays zero and the assertion passes.
- "Minimum deposit is $100" conflicts with `amount <= 100`. The code rejects exactly $100.

## solid_principles/OpenClosed.md
none

**Page faults**

- "it never needs to change again" overstates what the `Shape` interface protects. A change to the total calculation still touches `AreaCalculator`. The page later says, "You cannot close for all possible changes, so you prioritize the most likely ones."

## solid_principles/SingleResponsibility.md
none

**Page faults**

- "Unit testing `calculatePay()` requires the class to be instantiable with all DB concerns too" conflicts with the shown `Employee`. It has no database setup, and `saveToDatabase()` only prints SQL. The pay test can run with the three employee fields.

## solid_principles/solid_principles.md
**Clips**

- **sentinel-hits-a-fixed-list** (A)
  - Heading: 10. Common Pitfalls
  - Idea: A helper can append to every list in its tests, then fail when a production caller gives it a fixed-size list.
  - Rests on: "One production path passes `Arrays.asList(ids)`, which is fixed-size, and the helper throws `UnsupportedOperationException` only on that path."
  - Steps: 1. An `ArrayList` moves from the test to the helper. 2. The sentinel slides into a new slot. 3. The production array-backed list reaches the same helper. 4. The sentinel hits the fixed edge and bounces back as an error. 5. On replay, the IDs move to a growable copy and the sentinel slides in.
  - Numbers: One sentinel from the page. Three starting IDs for the demo.
  - Nearest: `fake-keeps-order-the-database-does-not`. This shows the same write succeeding on one list and hitting a fixed boundary on the other.

**Page faults**

- "one class became seven types" counts seven only with two implementations. The code wires three: `JdbcInvoiceRepository`, `SmtpNotifier`, and `SmsNotifier`. Two classes plus three interfaces plus three implementations gives eight types.

## structural/adapter/adapter.md
none

**Page faults**

- "code checking `instanceof` Adaptee will fail" conflicts with the class adapter shown as `class Adapter extends Adaptee implements Target`. That adapter passes the check.
- "Month 2-3: add `OAuth2AuthProvider`; enable for 1% of internal users via flag; compare results in shadow mode (call both, log mismatches)." The shown `AuthConfig` selects one provider when it creates the bean. It has no per-user route or path that calls both providers.
- "rollback is a config flip" stops applying after Month 6 deletes `LdapAuthProviderAdapter` and `LdapAuthService`. The LDAP route then needs those classes restored.

## structural/bridge/bridge.md
none

**Page faults**

- "Using inheritance to handle both leads to an exponential growth in the number of subclasses." The page gives a product. With `n` variants on each axis, there are `n²` combinations.
- "One `send()` call crosses the bridge exactly once, at `formatter.format()`" conflicts with `EmailSender.send()`, which calls both `formatter.format(m)` and `formatter.contentType()`.
- "Each channel can carry the message in Markdown, Plain text, or HTML" conflicts with `SmsSender`, which strips HTML tags before sending plain text.

## structural/composite/composite.md
**Clips**

- **jar-follows-the-child-list** (A)
  - Heading: Production Anchor: Gradle-Style Build Task Graph
  - Idea: `TaskGroup` follows its child list, so a task can reach execution before either of its declared dependencies.
  - Rests on: "`execute()` recurses the tree."
  - Steps: 1. Lay out the root's children in the code's order: `compile`, `test`, `jar`. 2. Draw two dependency links from `jar` back to `compile` and `test`. 3. Move `jar` to the front of the child list and leave its links in place. 4. Send `execute()` down the first child slot into `jar`. 5. Hold on `compile` and `test` with neither task started.
  - Numbers: Three root children and two `jar` dependencies from the code. Moving `jar` first is the demo change.
  - Nearest: `tasks-unlock-as-their-dependencies-finish`. Here the call travels down a separate child list and reaches the task while both dependency links still lead to unfinished work.

**Page faults**

- "`BuildTask` is the leaf (a single executable unit), `TaskGroup` is the composite (an aggregation that runs children in dependency order)." `BuildTask` is the shared interface and `LeafTask` is the leaf. `executeSafe()` walks `children` in list order and never reads `dependencies()`. Its cycle check therefore covers child links only.

## structural/decorator/decorator.md
**Clips**

- **retry-picks-up-a-fresh-token** (A)
  - Heading: Anti-patterns
  - Idea: A retry inside the auth wrapper resends the old header, while a retry outside it passes through auth again.
  - Rests on: "Auth innermost (per attempt), retry next, circuit breaker outside retry, metrics outermost."
  - Steps: 1. In both stacks, auth stamps the request and sends it to the server. 2. The server sends a `503` back to retry. 3. The token expires during the wait. 4. In the broken stack, the retry carries the expired header straight back to the server and gets a `401`. 5. In the fixed stack, the retry passes through auth, picks up a fresh token from the supplier, and reaches the server.
  - Numbers: The builder allows three attempts with 100 ms base backoff. The first wait is 100 to 149 ms. The `503` is retryable. The `401` ends the broken path after two attempts.
  - Nearest: `retry-outside-the-breaker`. This shows which token travels on the second attempt. The existing clip counts failures at the breaker.

**Page faults**

- "With 7 features, you'd need up to 2^7 = 128 classes to cover every combination." The list has one mandatory file reader and six optional features. It gives 64 combinations, or 128 after adding one optional feature.
- "Metrics decorator: emits 4 timer samples and 1 counter per call" conflicts with `MetricsClient.call()`. It starts one sample, stops it once on either path, and increments no counter.

## structural/facade/facade.md
none

**Page faults**

- "Without a facade, every client that wants to "watch a movie" must know and invoke all these steps in the correct order." Section 6 starts with the lights instead of the projector, and leaves out the popcorn popper.
- "Splitting the 80-method `OrderFacade` into the 3 focused facades of the migration story below" points to a story that starts with a 78-method `OrderManager`. The anti-pattern gives 4,000 lines. The migration story gives 3,800.

## structural/flyweight/flyweight.md
**Clips**

- **connections-wait-while-config-is-shared** (A)
  - Heading: Cross-Perspective: HLD Connections
  - Idea: Two borrowers use the same read-only config at once, while a third waits for a physical connection to come back.
  - Rests on: "A connection pool is often called a Flyweight, but it is an object pool: each physical DB connection is lent to one caller at a time and returned, while a flyweight is shared by many callers at once."
  - Steps: 1. Two connections move from the pool to two callers. 2. Both follow links to the same config and begin work. 3. A third caller reaches the empty pool and waits. 4. The first caller returns its connection. 5. The pool hands that connection to the third caller while the second still runs.
  - Numbers: Two connections, three callers, and one config for the demo.
  - Nearest: `slow-call-holds-the-connection`. This adds a shared object both borrowers can read while a third caller waits for an exclusive lease.

**Page faults**

- "Memory consumption grows with the number of *unique* intrinsic states, not total object count." The page's formula also adds 32 bytes per instance. At 10 million instances, that term is 320 MB.
- "5ms x 2 = 10ms wasted CPU" counts both rasterizations as waste. One is needed, so 10 ms is the total and 5 ms is wasted.
- "for 128, false" conflicts with the same bullet's raised cache limit. With the upper bound set to 1023, 128 is also cached.

## structural/proxy/proxy.md
**Clips**

- **sizing-loads-the-unseen-images** (A)
  - Heading: Production Anchor: Spring AOP + Hibernate Lazy Loading
  - Idea: A layout pass that asks every proxy for its width can load every image before the first render.
  - Rests on: "When the client first accesses a method that requires the real object (e.g., `display()`), the proxy instantiates the real object and delegates the call."
  - Steps: 1. Fill a document with empty image placeholders. 2. Send a `width()` request from layout into each proxy. 3. Each proxy sends a load to disk and moves the full image into memory. 4. Widths return to layout. 5. The viewport reaches only three images while the rest stay loaded.
  - Numbers: 50 embedded images and three viewed images from the scenario. The demo layout asks for one width per image. The shown `width()` calls `load()`.
  - Nearest: `lazy-moves-the-failure`. This shows a layout pass triggering all the deferred loads before the user views the images.

**Page faults**

- "A proxy always has a reference to the real object it controls" conflicts with the virtual proxy. Its `real` field starts null and receives the reference on first load.

## structural/structural.md
**Clips**

- **adapter-sends-one-error-back-to-retry** (A)
  - Heading: Payment provider integration in a checkout service
  - Idea: The adapter turns a declined card and a temporary provider failure into errors that take different paths through the same retry wrapper.
  - Rests on: "Each adapter translates one SDK, including its exceptions."
  - Steps: 1 Send two checkout requests through the retry wrapper to `StripeGateway`. 2 Send a card decline and a temporary failure back from Stripe. 3 Swap each SDK error for its domain error at the adapter. 4 Send `PaymentDeclined` straight back to checkout. 5 Hold `GatewayUnavailable` at the retry wrapper, then send its request back through the adapter. 6 Send the successful result back to checkout.
  - Numbers: The factory passes `3` and `100 ms` to `RetryingGateway`. The clip uses two example requests, one of which succeeds on its second attempt.
  - Nearest: `retry-outside-the-breaker` changes what the breaker counts. Here the adapter's output decides which request goes around the loop.

**Page faults**

- "The caller depends on an interface, not on the wrapped class." The page says this applies to all seven patterns, then gives CGLIB as a proxy that stands in through a generated subclass.
- "The cost of each move is one extra call per layer, plus the memory of the wrapper, as the table below shows." The Facade row says "None (just delegation)" for per-call cost. The delegation is the extra call.
- "Recursive traversal proportional to tree depth" A root with 100 leaf children can visit all 100 at the same depth as a root with one leaf. A full traversal costs work per node.
- "Retry and metrics are written once per provider." The starting code repeats the metrics call. One `for` loop and one `catch` already serve both providers.
- "Yes, three times" The loop makes three attempts, which are one initial call and two retries.
- "And the provider call sits inside the database transaction, which holds a connection for up to the provider's p99." The illustrative p99 of about 300 ms is a percentile. Calls in the tail can take longer.

## system_design_problems/ATM.md
none

**Page faults**

- "`ejectCard()` and three wrong PIN attempts always fall back to `IDLE`" The same sentence and the transition table say that `OUT_OF_CASH` rejects all customer actions, including `ejectCard()`.
- "Clean state management so invalid transitions (e.g., withdraw without a card) are silently rejected" The State Pattern section says, "Invalid actions print a message and do nothing". Printing a message is visible feedback.
- "A single high-to-low pass finds a valid combination only when the denominations are *canonical* (each note divides evenly into the ones above it, as US $100/$50/$20/$10 nearly is) **and** every needed note is in stock." Canonical means greedy is optimal with unlimited stock. The stated divisibility test already fails for the listed notes because $50 ÷ $20 = 2.5.
- "Binary floating point cannot exactly represent values like 0.10 or 0.25" Binary floating point represents 0.25 exactly because it is 1/4.
- "The subtlety the page names explicitly: a timed-out call might have actually succeeded on the backend even though the response never arrived, so a naive retry could double-process the transaction" The proposed key is "per transaction attempt". The original call and its resubmission must use the same key for the bank to recognize them as the same transaction.

## system_design_problems/CacheManager.md
**Clips**

- **second-load-winner-finds-the-filled-cache** (A)
  - Heading: Single-flight load (`getOrLoad`)
  - Idea: A caller paused after a miss can win a fresh load slot after the first loader has already filled the cache.
  - Rests on: "The double-check `get` after winning the race covers a thread that finished and removed its future between our first miss and our `putIfAbsent`."
  - Steps: 1 Send caller A to the empty cache and pause it after the miss. 2 Send caller B through the same miss to the `inFlight` map. 3 Let B fetch the value, put it in the cache, and remove its future. 4 Resume A and let it claim the empty slot. 5 Show A's request heading to the loader on one path and back to the cache for the value on the path with the second check.
  - Numbers: Two callers are enough to show the race. The demo uses 16 callers. The second check saves one load in this example.
  - Nearest: `cache-stampede-one-refill` makes callers wait on a load in progress. Here the first load is over and its future is gone before the next caller claims the slot.

- **expiry-leaves-the-minimum-pointer-behind** (A)
  - Heading: Interview Questions with Answers
  - Idea: Expiry pulls the last key out of the lowest LFU bucket, leaving a saved minimum pointing at an empty bucket.
  - Rests on: "With expiry and explicit removal, the key in the only count-1 bucket can disappear while count-5 is the next populated bucket, and nothing updates `minFreq`."
  - Steps: 1 Put one key in bucket 1 and another in bucket 5. 2 Send an expiry notice to bucket 1 and pull its key out. 3 Send a test call to `victim()` through the saved minimum and watch it reach the empty bucket. 4 Replay the expiry with the `TreeMap` and remove the empty bucket. 5 Send the same test call to `firstEntry()` and return the key in bucket 5.
  - Numbers: Counts 1 and 5 come from the interview answer. The example uses one key in each bucket.
  - Nearest: `newcomer-is-its-own-victim` picks a key that was just inserted. Here expiry removes the bucket that the next lookup expects to find.

- **new-key-earns-a-place-outside-the-main-cache** (A)
  - Heading: Interview Questions with Answers
  - Idea: A new key gets a turn in the LRU window and can build an access count even while it is out of the cache.
  - Rests on: "The sketch counts accesses for keys not in the cache too, so a key that keeps coming back is admitted."
  - Steps: 1 Put a resident in the main cache and a new key in the window. 2 Send another arrival into the window and push the new key to the admission check. 3 Return the resident to its slot and send the low-count key out. 4 Send more requests for that key through the sketch. 5 Push the key out of the window again, now with the higher count. 6 Move it into the main cache and send the old resident out.
  - Numbers: One window slot and one main slot are for the clip. The candidate loses at 1 against 3 and wins at 4 against 3. The page supplies the count comparison rule.
  - Nearest: `newcomer-is-its-own-victim` puts the newcomer straight into the eviction pool. Here it travels through a window and can earn credit while absent.

**Page faults**

- "a naive get-then-put loads 16 times while `getOrLoad` loads once" The output says "loader ran more than once = true". The page later says the exact count depends on scheduling.
- "The price is honest and measurable: every operation does two hash lookups instead of one, and every key is referenced twice." FIFO's `recordAccess` is a no-op. A FIFO hit needs the entry lookup and no policy lookup.
- "`get` and `put` are O(1) for LRU and FIFO, O(log F) for LFU where F is the number of distinct access counts" Those bounds omit TTL heap work. Scheduling a deadline can cost O(log H), where H is the number of queued deadlines.
- "Memory bounded by the configured size, per segment" Repeated replacements can keep one live entry and add one deadline per `put` until the sweeper drains them.

## system_design_problems/CarRental.md
**Clips**

- **late-return-pushes-cleaning-past-pickup** (A)
  - Heading: Interview Questions with Answers
  - Idea: A late return moves the cleaning window past the next pickup, and the alert gives staff a reason to send a different car.
  - Rests on: "In section 5, the 13:00 return collides with carol's 12:00 pickup."
  - Steps: 1 Lay the planned return at 10:00 and the cleaning block from 10:00 to 12:00 on the car's calendar. 2 Bring Carol to the counter at 12:00 while the car is still out. 3 Bring the car back at 13:00 and slide the cleaning block to 13:00 through 15:00. 4 Send `NEXT_PICKUP_AT_RISK` from the return desk to fleet operations. 5 Show the proposed response by bringing a spare economy car to Carol.
  - Numbers: The demo has a 10:00 booked return, a 12:00 pickup, and a 13:00 actual return. The 2-hour turnaround gives a 15:00 ready time, 3 hours after pickup.
  - Nearest: `cancel-strands-the-next-pickup` leaves a car in the wrong city. Here the car reaches the right branch and its time block runs past the pickup.

- **short-bookings-move-to-free-one-car** (A)
  - Heading: Interview Questions with Answers
  - Idea: Assigning short bookings to specific cars too early can leave no car free for a long booking, even when the fleet has room for it.
  - Rests on: "Its weakness is fragmentation: three short bookings spread over three cars can block a long booking that one well-chosen assignment would have allowed."
  - Steps: 1 Drop one short booking onto each of three car calendars at the same branch. 2 Send a long request across all three calendars and let it hit a block in each. 3 Move the short bookings onto one calendar before any pickup. 4 Keep each cleaning block attached as it moves and show the blocks meet without overlap. 5 Slide the long request onto an empty calendar.
  - Numbers: The page gives three short bookings, three cars, and a 2-hour turnaround. Example rentals are 09:00 to 10:00, 12:00 to 13:00, and 15:00 to 16:00. The long request runs from 09:00 to 16:00.
  - Nearest: `free-cards-scattered-across-nodes` shows spare capacity split across machines. Here moving disjoint time blocks onto one car frees a continuous interval on another.

**Page faults**

- "the only block that can overlap a new request is the last one starting before the request's padded end" A December 4 request from 09:00 to 13:00 overlaps both R-101 and R-105. The last block is the only one the search needs to check to establish that a conflict exists.

## system_design_problems/ChessGame.md
**Clips**

- **all-exits-close-and-the-draw-never-fires** (A)
  - Heading: Interview Questions with Answers
  - Idea: The king can be safe on its square while every exit is attacked, so a checkmate-only game leaves the turn stuck.
  - Rests on: "A genuinely stalemated position (no legal moves, king not in check) therefore keeps reporting `WHITE_TURN`/`BLACK_TURN` forever instead of transitioning to `GAME_OVER`."
  - Steps: 1 Move White's queen from f5 to g6, with the white king on f7 and the black king on h8. 2 Trace White's attacks and leave h8 clear. 3 Send three trial kings from h8 toward g8, g7, and h7, and turn each back at an attacked square. 4 Show Black's turn waiting on the checkmate-only path. 5 Replay the move with the stalemate check connected and send the game to its end state.
  - Numbers: The page gives an 8x8 board and a king that moves one square. The example uses three pieces and leaves Black three candidate squares, all attacked.
  - Nearest: `try-the-move-then-take-it-back` rejects one move that exposes the king. Here every exit closes while the king's square stays safe, and that combination ends the game in a draw.

**Page faults**

- "It demonstrates six `Piece` subclasses each validating their own movement, `ChessMoveCommand` plus `MoveHistory` giving undo, and `GameLogger` and `GameClock` attached as `GameObserver`s" The class diagram says `ChessGame` holds and calls `GameClock` directly.
- "Only one board per game; prevents duplicate state" The Singleton answer says one board per JVM. Two games in that JVM share the grid.
- "O(L × P × M) where L=legal moves for all pieces" The search tries candidate moves before it knows whether they are legal. In checkmate there are zero legal moves, but the search still has to rule out candidates.
- "Each move is an immutable event; replaying the event log from any point rebuilds board state." Replay from the middle needs the board state at that point. A suffix of the move log alone omits the earlier moves.

## system_design_problems/ConnectFour.md
**Clips**

- **one-pop-completes-two-lines** (A)
  - Heading: Interview Questions with Answers
  - Idea: Removing one bottom disc drops two discs into separate winning lines, one for each colour.
  - Rests on: "Every disc above it falls one row, so many cells change at once and lines through any of them may have formed."
  - Steps: 1 Drop the example discs in turn and stop with two rows each showing three matching discs on the left. 2 Pull Yellow's bottom disc out of column 3. 3 Drop the red disc above it into row 0 and the yellow disc above that into row 1. 4 Walk left from each moved disc and light both lines of four. 5 Send both wins to the game's result check.
  - Numbers: The page gives 7 columns, 6 rows, and a win length of 4. The example uses the legal drop sequence `0,3,3,3,1,0,2,1,5,2,6`, then Yellow pops column 3. Six red and five yellow discs become six red and four yellow.
  - Nearest: `disc-fills-the-gap` drops one disc into one winning line. Here a bottom removal moves two discs and completes two lines for opposite players.

**Page faults**

- "The middle-of-the-line case is the only one that separates the two checks, which is why tests that build lines left to right never catch the bug." Sample step 1 also separates them. The last disc is at the top-right end, and only the downward-left walk finds the other three.
- "The minimal table is: each direction x the new disc at each of the 4 positions in the line, plus lines that touch the board edges, plus near-misses (three in a row with a gap or an opponent's disc)." In a vertical line the new disc can only be at the top. Gravity rules out the other three positions.
- "`play()` validates, drops, records the move and updates the state, and only then calls `onMove` and `onGameOver`." The shown `play()` calls `onMove` and then returns. It has no `onGameOver` call.
- "Undo is the only way out of a terminal state, and it always lands back in `IN_PROGRESS` because removing one disc removes the only line it could have completed." One drop can complete several intersecting lines. Lifting that disc breaks all of them. In a draw, undo frees a cell.

## system_design_problems/ElevatorSystem.md
**Clips**

- **hall-panel-groups-passengers-before-boarding** (A)
  - Heading: Interview Questions with Answers
  - Idea: Collecting destination floors at the hall panel lets each car carry a group that needs the same stop.
  - Rests on: "The scheduler can then group requests heading to the same or nearby floors onto the same car before assignment, minimizing total stops across the fleet rather than optimizing each hall call independently."
  - Steps: 1 Bring four passengers to the lobby, two headed to floor 3 and two to floor 7. 2 Show mixed pairs boarding two cars and pressing both buttons in each car. 3 Move each car through both stops. 4 Replay with the floor choices entered at the hall panel. 5 Send each pair to its assigned car and move each car to its one stop.
  - Numbers: Floors 3 and 7 appear in the hall-call sample. The clip uses two cars and four passengers. Destination stops go from 2 + 2 to 1 + 1.
  - Nearest: `nearest-idle-or-already-passing` chooses a car for one call. Here several passengers join a group before a car is assigned, so the fleet makes fewer stops.

**Page faults**

- "Pluggable scheduling: FCFS and SCAN (elevator algorithm) implementations" The page later says the implementations pick the shortest queue and the lowest distance-plus-reversal cost. They implement neither arrival-order service nor a sweep to the end of the shaft.
- "Cost: 5 floors of unnecessary travel." Floor 1 to floor 6 is 5 floors total. The comparison car travels 1 floor, so the difference is 4.
- "a structural change from a plain list to a thread-safe queue" The same answer says the current structure is a `TreeSet<Integer>`.
- "is structurally identical to a worker node's `DRAINING` state during a rolling deployment" The demo freezes the pending stop at floor 8. The worker example lets existing work finish.

## system_design_problems/FeedGenerator.md
**Clips**

- **third-post-waits-for-another-author** (A)
  - Heading: Sample Output
  - Idea: The diversity filter parks posts from the same author until a post from another author breaks the run.
  - Rests on: "Step 3 shows that the diversity filter defers rather than drops: the third consecutive `ana` waits until a `ben` breaks the run."
  - Steps: 1. Slide the ranked cards toward the feed. 2. Pull `cy` out at the mute filter. 3. Let `ana ben ana ana` into the feed. 4. Park the next two `ana` cards beside the lane. 5. Slide the last `ben` past them into the feed. 6. Bring both parked cards back behind `ben`.
  - Numbers: Sample Output, Step 3. Eight cards enter, one is muted, and seven leave. The cap is two in a row.
  - Nearest: `order-sweeps-the-price-levels` takes cards in book order. Here the later `ben` passes parked cards and lets them rejoin.

**Page faults**

- "Re-checking on read is O(page) and always correct" conflicts with `candidates()`, which checks every inbox ID before paging. A one-post page can still check 500 inbox IDs.
- "An id is 8 bytes and always resolves to the current post." The page also says `posts.get(id)` returns `null` for a deleted post.
- "The bound caps memory per user; nobody scrolls past 500 posts in a session" conflicts with "The rare user who scrolls past the cap can fall back to a pull from the followed authors' timelines for older posts, because the timelines are the source of truth."
- "The diversity filter defers instead of dropping, so a muted-free feed never loses posts, it only reorders them." Three posts from one author and no other posts cannot all pass a cap of two in a row.

## system_design_problems/FileSystem.md
**Clips**

- **double-dot-follows-the-link-target** (A)
  - Heading: Path resolution is lexical
  - Idea: Removing `link/..` from the path takes a different route from following the link and then walking up from its target.
  - Rests on: "With symlinks, `..` must apply to the resolved target's parent, so resolution has to interleave with the walk; that difference is why `Path.normalize()` and `Path.toRealPath()` can return different results in Java."
  - Steps: 1. Send copies of `/a/link/../note` down two lanes. 2. In the first lane, pull `link` and `..` out of the path. 3. Follow the shortened path to `/a/note`. 4. In the second lane, jump from `/a/link` to its target `/b/c`. 5. Walk up to `/b`, then into `/b/note`.
  - Numbers: One link hop and one parent hop in the example. The paths are illustrative.
  - Nearest: `two-jumps-point-at-each-other` follows a loop. Here one link changes which parent the next step reaches.

- **last-name-takes-the-file-with-it** (A)
  - Heading: Follow-Up Extensions
  - Idea: Two directory entries lead to one file, which stays reachable until the last entry is removed.
  - Rests on: "**Hard links and inodes**: separate the name (directory entry) from the file object (inode) so two names can share one content and a link count decides deletion."
  - Steps: 1. Connect names in two folders to one file. 2. Send a read through each name to the same content. 3. Pull the first name out of its folder and remove its arrow. 4. Send another read through the remaining name. 5. Pull the last name out and remove its arrow. 6. Slide the file into the free space pool.
  - Numbers: The page specifies two names and one file. The link count goes from 2 to 1 to 0.
  - Nearest: `delete-the-whole-see-what-stays` shows whether parts survive deletion of their container. Here either of two names can go first, and the last removal frees the shared file.

**Page faults**

- `fs.ls("/home/alice"); // [docs/, todo.md]` claims `todo.md` is present. The example creates only `docs/` under `/home/alice`. It also calls `mv` before creating the destination parent `/home/bob`.
- "`mv` is O(depth): it re-links one node and never copies the subtree, which is why a rename on a real file system is instant regardless of directory size (within one file system)." The page gives O(log k) per `TreeMap` lookup for k children. Even at fixed depth, the map work can grow with the number of siblings.

## system_design_problems/FoodDelivery.md
**Clips**

- **ready-food-releases-the-dispatch-request** (A)
  - Heading: State / Flow
  - Idea: Waiting for the meal to reach the pickup shelf keeps the rider free to carry another meal during prep.
  - Rests on: "The runtime walkthrough shows the three-sided handoff: the restaurant drives `acceptOrder -> startPreparing -> markReady`, the service assigns a partner independently of any status transition, and the partner drives `pickUp -> deliverOrder`."
  - Steps: 1. Send the same order into two kitchens in parallel lanes. 2. In the early-match lane, send the rider to the kitchen to wait. 3. Bring a second, ready meal to the pickup shelf in both lanes. 4. In the ready-first lane, send the free rider out with that meal while it waits in the early-match lane. 5. Move the first meal from the kitchen to the shelf. 6. Send the returning rider to collect it in the ready-first lane.
  - Numbers: The page gives 5 to 45 minutes for prep. One rider and two meals per lane are illustrative.
  - Nearest: `connections-wait-while-config-is-shared` shows a borrower waiting for a resource to return. Here changing when the first order claims the rider lets the second order leave first.

**Page faults**

- "A restaurant that accepted an order and is midway through `PREPARING` when the *customer* cancels (a legal transition from `ACCEPTED`) needs to actually stop cooking" conflicts with the transition table. `ACCEPTED` can go to `CANCELLED`, but `PREPARING` can only go to `READY`.
- "[Customer-Neha] Your order is ready and waiting for a delivery partner." The second copy follows the match with Suresh and appears just before his assignment notice. The page says `announceAssignment()` fires once the partner is found.

## system_design_problems/KeyValueStore.md
**Clips**

- **ttl-runs-out-in-the-write-buffer** (A)
  - Heading: TTL computed at write time, not commit time
  - Idea: A buffered value can spend its whole TTL waiting for commit and arrive in the shared map already expired.
  - Rests on: "A transaction that stays open for 40 seconds with a 30-second TTL commits an already-expired key, which `get` hides immediately."
  - Steps: 1. Put identical writes in two buffers at time zero. 2. Start the expiry timer at `setWithTtl` in the first lane. 3. Let that timer run out while both writes are still buffered. 4. At commit, move both writes into their shared maps and start the second lane's timer. 5. Send a read to each map. 6. Return an empty result in the first lane and the value in the second.
  - Numbers: The page gives a 30-second TTL and a 40-second wait. The first deadline is at 30 seconds and the second is at 70 seconds.
  - Nearest: `ttl-unit-expires-too-soon` uses the wrong time unit. Here both timers run for 30 seconds, but one starts before the write is visible.

**Page faults**

- "commit in O(k) for k keys written" omits validation of read keys. The code walks `expectedVersions` before applying `writes`, so a transaction can check 100 keys and write one.
- "expiry sweep O(log n) per expired key" counts the wrong items. The heap can give the sweep many stale deadlines for one key even when the sweep deletes zero keys.
- "`ConcurrentSkipListMap.subMap(prefix, prefix + Character.MAX_VALUE)` returns the range directly and supports lock-free concurrent reads." The upper bound is exclusive. With prefix `a`, it misses both `a\uffff` and `a\uffffx`, which start with `a`.

## system_design_problems/LRUCache.md
**Clips**

- **second-last-hit-picks-the-victim** (A)
  - Heading: Follow-Up Extensions
  - Idea: LRU-2 ranks entries by the older of their two latest access marks, so a last-minute hit can leave an entry first in line for eviction.
  - Rests on: "LRU-K (commonly LRU-2) instead tracks the timestamp of the *K-th* most recent access, so a key needs to be accessed at least K times before it's treated as truly \"recently used\" in the eviction ordering"
  - Steps: 1. Feed two access marks onto `A`'s strip. 2. Feed the next two marks onto `B`'s strip. 3. Feed the newest mark onto `A`'s strip and slide its oldest mark off. 4. Send a new key to both full caches. 5. In LRU, compare the newest marks and eject `B`. 6. In LRU-2, move the pointers back by one mark and eject `A`.
  - Numbers: The page gives K = 2. The example uses two slots and access marks `A: 1, 2, 5` and `B: 3, 4`. The newest marks are 5 and 4. The second-newest are 2 and 3.
  - Nearest: `use-moves-to-the-front` moves an entry on its latest hit. Here the latest hit moves the saved marks, yet the older mark can still send that entry out.

**Page faults**

- "only the final state and the absence of corruption are invariant." The lock serializes calls in any valid order. `put(10)`, `put(20)`, `put(30)`, `get(10)` evicts `10` and leaves `[30=Z, 20=Y]`, unlike the sample's `[30=Z, 10=X]`.
- "Exactly `capacity` nodes plus `capacity` HashMap entries" conflicts with the empty cache and the two permanent sentinels. At capacity 3 with one entry, there are three list nodes including sentinels and one map entry. When full, there are five list nodes and three map entries.

## system_design_problems/LibraryManagement.md
**Clips**

- **expired-hold-goes-to-the-next-reader** (A)
  - Heading: Q: What's the dead end when a returned copy is marked RESERVED and the waiting member never shows up?
  - Idea: An expired hold passes the same copy to the next waiter without putting it back on the public shelf.
  - Rests on: "Fixing this needs both halves: a claim endpoint that transitions `RESERVED -> BORROWED` for the specific reserving member, and a scheduled sweep that, on expiry, re-offers the copy to the *next* queue entry rather than silently dropping it back to `AVAILABLE` and losing the remaining waiters' place in line."
  - Steps: 1. Bob and a second reader join the queue. 2. Alice returns the copy to the hold desk. 3. The desk sends Bob a notice, but he stays away. 4. His hold expires and the desk sends the next reader a notice. 5. A walk-in reaches the empty public shelf. 6. The next reader claims the copy and a loan slip goes into their record.
  - Numbers: The Reservation Flow has one copy, Alice, and Bob. Add one waiter and one walk-in. The page gives no hold duration.
  - Nearest: `reserved-copy-nobody-can-take`. That clip strands the copy. Here the expiry sweep passes the hold to the next waiter, who can claim it.

**Page faults**

- "FIFO ordering means `poll()` always hands the copy to whoever reserved first." The page says the demo removes the first waiter and sends a notice, but has no way to hand them the copy. The proposed claim flow checks the queue head, so it must keep the first waiter there until claim or check a separate hold record.
- "A Loan is a domain concept with its own lifecycle (borrow → return → overdue)." An open loan becomes overdue when its due date passes. A late return comes after that.

## system_design_problems/LoggingFramework.md
**Clips**

- **queue-spares-room-for-warnings** (A)
  - Heading: Q: What actually happens when `AsyncAppender`'s bounded queue fills up, and why does the answer matter operationally?
  - Idea: The queue starts discarding low-severity arrivals while it still has space for warnings.
  - Rests on: "Logback's own `AsyncAppender` adds a severity rule by default: once its queue is 80% full it discards incoming `TRACE`, `DEBUG` and `INFO` events and still blocks for `WARN` and `ERROR`."
  - Steps: 1. Slow the disk and let nine records stack up. 2. Send a gray INFO record toward the empty slot. 3. The gate drops it outside the queue. 4. An amber WARN record takes the slot. 5. A red ERROR record waits with its caller. 6. The worker removes the oldest record and ERROR moves into the freed slot.
  - Numbers: The page gives the 80% threshold. Use ten slots for the clip. Nine of ten is 90%, and the WARN fills the tenth slot.
  - Nearest: `full-queue-three-policies`. There the queue acts once full. Here two arrivals see the same free slot, and severity decides which can take it.

- **child-logs-lose-the-request-tag** (A)
  - Heading: Q: Does a plain `ThreadLocal`-based MDC still work correctly under Java's virtual threads?
  - Idea: Logs from child threads lose the parent's request tag unless the children receive the context.
  - Rests on: "The gap appears with structured concurrency: if a handler fans work out to child virtual threads via `StructuredTaskScope`, those children do not automatically see the parent's `ThreadLocal` values, so an MDC implementation built purely on `ThreadLocal` silently loses context on any forked subtask unless the caller manually re-propagates it."
  - Steps: 1. A request brings a striped tag to the parent thread. 2. The parent stamps its log and sends work down two child lanes. 3. Both children send untagged logs to the collector. 4. The collector groups only the parent's log under the request. 5. Replay with `ScopedValue` so both children inherit the tag. 6. All three logs join the same group.
  - Numbers: One request and two child tasks for the clip. The page sets no child count.
  - Nearest: `name-tag-left-on-the-worker`. There a tag stays with a reused worker. Here it fails to cross a fork, so logs from the same request arrive without it.

**Page faults**

- "Loggers are named hierarchically by dotted package path (`com.app.service.PaymentService`) and inherit their effective level and appender set from their nearest configured ancestor, up to a root logger, unless explicitly overridden" applies nearest-ancestor lookup to both. The level lookup stops at the first match. The appender lookup adds both the package file appender and the root console by default.
- "`append()` offers the record to the queue (never calls the delegate synchronously) and returns immediately; a single dedicated worker thread drains the queue and calls `delegate.append()`." With `DropPolicy.BLOCK`, the same page says `queue.put()` waits on the caller's thread until a slot opens.

## system_design_problems/MeetingScheduler.md
**Clips**

- **small-meeting-takes-the-last-big-room** (A)
  - Heading: Q: Why choose the smallest room that fits, and when does that policy fail?
  - Idea: When the small rooms are busy, smallest fit can give a small group the only room a later large group can use.
  - Rests on: "In the sample, a 2-person meeting at 10:15 takes the 10-person room because the small rooms are busy; an 8-person meeting arriving later at 10:15 would then fail."
  - Steps: 1. The first two meetings occupy Huddle and Focus. 2. Vendor sync reaches both doors and finds them busy. 3. Its two people enter Board. 4. The eight-person group passes both rooms that are too small and stops at the occupied Board door. 5. Replay with Board held for larger groups. 6. Vendor sync leaves without a room and the eight-person group enters Board.
  - Numbers: The sample gives rooms of 2, 4, and 10 seats and Vendor sync at 10:15. The Q&A gives the later group of eight for the same time.
  - Nearest: `short-bookings-move-to-free-one-car`. That clip moves bookings to free a car. Here both smaller rooms are occupied during the overlap, so the policy must choose which group gets the one room that can hold eight.

- **short-invite-hides-a-long-clash** (A)
  - Heading: Q: How would you support tentative or optional attendees?
  - Idea: A later-starting invitation can hide an earlier invitation that still overlaps the requested time.
  - Rests on: "A person may have several tentative invitations at the same time, so their calendar can contain overlapping entries, which breaks the single-lookup trick."
  - Steps: 1. Lay a long invitation on the calendar. 2. Slide a short invitation into a second lane inside the long one. 3. Move a new request against the short invitation's end. 4. The lookup jumps to the short invitation and clears it because the ends only touch. 5. An interval-tree search reaches the long invitation and sends back a soft conflict.
  - Numbers: Illustrative times. Long invitation 10:00 to 11:00, short invitation 10:15 to 10:30, request 10:30 to 10:45. The long invitation overlaps the request for 15 minutes.
  - Nearest: `only-the-last-start-can-clash`. That clip uses non-overlapping entries. Here the shorter entry ends first despite starting later, and the same lookup misses a clash.

**Page faults**

- "Meetings in one calendar never overlap, so sorted by start they are also sorted by end, and the last one starting before the new end is the only one that can overlap." A request from 10:15 to 10:45 overlaps both 10:00 to 10:30 and 10:30 to 11:00. The last entry is enough to detect a clash.
- "Conflict check O(log n) per calendar; booking O(A log n + R log n) for A attendees and R rooms." The shown `book()` also sorts attendees through `new TreeSet<>(attendees)`, which can add O(A log A).
- "Start not before end, slots in the past, an empty attendee list, a headcount above every room's capacity, and duplicate attendees, each with a clear error naming the cause." The same answer says the `Set` removes duplicate attendees. The shown method receives the set after duplicates are gone.

## system_design_problems/NotificationService.md
**Clips**

- **duplicate-submits-spend-the-next-sends-budget** (A)
  - Heading: Implementation
  - Idea: Repeated submits spend a user's tokens before the send layer discards the duplicates, so a distinct offer can lose its turn.
  - Rests on: "A caller gets an immediate accept/reject; the actual provider I/O never runs on the caller's thread"
  - Steps: 1. Give one user three tokens. 2. Send three copies of offer A through the throttle, each taking one token. 3. The first copy to claim the key reaches the provider. 4. The send layer drops the other two at the key check. 5. Offer B reaches the empty bucket before refill and gets dropped. 6. One offer reaches the inbox and all three tokens are gone.
  - Numbers: `main()` gives capacity 3 and refill of one token per second. Use three copies of A and one B in less than one second, all opted in and outside quiet hours.
  - Nearest: `velocity-counter-already-counts-this-payment`. Here later deduplication discards two messages after they spend capacity, and that lost capacity blocks a different message.

**Page faults**

- "check the idempotency key before dispatching, so a retry after a lost acknowledgement is a no-op, not a second send." `sentKeys.add()` runs before the retry loop. If the provider accepts the first send and its reply is lost, the loop can call `delegate.send(n)` again without checking the key.
- "The idempotency key is userId:category:templateId:params -- five IDENTICAL sends would collapse onto one key and be dropped by RetryingChannel's dedupe BEFORE the throttle ever saw them." `submit()` applies the throttle before dispatch to the worker. The worker checks the key inside `RetryingChannel.send()`.
- "Exactly one thread ever writes it per notification, so `volatile` gives correct visibility without paying for a lock nobody needs." The next paragraph assigns `FILTERED` and `QUEUED` to the submit thread and the send states to the worker. A queued notification can have two writers in sequence.
- "Quiet hours: a user-configured local-time window during which non-critical sends are suppressed, not queued for later" conflicts with the implementation. `LocalTime.now()` uses the JVM's zone. The time-box note confirms that the demo has no per-user zone.
- "Adding a sixth channel touches zero existing classes (Strategy + Factory, not a `switch` on channel type)" conflicts with the Slack example. It adds `SLACK` to `ChannelType` and an entry to `ChannelFactory.REGISTRY`.
- "ChannelFactory has one static method that switches on the channel enum; no subclass overrides the choice, and it builds one Channel, not a family." The next paragraph describes a static map lookup. Both forms can be Simple Factories, but the page gives two accounts of the same implementation.

## system_design_problems/OnlineAuction.md
**Clips**

- **retraction-replays-around-the-missing-bid** (A)
  - Heading: Other extensions
  - Idea: Pull the winning bid out of the log and replay the bids that remain to recover the leader and price.
  - Rests on: "Removing a bid means recomputing leader and price from the remaining log, which is one more reason to keep the log."
  - Steps: 1. Feed Alice, Bob, Carol, and Dave from the log into the auction. 2. Pass the item marker from Alice to Dave. 3. Pull Dave's bid out of the log. 4. Feed the three remaining bids into an empty auction. 5. Send the item marker to Alice and the replayed price to the display.
  - Numbers: The first four bids in Step 1 put Dave in front at $51.00. Replay starts Alice at $10.00, moves the price to $31.00 on Bob's bid, and caps Carol's tie at $50.00.
  - Nearest: `replay-reads-the-log`. This replay skips a bid in the log and produces a different winner from the same surviving bids.

**Page faults**

- “The visible price is "the second-best envelope plus one step".” With two maxima of $50.00, the ladder gives $51.00 before the cap. The demo shows $50.00 after the cap.
- “The price is the lower of the leader's maximum and the runner-up's maximum plus one increment.” The reserve rule can raise that result. The reserve demo charges $200.00 when the leader's maximum is $250.00.
- “This tie rule is also why idempotent retries matter: a retried request that became a new bid would carry a later timestamp and lose ties it had won.” The original accepted bid still has its earlier timestamp. A later copy cannot take its tie win away under the stated rule.

## system_design_problems/OnlineBookingSystem.md
**Clips**

- **the-seat-lock-gets-its-timer-at-once** (A)
  - Heading: Concurrency Challenge: Double-Booking Prevention
  - Idea: Send the lock and its expiry in one command so a checkout crash cannot leave a seat held without a timer.
  - Rests on: "A bare `SETNX` followed by a separate `EXPIRE` is the classic bug: a crash between the two leaves the seat locked forever."
  - Steps: 1. Send `SETNX` from checkout to Redis and pull the seat off the shelf. 2. Stop checkout before `EXPIRE` leaves. 3. Send a second buyer to the blocked seat. 4. Reset and send the claim and timer together. 5. Stop checkout again. 6. Let the timer release the seat so the second buyer can take it.
  - Numbers: The Jedis example uses `10_000` ms, which is 10 seconds. Both runs use one seat and two buyers.
  - Nearest: `dead-run-leaves-the-lock`. This shows the crash between the claim and its timer, then joins both into one command.

**Page faults**

- “The version-column approach lets every transaction proceed optimistically and only detects conflict at commit time” conflicts with the SQL shown. The conditional `UPDATE` reports zero matching rows when it runs. It can wait for a concurrent writer before returning that result.
- “This resolves the exact UserA/UserB race shown above” assumes the update targets one seat. The shown `WHERE` filters on `seat_id` alone. The schema identifies a seat by `(seat_id, show_id)`, so the update can reserve `A1` in more than one show.
- “if payment isn't completed within 10 minutes, the lock expires and the seat is released.” The scale example describes 10 minutes. The Jedis snippet configures 10 seconds. A 10-minute hold needs `PX 600000`.

## system_design_problems/OnlineStockBrokerage.md
**Clips**

- **the-unsettled-sale-holds-the-next-sale** (A)
  - Heading: Other extensions
  - Idea: Carry the funding sale's settlement date to the new position so the broker can block a resale until the funds settle.
  - Rests on: "Let cash accounts buy with unsettled sale proceeds, and track which positions were bought that way, so that selling them before the proceeds settle can be blocked or flagged."
  - Steps: 1. Move Friday's sale proceeds into the unsettled bucket. 2. Use those proceeds to fund a new purchase and attach the funding sale to the new position. 3. Send a sell order for that position to the gate. 4. Turn it back while the funding sale waits. 5. Run Monday's settlement batch and clear the hold. 6. Send the sell order through on a fresh attempt.
  - Numbers: The page gives $5,000.00 in Friday sale proceeds and a November 20 to November 23 settlement example. Use an illustrative $5,000.00 purchase funded by those proceeds.
  - Nearest: `friday-sale-waits-for-monday`. Here the purchase goes through and the settlement wait follows the new shares to the sell gate.

**Page faults**

- “The demo reserves `ask x 1.05`: 90 shares at a $99.90 ask reserve $9,440.10, fill at $99.90, and the unused part returns to settled cash.” $99.90 × 1.05 is $104.895. The sample uses $104.89 per share, which gives $9,440.10 only after truncation to cents per share.
- “The collar bounds the risk; unused cash is released on the fill.” The page also says “too small and a fast market overspends the reservation”. The collar sets the hold amount. The described market order has no execution price cap.

## system_design_problems/OrderMatchingEngine.md
**Clips**

- **a-price-edit-sends-the-order-to-the-back** (A)
  - Heading: Follow-Up Extensions
  - Idea: Shrink a resting order in place, or move it to the tail of another queue when its price changes.
  - Rests on: "A price change is a fundamentally different operation: the order no longer belongs in its current Deque at all, it belongs in a different price level's Deque (or a newly created one), where its old position is meaningless."
  - Steps: 1. Put A ahead of B at one price, with C alone at the other price. 2. Split the scene into two copies. 3. Remove shares from A in the first copy and leave it ahead of B. 4. Lift A from its old queue in the second copy and place it behind C at the new price. 5. Send a buy to the new price and let C trade first.
  - Numbers: Use $100.05 and $100.10 from the sample. A and B start at $100.10, and C starts at $100.05. Show an illustrative cut from 100 shares to 50.
  - Nearest: `first-in-line-trades-first`. This shows how a price edit sends a resting order behind orders that arrived later.

- **the-buy-passes-its-own-sell** (A)
  - Heading: Follow-Up Extensions
  - Idea: A buy skips its owner's sell at the head, trades with the next seller, and leaves the skipped sell available to other buyers.
  - Rests on: "If a price level contains resting orders from three different accounts and the incoming order happens to share an owner with just one of them, correctly matching still means trading against the *other two*"
  - Steps: 1. Queue one sell each from A, B, and C at one price. 2. Send A's buy to the head. 3. Route it around A's sell without moving that sell. 4. Fill it from B and C. 5. Send D's buy to the same queue and fill it from A's sell at the head.
  - Numbers: Three sellers come from the page. Use one share per seller, a two-share buy from A, and a one-share buy from D.
  - Nearest: `first-in-line-trades-first`. A's sell stays at the head and can trade with D, even though A's own buy passes it.

**Page faults**

- “A `PriorityQueue<Order>` gets you O(log n) *peek-the-best* for free, which looks like it solves matching.” `peek()` reads the heap root in O(1). Removing the root can take O(log n).
- “O(1) to find the right price level by id, O(k) to remove from that level's Deque, where k is orders resting at that one price” omits a lookup. The `HashMap` gives the order in expected O(1), but the shown code calls `TreeMap.get(order.price)` and can also call `TreeMap.remove(order.price)`. The total is O(log L + k).
- “an incoming BUY at literal $100.30 finds that resting order? false” comes from an exact-key lookup. The shown matcher checks whether the buy crosses the best ask. A buy at `100.30` crosses an ask at `100.29999999999998`.
- “book.remove(level.getKey());             // throws ConcurrentModificationException” puts the throw on the wrong line. The removal succeeds. The iterator throws on its next advance, as the prose says.
- “O(1) best-price lookup via a scanning pointer” only holds while the pointer already names an occupied price. After that level empties, advancing it can scan across every empty tick before the next order.
- “every accepted order, in the exact order it was accepted” leaves out cancels in the replay recipe. Replaying Step 7 from submissions alone leaves order `#4` resting at $99.90.

## system_design_problems/ParkingLot.md
none

**Page faults**

- “Calling this O(1) overstates it; the honest complexity is O(n/k) where k is the number of type/floor partitions, which is exactly what the Non-Functional Requirements section states outright.” That is the average partition size. A park request can scan the matching list on every floor. If all `n` spots have that type and are occupied, it checks all `n`.
- “Both formulas answer the identical question” is true for exact durations. The page says hourly pricing uses `Duration.toMinutes()`, which turns 60 minutes and 1 second into 60 minutes. The formula bills 1 hour where rounding up the exact duration bills 2.
- “The Follow-Up Extensions name the fix directly: `ReentrantLock` per floor (or a `ConcurrentHashMap` for ticket storage) scopes the synchronization to the smallest unit that actually needs it, rather than a single lock around the entire lot that would serialize every arrival across every floor regardless of which floor they're targeting.” A concurrent ticket map still lets two callers find the same free spot and insert tickets under different keys.

## system_design_problems/PaymentProcessor.md
none

**Page faults**

- “A client retry after "outcome unknown" may create a new payment object; only the client key is stable across that retry.” The same answer says `PaymentService` reuses the payment in `paymentsByKey`. In the described retry, the payment object and its ID are stable too.

## system_design_problems/PubSub.md
**Clips**

- **new-partition-delivers-the-later-event-first** (A)
  - Heading: Partition count is the parallelism ceiling
  - Idea: Changing the partition count can send a key's next event to a new reader while its earlier event still waits in the old partition.
  - Rests on: “Raising the partition count later changes `hash(key) mod n`, which moves keys to new partitions and breaks per-key order across the change.”
  - Steps: 1 Send an order's first event to partition 0. 2 Leave it waiting behind other work. 3 Add partition 3. 4 Send the same order's next event to partition 3. 5 Let its idle reader deliver it. 6 Drain partition 0 until the first event reaches the receiver second.
  - Numbers: The demo starts with 3 partitions. Use an illustrative hash of 3. `3 mod 3 = 0` and `3 mod 4 = 3`.
  - Nearest: `same-key-same-partition`. Here a change in partition count splits one key's pending events across two readers, and the later event overtakes the first.

- **one-unfinished-message-holds-the-commit** (A)
  - Heading: What breaks if a consumer processes one poll batch on several threads?
  - Idea: A slow message holds the commit position while later messages finish, then its completion lets the position jump past the whole batch.
  - Rests on: “Either process a partition sequentially, or track completion per offset and commit only up to the lowest unfinished one, which is what libraries like Confluent's parallel consumer do.”
  - Steps: 1 Split one batch across three workers. 2 Return the finished messages for offsets 1 and 2 to their slots. 3 Hold the commit marker at the empty slot for offset 0. 4 Return the finished message for offset 0. 5 Slide the marker across all three filled slots to 3.
  - Numbers: Use the demo's partition 0 offsets 0, 1, and 2. The next offset after all three finish is 3.
  - Nearest: `done-mark-written-too-early-loses-the-message`. Here completed work piles up beyond a gap, and one completion releases the commit marker across several offsets.

**Page faults**

- “Publish O(1); poll O(batch size).” The implementation calls `messages.remove(0)` on an `ArrayList` once retention fills. Each subsequent publish shifts the remaining entries, so it takes O(n).
- “Commit-after-processing never loses a message, because a message is only marked done after its effect happened.” The retention answer says a slow group loses messages when its offset falls behind `firstOffset`. The code skips those offsets even if the group has never processed them.

## system_design_problems/RateLimiter.md
**Clips**

- **same-window-count-hides-two-bursts** (A)
  - Heading: Why does Sliding Window Counter only approximate the sliding window rather than compute it exactly?
  - Idea: Two bursts with the same fixed-window count give the same estimate, even when only one burst still fills the rolling window.
  - Rests on: “It weights the previous window's count by overlap fraction instead of tracking every individual timestamp.”
  - Steps: 1 Drop five dots near the start of one timeline and five near the end of a second. 2 Slide a rolling frame on each timeline to the same time. 3 Sweep the early dots out of one frame and leave the late dots inside the other. 4 Feed both counters the same half-window share of five. 5 Send one request down each lane. 6 Show the exact log admit only the request in the empty frame while the counter admits both.
  - Numbers: Use the page's limit of 5 per 60 seconds. Put the bursts at 1 and 59 seconds. At 90 seconds, half of the previous fixed window overlaps, so both estimates are `5 × 0.5 = 2.5`. The exact counts are 0 and 5.
  - Nearest: `minute-edge-lets-double-through`. Here the clock passes no reset edge during the decision. Equal counts hide where the two bursts landed.

- **denied-request-leaves-time-to-spend-twice** (A)
  - Heading: Why must `lastRefillTimestamp` update even on a request that gets denied?
  - Idea: A denied request banks a fraction of a token, and a stale refill mark lets the next request bank the same elapsed time again.
  - Rests on: “Skipping the update on denial would let the next call double-count the time that already elapsed.”
  - Steps: 1 Drain two buckets at time zero. 2 Send a request to each at 0.4 seconds and move 0.4 token into each bucket. 3 Turn both requests away, then slide only the correct bucket's refill mark forward. 4 Send the next pair at 0.7 seconds. 5 Move 0.3 token into the correct bucket and 0.7 into the stale one. 6 Pass only the request with enough credit to spend a token.
  - Numbers: Use the demo's capacity of 5 and refill of 1 token per second. The example leaves `0.4 + 0.3 = 0.7` token in the correct bucket. The stale bucket reaches `0.4 + 0.7 = 1.1` before spending 1.
  - Nearest: `tokens-fill-the-bucket`. Here the same stretch of the timeline feeds one bucket twice after a denial.

**Page faults**

- “Strategy (`RateLimiter` realized by all four algorithms), Factory (`RateLimiterFactory` turns a `RateLimiterType` + `RateLimiterConfig` into the right concrete class), and the per-client state records that keep each implementation's memory footprint at O(1).” The next sentences describe the sliding log's per-client deque, which can hold one timestamp per allowed request in the window. Its memory is O(limit).
- “Implement by keying the per-client map on a composite key (`clientId + ":" + endpoint`) or by composing two `RateLimiter`s and requiring both to allow.” A composite key gives each client and endpoint pair a separate budget. It cannot also enforce a shared client budget across endpoints.

## system_design_problems/RideSharing.md
**Clips**

- **shared-route-splits-the-fare-by-distance** (A)
  - Heading: How would ride pooling (shared rides) change the relationship between `Ride` and `FareStrategy`?
  - Idea: Riders board and leave at different stops, then their distance strips divide one fare.
  - Rests on: “`FareStrategy` gains a new implementation, `PoolFareStrategy`, that splits the total trip cost proportionally to the distance each individual rider actually traveled, rather than charging each rider the full-trip fare `StandardFareStrategy` would compute.”
  - Steps: 1 Board rider A at km 0. 2 Board rider B at km 2. 3 Extend both riders' strips until A leaves at km 6. 4 Extend only B's strip until B leaves at km 10. 5 Join the strips end to end under the fare. 6 Send each rider the fare share above their strip.
  - Numbers: Illustrative stops give A 6 km and B 8 km. The car travels 10 km and the riders travel 14 km in total. A $28 fare splits into $12 and $16.
  - Nearest: `hall-panel-groups-passengers-before-boarding`. Here riders overlap for only part of the route, and each rider's distance determines their share of one bill.

## system_design_problems/SnakeAndLadder.md
**Clips**

- **overshoot-hands-the-turn-away** (A)
  - Heading: Functional
  - Idea: The same roll stops one player short of the finish under one rule and ends the game under the other.
  - Rests on: "Apply a configurable win rule: reject an overshooting roll (forfeit the turn) or cap the move at the final cell (instant win)"
  - Steps: 1. Put Alice at 97 on both boards, with Bob at 98 behind her in both queues. 2. Move Alice out of each queue and send her roll six spaces toward 103. 3. On the exact board, stop the roll at the boundary, leave Alice at 97, and move her to the back of the queue. 4. On the other board, move Alice to 100 and close the queue. 5. On the exact board, move Bob from the front of the queue and advance him two spaces to 100.
  - Numbers: The page gives 97, a roll of 6, and a finish at 100. `97 + 6 = 103`. Bob's example uses `98 + 2 = 100`.
  - Nearest: `one-permit-makes-the-threads-alternate`. Here, a rejected move sends the player to the back of the queue, where the player can lose the race.

**Page faults**

- "Under single-hop resolution this "just" produces a surprising double-move-in-one-turn if left unvalidated; under a chained resolver (see above) a symmetric version of the same collision is exactly what produces the infinite loop." The shown `resolve()` does one lookup. It takes `10 → 50` and stops. `50 → 30` requires a second lookup.
- "=== 6. BROKEN: naive chain-resolution loops forever on that exact config ===" The earlier pair is `10 → 50 → 30`. The loop demo uses `10 → 50 → 10`.
- "Splitting the notification means an observer that only cares about snake bites (say, a "close call" highlight reel) doesn't have to filter every plain move out of a combined event, and an observer that wants a complete positional trail doesn't miss anything by only listening to `onMove`." The sample sends Alice's move from 1 to 4 through `onMove`. The ladder event carries her final position, 25.
- "the win check would evaluate against a position `playTurn()` never actually computed or validated through `board.resolve()`" The shown code writes `current.position = resolved` after the callbacks and before the win check. That write replaces the callback's change.
- "it only throws `IllegalStateException` when the requested `snakeCount + ladderCount` is genuinely too large to fit the board at all" A layout can fit and still exhaust 10,000 attempts if the random draws keep hitting occupied endpoints.

## system_design_problems/Splitwise.md
none.

**Page faults**

- "--- Recording settlement: Dave pays Carol $50.00 ---" The pairwise sheet shows Dave owes Carol $20.00. The suggested $50.00 comes from Carol's group net. Applying it to that pair reverses the debt and leaves Carol owing Dave $30.00.

## system_design_problems/TaskScheduler.md
**Clips**

- **priority-orders-the-handoff** (A)
  - Heading: Sample Output
  - Idea: Three tasks leave the scheduler in priority order, then their messages race to the log on separate workers.
  - Rests on: "But `WorkerPool` has three threads, so all three tasks are handed off within microseconds of each other and then race to `System.out`."
  - Steps: 1. Submit LOW, CRITICAL, and NORMAL with the same delay and show their deadlines land a little apart. 2. Replay the submissions within one millisecond and snap all three deadlines to the same mark. 3. Move CRITICAL, NORMAL, and LOW out of the heap in that order. 4. Send each task to a separate worker. 5. Hold the first two workers briefly so LOW reaches the log first, followed by CRITICAL and NORMAL.
  - Numbers: The demo uses a 200 ms delay, 1 ms buckets, and 3 workers. The sample log shows LOW, CRITICAL, NORMAL. The shared deadline and worker pauses are illustrative.
  - Nearest: `queue-order-or-floor-order`. Here, the order at the queue exit is visible, then parallel workers produce a different order at the log.

- **cancel-lands-after-the-worker-check** (A)
  - Heading: Interview Questions with Answers
  - Idea: A task leaves the scheduler heap, and a worker can start it after the caller's cancellation has already succeeded.
  - Rests on: "A narrower race remains between that check and the worker's `status = RUNNING` write; a compare-and-set on an `AtomicReference<TaskStatus>` closes it."
  - Steps: 1. Move a due task from the heap to the worker queue. 2. Let the worker pass the cancellation check, then pause it before the write. 3. Send cancellation to the heap, find the task gone, mark it `CANCELLED`, and return `true`. 4. Resume the worker and let it write `RUNNING` and start the command. 5. Replay with atomic state changes and let the worker's conditional write fail when cancellation gets there first.
  - Numbers: 1 task, 1 caller, and 1 worker isolate the race described in the page.
  - Nearest: `cancel-crosses-a-fill`. Here, the caller already has a successful cancellation when the worker overwrites it and starts the command.

**Page faults**

- "A long-running task must **never delay unrelated due tasks**" If all 3 workers are busy, the scheduler can dispatch a fourth task on time, but it still waits in the worker queue.
- "`scheduleAtInstant()` does exactly what it claims — quantizing to the millisecond makes the three deadlines tie, so `compareTo()` falls through to the priority branch and the scheduler thread polls `CRITICAL`, then `NORMAL`, then `LOW`." Rounding only ties deadlines in the same millisecond bucket. The sample shows equal print timestamps, which do not establish equal deadlines.
- "Reading `[+89249ms]` as "89 seconds in" is wrong; the demo finishes in under two seconds." The shown log spans `91137 - 89249 = 1888 ms`. The first logged task was scheduled with a 200 ms delay, so the demo reaches the last shown line at least about 2088 ms after the first submission.
- "a monotonic `id`, assigned on construction" The page calls this insertion order. Concurrent callers can construct tasks in one order and acquire the queue lock in the opposite order. The tie-break follows construction order.

## system_design_problems/TicTacToe.md
none.

**Page faults**

- "the four counters the move actually touched" Turn 3 places X at `(0,1)` on the 3×3 board. That cell touches its row and column and neither diagonal, so it updates two counters. Four is the maximum.
- "Four guard clauses run before any state mutation" The flow lists three guards. Requirement 2 also calls for a turn check, which the flow leaves out.
- "Two or more players, each assigned a distinct symbol" The shown signed counters and win states cover X and O. The page lists support for more than two players as an extension.
- "For a 3x3 board (9 cells), minimax's full game tree has at most 9! = 362,880 move sequences and 255,168 complete games" `9!` bounds the number of complete move orders. The full tree also contains unfinished positions and has 549,946 nodes including the empty board.

## system_design_problems/UrlShortener.md
**Clips**

- **alias-takes-a-future-counter-code** (A)
  - Heading: Why might a custom alias collide with a generated code, and what do you do about it?
  - Idea: An alias takes a slot before the counter reaches it, so the generated link moves to the next slot.
  - Rests on: "If a user claims `0000123` as an alias, the counter later produces `0000123` and `saveIfAbsent` fails; the service retries with the next id."
  - Steps: 1. Slide the alias card into slot `0000123`. 2. Advance the counter to that slot. 3. Bounce the generated link off the occupied slot. 4. Send it back through the counter to the next free slot. 5. Send one click through each slot to its own target.
  - Numbers: `0000123` is the page's alias. `0000124` is the next counter code. The retry costs one ID if that slot is free.
  - Nearest: `restarted-counter-reissues-codes`. Here a user takes a future code before the counter reaches it, and the rejected link moves on while the alias stays put.
- **browser-shortcut-skips-the-click-counter** (A)
  - Heading: 301 or 302 for the redirect?
  - Idea: A browser that caches a redirect sends the next click straight to the target, leaving the service's click counter behind.
  - Rests on: "A 301 may be cached by the browser and intermediaries without explicit cache headers, which reduces load but makes clicks invisible and makes changing the target hard."
  - Steps: 1. Send the first click from the browser to the shortener. 2. Send a tally mark to the counter and a redirect back to the browser. 3. Keep a copy of the redirect in the browser and follow it to the target. 4. Send a second click straight from the browser to the target using that copy. 5. Replay both clicks with an uncached `302` so two tally marks reach the counter.
  - Numbers: `301` and `302` come from the page. Two clicks per run show one counted click with the cached redirect and two with the uncached redirect.
  - Nearest: `cached-image-needs-no-password`. Here the shortcut drops a click event while the browser still reaches the same target.

**Page faults**

- "A counter produces each id once, so with a shared allocator the code is unique by construction and every insert succeeds on the first try (0 collisions for 80,000 links in demo section 8)." The page's `0000123` alias example makes the first insert fail.
- "If an instance crashes, its unused ids are skipped; at most 999 per crash, which is irrelevant against 3.5 trillion codes." A crash after the allocator advances and before the first ID is used can skip all 1,000.
- "`HashGenerator` hashes `longUrl + "#" + attempt`, so attempt 1 yields a different candidate than attempt 0, and `shorten` loops until `saveIfAbsent` returns true." A different input can still land in the same code slot. The answer also gives a second exit when the attempt budget runs out.
- "A UUID removes all coordination and collisions, but at 22 characters it is not short." The preceding sentence says version 4 is random. Two draws can produce the same UUID.

## system_design_problems/VendingMachine.md
**Clips**

- **dispense-comes-back-through-the-same-door** (A)
  - Heading: Runtime Collaboration: A Normal Purchase Walkthrough
  - Idea: One press sends a dispense call through the machine twice, and the state swap routes the second call to the part that releases the product.
  - Rests on: "Because `VendingMachine.dispense()` always delegates to whichever `currentState` is installed *right now*, and the state was just swapped to `DispensingState` a line earlier, the second call resolves to `DispensingState.dispense()` instead of looping back into `ProductSelectedState`."
  - Steps: 1. Send one button press through the machine to `ProductSelectedState`. 2. Swing the machine's pointer to `DispensingState`. 3. Send an identical call token from `ProductSelectedState` back through the machine. 4. Route it along the new pointer. 5. Drop the Coke and change into the tray, then return the pointer to `Idle`.
  - Numbers: One press and two calls come from the walkthrough. The sample puts in $2.00 for a $1.50 Coke and gets $0.50 back.
  - Nearest: `same-call-new-answer`. Here the first handler sends a second call back through the machine during the same press.

**Page faults**

- "Supports refund at any stage" contradicts the transition table. `IDLE` rejects `refund`, and `DISPENSING` rejects external actions.
- "Binary floating point cannot represent 0.10 or 0.25 exactly, so a run of coin insertions accumulates drift and an `==` comparison against a price eventually fails." `0.25` is exactly `1/4`, or `0.01` in binary. Repeated quarters alone do not cause the drift described in the FAQ.
- "Until that method exists, an out-of-stock machine is a dead end reachable only by refunding and physically restocking outside the code path." Scenario 4 shows a refund returning the machine to `IDLE` without a restock.
- The claim that adding `MaintenanceState` leaves the context and existing states untouched omits the entry path. Each action goes to `currentState`, and none of the listed transitions enters maintenance.
- The claim that the "existing five states never need to change" contradicts the preceding card-entry option, which says adding `insertCard(cardInfo)` requires every existing state to implement it.
- "each state performs its action and prints its own line, and only afterward reassigns `currentState`." The sample prints `[DISPENSING] Thank you! Enjoy your Coke!` after `[STATE] DISPENSING → IDLE`.

## system_design_problems/system_design_problems.md
none

**Page faults**

- "`ParkingLotSystem` is the only class with real behavior" contradicts the same paragraph's assignment of pricing to strategies, vehicle creation to a factory, and spot-type selection to vehicles.
- The seat reference says payment and timeout compete to leave `RESERVED`, then describes that as a race "when two users race for it." Section 14 shows the two users racing to enter `RESERVED`. Payment and timeout race to end the winning user's hold.
- "Those are the three axes." The grading table lists four axes. The three items in the cut list are the minimum deliverables.
