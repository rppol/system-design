# Mobile

A mobile engineer builds apps for Android or iOS that keep working on a bad network and an old phone. This page shows the whole path, from a first project to principal: what each level expects, what to do to reach it, and what shows that a person works at it. The path is close to [Frontend](../frontend/frontend.md). This repository has no mobile course, so the steps use free outside pages.

- The general expectations come from the software engineer guide of Dropbox (IC1, IC2, IC3, IC5, IC6). The mobile expectations come from job posts, each one the text of a single company in December 2026. The match with the level names here is the author's.
- Level names differ by company. The [level grid](../../soft_skills/engineering_career_ladders/engineering_career_ladders.md) maps them.
- The steps and the evidence are the author's advice, unless a source stands next to them. All study times on this page are the author's estimates.

## Levels

| Level | What is expected | Main evidence |
|---|---|---|
| First project | Small programs without help, and a site with a database | A site that one other person uses |
| New graduate | Defined features in an app, in tested code that follows the patterns of the team | An app that two other people used on their own phones |
| Mid | Features from the idea to launch | One launched feature with its design and a number from real users |
| Senior | Influence on what gets built, strong design, and strong product sense | A crash rate or start time that stayed better for 60 days, or a part that two teams use |
| Staff | The technical direction of the app across product areas | Two other teams that changed their work because of a written direction |
| Principal | The mobile strategy of a company | Leaders who plan from a document that this person wrote |

## One platform first

