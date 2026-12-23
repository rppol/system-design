# Consistent Hashing — High-Level Design

## 1. Concept Overview

**Consistent hashing** is a distributed hashing technique that minimizes the number of keys that need to be remapped when the number of nodes in a distributed system changes (nodes added or removed).

It is a foundational algorithm in:
- Distributed caches (Memcached client libraries such as ketama; Redis Cluster uses a related fixed hash-slot scheme)
- Distributed databases (Amazon Dynamo, Apache Cassandra, Riak)
- Load balancers
- Content delivery networks

The core insight: by mapping both nodes and keys to the same circular space, only a small fraction of keys need to be moved when nodes join or leave.

---

## 2. Intuition

> **One-line analogy**: Consistent hashing is like arranging restaurants around a circular city map — when a new restaurant opens (node added), only nearby customers need to change their favorite restaurant, not everyone in the city.

**Mental model**: Naive hashing assigns each key to server `key % N`. When you add a server (N → N+1), `N/(N+1)` of the keys remap (75% for 3 → 4) — massive cache misses and data rebalancing. Consistent hashing maps both keys and servers onto a ring. Each key goes to the nearest server clockwise. Adding a server only moves keys between the new server and its neighbor — only about 1/(N+1) of keys are affected. Virtual nodes ensure even distribution even with heterogeneous servers.

**Why it matters**: Consistent hashing enables adding/removing cache nodes (or distributed storage nodes) with minimal disruption. It's used in Cassandra, DynamoDB, Memcached, and CDN routing. Without it, horizontal scaling of caches and distributed storage would cause thundering herds of cache misses on every topology change.

**Key insight**: Virtual nodes (each physical server maps to V points on the ring) solve the load imbalance problem — without them, inconsistent key distribution between servers wastes capacity on some nodes and overloads others.

---

## 3. Core Principles

### The Problem with Naive Modulo Hashing

### How naive hashing works:

Given N servers, assign a key to server `i` using:

```
server_index = hash(key) % N
```

### Example with 3 servers:

```
Keys: A, B, C, D, E, F, G, H

hash(A) = 10 --> 10 % 3 = 1 --> Server 1
hash(B) = 20 --> 20 % 3 = 2 --> Server 2
hash(C) = 30 --> 30 % 3 = 0 --> Server 0
hash(D) = 40 --> 40 % 3 = 1 --> Server 1
hash(E) = 50 --> 50 % 3 = 2 --> Server 2
```

### What happens when you add a 4th server?

```
hash(A) = 10 --> 10 % 4 = 2 --> Server 2  (MOVED from Server 1)
hash(B) = 20 --> 20 % 4 = 0 --> Server 0  (MOVED from Server 2)
hash(C) = 30 --> 30 % 4 = 2 --> Server 2  (MOVED from Server 0)
hash(D) = 40 --> 40 % 4 = 0 --> Server 0  (MOVED from Server 1)
hash(E) = 50 --> 50 % 4 = 2 --> Server 2  (stayed on Server 2)
```

**Most keys are remapped** (here 4 of 5). In a distributed cache with millions of keys, this means:
- A thundering herd of cache misses simultaneously.
- All traffic hits the backend databases at once.
- Potential system-wide outage during scaling events.

### The magnitude of the problem:

When going from N to N+1 servers, fraction of keys moved = `N/(N+1)`.

| Before → After | Keys remapped |
|----------------|---------------|
| 3 → 4 servers  | ~75%          |
| 9 → 10 servers | ~90%          |
| 99 → 100 servers | ~99%        |

As the system grows, adding one server displaces almost all keys. This is catastrophic for any system relying on data locality.

**In plain terms.** "A key only stays put if the old server number and the new server number happen to agree — and with `N+1` boxes to land in, that happens for about one key in `N+1`."

Everything else moves. That framing matters because it says the damage is *not* proportional to how many servers you added; it is driven by the modulus changing at all. Adding one server to a 99-node cluster is just as destructive as rebuilding the cluster from scratch.

| Symbol | What it is |
|--------|------------|
| `hash(key)` | A big integer derived from the key. Fixed — it never changes |
| `N` | Server count *before* the change. The modulus |
| `N+1` | Server count *after* the change. The new, different modulus |
| `%` | Remainder after division — the only thing that picks the server |
| `N/(N+1)` | Fraction of keys that land somewhere new |
| `1/(N+1)` | The leftover fraction that happens to stay put |

**Walk one example.** The 5 keys from the table above, moving 3 servers to 4:

```
  key    hash    hash % 3   hash % 4   verdict
  ----   -----   --------   --------   -------------
  A         10          1          2   moved
  B         20          2          0   moved
  C         30          0          2   moved
  D         40          1          0   moved
  E         50          2          2   stayed (lucky)

  moved = 4 of 5 = 80% observed
  predicted N/(N+1) = 3/4 = 75%

  Scale it up: 99 -> 100 servers
    stays  = 1/100  =  1%
    moves  = 99/100 = 99%
```

One key in five survived here purely by chance; the formula says expect one in four. At 99 nodes that luck runs out entirely — 99% of a million-key cache evaporates in one deploy.

---

### The Consistent Hashing Solution

<!-- clip ring-one-server-leaves -->

Consistent hashing maps both **nodes** and **keys** to the same circular hash space (the ring). When nodes change, only keys that were mapped to the affected arc of the ring need to move.

### Core property:

When going from N to N+1 servers, only `1/(N+1)` of keys need to move — the theoretically optimal amount.

| Before → After | Keys remapped (consistent hashing) | Keys remapped (modulo) |
|----------------|------------------------------------|------------------------|
| 3 → 4 servers  | ~25%                               | ~75%                   |
| 9 → 10 servers | ~10%                               | ~90%                   |
| 99 → 100 servers | ~1%                              | ~99%                   |

```mermaid
xychart-beta
    title "Keys Remapped: Modulo vs Consistent Hashing"
    x-axis "Number of nodes, before and after" ["3 → 4", "9 → 10", "99 → 100"]
    y-axis "Keys Remapped (%)" 0 --> 100
    bar "modulo" [75, 90, 99]
    line "consistent hashing" [25, 10, 1]
```

Bars = naive modulo hashing, climbing toward ~99% of keys remapped as the cluster grows; line = consistent hashing, staying near ~1% — this divergence is the entire reason consistent hashing exists.

**What this actually says.** "The new node has to be given *some* share of the data, and its fair share is one slot out of `N+1`. Consistent hashing moves exactly that share and not one key more."

This is a lower bound, not a clever trick: any scheme that ends with `N+1` equally loaded nodes must relocate at least `1/(N+1)` of the keys, because the newcomer starts empty. Modulo hashing moves `N/(N+1)`, which is the *same fraction inverted* — it does the maximum where the minimum was available.

| Symbol | What it is |
|--------|------------|
| `N` | Nodes before the change |
| `1/(N+1)` | Keys that must move — the new node's fair share |
| `N/(N+1)` | Keys that must move under modulo — everything else |
| ring arc | The slice of hash space a node owns; adding a node splits one arc |
| "optimal" | No correct scheme can move fewer keys than `1/(N+1)` |

**Walk one example.** Same three cluster sizes, both schemes side by side:

```
  N -> N+1     consistent 1/(N+1)     modulo N/(N+1)     ratio
  ---------    ------------------     --------------     -----
   3 ->  4       1/4  = 25%             3/4  = 75%          3x
   9 -> 10       1/10 = 10%             9/10 = 90%          9x
  99 -> 100      1/100 =  1%           99/100 = 99%        99x

  The waste ratio is exactly N. At 99 nodes, modulo hashing
  does 99 times more data movement than physics requires.
```

The penalty for modulo hashing is not a constant overhead — it grows linearly with cluster size, so the scheme gets worse precisely as the cluster gets more valuable.

---

## 4. Types / Architectures / Strategies

### The Hash Ring

### How it works:

1. Define a hash space from `0` to `2^32 - 1` (or `2^64 - 1`), arranged as a circle.
2. Hash each node's identifier (IP address, hostname) and place it on the ring.
3. For each key, compute `hash(key)` and find the first node clockwise from that position.

**Read it like this.** "Take the hash's remainder against `2^32` so every key lands somewhere on a fixed 4.29-billion-position dial, then hand the key to whichever node's marker you meet first going clockwise."

The critical difference from `% N` is *what* you divide by. Here the modulus is `2^32` — a constant of the ring, not a function of the cluster. Nodes come and go and every key's position on the dial is unchanged; only the ownership boundaries move.

| Symbol | What it is |
|--------|------------|
| `2^32` | Ring size — `4,294,967,296` positions, numbered `0` to `2^32 - 1` |
| `hash(key) mod 2^32` | The key's fixed address on the dial. Independent of node count |
| `hash(node_id) mod 2^32` | A node's marker on the same dial |
| clockwise successor | First node marker at or after the key's position |
| wrap-around | Past `2^32 - 1` you return to `0`; the dial has no end |

