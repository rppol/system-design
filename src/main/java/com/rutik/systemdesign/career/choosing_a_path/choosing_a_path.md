# Choosing a path

A path is a kind of engineering work. The levels are the same in each one, and most coding practice counts in all of them. The daily work, some interview rounds, and the number of open posts differ.

Each path page has the same parts: what a level expects, the steps to it, the evidence of it, the reasons people stay below it, and the sources.

## The levels in every path

| Level | Google | Amazon | Microsoft |
|---|---|---|---|
| **New graduate** | L3<br>Software Engineer II | L4<br>SDE I | 59, 60<br>Software Engineer |
| **Mid** | L4<br>Software Engineer III | L5<br>SDE II | 61, 62<br>Software Engineer II |
| **Senior** | L5<br>Senior Software Engineer | L6<br>SDE III or Sr. SDE | 63, 64<br>Senior Software Engineer |
| **Staff** | L6<br>Staff Software Engineer | No staff title. L7 is next | 65, 66<br>Principal Software Engineer |
| **Principal** | L7, L8<br>Senior Staff, Principal Engineer | L7, L8<br>Principal, Senior Principal | 67 to 69<br>Principal, then Partner |

The companies publish no official conversion. The match comes from [Levels.fyi](https://www.levels.fyi/blog/big-tech-engineering-levels-compared.html), from the guides of Design Gurus for [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Amazon](https://www.designgurus.io/blog/amazon-sde-levels), and [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels), and from the titles in job posts. Sources differ at the top: Levels.fyi puts Amazon L7 beside Google L7, and Design Gurus beside L6 to L7. The [level grid](../../soft_skills/engineering_career_ladders/engineering_career_ladders.md) adds Meta and Apple.

Other roles have other titles at the same steps, such as Systems Development Engineer II at Amazon or Senior Data Engineer. Each path page names them.

| Level | What is expected | Typical time at this level |
|---|---|---|
| **First project** | Small programs without help, and a site that one other person uses | About 540 to 990 hours of study (author's estimate) |
| **New graduate** | Defined tasks, with close guidance | 1.5 to 2 years |
| **Mid** | Features from design to launch, alone | Commonly 2 to 3 years at Google, 2 or more at Amazon, and 2 to 4 at Microsoft. Google L4 and Amazon L5 have no limit, so many stay longer |
| **Senior** | Systems or large projects, often as the technical lead | 3 to 5 years or more at Google. Many people stay here |
| **Staff** | Large projects or a product area, across several teams | No figure found |
| **Principal** | The technical direction of an organization or a division | No figure found |

The expectations and the years come from the same guides of Design Gurus.

Two rules hold at each step up. The first comes from Dropbox, because no page of the three companies on promotion was found: a promotion follows results at the next level over a longer time, and no list of boxes leads to it ([promotion principles](https://dropbox.github.io/dbx-career-framework/promotion_principles.html)). The second is the author's: the work itself takes months or years, so interview practice cannot replace it.

## Main paths

| Path | The work | First interviews | One hour to try it |
|---|---|---|---|
| [Backend](../backend/backend.md) | Services, data, and money that stay correct | Mostly code | Make a web address that adds one to a number in a file. Send 20 requests at once, and find out why the number is wrong |
| [Frontend](../frontend/frontend.md) | What the user sees and touches | JavaScript and the page, often without a library | Make a list of 50 names in one HTML file that filters while a person types. Then use it with only the keyboard |
| [SRE and DevOps](../sre_and_devops/sre_and_devops.md) | Systems that stay up, and repair when they fail | Scripts, Linux, networks, and a failure to solve | Do ["Saint John"](https://sadservers.com/scenario/saint-john), free, in the browser: find the program that fills a log file |
| [AI engineering](../ai_engineering/ai_engineering.md) | Products around a language model | Code, a small assistant to build, and how to measure it | Ask a free chat tool 20 questions about one long public document. Mark each answer, and group the wrong ones by cause |
| [Machine learning](../machine_learning/machine_learning.md) | Models that learn from data | Code, and basic questions on models. Model design from mid level | Train a decision tree on the [wine data](https://scikit-learn.org/stable/modules/generated/sklearn.datasets.load_wine.html). Compare it with "always the most common class" |
| [GPU programming](../gpu_programming/gpu_programming.md) | Fast code close to the hardware | At NVIDIA it depends on the team: often C++, threads, and each line of the resume | Add up a matrix of 8,192 by 8,192 in C, by rows and then by columns. Explain the difference in time |

## More paths

Each of these grows out of a main path, and shares some of its steps.

| Path | Close to | First interviews | One hour to try it |
|---|---|---|---|
| [Data engineering](../data_engineering/data_engineering.md) | Backend | SQL, a data model, and Python | Load one month of [New York taxi trips](https://www.nyc.gov/site/tlc/about/tlc-trip-record-data.page) in DuckDB. Find trips that cannot be true |
| [Security engineering](../security_engineering/security_engineering.md) | Backend | Code, then faults in given code and a threat model | On an own site on an own computer, open the page of another user. Then stop it. Never test the site of another person |
| [Trading and payments](../trading_and_payments/trading_and_payments.md) | Backend | Trading: a timed test with hard problems. Payments, at Stripe: code in parts, and later a design such as a ledger | Match buy and sell orders by price, and then by time |
| [MLOps](../mlops/mlops.md) | SRE | Which model runs, and how it is replaced, says one recruiter | Swap two columns in the wine data and use the same model. It gets worse without an error. Write a check that stops it |
| [Mobile](../mobile/mobile.md) | Frontend | Code, and questions on the platform | In the [Kotlin Playground](https://play.kotlinlang.org/), write a counter that saves its number as text. A second counter starts from that text, as an app does after a restart |
| [Embedded](../embedded/embedded.md) | GPU | C, the chip, and real-time work, in a guide for India | Let a button switch a light in the [Wokwi](https://wokwi.com/) simulator. One press counts once |
| [Forward deployed](../forward_deployed/forward_deployed.md) | AI | A task for a customer, and a talk about a project | Ask a person with a small business 20 minutes of questions. Write their problem in their words, and one thing to build in a week |

## Steps to choose a path

1. Do the [first program](../first_program_and_project/first_program_and_project.md) first. It is the same for every path.
2. Count the open posts for the level and the city on ten company job pages. Remove a path with fewer than five.
3. For two of the paths that remain, do the hour in the tables above.
4. Choose the path where the hour was too short. If both are equal, choose Backend, because general software posts are the most common.
5. Stay for three months before a change. The numbers in this list are the author's.

A person who changes path keeps the level, but still needs the first build of the new path. Work from the old path counts for stories.

## Open posts

These figures are from the United States. Other places can differ.

- General software: 14.3% of the posts were for entry or junior level, in 20,867 posts of spring 2026. AI engineer: 10.4%. ML: about 5%. Platform, which is close to SRE: 2.9%, the lowest ([Skillenai](https://www.cpapracticeadvisor.com/2026/08/06/top-tech-entry-jobs-are-data-analysts-and-software-engineers/188151/)).
- Backend, SRE, and data engineer posts had a much lower share than general software, without a figure (Skillenai).
- Frontend: the share of these roles is down about 25%, the largest fall of any engineering specialty ([SignalFire](https://www.signalfire.com/blog/signalfire-state-of-talent-report-2026)).
- GPU: NVIDIA calls its internship the main source of new graduates ([Simplify](https://simplify.jobs/blog/nvidia-new-grad-engineer-job)).

For a first job outside Backend, also apply for general software posts, and prepare for both.

## Time for interview practice

These hours are the author's estimates. No survey was found.

| Goal | Hours |
|---|---|
| From the first project to a new graduate interview | 300 to 600, builds included |
| Same level at another company | 100 to 250 |
| Senior interviews | 120 to 250 |
| Staff interviews | 80 to 200 |
| Another path at the same level | 200 to 600 |

From no code to a new graduate interview is 840 to 1,590 hours. That is 1.6 to 3.1 years at 10 hours a week, or 10 to 18 months at 20. Two people published their own numbers. One planned 900 to 1,100 hours for a first job, and 500 to 600 more for a large company ([freeCodeCamp](https://www.freecodecamp.org/news/coding-interview-prep-for-big-tech/)). The other took 3.5 years to reach Google, beside a job ([Zero to Mastery](https://zerotomastery.io/blog/from-no-job-offers-to-getting-hired-at-google)).

## What luck decides

- Large technology companies hire about 65% fewer new graduates than in 2019 (SignalFire).
- In 2025, one in ten engineers hired at 28 large US companies was a recent graduate. In 2023 it was nearly three in ten ([Pragmatic Engineer](https://newsletter.pragmaticengineer.com/p/the-job-market-in-2026-part-2)).
- A person can pass the Google interviews and wait months for a team ([Interview Legend](https://interviewlegend.com/guides/companies/google/overview/process-overview)).
- Budget, open seats, city, and work permit are outside the control of the candidate.

## Sources for choosing a path

- Levels: [Levels.fyi](https://www.levels.fyi/blog/big-tech-engineering-levels-compared.html) (data, page of November 12, 2026, 2026-12), and [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Amazon](https://www.designgurus.io/blog/amazon-sde-levels), and [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels), Design Gurus (guide, 2026-12)
- [Dropbox promotion principles](https://dropbox.github.io/dbx-career-framework/promotion_principles.html) (level guide, 2026-12)
- [Entry level posts, Skillenai](https://www.cpapracticeadvisor.com/2026/08/06/top-tech-entry-jobs-are-data-analysts-and-software-engineers/188151/), [SignalFire](https://www.signalfire.com/blog/signalfire-state-of-talent-report-2026), and [Pragmatic Engineer, job market](https://newsletter.pragmaticengineer.com/p/the-job-market-in-2026-part-2) (data, 2026-12)
- Rounds: [Meta frontend](https://prepfully.com/interview-guides/meta-frontend-engineer.md), [Google SRE](https://prepfully.com/interview-guides/google-site-reliability-engineer.md), [AI](https://www.techinterview.org/post/3233476824/ai-engineer-interview-rag-agents-evals/), [Meta ML](https://prepfully.com/interview-guides/meta-machine-learning-engineer.md), [NVIDIA](https://simplify.jobs/blog/nvidia-new-grad-engineer-job), [Meta data](https://prepfully.com/interview-guides/facebook-data-engineer.md), [trading](https://www.aced.io/blog/quant-developer-interview-guide), [Stripe](https://prepfully.com/interview-guides/stripe-software-engineer.md) and its [design round](https://www.aced.io/blog/stripe-system-design-interview), [MLOps](https://www.kore1.com/mlops-interview-questions-2026/), [Google Android](https://prepfully.com/interview-guides/google-android-engineer.md), [embedded](https://onjob.io/mock-interview/embedded-systems-engineer), [OpenAI](https://www.aced.io/guides/openai-forward-deployed-engineer-interview) (guide, 2026-12)
- [Amazon security engineer](https://atoz.amazon/en-us/jobs/hiring-process/interview-prep/security-engineer) (official, 2026-12)
- [A plan from first job to large company](https://www.freecodecamp.org/news/coding-interview-prep-for-big-tech/) (one report, 2026-12), [from no offers to Google](https://zerotomastery.io/blog/from-no-job-offers-to-getting-hired-at-google) (one report from a course seller, 2026-12)
- [Google process, Interview Legend](https://interviewlegend.com/guides/companies/google/overview/process-overview) (guide, 2026-12)
