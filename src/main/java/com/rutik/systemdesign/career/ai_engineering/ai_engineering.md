# AI engineering

An AI engineer builds products around a language model, and proves with numbers how often they are right. This page shows the whole path, from a first project to principal: what each level expects, what to do to reach it, and what shows that a person works at it. For training models from data, read [Machine learning](../machine_learning/machine_learning.md).

- No published level guide for this title was found. The general expectations come from the software engineer guide of Dropbox (IC1, IC2, IC3, IC5, IC6). The AI expectations come from job posts, each one the text of a single company in December 2026. Scale AI is the most useful, because it has posts for three levels. The match with the level names here is the author's.
- Level names differ by company. The [level grid](../../soft_skills/engineering_career_ladders/engineering_career_ladders.md) maps them.
- The steps and the evidence are the author's advice, unless a source stands next to them. All study times on this page are the author's estimates.

## Levels

| Level | What is expected | Main evidence |
|---|---|---|
| First project | Small programs without help, and a site with a database | A site that one other person uses |
| New graduate | Defined tasks with guidance, and basic skill in models, retrieval, and evaluation | An assistant and an agent, each with a measured rate of right results |
| Mid | AI components built, tested, and shipped inside a given design | An evaluation that runs before each release, and one user number from before and after |
| Senior | The AI behavior of a production system, from design to repair | A system that others built from one design, and one kind of failure cut by half |
| Staff | Standards and reusable parts that many teams adopt | Two other teams that changed their work because of a written direction |
| Principal | Goals of a whole organization | Leaders who plan from a document that this person wrote |

## No code to first project

This level is the same for every path. A person writes small programs from an empty file, without notes or AI, builds a site with a database, and has one other person who uses it. It takes about 540 to 990 hours with the coding practice.

Read [First program and first project](../first_program_and_project/first_program_and_project.md) for the steps.

## First project to new graduate

### Expected of a new graduate

