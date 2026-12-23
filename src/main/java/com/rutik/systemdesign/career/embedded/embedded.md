# Embedded

An embedded engineer writes software for small chips, sensors, and real-time work, where memory is short and a wrong update can end a device. This page shows the whole path, from a first project to principal: what each level expects, what to do to reach it, and what shows that a person works at it. The path is close to [GPU programming](../gpu_programming/gpu_programming.md). This repository has one embedded page, in Rust, so the steps use the free book [Embedded Systems](https://users.ece.utexas.edu/~valvano/Volume1/E-Book/EbookIndex.htm) for C.

- Levels come from Google, Amazon, and Microsoft. The companies publish no official conversion, so the match comes from guides and from the titles in their job posts. The [level grid](../../soft_skills/engineering_career_ladders/engineering_career_ladders.md) has the sources and two more companies.
- Google and Amazon posts print a title and no level number, and most Microsoft posts print a career stage such as IC3. The match of a stage to a number is the author's. For a role with its own title, the numbers here follow the same step of the software engineer titles.
- Each expectation names its source. A job post is the text of one team in one company. Posts and guides of others stand beside the three companies where they say more, or where the three publish nothing.
- The steps and the evidence are the author's advice, unless a source stands next to them. All study times on this page are the author's estimates.

## Levels

| Level | What is expected | Main evidence |
|---|---|---|
| **First project** | Small programs without help, and a site with a database | A site that one other person uses |
| **New graduate**<br>Google L3<br>Amazon L4<br>Microsoft 59, 60 | Low-level C for microcontrollers, drivers, and debugging with help | A device that ran for a week on a real board |
| **Mid**<br>Google L4<br>Amazon L5<br>Microsoft 61, 62 | Complex firmware features owned, across electronics and software | A timing problem measured and cut by half, and one feature shipped |
| **Senior**<br>Google L5<br>Amazon L6<br>Microsoft 63, 64 | The firmware plan of a product, from the first board to the fleet | A project that two or more engineers built from one design |
| **Staff**<br>Google L6<br>Amazon: no title<br>Microsoft 65, 66 | Direction for several teams over years | Two other teams that changed their work because of a written direction |
| **Principal**<br>Google L7, L8<br>Amazon L7, L8<br>Microsoft 67 to 69 | Goals of a whole organization | Leaders who plan from a document that this person wrote |

## Simulator and board

The first programs run in [Wokwi](https://wokwi.com/), which is free for public projects, so put no password in them. Later steps need a [Raspberry Pi Pico 2](https://www.raspberrypi.com/products/raspberry-pi-pico-2/), from 5 USD plus a sensor and wires, because only a board shows real time. The book uses another board: take the ideas from it, and the calls from the [Pico examples](https://github.com/raspberrypi/pico-examples).

## No code to first project

This level is the same for every path. A person writes small programs from an empty file, without notes or AI, builds a site with a database, and has one other person who uses it. It takes about 540 to 990 hours with the coding practice.

Read [First program and first project](../first_program_and_project/first_program_and_project.md) for the steps.

## First project to new graduate

A new graduate is Google L3 (Software Engineer II), Amazon L4 (SDE I), and Microsoft 59 to 60 (Software Engineer). Amazon and Microsoft also have firmware titles, with the same steps.

### Expected of a new graduate

- The scope is a defined task. Google L3 writes clean code and fixes bugs, with close mentorship. Amazon SDE I writes code for defined tasks, and is on call within the first year. Microsoft 59 works on tasks that somebody else scoped, and 60 begins to finish work without close supervision (Design Gurus: [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Amazon](https://www.designgurus.io/blog/amazon-sde-levels), [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels)).
- No embedded post for new graduates was found at Google, Amazon, or Microsoft in December 2026.
- Time before the next level: about 1.5 to 2 years at Google and at Amazon, and about two years at Microsoft from 59 to 61. A much longer stay can count against a person at Google and Amazon (Design Gurus).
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

- Levels of [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Amazon](https://www.designgurus.io/blog/amazon-sde-levels), and [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels), Design Gurus (guide, 2026-12)
- [Anduril, early career firmware engineer](https://boards.greenhouse.io/andurilindustries/jobs/5246141007?gh_jid=5246141007) and [Verkada, embedded engineer, graduate 2027](https://job-boards.greenhouse.io/verkada/jobs/5298961007) (official posts of one company each, 2026-12)
- [Embedded rounds, OnJob](https://onjob.io/mock-interview/embedded-systems-engineer/) (guide for India, 2026-12)
- [Embedded interviews, KORE1](https://www.kore1.com/embedded-software-engineer-interview-questions/) (guide from a recruiter, 2026-12)
- [Wokwi plans](https://wokwi.com/pricing) (official, 2026-12)

## New graduate to mid

Mid is Google L4 (Software Engineer III, Embedded Systems/Firmware), Amazon L5 (Firmware Engineer II or Embedded Software Engineer), and Microsoft 61 to 62.

### Expected of a mid engineer

- The scope is a feature. At all three companies, this level owns one from design to launch without close supervision, and helps newer engineers. At Microsoft, 62 covers several related features (Design Gurus: [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Amazon](https://www.designgurus.io/blog/amazon-sde-levels), [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels)).
- One Google L4 post asks for two years of C or C++ and two of embedded operating systems. The person joins or leads design reviews, and finds the source of problems across hardware, network, and service ([Google](https://www.google.com/about/careers/applications/jobs/results/74623136871391942-software-engineer-iii-embedded-systemsfirmware-ai-and-infrastructure)).
- One Amazon Firmware Engineer II post asks for three years of firmware, C or C++, a real-time system or embedded Linux, and buses such as I2C and SPI. The person maintains the firmware of robots and safety systems, and speaks up in design reviews ([Amazon](https://www.amazon.jobs/en/jobs/10530521/firmware-engineer-ii)).
- No post for this level was found at Microsoft in December 2026.
- Time before the next level: commonly two to three years at Google, two or more at Amazon, and two to four at Microsoft from 61 to 63. Google L4 and Amazon L5 have no limit, so many people stay longer (Design Gurus).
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

- Levels of [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Amazon](https://www.designgurus.io/blog/amazon-sde-levels), and [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels), Design Gurus (guide, 2026-12)
- [Google, Software Engineer III, embedded](https://www.google.com/about/careers/applications/jobs/results/74623136871391942-software-engineer-iii-embedded-systemsfirmware-ai-and-infrastructure), [Amazon, Firmware Engineer II](https://www.amazon.jobs/en/jobs/10530521/firmware-engineer-ii) (official posts of one company each, 2026-12)
- [Anduril, firmware engineer](https://boards.greenhouse.io/andurilindustries/jobs/5118039007?gh_jid=5118039007) (official post of one company, 2026-12)
- [Google embedded loop](https://www.teamblind.com/post/l4-google-remote-embedded-sw-interview-to-offer-story-a1vnt0fp) (one report of 2022, 2026-12)
- [Embedded interviews, KORE1](https://www.kore1.com/embedded-software-engineer-interview-questions/) (guide from a recruiter, 2026-12)
- [Dropbox promotion principles](https://dropbox.github.io/dbx-career-framework/promotion_principles.html) (level guide, 2026-12). No such page of the three companies was found

## Mid to senior

Senior is Google L5 (Senior Software Engineer, Embedded Systems/Firmware), Amazon L6 (Sr. Embedded Firmware Engineer), and Microsoft 63 to 64 (Senior Firmware Engineer).

### Expected of a senior engineer

- The scope is a system or a large project. Google L5 leads major projects, and is often the technical lead of a team. Amazon SDE III leads large projects, and needs influence outside the own team and documents that changed how others work. Microsoft 63 owns a system from end to end, and 64 often owns work of more than one team (Design Gurus: [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Amazon](https://www.designgurus.io/blog/amazon-sde-levels), [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels)).
- One Google L5 post asks for five years of software and three of embedded operating systems, and joins or leads design reviews ([Google](https://www.google.com/about/careers/applications/jobs/results/127699347725787846-senior-software-engineer-embedded-systemsfirmware)).
- One Amazon Sr. Embedded Firmware Engineer post asks for five years of embedded C or C++, five of leading design, and work as a mentor or technical lead ([Amazon](https://www.amazon.jobs/en/jobs/10568774/sr-embedded-firmware-engineer-robotics)).
- One Microsoft post at stage IC4 works in all phases of a product, and drives the architecture of its security parts with a team ([Microsoft](https://apply.careers.microsoft.com/careers/job/1970393557041631)).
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

- Levels of [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Amazon](https://www.designgurus.io/blog/amazon-sde-levels), and [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels), Design Gurus (guide, 2026-12)
- [Google, senior engineer, embedded](https://www.google.com/about/careers/applications/jobs/results/127699347725787846-senior-software-engineer-embedded-systemsfirmware), [Amazon, Sr. Embedded Firmware Engineer](https://www.amazon.jobs/en/jobs/10568774/sr-embedded-firmware-engineer-robotics), [Microsoft, senior firmware engineer](https://apply.careers.microsoft.com/careers/job/1970393557041631) (official posts of one company each, 2026-12)
- [Verkada, senior embedded engineer](https://job-boards.greenhouse.io/verkada/jobs/5029602007) (official post of one company, 2026-12)
- [Dropbox promotion principles](https://dropbox.github.io/dbx-career-framework/promotion_principles.html) (level guide, 2026-12). No such page of the three companies was found

## Senior to staff

Staff is Google L6 (Staff Software Engineer, Embedded Systems) and Microsoft 65 to 66 (Principal Firmware Engineer). Amazon has no staff title, and goes from L6 (senior) to L7 (Principal). Google L6 leads a large project or a whole product area, and reviews designs across teams. Microsoft 65 works across an organization, and settles technical disputes between teams (Design Gurus: [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels), guide, 2026-12). One Google post for L6 asks for eight years of software and five of embedded systems. The person sets the direction and owns the architecture of the whole firmware, from the first board to production ([Google](https://www.google.com/about/careers/applications/jobs/results/87659863001178822-staff-software-engineer-embedded-systems-sonic)). One Microsoft post at stage IC5 designs firmware libraries and the first start of new chips, and leads a small team ([Microsoft](https://apply.careers.microsoft.com/careers/job/1970393557073453)). Both are official posts, 2026-12.

Read [Senior to staff](../staff_and_principal/staff_and_principal.md#senior-to-staff) for the full list of expectations, steps, and evidence.

## Staff to principal

Principal is Google L7 to L8 (Senior Staff and Principal Engineer), Amazon L7 to L8 (Principal and Senior Principal), and Microsoft 67 to 69 (upper Principal Firmware Engineer, then Partner). Google L7 drives the technology strategy of a major part of the company, and L8 the direction of whole divisions. Amazon L7 sets the direction of an organization or a product area. Microsoft 67 affects a whole division, and Partner sets direction for major parts of the company (Design Gurus: [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Amazon](https://www.designgurus.io/blog/amazon-sde-levels), [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels), guide, 2026-12). One Google post for L7 drives the long-term goal and architecture of the firmware of its next AI chips, and works across chip design and software ([Google](https://www.google.com/about/careers/applications/jobs/results/128318806563922630-senior-staff-software-engineer-embedded-systems-firmware), official post, 2026-12).

Read [Staff to principal](../staff_and_principal/staff_and_principal.md#staff-to-principal) for the full list.

