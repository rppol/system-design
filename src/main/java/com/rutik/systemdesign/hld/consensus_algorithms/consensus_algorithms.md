# Consensus Algorithms

## 1. Concept Overview

Consensus algorithms enable a cluster of distributed nodes to agree on a single value despite node failures and network partitions. They are the foundation of every distributed system that requires coordination: leader election, distributed locks, replicated state machines, and configuration stores.

When you run `kubectl apply`, elect a Kafka partition leader, acquire a distributed lock in Consul, or commit a row in CockroachDB, a consensus protocol is silently doing the work of making sure every surviving node agrees on the same outcome — and that the outcome, once committed, can never be silently reverted.

| Attribute | Value |
|-----------|-------|
| Category | Distributed Systems — Coordination |
| Related HLD Modules | `../cap_theorem/`, `../message_queues/`, `../database_sharding/` |
| Backend Deep-Dive | `../../backend/kafka_deep_dive/` (Kafka ISR), `../../database/consistency_models_and_consensus/` |
| Key Algorithms | Raft, Multi-Paxos, PBFT, ZAB |
| Production Systems | etcd, ZooKeeper, Consul, CockroachDB, Kafka |

Consensus is fundamentally about *agreement under uncertainty*. A node cannot tell the difference between a peer that has crashed and a peer whose network is slow. Consensus algorithms turn that uncertainty into a precise contract: a value, once committed by a quorum, is permanent — even across leader changes, crashes, and partitions.

For deterministic replicated state machines in an exchange (the sequencer, journal replay and failover models), see [Exchange Architecture and Determinism](../../fintech/exchange_architecture_and_determinism/exchange_architecture_and_determinism.md) in `fintech/`.

---

## 2. Intuition

**One-line analogy:** Consensus is like a committee that decides by majority vote: every member (node) may have partial information and some may be slow or absent, but once more than half agree, the decision stands, even if a few members are replaced later.

**Mental model:** The fundamental problem — given N nodes that can fail or be slow, how do we make a decision that at least a quorum (majority) agrees on, such that once committed, the decision is never rolled back even if some nodes crash and rejoin? Consensus algorithms formalize the guarantee that committed values are permanent.

**Why it matters:** etcd (Kubernetes config store), ZooKeeper (HDFS NameNode HA and HBase coordination), KRaft (Kafka 4.x controller quorum), Consul (service discovery), CockroachDB, and Kafka's ISR mechanism all rely on consensus. Without understanding consensus, you cannot reason about split-brain, leader election timeouts, quorum writes, or why distributed databases sacrifice availability during partitions.

**Key insight:** Safety (never returning an incorrect answer) is non-negotiable. Availability under partition is the tradeoff. Raft and Paxos stop accepting writes without a quorum, guaranteeing consistency at the cost of availability. A consensus system would rather refuse to make progress than make a decision two nodes might disagree about.

---

## 3. Core Principles

Consensus is defined by a small set of formal properties — three safety properties (never do the wrong thing) and one liveness property (eventually do something).

**Safety properties (must always hold):**
- **Agreement** — all non-faulty nodes decide the same value. No two correct nodes ever commit different values for the same slot.
- **Validity** — the decided value was actually proposed by some node. The system cannot fabricate a value out of thin air.
- **Integrity** — each node decides at most once. A committed slot is never re-decided to a different value.

**Liveness property (must eventually hold under reasonable conditions):**
- **Termination** — every non-faulty node eventually decides. The system does not hang forever.

