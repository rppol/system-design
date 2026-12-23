# Forward deployed

A forward deployed engineer works with one customer, finds the real problem, builds the answer in the systems of the customer, and stays until their people use it. This page shows the whole path, from a first project to principal: what each level expects, what to do to reach it, and what shows that a person works at it. The path is close to [AI engineering](../ai_engineering/ai_engineering.md).

- No published level guide for this title was found. The general expectations come from the software engineer guide of Dropbox (IC1, IC2, IC3, IC5, IC6). The expectations of the role come from job posts, each one the text of a single company in December 2026. The match with the level names here is the author's.
- Level names differ by company, and some posts give none. The [level grid](../../soft_skills/engineering_career_ladders/engineering_career_ladders.md) maps the common ones.
- The steps and the evidence are the author's advice, unless a source stands next to them. All study times on this page are the author's estimates.

## Levels

| Level | What is expected | Main evidence |
|---|---|---|
| First project | Small programs without help, and a site with a database | A site that one other person uses |
| New graduate | Working software for customers, together with experienced engineers | A tool that one person used at work for four weeks |
| Mid | An own part of a customer project, from prototype to production | One feature in production at a customer, with a number that they measured |
| Senior | The technical success of a customer, from the first talk to the handover | A system that the staff of the customer ran for 30 days, with a test that they helped to write |
| Staff | Direction for several teams over years | Two other teams that changed their work because of a written direction |
| Principal | The hardest projects across many large customers | Leaders who plan from a document that this person wrote |

## No code to first project

This level is the same for every path. A person writes small programs from an empty file, without notes or AI, builds a site with a database, and has one other person who uses it. It takes about 540 to 990 hours with the coding practice.

Read [First program and first project](../first_program_and_project/first_program_and_project.md) for the steps.

## First project to new graduate

### Expected of a new graduate

