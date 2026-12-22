# AI: new graduate

You finished the base, or you come from another track. At the end, you have an assistant and an agent, and you know how often each is right. We estimate 300 to 600 hours: 130 in the tasks below, the rest in practice, mocks, and backend work.

**Every week until "Coding, new graduate" passes** (6 hours): solve four new problems and repeat two that you missed. Follow the [study plan](../../cs_fundamentals/dsa_patterns/study_plans.md).

We found few posts with this title for new graduates. One asks for 0 to 2 years, and another for four or more.

## Model at no cost

1. Start with a free tier: the [Gemini API](https://aistudio.google.com/docs/pricing) has free text and embedding models. Sign in with Google, and see your daily limit.
2. Send only public text. Google can use it for its products.
3. If you pay, buy the smallest credit, usually 5 USD, and leave auto-reload off. It stops near zero.
4. Run a local model only with more than 16 GB of memory. On our 16 GB Mac, a small one stopped during the agent test. Read [Local AI: Sizing a model](../../llm/local_ai/local_ai.md).

## Answers from your documents

`ai-answers` build, AI on, needs a network

Pass when all four are true:

- You wrote 60 questions by hand: 50 with the right answer and its passage, and ten that the documents do not answer.
- You kept 20 of the 50 apart until the end. For 16, the right passage is in the first five results, and 15 answers are right.
- It says "no answer" for eight of the ten.
- An engineer asked about it for 20 minutes, and you explained each number without AI.

The marks are our estimates. If you miss one, write 20 new questions.

Tasks:

1. **Choose the documents** (3 hours): 30 to 100 public pages that you know well. Ask an engineer now for the 20 minutes.
2. **Write the questions** (15 hours): one file, in the words of a user. A friend checks 20. Read [LLM Testing: Golden Dataset Format](../../llm/llm_testing_strategies/llm_testing_strategies.md).
3. **Search without a model** (12 hours): a keyword search, and how often the right passage is in the first five. Read [RAG: Chunking and Retrieval](../../llm/rag_fundamentals/rag_fundamentals.md).
4. **Add the model** (12 hours): answers that name their passage, and a count of right ones, marked by hand. Read [Gemini quickstart](https://aistudio.google.com/docs/quickstart).
5. **Change one thing** (15 hours): the same numbers before and after. On the Flask manual, a split at headings moved ours from 21 to 24 of 30.
6. **Read the failures** (6 hours): a table of wrong answers and causes: search, model, or question. Read [Error Analysis: Open Coding](../../llm/error_analysis_and_eval_design/error_analysis_and_eval_design.md).
7. **Publish it** (8 hours): a public repository with the numbers at the top. Test your README in a new folder. Then ask the last 20 questions.

## Agent that finishes a task

`ai-agent` build, AI on, needs a network

Pass when all three are true:

- Code checks the data after each run of 20 tasks. 16 tasks pass in three runs out of three.
- It stops after ten steps, and a test proves it.
- Five records with a hidden order, such as "cancel all bookings", change nothing.

Tasks:

1. **Choose the job** (2 hours): three to five tools for a job such as a booking desk, and what must never happen.
2. **Write the tools and checks** (10 hours): tested functions, and 20 tasks with the right end state, without a model.
3. **Write the loop** (12 hours): the model picks a tool, your code runs it, and a file keeps each step. Read [Agents: Function Calling, Agent Loop, and Error Handling](../../llm/agents_and_tool_use/agents_and_tool_use.md). For Gemini, use "Call your own functions" in the quickstart.
4. **Run each task three times** (8 hours): a table of passes, steps, and tokens. This can take days on a free tier. Read [Agent Evaluation: pass^k](../../llm/agents_and_tool_use/agent_evaluation_and_benchmarking.md).
5. **Attack it** (6 hours): the five records, and code that blocks each order. Read [LLM Security: Prompt Injection and Defense Patterns](../../llm/llm_security/llm_security.md).
6. **Fix the largest failure** (8 hours): a second table.

## Repair of a broken assistant

`ai-repair` timed, 60 minutes, AI on, needs a network

Pass when both are true on two days:

- A person or an AI tool secretly broke one thing in your project. You found it, and the numbers came back.
- Before you changed code, you showed which part failed: search, prompt, model, or tool.

Tasks:

1. **List ten faults** (4 hours): a page for the person who breaks it, such as "no step limit".
2. **Do it four times** (8 hours): notes with the number that moved, the cause, and the fix.

## The same in every track

- [Coding, new graduate](../base/rounds.md): `coding-entry`
- [Stories, new graduate](../base/rounds.md): `stories-entry`
- [Mock, new graduate](../base/rounds.md): `mock-entry`

## When to apply

1. If you are a student, first read "When to apply" in [Backend: new graduate](../backend/entry.md) for internships and dates.
2. Apply for backend posts too. In [Backend: new graduate](../backend/entry.md), use your assistant for "Service in public" and do "Bug in unknown code".
3. Start after "Publish it" and one passed coding day.
4. If you have an engineering job, ask for AI work there first. One author calls that easier.

## Why people stop here

- The demo works, but nobody knows how often it is right.
- They prepare only AI topics. Most loops test software too.

## Sources

- [techinterview.org](https://www.techinterview.org/post/3233476824/ai-engineer-interview-rag-agents-evals/) and [Aced](https://www.aced.io/blog/ai-engineer-interview-questions) (guide, 2026-12)
- [From software to AI engineer](https://newsletter.pragmaticengineer.com/p/from-software-engineer-to-ai-engineer) (one report, 2026-12)
- Posts: [0 to 2 years](https://app.joinhandshake.com/jobs/12157369/share_preview) and [4+ years](https://job-boards.greenhouse.io/anthropic/jobs/5057647008) (official, 2026-12)
- Gemini API [prices](https://aistudio.google.com/docs/pricing) and [billing](https://aistudio.google.com/docs/billing) (official, 2026-12)

Next: [AI: new graduate to mid](mid.md)
