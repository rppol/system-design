# Interview rounds

Coding, stories, and mocks belong to every path. This page shows how good each of them must be at each level, how to practice them, and how to score the practice.

The bars are the author's advice. No company publishes a pass mark. Practice takes 100 to 250 hours for a person who already works, and 250 to 450 hours for a beginner's first coding bar. These are estimates.

## Levels

| Level | Coding, one round of 35 to 45 minutes | Stories, told aloud | Mocks |
|---|---|---|---|
| First project | One unseen medium problem, with at most one hint | Three, also from study | One coding round |
| New graduate | One unseen medium problem and a follow-up, on three days | Six, with one failure and one disagreement | Two coding rounds and one story round |
| Mid | The same, and two strong rows in the score | Eight, two of them about a feature that the person designed | One full loop in one week |
| Senior | The same, and three strong rows | Eight, with a large project, a conflict, and a decision with missing facts | One full loop with system design |
| Staff | The same as senior, passed in the last 90 days | Eight, four of them about work that changed another team | Two design rounds and one story round, with a senior or staff engineer |

A solution counts when it passes its tests and is as fast as the best known one. The score rows are in section 2 of the [interview playbook](../../cs_fundamentals/dsa_patterns/interview_execution_playbook.md). At each level from new graduate, no row is weak.

## Coding

### Steps for coding

1. **Learn the method** (4 hours): one easy problem, solved aloud from the first question to the last test. Read the [interview playbook](../../cs_fundamentals/dsa_patterns/interview_execution_playbook.md).
2. **For a beginner, follow the phases** (60 hours): arrays, windows and stacks, search and lists, trees and heaps, graphs, and dynamic programming. Solve eight to ten problems in each. Read the [study plan](../../cs_fundamentals/dsa_patterns/study_plans.md).
3. **With experience, find the gaps** (4 hours): try one problem from each table in the study plan, and list the patterns that do not start in five minutes.
4. **Close the gaps** (10 hours): five problems for each weak pattern, solved twice.
5. **Do timed rounds** (1 hour each): stop with the clock, then run the tests. Three to five recordings show the level.

### How to score a coding round

1. Record the voice.
2. Stop with the clock, and then run the tests.
3. A code that fails a test, or is slower than the best known solution, does not pass.
4. If it passes, mark each row of the playbook: weak, borderline, or strong.

| Round | Weak rows | Strong rows | Enough for |
|---|---|---|---|
| Fast code, steps explained, two examples traced | 0 | 4 | Staff |
| One hint, and a bug that the partner found | 0 | 0 | New graduate |
| Fast code, but silent and not traced | 2 | 1 | No level |

## Stories

### Steps for stories

1. **List the events** (2 hours): twelve events, each with the person's own part and the result.
2. **Write the stories** (6 hours): two minutes each, and half of the time is about actions. Read [story portfolio](../../soft_skills/story_portfolio_and_star_frameworks/story_portfolio_and_star_frameworks.md).
3. **Answer three follow-ups for each** (3 hours): another person asks why, what was refused, and what would change today.
4. **Match the company** (2 hours): a table of stories and company values. Read [behavioral interviews](../../soft_skills/behavioral_interview_systems/behavioral_interview_systems.md).

Guides describe how much this round weighs. At Meta, the behavioral and design rounds decide the mid level most, and at Google the behavioral round decides the senior level most.

## Mocks

### Steps for mocks

1. **Find a partner** (2 hours): an engineer, or a free session with another candidate on [Aced](https://www.aced.io/practice).
2. **Do the round** (1 hour): the partner writes a score.
3. **Repair the weakest row** (8 hours), and then do a second mock.
4. **Take the rounds of the real loop** from [Rounds by company](../rounds_by_company/rounds_by_company.md). In the SRE path, one coding round is a troubleshooting round.

In a survey of 158 people, two mocks went with a predicted pass rate of 69% in a Google phone screen, and three with 76%. The seller of the mocks published it, and warns about bias.

## Common mistakes

- Solved problems are counted, and no clock runs (author's advice). In data from almost 700 people, the number of solved problems had a correlation of 0.27 with interview results and 0.17 with a job at a large company, so it helps a little. The contest rating had none.
- One mock is the only one.
- The story says "we", and nobody hears the part of the person (author's advice).

## Sources for interview rounds

- [Mocks and results](https://interviewing.io/blog/how-know-ready-interview-faang) and [solved problems and results](https://interviewing.io/blog/how-well-do-leetcode-ratings-predict-interview-performance), interviewing.io (data from a seller of mocks, 2026-12)
- [Meta E4](https://www.hellointerview.com/guides/meta/e4) and [Google L5](https://www.hellointerview.com/guides/google/l5), Hello Interview (guide, 2026-12)
- [Aced practice](https://www.aced.io/practice) (official, 2026-12)
