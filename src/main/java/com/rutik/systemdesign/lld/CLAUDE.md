# LLD Section — CLAUDE.md

Section root: `src/main/java/com/rutik/systemdesign/lld/`
Global conventions (formatting, templates, Q&A rules): see root `CLAUDE.md`.

LLD describes how individual components are implemented — class relationships, design patterns, SOLID principles. Use HLD for architectural decisions; use LLD for implementation decisions.

---

## Topic List

### Design Principles

| File/Directory | Topic |
|----------------|-------|
| `oop_and_uml_foundations/` | Objects, association vs aggregation vs composition, UML class and sequence diagrams |
| `design_principles/` | DRY, KISS, YAGNI, Composition over Inheritance, Program to Interface, Law of Demeter, GRASP and connascence (`GRASP.md`), Tell-Don't-Ask, CQS, Least Astonishment, Postel's Law, Separation of Concerns, Fail-Fast and Parse Don't Validate (`PrinciplesBeyondSolid.md`) |
| `architecture_patterns/` | Layered, hexagonal, clean and onion architecture; the dependency rule |
| `solid_principles/` | SRP, OCP, LSP, ISP, DIP — with violation examples and fixes |
| `dependency_injection_and_testability/` | Constructor injection, seams, test doubles, designing for substitution without a framework |
| `anti_patterns/` | God Object, Blob, Golden Hammer, Spaghetti Code, Copy-Paste, Magic Numbers, etc. |
| `refactoring/` | Code smells, the refactoring catalogue, changing a design safely under test |
| `pattern_comparisons/` | When to use which pattern; comparison tables across GoF patterns |

### Creational Patterns

| Directory | Pattern |
|-----------|---------|
| `creational/singleton/` | Thread-safe singleton: DCL with volatile, enum singleton, holder pattern |
| `creational/factory_method/` | Factory method vs abstract factory; virtual constructor idiom |
| `creational/abstract_factory/` | Family of related objects; cross-platform UI example |
| `creational/builder/` | Step-by-step construction; fluent API; Effective Java Item 2 |
| `creational/prototype/` | Clone via copy constructor vs Cloneable; deep vs shallow copy |

### Structural Patterns

| Directory | Pattern |
|-----------|---------|
| `structural/adapter/` | Object vs class adapter; legacy system integration |
| `structural/bridge/` | Abstraction + implementation separation; prevent cartesian product explosion |
| `structural/composite/` | Tree structures; file system, UI component hierarchy |
| `structural/decorator/` | Runtime behavior extension; Java I/O streams; Effective Java Item 18 |
| `structural/facade/` | Simplified interface to complex subsystem |
| `structural/flyweight/` | Shared intrinsic state; String pool analogy |
| `structural/proxy/` | Virtual, protection, remote, logging proxies; Spring AOP |

### Behavioral Patterns

| Directory | Pattern |
|-----------|---------|
| `behavioral/chain_of_responsibility/` | Handler chain; Spring filter chain; middleware pipelines |
| `behavioral/command/` | Encapsulate operations; undo/redo; task queue |
| `behavioral/iterator/` | Sequential access without exposing internals; Java Iterator protocol |
| `behavioral/mediator/` | Reduce coupling via central coordinator; chat room, ATC |
| `behavioral/memento/` | Snapshot and restore state; undo history |
| `behavioral/observer/` | Event notification; Java EventListener; Spring ApplicationEvent |
| `behavioral/state/` | FSM via objects; vending machine, TCP connection states |
| `behavioral/strategy/` | Interchangeable algorithms; sorting, payment methods |
| `behavioral/template_method/` | Fixed algorithm skeleton with overridable steps |
| `behavioral/visitor/` | New operations without modifying elements; AST traversal |
| `behavioral/interpreter/` | Grammar interpreter; expression parser; SQL WHERE clause |
| `behavioral/null_object/` | Do-nothing implementation in place of null checks |
| `behavioral/specification/` | Composable business rules with and/or/not combinators |

### Concurrency Patterns

