# Fan-Out and Feeds

How one post reaches many readers, how one reader collects many authors, and which side should do the work.

---

## 1. Concept Overview

A **feed** is a per-reader list that joins two sets: who the reader follows, and what those authors posted. The join is
expensive, so every feed design decides when to run it.

- **Fan-out on write (push)**: when an author posts, copy the post id into an inbox for each follower.
- **Fan-out on read (pull)**: when a reader opens the feed, fetch recent posts from each followed author and merge them.
- **Hybrid**: push for some authors, pull for the others, and merge the two at read time.

The same choice appears in notification inboxes, group chat, activity logs, issue-tracker dashboards, and package-update
alerts. Social feeds are the best-known case because their follower counts are the most uneven.

**Boundary.** This module owns the decision and its arithmetic: write amplification, the push or pull rule, inbox trimming,
follow and unfollow, cursors, and the hand-off to ranking. It does not teach a full product. These pages own the rest:

| Topic | Owner |
|---|---|
| The whole Twitter/X product: posts, search, trends, media | [Design Twitter](../case_studies/design_twitter.md) |
| Feed service in Java and Redis, with warm-up and runbooks | [Feed Service](../../backend/case_studies/design_feed_service/design_feed_service.md) |
| Cassandra inbox schema, tombstones, node counts | [Social Media Feed Storage](../../database/case_studies/design_social_media_feed_storage/design_social_media_feed_storage.md) |
| Class design of a feed generator | [Feed Generator](../../lld/system_design_problems/FeedGenerator.md) |
| Ranking models and features | [Content Feed Ranking](../../ml/case_studies/design_content_feed_ranking.md) |
| Client list, virtualization, optimistic updates | [News Feed UI](../../react/case_studies/design_a_news_feed_with_infinite_scroll.md) |
| One request to many services, with a deadline for the answers | [Tail Latency and Fan-Out](../../backend/tail_latency_and_fan_out/tail_latency_and_fan_out.md), applied in [Ad Serving with Real-Time Bidding](../case_studies/design_ad_serving_rtb.md) |
| Delivery to an open connection | [Realtime Updates](../realtime_updates/realtime_updates.md) |

---

## 2. Intuition

**A push feed is a mailbox. A pull feed is a trip to every shop.** With a mailbox, each sender pays for delivery, and you
read everything in one place. With shop visits, senders pay nothing, and you pay for each trip.

**Mental model.** Draw each follow as an edge between an author and a reader. An edge costs something each time the author
posts (push) or each time the reader opens the feed (pull). Choose the cheaper side for each edge, then check whether any
single post creates a burst that you cannot absorb.

**Why it matters.** In the workload of section 6.1 the average account has 213 followers, but the average *post* goes to
3,836 inboxes. A capacity plan based on 213 is short by a factor of 18.

**Key insight.** Follower count does not decide which side is cheaper. Both sides multiply by it, so it cancels. The rates
decide: how often the author posts against how often the follower reads. Follower count decides something else, which is how
long one post takes to deliver and how much it delays everyone behind it in the queue.

---

## 3. Core Principles

**The inbox is a cache.** Posts and follow edges are the source of truth. The inbox can be rebuilt from them, so it needs
less durability than either. This is what makes it safe to trim an inbox, drop it for an inactive reader, or lose a node.

**Store references, not content.** An inbox entry is a post id and an author id. An edit or a new like count then touches one
record. The alternative is a rewrite of thousands of copies.

**Check permission at read time.** Blocks, deletes, unfollows, and visibility changes can happen after the copy was made.
The read path filters again with current data. The write path cannot be the only check.

**Measure delivery as completion time.** Report the time from the post to the *last* follower at p99, per size of
audience. The average hides the large accounts, which are the ones that go wrong.

**Make each delivery idempotent.** Fan-out runs from a queue with at-least-once delivery. An inbox is a set keyed by post
id, so a repeated insert changes nothing.

**Know where the inbox stops being complete.** Trimming, backfill limits, and cold rebuilds all create a point below which
posts can be missing. Record that point. Below it, read the source.

---

## 4. Types / Architectures / Strategies

### 4.1 The six strategies

| Strategy | Write work per post | Read work per open | Good for | Main weakness |
|---|---|---|---|---|
| Push to all | One insert per follower | One inbox | Small, even audiences | Huge accounts, idle readers |
| Pull all | None | One read per followed author | Rare reads, ranked feeds with heavy server scoring | Readers with many follows |
| Hybrid by author | Inserts for normal authors only | Inbox plus the pulled authors | Skewed audiences | Two read paths to keep correct |
| Hybrid by edge | Inserts for chosen edges only | Inbox plus the pulled edges | Very different reading habits | A decision stored per edge |
| Push to active readers | One insert per *active* follower | One inbox, or a rebuild after absence | Most consumer products | Slow first page after a long absence |
| Lossy push | Some inserts skipped | One inbox | Readers who follow thousands | The feed is incomplete by design |

The rows combine. A common production mix is hybrid by author, with pushes only to active readers.

### 4.2 The push or pull rule

For one edge, let `p` be the author's posts per day and `q` the reader's opens per day. Let `H` be the cost of one insert
and `L` the cost of one author read.

```text
push cost per day = p x H
pull cost per day = q x L
push when  q / p  >=  H / L
```

