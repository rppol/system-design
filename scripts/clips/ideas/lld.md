## anti_patterns/Anemic_Domain_Model.md

Clips

- **setter-allows-illegal-order** (B): a public setStatus() takes any state, while cancel() on the rich Order checks first and refuses a shipped order.

Stills

- How to Fix It: state diagram of Order. confirm() PENDING to CONFIRMED, markShipped() CONFIRMED to SHIPPED, cancel() to CANCELLED from PENDING or CONFIRMED, refused from SHIPPED and DELIVERED. No method on the page enters DELIVERED, so leave it as a state with no arrow in (doubt).

Page faults: none.

## anti_patterns/Circular_Dependencies.md

Clips

- **static-init-reads-zero** (A)
  - Heading: Java Violation Example, "Circular static initialization"
  - Idea: two classes that need each other at load time give a different constant for each touch order, with no error.
  - Rests on: "the JVM does not re-enter it (JLS 12.4.2) and simply reads TIMEOUT's default value 0"
  - Steps: 1 ConfigA.TIMEOUT needs ConfigB, ConfigB.EXTENDED needs ConfigA, both fields start at 0. 2 touch ConfigB first: BASE_TIMEOUT = 100. 3 EXTENDED asks A, A asks B for 100, TIMEOUT = 200. 4 EXTENDED = 700, correct. 5 start again, touch ConfigA first. 6 A asks B, B loads, EXTENDED reads TIMEOUT while A is not done: 0. 7 EXTENDED = 500, then TIMEOUT = 200. 8 no error, wrong number.
  - Numbers: 100, 200, 700, 500 (code comments).
  - Diagram: none for this, new.
  - Same idea: `java/` class loading or JVM pages if they have it (doubt).
- **lazy-moves-the-failure** (B): @Lazy turns a startup crash into a proxy, and the cycle fails or stays hidden until the first request uses it.

Stills: none, the three diagrams cover the structure.

Page faults

- Real-World Consequences, Scenario 4: "causing a specific timeout to be set to 0 milliseconds (immediate timeout). This manifested as a mysterious \"connection refused\" error". In Java socket and HTTP APIs a timeout of 0 means wait for ever, and a timeout does not give "connection refused" (needs source: java.net.Socket docs).

## anti_patterns/anti_patterns.md

Clips: none. Index page; the loop flowchart covers its one process, and the stories belong to the child pages.

Stills: none.

Page faults

- Q "What causes circular dependencies and how do you break them?": "introduce an interface — A depends on `BInterface`, which B implements, and B depends on `AInterface`, which A implements, breaking the concrete cycle". The two objects still need each other, so constructor injection still fails and the runtime loop stays. One side must drop its dependency.

## anti_patterns/Copy_Paste_Programming.md

Clips

- **fix-reaches-one-copy-of-three** (A)
  - Heading: Java Violation Example
  - Idea: each copy lives its own life, so a fix in one leaves the bug in the others and a new edit makes a third rule.
  - Rests on: "A phone regex bug was fixed in one copy but not the other two"
  - Steps: 1 registration has the check, with a phone bug. 2 checkout copies it. 3 support copies checkout 3 months later. 4 the bug is fixed in registration only. 5 an international number passes registration and fails at checkout and support. 6 support edits its email regex, now three rules. 7 one ContactValidator, all three validators call it. 8 one fix reaches all three.
  - Numbers: 3 copies; 6 months, 3 months (code comments); test number +1-800-555-1234.
  - Diagram: adds to the two class diagrams. Keep both.
  - Same idea: `design_principles/DRY.md`. One clip for both.

Stills: none.

Page faults

- Java Violation Example: the comment says the phone bug was "fixed in UserRegistrationService in v2.3", but the UserRegistrationService code shown still has `^[0-9]{10}$`.

## anti_patterns/GodObject.md

Clips

- **god-class-splits-by-use** (B): methods move out in groups, each group taking only the collaborators that it touches.

Stills

- How to Fix It: grid of method (rows) by collaborator (columns, 7) with a mark where the method uses it. Shows the groups. Facts from the UserManager code: login uses Database, PasswordEncoder, SessionStore, AuditLogger; logout SessionStore, AuditLogger; register Database, PasswordEncoder, EmailService, AuditLogger; updateProfile Database; changePassword Database, PasswordEncoder, EmailService; resetPassword Database, EmailService; subscribe Database, PaymentGateway, NotificationService; cancelSubscription Database, PaymentGateway; getAllUsers Database; deactivateUser Database, AuditLogger.

Page faults

- Q "Why is \"it holds 7 collaborators as fields\" a stronger smell": "`login()` uses four of the seven, `subscribe()` uses three different ones". Both use `Database`, so the three are not all different.

## anti_patterns/Golden_Hammer.md

Clips

- **paths-multiply-at-each-hop** (B): a recursive SQL query grows 100 paths per level up to 10^12, while BFS with a visited set takes each user once.

Stills: none, the two flowcharts cover the choices.

Page faults: none.

## anti_patterns/Lava_Flow.md

Clips

- **old-flag-wakes-dead-code** (A)
  - Heading: Real-World Consequences, Knight Capital (also the Q&A on it)
  - Idea: one server missed the new code, so the reused flag ran nine year old dead code there.
  - Rests on: "A new feature for the NYSE Retail Liquidity Program reused the flag that used to turn Power Peg on."
  - Steps: 1 eight order routers, each still holds Power Peg, unused since 2003. 2 the new feature reuses its flag. 3 deploy: seven servers get the new code. 4 one is missed. 5 the flag turns on. 6 seven run the new feature, one runs Power Peg. 7 it keeps sending orders for about 45 minutes. 8 more than $460 million lost; delete dead code.
  - Numbers: 8 servers, 2003, 2012, 45 minutes, 4 million executions, 154 stocks, $460 million.
  - Diagram: none for this, new.
  - Same idea: `anti_patterns/anti_patterns.md` section 7; `devops/` deployment pages if they tell it (doubt). One clip.
- **unseen-caller-in-another-repo** (B): the IDE finds no callers, the method is deleted, and a nightly cron job in another repository then fails.

Stills: none, the class diagrams and the decision flowchart cover it.

Page faults: none.

## anti_patterns/Magic_Numbers.md

Clips

- **ttl-unit-expires-too-soon** (A)
  - Heading: War Story: The Unit That Was Seconds in One Place and Milliseconds in the Other
  - Idea: a bare 3600 is read as milliseconds, so the duplicate guard is gone before the retry comes.
  - Rests on: "The result: every idempotency key expired after 3.6 seconds instead of one hour."
  - Steps: 1 team writes ttl = 3600 and means one hour. 2 the cache reads milliseconds. 3 a double click 1 s later is stopped, so tests pass. 4 the key dies at 3.6 s. 5 a slow client retries at 9 s. 6 no key, the card is charged again. 7 Duration.ofHours(1): the key lives and the retry is stopped.
  - Numbers: 3600, 3.6 s, 1 h, 9 s (page); the 1 s click is an example value.
  - Diagram: none, new.
  - Same idea: hld `idempotency-key-retry` shows the guard itself, not this fault. Keep separate.

Stills

- How to Fix It: The Cure Ladder: four rungs as a decision flow. Fixed and reused: named constant. Closed set of states: enum. Tuned without redeploy: configuration. Unit can be confused: domain type such as Duration.

Page faults: none.

## anti_patterns/Premature_Optimization.md

Clips

- **shared-buffer-mixes-two-searches** (B): two calls share one resultBuffer, so one clears and fills it while the other still reads, and results cross callers.

Stills

- Refactored Solution: one stacked bar of request latency, database 94%, scoring 4%, all else 2% (profile comment), with the nine hand tunings marked on the small part.

Page faults

- Why It's Harmful says "95% of request latency in this service is spent in `repository.findByQuery()`" and the rest is "less than 1% of latency". The Refactored Solution comment says "94% of latency", "4%  of latency: relevance scoring loop" and "2%  of latency: everything else".

## anti_patterns/ServiceLocator.md

Clips

- **missing-service-fails-mid-call** (B): a service that nobody registered is found only when the request reaches get(), while a constructor argument fails the build.

Stills: none, the two sequence diagrams and the table cover it.

Page faults

- Intuition says the class has "a two-field constructor", but the example OrderService has no constructor and the page says it "takes zero arguments".
- Q "How would you refactor the `OrderService` example": "`@Autowired` lets the container inject the four collaborators", but the Spring code on the page injects three (no AuditLogger).

## anti_patterns/Singleton_Abuse.md

Clips

- **test-leaves-state-for-the-next** (B): one test changes the singleton, the next test reads it, so it passes alone and fails in the suite.

Uses a clip of another page: the two threads that both see null belong to `concurrency_patterns/ThreadSafeSingleton.md`.

Stills: none, the two class diagrams cover it.

Page faults: none.

## anti_patterns/Spaghetti_Code.md

Clips

- **pending-row-before-the-charge** (A)
  - Heading: Refactored Solution (also the Q&A "What went wrong with transaction management")
  - Idea: charge first and a failed insert leaves money taken with no order; save a PENDING order first and every charge has a row.
  - Rests on: "Saved PENDING first, so a charge can never exist without an order row"
  - Steps: 1 old order: charge, then insert. 2 the card is charged. 3 the insert fails: money gone, no order. 4 start again: save the order as PENDING. 5 charge with the order id as the key. 6 confirm the order. 7 a crash in between leaves a PENDING row. 8 a reconciliation job confirms or refunds it.
  - Numbers: none.
  - Diagram: adds to the refactored sequence diagram. Keep both.
  - Same idea: `system_design_problems/PaymentProcessor.md` and OnlineBooking or FoodDelivery pages; hld `idempotency-key-retry` for the key alone.

Stills: none, the control flow graph and the sequence cover it.

Page faults

- The Short line "Testing any one concern requires providing valid data for all seven others" against its answer "without also exercising the six others" (the page counts 7 responsibilities).

## architecture_patterns/architecture_patterns.md

Clips

- **new-database-new-adapter-only** (B): in layers a swap of the ORM touches the service code, behind a port only the adapter changes.

Uses a clip of another page

- Outbox in one transaction (Section 10 and the Case Study): **outbox-one-transaction** (hld).

Stills

- Section 4 or 12, Aggregate Root: Order with its OrderLine objects inside one border, outside code with an arrow to Order only, a crossed arrow to OrderLine, and Customer as a second aggregate linked by CustomerId.

Page faults

- Section 5, hexagonal diagram: "Every arrow points **into** the core." The diagram draws three arrows from the outbound port out to JPA, Message Publisher and the Fake.
- Section 6: "Nothing in `PlaceOrderService` can be recompiled against a different database, because nothing in it names one." It means that nothing needs to change or compile again; the sentence says the opposite.
- Section 14 diagram draws the Order Aggregate calling OrderRepository and DomainEventPublisher. The walk-through says PlaceOrderService calls both and that Order never calls the outbox.

## behavioral/behavioral.md

Clips: none. Category index; each run-time idea belongs to a child page.

Stills: none, the flowchart, sequence and topology diagrams are there.

Page faults: none.

## behavioral/chain_of_responsibility/chain_of_responsibility.md

Clips

- **bad-login-never-reaches-the-limiter** (A)
  - Heading: 14, Anti-pattern 3
  - Idea: move the rate limiter behind auth and every bad password gets 401 before it is counted, so guessing has no limit.
  - Rests on: "Now a request with a bad password or token gets its 401 from auth and never reaches the limiter"
  - Steps: 1 chain: rate limit, auth, business. 2 bad passwords are counted, then 429. 3 someone swaps auth first. 4 a bad password gets 401 at auth. 5 it never reaches the counter. 6 a thousand tries pass, each pays a JWT or bcrypt check. 7 put the limiter first again and test the order.
  - Numbers: bucket 10k tokens, 1k refill per second (code); try counts are example values.
  - Diagram: none for this, new.
  - Same idea: rate limiting pages in `hld/` and `backend/`, `system_design_problems/RateLimiter.md` (doubt).