| File | Topic |
|------|-------|
| `concurrency_patterns/concurrency_patterns.md` | Category page: thread safety, the four classic patterns |
| `concurrency_patterns/ThreadSafeSingleton.md`, `ProducerConsumer.md`, `ReadWriteLock.md`, `ThreadPool.md` | The four classic patterns, each with a runnable `.java` companion |
| `concurrency_patterns/modern_java_concurrency.md` | Virtual threads, structured concurrency, scoped values |
| `concurrency_patterns/CoordinationPatterns.md` | Monitor Object, Guarded Suspension, Balking, Two-Phase Termination, Active Object, Reactor, Proactor, Actor |
| `concurrency_patterns/ConcurrencyProblemsToolkit.md` | Concurrency interview problems built by hand: blocking queue, TTL cache, concurrent hash map, Bloom filter, thread-ordering puzzles, parallel merge sort; runnable `.java` companion |

### LLD Interview Problems

30 problems, each with a `<Name>.md` (problem statement, Mermaid `classDiagram`, patterns, tradeoffs) and a runnable `<Name>.java` in `system_design_problems/`. **Every `<Name>.md` must link its `<Name>.java` and say what the code demonstrates** — the implementations are longer than the pages that present them and were invisible until 2026-08-25. The same rule holds for the five `concurrency_patterns/<Name>.java` companions.

| Problem | Key Patterns | File |
|---------|-------------|------|
| Design a parking lot | Strategy, Factory, State | [ParkingLot](system_design_problems/ParkingLot.md) |
| Design an elevator | State, Observer | [ElevatorSystem](system_design_problems/ElevatorSystem.md) |
| Design a library management system | Builder, Observer, Strategy | [LibraryManagement](system_design_problems/LibraryManagement.md) |
| Design a chess game | Command, Observer, Singleton | [ChessGame](system_design_problems/ChessGame.md) |
| Design a vending machine | State, Strategy, Factory | [VendingMachine](system_design_problems/VendingMachine.md) |
| Design an ATM | State, Command, Facade | [ATM](system_design_problems/ATM.md) |
| Design a movie/flight/hotel booking system | Strategy, Observer, Builder | [OnlineBookingSystem](system_design_problems/OnlineBookingSystem.md) |
| Design a ride-sharing app | Strategy, Observer, Factory, State | [RideSharing](system_design_problems/RideSharing.md) |
| Design an LRU cache (+ LFU variant) | Decorator (thread-safe wrapper) | [LRUCache](system_design_problems/LRUCache.md) |
| Design a rate limiter (LLD angle) | Strategy, Factory | [RateLimiter](system_design_problems/RateLimiter.md) |
| Design tic-tac-toe | Strategy, State | [TicTacToe](system_design_problems/TicTacToe.md) |
| Design Splitwise / expense sharing | Strategy, Factory | [Splitwise](system_design_problems/Splitwise.md) |
| Design a logging framework | Chain of Responsibility, Strategy, Decorator, Singleton registry | [LoggingFramework](system_design_problems/LoggingFramework.md) |
| Design a notification service | Strategy, Factory, Observer, Builder, Decorator, Chain of Responsibility | [NotificationService](system_design_problems/NotificationService.md) |
| Design an in-process task scheduler | Command, Strategy, Producer-Consumer, Observer, Factory | [TaskScheduler](system_design_problems/TaskScheduler.md) |
| Design snake and ladder | Strategy, Observer, Factory | [SnakeAndLadder](system_design_problems/SnakeAndLadder.md) |
| Design food delivery | State, Strategy, Decorator, Observer | [FoodDelivery](system_design_problems/FoodDelivery.md) |
| Design an order matching engine | State (order lifecycle), Strategy (time-in-force) | [OrderMatchingEngine](system_design_problems/OrderMatchingEngine.md) |
| Design a key-value store with transactions and TTL | Unit of Work, Memento-like layer stack, Strategy (clock) | [KeyValueStore](system_design_problems/KeyValueStore.md) |
| Design a pub-sub / message queue | Observer (pull-based), Strategy (partitioner), Mediator (consumer group) | [PubSub](system_design_problems/PubSub.md) |
| Design an in-memory file system | Composite, Iterator, Visitor | [FileSystem](system_design_problems/FileSystem.md) |
| Design a meeting room scheduler | Strategy (room selection), Observer | [MeetingScheduler](system_design_problems/MeetingScheduler.md) |
| Design a payment processor / digital wallet | State (enum transition table), Strategy, Command, Observer, Adapter | [PaymentProcessor](system_design_problems/PaymentProcessor.md) |
| Design a cache manager (pluggable eviction, TTL, thread-safe) | Strategy (eviction policy), Factory, Builder, Observer, lock striping | [CacheManager](system_design_problems/CacheManager.md) |
| Design a URL shortener (LLD angle) | Strategy (code generator), Decorator, Chain of Responsibility, Observer | [UrlShortener](system_design_problems/UrlShortener.md) |
| Design a car rental system | Decorator (pricing), Builder, State | [CarRental](system_design_problems/CarRental.md) |
| Design an online auction | Strategy, State, Observer, Facade | [OnlineAuction](system_design_problems/OnlineAuction.md) |
| Design Connect Four | Strategy, enum state, lightweight Command, Observer | [ConnectFour](system_design_problems/ConnectFour.md) |
| Design a feed generator | Strategy (ranking), Decorator, filter chain, Facade | [FeedGenerator](system_design_problems/FeedGenerator.md) |
| Design an online stock brokerage | State, Adapter (venue), Observer, Facade | [OnlineStockBrokerage](system_design_problems/OnlineStockBrokerage.md) |

