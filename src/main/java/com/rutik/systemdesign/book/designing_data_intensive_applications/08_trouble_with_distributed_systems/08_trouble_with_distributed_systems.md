# Chapter 8: The Trouble with Distributed Systems

> Part II — Distributed Data · DDIA (Kleppmann, 1st ed., O'Reilly 2017) · builds on Ch 5–7, leads to Ch 9 (consistency & consensus)

## Chapter Map

This is the "everything you trusted is a lie" chapter. Before Chapter 9 can build reliable
guarantees (consensus), Kleppmann forces you to confront how badly the building blocks behave:
networks drop and delay packets arbitrarily, clocks drift and jump, processes pause for seconds
without warning, and no node can actually *know* the true state of the system — it only has
guesses based on messages that may be lost or stale. The goal is a **pessimistic, paranoid**
mindset: assume anything that *can* go wrong *will*, and build systems that tolerate it.

**TL;DR:**
- **Partial failure** is the defining feature of distributed systems: some parts work, some
  fail, and you often can't tell which — nondeterministically.
- **Networks are unreliable** (asynchronous packet networks): messages can be lost, delayed, or
  reordered, and a **timeout** is the only (imperfect) failure detector.
- **Clocks are unreliable**: time-of-day clocks jump (NTP), and you cannot trust timestamps for
  ordering events; **process pauses** (GC, VM migration) can freeze a node for seconds.
- **Truth is defined by the majority**, not by any single node; use **fencing tokens** to stop
  a node that wrongly believes it still holds a lease.

## The Big Question

> "I want to write code that does the right thing across many machines. But a node can't see
> other nodes directly — only messages that may never arrive. So how can it ever *know* what's
> true, decide who's the leader, or even tell whether another node is dead or just slow?"

Analogy: managing a distributed system is like commanding troops by carrier pigeon. You send an
order; you don't know if it arrived, if the unit is wiped out, or if the reply pigeon is just
late. You can never be *certain* — you can only design protocols robust to every lost, delayed,
and duplicated message. That uncertainty is the subject of the whole chapter.

---

## 8.1 Faults and Partial Failures

A single computer is mostly **deterministic**: it either works or it doesn't (a hardware fault
usually crashes the whole machine — we prefer a clean crash to wrong answers). Distributed
systems introduce **partial failure**: some components fail while others keep working, and the
failure is **nondeterministic** — an operation involving multiple nodes may sometimes work,
sometimes fail, and sometimes you simply *don't know* whether it succeeded. This uncertainty is
the central difficulty.

You can't make the whole system reliable by making each part reliable; you must build a reliable
system from unreliable components (like TCP over unreliable IP, or error-correcting codes over
noisy channels — within limits). The engineering stance: **be pessimistic**, assume faults, and
deliberately test for them. (Contrast with HPC/supercomputers, which often checkpoint and restart
the whole job on any fault — acceptable for batch compute, unacceptable for an always-on internet
service that must keep serving while parts fail.)

### A concrete illustration

The chapter grounds this in something mundane: someone in a datacenter unplugs the wrong network
cable, and one machine suddenly can't reach any of the others — nothing about that machine's own
hardware or software changed, yet from its neighbors' point of view it has simply vanished. On a
single computer, a comparable fault (a bit flip in RAM, a bug in the kernel) usually either has no
visible effect or brings the whole machine down: hardware is engineered so failures are masked
where possible (ECC memory correcting single-bit errors) or fail cleanly where they can't (the
machine crashes rather than silently returning a wrong answer), and software either works or it
doesn't. A distributed system removes that binary choice entirely: any subset of nodes, links, or
messages can fail while the rest keep working, and from any *given* node's point of view there is
often no way to tell which.

### Deliberately inducing faults

Given that some part of a large enough system is essentially always failing, the productive
response isn't trying to eliminate every fault — impossible at scale — but to consciously
enumerate a wide range of possible faults, even unlikely ones, and *deliberately* trigger them in
a controlled environment to see how the system actually behaves. Netflix's **Chaos Monkey**, which
randomly kills processes and machines in production, is the chapter's example of this philosophy
taken to its logical end: instead of hoping faults stay rare, it makes them a routine, expected
part of operating the system, forcing engineers to build software that genuinely tolerates node
failure by continuously exercising that tolerance rather than merely assuming it.

## 8.2 Unreliable Networks

Distributed systems here are **shared-nothing**: machines communicate only by passing messages
over a network. These are **asynchronous packet networks** (the internet, most datacenters):
a sent message may be lost, queued/delayed arbitrarily, delivered to a crashed-and-recovering
node, etc. When you send a request and get no reply, **you cannot distinguish** among: the request
was lost, the remote node is down, the remote node is just slow, the reply was lost, or the reply
is merely delayed. The only tool is a **timeout** — wait a while, then assume failure — but a
timeout is a guess, never a fact.

### Network faults in practice

Real networks fail more than people expect: even in a single datacenter, switch upgrades, cable
issues, and software bugs cause partitions — a study of network faults in a medium-sized
datacenter (Gill, Jain & Nagappan, SIGCOMM 2011) found them common enough that "assume the
network is reliable" is not a safe engineering default. A
**network partition** (netsplit) is when the network is up but cuts off communication between
some nodes. You don't have to *handle* partitions gracefully in every way, but you must *know* how
your software responds to them (and test it — see Jepsen). Ignoring them leads to silent data loss
or split brain.

### Decoding "at scale, something is always broken"

The reason partial failure is the *normal* state of a large cluster, rather than an exception, is
one line of arithmetic. If each of `N` machines independently has probability `p` of failing on a
given day, then:

```
P(at least one machine fails today) = 1 - (1 - p)^N
```

**What this actually says.** "The chance that *everything* survives the day shrinks a little with
every machine you add, and shrinking repeatedly is exponential — so past a certain fleet size,
'nothing is broken' stops being a state your system is ever in."

