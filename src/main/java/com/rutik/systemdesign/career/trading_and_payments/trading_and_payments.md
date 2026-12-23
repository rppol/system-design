# Trading and payments

These engineers build systems where a wrong number costs money. Payments and trading share one core skill: a rule that stays true after a crash, a repeat, and a busy minute. This page shows the whole path, from a first project to principal: what each level expects, what to do to reach it, and what shows that a person works at it. The path is close to [Backend](../backend/backend.md).

- Levels come from Google, Amazon, and Microsoft. The companies publish no official conversion, so the match comes from guides and from the titles in their job posts. The [level grid](../../soft_skills/engineering_career_ladders/engineering_career_ladders.md) has the sources and two more companies.
- Google and Amazon posts print a title and no level number, and most Microsoft posts print a career stage such as IC3. The match of a stage to a number is the author's. For a role with its own title, the numbers here follow the same step of the software engineer titles.
- Each expectation names its source. A job post is the text of one team in one company. Posts and guides of others stand beside the three companies where they say more, or where the three publish nothing, such as on trading systems.
- The steps and the evidence are the author's advice, unless a source stands next to them. All study times on this page are the author's estimates.

## Levels

| Level | What is expected | Main evidence |
|---|---|---|
| **First project** | Small programs without help, and a site with a database | A site that one other person uses |
| **New graduate**<br>Google L3<br>Amazon L4<br>Microsoft 59, 60 | Defined tasks with guidance, in clear and tested code | A ledger or an order book that keeps its rule after crashes and repeats |
| **Mid**<br>Google L4<br>Amazon L5<br>Microsoft 61, 62 | Services and links to partners, from design to launch | One launched feature that moves money or orders, with a number from before and after |
| **Senior**<br>Google L5<br>Amazon L6<br>Microsoft 63, 64 | Systems with high volume, tight limits, and many partners | A project that two or more engineers built, and a difference in the records traced and closed |
| **Staff**<br>Google L6<br>Amazon: no title<br>Microsoft 65, 66 | The technical strategy of a money system for a year or more | Two other teams that changed their work because of a written direction |
| **Principal**<br>Google L7, L8<br>Amazon L7, L8<br>Microsoft 67 to 69 | The architecture of money systems across a company | Leaders who plan from a document that this person wrote |

## Two sides of the path

| | Payments | Trading |
|---|---|---|
| First test | Stripe: one problem in three or four parts, 60 minutes | Two or three hard problems, often 60 to 120 minutes |
| New graduate | Stripe: code in parts, a bug round, and a small build with an unknown API. Some 2026 screens had a design question | Code and data structures |
| Mid and senior | Stripe: often a design round too. Two guides name a ledger | Also threads, memory, and an order book or a matching engine |
| Language | Stripe: any | Often C++. Jane Street accepts any |
| Sources | Two guides about Stripe. None was found for other payment companies | One guide, and the official page of one firm |