**Walk one example.** The four node positions listed below, plus two keys:

```
  ring size = 2^32 = 4,294,967,296 positions (0 .. 4,294,967,295)

  node markers (sorted)   A: 90    B: 200    C: 250    D: 300

  key K1, hash = 210
    scan clockwise: 250 is the first marker >= 210   -> Node C
  key K2, hash = 280
    scan clockwise: 300 is the first marker >= 280   -> Node D
  key K9, hash = 4,294,967,000
    scan clockwise: no marker >= that -> wrap to 0 -> first marker 90 -> Node A

  Now delete Node C. K1 rescans from 210 -> next marker 300 -> Node D.
  K2 and K9 do not move at all: their successors were never C.
```

Removing a node re-homed exactly the keys that pointed at it. Under `% N` that same deletion would have changed the modulus and shuffled K2 and K9 too, for no reason.

### Visual representation:

```
  Clockwise from the top. Not to scale.

                         0 = 2^32
                        /        \
  Key K3 (h=320)       /          \       Node A (h=90)
  --> goes to Node A  |            |
                      |    Ring    |
  Node D (h=300)      |            |      Node B (h=200)
                      |            |
  Key K2 (h=280)       \          /       Key K1 (h=210)
  --> goes to Node D    \        /        --> goes to Node C
                      Node C (h=250)
```

### Step-by-step lookup:

```
Ring positions (sorted):
  Node A: 90
  Node B: 200
  Node C: 250
  Node D: 300

Lookup key K1 with hash 210:
  Scan clockwise from 210...
  Next node at 250 = Node C
  --> K1 maps to Node C

Lookup key K2 with hash 280:
  Scan clockwise from 280...
  Next node at 300 = Node D
  --> K2 maps to Node D

Lookup key K3 with hash 320 (wraps around to 90):
  Scan clockwise from 320...
  No nodes from 320 to 2^32, wrap to 0...
  First node at 90 = Node A
  --> K3 maps to Node A
```

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    key(["key"]) --> h["hash(key)"]
    h --> ceil{"node at or after<br/>this position?"}
    ceil -->|"yes"| next["first node<br/>clockwise"]
    ceil -->|"no, past<br/>last node"| wrap["wrap to<br/>smallest position"]
    next --> owner(["owning node"])
    wrap --> owner

    class key,owner io
    class h,ceil mathOp
    class next,wrap train
```

Every lookup is one ceiling search on the sorted ring: hash the key, jump to the first node at or after that position, and wrap to the smallest position if the hash falls past the last node — exactly the `ceilingEntry` / `firstEntry` fallback used in the implementation below.

---

## 5. Architecture Diagrams

### Adding and Removing Nodes

### Adding a node:

Only keys in the arc immediately counter-clockwise of the new node need to move.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph before1["Before: 3 nodes"]
        direction LR
        a1["Node A<br/>pos 100"] -->|"owns arc to 200"| b1["Node B<br/>pos 200"]
        b1 -->|"owns arc to 300"| c1["Node C<br/>pos 300"]
    end

    subgraph after1["After: Node D added at 150"]
        direction LR
        a2["Node A<br/>pos 100"] -->|"unchanged"| d2["Node D<br/>pos 150 (new)"]
        d2 -->|"new arc,<br/>taken from B"| b2["Node B<br/>pos 200"]
        b2 -->|"shrunk arc"| c2["Node C<br/>pos 300"]
    end

    before1 ~~~ after1

    class a1,b1,c1,a2,b2,c2 base
    class d2 train
```

Only the arc between Node A and the new Node D — keys in `(100, 150]` — migrates, all of it from B: half of B's previous arc `(100, 200]`. With many vnodes the arcs even out, and the move averages the theoretical 1/(N+1) of all keys.

### Removing a node (failure or decommission):

Only keys that were mapped to the removed node need to move — to the next node clockwise.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph before2["Before: Node B present"]
        direction LR
        a3["Node A<br/>pos 100"] --> b3["Node B<br/>pos 200<br/>(to be removed)"]
        b3 --> c3["Node C<br/>pos 300"]
    end

    subgraph after2["After: Node B removed"]
        direction LR
        a4["Node A<br/>pos 100"] -->|"keys 100-200<br/>migrate to C"| c4["Node C<br/>pos 300"]
    end

    before2 ~~~ after2

    class a3,c3,a4,c4 base
    class b3 lossN
```

Only B's keys (positions 100–200) move to C; A's and C's existing keys are untouched.

### Visual:

```
BEFORE removing Node B:

       A           B           C
    (pos:100)   (pos:200)   (pos:300)
       |     <B>    |     <C>    |
  ...--+---+---+---+---+---+---+--...
          K1  K2   K3  K4


AFTER removing Node B:

       A                   C
    (pos:100)           (pos:300)
       |          <C>          |
  ...--+---+---+---+---+---+---+--...
          K1  K2   K3  K4
          ^---^---- K1, K2 now go to C
```

---

## 6. How It Works — Detailed Mechanics

### Virtual Nodes (Vnodes)

### The problem with few physical nodes:

With only a few nodes, placing them on the ring by hashing their ID leads to uneven distribution. One node might own 60% of the ring while another owns 5%.

```
Uneven distribution (3 physical nodes):

             0
          /     \
   Node C        Node A
  (owns 60%)    (owns 25%)
          \     /
          Node B
         (owns 15%)
```

This leads to uneven load — some servers handle much more traffic and store more data.

### Virtual nodes solution:

Each physical node is represented by **multiple virtual nodes** on the ring. The virtual nodes are distributed across the ring, so each physical node owns many small, spread-out arcs rather than one large arc.

```
Physical nodes: A, B, C
Virtual nodes per physical node: 3 each

Ring positions (sorted):
  A_1:  45     B_1:  90     C_1: 130
  A_2: 180     B_2: 220     C_2: 270
  A_3: 310     B_3: 340     C_3: 380

Each arc between adjacent vnodes is owned by the
physical node the vnode belongs to:
  (380, 45]  --> A (A_1)
  (45,  90]  --> B (B_1)
  (90, 130]  --> C (C_1)
  (130, 180] --> A (A_2)
  (180, 220] --> B (B_2)
  (220, 270] --> C (C_2)
  (270, 310] --> A (A_3)
  (310, 340] --> B (B_3)
  (340, 380] --> C (C_3)
```

Physical node ownership becomes roughly equal (each owns ~1/3 of the ring).

<!-- clip many-points-share-the-load -->

### Visual comparison:

```
WITHOUT vnodes (uneven):
Ring: ----[A]----------[B]--[C]----[A]----...
           ^big arc         ^tiny arcs

WITH vnodes (even):
Ring: -[A1]-[B1]-[C1]-[A2]-[B2]-[C2]-[A3]-[B3]-[C3]-...
       ^equal arcs, each physical node gets ~equal share
```

### Configuring vnode count:

- **Amazon Dynamo**: many tokens per node. The paper's final scheme ("Strategy 3") divides the ring into `Q` equal-sized partitions and gives each of `S` nodes `Q/S` tokens, so vnode count falls out of the cluster size rather than being a fixed constant. The paper does not name a single number.
- **Apache Cassandra**: configurable via `num_tokens`. The default was 256 through Cassandra 3.x; 4.0 turned on the deterministic token allocator by default (`allocate_tokens_for_local_replication_factor: 3`) and lowered the default to **16**, which reaches comparable balance with far less repair and gossip overhead.
- **More vnodes**: better load balance, but more overhead (ring size, rebalancing tracking).
- **Fewer vnodes**: less overhead, but uneven distribution.

Rule of thumb: 100–200 vnodes per physical node when tokens are placed **randomly** — that is where the `1/sqrt(V)` averaging below is doing all the work. If your system places tokens **deterministically** to equalize ownership (Cassandra's allocator, Riak's fixed partition table), you get the same balance from an order of magnitude fewer vnodes, and the low count is strictly better because vnode count also drives repair, gossip, and streaming cost.

### Effect of vnode count on distribution:

```mermaid
xychart-beta
    title "Load Std Dev vs Vnodes per Physical Node"
    x-axis ["1", "10", "100", "256"]
    y-axis "Std Dev (%)" 0 --> 100
    bar [100, 32, 10, 6]
