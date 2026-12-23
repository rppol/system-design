# Frontend

A frontend engineer builds what the user sees and touches, and makes it fast, clear, and usable for everyone. This page shows the whole path, from a first project to principal: what each level expects, what to do to reach it, and what shows that a person works at it.

- Levels come from Google, Amazon, and Microsoft. The companies publish no official conversion, so the match comes from guides and from the titles in their job posts. The [level grid](../../soft_skills/engineering_career_ladders/engineering_career_ladders.md) has the sources and two more companies.
- Google and Amazon posts print a title and no level number, and most Microsoft posts print a career stage such as IC3. The match of a stage to a number is the author's. For a role with its own title, the numbers here follow the same step of the software engineer titles.
- Each expectation names its source. A job post is the text of one team in one company. Posts and guides of others stand beside the three companies where they say more, or where the three publish nothing.
- The steps and the evidence are the author's advice, unless a source stands next to them. All study times on this page are the author's estimates.

## Levels

| Level | What is expected | Main evidence |
|---|---|---|
| **First project** | Small programs without help, and a site with a database | A site that one other person uses |
| **New graduate**<br>Google L3<br>Amazon L4<br>Microsoft 59, 60 | Defined tasks with guidance, in clean code that follows web standards | A public app that works on phones, by keyboard, and with a screen reader |
| **Mid**<br>Google L4<br>Amazon L5<br>Microsoft 61, 62 | Components and features from design to launch, with little help | One launched feature with its design and a number from real users |
| **Senior**<br>Google L5<br>Amazon L6<br>Microsoft 63, 64 | Direction inside the team, data on page speed, and work that others use | A page that stayed faster for 60 days, or a shared part that two teams use |
| **Staff**<br>Google L6<br>Amazon: no title<br>Microsoft 65, 66 | Direction and quality across several teams | Two other teams that changed their work because of a written direction |
| **Principal**<br>Google L7, L8<br>Amazon L7, L8<br>Microsoft 67 to 69 | Goals of a whole organization | Leaders who plan from a document that this person wrote |

## No code to first project

This level is the same for every path. A person writes small programs from an empty file, without notes or AI, builds a site with a database, and has one other person who uses it. It takes about 540 to 990 hours with the coding practice.

Read [First program and first project](../first_program_and_project/first_program_and_project.md) for the steps.

## First project to new graduate

A new graduate is Google L3 (Software Engineer II), Amazon L4 (Front-End Engineer I), and Microsoft 59 to 60 (Software Engineer). Google and Microsoft post this work under software engineer titles.

### Expected of a new graduate

