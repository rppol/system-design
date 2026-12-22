# Forward deployed engineer

You are an engineer who works with one customer. You find the problem, build the answer, and stay until their people use it. These proofs replace five in the AI track. Start with [AI: new graduate](../ai/entry.md). Hours are estimates.

Parent: `ai`

Palantir has a post for people who finish an engineering degree by spring 2027, with 25 to 50% travel. OpenAI mostly asks for five years, and one Anthropic post for four. With less, get a software job first, or look for "associate" posts, as at Salesforce. At OpenAI, technical jobs that help customers rose in one year from 11% to 17% of open roles.

## Tool for one client

`fde-client` build, AI on, needs a network, replaces `ai-agent`

Pass when all three are true:

- One person who does not write code used it at work for four weeks.
- You have the minutes that the job took before and after, measured by that person.
- They started it, stopped it, and corrected one wrong result alone.

Tasks:

1. **Find the client** (4 hours): a club, shop, or charity, and a written yes to four weeks. If they stop, find another.
2. **Watch the job** (4 hours): the problem in the client's words, and the minutes that it takes.
3. **Show something in one week** (15 hours): one step that works, and three changes for the client. Use a model only if plain code fails.
4. **Protect the data** (4 hours): a list of private fields, and where each one goes. A free tier can use your text, so pay when the data is private. In December 2026, 1,400 requests of 3,000 tokens with short answers cost about 2 dollars on a small Gemini model. The smallest credit is usually 5.
5. **Hand it over** (6 hours): one page: start, stop, check.
6. **Measure again** (3 hours): both numbers, and a line from the client.

## Build with an unknown API

`fde-api` timed, 60 minutes, AI on, needs a network, replaces `ai-repair`

Pass when both are true on two days:

- You built a small tool on an API that you never used. It handles an empty result and an error.
- After 40 minutes, another person asked for a change, and it works.

Tasks:

1. **Collect the drills** (2 hours): four cards from a friend: an API, a user, and a late change. These need no key: [earthquakes](https://earthquake.usgs.gov/fdsnws/event/1/), [weather](https://open-meteo.com/en/docs), and [books](https://openlibrary.org/dev/docs/api/search).
2. **Do four rounds** (6 hours): four tools, and notes on what slowed you. Do two with AI off: a guide says that Palantir permits none.

## Vague client problem

`fde-case` timed, 60 minutes, AI off, scored by another person, replaces `ai-design-mid`

Pass when an engineer confirms all four:

- You asked for the goal, the user, the data, and the limits before you gave an idea.
- You had a complete simple plan before you went into one part.
- You said what the client gets in two weeks, and how they check it.
- You named one thing that you will not build, and why.

Tasks:

1. **Read one example** (2 hours): your own steps, on half a page. Read [Decomposition: the two worked examples](https://www.aced.io/blog/decomposition-interview).
2. **Collect ten problems** (3 hours): one sentence each, from different jobs.
3. **Do six aloud** (9 hours): six recordings. A friend plays the client and answers only what you ask.
4. **Get a score** (2 hours): a yes or a no for each pass line.

## Customer deployment

`fde-deploy` work, replaces `ai-lead`

Pass when all four are true:

- The staff of the customer ran it in production for 30 days.
- The customer helped to write the test that it had to pass.
- One number of the customer improved, and they confirmed it in writing.
- You read 100 or more runs with them. One kind of failure with 20 or more cases fell by half.

Tasks:

1. **Agree on the test** (6 hours): real cases with right answers, signed by the customer. Read [AI Product Decisions: Feasibility spike protocol](../../llm/applied_ai_product_decisions/applied_ai_product_decisions.md).
2. **Ship to a few people** (at work): one team, and a way to turn it off. Read [AI Release: The rollout ladder](../../mlops/ai_release_engineering/ai_release_engineering.md).
3. **Read the runs together** (at work): a table of failures with counts. Read [Error Analysis: Open Coding](../../llm/error_analysis_and_eval_design/error_analysis_and_eval_design.md).
4. **Leave** (at work): their staff handle one failure without you.
5. **Write the result** (2 hours): half a page: the number and your part.

A project inside your own company does not pass. A contract with a small firm does.

## Hard client call

`fde-call` mock, 45 minutes, replaces `ai-failure`

Pass when your partner confirms all three:

- You gave the bad news in the first two minutes, with the effect on the client.
- You promised no date that you could not defend.
- The call ended with one next step, an owner, and a day.

Tasks:

1. **Write three calls** (2 hours): a late launch, a wrong answer that users saw, and a demand to refuse. Read [Executive Communication: Delivering bad news](../../soft_skills/executive_communication/executive_communication.md).
2. **Play them** (4 hours): three recordings. Your partner interrupts.
3. **Repeat the worst** (2 hours): a second score.

## Why people stop here

- They show technology, and the client asked for something else.
- They pass the code rounds and cannot explain their choices.

## Sources

- [Palantir post](https://jobs.lever.co/palantir/e500bcf3-19d8-4d3c-b340-4d76e4a55b40) (official, 2026-12)
- [Palantir](https://www.aced.io/guides/palantir-forward-deployed-engineer-interview), [OpenAI](https://www.aced.io/guides/openai-forward-deployed-engineer-interview), and [the role](https://www.aced.io/blog/forward-deployed-engineer-interview-the-definitive-2026-guide-fde), Aced (guide, 2026-12)
- [AI lab job posts, Epoch AI](https://epoch.ai/gradient-updates/ai-lab-job-postings) (data of March 2026, 2026-12)
- [Anthropic post](https://job-boards.greenhouse.io/anthropic/jobs/5057647008) and Gemini API [prices](https://aistudio.google.com/docs/pricing) and [billing](https://aistudio.google.com/docs/billing) (official, 2026-12)