```

Standard deviation of load drops from about 100% at 1 vnode/node to about 6% at 256 — this is why every ring-based system uses many vnodes per physical node, and why Cassandra could only cut its default to 16 once a deterministic token allocator replaced random placement.

**The idea behind it.** "Owning one random arc is a single coin flip and can go badly wrong; owning `V` independent random arcs averages `V` coin flips, and averages of `V` samples spread out about `sqrt(V)` times less than one sample does."

That is the standard averaging result — imbalance shrinks with `1/sqrt(V)`, not with `1/V`. The square root is the whole story of vnode tuning: it is why the first few vnodes buy enormous improvement and why going from 100 to 256 barely registers.

| Symbol | What it is |
|--------|------------|
| `V` | Virtual nodes per physical node — 160 in ketama, 16 by default in Cassandra 4.0+ |
| load std dev | Spread of per-node load around the fair share, as a percent |
| `1/sqrt(V)` | The shrink factor. Quadruple `V` to halve the spread |
| `sqrt(V)` | 1, 3.16, 10, 16 for V = 1, 10, 100, 256 |
| baseline 100% | The spread at `V = 1`: the length of one random arc varies by about its own mean |

**Walk one example.** Start from the 100% baseline and divide by `sqrt(V)`:

```
  V      sqrt(V)     100 / sqrt(V)    chart value
  ---    -------     -------------    -----------
    1       1.00       100.00%           100%
   10       3.16        31.62%            32%
  100      10.00        10.00%            10%
  256      16.00         6.25%             6%

  Diminishing returns, priced out:
    V:   1 ->  10   costs   9 extra vnodes,  saves 68 points of spread
    V: 100 -> 256   costs 156 extra vnodes,  saves  4 points
```

The model reproduces every bar in the chart. It also explains the "100-200 vnodes" rule of thumb above: past `V = 100` you are paying linearly in ring entries, gossip traffic, and rebalancing bookkeeping to buy a few points of balance.

---

### Rebalancing

When the ring topology changes (node added/removed), only a subset of keys need to migrate.

### Migration process on node addition:

```mermaid
sequenceDiagram
    participant N as New Node N
    participant Ring as Ring / Coordinator
    participant S as Successor Node

    N->>Ring: Announce position P
    Ring-->>S: New node detected at P
    S->>S: Identify keys in (pred_of_N, P]
    S->>N: Transfer owned keys
    N-->>S: Transfer complete
    N->>N: Begin serving requests<br/>for transferred keys
    Note over S: Deletes transferred keys<br/>(immediately or lazily via TTL)
```

The successor, which owned that arc until now, streams only the keys in `(pred_of_N, P]` to the new node — every other node on the ring is untouched during the handoff.

### Migration with vnodes:

With vnodes, a new physical node places V virtual nodes on the ring. Each vnode receives keys from a different previous owner (the successor of its position). Data migration happens from V different source nodes in parallel.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    bnode["Node B_2<br/>range 100-150"] -->|"transfer"| av1["Vnode A_1<br/>pos 150"]
    cnode["Node C_1<br/>range 200-250"] -->|"transfer"| av2["Vnode A_2<br/>pos 250"]
    dnode["Node D_3<br/>range 320-350"] -->|"transfer"| av3["Vnode A_3<br/>pos 350"]
    av1 --> newNode(["New Physical<br/>Node A"])
    av2 --> newNode
    av3 --> newNode

    class bnode,cnode,dnode base
    class av1,av2,av3,newNode train
```

Each of the new node's 3 vnodes pulls from a different previous owner, so the transfers run concurrently instead of bottlenecking on one source node.

This is a significant advantage: migration bandwidth is distributed across many nodes rather than one overloaded source.

---

### Implementation

### Data structure: Sorted Map (TreeMap)

The ring is implemented as a sorted map from integer position to node identifier. A `TreeMap` in Java (or `SortedDict` / bisect in Python) provides O(log N) lookup via binary search.

### Java Pseudocode

```java
import java.util.Map;
import java.util.TreeMap;
import java.security.MessageDigest;

public class ConsistentHash<T> {

    // The ring: position -> node
    private final TreeMap<Long, T> ring = new TreeMap<>();
    private final int numVirtualNodes;

    public ConsistentHash(int numVirtualNodes) {
        this.numVirtualNodes = numVirtualNodes;
    }

    // Add a physical node to the ring
    public void addNode(T node) {
        for (int i = 0; i < numVirtualNodes; i++) {
            // Hash "node_i" to get the position on the ring
            long position = hash(node.toString() + "#" + i);
            ring.put(position, node);
        }
    }

    // Remove a physical node from the ring
    public void removeNode(T node) {
        for (int i = 0; i < numVirtualNodes; i++) {
            long position = hash(node.toString() + "#" + i);
            ring.remove(position);
        }
    }

    // Get the node responsible for a given key
    public T getNode(String key) {
        if (ring.isEmpty()) return null;

        long position = hash(key);

        // Find the first node at or after this position (clockwise)
        Map.Entry<Long, T> entry = ring.ceilingEntry(position);

        // If none found, wrap around to the first node
        if (entry == null) {
            entry = ring.firstEntry();
        }

        return entry.getValue();
    }

    // MD5-based hash function returning a long
    private long hash(String key) {
        try {
            MessageDigest md = MessageDigest.getInstance("MD5");
            byte[] digest = md.digest(key.getBytes("UTF-8"));
            // Take first 8 bytes as a long
            long h = 0;
            for (int i = 0; i < 8; i++) {
                h = (h << 8) | (digest[i] & 0xFF);
            }
            return h;
        } catch (Exception e) {
            throw new RuntimeException(e);
        }
    }
}
```

### Time Complexities

| Operation           | Time Complexity     | Notes                                       |
|---------------------|---------------------|---------------------------------------------|
| `addNode`           | O(V log(N*V))       | V virtual nodes inserted, each O(log ring)  |
| `removeNode`        | O(V log(N*V))       | V virtual nodes removed                     |
| `getNode` (lookup)  | O(log(N*V))         | Binary search on sorted ring                |
| Space               | O(N * V)            | N physical nodes, V vnodes each             |

Where N = number of physical nodes, V = vnodes per physical node.

**Put simply.** "The ring holds `N x V` sorted entries, so any single lookup is one binary search over that list — and adding or removing a whole machine is just `V` of those searches, one per virtual node."

The point of writing the complexity as `log(N*V)` rather than `log N` is that vnodes inflate the structure you search. Raising `V` to buy load balance is not free — it costs ring memory linearly and lookup time logarithmically, which is why the logarithm makes generous `V` affordable at all.

| Symbol | What it is |
|--------|------------|
| `N` | Physical nodes in the cluster |
| `V` | Virtual nodes per physical node |
| `N*V` | Total entries in the sorted ring — what you binary-search |
| `O(log(N*V))` | Lookup cost: comparisons to find the clockwise successor |
| `O(V log(N*V))` | Add/remove a machine: `V` inserts, each a search plus a write |
| `O(N*V)` | Memory: one position-to-node entry per virtual node |

**Walk one example.** The cache cluster from the case study below — 8 nodes at 160 vnodes each:

```
  ring entries  N x V = 8 x 160          = 1,280
  lookup        log2(1,280)              ~ 10.3 comparisons

  add the 9th node (160 vnode inserts):
    ring entries after   9 x 160         = 1,440
    work  V x log2(N*V) = 160 x ~10.5    ~ 1,680 comparisons

  grow the ring 50% to 12 x 160 = 1,920 entries:
    lookup log2(1,920)                   ~ 10.9 comparisons
```

Half again as much ring bought 0.6 of one extra comparison. That is the practical takeaway: lookup cost is effectively flat as the cluster grows, so vnode counts in the hundreds cost memory, not latency.

### Python Pseudocode

```python
import hashlib
import bisect

class ConsistentHashRing:
    def __init__(self, nodes=None, num_vnodes=150):
        self.num_vnodes = num_vnodes
        self.ring = {}          # position -> node_id
        self.sorted_positions = []  # sorted list of positions

        if nodes:
            for node in nodes:
                self.add_node(node)

    def _hash(self, key: str) -> int:
        return int(hashlib.md5(key.encode()).hexdigest(), 16)

    def add_node(self, node: str):
        for i in range(self.num_vnodes):
            pos = self._hash(f"{node}#{i}")
            self.ring[pos] = node
            bisect.insort(self.sorted_positions, pos)

    def remove_node(self, node: str):
        for i in range(self.num_vnodes):
            pos = self._hash(f"{node}#{i}")
            del self.ring[pos]
            self.sorted_positions.remove(pos)

    def get_node(self, key: str) -> str:
        if not self.ring:
            return None
        pos = self._hash(key)
        idx = bisect.bisect(self.sorted_positions, pos)
        # Wrap around
        idx = idx % len(self.sorted_positions)
        return self.ring[self.sorted_positions[idx]]
```

---

## 7. Real-World Examples

### Amazon Dynamo (2007 Paper)