The formula is written as the complement (`1 -` something) because "at least one fails" is awkward
to count directly — there are far too many ways for *some* subset to fail. "Nobody fails" has
exactly one way: every machine survives, probability `(1-p)` each, multiplied `N` times.

| Symbol | What it is |
|--------|------------|
| `N` | Number of machines in the cluster |
| `p` | Probability one machine fails on a given day, independent of the others |
| `1 - p` | Probability one machine survives the day |
| `(1 - p)^N` | Probability *every* machine survives — the multiplication is where independence is assumed |
| `1 - (1 - p)^N` | The complement: at least one machine is down today |

**Walk one example.** Take `p = 0.001` — a machine that fails about once every 1000 days, roughly
once per three years, which is a healthy commodity server:

```
  N        (1 - p)^N = survive-all      P(at least one fails)      expected failures = N x p
  10          0.999^10   = 0.99005            0.996%                     0.01 / day
  100         0.999^100  = 0.90479            9.521%                     0.1  / day
  1000        0.999^1000 = 0.36770           63.230%                     1.0  / day
  10000       0.999^10000= 0.000045          99.995%                    10.0  / day
```

Read the last two rows. At 1000 machines you are already more likely than not to be operating
with something broken at any given moment. At 10000 machines the probability of a clean day is
about 1 in 22000 — you will see roughly 10 failures per day, every day, forever. Nothing about
the individual machine got worse; only `N` changed. This is precisely why the chapter's engineering
stance is "be pessimistic, assume faults" rather than "buy better hardware."

**Why independence is the load-bearing assumption.** The `^N` only holds if failures don't
correlate. In reality they do — a shared rack, power supply, switch, or bad kernel rollout takes
out many machines at once — so the real distribution is far more clustered than this formula
predicts. That makes the result *optimistic*, not pessimistic: real fleets see fewer quiet days
than the arithmetic above suggests, not more. The chapter's own citation of a medium-sized-
datacenter network-fault study (Gill, Jain & Nagappan, SIGCOMM 2011) makes the same point
directly — network faults are common enough, in aggregate, to be a normal operating condition
rather than a rare exception, and they cluster in exactly the correlated way this formula ignores.

### Detecting faults and timeouts

Many systems need to detect failed nodes (load balancers stop routing to dead servers; a new
leader must be elected when the old one dies). But there's **no perfect failure detector**. A long
timeout means a real failure is detected slowly (long downtime); a short timeout detects faster but
risks **false positives** — declaring a node dead when it was merely slow (a GC pause, a transient
network blip), which can be worse: actions taken by the "dead" node may still complete, work gets
duplicated, and prematurely shifting load to other nodes can **cascade** the failure. The "right"
timeout can't be a fixed constant; jitter and load make latency unpredictable, so systems often
measure response-time distributions and adapt (e.g. Phi Accrual failure detectors).

#### Decoding the timeout choice

If the network guaranteed a maximum one-way delay `d` and the remote node guaranteed a maximum
processing time `r`, then the shortest safe timeout would be:

```
T = 2d + r
```

**Read it like this.** "Wait for the request to get there, for the node to do the work, and for
the reply to come back — and only after all three could plausibly have finished are you entitled
to conclude the node is dead."

The `2d` is there because the message crosses the network *twice*: once outbound, once inbound.
Drop one `d` and you are timing out while the reply is still in flight — the false positive the
chapter warns about.

| Symbol | What it is |
|--------|------------|
| `d` | Maximum one-way network delay for a packet to arrive |
| `r` | Maximum time the remote node needs to process the request |
| `2d` | Round trip: one `d` out, one `d` back |
| `T` | The timeout — how long you wait before declaring the node dead |

**Walk one example.** Same node, three different assumptions about what "maximum" means:

```
  assumption                     d        r      T = 2d + r    what it buys you
  median intra-DC                1 ms     1 ms      3 ms       detects fast, fires constantly
  p99 intra-DC                  10 ms     5 ms     25 ms       reasonable steady-state guess
  p99.9 with a slow node       100 ms     5 ms    205 ms       safe, but 200 ms of blind waiting
  after a 1 s stop-the-world GC pause on the remote node, ALL THREE fire falsely
```

The last line is the whole problem. Section 8.3's process pauses are unbounded, so no finite `T`
is actually safe — `d` and `r` have no true maximum in an asynchronous network. `T = 2d + r` is a
formula for a guarantee you do not have, which is why the chapter concludes the right timeout
cannot be a fixed constant.

**What a false positive actually costs.** Declaring a healthy node dead does not just waste a
detection; it moves that node's traffic onto its peers. In a 10-node cluster, evicting one node
raises every survivor's load by `1/(10-1)` = 11.11%. In a 100-node cluster the same eviction costs
each survivor only `1/99` = 1.01%. Small clusters with aggressive timeouts are therefore the
cascade risk: an 11% load bump can push the next node past *its* timeout threshold, which evicts
it, which bumps the remainder by `1/8` = 12.5%, and the cluster unravels one false positive at a
time.

### Synchronous versus asynchronous networks

Why can't networks just guarantee bounded latency like the (old) telephone network? A circuit-
switched phone call reserves a fixed slice of bandwidth end-to-end (**synchronous**, bounded
delay). Datacenter networks use **packet switching** because it's optimized for **bursty** traffic
(file transfers, web requests) where reserving fixed bandwidth would waste capacity — at the cost
of *unbounded* delay from queueing when links/switches/receivers are busy. **Queueing is the main
cause of variable network delay.** TCP and friends add congestion control and retransmission,
which improves reliability but adds yet more variable delay. Bounded-delay networks are possible
but uneconomical, so we live with asynchronous, best-effort networks and design around them.

## 8.3 Unreliable Clocks

Time is used for two very different things, and conflating them causes bugs:

- **Time-of-day clocks** (wall-clock, e.g. `System.currentTimeMillis`) return the date/time vs an
  epoch, are synchronized by **NTP**, and can **jump backward or forward** (when NTP corrects a
  drifted clock, or on a leap second). **Useless for measuring durations or ordering events.**
