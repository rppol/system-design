# Embedded

An embedded engineer writes software for small chips, sensors, and real-time work, where memory is short and a wrong update can end a device. This page shows the whole path, from a first project to principal: what each level expects, what to do to reach it, and what shows that a person works at it. The path is close to [GPU programming](../gpu_programming/gpu_programming.md). This repository has one embedded page, in Rust, so the steps use the free book [Embedded Systems](https://users.ece.utexas.edu/~valvano/Volume1/E-Book/EbookIndex.htm) for C.

- No published level guide for this title was found. The general expectations come from the software engineer guide of Dropbox (IC1, IC2, IC3, IC5, IC6). The embedded expectations come from job posts, each one the text of a single company in December 2026. The match with the level names here is the author's.
- Level names differ by company. The [level grid](../../soft_skills/engineering_career_ladders/engineering_career_ladders.md) maps them.
- The steps and the evidence are the author's advice, unless a source stands next to them. All study times on this page are the author's estimates.

## Levels

| Level | What is expected | Main evidence |
|---|---|---|
| First project | Small programs without help, and a site with a database | A site that one other person uses |
| New graduate | Low-level C for microcontrollers, drivers, and debugging with help | A device that ran for a week on a real board |
| Mid | Complex firmware features owned, across electronics and software | A timing problem measured and cut by half, and one feature shipped |
| Senior | The firmware plan of a product, from the first board to the fleet | A project that two or more engineers built from one design |
| Staff | Direction for several teams over years | Two other teams that changed their work because of a written direction |
| Principal | Goals of a whole organization | Leaders who plan from a document that this person wrote |

## Simulator and board

The first programs run in [Wokwi](https://wokwi.com/), which is free for public projects, so put no password in them. Later steps need a [Raspberry Pi Pico 2](https://www.raspberrypi.com/products/raspberry-pi-pico-2/), from 5 USD plus a sensor and wires, because only a board shows real time. The book uses another board: take the ideas from it, and the calls from the [Pico examples](https://github.com/raspberrypi/pico-examples).

## No code to first project

This level is the same for every path. A person writes small programs from an empty file, without notes or AI, builds a site with a database, and has one other person who uses it. It takes about 540 to 990 hours with the coding practice.

Read [First program and first project](../first_program_and_project/first_program_and_project.md) for the steps.

## First project to new graduate

### Expected of a new graduate

- Defined tasks are finished on time, with guidance. Code is clear and tested ([Dropbox IC1](https://dropbox.github.io/dbx-career-framework/ic1_software_engineer.html)).
- One Anduril post for early careers describes firmware for microcontrollers, reusable drivers, fast debugging across electronics and software, and reviews of schematics with electrical engineers. It prefers C, sensors, a real-time operating system, buses such as SPI and I2C, and tools such as an oscilloscope ([Anduril](https://boards.greenhouse.io/andurilindustries/jobs/5246141007?gh_jid=5246141007)).
- One Verkada post for graduates of 2027 asks for a degree, an internship, embedded Linux, and C ([Verkada](https://job-boards.greenhouse.io/verkada/jobs/5298961007)).
- Interviews: one guide for India lists four rounds, on C, the chip, real-time systems, and debugging with design. A recruiter says that most companies still use general software rounds, so keep up the weekly coding practice.

### Steps to new graduate

The device and the drills take about 81 hours. With practice and mocks, plan 300 to 600.

1. **Read a button in C** (15 hours): a light that a button switches, where one press counts once. Read [Embedded Systems, chapter 8](https://users.ece.utexas.edu/~valvano/Volume1/E-Book/C8_SwitchLED.htm), after chapters 5 and 6.
2. **Work with bits** (8 hours): ten functions that set, clear, and pack bits. Read [Number Systems: Common Bit Tricks Catalogue](../../cs_fundamentals/number_systems_and_bit_manipulation/number_systems_and_bit_manipulation.md).
3. **Choose a device** (3 hours): one sensor, one output, and one value to save.
4. **Build it in the simulator** (10 hours).
5. **Write the driver from the datasheet** (15 hours), with a test that runs on a computer. Read [Embedded Rust: A driver that runs on the host](../../rust/embedded_rust_and_bare_metal/embedded_rust_and_bare_metal.md).
6. **Move it to the board** (10 hours).
7. **Break it** (10 hours): a lost sensor, a power cut during a save, and a loop that hangs. Start from the `hello_watchdog` example.
8. **Run it for a week** (2 hours) with a log.
9. **Write C under time** (8 hours): a ring buffer or a packer for 12-bit values in 45 minutes, without `malloc`.
10. **Practice code each week** (6 hours a week), in Python if C++ is unknown. Read the [study plan](../../cs_fundamentals/dsa_patterns/study_plans.md).
11. **Practice the rounds and apply**, also for systems and general software posts. Read [Interview rounds](../interview_rounds/interview_rounds.md) and [Getting the interview](../getting_the_interview/getting_the_interview.md).

### Evidence of a new graduate

- The device ran for seven days on a real board, and its log explains each restart.
- It survives a lost sensor, and a power cut during a save.
- In a 20-minute talk without AI, the author explained each file.
- A ring buffer in C, written in 45 minutes, passes tests for empty, full, and a counter that wraps around.
- The person says what `volatile` does, and why it does not make a shared counter safe.

### Reasons people stay at first project

- The device works in the simulator, and never ran on a board (author's advice).
- A library hides the datasheet, and the person cannot write a driver (author's advice).

### Sources for new graduate

- [Dropbox IC1](https://dropbox.github.io/dbx-career-framework/ic1_software_engineer.html) (level guide, 2026-12)
- [Anduril, early career firmware engineer](https://boards.greenhouse.io/andurilindustries/jobs/5246141007?gh_jid=5246141007) and [Verkada, embedded engineer, graduate 2027](https://job-boards.greenhouse.io/verkada/jobs/5298961007) (official posts of one company each, 2026-12)
- [Embedded rounds, OnJob](https://onjob.io/mock-interview/embedded-systems-engineer/) (guide for India, 2026-12)
- [Embedded interviews, KORE1](https://www.kore1.com/embedded-software-engineer-interview-questions/) (guide from a recruiter, 2026-12)
- [Wokwi plans](https://wokwi.com/pricing) (official, 2026-12)

## New graduate to mid

### Expected of a mid engineer

- Defined projects go from design to rollout with high-level guidance ([Dropbox IC2](https://dropbox.github.io/dbx-career-framework/ic2_software_engineer.html)).
- One Anduril post asks for three or more years. The person owns complex firmware features, finds problems across electronics, firmware, and software, helps to choose chips, and works on several projects at once ([Anduril](https://boards.greenhouse.io/andurilindustries/jobs/5118039007?gh_jid=5118039007)).
- Interviews: one report of 2022 from Google, after 12 years of work, has two general coding rounds, one embedded round, one system design, and one on behavior. A recruiter advises companies to give 150 lines of real firmware with three or four planted faults ([KORE1](https://www.kore1.com/embedded-software-engineer-interview-questions/)).

### Steps to mid

The work takes months, and practice cannot replace it. Interview practice takes 100 to 250 hours.

1. **Own one firmware feature**, from design to a release on real devices, with a number from before and after. The steps are in [Backend](../backend/backend.md#new-graduate-to-mid).
2. **Measure an interrupt delay** (8 hours): the largest and the mean delay of a timer in 100,000 runs on a board. Read [Embedded Systems, chapter 12](https://users.ece.utexas.edu/~valvano/Volume1/E-Book/C12_Interrupts.htm).
3. **Make it worse on purpose, then fix the largest cause** (12 hours): start with a log line while interrupts are off. Read [Embedded Rust: 200 µs of jitter from one log line](../../rust/embedded_rust_and_bare_metal/embedded_rust_and_bare_metal.md).
4. **Learn six faults** (6 hours): a missing `volatile`, a shared value of two words, an interrupt that waits, a full stack, a negative index, and a late watchdog.
5. **Find planted faults under time** (8 hours): five files of 150 lines, 45 minutes each. A friend or AI hides three faults.
6. **For another company, practice the rounds**. Read [Interview rounds](../interview_rounds/interview_rounds.md).

### Evidence of a mid engineer

- A firmware feature that this person designed runs on devices of real users, and the manager agrees in writing that this person owned it.
- The largest delay of an interrupt fell by half, the cause was named before the change, and the device still does its other work.
- In two unknown files of 150 lines, all three faults are found in 45 minutes, with a way to prove each one.

### Reasons people stay at new graduate

- They change delays until it works, and never measure the timing (author's advice).
- They stop at the border between software and electronics (author's advice).
- Promotions follow evidence of work at the next level ([Dropbox promotion principles](https://dropbox.github.io/dbx-career-framework/promotion_principles.html)).

### Sources for mid

- [Dropbox IC2](https://dropbox.github.io/dbx-career-framework/ic2_software_engineer.html) and [promotion principles](https://dropbox.github.io/dbx-career-framework/promotion_principles.html) (level guide, 2026-12)
- [Anduril, firmware engineer](https://boards.greenhouse.io/andurilindustries/jobs/5118039007?gh_jid=5118039007) (official post of one company, 2026-12)
- [Google embedded loop](https://www.teamblind.com/post/l4-google-remote-embedded-sw-interview-to-offer-story-a1vnt0fp) (one report of 2022, 2026-12)
- [Embedded interviews, KORE1](https://www.kore1.com/embedded-software-engineer-interview-questions/) (guide from a recruiter, 2026-12)

## Mid to senior

### Expected of a senior engineer

- Open problems get a solution, and projects for the goals of the team get delivered in milestones ([Dropbox IC3](https://dropbox.github.io/dbx-career-framework/ic3_software_engineer.html)).
- One Verkada post for a senior asks for eight or more years. The person owns the firmware plan, leads new products from the first board, chooses hardware with other teams, balances security, speed, and power, and keeps 1.5 million devices running ([Verkada](https://job-boards.greenhouse.io/verkada/jobs/5029602007)).

### Steps to senior

The work takes quarters, and practice cannot replace it. Interview practice takes 120 to 250 hours.

1. **Lead one project that others build**: a costly problem with no owner, such as failed updates or short battery life. The steps are in [Backend](../backend/backend.md#mid-to-senior).
2. **Bring up one first board** with the electrical engineers, and write down each fault.
3. **Learn the safe update** (6 hours): the states of an update, drawn from memory. Read [Embedded Rust: Over-the-air updates with embassy-boot](../../rust/embedded_rust_and_bare_metal/embedded_rust_and_bare_metal.md).
4. **Practice device design** (19 hours): six designs of 45 minutes aloud. Start with a door lock, a heart rate band, and a motor controller.
5. **Optional: send one change to an open project**, such as [Zephyr](https://docs.zephyrproject.org/latest/contribute/guidelines.html).
6. **For a promotion, write the case**. Read [the promotion packet](../../soft_skills/case_studies/writing_the_promotion_packet.md). For another company, read [Interview rounds](../interview_rounds/interview_rounds.md).

### Evidence of a senior engineer

- Two or more engineers built from this person's design, and it runs on devices of real users.
- There is a number from before and after, such as failed updates, restarts, or battery life.
- In a device design of 45 minutes, an engineer confirms four points: power, memory, and time limits came first, memory and time have a budget with numbers, each interrupt and task has a job and a plan for when it is late, and the update survives a power cut and a bad version.

### Reasons people stay at mid

- They finish their own module, and nobody owns the behavior of the whole device (author's advice).
- More work of the same size does not show the next level ([Dropbox promotion principles](https://dropbox.github.io/dbx-career-framework/promotion_principles.html)).

### Sources for senior

- [Dropbox IC3](https://dropbox.github.io/dbx-career-framework/ic3_software_engineer.html) and [promotion principles](https://dropbox.github.io/dbx-career-framework/promotion_principles.html) (level guide, 2026-12)
- [Verkada, senior embedded engineer](https://job-boards.greenhouse.io/verkada/jobs/5029602007) (official post of one company, 2026-12)

## Senior to staff

A staff engineer sets the technical direction of several teams for years ([Dropbox IC5](https://dropbox.github.io/dbx-career-framework/ic5_staff_software_engineer.html), level guide, 2026-12). No source for a staff embedded engineer was found.

Read [Senior to staff](../staff_and_principal/staff_and_principal.md#senior-to-staff) for the full list of expectations, steps, and evidence.

## Staff to principal

A principal engineer owns goals of the whole organization or company ([Dropbox IC6](https://dropbox.github.io/dbx-career-framework/ic6_principal_software_engineer.html), level guide, 2026-12). One Anduril post for a principal embedded engineer in radio systems asks for 15 or more years, and for hardware layers built together with FPGA and signal engineers ([Anduril](https://boards.greenhouse.io/andurilindustries/jobs/5279980007?gh_jid=5279980007), official post of one company, 2026-12).

Read [Staff to principal](../staff_and_principal/staff_and_principal.md#staff-to-principal) for the full list.
