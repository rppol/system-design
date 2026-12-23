# Staff and principal

The two levels above senior are the same for every path. Only the design prompts differ. This page shows what companies expect at each level, what to do to reach it, and what shows that a person works at it.

The levels are those of Google, Amazon, and Microsoft. The companies publish no official conversion, so the match comes from guides and from the titles in their job posts. The [level grid](../../soft_skills/engineering_career_ladders/engineering_career_ladders.md) has the sources and two more companies.

Titles do not match. Google has Staff (L6), Senior Staff (L7), and Principal (L8). Amazon has no staff title, and Principal (L7) comes directly after senior. Microsoft gives the title Principal to levels 65 to 67, and Partner to 68 and 69.

The steps and the evidence are the author's advice, unless a source stands next to them. All study times on this page are the author's estimates.

## Levels

| Level | What is expected | Main evidence |
|---|---|---|
| **Senior**<br>Google L5<br>Amazon L6<br>Microsoft 63, 64 | Solutions for open problems, and projects that others build | A project that two or more engineers built from one design |
| **Staff**<br>Google L6<br>Amazon: no title<br>Microsoft 65, 66 | Direction for several teams over years, with judgment for the whole organization | Two other teams that changed their work, each with a number from before and after |
| **Principal**<br>Google L7, L8<br>Amazon L7, L8<br>Microsoft 67 to 69 | Goals of a whole organization, and choices with no single right answer | Leaders of several teams who plan from one document, and one number for the organization |

## Senior to staff

Staff is Google L6 (Staff Software Engineer) and Microsoft 65 to 66 (Principal Software Engineer). Amazon has no staff title, and goes from L6 (Sr. SDE, the senior level) to L7 (Principal).

### Expected of a staff engineer