- Defined tasks are finished on time, with guidance. Code is clear and tested ([Dropbox IC1](https://dropbox.github.io/dbx-career-framework/ic1_software_engineer.html)).
- One Palantir post is for people who finish a degree in December 2026 or spring 2027. It asks for code in one or more languages, decisions with incomplete information, and 25 to 50% travel ([Palantir](https://jobs.lever.co/palantir/e500bcf3-19d8-4d3c-b340-4d76e4a55b40)).
- One Databricks post for graduates of 2027 asks for a master's degree or a PhD and Python. The person builds AI solutions with experienced engineers, learns to evaluate them, and moves toward projects of their own ([Databricks](https://databricks.com/company/careers/open-positions/job?gh_jid=8975456002)).
- Most posts want experience. In one guide, most OpenAI posts ask for five or more years ([Aced](https://www.aced.io/guides/openai-forward-deployed-engineer-interview)), and one Anthropic post asks for four. A software job first is the common way in (author's advice).

### Steps to new graduate

The tool and the drills take about 44 hours, on top of the first assistant in [AI engineering](../ai_engineering/ai_engineering.md#first-project-to-new-graduate). With practice and mocks, plan 300 to 600.

1. **Find one client** (4 hours): a club, a shop, or a charity, with a written yes to four weeks.
2. **Watch the job** (4 hours): the problem in the words of the client, and the minutes that it takes.
3. **Show something in one week** (15 hours): one step that works, and three changes for the client. Use a model only if plain code fails.
4. **Protect the data** (4 hours): a list of private fields, and where each one goes. A free model tier can use the text, so pay when the data is private. Read the [Gemini billing page](https://aistudio.google.com/docs/billing).
5. **Hand it over** (6 hours): one page on how to start, stop, and check it.
6. **Measure again** (3 hours): the minutes from before and after, and a line from the client.
7. **Practice with unknown APIs** (8 hours): four small tools in 60 minutes each, with a late change after 40 minutes. These need no key: [earthquakes](https://earthquake.usgs.gov/fdsnws/event/1/), [weather](https://open-meteo.com/en/docs), and [books](https://openlibrary.org/dev/docs/api/search). Do two without AI, because Palantir permits none, says a guide.
8. **Practice the rounds and apply**, also for software posts. Read [Interview rounds](../interview_rounds/interview_rounds.md) and [Getting the interview](../getting_the_interview/getting_the_interview.md).

### Evidence of a new graduate

- One person who does not write code used the tool at work for four weeks.
- That person measured the minutes of the job from before and after.
- They started it, stopped it, and corrected one wrong result alone.
- A small tool on an unknown API works in 60 minutes, handles an empty result and an error, and takes a late change.

### Reasons people stay at first project

- They show technology, and the client asked for something else (author's advice).
- They wait for this title, and take no software job in the meantime (author's advice).

### Sources for new graduate

- [Dropbox IC1](https://dropbox.github.io/dbx-career-framework/ic1_software_engineer.html) (level guide, 2026-12)
- [Palantir](https://jobs.lever.co/palantir/e500bcf3-19d8-4d3c-b340-4d76e4a55b40) and [Databricks, new graduates 2027](https://databricks.com/company/careers/open-positions/job?gh_jid=8975456002) (official posts of one company each, 2026-12)
- [Palantir](https://www.aced.io/guides/palantir-forward-deployed-engineer-interview) and [OpenAI](https://www.aced.io/guides/openai-forward-deployed-engineer-interview) interviews, Aced (guide, 2026-12)

## New graduate to mid

### Expected of a mid engineer

- Defined projects go from design to rollout with high-level guidance ([Dropbox IC2](https://dropbox.github.io/dbx-career-framework/ic2_software_engineer.html)).
- One Databricks post for an associate asks for two or more years. The person works inside customer teams, ships production systems beside senior engineers, manages the scope and dates of an own part, and grows toward whole projects ([Databricks](https://databricks.com/company/careers/open-positions/job?gh_jid=8686204002)).
- One Anthropic post without a level asks for four or more years in technical work with customers, so it sits between mid and senior. The person builds production applications in customer systems, and finds patterns that repeat ([Anthropic](https://job-boards.greenhouse.io/anthropic/jobs/5302966008)).
- Demand grows. At OpenAI, the share of open technical roles that help customers to adopt the product rose in one year from 11% to 17%, and at Anthropic from 5% to 11% ([Epoch AI](https://epoch.ai/gradient-updates/ai-lab-job-postings)).
- Interviews: Palantir asks for the parts of a vague problem, and permits no AI. OpenAI gives a take-home for a customer case in some loops, with a talk to defend it. Both come from guides.

### Steps to mid

The work takes months, and practice cannot replace it. Interview practice takes 100 to 250 hours.

1. **Own one part of a customer project**, or one internal tool for another department, from the first talk to production.
2. **Agree on the number that the user cares about**, and let them measure it.
3. **Put an evaluation before each release**. The steps are in [AI engineering](../ai_engineering/ai_engineering.md#new-graduate-to-mid).
4. **Practice vague problems** (14 hours): collect ten problems of one sentence each, then do six in 60 minutes aloud. A friend plays the client and answers only what is asked. Read [Decomposition: the two worked examples](https://www.aced.io/blog/decomposition-interview).
5. **Practice a take-home with a defense**, as in [AI engineering](../ai_engineering/ai_engineering.md#new-graduate-to-mid).
6. **For another company, practice the rounds**. Read [Interview rounds](../interview_rounds/interview_rounds.md).

### Evidence of a mid engineer

- One part of a customer project runs in production, and this person owned it.
- A number of the user, such as minutes or solved cases, is known from before and after.
- In a vague problem of 60 minutes, an engineer confirms four points: the goal, the user, the data, and the limits came before the first idea, a complete simple plan came before one deep part, the client gets something that they can check in two weeks, and one thing is left out for a stated reason.

### Reasons people stay at new graduate

- They pass the code rounds and cannot explain their choices to a customer (author's advice).
- They build what was asked in the first talk, and never watch the job (author's advice).
- Promotions follow evidence of work at the next level ([Dropbox promotion principles](https://dropbox.github.io/dbx-career-framework/promotion_principles.html)).

### Sources for mid

- [Dropbox IC2](https://dropbox.github.io/dbx-career-framework/ic2_software_engineer.html) and [promotion principles](https://dropbox.github.io/dbx-career-framework/promotion_principles.html) (level guide, 2026-12)
- [Databricks, associate](https://databricks.com/company/careers/open-positions/job?gh_jid=8686204002) and [Anthropic](https://job-boards.greenhouse.io/anthropic/jobs/5302966008) (official posts of one company each, 2026-12)
- [AI lab job posts, Epoch AI](https://epoch.ai/gradient-updates/ai-lab-job-postings) (data of March 2026, 2026-12)
- [Palantir](https://www.aced.io/guides/palantir-forward-deployed-engineer-interview), [OpenAI](https://www.aced.io/guides/openai-forward-deployed-engineer-interview), and [the role](https://www.aced.io/blog/forward-deployed-engineer-interview-the-definitive-2026-guide-fde), Aced (guide, 2026-12)

## Mid to senior

### Expected of a senior engineer

- Open problems get a solution, delivered in milestones ([Dropbox IC3](https://dropbox.github.io/dbx-career-framework/ic3_software_engineer.html)).
- One Cloudflare post for a senior asks for seven or more years. The person owns the technical success of a customer, builds production code in their systems, joins their design reviews and incidents, keeps the trust of their leaders, and brings product gaps back to the own company ([Cloudflare](https://boards.greenhouse.io/cloudflare/jobs/8206674?gh_jid=8206674)).

### Steps to senior

The work takes quarters, and practice cannot replace it. Interview practice takes 120 to 250 hours.

1. **Agree on the test with the customer** (6 hours): real cases with right answers, signed by them. Read [AI Product Decisions: Feasibility spike protocol](../../llm/applied_ai_product_decisions/applied_ai_product_decisions.md).
2. **Ship to one team first**, with a way to turn it off. Read [AI Release: The rollout ladder](../../mlops/ai_release_engineering/ai_release_engineering.md).
3. **Read 100 runs together with the customer**: a table of failures with counts, and one kind of failure cut. Read [Error Analysis: Open Coding](../../llm/error_analysis_and_eval_design/error_analysis_and_eval_design.md).
4. **Leave**: their staff handle one failure alone.
5. **Write the result** (2 hours): the number that the customer confirmed, and the person's own part.
6. **Turn one solution into a pattern** that other engineers of the company use again.
7. **Practice hard client calls** (8 hours): a late launch, a wrong answer that users saw, and a demand to refuse. The partner interrupts. Read [Executive Communication: Delivering bad news](../../soft_skills/executive_communication/executive_communication.md).
8. **For a promotion, write the case**. Read [the promotion packet](../../soft_skills/case_studies/writing_the_promotion_packet.md). For another company, read [Interview rounds](../interview_rounds/interview_rounds.md).

### Evidence of a senior engineer

- The staff of the customer ran the system in production for 30 days.
- The customer helped to write the test that it had to pass.
- One number of the customer improved, and they confirmed it in writing.
- One kind of failure with 20 or more cases fell by half in a new sample.
- In a hard call of 45 minutes, the bad news and its effect came in the first two minutes, no date was promised without a reason, and the call ended with one next step, an owner, and a day.

### Reasons people stay at mid

- The customer needs them each day, so the system never runs alone (author's advice).
- Each customer gets a new solution, and nothing is used twice (author's advice).
- More work of the same size does not show the next level ([Dropbox promotion principles](https://dropbox.github.io/dbx-career-framework/promotion_principles.html)).

### Sources for senior

- [Dropbox IC3](https://dropbox.github.io/dbx-career-framework/ic3_software_engineer.html) and [promotion principles](https://dropbox.github.io/dbx-career-framework/promotion_principles.html) (level guide, 2026-12)
- [Cloudflare, senior forward deployed engineer](https://boards.greenhouse.io/cloudflare/jobs/8206674?gh_jid=8206674) (official post of one company, 2026-12)

## Senior to staff

A staff engineer sets the technical direction of several teams for years ([Dropbox IC5](https://dropbox.github.io/dbx-career-framework/ic5_staff_software_engineer.html), level guide, 2026-12). One MongoDB post for a staff forward deployed engineer asks for ten or more years with large customers, projects done alone from test to delivery, tools that others can use again, and influence on the product plan ([MongoDB](https://www.mongodb.com/careers/job/?gh_jid=8304154), official post of one company, 2026-12).

Read [Senior to staff](../staff_and_principal/staff_and_principal.md#senior-to-staff) for the full list of expectations, steps, and evidence.

## Staff to principal

A principal engineer owns goals of the whole organization or company ([Dropbox IC6](https://dropbox.github.io/dbx-career-framework/ic6_principal_software_engineer.html), level guide, 2026-12). One Cloudflare post for a principal in this role asks for work across a group of large customers: architecture before it limits them, the hardest technical problems, and examples that customers use again ([Cloudflare](https://boards.greenhouse.io/cloudflare/jobs/8476821?gh_jid=8476821), official post of one company, 2026-12).

Read [Staff to principal](../staff_and_principal/staff_and_principal.md#staff-to-principal) for the full list.