The original paper that popularized consistent hashing for distributed databases. Key design choices:
- Each node is assigned multiple tokens (virtual nodes) on the ring; the paper's final scheme gives each of `S` nodes `Q/S` of a fixed `Q` equal-sized partitions.
- Replication factor of 3: a key is stored on the node responsible for it plus the next 2 nodes clockwise (preference list).
- Nodes detect ring membership changes via a gossip protocol.
- Eventual consistency with vector clocks for conflict resolution.

The Dynamo paper is one of the most influential system design papers. DynamoDB, Cassandra, and Riak all derive from its ideas.

The other halves of Dynamo are in other modules: quorum reads and writes in [CAP Theorem](../cap_theorem/cap_theorem.md), vector clocks in [Time, Clocks and Ordering](../time_clocks_and_ordering/time_clocks_and_ordering.md) §4.4, and gossip and Merkle-tree repair in [Failure Detection and Membership](../failure_detection_and_membership/failure_detection_and_membership.md) §4.4 and §6.5.

### Apache Cassandra

Cassandra uses consistent hashing with configurable vnodes (`num_tokens`, default **16** since 4.0; it was 256 through 3.x, before the deterministic token allocator became the default). Key choices:
- Uses the Murmur3 partitioner for **speed**, not for better distribution — MD5's cryptographic strength is unnecessary here and Murmur3 hashes 3-5x faster with comparable uniformity.
- Token assignment is managed by the Cassandra cluster itself (vnodes).
- Replication factor (RF) configurable per keyspace; keys replicate to RF consecutive ring owners.
- Gossip protocol for node discovery and ring state propagation.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    k(["Key K"]) -->|"maps to"| b("Node B<br/>primary")
    a("Node A") --> b
    b -->|"replica"| c("Node C")
    c -->|"replica"| d("Node D")
    d --> e("Node E")
    c --> quorum{"Quorum if B fails<br/>2 of 3: C and D"}
    d --> quorum

    class k req
    class a,e base
    class b,c,d train
    class quorum mathOp
```

K's replica set is B plus the next two clockwise — C and D (RF=3); if B fails, C and D still form a quorum (2 of 3) so reads and writes continue. Quorum arithmetic is in [CAP Theorem](../cap_theorem/cap_theorem.md), and how Cassandra's gossip and phi accrual decide that B has failed is in [Failure Detection and Membership](../failure_detection_and_membership/failure_detection_and_membership.md) §4.4 and §4.5.

### Memcached (libketama)

Memcached does not have built-in consistent hashing — it is implemented in the client library. The most popular implementation is **ketama**, developed at Last.fm.

- Maps each server to 160 virtual nodes on the ring.
- When a server is added or removed, only ~1/N of keys miss (go to the wrong server) rather than all of them.
- This dramatically reduces cache miss spikes during cluster changes.

### Riak

Riak is a distributed key-value store based on the Dynamo paper. It hashes each bucket/key pair into a **160-bit ring**, divided into a fixed number of equal partitions set at cluster creation (`ring_creation_size`) — a power of two, **64 by default**, raised to 256 or 1024 for larger clusters. Physical nodes are assigned partitions round-robin. Adding a node reassigns a proportional number of partitions to the new node.

### Redis Cluster

Redis Cluster uses a hybrid approach: a fixed set of **16384 hash slots** (not a continuous ring). Each node is responsible for a range of slots. Keys are mapped to slots via `CRC16(key) % 16384`. This is simpler than a full consistent hash ring but achieves similar properties.

---

## 8. Tradeoffs

### Consistent Hashing vs Rendezvous Hashing

**Rendezvous hashing** (also called highest random weight hashing) is an alternative algorithm that achieves the same minimal disruption property.

### How Rendezvous Hashing works:

For each key K, compute a score for every node N: `score(K, N) = hash(K + N)`. Assign K to the node with the highest score.

```python
def get_node_rendezvous(key, nodes):
    scores = {node: hash(key + node) for node in nodes}
    return max(scores, key=scores.get)
