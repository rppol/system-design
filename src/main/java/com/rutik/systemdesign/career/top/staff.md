# Staff: every track

You led a project that other engineers built with you. At the end, two other teams changed their work because of you, and you can pass a staff loop in practice. We estimate 80 to 200 hours for interview practice. The work proof takes quarters or years, and practice cannot replace it.

Only the design prompt differs by track. If you change track, first pass the design proof on the senior page of the other track.

## Direction that two teams follow

`top-direction` work

Pass when all three are true:

- Two or more other teams changed their work because of a document that you wrote.
- You have a number from before and a number from after for each of those teams.
- Your manager's manager can say in one sentence what you changed. Ask your manager to check this.

Tasks:

1. **Name the problem** (4 hours): one page for your manager, with a problem that costs two or more teams and a number for each team. Read [Technical Strategy: Diagnosis](../../soft_skills/technical_strategy_and_vision/technical_strategy_and_vision.md).
2. **Check that the company wants it** (2 hours): a yes from your manager and from their manager. Ask which kind of staff role is open. Read [Staff Archetypes: Choosing your archetype](../../soft_skills/staff_plus_archetypes/staff_plus_archetypes.md).
3. **Collect the objections** (8 hours): one talk with each team, and a list of what would make them say no. Read [Influence: Pre-wiring, step by step](../../soft_skills/influence_without_authority/influence_without_authority.md).
4. **Write the direction** (15 hours): three to five pages with the rule, its cost, the order of the changes, and what it does not decide. Read [Technical Strategy: The strategy document](../../soft_skills/technical_strategy_and_vision/technical_strategy_and_vision.md) and [Getting a Migration Approved](../../soft_skills/case_studies/getting_a_migration_approved.md).
5. **Move the first team** (at work): one team works the other way, with both numbers. Then move the second team.

## Design with open scope

`top-design` timed, 45 minutes, AI off, scored by another person

Pass when a senior or staff engineer confirms all four:

- You chose the scope alone, and said what you leave out.
- You showed the way from the old system to yours, in steps with a way back.
- Your partner changed one limit halfway, and you changed the design for it.
- You said what breaks first at ten times the load, what the design costs, and which team owns each part.

| Track | Prompt | Open after the clock stops |
|---|---|---|
| Backend | One show has 50,000 seats, and a million buyers come in the first minute. Other shows must keep selling. | [Ticket sale](../../hld/case_studies/design_flash_sale_ticketing.md) |
| Frontend | Six teams share one web app and one release, and they block each other. Let each team release alone, or defend one build. | [Micro-frontends](../../react/case_studies/design_a_micro_frontend_platform.md) |
| SRE | A payment service runs in one region. If that region fails, payments return in five minutes, and nobody pays twice. | [Two regions](../../devops/case_studies/design_multi_region_dr_architecture.md) |
| AI | Twenty teams each build an agent. Give them one platform, with a hard spending limit for each team. | [Agent platform](../../llm/case_studies/design_agent_platform.md) |
| ML | 500 engineers run 1,000 models, and a new model needs six weeks to go live. Make it one week. | [ML platform](../../ml/case_studies/design_ml_platform.md) |
| GPU | Twelve teams share one cluster for training and for serving. Decide who waits, and what happens when a GPU fails. | [GPU cluster](../../devops/case_studies/design_gpu_training_and_inference_cluster.md) |

Tasks:

1. **Design your own system again** (4 hours): the system of your team at ten times the load, with the steps to get there. Read [System Migrations: Overall strategy](../../hld/system_migrations/system_migrations.md).
2. **Do your prompt aloud** (2 hours): one recording, and a yes or a no for each pass line.
3. **Do five more** (15 hours): five recordings. Use prompts that you understand, or yours with half the money.
4. **Get a score** (3 hours): a partner who changes one limit after 20 minutes, without a warning.

## Talk about one project

`top-project` timed, 45 minutes, AI off, scored by another person

Pass when an engineer from another team confirms all three:

- You drew the system from memory, and you named the teams that it changed.
- You explained two decisions, the option that you refused in each, and what you would change.
- They asked "why" until you did not know, and you said so.

Tasks:

1. **Choose the project** (2 hours): one page with the teams, both numbers, and your part.
2. **Write two decisions** (3 hours): half a page each, with the strongest argument against you.
3. **Give the talk twice** (3 hours): to two people, with their questions in a list.

## The same in every track

- [Coding, staff](../base/rounds.md): `coding-staff`
- [Stories, staff](../base/rounds.md): `stories-staff`
- [Mock, staff](../base/rounds.md): `mock-staff`

## Two ways up

- Promotion: start your [promotion packet](../../soft_skills/case_studies/writing_the_promotion_packet.md) this month, with gaps, and fill it with your manager. Your manager is almost always the person who must speak for you. If that relation stays bad for six months, look at other teams.
- Change of company: agree on the level first, then do the two timed proofs here. Google design rounds take 60 minutes. At Meta, the project round is optional. Read [Companies](../start/companies.md).

In one survey, two thirds of staff engineers got the title in their own company. But another engineer, promoted twice, says that it is almost always easier to be hired.

Amazon has no staff level. Read [Principal](principal.md).

## Why people stop here

- They solve a problem that the company does not care about.
- Their manager's manager does not know their work.

## Sources

- [Google L6](https://www.hellointerview.com/guides/google/l6) and [Meta E6](https://www.hellointerview.com/guides/meta/e6), Hello Interview (guide, 2026-12)
- [Getting the title](https://staffeng.com/guides/getting-the-title-where-you-are/) (data from a small survey, 2026-12)
- [Find your sponsor](https://staffeng.com/guides/find-your-sponsor/) and [promotion packets](https://staffeng.com/guides/promo-packets/) (guide, 2026-12)
- [Promoted to staff twice](https://seangoedecke.com/staff-engineer-promotions) (one report, 2026-12)

Next: [Principal](principal.md)
