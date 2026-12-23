# Staff and principal

The two levels above senior are the same for every path. Only the design prompts differ. This page shows what companies expect at each level, what to do to reach it, and what shows that a person works at it.

Titles differ. Amazon has no staff level, and Principal (L7) comes directly after senior. At Google, L7 is Senior Staff and L8 is Principal. The [level grid](../../soft_skills/engineering_career_ladders/engineering_career_ladders.md) has the full table.

The steps and the evidence are the author's advice, unless a source stands next to them. All study times on this page are the author's estimates.

## Levels

| Level | What is expected | Main evidence |
|---|---|---|
| Senior | Solutions for open problems, and projects that others build | A project that two or more engineers built from one design |
| Staff | Direction for several teams over years, with judgment for the whole organization | Two other teams that changed their work, each with a number from before and after |
| Principal | Goals of a whole organization, and choices with no single right answer | Leaders of several teams who plan from one document, and one number for the organization |

## Senior to staff

### Expected of a staff engineer

- The person sets the technical strategy of several teams for several years, and delivers it by building or by leading ([Dropbox IC5](https://dropbox.github.io/dbx-career-framework/ic5_staff_software_engineer.html)).
- The person defines what to do and how, for open problems with hard priorities. The roadmaps of other teams change because of this (Dropbox IC5).
- Decisions favor the wider engineering organization over the own team (Dropbox IC5).
- Systems stay healthy without the expert who built them. Build or buy decisions are correct (Dropbox IC5).
- At GitLab, a staff engineer solves the most complex problems of the team, and improves standards and other engineers across it. GitLab prefers to hire at senior and to let the team raise people to staff ([GitLab backend](https://handbook.gitlab.com/job-description-library/engineering/backend-engineer/)).
- One Affirm post asks for the technical strategy of a team for a year, work across teams, and ownership of operations. It asks for eight or more years ([Affirm](https://job-boards.greenhouse.io/affirm/jobs/7800317003)).
- Interviews: Google has two design rounds of 60 minutes, one or two coding rounds, and one leadership round. Design and leadership have the most weight ([Google L6](https://www.hellointerview.com/guides/google/l6)). Meta has two design rounds, and a talk about a past project for some teams ([Meta E6](https://www.hellointerview.com/guides/meta/e6)).

### Steps to staff

The work takes quarters or years, and practice cannot replace it. Interview practice takes 80 to 200 hours.

1. **Name the problem** (4 hours): one page with a problem that costs two or more teams, and a number for each team. Read [Technical Strategy: Diagnosis](../../soft_skills/technical_strategy_and_vision/technical_strategy_and_vision.md).
2. **Check that the company wants it solved** (2 hours): a yes from the manager and from their manager. Ask which kind of staff role is open. Read [Staff Archetypes: Choosing your archetype](../../soft_skills/staff_plus_archetypes/staff_plus_archetypes.md).
3. **Start the promotion packet** with its gaps, and fill it with the manager. Read [the promotion packet](../../soft_skills/case_studies/writing_the_promotion_packet.md).
4. **Collect the objections** (8 hours): one talk with each team, and a list of what would make them say no. Read [Influence: Pre-wiring, step by step](../../soft_skills/influence_without_authority/influence_without_authority.md).
5. **Write the direction** (15 hours): three to five pages with the rule, its cost, the order of the changes, and what it leaves open. Read [Technical Strategy: The strategy document](../../soft_skills/technical_strategy_and_vision/technical_strategy_and_vision.md) and [Getting a Migration Approved](../../soft_skills/case_studies/getting_a_migration_approved.md).
6. **Move the first team**, with a number from before and after. Then move the second team.
7. **Practice design with open scope** (24 hours): first the current system at ten times the load, then six prompts of 45 minutes aloud. A partner changes one limit after 20 minutes. Read [System Migrations: Overall strategy](../../hld/system_migrations/system_migrations.md), and use the prompts below.
8. **Prepare a talk about one project** (8 hours): the teams, both numbers, the person's own part, and two decisions with the option that was refused in each. Give the talk twice.
9. **For another company, agree on the level first**. Then practice coding, stories, and mocks. Read [Interview rounds](../interview_rounds/interview_rounds.md) and [Rounds by company](../rounds_by_company/rounds_by_company.md).

Design prompts by path:

| Path | Prompt | Compare with |
|---|---|---|
| Backend | One show has 50,000 seats, and a million buyers come in the first minute. Other shows must keep selling. | [Ticket sale](../../hld/case_studies/design_flash_sale_ticketing.md) |
| Frontend | Six teams share one web app and one release, and they block each other. Let each team release alone, or defend one build. | [Micro-frontends](../../react/case_studies/design_a_micro_frontend_platform.md) |
| SRE and DevOps | A payment service runs in one region. If that region fails, payments return in five minutes, and nobody pays twice. | [Two regions](../../devops/case_studies/design_multi_region_dr_architecture.md) |
| AI | Twenty teams each build an agent. Give them one platform, with a hard spending limit for each team. | [Agent platform](../../llm/case_studies/design_agent_platform.md) |
| ML | 500 engineers run 1,000 models, and a new model needs six weeks to go live. Make it one week. | [ML platform](../../ml/case_studies/design_ml_platform.md) |
| GPU | Twelve teams share one cluster for training and for serving. Decide who waits, and what happens when a GPU fails. | [GPU cluster](../../devops/case_studies/design_gpu_training_and_inference_cluster.md) |

### Evidence of a staff engineer

- Two or more other teams changed their work because of a document that this person wrote.
- Each of those teams has a number from before and a number from after.
- The manager's manager can say in one sentence what this person changed.
- In an open design of 45 minutes, a senior or staff engineer confirms four points: the scope was chosen and stated, the way from the old system has steps and a way back, a changed limit changed the design, and the first limit, the cost, and the owner of each part are clear.
- In a talk about one project, an engineer from another team asked "why" until the speaker did not know, and the speaker said so.

### Reasons people stay at senior

- Senior is a career level. Dropbox expects engineers to reach IC4 over time, and says that many stay there ([promotion guidelines](https://dropbox.github.io/dbx-career-framework/promotion_guidelines.html)).
- The project does not matter to the company. One engineer who was promoted twice says that the shipped projects must be ones that the company cares about ([Goedecke](https://seangoedecke.com/staff-engineer-promotions)).
- No sponsor speaks for the person. The sponsor is almost always the direct manager ([StaffEng](https://staffeng.com/guides/find-your-sponsor/)).
- The company does not offer the way up. In one small survey, two thirds of staff engineers got the title in their own company, and one third changed company ([StaffEng](https://staffeng.com/guides/getting-the-title-where-you-are/)). The engineer above says that it is almost always easier to be hired into the role.

### Sources for staff

- [Dropbox IC5](https://dropbox.github.io/dbx-career-framework/ic5_staff_software_engineer.html) and [promotion guidelines](https://dropbox.github.io/dbx-career-framework/promotion_guidelines.html), [GitLab staff backend engineer](https://handbook.gitlab.com/job-description-library/engineering/backend-engineer/) (level guide, 2026-12)
- [Affirm staff engineer, ledger](https://job-boards.greenhouse.io/affirm/jobs/7800317003) (official post, 2026-12)
- [Google L6](https://www.hellointerview.com/guides/google/l6) and [Meta E6](https://www.hellointerview.com/guides/meta/e6), Hello Interview (guide, 2026-12)
- [Getting the title](https://staffeng.com/guides/getting-the-title-where-you-are/) (data from a small survey, 2026-12)
- [Find your sponsor](https://staffeng.com/guides/find-your-sponsor/) and [promotion packets](https://staffeng.com/guides/promo-packets/), StaffEng (guide, 2026-12)
- [Promoted to staff twice](https://seangoedecke.com/staff-engineer-promotions) (one report, 2026-12)

## Staff to principal

The public evidence for this level is thinner than for the levels below. Ladders and job posts say what is expected. For the interviews there is one report from Amazon, one talk with a person who had the job, and guides.

### Expected of a principal engineer

- The person owns goals of the organization or the company that several teams share for several years ([Dropbox IC6](https://dropbox.github.io/dbx-career-framework/ic6_principal_software_engineer.html)).
- The person makes technical choices that have no one clearly correct answer and that affect the whole organization, and brings people behind them with clear reasons (Dropbox IC6).
- The person works with directors on the long-term strategy, and presents it to executives (Dropbox IC6).
- Some designs need research first, because past experience does not cover them (Dropbox IC6).
- One Roblox post for a principal engineer asks for platform capabilities that many teams adopt, success metrics that improve each quarter, and help for senior engineers ([Roblox](https://careers.roblox.com/jobs/7872401?gh_jid=7872401)).
- Google L7 (Senior Staff, one level below Principal): one guide says that engineers have 12 or more years, and that most were promoted inside Google ([Design Gurus](https://www.designgurus.io/answers/detail/what-is-a-level-7-engineer-at-google)).
- Interviews: one Amazon report of 2022 lists two coding rounds, two design rounds, a walk through the resume, and talks with the recruiter and the hiring manager ([Blind](https://www.teamblind.com/post/amazon-pe-loop-7-rounds-xfrokgps)). At Google L7 there is often one coding round or none, says the guide above.

### Steps to principal

No source supports a number of hours for this level.

1. **Check that the role is open** (2 hours): half a page on which kind of principal the company needs, and why. Ask the manager and their manager. If the role is closed, stay at staff level work, or look at other companies. Read [Staff Archetypes: Choosing your archetype](../../soft_skills/staff_plus_archetypes/staff_plus_archetypes.md).
2. **Describe the end state** (10 hours): two pages about the organization in two or three years, with facts that a reviewer can check. Read [Technical Strategy: Writing a vision](../../soft_skills/technical_strategy_and_vision/technical_strategy_and_vision.md).
3. **Settle one dispute**: a written decision between two teams with opposite designs, which both teams follow. Read [Influence: Disagree and commit](../../soft_skills/influence_without_authority/influence_without_authority.md).
4. **Give a part away**: a senior engineer leads one part of the plan, and leaders know that name. Read [Mentorship: What a sponsor actually does](../../soft_skills/mentorship_and_sponsorship/mentorship_and_sponsorship.md).
5. **Write the case** (8 hours): one page for each large result, with its number and a leader who confirms it. Read [the promotion packet](../../soft_skills/case_studies/writing_the_promotion_packet.md).
6. **For another company, ask for the rounds and the level in writing**. Practice the staff design round and the project talk with a partner at staff level or above, with a design that covers several services. Prepare each line of the resume for detailed questions.
7. **For Amazon, practice coding and stories too**. Read [the Amazon loop](../../soft_skills/case_studies/the_amazon_loop.md).

### Evidence of a principal engineer

- The leaders of several teams plan their year from a document that this person wrote.
- One number of the whole organization changed, with a value from before and after.
- A leader outside the group asked for this person's judgment on a problem that was not theirs.

### Reasons people stay at staff

- The company has no open role of this kind. Practice does not change that (author's advice).
- The bar is very high. A former Amazon principal calls the step from senior to principal one of the hardest in tech, and says that strong engineers can get stuck ([Pragmatic Engineer](https://newsletter.pragmaticengineer.com/p/what-is-a-principal-engineer-at-amazon)).
- A change of company seldom raises the level. People hired at Google L7 usually had the same role somewhere else, says the guide.
- Results are large, but only the own group knows them (author's advice).
- One person keeps all the hard work, so nobody else grows (author's advice).

### Sources for principal

- [Dropbox IC6 principal software engineer](https://dropbox.github.io/dbx-career-framework/ic6_principal_software_engineer.html) (level guide, 2026-12)
- [Roblox principal engineer, ML platform](https://careers.roblox.com/jobs/7872401?gh_jid=7872401) (official post, 2026-12)
- [Google L7, Design Gurus](https://www.designgurus.io/answers/detail/what-is-a-level-7-engineer-at-google) (guide, 2026-12)
- [Amazon principal loop](https://www.teamblind.com/post/amazon-pe-loop-7-rounds-xfrokgps) (one report of 2022, 2026-12)
- [What is a principal engineer at Amazon](https://newsletter.pragmaticengineer.com/p/what-is-a-principal-engineer-at-amazon) (one report, page of July 2025, 2026-12)
