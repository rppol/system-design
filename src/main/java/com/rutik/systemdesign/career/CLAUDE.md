# CLAUDE.md - career/

`career/` tells a reader the next task on the way from no code to staff or principal engineer.
A step is one level change in one track. A step has proofs, and a proof has pass lines and tasks.

The section is outside the question bank (`SKIP_SECTIONS` in `game/build_common.py`). It has no
Q&A, no `**Short:**` lines, no `STUDY_ORDER` entry, and no study-paths block. The 14-section
template does not apply. `game/build_career.py` reads the pages and writes `index["career"]`
in `game/questions/index.json`. `python3 game/extract.py --strict` fails on a page that breaks
the format below.

## Words

| Word | Meaning |
|---|---|
| Level | `base`, `entry`, `mid`, `senior`, `staff`, `principal`. The page names are Base, New graduate, Mid, Senior, Staff, Principal |
| Track | A folder with step pages, such as `backend/`. A side track is one page in `side/` |
| Proof | Something that the reader can show. It has an id, a kind, and pass lines |
| Shared proof | A proof in `base/rounds.md` that all tracks use |
| Task | One piece of work with an output and a number of hours |

The build takes the level from the path: `backend/senior.md` is the senior step of `backend`,
`top/staff.md` is the staff step of every track, and each page in `base/` is part of the base step.

## Page format

Write each part in this order. The build reads the parts marked "read by the build", so keep
their form exactly.

````markdown
# Backend: new graduate

One paragraph: where the reader starts, what the reader can do at the end, and the hours.

**Every week until "Coding, new graduate" passes** (6 hours): solve four new problems.

## Service in public

`be-service` build, AI on

Pass when all three are true:

- It ran for 30 days, and two other people used it.
- A stranger started it from your README in 10 minutes.

Tasks:

1. **Choose it** (3 hours): write the users, the data, and three endpoints on one page.
2. **Build one endpoint** (12 hours): one table, one endpoint, one test. Read [REST APIs](../../backend/rest_api_design/rest_api_design.md).

## The same in every track

- [Coding, new graduate](../base/rounds.md): `coding-entry`

## Why people stop here

- There are few openings.

## Sources