```

### Comparison:

| Dimension                  | Consistent Hashing (Ring)          | Rendezvous Hashing                  |
|----------------------------|------------------------------------|-------------------------------------|
| Disruption on node change  | O(1/N) keys move                   | O(1/N) keys move                    |
| Lookup time                | O(log N) (sorted ring)             | O(N) (score all nodes)              |
| Memory                     | O(N * V) for vnodes                | O(N) just store node list           |
| Load balancing             | Requires vnodes for even dist.     | Naturally even without vnodes       |
| Weighted nodes             | Proportional vnode count           | Weighted scores, natural            |
| Replicas                   | Next K nodes clockwise             | Top K highest-scoring nodes         |
| Suitability                | Very large N (1000+ nodes), caches | Small-medium N, CDN routing         |

Rendezvous hashing has better natural load balance but O(N) lookup cost makes it impractical for very large node sets. Consistent hashing with vnodes is preferred for distributed databases and caches.

A third family worth knowing is **Maglev hashing** (Google), which replaces the ring with a fixed lookup table — 65,537 entries in Envoy's implementation — populated so each host claims entries in proportion to its weight. Lookup is a single array index rather than a binary search, and Envoy measures table build and host selection roughly 10x and 5x faster than a 256K-entry ring; the price is more disruption when the host set changes. Maglev as a load-balancing policy is covered in [load_balancing](../load_balancing/load_balancing.md).

---

### Tradeoffs and Considerations

| Consideration               | Notes                                                                      |
|-----------------------------|----------------------------------------------------------------------------|
| Vnode count vs overhead     | More vnodes = better balance, more ring management cost                    |
| Hash function choice        | MD5 distributes fine; Murmur3/xxHash are chosen because they are far faster|
| Replication complexity      | Replication across ring adds complexity; prefer next-K-nodes strategy      |
| Hot key handling            | Consistent hashing does not solve popularity skew; need separate mechanism |
| Node heterogeneity          | Assign proportional vnodes to more powerful nodes for weighted distribution|
| Ring gossip convergence     | In large clusters, membership changes take time to propagate via gossip    |
| Split brain                 | Ring partitions (network splits) require a separate quorum mechanism       |
| Adding many nodes at once   | Gradual addition is safer than adding 50% new nodes simultaneously        |

---

## 9. When to Use / When NOT to Use

### When to Use

- **The backend holds per-key state** — a cache tier, a sharded database, a stateful session or connection tier. This is the whole point: a mapping that survives resize.
- **The node set changes** — autoscaling, rolling deploys, spot-instance churn, or node failure. If nodes come and go, plain `hash(key) % N` remaps most keys every time.
- **Node count is large** — the ring's O(log N) lookup and the 1/N disruption bound both get *better* relative to alternatives as N grows into the hundreds or thousands.
- **You need deterministic, coordination-free routing** — every client computes the same answer from the same membership view, with no lookup service in the request path.
- **Replica placement follows placement** — "next K nodes clockwise" gives you replica sets for free, which is why Dynamo-lineage stores are built on it.

### When NOT to Use

- **The backend is stateless.** If any server can serve any request, round-robin or least-connections balances better and costs nothing. Do not pin traffic you have no reason to pin.
- **The node set is genuinely fixed.** A permanent 3-node pool that never resizes gets nothing from a ring; `% 3` is simpler and easier to reason about.
- **You need exact key-to-node control.** Ring placement is a consequence of hashing, not a decision. Tenant isolation, data-residency pinning, or "this customer must live on these nodes" call for an explicit shard map (a directory) instead.
- **Node count is small and lookup cost matters more than memory.** Below roughly a few dozen nodes, rendezvous hashing gives naturally even distribution with no vnode bookkeeping (§8).
- **The workload is dominated by one hot key.** The ring distributes *keys*, not *load*. A single celebrity key is indivisible and no amount of vnodes helps — see §10.

---

## 10. Common Pitfalls

### The Hotspot Problem

**What is a hotspot?**

A hotspot occurs when a disproportionate amount of traffic goes to a single node, typically because:
1. Key distribution is skewed (a few keys are extremely popular — "celebrity" keys).
2. The hash function distributes keys unevenly.
3. A single node has too large an arc on the ring.

**Solutions:**

Cause 2 needs a hash with good spread, such as Murmur3. Inside the ring, vnodes fix cause 3, and bounded loads (below) cap the damage from any cause. Cause 1, one key that is too popular, is a request problem, not a placement problem. Its fixes (salting the key across shards, a local cache in front, a dedicated hot-key tier, per-key rate limits) are the hot-key toolkit in [Scaling Reads and Writes](../scaling_reads_and_writes/scaling_reads_and_writes.md) §4.3.

**Virtual nodes (address ring arc imbalance)**

More vnodes = smaller, more even arcs. Reduces the probability of any single physical node owning an outsized arc.

**Consistent hashing with bounded loads (cap the node, not the key)**

The fixes in the hot-key toolkit all require you to identify the hot key. Bounded-load consistent hashing does not: it caps how overloaded *any* node may become, whatever the key distribution, and does so inside the ring lookup itself.

The rule is a single parameter `c = 1 + epsilon`. Compute the average load across the cluster, multiply by `c` to get a per-node ceiling, then do the normal clockwise walk — but if the node you land on is already at its ceiling, keep walking to the next node that is not. Because every node applies the same deterministic rule to the same ring state, all clients agree on where an overflowing key goes; nothing is centrally coordinated.

Mirrokni, Thorup and Zadimoghaddam ("Consistent Hashing with Bounded Loads", arXiv:1608.01350) prove the cost of that cap is small: node addition or removal moves only `O(1/epsilon^2)` times as many keys as plain consistent hashing for `epsilon <= 1`. You are trading a bounded amount of extra data movement for a hard ceiling on imbalance — a much better deal than the unbounded tail that plain consistent hashing leaves you with.

This is not theoretical. Both major L7 proxies ship it against the same paper:

| Proxy | Setting | Meaning |
|-------|---------|---------|
| Envoy | `hash_balance_factor` (default 0 = off) | `150` caps any host at 1.5x the cluster's average load; typical values 120-200, minimum 100 |
| HAProxy | `hash-balance-factor` with `hash-type consistent` | Same semantics; documented reasonable range 125-200 |

The tuning intuition is that `c` is a dial between the two failure modes. `c` near 1 forces near-perfect balance but spills keys off their natural node constantly, destroying the cache locality the ring existed to provide. Large `c` restores locality and lets hotspots re-form. Start around 1.25-1.5, which is where both proxies point you.

Note what it does *not* fix: a single key hotter than one node's entire capacity. Bounded load spreads *distinct* keys off an overloaded node; one key is indivisible, so that case still needs salting or a replicated local cache from the hot-key toolkit.

---

### Assuming the Ring Balances Load

It balances **keys**, not **requests**. A ring with 200 vnodes per node distributes key *ownership* to within a few percent, and then one celebrity key can still take a single node to 100% CPU. Key distribution and load distribution are different problems; the ring solves only the first.

### Too Few Virtual Nodes

With one token per physical node, arc sizes follow the order statistics of random points on a circle and the standard deviation of load is enormous — a node owning 2-3x its fair share is routine at 10 nodes. This is the single most common misconfiguration, and it presents as "consistent hashing does not work" rather than as a tuning error. Use 100-200 vnodes per node with random tokens (§4's rule of thumb; 256 was the Cassandra 3.x default). Cassandra's `num_tokens` default is 16 with the token-allocation algorithm enabled.

### Different Clients Computing Different Rings

Every client must agree on the hash function, the vnode count, the node-key format used to derive vnode positions, and the membership list. A single client library configured with a different vnode naming scheme silently routes to different nodes — writes land on one node and reads miss on another, which looks like data loss rather than a configuration bug. Pin the hash algorithm and the ring parameters explicitly in configuration, never by library default.

### Ignoring Membership Propagation Delay

Gossip takes time. During propagation, two clients hold different rings and the same key routes to two different nodes, so a resize is a window of temporary inconsistency rather than an instant switch. For a cache that just means a brief dip in hit rate; for a datastore it means the read path must tolerate a key living on the "wrong" node — hence hinted handoff and read repair in Dynamo-lineage systems.

### Treating a Ring Split as a Ring Problem

A network partition leaves each side with a plausible-looking ring covering the whole keyspace, and both will happily accept writes. Consistent hashing has nothing to say about this — it is a placement function, not a consensus protocol. Quorum (`R + W > N`) or an external coordinator is what prevents divergence; see [Consensus Algorithms](../consensus_algorithms/consensus_algorithms.md).

---

## 11. Technologies & Tools

| Tool | Where the ring appears | Notes |
|------|------------------------|-------|
| **Apache Cassandra** | Partitioner (`Murmur3Partitioner`) places every partition key on a token ring; replicas are the next N nodes clockwise, skewed by the replication strategy | `num_tokens` is the vnode count; the token-allocation algorithm lets a low value (16) balance as well as the old 256 |
| **Amazon DynamoDB / Riak** | Dynamo-lineage partitioning — the original consistent-hashing-plus-vnodes design | DynamoDB hides the ring entirely; you see only the partition key |
| **Memcached** | Client-side ring; the server knows nothing | `libketama` is the de-facto compatible layout — mismatched client configuration is the classic cause of a silent cache-wide miss |
| **Valkey / Redis Cluster** | **Not** a ring — 16,384 fixed hash slots explicitly assigned to nodes | Worth knowing as the counter-example: a directory of slots gives exact placement control at the cost of an explicit resharding step |
| **Envoy** | `ring_hash` and `maglev` load-balancing policies; `hash_balance_factor` implements bounded loads (§10) | Maglev uses a 65,537-entry table instead of a ring — faster lookup, more disruption on membership change |
| **HAProxy** | `hash-type consistent` with `hash-balance-factor` | Same bounded-load semantics as Envoy |
| **Katran / Maglev (Meta, Google)** | L4 load balancers using consistent hashing so backend churn does not break existing flows | See [Load Balancing](../load_balancing/load_balancing.md) |
| **Apache Kafka** | **Not** a ring — partition count is fixed and `hash(key) % partitions` is deliberate | The reason adding partitions to a keyed topic breaks ordering: it is exactly the modulo-resize failure in §3, accepted on purpose |

---

## 12. Interview Questions with Answers

**Q: What is the problem with using `hash(key) % N` for distributed systems?**
**Short:** Plain hash(key) % N remaps most keys when N changes, triggering a thundering herd of cache misses.

When N changes (node added or removed), most keys remap to different nodes — going from N to N+1 servers moves `N/(N+1)` of them. For a distributed cache this means a thundering herd of cache misses simultaneously hitting the backend database, causing overload and cascading failures.

**Q: How does consistent hashing solve the remapping problem?**
**Short:** Consistent hashing maps nodes and keys onto a ring, so adding or removing a node only moves 1/N of the keys.

Both nodes and keys are mapped to the same circular hash space. A key is assigned to the first node clockwise from its hash position. When a node is added, only keys in the arc immediately preceding it move (to the new node). When a node is removed, only its keys move (to the next node). Total disruption is O(1/N) — the theoretical minimum.

**Q: What happens when a node is added to a consistent hash ring?**
**Short:** Adding a node to the ring only migrates the keys in the arc between its predecessor and its own position, taken from its successor.

The new node's position on the ring is determined by hashing its ID. It takes ownership of keys in the arc between its predecessor and its position. Only those keys need to migrate from the successor (the arc's previous owner) to the new node. All other nodes are unaffected.

**Q: What are virtual nodes and why are they needed?**
**Short:** Virtual nodes give each physical node many ring positions, evening out load that raw hashing would leave uneven.

Virtual nodes (vnodes) are multiple positions on the ring assigned to each physical node. With only a few physical nodes, the ring arc sizes are highly uneven because positions are placed at random — one node might own 60% of the ring. Vnodes distribute each physical node's ownership across many small arcs, resulting in even load distribution. ketama, the reference Memcached client implementation, uses 160 points per server.

**Q: What is the time complexity of a lookup in a consistent hash ring?**
**Short:** A consistent-hash ring lookup runs in O(log(N*V)) time via binary search over a sorted ring structure.

O(log(N * V)) where N is the number of physical nodes and V is the number of virtual nodes per physical node. The ring is a sorted data structure (TreeMap / sorted array); lookup uses binary search to find the first node at or after the key's hash position.

**Q: How do you handle replication in consistent hashing?**
**Short:** Replication stores each key on the next R distinct physical nodes clockwise from its primary, the preference list.

Store copies on the next R distinct physical nodes clockwise from the primary — the Dynamo paper calls this set the preference list. For a key mapping to node A with RF=3, the key is also stored on nodes B and C (the next two clockwise), and reads and writes require a quorum of `floor(RF/2) + 1` nodes. Two details bite in practice: with vnodes you must skip successor positions that belong to a physical node already in the set, or your three "replicas" land on one machine; and rack- or AZ-aware placement (Cassandra's NetworkTopologyStrategy) further skips positions in a rack already represented, so the replica set is derived from the ring but is not simply the next R ring entries.

**Q: What is a hotspot in consistent hashing and how do you mitigate it?**
**Short:** A hotspot is one node getting disproportionate traffic from uneven arcs or popularity skew, fixed by vnodes or splitting.

A hotspot occurs when a single node receives disproportionate traffic, either due to uneven ring arc sizes (mitigated by vnodes) or because certain keys are much more popular than others (popularity skew). For popular keys, solutions include: key splitting (appending a shard suffix), maintaining a dedicated hot-key cache tier, or application-level rate limiting.

**Q: How does consistent hashing compare to Rendezvous hashing?**
**Short:** Rendezvous hashing balances load without vnodes but costs O(N) per lookup versus the ring's O(log N).

Both achieve O(1/N) key disruption on node changes. Rendezvous hashing has better natural load balance without needing vnodes, but has O(N) lookup cost (must score all nodes per key). Consistent hashing with vnodes has O(log N) lookup and is preferred for large clusters. Rendezvous hashing suits CDN routing where N is small.

**Q: Why does Cassandra use Murmur3 instead of MD5 for hashing?**
**Short:** Cassandra uses Murmur3 over MD5 purely for speed, since neither offers Cassandra a distribution advantage.

Murmur3 is chosen for speed, not for better distribution — Cassandra documents a 3-5x performance improvement over the MD5-based RandomPartitioner. Both partitioners spread partition keys equally well; MD5 has no clustering bias to fix. What Murmur3 removes is cryptographic work Cassandra never needed: an attacker cannot meaningfully bias partition placement, so paying MD5's cost on every read and write is pure overhead. SHA-1/SHA-256 are slower still for the same non-benefit, which is why no partitioner uses them.

**Q: How do you handle heterogeneous nodes (different hardware capacities) in a consistent hash ring?**
**Short:** Heterogeneous nodes get vnodes assigned proportionally to capacity, so a bigger node owns a bigger arc.

Assign vnodes proportionally to the node's capacity. A node with 2x the RAM and CPU receives 2x the number of virtual nodes, so it naturally owns twice the arc space and handles twice the traffic. This is supported natively in Cassandra via manual token assignment or proportional vnode allocation.

**Q: How would you implement a consistent hash ring in production? What monitoring would you set up?**
**Short:** A production ring is a TreeMap keyed by hash position, monitored for per-node arc size and rebalancing time.

Implement using a TreeMap keyed by hash position. Monitor: (a) arc size per physical node — alert if any node owns more than 2x its fair share; (b) actual request distribution vs expected distribution; (c) rebalancing duration when nodes join/leave; (d) key migration throughput. Use Murmur3, 100–200 vnodes with random tokens, and test ring balance distribution before deploying to production.

**Q: What happens during a network partition in a consistent hash ring?**
**Short:** Consistent hashing only handles data placement, not consistency; partitions still need gossip and quorum reads/writes.

Consistent hashing defines data placement but not consistency guarantees. During a partition, different nodes may disagree on ring membership. Systems like Dynamo/Cassandra use gossip protocols for eventual membership convergence and quorum reads/writes to tolerate node unavailability. The ring itself does not provide consistency — the application layer (quorum, vector clocks, conflict resolution) handles split-brain scenarios.

**Q: Why would you choose a composite partition key like `(user_id, day_bucket)` over a raw `user_id` or a random UUID for a time-series events table?**
**Short:** A composite key like (user_id, day_bucket) bounds partition size and avoids the scatter-gather cost of a raw UUID key.

A raw `user_id` creates unbounded partitions for power users, while a random UUID scatters every read across the cluster. Without a shared partition key to route on, a UUID-keyed table turns "get this user's events" into a scatter-gather query across every node instead of a single-partition lookup. The Cassandra ring case study's Key Design Decision #3 bounds this by combining `user_id` with a `day_bucket`, capping each partition at roughly one user's daily event volume (~50 KB) — small enough to avoid hotspots, large enough that a "get today's events for this user" query still lands on a single partition. Compute expected partition size at your target retention and write rate before picking the bucket granularity — hourly versus daily buckets change partition size by 24x.

**Q: A 20-node cluster with only 8 vnodes per physical node saw one node hold almost twice its fair share of the data — why, and how do you fix it?**
**Short:** Too few vnodes leaves ownership uneven since each node has only a handful of randomly placed ring arcs.

Too few vnodes means each node's ownership is just a handful of randomly-placed arcs, which stay uneven until you have many of them. The consistent-hashing Cassandra case study hit exactly this: 8 vnodes per node was chosen "for faster repair," but one node ended up owning 9% of the ring against a fair share of 5%, hit its disk-IOPS limit, and p99 latency spiked to 200ms. The fix was raising vnode count to 256 — the module's vnode-count chart shows load std dev dropping from about 100% at 1 vnode to 6% at 256 — and decommissioning the hot node so the cluster could rebalance, which took roughly 6 hours. Vnode count is a balance-vs-overhead dial: too few causes hotspots like this one, while too many (4096+) increases gossip and repair overhead for diminishing balance gains.

**Q: How does Redis Cluster's hash-slot design differ from a classic consistent-hash ring?**
**Short:** Redis Cluster uses 16,384 fixed, explicitly assigned hash slots instead of virtual-node ring positions.

Redis Cluster divides the keyspace into a fixed 16,384 hash slots instead of a continuous ring. Each key maps to a slot via `CRC16(key) % 16384`, and each node owns an explicit, administrator-assigned range of slots rather than deriving ownership from virtual-node ring positions. This is simpler to operate — you can query which node owns slot 12182 directly — but it loses the ring's automatic "add a node, only 1/(N+1) of keys move" property, since slot migration is a manual (or externally orchestrated) operation per slot: `MIGRATE` moves the slot's keys one batch at a time, and Valkey 9.0 adds atomic slot migration that moves a whole slot in one step. It achieves similar minimal-disruption results to a ring in practice, but through explicit slot ownership rather than hash-position math, trading automation for operational transparency.

**Q: What is consistent hashing with bounded loads, and what does the balancing factor actually trade away?**
**Short:** Bounded-load consistent hashing caps every node near the average load, trading cache locality for balance.

It caps every node at `c = 1 + epsilon` times the cluster's average load, and the walk simply continues clockwise past any node already at its ceiling. Because every client applies the same deterministic rule to the same ring state, they all agree on where an overflowing key lands — no coordination needed. The Hotspot Problem section explains why this is different from the other four fixes: salting, dedicated hot-key tiers and per-key rate limits all require you to *identify* the hot key first, whereas bounded load caps the damage from any key distribution. Mirrokni, Thorup and Zadimoghaddam (arXiv:1608.01350) show the cost is bounded too — node addition or removal moves only `O(1/epsilon^2)` times as many keys as plain consistent hashing for `epsilon <= 1`. The tradeoff is cache locality: a `c` near 1 forces near-perfect balance but constantly spills keys off their natural node, which is exactly the locality the ring existed to provide, so both Envoy (`hash_balance_factor`, typical 120-200) and HAProxy (`hash-balance-factor`, reasonable 125-200) point you at roughly 1.25-1.5. It does not help with a single key hotter than one node's whole capacity — one key is indivisible, so that case still needs salting or a replicated local cache.

**Q: Salting a hot key spreads its writes across multiple shards — what does that cost you on the read path?**
**Short:** Salting a hot key turns one read into a scatter-gather across every shard the key was split into.

Salting turns one logical key into several physical keys, so a single GET becomes a scatter-gather read across every shard. The Hotspot Problem section's key-splitting fix appends a random suffix before hashing (`hash("celebrity_user_123_" + random_suffix(0, num_shards))`), which requires the application to know the shard count and merge the scattered results back into one value. This moves cost rather than eliminating it: a hot key that used to cost one GET now costs `num_shards` parallel GETs plus an application-side merge, and any change to the shard count means re-salting existing data. Reserve salting for keys specifically detected as hot — the module's dedicated hot-key handling suggests a >1000 req/sec threshold — rather than applying it preemptively, since most keys don't need the scatter-gather overhead it introduces.

---

## 13. Best Practices

### Vnode Count
With randomly placed tokens, use 100–200 virtual nodes per physical node (256 was the Cassandra 3.x default); past about 100 the `1/sqrt(V)` gain is a few points while ring management overhead keeps growing. With a deterministic token allocator, start far lower — Cassandra 4.0+ defaults `num_tokens` to 16 for exactly this reason. Either way, tune on the actual standard deviation of key distribution observed in production, not on the default.

### Replication Factor
Set replication factor (RF) to 3 for production systems. RF=3 keeps a read/write quorum of 2 through one node failure, and keeps the data (but not quorum) through two. Never use RF=1 in production.

### Hash Function
Prefer Murmur3 or xxHash over MD5 or SHA-1. The reason is speed, not distribution quality: MD5 spreads keys uniformly, but its cryptographic strength buys you nothing here and costs 3-5x the CPU on a path executed on every lookup. Pick a non-cryptographic hash with good avalanche and a deterministic definition across platforms and language bindings.

### Monitoring
- **Ring balance**: monitor the percentage of ring owned by each physical node. Alert if any node owns more than `2x * (1/N)` of the ring.
- **Key distribution**: track actual request/storage distribution across nodes. Imbalance in keys does not always match ring imbalance (hot keys).
- **Rebalancing duration**: track how long node additions take to complete data migration. Long migrations can cause degraded performance.

### Heterogeneous Hardware
If nodes have different capacities (e.g., 32 GB vs 64 GB RAM), assign proportionally more vnodes to larger nodes:
```mermaid
xychart-beta
    title "Vnode Allocation by Node RAM Capacity"
    x-axis ["32 GB", "64 GB", "96 GB"]
    y-axis "Virtual Nodes" 0 --> 320
    bar [100, 200, 300]