- **Monotonic clocks** (e.g. `System.nanoTime`) only ever go forward and are for measuring
  *elapsed* time (durations, timeouts). Their absolute value is meaningless, but the difference
  between two readings is reliable on one machine.

### Clock synchronization and accuracy

NTP-synchronized clocks are far less accurate than people assume: network round-trip variability,
drift (a quartz clock drifts ~17 seconds/day at 200 ppm), occasional large NTP jumps, leap-second
mishandling (the 2012 leap second crashed many systems), and untrusted device clocks all mean wall
clocks across nodes can disagree by **tens of milliseconds, sometimes much more**. So you cannot
assume two machines' clocks agree to better than that.

#### Decoding "200 ppm"

`ppm` means *parts per million*, so a 200 ppm quartz oscillator is simply a clock that gains or
loses 200 microseconds for every second of real time:

```
drift = ppm x 10^-6 x elapsed_time
```

**In plain terms.** "The clock is wrong by a fixed *fraction* of however long it has been running,
so the error is invisible over a second and enormous over a day."

| Symbol | What it is |
|--------|------------|
| `ppm` | Parts per million — the oscillator's rated frequency error, 200 for commodity quartz |
| `10^-6` | Converts parts-per-million into a plain fraction: 200 ppm = 0.0002 |
| `elapsed_time` | How long since the clock was last corrected, *not* since the machine booted |
| `drift` | Accumulated error, in the same unit as `elapsed_time` |

**Walk one example.** Push 200 ppm through the timescales that matter:

```
  elapsed since last NTP correction     drift = 0.0002 x elapsed
    1 second                               0.2      ms
    1 minute      (60 s)                  12.0      ms
    1 hour        (3600 s)               720.0      ms   (0.72 s)
    1 day         (86400 s)            17280.0      ms   (17.28 s)
```

That bottom row is the book's "~17 seconds/day" figure, reproduced exactly. Note what the middle
rows say, though: the number that matters operationally is not the daily drift but the drift
*between NTP corrections*. Resync every 60 s and your worst-case skew is 12 ms; let a machine go
10 minutes without a successful NTP poll (a blocked port, a dead upstream server) and it is
already 120 ms off.


### Relying on synchronized clocks

The danger: **last-write-wins (LWW)** conflict resolution orders writes by timestamp, but if the
node with the *behind* clock writes "after" the node with the *ahead* clock, the later write gets a
smaller timestamp and is **silently discarded** — data loss that's invisible and unattributable.
Timestamps also can't reliably order causally related events across nodes. **Confidence intervals**
are the honest model: a clock reading isn't a point but a *range* (e.g. "now is between t−5ms and
t+5ms"). Google **Spanner** exploits this with **TrueTime** (GPS + atomic clocks giving a known,
narrow uncertainty interval) and *waits out the uncertainty* — it deliberately sleeps for the width
of the interval before committing, so that two transactions' intervals never overlap, giving
globally consistent ordering. Most systems lack such bounded clocks and must not trust timestamps
for correctness.

#### Why drift breaks last-write-wins

**What the formula is telling you.** Two writes can only be ordered by timestamp if the gap
between them is larger than the clocks' possible disagreement. State that as an inequality:

```
ordering is trustworthy only when    (t2 - t1)  >  skew
```

`t2 - t1` is the real-time gap between the two writes; `skew` is the maximum the two nodes' clocks
can disagree — the drift figure above, or the "tens of milliseconds" the section quotes for
NTP-synced machines. When the gap is smaller than the skew, the timestamps can come out in either
order, and LWW will silently keep the wrong one.

**Walk one example.** Node A's clock runs 30 ms ahead of node B's. Both write to the same key,
and B's write genuinely happens *later* in real time:

```
  real-time gap    A's timestamp    B's timestamp    LWW keeps    correct?
     1 ms          T + 30           T +  1           A            NO  - B's later write is lost
     5 ms          T + 30           T +  5           A            NO  - B's later write is lost
    10 ms          T + 30           T + 10           A            NO  - B's later write is lost
    50 ms          T + 30           T + 50           B            yes - gap exceeded the skew
   100 ms          T + 30           T + 100          B            yes - gap exceeded the skew
```

Every row where the gap is under 30 ms discards a write that actually happened later, and nothing
anywhere logs an error: the row simply holds the older value. That is the chapter's "silently
discarded, invisible and unattributable" data loss, made arithmetic. Note that a *faster* network
makes this worse, not better — the quicker two clients can write to the same key, the more of
their writes fall inside the skew window.

#### Decoding TrueTime and commit-wait

Spanner's answer is to stop pretending a clock reading is a point. TrueTime returns an interval,
and the commit rule follows directly:

```
TT.now() = [earliest, latest]        interval width  w = latest - earliest
commit rule: pick timestamp = latest, then sleep until real time is past latest
```

**Put simply.** "If you don't know exactly what time it is, wait until you know the moment has
definitely passed — then no later transaction can possibly claim an earlier timestamp."

| Symbol | What it is |
|--------|------------|
| `earliest` | Lower bound: real time is certainly not before this |
| `latest` | Upper bound: real time is certainly not after this |
| `w` | Width of the uncertainty interval — how badly the clock is unsure |
| commit-wait | Deliberate sleep of `w` before releasing locks, so intervals cannot overlap |

**Walk one example.** The wait is pure latency, and it caps how fast one row can be rewritten:

```
  interval width w    commit-wait per txn    max serial commits/s on one row = 1000 / w
      1 ms                 1 ms                  1000.00
     10 ms                10 ms                   100.00
    100 ms               100 ms                    10.00
```

