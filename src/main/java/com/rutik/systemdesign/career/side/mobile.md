# Mobile

This page is for Android and iOS apps. Follow the frontend track, and replace some of its proofs with these five. This repo has no mobile content, so the tasks link to free outside pages. Plan the hours of the frontend pages, and 60 more if you do the full Android course. These are estimates.

Parent: `frontend`

"Feature from design to launch", "Part that two teams use", and the shared proofs stay. Start with the page of your level: [New graduate](../frontend/entry.md), [Mid](../frontend/mid.md), or [Senior](../frontend/senior.md).

## Choose one platform

| | Android | iOS |
|---|---|---|
| Computer | One that runs Android Studio | A Mac with Xcode |
| Free course | [Android Basics with Compose](https://developer.android.com/courses/android-basics-compose/course), about 93 hours for Units 1 to 6 | [Develop in Swift](https://developer.apple.com/tutorials/develop-in-swift) |
| Other phones, free | A limited distribution account: up to 50 devices | Up to 3 devices. Install again after 7 days |
| Store, not needed here | 25 USD once | 99 USD a year. To stop paying, switch off the renewal |

## Mobile rounds

- Coding: one report of 2025 describes algorithm problems at Meta and Amazon. Do the weekly practice in Kotlin or Swift.
- Platform: Uber gives you a project and one hour to add a feature, in a guide of 2024. The 2025 report has the same form at DoorDash and Airbnb, and an empty project at Microsoft.
- Design: a guide lists Meta, Uber, DoorDash, and Lyft, mostly from mid level. Google starts at L5, and reports for L4 differ.

Ask if the design round is about the app or the servers.

## App on two phones

`mobile-app` build, AI on, replaces `fe-app`

Pass when all three are true:

- Two other people used it on their own phones in three different weeks.
- An edit made in airplane mode was still there after a restart, and reached the server once.
- An engineer asked about it for 20 minutes. You explained each file and what happens when the system stops it, without AI.

Tasks:

1. **Choose it** (3 hours): one page with the users, the main action, and the data. Ask an engineer now for the talk.
2. **Learn screens** (20 hours): two small apps from the course. Android: Units 1 to 3. iOS: "SwiftUI". Skip what you know.
3. **Learn data** (20 hours): an app that stores a list. Android: Units 4 to 6. iOS: "Data modeling" and "App development".
4. **Build the main action** (20 hours): your users can do the main thing, also with TalkBack or VoiceOver.
5. **Keep edits without a network** (15 hours): a test that saves an edit, restarts, and sends it once. A server on your computer is enough. Read [Android: Design an offline-first app](https://developer.android.com/topic/architecture/data-layer/offline-first).
6. **Put it on two phones** (6 hours): the app on both phones, and two changes that your users asked for.

## Screen from an empty project

`mobile-screen` timed, 60 minutes, AI off, needs a network, replaces `fe-functions`, replaces `fe-component`

Pass when both are true on two days:

- A list from a public API shows loading, empty, and error, and keeps its place after you rotate the phone.
- You said aloud which work runs on the main thread.

Tasks:

1. **Build it without a clock** (6 hours): the screen and one test.
2. **Do five timed rounds** (8 hours): five recordings, each with another API.

## Feature in an unknown app

`mobile-feature` timed, 60 minutes, AI off, needs a network, replaces `fe-live`

Pass when both are true in two projects:

- The feature works. The tests of the project pass, and so does a new one.
- You said where you put the code and why, in the style of the project.

Tasks:

1. **Collect three projects** (4 hours): three open source apps, such as [Android architecture samples](https://github.com/android/architecture-samples) or [Food Truck for iOS](https://github.com/apple/sample-food-truck). A friend writes two features for each.
2. **Do four timed rounds** (8 hours): four recordings.

## App design in 45 minutes

`mobile-design` timed, 45 minutes, AI off, scored by another person, replaces `fe-page`, replaces `fe-design`

Pass when an engineer confirms all four:

- You asked for the users, the platform, and offline use before you drew a box.
- You started with the app: screens, state, local storage, and sync.
- You raised a bad network and two edits that conflict before anyone asked.
- You compared two options and gave a reason for your choice.

Tasks:

1. **Learn the form** (6 hours): one example, drawn from memory. Read [Mobile System Design](https://github.com/weeeBox/mobile-system-design).
2. **Do six designs aloud** (16 hours): six recordings. For senior, make three of them a library for other apps, with its public calls.
3. **Get a score** (3 hours): a yes or a no for each of the four pass lines, from an engineer.

## Crashes and start time held

`mobile-health` work, replaces `fe-speed`

Pass when both are true:

- The crash rate or the start time got better, in data from users, and stayed better for 60 days of releases.
- Your rule stops a bad release before all users get it.

Tasks:

1. **Measure it** (at work): both numbers for each release. Read [Android vitals](https://developer.android.com/topic/performance/vitals) or [Improving your app's performance](https://developer.apple.com/documentation/xcode/improving-your-app-s-performance).
2. **Fix the largest cause** (at work): one release, with both numbers.
3. **Write the release rule** (at work): the steps, the limit that stops them, and who decides.

## Sources

- [Mobile design rounds, Calibrd](https://www.calibrd.com/interview-prep/mobile-system-design-interview) (guide from a seller, 2026-12)
- [Uber Android, Prepfully](https://prepfully.com/interview-guides/uber-android-engineer.md) (guide of 2024, 2026-12)
- [Five Android loops](https://www.teamblind.com/post/failed-5-android-swe-interviews-ama-ahirn41c) (one report of 2025, 2026-12)
- [Limited distribution](https://developer.android.com/developer-verification/guides/limited-distribution), [Play fee](https://support.google.com/googleplay/android-developer/answer/6112435), [Apple free account](https://developer.apple.com/support/compare-memberships/), [Apple fee](https://developer.apple.com/programs/enroll/), and [renewal](https://developer.apple.com/support/renewal/) (official, 2026-12)
