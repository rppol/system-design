# Trading and payments

You build systems where a wrong number costs money. Payments and trading share one core skill: a rule that stays true after a crash, a repeat, and a busy minute. Follow the backend track, and replace some of its proofs with these three. We estimate 105 hours, without C++. Nobody tried these tasks.

Parent: `backend`

"Bug in unknown code", "Feature owned", "Project led", "Incident owned", and the shared proofs stay. For "Incident owned", a difference between your records and those of a bank or an exchange counts. Start at your level: [New graduate](../backend/entry.md), [Mid](../backend/mid.md), or [Senior](../backend/senior.md).

## Choose one side

| | Payments | Trading |
|---|---|---|
| First test | Stripe: one problem in three or four parts, 60 minutes | Two or three hard problems, 60 to 120 minutes |
| New graduate | Stripe: code in parts, a bug round, a small build with an unknown API, and sometimes a design question | Code and data structures |
| Mid and senior | Stripe: often a design round too. Two guides name a ledger | Also threads, memory, and an order book or a matching engine |
| Language | Stripe: any | Mostly C++. Jane Street accepts any |
| Source | Two guides about Stripe. We found none for other payment companies | One guide, and official pages of two firms |

Choose payments if you do not want to learn C++. We found no count of first jobs on either side, so apply for backend posts too.

## Core that keeps its rule

`trade-core` build, AI on, replaces `be-service`

Payments: a ledger in PostgreSQL. Trading: an order book in C++ or Rust. Use no real money and no real card.

Pass when all four are true:

- After 100,000 random actions, the rule is true. Ledger: each entry adds up to zero. Order book: no quantity is lost, and the best buy price is below the best sell price.
- You stopped it in the middle. After the restart, no confirmed action was lost or done twice.
- You have the time of the slowest 1 in 1,000 actions, before and after one change.
- An engineer asked about it for 20 minutes. You answered without AI.

Tasks:

1. **Choose the rule** (2 hours): one page with three actions, the rule, and what you leave out. Ask an engineer now for the talk.
2. **Build three actions** (16 hours): pay, refund, and pay out, or add, cancel, and match. Each has a test. Store whole numbers of cents or ticks. Read [Ledger: Posting through one function](../../fintech/double_entry_ledger_design/double_entry_ledger_design.md) or [Order Matching Engine](../../lld/system_design_problems/OrderMatchingEngine.md).
3. **Send random actions** (12 hours): a test with a fixed seed that checks the rule after each action. Read [Order Books: Testing a matcher with generated order streams](../../fintech/order_books_and_matching_engines/order_books_and_matching_engines.md). It also works for a ledger.
4. **Send an action twice** (8 hours): a test where the second copy changes nothing. Read [Money Movement: The key chain](../../fintech/idempotency_and_exactly_once_money_movement/idempotency_and_exactly_once_money_movement.md).
5. **Stop it halfway** (10 hours): a test that ends the program and starts it again. Read [Exchange Architecture: Journal, snapshot and replay](../../fintech/exchange_architecture_and_determinism/exchange_architecture_and_determinism.md).
6. **Find three errors** (12 hours): a bank file or a trade file with three errors that a friend added, and a program that lists them. Read [Reconciliation: Match in SQL](../../fintech/reconciliation_and_settlement_files/reconciliation_and_settlement_files.md).
7. **Measure it** (12 hours): both times. Read [Low Latency: Measuring](../../fintech/low_latency_trading_systems/low_latency_trading_systems.md) or [Hot Accounts: Measuring the lock](../../fintech/double_entry_ledger_design/hot_accounts_and_ledger_scaling.md). For Rust, add [Profiling and Benchmarking](../../rust/profiling_and_benchmarking/profiling_and_benchmarking.md).

## Problem that grows

`trade-grow` timed, 60 minutes, AI off, replaces `be-class`

Pass when both are true on two days:

- Three of four parts ran with their tests.
- For each new part, you changed the old code and did not start again.

Tasks:

1. **Get four problems** (2 hours): four cards from a friend, each with four parts. You see one part at a time.
2. **Do one without a clock** (3 hours): a matching engine, then two items from [Follow-Up Extensions](../../lld/system_design_problems/OrderMatchingEngine.md).
3. **Do four with the clock** (5 hours): four recordings, and the part that cost the most time in each.

## Ledger or exchange in 45 minutes

`trade-design` timed, 45 minutes, AI off, scored by another person, replaces `be-design-mid`, replaces `be-design`

Pass when an engineer confirms all four:

- You named the rule that is always true, and the part that checks it.
- You said what happens when the bank or the exchange never answers.
- You found the busiest account or instrument, and what limits it.
- You said how a person finds a wrong number the next day.

For senior, also compare two designs and what each costs.

Tasks:

1. **Study one design** (5 hours): one page in your words. Read [Banking Ledger](../../database/case_studies/design_banking_ledger/design_banking_ledger.md) or [Stock Exchange](../../hld/case_studies/design_stock_exchange.md), sections 1 to 4.
2. **Do six designs aloud** (16 hours): six recordings. Start with a [payment system](../../hld/case_studies/design_payment_system.md) or a [broker](../../fintech/case_studies/design_a_broker_order_management_system.md).
3. **Get a score** (3 hours): a yes or a no for each line.

## Extra for trading firms

- C++: add 300 to 600 hours if you do not know it, an estimate. This repo has no C++ course. [LearnCpp](https://www.learncpp.com/) is free.
- First test: practice two hard problems in 90 minutes. A correct but slow solution usually fails, says the guide.
- Computers: explain memory, input and output, and processes aloud. HRT named these for students in 2021. Read [Memory Hierarchy](../../cs_fundamentals/computer_architecture_and_memory_hierarchy/computer_architecture_and_memory_hierarchy.md).
- Mathematics: some firms ask a short probability question, says the guide. Jane Street asks software engineers no mental math.

## Sources

- [Stripe, Prepfully](https://prepfully.com/interview-guides/stripe-software-engineer.md) and [Stripe design, Aced](https://www.aced.io/blog/stripe-system-design-interview) (guide, 2026-12)
- [Trading firms, Aced](https://www.aced.io/blog/quant-developer-interview-guide) (guide, 2026-12)
- [Jane Street](https://www.janestreet.com/preparing-for-a-software-engineering-interview/) (official, 2026-12)
- [HRT](https://www.hudsonrivertrading.com/hrtbeat/interview-at-hrt/) (official, page of 2021, 2026-12)