```
This naturally routes proportionally more traffic to larger nodes.

### Graceful Node Removal
Before decommissioning a node, first transfer its data to its successor(s). Then remove the node from the ring. This prevents a period where data is unavailable. Most production systems (Cassandra, Dynamo) support this as a first-class decommission operation.

---

### Cross-Perspective: LLD Connections

**LLD View — Design Patterns That Implement Consistent Hashing**

- **Strategy** — The hash function (MD5, SHA-1, xxHash, MurmurHash) is a Strategy: the ring uses a `HashFunction` interface, making it straightforward to swap algorithms without rebuilding the ring data structure.
- **Iterator** — Finding the responsible node for a key iterates clockwise around the virtual node ring until reaching the first node at or after the hash position — a custom Iterator over a `TreeMap<Long, Node>` sorted by hash position.
- **Singleton** — The hash ring is typically a Singleton: one shared ring instance manages all node-to-key mappings, updated via node join/leave events from the cluster coordinator (ZooKeeper, etcd).

---

**Cross-references:** [database/sharding_and_partitioning](../../database/sharding_and_partitioning/sharding_and_partitioning.md) (partitioning strategies that build on consistent hashing), [database/key_value_stores](../../database/key_value_stores/key_value_stores.md) (DynamoDB/Cassandra ring implementations), [database/newsql_and_distributed_sql](../../database/newsql_and_distributed_sql/newsql_and_distributed_sql.md). Related HLD pages: [Design a Distributed Cache](../case_studies/design_distributed_cache.md) (key-to-node ownership and resharding for a cache cluster).

---

## 14. Case Study

### Case Study 1: Distributed Cache

### Context
A social media platform has a large distributed Memcached cluster for caching user profile data. The cluster starts with 8 nodes handling 500,000 cache lookups/sec. Due to user growth, the team needs to add 4 new nodes.

### Problem with Naive Hashing (Before Consistent Hashing)

Adding 4 nodes changes N from 8 to 12. With modulo hashing:
```
Fraction of keys remapped = 8/12 = ~67%
```
500,000 * 0.67 = 335,000 cache misses/sec suddenly hit the database.
The database handles ~50,000 queries/sec. Instant overload, cascading failure.

### Solution with Consistent Hashing

```
Initial state: 8 nodes, ~160 vnodes each (1280 total)

