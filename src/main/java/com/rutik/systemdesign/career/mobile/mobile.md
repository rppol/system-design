# Mobile

A mobile engineer builds apps for Android or iOS that keep working on a bad network and an old phone. This page shows the whole path, from a first project to principal: what each level expects, what to do to reach it, and what shows that a person works at it. The path is close to [Frontend](../frontend/frontend.md). This repository has no mobile course, so the steps use free outside pages.

- Levels come from Google, Amazon, and Microsoft. The companies publish no official conversion, so the match comes from guides and from the titles in their job posts. The [level grid](../../soft_skills/engineering_career_ladders/engineering_career_ladders.md) has the sources and two more companies.
- Google and Amazon posts print a title and no level number, and most Microsoft posts print a career stage such as IC3. The match of a stage to a number is the author's. For a role with its own title, the numbers here follow the same step of the software engineer titles.
- Each expectation names its source. A job post is the text of one team in one company. Posts and guides of others stand beside the three companies where they say more, or where the three publish nothing.
- The steps and the evidence are the author's advice, unless a source stands next to them. All study times on this page are the author's estimates.

## Levels

| Level | What is expected | Main evidence |
|---|---|---|
| **First project** | Small programs without help, and a site with a database | A site that one other person uses |
| **New graduate**<br>Google L3<br>Amazon L4<br>Microsoft 59, 60 | Defined features in an app, in tested code that follows the patterns of the team | An app that two other people used on their own phones |
| **Mid**<br>Google L4<br>Amazon L5<br>Microsoft 61, 62 | Features from the idea to launch | One launched feature with its design and a number from real users |
| **Senior**<br>Google L5<br>Amazon L6<br>Microsoft 63, 64 | Influence on what gets built, strong design, and strong product sense | A crash rate or start time that stayed better for 60 days, or a part that two teams use |
| **Staff**<br>Google L6<br>Amazon: no title<br>Microsoft 65, 66 | The technical direction of the app across product areas | Two other teams that changed their work because of a written direction |
| **Principal**<br>Google L7, L8<br>Amazon L7, L8<br>Microsoft 67 to 69 | The mobile strategy of a company | Leaders who plan from a document that this person wrote |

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

A new graduate is Google L3 (Mobile Software Engineer, early careers), Amazon L4 (SDE I or Front-End Engineer I), and Microsoft 59 to 60 (Software Engineer). The three companies post most mobile work under software engineer titles, so those levels are shown.

### Expected of a new graduate