### Ownership: the three LRU treatments

The repo teaches LRU three times, at three levels. Each page owns one level and links the other two instead of repeating them:

| Level | Owner | Owns |
|-------|-------|------|
| Data structure | `../cs_fundamentals/case_studies/design_lru_cache.md` | HashMap plus doubly-linked list, O(1) get/put, brute force to optimal, complexity proofs |
| Class design | `system_design_problems/LRUCache.md` (exact LRU, LFU variant, Decorator for thread safety) and `system_design_problems/CacheManager.md` (pluggable eviction, TTL, lock striping, many named caches) | Classes, patterns, interfaces and in-process concurrency. `CacheManager.md` starts where `LRUCache.md` stops and must not repeat its pointer surgery |
| Distributed | `../hld/caching/caching.md` (and the case study `../hld/case_studies/design_distributed_cache.md`) | Sampled LRU in Redis, cache-aside, invalidation, stampede defenses across a fleet |

An lld page that needs the linked-list mechanics links the cs_fundamentals case study; one that needs fleet-scale eviction links `hld/caching`.

---

## Cross-Reference Map

| LLD Topic | See Also |
|-----------|---------|
| `behavioral/observer/` | `../../spring/spring_events_and_scheduling/` — Spring ApplicationEvent; `../../java/design_patterns_in_java/` |
| `structural/proxy/` | `../../spring/spring_proxies/` — JDK vs CGLIB proxy mechanics |
| `behavioral/template_method/` | `../../spring/spring_batch/` — ItemReader/Processor/Writer uses template method |
| `behavioral/strategy/` | `../../java/functional_programming/` — lambda as strategy object |
| `behavioral/chain_of_responsibility/` | `../../spring/filters_and_interceptors/` — Spring filter chain |
| `solid_principles/` | `../../java/design_patterns_in_java/` — SOLID applied to GoF patterns |
| `oop_and_uml_foundations/` | `../../java/core_language/` — encapsulation, composition vs inheritance, and reading UML |
| `design_principles/` | `../../java/design_patterns_in_java/` — SOLID + principles applied in Java |
| `concurrency_patterns/` | `../../java/concurrency/` — ExecutorService internals, ThreadPoolExecutor tuning, deep Java concurrency |
| `concurrency_patterns/` | `../../java/java_memory_model/` — happens-before, volatile semantics, DCL correctness |
| `system_design_problems/` | `../../hld/microservices/` — Parking Lot / Elevator at distributed system scale |
| `system_design_problems/RateLimiter.md` | `../../hld/rate_limiting/` — single-JVM token bucket/sliding window here vs. Redis-backed distributed rate limiting at HLD scale |
| `system_design_problems/LRUCache.md` | `../../hld/caching/`, `../../database/database_caching_patterns/` — exact in-process LRU here vs. approximated/sampled LRU eviction in Redis/Memcached at scale. See "Ownership: the three LRU treatments" above |
| `system_design_problems/CacheManager.md` | `../../cs_fundamentals/case_studies/design_lru_cache.md` (data structure), `../../hld/caching/` and `../../hld/case_studies/design_distributed_cache.md` (distributed tier) |
| `system_design_problems/PaymentProcessor.md` | `../../hld/case_studies/design_payment_system.md`, `../../hld/case_studies/design_digital_wallet.md`, `../../fintech/idempotency_and_exactly_once_money_movement/` |
| `system_design_problems/UrlShortener.md` | `../../hld/case_studies/design_url_shortener.md`, `../../hld/case_studies/design_distributed_unique_id.md` |
| `system_design_problems/OnlineAuction.md` | `../../hld/case_studies/design_online_auction.md` — one lock per auction here vs. one owner per auction across servers |
| `system_design_problems/FeedGenerator.md` | `../../hld/case_studies/design_twitter.md`, `../../backend/case_studies/design_feed_service/` |
| `system_design_problems/OnlineStockBrokerage.md` | `../../fintech/case_studies/design_a_broker_order_management_system.md`, `../../hld/case_studies/design_stock_exchange.md`. Broker side; `OrderMatchingEngine.md` is the venue side |
| `concurrency_patterns/ConcurrencyProblemsToolkit.md` | `../../cs_fundamentals/deadlocks_and_synchronization/`, `../../cs_fundamentals/memory_models_and_concurrency_theory/` |
| `system_design_problems/OrderMatchingEngine.md` | `../fintech/order_books_and_matching_engines/`: pro-rata, auctions, self-trade prevention and array price ladders. This page stays the price-time baseline |