- **assigned-chain-starts-at-the-tail** (B): setNext() returns its argument, so keeping the fluent result as the head skips auth and the limiter.
- **request-falls-off-the-end** (B): no handler matches, next is null, and no response is written.

Uses a clip of another page

- Q on a handler that throws, MDC leaking to the next request on a pooled thread: **name-tag-left-on-the-worker** (backend).

Stills: none, five diagrams cover the shapes.

Page faults

- 14, "Production-grade handler base + chain": AuthHandler.canHandle returns false when there is no Authorization header, and the base handle() then calls next. A request with no header reaches business logic unchecked.

## behavioral/command/command.md

Clips

- **undo-redo-two-stacks** (A)
  - Heading: 6, Undo/Redo mechanics (also 13 pitfall 5 and the Q&A on the redo stack)
  - Idea: a command moves between the undo and redo stacks, and a new edit must empty redo or it replays on text that no longer fits.
  - Rests on: "Executing a fresh command after one or more undos must discard the redo stack"
  - Steps: 1 type two words, two commands on the undo stack. 2 undo: the top one runs undo() and moves to redo. 3 redo: it runs again and moves back. 4 undo once more. 5 type something else: redo is emptied. 6 without that step, redo would delete at an offset that is gone.
  - Numbers: none; the words are example values.
  - Diagram: adds to the two-stack sequence diagram.
  - Same idea: `behavioral/memento/memento.md`, text editor questions in `design_principles/` or `system_design_problems/`. One clip.
- **macro-fails-and-unwinds** (B): the third child of a macro throws, so the first two are undone in reverse order.
- **queued-command-meets-new-state** (B): a command made while the order was PENDING runs after it was CANCELLED, so the handler must check again.

Stills: none, the diagrams cover the shapes.

Page faults

- 14, Collaborative Document Editor: InsertTextCommand.undo() deletes at its stored position, with the comment "pre-state is fully encoded in this Command". With concurrent users, an insert by another user moves the text, so undo removes the wrong characters (doubt: the invoker may be per user on a private copy).

## behavioral/interpreter/interpreter.md

Clips

- **value-climbs-the-tree** (B): each leaf looks up its value and the parents combine them, and a false left side means the right subtree never runs.

Stills

- 16, Q "Does the Interpreter pattern cover parsing": two trees for 2 + 3 * 4, one with the multiply below the add (14) and one the other way (20). The page states the first; 20 is the plain sum of the second.

Page faults: none.

## behavioral/iterator/iterator.md

Clips

- **remove-trips-the-cursor-check** (A)
  - Heading: 16, Q on CME mechanics (and 14, Anti-pattern 1)
  - Idea: the iterator keeps its own copy of the list's change count, a remove through the list moves only one of the two, and the next step throws.
  - Rests on: "`ArrayList.Itr` captures `expectedModCount` at creation and checks `modCount == expectedModCount` on every `next()` call"
  - Steps: 1 list of orders, cursor at 0, both counts 5. 2 next() checks 5 = 5. 3 the order is CANCELLED, list.remove runs. 4 modCount 6, iterator still 5. 5 next() sees 6 and 5, throws. 6 again with it.remove(): both counts move, the cursor steps back, the walk goes on.
  - Numbers: 5 and 6 (page error text).
  - Diagram: adds to the code; the sequence diagram shows only the good walk.
  - Same idea: `java/` collections (doubt on the page name).
- **shared-cursor-second-loop-is-empty** (B): a class that returns this from iterator() has one cursor, so the second loop runs zero times.
- **one-page-in-memory** (B): the spliterator drops each 1,000-row page before it fetches the next.

Stills

