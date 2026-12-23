# Frontend

A frontend engineer builds what the user sees and touches, and makes it fast, clear, and usable for everyone. This page shows the whole path, from a first project to principal: what each level expects, what to do to reach it, and what shows that a person works at it.

- Level names differ by company. The [level grid](../../soft_skills/engineering_career_ladders/engineering_career_ladders.md) maps them.
- The expectations come from two published level guides. One is the software engineer guide of Dropbox (IC1, IC2, IC3, IC5, IC6). The other is the frontend developer guide of the UK government (junior, developer, senior, lead). The match with the level names here is the author's.
- The steps and the evidence are the author's advice, unless a source stands next to them. All study times on this page are the author's estimates.

## Levels

| Level | What is expected | Main evidence |
|---|---|---|
| First project | Small programs without help, and a site with a database | A site that one other person uses |
| New graduate | Defined tasks with guidance, in clean code that follows web standards | A public app that works on phones, by keyboard, and with a screen reader |
| Mid | Components and features from design to launch, with little help | One launched feature with its design and a number from real users |
| Senior | Direction inside the team, data on page speed, and work that others use | A page that stayed faster for 60 days, or a shared part that two teams use |
| Staff | Direction and quality across several teams | Two other teams that changed their work because of a written direction |
| Principal | Goals of a whole organization | Leaders who plan from a document that this person wrote |

## No code to first project

This level is the same for every path. A person writes small programs from an empty file, without notes or AI, builds a site with a database, and has one other person who uses it. It takes about 540 to 990 hours with the coding practice.

Read [First program and first project](../first_program_and_project/first_program_and_project.md) for the steps.

## First project to new graduate

### Expected of a new graduate