- The scope is a defined task. Google L3 writes clean code and fixes bugs, with close mentorship. Amazon SDE I writes code for defined tasks, and is on call within the first year. Microsoft 59 works on tasks that somebody else scoped, and 60 begins to finish work without close supervision (Design Gurus: [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Amazon](https://www.designgurus.io/blog/amazon-sde-levels), [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels)).
- One Google post for early careers in mobile asks for one year of software, one of data structures or algorithms, and experience with mobile apps. The person plans the own work with support from the team, and makes design decisions inside the own scope ([Google](https://www.google.com/about/careers/applications/jobs/results/123365080841495238-mobile-software-engineer-multiplatform-early-careers)).
- No first level post for this work was found at Amazon or Microsoft in December 2026.
- Time before the next level: about 1.5 to 2 years at Google and at Amazon, and about two years at Microsoft from 59 to 61. A much longer stay can count against a person at Google and Amazon (Design Gurus).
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

- Levels of [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Amazon](https://www.designgurus.io/blog/amazon-sde-levels), and [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels), Design Gurus (guide, 2026-12)
- [Google, mobile engineer, early careers](https://www.google.com/about/careers/applications/jobs/results/123365080841495238-mobile-software-engineer-multiplatform-early-careers) (official posts of one company each, 2026-12)
- [Axon, junior Android developer](https://job-boards.greenhouse.io/axon/jobs/7816769003) (official post of one company, 2026-12)
- [Meta Android](https://prepfully.com/interview-guides/meta-android-engineer.md), [Meta iOS](https://prepfully.com/interview-guides/meta-ios-engineer.md), and [Amazon Android](https://prepfully.com/interview-guides/amazon-android-engineer.md), Prepfully (guide of 2024, 2026-12)
- [Five Android loops](https://www.teamblind.com/post/failed-5-android-swe-interviews-ama-ahirn41c) (one report of 2025, 2026-12)
- [Limited distribution](https://developer.android.com/developer-verification/guides/limited-distribution), [Play fee](https://support.google.com/googleplay/android-developer/answer/6112435), [Android Studio](https://developer.android.com/studio/install), [Apple free account](https://developer.apple.com/help/account/basics/about-your-developer-account), and [Apple fee](https://developer.apple.com/programs/enroll/) (official, 2026-12)

## New graduate to mid

Mid is Google L4 (Software Engineer III), Amazon L5 (SDE II), and Microsoft 61 to 62 (Software Engineer II).

### Expected of a mid engineer

- The scope is a feature. At all three companies, this level owns one from design to launch without close supervision, and helps newer engineers. At Microsoft, 62 covers several related features (Design Gurus: [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Amazon](https://www.designgurus.io/blog/amazon-sde-levels), [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels)).
- One Amazon SDE II post for the Flex app asks for three years of software and two of design. The person owns mobile software in its whole life, from architecture to operation ([Amazon](https://www.amazon.jobs/en/jobs/10627014/software-development-engineer-ii-amazon-flex-last-mile-utx)).
- One Microsoft post at stage IC3 for media on devices works out the requirements of a set of features, helps to write the design with little oversight, writes the code, and is on call ([Microsoft](https://apply.careers.microsoft.com/careers/job/1970393557074512)).
- The Google L4 posts for Android that were found in December 2026 are for tools and systems. None is for an app.
- Time before the next level: commonly two to three years at Google, two or more at Amazon, and two to four at Microsoft from 61 to 63. Google L4 and Amazon L5 have no limit, so many people stay longer (Design Gurus).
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

- Levels of [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Amazon](https://www.designgurus.io/blog/amazon-sde-levels), and [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels), Design Gurus (guide, 2026-12)
- [Amazon, SDE II, Amazon Flex](https://www.amazon.jobs/en/jobs/10627014/software-development-engineer-ii-amazon-flex-last-mile-utx), [Microsoft, Software Engineer 2, media](https://apply.careers.microsoft.com/careers/job/1970393557074512) (official posts of one company each, 2026-12)
- [Robinhood, Android Engineer II](https://boards.greenhouse.io/robinhood/jobs/8477801?t=gh_src=&gh_jid=8477801) and [Monzo, Android engineer](https://job-boards.greenhouse.io/monzo/jobs/7343996) (official posts of one company each, 2026-12)
- [Mobile design rounds, Calibrd](https://www.calibrd.com/interview-prep/mobile-system-design-interview) (guide from a seller, 2026-12)
- [Uber Android, Prepfully](https://prepfully.com/interview-guides/uber-android-engineer.md) (guide of 2024, 2026-12)
- [Dropbox promotion principles](https://dropbox.github.io/dbx-career-framework/promotion_principles.html) (level guide, 2026-12). No such page of the three companies was found

## Mid to senior

Senior is Google L5 (Senior Software Engineer), Amazon L6 (Sr. SDE or Sr. Front-End Mobile Engineer), and Microsoft 63 to 64 (Senior Software Engineer).

### Expected of a senior engineer

- The scope is a system or a large project. Google L5 leads major projects, and is often the technical lead of a team. Amazon SDE III leads large projects, and needs influence outside the own team and documents that changed how others work. Microsoft 63 owns a system from end to end, and 64 often owns work of more than one team (Design Gurus: [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Amazon](https://www.designgurus.io/blog/amazon-sde-levels), [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels)).
- One Microsoft post at stage IC4 for the Copilot app on Android owns large feature areas, from the needs of customers to operation. The person defines the test strategy, and repairs production problems so that they do not return ([Microsoft](https://apply.careers.microsoft.com/careers/job/1970393557047242)).
- One Amazon Sr. Front-End Mobile Engineer post asks for four years of frontend or mobile software, five of frontend prototypes, and major version upgrades of React Native. The person owns the app on iOS and Android ([Amazon](https://www.amazon.jobs/en/jobs/10505565/sr-front-end-mobile-engineer-aza-pxt-ai)).
- One Google post for Android on laptops, without a level in its title, asks for five years of software and two of Android ([Google](https://www.google.com/about/careers/applications/jobs/results/82694374000861894-software-engineer-android-laptops-and-tablets-camera)).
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

- Levels of [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Amazon](https://www.designgurus.io/blog/amazon-sde-levels), and [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels), Design Gurus (guide, 2026-12)
- [Microsoft, senior engineer, Android](https://apply.careers.microsoft.com/careers/job/1970393557047242), [Amazon, Sr. Front-End Mobile Engineer](https://www.amazon.jobs/en/jobs/10505565/sr-front-end-mobile-engineer-aza-pxt-ai), [Google, software engineer, Android](https://www.google.com/about/careers/applications/jobs/results/82694374000861894-software-engineer-android-laptops-and-tablets-camera) (official posts of one company each, 2026-12)
- [Waymo, senior Android engineer](https://careers.withwaymo.com/jobs?gh_jid=8373925) (official post of one company, 2026-12)
- [Dropbox promotion principles](https://dropbox.github.io/dbx-career-framework/promotion_principles.html) (level guide, 2026-12). No such page of the three companies was found

## Senior to staff

Staff is Google L6 (Staff Software Engineer, Mobile) and Microsoft 65 to 66 (Principal Software Engineer). Amazon has no staff title, and goes from L6 (senior) to L7 (Principal). Google L6 leads a large project or a whole product area, and reviews designs across teams. Microsoft 65 works across an organization, and settles technical disputes between teams (Design Gurus: [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels), guide, 2026-12). One Google post for L6 in mobile asks for eight years of software and five of Android. The person sets the technical goal and roadmap for photo backup on Android ([Google](https://www.google.com/about/careers/applications/jobs/results/134946709900796614-staff-software-engineer-mobile-android-photos-backup-ecosystems-integrations)). One Microsoft post at stage IC5 leads the architecture of calls and meetings on Windows, iOS, and Android ([Microsoft](https://apply.careers.microsoft.com/careers/job/1970393557026001)). Both are official posts, 2026-12.

Read [Senior to staff](../staff_and_principal/staff_and_principal.md#senior-to-staff) for the full list of expectations, steps, and evidence.

## Staff to principal

Principal is Google L7 to L8 (Senior Staff and Principal Engineer), Amazon L7 to L8 (Principal and Senior Principal), and Microsoft 67 to 69 (upper Principal Software Engineer, then Partner). Google L7 drives the technology strategy of a major part of the company, and L8 the direction of whole divisions. Amazon L7 sets the direction of an organization or a product area. Microsoft 67 affects a whole division, and Partner sets direction for major parts of the company (Design Gurus: [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Amazon](https://www.designgurus.io/blog/amazon-sde-levels), [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels), guide, 2026-12). One Google post for L7 sets the technical direction of a maps library for cars for several years ([Google](https://www.google.com/about/careers/applications/jobs/results/81662044251529926-senior-staff-software-engineer-geo-auto-sdk-tech-lead)). One Coinbase post for a senior staff mobile engineer sets the native app strategy of the company, with best practices and support for all its mobile engineers ([Coinbase](https://www.coinbase.com/careers/positions/8241716?gh_jid=8241716)). Both are official posts, 2026-12.

Read [Staff to principal](../staff_and_principal/staff_and_principal.md#staff-to-principal) for the full list.