- 16, binary tree iterator: a tree and its explicit stack at three moments (left spine pushed, one pop, right child's spine pushed). Facts are in the answer text.

Page faults

- 14, OrderPageSpliterator: it reports ORDERED, but trySplit() returns the upper range (midId, maxId], the suffix. The Spliterator contract says an ORDERED trySplit must return a prefix (needs source: JDK javadoc).
- 14: "The implementation wraps a JDBC `ResultSet`", but the code calls jdbc.query once per keyset page and wraps no ResultSet.

## behavioral/mediator/mediator.md

Clips

- **slider-and-field-ping-forever** (B): the slider sets the field, the field's handler sets the slider, round and round, until an equality check stops it.
- **second-colleague-throws** (B): the first has applied its change, the third never hears, and the mediator needs a stated failure rule.

Stills: none, the mesh and hub diagrams cover it.

Page faults

- 5: the mesh side has colleagues A to F, the hub side only A to D, so the picture does not compare the same objects.
- 6, form validation diagram: only the match branch calls setEnabled. If the values match and then differ, the diagram never disables the submit button.

## behavioral/memento/memento.md

Clips

- **snapshot-shares-the-live-list** (A)
  - Heading: 16, Q on the most common bug (and 14, Anti-pattern 1)
  - Idea: a snapshot that keeps the same list changes with every edit, so undo puts back the very state you wanted to leave.
  - Rests on: "A memento that keeps the originator's own `List` or `Date` field shares that object"
  - Steps: 1 order with two items. 2 snapshot keeps an arrow to the same list. 3 add a third item. 4 the snapshot shows three too. 5 undo: restore, nothing changes. 6 again with List.copyOf: two boxes, undo brings back two.
  - Numbers: item counts are example values.
  - Diagram: none for this, new.
  - Same idea: `creational/prototype/prototype.md` shallow against deep copy. One clip can serve both.
- **savepoint-taken-too-early** (B): a savepoint set before the reservation throws the reservation away with the charge.
- **half-copied-snapshot** (B): a writer moves between field one and field two, so the memento holds a state that never existed.

Uses a clip of another page

- Command undo against full snapshots: **undo-redo-two-stacks** (behavioral/command).

Stills: none, the savepoint sequence diagram covers the main case.

Page faults

- 14: "so the ~80 ms p99 is the cost of REDOING the earlier steps on retry". No 80 ms figure appears before this sentence.
- 14, OrderWorkflow: payment.charge is followed by conn.rollback(reserved) with "DB: undo the charge only". A savepoint cannot undo a call to a payment gateway, and no refund is made (doubt: charge may write only to the DB).

## behavioral/null_object/null_object.md

Clips

- **noop-gateway-ships-unpaid** (B): a region with no gateway falls back to NOOP, the charge returns fine and the order ships unpaid.

Stills: none, a branch moved into a type reads well in the code and the diagrams.

Page faults: none.

## behavioral/observer/observer.md

Clips

- **slow-subscriber-holds-the-payment** (A)
  - Heading: 14, Payment Fan-Out
  - Idea: inline, the payment thread waits for each subscriber in turn. With a bus it posts and returns, until the queue is full and it must run the work itself.
  - Rests on: "a 300ms fraud-check timeout" blocks the payment response and causes P99 latency to spike to 2.4 seconds.
  - Steps: 1 payment thread and eight subscribers in a row. 2 it calls audit, then waits 300 ms at fraud. 3 the other six wait too, so does the caller. 4 with a queue: post, answer the caller. 5 pool threads work through the queue. 6 fraud stays slow, the queue fills to 10,000. 7 CallerRunsPolicy: the payment thread runs a handler and is slow again.
  - Numbers: 300 ms, 8 subscribers, queue 10,000, 8 core threads (page).
  - Diagram: adds to the AsyncEventBus flowchart, which shows only the good case.
  - Same idea: **full-queue-slows-the-sender** (another list) for steps 6 and 7.
- **handler-reads-a-newer-status** (A)
  - Heading: 14, Anti-pattern 3, Stale Snapshot
  - Idea: a pull observer that runs later asks the subject for its status and gets the new one, not the one that fired the event.
  - Rests on: "Between the event fire and the handler execution (async gap), the subject"
  - Steps: 1 payment is SETTLED, event fires with no data. 2 the handler waits in a queue. 3 a refund changes the status to REFUNDED. 4 the handler runs and reads REFUNDED. 5 fraud records the wrong state. 6 push: the event carries SETTLED. 7 the handler records SETTLED.
  - Numbers: none.
  - Diagram: none for this, new.
- **one-throw-ends-the-loop** (B): the second observer throws, so observers three to eight never run.
- **forgotten-listeners-pile-up** (B): each short-lived screen registers and never detaches, so the subject keeps them all alive.
- **detach-during-notify-snapshot** (B): with a copied list, a just-removed observer still gets this event and a new one misses it.

Stills: none, the diagrams cover the shapes.

Page faults

- 14: "post() returns in under 1ms ... a slow fraud check can no longer stall billing or notifications". One shared pool of 8 threads takes all 8 handlers. If fraud takes 200 ms, 8 threads do 40 fraud calls per second against 50,000 events per second, so the 10,000 queue fills and CallerRunsPolicy stalls the payment thread.

## behavioral/specification/specification.md

Clips

- **not-drops-the-null-row** (B): the same not() rule keeps a row with no region in Java and drops it in SQL.

Stills: none, the one-tree-two-readings flowchart covers the idea.

Page faults

- 6: repo.findAll(premium().and(inactiveSince(...)).and(subscribed())) is the win-back query without inEu(), while winBack() in 4 requires inEu(). The page's own drift fault (doubt: 6 may mean a different query).

## behavioral/state/state.md

Clips

- **same-call-new-answer** (B): insertCoin goes to whichever state object the machine holds, and the state itself swaps it.
- **renamed-state-strands-rows** (B): old rows still say AWAITING_SHIP, so valueOf throws on load.

Uses a clip of another page

- Q on a transition that fails halfway (card charged, state not saved, retry charges again): **idempotency-key-retry** (hld).

Stills: none, the order state diagram and the swap sequence cover it.

Page faults

- 14, Anti-pattern 1: the code returns only when status is not "SHIPPED", but its comment says "Order stays in SHIPPED state; caller believes delivery was recorded." An order in SHIPPED is delivered by this code.
- 17: practice 1 says "Define a do-nothing base class" with "default no-op implementations", practice 5 says to reject illegal transitions "rather than silently ignoring them".

## behavioral/strategy/strategy.md

Clips

- **shared-strategy-field-overwritten** (A)
  - Heading: 14, Anti-pattern 2, Stateful Strategy
  - Idea: one strategy object serves all threads, so a second thread writes its currency into the field before the first one reads it.
  - Rests on: "Thread B writes \"EUR\" here before Thread A reads below"
  - Steps: 1 one singleton with one box, lastCurrency. 2 thread A writes USD. 3 thread B writes EUR. 4 A reads EUR. 5 A throws "wrong currency" on a good USD payment. 6 keep the value in the request: each thread has its own box.
  - Numbers: USD, EUR (code); 200 Tomcat threads (page comment).
  - Diagram: none for this, new.
  - Same idea: stateful singleton in `creational/singleton`, `spring/` bean scopes, `java/` concurrency. One clip can serve them.
- **selector-walks-the-strategies** (B): the selector asks each strategy supports() in turn and takes the first yes, so list order decides.

Stills: none, the class, sequence and router diagrams cover it.

Page faults

- 14: "Each strategy selection: < 0.5 ms (hash-map registry lookup, no I/O)", but PaymentStrategySelector filters a List and takes findFirst().
- 14: the router diagram gives Stripe "EU / Visa, MC", Braintree "US / Discover" and Adyen "APAC / Amex". In code, Stripe takes any USD, EUR or GBP, Adyen only SGD or JPY, and no card network is checked.

## behavioral/template_method/template_method.md

Clips

- **base-constructor-calls-child-too-early** (A)
  - Heading: 16, Q on overridable methods in a constructor (also 13 pitfall 4)
  - Idea: the parent's constructor calls a step the child overrides, so the child's code runs while its own fields are still empty.
  - Rests on: "the overridden version runs *before* the subclass's own constructor has finished initializing its fields"
  - Steps: 1 new child object, both field boxes empty. 2 the parent constructor starts first. 3 it calls step(). 4 dispatch goes down to the child's step(). 5 the child reads its field: null. 6 only later would the child fill it. 7 fix: construct fully, then call run().
  - Numbers: none.
  - Diagram: none for this, new.
  - Same idea: Observer Q on registering from a constructor, `java/` class initialization (doubt on the page name).
- **mapper-throws-connection-still-returns** (B): the finally block hands the connection back, without it a few bad rows drain the pool of 20.

Uses a clip of another page

- Q on a shared template with instance fields: **shared-strategy-field-overwritten** (behavioral/strategy).

Stills: none, the sequence and decision diagrams cover it.

Page faults: none.

## behavioral/visitor/visitor.md

Clips

- **two-hops-pick-the-method** (B): accept() picks by the element's type, then visit picks by the visitor's type, shown with a mixed list of nodes.
- **shared-node-counted-twice** (B): on a graph a node with two parents is visited twice and a cycle never ends.

Stills: none, the double dispatch sequence and the pipeline cover it.

Page faults

- 14: "every `SELECT` against shared tables silently gets a `WHERE tenant_id = ?` predicate". visitSelect checks only n.from().tableName(), so a joined shared table is not filtered, and it never walks n.where(), so a subquery there gets no filter.
- 14: "`String.format(\" AND tenant_id=%d\", id)` is a SQL-injection disaster". %d takes only a number, so no SQL text can come in through it.

## case_studies/case_studies.md

Nothing: an index of tables and a dependency map, with no process to show.

Page faults

- 3: the pattern matrix gives Rate Limiter a Supporting Decorator, but the Group D row lists only "Strategy (algorithm), Factory (algorithm selection)" (doubt).

## concurrency_patterns/ConcurrencyProblemsToolkit.md

Clips

- **two-bits-one-word-one-lost** (A)
  - Heading: 6.5, Concurrent Bloom filter
  - Idea: two threads set different bits in the same word, the second write wipes the first, and the filter then says "not present" for an item it holds.
  - Rests on: "both read word w, each ORs in its own bit, both write, and one bit is lost"
  - Steps: 1 one word of 64 bits, show 8 of them. 2 threads A and B each copy the word. 3 A sets bit 2 in its copy, B sets bit 5. 4 A writes back. 5 B writes back, bit 2 is gone. 6 lookup of A's item: "absent". 7 with compareAndSet B's write is refused, it reads again and keeps both.
  - Numbers: 64-bit words (page); bit positions are example values.
  - Diagram: none for this, new.
  - Same idea: lost update in `database/` concurrency pages (doubt on the clip name).
- **signal-wakes-the-wrong-sleeper** (A)
  - Heading: 6.2, Design points
  - Idea: producers and consumers sleep in one room, a producer's notify wakes another producer, it sleeps again, and the consumer is never called.
  - Rests on: "a producer's `notify()` can wake another producer, which finds the queue still full and waits again"
  - Steps: 1 a full queue and one wait room. 2 show who sleeps: producers and a consumer. 3 one notify picks a producer. 4 it checks: still full, sleeps. 5 nobody else is called, all stop. 6 two rooms, notFull and notEmpty: each signal reaches the right side.
  - Numbers: queue of 4 (companion test uses capacity 4).
  - Diagram: none for this, new. Make the steps consistent: draw a full queue and the notify from the producer that filled it.
  - Same idea: `concurrency_patterns/ProducerConsumer.md`, `java/concurrency`.
- **signal-comes-before-the-wait** (A)
  - Heading: 6.1, Signalling pattern
  - Idea: a notify sent before anyone waits is gone, and the late waiter sleeps for ever. A flag keeps the news.
  - Rests on: "a `signal()` with no waiter is lost"
  - Steps: 1 two time lines. 2 ready() calls notifyAll, nobody is there. 3 the signal fades. 4 waitReady() calls wait(). 5 it never wakes. 6 again with a flag: ready() sets open. 7 the waiter sees open and walks on.
  - Numbers: none.
  - Diagram: adds to the Gate code.
  - Same idea: `java/concurrency`; a latch or permit stores the signal the same way.
- **remove-deletes-the-fresh-value** (A)
  - Heading: 6.3 and the Q on a TTL cache
  - Idea: a reader finds an old entry, a writer puts a new one, and the reader's remove by key throws the new one away.
  - Rests on: "reader A sees an expired entry; writer B puts a fresh entry; A calls `remove(key)` and deletes B's fresh value"
  - Steps: 1 key holds old entry e1. 2 A reads e1, sees it expired. 3 B puts e2. 4 A calls remove(key): e2 is gone. 5 again with remove(key, e1): the key holds e2, not e1, so nothing happens.
  - Numbers: none.
  - Diagram: none for this, new.
  - Same idea: `system_design_problems/CacheManager.md`, `LRUCache.md` (doubt).
- **one-load-holds-the-whole-cache** (B): the loader runs under one lock, so a 300 ms fetch stops hits and misses alike.
- **thief-takes-the-big-end** (B): the owner pops its newest small task while an idle worker steals the oldest, biggest one.

Uses a clip of another page

- 6.1 livelock: **both-step-aside-forever** (cs_fundamentals/deadlocks_and_synchronization).
- `if` against `while` around await: **woken-but-the-box-is-empty** (same list).
- Cache stampede in 14: **cache-stampede-one-refill** (hld).

Stills: none, the page has diagrams and tables for its shapes.

Page faults

- 6.9 and Q on H2O: "If each thread released its own permit after `await()`, a fast H from the next molecule could be admitted while a slow O from this molecule is still printing". Every thread prints before it calls molecule.await(), so when the barrier trips all three have printed.
- 14, FIX: f.get(500 ms) catches the timeout and calls map.remove(id, f) with the comment "drop only this failed attempt". The load may still be running, so the next caller starts a second one, against "40 callers make 1 API call".
- 6.1 and 10, pitfall 8: livelocked threads that sleep 1 ms or "exactly 10 ms" between tries are said to be RUNNABLE and at "100% of two cores". A sleeping thread is TIMED_WAITING and uses almost no CPU.

## concurrency_patterns/CoordinationPatterns.md

Clips

- **swallowed-interrupt-never-stops** (B): an empty catch clears the interrupt, the loop goes on, and shutdown waits until SIGKILL.
- **one-thread-owns-the-balance** (B): callers drop requests in a queue, one thread applies them in order, so the state needs no lock.

Uses a clip of another page

- Blocking call on an event loop: **slow-phone-blocks-all** (hld/realtime_updates, B there). Raise to A if this page's JDBC case is drawn.
- Two-phase termination against the pod grace period: **finish-before-you-stop** (hld/load_balancing).
- Reactor against Proactor: **ring-me-or-bring-it** (cs_fundamentals, async_io_and_event_loops).

Stills: none, state diagram, two sequences and a flowchart are there.

Page faults: none.

## concurrency_patterns/ProducerConsumer.md

Clips

- **one-pill-passed-down-the-line** (B): one stop marker goes into the queue, each consumer takes it, puts it back and leaves, until the whole pool is gone.

Uses a clip of another page

- `if` against `while` around wait(): **woken-but-the-box-is-empty** (cs_fundamentals/deadlocks_and_synchronization).
- notify() against notifyAll(): **signal-wakes-the-wrong-sleeper** (ConcurrencyProblemsToolkit).
- Bounded Buffer and backpressure: **full-queue-slows-the-sender** (backend).
- Two locks in LinkedBlockingQueue: **two-ends-of-one-queue**.

Stills: none, state diagram and sequence are there.

Page faults

- Poison pill sequence: the queue holds task2 and task3 (put before the pill), yet Consumer A's next take() after task1 returns the PoisonPill. A FIFO queue gives task2 first.
- "Why while and NOT if": both methods are declared `void consume()` and end with `return buffer.poll();`. It does not compile.

## concurrency_patterns/ReadWriteLock.md

Clips

- **writer-slips-into-the-gap** (B): a thread lets go of the write lock and then asks for the read lock, another writer changes the value in between; taking the read lock first closes the gap.

Uses a clip of another page

- Writer starvation and fair mode: **readers-never-leave-a-gap** (cs_fundamentals/deadlocks_and_synchronization, B there). This page rests on it more, raise to A.
- StampedLock optimistic read: **odd-number-means-look-again** (cs_fundamentals/memory_models_and_concurrency_theory).

Stills: none, the two sequences and the decision flowchart cover the page. The upgrade deadlock needs no clip for the same reason.

Page faults

- Intuition: at 100:1 a read-write lock "can eliminate 99% of locking overhead". Every read lock and unlock still changes the shared lock state. It removes waiting between readers, not the lock cost. Doubt, needs source.

## concurrency_patterns/ThreadPool.md

Clips

- **queue-fills-before-the-pool-grows** (A)
  - Heading: Thread lifecycle, and the Q on an unbounded queue
  - Idea: extra threads start only after the queue is full, so with an endless queue they never start.
  - Rests on: "`ThreadPoolExecutor` only creates a thread beyond `corePoolSize` when the work queue is full"
  - Steps: 1 core 2, queue of 3, max 4. 2 tasks 1 and 2 take the core threads. 3 tasks 3 to 5 wait in the queue. 4 task 6 makes thread 3, task 7 thread 4. 5 task 8 is rejected. 6 reset with an endless queue. 7 the line grows, the pool stays at 2.
  - Numbers: example sizes, smaller than the page's 2, 8 and 100.
  - Diagram: adds to the lifecycle flowchart.
  - Same idea: `java/` executor pages.
- **parents-wait-for-children-in-the-queue** (A)
  - Heading: Common Pitfalls 1, Thread Pool Induced Deadlock
  - Idea: every worker waits for a sub-task that sits in the queue with no worker to run it.
  - Rests on: "If both pool threads are running Task A, Task B never starts"
  - Steps: 1 pool of 2 workers, empty queue. 2 two A tasks take both workers. 3 each A puts a B into the queue. 4 each A calls get() and waits. 5 the B tasks sit, no worker is free. 6 again with a second pool for B: B runs, A wakes.
  - Numbers: 2 threads (page).
  - Diagram: none, new.
  - Same idea: `java/concurrency`, `backend/async_and_concurrency_patterns` (doubt).
- **error-stays-in-the-unopened-box** (B): submit() puts the exception into a Future that nobody opens, so no log line shows.

Uses a clip of another page

- ThreadLocal in a pool: **name-tag-left-on-the-worker** (backend).
- CallerRunsPolicy: **full-queue-slows-the-sender** (backend).

Stills

- Thread Pool Sizing, I/O-bound: one core, ten thread rows each with 10 ms of compute and 90 ms of wait, offset so the compute blocks fill the core's row; beside it one thread with the core 10% used.

Page faults

- Q on the "+1": the spare thread covers "a page fault or a minor GC pause". A minor GC in HotSpot stops all application threads, so a spare one cannot use the core. Doubt.

## concurrency_patterns/ThreadSafeSingleton.md

Clips

- **two-threads-both-see-null** (B): both threads pass the null check before either writes, so two objects are built and the second overwrites the first.

Uses a clip of another page

- Why DCL needs volatile: **address-given-out-before-the-house-is-built** (cs_fundamentals/memory_models_and_concurrency_theory). It can replace the second sequence diagram here.

Stills: none, three sequences and a decision chart are there.

Page faults

- Q "When should you NOT use Enum Singleton": "A third case is when the singleton needs to implement several interfaces and the enum syntax would obscure that intent". The section "When NOT to use Enum" says "Implementing several interfaces is not a reason to avoid an enum".
- Mistake 4 and its Q: a subclass "calls super()" and makes a second instance. Every example on the page has a private constructor, so a subclass outside the class does not compile. Doubt.

## concurrency_patterns/concurrency_patterns.md

Clips: none of its own. Every idea here has an owner.

Uses a clip of another page

- notify() lost wakeup (6): **signal-wakes-the-wrong-sleeper** (ConcurrencyProblemsToolkit). Use this page's trace (capacity 1, C1, C2, P), it is the exact one.
- DCL without volatile (6): **address-given-out-before-the-house-is-built** (cs_fundamentals).
- Unbounded queue, pool never grows (10, 12): **queue-fills-before-the-pool-grows** (ThreadPool).
- Write starvation (10): **readers-never-leave-a-gap** (cs_fundamentals).
- CallerRunsPolicy and the case study: **full-queue-slows-the-sender** (backend).

Stills: none.

Page faults

- 14: heap grew from 1.5 GB to the 4 GB limit, and the queue "held about 86,000 requests of roughly 50 KB each, which is about 4.3 GB". 1.5 + 4.3 = 5.8 GB, above the limit.
- 14, Result: the queue holds 1,200 and drains about 140/s, so a full queue waits about 8.6 s. Half of first attempts are rejected, so it is full at peak, yet p99 is 6 s. Doubt.
- Q ThreadPoolExecutor: a core thread is made "if active threads < corePoolSize". The JDK counts all pool threads, idle ones too, not active ones.
- 10 (writers waited for minutes) against Q write starvation: the non-fair lock already stops new readers when a writer is first in the queue. Doubt, needs source.

## concurrency_patterns/modern_java_concurrency.md

Clips

- **one-call-fails-the-others-keep-running** (A)
  - Heading: 6.1 and 14
  - Idea: with three submit() calls a failure leaves the other two running for nobody; inside a task scope it stops them and nothing outlives the block.
  - Rests on: "if quoteF throws, userF/ordersF are NOT cancelled — they keep running"
  - Steps: 1 one request starts three calls: user, orders, quote. 2 quote fails. 3 the request returns an error. 4 user and orders still run and hold connections. 5 again inside a scope frame. 6 quote fails, the scope cancels the other two. 7 the frame closes only when all three have ended.
  - Numbers: three calls (page).
  - Diagram: adds to the scope tree. Note: get() in the page's BEFORE code waits for user and orders first, so draw the failure as seen after them, or draw "quote fails" while the caller still waits on user.
  - Same idea: `java/structured_concurrency_and_loom`, `go` context cancel pages.

Uses a clip of another page

- Carrier mounting (5): **waiting-thread-leaves-its-carrier** (backend).
- ThreadLocal left on a pooled thread (6.3): **name-tag-left-on-the-worker** (backend).

Stills: none, carrier flowchart and scope tree are there.

Page faults: none.

## creational/abstract_factory/abstract_factory.md

Clips: none. Family wiring is a structure, and the class diagram shows it.

Stills

- 11 Cons, "New product types are expensive": a grid with families as rows and product types as columns. A new family adds one row. A new product type adds one cell to every row and one method to the interface. Facts: 3 families by 4 products = 12 classes and 3 factories (18).

Page faults

- 18: the factory "makes it impossible to pair a PostgreSQL connection with a MySQL dialect". Q "What actually stops a client from mixing products" says "Nothing structural" stops it.
- Anti-Pattern 2: the broken case is an S3 object with no metadata row when the second call fails. The FIX uses S3 and Dynamo, still two calls with no shared transaction, so the same half write can happen.
- 14, Swing sequence: the app calls `createUI(JButton)` on the look and feel. `createUI` is a static method of the UI classes, and the app goes through `UIManager`. Doubt, needs source.
- AWS SDK part: each HTTP client builder is said to produce "HTTP request executor, connection manager, response parser, retry handler". Parsing and retries belong to the SDK client. Doubt, needs source.

## creational/builder/builder.md

Clips

- **old-discount-rides-along** (B): one builder is used twice, the second order keeps every field that was not set again, such as the first order's discount code.

Uses a clip of another page

- Anti-Pattern 2, list shared with the built object: **snapshot-shares-the-live-list** (behavioral/memento).
- Anti-Pattern 3, one builder for two threads: **shared-strategy-field-overwritten** (behavioral/strategy) is the same race. Fix the page fault first.

Stills: none, class diagram, sequence and two flowcharts are there.

Page faults

- Anti-Pattern 3: "Thread A: build() — may get \"user-B\" header". `HttpRequest.Builder.header` adds a value and does not replace it (`setHeader` does). So the shared builder keeps every user's ID and each later request carries all of them, even with one thread.
- Anti-Pattern 1: "a production incident at a payment company in 2022" has no source. Needs source.

## creational/factory_method/factory_method.md

Clips: none. The sequence diagram shows the hook call, and the rest is class structure.

Stills: none.

Page faults

- 14, diagram and caption: HikariCP calls the driver "when the pool of 10 connections is exhausted". A full pool never makes an eleventh connection, the caller waits. New connections are made while the pool is below its size. The "pool exhausted? yes -> DriverManager" branch is wrong.
- Code comment: HikariCP grows the pool through `DriverManager.getConnection`. HikariCP's own data source is said to call `Driver.connect` directly. Doubt, needs source.

## creational/prototype/prototype.md

Clips

- **copy-goes-into-the-book-first** (B): the deep copy writes each new object into a map before it follows the links, so the way back finds it and the loop ends.

Uses a clip of another page

- Shallow against deep copy (6 and Anti-Pattern 1): **snapshot-shares-the-live-list** (behavioral/memento) is the same mechanism. If it is drawn from this page: archer a1 sets targetId 42 in the shared BehaviorTree and a2 reads 42.

Stills: none, the two text blocks, the sequence and the flowcharts are there.

Page faults

- Anti-Pattern 3: a cycle "or a shared root is reachable from multiple paths — the clone recurses infinitely". A shared object with no way back is only copied two times.
- GameEntity code: the comment puts `behaviorTree` under "Intrinsic state: shared across all instances", and the copy constructor makes a new one for each clone.

## creational/singleton/singleton.md

Clips

- **two-first-uses-wait-for-each-other** (B): class A's static setup needs B and B's needs A, two threads each hold one init lock and wait for the other with no error.
- **six-pods-run-the-job-six-times** (B): each process has its own "single" object, so a job that must run once runs once per pod.

Uses a clip of another page

- DCL without volatile: **address-given-out-before-the-house-is-built** (cs_fundamentals).

Stills: none, the class diagram, both flowcharts and the tables are there.

Page faults

- 8 "Hardware access": a Singleton for a port or GPU because "only one process should control it". Section 9 says each process has its own Singleton, so it cannot do that.

## creational/creational.md

Clips

- **fresh-bean-handed-over-only-once** (A)
  - Heading: 10, first pitfall, and the Q on a prototype helper
  - Idea: "new every time" is asked only when the singleton is built, so all users then write into one cart.
  - Rests on: "Spring injects a `@Scope(\"prototype\")` dependency once, when the singleton is built, so every request shares that one instance."
  - Steps: 1 the container makes a controller, one time. 2 it makes one cart and plugs it in. 3 user A adds a book. 4 user B adds a lamp. 5 B sees the book and the lamp. 6 again with a provider: each request asks, each gets its own cart.
  - Numbers: two users and two items are example values.
  - Diagram: none, new.
  - Same idea: `spring/` bean scope pages, `dependency_injection_and_testability`.
- **first-call-decides-the-client** (B): one static field keeps the client of the first provider asked, so a later request for a second provider gets the first one.

Stills: none, the flowchart, the quadrant chart and the tables are there.

Page faults

- 14, defect 1: "Nine parameters, five of them `int` or `boolean`". The call in the code has six: 5_000, 30_000, 3, true, false, 200.

## dependency_injection_and_testability/dependency_injection_and_testability.md

Clips

- **same-test-passes-at-noon-fails-at-night** (B): code that asks the wall clock gives a test result that depends on the hour; an injected frozen clock gives one result.
- **right-answer-red-tests** (B): a change keeps the output and alters the calls, so tests that check calls fail and a test that checks the value passes.

Uses a clip of another page

- Static state leaking between tests (10): **test-leaves-state-for-the-next** (anti_patterns).
- Service Locator against DI (4.3): **missing-service-fails-mid-call** (anti_patterns/ServiceLocator).

Stills: none, two class diagrams, the wiring flowchart and the core and shell flowchart are there.

Page faults: none.

## design_principles/Composition_over_Inheritance.md

Clips

- **three-adds-counted-as-six** (A)
  - Heading: 6, Self-use: the bug inheritance hides
  - Idea: the parent's addAll calls add on the child, so a counter in both methods counts each item twice.
  - Rests on: "`addAll()` is inherited from `AbstractCollection`, which calls `add()` once per element"
  - Steps: 1 a child box on a HashSet, count 0. 2 call addAll with a, b, c. 3 the child adds 3: count 3. 4 it hands the call to the parent. 5 the parent calls add for a, and the call lands in the child again: 4, 5, 6. 6 again with a wrapper: the inner set calls its own add, count stays 3.
  - Numbers: 3 items, count 6 against 3 (page).
  - Diagram: none, new.
  - Same idea: `java/` collections or Effective Java pages.
- **base-stops-calling-the-override** (B): the parent no longer calls doB from doA, so the child's extra work stops with no change in the child.

Uses a clip of another page

- 14, retry fix in one exporter only: **fix-reaches-one-copy-of-three** (anti_patterns/Copy_Paste_Programming).

Stills

- 14: a grid of 2 formats by 3 destinations with one class in each cell (6, then 9 with XLSX), beside 3 formatters plus 3 destinations on one exporter.

Page faults: none.

## design_principles/design_principles.md

Clips: none of its own. Each principle has its own page, and the tension map and decision guide are stills.

Uses a clip of another page

- 6, counter Stack breaks order through inherited add: still only, see **three-adds-counted-as-six** (Composition_over_Inheritance) for the inheritance clip.
- 14, refund window in UI, API and job: **fix-reaches-one-copy-of-three** (anti_patterns/Copy_Paste_Programming).

Stills: none, the map, the stack diagram, the decision guide and the tables cover it.

Page faults

- 8 table heading rows aside, 12 says "After 18 months, you have 5 slightly different versions" with no source. Doubt, minor.

## design_principles/DRY.md

Clips

- **merged-tax-function-grows-flags** (B): two look-alike tax functions become one, the rules part, flags pile up, and a contractor change alters employee pay.

Uses a clip of another page

- 6 email rule in three services, 10 rounding bug, 14 discount cap: **fix-reaches-one-copy-of-three** (anti_patterns/Copy_Paste_Programming). The 14 case adds a copy in SQL that text search cannot find.

Stills

- 14: the four copies of one rule (two BigDecimal, one double, one SQL) with old and new cap on each, one left at 50.

Page faults

- 2 says "Tolerate duplication (WET, Write Everything Twice) first", 4 calls WET "the anti-pattern opposite of DRY". Doubt, minor: the two read as opposite advice.

## design_principles/GRASP.md

Clips

- **same-number-two-meanings** (B): two services agree that 3 means shipped, a third maps 3 to on hold, and shipped orders are held.

Stills

- 6.4 or 10: two long arguments swapped in `new Transfer(from, to, amount)`, it compiles, money moves the wrong way; with `AccountId` types it does not compile.

Page faults

- 4.1 ranks Meaning weaker than Position ("Name, Type, Meaning, Position", weakest to strongest). The 5 quadrant chart puts "Meaning across services" at y 0.5, higher on Weak to Strong than "Position across modules" at 0.45.
- 5 chart puts "Position across modules" bottom right, labelled "Acceptable". Its caption says "across a module or service boundary it should be weakened first", and 10 treats swapped positions as a money bug. Doubt on intent.

## design_principles/KISS.md

Clips: none. The page argues about class counts, which a still shows.

Uses a clip of another page

- 14, a swallowed load error falls back to a channel that does nothing: see **noop-gateway-ships-unpaid**.

Stills: none, the gate flowchart and the class diagram cover it.

Page faults

- 6 shows four types plus "3 more Factory and Manager classes" (seven), then a Q&A calls it "the six-class factory/strategy/manager chain". Minor.

## design_principles/LawOfDemeter.md

Clips: none. The two sequence diagrams show the chain and the delegate calls.

Uses a clip of another page

- 10.3 N+1 behind a lazy chain: **one-query-per-row**.

Stills

- 14: before, four callers each walk customer, address and country (63 chain sites); after, all call `order.shippingAddress()` (9 calls). The gift order shows the two missed sites printing the buyer's home address.

Page faults: none.

## design_principles/PrinciplesBeyondSolid.md

Clips

- **import-walks-around-the-check** (B): the controller checks the value, the CSV job calls the service directly, blank emails load, and the failure shows a week later in another job.

Uses a clip of another page

- 10.3 `isEmpty()` then `remove()` on a shared queue: same gap as **two-threads-both-see-null**.

Stills: none, the ask and tell sequence, the 48 against 5 grid and the state diagram cover it.

Page faults

- 6.4 comment says `"1,234.50" becomes 1.2345`. The code gives "1.234.50", and `Double.parseDouble` throws `NumberFormatException` on two points.
- 6.2 comment "skips a ticket when DEBUG is on" and 10.2 "Enabling DEBUG logging ... skipped every second invoice number". Java evaluates `counter.getNextTicket()` before `log.debug` checks the level, so it runs with DEBUG off too.
- 14 title says the shipment table "Allowed 43 Impossible States". 43 is the count for the 5 `Connection` example (3 states, 4 nullable fields). The shipment entity has 5 statuses and "eight nullable columns".

## design_principles/ProgramToInterface.md

Clips: none. The before and after class diagrams show the whole point.

Stills: none, both class structures are drawn.

Page faults

- 10.1 says removing single-implementation interfaces "cut the type count by a third". 331 of 340 such pairs gives 331 fewer types; a third needs about 1,000 types in all, which the page does not state. Doubt only.

## design_principles/YAGNI.md

Clips: none. The page argues from costs and cases, which its tables show.

Uses a clip of another page

- 14, a cache key with no tenant ID serves one tenant's settings to another: **two-companies-one-cache-key**.

Stills: none, the flowchart and tables cover it.

Page faults: none.

## oop_and_uml_foundations/oop_and_uml_foundations.md

Clips

- **delete-the-whole-see-what-stays** (B): delete an Order and its line items go with it; delete a Department and its employees remain.

Uses a clip of another page

- 3 `Square extends Rectangle`: see the clip on solid_principles/LiskovSubstitution.
- 10 insert at the bottom of an `ArrayList` stack: see **three-adds-counted-as-six** (same family, still only here).

Stills

- 4: the six arrows on one row each with a pair of example classes. The table names the notation in words and no diagram shows all six side by side.

Page faults

- 14 caption says "Every relationship type from §4 appears exactly once". §4 lists six. The diagram has no aggregation and no generalization, and association appears more than once.

## refactoring/refactoring.md

Clips

- **try-note-revert-then-take-a-leaf** (B): a naive move breaks, the missing steps go on a graph, the code is put back, and a leaf is done first, up to the goal.
- **old-and-new-part-behind-one-interface** (B): callers move to an interface, the new part is built switched off, traffic flips by flag, the old part is deleted.

Uses a clip of another page

- 6.9 expand, migrate, contract on a method signature: the flowchart is there; same three phases as **rename-column-two-versions**.
- 10 Knight Capital: **old-flag-wakes-dead-code** (anti_patterns).
- 7 Example 5 booleans to one state field: see the State clips.

Stills: none, the class shapes, pattern tree, Mikado graph and state diagram are there.

Page faults

- 6.4 `record Student(double orderAmount)` while `calculateDiscount` also takes `orderAmount`: the arm tests `s.orderAmount() > 100` and takes 5% of the other value, so two amounts can disagree.
- 14 calls the five boolean flags "Refused-Bequest-adjacent" and "Refused Bequest via flags". 4.1 defines Refused Bequest as a subclass that overrides inherited methods to throw or no-op.
- 7 Example 2 calls a static `create` with a `switch` "Factory Method". Doubt: that is a simple factory, not the GoF pattern.

## solid_principles/DependencyInversion.md

Clips: none. The before and after class diagrams show the turn of the arrows.

Stills: none, both class diagrams and the layer flowchart are there.

Page faults: none.

## solid_principles/InterfaceSegregation.md

Clips: none. The fat interface and the split are two class diagrams.

Stills: none, both class diagrams are there.

Page faults

- Worker violation text says testing needs "the entire `Worker` interface (12+ methods in a real-world analog)" while the interface shown has seven. Not wrong, only an aside. No real fault found.

## solid_principles/LiskovSubstitution.md

Clips

- **square-changes-the-height-too** (B): the caller doubles a width, the square also doubles its height, and the assert on the old height fails.
- **search-misses-in-a-list-left-unsorted** (B): the subclass skips the sort, binary search on 5, 1, 3 looks in the wrong half, and returns "not found" with no error.

Stills: none, the sequence and both hierarchies are there.

Page faults: none.

## solid_principles/OpenClosed.md

Clips: none. The class diagram and the choice flowchart show it.

Stills: none, both are there.

Page faults: none.

## solid_principles/SingleResponsibility.md

Clips: none. Before and after class diagrams show the split by actor.

Stills: none, both are there.

Page faults: none.

## solid_principles/solid_principles.md

Clips

- **fake-keeps-order-the-database-does-not** (B): the in-memory fake returns rows as inserted so the test passes, the query with no ORDER BY returns them shuffled in production.

Uses a clip of another page

- 14 `capture()` does nothing and reports success: see **noop-gateway-ships-unpaid**.
- 10 `Arrays.asList` passed to code that appends: still only, see solid_principles/LiskovSubstitution.

Stills: none, the chain of five, the case table and the component table cover it.

Page faults

- 6.2 table says "A rate change edits one 5-line class". `TaxPolicy` takes the rate in its constructor, and 0.18 is written in the composition root.
- 6.2 says the class became "seven types". The code names InvoiceService, TaxPolicy, three interfaces and three implementations (eight). Minor.

## structural/adapter/adapter.md

Clips: none. The sequence diagram shows one call translated, which is the whole pattern.

Stills: none, both variants, the sequence and the migration diagram are there.

Page faults

- 14 says the 40 call sites invoke `LdapAuthService` and need "zero changes". They must first move from `bind` and `searchByUid` to the new `AuthProvider` methods. Doubt: true only from the flag flip onward.

## structural/bridge/bridge.md

Clips

- **one-new-format-three-new-classes** (B): a channel by format grid gains a row and a column (9 to 16 classes), the two-list version gains one box each.

Stills: none, the explosion, structure and runtime diagrams are there.

Page faults

- 14 names `log4j-slf4j2-impl`'s `Log4jLogger` a Bridge implementor, structural/adapter names the same class an adapter. Doubt, cross-page.

## structural/composite/composite.md

Clips: none new.

Uses a clip of another page

- `getSize()` walks down and the sums come back up: see **value-climbs-the-tree**.
- Q&A on one node under two parents, and pitfall 1 on cycles: see **shared-node-counted-twice**.

Stills: none, structure, traversal and task tree diagrams are there.

Page faults

- 14 says `TaskGroup` "runs children in dependency order". `executeSafe` loops over `children` in insertion order and never reads `dependencies()`.
- 14 "a task DAG of ~10,000 nodes" and "~9,200 of 10,000 leaves returned `cached`". Groups are nodes too, so leaves are fewer than 10,000.

## structural/decorator/decorator.md

Clips

- **retry-outside-the-breaker** (B): swap the two wrappers and one failing call adds three marks to the breaker window where it added one.
- **inner-close-drops-the-buffer** (B): bytes wait in the buffer layer, closing the file underneath leaves them there, closing the outer layer flushes them down.

Uses a clip of another page

- 14 breaker opening and probing: see **breaker-opens-and-tests**. Retry with backoff: see **retry-storm-with-jitter**.

Stills: none, class, call chain and HTTP stack diagrams are there.

Page faults

- 14 says the breaker cut waits "from a 30s timeout". `BaseHttpClient` sets a 2s connect and 5s request timeout.
- 14 "Metrics decorator: emits 4 timer samples and 1 counter per call". `MetricsClient` records one timer and no counter.

## structural/facade/facade.md

Clips

- **email-leaves-before-the-rollback** (B): the facade method sends the mail inside its transaction, a later step fails, the rows roll back and the mail is already with the customer.

Stills: none, the class, call sequence and S3Client diagrams cover it.

Page faults

- 14 "Splitting the 80-method `OrderFacade` into the 3 focused facades of the migration story". The migration story splits `OrderManager` with 78 public methods.
- 14 S3Client diagram: `HttpTransport --> CredentialsProviderChain`. Doubt, signing needs credentials, the transport should not. needs source

## structural/flyweight/flyweight.md

Clips: none new.

Uses a clip of another page

- Q&A sets `glyph.color` then calls `render()` from two threads: see **shared-strategy-field-overwritten**.
- 14 check then put, both threads rasterize: see **two-threads-both-see-null**.

Stills: none, pool hit and miss, the intrinsic and extrinsic map and the memory sum are there.

Page faults

- 14 migration story: "600k allocations/second" for a fresh object per character per frame. The page gives ~1,000 visible characters at 60 FPS, which is 60k/s.

## structural/proxy/proxy.md

Clips

- **self-call-skips-the-proxy** (A)
  - Heading: ## 14. Real-World Usage, Anti-patterns 1 (also the Q&A on self-invocation)
  - Idea: advice lives in the wrapper, so a call that starts inside the object never crosses it.
  - Rests on: "inside `totalFor()`, `this` refers to the raw target object, so `this.unitPrice(sku)` is a plain Java method call that never reaches the `CacheInterceptor` or `TransactionInterceptor`."
  - Steps: proxy ring around PriceService with a cache; outside call to unitPrice goes through the ring, miss, stored; same call again stops at the ring, hit; caller calls totalFor, passes in; totalFor calls this.unitPrice inside the ring; no cache check, slow lookup again and again; move unitPrice to a second bean with its own ring; the call crosses it and hits.
  - Numbers: 800ms p99 seen, 14ms after the fix, hit ratio 0% (14 Performance).
  - Diagram: adds to the CGLIB sequence diagram, which only has the case as a note.
  - Same idea: the Spring section pages on proxies and transactions.

Uses a clip of another page

- 14 lazy load and the closed session, 6 cache hit or miss: the still diagrams are enough.
- Q&A remote proxy in a loop of 500: see **n-plus-one-round-trips**.

Stills: none, class, lazy load, guard and cache, and chain diagrams are there.

Page faults

- 14 migration story: helpers called by `this.` "ran outside a transaction" and an update "should have rolled back the parent transaction" did not. A self call inside a `@Transactional` parent still runs in the parent's transaction. Doubt.

## structural/structural.md

Clips: none new.

Uses a clip of another page

- 10 self invocation: see **self-call-skips-the-proxy**.
- 8 retry and breaker order: see **retry-outside-the-breaker**.
- 14 provider call inside a transaction: see **rollback-stops-at-the-network**. Retried charge: see **idempotency-key-retry**.

Stills: none, the decision tree and interaction map cover it.

Page faults

- 14 `StripeGateway` maps every other `StripeException` to "transient: safe to retry" and `RetryingGateway` makes 3 tries. `charge` passes no idempotency key, so a timeout after success can charge twice.

## pattern_comparisons/Adapter_vs_Bridge_vs_Facade.md

Clips: none, the three shapes are fixed structures and the two sequences show the calls.

Stills: none, class, sequence and summary diagrams are there.

Page faults: none seen.

## pattern_comparisons/ChainOfResponsibility_vs_Command.md

Clips: none new.

Uses a clip of another page

- Unclaimed request: see **request-falls-off-the-end**. Undo stack: see **undo-redo-two-stacks**.

Stills: none, class, sequence and decision diagrams are there.

Page faults: none seen.

## pattern_comparisons/Command_vs_Strategy.md

Clips: none new.

Uses a clip of another page

- Cut and paste popped from the history: see **undo-redo-two-stacks**.

Stills: none, class, decision and sort command diagrams are there.

Page faults: none seen.

## pattern_comparisons/Composite_vs_Decorator.md

Clips: none new, the read chain sequence is drawn. Tree sums: see **value-climbs-the-tree**.

Stills: none, class diagrams, chain sequence and decision chart are there.

Page faults

- Decorator demo wraps `Encrypted` then `Compressed`, so it compresses ciphertext, the order the Decorator page calls useless. Doubt, the methods only add labels.

## pattern_comparisons/DecisionFlowchart.md

Clips: none, a lookup page of choices and tables.

Stills: none, the tree and three sequence diagrams are there.

Page faults

- Permission diagram: `Real-->>Client: response` goes past the Proxy, though the Proxy is the client's only entry point.

## pattern_comparisons/Decorator_vs_Proxy.md

Clips: none, both call chains are drawn. Lazy load and layered text are on the pattern pages.

Stills: none, class diagrams and two sequences are there.

Page faults

- Q&A test says removing a Proxy loses only caching or laziness, a Decorator changes the result, and gives "no more buffering" as a changed result. Buffering does not change the result. Doubt.

## pattern_comparisons/Factory_vs_AbstractFactory_vs_Builder.md

Clips: none, object construction steps are plain in the code.

Stills: none, the three class diagrams and the decision chart are there.

Page faults: none seen.

## pattern_comparisons/InterviewQuestions.md

Clips

- **undo-grows-a-branch** (B): a pointer walks back up a history tree, a new edit starts a second branch and the old redo path stays.

Uses a clip of another page

- Circuit breaker state diagram: see **breaker-opens-and-tests**. Undo and redo stacks: see **undo-redo-two-stacks**.

Stills: none, a Q&A page that points at the pattern pages.

Page faults

- The Proxy answer lists "Logging / Monitoring Proxy". The Proxy vs Decorator answer says "logging wrappers are Decorators".

## pattern_comparisons/Observer_vs_Mediator.md

Clips: none new, both message flows are drawn.

Uses a clip of another page

- Q&A on a handler that calls the mediator again: see **slider-and-field-ping-forever**.

Stills: none, class diagrams and sequences are there.

Page faults: none seen.

## pattern_comparisons/PatternCombinations.md

Clips: none new.

Uses a clip of another page

- Snapshot pushed before each command: see **undo-redo-two-stacks**.
- ATM state gates the command: see the State pattern page's clips.

Stills: none, the pair chart, the tree diagram and the matrix cover it.

Page faults

- `AuditingProxy` calls observers only after `method.invoke` returns. A call that throws leaves no audit event, and the `InvocationTargetException` is not unwrapped.

## pattern_comparisons/pattern_comparisons.md

Clips: none, a lookup page of choices and tables.

Stills: none, the relationship map and selection guide are there.

Page faults

- 7 says `BufferedInputStream` "changes what `read()` returns". It returns the same bytes, only with fewer reads underneath.
- 14 says "Two removed one (the Singleton and the event mesh)". The table replaces them with DI singleton scope and a Mediator.

## pattern_comparisons/Singleton_vs_DI_Container.md

Clips: none new.

Uses a clip of another page

- Test isolation: **test-leaves-state-for-the-next** (`anti_patterns/Singleton_Abuse.md`).
- ThreadLocal bleed: **name-tag-left-on-the-worker** (backend).

Stills: none, both class diagrams and the choice flowchart are there.

Page faults

- Caption: "The only branch that reaches a classic Singleton and stays there is "no mutable state, and no test will ever need to swap it out"". The flowchart has two such branches, one for mutable state with one real-world referent, and neither asks about tests on the stateless side.

## pattern_comparisons/Strategy_vs_State.md

Clips: none new, both runs have sequence diagrams.

Uses a clip of another page

- State swapping itself: **same-call-new-answer** (`behavioral/state`).

Stills: none.

Page faults: none seen.

## pattern_comparisons/Template_vs_Strategy.md

Clips: none, class diagrams and the hybrid sequence show it.

Stills: none.

Page faults: none seen.

## pattern_comparisons/Visitor_vs_PatternMatching.md

Clips

- **new-case-falls-into-default** (B): a third subtype joins the sealed list, `default` swallows it at run time, then removing `default` turns it into a build error.

Uses a clip of another page

- Double dispatch: **two-hops-pick-the-method** (`behavioral/visitor`).

Stills: none, code pairs and the choice flowchart are there.

Page faults

- Confusion point 4: a sealed `switch` with no `default` "never reaches production with a silently unhandled type". A subtype added in a separately compiled jar gets past the old switch and throws `MatchException` at run time. It is not silent, but the compile check did not stop it.

## system_design_problems/ATM.md

Clips

- **greedy-takes-the-fifty-and-fails** (B): one $50 and three $20s, withdraw $60: greedy takes the $50, cannot make $10, rejects. Put it back and three $20s pay it.
- **eject-resets-the-pin-counter** (B): two wrong PINs, eject, insert again, and the counter is 0.

Stills: none, state, class, dispense and sequence diagrams are there.

Page faults

- Security table: "card is blocked and session cleared after 3 failures". `ATM.java` prints "Card blocked" but only clears the account and returns to `IdleState`. Each insert makes `new CardInsertedState()` with counter 0, so guesses have no limit.
- "canonical (each note divides evenly into the ones above it, as US $100/$50/$20/$10 nearly is)". This is not what canonical means: $20 does not divide $50, and greedy is still optimal on that set with unlimited notes.
- Network timeout: "On timeout: call `rollback()` to cancel any partial state change". The same page says the call "might have actually succeeded". A rollback then credits back cash that was paid out, and a `CompletableFuture` timeout does not stop the running call.

## system_design_problems/CacheManager.md

Clips

- **newcomer-is-its-own-victim** (B): insert then evict under LFU, and the key just written has the lowest count and leaves at once.
- **stale-deadlines-pile-up** (B): one key replaced many times keeps one map entry and adds one heap deadline for each put.
- **one-sequence-three-victims** (B): the same nine calls, then `put d`: LRU drops b, LFU drops c, FIFO drops a.

Uses a clip of another page

- Stampede and single flight: **cache-stampede-one-refill** (hld).
- `remove(key)` while a load is running, then the old value is stored: **stale-set-lease** (hld). The page does not cover this race.

Stills: none, class, put flow, load sequence and TTL timeline are there.

Page faults

- "Memory bounded by the configured size, per segment". Each `put` with a TTL adds a `Deadline` that stays until it is due, so the heap grows with write rate times TTL, not with size. The page says only that the heap "drains naturally".
- "`get` and `put` are O(1) for LRU and FIFO". A `put` with a TTL also adds to a `PriorityQueue`, which is O(log n).
- `getOrLoad` runs while `remove(key)` changes nothing in `inFlight`, so an invalidation during a load is lost and the old value stays until its TTL. The pod invalidation answer ("every pod calls `remove`") rests on it.

## system_design_problems/CarRental.md

Clips

- **cancel-strands-the-next-pickup** (A)
  - Heading: State / Flow, "The three checks inside tryAdd", and the Q "Can it still be invalid?"
  - Idea: each booking is checked against its neighbours when it is added, but a cancel removes a link from the chain and checks nothing.
  - Rests on: "The calendar must stay a continuous path through branches, not just a set of disjoint intervals."
  - Steps: 1 SUV-1 at SFO. 2 booking SFO to LAX, the car icon moves to LAX. 3 booking LAX to LAX is accepted. 4 cancel the first booking. 5 the block leaves the calendar, the car slides back to SFO. 6 the second customer stands at LAX with no car. 7 fix: cancel checks the next pickup and raises the same "at risk" event.
  - Numbers: Dec 10 to 12 and Dec 14 to 15 from the sample output.
  - Diagram: none for this, new.
  - Same idea: none found.
- **three-checks-on-one-calendar** (B): one request fails on time, one on place, one because it strands the next pickup, then one passes.
- **discount-wraps-the-insurance** (B): 240 + 45, 10% of the total gives 256.50, 10% of rental only gives 261.00.

Stills: none, class, state, sequence, flow and the ASCII calendar are there.

Page faults

- "The calendar must stay a continuous path through branches". `cancel()` in `CarRental.java` calls `calendars.get(...).remove(r)` with no check, so cancelling a one-way rental leaves the next booking with a pickup where the car is not.

## system_design_problems/ChessGame.md

Clips

- **try-the-move-then-take-it-back** (B): a pinned piece moves on the real board, the king is now attacked, and `undo()` puts it back before anyone is told.
- **castling-undo-leaves-the-rook** (B): a `Move` with one piece undoes the king and leaves the rook where it went.

Stills: none, class, sequence and state diagrams are there.

Page faults: none seen.

## system_design_problems/ConnectFour.md

Clips

- **disc-fills-the-gap** (B): R R _ R, a disc drops into the gap, a one-way walk counts 2 and a two-way walk counts 4.
- **double-click-plays-for-the-opponent** (B): the second request arrives after the turn flipped and drops a yellow disc, then the move number rejects it.
- **shift-and-find-four** (B): the bitboard shifts and ANDs twice, and the empty top bit of each column stops a line from wrapping.

Uses a clip of another page

- Row version on several servers: **version-check-and-retry**.

Stills: none, ASCII boards, flowcharts and the state diagram are there.

Page faults: none seen.

## system_design_problems/ElevatorSystem.md

Clips

- **nearest-idle-or-already-passing** (B): cars at 1, 5 and 8, a call at 6 up: least-loaded may send the car at 1, the cost function sends the car already going up.
- **queue-order-or-floor-order** (B): stops pressed 6, 2, 3 are served 2, 3, 6, with the path length of each order.
- **call-frozen-in-a-stopped-car** (B): an emergency stop keeps floor 8 in that car's queue, and no other car takes it.

Stills

- Place: "SCAN vs FCFS Tradeoffs". Shape: one shaft with three cars. Facts: E1 at 1, E2 at 5 going up, E3 at 8, hall call 6 up; 5 floors for E1, 1 for E2.

Page faults

- Sequence diagram: after the car serves floor 3 and closes its door, `emergencyStop()` shows "MOVING to MAINTENANCE". With no more stops the car is STOPPED at that point.
- "adding a new state requires no changes to `ElevatorCar`". `ElevatorSystem.java` tests `instanceof MaintenanceState` in `step()` and `isAvailable()`.
- The last answer but one says MAINTENANCE is like DRAINING, "while existing pods finish". The page's own output says "the queue is frozen, not served".

## system_design_problems/FeedGenerator.md

Clips

- **post-vanishes-below-the-threshold** (B): an author over 1,000 followers posts with no push, then drops to 999, and the post is in no inbox and is no longer pulled.
- **score-cursor-drifts** (B): scores fall between two page requests, so a post already shown drops below the cursor and comes back.

Uses a clip of another page

- Push, pull and hybrid fan-out: **celebrity-fan-out** (hld).
- Offset against keyset: **offset-page-shifts** (hld).

Stills: none, class, fan-out flow, ASCII offset and sequence diagrams are there.

Page faults

- "an author who crosses it simply stops being pushed for new posts". `candidates()` calls `isCelebrity` at read time, so an author who crosses back down loses every post made while pulled.

## system_design_problems/FileSystem.md

Clips

- **folder-moved-into-its-own-child** (B): move `/a` under `/a/b`, the pair cuts loose from the root and points at itself, then the ancestor walk rejects it.

Stills: none, class diagram and the `mv` flow are there.

Page faults

- "so a 100,000-level deep tree cannot throw `StackOverflowError`". Only `find` uses a stack. `size()` and `path()` on the same page are recursive, so `du` on that tree still overflows.
- "`instanceof FsDirectory d` checks and pattern-matching `switch` over node types are exhaustive and checked by the compiler". The compiler does not check `instanceof` chains for exhaustiveness.

## system_design_problems/FoodDelivery.md

Clips

- **coupon-goes-below-zero** (B): $18.44 passes a $20 coupon to -1.56, tax makes it -1.64, then `Math.max` holds it at 0.

Stills: none, class, choice flowchart, state and sequence diagrams are there.

Page faults

- The `RestaurantNotifier` answer: "A restaurant that accepted an order and is midway through `PREPARING` when the customer cancels (a legal transition from `ACCEPTED`)". The table forbids `PREPARING -> CANCELLED`.
- Sample output: after the partner is assigned, the customer is told a second time "ready and waiting for a delivery partner", because `announceAssignment()` reaches `CustomerNotifier` with the status unchanged.

## system_design_problems/KeyValueStore.md

Clips

- **read-falls-through-the-layers** (A)
  - Heading: State / Flow, "get(key) lookup order", and the Q on nested transactions.
  - Idea: each `begin` puts a sheet over the committed map, a read looks from the top sheet down, and only the last commit writes the map.
  - Rests on: "The first layer that mentions the key wins, including a delete marker, which returns empty."
  - Steps: 1 map holds balance 100. 2 begin, set 150 on sheet 1. 3 begin, delete balance: a delete mark on sheet 2. 4 get stops at the mark: empty. 5 rollback drops sheet 2, get reads 150. 6 another session still reads 100. 7 commit pours sheet 1 into the map. 8 the other session reads 150.
  - Numbers: 100, 150 from the page's problem statement and output.
  - Diagram: none for this, new.
  - Same idea: none found.
- **old-deadline-kills-the-new-value** (B): a key is refreshed, its first deadline comes due, and the version check stops the sweep from deleting the new value.

Uses a clip of another page

- Two buyers on one stock count: **version-check-and-retry**.

Stills

- Place: "Stack of layers for nested transactions". Shape: two sheets stacked over the committed map, with the read arrow going down. Facts: delete mark stops the read, rollback removes one sheet.

Page faults

- "An inner rollback pops only the top layer, restoring exactly the state at the matching `begin()`". `baseVersions` is not restored, so a key touched only in the rolled-back layer can still fail the outer commit.

## system_design_problems/LibraryManagement.md

Clips

- **reserved-copy-nobody-can-take** (B): a return flips the copy to RESERVED and polls the queue, no call can claim it, and the next borrower sees no copy.

Stills: none, class diagrams and the reservation sequence are there.

Page faults: none seen beyond the gap the page names itself.

## system_design_problems/LoggingFramework.md

Clips

- **level-stops-appenders-add-up** (B): a record walks up the logger names: the level search stops at the first one set, the appender search collects all the way to root.
- **full-queue-three-policies** (B): a slow disk fills a queue of four: BLOCK stops the caller, DROP_OLDEST loses the head, DROP_NEWEST loses the arrival.
- **two-threads-roll-the-file** (B): both see the file over size, both open a new one, and one writer is lost.

Stills

- Place: "Chain of Responsibility, logger hierarchy". Shape: tree root, com, com.app, com.app.service, PaymentService with level and appenders on each. Facts from `main()`: root INFO with console, com.app.service DEBUG with async file.

Page faults

- "No log lines are lost on a clean shutdown". `close()` does `worker.join(2000)` and then closes the delegate, so a long queue on a slow disk loses records.
- "A blocked or slow appender must not deadlock or indefinitely stall the calling thread". `DropPolicy.BLOCK` calls `queue.put`, which waits with no limit, and a delegate that throws kills the only worker.
- "All three cost one `int` comparison when disabled". `info(String, Object...)` builds the varargs array and boxes `42.00` before the check, a capturing `Supplier` is an object, and `effectiveLevel()` walks the parent chain.
- Sequence diagram and table say the worker calls `queue.take()`. The code calls `queue.poll(200, ...)`.

## system_design_problems/LRUCache.md

Clips: none new, owners elsewhere cover every idea.

Uses a clip of another page

- Map entry and list node, a read moves to the front: **use-moves-to-the-front** (cs_fundamentals LRU case study).
- Same calls, LRU and LFU drop different keys: **last-use-or-number-of-uses** (hld).
- Why `get` needs the lock: **two-reads-rewire-one-list** (java).

Stills: none, class, sequence, both flowcharts and the list layout are there.

Page faults

- "`head` holds the most-recently-used node (evicted last); `tail` holds the least-recently-used node". The same page says `head` and `tail` are dummy nodes that never hold data.

## system_design_problems/MeetingScheduler.md

Clips

- **only-the-last-start-can-clash** (B): blocks on a line, the lookup jumps to the last one starting before the new end, and every earlier one ends sooner.
- **cursor-walks-the-busy-blocks** (B): two people's busy blocks sorted, a cursor moves to the later end and leaves the gaps.

Uses a clip of another page

- Meeting Rooms II: **two-rows-of-starts-and-ends** (cs_fundamentals).

Stills

- Place: "Why one lowerEntry is enough". Shape: a time line with disjoint blocks and the new slot. Facts: starts and ends are in the same order, 10:00-10:30 and 10:30-11:00 do not clash.

Page faults: none seen.

## system_design_problems/NotificationService.md

Clips

- **claimed-key-still-sends-twice** (B): the key is claimed, the provider accepts, the answer is lost, and the loop calls `delegate.send` again with no second check. Fix the page first.

Uses a clip of another page

- Lost answer and retry: **idempotency-key-retry** (hld api_design).
- One pool per channel: **slow-service-takes-all-threads** (hld resilience_patterns).
- Throttle bucket: **tokens-fill-the-bucket** (hld). Backoff: **retry-storm-with-jitter** shows why this code needs jitter.

Stills: none, class, state, filter flowchart are there.

Page faults

- The main claim is false. "a retry after a lost acknowledgement becomes a no-op instead of a second send". `RetryingChannel.send` calls `sentKeys.add` once, before the loop. Each retry in the loop calls `delegate.send(n)` again. The "broken" and "fixed" versions retry the same way. Only a second `submit()` is stopped.
- A dead-lettered key stays in `sentKeys`, so a resubmit is skipped and the message never goes out.
- A skipped duplicate keeps status `QUEUED` and listeners get it. The page says "a listener only ever observes a terminal status".
- "Bounded memory ... not one per all-time user". Buckets are never removed ("which this 90-minute design does not implement"), and `sentKeys` only grows.
- "Adding a sixth channel touches zero existing classes". The page's own Q&A edits `ChannelType` and `ChannelFactory.REGISTRY`.

## system_design_problems/OnlineAuction.md

Clips

- **late-bid-pushes-the-end** (B): a bid 10 seconds before the end, fixed end closes, soft close moves the end to 13:01:50 and lets the answer in.
- **late-scheduler-bid-closes-the-auction** (B): the close job is late, the first bid after the end closes the auction under the lock and is rejected.

Uses a clip of another page

- Maximum hidden, price moves (the five-bid table): **hidden-top-bid-moves-the-price** (hld).
- Two bids overwrite each other: **lost-update-last-item** (database).

Stills: none, class, sequence, state and bid flowchart are there.

Page faults

- `resultsByRequestId.computeIfAbsent` runs the whole bid, the lock wait and the listeners inside the map function. A hot auction can then block other request ids in the same map bin, against "No contention across auctions". The text says the lookup "sits outside" the lock, but the map bin is held for the whole bid.

## system_design_problems/OnlineBookingSystem.md

Clips: none new, owners elsewhere cover every idea.

Uses a clip of another page

- Two users read "free" and both book: **lost-update-last-item** (database).
- The version column rejects the loser: **version-check-and-retry** (hld).
- Hold with expiry: **seat-hold-runs-out** (hld).

Stills: none, class, both race sequences and the price flow are there.

Page faults

- `UPDATE seats ... WHERE seat_id = 'A1'` and `SELECT * FROM seats WHERE seat_id = 'A1' FOR UPDATE`, but the key is `PRIMARY KEY (seat_id, show_id)`. Both statements hit seat A1 of every show.
- The Redis code holds the seat with `px(10_000)`, 10 seconds, then "take payment". The same page says "if payment isn't completed within 10 minutes, the lock expires".

## system_design_problems/OnlineStockBrokerage.md

Clips

**cancel-crosses-a-fill** (A)
- Heading: "A cancel that races a fill"; Q "Why not mark it canceled immediately?"
- Idea: the cancel goes to the venue while a fill comes back, so the order must still take fills until the venue confirms.
- Rests on: "If the order became `CANCELED` at request time, a fill arriving a millisecond later would hit a terminal order and be ignored, and the customer would own shares the broker does not show."
- Steps: broker and venue lanes, BUY 100 at $100.00 reserved / cancel leaves / 30 fill comes back, the two cross / wrong: CANCELED at once, fill dropped, venue says 30, broker says 0 / again with PENDING_CANCEL / fill applied, 30 held / venue confirms, 70 x $100.00 goes back to settled.
- Numbers: sample output step 2 (settled $17,000.00, ACME=30).
- Diagram: adds to the state diagram.
- Same idea: fintech broker order management case study. One clip.

- **cash-moves-between-three-buckets** (B): settled to reserved at accept, reserved to bought per fill, $54.00 returns, the sum stays $20,000.00.
- **friday-sale-waits-for-monday** (B): proceeds sit in unsettled over the weekend, a $6,006.00 buy is refused, Monday's run moves them.

Uses a clip of another page

- Resent fill, same id: **idempotency-key-retry** (hld). Two orders pass the same check: **lost-update-last-item** (database).

Stills: none, class, sequence, state and entry flowchart are there.

Page faults: none seen.

## system_design_problems/OrderMatchingEngine.md

Clips

**order-sweeps-the-price-levels** (A)
- Heading: "Sample Output", steps 2 to 4
- Idea: an incoming order takes the best price first, then the next, each at the resting price, and any rest joins its own side.
- Rests on: "Step 2's incoming `LIMIT BUY` sweeps *two* ask levels in one call (fully draining `$100.05`, partially draining `$100.10`)"
- Steps: two-sided ladder, asks 100.05 x100, 100.10 x200, 100.15 x150 / BUY 150 at 100.10 arrives / 100 trade at 100.05 / 50 at 100.10, level keeps 150 / BUY 500 at 100.10 takes the 150 / 350 rest as best bid / MARKET SELL 400 takes 350 then 50 at 99.95.
- Numbers: the page's printed books.
- Diagram: none for the book, new.
- Same idea: fintech order books and matching engines, hld stock exchange. One clip.

- **fill-or-kill-looks-before-it-touches** (B): a read-only sum walks the levels, 370 of 1,000, reject, the book never moves.
- **one-price-two-tree-keys** (B): three added ticks give a different double, the buy misses the sell that is there.

Uses a clip of another page

- Removing inside a for-each: **remove-trips-the-cursor-check** (lld behavioral/iterator).

Stills

- Place: "The core structure". Shape: two sorted maps of price to a queue of orders, plus `restingById` pointing into one queue.

Page faults: none seen.

## system_design_problems/ParkingLot.md

Clips: none, class and both sequences show the flows; the last-spot race is **lost-update-last-item** (database).

Stills: none.

Page faults

- "rounding any partial unit up". `DailyPricing` calls `duration.toHours()`, which drops the minutes first: 24 h 59 min is billed as one day. `toMinutes()` in `HourlyPricing` drops the seconds the same way.
- "The design needs `parkVehicle` to then fail explicitly ... rather than ... an ambiguous null ticket". `ParkingLot.java` returns `null` when the lot is full.

## system_design_problems/PaymentProcessor.md

Clips

- **charged-then-timed-out-same-key** (B): the gateway books AUTH-1 and the answer is lost, two more calls with `gw-key-003` get the same AUTH-1.

Uses a clip of another page

- Lost answer and retry: **idempotency-key-retry** (hld). A then B against B then A: **deadlock-two-transfers**. Two refunds pass the same check: **lost-update-last-item** (database).

Stills: none, class, state, flowchart, sequence and ledger table are there.

Page faults

- A retryable failure in `capture`, after `AUTHORIZED`, releases the claim. The retry calls `authorize` and then `move(p, AUTHORIZED)` again, which the state table forbids, so it throws and the new claim stays `IN_PROGRESS`. Against "tells the client to retry the same key".
- After `release` the fingerprint is gone, but `paymentsByKey` keeps the old payment. A retry with the same key and another amount is accepted and runs the old amount, against rule 3 ("is rejected").
- The lease drill says "a retry after expiry re-runs". The SQL shown is `ON CONFLICT (key) DO NOTHING`, which returns zero rows for an expired claim too.

## system_design_problems/PubSub.md

Clips: none new, hld message queues owns each idea.

Uses a clip of another page

- Key to partition: **same-key-same-partition**. Crash before commit: **crash-before-offset-saved**. Fourth consumer idle: **more-consumers-than-partitions**. Rebalance: **rebalance-stops-the-group** (all hld).

Stills

- Place: "Intuition". Shape: three partition logs with offsets, one committed pointer per group. Facts from the sample: billing and email each read all 6, analytics-b has p1.

Page faults

- Rule 5, "the new owner resumes from the last committed offset". `PsConsumer.positions` drops a partition only when `poll` runs while it is away. If it leaves and comes back between two polls, the old position is used, and the next `commit` can move the group offset backwards.

## system_design_problems/RateLimiter.md

Clips: none new, hld rate_limiting owns the four algorithms.

Uses a clip of another page

- Fixed window 2x edge: **minute-edge-lets-double-through** (hld).
- Drain, idle 3.5 s, idle 10 s capped at 5: **tokens-fill-the-bucket** (hld).
- Leaky bucket: **queue-with-a-steady-drain** (hld).

Stills

- Place: "Sliding Window Counter" row of the table. Shape: two windows on a time line, the rolling span over both, the previous count weighted by the overlap. Facts: the page has no formula or numbers for it, take the limit 5 and window 10 s of the demo.

Page faults: none seen.

## system_design_problems/RideSharing.md

Clips: none, the ride is a plain state machine and the state diagram and sequence show it.

Stills: none.

Page faults

- The sequence diagram shows `requestTransition(COMPLETED)`, then the fare, then `setAvailable(true)`, then `notifyObservers`. `RideSharing.java` does `calculateAndSetFare()` first, the transition notifies at once, and the driver is freed after.
- Because the fare is set before the guard, `completeRide` on a cancelled ride writes a fare and only then throws.
- The diagram and state text use `completeRide(ride, distanceKm, durationMin)`. The code has `completeRide(Ride ride)`.

## system_design_problems/SnakeAndLadder.md

Clips

- **two-jumps-point-at-each-other** (B): the token climbs 10 to 50, slides back to 10, climbs again, a counter runs to 1000. Single hop stops at 50.

Stills

- Place: "Exact-landing vs overshoot-allowed". Shape: the last row of the board, token on 97, a roll of 6 stays or stops at 100.

Page faults

- "Under single-hop resolution this "just" produces a surprising double-move-in-one-turn". `resolve()` does one lookup, so the player climbs 10 to 50 and stays. No second move happens. The Q on the same pair says it again.
- Sample section 6 prints "on that exact config". Section 5 uses `10→50, 50→30`, which ends at 30. The loop demo in `SnakeAndLadder.java` uses `50→10`.

## system_design_problems/Splitwise.md

Clips

**greedy-pairs-by-size-and-misses-a-zero-sum** (A)
- Heading: "Where greedy is not optimal"
- Idea: the largest creditor and debtor are paired each round and pay four times, while two groups that each sum to zero need three.
- Rests on: "The lever greedy never pulls: **every disjoint zero-sum subset you can carve out settles internally and saves one transaction**"
- Steps: five bars +4, +3, +2, -4, -5 / +4 meets -5, one left / +3 meets -4 / +2 meets -1 / +1 meets -1, count 4 / reset / ring {+4,-4}, one payment / ring {+3,+2,-5}, two, count 3.
- Numbers: the page.
- Diagram: adds to the flowchart.
- Same idea: none seen.

- **debts-net-to-one-payment** (B): three arrows A, B, C become net numbers, B drops to zero, one arrow A to C of $5.

Stills

- Place: "Walk one example". Shape: debt graph of A, B, C before, and the one arrow after.

Page faults

- "always pay off the larger of the two parties completely". `min(creditAmt, debtAmt)` pays off the smaller one, as the page's Q says: "fully pays off whichever of the two matched parties has the smaller magnitude".
- `ExactSplitStrategy` accepts a sum 1 cent off ("within a 1-cent tolerance"), and `ExpenseManager.addExpense` then rejects any difference with `IllegalStateException`. The tolerance never lets a split through.

## system_design_problems/system_design_problems.md

Clips: none, this is the index page. The race is **lost-update-last-item** (database), and each problem page owns its own clips.

Stills: none.

Page faults

- "the extra cent goes to the first participant", but the sum shown is `$33.33 + $33.33 + $33.34`, with the extra cent last.
- The table gives ATM the state `OUT_OF_CASH`. The ATM state diagram in section 7 does not have it.
- Quadrant chart: Token Bucket (0.68) sits above Sliding Window Counter (0.55) on accuracy. `RateLimiter.md` calls token bucket accuracy "N/A" and the counter a "Good approximation". Doubt.

## system_design_problems/TaskScheduler.md

Clips

**nearer-task-sleeps-through** (A)
- Heading: "The lost-wakeup bug - broken, then fixed"
- Idea: the scheduler sleeps for the head's delay, a nearer task goes in, and without a signal it fires when the old sleep ends.
- Rests on: "The scheduler sleeps the full 10 seconds and the 1-second task fires **9 seconds late**"
- Steps: queue with one task due at 10 s / scheduler sleeps 10 s / CRITICAL due in 1 s goes to the head / queue was not empty, no signal / clock passes 1 s, nothing / fires at 10 s / again with `peek() == task` signal / wakes, sleeps 1 s, fires on time.
- Numbers: 10 s, 1 s.
- Diagram: adds to the sequence diagram, which has only the fixed path.
- Same idea: not **signal-comes-before-the-wait** (no timer there).

**slow-run-fixed-rate-against-fixed-delay** (A)
- Heading: "Functional", rule 2; "Sample Output"
- Idea: one run overruns its period; fixed rate measures from the last planned start and runs back to back, fixed delay measures from the end and drifts.
- Rests on: "fixed-rate measures the next start from the *previous scheduled start*"
- Steps: two time lines, ticks each 100 ms / run takes 150 ms / rate: next is already due, starts at once / no two at once, none skipped / delay: 100 ms gap after the end / starts drift to 250 ms steps.
- Numbers: 100 ms period, 150 ms run.
- Diagram: none, new.
- Same idea: none seen.

- **clock-steps-and-every-timer-fires** (B): the wall clock jumps five minutes and all due tasks fire at once, `nanoTime` does not move.

Stills: none beyond the class, state, sequence and choice diagrams.

Page faults

- Cancel of a running task is lost. `cancel` writes `CANCELLED`, then `WorkerPool.run` writes `COMPLETED` after `command.run()` returns, and a periodic task is queued again. The demo's interrupted task catches the exception and returns, so it ends `COMPLETED`. Against `RUNNING --> CANCELLED` and "Cancel a ... currently-running one".
- "Bounded worker pool" (rule 5). `Executors.newFixedThreadPool` has an unbounded queue, and due tasks wait there with status `QUEUED`.
- "makes the three deadlines tie": three calls can fall on two sides of a millisecond edge, so the tie is likely, not certain.

## system_design_problems/TicTacToe.md

Clips

- **line-counters-reach-the-size** (B): each move bumps only its row, column and diagonal counters, +1 for X and -1 for O, until one reads 3 or -3.
- **random-blocker-walks-into-a-fork** (B): X makes two threats with one move, O blocks one, X takes the other (the sample game).

Stills

- Place: "Intuition" or "Design Decisions". Shape: a 3x3 board with a counter at the end of each row, column and diagonal. Facts: X adds 1, O adds -1, win at 3 or -3, a mixed line stays short; four updates for any N against N x N reads.

Page faults

- "Two or more players" and `"2..*" Player`, but `Symbol` has only X, O, EMPTY, the counters add +1 and -1, and `playTurn` names any non-X winner `O_WINS`.
- "Four guard clauses run before any state mutation", then three are listed (game over, bounds, occupied). The interview question repeats it.
- Requirement 1 names `makeMove(player, row, col)` with a "correct player's turn" check. The class has `playTurn()` and no such call.

## system_design_problems/UrlShortener.md

Clips

- **restarted-counter-reissues-codes** (B): ten instances or a restart start at 1 again and issue `0000001` twice; drawing blocks from one stored counter stops it, a crash leaves only a gap.
- **random-codes-walk-past-the-cache** (B): unknown codes miss every time and hit the database, then a short-lived "not found" entry stops them.

Uses a clip of another page

- exists() then save() on one alias: **last-item-sold-twice** (hld, `coordination_and_contention/`).
- 301 against 302: **second-click-skips-the-server** (hld, `design_url_shortener.md`).
- `next++` on 8 threads: **three-adds-counted-as-six**, the same split add on a shared field.

Stills

- Place: "Design Decisions", the blocks row. Shape: one allocator, two instances, a number line cut into blocks. Facts: 1,000 ids each, one round trip per block, a crash skips at most 999 ids.

Page faults

- `shorten` sequence diagram: the `loop` with `generate` and `saveIfAbsent(candidate)` follows the whole `alt`, so it also runs after an alias save and after "existing code, return it".

## system_design_problems/VendingMachine.md

Clips

- **one-empty-slot-locks-the-machine** (B): choosing empty D1 moves the whole machine to `OUT_OF_STOCK`, so stocked Coke cannot be chosen until a refund.

Uses a clip of another page

- `dispense()` calling itself after the state swap: **same-call-new-answer**.

Stills: none, state diagram, class diagram, table and sequence diagram are there.

Page faults

- "Binary floating point cannot represent 0.10 or 0.25 exactly" and "`balance += 0.25` repeated many times ... accumulates rounding error". 0.25 is 1/4, exact in binary, and sums of it stay exact. Only the 0.10 case holds. `ATM.md` repeats the claim.
- "an out-of-stock machine is a dead end" and "cannot return to service on its own". The diagram, the table and `OutOfStockState.refund()` all go `OUT_OF_STOCK -> IDLE`. `ATM.md` says it too ("no customer-facing path back"). The real gap is that nothing calls `restock`.
- The proposed `restock` moves `OUT_OF_STOCK -> IDLE`. The customer's balance is still in the machine then, and `IDLE` refuses refund. Doubt.

## TOTALS

- Pages: 114
- Clips A: 30
- Clips B: 104
- Stills: 25
- Page faults: 144
