# Embedded

This page is for small chips, sensors, and real-time work. Follow the GPU track, and replace five of its proofs. This repo has one embedded page, in Rust. The guides ask for C, so the tasks use the free book [Embedded Systems](https://users.ece.utexas.edu/~valvano/Volume1/E-Book/EbookIndex.htm). We estimate 140 hours.

Parent: `gpu`

"Faster path in production", "Speed project led", and the shared proofs stay. For "Merged change in an open library", choose an embedded project, such as [Zephyr](https://docs.zephyrproject.org/latest/contribute/guidelines.html). Start at your level: [New graduate](../gpu/entry.md), [Mid](../gpu/mid.md), or [Senior](../gpu/senior.md).

## Simulator and board

Write the first program in [Wokwi](https://wokwi.com/). It is free for public projects, so put no password in them. Then use a [Raspberry Pi Pico 2](https://www.raspberrypi.com/products/raspberry-pi-pico-2/), from 5 USD plus a sensor and wires. Only a board shows real time.

The book uses another board. Take the ideas from it, and the calls from the [Pico examples](https://github.com/raspberrypi/pico-examples).

## Embedded rounds

- One guide lists four rounds: C, the chip, real-time systems, and debugging with design.
- A recruiter suggests a round with planted faults in 150 lines of real code. Most companies still use general rounds, he says.
- One Google report of 2022, after 12 years of work, has two general coding rounds and one embedded. Keep the weekly practice, in Python if you know no C++.

## C for a small chip

`emb-c` timed, 45 minutes, AI off, replaces `gpu-cpp`

Pass when all three are true on two days, with a different part each day:

- You wrote a ring buffer, a packer for 12-bit values, or a similar part in C, without `malloc`.
- Your tests pass for empty, full, and a counter that wraps around.
- You said what `volatile` does, and why it does not make a shared counter safe.

Tasks:

1. **Read a button in C** (15 hours): a light that a button switches. One press counts once. Read [Embedded Systems, chapter 8](https://users.ece.utexas.edu/~valvano/Volume1/E-Book/C8_SwitchLED.htm), after chapters 5 and 6.
2. **Work with bits** (8 hours): ten functions that set, clear, and pack bits. Read [Number Systems: Common Bit Tricks Catalogue](../../cs_fundamentals/number_systems_and_bit_manipulation/number_systems_and_bit_manipulation.md).
3. **Do five timed rounds** (8 hours): five recordings, each with another part.

## Device that runs for a week

`emb-device` build, AI on, replaces `gpu-kernel`

Pass when all three are true:

- It ran for seven days on a real board. Its log explains each restart.
- It survives a lost sensor, and a power cut during a save.
- An engineer asked about it for 20 minutes. You explained each file, without AI.

Tasks:

1. **Choose it** (3 hours): one sensor, one output, and one value to save. Ask an engineer now for the talk.
2. **Build it in the simulator** (10 hours): the main action.
3. **Write the driver yourself** (15 hours): code from the datasheet of the sensor, with a test that runs on your computer. Read [Embedded Rust: A driver that runs on the host](../../rust/embedded_rust_and_bare_metal/embedded_rust_and_bare_metal.md).
4. **Move it to the board** (10 hours): the same action there.
5. **Break it** (10 hours): a fix for a lost sensor, a power cut, and a loop that hangs. Start from the `hello_watchdog` example.
6. **Run it for a week** (2 hours): the log.

## Interrupt delay before and after

`emb-jitter` build, AI on, replaces `gpu-profile`

Pass when all three are true:

- You have the largest delay of a timer interrupt in 100,000 runs, on a real board.
- You named the cause before you changed the code, and the delay fell by half.
- The device still does its other work.

Tasks:

1. **Measure it** (8 hours): the largest and mean delay, printed at the end. Read [Embedded Systems, chapter 12](https://users.ece.utexas.edu/~valvano/Volume1/E-Book/C12_Interrupts.htm).
2. **Make it bad** (4 hours): the delay with a log line while interrupts are off. Read [Embedded Rust: 200 µs of jitter from one log line](../../rust/embedded_rust_and_bare_metal/embedded_rust_and_bare_metal.md).
3. **Fix the largest cause** (8 hours): a table with each change and its delay.

## Planted faults in C

`emb-bug` timed, 45 minutes, AI off, replaces `gpu-round`

Pass when both are true for two files:

- You found all three faults in 150 unknown lines.
- You said how to prove each one.

Tasks:

1. **Learn six faults** (6 hours): one example of each: a missing `volatile`, a shared value of two words, an interrupt that waits, a full stack, a negative index, and a late watchdog.
2. **Do five timed rounds** (8 hours): five recordings. A friend or AI plants the faults in an open project.

## Device design in 45 minutes

`emb-design` timed, 45 minutes, AI off, scored by another person, replaces `gpu-design`

Pass when an engineer confirms all four:

- You asked for the power, the memory, and the time limits before you drew a box.
- You gave a budget for memory and time, with numbers.
- You said what each interrupt and task does, and what happens when one is late.
- Your update survives a power cut and a bad version.

Tasks:

1. **Learn the safe update** (6 hours): the states of an update, drawn from memory. Read [Embedded Rust: Over-the-air updates with embassy-boot](../../rust/embedded_rust_and_bare_metal/embedded_rust_and_bare_metal.md).
2. **Do six designs aloud** (16 hours): six recordings. Start with a door lock, a heart rate band, and a motor controller.
3. **Get a score** (3 hours): a yes or a no for each line.

We ran only the ring buffer and the packer, on a Mac. Nobody tried the rest.

## Sources

- [Embedded rounds, OnJob](https://onjob.io/mock-interview/embedded-systems-engineer/) (guide for India, 2026-12)
- [Embedded interviews, KORE1](https://www.kore1.com/embedded-software-engineer-interview-questions/) (guide from a recruiter, 2026-12)
- [Google embedded loop](https://www.teamblind.com/post/l4-google-remote-embedded-sw-interview-to-offer-story-a1vnt0fp) (one report of 2022, 2026-12)
- [Wokwi plans](https://wokwi.com/pricing) (official, 2026-12)
