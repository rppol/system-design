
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