Ring:
  [C1_1]-[C2_1]-[C3_1]-[C4_1]-[C5_1]-[C6_1]-[C7_1]-[C8_1]
  [C1_2]-[C2_2]-[C3_2]-...(160 vnodes per node)

Add Node C9 (with 160 vnodes):
  Each vnode of C9 takes ownership from its successor (the previous owner).
  Expected fraction moved: 1/(8+1) = ~11%

500,000 * 0.11 = 55,000 cache misses/sec
This is above the database limit, so move the keys over time.
```

### Migration procedure:

```mermaid
sequenceDiagram
    participant C9 as New Node C9
    participant RM as Ring Mgmt Service
    participant Prev as Previous Owners
    participant Cli as Client Libraries

    Note over C9: Provisioned, not yet on ring
    C9->>RM: Announce C9 (160 vnodes)
    RM->>Prev: New vnodes at positions P...
    Prev->>Prev: Identify keys in (pred_pos, P]
    Prev->>C9: Replicate owned keys
    C9-->>RM: Replication verified<br/>for all 160 vnodes
    RM->>RM: Mark C9 active in ring
    RM-->>Cli: Ring view updated (gossip)
    Note over Prev: Deletes migrated keys<br/>lazily (or on TTL)
```

Replication runs per-vnode against the previous owner of each of C9's 160 vnodes; only after every vnode's transfer is verified does the ring management service mark C9 active and gossip the new view to clients.

### Outcome:

```mermaid
xychart-beta
    title "Cache Hit Rate Through the Node-Addition Window"
    x-axis ["Before add", "During add", "After add"]
    y-axis "Cache Hit Rate (%)" 80 --> 96
    line [95, 84, 95]
```

If all moved keys start cold, hit rate dips from 95% to ~84% (95% of the 8/9 of keys that stay) during the ~30-second window while 8 nodes become 9, then fully recovers; database load in that window is ~78,000 QPS, of which 25,000 are the normal misses — versus ~342,000 QPS for a naive modulo-hash resize (see the naive-hashing problem above).

Adding new nodes in groups of 1–2 at a time, with monitoring between each addition, is the safe operational practice.

**Stated plainly.** "Every key that gets remapped becomes one cache miss, and every cache miss becomes one database query — so the remap fraction is a direct multiplier on database load during a resize."

That is the whole reason this is an availability problem and not a housekeeping problem. The remap fraction never touches the database directly; it converts, one-for-one, into read traffic that the cache was absorbing a moment earlier.

| Symbol | What it is |
|--------|------------|
| `R` | Cache lookup rate — 500,000 lookups/sec here |
| remap fraction | Share of keys that changed owner during the resize |
| miss surge | `R x remap fraction` — extra queries/sec arriving at the database |
| DB ceiling | What the database can actually serve — ~50,000 queries/sec |
| headroom | `DB ceiling - miss surge`. Negative means cascading failure |

**Walk one example.** The same 500,000 lookups/sec, resized both ways:

```
  modulo hashing, 8 -> 12 nodes
    remap fraction  = 8/12          = 0.67
    miss surge      = 500,000 x 0.67 = 335,000 q/s
    DB ceiling                        =  50,000 q/s
    headroom        = 50,000 - 335,000 = -285,000  -> 6.7x over. Outage.

  consistent hashing, 8 -> 9 nodes
    remap fraction  = 1/(8+1)        = 0.11
    miss surge      = 500,000 x 0.11 =  55,000 q/s
    spread over the ~30s migration window, absorbed by
    the 95% -> 84% hit-rate dip, not by a hard cutover

  ratio of the two surges: 335,000 / 55,000 = 6.1x less database load
```

Note the second row is still above the 50,000 q/s ceiling on paper, and the 25,000 q/s of normal misses come on top — that is exactly why the guidance is to add 1–2 nodes at a time and watch. The arithmetic gives you the size of the risk; it does not remove it.

---

### Case Study 2: Cassandra Ring Partitioning for a 20-Node User-Event Cluster

### Problem Statement

A SaaS analytics platform stores user-event data (page views, clicks, conversions) for 50M end-users across 20 Cassandra nodes. Scale:

- Data volume: 10 TB total
- Write throughput: 80k events/sec sustained, 200k/sec peak
- Read throughput: 15k queries/sec (point lookups on user_id + time range)
- Latency SLA: p99 write < 10 ms, p99 read < 25 ms
- Availability: 99.99% (allowed downtime: ~52 min/year)
- Replication factor: 3 with rack-awareness across 3 AZs

Cassandra distributes data using consistent hashing on the partition key. The Murmur3 partitioner maps keys to a 64-bit token space. Each node owns multiple token ranges via virtual nodes (vnodes) for balanced load.

### Architecture Overview

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    wr(["Write / Read"]) --> coord("Coordinator<br/>any Cassandra node")
    coord -->|"partition_key → murmur3 → token"| ring["Token Ring<br/>range -2^63 .. 2^63-1<br/>N1...N20, 256 vnodes each"]
    ring --> r1["Replica 1<br/>AZ-a"]
    ring --> r2["Replica 2<br/>AZ-b"]
    ring --> r3["Replica 3<br/>AZ-c"]
    r1 --> maint["Cluster upkeep<br/>gossip every 1 s<br/>hinted handoff<br/>read repair, anti-entropy"]
    r2 --> maint
    r3 --> maint

    class wr io
    class coord mathOp
    class ring base
    class r1,r2,r3 train
    class maint frozen
```

The coordinator hashes the partition key to a token and routes to the ring position, which fans out to 3 rack-aware replicas; gossip, hinted handoff, and read-repair run continuously underneath to keep the ring converged.

### Key Design Decisions