- The scope is a defined task. Google L3 writes clean code and fixes bugs, with close mentorship. Amazon SDE I writes code for defined tasks, and is on call within the first year. Microsoft 59 works on tasks that somebody else scoped, and 60 begins to finish work without close supervision (Design Gurus: [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Amazon](https://www.designgurus.io/blog/amazon-sde-levels), [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels)).
- One Amazon post for graduates of 2027 asks for HTML, CSS, or JavaScript, one object-oriented language, and basic computer science. The person turns feature specifications into code that others can maintain, works with partners on the user experience, and helps to operate the software of the team ([Amazon](https://www.amazon.jobs/en/jobs/10610793/front-end-engineer-2027-us)).
- No first level post for this work was found at Google or Microsoft in December 2026.
- Time before the next level: about 1.5 to 2 years at Google and at Amazon, and about two years at Microsoft from 59 to 61. A much longer stay can count against a person at Google and Amazon (Design Gurus).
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

- Levels of [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Amazon](https://www.designgurus.io/blog/amazon-sde-levels), and [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels), Design Gurus (guide, 2026-12)
- [Amazon, front-end engineer 2027](https://www.amazon.jobs/en/jobs/10610793/front-end-engineer-2027-us) (official posts of one company each, 2026-12)
- [UK government, frontend developer](https://ddat-capability-framework.service.gov.uk/role/frontend-developer/) (level guide, page of August 2026, 2026-12)
- [Amazon frontend, students](https://atoz.amazon/en-us/jobs/hiring-process/interview-prep/university/front-end-engineer) (official, 2026-12)
- [Meta](https://frontendatlas.com/companies/meta/preview) and [Google](https://frontendatlas.com/companies/google/preview), FrontendAtlas (guide, part needs an account, 2026-12)
- [SignalFire State of Talent](https://www.signalfire.com/blog/signalfire-state-of-talent-report-2026) (data, 2026-12)

## New graduate to mid

Mid is Google L4 (Software Engineer III), Amazon L5 (Front-End Engineer II), and Microsoft 61 to 62 (Software Engineer II).

### Expected of a mid engineer

- The scope is a feature. At all three companies, this level owns one from design to launch without close supervision, and helps newer engineers. At Microsoft, 62 covers several related features (Design Gurus: [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Amazon](https://www.designgurus.io/blog/amazon-sde-levels), [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels)).
- One Google L4 post for full-stack work asks for two years of software and two of full stack. The person builds features from end to end, with the interface and the backend ([Google](https://www.google.com/about/careers/applications/jobs/results/113520634184508102-software-engineer-iii-full-stack)).
- One Amazon Front-End Engineer II post asks for two years of frontend work. The person takes React projects from concept to operation, with accessible solutions for many browsers and devices ([Amazon](https://www.amazon.jobs/en/jobs/10590151/front-end-engineer-ii-amazon-leo)).
- One Microsoft post at stage IC3 leads the delivery of the frontend in TypeScript and React: responsive, accessible, and fast. The person also contributes to APIs, and repairs problems of speed and reliability ([Microsoft](https://apply.careers.microsoft.com/careers/job/1970393557114471)).
- Time before the next level: commonly two to three years at Google, two or more at Amazon, and two to four at Microsoft from 61 to 63. Google L4 and Amazon L5 have no limit, so many people stay longer (Design Gurus).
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

- Levels of [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Amazon](https://www.designgurus.io/blog/amazon-sde-levels), and [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels), Design Gurus (guide, 2026-12)
- [Google, Software Engineer III](https://www.google.com/about/careers/applications/jobs/results/113520634184508102-software-engineer-iii-full-stack), [Amazon, Front-End Engineer II](https://www.amazon.jobs/en/jobs/10590151/front-end-engineer-ii-amazon-leo), [Microsoft, Software Engineer 2, frontend](https://apply.careers.microsoft.com/careers/job/1970393557114471) (official posts of one company each, 2026-12)
- [Meta frontend](https://prepfully.com/interview-guides/meta-frontend-engineer.md), [Meta page architecture](https://prepfully.com/interview-guides/meta-frontend-engineer-uie-architecture-design-interview.md), and [Uber frontend](https://prepfully.com/interview-guides/uber-front-end-engineer.md), Prepfully (guide, 2026-12)
- [Amazon frontend](https://atoz.amazon/en-us/jobs/hiring-process/interview-prep/front-end-engineer) (official, 2026-12)
- [Google](https://frontendatlas.com/companies/google/preview) and [Meta](https://frontendatlas.com/companies/meta/preview), FrontendAtlas (guide, part needs an account, 2026-12)
- [Dropbox promotion principles](https://dropbox.github.io/dbx-career-framework/promotion_principles.html) (level guide, 2026-12). No such page of the three companies was found

## Mid to senior

Senior is Google L5 (Senior Software Engineer), Amazon L6 (Sr. Front-End Engineer), and Microsoft 63 to 64 (Senior Software Engineer).

### Expected of a senior engineer

- The scope is a system or a large project. Google L5 leads major projects, and is often the technical lead of a team. Amazon SDE III leads large projects, and needs influence outside the own team and documents that changed how others work. Microsoft 63 owns a system from end to end, and 64 often owns work of more than one team (Design Gurus: [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Amazon](https://www.designgurus.io/blog/amazon-sde-levels), [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels)).
- One Google L5 post for full-stack work asks for five years of JavaScript or TypeScript, and joins or leads design reviews that choose the technology ([Google](https://www.google.com/about/careers/applications/jobs/results/142731402549306054-senior-software-engineer-full-stack)).
- One Amazon Sr. Front End Engineer post asks for four years of frontend software and five of frontend prototypes. The person leads the architecture of systems across several features, keeps them accessible, fast, and secure, and proposes improvements of the user experience ([Amazon](https://www.amazon.jobs/en/jobs/10628283/sr-front-end-engineer-amazon-leo-e-commerce)).
- One Microsoft post at stage IC4 leads the design and delivery of large services, gives technical direction, repairs problems in the whole stack with the frontend, and mentors ([Microsoft](https://apply.careers.microsoft.com/careers/job/1970393557130673)).
- A senior frontend developer helps to set direction, understands the whole system, plans and leads related work, and teaches others. The person collects data on page speed, resolves problems from it, and advises on tools ([UK government, senior frontend developer](https://ddat-capability-framework.service.gov.uk/role/frontend-developer/)).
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

- Levels of [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Amazon](https://www.designgurus.io/blog/amazon-sde-levels), and [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels), Design Gurus (guide, 2026-12)
- [Google, senior full-stack engineer](https://www.google.com/about/careers/applications/jobs/results/142731402549306054-senior-software-engineer-full-stack), [Amazon, Sr. Front End Engineer](https://www.amazon.jobs/en/jobs/10628283/sr-front-end-engineer-amazon-leo-e-commerce), [Microsoft, senior software engineer](https://apply.careers.microsoft.com/careers/job/1970393557130673) (official posts of one company each, 2026-12)
- [UK government, frontend developer](https://ddat-capability-framework.service.gov.uk/role/frontend-developer/) (level guide, 2026-12)
- [Meta frontend](https://prepfully.com/interview-guides/meta-frontend-engineer.md) and [Uber frontend](https://prepfully.com/interview-guides/uber-front-end-engineer.md), Prepfully (guide, 2026-12)
- [Google](https://frontendatlas.com/companies/google/preview) and [Airbnb](https://frontendatlas.com/companies/airbnb/preview), FrontendAtlas (guide, part needs an account, 2026-12)
- [Google L5 loop](https://www.teamblind.com/post/google-front-end-engineer-onsite-interview-twvsfdn8) (one report of 2022, 2026-12)
- [Airbnb, techinterview.org](https://www.techinterview.org/post/3233476842/airbnb-interview-guide/) (guide, 2026-12)
- [Dropbox promotion principles](https://dropbox.github.io/dbx-career-framework/promotion_principles.html) (level guide, 2026-12). No such page of the three companies was found

## Senior to staff

Staff is Google L6 (Staff Software Engineer) and Microsoft 65 to 66 (Principal Software Engineer). Amazon has no staff title, and goes from L6 (senior) to L7 (Principal). Google L6 leads a large project or a whole product area, and reviews designs across teams. Microsoft 65 works across an organization, and settles technical disputes between teams (Design Gurus: [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels), guide, 2026-12). One Google post for L6 in frontend infrastructure asks for eight years. The person leads projects with high impact, and aligns teams on goals and dates ([Google](https://www.google.com/about/careers/applications/jobs/results/136102448019186374-staff-software-engineer-front-end-infrastructure-geo)). One Microsoft post at stage IC5 for the Edge browser defines the technical strategy together with partner teams ([Microsoft](https://apply.careers.microsoft.com/careers/job/1970393557139860)). Both are official posts, 2026-12.

A good design exercise for this path: six teams share one web app and one release, and they block each other. Let each team release alone, or defend one build. Compare with [micro-frontends](../../react/case_studies/design_a_micro_frontend_platform.md).

Read [Senior to staff](../staff_and_principal/staff_and_principal.md#senior-to-staff) for the full list of expectations, steps, and evidence.

## Staff to principal

Principal is Google L7 to L8 (Senior Staff and Principal Engineer), Amazon L7 to L8 (Principal and Senior Principal), and Microsoft 67 to 69 (upper Principal Software Engineer, then Partner). Google L7 drives the technology strategy of a major part of the company, and L8 the direction of whole divisions. Amazon L7 sets the direction of an organization or a product area. Microsoft 67 affects a whole division, and Partner sets direction for major parts of the company (Design Gurus: [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Amazon](https://www.designgurus.io/blog/amazon-sde-levels), [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels), guide, 2026-12). No post for a principal with only frontend work was found at the three companies.

Read [Staff to principal](../staff_and_principal/staff_and_principal.md#staff-to-principal) for the full list.