This is why Spanner spends money on GPS receivers and atomic clocks in every datacenter: they are
not there for accuracy as such, they are there to shrink `w`. Halving `w` doubles the achievable
commit rate. Run the same protocol on plain NTP, where the honest interval is the "tens of
milliseconds" quoted above, and you would be sleeping tens of milliseconds on every commit — which
is exactly why the chapter says most systems lack bounded clocks and must not trust timestamps for
correctness.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    A(["transaction ready<br/>to commit"]) --> B["read TrueTime interval<br/>earliest to latest bound"]
    B --> C{"now past<br/>latest bound?"}
    C -->|"not yet"| D(sleep until<br/>uncertainty passes)
    D --> C
    C -->|"yes"| E(commit with<br/>timestamp = latest)
    E --> F(["next transaction<br/>starts strictly after"])
    class A io
    class B mathOp
    class C mathOp
    class D frozen
    class E train
    class F req
```

Caption: TrueTime turns clock uncertainty into a correctness mechanism — Spanner deliberately sleeps out the interval width before committing, so no later transaction's interval can overlap this one's, giving globally consistent ordering without a perfectly synchronized clock.

### Process pauses

Even ignoring clocks, a process can **pause for an arbitrary, unbounded time** and not know it
happened: a **stop-the-world garbage collection** pause (sometimes seconds, even minutes), a
virtual machine being **suspended/live-migrated**, the OS context-switching the thread out, disk I/O
or page faults (swapping) blocking unexpectedly, `SIGSTOP`, etc. The danger scenario: a leader holds
a **lease** ("I'm leader until time T"), checks "do I still have the lease? yes," then a GC pause
freezes it past T; meanwhile the cluster elected a new leader, but the paused node wakes up still
*believing* it's leader and writes — corrupting data.

```mermaid
sequenceDiagram
    participant A as Old leader A
    participant B as Cluster

    Note over A: t=0 — holds lease until t=10,<br/>checks it, believes it can write
    A->>A: stop-the-world GC pause begins
    Note over A: t=1 — frozen, the pause is unbounded
    B->>B: sees A silent past its lease deadline
    B-->>B: elects a new leader, Node B
    Note over A: t=12 — A wakes, still thinks t≈1,<br/>still believes it holds the lease
    A->>B: issues a write with its stale belief
    Note over A,B: two leaders write ⇒ corruption.<br/>Fix — fencing tokens, Section 8.4
```

Caption: a GC pause freezes Node A's own clock while the cluster's clock keeps running; A wakes believing almost no time passed and that it still holds the lease, but a new leader was already elected — the collision that fencing tokens (Section 8.4) prevent.

### Limiting the impact of garbage collection

The chapter doesn't leave this as a dead end — several operational techniques limit how much
damage a GC pause can do, even though none of them make a pause's *timing* actually predictable:

- **Treat an upcoming GC pause like a brief, planned outage of that node.** If the runtime can
  warn the application in advance that a node will soon need to collect, that node can stop
  accepting new requests and, critically, hand off any role it's holding — including leadership,
  proactively, before its lease would otherwise expire — turning what would be an unplanned freeze
  into a controlled handoff the rest of the cluster never has to detect as a failure.
- **Use the garbage collector only for short-lived objects, and restart processes periodically.**
  A full stop-the-world collection is mainly needed to reclaim long-lived objects that have
  accumulated in the old generation; some systems deliberately restart processes on a schedule,
  before the old generation has a chance to build up much garbage, trading a planned, predictable
  restart for an unplanned, unpredictable pause later.
- **Monitor and warn on approaching pauses.** Tracking the rate at which objects are being
  promoted into the old generation lets an operator see a large collection coming and shift
  traffic away from that node in advance, rather than discovering the pause only once it hits.

None of this makes garbage collection safe to reason about formally — it only reduces how often an
unbounded pause actually surprises the rest of the cluster. Systems with genuinely hard real-time
requirements (aircraft avionics, robotics, industrial control) instead use languages and runtimes
engineered for bounded worst-case response times, at a substantial cost in development effort and
flexibility: a **response-time guarantee** has to be established through exhaustive testing and
static analysis of the code's execution paths, not simply assumed. That cost is exactly why
general-purpose application servers rarely attempt a real-time guarantee and instead manage GC
pauses defensively with the techniques above.

## 8.4 Knowledge, Truth, and Lies

### The truth is defined by the majority

A node cannot trust its own view of the world; it can only know what it learns via the network.
Worse, a node may be **wrongly declared dead** (after a pause) while it still thinks it's healthy,
or a single node may declare itself leader when the majority disagrees. So distributed systems rely
on a **quorum / majority**: decisions require agreement from a majority of nodes, so that even if
one node (or a minority) is faulty or out of touch, the system has a single authoritative version of
truth. A node must defer to the majority and stop acting unilaterally.

**Fencing tokens.** The defense against the GC-pause/lease problem: every time the lock/lease
service grants the lock, it includes a **monotonically increasing number** (the fencing token). A
node includes its token with every write to the protected resource; the resource **rejects any write
with a token lower than the highest it has already seen**. So when the paused old leader wakes and
writes with its stale (lower) token, the storage rejects it — the new leader's higher token wins.
This turns "I believe I hold the lock" into an enforceable, checkable guarantee.

```mermaid
sequenceDiagram
    participant L as Lock Service
    participant O as Old Leader
    participant N as New Leader
    participant S as Storage

    L->>O: grants token 33
    Note over O: pauses right after receiving it
    L->>N: grants token 34
    O->>S: write with token 33
    S-->>O: highest seen is 34 ⇒ REJECT 33 ✗
    N->>S: write with token 34
    S-->>N: 34 is highest so far ⇒ ACCEPT ✓
