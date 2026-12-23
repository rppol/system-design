# CLAUDE.md - career/

One page is one career path: what each level expects, what to do to reach it, and what shows that a person works at it. The pages do not ask where the reader is, and keep no progress.

The section is a normal Study section without questions (`NO_QA_SECTIONS` in `game/build_common.py`). The 14-section template and the `**Short:**` rules do not apply. The file rule, `STUDY_ORDER`, and the `<!-- study-paths -->` block in `README.md` apply as in each section. All files have the tier `-`.

## Path page

1. `# NAME`, one paragraph on the work, and a list: that the levels are those of Google, Amazon, and Microsoft without an official conversion, where the expectations come from, and that the rest is the author's advice.
2. `## Levels`: one table with the columns Level, What is expected, Main evidence. The rows are First project, New graduate, Mid, Senior, Staff, Principal. The first cell also holds the levels, one company on each line, with `<br>` and a no-break space.
3. One `##` for each step up, with these exact names, because links and old addresses use them: `No code to first project`, `First project to new graduate`, `New graduate to mid`, `Mid to senior`, `Senior to staff`, `Staff to principal`.
4. The first sentence below each step names the level with the titles of the role: `Mid is Google L4 (Software Engineer III), Amazon L5 (SDE II), and Microsoft 61 to 62 (Software Engineer II).`
5. The three middle steps have these `###` parts in this order:

| Part | Content |
|---|---|
| `Expected of a ...` | Expectations of the level, with a source next to each. Interview rounds come last |
| `Steps to ...` | One numbered list in order, with practice times and links to study pages |
| `Evidence of a ...` | Facts that another person can check |
| `Reasons people stay at ...` | The level below the target |
| `Sources for ...` | Each source with its type and month |

The first step and the two last steps are short. They link to `first_program_and_project/` and `staff_and_principal/`, which hold the full lists.

A heading must be unique on its page, because the contents list and links use its slug. Do not write `interview q` in a heading: `extract.py` would read questions below it.

## Levels

| Level | Google | Amazon | Microsoft |
|---|---|---|---|
| New graduate | L3 | L4 | 59, 60 (IC2) |
| Mid | L4 | L5 | 61, 62 (IC3) |
| Senior | L5 | L6 | 63, 64 (IC4) |
| Staff | L6 | No staff title | 65, 66 (IC5) |
| Principal | L7, L8 | L7, L8 | 67 to 69 (IC6 for the upper part) |

The sources are in the level grid of `soft_skills/engineering_career_ladders`. Change that page first, then this table, `choosing_a_path/`, `rounds_by_company/`, and each path page. The IC numbers are the career stages that Microsoft prints in its job posts.

## Text

- State what is expected. Do not write "you passed", "next task", or a condition on the reader.
- Address nobody in the expectations and the evidence. Steps are imperative.
- A time is an estimate for planning, and never a score.
- Say what luck decides. Never promise an interview, an offer, or a promotion.
- Say so when a level has few posts, or when no source was found.

## Sources

- Each claim on a level, a round, a duration, or a company has a link next to it or in the `Sources for ...` part. Without a source, delete it or mark it `(author's advice)`.
- Types: `level guide`, `official`, `official post of one company`, `data`, `guide`, `one report`, `several reports`. Then the month in which the page was last opened.
- Google, Amazon, and Microsoft stand first in each `Expected of a ...` part. Posts and guides of others follow where they say more, or where these three publish nothing. When no post of the three was found for a level, say so in one line. Mark a match of a title or a stage to a level as the author's when no source gives it.
- A job post is the text of one company. Name the company in the sentence, and never turn it into a rule.
- Posts close. Open each source again in June and December. Replace a dead post with a similar one, or delete the claim.

| Fact | Owner |
|---|---|
| Rounds and AI rules by company | `rounds_by_company/` |
| Level numbers and years at five companies | `soft_skills/engineering_career_ladders` |
| AI rounds and platforms | `cs_fundamentals/dsa_patterns/ai_assisted_round_playbook.md` |

## Out of scope

Pay figures, visa rules, question lists, a page for each company, XP, streaks, and progress tracking.
