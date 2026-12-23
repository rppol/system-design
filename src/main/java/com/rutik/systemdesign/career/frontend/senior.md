# Frontend: mid to senior

You own features. At the end, other teams use your work, and you can pass a senior frontend loop in practice. Plan 120 to 250 hours for interview practice. This is an estimate. Practice cannot replace the work proofs, which take quarters.

From another track, first pass "App in public" in [Frontend: new graduate](entry.md) and the timed proofs in [Frontend: new graduate to mid](mid.md).

## Frontend rounds at this level

- Meta (E5): the same rounds as E4. The design round suggests your level. In one form of it, you explain a frontend system that you built.
- Google (L5): reports of 2019 to 2022 add a design round about frontend and APIs. One had no frontend in it.
- Uber (L5): a new design problem, and 60 to 75 minutes about one of your past projects.
- Airbnb: reports of 2022 to 2025, some without a level, describe a component built live, frontend design, and a talk about one past project. A general guide adds a code review.
- Amazon: at least one frontend design question. Its page gives no level.

## Page speed held

`fe-speed` work

Pass when all three are true:

- The 75th percentile of loading (LCP) or response (INP) got 10% better on one real page, in data from users.
- It stayed better for 60 days while others changed the page.
- A check in CI blocked a change that made the page slower. A test change counts.

Tasks:

1. **Measure real users** (at work): the 75th percentile of LCP and INP for one page, on phones. Read [Delivery: RUM](../../frontend_platform/frontend_delivery_and_observability/frontend_delivery_and_observability.md). For a public page with many visits, [PageSpeed Insights](https://pagespeed.web.dev/) shows 28 days of Chrome users.
2. **Find the cause** (8 hours): a trace, and the slowest part of it. Read [Web Performance: LCP's four sub-parts and INP anatomy](../../frontend_platform/web_performance_and_core_web_vitals/web_performance_and_core_web_vitals.md).
3. **Fix one cause** (at work): one change in production, with both numbers.
4. **Put a budget in CI** (6 hours): a limit for script size and loading, and one change that fails it. Read [Web Performance: The performance budget as a CI gate](../../frontend_platform/web_performance_and_core_web_vitals/web_performance_and_core_web_vitals.md).
5. **Name an owner for each limit** (at work): a file that each team agreed to. Read [Four teams: Budgets per team](../../frontend_platform/case_studies/hold_a_core_web_vitals_win_across_four_teams.md).

If your product has few users, use your own app. That is practice only.

## Part that two teams use

`fe-shared` work

Pass when all three are true:

- Two other teams use your component, library, or tool in production.
- One of them added it from your documentation alone.
- Your manager or a senior engineer agrees in writing that you led it.

Tasks:

1. **Count the copies** (4 hours): a list of places where teams built the same thing, with one fault in each. Show it to your manager.
2. **Write the design** (12 hours): two options, and one of them is to adopt an existing library. Read [Design Systems: Build versus adopt](../../react/styling_and_design_systems/styling_and_design_systems.md) and [Design Docs: Google's design doc anatomy](../../soft_skills/design_docs_rfcs_and_adrs/design_docs_rfcs_and_adrs.md).
3. **Ship it with the first team** (at work): one of their pages in production. Read [Influence: Making the other person's win visible](../../soft_skills/influence_without_authority/influence_without_authority.md).
4. **Write the documentation** (8 hours): one example for each state, a keyboard test, and a rule for breaking changes. Read [Design Systems: Documenting and shipping the system](../../react/styling_and_design_systems/styling_and_design_systems.md) and [Accessible Components: Testing the contract](../../react/accessible_component_patterns/accessible_component_patterns.md).
5. **Bring in the second team** (at work): their first release with it, and a list of their questions.

## Frontend design in 45 minutes

`fe-design` timed, 45 minutes, AI off, scored by another person

Pass when an engineer confirms all four:

- You named a slow phone and network, and limits for script size and loading time.
- You compared two ways to render the page and to keep its state, and chose for a stated reason.
- You chose the two hardest parts yourself, and explained their events and data.
- You said what the user sees when the API is slow or a release is bad, and how you would know.

Tasks:

1. **Learn the sizes** (8 hours): script size, largest image, and loading time of three public pages, measured on a slow connection. Read [Rendering: The five strategies on numbers](../../react/rendering_strategies_hydration_and_seo/rendering_strategies_hydration_and_seo.md).
2. **Do six designs aloud** (18 hours): six recordings of 45 minutes. Open the page only after the clock stops. Start with [a data grid](../../react/case_studies/design_a_data_grid_and_spreadsheet.md) and [an AI chat](../../react/case_studies/design_an_ai_chat_streaming_ui.md).
3. **Explain your own system** (5 hours): a talk of 20 minutes with one drawing, two refused options, and one mistake. Another person asks "why".
4. **Get a score** (3 hours): a yes or a no for each pass line, from your partner for "Mock, senior".

## The same in every track

- [Coding, senior](../base/rounds.md): `coding-senior`
- [Stories, senior](../base/rounds.md): `stories-senior`
- [Mock, senior](../base/rounds.md): `mock-senior`. Use a frontend design round.

## Two ways up

- Promotion: start with the work proof that fits your team. Then write the [promotion packet](../../soft_skills/case_studies/writing_the_promotion_packet.md).
- Change of company: start with "Learn the sizes". Repeat ["Component with three changes"](mid.md). For Google, add "Design in 45 minutes" from [Backend: mid to senior](../backend/senior.md).

The market is thin, so apply for full-stack posts too.

## Why people stop here

- The speed number comes from their own laptop.
- The shared part has one user: its author.
- They wait until the interviewer names the hard part.

## Sources

- [Meta frontend](https://prepfully.com/interview-guides/meta-frontend-engineer.md), [Meta page architecture](https://prepfully.com/interview-guides/meta-frontend-engineer-uie-architecture-design-interview.md), and [Uber frontend](https://prepfully.com/interview-guides/uber-front-end-engineer.md), Prepfully (guide, 2026-12)
- [Google](https://frontendatlas.com/companies/google/preview) and [Airbnb](https://frontendatlas.com/companies/airbnb/preview), FrontendAtlas (guide, part needs an account, 2026-12)
- [Google L5 loop](https://www.teamblind.com/post/google-front-end-engineer-onsite-interview-twvsfdn8) (one report of 2022, 2026-12)
- [Airbnb, techinterview.org](https://www.techinterview.org/post/3233476842/airbnb-interview-guide/) (guide, 2026-12)
- [Amazon frontend](https://atoz.amazon/en-us/jobs/hiring-process/interview-prep/front-end-engineer) (official, 2026-12)
- [SignalFire State of Talent](https://www.signalfire.com/blog/signalfire-state-of-talent-report-2026) (data, 2026-12)

Next: [Staff](../top/staff.md)