| | Android | iOS |
|---|---|---|
| Computer | 16 GB of memory, or 8 GB and an own phone | A Mac with Xcode |
| Free course | [Android Basics with Compose](https://developer.android.com/courses/android-basics-compose/course), about 93 hours for Units 1 to 6 | [Develop in Swift](https://developer.apple.com/tutorials/develop-in-swift) |
| Phones of other people, free | A limited distribution account: up to 50 devices | Up to 3 devices, with a new install from the Mac after 7 days |
| Store, not needed here | 25 USD once | 99 USD a year |

## No code to first project

This level is the same for every path. A person writes small programs from an empty file, without notes or AI, builds a site with a database, and has one other person who uses it. It takes about 540 to 990 hours with the coding practice.

Read [First program and first project](../first_program_and_project/first_program_and_project.md) for the steps.

## First project to new graduate

### Expected of a new graduate

- Defined tasks are finished on time, with guidance. Code is clear and tested ([Dropbox IC1](https://dropbox.github.io/dbx-career-framework/ic1_software_engineer.html)).
- One Axon post for a junior asks for Android apps in Kotlin and Compose that behave well when the network changes, the system stops them, or something fails. The person builds well-defined features alone, writes unit tests, and finds bugs ([Axon](https://job-boards.greenhouse.io/axon/jobs/7816769003)). It also requires professional experience with Android apps, so an internship or a paid project helps.
- Interviews: no source for new graduates was found. Guides of 2024 without a level, and one report of 2025 from a senior candidate, describe algorithm problems at Meta and Amazon.

### Steps to new graduate

The app and the drills take about 105 hours. With practice and mocks, plan 300 to 600, and 60 more for the full Android course.

1. **Choose an app** (3 hours): the users, the main action, and the data. Two known people must want it.
2. **Learn screens** (20 hours): two small apps from the course. Android: Units 1 to 3. iOS: "SwiftUI".
3. **Learn data** (20 hours): an app that stores a list. Android: Units 4 to 6. iOS: "Data modeling" and "App development".
4. **Build the main action** (20 hours), also usable with TalkBack or VoiceOver.
5. **Keep edits without a network** (15 hours): a test saves an edit, restarts the app, and sends the edit once. Read [Android: Design an offline-first app](https://developer.android.com/topic/architecture/data-layer/offline-first).
6. **Put it on two phones** (6 hours), and make two changes from the users.
7. **Practice code each week** in Kotlin or Swift (6 hours a week). Read the [study plan](../../cs_fundamentals/dsa_patterns/study_plans.md).
8. **Build a screen from an empty project under time** (14 hours): a list from a public API with loading, empty, and error, that keeps its place after a rotation. First without a clock, then five rounds of 60 minutes.
9. **Practice the rounds and apply**, also for frontend and general software posts. Read [Interview rounds](../interview_rounds/interview_rounds.md) and [Getting the interview](../getting_the_interview/getting_the_interview.md).

### Evidence of a new graduate

- Two other people used the app on their own phones in three different weeks.
- An edit made in airplane mode was still there after a restart, and reached the server once.
- In a 20-minute talk without AI, the author explained each file and what happens when the system stops the app.
- A list screen from an empty project works in 60 minutes, and the person says which work runs on the main thread.

### Reasons people stay at first project

- The app runs only in the simulator, and no other person uses it (author's advice).
- The project follows a course line by line, and the person cannot explain the choices (author's advice).

### Sources for new graduate

- [Dropbox IC1](https://dropbox.github.io/dbx-career-framework/ic1_software_engineer.html) (level guide, 2026-12)
- [Axon, junior Android developer](https://job-boards.greenhouse.io/axon/jobs/7816769003) (official post of one company, 2026-12)
- [Meta Android](https://prepfully.com/interview-guides/meta-android-engineer.md), [Meta iOS](https://prepfully.com/interview-guides/meta-ios-engineer.md), and [Amazon Android](https://prepfully.com/interview-guides/amazon-android-engineer.md), Prepfully (guide of 2024, 2026-12)
- [Five Android loops](https://www.teamblind.com/post/failed-5-android-swe-interviews-ama-ahirn41c) (one report of 2025, 2026-12)
- [Limited distribution](https://developer.android.com/developer-verification/guides/limited-distribution), [Play fee](https://support.google.com/googleplay/android-developer/answer/6112435), [Android Studio](https://developer.android.com/studio/install), [Apple free account](https://developer.apple.com/help/account/basics/about-your-developer-account), and [Apple fee](https://developer.apple.com/programs/enroll/) (official, 2026-12)

## New graduate to mid

### Expected of a mid engineer

- Defined projects go from design to rollout with high-level guidance ([Dropbox IC2](https://dropbox.github.io/dbx-career-framework/ic2_software_engineer.html)).
- One Robinhood post for an Android Engineer II asks for three or more years, and for features owned from the idea through design to launch, with designers, product managers, and backend engineers ([Robinhood](https://boards.greenhouse.io/robinhood/jobs/8477801?t=gh_src=&gh_jid=8477801)).
- Interviews often add an app design round, mostly from mid level, at Meta, Uber, DoorDash, and Lyft ([Calibrd](https://www.calibrd.com/interview-prep/mobile-system-design-interview)). Monzo has a call, a take-home or a pair coding session, and a final interview with system design and behavior ([Monzo](https://job-boards.greenhouse.io/monzo/jobs/7343996)). In reports, some rounds add a feature to a given project, or start an empty one. Ask if the design round is about the app or the servers.

### Steps to mid

The work takes months, and practice cannot replace it. Interview practice takes 100 to 250 hours.

1. **Own one feature from design to launch**. The steps are in [Frontend](../frontend/frontend.md#new-graduate-to-mid): ask for it, write the design with every screen state, agree on the API contract, launch in steps, and write the result with a number from real users.
2. **Test it on an old phone and a bad network**, and with TalkBack or VoiceOver, before the launch.
3. **Practice features in unknown apps** (12 hours): three open source apps with tests, such as [Android architecture samples](https://github.com/android/architecture-samples) or [Essential Feed for iOS](https://github.com/essentialdevelopercom/essential-feed-case-study). A friend writes two features for each, and a round takes 60 minutes.
4. **Practice app design** (25 hours): one example drawn from memory, then six designs of 45 minutes aloud. Read [Mobile System Design](https://github.com/weeeBox/mobile-system-design).
5. **For another company, practice the rounds**. Read [Interview rounds](../interview_rounds/interview_rounds.md).

### Evidence of a mid engineer

- A feature that this person designed is in the store version, with a number from real users from before and after.
- The manager agrees in writing that this person owned it from design to launch.
- In an unknown app, a feature works after 60 minutes, the old tests pass, and a new one does too.
- In an app design of 45 minutes, an engineer confirms four points: users, platform, and offline use came first, the design began with screens, state, storage, and sync, a bad network and two edits that conflict were raised by the candidate, and two options were compared.

### Reasons people stay at new graduate

- They build screens from finished designs, and another person decides on data and sync (author's advice).
- Promotions follow evidence of work at the next level ([Dropbox promotion principles](https://dropbox.github.io/dbx-career-framework/promotion_principles.html)).

### Sources for mid

- [Dropbox IC2](https://dropbox.github.io/dbx-career-framework/ic2_software_engineer.html) and [promotion principles](https://dropbox.github.io/dbx-career-framework/promotion_principles.html) (level guide, 2026-12)
- [Robinhood, Android Engineer II](https://boards.greenhouse.io/robinhood/jobs/8477801?t=gh_src=&gh_jid=8477801) and [Monzo, Android engineer](https://job-boards.greenhouse.io/monzo/jobs/7343996) (official posts of one company each, 2026-12)
- [Mobile design rounds, Calibrd](https://www.calibrd.com/interview-prep/mobile-system-design-interview) (guide from a seller, 2026-12)
- [Uber Android, Prepfully](https://prepfully.com/interview-guides/uber-android-engineer.md) (guide of 2024, 2026-12)

## Mid to senior

### Expected of a senior engineer

- Open problems get a solution, and projects for the goals of the team get delivered in milestones ([Dropbox IC3](https://dropbox.github.io/dbx-career-framework/ic3_software_engineer.html)).
- One Waymo post for a senior asks for five or more years of Android, strong API and system design, and strong product sense. The person influences the strategy of the product and its code ([Waymo](https://careers.withwaymo.com/jobs?gh_jid=8373925)).

### Steps to senior

The work takes quarters, and practice cannot replace it. Interview practice takes 120 to 250 hours. One of the first two projects is enough to start.

1. **Make the app healthier and keep it so**: measure the crash rate and the start time for each release, fix the largest cause, and write a rule that stops a bad release. Read [Android vitals](https://developer.android.com/google/play/vitals) or [Improving your app's performance](https://developer.apple.com/documentation/xcode/improving-your-app-s-performance).
2. **Build one part that two teams use**, such as a library for images or sync. The steps are in [Frontend](../frontend/frontend.md#mid-to-senior).
3. **Practice design of a library** (12 hours): three of six designs are a library for other apps, with its public calls.
4. **For a promotion, write the case**. Read [the promotion packet](../../soft_skills/case_studies/writing_the_promotion_packet.md). For another company, read [Interview rounds](../interview_rounds/interview_rounds.md).

### Evidence of a senior engineer

- The crash rate or the start time got 10% better in data from users, and stayed better for 60 days.
- A written rule stops a bad release before all users get it.
- Two other teams use a component or library of this person in production.
- The manager or a senior engineer agrees in writing that this person led it.

### Reasons people stay at mid

- The number comes from the person's own phone (author's advice).
- They know one platform release and wait for others to plan for the next one (author's advice).
- More work of the same size does not show the next level ([Dropbox promotion principles](https://dropbox.github.io/dbx-career-framework/promotion_principles.html)).

### Sources for senior

- [Dropbox IC3](https://dropbox.github.io/dbx-career-framework/ic3_software_engineer.html) and [promotion principles](https://dropbox.github.io/dbx-career-framework/promotion_principles.html) (level guide, 2026-12)
- [Waymo, senior Android engineer](https://careers.withwaymo.com/jobs?gh_jid=8373925) (official post of one company, 2026-12)

## Senior to staff

A staff engineer sets the technical direction of several teams for years ([Dropbox IC5](https://dropbox.github.io/dbx-career-framework/ic5_staff_software_engineer.html), level guide, 2026-12). One Robinhood post for a staff Android engineer asks for eight or more years, the technical direction of Android across product areas, unclear projects led from strategy to long-term care, and standards for the team ([Robinhood](https://boards.greenhouse.io/robinhood/jobs/8114730?t=gh_src=&gh_jid=8114730), official post of one company, 2026-12).

Read [Senior to staff](../staff_and_principal/staff_and_principal.md#senior-to-staff) for the full list of expectations, steps, and evidence.

## Staff to principal

A principal engineer owns goals of the whole organization or company ([Dropbox IC6](https://dropbox.github.io/dbx-career-framework/ic6_principal_software_engineer.html), level guide, 2026-12). One Coinbase post for a senior staff mobile engineer, a level above staff, asks for 12 or more years, the native app strategy of the company, a common framework in Swift and Kotlin, and best practices and support for all its mobile engineers ([Coinbase](https://www.coinbase.com/careers/positions/8241716?gh_jid=8241716), official post of one company, 2026-12).

Read [Staff to principal](../staff_and_principal/staff_and_principal.md#staff-to-principal) for the full list.