---

## Content Rules (LLD-specific)

- Diagrams follow the repo-wide **appeal-first** policy in root `CLAUDE.md` — prefer Mermaid
  (`classDiagram` for class relationships, `sequenceDiagram` for interaction order,
  `stateDiagram-v2` for FSM patterns like State and Memento), and keep ASCII only where
  character alignment carries the meaning. No image files. This rule previously read "no
  Mermaid", which contradicted both root policy and the section itself: 82 of 85 lld files
  already carry Mermaid, 271 fences in total. Corrected 2026-07-28.
- Code examples in Java (primary) — show the pattern then show violation then fix

### Java fences are illustrative, not compilable units (owner-ruled 2026-07-28)

A ```` ```java ```` fence in this section exists to **explain a concept in Java**, not to be
pasted into a file and compiled. Two consequences follow, and **neither is a defect — do not
"fix" them, and do not flag them in an audit:**

1. **A fence may declare many public top-level types.** Java permits only one per `.java`
   file, so these fences cannot compile as-is. That is fine and deliberate: 99 fences across
   47 files show a whole design at once (`InterfaceSegregation.md` shows eight types — the
   violation and its fix together), and splitting them into one-type-per-fence would destroy
   the side-by-side comparison that makes the lesson land.

2. **A fence may declare the same type twice** when it is a `// BROKEN:` / `// FIX:` pair.
   Reusing the name IS the teaching device — it shows the *same* class before and after, which
   is exactly the "show broken code, then the fix" standard root `CLAUDE.md` requires. 14
   fences do this (DCL `Singleton` broken/volatile/holder; `EmailObserver` sync/`@Async`;
   `GlyphData` with and without extrinsic state). Renaming them to `FooBroken`/`FooFixed`
   would weaken every one.

**What IS still a defect,** and what an audit should flag:

- **Code that contradicts its own prose or diagram.** If the surrounding text or class diagram
  names `BrokenStack`/`FixedStack`, the fence must use those identifiers. (This was the one
  real defect among the 14 — `design_principles/design_principles.md` declared `Stack` twice while its
  Mermaid diagram and prose called them `BrokenStack` and `FixedStack`.)
- Code that cannot work **as described** — a method that does not exist, a demo the compiler
  optimizes away, an override that is unreachable, an inverted mechanism.
- A duplicate type that is **not** a broken/fixed pair, i.e. two genuinely different classes
  that happen to collide on a name.
- **Minimum 15 Q&As per page** — the repo-wide hard floor in root `CLAUDE.md`, and it applies to
  every content page here: pattern pages, principle sub-files, anti-pattern sub-files, comparison
  files and problem pages alike. This line used to read "minimum 10 per pattern module", which was
  both below the floor and scoped to only one of the nine modules; corrected 2026-08-25.
- Always include: when to use vs when NOT to use, common misuse/anti-pattern of this pattern
- Cross-reference to HLD when the pattern has a system-design analogue (e.g., Observer → Event-Driven Architecture)

### Q&A format — this section has lost 262 questions to getting it wrong

The full contract is in root `CLAUDE.md`; these are the three mistakes `lld` has actually made, and
each of them deletes questions from the quiz bank **silently**, with a green build:

1. **The heading must match `^##\s+.*interview\s+q`** (case-insensitive). `## 12. Interview Questions
   with Answers` is canonical; `## Interview Questions` and `## Interview Questions and Answers` also
   match. `## Interview Tips`, `## Interview Answer Template` and `## Interview Discussion Points` do
   **not** — 23 pattern modules and 5 comparison files once used the first two and lost 217 Q&As
   between them.
2. **A question line must start at column 0 with `**`.** `1. **"question?"**` is not a question
   boundary, so the whole section becomes unreachable — six files lost 45 Q&As this way, three of
   them yielding garbage pseudo-questions that then fed the distractor pool. Never number Q&As as a
   Markdown list.
3. **Every Q&A carries an authored `**Short:**` line** as the FIRST non-blank line of its answer,
   15–220 characters, self-contained, no code fence and no list. It ships as the graded-correct
   option in the MCQ, so any pass that changes an answer must update the `**Short:**` above it in the
   same edit.

`## Interview Relevance` in the five Shape-A `anti_patterns/` files is the one deliberate exception:
it sits over answerless bullet prompts, so renaming it would inject fragments into the bank. Leave it
alone and add a real `## Interview Questions with Answers` section alongside it.

After adding or editing Q&As, confirm they landed: `python3 game/extract.py` prints a per-section
count, and `lld` should go up by exactly what you wrote.

---

## Learning Paths (Full + Senior + Principal)

