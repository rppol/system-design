# Frontend: new graduate

You finished the base, or you come from another track. At the end, you can pass a new graduate frontend loop in practice. Plan 300 to 600 hours: about 130 in the tasks below, and the rest in practice and mocks. This is an estimate.

**Every week until "Coding, new graduate" passes** (6 hours): solve four new problems in JavaScript and repeat two that you missed. Follow the [study plan](../../cs_fundamentals/dsa_patterns/study_plans.md).

## Frontend rounds at this level

- Amazon: one interview, then three or four of 45 to 60 minutes. You write JavaScript, HTML, CSS, and data structures in an editor that does not run code. Its page names no design round.
- Meta: one or two interviews in plain JavaScript for interns, in reports of 2021 and 2022.
- Google: mostly algorithms, usually with one JavaScript or frontend round, in reports of all levels from 2019 to 2026.
- Uber: an online test first, and coding in a language that you choose.

## App in public

`fe-app` build, AI on

Pass when all three are true:

- Two other people used it on their own phones in three different weeks.
- You did the main action with the keyboard only, and again with a screen reader.
- An engineer asked about it for 20 minutes. You explained each file, and what happens when a request fails, without AI.

Tasks:

1. **Choose it** (3 hours): one page with the users, the main action, and the data. Two people must want it. Ask an engineer now for the 20 minutes.
2. **Learn the browser** (20 hours): the finished house search page at the end of the course. Read [MDN: Dynamic scripting with JavaScript](https://developer.mozilla.org/en-US/docs/Learn_web_development/Core/Scripting). If HTML and CSS are new to you, do those modules first, in about 20 more hours.
3. **Build one screen** (12 hours): plain JavaScript that loads data and shows loading, empty, error, and ready. [Open-Meteo](https://open-meteo.com/en/terms) has free weather data for projects without income. Read [Fetch: The check everyone forgets](../../frontend_platform/http_in_the_browser_and_fetch/http_in_the_browser_and_fetch.md).
4. **Put it online** (8 hours): a public address, and a push that runs one browser test and deploys. [GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages) is free for a public repository. Read [Playwright](https://playwright.dev/docs/intro) and [CI/CD: A pipeline as code](../../devops/ci_cd_fundamentals/ci_cd_fundamentals.md).
5. **Finish the main action** (20 hours): your users can do the main thing from start to end. Use React from here if your job posts name it. Read [Thinking in React](https://react.dev/learn/thinking-in-react).
6. **Remove the mouse** (10 hours): a list of faults, each with a fix. VoiceOver (macOS) and NVDA (Windows) are free. Read [Accessibility: Keyboard order and Screen readers in practice](../../frontend_platform/accessibility_and_wcag/accessibility_and_wcag.md).
7. **Make it faster** (8 hours): two phone reports from [PageSpeed Insights](https://pagespeed.web.dev/), before and after one change. Read [Web Performance: LCP's four sub-parts](../../frontend_platform/web_performance_and_core_web_vitals/web_performance_and_core_web_vitals.md).
8. **Watch two people use it** (6 hours): notes, and two changes from them.

## JavaScript that you cannot run

`fe-functions` timed, 40 minutes, AI off

Pass when both are true on two days:

- You wrote one data function and one DOM function in a plain text editor. Both passed their tests after at most one fix.
- Before you ran them, you traced a normal case and an edge case aloud.

Tasks:

1. **Set up the drill** (2 hours): a test that compares your own `groupBy` with the one from Lodash. Read the [Lodash documentation](https://lodash.com/docs/).
2. **Learn closures and events** (8 hours): your own `debounce`, and one click listener for 1,000 rows. Read [JavaScript: Closures](../../frontend_platform/javascript_language_semantics/javascript_language_semantics.md) and [DOM: The event model in practice](../../frontend_platform/the_dom_and_web_apis/the_dom_and_web_apis.md).
3. **Walk the tree** (8 hours): your own `closest`, `contains`, and `textContent`, compared with those of the browser.
4. **Do six timed rounds** (6 hours): six recordings. Let a random number choose the Lodash function and the DOM method.

## Component from an empty file

`fe-component` timed, 45 minutes, AI off

Pass when both are true on two days:

- You built one component in plain JavaScript, and each key does what the pattern page says.
- You made one change that you did not see before the start, and nothing broke.

Tasks:

1. **Build tabs without a clock** (4 hours): three tabs that work with the arrow keys. Read [Tabs: Keyboard Interaction](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/) and [Accessibility: What a native control gives you](../../frontend_platform/accessibility_and_wcag/accessibility_and_wcag.md).
2. **Learn layout** (6 hours): one page with one column on a phone and three on a laptop. Read [CSS: Deciding between flex and grid](../../frontend_platform/css_layout_and_the_cascade/css_layout_and_the_cascade.md).
3. **Do six timed rounds** (8 hours): six components from the [pattern list](https://www.w3.org/WAI/ARIA/apg/patterns/). A friend writes changes on cards, and you draw one after 30 minutes.

## The same in every track

- [Coding, new graduate](../base/rounds.md): `coding-entry`
- [Stories, new graduate](../base/rounds.md): `stories-entry`
- [Mock, new graduate](../base/rounds.md): `mock-entry`. Make one of its coding rounds a component.

## When to apply

Apply when "Put it online" is done, and you passed one coding day and one component day. For internships and dates, read "When to apply" in [Backend: new graduate](../backend/entry.md). Then read [Get the interview](../base/get_the_interview.md).

The market is thin. In one data set of 2026, the share of frontend roles in engineering is down about 25%, the largest fall. Apply for full-stack and general software posts too.

## Why people stop here

- They know only a framework. Amazon tests the skills below it.
- The component needs a mouse. Amazon checks for this.
- They skip algorithms, which most Google rounds test.

## Sources

- [Amazon frontend, students](https://atoz.amazon/en-us/jobs/hiring-process/interview-prep/university/front-end-engineer) and [all levels](https://atoz.amazon/en-us/jobs/hiring-process/interview-prep/front-end-engineer) (official, 2026-12)
- [Meta](https://frontendatlas.com/companies/meta/preview) and [Google](https://frontendatlas.com/companies/google/preview), FrontendAtlas (guide, part needs an account, 2026-12)
- [Uber frontend, Prepfully](https://prepfully.com/interview-guides/uber-front-end-engineer.md) (guide, 2026-12)
- [SignalFire State of Talent](https://www.signalfire.com/blog/signalfire-state-of-talent-report-2026) (data, 2026-12)

Next: [Frontend: new graduate to mid](mid.md)