- The scope moves from one team to several. Google L6 leads a large project or a whole product area, and reviews designs across teams. Microsoft 65 works across an organization, and settles technical disputes between teams (Design Gurus: [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels)). At Amazon, the step to L6 already asks for influence outside the own team, and for documents that changed how other teams work ([Amazon](https://www.designgurus.io/blog/amazon-sde-levels)).
- One Google L6 post asks for eight years of code and three of design and architecture. The person sets priorities that support the goals of the organization, finds the problems with high value, prevents unclear ones early, and aligns strategy and decisions across teams ([Google](https://www.google.com/about/careers/applications/jobs/results/115283448750318278-staff-software-engineer-google-search)).
- One Microsoft post at stage IC5 leads the architecture of complex systems, drives solutions across several teams, weighs the trade-offs, brings partner organizations to agree, and builds patterns that teams adopt ([Microsoft](https://apply.careers.microsoft.com/careers/job/1970393557026001)).
- Amazon has no post for this level. One Sr. SDE post (L6, senior) already names work of this kind: the person influences data strategy and investment decisions together with principal engineers, and writes recommendations that reach leaders across AWS Fintech ([Amazon](https://www.amazon.jobs/en/jobs/10494586/senior-software-development-engineer-aws-fintech)).
- Supporting source, because the three companies publish no level guide: at Dropbox, a staff engineer sets a strategy over several years, decides for the wider organization over the own team, and leaves systems healthy without the expert who built them ([Dropbox IC5](https://dropbox.github.io/dbx-career-framework/ic5_staff_software_engineer.html)).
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

- Senior is a career level. Most long-term engineers at Google settle at L5, and at Microsoft most stay at 63. The step from 64 to 65 is the hardest common promotion at Microsoft, says one guide (Design Gurus: [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels)).
- The project does not matter to the company. One engineer who was promoted twice says that the shipped projects must be ones that the company cares about ([Goedecke](https://seangoedecke.com/staff-engineer-promotions)).
- No sponsor speaks for the person. The sponsor is almost always the direct manager ([StaffEng](https://staffeng.com/guides/find-your-sponsor/)).
- The company does not offer the way up. In one small survey, two thirds of staff engineers got the title in their own company, and one third changed company ([StaffEng](https://staffeng.com/guides/getting-the-title-where-you-are/)). The engineer above says that it is almost always easier to be hired into the role.

### Sources for staff

- Levels of [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Amazon](https://www.designgurus.io/blog/amazon-sde-levels), and [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels), Design Gurus (guide, 2026-12)
- [Google, staff software engineer](https://www.google.com/about/careers/applications/jobs/results/115283448750318278-staff-software-engineer-google-search), [Microsoft, principal software engineer IC5](https://apply.careers.microsoft.com/careers/job/1970393557026001), [Amazon, Sr. SDE](https://www.amazon.jobs/en/jobs/10494586/senior-software-development-engineer-aws-fintech) (official posts of one company each, 2026-12)
- [Google L6](https://www.hellointerview.com/guides/google/l6) and [Meta E6](https://www.hellointerview.com/guides/meta/e6), Hello Interview (guide, 2026-12)
- [Getting the title](https://staffeng.com/guides/getting-the-title-where-you-are/) (data from a small survey, 2026-12)
- [Find your sponsor](https://staffeng.com/guides/find-your-sponsor/) and [promotion packets](https://staffeng.com/guides/promo-packets/), StaffEng (guide, 2026-12)
- [Promoted to staff twice](https://seangoedecke.com/staff-engineer-promotions) (one report, 2026-12)
- [Dropbox IC5](https://dropbox.github.io/dbx-career-framework/ic5_staff_software_engineer.html) (level guide, 2026-12)

## Staff to principal

Principal is Google L7 to L8 (Senior Staff and Principal Engineer), Amazon L7 to L8 (Principal and Senior Principal), and Microsoft 67 to 69 (upper Principal, then Partner).

The public evidence for this level is thinner than for the levels below. Ladders and job posts say what is expected. For the interviews there is one report from Amazon, one talk with a person who had the job, and guides.

### Expected of a principal engineer

- The scope is an organization or a division. Google L7 drives the technology strategy of a major part of the company, and L8 the direction of whole divisions. Amazon L7 sets the direction of an organization or a product area. Microsoft 67 affects a whole division, and Partner sets direction for major parts of the company (Design Gurus: [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Amazon](https://www.designgurus.io/blog/amazon-sde-levels), [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels)).
- One Google L7 post asks for eight years of software and five of design. The person leads projects with high impact, coaches a team in several places, and makes goals clear across teams ([Google](https://www.google.com/about/careers/applications/jobs/results/117710134263587526-senior-staff-software-engineer-google-cloud)). Two Google posts for a principal ask for 15 years. One defines the roadmap of a product line ([Google](https://www.google.com/about/careers/applications/jobs/results/105802161341768390-principal-engineer-google-compute-engine-specialized-instances)). The other defines the architecture for the evaluation of agents, and spends 70 to 80% of the time on code, prototypes, and designs ([Google](https://www.google.com/about/careers/applications/jobs/results/122416307097215686-principal-engineer-agent-harness-and-capabilities-geminiapp-deepmind)).
- One Amazon post for a principal asks for ten years of software and ten of leading design. The person sets a technical strategy of several years, and leads complex projects across organizations ([Amazon](https://www.amazon.jobs/en/jobs/10602681/principal-software-engineer-aws-distributed-sql)).
- One Microsoft post at stage IC6 leads and grows a team, and owns the cost, the availability, and the operation of a platform that serves millions of customers ([Microsoft](https://apply.careers.microsoft.com/careers/job/1970393557114433)).
- Supporting source, because the three companies publish no level guide: at Dropbox, a principal engineer makes choices with no single right answer, works with directors on the long-term strategy, and presents it to executives ([Dropbox IC6](https://dropbox.github.io/dbx-career-framework/ic6_principal_software_engineer.html)).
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

- Levels of [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Amazon](https://www.designgurus.io/blog/amazon-sde-levels), and [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels), Design Gurus (guide, 2026-12)
- [Google, senior staff engineer](https://www.google.com/about/careers/applications/jobs/results/117710134263587526-senior-staff-software-engineer-google-cloud), [Google, principal engineer, compute](https://www.google.com/about/careers/applications/jobs/results/105802161341768390-principal-engineer-google-compute-engine-specialized-instances), [Google, principal engineer, agents](https://www.google.com/about/careers/applications/jobs/results/122416307097215686-principal-engineer-agent-harness-and-capabilities-geminiapp-deepmind), [Amazon, principal engineer](https://www.amazon.jobs/en/jobs/10602681/principal-software-engineer-aws-distributed-sql), [Microsoft, principal engineer IC6](https://apply.careers.microsoft.com/careers/job/1970393557114433) (official posts of one company each, 2026-12)
- [Google L7, Design Gurus](https://www.designgurus.io/answers/detail/what-is-a-level-7-engineer-at-google) (guide, 2026-12)
- [Amazon principal loop](https://www.teamblind.com/post/amazon-pe-loop-7-rounds-xfrokgps) (one report of 2022, 2026-12)
- [What is a principal engineer at Amazon](https://newsletter.pragmaticengineer.com/p/what-is-a-principal-engineer-at-amazon) (one report, page of July 2025, 2026-12)
- [Dropbox IC6](https://dropbox.github.io/dbx-career-framework/ic6_principal_software_engineer.html) (level guide, 2026-12)

