# Design People You May Know (Friend and Connection Recommendation)

## Intuition

> "Most new friendships close a triangle: two people who share a friend, a school or an office meet through it. People You May Know finds the open triangles in a graph of a billion users, ranks them by whether both people would say yes, and must never close a triangle the users would want to stay hidden."

**Key insight:** People You May Know (PYMK) is link prediction on a graph that the recommender itself changes. Three properties make it different from item recommendation. First, **candidate generation is graph traversal**: friends of friends, random walks and graph embeddings, and the cost of a two-hop walk explodes on hub nodes, so every traversal needs a fan-out cap. Second, the outcome is **reciprocal**: an invite that is sent and ignored is worse than no invite, so the ranker must predict P(send) x P(accept), not clicks. Third, the recommendation itself is a **disclosure**: suggesting two people reveals that the system saw something linking them, such as a shared phone contact, and that can expose a therapist's patient list or a hidden relationship. Privacy is part of the candidate filter, not a review at the end.

Mental model: a funnel over the graph. **Generate** a few thousand candidates per user from several graph sources (friends of friends, personalized PageRank, embedding nearest neighbors, imported contacts, shared schools and employers). **Rank** them with a model that predicts that the viewer sends an invite and the target accepts. **Filter** for privacy, blocks and invite spam. **Learn** from new edges, with labels taken from edges that formed after a frozen snapshot of the graph.

Why this system exists: the size of a user's network predicts retention more than almost any other early signal, so every social and professional network invests in PYMK. Twitter's 2013 paper on its Who To Follow service describes it as responsible for creating millions of connections daily. LinkedIn reports that its GNN platform, LiGNN, raised weekly active users by about 0.1% through people recommendations alone. This case study is asked at Meta, LinkedIn, Snap, Pinterest, TikTok and X for senior and staff ML roles, usually as "design friend suggestions" or "design LinkedIn's People You May Know".

This study is distinct from two neighbors:
- [Recommendation Engine](design_recommendation_engine.md) recommends items to users. The item never has to agree. Here the "item" is a person who must accept, and whose privacy is at stake.
- [Marketplace Matching](design_marketplace_matching.md) is also two-sided, but each match is a transaction. Here an edge is permanent and changes the graph that the next round of candidates comes from.

Four shared primitives carry most of the risk, and each has a cross-cutting reference: the graph snapshot and point-in-time features ([Feature Store and Point-in-Time Correctness](cross_cutting/feature_store_and_point_in_time_correctness.md)), the reciprocal score that multiplies two calibrated probabilities ([Model Calibration and Thresholding](cross_cutting/model_calibration_and_thresholding.md)), network-aware A/B testing ([Experimentation and Online Evaluation](cross_cutting/experimentation_and_online_evaluation.md)), and the privacy and exposure review ([Responsible AI, Fairness and Explainability](cross_cutting/responsible_ai_fairness_and_explainability.md)).

**Vocabulary used throughout:**

| Term | Meaning in this study |
|---|---|
| Viewer | The user who sees the suggestion |
| Target | The suggested person |
| FoF | Friends of friends: nodes two hops away that are not yet connected to the viewer |
| Triangle closing | Forming an edge between two people who share a neighbor |
| Adamic-Adar | Sum over common neighbors of 1 / log(degree of that neighbor); hub neighbors count little (§4.1) |
| PPR | Personalized PageRank: random walks that restart at the viewer; visit counts rank nearby nodes (§4.2) |
| Fan-out cap | The most neighbors sampled per node per hop; bounds the cost of a walk through a hub |
| Reciprocal score | P(viewer sends invite) x P(target accepts) (§4.5) |
| Graph snapshot | A frozen copy of the graph at time t0; features come from it, labels from edges formed after it (§4.4) |
| Ego-cluster | A focal user plus their direct connections, used as one randomization unit (§4.7) |

---

## 1. Requirements Clarification

**Functional requirements:**
- For each user, return a ranked list of people to connect with, on several surfaces: a PYMK page, a module in the feed, the post-signup onboarding flow, and the profile page of someone just added.
- Support symmetric graphs (friends, connections) and asymmetric ones (follows). This study uses the symmetric case and notes where follows differ.
- Cold start: a new user with zero connections must get useful suggestions within the first session, from imported contacts, profile fields and the first few edges.
- Respect blocks, "remove suggestion" feedback, privacy settings (hidden friend lists, opt-out of contact matching) and legal deletion requests.
- Show an explanation ("12 mutual connections", "Also at Acme") built only from facts the viewer could already see.
- Limit invite spam: cap invites per sender per day and suppress suggestions of targets who already receive more invites than they answer.

**Non-functional requirements:**
- Page latency p99 under 150 ms for the PYMK module, served from precomputed candidates plus an online rerank.
- Freshness: a new edge (the user just connected with someone) should change the suggestions within minutes on the next page load, not at tomorrow's batch.
- Scale: about 1B users and 100B undirected edges (sized in §2).
- Privacy: no suggestion may rely only on a signal the user did not agree to share, and no explanation may reveal one.

**Clarify these with the interviewer (they change the design):**
- Symmetric or asymmetric graph? A follow does not need acceptance, so the ranker becomes P(follow) x P(follow-back or engagement).
- What is the success metric? Accepted connections per viewer, connections that lead to interaction within 30 days, or long-term retention of new users.
- Is contact upload in scope? It is the strongest cold-start signal and the largest privacy risk.
- Are there professional constraints (recruiters, sales prospecting) that make invite spam a business model to defend against?

**Out of scope:** search for a named person, group or page recommendations, the messaging system, and the anti-abuse system for fake accounts (we consume its scores).

---

## 2. Scale Estimation

**Graph (assumptions for this exercise):**
- 1B users, 700M monthly active.
- Average degree 200, so 1B x 200 / 2 = **100B undirected edges**.
- Degree follows a power law: most users have under 500 connections and a few thousand accounts have millions.

**Graph storage:**
- Compressed sparse row with 32-bit ids, both directions: 100B x 2 x 4 B = **800 GB** for adjacency alone, before edge features (time of connection, interaction strength). That does not fit one server, so the graph is sharded by user id across about 16 to 32 machines with replicas. For comparison, Twitter's Who To Follow paper (WWW 2013) held its whole graph, more than 20B edges among active users in August 2012, in memory on one server at about 5 bytes per edge, on machines with 72 GB and later 144 GB of RAM. The single-server design was a deliberate tradeoff for speed of building, and the authors projected 24 to 36 months of headroom.

**Two-hop cost:**
- Friendship paradox: your friends have more friends than you do on average, so the sum of friend degrees is far above 200 x 200. With heavy tails, a typical user's raw two-hop path count is in the hundreds of thousands, and a user connected to a few hubs reaches millions.
- With a fan-out cap of 200 neighbors per friend: 200 friends x 200 = **40k paths per user**, bounded.
- Daily batch for 700M active users x 40k paths = 2.8e13 path visits per day. At about 1e8 path visits per core-second in a compiled graph engine, that is 2.8e5 core-seconds, about 80 core-hours per day of pure traversal, plus shuffle and scoring.

**Candidates and ranking:**
- Store the top 500 candidates per active user after the batch: 700M x 500 x 12 B (target id + score + source flags) = **4.2 TB** in a key-value store.
- PYMK module requests: 20k/s at peak. Each reranks about 500 candidates with fresh features: 1e7 candidate scores/s, about 100 CPU cores for a GBDT ranker at 10 microseconds per candidate.

**Embeddings:**
- 1B users x 64 floats x 4 B = 256 GB for a GraphSAGE embedding table; an ANN index with 8-bit quantization cuts it to 64 GB, small enough to replicate.

**Training data:**
- New edges per day: assume 200M accepted connections. Positives come from these, negatives from impressions that were not acted on. A 28-day window gives about 5.6B positives, down-sampled for training.

---

