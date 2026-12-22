# Frontend: new graduate to mid

You finish small changes at a job. At the end, you took one feature from design to launch, and you can pass a mid frontend loop in practice. Plan 100 to 250 hours for interview practice. This is an estimate. The work proof takes months, and practice cannot replace it.

From another track, first pass "App in public" in [Frontend: new graduate](entry.md).

## Frontend rounds at this level

- Meta (E4): two coding rounds in plain JavaScript, one round on page architecture, and one on behavior. The editor does not run your code.
- Amazon: four interviews of 55 minutes, with at least one design question on frontend systems. You write complete code without an IDE. The page gives no level.
- Google (L4): mostly algorithms, usually with one JavaScript or frontend round. One report of 2026 had none.
- Uber (L4): one round of algorithms, one of code in JavaScript or React, and one design round of 60 minutes.

Ask the recruiter four things: plain JavaScript or a framework, does the code run, is there a design round, and is AI allowed. Meta's pages disagree on AI.

## Feature from design to launch

`fe-feature` work

Pass when all three are true:

- You wrote the design, and the feature runs in production.
- You have a number from real users: errors, waiting time, or how many finish the action. It is from before and after, or from two versions.
- A colleague did the main action with a screen reader and on a slow network, and found no open fault.

Tasks:

1. **Ask for the feature** (1 hour): one feature with a user problem, from your manager. Read [Scope and Impact: Ownership vs. assignment](../../soft_skills/scope_impact_and_ownership/scope_impact_and_ownership.md).
2. **Write the design** (8 hours): one page with every screen state, the API contract, the number to measure, and what you leave out. Read [Cross-Functional Collaboration: Design](../../soft_skills/cross_functional_collaboration/cross_functional_collaboration.md) and [Client State: The decision procedure](../../react/client_state_management/client_state_management.md).
3. **Agree on the contract** (at work): fields, errors, and page size, in writing with the backend engineer, before you build.
4. **Launch it in steps** (at work): a flag, and a tested way to turn it off. Read [Delivery: Feature flags on the client](../../frontend_platform/frontend_delivery_and_observability/frontend_delivery_and_observability.md).
5. **Write the result** (2 hours): half a page with the numbers and your part. Send it to your manager. Read [Scope and Impact: "I built X" vs "X moved Y by Z"](../../soft_skills/scope_impact_and_ownership/scope_impact_and_ownership.md).

## Component with three changes

`fe-live` timed, 55 minutes, AI off

Pass when all three are true on two days, once in React and once in plain JavaScript:

- The first version worked in 25 minutes.
- You finished two of three changes that you drew after the start.
- Each action works from the keyboard, and an old answer never replaces a new one.

Tasks:

1. **Build a search field slowly** (10 hours): suggestions from a fake API that answers late and sometimes fails, in React. Read [Effects: Data fetching in an effect, and the race](../../react/effects_and_synchronization/effects_and_synchronization.md) and [Accessible Components: The combobox](../../react/accessible_component_patterns/accessible_component_patterns.md).
2. **Build it again without React** (6 hours): the same behavior in plain JavaScript. Read [DOM: The event model in practice](../../frontend_platform/the_dom_and_web_apis/the_dom_and_web_apis.md).
3. **Write twelve change cards** (2 hours): for example a failed request, a narrow screen, or 10,000 rows. Ask a colleague for six of them.
4. **Do six timed rounds** (9 hours): six recordings. In three of them, do not run the code before the end.

## Page architecture in 45 minutes

`fe-page` timed, 45 minutes, AI off, scored by another person

Pass when an engineer confirms all four:

- You asked for the users, their devices, and what is out of scope, before any box.
- You drew the parts of the page, and said where each piece of state lives.
- You wrote the API contract with its fields, its pages, and its errors.
- You said what loads first, what the user sees when a request fails, and how a person uses it without a mouse.

Tasks:

1. **Draw a page that exists** (4 hours): the parts, the state, and the requests of one public page. Check them in the network panel.
2. **Write three contracts** (4 hours): a list, a search, and a form. Read [REST APIs: Pagination Strategies](../../backend/rest_api_design/rest_api_design.md).
3. **Do five designs aloud** (10 hours): five recordings of 45 minutes. Open the page only after the clock stops. Start with [a search field](../../react/case_studies/design_a_search_and_typeahead_experience.md) and [a news feed](../../react/case_studies/design_a_news_feed_with_infinite_scroll.md).
4. **Get a score** (3 hours): a yes or a no for each pass line, from your partner for "Mock, mid".

## The same in every track

- [Coding, mid](../base/rounds.md): `coding-mid`
- [Stories, mid](../base/rounds.md): `stories-mid`
- [Mock, mid](../base/rounds.md): `mock-mid`. Use the frontend rounds above.

## Two ways up

- Promotion: do "Ask for the feature" first.
- Change of company: start with "Coding, mid" for Google and "Build a search field slowly" for the others. Your stories need real work.

The market is thin. In one data set of 2026, the share of frontend roles in engineering is down about 25%. Apply for full-stack posts too, and add "Design in 45 minutes" from [Backend: mid to senior](../backend/senior.md).

## Why people stop here

- They practice only in React, and the round is in plain JavaScript.
- They start the design with databases and servers. A guide to the Meta loop names this fault.

## Sources

- [Meta frontend](https://prepfully.com/interview-guides/meta-frontend-engineer.md), [Meta page architecture](https://prepfully.com/interview-guides/meta-frontend-engineer-uie-architecture-design-interview.md), and [Uber frontend](https://prepfully.com/interview-guides/uber-front-end-engineer.md), Prepfully (guide, 2026-12)
- [Amazon frontend](https://atoz.amazon/en-us/jobs/hiring-process/interview-prep/front-end-engineer) (official, 2026-12)
- [Google](https://frontendatlas.com/companies/google/preview) and [Meta](https://frontendatlas.com/companies/meta/preview), FrontendAtlas (guide, part needs an account, 2026-12)
- [SignalFire State of Talent](https://www.signalfire.com/blog/signalfire-state-of-talent-report-2026) (data, 2026-12)

Next: [Frontend: mid to senior](senior.md)