`README.md` documents the **Full Path** (all 13 modules and 113 files, the "Recommended
Learning Order") plus two curated tiers. The tiers nest (owner rule, 2026-12-07). **Senior**
(13 modules, 84 files) is everything a senior engineer needs: write the pattern, spot the
misuse, debug it. **Principal** (13 modules, 99 files) is every Senior file plus the judgment
material: which decomposition at what cost, what a design costs to unwind, what you tell a
team *not* to do. So every file tagged `senior` in the block also carries `principal`. All 13
modules sit in both tiers, so the cut lives in the *file* lists. Membership is
ONCE per SECTION, in the `<!-- study-paths -->` block in `README.md`, naming every module, every file it owns, and the tiers each tier takes — and in `lld` that file list is the whole point: a
category module holds dozens of nested pattern pages, each named for its own folder
(`singleton/singleton.md`, `factory_method/factory_method.md`, …), and before the markers existed a tiered category dragged
in **every** one of them, so 7 modules shipped 62 sub-files, 90% of the section, in a path
advertised as a cut. Listing a tier joins it, omitting the tier opts out, and the module page
(`<module>.md`) must always be listed. Order is never declared — it comes from `STUDY_ORDER.lld` in
`game/app.js`, so a tier is an ordered subset by construction. **There is no path array in
`app.js` to edit**: `extract.py` walks the markers and emits the gitignored
`questions/paths.json`, which the game fetches at boot. The tier tables in `README.md` sit
between `<!-- study-path-table <tier> -->` markers and are **generated** — regenerate with
`python3 game/extract.py --write-paths`; a hand-edited or stale block fails
`extract.py --strict` and the Pages deploy. There is no Case Studies track here (see
below). The README also carries a Knowledge-Question Map and a 6-week Study Plan (prose;
no path impact). The Study Plan pairs each week with a practice problem from
`system_design_problems/` rather than a `case_studies/` file — LLD's `case_studies/`
holds only a learning-path index (`case_studies/case_studies.md`: pattern-dependency map +
interview shortcuts) over the problems in `system_design_problems/`, not separate case-study write-ups.

## Adding a New LLD Pattern

1. Create `<category>/<pattern_name>/<pattern_name>.md` — 14-section template (the page is
   named for its folder; keep the folder so the `RealWorldExample.java` / `Template.java`
   companions stay with it)
2. Include: UML class diagram (Mermaid `classDiagram` preferred per the Content Rules above; ASCII only where alignment carries the meaning), motivation, participants, Java implementation, real-world example, tradeoffs, Q&As
3. Show the problem it solves (before-code) and the pattern applied (after-code)
4. Update the relevant **category** page (e.g., `behavioral/behavioral.md`) — add a row to the pattern catalogue table
5. Update the **master** `README.md` (the LLD master index) — add a row to the appropriate section table
6. Add to the `pattern_comparisons/` file if it overlaps with other patterns
7. **No `STUDY_ORDER` entry** — a nested `<category>/<pattern>/<pattern>.md` folds into its
   parent category module (ids stay 2 segments; a 3-segment key is fatal under `--strict`).
   Add `<pattern_name>/<pattern_name>.md` under its category in `README.md`'s
   `<!-- study-paths -->` block with its tiers; `-` leaves it Full-path only, which is the
   right call for most patterns. The category stanza already sits under its area header,
   so do not add an area tag to the pattern line. Then run
   `python3 game/extract.py --write-paths` to regenerate the master README's tier tables.

---

## Visual Intuition Diagrams

Section 5 (Architecture Diagrams) and any hard-to-picture concept should use an
**ASCII visual intuition diagram** that makes an abstract relationship visible
(constraint grid, before/after-with-delta, stacked flow, routing fan-out, bar
chart, or curve/sketch). Generate and validate them with the
`/visual-intuition-diagrams` skill. The full archetype catalog, conventions
(ASCII only, no tabs, no emojis, widest line <= 100 cols, caption every diagram),
and the `diagram_tools.py` validator live in root `CLAUDE.md` -> "Visual Intuition
Diagrams".

---

## HARD RULE — structure lives in `README.md`, content files hold only content

**The section `README.md` is the single source of truth for this section's file inventory
and study-tier membership.** Its `<!-- study-paths -->` block lists EVERY module, EVERY
file that module owns (the module page AND every deep-dive sub-file), and EVERY case
study, each tagged with the tiers it belongs to — `-` means Full path only. Reading that
one block tells you every file in the section and which paths it is on.

**A content file carries NO structural metadata.** A module page or a deep-dive sub-file
holds the content of its topic and nothing else — no `<!-- study-paths -->` block, no tier
declaration, no path membership. That metadata used to live in each module page; it was
moved here so there is one place to look and one place to change.

**Adding a file? Add its line to the section README's block in the same commit.** A file on
disk that is missing from the block — or listed there and absent from disk — FAILS
`python3 game/extract.py --strict` and takes the Pages deploy red. That check exists
because the old failure was silent: a new sub-file was invisible to the curated paths, or
silently dragged into every tier its parent was in, with a green build either way.

Order is never declared in the block: it comes from `STUDY_ORDER` in `game/app.js`. The
tier TABLES further down the README are GENERATED from the block by
`python3 game/extract.py --write-paths` — never hand-edit them.