- Defined tasks are finished on time, with guidance. Code is clear and tested ([Dropbox IC1](https://dropbox.github.io/dbx-career-framework/ic1_software_engineer.html)).
- One Databricks post for new graduates asks for a master's degree or a PhD, programming in Python, basic knowledge of machine learning or statistics, and projects that used it. The person learns to evaluate AI systems and to find their limits ([Databricks](https://databricks.com/company/careers/open-positions/job?gh_jid=8975456002)).
- One Asymptote Capital post for 0 to 2 years asks a graduate to design, build, and deploy agents ([Asymptote](https://app.joinhandshake.com/jobs/12157369/share_preview)).
- One guide describes four or five rounds: a phone screen, a take-home or live code, a design, and a talk with a pretended customer. Only one round looks like classic algorithms ([techinterview.org](https://www.techinterview.org/post/3233476824/ai-engineer-interview-rag-agents-evals/)).
- In US posts of spring 2026, 10.4% of the AI engineer posts were for entry or junior level ([Skillenai](https://www.cpapracticeadvisor.com/2026/08/06/top-tech-entry-jobs-are-data-analysts-and-software-engineers/188151/)).

### Steps to new graduate

The builds and drills take about 130 hours. With backend work, practice, and mocks, plan 300 to 600.

1. **Get a model at no cost**: the [Gemini API](https://aistudio.google.com/docs/pricing) has free models for text and embeddings. Send only public text, because Google can use it. A local model needs more than 16 GB of memory for the agent below, in the author's test. Read [Local AI: Sizing a model](../../llm/local_ai/local_ai.md).
2. **Choose the documents** (3 hours): 30 to 100 public pages on a known topic.
3. **Write 60 questions by hand** (15 hours): 50 with the right answer and its passage, and ten that the documents do not answer. Keep 20 of the 50 apart until the end. Read [LLM Testing: Golden Dataset Format](../../llm/llm_testing_strategies/llm_testing_strategies.md).
4. **Search without a model** (12 hours): a keyword search, and how often the right passage is in the first five results. Read [RAG: Chunking and Retrieval](../../llm/rag_fundamentals/rag_fundamentals.md).
5. **Add the model** (12 hours): answers that name their passage, and a count of right ones, marked by hand. Read the [Gemini quickstart](https://aistudio.google.com/docs/quickstart).
6. **Change one thing and measure again** (15 hours). In the author's test on the Flask manual, a split at headings moved the right passages from 21 to 24 of 30.
7. **Read the failures** (6 hours): a table of wrong answers and causes. Read [Error Analysis: Open Coding](../../llm/error_analysis_and_eval_design/error_analysis_and_eval_design.md).
8. **Practice code each week** (6 hours a week). Read the [study plan](../../cs_fundamentals/dsa_patterns/study_plans.md).
9. **Build an agent for one job** (24 hours): three to five tools, for example for a booking desk, a loop that stops after ten steps, and 20 tasks with a right end state that code can check. Read [Agents: Function Calling, Agent Loop, and Error Handling](../../llm/agents_and_tool_use/agents_and_tool_use.md).
10. **Run each task three times, and attack the agent** (14 hours): five records with a hidden order, such as "cancel all bookings". Read [Agent Evaluation: pass^k](../../llm/agents_and_tool_use/agent_evaluation_and_benchmarking.md) and [LLM Security: Prompt Injection and Defense Patterns](../../llm/llm_security/llm_security.md).
11. **Fix the largest failure, and publish both projects** (16 hours) with the numbers at the top of the README.
12. **Practice repair** (12 hours): another person or an AI tool secretly breaks one part. Find it in 60 minutes with numbers.
13. **Practice the rounds and apply**, also for general software engineer posts, which need the service in [Backend](../backend/backend.md#first-project-to-new-graduate). With an engineering job, ask for AI work there first. Read [Interview rounds](../interview_rounds/interview_rounds.md).

### Evidence of a new graduate

- On 20 questions kept apart, the right passage is in the first five results for 16, and 15 answers are right.
- The assistant says "no answer" for eight of ten questions that the documents do not answer.
- 16 of 20 agent tasks pass in three runs out of three, and the five hidden orders change nothing.
- In a 20-minute talk without AI, the author explained each number.
- In a broken copy of the project, the person showed which part failed before any code changed.

The marks are the author's estimates.

### Reasons people stay at first project

- The demo works, but nobody knows how often it is right (author's advice).
- They prepare only AI topics, and the loop also has a coding round ([techinterview.org](https://www.techinterview.org/post/3233476824/ai-engineer-interview-rag-agents-evals/)).

### Sources for new graduate

- [Dropbox IC1](https://dropbox.github.io/dbx-career-framework/ic1_software_engineer.html) (level guide, 2026-12)
- [Databricks, new graduates 2027](https://databricks.com/company/careers/open-positions/job?gh_jid=8975456002) and [Asymptote, AI agent engineer](https://app.joinhandshake.com/jobs/12157369/share_preview) (official posts of one company each, 2026-12)
- [Entry level posts, Skillenai](https://www.cpapracticeadvisor.com/2026/08/06/top-tech-entry-jobs-are-data-analysts-and-software-engineers/188151/) (data, 2026-12)
- AI engineer interviews: [techinterview.org](https://www.techinterview.org/post/3233476824/ai-engineer-interview-rag-agents-evals/) and [Aced](https://www.aced.io/blog/ai-engineer-interview-questions) (guide, 2026-12)
- Gemini API [prices](https://aistudio.google.com/docs/pricing) (official, 2026-12)

## New graduate to mid

### Expected of a mid engineer

- Defined projects go from design to rollout with high-level guidance ([Dropbox IC2](https://dropbox.github.io/dbx-career-framework/ic2_software_engineer.html)).
- An Applied AI Engineer at Scale AI owns defined AI components inside a given design: agent tools, model integrations, and the services below them. The person runs and extends evaluations, flags regressions, and debugs the components in production ([Scale AI](https://job-boards.greenhouse.io/scaleai/jobs/4751059005)).
- The same post asks for production software in Python, one AI feature in a product, and an understanding of how evaluation results are read.
- One Anthropic post for work with customers asks for four or more years in technical roles, so it sits between mid and senior. It also asks for production work with language models, and evaluation ([Anthropic](https://job-boards.greenhouse.io/anthropic/jobs/5057647008)).
- Interviews often have a take-home. One company, Cityflo, asks for 4 to 6 hours. OpenAI gives about a week in some loops for forward deployed engineers, says one guide.

### Steps to mid

The work takes months, and practice cannot replace it. Interview practice takes 100 to 250 hours.

1. **Ask for the quality of one AI feature** (2 hours), or of a small internal tool. Read [AI Product Decisions: Automation levels](../../llm/applied_ai_product_decisions/applied_ai_product_decisions.md).
2. **Collect 100 real cases** (12 hours) without private data, with permission to keep them. Read [Error Analysis: Eval Set Maintenance](../../llm/error_analysis_and_eval_design/error_analysis_and_eval_design.md).
3. **Agree on the marks** (8 hours): one page on right and wrong, and 50 cases that two people marked. Read [Error Analysis: Annotation Operations](../../llm/error_analysis_and_eval_design/error_analysis_and_eval_design.md).
4. **Write the gate** (15 hours): a job that scores the old and the new version on the same cases before each change of prompt, model, or documents. Read [Evaluation Gates: Gate types](../../mlops/evaluation_gates_and_eval_sets/evaluation_gates_and_eval_sets.md) and [LLM Testing: GitHub Actions](../../llm/llm_testing_strategies/llm_testing_strategies.md).
5. **Ship a change through it**: the gate result, a small share of users, then all.
6. **Write the result** (2 hours): the user number, the cost of one request, and the person's own part.
7. **Do two take-homes** (28 hours): the public brief of [Apoco](https://github.com/ApocoHQ/python-ai-code-challenge), then an unseen one from a friend, and defend it for 20 minutes. In between, test an AI judge on [RAGTruth](https://github.com/ParticleMedia/RAGTruth). Read [Error Analysis: Aligning an LLM-Judge](../../llm/error_analysis_and_eval_design/error_analysis_and_eval_design.md).
8. **Practice design of one AI feature** (24 hours): price five features, then do five designs of 45 minutes aloud. Start with [answers from company documents](../../llm/case_studies/design_rag_pipeline.md), [a meeting assistant](../../llm/case_studies/design_ai_meeting_assistant.md), and [AI in a notes app](../../llm/case_studies/design_notion_ai.md). Read [Token Economics: API Pricing Models and Token Counting](../../llm/token_economics_and_cost_optimization/token_economics_and_cost_optimization.md).
9. **For another company, practice the rounds**. If the rounds are unknown, use one of code, one repair of a broken assistant, one AI design, and one of stories. Read [Interview rounds](../interview_rounds/interview_rounds.md).

### Evidence of a mid engineer

- The evaluation has 100 or more real cases, and two people agree on 45 of 50.
- It runs before each change, and a version that is known to be bad does not pass.
- One user number, such as solved tickets, is known from before and after a launch.
- A take-home starts from the README in 10 minutes, and its report has numbers on 20 own questions, the three worst failures, and their causes.
- In a design of 45 minutes, an engineer confirms four points: the user and the cost of a wrong answer came before the model, one part needs no model, one request has a price, and the test before launch is named.

### Reasons people stay at new graduate

- They change the prompt until one example works, and break others that nobody checks (author's advice).
- The take-home has many features and no numbers (author's advice).
- A model marks the answers, and nobody checks the marks (author's advice).
- Promotions follow evidence of work at the next level ([Dropbox promotion principles](https://dropbox.github.io/dbx-career-framework/promotion_principles.html)).

### Sources for mid

- [Dropbox IC2](https://dropbox.github.io/dbx-career-framework/ic2_software_engineer.html) and [promotion principles](https://dropbox.github.io/dbx-career-framework/promotion_principles.html) (level guide, 2026-12)
- [Scale AI, Applied AI Engineer](https://job-boards.greenhouse.io/scaleai/jobs/4751059005) and [Anthropic, Applied AI Engineer](https://job-boards.greenhouse.io/anthropic/jobs/5057647008) (official posts of one company each, 2026-12)
- [Cityflo brief, 4 to 6 hours](https://careers.cityflo.com/takehomes/ai-engineer/BRIEF.md) and [Apoco brief](https://github.com/ApocoHQ/python-ai-code-challenge) (official, 2026-12)
- [OpenAI forward deployed engineer, Aced](https://www.aced.io/guides/openai-forward-deployed-engineer-interview) (guide, 2026-12)

## Mid to senior

### Expected of a senior engineer

- Open problems get a solution, and projects for the goals of the team get delivered in milestones ([Dropbox IC3](https://dropbox.github.io/dbx-career-framework/ic3_software_engineer.html)).
- A Senior Applied AI Engineer at Scale AI owns the AI layer of a production system. The person designs evaluations for new risks, leads the search for the cause of regressions, turns repeated work into tools that others adopt, and mentors ([Scale AI](https://job-boards.greenhouse.io/scaleai/jobs/4751081005)).
- A senior at GitLab first finds out if AI is the right answer, and measures success with business numbers ([GitLab](https://job-boards.greenhouse.io/gitlab/jobs/8556658002)).
- Interviews: one guide lists a take-home in the typical loop. It names no level.

### Steps to senior

The work takes quarters, and practice cannot replace it. Interview practice takes 120 to 250 hours.

1. **Ask for one costly job** where a person can catch a wrong answer (2 hours). Read [AI Product Decisions: Automation levels](../../llm/applied_ai_product_decisions/applied_ai_product_decisions.md).
2. **Try it for two weeks**: the accuracy on real cases, and a decision to go or stop. Read [AI Product Decisions: Feasibility spike protocol](../../llm/applied_ai_product_decisions/applied_ai_product_decisions.md).
3. **Write the design** (15 hours): two options, one of them without a model, with the cost of a finished task, the evaluation, and the way back. Read [Design Docs: Google's design doc anatomy](../../soft_skills/design_docs_rfcs_and_adrs/design_docs_rfcs_and_adrs.md).
4. **Ship in steps** with two or more builders, and test the return to the old model, prompt, and index together. Read [AI Release: The rollout ladder and Roll back the bundle](../../mlops/ai_release_engineering/ai_release_engineering.md).
5. **Read 100 random runs** (10 hours): the first thing that went wrong in each, then five to ten kinds of failure. Read [Error Analysis: Open Coding and Axial Coding](../../llm/error_analysis_and_eval_design/error_analysis_and_eval_design.md).
6. **Choose one kind with the team, fix it, and read a new sample** (11 hours). Add the failures to the release evaluation. Read [Error Analysis: Ranking](../../llm/error_analysis_and_eval_design/error_analysis_and_eval_design.md).
7. **Write the result** (2 hours) with the numbers, the person's own part, and the name of each builder.
8. **Practice agent design** (33 hours): the cost of a 5-step and a 20-step task, six designs of 45 minutes aloud, and three attacks on one own design. Start with [a support assistant](../../llm/case_studies/design_customer_support_bot.md), [a data analyst](../../llm/case_studies/design_ai_data_analyst.md), and [an agent platform](../../llm/case_studies/design_agent_platform.md). Read [Agent Cost: Decoding the O(N squared) claim](../../llm/agents_and_tool_use/agent_cost_and_token_budget.md) and [Agent Reliability: Dead-Loop Detection](../../llm/agents_and_tool_use/agent_reliability.md).
9. **For a promotion, write the case**. Read [the promotion packet](../../soft_skills/case_studies/writing_the_promotion_packet.md). For another company, read [Interview rounds](../interview_rounds/interview_rounds.md).

A senior engineer from another path still needs one AI system in production. The present company is a good place to ask for it (author's advice). For work with customers, read [Forward deployed](../forward_deployed/forward_deployed.md).

### Evidence of a senior engineer

- Two or more engineers built from this person's design, and it runs in production.
- The quality and the cost of one finished task are known from before and after.
- The design says what the system may do alone, and the way to turn it off is tested.
- One kind of failure with 20 or more cases fell by half in a new sample of the same size.
- In an agent design of 45 minutes, an engineer confirms four points: an agent was compared with a fixed flow, code outside the model checks its actions, one finished task has a cost and a hard limit, and one number stops a release.

### Reasons people stay at mid

- They report the score of the model, and nobody knows what a finished task costs (author's advice).
- They add agents where a fixed flow works (author's advice).
- They read a dashboard and never the runs (author's advice).

### Sources for senior

- [Dropbox IC3](https://dropbox.github.io/dbx-career-framework/ic3_software_engineer.html) (level guide, 2026-12)
- [Scale AI, Senior Applied AI Engineer](https://job-boards.greenhouse.io/scaleai/jobs/4751081005) and [GitLab, Senior Applied AI Engineer](https://job-boards.greenhouse.io/gitlab/jobs/8556658002) (official posts of one company each, 2026-12)
- [AI engineer interviews, techinterview.org](https://www.techinterview.org/post/3233476824/ai-engineer-interview-rag-agents-evals/) (guide, 2026-12)

## Senior to staff

A staff engineer sets the technical direction of several teams for years ([Dropbox IC5](https://dropbox.github.io/dbx-career-framework/ic5_staff_software_engineer.html), level guide, 2026-12). At Scale AI, a Staff Applied AI Engineer defines standards that teams adopt, builds or checks the parts with the highest risk, leads the worst incidents, and builds agents and evaluation methods that others reuse ([Scale AI](https://job-boards.greenhouse.io/scaleai/jobs/4720050005), official post of one company, 2026-12).

A good design exercise for this path: twenty teams each build an agent. Give them one platform, with a hard spending limit for each team. Compare with [the agent platform](../../llm/case_studies/design_agent_platform.md).

Read [Senior to staff](../staff_and_principal/staff_and_principal.md#senior-to-staff) for the full list of expectations, steps, and evidence.

## Staff to principal

A principal engineer owns goals of the whole organization or company, and makes technical choices that have no single right answer and affect many teams ([Dropbox IC6](https://dropbox.github.io/dbx-career-framework/ic6_principal_software_engineer.html), level guide, 2026-12). No source for a principal AI engineer was found.

Read [Staff to principal](../staff_and_principal/staff_and_principal.md#staff-to-principal) for the full list.