- [Amazon online test for students](https://example.com) (official, 2026-12)

Next: [Backend: mid](mid.md)
````

### Weekly line

Read by the build. Optional, at most one on a page.

- Start with `**Every week**` or `**Every week until "NAME" passes**`. NAME is the name of a proof.
- Then write the hours in brackets, a colon, and the practice.

### Proof

Read by the build. A proof is a `##` heading with a line below it that starts with the id in code font.

1. The heading is the name of the proof.
2. The next line is the id, the kind, and the rules, with commas between them:
   `` `bug-60` timed, 60 minutes, AI on, needs a network ``
3. Then a line that starts with `Pass when` and ends with a colon, and one bullet for each pass line.
   A single pass line is also a bullet.
4. Then `Tasks:` and a numbered list.

| Part | Values |
|---|---|
| Kind | `build`, `timed`, `work`, `stories`, `mock` |
| Rules | `N minutes`, `AI on`, `AI off`, `needs a network`, `scored by another person` |

- A `timed` proof must have the minutes and `AI on` or `AI off`.
- Use `work` when only a job can give the proof. Base and new graduate steps have no `work` proof.
- A `mock` always needs another person, so do not write that rule for it. For all other kinds,
  the reader can score the proof unless the line says `scored by another person`.
- An id has small letters, digits, and hyphens, and occurs once in the section. Start a track id
  with `be-`, `fe-`, `sre-`, `ai-`, `ml-`, or `gpu-`, a base id with `base-`, and a staff or
  principal id with `top-`.
- Never change an id after a release. The app stores results under it.

### Task

Read by the build. One task is one line:

`N. **Label** (H hours): the output. Read [Page](PATH).`

- Write the hours as `(1 hour)`, `(12 hours)`, or `(at work)`. Only a `work` proof can use `(at work)`.
- The first words after the colon say what the reader has at the end.
- Put the reading last, as `Read [Page](path).` or `Read the [Page](path).` The app shows the
  text before it. Links can also be in the text.
- The app makes the task id from the label. A changed label loses the tick of the reader, so
  change a label only when the task changes. Two tasks of one proof cannot have the same label.
- Say in the text when a task needs a network.

### Limits

| Limit | Value |
|---|---|
| Words on a page, without link targets | 900 |
| Proofs on a page | 3, and 6 on a side page. `base/rounds.md` has no limit |
| Tasks in a proof | 1 to 8 |
| Links in a task | 3 |
| Hours in a task | 10 in `base/`, 20 in other folders |

### Links

- Use a relative path to a file that exists. The build checks every link on every page.
- Do not link to a page that is not written yet. Leave out the line, and add it in the commit
  that adds the page. This also applies to the `Next:` line.

### Shared proofs

`## The same in every track` lists the ids in code font. Each id must be a shared proof of the
level of the page.

`base/rounds.md` is the only page with `###` proofs. A `##` heading names the round and holds the
tasks once. Each `###` heading is a level name, and its proof uses the tasks above it:

````markdown
## Coding

Tasks:

1. **Learn one pattern** (4 hours): solve three problems with it.

### New graduate

`coding-entry` timed, 45 minutes, AI off

Pass when it is true on three days:

- You solve one unseen medium problem and a follow-up.
````

- The id is `coding-LEVEL`, `stories-LEVEL`, or `mock-LEVEL`, for example `coding-base`.
- The name of this proof is "Coding, new graduate". Use that name in links and in the weekly line.
- A `###` proof can have its own `Tasks:` list. It then replaces the shared list.

### Start page

`start/start.md` has no proofs. The build reads the section `## What is the largest thing that you did?`.
It is a list of seven lines. Each line ends with a colon and the next level in bold:

```markdown
- I do not write code yet: **Base**
- I took a feature from design to launch: **Senior**
```

The app uses the level before it when the reader wants the same level at another company.

### Side page

Read by the build. The line below the first paragraph names the track that the reader follows:
`` Parent: `backend` ``. Each proof line ends with the proof that it replaces:
`` `data-pipeline` build, AI on, replaces `be-service` ``.

### Sources

Read by the build. The heading is `## Sources`. Each line has a link, a label, and the month in
which you last opened the page: `(official, 2026-12)`.

- Labels: `official`, `data`, `several reports`, `one report`, `guide`. Add a few words if the
  label needs them, for example `guide that copies others`.
- One report can be an example and never a rule.
- The build prints a warning when a month is more than 180 days old. Open the page again in June
  and December. Delete a claim that has no source at that check.

## Facts

One page owns each kind of fact. Other pages link to it.

| Fact | Owner |
|---|---|
| Loops, design rounds, and AI rules by company | `career/start/companies.md` |
| Level grid and years | `soft_skills/engineering_career_ladders` |
| Principles, committee, bar raiser | `soft_skills/behavioral_interview_systems` |
| AI rounds and platforms | `cs_fundamentals/dsa_patterns/ai_assisted_round_playbook.md` |

- Write what luck decides. Never promise an interview, an offer, or a promotion.
- Say that an hour figure is an estimate.
- Say so when a level has a thin market, such as a new graduate post in GPU work.

## Out of scope

A first programming course, C++ and mobile courses, pay figures, visa rules, question lists,
resume review, a page for each company, XP, streaks, and a readiness percentage.

## How to add a page

1. Write the page in the format above.
2. Add a link to it between the `<!-- career-path -->` marks in `README.md` of this section, in
   reading order. The build takes the pages and their order from these links.
3. Add the links to it from other pages, such as the `Next:` line of the page before it.
4. Run `python3 game/extract.py --strict` and `python3 game/test_career.py`.