```

Caption: the lock service hands out monotonically increasing tokens; storage — not the client — enforces the rule, rejecting any write whose token is lower than the highest it has already accepted, so the paused old leader's stale token 33 loses to the new leader's token 34.

### Byzantine faults

So far we assumed nodes are honest but may be slow, crash, or be unreachable (the **crash-stop /
crash-recovery** model). A **Byzantine fault** is worse: a node behaves **arbitrarily** —
maliciously lying, sending corrupted or contradictory messages, deliberately deceiving other nodes.
A system that tolerates this is **Byzantine fault tolerant (BFT)**. BFT matters in adversarial,
trustless settings — aerospace (radiation flipping bits), and notably **blockchains** with no
central authority — and generally requires more than two-thirds of nodes to be honest. But for a
typical datacenter where you control all nodes, **the cost of BFT is usually not worth it**;
Kleppmann argues most systems should instead defend against non-malicious corruption (checksums,
input validation) and assume honest-but-faulty nodes.

### System models and reality

To prove a distributed algorithm correct you define a **system model** — your assumptions about
timing and faults:

- **Timing models:** *synchronous* (bounded delay/clock-drift/pauses — unrealistic),
  *partially synchronous* (mostly bounded but occasionally not — the realistic and common model),
  *asynchronous* (no timing assumptions at all — very restrictive, can't even use timeouts).
- **Node fault models:** *crash-stop* (a node fails by crashing and never returns), *crash-recovery*
  (a node may crash and come back, possibly losing in-memory state but keeping stable storage),
  *Byzantine* (arbitrary/malicious).

Correctness is stated via **safety** ("nothing bad happens" — e.g. no two leaders, no duplicate
fencing token) and **liveness** ("something good eventually happens" — e.g. a request eventually
gets a response). Algorithms typically must guarantee **safety always** (even when timing
assumptions are violated) while guaranteeing **liveness only under certain conditions** (e.g. only
while a majority is reachable). The model is a simplification — reality has edge cases the model
ignores — but it's an indispensable tool for reasoning, as long as you remember it's an abstraction.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    A(["algorithm running"]) --> B{"majority of nodes<br/>reachable?"}
    B -->|"majority up"| C(safety holds)
    B -->|"majority up"| D(liveness holds<br/>progress is made)
    B -->|"partitioned"| E(safety still holds)
    B -->|"partitioned"| F(liveness suspended<br/>no progress, no corruption)
    class A io
    class B mathOp
    class C train
    class D train
    class E train
    class F frozen
```

Caption: safety ("nothing bad happens") holds unconditionally, even mid-partition, while liveness ("something good eventually happens") is only guaranteed while a majority of nodes is reachable — under partition, progress simply pauses rather than the system doing anything unsafe.

---

## Visual Intuition

```mermaid
sequenceDiagram
    participant A as Node A
    participant B as Node B

    A->>B: sends request
    Note over A,B: silence — timeout T elapses
    alt 1 — request lost in network
        Note over B: B never saw it
    else 2 — B crashed before handling it
        Note over B: truly dead
    else 3 — B alive but slow, GC pause or busy queue
        Note over B: will reply later
    else 4 — B handled it, reply was lost
        Note over A: it actually succeeded
    else 5 — B handled it, reply is delayed
        Note over A: success, reply is just coming
    end
    Note over A,B: one timeout collapses 5 different<br/>worlds into a single guess — assume failed
```

Caption: after silence, Node A cannot tell which of five very different realities occurred — including two where B actually succeeded — so the timeout can only ever be an educated guess, never a fact.

```mermaid
xychart-beta
    title "How Bounded Is Delay Across Timing Models"
    x-axis [Synchronous, "Partially Synchronous", Asynchronous]
    y-axis "delay unpredictability, relative scale" 0 --> 10
    bar [2, 5, 10]
```

Caption: synchronous assumes a near-zero delay bound (unrealistic); asynchronous assumes no bound at all (unusable — no timeout is even possible); real networks sit in between, which is why algorithms are designed for the partially synchronous model.

Caption: the chapter's spine — you can never *observe* truth directly (timeouts are guesses,
clocks lie, processes pause), so correctness comes from majorities + fencing tokens + algorithms
proven safe under a partially-synchronous, crash-recovery model.

---

## Key Concepts Glossary

- **Partial failure** — some components fail while others work; nondeterministic.
- **Shared-nothing** — nodes share no memory/disk; communicate only by messages.
- **Asynchronous packet network** — best-effort network with unbounded delay (the internet).
- **Network partition (netsplit)** — network cuts off some nodes from others.
- **Timeout** — waiting then assuming failure; the only (imperfect) failure detector.
- **False positive (failure detection)** — declaring a live-but-slow node dead.
- **Packet switching vs circuit switching** — bursty best-effort vs reserved bounded bandwidth.
- **Queueing** — main cause of variable network delay.
- **Time-of-day clock** — wall-clock; NTP-synced; can jump; bad for ordering/durations.
- **Monotonic clock** — only advances; for measuring elapsed time; absolute value meaningless.
- **NTP** — Network Time Protocol; syncs wall clocks (limited accuracy).
- **Clock drift / skew** — clocks running fast/slow; disagreement across nodes.
- **Confidence interval (clock)** — a clock reading as a range, not a point.
- **TrueTime / Spanner** — bounded-uncertainty clock; wait out the interval for ordering.
- **Last-write-wins (LWW)** — timestamp-ordered conflict resolution (clock-dependent, lossy).
- **Process pause** — unbounded freeze (GC, VM migration, swap, SIGSTOP).
- **Chaos Monkey** — Netflix's tool that randomly kills processes/machines in production to force
  fault tolerance to be continuously exercised, not merely assumed.
- **Response-time guarantee** — a bounded worst-case latency, established by testing and static
  analysis (hard real-time systems), not offered by general-purpose GC'd runtimes.
- **Lease** — time-limited grant of a role (e.g. leadership) that must be renewed.
- **Quorum / majority** — truth defined by agreement of more than half the nodes.
- **Fencing token** — monotonically increasing number with a lock; storage rejects stale tokens.
- **Byzantine fault** — a node behaving arbitrarily/maliciously.
- **Byzantine fault tolerance (BFT)** — tolerating arbitrary node behavior (needs >2/3 honest).
- **Crash-stop / crash-recovery / Byzantine** — node fault models.
- **Synchronous / partially synchronous / asynchronous** — timing models.
- **Safety vs liveness** — "nothing bad happens" vs "something good eventually happens."

