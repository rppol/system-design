# AI: mid to senior

You own AI features. At the end, you led an AI system that others built with you, and you cut its failures. You can also pass a senior loop in practice. Plan 120 to 250 hours for interview practice. This is an estimate. The work proofs take quarters, and practice cannot replace them.

## AI system led

`ai-lead` work

Pass when all four are true:

- Two or more engineers built from your design, and it runs in production.
- You have the quality and the cost of one finished task, from before and after.
- The design says what the system may do alone, and you tested how to turn it off.
- Your manager or a senior engineer agrees in writing that you led it.

Tasks:

1. **Ask for the problem** (2 hours): one costly job where a person can catch a wrong answer. Read [AI Product Decisions: Automation levels](../../llm/applied_ai_product_decisions/applied_ai_product_decisions.md).
2. **Try it for two weeks** (at work): the accuracy on real cases, and a decision to go or stop. Read [AI Product Decisions: Feasibility spike protocol](../../llm/applied_ai_product_decisions/applied_ai_product_decisions.md).
3. **Write the design** (15 hours): two options, one of them without a model. Add the cost of a finished task, the evaluation, and the way back. Read [Design Docs: Google's design doc anatomy](../../soft_skills/design_docs_rfcs_and_adrs/design_docs_rfcs_and_adrs.md).
4. **Ship it in steps** (at work): traffic that grows, and one tested return to the old model, prompt, and index together. Read [AI Release: The rollout ladder and Roll back the bundle](../../mlops/ai_release_engineering/ai_release_engineering.md).
5. **Write the result** (2 hours): half a page with the numbers, your part, and the name of each builder. Send it to your manager.

## Failures counted and cut

`ai-failure` work

Pass when all three are true:

- You read 100 or more real runs, and a table shows each kind of failure with its count.
- The kind that your team chose had 20 or more cases. It fell by half in a new sample of the same size.
- The fixed failures are cases in the release evaluation.

Tasks:

1. **Get the runs** (at work): 100 random runs of one month, without private data.
2. **Read them yourself** (10 hours): a note on the first thing that went wrong in each run, then five to ten kinds. Read [Error Analysis: Open Coding and Axial Coding](../../llm/error_analysis_and_eval_design/error_analysis_and_eval_design.md).
3. **Choose with the team** (3 hours): one kind, chosen by count and by harm. If it has fewer than 20 cases, read more runs first. Read [Error Analysis: Ranking](../../llm/error_analysis_and_eval_design/error_analysis_and_eval_design.md).
4. **Fix it** (at work): one change in production, and new cases in the evaluation.
5. **Read a new sample** (8 hours): the same table with the same rules, sent to the team.

If your system has no users yet, do this with your own agent. It is good practice, but it does not pass this proof.

## Agent design in 45 minutes

`ai-design` timed, 45 minutes, AI off, scored by another person

Pass when an engineer confirms all four:

- You compared an agent with a fixed flow, and chose one for a stated reason.
- You said what the agent may do alone, and which code outside the model checks it.
- You gave the cost of one finished task, and a hard limit on steps or money.
- You named the number that stops a release, and what the user sees in three failures.

Tasks:

1. **Learn to cost an agent** (8 hours): the tokens of a 5-step and a 20-step task, for three agents. Read [Agent Cost: Decoding the O(N squared) claim](../../llm/agents_and_tool_use/agent_cost_and_token_budget.md).
2. **Do six designs aloud** (18 hours): six recordings of 45 minutes. Open the page only after the clock stops. Start with [a support assistant](../../llm/case_studies/design_customer_support_bot.md), [a data analyst](../../llm/case_studies/design_ai_data_analyst.md), and [an agent platform](../../llm/case_studies/design_agent_platform.md).
3. **Attack your own design** (4 hours): one page on three attacks. Use a hidden order in a document, a loop that does not end, and an action that you cannot undo. Read [Support Assistant: Tool Use Safety](../../llm/case_studies/design_customer_support_bot.md) and [Agent Reliability: Dead-Loop Detection](../../llm/agents_and_tool_use/agent_reliability.md).
4. **Get a score** (3 hours): a yes or a no for each of the four pass lines, from an engineer.

## The same in every track

- [Coding, senior](../base/rounds.md): `coding-senior`
- [Stories, senior](../base/rounds.md): `stories-senior`
- [Mock, senior](../base/rounds.md): `mock-senior`

For another company, add "Take-home with a defense" from [AI: new graduate to mid](mid.md), because one guide lists it in the typical loop. For a promotion, you can skip these three.

## Two ways up

- Promotion: collect the two work proofs first. Then write the case with the [promotion packet](../../soft_skills/case_studies/writing_the_promotion_packet.md).
- Change of company: start with "Agent design in 45 minutes" and the shared proofs. One Anthropic post for an applied AI engineer asks for four or more years, production work with language models, and evaluation. Tell the recruiter the level that you want before the loop. Read [Companies](../start/companies.md).

If you come from a senior job in another track, first pass "Answers from your documents" in [AI: new graduate](entry.md). Your led projects count for stories. You still need one AI system in production, so ask for it in your present company.

If you like to work with customers, read [Forward deployed engineer](../side/forward_deployed.md).

## Why people stop here

- They report the score of the model, and nobody knows what a finished task costs.
- They add agents where a fixed flow works.
- They read a dashboard and never the runs.

## Sources

- [AI engineer interviews, techinterview.org](https://www.techinterview.org/post/3233476824/ai-engineer-interview-rag-agents-evals/) (guide, 2026-12)
- [AI engineer guide, Aced](https://www.aced.io/blog/ai-engineer-interview-questions) (guide, 2026-12)
- [Anthropic applied AI post](https://job-boards.greenhouse.io/anthropic/jobs/5057647008) (official, 2026-12)

Next: [Staff](../top/staff.md)