1. **256 vnodes per physical node** — With 20 nodes × 256 vnodes = 5120 token ranges, std dev of arc size is ~6% of mean. With only 1 vnode per node, std dev would be ~100% of mean, so the largest node would own about 3-4x its 5% fair share.
   - *Alternative rejected*: 16 vnodes with the token allocator (the Cassandra 4.0+ default). Lower repair amplification, but balance depends on the allocator's replication-factor setting matching every keyspace, and changing `num_tokens` later needs a new-datacenter migration.

2. **Murmur3 partitioner over RandomPartitioner (MD5)** — Murmur3 hashes ~3x faster than MD5 (cryptographic overhead unnecessary). At 80k writes/sec the CPU saving is ~8% per node.
   - *Alternative rejected*: ByteOrderedPartitioner enables range scans but causes catastrophic hot spots on monotonic keys (timestamp, user_id auto-increment).

3. **Partition key = `(user_id, day_bucket)`** — Pure `user_id` would create unbounded partitions for power users; pure timestamp would hotspot. Composite key bounds partition size to ~1 day of one user's events (~50 KB).
   - *Alternative rejected*: `event_id` (UUID) — every read becomes scatter-gather across all partitions.

4. **Replication factor 3 with NetworkTopologyStrategy** — RF=3 across 3 AZs tolerates an entire AZ failure. QUORUM (2/3) reads and writes preserve consistency.
   - *Alternative rejected*: RF=2 saves 33% storage but loses availability on any single node failure during quorum operations.

5. **Coordinator pattern, no dedicated proxy** — Any node accepts client requests, forwards to replicas. Eliminates a single point of failure. Client driver uses token-aware routing to pick the coordinator on the replica set (skips one network hop).

6. **Gossip for membership, no external ZooKeeper** — Reduces operational dependency. Convergence in ~5s for 20 nodes is acceptable given the failure-rate budget.

7. **Streaming-based bootstrap for new nodes** — A joining node streams its share of ranges from existing replicas before being marked UP. Bootstrap of a 500 GB node takes ~90 min on 10 GbE.

### Implementation

Token assignment with vnodes (Cassandra `cassandra.yaml`):

```yaml
cluster_name: 'event-analytics'
num_tokens: 256
partitioner: org.apache.cassandra.dht.Murmur3Partitioner
endpoint_snitch: GossipingPropertyFileSnitch
seed_provider:
  - class_name: org.apache.cassandra.locator.SimpleSeedProvider
    parameters:
      - seeds: "10.0.1.10,10.0.2.10,10.0.3.10"
```

Schema with composite partition key:

```sql
CREATE KEYSPACE events
  WITH replication = {
    'class': 'NetworkTopologyStrategy',
    'dc1': 3
  };

CREATE TABLE events.user_events (
    user_id      uuid,
    day_bucket   date,
    event_time   timestamp,
    event_type   text,
    payload      text,
    PRIMARY KEY ((user_id, day_bucket), event_time)
) WITH CLUSTERING ORDER BY (event_time DESC)
  AND compaction = {'class': 'TimeWindowCompactionStrategy',
                    'compaction_window_size': '1',
                    'compaction_window_unit': 'DAYS'};
```

Token-aware client routing (Apache Cassandra Java driver):

```java
CqlSession session = CqlSession.builder()
    .addContactPoints(seeds)
    .withLocalDatacenter("dc1")
    .withConfigLoader(DriverConfigLoader.programmaticBuilder()
        .withString(DefaultDriverOption.LOAD_BALANCING_POLICY_CLASS,
            "DefaultLoadBalancingPolicy")
        .withString(DefaultDriverOption.REQUEST_CONSISTENCY, "LOCAL_QUORUM")
        .build())
    .build();

PreparedStatement ps = session.prepare(
    "INSERT INTO events.user_events (user_id, day_bucket, event_time, " +
    "event_type, payload) VALUES (?, ?, ?, ?, ?)");

session.execute(ps.bind(userId, today, Instant.now(), "click", json));
```

### Tradeoffs

| Approach | Add-node cost | Load balance | Read complexity | Best for |
|----------|--------------|--------------|-----------------|----------|
| Consistent hash + 256 vnodes (chosen) | O(1/N) data moves | std dev ~6% | O(1) coordinator hop | Cassandra/Dynamo-style |
| Range sharding (HBase) | Manual split, expensive | Hotspot-prone | O(1) but skew issues | Sequential scans |
| Modulo hashing | O(N) data moves on resize | Perfect when stable | O(1) | Fixed cluster sizes |
| Rendezvous hashing | O(1/N) | Naturally balanced | O(N) per lookup | Small N (CDN routing) |

### Metrics & Results

- p50 write latency: 1.8 ms, p99: 7.4 ms (SLA: 10 ms)
- p50 read latency: 3.2 ms, p99: 18 ms (SLA: 25 ms)
- Sustained throughput: 95k writes/sec without degradation
- Data balance across nodes: 480–530 GB per node (std dev 4.8%)
- Bootstrap of new node: 87 min for 500 GB at 10 Gbps
- Single-AZ failure drill: zero data loss, p99 read rose to 32 ms during recovery
- Cost: ~$9,100/month for 20x i3.2xlarge EC2 instances (on-demand Linux, us-east-1, $0.624/hour)

### Common Pitfalls / Lessons Learned

1. **Too few vnodes** — Broken: started with 8 vnodes per node "for faster repair." One node ended up with 9% of the data against a fair share of 5%, hit disk-IOPS limit, p99 spiked to 200 ms. Fix: increased to 256 vnodes, decommissioned the hot node, let cluster rebalance over 6 hours.

2. **Bootstrapping a node without waiting for streaming completion** — Broken: an operator marked a new node UP via JMX before it finished streaming. The node received reads, returned empty results, and clients saw missing data. Fix: never override `auto_bootstrap` to false on a new node; always wait for `nodetool netstats` to show streaming complete.

3. **Hot partition: events keyed only by `date:2024-01-01`** — Broken: a daily-aggregate job wrote all events to a single partition key. That partition grew to 8 GB, compaction blocked the node, write latency spiked. Fix: salt the key with `date:2024-01-01:bucket_<0..15>` to spread writes across 16 partitions, then aggregate downstream.

4. **Cross-AZ replication lag during network blips** — Broken: assumed RF=3 across AZs meant zero data loss. A 30s cross-AZ network blip caused hinted handoff to fill disk on one node, taking it down. Fix: monitor `pending_hints_size`, alert > 1 GB, and tune `max_hint_window` (default 3h is too long for large clusters).

### Interview Discussion Points

**Q: Why 256 vnodes specifically? Why not 4096?**
Empirically, 256 vnodes give std dev ~6% on a 20-node cluster — diminishing returns above that. More vnodes increase repair time (more Merkle trees), gossip overhead, and streaming complexity. Cassandra 4.0 lowered default to 16 due to repair-amplification issues, but 256 remains right for clusters that prioritize balance over repair speed.

**Q: How does Cassandra route a write to the correct replica set?**
The coordinator computes `token = murmur3(partition_key)`, finds the first vnode clockwise on the ring, and identifies the next RF-1 distinct physical nodes (skipping replicas of the same node) as the replica set. The Java driver replicates this logic so it can send the write directly to a node in the replica set, saving one hop.

**Q: What happens when you add a 21st node to a 20-node ring?**
The new node generates 256 random tokens, gossips them to peers, and streams the data for those tokens from current owners. Only ~1/21 of data moves (the new node's share). Other nodes' data is untouched. Total bootstrap time ~90 min for 500 GB; cluster serves reads/writes throughout.

**Q: How does rack-awareness (NetworkTopologyStrategy) interact with consistent hashing?**
After computing the natural replica set from the ring, Cassandra adjusts replica selection to spread copies across racks/AZs. If two consecutive ring positions are in the same rack, it skips to the next ring position in a different rack. This guarantees rack-level fault tolerance without modifying the token ring itself.

**Q: How would you detect and resolve a hot partition?**
Use `nodetool tablehistograms` to find partitions with abnormal size or read count. Set partition-size alerts at 100 MB. To resolve, redesign the partition key (add salt or time bucket), backfill data into new partitions, and dual-write during cutover. Cassandra 4.0+ also exposes per-partition metrics via `system_views`.

**Q: How does Cassandra handle a permanent node failure?**
Use `nodetool removenode <host_id>` (or `assassinate` for unreachable nodes). The surviving replicas stream the dead node's ranges to other nodes that become new replicas to maintain RF=3. Hinted handoff covers writes during the gap. Anti-entropy repair (`nodetool repair`) reconciles any divergence afterward.

**Q: Why does Cassandra use Murmur3 instead of a cryptographic hash?**
Speed, not distribution quality. Murmur3 is ~3x faster than MD5 with comparable uniformity for the non-adversarial workload of partition keys. Cryptographic resistance is irrelevant — an attacker cannot bias partition placement in a meaningful way. The CPU savings compound at high write rates (80k+/sec).