---

## Tradeoffs & Decision Tables

| | Time-of-day clock | Monotonic clock |
|---|---|---|
| Goes backward? | Yes (NTP jumps, leap seconds) | Never |
| Use for | Timestamps (with caution) | Durations, timeouts |
| Comparable across nodes? | Only roughly (NTP, ±tens of ms) | No (absolute value meaningless) |

| Timeout choice | Pro | Con |
|----------------|-----|-----|
| Long | Few false positives | Slow failure detection, long downtime |
| Short | Fast detection | False positives → duplicated work, cascades |
| Adaptive (Phi Accrual) | Tracks real latency distribution | More complex |

| Fault model | Assumption | Example |
|-------------|-----------|---------|
| Crash-stop | Node fails then never returns | Simplest model |
| Crash-recovery | Node may return, stable storage survives | Most real databases |
| Byzantine | Arbitrary/malicious behavior | Aerospace, blockchains |

---

## Common Pitfalls / War Stories

- **Trusting wall-clock timestamps for ordering / LWW.** Clock skew means a write from a
  slightly-behind node gets a smaller timestamp and is silently discarded even though it happened
  later — invisible data loss. Don't order events by `currentTimeMillis` across nodes; use logical
  clocks/version vectors, or a TrueTime-style bounded clock if you truly need wall-clock ordering.
- **The "I checked the lease, then wrote" race.** A leader verifies it holds a lease, then a GC
  pause or VM migration freezes it past the lease expiry; it wakes and writes as a deposed leader
  while a new leader is active — split-brain corruption. The fix is fencing tokens enforced by the
  *storage*, not the client's belief.
- **Setting timeouts too aggressively.** Short timeouts under transient slowness mark healthy nodes
  dead, redistribute their load onto already-busy nodes, and cascade into a wider outage. Tune
  timeouts against measured latency distributions, not a hopeful constant.
- **Measuring durations with a time-of-day clock.** If NTP steps the wall clock backward mid-
  measurement, your "elapsed time" goes negative or huge — breaking timeouts and rate limiters. Use
  a monotonic clock for any duration.
- **Assuming a single datacenter network "doesn't partition."** Studies show frequent intra-DC
  network faults; code that silently assumes the network never splits will lose data or split-brain
  when it inevitably does. Test partitions explicitly (Jepsen-style fault injection).
- **Paying for Byzantine fault tolerance you don't need.** Full BFT is complex and slow; in a
  datacenter you control, honest-but-faulty (crash-recovery) plus checksums and input validation is
  the right model — reserve BFT for genuinely adversarial, trustless settings.

---

## Real-World Systems Referenced

TCP/IP and Ethernet (asynchronous packet networks), the telephone network/ISDN (circuit switching),
NTP, Google Spanner / TrueTime (GPS + atomic clocks), the 2012 leap-second outages, JVM/HotSpot
stop-the-world GC, VMware live migration, ZooKeeper/Chubby (leases, fencing), Jepsen (partition
testing), aerospace flight control and blockchains (Byzantine fault tolerance).

---

## Summary