**FLP Impossibility (Fischer, Lynch, Paterson, 1985):** In a fully asynchronous system, no deterministic consensus algorithm can guarantee *both* safety and liveness in the presence of even one faulty process. The reason: in an asynchronous system you cannot distinguish a crashed node from a slow one — any timeout could be a false positive. Practical systems circumvent FLP by assuming *partial synchrony* and using timeouts plus randomized leader election (Raft's randomized election timeout breaks symmetry without ever violating safety).

**Quorum — why majority (N/2 + 1)?** A quorum is the minimum number of nodes that must agree before an operation counts as committed. The majority threshold guarantees that *any two quorums overlap by at least one node*. That overlap node carries the committed state forward, so any future quorum (and any new leader formed from one) is guaranteed to know the last committed value. No committed decision can be lost.

```
N=3:  quorum = 2,  tolerates 1 failure
N=5:  quorum = 3,  tolerates 2 failures
N=7:  quorum = 4,  tolerates 3 failures
```

**In plain terms.** "Insist that every decision be witnessed by more than half the cluster, and no two decisions can ever be made behind each other's backs."

The overlap is the whole point. Two groups that each contain more than half of `N` cannot be disjoint — they must share at least one node, and that node remembers the last commit.

| Symbol | What it is |
|--------|------------|
| `N` | Total number of voting members in the cluster |
| `f` | Number of simultaneous failures you want to survive |
| `quorum` | `floor(N/2) + 1` — the smallest group that is strictly a majority |
| `N = 2f + 1` | The cluster size needed to tolerate `f` crashes and still form a quorum |
| overlap | `2 x quorum - N` — how many nodes any two quorums are forced to share |

**Walk one example.** A 5-node cluster, the standard control-plane sizing:

```
  N = 5
  quorum  = floor(5/2) + 1 = 2 + 1 = 3
  tolerate= N - quorum     = 5 - 3 = 2 failures

  overlap of any two quorums = 2 x 3 - 5 = 1 node

  Meaning: every pair of 3-node groups shares at least 1 member.
  That shared member saw the last committed entry, so a new leader
  elected by ANY quorum inherits it. Nothing committed can be lost.

  Now the even-sized trap, N = 4:
  quorum  = floor(4/2) + 1 = 2 + 1 = 3
  tolerate= 4 - 3 = 1 failure     <- same as N=3, one machine wasted
  a 2+2 split gives neither side 3 -> the whole cluster halts.
```

The result is why 3, 5, 7 are the only sizes you see in production: odd `N` buys a full extra failure per two nodes added, even `N` buys nothing.

**Term / Epoch numbers:** A monotonically increasing counter. In Raft, a node adds one each time it starts an election, so a term in which nobody wins ends with no leader. Any message carrying a *lower* term is from a stale leader and is rejected; any message with a *higher* term forces the receiver to step down. This single mechanism is what prevents two leaders from both committing.

---

## 4. Types / Architectures / Strategies

### 4.1 Paxos (Single-Decree Paxos)

The original consensus algorithm (Leslie Lamport, 1989). Single-decree Paxos agrees on *one* value.

- **Roles:** Proposer (drives consensus), Acceptor (votes), Learner (observes the committed outcome). A single process often plays multiple roles.
- **Phase 1 — Prepare/Promise:** Proposer picks a proposal number `n` and sends `Prepare(n)`. An Acceptor that has not seen a higher number promises to ignore all proposals `< n` and returns the highest value it has already accepted (if any).
- **Phase 2 — Accept/Accepted:** Proposer sends `Accept(n, v)`, where `v` is the highest-numbered value returned in Phase 1 (or its own value if none). An Acceptor accepts unless it has since promised to a higher `n`.
- **Commit:** when a quorum of Acceptors has accepted `(n, v)`, the value is committed.
- **The critical rule:** in Phase 2 the Proposer must propose the highest-numbered value any Acceptor reported in Phase 1 — not its own value — if any was reported. This is what guarantees Agreement: once a value could have been chosen, every later proposal carries it forward.
- **Multi-Paxos optimization:** elect a stable leader; once elected, Phase 1 is skipped for subsequent log entries, so steady-state commit is a single round-trip (Phase 2 only). This is the production form. The proposal number doubles as the leader's epoch.
- **Dueling proposers (livelock):** two proposers can keep pre-empting each other's proposal numbers, each forcing the other to restart Phase 1, so no value is ever chosen — a liveness failure (consistent with FLP). The practical fix is the same as Raft's: elect one stable leader (with randomized backoff) so only one proposer is active.
- **Variants:** Fast Paxos (one round-trip in the no-conflict case, larger quorum), Cheap Paxos (fewer active acceptors, auxiliary acceptors on standby), Flexible Paxos (decoupled Phase 1 / Phase 2 quorums — see §12), EPaxos (leaderless, commands ordered only when they conflict).

### 4.2 Raft

<!-- clip raft-election -->

Designed for understandability (Diego Ongaro, 2014). Raft makes explicit everything Multi-Paxos leaves to the implementer.

- **Three roles:** Leader (handles all client reads/writes), Follower (passive — replicates and votes), Candidate (transient state during an election).
- **Leader Election:** On election timeout (randomized 150–300ms) a Follower becomes a Candidate, increments its term, votes for itself, and sends `RequestVote(term, candidateId, lastLogIndex, lastLogTerm)`. The first Candidate to reach a quorum wins. Randomized timeouts make simultaneous elections rare.
- **Log Replication:** The Leader appends an entry to its log and sends `AppendEntries(term, leaderId, prevLogIndex, prevLogTerm, entries, leaderCommit)` to all Followers in parallel. The entry is *committed* once a quorum (including the leader) has it. Committed entries are applied to the state machine in order.
- **Safety guarantee:** a Candidate can only win if its log is *at least as up-to-date* as a quorum's logs (compared by last log term, then index). This prevents any node with stale state from ever becoming Leader.
- **Heartbeat:** the Leader sends empty `AppendEntries` at an interval well inside the election timeout (etcd: every 100ms against a 1,000ms timeout). Each Follower resets its election timer on receipt, so a healthy leader is never challenged.
- **Log consistency:** if two log entries on different nodes share the same index and term, they are identical and so is every preceding entry. If a Follower diverges, the Leader decrements `nextIndex[followerId]` until the logs match, then overwrites the divergent suffix.
- **The commit rule that bit early implementers:** a leader may only advance `commitIndex` to an entry from its *current* term once that entry is replicated on a quorum. It may not directly commit an entry from a *prior* term just because it is now on a quorum — doing so could be reverted by a future leader. Entries from prior terms are committed indirectly, once a current-term entry above them is committed. This subtle rule (Raft paper Figure 8) is the most commonly mis-implemented part of Raft.

<!-- clip new-term-entry-seals-the-prefix -->

### 4.3 PBFT (Practical Byzantine Fault Tolerance)

Castro & Liskov, 1999. Tolerates *Byzantine* faults — nodes that lie, equivocate, or behave arbitrarily, not just crash.

- Requires **3f + 1** nodes to tolerate `f` Byzantine failures (vs `2f + 1` for crash-fault tolerance).
- **Three phases:** Pre-prepare (leader assigns a sequence number and broadcasts the ordered request), Prepare (replicas broadcast agreement on the ordering so 2f+1 agree on "this request goes in this slot"), Commit (replicas broadcast that they will execute). A replica executes only after collecting 2f+1 matching Commit messages. Message complexity is **O(n²)** because every phase is an all-to-all broadcast.
- **Why 3f+1 and not 2f+1?** With Byzantine nodes you must tolerate `f` liars *and* tolerate `f` honest nodes being slow/unreachable simultaneously, while still having a majority of honest responses you can trust. The math works out to needing `2f+1` honest nodes out of `3f+1` total, so any quorum of `2f+1` contains at least `f+1` honest nodes — an honest majority within every quorum.

```
N = 3f + 1

  Q = 2f + 1        <- quorum size needed before acting
```

**What this actually says.** "Budget one group of `f` nodes that lie, a second group of `f` nodes that are simply unreachable, and still leave an honest majority in whatever is left."

Crash tolerance only budgets for the second group, which is exactly why `2f+1` is enough there and not here.

| Symbol | What it is |
|--------|------------|
| `f` | Number of Byzantine (lying, equivocating) nodes tolerated |
| `3f + 1` | Total cluster size — `f` liars + `f` unreachable + `f+1` honest and reachable |
| `2f + 1` | Byzantine quorum size — the replies you must collect before acting |
| `f + 1` | Guaranteed honest nodes inside any `2f+1` quorum — the honest majority |
| `O(n^2)` | Messages per phase, since every phase is an all-to-all broadcast |

**Walk one example.** Tolerating a single Byzantine node, `f = 1`:

```
  total nodes   N = 3f + 1 = 3(1) + 1 = 4
  quorum        Q = 2f + 1 = 2(1) + 1 = 3

  worst case inside a quorum of 3:
    f     = 1 reply came from the liar
    3 - 1 = 2 replies came from honest nodes    (this is f+1 = 2)
    2 > 1 -> honest replies outvote the liar, every time

  compare crash-only tolerance of f = 1:  N = 2f + 1 = 3 nodes.
  Byzantine tolerance costs one extra machine (4 vs 3) plus
  4 x 4 = 16 messages per phase instead of a leader fan-out of 3.
```

Drop the `+f` for liars and you get `2f+1 = 3` nodes with a quorum of 2 — where a single liar plus a single slow node can make two honest nodes see different histories. That is the failure the extra `f` buys off.
- **View changes:** if the primary is suspected faulty (Byzantine or crashed), replicas run a view-change protocol to elect a new primary — analogous to a Raft election but Byzantine-hardened with cryptographic signatures.
- **Use case:** permissioned ledgers and consortium blockchains where participants do not trust each other (e.g., Hyperledger Fabric ordering, CometBFT — the engine behind the Cosmos chains, and AptosBFT). Classic PBFT is impractical beyond ~20–30 nodes due to quadratic messaging, which is what the modern variants attack: **HotStuff** made the common case linear by adding a leader-collected threshold signature and rotating the leader every block, and **Jolteon** — what Aptos runs as AptosBFTv4 — pairs HotStuff's linear happy path with a PBFT-style quadratic view change only when a leader actually fails, halving latency versus plain HotStuff. That lineage is worth naming in an interview: PBFT → HotStuff → Jolteon is the same progression as Paxos → Raft, trading theoretical generality for an implementable protocol.

### 4.4 ZAB (ZooKeeper Atomic Broadcast)

Used exclusively by Apache ZooKeeper. Paxos-like primary-backup replication optimized for total-order delivery.

- **Two modes:** Recovery (elect a new leader and synchronize state) and Broadcast (normal operation — all writes flow through the leader and are totally ordered).
- ZooKeeper maintains a globally consistent transaction sequence via the `zxid` (a 64-bit value = epoch in the high bits + counter in the low bits). The epoch jumps on every new leadership, guaranteeing ordering across leader changes.
- **Why not just Paxos?** Classic Paxos can decide commands out of order, which complicates building a replicated log; ZAB guarantees that if a leader broadcasts transaction `T1` before `T2`, every server delivers `T1` before `T2`, and a new leader must have seen all transactions committed by previous leaders before it begins broadcasting (the *primary order* property). This total-order-with-prefix guarantee is exactly what a configuration store needs.
- **Reads vs writes:** ZooKeeper reads are served locally by any server (fast, but can be slightly stale); writes go through the leader and quorum. Clients that need a fresh read issue a `sync()` first, forcing the server to catch up to the leader before responding.

### 4.5 Raft in Production (etcd)

etcd is the canonical production Raft system; it stores all Kubernetes cluster state (Pods, Services, ConfigMaps, Secrets).

- A **3-node** etcd cluster is standard (quorum=2, tolerates 1 failure). **5-node** for higher availability (quorum=3, tolerates 2 failures).
- Write latency: 1–2ms same-AZ; 5–10ms cross-AZ (consensus is bounded by the slowest quorum member's fsync + network round-trip).
- **Watch API:** clients register watches on keys and are notified of changes — this powers every Kubernetes controller reconciliation loop.
- **Compaction:** event history is periodically compacted (`--auto-compaction-retention`) to bound keyspace storage growth.

---

## 5. Architecture Diagrams

**Raft Leader Election**

```mermaid
sequenceDiagram
    participant A as Node A (times out first)
    participant B as Node B
    participant C as Node C

    Note over A,C: Initial state - all Followers, term=1

    A->>B: RequestVote(term=2)
    A->>C: RequestVote(term=2)
    B-->>A: VoteGranted(term=2)
    C-->>A: VoteGranted(term=2)

    Note over A: quorum reached, Leader elected term=2

    A->>B: AppendEntries (heartbeat)
    A->>C: AppendEntries (heartbeat)
    B-->>A: Success
    C-->>A: Success
```

Election timeout is randomized (150–300ms in the Raft paper) to avoid split votes; once elected, the leader's heartbeat, sent well inside the election timeout (etcd: 100ms against 1,000ms), keeps Followers from starting a new election.

**Raft Log Replication**

```mermaid
sequenceDiagram
    participant Client
    participant A as Leader (A)
    participant B as Follower (B)
    participant C as Follower (C)

    Client->>A: write(x=5)
    Note over A: append idx=4, x=5 to local log (uncommitted)

    A->>B: AppendEntries(4)
    A->>C: AppendEntries(4)
    B-->>A: ACK(4)
    C-->>A: ACK(4)

    Note over A: quorum = 2 ACKs, commit idx=4, apply x=5 to SM

    A-->>Client: OK
    A->>B: AppendEntries<br/>(commit=4)
    A->>C: AppendEntries<br/>(commit=4)
```

Commit requires a quorum of ACKs (2 of 3 nodes here) before the leader applies the entry and replies to the client; `leaderCommit` is then piggybacked to the remaining followers on the next `AppendEntries`.

<!-- clip raft-write-becomes-safe -->

**Quorum Sizing**

```
N nodes, f tolerated failures
Crash fault tolerance:     quorum = floor(N/2) + 1;   N = 2f + 1 minimum
Byzantine fault tolerance: quorum = floor(2N/3) + 1;  N = 3f + 1 minimum

N=3: quorum=2, tolerates 1 crash failure
N=5: quorum=3, tolerates 2 crash failures
N=7: quorum=4, tolerates 3 crash failures
```

**Read it like this.** "Crash tolerance needs more than half the cluster to agree; Byzantine tolerance needs more than two-thirds — the extra third is the price of nodes that might lie."

The two formulas are the same shape with a different fraction, and the fraction is set by how many *kinds* of failure you are budgeting for.

| Symbol | What it is |
|--------|------------|
| `floor(N/2) + 1` | Crash-fault quorum — the smallest strict majority of `N` |
| `floor(2N/3) + 1` | Byzantine quorum — the smallest group strictly larger than two-thirds |
| `N = 2f + 1` | Minimum cluster to tolerate `f` crashes |
| `N = 3f + 1` | Minimum cluster to tolerate `f` Byzantine nodes |
| `floor(x)` | Round down to the nearest whole node — you cannot have 2.67 voters |

**Walk one example.** Run both formulas over the same cluster sizes:

```
  N = 4 : crash quorum = floor(4/2)+1 = 3   byz quorum = floor(8/3)+1  = 2+1 = 3
  N = 7 : crash quorum = floor(7/2)+1 = 4   byz quorum = floor(14/3)+1 = 4+1 = 5

  cross-check against 3f+1 sizing:
    f = 1 -> N = 3(1)+1 = 4,  byz quorum 3 = 2f+1 = 3   ok
    f = 2 -> N = 3(2)+1 = 7,  byz quorum 5 = 2f+1 = 5   ok

  same 7 nodes, two different worlds:
    crash-only : 4 of 7 agree, survives 3 failures
    Byzantine  : 5 of 7 agree, survives only 2 liars
```

At `N = 7` the Byzantine quorum is one node larger and buys one *fewer* tolerated failure. That gap, multiplied by `O(n^2)` messaging, is the whole reason PBFT stays in consortium settings and Raft runs everything else.

**Single-Decree Paxos — two phases**

```mermaid
sequenceDiagram
    participant P as Proposer
    participant A1 as Acceptor1
    participant A2 as Acceptor2
    participant A3 as Acceptor3

    Note over P,A3: Phase 1 - Prepare / Promise
    P->>A1: Prepare(n=5)
    P->>A2: Prepare(n=5)
    P->>A3: Prepare(n=5)
    A1-->>P: Promise(5, null)
    A2-->>P: Promise(5, null)
    Note over P: quorum of 2/3 promises

    Note over P,A3: Phase 2 - Accept / Accepted
    P->>A1: Accept(n=5, v=X)
    P->>A2: Accept(n=5, v=X)
    A1-->>P: Accepted(5, X)
    A2-->>P: Accepted(5, X)
    Note over P: value X committed (quorum accepted)
```

If a Promise returns a previously accepted value, the Proposer MUST re-propose
that value (not its own) in Phase 2 -- this is what preserves Agreement.

<!-- clip paxos-keeps-old-value -->

**Raft State Transitions**

```mermaid
stateDiagram-v2
    [*] --> Follower

    Follower --> Candidate: times out,<br/>starts election
    Candidate --> Follower: discovers leader<br/>or higher term
    Candidate --> Leader: wins quorum<br/>of votes
    Leader --> Follower: discovers<br/>higher term
```

Only a Candidate that wins a quorum of votes becomes Leader; any node that sees a higher term reverts to Follower immediately — the mechanism that makes stale leaders harmless.

---

## 6. How It Works — Detailed Mechanics

**Raft log entry lifecycle (the happy path):**
1. Client sends a write request to the Leader.
2. Leader appends entry `(term=T, index=I, command=C)` to its local log — **not yet committed**.
3. Leader sends `AppendEntries` to all Followers in parallel.
4. Leader waits for a quorum of ACKs (`N/2 + 1` total, counting itself).
5. Leader marks the entry committed and advances `commitIndex`.
6. Leader applies the entry to its state machine and returns the response to the client.
7. In the next `AppendEntries` (or heartbeat), the Leader piggybacks `leaderCommit`; Followers advance their `commitIndex` and apply the entry to their own state machines.

**Per-Follower state the Leader tracks:**
- `nextIndex[i]` — the next log index to send to Follower `i` (initialized to leader's last log index + 1).
- `matchIndex[i]` — the highest log index known to be replicated on Follower `i` (initialized to 0). The Leader advances `commitIndex` to the highest index that `matchIndex` shows is replicated on a quorum.

**BROKEN: naive replication ignores term numbers → split-brain on partition**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    start(["5-node cluster<br/>Leader=A, term=3"]) --> split{"network<br/>partition"}

    split --> ab["side A,B:<br/>A still thinks<br/>it is Leader"]
    ab --> abq{"needs quorum of 3<br/>only 2 nodes<br/>reachable"}
    abq --> abr(("writes stay<br/>uncommitted"))

    split --> cde["side C,D,E:<br/>C times out,<br/>elects term=4"]
    cde --> cdeq{"C,D,E form<br/>a quorum of 3"}
    cdeq --> cder(("writes<br/>committed"))

    class start base
    class split mathOp
    class ab frozen
    class cde train
    class abq,cdeq mathOp
    class abr lossN
    class cder train
```

If the algorithm ignored term numbers, A would still act as leader after the network heals, and A and C would overwrite each other's logs: split-brain.

**FIX: term numbers make the stale leader step down**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    heal(["partition<br/>heals"]) --> msg["A receives message<br/>term=4"]
    msg --> step["A reverts to Follower,<br/>adopts term=4"]
    step --> repair["log-repair walk-back<br/>overwrites A's<br/>uncommitted entries"]
    repair --> ok(("no split-brain:<br/>C,D,E quorum wins"))

    class heal io
    class msg req
    class step mathOp
    class repair mathOp
    class ok train
```

The key invariant: **only one leader can commit per term**, and a stale leader can never reach quorum in the minority partition.

<!-- clip old-leader-without-majority -->

**Log repair walk-back (divergence recovery):**

```
Leader log:    [t1] [t1] [t2] [t3] [t3]      indices 1..5
Follower log:  [t1] [t1] [t2] [t2]           index 4 diverges (t2 vs t3)

Leader sends AppendEntries(prevLogIndex=4, prevLogTerm=3) -> Follower rejects
  (its index-4 term is t2, not t3).
Leader decrements nextIndex to 4, retries prevLogIndex=3, prevLogTerm=2 -> match!
Leader overwrites index 4 onward with [t3] [t3]. Logs now identical.
```

**Snapshot and compaction:** When the log grows large, the Leader serializes the state machine at `commitIndex=K`, ships it to lagging Followers via the `InstallSnapshot` RPC, and discards log entries up to `K`. This bounds log growth without losing committed state — a Follower far behind is caught up in one snapshot transfer rather than thousands of `AppendEntries`.

**Follower-side `AppendEntries` handler (pseudocode):**

```
on AppendEntries(term, leaderId, prevLogIndex, prevLogTerm, entries, leaderCommit):
    # Rule 1: reject stale leaders
    if term < currentTerm:
        return (currentTerm, success=false)

    # Rule 2: any higher/equal term => recognize this leader, reset election timer
    if term >= currentTerm:
        currentTerm = term
        state = FOLLOWER
        resetElectionTimer()       # heartbeat received -> do not start an election

    # Rule 3: log-matching check
    if log[prevLogIndex].term != prevLogTerm:
        return (currentTerm, success=false)   # leader will walk back nextIndex

    # Rule 4: append, overwriting any conflicting suffix
    for e in entries:
        if log[e.index] exists and log[e.index].term != e.term:
            deleteFrom(e.index)               # remove divergent suffix
        log[e.index] = e

    # Rule 5: advance commit index
    if leaderCommit > commitIndex:
        commitIndex = min(leaderCommit, lastNewEntryIndex)
        applyCommittedEntriesToStateMachine()

    return (currentTerm, success=true)
```

The five rules above are the entire safety core of Raft replication. Note that the election timer is reset on *any* valid leader contact — this is why a healthy leader's heartbeat, sent many times per election timeout, keeps Followers quiet.

**Linearizable reads (ReadIndex):** A naive "read from the leader's local state" can return stale data if the leader was just deposed but does not yet know it. Raft's linearizable read protocol: (1) the leader records the current `commitIndex` as `readIndex`; (2) it sends a round of heartbeats and waits for a quorum to confirm it is still leader; (3) it waits until its state machine has applied up to `readIndex`; (4) only then does it serve the read. This costs one heartbeat round-trip (~1ms same-AZ). Leader leases (see §12) optimize this away when clock skew is bounded.

**Membership changes (joint consensus):** Changing the voting set (e.g., 3 → 5 nodes) is dangerous — if old and new configurations were active at once, two disjoint majorities could elect two leaders. Raft uses *joint consensus*: a transitional configuration `C_old,new` requires quorums from *both* the old and the new set for every decision. Once `C_old,new` is committed, the leader switches to `C_new`. etcd does not expose joint consensus: it allows one single-member add or remove at a time, which is safe without a joint configuration because any majority of the old set and any majority of the new set must overlap.

<!-- clip raft-old-and-new-majority -->

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    oldc(["C_old<br/>3 voters"]) -->|"leader proposes<br/>3 to 5"| joint{"C_old,new<br/>quorum needs BOTH<br/>old set and new set"}
    joint -->|"joint config<br/>committed"| newc(["C_new<br/>5 voters"])
    oldc -.->|"unsafe: direct<br/>switch"| bad(("2 disjoint<br/>majorities"))

    class oldc frozen
    class joint mathOp
    class newc train
    class bad lossN
```

Only after the joint configuration commits does Raft cut over to `C_new` — a direct switch risks two disjoint majorities each electing a leader, which is exactly the danger this two-step protocol closes off.

**Fencing tokens need a consensus-backed counter.** [Coordination and Contention](../coordination_and_contention/coordination_and_contention.md) §4.3, §5.1 and §6.1 own the failure (a lock holder stalls past its lease and writes after a new holder took over) and the fix (the storage layer rejects a write whose token is lower than the highest it has seen). What this module adds is where the token comes from. The fix works only if no two grants ever carry the same token and a later grant always carries a larger one, across a lock-service leader crash and failover. A counter in one process's memory, or on a primary with async replicas, can go backward when a stale node takes over. A value committed through Raft or ZAB cannot: etcd uses the key's `mod_revision` (the cluster-wide revision, which only increases) and ZooKeeper uses the znode's `zxid`/version, both assigned by the replicated log after a quorum commit. The lock service supplies the number, and the storage layer must still enforce the check.

**Testing a consensus implementation: Jepsen and deterministic simulation.**

A Raft or Paxos bug lives in a rare interleaving: a vote that arrives after a term bump, a disk write that tears during a crash, a heartbeat that lands during a membership change. Two methods hunt for it, and they work from opposite ends.

- **Jepsen (black box).** Runs the shipped binary on 5 real nodes, injects faults from outside (iptables partitions, `SIGKILL`, `SIGSTOP`, clock skew with `faketime`), records every client operation, and checks the history for linearizability or serializability with its checkers (Knossos, Elle). It tests the real kernel, the real fsync path and the real network stack. A failing run is a symptom: the same schedule rarely occurs twice, so reproducing it can take days.
- **Deterministic simulation testing, DST (white box).** Every source of nondeterminism (network, disk, clock, random numbers, task scheduling) goes behind an interface. In test, one seeded PRNG drives all of them, and the whole cluster runs as real code inside a single-threaded process. A seed fixes every message delay, drop, crash and disk fault, so any failure replays exactly, under a debugger, from its seed.

```mermaid
flowchart LR
    seed([Seed 0x5eed]):::base --> prng([Seeded PRNG]):::req
    prng --> net([Sim network<br/>delay, drop, clog]):::io
    prng --> disk([Sim disk<br/>torn write, full]):::io
    prng --> clock([Sim clock<br/>skew, jump]):::io
    net --> cluster([Real Raft code<br/>5 nodes, 1 thread]):::train
    disk --> cluster
    clock --> cluster
    cluster --> check([Invariant check<br/>one leader per term]):::mathOp
    check -->|"pass"| next([Next seed]):::base
    check -->|"fail"| replay([Replay same seed<br/>in a debugger]):::io
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a
```

The seed is the whole test case. A failure found on seed `0x5eed` is the same failure on every rerun, which is what turns a heisenbug into an ordinary bug.

Two production systems built their correctness on DST:

| System | Simulator | What it runs | Scale (from the project's own docs) |
|--------|-----------|--------------|--------------------------------------|
| FoundationDB | Built into Flow, its C++ actor framework; the simulator came before the database | A full cluster in one single-threaded process, with simulated network, per-machine disks (including a full disk), reboots and "swizzle-clogging" (stop node links one by one, restart them in random order) | Tens of thousands of simulations each night; roughly one trillion CPU-hours of simulation in total |
| TigerBeetle | VOPR (Viewstamped Operation Replicator) | A full Viewstamped Replication cluster running real code under network, storage and process faults, with simulated time running about 700x faster than real time | 1,024 dedicated cores, about 2,000 simulated years every day |

Antithesis, founded by former FoundationDB engineers, sells the same approach as a service: it runs your software, its dependencies and a test client inside a deterministic hypervisor, so a system not written for DST still gets replayable runs.

| | Jepsen | Deterministic simulation |
|--|--------|--------------------------|
| Code changes needed | None, tests the shipped binary | All I/O, time and scheduling behind interfaces (FoundationDB Flow, Rust `madsim`/`turmoil`), or a deterministic hypervisor |
| Reproducible failure | No, schedule depends on real timing | Yes, one seed replays the whole run |
| Fault schedules explored | Few, bounded by wall-clock time | Millions, faster than real time, many runs in parallel |
| Covers real OS, fsync, NIC, kernel | Yes | No, only the faults the simulator models |
| Best at | Finding bugs in a system you did not build, and checking the docs' consistency claims | Finding rare interleavings in a system you own, before release |

The two are complements. DST cannot find a bug in a fault the simulator does not model (a kernel that acknowledges `fsync` and loses the page, a NIC that reorders), and Jepsen cannot reliably reproduce or exhaustively search the interleavings it stumbles on.

---

## 7. Real-World Examples

**etcd / Kubernetes.** Kubernetes stores *all* cluster state in etcd (a 3-node Raft cluster, typically). Every `kubectl apply` is an etcd write; the Kubernetes API server is stateless and etcd is the single source of truth. Typical write latency is 1–2ms same-AZ. At 5000 nodes (the tested limit, with up to 150,000 pods), etcd handles roughly 1000 writes/second. The bottleneck: etcd serializes all writes through the Raft leader, and it does not shard natively. The supported workaround is the API server flag `--etcd-servers-overrides`, which stores one resource type (usually Events) in a separate etcd cluster.

**Apache Kafka ISR / KRaft.** Each partition has a leader broker and a set of In-Sync Replicas (ISR). With `acks=all`, the leader waits for every ISR member to acknowledge before responding to the producer. The controller — elected via ZooKeeper before Kafka 4.0, via **KRaft** (Kafka's built-in Raft, the only mode from 4.0) — manages partition leadership. ISR shrinkage (a follower lagging past `replica.lag.time.max.ms`, default 30s) is a classic production alert: under-replicated partitions reduce durability.

**CockroachDB.** A Multi-Raft architecture: the keyspace is split into ranges (512 MiB maximum by default), and *each range runs its own 3-node Raft group*. A single cluster can run thousands of Raft groups concurrently. Range splits and merges create and destroy Raft groups dynamically. Leader leases let the Raft leader serve reads locally without a per-read consensus round-trip.

**HashiCorp Consul (and Vault, Nomad).** All three use the `hashicorp/raft` Go library. A 3-node server cluster is the minimum HA deployment. Consul handles service registration, health checks, and KV storage; every write is replicated through Raft to a quorum before acknowledgment.

**MongoDB Replica Set.** Uses a Raft-like protocol with term numbers, majority acknowledgment, and oplog-based replication. The `{w: "majority"}` write concern requires quorum acknowledgment before a write is considered durable. Elections use a step-down/priority mechanism equivalent to Raft's election timeout.

---

## 8. Tradeoffs

| Algorithm | Fault Tolerance | Throughput (steady state) | Complexity | Byzantine Tolerance | Leader Required |
|-----------|-----------------|---------------------------|------------|---------------------|-----------------|
| Raft | f failures in 2f+1 | High (pipelined AppendEntries) | Medium (understandable) | No | Yes |
| Multi-Paxos | f failures in 2f+1 | High (Phase 1 skipped) | High (many variants) | No | Yes (implicit) |
| PBFT | f failures in 3f+1 | Low (O(n²) messages) | Very High | Yes | Yes |
| ZAB | f failures in 2f+1 | High | Medium | No | Yes |
| Leaderless Paxos (EPaxos) | f failures in 2f+1 | Very High (no bottleneck leader) | Very High | No | No |

**Raft vs Paxos.** Raft was designed for understandability. It makes explicit what Paxos leaves underspecified: leader election (Paxos assumes a leader but never specifies how to pick one), log structure, snapshots, and membership changes. Raft's *log matching property* and *leader completeness property* make it far easier to implement correctly — the tradeoff is rigidity (a strict single leader), whereas EPaxos trades complexity for leaderless, higher throughput.

**Latency vs durability vs availability — the three-way pull.**

| Choice | Effect | When you pick it |
|--------|--------|------------------|
| `acks=all` / `w:majority` | Higher write latency, no committed-data loss | Money, orders, anything not reproducible |
| `acks=1` / `w:1` | Lower latency, window for data loss on leader crash | Metrics, logs, reproducible data |
| 3 voters | Tolerates 1 failure, lowest quorum latency | Default for most clusters |
| 5 voters | Tolerates 2 failures, slightly higher latency | Control planes needing 99.99%+ |
| Leader lease reads | Local reads, no round-trip | Read-heavy, bounded clock skew |
| ReadIndex reads | One heartbeat per read, no skew assumption | Strict linearizability, untrusted clocks |

**Decision shortcut for interviews.** Need agreement among trusted nodes that may crash? Raft (use etcd/Consul, do not hand-roll). Need it across mutually distrusting organizations? PBFT or a blockchain ordering service. Already on Kafka and need ordering? Use the log directly — do not add a consensus round per message. Need only eventual agreement at huge scale? CRDTs or gossip, not consensus.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    start{"coordination<br/>need?"} -->|"trusted nodes,<br/>crash faults"| raft(["Raft<br/>etcd / Consul"])
    start -->|"mutually distrusting<br/>organizations"| pbft(["PBFT or<br/>blockchain ordering"])
    start -->|"already on Kafka,<br/>need ordering"| kafkalog(["use the log directly,<br/>no per-message consensus"])
    start -->|"eventual agreement,<br/>huge scale"| crdt(["CRDTs or gossip,<br/>not consensus"])

    class start mathOp
    class raft train
    class pbft frozen
    class kafkalog base
    class crdt req
```

The four branches map directly to the guidance above: match the trust model and existing infrastructure to the right tool before reaching for a full consensus protocol.

**Safety vs availability.** Every algorithm here chooses safety: with no quorum, the system stops accepting writes rather than risk divergence. This is the CP corner of CAP — see `../cap_theorem/`.

---

## 9. When to Use / When NOT to Use

**Use consensus when:**
- Leader election is required (Kafka partition leader, Kubernetes controller, primary database).
- Distributed lock coordination — exactly one process may hold a lock at a time.
- A strongly consistent configuration store is needed (etcd, Consul KV).
- A replicated state machine must stay strongly consistent across nodes.

**Do NOT use consensus when:**
- High-throughput streaming where eventual consistency is acceptable — use Kafka log replication directly, not a consensus round per message.
- Storing large data blobs — consensus is for metadata and coordination; store bulk data in a distributed DB that uses consensus internally for its metadata only.
- BASE / eventually-consistent semantics suffice — use CRDTs or gossip protocols, which scale far better.
- Cluster size exceeds ~20–30 nodes for PBFT — quadratic message complexity makes it impractical; for crash-only faults, keep the voting set to 3, 5, or 7.

---

## 10. Common Pitfalls

1. **Election timeout too short → election storm.** Followers time out before the leader's heartbeat arrives (often during a GC pause or CPU saturation). Every node starts an election at once; none wins; the cluster thrashes. Fix: the etcd tuning guide sets the heartbeat interval near the round-trip time between members and the election timeout at least 10× that round-trip time. With the heartbeat near the round-trip time, the usual result is an election timeout of about 10 heartbeats. etcd defaults: `heartbeat=100ms`, `election-timeout=1000ms`.

**Put simply.** "Before a follower is allowed to declare the leader dead, it must have missed roughly ten heartbeats in a row — one late packet is not evidence of death."

The ratio, not either number on its own, is what stops a GC pause or a network hiccup from turning into a cluster-wide election storm.

| Symbol | What it is |
|--------|------------|
| `heartbeat` | Interval between the leader's empty `AppendEntries` messages (etcd: 100ms) |
| `election-timeout` | How long a follower waits with no contact before becoming a Candidate (etcd: 1000ms) |
| ratio | `election-timeout / heartbeat` — heartbeats that must all be missed |
| randomization | Raft jitters the timeout (150–300ms range) so followers do not all fire at once |

**Walk one example.** The etcd defaults, and what a bad ratio costs:

```
  ratio = 1000ms / 100ms = 10 heartbeats

  a follower starts an election only after 10 consecutive misses,
  so it tolerates 9 lost or late heartbeats before acting.

  now set election-timeout = 200ms with the same 100ms heartbeat:
  ratio = 200 / 100 = 2 heartbeats
  a single 250ms GC pause on the leader already exceeds it ->
  every follower times out -> all become Candidates -> split vote ->
  no winner -> repeat. The cluster thrashes while perfectly healthy.
```

Randomizing the timeout is the second half of the fix: identical timeouts make every follower fire in the same millisecond, so even a correct 10:1 ratio would produce split votes without the jitter.

2. **Quorum misconfiguration (even-sized clusters).** A 4-node Raft cluster (quorum=3) tolerates only 1 failure — the same as a 3-node cluster — but costs an extra node. Worse, a 2+2 network split leaves *neither* side with a quorum, so the whole cluster halts. Always use odd-numbered clusters (3, 5, 7).

3. **etcd write amplification at Kubernetes scale.** All API-server writes flow through etcd's single Raft leader. At 5000+ nodes the leader becomes the bottleneck: high leader CPU, write latency > 5ms. Fix: rate-limit API-server LIST operations, serve reads from informer caches, use `resourceVersion` to avoid watch storms, and mandate NVMe SSD for etcd.

4. **Kafka ISR data loss with `acks=1`.** With `acks=1` the leader acknowledges before replicating to ISR. If the leader dies before replication completes, the acknowledged write is silently lost. Fix: use `acks=all` with `min.insync.replicas=2` for any data that must not be lost.

5. **Split-brain via long GC pause.** A leader stalled in a GC pause longer than the election timeout is deposed; after the pause it resumes believing it is still the leader. New commits from the new leader arrive with a higher term. Raft resolves this automatically — the old leader sees the higher term and steps down — but monitor GC pause duration and use ZGC (sub-1ms pauses) for JVM-based consensus participants such as ZooKeeper.

6. **Distributed lock without fencing tokens.** Using etcd/ZooKeeper purely as a lock without passing the fencing token to the storage layer reinvents split-brain at the application level: a paused lock holder resumes after its lease expires and writes anyway. The lock service cannot stop it — only the storage layer, by rejecting stale tokens, can. Always thread the fencing token (etcd `mod_revision`, ZooKeeper version) through to the resource being protected.

7. **Cross-region quorum latency.** Placing the 3 voting members in 3 different regions (us-east, eu-west, ap-south) means every commit waits for a quorum that includes a node ~100–150ms away — commit latency jumps from 1–2ms to 100ms+. Fix: keep all voters in one region across AZs; use non-voting learners or async replicas in remote regions for DR. Consensus latency is bounded by the *median* quorum member's RTT, not the slowest, but cross-region medians are still large.

8. **`min.insync.replicas` equal to replication factor.** Setting `min.insync.replicas=3` with replication factor 3 means a *single* broker failure makes the partition unavailable for writes (the ISR can no longer satisfy the minimum). Fix: keep `min.insync.replicas` one below the replication factor (e.g. 2 with RF=3) so you can lose one broker and still accept writes durably.

9. **A green Jepsen run treated as proof of correctness.** A team runs a one-hour Jepsen partition test against its Raft fork, sees a linearizable history, and ships. The bug they missed needs a leader crash during a joint-consensus membership change while one follower's disk is slow, a schedule a wall-clock test hits by luck or not at all. Jepsen shows that the faults it tried did not break the system; it does not show the rest are safe. Fix: for a consensus implementation you own, add deterministic simulation (FoundationDB-style simulator, VOPR-style, or a deterministic hypervisor) that runs millions of seeded fault schedules with invariant checks, and keep Jepsen for the real-kernel and real-network faults the simulator does not model.

---

## 11. Technologies & Tools

| Tool | Algorithm | Use Case |
|------|-----------|----------|
| etcd | Raft | Kubernetes cluster state; distributed locking |
| HashiCorp Raft library | Raft | Powers Consul, Vault, Nomad |
| Apache ZooKeeper | ZAB | Kafka controller (pre-KRaft), HDFS NameNode HA |
| Apache Kafka KRaft | Raft | Kafka's built-in metadata quorum (replaces ZooKeeper) |
| CockroachDB | Multi-Raft | Distributed SQL database |
| TiKV | Raft | Distributed key-value store (powers TiDB) |
| Consul | Raft | Service discovery, health checking, KV |
| Jepsen | Testing framework | Correctness testing of distributed systems under network faults |
| FoundationDB | Deterministic simulation | Distributed KV store whose Flow framework runs the whole cluster in a seeded single-threaded simulator |
| hashicorp/raft | Raft | Open-source Go library; battle-tested Raft implementation |

---

## 12. Interview Questions with Answers

**Q: Can a 4-node Raft cluster tolerate more failures than a 3-node one?**
**Short:** A 4-node Raft cluster tolerates the same single failure as a 3-node cluster, while costing an extra machine.

No — and this is a common trap. A 4-node cluster has quorum=3, so it tolerates only 1 failure, exactly the same as a 3-node cluster (quorum=2), while costing an extra machine. Worse, a 2+2 network partition leaves neither side with a quorum, halting the whole cluster. Always use odd sizes: 3 tolerates 1, 5 tolerates 2, 7 tolerates 3. Adding nodes also raises commit latency (larger quorum), so do not over-provision voters — use learners/replicas for read scaling and DR instead.

**Q: What is split-brain and how does Raft prevent it?**
**Short:** Raft prevents split-brain because a node with a stale term always defers to any message carrying a higher term.

Split-brain is when two nodes both believe they are the leader and independently accept writes, producing divergent state that cannot be reconciled. Raft prevents it via term numbers: every message carries the sender's current term. If a leader receives a message with a higher term, it immediately reverts to Follower and can commit nothing more. During a partition, the minority side (old leader) cannot reach quorum, so its writes stay uncommitted and are rolled back when the partition heals; the majority side elects a new leader with a higher term. Only one leader can commit per term.

**Q: Why must a fencing token come from a consensus-backed counter rather than a counter in the lock server's memory?**
**Short:** Only a counter committed through a quorum never goes backward when the lock service fails over, so no two grants ever share a token.

The storage check rejects any token lower than the highest it has seen, so the check is only as good as the rule that tokens always increase. A counter in one lock server's memory restarts or rolls back when that server crashes and a replica with an older value takes over, and then two grants can carry the same token. A counter committed through Raft or ZAB cannot go backward: etcd's `mod_revision` and ZooKeeper's `zxid` are assigned by the replicated log only after a quorum commit, and every later leader has that entry. [Coordination and Contention](../coordination_and_contention/coordination_and_contention.md) §6.1 walks the full broken and fixed lock code.

Background: a fencing token is a monotonically increasing number handed out with each lock grant. Without it, a lock is unsafe: a client can acquire the lock, stall in a GC pause beyond the lease TTL, have the lock expire and be granted to another client, then resume and write — two clients writing as if they hold the lock. The fix is for the lock service to issue an increasing token (etcd `mod_revision`, ZooKeeper version) on each grant, and for the *protected storage* to record the highest token it has seen and reject any write with a lower one. Crucially, the lock service alone cannot prevent corruption — the storage layer must enforce the token check.

**Q: Why can't a follower just serve reads locally in Raft, and what is ReadIndex?**
**Short:** A follower can lag behind the commit index, so ReadIndex has the leader confirm leadership with a quorum heartbeat and apply up to the commit index before a read.

A follower (or even a leader that was just deposed) may have stale state, so serving a read locally can violate linearizability — returning a value that was already overwritten. ReadIndex fixes this on the leader: it records the current `commitIndex` as the read index, confirms via a heartbeat round that it is still the leader (quorum acknowledgment), waits until its state machine has applied up to that index, then serves the read. This costs one round-trip (~1ms same-AZ). Leader leases avoid even that round-trip when clock skew is bounded, at the risk of stale reads if clocks drift.

**Q: What is a quorum and why is majority (N/2+1) the threshold?**
**Short:** A majority quorum guarantees any two quorums overlap by at least one node, preserving committed state.

A quorum is the minimum number of nodes that must agree before an operation counts as committed. The majority threshold ensures any two quorums share at least one node. That overlap node carries the committed state, so any new leader formed from a quorum is guaranteed to know the last committed value. For N=3: quorum=2, tolerates 1 failure. For N=5: quorum=3, tolerates 2 failures. Running an even number of nodes (e.g. N=4) gives the same fault tolerance as N=3 but wastes a node and creates partition problems — a 2+2 split has no majority on either side.

**Q: What is Raft and how does leader election work?**
**Short:** In Raft, a follower whose election timeout fires becomes a candidate and wins by getting a majority of votes.

Raft is a consensus algorithm designed for understandability. Leader election: when a Follower's election timeout fires (randomized 150–300ms), it becomes a Candidate, increments its term, votes for itself, and sends `RequestVote` to all peers. A Candidate wins if it receives votes from a quorum (majority) before its timeout expires. Randomized timeouts prevent ties. A node grants a vote only if (a) it has not voted in this term, and (b) the Candidate's log is at least as up-to-date as the voter's log (the log-completeness safety check). Practical guidance: set the election timeout to at least 10× the round-trip time between members (the etcd rule), which with a heartbeat near the round-trip time means about 10 heartbeats, to prevent spurious elections during a leader's GC pauses.

**Q: What happens to a Raft cluster when the leader fails?**
**Short:** When a Raft leader fails, a follower times out, wins a quorum vote, and becomes the new leader.

Followers stop receiving heartbeats. After the election timeout (150–300ms typical), one Follower becomes a Candidate, requests votes, wins on a quorum, and becomes the new leader, which then begins sending heartbeats. Uncommitted entries from the old leader are either replicated and committed by the new leader (if it has them) or discarded (if its log is more up-to-date). Committed entries are never lost: the election-safety guarantee ensures a Candidate with a stale log cannot win.

**Q: What is the "term number" mechanism and why is it central to Raft's correctness?**
**Short:** Raft's term number makes stale leaders harmless, since any higher-term message forces an immediate step-down.

Every Raft message carries the sender's `currentTerm`, a monotonically increasing integer incremented on each election attempt. Two rules govern it: a node receiving any message with a higher term immediately reverts to Follower and adopts that term; a node rejects any message with a lower term as stale. This makes stale leaders harmless — an old leader that rejoins after a partition sees a higher term and steps down before it can cause split-brain. The term number is the single mechanism that prevents multiple concurrent leaders across every partition and failure scenario.

**Q: How does Raft handle log divergence after a network partition heals?**
**Short:** After a partition heals, Raft's new leader overwrites a stale follower's log from the first point of disagreement.

The old leader (now a Follower) receives `AppendEntries` from the new leader carrying a higher term. The new leader decrements `nextIndex[oldLeader]` until it finds the point where the logs agree (matching `prevLogIndex` and `prevLogTerm`), then overwrites everything after that point with its own entries. The old leader's uncommitted entries are discarded. Committed entries are safe because the election-safety property guarantees the new leader's log already contains all committed entries.

**Q: Raft vs Paxos — what did Raft improve?**
**Short:** Raft improved on Paxos by fully specifying leader election, log structure, and membership changes.

Raft was explicitly designed for understandability (Ongaro, 2014). Paxos describes single-decree consensus; Multi-Paxos — the production form — is underspecified, leaving log structure, leader election, membership changes, and snapshots to the implementer. Raft makes all of these explicit: one leader per term, log entries applied in strict order, an explicit election protocol, and joint-consensus membership changes. Engineers implement Raft correctly far more often than Paxos from the spec alone. The tradeoff: Raft requires a strict leader, while EPaxos achieves higher throughput by allowing leaderless commits.

**Q: What is a leader lease and how does it improve read performance?**
**Short:** A leader lease lets a Raft leader serve reads locally, skipping the quorum round-trip ReadIndex needs, at the cost of trusting bounded clock skew.

A leader lease is a time-bound guarantee that no other leader has been elected, letting the current leader serve reads locally without a quorum round-trip. Normally a Raft read requires a ReadIndex quorum check to confirm the leader is still the leader. With a lease, the leader records when it last renewed (lease length < election timeout, adjusted for clock skew); while the lease is valid, it serves reads locally. The risk is clock skew causing an old leader's lease to overlap a new leader's term, returning stale reads. CockroachDB uses leases with a bounded clock offset (500ms maximum by default; a node that exceeds it shuts itself down). etcd serves linearizable reads with ReadIndex by default, and its Raft library offers lease-based reads only as an option.

**Q: How does Kafka's ISR relate to Raft/consensus?**
**Short:** Kafka's ISR with acks=all is a quorum-replication scheme requiring min.insync.replicas acknowledgments.

Kafka's In-Sync Replica mechanism is a form of quorum replication, though not textbook Raft. With `acks=all`, the partition leader waits for all ISR members to write the message before acknowledging. ISR membership is dynamic — a Follower is removed if it lags more than `replica.lag.time.max.ms` (default 30s). With `min.insync.replicas=2` and `acks=all`, a write needs at least 2 replicas, equivalent to a 3-node quorum tolerating 1 failure. KRaft (Kafka 3.3+) replaces ZooKeeper with a built-in Raft implementation for controller election and metadata.

**Q: How does Kafka KRaft improve on ZooKeeper?**
**Short:** KRaft replaces ZooKeeper with a built-in Raft metadata quorum, enabling faster propagation and more partitions.

ZooKeeper was an external dependency for Kafka controller election and metadata. Problems: a separate operational burden, slower metadata propagation (ZooKeeper → controller → brokers), and a scalability ceiling for large clusters (around 200,000 partitions per cluster). KRaft (production-ready in Kafka 3.3, the only mode from 4.0) runs a built-in Raft group among brokers for metadata; a controller quorum of 3–5 nodes holds all metadata. Benefits: single deployment (no ZooKeeper), faster propagation via direct Raft replication, and roughly 10× more partitions per cluster. Kafka 3.x supports both modes; 4.0 drops ZooKeeper.

**Q: Why does etcd exist — can't Kubernetes just use a regular database?**
**Short:** etcd exists because Kubernetes needs linearizable reads/writes and a Watch API ordinary databases don't provide.

Kubernetes needs linearizable reads and writes for cluster state: after the API server writes a Pod spec, the next read must return the updated value. A typical SQL setup with read replicas offers only eventual consistency — a follower can return stale data. etcd's Raft guarantees linearizability via the leader (or a quorum-based ReadIndex). etcd also provides the Watch API, letting controllers receive change notifications — a capability standard SQL databases lack, and exactly what makes Kubernetes' declarative reconciliation loops work.

**Q: How do you size an etcd cluster for a large Kubernetes deployment?**
**Short:** A 3-node etcd cluster suffices for most Kubernetes deployments; 5 nodes handle very large, high-throughput clusters.

A 3-node etcd cluster (quorum=2, tolerates 1 failure) suffices for most clusters up to ~1000 nodes. For 5000+ nodes with high write throughput: (a) use 5 nodes (quorum=3, tolerates 2 failures); (b) use NVMe SSD — rotational disk causes >100ms fsync latency, triggering spurious elections; (c) dedicate etcd to its own nodes to avoid CPU contention with API servers; (d) set `--heartbeat-interval=100 --election-timeout=1000`; (e) enable compaction and periodic defragmentation to prevent storage bloat; (f) for very large clusters, move Events to a separate etcd cluster with the API server's `--etcd-servers-overrides` flag.

**Q: What is the FLP impossibility result?**
**Short:** FLP proves no deterministic algorithm guarantees both safety and liveness in a fully asynchronous system.

Fischer, Lynch, and Paterson (1985) proved that in a fully asynchronous system, no deterministic consensus algorithm can guarantee both safety and liveness with even one faulty process. The reason: you cannot distinguish a slow node from a crashed one, so any timeout may be a false positive. Practical systems circumvent FLP with timeouts and randomization — Raft's randomized election timeout breaks symmetry without violating safety. FLP applies to perfectly asynchronous systems; real systems assume partial synchrony, which makes Raft correct in practice.

**Q: How does consensus relate to the CAP theorem?**
**Short:** Consensus algorithms are CP systems: the minority partition refuses writes rather than risk diverging from the majority.

Consensus algorithms are CP: they choose Consistency and Partition-tolerance over Availability. During a network partition, the minority side cannot reach a quorum and therefore refuses writes (and linearizable reads) rather than risk divergence — that refusal is the loss of availability. The majority side stays consistent and available. This is why etcd, ZooKeeper, and Consul become read-only or unavailable in the minority partition: they would rather stop than return a value that might disagree with the other side. See `../cap_theorem/` for the broader framing.

**Q: When would you choose PBFT over Raft?**
**Short:** Choose PBFT over Raft only when nodes may be Byzantine, since Raft tolerates crash faults but not malicious ones.

Choose PBFT when you need Byzantine fault tolerance — nodes that actively lie, equivocate, or behave arbitrarily (e.g., a compromised node in a multi-organization consortium). Raft only tolerates crash-stop faults. Use cases: permissioned blockchains (Hyperledger Fabric) and multi-party settlement systems where participants do not trust each other. The cost: PBFT needs 3f+1 nodes (vs 2f+1 for Raft) and O(n²) message complexity, impractical beyond ~20–30 nodes. For internal systems where you trust your own nodes, Raft is the right choice.

**Q: What is Flexible Paxos and how does it relax the quorum requirement?**
**Short:** Flexible Paxos lets Phase 1 and Phase 2 use different quorum sizes as long as they are guaranteed to overlap.

Flexible Paxos (Heidi Howard, 2016) observes that the two phases of consensus can use different quorum sizes, as long as any Phase 1 quorum overlaps any Phase 2 quorum. This lets you trade leader-election cost for commit latency: use a large Phase 1 quorum (leader election, infrequent) and a small Phase 2 quorum (log replication, frequent). Example on 5 nodes — Phase 1 quorum=4, Phase 2 quorum=2 — gives low-latency writes at the cost of slower elections (needs 4/5 nodes). Useful for write-heavy workloads with stable leadership.

**Q: What is deterministic simulation testing and why do FoundationDB and TigerBeetle rely on it?**
**Short:** DST runs a whole cluster in one process with network, disk and clock driven by a seeded PRNG, so millions of fault schedules run fast and any failure replays exactly from its seed.

Deterministic simulation testing puts every source of nondeterminism (network, disk, clock, randomness, scheduling) behind an interface, then runs the real consensus code for a full cluster in a single-threaded process where one seed drives all of it. The seed fixes every delay, drop, crash and torn write, so a failure is reproducible on every rerun and debuggable with a breakpoint. Because simulated time runs faster than real time and runs parallelize, it explores millions of fault schedules, which is what rare consensus bugs need. FoundationDB built its simulator before the database and reports roughly one trillion CPU-hours of simulation; TigerBeetle runs its VOPR simulator on 1,024 dedicated cores at about 700x real time, roughly 2,000 years of simulated cluster time every day. The cost is architectural: the code must be written for it from day one, or run inside a deterministic hypervisor such as Antithesis.

**Q: What does Jepsen catch that deterministic simulation cannot, and what does simulation catch that Jepsen cannot?**
**Short:** Jepsen tests the shipped binary on real kernels, disks and networks; simulation searches far more fault schedules and replays each one, but only the faults it models.

Jepsen is black-box: it needs no code changes, runs the real binary on real nodes, and so catches bugs below the application, such as an `fsync` that lies, a filesystem quirk or a misconfigured client, plus gaps between a database's documented consistency level and its behaviour. Its weakness is reach and replay: it runs at wall-clock speed, so it covers far fewer schedules, and a failure depends on real timing, so it may never recur. Simulation is white-box: it explores millions of seeded schedules and replays any failure exactly, but it cannot find a bug in a fault the simulator does not model. Use DST for a consensus core you own and Jepsen to check the deployed system end to end.


## 13. Best Practices

- Use odd-numbered clusters (3, 5, 7) — even sizes add no fault tolerance and create partition ambiguity.
- Set the heartbeat near the round-trip time between members and the election timeout to at least 10× that round-trip time (about 10 heartbeats) to prevent spurious elections during GC pauses.
- Use NVMe SSD for Raft storage — fsync latency directly bounds commit latency. Keep the p99 below 10ms; a disk that stalls for longer than the election timeout costs the leader its role.
- Monitor `etcd_server_leader_changes_seen_total` in Prometheus — frequent leader changes signal instability (disk, CPU, or network).
- Enable `acks=all` with `min.insync.replicas >= 2` in Kafka — a single ISR member is a single point of data loss.
- Never co-locate etcd with high-CPU workloads — CPU starvation delays heartbeats and triggers elections.
- Test a consensus implementation you own with deterministic simulation (seeded network, disk and clock faults, invariant checks, exact replay), and run Jepsen against the deployed binary for partitions, clock skew and real-kernel faults the simulator does not model.

---

**Cross-references:** [database/consistency_models_and_consensus](../../database/consistency_models_and_consensus/consistency_models_and_consensus.md) (how consensus underpins linearizable reads/writes), [backend/kafka_deep_dive](../../backend/kafka_deep_dive/kafka_deep_dive.md) (ISR as a Raft-like replication mechanism), [database/distributed_transactions](../../database/distributed_transactions/distributed_transactions.md). Related HLD pages: [Failure Detection and Membership](../failure_detection_and_membership/failure_detection_and_membership.md) (how a node is suspected and removed before an election starts), [Time, Clocks and Ordering](../time_clocks_and_ordering/time_clocks_and_ordering.md) (the clock and lease assumptions behind leader safety). Theory: [cs_fundamentals/distributed_systems_theory](../../cs_fundamentals/distributed_systems_theory/distributed_systems_theory.md) (system models, FLP impossibility, and why consensus needs partial synchrony).

---

## 14. Case Study

### Design: etcd Cluster for a 5000-node Kubernetes Deployment

**Intuition.** Kubernetes is a giant replicated state machine whose entire truth lives in etcd. Designing this cluster is really about keeping a single Raft leader fast, durable, and never split-brained while a few API servers, 5000 kubelets, and the controllers hammer it.

#### 1. Requirements Clarification
- 5000 worker nodes, 3-5 API server replicas.
- ~1000 writes/second to etcd (Pod status updates, ConfigMaps, Secrets).
- Watch API serving 5000 kubelets plus the controllers.
- 99.99% availability target (≈ 52 min downtime/year).
- Strong consistency (linearizable reads/writes) is mandatory — stale cluster state causes scheduling bugs.

#### 2. Scale Estimation
- 1000 writes/s × 86,400 s ≈ 86M writes/day through a single Raft leader.
- Each write = 1 fsync on the leader + replication to a quorum. fsync budget must stay < 1ms (target 100–300µs on NVMe).
- Keyspace: hundreds of thousands of objects; with history, etcd DB size must be bounded by compaction (keep under the 2 GiB default quota, which `--quota-backend-bytes` can raise to the suggested 8 GiB maximum).

```
daily_volume = writes/s x 86,400

  headroom = leader_ceiling / writes/s
```

**The idea behind it.** "Every one of those 86 million daily writes is funnelled through one leader's disk, so the whole cluster's write ceiling is just one machine's fsync rate."

Consensus does not divide work across nodes — it replicates it. Adding voters adds durability, never throughput.

| Symbol | What it is |
|--------|------------|
| writes/s | Sustained write rate arriving from the API servers (1000/s here) |
| 86,400 | Seconds in a day, the constant that turns a rate into a daily volume |
| fsync | The leader's durable-write syscall; its latency bounds commit latency |
| leader ceiling | Practical single-leader write cap, ~10k writes/s on NVMe hardware |
| headroom | `ceiling / design load` — how much burst the sizing absorbs |

**Walk one example.** Turn the 1000 writes/s requirement into a daily volume and a per-write time budget:

```
  daily volume = 1000 writes/s x 86,400 s = 86,400,000 writes/day
                                          ~ 86M writes/day

  per-write time budget at 1000/s = 1 second / 1000 = 1000 microseconds
    fsync on NVMe        ~100-300 us
    same-AZ quorum RTT   ~1-2 ms  (dominates, hence AZ-local voters)

  headroom = 10,000 writes/s ceiling / 1000 writes/s design = 10x

  swap NVMe for a rotational disk (fsync >100ms):
  ceiling drops to ~10 writes/s, the leader misses its 100ms heartbeat,
  and the cluster elects instead of committing.
```

The 10x headroom is what absorbs flash-crowd bursts (a mass Pod reschedule) without pushing fsync latency past the heartbeat interval — which is the moment a throughput problem turns into an availability problem.

#### 3. High-Level Architecture
```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    api(["3-5 stateless<br/>API servers"])

    subgraph quorum["etcd Raft quorum (CP)"]
        azA(["AZ-a<br/>2 voters"])
        azB(["AZ-b<br/>2 voters"])
        azC(["AZ-c<br/>1 voter"])
    end

    learners(("1 learner<br/>non-voting"))

    api -->|"gRPC<br/>linearizable"| quorum
    quorum -.->|"snapshot<br/>catch-up"| learners

    class api io
    class azA,azB,azC base
    class learners frozen
```
- **5-node** etcd cluster: quorum=3, tolerates 2 simultaneous failures.
- 5 voting members spread 2+2+1 across AZ-a, AZ-b, AZ-c; optionally 1 **learner** (non-voting, etcd's default `--max-learners` is 1) in a remote region for DR / fast promotion.

#### 4. Component Deep Dives
- **Write path:** API server → etcd Leader → replicate to a quorum (2 of 4 Followers) → commit → ACK. Latency dominated by the slowest quorum member's fsync + cross-AZ RTT (~5–10ms cross-AZ).
- **Read path:** API servers use `resourceVersion` to avoid unnecessary round-trips; ListWatch with an informer cache serves the vast majority of reads from in-memory cache, *not* from etcd. This is the single biggest lever for keeping etcd write-bound rather than read-saturated.
- **Watch path:** etcd streams events to API-server watch connections; the API server fans out to controller informers, so 5000 kubelets and the controllers do not each open a direct etcd watch.

Broken→fix: a team ran controllers watching etcd directly (5000 watches) → watch storm + leader CPU saturation + leader elections. Fix: route all watches through the API server's shared informer/watch-cache layer, collapsing 5000 etcd watches into a handful.

#### 5. Design Decisions & Tradeoffs
- 5 nodes over 3: +1 tolerated failure for the cost of slightly higher commit latency (larger quorum). Worth it at 99.99%.
- Learners over more voters: extra copies for DR without enlarging the quorum (which would raise latency).

#### 6. Real-World Implementations
- This mirrors managed Kubernetes control planes (EKS, GKE, AKS), which run etcd on dedicated, NVMe-backed, AZ-spread nodes and aggressively cache reads in the API server.

#### 7. Technologies & Tools
- etcd (Raft), NVMe SSD storage, Prometheus (`etcd_server_leader_changes_seen_total`, `etcd_disk_wal_fsync_duration_seconds`), a separate etcd cluster for Events (`--etcd-servers-overrides`).

#### 8. Operational Playbook
- **Compaction:** `--auto-compaction-retention=5m` to bound keyspace history.
- **Defragmentation:** weekly scheduled maintenance window, one member at a time, to reclaim space without losing quorum.
- **Tuning:** `--heartbeat-interval=100 --election-timeout=1000`.

#### 9. Common Pitfalls & War Stories
- Co-locating etcd with the API server caused CPU contention → delayed heartbeats → leader elections every few minutes. Fix: dedicated etcd nodes; leader changes dropped from dozens/hour to ~0.
- Rotational disk → fsync spikes >100ms → constant elections. Fix: NVMe; commit latency dropped to <1ms.

#### 10. Capacity Planning
- Single Raft leader is the write ceiling (~10k writes/s on good hardware; design for 1000/s with headroom). Past that, move high-churn resources such as Events to a separate etcd cluster with `--etcd-servers-overrides`, or reduce write load with server-side apply / patch instead of full-object updates.

#### 11. Interview Discussion Points
- **Why not scale etcd horizontally for writes?** All writes serialize through one Raft leader; you scale by sharding the keyspace, not by adding voters. Adding voters actually *raises* commit latency (larger quorum) while only marginally improving fault tolerance.
- **AZ-a fails (2 of 5 voters) — what happens?** etcd keeps quorum (3/5), Kubernetes keeps operating; replace the nodes and they sync from a leader snapshot. RTO < 2 minutes.
- **Two AZs fail — what happens?** At least 3 of 5 voters are gone, so quorum is lost and writes freeze. Two node failures spread across AZs still leave exactly quorum (3/5); a third loses it. A 3-AZ layout survives one AZ, not two, which is why control planes that must survive two zone losses spread one voter each across 5 failure domains.
- **Why learners?** Non-voting replicas catch up via snapshots without slowing the quorum, then can be promoted on failure. They also serve as fast-restore DR copies in a remote region without adding cross-region latency to the write path.
- **Why does etcd cap DB size (2 GiB by default, 8 GiB suggested maximum)?** Past a few GB, snapshot transfer to a recovering follower and boot-time replay both slow dramatically, lengthening RTO. The quota forces operators to compact aggressively rather than let the keyspace grow unbounded.
- **What single metric best predicts an etcd outage?** `etcd_disk_wal_fsync_duration_seconds` p99 — etcd asks for less than 10ms on a healthy disk. As fsync rises toward the 100ms heartbeat interval, heartbeats go out late, elections begin, and the cluster destabilizes. It is the leading indicator before user-visible latency appears.
