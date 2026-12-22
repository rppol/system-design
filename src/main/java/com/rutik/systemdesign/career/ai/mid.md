# AI: new graduate to mid

You build AI features from a clear task. At the end, you show with numbers that a change can ship, and you design one feature alone. Plan 100 to 250 hours for interview practice. This is an estimate. The work proof takes months, and practice cannot replace it.

From another track, do "Answers from your documents" in [AI: new graduate](entry.md) first.

## Evaluation in the release process

`ai-gate` work

Pass when all three are true:

- The evaluation set has 100 or more cases from real use. A second person marked 50 of them, and you agree on 45.
- The evaluation runs before each change of prompt, model, or documents. An old version that you know is bad does not pass it.
- You have one user number from before and after a launch, such as tickets solved.

Tasks:

1. **Ask for the feature** (2 hours): a yes from your manager to own the quality of one AI feature, or of a small internal tool. Read [AI Product Decisions: Automation levels](../../llm/applied_ai_product_decisions/applied_ai_product_decisions.md).
2. **Collect real cases** (12 hours): 100 cases without private data, and permission to keep them. Read [Error Analysis: Eval Set Maintenance](../../llm/error_analysis_and_eval_design/error_analysis_and_eval_design.md).
3. **Agree on the marks** (8 hours): one page that says what is right and wrong, and 50 cases that two people marked. Read [Error Analysis: Annotation Operations](../../llm/error_analysis_and_eval_design/error_analysis_and_eval_design.md).
4. **Write the gate** (15 hours): a job that scores the old and the new version on the same cases. Read [Evaluation Gates: Gate types](../../mlops/evaluation_gates_and_eval_sets/evaluation_gates_and_eval_sets.md) and [LLM Testing: GitHub Actions](../../llm/llm_testing_strategies/llm_testing_strategies.md).
5. **Ship a change through it** (at work): the gate result, then a small share of users, then all.
6. **Write the result** (2 hours): half a page with both numbers, the cost of one request, and your part.

If your work has no AI feature, put the gate in the pipeline of your own public project. It helps in interviews, but it does not pass this proof.

## Take-home with a defense

`ai-takehome` timed, 360 minutes, AI on, needs a network, scored by another person

Pass when an engineer confirms all four:

- They ran it from your README in 10 minutes.
- Your report has numbers on 20 or more of your own questions, for a first version and for one change.
- It shows the three worst failures and the cause of each.
- You answered "why" for 20 minutes without AI, and you handled one new limit that they gave you.

One company asks for 4 to 6 hours, and OpenAI gives about a week. The 360 minutes are our choice.

Tasks:

1. **Read two public briefs** (2 hours): a list of what each company grades. Read [Apoco](https://github.com/ApocoHQ/python-ai-code-challenge) and [Cityflo](https://careers.cityflo.com/takehomes/ai-engineer/BRIEF.md). Ask an engineer now for the score at the end. Send nothing to the companies.
2. **Do the Apoco brief** (6 hours): answers with sources, and the evaluation. It asks for a local model. With 16 GB of memory or less, use the free tier from [AI: new graduate](entry.md).
3. **Test an AI judge** (10 hours): a model marks 100 answers that people already marked, and a table shows where they differ. Use [RAGTruth](https://github.com/ParticleMedia/RAGTruth), which is free. Read [Error Analysis: Aligning an LLM-Judge](../../llm/error_analysis_and_eval_design/error_analysis_and_eval_design.md).
4. **Do an unseen brief** (8 hours): a friend picks the documents, the user, and one limit that you learn at the end.
5. **Defend it** (2 hours): the score for the four pass lines.

## Design of one AI feature

`ai-design-mid` timed, 45 minutes, AI off, scored by another person

Pass when an engineer confirms all four:

- You asked who uses it and what a wrong answer costs, before you chose a model.
- You said which part needs no model.
- You gave the tokens and the cost of one request, with assumptions.
- You named the test before launch, and what the user sees when the answer is wrong.

Tasks:

1. **Learn to price** (6 hours): the cost of one request for five features. Read [Token Economics: API Pricing Models and Token Counting](../../llm/token_economics_and_cost_optimization/token_economics_and_cost_optimization.md).
2. **Do five designs aloud** (15 hours): five recordings of 45 minutes. Open the page only after the clock stops. Start with [answers from company documents](../../llm/case_studies/design_rag_pipeline.md), [a meeting assistant](../../llm/case_studies/design_ai_meeting_assistant.md), and [AI in a notes app](../../llm/case_studies/design_notion_ai.md).
3. **Get a score** (3 hours): a yes or a no for each of the four pass lines, from an engineer.

## The same in every track

- [Coding, mid](../base/rounds.md): `coding-mid`
- [Stories, mid](../base/rounds.md): `stories-mid`
- [Mock, mid](../base/rounds.md): `mock-mid`

Ask the recruiter for the rounds. If you do not know them, use this mock loop: one coding round, one repair of a broken assistant, and one AI design. Add one story round and the questions about your take-home.

## Two ways up

- Promotion: start with "Evaluation in the release process". Show the user number, not the model.
- Change of company or track: start with the take-home and the shared proofs. One Anthropic post asks for production work with language models, so do the work proof at the same time.

## Why people stop here

- They change the prompt until one example works, and break others that nobody checks.
- The take-home has many features and no numbers.
- They let a model mark the answers, and never check the marks.

## Sources

- [AI engineer interviews, techinterview.org](https://www.techinterview.org/post/3233476824/ai-engineer-interview-rag-agents-evals/) (guide, 2026-12)
- [Apoco brief](https://github.com/ApocoHQ/python-ai-code-challenge) and [Cityflo brief, 4 to 6 hours](https://careers.cityflo.com/takehomes/ai-engineer/BRIEF.md) (official, 2026-12)
- [OpenAI take-home of about a week, Aced](https://www.aced.io/guides/openai-forward-deployed-engineer-interview) (guide, 2026-12)
- [Anthropic applied AI post](https://job-boards.greenhouse.io/anthropic/jobs/5057647008) (official, 2026-12)

Next: [AI: mid to senior](senior.md)