Distributed systems are defined by **partial, nondeterministic failure** — and to build reliable
systems on top you must be relentlessly pessimistic. **Networks** are asynchronous and best-effort:
messages may be lost, delayed, or reordered, queueing causes unbounded variable delay, and a
**timeout** is the only failure detector — yet it can never distinguish a dead node from a slow one.
**Clocks** lie: time-of-day clocks (NTP) jump and disagree across nodes by tens of milliseconds, so
ordering events or doing last-write-wins by wall-clock silently loses data; use monotonic clocks for
durations and confidence intervals (à la Spanner's TrueTime) when you truly need bounded ordering.
**Process pauses** (GC, VM migration) can freeze a node for seconds, so a node can never trust that
"I just checked I'm the leader" is still true. Therefore **truth is defined by a majority**, not any
single node, and **fencing tokens** let storage reject writes from a node that wrongly believes it
still holds a lock. Most datacenter systems assume honest-but-faulty nodes (crash-recovery) rather
than paying for **Byzantine** fault tolerance, and prove correctness against a **partially
synchronous** model using **safety** (always) and **liveness** (under good conditions) properties.

---

## Interview Questions

**Q: Why is a timeout fundamentally unable to distinguish a failed node from a slow one?**
**Short:** A timeout can't tell node death from slowness because silence has many possible causes.
Because over an asynchronous network, the absence of a reply is consistent with many different realities: the request was lost, the node crashed, the node is alive but slow (a GC pause or a busy queue), the reply was lost, or the reply is merely delayed. The timeout forces a single binary decision — "assume failed" — onto these very different situations, so it will sometimes be wrong. There's no length of timeout that eliminates this ambiguity, only one that trades slow detection against false positives.

**Q: What is partial failure, and why does it make distributed systems harder than single machines?**
**Short:** Partial failure is when some components fail while others keep working, and you often can't tell which.
Partial failure is when some components of a system fail while others keep working, and crucially you often can't tell which — and the same operation may succeed sometimes and fail other times nondeterministically. A single machine is mostly deterministic: it works or it cleanly crashes. Distributed systems remove that certainty, so you can't assume an operation either fully happened or fully didn't; you must design every protocol to cope with "I don't know whether that succeeded," which is the root of most distributed-systems complexity.

**Q: What is the difference between a time-of-day clock and a monotonic clock, and what is each for?**
**Short:** Time-of-day clocks can jump; monotonic clocks only measure elapsed time reliably.
A time-of-day (wall-clock) clock reports the current date and time relative to an epoch and is synchronized by NTP, but it can jump forward or backward when NTP corrects drift or on a leap second, making it unsuitable for measuring elapsed time or ordering events. A monotonic clock only ever moves forward and is meant for measuring durations and timeouts; its absolute value is meaningless, but the difference between two readings on the same machine is reliable. Using a wall clock to measure a duration is a classic bug because it can go backward mid-measurement.

**Q: Why is using last-write-wins with wall-clock timestamps dangerous across nodes?**
**Short:** Wall-clock timestamps can be skewed across nodes, so last-write-wins can silently discard a genuinely later write whose clock ran behind.
Because clocks on different nodes disagree (NTP accuracy is only tens of milliseconds at best), so a write that genuinely happened *later* can receive a *smaller* timestamp if it came from a node whose clock is behind. Last-write-wins then keeps the write with the larger timestamp and silently discards the other, losing data that was actually the most recent — and the loss is invisible and unattributable. Ordering causally related events by wall clock across nodes is unreliable; logical clocks or bounded-uncertainty clocks are needed instead.

**Q: Explain the GC-pause-and-lease problem and how fencing tokens solve it.**
**Short:** Fencing tokens make storage reject a paused leader's stale writes after it wakes.
A leader checks that it still holds a time-limited lease and decides to write, but then a stop-the-world GC pause (or VM migration) freezes it past the lease expiry; meanwhile the cluster elects a new leader, and the old node wakes still believing it's leader and issues a write — two leaders writing means corruption. Fencing tokens fix it: the lock service hands out a monotonically increasing token with each grant, every write carries its token, and the storage rejects any write whose token is lower than the highest it has seen — so the woken old leader's stale, lower token is refused.

**Q: Why is "truth defined by the majority" the foundation of distributed correctness?**
**Short:** No single node can reliably know the global state, so requiring majority agreement gives one authoritative truth even if some nodes are faulty.
Because no individual node can reliably know the global state — it may have been wrongly declared dead during a pause, or it may wrongly believe it's the leader — so trusting any single node's self-assessment is unsafe. Requiring a majority (quorum) to agree on decisions means that even if a minority of nodes are faulty, partitioned, or confused, there's exactly one authoritative version of truth, and a node out of touch with the majority must stop acting unilaterally. This majority principle underpins leader election and consensus in Chapter 9.

**Q: What causes variable delay in packet-switched networks, and why don't we just use bounded-delay networks?**
**Short:** Queueing at busy links and switches causes variable delay, and bounded-delay circuit switching is too uneconomical for bursty traffic.
The main cause is queueing: when a network link, switch, or receiver is busy, packets wait in queues for an unpredictable time, and TCP's retransmission and congestion control add further variable delay. Packet switching is used because it's optimized for bursty traffic like web requests and file transfers, where it would be wasteful to reserve a fixed slice of bandwidth end-to-end as circuit-switched networks (the old telephone system) do. Bounded-delay networks are technically possible but uneconomical, so datacenters accept asynchronous, best-effort networks and engineer around the variability.

**Q: What is a process pause, and why can't a node detect that it was paused?**
**Short:** A process pause is an unbounded freeze a node cannot perceive from inside itself.
A process pause is an unbounded freeze of execution — a stop-the-world garbage collection (sometimes seconds), the OS suspending or live-migrating the VM, the thread being descheduled, blocking on disk I/O or a page fault, or a SIGSTOP. The node can't detect it because, from its own perspective, no time passed: it resumes exactly where it left off, unaware that the wall clock advanced and the rest of the cluster moved on (possibly electing a new leader). This is why a node can never trust that a fact it verified a moment ago is still true.

**Q: What is a network partition, and what's the right way to deal with one?**
**Short:** A network partition cuts communication between node groups; the right response is to deliberately decide and test behavior under it, not ignore it.
A network partition (netsplit) is when the network is otherwise functioning but communication between some sets of nodes is cut off, so each side sees the other as unreachable. The right approach isn't necessarily to keep operating fully on both sides (that risks split-brain), but to *know and deliberately decide* how your system behaves under a partition — and to test that behavior with fault injection (Jepsen-style). Pretending partitions won't happen leads to silent data loss or two-leaders corruption when they inevitably do.

**Q: What is a Byzantine fault, and when is it worth defending against?**
**Short:** A Byzantine fault is a node lying or behaving arbitrarily rather than crashing, worth defending against only in adversarial or trustless settings.
A Byzantine fault is a node behaving arbitrarily — lying, sending corrupted or contradictory messages, or actively trying to deceive others — as opposed to merely crashing or being slow. Byzantine fault tolerance is worth the cost in adversarial or trustless settings: aerospace systems where radiation can flip bits, and blockchains where mutually distrusting parties have no central authority (typically requiring more than two-thirds honest nodes). In a normal datacenter where you control all the nodes, full BFT is usually too expensive; you instead assume honest-but-faulty nodes and defend against accidental corruption with checksums and validation.

**Q: Define safety and liveness, and explain the typical guarantee an algorithm makes about each.**
**Short:** Safety means nothing bad ever happens and must always hold; liveness means something good eventually happens and holds only under conditions.
Safety means "nothing bad ever happens" — for example, no two nodes are leader at once, or no fencing token is issued twice; once violated, a safety property can't be undone. Liveness means "something good eventually happens" — for example, a request eventually receives a response. The typical design goal is to guarantee safety *always*, even when timing assumptions break down (network slow, clocks off), while guaranteeing liveness only *under certain conditions*, such as while a majority of nodes are reachable — because you can't promise progress during an indefinite partition.

**Q: What are the three timing models, and which one reflects reality?**
**Short:** The synchronous, asynchronous, and partially synchronous models bound timing to different degrees, and partially synchronous reflects real networks.
The synchronous model assumes bounded network delay, bounded clock drift, and bounded process pauses — clean but unrealistic. The asynchronous model assumes no timing guarantees at all and can't even use timeouts — very restrictive and overly pessimistic. The partially synchronous model assumes the system behaves synchronously *most* of the time but occasionally exceeds the bounds — and this is the realistic, commonly used model for designing real distributed algorithms, because it captures networks that are usually fine but sometimes spike.

**Q: What are the crash-stop, crash-recovery, and Byzantine node models?**
**Short:** Crash-stop nodes never restart after failing, crash-recovery nodes restart and reload persisted state, and Byzantine nodes may act arbitrarily.
Crash-stop assumes a node fails only by crashing and then never comes back — the simplest model. Crash-recovery assumes a node may crash and later restart, losing its in-memory state but retaining data on stable storage — the model that matches most real databases, since servers do reboot. Byzantine assumes nodes may behave arbitrarily or maliciously. The model you choose determines what your algorithm must tolerate; most practical systems target crash-recovery with non-Byzantine assumptions.

**Q: How does Google Spanner's TrueTime use clock uncertainty instead of pretending it away?**
**Short:** Spanner's TrueTime reports time as a bounded uncertainty interval and waits out that interval before committing, to order transactions correctly.
TrueTime represents the current time not as a single value but as an interval `[earliest, latest]` with a known, narrow bound on uncertainty, achieved using GPS receivers and atomic clocks in each datacenter. To order transactions consistently, Spanner deliberately *waits out* the uncertainty: after a transaction gets its timestamp, it sleeps for the width of the interval before committing, guaranteeing that any later transaction's interval starts after this one's ended. This converts the unavoidable clock uncertainty into a correctness mechanism rather than a hidden source of bugs.

**Q: Why does the book advocate a "pessimistic and paranoid" engineering mindset for distributed systems?**
**Short:** Kleppmann urges assuming networks, clocks, and processes will all fail eventually.
Because the building blocks are fundamentally unreliable — networks drop and delay messages, clocks drift and jump, processes pause arbitrarily, and nodes can't directly observe each other — so anything that can go wrong eventually will, often in combinations you didn't anticipate. Optimistic assumptions ("the network is fast," "clocks agree," "I'm still the leader") become silent data-corruption bugs under rare-but-inevitable conditions. The reliable approach is to assume faults, design protocols that stay *safe* under them, and deliberately inject faults to verify the system survives.

**Q: Why is detecting a failed node with too short a timeout sometimes worse than a slow detection?**
**Short:** A too-short timeout false-flags a merely slow node as dead, duplicating its work and overloading other nodes, which can cascade into an outage.
Because a short timeout produces false positives: a node that's merely slow (a GC pause, a transient network blip) gets declared dead while it's actually still doing work. The system then duplicates that work elsewhere, may let the "dead" node's in-flight actions still take effect, and redistributes its load onto other nodes that may already be near capacity — which can overload them, trigger more false-positive timeouts, and cascade into a system-wide outage. So aggressive failure detection can manufacture the very failure it was trying to handle.

**Q: What example does the chapter use to illustrate partial failure concretely?**
**Short:** A datacenter cable pulled by mistake cuts one machine off with nothing else changed.
A technician unplugs the wrong network cable in a datacenter, and one machine suddenly can't reach any of the others — nothing about that machine's own hardware or software changed, yet to its neighbors it has simply vanished. The chapter uses this to contrast a single computer, where a comparable fault usually either has no visible effect or cleanly crashes the whole machine, with a distributed system, where any subset of nodes or links can fail while the rest keep working and no single node can necessarily tell which ones did.

**Q: Why does the chapter hold up Netflix's Chaos Monkey as the logical endpoint of "assume faults will happen"?**
**Short:** Chaos Monkey makes failure routine instead of hoped-to-be-rare, forcing real tolerance.
Rather than trying to eliminate every possible fault, which is impossible at the scale a large distributed system runs at, the productive response is to enumerate a wide range of faults — even unlikely ones — and deliberately trigger them to see how the system actually behaves. Chaos Monkey does exactly this in production: by randomly killing processes and machines, it turns node failure from a rare, dreaded event into a routine, expected part of operating the system, which forces engineers to build and continuously verify genuine fault tolerance rather than merely assume it.

**Q: What techniques limit the practical impact of a GC pause, short of eliminating it?**
**Short:** Planned handoff before a pause, periodic restarts, and early-warning monitoring all help.
The chapter names three: treating an imminent GC pause as a brief planned outage, so a node hands off any role (including leadership) before the pause hits rather than freezing mid-duty; restarting processes periodically before their old generation accumulates enough long-lived garbage to need a full stop-the-world collection, trading an unplanned pause for a scheduled restart; and monitoring the rate objects are promoted to the old generation so operators can see a large pause coming and shift traffic away in advance. None of these make a pause's timing actually predictable — they only reduce how often it surprises the rest of the cluster.

**Q: Why do general-purpose GC'd runtimes rarely offer a response-time guarantee?**
**Short:** A response-time guarantee needs exhaustive testing and static analysis GC'd runtimes skip.
A genuine response-time guarantee — a bounded worst-case latency — has to be established through exhaustive testing and static analysis of a program's execution paths, the way hard real-time systems in aircraft avionics or industrial control are certified. General-purpose application servers running on garbage-collected runtimes don't do this work because of its cost in development effort and flexibility, so they manage GC pauses defensively instead (proactive handoff, scheduled restarts, monitoring) rather than eliminating the unpredictability outright.

---

## Cross-links in this repo

- [hld/ — CAP theorem and partition behavior in the interview framework](../../../hld/README.md)
- [database/consistency_models_and_consensus/ — fencing tokens, leader election, quorums](../../../database/consistency_models_and_consensus/consistency_models_and_consensus.md)
- [database/replication_and_high_availability/ — split-brain, failover detection in practice](../../../database/replication_and_high_availability/replication_and_high_availability.md)
- [java/concurrency/ — JVM stop-the-world GC pauses (a real process-pause source)](../../../java/concurrency/concurrency.md)

## Further Reading

- Kleppmann, DDIA Ch 8 — original text and references.
- Lamport, "Time, Clocks, and the Ordering of Events in a Distributed System," 1978 — why
  physical time can't order distributed events.
- Corbett et al., "Spanner: Google's Globally-Distributed Database," OSDI 2012 — TrueTime.
- The Jepsen analyses (jepsen.io) — empirical partition/fault testing of real databases.