A Yahoo Research paper, [Feeding Frenzy](https://sns.cs.princeton.edu/assets/papers/2010-sigmod-silberstein.pdf)
(SIGMOD 2010), proves that choosing the cheaper side for each edge separately also gives the lowest total cost. In its tests
on Yahoo's PNUTS store, a threshold of 3 for `q / p` worked best. At a high post rate, push for everyone caused 47% more load
than pull for everyone. At a high read rate, pull caused 23% more than push. The hybrid was better than both in each test.

The rule has two corrections in practice:

- **Shared reads.** Millions of readers pull the same few popular authors, so those reads come from a local cache. `L` falls,
  `H / L` rises, and pull wins for more edges. This is the first place where follower count matters.
- **Burst limit.** Push to 20 million inboxes at 400,000 inserts per second takes 50 seconds. If the target is 5 seconds, the
  author must be pulled whatever the rule says. This is the second place.

### 4.3 Where a follower threshold comes from

"Pull above 10,000 followers" is a stand-in for both corrections. Set it from two numbers that you can measure:

```text
burst threshold = insert rate you can spare x delivery target
rate threshold  = the audience size at which q / p usually falls below H / L
```

Use the lower of the two. Store the decision as a flag on the author, with a gap between the "on" and "off" values, so that
an account near the limit does not switch every day.

### 4.4 Storage shapes for an inbox

| Shape | Bytes per entry | Insert | Notes |
|---|---|---|---|
| Packed array of ids in one value | 16 | Read, change, write | Smallest. Needs a script or a single writer per key |
| Redis list | Close to the packed size | Append and trim | No order repair for late arrivals, no duplicate check |
| Redis sorted set | About 100 for large sets | Ordered insert | Handles duplicates and late arrivals. [Design Twitter](../case_studies/design_twitter.md) explains the overhead |
| Wide-column row per entry | Depends on the store | Append | Disk-based, cheap to keep long. Deletes leave tombstones |

### 4.5 Cursor types

| Cursor | Points at | Stable when posts arrive | Fits |
|---|---|---|---|
| Offset | A position | No | A frozen list only |
| Post id (keyset) | The last item seen | Yes | Chronological feeds |
| Snapshot id and position | A stored ranked list | Yes, for the life of the snapshot | Ranked feeds |

---

## 5. Architecture Diagrams

### 5.1 Write path and read path of a hybrid feed

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph W["Write path"]
        post(["New post"]) --> tl("Author<br/>timeline")
        tl --> q("Fan-out<br/>queue")
        q --> dec{"Pushed<br/>author?"}
        dec -->|"yes"| exp("Expand active<br/>followers")
        dec -->|"no"| stop(["Done"])
    end
    exp --> box("Inboxes<br/>capped")

    open(["Open feed"])
    subgraph R["Read path"]
        merge(("Merge"))
        merge --> filt("Filter by<br/>current edges")
        filt --> rank("Rank or<br/>keep order")
        rank --> hyd("Load post<br/>content")
        hyd --> page(["Page and<br/>cursor"])
    end
    open --> merge
    box --> merge
    tl -->|"pulled authors,<br/>cached"| merge

    class post,open,page io
    class tl,box base
    class q,exp req
    class dec,merge mathOp
    class filt,rank,hyd,stop train
```

*The author timeline is written first and serves three jobs: the source for pulled authors, the source for backfill, and the
fallback when an inbox is missing or too short.*

### 5.2 Operations per second for one workload under four strategies

```mermaid
xychart-beta
    title "Store operations per second, thousands (section 6.1 workload)"
    x-axis ["Push all", "Pull all", "Pull over 1M", "Pull over 50K"]
    y-axis "Thousand operations per second" 0 --> 900
    bar [864, 592, 457, 306]
```

*Neither pure strategy wins. Moving 100 accounts to pull removes almost half of the work, and moving 100,000 accounts removes
two thirds.*

### 5.3 Inbox floor

```text
 newest                                                                       oldest
 |  id 990   id 984   id 971   ...   id 412  |  id 405   id 398   ...              |
 |<------- inbox: complete, one read ------->|<--- below the floor: pull authors ->|
                                             ^
                                          floor = 405

 Trim an entry          -> floor moves up to the highest id that was removed
 Backfill only 200 posts -> floor moves up to just below the oldest one copied
 Lose the inbox          -> floor is the newest id, so every page is pulled
```

*One integer per reader separates "there are no more posts" from "the inbox does not know". Without it, a trimmed feed ends
early and nobody sees an error.*

### 5.4 Follow during a fan-out

```mermaid
sequenceDiagram
    participant P as Publisher
    participant T as Author timeline
    participant G as Follow graph
    participant F as Follow service
    participant I as Reader inbox

    P->>T: store post 1
    P->>G: read followers
    Note over G: the reader is not in the list yet
    F->>G: write the edge
    F->>T: read recent posts
    T-->>F: post 1
    F->>I: insert post 1
    P->>I: push to the followers it read
```

*The publisher stores before it reads followers. The follow service writes the edge before it reads posts. Whichever order the
two run in, at least one of them sees the other.*

---

## 6. How It Works - Detailed Mechanics

The Python blocks are one program. Run them in order with Python 3.10 or later. They need no packages. The workload numbers
are illustrative.

### 6.1 Write amplification: weight followers by posts

```python
from dataclasses import dataclass

@dataclass(frozen=True)
class Group:
    authors: int
    followers: int               # per author
    posts: float                 # per author per day

def amplification(groups: list[Group]) -> tuple[float, float]:
    """(average followers per account, average inbox writes per post)"""
    authors = sum(g.authors for g in groups)
    posts = sum(g.authors * g.posts for g in groups)
    return (sum(g.authors * g.followers for g in groups) / authors,
            sum(g.authors * g.posts * g.followers for g in groups) / posts)

accounts = [
    Group(90_000_000, followers=60,         posts=0.1),
    Group(9_900_000,   followers=900,        posts=1),
    Group(99_900,     followers=50_000,     posts=5),
    Group(100,       followers=20_000_000, posts=20),
]
per_account, per_post = amplification(accounts)
assert (round(per_account), round(per_post)) == (213, 3836)
```

Accounts with large audiences also post more, so the average over *posts* is far above the average over accounts. This is
the number to use:

```text
write amplification = sum(posts x followers) / sum(posts)
```

The workload has 19.4 million posts per day, which is 225 per second. Its inserts come from very few accounts:

| Group | Share of posts | Share of inserts | Share of follow edges |
|---|---|---|---|
| 90M accounts, 60 followers | 46.4% | 0.7% | 25.3% |
| 9.9M accounts, 900 followers | 51.0% | 12.0% | 41.8% |
| 99,900 accounts, 50,000 followers | 2.6% | 33.6% | 23.4% |
| 100 accounts, 20M followers | 0.01% | 53.7% | 9.4% |

Now add the read side. The 100 million accounts open the feed 240 million times per day, or 2,778 times per second. Each
reader follows 213 authors on average.

| Strategy | Inserts/s | Author reads/s | Inbox reads/s | Total/s |
|---|---|---|---|---|
| Push all | 861,000 | 0 | 2,800 | 864,000 |
| Pull all | 0 | 213 x 2,778 = 592,000 | 0 | 592,000 |
| Pull authors over 1M | 398,000 | 20 x 2,778 = 56,000 | 2,800 | 457,000 |
| Pull authors at 50K and over | 109,000 | 70 x 2,778 = 194,000 | 2,800 | 306,000 |

The last row is better than the table shows. Its 194,000 author reads go to only 100,000 keys. A cache inside each feed
server, refreshed every second or two, absorbs nearly all of them. The inserts of the first row go to 100 million different
keys, and no cache helps.

The rate rule gives the same answer without the table. A reader opens the feed 2.4 times per day. If an insert and a read
cost the same, authors who post less than 2.4 times per day should be pushed. That selects the first two groups.

Two more reductions apply to every push:

- **Skip inactive readers.** If 40% of followers were active in the last week, 109,000 inserts become 44,000. The rule then
  uses the opens of *active* readers, which are 6 per day here. The 50,000-follower group, at 5 posts per day, is now slightly
  cheaper to push per edge. It stays on pull because its reads come from a cache.
- **Batch by shard.** Group followers by the shard that holds their inbox, and send 100 inserts per call. The entry count
  stays the same. Network calls and system time fall.

### 6.2 Delivery time and queue isolation

For one post, `time = followers / insert rate`. At 400,000 inserts per second, 20 million followers take 50 seconds. Three
effects make it worse:

1. **Everyone behind it waits.** With one first-in-first-out queue, a student's post to 60 friends waits those 50 seconds.
2. **Slow inserts add up.** Workers write in pages and wait for the page to finish. In a page of 10,000 inserts, 100 are
   slower than the p99, so the page takes as long as the tail. See
   [Tail Latency and Fan-Out](../../backend/tail_latency_and_fan_out/tail_latency_and_fan_out.md).
3. **Replies overtake posts.** A follower who has the post replies, and the reply reaches a third reader before the post does.

<!-- clip celebrity-fan-out -->

The fixes are independent of the store:

- Split a post into tasks of a fixed number of followers, such as 5,000. A failed task repeats alone.
- Give large audiences their own queue and a rate limit. Ordinary posts keep their own workers.
- Send to the most active readers first. They are the ones who notice.
- When a reply arrives without its parent, load the parent at read time.

### 6.3 An inbox with a floor

This store has the operations that matter: publish, follow, unfollow, trim, and page. `floor` is the boundary from
section 5.3.

```python
import bisect
import itertools
from collections import defaultdict

class Feeds:
    """Post ids are integers that grow with time. An inbox holds (post_id, author)."""
    def __init__(self, cap: int = 800, backfill: int = 200):
        self.cap, self.backfill = cap, backfill
        self.timeline = defaultdict(list)        # author -> [post_id], oldest first
        self.follows = defaultdict(set)          # reader -> authors
        self.inbox = defaultdict(list)           # reader -> [(post_id, author)], oldest first
        self.floor = defaultdict(int)            # reader -> inbox is complete above this id
        self.pulled: set[str] = set()            # authors that are never pushed

    def _insert(self, reader: str, entries) -> None:
        box = self.inbox[reader]
        for entry in entries:
            i = bisect.bisect_left(box, entry)
            if entry[0] > self.floor[reader] and box[i:i + 1] != [entry]:
                box.insert(i, entry)             # a repeated delivery changes nothing
        if (extra := len(box) - self.cap) > 0:
            self.floor[reader] = box[extra - 1][0]
            del box[:extra]

    # --- write path
    def store(self, author: str, post_id: int) -> None:
        self.timeline[author].append(post_id)

    def followers(self, author: str) -> list[str]:
        return [r for r, authors in self.follows.items() if author in authors]

    def publish(self, author: str, post_id: int) -> None:
        self.store(author, post_id)              # first, so that a new follower can find it
        if author not in self.pulled:
            for reader in self.followers(author):
                self._insert(reader, [(post_id, author)])

    # --- graph changes
    def follow(self, reader: str, author: str) -> None:
        self.follows[reader].add(author)         # the edge first, then the history
        if author in self.pulled:
            return
        recent = self.timeline[author][-self.backfill:]
        if len(recent) < len(self.timeline[author]):
            self.floor[reader] = max(self.floor[reader], recent[0] - 1)
            self.inbox[reader] = [e for e in self.inbox[reader] if e[0] > self.floor[reader]]
        self._insert(reader, [(p, author) for p in recent])

    def unfollow(self, reader: str, author: str) -> None:
        self.follows[reader].discard(author)
        self.inbox[reader] = [e for e in self.inbox[reader] if e[1] != author]

    # --- read path
    def page(self, reader: str, before: int, size: int = 20) -> list[int]:
        """The newest `size` post ids below the cursor `before`."""
        def older(author):
            posts = self.timeline[author]
            end = bisect.bisect_left(posts, before)
            return posts[max(0, end - size):end]

        following, floor = self.follows[reader], self.floor[reader]
        ids = {p for p, author in self.inbox[reader] if p < before and author in following}
        for author in following & self.pulled:
            ids.update(older(author))
        page = sorted(ids, reverse=True)[:size]
        if len(page) == size and page[-1] > floor:
            return page
        if floor:                                # the inbox does not reach this far: pull all
            ids.update(*(older(author) for author in following))
        return sorted(ids, reverse=True)[:size]
```

What to notice:

- **`page` filters by current edges.** An entry from an author that the reader no longer follows never appears.
- **The fallback is the pull path.** It exists anyway for pulled authors, so a short or missing inbox needs no extra code.
- **`_insert` accepts late and repeated entries.** It keeps order by id and refuses anything at or below the floor.
- **One floor per reader is a simplification.** A follow of a very active author raises the floor for all authors. The effect
  is an earlier fallback to pull, not a wrong page.

The test compares every feed with the definition: all posts of all followed authors, newest first.

```python
import random

def check(seed: int) -> None:
    rng = random.Random(seed)
    feeds, authors, post_id = Feeds(cap=15, backfill=6), "abcdef", 0
    feeds.pulled = {"f"}
    for _ in range(300):
        author, reader = rng.choice(authors), rng.choice("xyz")
        roll = rng.random()
        if roll < 0.80:
            post_id += 1
            feeds.publish(author, post_id)
        elif roll < 0.92:
            feeds.follow(reader, author)
        else:
            feeds.unfollow(reader, author)
        seen, cursor = [], post_id + 1
        while batch := feeds.page(reader, cursor, size=4):
            seen += batch
            cursor = batch[-1]
        truth = [p for a in feeds.follows[reader] for p in feeds.timeline[a]]
        assert seen == sorted(truth, reverse=True)

for seed in range(200):
    check(seed)
```

If you remove the floor update in the trim or in the backfill, this test fails. In production, the same bug looks like a
reader who "ran out" of posts.

### 6.4 Follow and unfollow without lost or leaked posts (BROKEN to FIX)

A follow does two things: it adds the edge, and it copies recent posts. The order matters because a fan-out can run at the
same moment.

```python
def interleave(a: list, b: list):
    """Every order of the steps that keeps each list in its own order."""
    for slots in itertools.combinations(range(len(a) + len(b)), len(a)):
        left, right = iter(a), iter(b)
        yield [next(left) if i in slots else next(right) for i in range(len(a) + len(b))]

def race(reader_steps: str, already_following: bool) -> list[list[int]]:
    """One author publishes post 1 while one reader changes the edge. Final pages, all orders."""
    outcomes = []
    for order in interleave(["store", "expand", "push"], reader_steps.split()):
        feeds, memo = Feeds(), {}
        if already_following:
            feeds.follows["ann"].add("bob")
        steps = {
            "store":  lambda: feeds.store("bob", 1),
            "expand": lambda: memo.update(to=feeds.followers("bob")),
            "push":   lambda: [feeds._insert(r, [(1, "bob")]) for r in memo["to"]],
            "edge":   lambda: feeds.follows["ann"].add("bob"),
            "read":   lambda: memo.update(old=list(feeds.timeline["bob"])),
            "merge":  lambda: feeds._insert("ann", [(p, "bob") for p in memo["old"]]),
            "cut":    lambda: feeds.follows["ann"].discard("bob"),
            "purge":  lambda: feeds.inbox["ann"].clear(),
        }
        for step in order:
            steps[step]()
        assert len(feeds.inbox["ann"]) <= 1      # never stored twice
        outcomes.append(feeds.page("ann", before=2))
    return outcomes

broken = race("read edge merge", already_following=False)
fixed = race("edge read merge", already_following=False)
assert (len(broken), broken.count([])) == (20, 3)          # BROKEN: post 1 lost in 3 orders
assert fixed == [[1]] * 20                                 # FIX: edge first, never lost

assert race("cut purge", already_following=True) == [[]] * 10    # the read-time check hides leftovers
```

The broken order reads the history first. A post that is stored after that read, and expanded before the edge exists, is in
neither place. It is a small window, and the result is permanent: the reader never sees that post.

<!-- clip follow-loses-one-post -->

The fixed order needs both reads to see the latest writes. If the follower list or the author timeline comes from a lagging
replica, the window opens again. Read both from the primary, or repeat the backfill once after the maximum replica lag.

Unfollow cannot be fixed by order. A push that already read the follower list can arrive after the purge. The check in `page`
hides it, and a trim removes it later. This is also why a **block** must be enforced at read time.

**How much to backfill.** Copy enough to fill the first pages, not the whole history. Mastodon copies up to 200 posts per
follow. For a pulled author, copy nothing, because the next read includes them.

**Bulk follows.** A new user who follows 50 accounts during sign-up should get one rebuild and not 50 backfills.

### 6.5 Cursors while posts arrive (BROKEN to FIX)

```python
def scroll(use_offset: bool) -> list[int]:
    """Read three pages of 20 while two posts arrive between pages."""
    feeds = Feeds()
    feeds.follow("ann", "bob")
    for p in range(1, 101):
        feeds.publish("bob", p)
    seen, newest = [], 100
    for n in range(3):
        if use_offset:
            batch = feeds.page("ann", before=newest + 1, size=20 * n + 20)[20 * n:]
        else:
            batch = feeds.page("ann", before=seen[-1] if seen else newest + 1)
        seen += batch
        for _ in range(2):
            newest += 1
            feeds.publish("bob", newest)
    return seen

by_offset, by_cursor = scroll(use_offset=True), scroll(use_offset=False)
assert len(by_offset) - len(set(by_offset)) == 4           # BROKEN: four posts shown twice
assert by_cursor == list(range(100, 40, -1))               # FIX: no repeat, no gap
```

The cursor is the id of the last item on the page. New posts have larger ids, so they cannot move older ones. If ids are not
unique in time order, use the pair `(time, id)`, so that two posts in the same millisecond are not skipped.

With a merged feed, one id works for all sources. Each source returns its newest items below the cursor, and the merge keeps
the first `size`. There is no need for one cursor per author.

**Asking for newer posts is the harder direction.** A client that has post 100 asks for posts above 100. A slow fan-out can
deliver post 98 after that answer. The client never asks for 98 again, because its position is already higher. Two fixes:

- Ask from `newest - overlap`, where the overlap is longer than the p99 delivery time, and let the client drop repeats.
- Give each inbox its own arrival counter, and use that counter for "what is new". Keep the post id for scrolling down.

**Gaps.** If a reader returns after a day, the newest page and the old page do not touch. Return a marker, and let the client
show "load more" between them.

### 6.6 Hand-off to ranking

A ranked feed uses the same machinery with a different last step. The feed system produces **candidates**, and the ranker
orders them.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    inbox("Inbox") --> cand("500 candidate<br/>ids")
    pulled("Pulled<br/>authors") --> cand
    rec("Recommended<br/>posts") --> cand
    cand --> rk{"Ranker answers<br/>in 100 ms?"}
    rk -->|"yes"| snap("Snapshot:<br/>ordered ids")
    rk -->|"no"| chron("Keep time<br/>order")
    chron --> snap
    snap --> page(["Page from<br/>snapshot"])

    class inbox,pulled base
    class rec frozen
    class cand,snap,chron train
    class rk mathOp
    class page io
```

*The snapshot is what makes a ranked feed pageable. The cursor is the snapshot id and a position in it.*

Agree on five points with the ranking team:

1. **Candidate count.** More candidates give better ranking and higher latency. The inbox cap must be at least this number.
2. **What the entry carries.** The ranker needs the author id and the post type before any lookup. Put them in the entry.
3. **Deadline and fallback.** If the ranker is late, serve time order. An empty feed is worse than an unranked one.
4. **Snapshot life.** A score depends on the time it was computed, so a score cannot be a cursor. Store the ordered ids once
   per session. At 500 ids of 8 bytes, that is 4 KB.
5. **Who filters.** Permission checks run again for each page, because the snapshot can be 30 minutes old.

If the ranker reorders everything, exact time order in the inbox has little value. You can then insert in batches and accept
a looser delivery target. Models and features belong to
[Content Feed Ranking](../../ml/case_studies/design_content_feed_ranking.md).

### 6.7 Deletes, edits, and inbox loss

- **Delete**: mark the post as deleted in the post store. The read path drops ids that do not load. Do not fan out the delete.
  If the page is then too short, fetch the next ids and fill it.
- **Edit**: nothing to do, because entries are references.
- **Inbox lost**: set the floor to the newest id. The first page is pulled, and a background job rebuilds the inbox. Limit
  the number of rebuilds at a time, because a lost node sends all of its readers to the pull path together.

---

## 7. Real-World Examples

**Twitter, 2013.** [High Scalability's summary](https://highscalability.com/the-architecture-twitter-uses-to-deal-with-150m-active-users/)
of a Twitter talk describes push into Redis with at most 800 entries per timeline. Only users who logged in within 30 days had
a timeline in Redis, and others went through a rebuild. The system had 300,000 timeline reads per second against 6,000 writes,
and about 300,000 deliveries per second. The goal was delivery within 5 seconds, and accounts with tens of millions of
followers missed it. Replies then appeared before the original. The team was moving to a merge at read time for such accounts.
These numbers describe 2013.

**LinkedIn FollowFeed.** LinkedIn [evaluated both strategies and chose fan-out on read](https://www.linkedin.com/blog/engineering/feed/followfeed-linkedin-s-feed-made-faster-and-smarter).
The reasons were simpler operation and faster ranking experiments, because scores are computed during the query. Timelines are
stored per entity in RocksDB. LinkedIn reports a p99 of about 140 ms for the mobile feed, five times faster than the previous
system, with half the servers. Pull is a serious choice when ranking dominates.

**Bluesky.** An engineer's post on [lossy timelines](https://jazco.dev/2025/02/19/imperfection/) describes push into ScyllaDB.
An average insert took about 600 microseconds, so 2 million followers in sequence would take 20 minutes. The problem was on the
reader side: accounts that follow very many others received so many inserts that they created hot shards. Bluesky now skips
inserts for them with probability `1 - min(limit / follows, 1)`. With a limit of 2,000, a reader who follows 8,000 accounts
loses 75% of the inserts. The p99 for a full fan-out fell by more than 96%.

**Mastodon.** The [FeedManager source](https://github.com/mastodon/mastodon/blob/main/app/lib/feed_manager.rb) is a readable
push design. It caps a feed at 800 items in a sorted set and trims after each insert. A follow copies up to 200 posts. An
unfollow removes that author's posts from the feed. Feeds of users who have not signed in for 7 days (the default) are
deleted and rebuilt when the user returns.

| System | Main strategy | Cap | Inactive readers | Extreme accounts |
|---|---|---|---|---|
| Twitter, 2013 | Push | 800 | Not stored after 30 days | Moving to merge at read time |
| LinkedIn FollowFeed | Pull | Not published | No inbox to manage | Same path as all others |
| Bluesky | Push | Trimmed, length not published | Not covered in the post | Inserts dropped for readers with many follows |
| Mastodon | Push | 800 | Deleted after 7 days by default | Same path as all others |

---

## 8. Tradeoffs

| Question | Push | Pull | Hybrid |
|---|---|---|---|
| Read latency | One key | Grows with follows | One key plus a few cached reads |
| Work for a post nobody reads | Full | None | Small |
| Time until a post is visible | Queue plus inserts | Immediate | Depends on the author |
| Extra storage | One entry per edge and post, up to the cap | None | Smaller than push |
| Effect of an unfollow or block | Purge plus filter | Immediate | Purge plus filter |
| Change of ranking inputs | Candidates limited by the inbox | Free to change | Limited for pushed authors |
| Failure mode | Late or missing posts | Slow or failed feed | Both, in smaller amounts |
| Code to maintain | Fan-out, trim, backfill, rebuild | Merge and cache | All of it |

| Decision | Cheaper or simpler | Better experience | Choose by |
|---|---|---|---|
| Inbox cap | 200 entries | 800 entries or more | How far p99 readers scroll, and the candidate count |
| Active window | 7 days | 30 days | Rebuild time against memory |
| Backfill | 20 posts | 200 posts | Pages that a new follower reads |
| Threshold | Low (more pull) | High (more push) | Read latency with the number of pulled authors at p99 |
| Follow limit | Hard limit | Lossy inserts | Whether readers expect a complete feed |

---

## 9. When to Use / When NOT to Use

**Push fits when** readers open the feed more often than authors post, audiences are of similar size, and the first page must
be fast. Notification inboxes and small-group chat are typical.

**Pull fits when** readers are rare compared with posts, the ranking changes often, or each reader follows few sources. An
internal dashboard over 10 projects is one indexed query, so build that first.

**Hybrid fits when** audiences differ by a factor of 1,000 or more and you have measured the insert load. It is a second
system to operate, so do not start with it.

**Do not build an inbox at all when:**

- `SELECT ... WHERE author_id IN (...) ORDER BY id DESC LIMIT 20` meets the latency target. On one PostgreSQL primary with an
  index on `(author_id, id)`, this is enough for many products.
- All readers see the same list. That is one cached timeline, not a feed.
- The feed is mostly recommendations. Then it is retrieval and ranking, as in
  [Recommendation Engine](../../ml/case_studies/design_recommendation_engine.md).

---

## 10. Common Pitfalls

The incidents are composites, and their numbers are illustrative.

### 1. Sizing from the average follower count

A team planned 213 inserts per post and bought three times that. The first load test with real posts needed 18 times more,
because active accounts have larger audiences. **Fix:** compute inserts from the post log joined with follower counts, not
from the user table.

### 2. Empty page below the trim cap

Support received reports of "you are all caught up" from users with years of unread posts. The inbox was trimmed at 800, and
the API returned an empty page below that. Nobody had an alert, because empty pages are valid. **Fix:** a floor per inbox,
and a fallback to pull below it. Count the fallbacks.

### 3. One queue for all authors

A public figure with 14 million followers posted ten times during an event. Fan-out delay for all users rose to six minutes.
**Fix:** separate queues by audience size, small tasks, and a rate limit on the large queue.

### 4. A threshold that was lowered in one step

An operator changed the pull threshold from 100,000 to 10,000. Posts from the affected authors were in inboxes *and* in the
pulled timelines, and readers saw them twice for a day. **Fix:** remove duplicates by post id in the merge. In the other
direction, from pull to push, old posts are in no inbox. Keep pulling the author until the inbox floors pass the time of the
switch.

<!-- clip pull-stays-until-the-floor-passes -->

### 5. Blocked author still in the feed

A user blocked a harasser, and three of his posts stayed in her feed, because the purge ran before a delayed push. **Fix:**
filter with current edges on every read. Treat purges as cleanup.

### 6. Rebuild storm after a cache node failure

One lost node held 2 million inboxes. All of those readers fell back to pull at the same time, each with 213 author reads.
The post store failed next. **Fix:** limit rebuilds per second, serve a short first page from popular pulled authors while
the rebuild waits, and keep a replica. [Backpressure and Load Shedding](../resilience_patterns/backpressure_and_load_shedding.md)
covers the limits.

### 7. Posts that never appeared for clients that poll

Clients asked for posts newer than the newest one they had. Posts from slow fan-out tasks arrived with lower ids and were
never requested. **Fix:** an overlap or an arrival counter (section 6.5).

---

## 11. Technologies & Tools

| Technology | Role | Notes |
|---|---|---|
| Redis or Valkey sorted set | Inbox | `ZADD`, `ZREMRANGEBYRANK` for the cap, `ZRANGE ... BYSCORE REV` for pages |
| ScyllaDB or Cassandra | Inbox on disk, author timelines | One partition per reader. [Feed Storage](../../database/case_studies/design_social_media_feed_storage/design_social_media_feed_storage.md) has the schema |
| RocksDB in the feed server | Author timelines for pull | Used by LinkedIn FollowFeed |
| Kafka or another log | Fan-out queue | Separate topics by audience size. [Message Queues](../message_queues/message_queues.md) |
| Time-ordered 64-bit ids | Post id and cursor in one value | [Distributed Unique ID](../case_studies/design_distributed_unique_id.md) |
| In-process cache | Pulled author timelines | A one-second lifetime removes most reads of popular keys |
| Hosted feed APIs, such as Stream | The whole system | Reasonable when the feed is not the product |

---

## 12. Interview Questions with Answers

**Q: What is the difference between fan-out on write and fan-out on read?**
**Short:** Fan-out on write copies each post into every follower's inbox when it is posted; fan-out on read collects from followed authors when the feed opens.

Fan-out on write does the join early, and fan-out on read does it late. Push makes the read one key lookup and costs one insert per follower. Pull costs nothing at post time and one read per followed author at open time. State the read and post rates before you choose, because those rates decide which side does less work.

**Q: What is the celebrity problem?**
**Short:** One post from an account with millions of followers creates millions of inserts, which delays that post and everything queued behind it.

The celebrity problem is a burst problem. At 400,000 inserts per second, 20 million followers take 50 seconds, and other posts wait in the same queue. In the example workload, 100 accounts create 54% of all inserts with 0.01% of the posts. The usual answer is to skip the push for those accounts and merge their recent posts at read time, from a cache.

**Q: Does follower count decide whether push or pull is cheaper?**
**Short:** No. Both costs multiply by follower count, so it cancels, and the ratio of reader opens to author posts decides.

Follower count cancels in the total cost. Push costs `followers x posts x insert cost`, and pull costs `followers x opens x read cost`. What remains is opens per post against the cost ratio. Follower count matters for two other reasons: delivery time of one post, and cached reads for popular authors. Give those reasons when you propose a follower threshold.

**Q: How do you estimate write amplification for a feed?**
**Short:** Divide the sum of posts times followers by the number of posts, because accounts that post often also have more followers.

Use an average that is weighted by posts. In the example workload the mean account has 213 followers, and the mean post reaches 3,836. Multiply posts per second by the weighted number to get inserts per second. Then subtract authors that you pull and followers that are inactive. Take the inputs from the post log, since the user table gives the wrong average.

**Q: How does a hybrid feed serve a read?**
**Short:** It reads the reader's inbox and the cached timelines of pulled authors in parallel, merges by post id, filters by current follows, and returns a page.

A hybrid read has two sources and one merge. The inbox holds posts from pushed authors. The pulled authors come from their own timelines, which are few and shared by many readers, so a local cache serves them. The merge removes duplicates by id, because an author can be in both sources after a threshold change. Track the number of pulled authors per reader at p99, since it sets the read latency.

**Q: Why does offset pagination break on a feed?**
**Short:** Each new post moves every older post down one position, so the next offset repeats items the reader has already seen.

An offset names a position, and positions change. If two posts arrive between pages, the next page repeats two items. A cursor names an item: "posts with an id below 81". New posts have larger ids and cannot change that answer. For a ranked feed, store the ordered list first, and then a position in that fixed list is safe.

**Q: What happens when a user follows a new account?**
**Short:** The system writes the follow edge first, then copies a limited number of recent posts into the inbox, or copies nothing if the author is pulled.

The edge comes before the copy. In the other order, a post that is published between the two steps is in neither the copy nor the push, and the reader never sees it. Copy enough for the first pages, for example 200 posts. If you copied only part of the history, record that point so that deeper pages read the author's timeline. Both reads must see the latest writes.

**Q: What happens when a user unfollows or blocks an account?**
**Short:** Remove the edge, purge that author's entries from the inbox, and also filter by current edges on every read.

The purge alone is not enough. A fan-out task that already read the old follower list can insert a post after the purge. The read-time filter hides it. For an unfollow this is a detail, and for a block it is a safety requirement. Keep the current follow and block sets in memory on the read path, because every page needs them.

**Q: How do you trim an inbox safely?**
**Short:** Keep the newest entries up to a cap and record the highest removed id, so that pages below it are read from the authors' timelines.

Trimming limits memory, and the recorded id keeps the feed correct. Without it, the API cannot tell "no more posts" from "posts were removed", and the feed seems to end. Trim during the insert, so the size never grows. Choose the cap from how far readers scroll and how many candidates the ranker needs. Twitter in 2013 and Mastodon both used 800.

**Q: Why skip inactive followers?**
**Short:** Inserts for people who do not open the app are wasted, and the inbox can be rebuilt from follow edges and author timelines when they return.

An inactive reader has a push cost and no read benefit. In the push rule, their opens per day are near zero, so pull is cheaper. Mastodon removes feeds after 7 days without a sign-in by default, and Twitter used 30 days in 2013. The cost moves to the first page after the absence. Show a short pulled page at once, and rebuild the rest in the background.

**Q: A page of the feed has only 14 of 20 posts. Why, and what do you do?**
**Short:** Filters removed deleted, blocked, or hidden posts after the ids were fetched, so the server must fetch more ids until the page is full.

Short pages come from filtering after the read. Clients often treat a short page as the end of the feed. Fetch more ids than you need, for example 1.5 times the page size, and loop with a limit when the page is still short. Return the cursor of the last id that was *examined*, not the last one shown, and send an explicit end marker.

**Q: How do you page through a ranked feed?**
**Short:** Rank once per session, store the ordered ids as a snapshot, and use the snapshot id with a position as the cursor.

A score is not a stable cursor, because it depends on the time and on changing counts. If you rank again for page two, items move across the page boundary and repeat or disappear. A snapshot of 500 ids is about 4 KB. Give it a lifetime of a session, and check permissions again for each page. On refresh, build a new snapshot and exclude posts that were already seen.

**Q: How do you keep one large post from delaying all others?**
**Short:** Split the audience into small tasks, put large audiences in a separate queue with a rate limit, and keep dedicated workers for ordinary posts.

Isolation is the fix, not more workers. With one shared queue, extra workers shorten the delay but do not remove it. Small tasks also make retries cheap, because a failure repeats 5,000 inserts and not 20 million. Report delivery time separately for each audience size. The ordinary queue should show no change when a large account posts.

**Q: Can the client miss posts when it polls for new ones?**
**Short:** Yes. Fan-out can deliver an older id after a newer one, and a client that asks only for ids above its newest never requests it.

Arrival order differs from id order. Post 98 can reach the inbox after the client has received post 100. Ask again from a point that is older than the longest normal delivery delay, and drop repeats on the client. The alternative is a counter per inbox that increases with each insert. Use that counter for updates, and the post id for scrolling back.

**Q: What does lossy fan-out mean, and when is it acceptable?**
**Short:** It drops a share of inserts for readers who follow very many accounts, which is acceptable when nobody could read the full feed anyway.

Lossy fan-out bounds the inserts that one inbox receives. Bluesky uses `min(limit / follows, 1)` as the share to keep, so a reader with four times the limit gets a quarter of the inserts. It protects the shard that holds that inbox. Do not use it where a missing item has consequences, such as notifications, moderation queues, or trading alerts.

**Q: When would you choose pull for everyone?**
**Short:** Choose pull when ranking changes often and scores many posts per request, or when readers are rare compared with posts.

Pull keeps all candidates available and has no inbox to repair. LinkedIn chose it for FollowFeed, because experiments on ranking are faster when scores are computed at query time. The cost is a read path that contacts many partitions on each open, so timelines must be in memory or on local disk near the scoring code. For a small product, pull is one indexed SQL query and the right first version.

**Q: How do you move an existing pull feed to a hybrid?**
**Short:** Write inboxes in the shadow of the pull feed, compare both results per reader, and switch readers gradually while pull stays as the fallback.

The pull path remains useful, so the migration has a natural way back. Start the push for a small group of active readers and serve them from pull. Compare the first pages and record differences by cause: late, missing, duplicate, not permitted. Switch when missing is near zero. [System Migrations](../system_migrations/system_migrations.md) covers shadow reads in general.

**Q: What do you monitor in a feed system?**
**Short:** Delivery time to the last follower by audience size, reads that fall below the inbox floor, pulled authors per reader, and missing posts from a sampled audit.

Queue depth alone does not show user impact. Delivery time by audience size shows the celebrity problem. The rate of floor fallbacks shows a cap that is too small or an inbox loss. For correctness, sample readers each minute, compute their feed with pull, and compare it with what the inbox gives. That audit finds silent loss, which no latency graph shows.

---

## 13. Best Practices

1. Start with an indexed query. Add inboxes when measurements show that reads are the problem.
2. Compute inserts per second from the post log, weighted by audience.
3. Write the author timeline before you read the followers. Write the follow edge before you read the history.
4. Store ids and author ids in the inbox. Load content at read time.
5. Keep a floor for each inbox, and use pull below it.
6. Filter with current follows and blocks on every page.
7. Separate queues by audience size, with tasks of a fixed size.
8. Push only to readers inside the active window, such as 7 days.
9. Use the post id as the cursor for time order, and a snapshot for ranked order.
10. Remove duplicates by post id in the merge, always.
11. Give the ranker a deadline and a fallback to time order.
12. Audit a sample of inboxes against pull, and alert on missing posts.

---

## 14. Case Study

### Moving a sports community app from pull to hybrid (illustrative)

**Problem.** The app has the workload of section 6.1. The feed is a pull over sharded author timelines. A reader follows 213
authors on average and 1,400 at p99. Feed p99 is 1.9 seconds, and match evenings triple the load to about 1.8 million author
reads per second.

**Constraints.** Posts must reach active followers in 5 seconds at p99. A team of four operates the system. A complete feed is
required, so lossy inserts are not allowed.

**Step 1: choose the pulled authors.** The cluster can spare 500,000 inserts per second. The burst threshold is
500,000 x 5 s = 2.5 million followers. The rate rule is almost neutral for the 50,000 group: 5 posts per day against 6 opens
by an active reader. The cache decides. The timelines of 100,000 authors fit in the memory of each feed server (step 4), so
a pull costs almost nothing. The team sets the threshold at 50,000.

**Step 2: size the inboxes.** 40 million readers were active in the last week. At 800 entries of 16 bytes, that is
12.8 KB per reader and 512 GB in total. A sorted set at about 100 bytes per entry (the skiplist of Redis up to 8.10) would need 3.2 TB, so the team stores a
packed array and updates it with a server-side script.

**Step 3: size the writes.**

```text
all pushed authors            109,000 inserts/s
active followers only (40%)    44,000 inserts/s
match evening, 3x             131,000 inserts/s     within the 500,000 available
largest pushed post            50,000 x 40% = 20,000 inserts, under 0.1 s of capacity
```

**Step 4: size the reads.** Each open reads one inbox and about 70 pulled authors. Feed servers keep the newest 100 entries
of all 100,000 pulled authors in memory: 100,000 x 100 x 16 bytes = 160 MB. A subscription to the post log keeps them fresh.
The 70 reads become memory lookups.

**Step 5: roll out.**

1. Write inboxes for 1% of active readers and keep serving pull.
2. Compare first pages. The first run showed 0.4% missing posts. The follow service wrote the edge after the backfill, which
   is the broken order in section 6.4.
3. Fix the order, and repeat until the audit shows fewer than 1 missing post in 100,000.
4. Serve from inboxes for 1%, 10%, and 100% of readers. Pull stays as the path below the floor and for returning readers.

**Results (illustrative).**

| Measure | Pull | Hybrid |
|---|---|---|
| Feed p99 | 1.9 s | 180 ms |
| Store operations on a match evening | 1.8M per second | 0.14M per second |
| Delivery to active followers, p99 | Immediate | 1.2 s |
| Memory for inboxes | 0 | 512 GB before replicas |
| First page after a long absence | 1.9 s | 1.4 s, then the inbox is rebuilt |

**What the team would tell another team.** The insert load was the easy part. The four defects found by the audit were all at
the edges: follow order, floor after backfill, duplicates at the threshold, and blocked authors in snapshots. Build the audit
before the inbox.

### Related reading

- [Scaling Reads and Writes](../scaling_reads_and_writes/scaling_reads_and_writes.md): fan-out is one rung of the read ladder.
- [Coordination and Contention](../coordination_and_contention/coordination_and_contention.md): hot keys on popular authors.
- [Design a News Feed System](../../book/system_design_interview_vol_1/11_design_a_news_feed_system/11_design_a_news_feed_system.md): the interview-book version of the problem.
- [Design a Notification System](../case_studies/design_notification_system.md): fan-out to channels outside the app.