## 3. High-Level Architecture

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    snap("Graph snapshot<br/>daily, sharded CSR")
    subgraph CG["Candidate sources · batch"]
        fof("FoF<br/>Adamic-Adar, capped")
        ppr("PPR walks<br/>circle of trust")
        emb("GraphSAGE<br/>ANN neighbors")
        attr("Shared attributes<br/>school, employer, city")
    end
    merge("Merge + dedup<br/>top 500 per user")
    kv("Candidate store<br/>4.2 TB KV")
    req(["PYMK request"])
    rt("Real-time sources<br/>new edges, contacts")
    rank("Ranker<br/>P(send) x P(accept)")
    priv("Privacy + spam gate<br/>blocks, hub contacts")
    out(["Top 10 + explanation"])

    snap --> CG
    CG --> merge --> kv
    req --> kv --> rank
    req --> rt --> rank
    rank --> priv --> out

    class snap base
    class fof,ppr,emb,attr frozen
    class merge,kv base
    class req io
    class rt req
    class rank train
    class priv mathOp
    class out io
```

Batch path: a daily snapshot of the graph feeds several candidate generators, each strong on different users (FoF for dense networks, embeddings and shared attributes for sparse ones). The merged top 500 per user goes to a key-value store. Online path: the request reads the stored candidates, adds real-time candidates from edges formed since the snapshot, ranks with fresh features, and passes the privacy and spam gate before rendering.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    ev(["Impression · invite<br/>accept · remove · block"])
    kafka@{ icon: "logos:kafka", form: "square", label: "Kafka<br/>graph + feedback events", pos: "b", h: 44 }
    edges("Edge store<br/>source of truth")
    snapj("Snapshot job<br/>graph at t0")
    lab("Label join<br/>edges formed in t0..t1")
    tr("Retrain<br/>ranker daily, GNN weekly")
    rtc("Recent-edge cache<br/>last 24 h per user")
    serve(["Serving"])

    ev --> kafka --> edges --> snapj --> lab --> tr --> serve
    kafka --> rtc -.->|"seconds"| serve

    class ev io
    class edges,snapj base
    class lab mathOp
    class tr train
    class rtc req
    class serve io
```

Feedback path: graph changes and suggestion feedback flow through a log. The snapshot job freezes the graph at t0, and the label join takes edges formed between t0 and t1 as positives with features read from the t0 snapshot. A recent-edge cache gives the serving path the last 24 hours of edges so a new connection updates suggestions at once.

**Component inventory:**
- Edge store: the source of truth for connections, blocks and pending invites, sharded by user id.
- Graph engine: in-memory sharded CSR built from the daily snapshot, running FoF and PPR in batch.
- GNN trainer and embedding job: GraphSAGE trained weekly, embeddings inferred daily for all users and on demand for new users.
- Candidate store: precomputed top 500 per user with source flags (which generator found each candidate).
- Ranker: a GBDT or small MLP with two heads, P(send) and P(accept), served on CPU.
- Gate: blocks, removed suggestions, privacy rules, invite-spam limits and explanation building.

---

## 4. Component Deep Dives

### 4.1 Friends-of-friends with a fan-out cap and Adamic-Adar

The first candidate source in every PYMK system is friends of friends, because most new edges close a triangle. The naive version expands every friend's full neighbor list. That has two defects: its cost is the sum of friend degrees, so one hub friend with a million connections makes one user's request touch a million nodes, and a plain expansion returns the viewer, existing friends and blocked users unless each is excluded.