Payments need no C++. For a person who does not know C++, trading takes 300 to 600 more hours (an estimate). [LearnCpp](https://www.learncpp.com/) is free.

## No code to first project

This level is the same for every path. A person writes small programs from an empty file, without notes or AI, builds a site with a database, and has one other person who uses it. It takes about 540 to 990 hours with the coding practice.

Read [First program and first project](../first_program_and_project/first_program_and_project.md) for the steps.

## First project to new graduate

A new graduate is Google L3 (Software Engineer II), Amazon L4 (SDE I), and Microsoft 59 to 60 (Software Engineer). The three companies post payment work under software engineer titles, so those levels are shown. Trading firms use their own titles.

### Expected of a new graduate

- The scope is a defined task. Google L3 writes clean code and fixes bugs, with close mentorship. Amazon SDE I writes code for defined tasks, and is on call within the first year. Microsoft 59 works on tasks that somebody else scoped, and 60 begins to finish work without close supervision (Design Gurus: [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Amazon](https://www.designgurus.io/blog/amazon-sde-levels), [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels)).
- One Amazon post for graduates of 2027 asks for one programming language, and for data structures, algorithms, or object-oriented design. It is a general software post ([Amazon](https://www.amazon.jobs/en/jobs/10593520/software-development-engineer-2027)).
- No first level post for this work was found at Google or Microsoft in December 2026.
- Time before the next level: about 1.5 to 2 years at Google and at Amazon, and about two years at Microsoft from 59 to 61. A much longer stay can count against a person at Google and Amazon (Design Gurus).
- One Stripe post for new graduates asks for a degree by summer 2027 or equal experience, a project with several people, clear writing, and AI tools used with a careful check ([Stripe](https://stripe.com/jobs/search?gh_jid=8128744)).
- Many trading firms test algorithms first, and a correct but slow solution usually fails, says one guide ([Aced](https://www.aced.io/blog/quant-developer-interview-guide)). Jane Street says that it prefers open problems to algorithm puzzles, and asks software engineers no mental math ([Jane Street](https://www.janestreet.com/preparing-for-a-software-engineering-interview/)).

### Steps to new graduate

The build and the drills take about 100 hours, without C++. With practice and mocks, plan 300 to 600. Use no real money and no real card.

1. **Choose the rule** (2 hours). For a ledger in PostgreSQL: each entry adds up to zero. For an order book in C++ or Rust: no quantity is lost, and the best buy price is below the best sell price.
2. **Build three actions with tests** (16 hours): pay, refund, and pay out, or add, cancel, and match. Store whole numbers of cents or ticks. Read [Ledger: Posting through one function](../../fintech/double_entry_ledger_design/double_entry_ledger_design.md) or [Order Matching Engine](../../lld/system_design_problems/OrderMatchingEngine.md).
3. **Send random actions** (12 hours): a test with a fixed seed that checks the rule after each action. Read [Order Books: Testing a matcher with generated order streams](../../fintech/order_books_and_matching_engines/order_books_and_matching_engines.md).
4. **Send an action twice** (8 hours): the second copy changes nothing. Read [Money Movement: The key chain](../../fintech/idempotency_and_exactly_once_money_movement/idempotency_and_exactly_once_money_movement.md).
5. **Stop it halfway** (10 hours): a test ends the program and starts it again. Read [Exchange Architecture: Journal, snapshot and replay](../../fintech/exchange_architecture_and_determinism/exchange_architecture_and_determinism.md).
6. **Practice code each week** (6 hours a week). For trading, also practice two hard problems in 90 minutes. Read the [study plan](../../cs_fundamentals/dsa_patterns/study_plans.md).
7. **Find three errors in a bank file or trade file** (12 hours) that a friend added. Read [Reconciliation: Match in SQL](../../fintech/reconciliation_and_settlement_files/reconciliation_and_settlement_files.md).
8. **Measure it** (12 hours): the time of the slowest 1 in 1,000 actions, before and after one change. Read [Low Latency: Measuring](../../fintech/low_latency_trading_systems/low_latency_trading_systems.md) or [Hot Accounts: Measuring the lock](../../fintech/double_entry_ledger_design/hot_accounts_and_ledger_scaling.md). For Rust, add [Profiling and Benchmarking](../../rust/profiling_and_benchmarking/profiling_and_benchmarking.md).
9. **Practice problems that grow** (10 hours): four problems with four parts, one part at a time, in 60 minutes. Start with the [follow-ups of the matching engine](../../lld/system_design_problems/OrderMatchingEngine.md).
10. **Fix bugs in unknown code** (16 hours), as in [Backend](../backend/backend.md#first-project-to-new-graduate).
11. **Practice the rounds and apply**, also for general software engineer posts. Read [Interview rounds](../interview_rounds/interview_rounds.md) and [Getting the interview](../getting_the_interview/getting_the_interview.md).

### Evidence of a new graduate

- After 100,000 random actions, the rule is true.
- The program was stopped in the middle. After the restart, no confirmed action was lost or done twice.
- The slowest 1 in 1,000 actions has a time from before and after one change.
- In a 20-minute talk without AI, the author explained each part.
- In 60 minutes, three of four parts of a growing problem run with their tests, and each new part changed the old code.

### Reasons people stay at first project

- The code is correct and too slow for the hidden tests of a trading firm ([Aced](https://www.aced.io/blog/quant-developer-interview-guide)).
- The project adds up numbers and never meets a crash or a repeat (author's advice).

### Sources for new graduate

- Levels of [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Amazon](https://www.designgurus.io/blog/amazon-sde-levels), and [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels), Design Gurus (guide, 2026-12)
- [Amazon, SDE 2027](https://www.amazon.jobs/en/jobs/10593520/software-development-engineer-2027) (official posts of one company each, 2026-12)
- [Stripe, new graduate post](https://stripe.com/jobs/search?gh_jid=8128744) (official post of one company, 2026-12)
- [Stripe, Prepfully](https://prepfully.com/interview-guides/stripe-software-engineer.md) and [trading firms, Aced](https://www.aced.io/blog/quant-developer-interview-guide) (guide, 2026-12)
- [Jane Street](https://www.janestreet.com/preparing-for-a-software-engineering-interview/) (official, 2026-12)

## New graduate to mid

Mid is Google L4 (Software Engineer III), Amazon L5 (SDE II), and Microsoft 61 to 62 (Software Engineer II).

### Expected of a mid engineer

- The scope is a feature. At all three companies, this level owns one from design to launch without close supervision, and helps newer engineers. At Microsoft, 62 covers several related features (Design Gurus: [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Amazon](https://www.designgurus.io/blog/amazon-sde-levels), [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels)).
- Payments: one Google L4 post for Google Pay asks for two years of software. The person builds and runs the parts that turn cards into tokens and process transactions ([Google](https://www.google.com/about/careers/applications/jobs/results/113520634184508102-software-engineer-iii-full-stack)).
- Payments: one Amazon SDE II post asks for three years of software and two of design. The person owns a problem from end to end, and writes detailed designs with their cost and trade-offs for review by other teams ([Amazon](https://www.amazon.jobs/en/jobs/10565065/software-development-engineer-ii-books-purchase-payments-experience)).
- No payment post for this level was found at Microsoft in December 2026.
- Time before the next level: commonly two to three years at Google, two or more at Amazon, and two to four at Microsoft from 61 to 63. Google L4 and Amazon L5 have no limit, so many people stay longer (Design Gurus).
- Payments: one Stripe post asks for two or more years of backend work. The person builds services and integrations, works with outside partners, and turns the needs of users into solutions ([Stripe](https://stripe.com/jobs/search?gh_jid=8260982)).
- Trading: one IMC post asks for two or more years of modern C++ where speed matters. The person builds trading systems with low latency, and code that controls hardware such as FPGAs ([IMC](https://job-boards.eu.greenhouse.io/imc/jobs/4673650101)).

### Steps to mid

The work takes months, and practice cannot replace it. Interview practice takes 100 to 250 hours.

1. **Own one feature that moves money or orders**, from design to launch. The steps are in [Backend](../backend/backend.md#new-graduate-to-mid): ask for it, write a short design, launch in steps, and write the result with a number from before and after.
2. **Write the rule of the feature** into its design, with the part of the code that checks it.
3. **Decide what happens when the bank or the exchange never answers**, and test it.
4. **Study one design** (5 hours): [Banking Ledger](../../database/case_studies/design_banking_ledger/design_banking_ledger.md) or [Stock Exchange](../../hld/case_studies/design_stock_exchange.md), sections 1 to 4.
5. **Practice design** (19 hours): six designs of 45 minutes aloud. Start with a [payment system](../../hld/case_studies/design_payment_system.md) or a [broker](../../fintech/case_studies/design_a_broker_order_management_system.md).
6. **For trading, explain the machine aloud**: caches, memory, and threads. Read [Memory Hierarchy](../../cs_fundamentals/computer_architecture_and_memory_hierarchy/computer_architecture_and_memory_hierarchy.md).
7. **For another company, practice the rounds**. Read [Interview rounds](../interview_rounds/interview_rounds.md).

### Evidence of a mid engineer

- A feature that moves money or orders runs in production, and this person designed it.
- There is a number from before and after, and the manager agrees in writing that this person owned it.
- In a design of 45 minutes, an engineer confirms four points: the rule that is always true and its check are named, a silent bank or exchange has a plan, the busiest account or instrument and its limit are known, and a person can find a wrong number the next day.

### Reasons people stay at new graduate

- They build the good case, and another person handles repeats, timeouts, and refunds (author's advice).
- Promotions follow evidence of work at the next level ([Dropbox promotion principles](https://dropbox.github.io/dbx-career-framework/promotion_principles.html)).

### Sources for mid

- Levels of [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Amazon](https://www.designgurus.io/blog/amazon-sde-levels), and [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels), Design Gurus (guide, 2026-12)
- [Google, Software Engineer III, Google Pay](https://www.google.com/about/careers/applications/jobs/results/113520634184508102-software-engineer-iii-full-stack), [Amazon, SDE II, payments](https://www.amazon.jobs/en/jobs/10565065/software-development-engineer-ii-books-purchase-payments-experience) (official posts of one company each, 2026-12)
- [Stripe, payments engineer](https://stripe.com/jobs/search?gh_jid=8260982) and [IMC, C++ engineer](https://job-boards.eu.greenhouse.io/imc/jobs/4673650101) (official posts of one company each, 2026-12)
- [Stripe design round, Aced](https://www.aced.io/blog/stripe-system-design-interview) (guide, 2026-12)
- [Dropbox promotion principles](https://dropbox.github.io/dbx-career-framework/promotion_principles.html) (level guide, 2026-12). No such page of the three companies was found

## Mid to senior

Senior is Google L5 (Senior Software Engineer), Amazon L6 (SDE III, in posts Sr. SDE), and Microsoft 63 to 64 (Senior Software Engineer).

### Expected of a senior engineer

- The scope is a system or a large project. Google L5 leads major projects, and is often the technical lead of a team. Amazon SDE III leads large projects, and needs influence outside the own team and documents that changed how others work. Microsoft 63 owns a system from end to end, and 64 often owns work of more than one team (Design Gurus: [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Amazon](https://www.designgurus.io/blog/amazon-sde-levels), [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels)).
- Payments: one Microsoft post at stages IC4 and IC5 keeps transactions correct with clear states, requests that are safe to repeat, and recovery from failures. The person coordinates reconciliation with other services, and leads the search for root causes ([Microsoft](https://apply.careers.microsoft.com/careers/job/1970393557131247)).
- Finance data: one Amazon Senior SDE post for a finance platform asks for five years of software and of leading design. The person owns the architecture from the first sketch to production, sets standards, and mentors ([Amazon](https://www.amazon.jobs/en/jobs/10494586/senior-software-development-engineer-aws-fintech)).
- Payments: one Google L5 post for Google Pay asks for five years. The person owns features from end to end, leads designs, and mentors ([Google](https://www.google.com/about/careers/applications/jobs/results/83852637560021702-senior-software-engineer-google-pay-growth-and-communications)).
- Trading: two DRW posts for seniors ask for C++ with tight limits on latency, performance work close to the hardware, and work with traders and researchers. One asks for four years in trading, the other for ten years of systems with high availability ([low latency](https://job-boards.greenhouse.io/drweng/jobs/8246711), [algorithms](https://job-boards.greenhouse.io/drweng/jobs/7997877)).

### Steps to senior

The work takes quarters, and practice cannot replace it. Interview practice takes 120 to 250 hours.

1. **Lead one project that others build**. The steps are in [Backend](../backend/backend.md#mid-to-senior): find a costly problem with no owner, compare two options, move traffic in steps, and write the result.
2. **Lead the search for one difference** between the own records and those of a bank or an exchange. Write the timeline, the cause, and two finished actions. Read [Blameless postmortem template](../../devops/incident_management_and_oncall/incident_management_and_oncall.md).
3. **Find the first limit at ten times the volume**, and change that part. Read [Hot Accounts: Measuring the lock](../../fintech/double_entry_ledger_design/hot_accounts_and_ledger_scaling.md).
4. **Practice design with cost**: in each of six designs, compare two options and what each costs.
5. **For a promotion, write the case**. Read [the promotion packet](../../soft_skills/case_studies/writing_the_promotion_packet.md). For another company, read [Interview rounds](../interview_rounds/interview_rounds.md).

### Evidence of a senior engineer

- Two or more engineers built from this person's design, and it runs in production.
- There is a number from before and after, such as failed payments, open differences, or the slowest 1 in 1,000 orders.
- A difference in the records was traced to its cause, and a new check stops it.
- In a design of 45 minutes, two designs are compared by cost.

### Reasons people stay at mid

- They know the code, and not the bank, the exchange, or the finance team behind it (author's advice).
- More work of the same size does not show the next level ([Dropbox promotion principles](https://dropbox.github.io/dbx-career-framework/promotion_principles.html)).

### Sources for senior

- Levels of [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Amazon](https://www.designgurus.io/blog/amazon-sde-levels), and [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels), Design Gurus (guide, 2026-12)
- [Microsoft, senior and principal engineer, purchases](https://apply.careers.microsoft.com/careers/job/1970393557131247), [Amazon, senior SDE, finance platform](https://www.amazon.jobs/en/jobs/10494586/senior-software-development-engineer-aws-fintech), [Google, senior engineer, Google Pay](https://www.google.com/about/careers/applications/jobs/results/83852637560021702-senior-software-engineer-google-pay-growth-and-communications) (official posts of one company each, 2026-12)
- DRW, senior engineer for [low latency](https://job-boards.greenhouse.io/drweng/jobs/8246711) and [algorithms](https://job-boards.greenhouse.io/drweng/jobs/7997877) (official posts of one company each, 2026-12)
- [Dropbox promotion principles](https://dropbox.github.io/dbx-career-framework/promotion_principles.html) (level guide, 2026-12). No such page of the three companies was found

## Senior to staff

Staff is Google L6 (Staff Software Engineer) and Microsoft 65 to 66 (Principal Software Engineer). Amazon has no staff title, and goes from L6 (senior) to L7 (Principal). Google L6 leads a large project or a whole product area, and reviews designs across teams. Microsoft 65 works across an organization, and settles technical disputes between teams (Design Gurus: [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels), guide, 2026-12). The Microsoft post above also covers this level for purchases ([Microsoft](https://apply.careers.microsoft.com/careers/job/1970393557131247)). One Affirm post for a staff engineer on its ledger asks for eight or more years, the technical strategy of the team for a year, and experience in systems where exact data is critical ([Affirm](https://job-boards.greenhouse.io/affirm/jobs/7800317003)). Both are official posts, 2026-12.

Read [Senior to staff](../staff_and_principal/staff_and_principal.md#senior-to-staff) for the full list of expectations, steps, and evidence.

## Staff to principal

Principal is Google L7 to L8 (Senior Staff and Principal Engineer), Amazon L7 to L8 (Principal and Senior Principal), and Microsoft 67 to 69 (upper Principal Software Engineer, then Partner). Google L7 drives the technology strategy of a major part of the company, and L8 the direction of whole divisions. Amazon L7 sets the direction of an organization or a product area. Microsoft 67 affects a whole division, and Partner sets direction for major parts of the company (Design Gurus: [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Amazon](https://www.designgurus.io/blog/amazon-sde-levels), [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels), guide, 2026-12). No payment post at this level was found at the three companies. One Airbnb post for a senior staff engineer in payments asks for 15 or more years, a long-term strategy made with other senior leaders, and projects of several teams ([Airbnb](https://careers.airbnb.com/positions/7525479?gh_jid=7525479), official post, 2026-12).

Read [Staff to principal](../staff_and_principal/staff_and_principal.md#staff-to-principal) for the full list.