- Defined tasks are finished on time, with guidance from the manager or a lead. Code is clear and tested, and bugs are only in edge cases ([Dropbox IC1](https://dropbox.github.io/dbx-career-framework/ic1_software_engineer.html)).
- A junior works with guidance, writes clean code that follows web standards, builds interfaces that meet accessibility standards, and can explain why speed matters ([UK government, junior frontend developer](https://ddat-capability-framework.service.gov.uk/role/frontend-developer/)).
- Interviews use the plain web platform:
  - Amazon: one interview, then three or four more of 45 to 60 minutes, on data structures, algorithms, and JavaScript, CSS, and HTML. Its page names no design round.
  - Meta: one or two interviews in plain JavaScript for interns, in reports of 2021 and 2022.
  - Google: mostly algorithms, usually with one JavaScript or frontend round, in reports of all levels from 2019 to 2026.
- The market is thin. The share of frontend roles in engineering is down about 25%, the largest fall ([SignalFire](https://www.signalfire.com/blog/signalfire-state-of-talent-report-2026)).

### Steps to new graduate

The builds and drills take about 130 hours. With practice and mocks, plan 300 to 600.

1. **Choose an app** (3 hours): one page with the users, the main action, and the data. Two known people must want it.
2. **Learn the browser** (20 hours): the house search page at the end of [MDN: Dynamic scripting with JavaScript](https://developer.mozilla.org/en-US/docs/Learn_web_development/Core/Scripting). If HTML and CSS are new, do those modules first, in about 20 more hours.
3. **Build one screen** (12 hours): plain JavaScript that loads data and shows loading, empty, error, and ready. [Open-Meteo](https://open-meteo.com/en/terms) has free weather data. Read [Fetch: The check everyone forgets](../../frontend_platform/http_in_the_browser_and_fetch/http_in_the_browser_and_fetch.md).
4. **Put it online** (8 hours): a public address, and a push that runs one browser test and deploys. Read [Playwright](https://playwright.dev/docs/intro), [GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages), and [CI/CD: A pipeline as code](../../devops/ci_cd_fundamentals/ci_cd_fundamentals.md).
5. **Practice code each week** (6 hours a week): four new problems in JavaScript, and two repeats of missed ones. Read the [study plan](../../cs_fundamentals/dsa_patterns/study_plans.md).
6. **Finish the main action** (20 hours), in React if the job posts name it. Read [Thinking in React](https://react.dev/learn/thinking-in-react).
7. **Remove the mouse** (10 hours): do the main action with the keyboard only, and again with a screen reader. VoiceOver (macOS) and NVDA (Windows) are free. Read [Accessibility: Keyboard order and Screen readers in practice](../../frontend_platform/accessibility_and_wcag/accessibility_and_wcag.md).
8. **Make it faster** (8 hours): two phone reports from [PageSpeed Insights](https://pagespeed.web.dev/), before and after one change. Read [Web Performance: LCP's four sub-parts](../../frontend_platform/web_performance_and_core_web_vitals/web_performance_and_core_web_vitals.md).
9. **Watch two people use it** (6 hours), and make two changes from the notes.
10. **Write functions without running them** (24 hours): own versions of Lodash functions such as `groupBy` and `debounce`, and of DOM methods such as `closest` and `contains`. Read [JavaScript: Closures](../../frontend_platform/javascript_language_semantics/javascript_language_semantics.md), [DOM: The event model in practice](../../frontend_platform/the_dom_and_web_apis/the_dom_and_web_apis.md), and the [Lodash documentation](https://lodash.com/docs/).
11. **Build components from an empty file** (18 hours): tabs first, then six timed components from the [ARIA pattern list](https://www.w3.org/WAI/ARIA/apg/patterns/), each with one late change. Read [Accessibility: What a native control gives you](../../frontend_platform/accessibility_and_wcag/accessibility_and_wcag.md) and [CSS: Deciding between flex and grid](../../frontend_platform/css_layout_and_the_cascade/css_layout_and_the_cascade.md).
12. **Practice the rounds and apply**: also for full-stack and general software posts. Read [Interview rounds](../interview_rounds/interview_rounds.md) and [Getting the interview](../getting_the_interview/getting_the_interview.md).

### Evidence of a new graduate

- Two other people used the app on their own phones in three different weeks.
- The main action works with the keyboard only, and with a screen reader.
- In a 20-minute talk without AI, the author explained each file and what happens when a request fails.
- One data function and one DOM function, written in 40 minutes in a plain text editor, pass their tests after at most one fix.
- One component in plain JavaScript, built in 45 minutes, reacts to each key as the pattern page says, and one late change broke nothing.
- One unseen medium problem and a follow-up take 45 minutes, on three different days.

### Reasons people stay at first project

- They know only a framework. The Amazon page names JavaScript, CSS, and HTML as topics, and no framework ([Amazon, students](https://atoz.amazon/en-us/jobs/hiring-process/interview-prep/university/front-end-engineer)).
- The component needs a mouse (author's advice).
- They skip algorithms, which most Google rounds test ([FrontendAtlas](https://frontendatlas.com/companies/google/preview)).

### Sources for new graduate

- [Dropbox IC1](https://dropbox.github.io/dbx-career-framework/ic1_software_engineer.html) (level guide, 2026-12)
- [UK government, frontend developer](https://ddat-capability-framework.service.gov.uk/role/frontend-developer/) (level guide, page of August 2026, 2026-12)
- [Amazon frontend, students](https://atoz.amazon/en-us/jobs/hiring-process/interview-prep/university/front-end-engineer) (official, 2026-12)
- [Meta](https://frontendatlas.com/companies/meta/preview) and [Google](https://frontendatlas.com/companies/google/preview), FrontendAtlas (guide, part needs an account, 2026-12)
- [SignalFire State of Talent](https://www.signalfire.com/blog/signalfire-state-of-talent-report-2026) (data, 2026-12)

## New graduate to mid

### Expected of a mid engineer

- Defined projects go from design to rollout with high-level guidance. The person finds the solution for a defined problem alone, and debugs the code of others ([Dropbox IC2](https://dropbox.github.io/dbx-career-framework/ic2_software_engineer.html)).
- A frontend developer builds components of a product with designers and other disciplines, writes well-tested code, helps to find and fix speed problems, speaks up for accessibility, and coaches juniors ([UK government, frontend developer](https://ddat-capability-framework.service.gov.uk/role/frontend-developer/)).
- Dropbox gives 1.5 to 2 years as the typical time before this level ([promotion guidelines](https://dropbox.github.io/dbx-career-framework/promotion_guidelines.html)).
- Interviews add page architecture:
  - Meta (E4): two coding rounds in plain JavaScript, one on page architecture, and one on behavior. The editor does not run the code.
  - Amazon: four interviews of 55 minutes, with at least one design question on frontend systems. The page gives no level.
  - Google (L4): mostly algorithms, usually with one JavaScript or frontend round.
  - Uber (L4): one round of algorithms, one of code in JavaScript or React, and one design round of 60 minutes.
- Ask the recruiter four things: plain JavaScript or a framework, does the code run, is there a design round, and is AI allowed. The pages of Meta disagree on AI.

### Steps to mid

The work takes months, and practice cannot replace it. Interview practice takes 100 to 250 hours.

1. **Ask for one feature with a user problem** (1 hour). Read [Scope and Impact: Ownership vs. assignment](../../soft_skills/scope_impact_and_ownership/scope_impact_and_ownership.md).
2. **Write the design** (8 hours): every screen state, the API contract, the number to measure, and what is left out. Read [Cross-Functional Collaboration: Design](../../soft_skills/cross_functional_collaboration/cross_functional_collaboration.md) and [Client State: The decision procedure](../../react/client_state_management/client_state_management.md).
3. **Agree on the contract in writing** with the backend engineer, before the build: fields, errors, and page size.
4. **Launch in steps**: a flag, and a tested way to turn it off. Read [Delivery: Feature flags on the client](../../frontend_platform/frontend_delivery_and_observability/frontend_delivery_and_observability.md).
5. **Write the result** (2 hours): the number from real users, from before and after, and the person's own part. Read [Scope and Impact: "I built X" vs "X moved Y by Z"](../../soft_skills/scope_impact_and_ownership/scope_impact_and_ownership.md).
6. **Practice components with changes** (27 hours): a search field with suggestions from a slow and failing API, once in React and once without. Then six rounds of 55 minutes, each with changes such as a failed request, a narrow screen, or 10,000 rows. Read [Effects: Data fetching in an effect, and the race](../../react/effects_and_synchronization/effects_and_synchronization.md) and [Accessible Components: The combobox](../../react/accessible_component_patterns/accessible_component_patterns.md).
7. **Practice page architecture** (21 hours): draw one public page and its requests, write three API contracts, and do five designs of 45 minutes aloud. Start with [a search field](../../react/case_studies/design_a_search_and_typeahead_experience.md) and [a news feed](../../react/case_studies/design_a_news_feed_with_infinite_scroll.md). Read [REST APIs: Pagination Strategies](../../backend/rest_api_design/rest_api_design.md).
8. **For full-stack posts, add backend design** from [Backend](../backend/backend.md#new-graduate-to-mid).
9. **For another company, practice the rounds**. Read [Interview rounds](../interview_rounds/interview_rounds.md).

### Evidence of a mid engineer

- A feature that this person designed runs in production.
- There is a number from real users, such as errors, waiting time, or finished actions, from before and after.
- A colleague did the main action with a screen reader and on a slow network, and found no open fault.
- In a live component of 55 minutes, the first version works after 25 minutes, two of three late changes work, and an old answer never replaces a new one.
- In a page design of 45 minutes, an engineer confirms four points: users and devices came first, each piece of state has a place, the contract has fields, pages, and errors, and the loading order, the failure view, and use without a mouse are clear.

### Reasons people stay at new graduate

- They work and practice only in React, and the round is in plain JavaScript (author's advice).
- They start the design with databases and servers. A guide to the Meta loop names this fault ([Prepfully](https://prepfully.com/interview-guides/meta-frontend-engineer-uie-architecture-design-interview.md)).
- There is a feature and no number (author's advice). Dropbox asks for evidence of work at the next level ([promotion principles](https://dropbox.github.io/dbx-career-framework/promotion_principles.html)).

### Sources for mid

- [Dropbox IC2](https://dropbox.github.io/dbx-career-framework/ic2_software_engineer.html), [promotion guidelines](https://dropbox.github.io/dbx-career-framework/promotion_guidelines.html), and [promotion principles](https://dropbox.github.io/dbx-career-framework/promotion_principles.html) (level guide, 2026-12)
- [UK government, frontend developer](https://ddat-capability-framework.service.gov.uk/role/frontend-developer/) (level guide, 2026-12)
- [Meta frontend](https://prepfully.com/interview-guides/meta-frontend-engineer.md), [Meta page architecture](https://prepfully.com/interview-guides/meta-frontend-engineer-uie-architecture-design-interview.md), and [Uber frontend](https://prepfully.com/interview-guides/uber-front-end-engineer.md), Prepfully (guide, 2026-12)
- [Amazon frontend](https://atoz.amazon/en-us/jobs/hiring-process/interview-prep/front-end-engineer) (official, 2026-12)
- [Google](https://frontendatlas.com/companies/google/preview) and [Meta](https://frontendatlas.com/companies/meta/preview), FrontendAtlas (guide, part needs an account, 2026-12)

## Mid to senior

### Expected of a senior engineer

- Open problems get a solution. The person defines milestones, delivers projects for the goals of the team, may be the technical lead, and helps others with their craft ([Dropbox IC3](https://dropbox.github.io/dbx-career-framework/ic3_software_engineer.html)).
- A senior frontend developer helps to set direction, understands the whole system, plans and leads related work, and teaches others. The person collects data on page speed, resolves problems from it, and advises on tools ([UK government, senior frontend developer](https://ddat-capability-framework.service.gov.uk/role/frontend-developer/)).
- At the upper end, modules and libraries are adopted by other teams ([Dropbox IC4](https://dropbox.github.io/dbx-career-framework/ic4_software_engineer.html)).
- Interviews go deeper into design and past work:
  - Meta (E5): the same rounds as E4. The design round suggests the level.
  - Google (L5): reports of 2019 to 2022 add a design round about frontend and APIs. One had no frontend in it.
  - Uber (L5): a new design problem, and 60 to 75 minutes about one past project.
  - Airbnb: reports of 2019 to 2025 describe a component built live, frontend design, and a talk about one past project. A general guide adds a code review.

### Steps to senior

The work takes quarters, and practice cannot replace it. Interview practice takes 120 to 250 hours. One of the two work projects below is enough to start.

1. **Make one page faster and keep it fast**:
   - Measure the 75th percentile of loading (LCP) and response (INP) for real users on phones. Read [Delivery: RUM](../../frontend_platform/frontend_delivery_and_observability/frontend_delivery_and_observability.md).
   - Find the slowest part in a trace, and fix one cause. Read [Web Performance: INP anatomy](../../frontend_platform/web_performance_and_core_web_vitals/web_performance_and_core_web_vitals.md).
   - Put a limit for script size and loading into CI, with an owner for each limit. Read [Budgets per team](../../frontend_platform/case_studies/hold_a_core_web_vitals_win_across_four_teams.md).
2. **Build one part that two teams use**:
   - Count the places where teams built the same thing (4 hours).
   - Write the design with two options, one of them an existing library (12 hours). Read [Design Systems: Build versus adopt](../../react/styling_and_design_systems/styling_and_design_systems.md) and [Design Docs](../../soft_skills/design_docs_rfcs_and_adrs/design_docs_rfcs_and_adrs.md).
   - Ship it with the first team, write the documentation, and bring in the second team. Read [Influence: Making the other person's win visible](../../soft_skills/influence_without_authority/influence_without_authority.md) and [Accessible Components: Testing the contract](../../react/accessible_component_patterns/accessible_component_patterns.md).
3. **Learn the sizes** (8 hours): script size, largest image, and loading time of three public pages on a slow connection. Read [Rendering: The five strategies on numbers](../../react/rendering_strategies_hydration_and_seo/rendering_strategies_hydration_and_seo.md).
4. **Practice frontend design** (21 hours): six designs of 45 minutes aloud. Start with [a data grid](../../react/case_studies/design_a_data_grid_and_spreadsheet.md) and [an AI chat](../../react/case_studies/design_an_ai_chat_streaming_ui.md).
5. **Prepare a talk about one own system** (5 hours): one drawing, two refused options, and one mistake.
6. **For a promotion, write the case**. Read [the promotion packet](../../soft_skills/case_studies/writing_the_promotion_packet.md).
7. **For another company, practice the rounds**. For Google, add general system design from [Backend](../backend/backend.md#mid-to-senior). Read [Interview rounds](../interview_rounds/interview_rounds.md).

### Evidence of a senior engineer

- The 75th percentile of LCP or INP got 10% better on one real page, and stayed better for 60 days while others changed the page.
- A check in CI blocked a change that made the page slower.
- Two other teams use a component, library, or tool of this person in production, and one of them added it from the documentation alone.
- The manager or a senior engineer agrees in writing that this person led it.
- In a frontend design of 45 minutes, an engineer confirms four points: a slow phone and network have limits, two ways to render were compared, the candidate chose the two hardest parts, and a slow API or a bad release has a plan.

### Reasons people stay at mid

- The speed number comes from the person's own laptop (author's advice).
- The shared part has one user: its author (author's advice).
- They wait until the interviewer names the hard part (author's advice).
- More work of the same size does not show the next level ([Dropbox promotion principles](https://dropbox.github.io/dbx-career-framework/promotion_principles.html)).

### Sources for senior

- [Dropbox IC3](https://dropbox.github.io/dbx-career-framework/ic3_software_engineer.html), [IC4](https://dropbox.github.io/dbx-career-framework/ic4_software_engineer.html), and [promotion principles](https://dropbox.github.io/dbx-career-framework/promotion_principles.html) (level guide, 2026-12)
- [UK government, frontend developer](https://ddat-capability-framework.service.gov.uk/role/frontend-developer/) (level guide, 2026-12)
- [Meta frontend](https://prepfully.com/interview-guides/meta-frontend-engineer.md) and [Uber frontend](https://prepfully.com/interview-guides/uber-front-end-engineer.md), Prepfully (guide, 2026-12)
- [Google](https://frontendatlas.com/companies/google/preview) and [Airbnb](https://frontendatlas.com/companies/airbnb/preview), FrontendAtlas (guide, part needs an account, 2026-12)
- [Google L5 loop](https://www.teamblind.com/post/google-front-end-engineer-onsite-interview-twvsfdn8) (one report of 2022, 2026-12)
- [Airbnb, techinterview.org](https://www.techinterview.org/post/3233476842/airbnb-interview-guide/) (guide, 2026-12)

## Senior to staff

A staff engineer sets the technical direction of several teams for years ([Dropbox IC5](https://dropbox.github.io/dbx-career-framework/ic5_staff_software_engineer.html), level guide, 2026-12). A lead frontend developer sets direction and assures quality across teams, and leads several or very complex services ([UK government](https://ddat-capability-framework.service.gov.uk/role/frontend-developer/), level guide, 2026-12).

A good design exercise for this path: six teams share one web app and one release, and they block each other. Let each team release alone, or defend one build. Compare with [micro-frontends](../../react/case_studies/design_a_micro_frontend_platform.md).

Read [Senior to staff](../staff_and_principal/staff_and_principal.md#senior-to-staff) for the full list of expectations, steps, and evidence.

## Staff to principal

A principal engineer owns goals of the whole organization or company, and makes technical choices that have no single right answer and affect many teams ([Dropbox IC6](https://dropbox.github.io/dbx-career-framework/ic6_principal_software_engineer.html), level guide, 2026-12).

Read [Staff to principal](../staff_and_principal/staff_and_principal.md#staff-to-principal) for the full list.