The fix samples at most a fixed number of neighbors per friend, rescales the sampled count so the expected score does not change, weights each path by **Adamic-Adar** (1 / log of the middle node's degree, so a path through a hub counts little), and excludes self, current friends, blocked users and pending invites.

```python
from __future__ import annotations

import math
import random
from collections import Counter, defaultdict

Graph = dict[int, set[int]]


def power_law_graph(n: int, m: int = 5, seed: int = 0) -> Graph:
    """Preferential attachment: a few hubs with huge degree, like a real social graph."""
    rng = random.Random(seed)
    g: Graph = defaultdict(set)
    targets: list[int] = list(range(m))
    for v in range(m, n):
        for u in set(rng.choices(targets, k=m)):
            g[u].add(v)
            g[v].add(u)
        targets.extend(g[v])
        targets.extend([v] * m)
    return g


# BROKEN: expand every friend's full friend list. One friend who is a hub with
# 50k connections makes this request touch 50k nodes, and nothing removes the
# viewer, existing friends, or blocked users from the output.
def fof_broken(g: Graph, u: int) -> Counter[int]:
    out: Counter[int] = Counter()
    for f in g[u]:
        for c in g[f]:
            out[c] += 1
    return out


# FIX: sample at most `cap` neighbors of each friend, weight each path by
# Adamic-Adar (1 / log degree of the middle node, so a hub path counts little),
# and drop self, existing friends, and blocked or pending pairs.
def fof_candidates(g: Graph, u: int, blocked: set[int], cap: int = 200,
                   k: int = 500, rng: random.Random | None = None) -> list[tuple[int, float]]:
    rng = rng or random.Random(0)
    exclude = g[u] | blocked | {u}
    score: defaultdict[int, float] = defaultdict(float)
    for f in g[u]:
        nbrs = g[f]
        sample = rng.sample(sorted(nbrs), cap) if len(nbrs) > cap else nbrs
        weight = 1.0 / math.log(max(len(nbrs), 2))
        scale = len(nbrs) / len(sample)                  # unbiased under sampling
        for c in sample:
            if c not in exclude:
                score[c] += weight * scale
    return sorted(score.items(), key=lambda kv: -kv[1])[:k]


if __name__ == "__main__":
    g = power_law_graph(200_000)
    hubs = sorted(g, key=lambda v: -len(g[v]))[:20]
    u = 10**9                                            # a new user who follows 20 hubs
    for h in hubs:
        g[u].add(h)
        g[h].add(u)
    print(f"user {u}: {len(g[u])} friends, largest friend degree {len(g[hubs[0]]):,}")

    raw = fof_broken(g, u)
    leaked = sum(1 for c in raw if c == u or c in g[u])
    print(f"broken: {sum(len(g[f]) for f in g[u]):,} paths walked, {len(raw):,} candidates, "
          f"{leaked} are the user or existing friends")

    blocked = {c for c, _ in raw.most_common(5) if c != u and c not in g[u]}
    top = fof_candidates(g, u, blocked)
    walked = sum(min(len(g[f]), 200) for f in g[u])
    bad = [c for c, _ in top if c == u or c in g[u] or c in blocked]
    print(f"fixed: {walked:,} paths walked, {len(top)} candidates, {len(bad)} excluded pairs leaked")
```

Output: the broken version walks 17,627 paths for one user who follows 20 hubs, returns 16,303 candidates, and 21 of them are the user or existing friends. The fixed version walks 4,000 paths, returns the top 500, and leaks no excluded pair. On a real graph with million-follower hubs the gap is three orders of magnitude, and the broken version also produces "suggest yourself" and "suggest someone you blocked" bugs, the second of which is a safety incident.

Two production notes. The Adamic-Adar weight is the same idea as the fan-out cap applied to scoring: a shared hub (a celebrity, a large company page) says little about whether two people know each other. And the exclusion set must be read from the live edge store at serving time as well, because an edge or block created after the snapshot is not in the batch output.

### 4.2 Personalized PageRank: the circle of trust

FoF only sees two hops and weights all mutual friends alike. Personalized PageRank runs random walks from the viewer that restart with a fixed probability, so nodes reached by many short paths get high visit counts. Twitter's Who To Follow (Gupta et al., WWW 2013) calls the top of this ranking the user's **circle of trust**, computes it with an egocentric random walk in its Cassovary graph engine, and recomputes it from scratch on each request. The paper uses about 500 top-ranked nodes from the circle as the "hubs" side of a SALSA bipartite graph, with the accounts they follow on the "authorities" side, and ranks the authorities as follow suggestions.

```python
from __future__ import annotations

import random
from collections import Counter

Graph = dict[int, set[int]]


def circle_of_trust(g: Graph, u: int, walks: int = 2_000, reset: float = 0.3,
                    max_out: int = 100, top: int = 500,
                    rng: random.Random | None = None) -> list[tuple[int, float]]:
    """Monte Carlo personalized PageRank: walks restart at u with probability
    `reset`, so visit counts concentrate on nodes many short paths reach.
    Large out-degree lists are sampled down to `max_out` before each step."""
    rng = rng or random.Random(0)
    visits: Counter[int] = Counter()
    for _ in range(walks):
        v = u
        while True:
            nbrs = g[v]
            if not nbrs or rng.random() < reset:
                break
            pool = sorted(nbrs)
            if len(pool) > max_out:
                pool = rng.sample(pool, max_out)
            v = rng.choice(pool)
            visits[v] += 1
    total = sum(visits.values())
    ranked = [(v, c / total) for v, c in visits.most_common() if v != u]
    return ranked[:top]


if __name__ == "__main__":
    rng = random.Random(1)
    g: Graph = {i: set() for i in range(5_000)}
    for i in range(5_000):                                # ring of cliques + noise
        for j in range(i + 1, i + 6):
            g[i].add(j % 5_000); g[j % 5_000].add(i)
        k = rng.randrange(5_000)
        g[i].add(k); g[k].add(i)
    cot = circle_of_trust(g, 0)
    near = sum(1 for v, _ in cot[:20] if min(v, 5_000 - v) <= 15)
    print(f"{len(cot)} nodes in circle; {near} of the top 20 are within 15 ring steps of user 0")
```

On a ring of small cliques with random long-range edges, 19 of the top 20 nodes in user 0's circle are within 15 ring steps, so the walk finds the local community even though random edges connect every node to distant ones. The parameters matter: a reset probability of 0.3 gives an average walk of about 2.3 steps, which keeps the circle local. A lower reset reaches further and drifts toward globally popular nodes. The `max_out` cap does for walks what the fan-out cap does for FoF.

<!-- clip walks-that-keep-coming-home -->

PPR has a cost advantage for asymmetric graphs: a follow graph has users who follow thousands of accounts, and a few thousand walks of a few steps each is far cheaper than a full two-hop expansion. Its weakness is the same as FoF's: a user with no edges has no walks.

### 4.3 GraphSAGE embeddings for retrieval and cold start

Graph embeddings add a third source with two strengths: they find people beyond two hops who share a community, and an **inductive** model such as GraphSAGE computes an embedding from profile features plus whatever neighbors exist, so a user who joined one minute ago still gets a vector. The model below uses mean aggregation over sampled neighbors for two hops and trains with an in-batch softmax on existing edges. Retrieval is cosine nearest neighbors over all user embeddings, served from an ANN index.

The detail that decides cold-start quality is **neighbor dropout**: during training, a share of nodes has its neighbor list removed, so the model learns to produce a useful embedding from features alone. Without it, the model only ever sees nodes with neighbors, and a zero-degree node at serving time is out of distribution.

```python
from __future__ import annotations

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F


def sample_neighbors(adj: list[np.ndarray], nodes: torch.Tensor, fanout: int,
                     rng: np.random.Generator,
                     drop: float = 0.0) -> tuple[torch.Tensor, torch.Tensor]:
    """Fixed-fanout sampling, padded. The cap bounds cost for hub nodes, and a
    node with no edges gets an all-masked row, so it falls back to its features."""
    idx = np.zeros((len(nodes), fanout), dtype=np.int64)
    mask = np.zeros((len(nodes), fanout), dtype=np.float32)
    for i, v in enumerate(nodes.tolist()):
        nb = adj[v]
        if len(nb) and rng.uniform() >= drop:          # drop: train the cold path
            pick = rng.choice(nb, size=fanout, replace=len(nb) < fanout)
            idx[i], mask[i] = pick, 1.0
    return torch.from_numpy(idx), torch.from_numpy(mask)


class SAGELayer(nn.Module):
    def __init__(self, d_in: int, d_out: int) -> None:
        super().__init__()
        self.self_lin = nn.Linear(d_in, d_out)
        self.nbr_lin = nn.Linear(d_in, d_out)

    def forward(self, h_self: torch.Tensor, h_nbr: torch.Tensor,
                mask: torch.Tensor) -> torch.Tensor:
        # h_nbr: (B, fanout, d). Masked mean so zero-degree nodes add nothing.
        denom = mask.sum(1, keepdim=True).clamp(min=1.0)
        agg = (h_nbr * mask.unsqueeze(-1)).sum(1) / denom
        return F.relu(self.self_lin(h_self) + self.nbr_lin(agg))


class GraphSAGE(nn.Module):
    """Two hops, mean aggregation, inductive: the input is profile features,
    not a per-user ID embedding, so a user who joined a minute ago has a vector."""

    def __init__(self, d_feat: int, d_hid: int = 64, d_out: int = 32) -> None:
        super().__init__()
        self.l1 = SAGELayer(d_feat, d_hid)
        self.l2 = SAGELayer(d_hid, d_out)

    def embed(self, x: torch.Tensor, adj: list[np.ndarray], nodes: torch.Tensor,
              fanout: tuple[int, int], rng: np.random.Generator,
              drop: float = 0.0) -> torch.Tensor:
        n1, m1 = sample_neighbors(adj, nodes, fanout[0], rng, drop)         # (B, f1)
        n2, m2 = sample_neighbors(adj, n1.flatten(), fanout[1], rng)        # (B*f1, f2)
        h_n1 = self.l1(x[n1.flatten()], x[n2], m2).view(len(nodes), fanout[0], -1)
        n0, m0 = sample_neighbors(adj, nodes, fanout[1], rng, drop)
        h_self = self.l1(x[nodes], x[n0], m0)
        return F.normalize(self.l2(h_self, h_n1, m1), dim=-1)


def sbm(n_comm: int, size: int, p_in: float, d_feat: int,
        rng: np.random.Generator) -> tuple[np.ndarray, torch.Tensor, np.ndarray]:
    """Communities stand for schools and companies. Profile features are a noisy
    view of the community, as a listed employer or school would be."""
    n = n_comm * size
    comm = np.repeat(np.arange(n_comm), size)
    centers = rng.normal(size=(n_comm, d_feat))
    x = centers[comm] + 0.8 * rng.normal(size=(n, d_feat))
    edges = []
    for c in range(n_comm):
        members = np.arange(c * size, (c + 1) * size)
        iu = np.triu_indices(size, 1)
        keep = rng.uniform(size=len(iu[0])) < p_in
        edges.append(np.stack([members[iu[0][keep]], members[iu[1][keep]]], 1))
    return np.concatenate(edges), torch.tensor(x, dtype=torch.float32), comm


if __name__ == "__main__":
    torch.manual_seed(0)
    rng = np.random.default_rng(0)
    edges, x, comm = sbm(n_comm=200, size=50, p_in=0.15, d_feat=16, rng=rng)
    n = len(x)
    cold = rng.choice(n, size=300, replace=False)        # users who just signed up
    is_cold = np.zeros(n, bool); is_cold[cold] = True
    keep = ~(is_cold[edges[:, 0]] | is_cold[edges[:, 1]])
    train_edges = edges[keep]
    adj = [[] for _ in range(n)]
    for u, v in train_edges:
        adj[u].append(v); adj[v].append(u)
    adj = [np.array(a, dtype=np.int64) for a in adj]

    model = GraphSAGE(d_feat=16)
    opt = torch.optim.Adam(model.parameters(), lr=3e-3)
    for step in range(300):                              # in-batch softmax on edges
        batch = train_edges[rng.choice(len(train_edges), 512)]
        a = model.embed(x, adj, torch.from_numpy(batch[:, 0]), (10, 5), rng, drop=0.3)
        b = model.embed(x, adj, torch.from_numpy(batch[:, 1]), (10, 5), rng)
        loss = F.cross_entropy(a @ b.T / 0.1, torch.arange(len(batch)))
        opt.zero_grad(); loss.backward(); opt.step()

    with torch.no_grad():
        z = model.embed(x, adj, torch.arange(n), (10, 5), rng)
    true_friends = {u: set() for u in cold}
    for u, v in edges:
        if is_cold[u]: true_friends[u].add(v)
        if is_cold[v]: true_friends[v].add(u)
    hits = total = 0
    for u in cold:
        scores = z @ z[u]
        scores[u] = -1.0
        top = set(torch.topk(scores, 50).indices.tolist())
        hits += len(top & true_friends[u]); total += len(true_friends[u])
    print(f"final loss {loss.item():.3f}")
    print(f"cold users (0 edges): GraphSAGE recall@50 {hits / total:.2f}, "
          f"friends-of-friends recall@50 0.00 (no friends to expand)")
```

On a graph of 200 communities (schools and employers) with noisy profile features, 300 users have all their edges hidden to act as new signups. With neighbor dropout at 0.3, GraphSAGE recall@50 for those users is 0.49. The same model trained without dropout scores 0.06 on the same users, and friends of friends scores 0 because there is nothing to expand. Neighbor dropout costs a little accuracy on well-connected users, so production systems either keep the rate moderate or train a separate cold-start head.

At scale the same structure holds with a framework (PyTorch Geometric, DGL) and distributed neighbor sampling. Pinterest's PinSage (Ying et al., KDD 2018) trained a GraphSAGE-style model on a graph of 3 billion nodes (pins and boards) and 18 billion edges by sampling neighborhoods with random walks instead of operating on the full graph. LinkedIn's LiGNN (KDD 2024) reports a 7x training speedup on LinkedIn graphs and handles cold start with graph densification. The module [Graph Neural Networks](../graph_neural_networks/graph_neural_networks.md) covers the layer types and sampling methods.

### 4.4 Training labels from a frozen snapshot

The training set for the ranker pairs each candidate with a label: did an edge form? The leak is in the features. If the training job reads common neighbors and degrees from the live graph, every positive pair's features already include edges that formed during the label window, including the predicted edge itself. Offline AUC goes up, and the model that ships has learned a feature distribution the serving path never sees, because at serving time the edge does not exist yet.

```python
from __future__ import annotations

import random
from collections import defaultdict

import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score

Graph = dict[int, set[int]]


def grow(g: Graph, n_new_edges: int, rng: random.Random) -> list[tuple[int, int]]:
    """Add edges mostly by triadic closure (friend of a friend), some at random.
    Low-degree users gain proportionally more edges: they are new and still building."""
    nodes = list(g)
    added: list[tuple[int, int]] = []
    while len(added) < n_new_edges:
        u = rng.choice(nodes)
        if rng.random() < 0.7 and g[u]:
            f = rng.choice(sorted(g[u]))
            v = rng.choice(sorted(g[f])) if g[f] else rng.choice(nodes)
        else:
            v = rng.choice(nodes)
        if v != u and v not in g[u]:
            g[u].add(v); g[v].add(u); added.append((u, v))
    return added


def features(g: Graph, pairs: list[tuple[int, int]]) -> np.ndarray:
    return np.array([[len(g[u] & g[v]), np.log1p(len(g[u])), np.log1p(len(g[v]))]
                     for u, v in pairs], dtype=float)


def snapshot(g: Graph) -> Graph:
    return {k: set(v) for k, v in g.items()}


def negatives(g: Graph, k: int, rng: random.Random) -> list[tuple[int, int]]:
    nodes, out = list(g), []
    while len(out) < k:
        u = rng.choice(nodes)
        hop2 = [c for f in list(g[u])[:20] for c in list(g[f])[:20] if c != u and c not in g[u]]
        v = rng.choice(hop2) if hop2 and rng.random() < 0.2 else rng.choice(nodes)
        if v != u and v not in g[u]:
            out.append((u, v))
    return out


if __name__ == "__main__":
    rng = random.Random(0)
    g: Graph = defaultdict(set)
    for v in range(1, 20_000):                           # sparse seed graph
        for u in rng.sample(range(v), k=min(v, 2)):
            g[u].add(v); g[v].add(u)
    grow(g, 40_000, rng)

    def window(g: Graph) -> tuple[Graph, list, list, Graph]:
        t0 = snapshot(g)                                 # graph at the start of the window
        neg = negatives(t0, 20_000, rng)
        pos = grow(g, 20_000, rng)                        # edges formed during the window
        neg = [(u, v) for u, v in neg if v not in g[u]]   # connected later: not a negative
        return t0, pos, neg, snapshot(g)                  # last item: graph at window end

    t0_a, pos_a, neg_a, t1_a = window(g)
    t0_b, pos_b, neg_b, t1_b = window(g)
    y_a = np.r_[np.ones(len(pos_a)), np.zeros(len(neg_a))]
    y_b = np.r_[np.ones(len(pos_b)), np.zeros(len(neg_b))]

    # BROKEN: features read from the graph at the END of the label window, i.e.
    # the live graph when the training job runs. Every positive pair's degrees
    # already include the very edge being predicted.
    leaky = LogisticRegression().fit(features(t1_a, pos_a + neg_a), y_a)
    auc_offline = roc_auc_score(y_b, leaky.predict_proba(features(t1_b, pos_b + neg_b))[:, 1])
    auc_serving = roc_auc_score(y_b, leaky.predict_proba(features(t0_b, pos_b + neg_b))[:, 1])

    # FIX: features read from the snapshot taken at the START of the window,
    # which is exactly what the serving path sees before the edge exists.
    clean = LogisticRegression().fit(features(t0_a, pos_a + neg_a), y_a)
    auc_clean = roc_auc_score(y_b, clean.predict_proba(features(t0_b, pos_b + neg_b))[:, 1])

    print(f"leaky model, offline AUC (leaky test features): {auc_offline:.3f}")
    print(f"leaky model, AUC on serving-time features:      {auc_serving:.3f}")
    print(f"snapshot model, AUC on serving-time features:   {auc_clean:.3f}")
```

| Model | Features at | AUC |
|---|---|---|
| Trained on live-graph features | End of window (offline test) | 0.785 |
| Same model | Start of window (what serving sees) | 0.674 |
| Trained on snapshot features | Start of window | 0.679 |

The leaky model reports 0.785 offline and delivers 0.674 at serving. The 0.11 gap is the danger, more than the small loss in real quality: a team comparing models offline would pick features and architectures by a number that does not exist in production. The fix is a frozen snapshot at t0 for features and edges formed in (t0, t1] for labels, the same as-of rule described in [Feature Store and Point-in-Time Correctness](cross_cutting/feature_store_and_point_in_time_correctness.md). Negatives need the same care: a pair that was not connected at t0 but connected inside the window is a positive, not a negative, so the code drops such pairs from the negatives. An edge that formed after t1 but before training ran belongs to the next window: leave the pair out.

<!-- clip join-looks-only-backward -->

### 4.5 Ranking for reciprocity: P(send) x P(accept)

A suggestion succeeds only if two people act: the viewer sends an invite and the target accepts it. A model trained only on viewer clicks learns that people click famous or attractive profiles, and those targets ignore most invites from strangers. The result is many pending invites, low acceptance, and a flood of unwanted invites to a few popular users, who then disable invites or leave.

The ranker has two heads trained on different labels: P(send | impression), from the viewer's behavior, and P(accept | invite), from the target's response to past invites. The ranking score is their product, which is the expected accepted connections per impression. A per-target inbound cap limits how many viewers see the same popular target per day.

```python
from __future__ import annotations

import numpy as np


def rank_slots(score: np.ndarray, target: np.ndarray, slots: int,
               inbound_cap: int | None = None) -> np.ndarray:
    """score, target: (viewers, candidates). Return chosen candidate columns per
    viewer. With inbound_cap, each target is shown to at most that many viewers
    per day, so one popular profile cannot absorb everyone's invites."""
    shown = np.zeros(target.max() + 1, dtype=np.int64)
    order = np.argsort(-score, axis=1)
    chosen = np.full((len(score), slots), -1)
    for i in range(len(score)):
        k = 0
        for j in order[i]:
            t = target[i, j]
            if inbound_cap is not None and shown[t] >= inbound_cap:
                continue
            chosen[i, k] = j; shown[t] += 1; k += 1
            if k == slots:
                break
    return chosen


if __name__ == "__main__":
    rng = np.random.default_rng(0)
    viewers, cands, slots, n_targets = 20_000, 50, 5, 30_000
    popularity = rng.pareto(1.2, n_targets) + 1.0         # a few very popular profiles
    target = rng.choice(n_targets, size=(viewers, cands), p=popularity / popularity.sum())
    pop = np.log(popularity[target])
    pop = (pop - pop.mean()) / pop.std()                  # standardized popularity
    affinity = rng.normal(size=(viewers, cands))          # mutuals, shared school, ...
    p_send = 1 / (1 + np.exp(-(-2.0 + 0.8 * affinity + 0.9 * pop)))   # people click famous names
    p_accept = 1 / (1 + np.exp(-(0.3 + 1.2 * affinity - 1.1 * pop)))  # famous people ignore strangers

    for name, score, cap in [("P(send)", p_send, None),
                             ("P(send) x P(accept)", p_send * p_accept, None),
                             ("P(send) x P(accept), cap 20", p_send * p_accept, 20)]:
        c = rank_slots(score, target, slots, cap)
        rows = np.arange(viewers)[:, None]
        s, a = p_send[rows, c], p_accept[rows, c]
        inbound = np.bincount(target[rows, c].ravel(), weights=s.ravel(), minlength=n_targets)
        print(f"{name:>28}: invites {s.sum():7.0f}  accepted {(s * a).sum():6.0f}  "
              f"accept rate {(s * a).sum() / s.sum():.2f}  max inbound/target {inbound.max():5.0f}")
```

| Ranking | Invites | Accepted | Accept rate | Max invites to one target |
|---|---|---|---|---|
| P(send) | 53,193 | 26,164 | 0.49 | 6,241 |
| P(send) x P(accept) | 45,255 | 32,463 | 0.72 | 1,982 |
| Product with inbound cap 20 | 21,706 | 19,401 | 0.89 | 15 |

The product score sends fewer invites and gets 24% more accepted connections, and the most-targeted profile receives a third as many invites.

<!-- clip famous-profile-collects-every-invite -->

The cap of 20 protects popular targets completely but costs 40% of accepted connections in this simulation, because the slots it frees go to weaker candidates. The right cap comes from the target side: the number of invites a person typically answers per day, not a global constant. Both heads feed a product, so both must be calibrated per surface; a P(accept) head that over-predicts by 2x on new users doubles their weight in every viewer's ranking (see [Model Calibration and Thresholding](cross_cutting/model_calibration_and_thresholding.md)).

Useful ranker features, all read as of the snapshot: Adamic-Adar and common-neighbor counts, PPR score, embedding cosine, shared school or employer with overlapping dates, the target's recent acceptance rate and pending inbound invites, the viewer's invite history, time since either side joined, and how many generators proposed the pair.

### 4.6 The privacy gate and safe explanations

A PYMK suggestion is evidence that the system knows something links two people. When that link is a shared phone contact or a shared location, the suggestion can reveal a fact neither person agreed to share. In 2016 Kashmir Hill, then at Fusion, reported that Facebook's PYMK suggested a psychiatrist's patients to one another; the psychiatrist suspected location data, Hill suspected the shared phone number in contact lists, and Facebook said the feature uses many factors including imported contacts and could not confirm the cause. The same reporting described a similar case among parents who attended a meeting for families of suicidal teenagers.

The structural lesson: a contact or location node held by many otherwise unconnected people (a clinic, a counselor, a support group venue) links strangers who share nothing else. The gate below suppresses a candidate whose only evidence is such a high fan-in node, and the explanation builder shows only reasons the viewer could already see.

```python
from __future__ import annotations

from dataclasses import dataclass
from typing import Literal

Kind = Literal["mutual", "school", "company", "contact", "location"]
SHOWABLE: frozenset[str] = frozenset({"mutual", "school", "company"})


@dataclass(frozen=True)
class Signal:
    kind: Kind
    via: str                  # the shared node: a friend id, a school, a phone hash
    via_fan_in: int           # how many users share this node
    visible_to_viewer: bool   # e.g. the mutual friend's friend list is public to the viewer


def gate(signals: list[Signal], hub_fan_in: int = 50) -> bool:
    """Suggest only if some signal is not a lone high-fan-in contact or location.
    One phone number held by 300 strangers (a clinic, a counselor) links people
    who share nothing else, and the suggestion itself reveals that link."""
    strong = [s for s in signals
              if not (s.kind in ("contact", "location") and s.via_fan_in > hub_fan_in)]
    return len(strong) > 0


def explanation(signals: list[Signal]) -> str | None:
    """Show only reasons the viewer could already see. Never name a contact
    upload or a location as the reason."""
    shown = [s for s in signals if s.kind in SHOWABLE and s.visible_to_viewer]
    mutuals = sum(1 for s in shown if s.kind == "mutual")
    if mutuals:
        return f"{mutuals} mutual connection{'s' if mutuals > 1 else ''}"
    other = next((s for s in shown if s.kind in ("school", "company")), None)
    return f"Also at {other.via}" if other else None


if __name__ == "__main__":
    clinic = [Signal("contact", "phone:9f2c", via_fan_in=340, visible_to_viewer=False)]
    assert not gate(clinic)                                  # suppressed

    coworker = [Signal("company", "Acme", 5_000, True),
                Signal("contact", "phone:9f2c", 340, False)]
    assert gate(coworker) and explanation(coworker) == "Also at Acme"

    friends = [Signal("mutual", "u17", 1, True), Signal("mutual", "u88", 1, False),
               Signal("location", "geo:hash", 12, False)]
    assert explanation(friends) == "1 mutual connection"     # hidden mutual not counted
    print("privacy gate checks pass")
```

The rules this code encodes:
- **No lone sensitive signal.** A candidate needs at least one signal that is not a high-fan-in contact or location. The fan-in threshold is a policy choice; 50 is a placeholder.
- **Explanations from visible facts only.** Count only mutual connections whose friend lists are visible to the viewer, and never say "you have each other's phone number" or "you were both near X".
- **Opt-outs are hard filters.** A user who turned off contact matching is neither a source nor a target of contact-based candidates, in both directions.
- **Blocks are symmetric and permanent for PYMK.** Never suggest a blocked user to the blocker, the blocker to the blocked user, or either one through the other.

Differential privacy has a narrower role here than in analytics. It protects aggregate statistics, such as published counts of connections by school, and model training data through DP-SGD, but a single suggestion is a deterministic disclosure about two people that DP noise does not hide. The tools are in [Privacy-Preserving ML](../privacy_preserving_ml/privacy_preserving_ml.md); the review process for sensitive inferences is in [Responsible AI, Fairness and Explainability](cross_cutting/responsible_ai_fairness_and_explainability.md).

### 4.7 Measuring PYMK online: network effects in A/B tests

A standard A/B test randomizes users independently. PYMK breaks the independence assumption: a treated viewer who sends more invites raises the inbox and the connection count of control users. Some of the treatment effect leaks into control, which biases the estimate toward zero, and the "accepted connections" metric is shared by both arms. LinkedIn's ego-cluster paper (Saint-Jacques et al., 2019) proposes randomizing ego networks, a focal member plus their direct connections, as clusters, and notes that Bernoulli randomization with a two-sample t-test ignores network effects and can be badly biased.

<!-- clip treated-invites-lift-the-control-arm -->

Practical choices:
- **Viewer-side metrics only for fast iteration:** invites sent and accepted per treated viewer, measured within the treated arm. Accept that the absolute effect is biased.
- **Cluster randomization for launch decisions:** assign graph clusters (from community detection on the snapshot) or ego-clusters to arms, at the cost of statistical power.
- **Two-sided readout:** measure the invite load on targets in each arm, because a ranker can win on viewer metrics by flooding a few targets.

Holdout design and power calculations are covered in [Experimentation and Online Evaluation](cross_cutting/experimentation_and_online_evaluation.md).

### 4.8 Serving: batch candidates plus real-time freshness

The batch pipeline runs on yesterday's snapshot. That misses the most valuable moment: right after a user connects with someone new, the friends of that new connection are the best candidates. The serving path therefore merges the stored top 500 with real-time candidates:
- **Recent-edge expansion:** for each edge the viewer formed in the last 24 hours (from the recent-edge cache), take the capped neighbors of the new connection. Twitter's paper describes the same idea for its circle of trust: compute it for the set of the user plus the accounts they just followed.
- **Contact import:** when a new user uploads contacts, match hashed identifiers against existing users who allow contact matching, and score those candidates at once.
- **On-demand embedding:** for a new user, run the GraphSAGE model on their profile features and first edges, and query the ANN index.

Exclusions are re-applied online from the live edge store, so a connection made 10 seconds ago does not reappear as a suggestion.

---

## 5. Design Decisions & Tradeoffs

**Decision 1: Candidate sources.**

| Source | Strong for | Weak for | Cost |
|---|---|---|---|
| FoF with Adamic-Adar | Dense networks, triangle closing | New users, cross-community ties | Bounded by fan-out cap |
| PPR walks | Asymmetric follow graphs, multi-hop | New users | Walks per user x steps |
| GraphSAGE + ANN | Sparse users, communities beyond 2 hops | Fine local structure | Weekly training, ANN serving |
| Shared attributes | Cold start, professional graphs | Large employers (everyone at a big company) | Inverted index lookups |
| Contact import | Day-one users | Privacy, needs consent | Hash matching at signup |

Use all of them and record which source found each candidate; the source flags are ranker features and a diagnostic when one source breaks.

**Decision 2: Batch precompute vs online computation.**
Online FoF for every page view costs 40k path visits per request, about 8e8 per second at 20k requests/s. At 1e8 visits per core-second that is only about 8 cores, so the traversal itself is not the problem. The problem is around it: each request must read 200 neighbor lists spread over all shards inside a 150 ms budget, and every serving region needs a full copy of the graph in memory. Batch precompute moves that to a daily job and leaves a cheap online rerank. The cost of batch is staleness, which the real-time sources (§4.8) cover for the cases that matter.

**Decision 3: One sharded graph vs single-machine replicas.**
Twitter's 2013 design held the whole graph on each server and replicated it for fault tolerance, which removed partitioning and cross-machine walks. At 800 GB of adjacency that is no longer possible on commodity hardware, so the graph is sharded by user id. Two-hop traversals then cross shards, and the batch job is written as a shuffle (join edges with edges) rather than pointer chasing.

**Decision 4: GBDT ranker vs GNN ranker.**
A GBDT on graph features (Adamic-Adar, PPR score, embedding cosine) is easy to train, debug and calibrate. A GNN ranker that scores the pair from both neighborhoods can learn structure that hand features miss; Snap's GraFRank (WWW 2021) reports 30% better MRR on candidate retrieval and 20% on ranking than prior methods on Snapchat data. Start with GBDT plus embedding features; move to a GNN ranker when the hand-feature model plateaus.

**Decision 5: Product score vs a learned joint model.**
The product P(send) x P(accept) assumes the two events are independent given the features. A single model trained on "impression led to an accepted connection" avoids that assumption but has very sparse labels (only accepted connections) and cannot tell whether a low score means the viewer would not send or the target would not accept. The product is the standard choice because each head can be monitored and capped separately.

**Decision 6: Invite limits.**

| Lever | Protects | Cost |
|---|---|---|
| Per-sender daily invite cap | Targets from spammers and recruiters | Limits legitimate power users |
| Per-target inbound cap on impressions | Popular users from floods | Fewer accepted connections (§4.5) |
| Suppress targets with low recent accept rate | Users who ignore strangers | Those users get fewer new connections |
| Require a reason (mutual or shared attribute) | Random cold invites | Fewer suggestions for isolated users |

---

## 6. Real-World Implementations

**Twitter, Who To Follow (Gupta, Goel, Lin, Sharma, Wang and Zadeh, "WTF: The Who to Follow Service at Twitter", WWW 2013).** The paper's main design decision was to hold the whole Twitter graph in memory on a single server, in Cassovary, an open-source in-memory graph engine written in Scala for this service. In August 2012 the graph had more than 20 billion edges among active users, with over 1,000 users above one million followers. The authors measured about 5 bytes per edge and planned on servers with 72 GB, later 144 GB, of memory, with 24 to 36 months of projected headroom. Daily snapshots from FlockDB were loaded into a fleet of Cassovary servers, each holding a full copy, which gave fault tolerance by replication. Candidates came from the circle of trust (an egocentric random walk) and a SALSA bipartite graph built from about 500 top-ranked circle members, and a separate real-time path served new users.

**Facebook (Backstrom and Leskovec, "Supervised Random Walks: Predicting and Recommending Links in Social Networks", WSDM 2011).** Learns edge strengths from node and edge attributes so that a random walk with restart is more likely to reach the nodes the user will link to in the future. Evaluated on the Facebook social graph and on collaboration networks, it outperformed unsupervised random-walk methods and feature-based classifiers. It is the bridge between §4.2's PPR and a learned model.

**Snap (Sankar, Liu, Yu and Shah, "Graph Neural Networks for Friend Ranking in Large-scale Social Platforms", WWW 2021).** GraFRank formulates friend suggestion as multi-faceted ranking on an evolving friendship graph, with modality-specific neighbor aggregators over user features and communication features on links, combined by cross-modality attention. On two multi-million-user Snapchat datasets it outperformed prior methods by 30% MRR on candidate retrieval and 20% MRR on ranking.

**LinkedIn (Borisyuk et al., "LiGNN: Graph Neural Networks at LinkedIn", KDD 2024).** A deployed GNN framework with temporal graph architectures, graph densification for cold start, and a 7x speedup of large-scale training. The A/B results reported in the abstract include about 0.1% weekly active user lift from people recommendations, 1% for job application hearing-back rate, 2% ads CTR, 0.5% feed engaged daily active users and 0.2% session lift. The PYMK figure is small in relative terms and large in absolute terms for a network of LinkedIn's size.

**LinkedIn experimentation (Saint-Jacques, Varshney, Simpson and Xu, "Using Ego-Clusters to Measure Network Effects at LinkedIn", 2019).** Randomizes ego networks, a focal member and their direct connections, to measure effects that spill across the graph, with more power than traditional cluster randomization. This is the source of §4.7.

**Pinterest (Ying et al., "Graph Convolutional Neural Networks for Web-Scale Recommender Systems", KDD 2018).** PinSage is not a people recommender, but it is the standard reference for GNN training at web scale: a graph of 3 billion nodes and 18 billion edges, with random-walk neighborhood sampling in place of full-graph convolution.

**Facebook PYMK privacy reporting (Kashmir Hill, Fusion, 2016).** Reported PYMK suggestions among a psychiatrist's patients and among parents from a support meeting; Facebook listed imported contacts among its signals and could not confirm the cause. This is the source of §4.6's high-fan-in contact rule.

| Company | What this study borrows | Primary source |
|---|---|---|
| Twitter | Circle of trust via random walks, SALSA, replicated in-memory graph (§4.2, Decision 3) | Gupta et al., WWW 2013 |
| Facebook | Learned edge weights for random walks (§4.2) | Backstrom and Leskovec, WSDM 2011 |
| Snap | GNN friend ranking with communication features (Decision 4) | Sankar et al., WWW 2021 |
| LinkedIn | GNN platform, cold-start densification, measured PYMK lift (§4.3) | Borisyuk et al., KDD 2024 |
| LinkedIn | Ego-cluster randomization for network effects (§4.7) | Saint-Jacques et al., 2019 |
| Pinterest | Random-walk neighbor sampling at 18B edges (§4.3) | Ying et al., KDD 2018 |

---

## 7. Technologies & Tools

| Tool | Use case | Advantage | Limitation |
|------|----------|-----------|------------|
| Spark GraphFrames or a custom shuffle job | Batch FoF and candidate merge | Scales with the cluster, fits existing data infra | Two-hop joins shuffle large intermediate data |
| In-memory graph engine (Cassovary-style, custom C++) | PPR walks, low-latency traversal | Pointer chasing at memory speed | Needs sharding or very large machines |
| PyTorch Geometric or DGL | GraphSAGE and GNN ranker training | Neighbor samplers, standard layers | Distributed training needs extra work |
| FAISS or ScaNN | ANN over user embeddings | Billion-scale, quantization | Index rebuild for daily embedding refresh |
| LightGBM or XGBoost | Two-head ranker on graph features | Fast, debuggable, calibratable | Hand features cap what it can learn |
| Kafka | Graph change and feedback events | Ordered per user partition, replayable | Cross-partition ordering for two-user events |
| Key-value store (Cassandra, RocksDB-backed services) | Precomputed candidates, recent-edge cache | Cheap point reads at high QPS | Batch bulk-load windows |

---

## 8. Operational Playbook

### Eval pipeline
- **Retrieval:** recall@500 of edges formed in (t0, t1] among candidates generated from the t0 snapshot, overall and for users with under 10 connections. Per-source recall shows which generator carries which users.
- **Ranking:** AUC and calibration of each head on snapshot features (§4.4), plus expected accepted connections at the top 10.
- **Online:** accepted connections per viewer, accept rate, connections with an interaction within 30 days, invites received per target (p50, p99, max), "remove suggestion" and block rates, and new-user 7-day and 28-day retention.

### Observability
- Candidate count per user by source, with an alert when a source's share drops by more than 30% day over day.
- Snapshot age at serving time. Alert at 36 hours.
- Share of suggestions whose only signal is a contact or location above the fan-in limit of the gate (should be zero, §4.6). Track the share with a lone low-fan-in contact separately: it is normal for new users, whose first source is contact import.
- Distribution of inbound invites per target, especially the max and the p99.9.
- Exclusion failures: count of suggestions where the pair is already connected or blocked in the live store. Any nonzero value pages.

### Incident runbooks
1. **"Suggested someone I blocked" report:** check that the online exclusion reads the live block list, not the snapshot. Treat as a safety incident, purge the candidate store entries, and audit how many users saw such suggestions.
2. **Accept rate falls while invites rise:** the P(accept) head degraded or a feature broke. Compare head calibration per surface; fall back to the previous ranker.
3. **One profile receives thousands of invites:** check the inbound cap, then whether the profile is a celebrity or an abuse case. Apply a per-target cap override.
4. **New-user suggestions empty:** the contact-match or embedding path failed. Check the on-demand embedding service and the attribute index.
5. **Snapshot job late:** serve yesterday's candidates with real-time sources on; do not serve candidates from a snapshot older than 72 hours.

### Release gates
- **Data gate:** snapshot edge count within 1% of the edge store, label window complete, feature null rates and PSI against the last 14 days, following [Drift Monitoring and Retraining](cross_cutting/drift_monitoring_and_retraining.md).
- **Offline gate:** recall@500 and top-10 expected accepts within 1% of production, head calibration within 0.9 to 1.1 per decile per surface.
- **Privacy gate:** zero suggestions with a lone high-fan-in contact or location signal on a replayed day, zero excluded pairs, explanation strings checked against the visibility rules.
- **Online gate:** viewer-level A/B for direction, then an ego-cluster or graph-cluster test for the launch decision, with inbound invite load as a guardrail.

---

## 9. Common Pitfalls & War Stories

**Pitfall 1: Ranking by P(send) and flooding popular users.** (Illustrative composite; the mechanism is the §4.5 simulation.) A team optimized invites sent per viewer. Invites rose 18%, accepted connections rose 2%, and the top 0.1% of profiles by popularity received 9x their previous inbound invites. Within a month, 6% of those users turned off invites from people outside their network. Fix: product score with a calibrated P(accept) head and a per-target inbound cap. Lesson: in a two-sided recommendation, one side's metric can be won by spending the other side's patience.

**Pitfall 2: Labels from the live graph.** (Illustrative composite; the mechanism is the §4.4 simulation.) A new feature set raised offline AUC from 0.71 to 0.78. Online, accepted connections fell 1.5%. The features were read from the live graph during training, so positives carried the edge being predicted. Fix: frozen snapshot features and an offline-online consistency check that recomputes training features from the serving path for a sample. Lesson: a graph feature computed after the label is a copy of the label.

**Pitfall 3: Two-hop expansion through a hub.** (Illustrative composite.) A celebrity with 30 million followers joined the symmetric graph through a migration. The next batch job spent 40% of its runtime expanding paths through that one node, and missed its deadline for 3 days, so 700M users saw candidates up to 4 days old. Fix: fan-out caps, Adamic-Adar weighting, and excluding accounts above a degree threshold from the middle of FoF paths. Lesson: in a power-law graph, the cost of a traversal is set by the largest node it touches.

**Pitfall 4: Exclusions read only from the snapshot.** (Illustrative composite.) Blocks created after the morning snapshot were not applied until the next day. For about 20 hours, users who had just blocked someone could see that person suggested again. The rate was low, 1 in 50,000 blocks, but each case was a safety report. Fix: online exclusion against the live block list and edge store on every request. Lesson: safety filters must read the freshest state, even when ranking reads a snapshot.

**Pitfall 5: The shared-contact disclosure.** (Real reporting: Fusion, 2016, see §6; the numbers here are illustrative.) A contact-based source matched users who shared one phone number in their address books. A number held by hundreds of unrelated users, such as a clinic, linked them all. Fix: suppress candidates whose only signal is a high-fan-in contact or location, never show contact or location as an explanation, and honor contact-matching opt-outs in both directions. Lesson: the recommendation is itself a disclosure, so judge each signal by what its use reveals.

**Pitfall 6: Cold-start model that never saw a cold user.** (Illustrative composite; the mechanism is the §4.3 code.) A GraphSAGE model raised recall for established users by 9% and shipped. New-user suggestion quality fell, and 7-day retention for new signups dropped 0.8%. The model had been trained only on nodes with neighbors, so zero-degree users got near-random embeddings; in the §4.3 code, recall@50 for cold users is 0.06 without neighbor dropout and 0.49 with it. Fix: neighbor dropout in training and a cold-user slice in the offline gate. Lesson: evaluate the users who need the system most, separately.

**Pitfall 7: A/B test that understated the win.** (Illustrative composite.) A new ranker showed +1.2% accepted connections in a user-level A/B test. A follow-up ego-cluster test showed +2.1%, because in the first test treated viewers' extra invites also raised control users' accepted connections. The team had nearly rejected a similar earlier model for showing +0.4%. Fix: ego-cluster or graph-cluster randomization for launch decisions on PYMK. Lesson: when treatment leaks into control through the graph, user-level tests are biased toward zero.

**Pitfall 8: Large-employer false positives.** (Illustrative composite.) A shared-employer source suggested every pair of employees at a company with 300,000 staff. Accept rates on those suggestions were 4%, against 35% for FoF candidates, and "remove suggestion" clicks rose. Fix: treat an attribute shared by many users like a hub: weight it by 1 / log(size), and require overlap on a smaller unit (team, office, overlapping dates). Lesson: the Adamic-Adar idea applies to every shared node, not only to friends.

---

## 10. Capacity Planning

```
Target: 1B users, 100B undirected edges, 700M active users, 20k PYMK requests/s peak

Graph snapshot (sharded CSR):
  100B edges x 2 directions x 4 B ids = 800 GB adjacency
  + edge features (time, strength) at 4 B each = +800 GB -> ~1.6 TB
  32 shards x ~50 GB, 3 replicas -> 96 machines with 128 GB RAM

Batch FoF (daily):
  700M users x 200 friends x cap 200 = 2.8e13 path visits
  ~1e8 path visits/core-second -> 2.8e5 core-s = ~78 core-hours of traversal
  Shuffle and scoring dominate in practice: plan ~2,000 core-hours/day
  Without the cap, hub users alone can exceed the whole capped budget

PPR (daily, for users with dense follow graphs):
  2,000 walks x ~2.3 steps x 700M users = 3.2e12 steps, comparable to FoF

GraphSAGE:
  Weekly training on sampled edges (fan-out 10 then 5): 50 samples per seed node
  Daily inference for 1B users: 1B x 50 neighbor reads = 5e10 reads
  Embeddings: 1B x 64 x 4 B = 256 GB float32, 64 GB at int8 in the ANN index

Candidate store:
  700M x 500 candidates x 12 B = 4.2 TB, bulk-loaded daily
  Reads: 20k/s x one row of ~6 KB = 120 MB/s

Online ranking:
  20k req/s x 500 candidates = 1e7 scores/s
  ~10 us per candidate per core (GBDT, 2 heads) -> 100 cores, x2 headroom -> 200 cores
  Feature fetch for 500 targets per request is the real cost: batch it, cache hot targets

Recent-edge cache:
  200M new edges/day x 2 directions x 24 h retention x 16 B = 6.4 GB
```

**Spikes.** Signup surges (a launch in a new country, a viral moment) multiply the real-time path: each new user triggers contact matching and on-demand embedding. Size the on-demand embedding service for 10x the normal signup rate, and degrade to attribute-based candidates if it saturates.

**Growth.** Edge count grows faster than user count, because the average degree rises as the network matures. Re-run the shard plan at each 25% increase in edges, and keep the fan-out cap fixed so batch cost grows with users, not with hub size.

---

## 11. Interview Discussion Points

**Q: Why not just recommend friends of friends ranked by mutual-friend count?**
**Short:** It is a strong baseline, but raw mutual counts favor hubs, two-hop expansion explodes on hubs, it misses new users, and it ignores whether the target would accept.
Mutual-friend count is a strong first signal because most new edges close triangles. Its defects: a shared celebrity or large company counts as much as a close friend, so weight by Adamic-Adar; expanding through hubs costs millions of path visits, so cap fan-out; a new user with no friends gets nothing, so add contacts, attributes and inductive embeddings; and it predicts only that the viewer might know the target, not that the target would accept, so the ranker needs a P(accept) head.

**Q: How do you keep two-hop candidate generation from exploding on high-degree nodes?**
**Short:** Sample at most a fixed number of neighbors per friend, rescale counts to stay unbiased, weight paths by 1 / log degree, and keep giant accounts out of the middle of paths.
Cost is the sum of friend degrees, which a single hub can make millions. Cap the fan-out per friend (for example 200 sampled neighbors), rescale the sampled contribution so expected scores do not change, and weight each path by Adamic-Adar so hub paths count little anyway. Accounts above a degree threshold can be excluded as middle nodes entirely. With the cap, the per-user cost is bounded by friends x cap regardless of the graph's tail.

**Q: Why rank by P(send) x P(accept) instead of P(send)?**
**Short:** Only accepted invites create connections; ranking by P(send) favors popular profiles who ignore strangers, lowering accept rates and flooding a few targets with invites.
A suggestion succeeds only when both people act. Viewers click famous and attractive profiles, and those targets ignore most invites from strangers, so a P(send) ranker produces many pending invites and few connections. The product is the expected accepted connections per impression. In the §4.5 simulation it raises accepted connections by 24% with fewer invites and cuts the maximum inbound load on one target by two thirds. Both heads must be calibrated because they are multiplied.

**Q: How do you build training labels without leakage?**
**Short:** Freeze a graph snapshot at t0, read every feature from it, and label pairs by whether an edge formed between t0 and t1; live-graph features include the predicted edge.
If features come from the live graph, a positive pair's degrees and common-neighbor counts include edges formed during the label window, sometimes the predicted edge itself. Offline AUC rises (0.785 against 0.674 at serving in §4.4) and the model learns a distribution serving never sees. Use a frozen snapshot at t0 for features, edges formed in (t0, t1] as positives, and never use a pair that connected before training ran as a negative.

**Q: How do you recommend people to a user who just signed up with zero connections?**
**Short:** Use consented contact matching, shared attributes, and an inductive GNN embedding from profile features trained with neighbor dropout, then switch to graph sources after the first edges.
Graph sources need edges, so day one relies on other signals: hashed contact matching against users who allow it, shared school, employer and city with size weighting, and an inductive embedding (GraphSAGE) computed from profile features. Train that model with neighbor dropout, or it never learns the zero-neighbor case; in §4.3 cold-user recall@50 goes from 0.06 to 0.49 with dropout. After the first few connections, recent-edge expansion takes over within minutes.

**Q: What privacy risks are specific to PYMK and how do you control them?**
**Short:** A suggestion reveals that something links two people; suppress candidates backed only by high-fan-in contacts or locations, explain only visible facts, and honor opt-outs and blocks both ways.
The suggestion is a disclosure. A shared phone contact or location can link strangers who share only a clinic or a support group, as in the 2016 reporting on Facebook PYMK suggesting a psychiatrist's patients to each other. Controls: no candidate whose only evidence is a high-fan-in contact or location, explanations built only from facts the viewer can already see, contact-matching opt-outs applied in both directions, and blocks enforced online from the live store. DP protects aggregates and training, not a single deterministic suggestion.

**Q: Why does a normal A/B test give the wrong answer for PYMK?**
**Short:** Treated viewers send invites to control users, so the effect leaks across arms and biases estimates toward zero; randomize ego-clusters or graph clusters for launch decisions.
User-level randomization assumes one user's treatment does not affect another's outcome. In PYMK, a treated viewer's extra invites raise control users' connections, so both arms improve and the measured difference shrinks. LinkedIn's ego-cluster design randomizes a focal user with their direct connections, and graph-cluster randomization assigns communities. Both cost statistical power, so use viewer-level tests for direction and cluster tests for launches, with target-side invite load as a guardrail.

**Q: How do personalized PageRank candidates differ from friends of friends?**
**Short:** PPR walks with restarts reach beyond two hops and weight nodes by how many short paths reach them, which suits follow graphs; FoF counts only shared neighbors.
FoF scores nodes exactly two hops away by shared neighbors. PPR runs random walks from the viewer that restart with a fixed probability, so visit counts reward nodes reachable by many short paths, including three-hop ones. Twitter's Who To Follow computes this as the circle of trust and feeds about 500 top nodes into a SALSA bipartite graph. PPR is cheaper on asymmetric graphs where users follow thousands of accounts, and its reset probability controls how local the results stay.

**Q: When would you use a GNN instead of a GBDT ranker on graph features?**
**Short:** Start with GBDT on Adamic-Adar, PPR and embedding features; move to a GNN when hand features plateau and you need richer neighborhood structure or interaction features.
A GBDT on hand-built graph features is cheap, debuggable and easy to calibrate, and it is the right first ranker. A GNN learns from both users' neighborhoods and edge features such as communication frequency; Snap's GraFRank reports 20% better ranking MRR than prior methods on Snapchat data. The costs are distributed training, neighbor sampling at serving or a precomputed embedding, and harder debugging. A common middle step is GNN embeddings as features in the GBDT.

**Q: How do you keep suggestions fresh if candidates are computed in a daily batch?**
**Short:** Merge the precomputed candidates with real-time sources: neighbors of edges formed in the last 24 hours, fresh contact matches and on-demand embeddings, and apply exclusions online.
The batch covers the steady state. The best candidates appear right after a new connection, so a recent-edge cache supplies the capped neighbors of each new connection on the next request. New users get contact matches and an on-demand embedding. Exclusions (already connected, blocked, pending) are re-checked against the live edge store on every request, because the batch output is up to a day old.

**Q: How do you stop PYMK from becoming an invite-spam tool?**
**Short:** Cap invites per sender per day, cap how many viewers see one target, suppress targets who rarely accept strangers, and require a real reason such as mutuals or a shared attribute.
Recruiters, sales prospecting and spammers want maximum invites, and a P(send) ranker helps them. Limit invites per sender per day, cap impressions of each target per day based on how many invites that person answers, demote targets with a low recent accept rate from strangers, and require at least one visible reason for each suggestion. Monitor the distribution of invites received per target, not only the mean.

**Q: Why should a shared employer or school be weighted by its size?**
**Short:** A shared node with many members says little about whether two people know each other, so weight it like Adamic-Adar, by 1 / log of its size, or require a smaller shared unit.
Two people at a 300,000-person company are unlikely to know each other; two people on the same 20-person team usually do. Treat every shared attribute as a node in a bipartite graph and weight it by the inverse log of its member count, the same idea as Adamic-Adar for friends. Better still, require overlap on a smaller unit: team, office, graduation year, or overlapping dates at the employer.

**Q: How large is the graph and can it fit on one machine?**
**Short:** At 1B users and 100B edges, adjacency alone is about 800 GB, so it is sharded; Twitter fit 20B edges at about 5 bytes per edge on one server in 2012.
100B undirected edges stored in both directions with 32-bit ids is 800 GB, and edge features double that. That does not fit commodity servers, so the graph is sharded by user id with replicas, and batch traversals are written as shuffles. Twitter's 2013 paper made the opposite choice at 20B edges, holding the whole graph in memory on each server at about 5 bytes per edge, which simplified the system and was sized for 24 to 36 months of growth.

**Q: Which metrics decide whether a new PYMK model ships?**
**Short:** Accepted connections per viewer and connections with interaction within 30 days, with guardrails on invite load per target, blocks and removals, and new-user retention.
Accepted connections per viewer is the primary metric, and connections that lead to an interaction within 30 days check that they are real relationships. Guardrails: invites received per target (p99 and max), "remove suggestion" and block rates, and 7-day and 28-day retention for new users, who depend on PYMK most. Read launch decisions from a cluster-randomized test, because a user-level test is biased toward zero.
