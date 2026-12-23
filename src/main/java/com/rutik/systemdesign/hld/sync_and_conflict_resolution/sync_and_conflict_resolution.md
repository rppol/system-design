# Sync and Conflict Resolution
How a device that works offline, and its owner's other devices, end up with the same data without losing anybody's work.

> Vendor behaviour on this page was checked against primary sources on 2026-12-22.
> Load figures are illustrative design inputs. Incidents without a named company are composites.

---

## 1. Concept Overview

A sync system keeps a copy of some data on each device and lets the user change any copy at
any time, with or without a network. That makes every phone, tablet, and browser tab a
replica that accepts writes. The usual replication questions follow: which changes has this
replica missed, what happens when two replicas changed the same thing, and how does a replica
learn that something was deleted.

Two features separate device sync from replication between servers:

- **Absence is normal.** A database replica that is silent for an hour starts an incident. A
  tablet that is silent for four months is in a drawer. It then returns with a stale cursor,
  unsent edits, and an app version from last year.
- **The replica is not yours.** You cannot patch it, log in to it, or make it run. The
  operating system decides when it gets CPU time and network.

A sync design has five parts, and this module takes them in order:

1. **Change feed and cursor.** How a device asks "what changed since I last looked?"
2. **Upload path.** How local writes reach the server exactly once in effect.
3. **Deletes.** Tombstones, how long to keep them, and what to do when they are gone.
4. **Conflict policy.** Last-writer-wins, per-field merge, three-way merge, CRDT, OT, or a
   question to the user.
5. **Device lifecycle.** First sync, long absence, revoked access, and removal.

**What lives elsewhere.** This page covers the protocol and the policy choice.

| Topic | Owner |
|---|---|
| Lamport clocks, version vectors, HLC, why wall clocks misorder writes | [Time, Clocks and Ordering](../time_clocks_and_ordering/time_clocks_and_ordering.md) |
| OT transform functions, sequence CRDT internals, live co-editing | [Design Google Docs](../case_studies/design_google_docs.md) |
| Yjs structure, cursors and presence in the editor UI | [Design a Realtime Collaborative Editor](../../react/case_studies/design_a_realtime_collaborative_editor.md) |
| Moving authority from an old system to a new one: backfill, cutover, rollback | [System Migrations](../system_migrations/system_migrations.md) |
| File chunks, dedup, and conflicted copies of whole files | [Design Google Drive](../case_studies/design_google_drive.md) |
| IndexedDB, quota, and eviction | [Client Storage and IndexedDB](../../frontend_platform/client_storage_and_indexeddb/client_storage_and_indexeddb.md) |
| Service workers, the browser outbox, Background Sync | [PWA, Service Workers and Offline](../../frontend_platform/pwa_service_workers_and_offline/pwa_service_workers_and_offline.md) |
| Sync engine products (ElectricSQL, PowerSync, Zero) | [Embedded and Edge Databases](../../database/embedded_and_edge_databases/embedded_and_edge_databases.md) |

---

## 2. Intuition

> A sync protocol is a shared notebook and a bookmark for each reader. The server writes each
> change on the next line. Each device remembers the last line it read. To catch up, it reads
> from its bookmark to the end.

**Mental model.** Keep two layers on the device. The bottom layer is `base`, the last state
the server confirmed. The top layer is `pending`, the list of local changes the server has not
confirmed. The screen shows `pending` applied to `base`. A download replaces parts of `base`.
An acknowledgement removes entries from `pending`. Neither step overwrites the user's work.

**Why it matters.** Sync bugs lose user data with no error. The request returned 200, the
cursor moved forward, and one row was never sent. The user finds out weeks later, and the logs
show nothing unusual.

**Key insight.** Replicas converge in one of two ways. Either one authority puts all writes
in an order and every replica follows it, or the merge function gives the same answer in any
order. A product with a server already has the authority. It can use simple merges, and it
needs a CRDT only for data where a merge without the server, or a merge inside a single text
field, is a requirement.

---

## 3. Core Principles

1. **The local database is what the UI reads.** Screens never wait for the network. Sync is a
   background process that changes the local database.
2. **A cursor is a position in server order.** It is an opaque token that the server issues.
   A timestamp from any clock is not a safe cursor (§6.1).
3. **Every upload is safe to repeat.** The client cannot tell a lost request from a lost
   response, so it sends the same numbered change again and the server recognizes it.
4. **A delete is a write.** A row that is absent from a response could be deleted or
   unchanged. Only an explicit tombstone tells the two apart.
5. **Old cursors expire.** The server keeps change history for a stated period. After that it
   tells the device to start again, and the device must be able to do so without losing unsent
   work.
6. **Conflict policy belongs to a field, not to the system.** A color, a label set, and a
   paragraph need three different rules.
7. **Convergence is the minimum.** All replicas can agree on a result that lost a paragraph.
   Test for equal state and for surviving content as two separate properties.
8. **Push is a hint.** A notification says "pull now". The pull is what moves data, so a lost
   notification costs delay and never correctness.

---

## 4. Types / Architectures / Strategies

### 4.1 What the Feed Carries

| Feed | A change is | Compacts itself | Use it when |
|---|---|---|---|
| **State feed** | The current row, tagged with the sequence number of its last change | Yes. A row edited 50 times is sent once | Records: tasks, contacts, notes, settings |
| **Operation feed** | Each operation in order | No. It needs snapshots and truncation | Text co-editing, audit history, undo across devices |
| **ID feed** | Only the ids that changed; the client then fetches the records | Yes | Large records, or clients that keep only some fields |

JMAP, the IETF mail sync protocol, uses the ID feed. Its `Foo/changes` method takes
`sinceState` and returns `created`, `updated`, and `destroyed` id lists, `newState`, and
`hasMoreChanges` (RFC 8620, section 5.2).

### 4.2 What the Client Uploads

| Upload | Content | Server can do |
|---|---|---|
| **Whole record** | The full new value and the base version | Accept if the base is current, or reject as stale |
| **Patch** | The fields the user changed | Merge edits to different fields with no conflict |
| **Named mutation** | An intent such as `addLabel(card, "urgent")` | Run its own logic, validate it, and refuse it |
| **CRDT update** | A mergeable delta | Store and forward it, even without understanding it |

Patches are the cheapest improvement available. Two devices that upload whole records conflict
on every concurrent edit. With patches, they conflict only when they touch the same field.

### 4.3 How Conflicts Resolve

| Policy | Needs a server order | Loses data | Fits |
|---|---|---|---|
| **Last-writer-wins (LWW), whole record** | No, but it is safer with one | Yes, every field of the loser | Presence, last-opened page |
| **LWW per field** | No, but it is safer with one | Yes, one field value | Color, due date, title, single-choice settings |
| **Version check, then client merges** | Yes | No, if the client merges | Documents with one author and several devices |
| **Three-way merge** | A shared base version | No. Overlaps are reported as conflicts | Line-based text, sets, structured config |
| **State or operation CRDT** | No | No for supported types | Peer to peer, end-to-end encryption, text co-editing |
| **Operational transformation (OT)** | Yes, one sequencer per document | No | Live text editing through a server |
| **Keep both and ask** | No | No | High-value content with a true overlap |

LWW has two forms, and they differ in who chooses the winner. With **client stamps**, a device
whose clock is fast wins until the clock is fixed. With **server arrival order**, a device
that was offline for a week wins because it arrived last. Neither one means "the edit the user
wanted". Choose LWW only where losing one value is acceptable.

### 4.4 CRDT vs OT vs LWW

| Question | LWW | OT | CRDT |
|---|---|---|---|
| Who makes replicas converge? | The comparison of stamps, or the server | A central order plus transform functions | The merge function |
| Works without a server? | Yes, with client stamps | Rarely in practice | Yes |
| Cost of a week offline | None | Each buffered operation is transformed against the operations it missed | None beyond the transfer |
| Metadata | One stamp per value | A revision number per operation | An id per element, plus delete markers |
| Merges text in one field? | No, one side is dropped | Yes | Yes |
| Enforces "no more than 5 items"? | Only on the server | Only on the server | No. Two valid replicas can merge into an invalid one |
| Main risk | Silent loss | A wrong transform pair makes replicas diverge | Metadata growth, and results that converge but read badly |

"Read badly" is a documented problem. Weidner and Kleppmann describe **interleaving**: two
users type a passage at the same position, and the merged text mixes the two passages. Their
Fugue algorithm (arXiv 2305.00583) was designed to prevent it. Ask which algorithm a text CRDT
library uses before you adopt it.

### 4.5 Sync Scope

A device cannot hold everything, so the feed is divided into **spaces**: a notebook, a
project, a mailbox. Each space has its own sequence and each device holds one cursor per
space.

- **One feed per user** is simple, but a change to a shared item must be written to the feed
  of every member.
- **One feed per space** writes each change once. The device keeps several cursors and also
  needs a small per-user feed that says which spaces it can see.
- **Partial sync** keeps metadata for all items and content for recent ones. The UI must show
  which items are available offline.

---

## 5. Architecture Diagrams

### 5.1 The Two Layers on the Device

```mermaid
flowchart LR
    classDef dev   fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef store fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef srv   fill:#d19a66,stroke:#e67e22,color:#1a1a1a
    classDef hint  fill:#c678dd,stroke:#9b59b6,color:#fff

    subgraph device["Device"]
        ui(["UI"])
        pend[("pending<br/>local changes")]
        base[("base<br/>confirmed state")]
        eng("Sync engine")
    end
    subgraph server["Server"]
        api("Sync API")
        db[("items and<br/>per-space head")]
        push("Push gateway")
    end

    ui -->|"write"| pend
    pend -->|"replayed on"| base
    base -->|"read"| ui
    pend --> eng
    eng -->|"push n=7,8"| api
    api --> db
    db -->|"changes after cursor"| api
    api -->|"rows, cursor, ack"| eng
    eng --> base
    db -.-> push
    push -.->|"pull now"| eng

    class ui,eng dev
    class pend,base store
    class api,db srv
    class push hint
```

Solid lines carry data and dotted lines carry hints. If every dotted line fails, devices still
converge at their next scheduled pull.

### 5.2 One Edit, One Lost Response

```mermaid
sequenceDiagram
    participant P as Phone
    participant S as Sync server
    participant L as Laptop

    P->>P: edit offline, pending = [7]
    P->>S: push mutation 7
    S->>S: head 41 to 42, last_mutation[phone] = 7
    S--xP: response lost
    S-->>L: hint: pull now
    L->>S: pull after 41
    S-->>L: item at 42, cursor 42
    P->>S: push mutation 7 again
    S->>S: 7 is not above 7, skip it
    S-->>P: ok
    P->>S: pull after 41
    S-->>P: item at 42, cursor 42, last_mutation 7
    P->>P: update base, drop 7 from pending
```

The phone sees its own edit all the time: first from `pending`, then from `base`. The second
push changes nothing on the server.

### 5.3 The Row That a Sequence Cursor Skips

```
time            t1          t2          t3          t4          t5
                |           |           |           |           |
writer A     takes 41 ......................................  COMMIT
writer B                 takes 42    COMMIT
device                                           pull > 40
                                                 gets 42
                                                 saves cursor 42

next pull asks for "> 42", so row 41 is never sent to this device
```

Numbers are handed out at `t1` and `t2`, but rows become visible at commit. A cursor over an
auto-increment column assumes the two orders are the same.

<!-- clip cursor-skips-a-late-row -->

### 5.4 Choosing a Policy for One Field

```mermaid
flowchart LR
    classDef q    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a
    classDef ok   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef text fill:#61afef,stroke:#2e86c1,color:#1a1a1a
    classDef risk fill:#e06c75,stroke:#c0392b,color:#fff

    a{"Can one value<br/>be dropped?"}
    b{"Is it a set or<br/>a counter?"}
    c{"Does it have a<br/>global rule?"}
    d{"Live typing by<br/>several people?"}
    e{"Must it merge with<br/>no trusted server?"}
    lww(["LWW<br/>per field"])
    set(["Merge adds<br/>and removes"])
    srv(["Server mutation<br/>may refuse"])
    ot(["OT or<br/>text CRDT"])
    crdt(["Text CRDT"])
    three(["Three-way merge<br/>keep both on overlap"])

    a -->|"yes"| lww
    a -->|"no"| b
    b -->|"yes"| set
    b -->|"no"| c
    c -->|"yes"| srv
    c -->|"no"| d
    d -->|"yes"| ot
    d -->|"no"| e
    e -->|"yes"| crdt
    e -->|"no"| three

    class a,b,c,d,e q
    class lww q
    class set,srv,three ok
    class ot,crdt text
```

Run this once per field. A task record can end with four answers: LWW for color, set merge for
labels, a server mutation for the assignee limit, and three-way merge for the description.

### 5.5 Device Lifecycle

```mermaid
stateDiagram-v2
    direction LR
    [*] --> Bootstrap: sign in
    Bootstrap --> Live: snapshot applied
    Live --> Offline: no network
    Offline --> CatchUp: network returns
    CatchUp --> Live: cursor at head
    CatchUp --> Bootstrap: cursor expired
    Live --> Revoked: access removed
    Offline --> Revoked: found at next contact
    Revoked --> [*]: local data wiped

    classDef good fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mid  fill:#e5c07b,stroke:#f39c12,color:#1a1a1a
    classDef bad  fill:#e06c75,stroke:#c0392b,color:#fff
    class Live good
    class Bootstrap,CatchUp,Offline mid
    class Revoked bad
```

The edge from `CatchUp` back to `Bootstrap` is the one that teams forget to build. It must keep
`pending` while it replaces `base`.

---

## 6. How It Works - Detailed Mechanics

The Python blocks in this section form one program. Run them in order. The server uses SQLite
so that the transactions are real, and `RETURNING` needs SQLite 3.35 or later.

### 6.1 A Cursor That Never Skips a Row

Three common cursors are wrong:

| Cursor | Failure |
|---|---|
| `updated_at` from the application server | Two servers disagree by some milliseconds, and a row stamped earlier commits later |
| `updated_at = now()` in the database | In PostgreSQL, `now()` is the start time of the transaction, so a long transaction commits with an old stamp |
| `BIGSERIAL` or any sequence | The number is taken before commit, so commits can land out of order (§5.3) |

This is the third failure in code:

```python
def poll(rows: dict[int, str], cursor: int) -> tuple[list[str], int]:
    new = sorted(n for n in rows if n > cursor)
    return [rows[n] for n in new], max(new, default=cursor)

# BROKEN: the number is taken inside the transaction, visibility comes at commit.
visible: dict[int, str] = {}
a_seq, b_seq = 41, 42                 # A and B both take a sequence value
visible[b_seq] = "B"                  # B commits first
seen, cursor = poll(visible, 40)      # the device polls and moves its cursor to 42
visible[a_seq] = "A"                  # A commits
late, cursor = poll(visible, cursor)
assert seen == ["B"] and late == []   # A is lost for this device, with no error
```

**The fix is to make sequence order equal commit order.** Keep one counter row per space and
increment it in the same transaction as the write:

```sql
BEGIN;
UPDATE space SET head = head + 1 WHERE id = $1 RETURNING head;  -- locks the row until COMMIT
INSERT INTO item (space, id, fields, deleted, seq)
VALUES ($1, $2, $3, false, $4)                                  -- $4 is the returned head
ON CONFLICT (space, id) DO UPDATE
   SET fields = EXCLUDED.fields, deleted = false, seq = EXCLUDED.seq;
COMMIT;
```

The row lock makes the second writer wait until the first one commits. No reader can then see
42 before 41. The price is one writer at a time per space. If the transaction holds the lock
for 5 ms, one space accepts at most 200 write transactions per second. That is enough for a
notebook or a project and too little for one global feed, which is a second reason to divide
the feed into spaces.

Two alternatives keep parallel writers. The feed can be built from the database log, which is
in commit order ([Debezium and CDC](../../technologies/debezium_change_data_capture/debezium_change_data_capture.md)).
Or the reader can stop before the oldest transaction that is still open, which
`pg_snapshot_xmin(pg_current_snapshot())` reports in PostgreSQL. With the second option, one
long transaction delays every device.

### 6.2 The Server: Push, Pull, and Bootstrap

```python
import json
import sqlite3

class ResyncRequired(Exception):
    """The cursor cannot be served. The client must bootstrap again."""

class SyncServer:
    def __init__(self, epoch: str = "e1"):
        self.epoch = epoch                       # changes when a restore rewinds history
        self.db = sqlite3.connect(":memory:", isolation_level=None)
        self.db.executescript("""
            CREATE TABLE space (id TEXT PRIMARY KEY, head INTEGER NOT NULL DEFAULT 0,
                                horizon INTEGER NOT NULL DEFAULT 0);
            CREATE TABLE client (id TEXT PRIMARY KEY, last_mutation INTEGER NOT NULL DEFAULT 0);
            CREATE TABLE item (space TEXT, id TEXT, fields TEXT, deleted INTEGER, seq INTEGER,
                               PRIMARY KEY (space, id));
            CREATE UNIQUE INDEX item_feed ON item (space, seq);
        """)

    def push(self, client: str, space: str, mutations: list[dict]) -> None:
        with self.db:                            # one transaction for the whole batch
            self.db.execute("BEGIN IMMEDIATE")
            self.db.execute("INSERT OR IGNORE INTO space (id) VALUES (?)", (space,))
            self.db.execute("INSERT OR IGNORE INTO client (id) VALUES (?)", (client,))
            (last,) = self.db.execute(
                "SELECT last_mutation FROM client WHERE id = ?", (client,)).fetchone()
            for m in mutations:
                if m["n"] <= last:
                    continue                     # a retry of work already applied
                if m["n"] != last + 1:
                    raise ValueError(f"mutation gap: have {last}, got {m['n']}")
                self._apply(space, m)
                last = m["n"]
            self.db.execute("UPDATE client SET last_mutation = ? WHERE id = ?", (last, client))

    def _apply(self, space: str, m: dict) -> None:
        row = self.db.execute("SELECT fields, deleted FROM item WHERE space = ? AND id = ?",
                              (space, m["id"])).fetchone()
        if row is None and m["op"] != "create":
            return                               # never let an edit revive a purged item
        fields, deleted = (json.loads(row[0]), row[1]) if row else ({}, 0)
        if deleted:
            return                               # policy: a delete beats a later edit
        if m["op"] == "delete":
            fields, deleted = {}, 1              # tombstone keeps the id, drops the content
        else:
            fields |= m["set"]                   # policy: per-field, server arrival order
        (seq,) = self.db.execute(
            "UPDATE space SET head = head + 1 WHERE id = ? RETURNING head", (space,)).fetchone()
        self.db.execute("INSERT OR REPLACE INTO item VALUES (?, ?, ?, ?, ?)",
                        (space, m["id"], json.dumps(fields), deleted, seq))

    def pull(self, client: str, space: str, cursor: tuple[str, int], limit: int = 2) -> dict:
        self.db.execute("BEGIN")                 # one snapshot for rows, head and ack
        try:
            head, horizon = self.db.execute(
                "SELECT head, horizon FROM space WHERE id = ?", (space,)).fetchone() or (0, 0)
            epoch, seq = cursor
            if epoch != self.epoch or seq < horizon or seq > head:
                raise ResyncRequired(space)
            rows = self.db.execute(
                "SELECT id, fields, deleted, seq FROM item WHERE space = ? AND seq > ? "
                "ORDER BY seq LIMIT ?", (space, seq, limit)).fetchall()
            more = len(rows) == limit
            ack = self.db.execute("SELECT last_mutation FROM client WHERE id = ?",
                                  (client,)).fetchone()
            return {"changes": [(i, None if d else json.loads(f)) for i, f, d, _ in rows],
                    "cursor": (self.epoch, rows[-1][3] if more else head),
                    "more": more, "last_mutation": ack[0] if ack else 0}
        finally:
            self.db.execute("COMMIT")

    def bootstrap(self, client: str, space: str) -> dict:
        self.db.execute("BEGIN")
        try:
            (head,) = self.db.execute("SELECT head FROM space WHERE id = ?",
                                      (space,)).fetchone() or (0,)
            rows = self.db.execute("SELECT id, fields FROM item WHERE space = ? AND deleted = 0",
                                   (space,)).fetchall()
            ack = self.db.execute("SELECT last_mutation FROM client WHERE id = ?",
                                  (client,)).fetchone()
            return {"items": {i: json.loads(f) for i, f in rows},
                    "cursor": (self.epoch, head), "last_mutation": ack[0] if ack else 0}
        finally:
            self.db.execute("COMMIT")

    def purge_tombstones(self, space: str, up_to: int) -> None:
        with self.db:
            self.db.execute("BEGIN IMMEDIATE")
            self.db.execute("DELETE FROM item WHERE space = ? AND deleted = 1 AND seq <= ?",
                            (space, up_to))
            self.db.execute("UPDATE space SET horizon = MAX(horizon, ?) WHERE id = ?",
                            (up_to, space))
```

Six details carry the correctness:

- **`last_mutation` is one number per device.** Mutations are numbered from 1 with no gaps, so
  deduplication needs one row per device and not one row per request.
- **The number is written in the same transaction as the data.** If it were written later, a
  crash between the two would apply a mutation twice.
- **`pull` reads the rows, the head, and `last_mutation` in one transaction.** The client uses
  the last one to drop pending changes. If it were read later, the client could drop a change
  that is not yet in the rows it received.
- **A row moves in the feed when it changes.** An item at 12 that is edited at 57 leaves
  position 12. A device that is behind receives the latest version and skips the ones between.
- **The feed is consistent only at the head.** Page 1 can hold the new version of one item
  while the related item is on page 3. Show the result after the last page.
- **The cursor contains an epoch.** After a restore from backup, the head moves back. Without an
  epoch, a device with cursor 900 misses everything that a server restored to 850 writes from
  851 to 900. A new epoch forces a clean start.

An edit to an item that no longer exists is ignored. Without that check, a late edit would
bring back a purged item with one field in it:

```python
server = SyncServer()
server.push("laptop", "s", [{"n": 1, "op": "create", "id": "x", "set": {"title": "Old"}},
                            {"n": 2, "op": "delete", "id": "x", "set": {}}])
server.purge_tombstones("s", up_to=2)
server.push("tablet", "s", [{"n": 1, "op": "patch", "id": "x", "set": {"color": "red"}}])
assert server.bootstrap("tablet", "s")["items"] == {}
```

**A bootstrap that does not fit in one response** needs care. Record the head first, send the
items in primary key order over many requests, and then start normal pulls from the recorded
head. Items that changed during the download arrive again in the first pull. That is harmless
because applying a row twice gives the same row.

### 6.3 The Client: Replay Pending Changes on New State

```python
class SyncClient:
    def __init__(self, name: str, server: SyncServer, space: str):
        self.name, self.server, self.space = name, server, space
        self.base: dict[str, dict] = {}          # what the server has confirmed
        self.pending: list[dict] = []            # local mutations with no ack yet
        self.next_n = 1
        self.cursor: tuple[str, int] | None = None

    def view(self) -> dict[str, dict]:
        """What the UI shows: confirmed state with the pending mutations replayed on top."""
        out = {k: dict(v) for k, v in self.base.items()}
        for m in self.pending:
            if m["op"] == "delete":
                out.pop(m["id"], None)
            elif m["id"] in out or m["op"] == "create":
                out[m["id"]] = out.get(m["id"], {}) | m["set"]
        return out

    def mutate(self, op: str, item_id: str, **fields) -> None:
        self.pending.append({"n": self.next_n, "op": op, "id": item_id, "set": fields})
        self.next_n += 1

    def push(self, lose_response: bool = False) -> None:
        self.server.push(self.name, self.space, self.pending)
        if lose_response:
            raise ConnectionError                # applied, but the client does not know

    def pull(self) -> None:
        if self.cursor is None:
            snap = self.server.bootstrap(self.name, self.space)
            self.base, self.cursor = snap["items"], snap["cursor"]
            self._ack(snap["last_mutation"])
        while True:
            try:
                page = self.server.pull(self.name, self.space, self.cursor)
            except ResyncRequired:
                self.cursor = None               # drop base, keep pending
                return self.pull()
            for item_id, fields in page["changes"]:
                if fields is None:
                    self.base.pop(item_id, None)
                else:
                    self.base[item_id] = fields
            self.cursor = page["cursor"]
            if not page["more"]:
                return self._ack(page["last_mutation"])   # only at the head

    def _ack(self, last: int) -> None:
        self.pending = [m for m in self.pending if m["n"] > last]
```

`view()` recomputes the screen from both layers. When a pull changes `base`, the pending
changes are applied again on top. The Replicache protocol calls this step a rebase, and its server
returns the last mutation id with each pull for the same purpose.

<!-- clip my-edits-stay-on-top -->

`_ack` runs only when the client reaches the head. If it ran on the first page, a pending edit
could disappear from the screen until the page with its result arrives.

In a real client, `base`, `pending`, `next_n`, and `cursor` are tables in one local database.
Write each page and its cursor in one local transaction. If the cursor is saved first and the
app is killed, the page is lost. If the rows are saved first, the page is applied twice, which
is harmless.

### 6.4 The Convergence Test

A sync protocol fails in combinations: a lost response, then a purge, then a delete. Example
tests do not reach them. Generate random schedules and check the end state:

```python
import random

def simulate(seed: int) -> None:
    rng = random.Random(seed)
    server = SyncServer()
    clients = [SyncClient(f"c{i}", server, "s") for i in range(3)]
    for step in range(200):
        c = rng.choice(clients)
        action = rng.random()
        if action < 0.55:
            stamp, existing = f"{c.name}-{step}", list(c.view())
            op = rng.choices(["create", "patch", "delete"], [3, 5, 2])[0] if existing else "create"
            item_id = f"item-{stamp}" if op == "create" else rng.choice(existing)
            c.mutate(op, item_id, **({} if op == "delete" else {rng.choice("ab"): stamp}))
        elif action < 0.75:
            try:
                c.push(lose_response=rng.random() < 0.3)
            except ConnectionError:
                pass                             # retried later with the same numbers
        elif action < 0.98:
            c.pull()
        else:
            (head,) = server.db.execute("SELECT head FROM space").fetchone() or (0,)
            server.purge_tombstones("s", head // 2)
    for c in clients:
        c.push()
    for c in clients:
        c.pull()
    truth = server.bootstrap("audit", "s")["items"]
    assert all(c.view() == truth and not c.pending for c in clients), seed

for seed in range(500):
    simulate(seed)
print("500 schedules converge")
```

The assertion names the seed, so a failure can be replayed. Check that the test can fail, too.
If you delete the `seq < horizon` check from `pull`, this test stops at a schedule where one
device keeps an item that everybody else deleted. If you delete the `m["n"] <= last` check, the
first retry fails.

### 6.5 Tombstones and the Horizon

A tombstone costs an id, a flag, and a sequence number. The question is how long to keep it.

- If tombstones are kept forever, the feed grows with everything that was ever deleted.
- If they are purged, a device that was away during the purge never learns about the delete.
  It keeps the item and shows it, or it uploads the item and brings it back for everybody.

Apache Cassandra has the same problem between servers. Its documentation calls a returning row
a **zombie**, and `gc_grace_seconds` keeps tombstones for 864,000 seconds (ten days) so that
repair has time to spread them. Ten days suits servers. It is short for a tablet.

The horizon makes the purge safe. The server records the highest purged sequence number and
refuses every cursor below it. The device then bootstraps. An item that is absent from the
full listing was deleted, so the device removes it. Public APIs work this way:

| API | Signal that the cursor is dead | What the client must do |
|---|---|---|
| Google Calendar | HTTP `410` | Wipe the local store and run a full sync |
| JMAP (RFC 8620) | `cannotCalculateChanges` | Invalidate the cache for that type |
| Joplin Server | `resyncRequired` | Discard the cursor and sync again from the start |
| ElectricSQL | `must-refetch` control message | Discard the local shape data and sync again |

"Wipe the local store" applies to confirmed data. Unsent changes are the only copy of the
user's work, so keep them in a separate table that the wipe does not touch.

### 6.6 Merge Functions That Work in Any Order

Use these when no server orders the writes: devices sync with each other directly, or the
server stores encrypted data that it cannot read.

```python
from dataclasses import dataclass
from itertools import permutations

# BROKEN: each replica keeps the write that reached it last.
arrivals_at_x, arrivals_at_y = ["red", "blue"], ["blue", "red"]
assert arrivals_at_x[-1] != arrivals_at_y[-1]       # same writes, two permanent answers

# FIX: compare a stamp that travels with the write. (HLC millis, counter, device id)
Stamp = tuple[int, int, str]

@dataclass(frozen=True)
class Card:
    color: tuple[Stamp, str]                        # last-writer-wins register
    added: frozenset[tuple[str, str]] = frozenset() # (label, unique add id)
    removed: frozenset[str] = frozenset()           # add ids that a remove has seen

    def merge(self, other: "Card") -> "Card":
        return Card(max(self.color, other.color),
                    self.added | other.added, self.removed | other.removed)

    def labels(self) -> set[str]:
        return {label for label, uid in self.added if uid not in self.removed}

start = Card(((100, 0, "a"), "grey"), frozenset({("urgent", "a1")}))
a = Card(((105, 0, "a"), "red"), start.added, frozenset({"a1"}))              # removes urgent
b = Card(((105, 0, "b"), "blue"), start.added | {("urgent", "b1")})           # adds it again
c = Card(start.color, start.added | {("home", "c1")})

results = set()
for order in permutations([a, b, c, a, b]):         # any order, with duplicates
    state = start
    for update in order:
        state = state.merge(update)
    results.add(state)
assert len(results) == 1
assert results.pop().labels() == {"urgent", "home"} # b's add was not seen by the remove
assert a.merge(b).color[1] == "blue"                # equal time: device id decides
```

Each part is a small CRDT:

- **`color`** is a last-writer-wins register. The device id breaks ties. Without it, two
  replicas that received equal stamps in different orders would keep different colors.
- **`labels`** is an observed-remove set. A remove lists the add ids it has seen. An add that
  the remover did not see survives, so "add wins" over a concurrent remove.
- **`removed` only grows.** This is the CRDT form of the tombstone problem. It can be cleaned
  only when every replica is known to have seen the remove, which needs a device list and an
  expiry rule (§6.7).

<!-- clip remove-takes-only-the-add-it-saw -->

The three laws are commutative (`a+b = b+a`), associative (grouping does not matter), and
idempotent (`a+a = a`). The loop checks all three because it permutes the updates and includes
duplicates. For text, use a library. Yjs states that its document updates are "commutative,
associative, and idempotent", and two peers can exchange **state vectors** so that each sends
only what the other lacks. A state vector is a cursor with one entry per client.

**With a server order, a set needs less metadata.** The client knows the last confirmed set, so
it can compute its own adds and removes and send them as a patch. No unique add ids are needed.
That is the practical gain of §2's key insight. The three-way form is worked through in
[Design an Offline-First Notes App](../case_studies/design_offline_first_notes_sync.md).

### 6.7 Device Lifecycle

**Registration.** Give each installation its own device id and mutation counter. Do not derive
it from hardware. When a phone backup is restored to a second phone, both have the same device
id and counter, and the server drops the second phone's writes as duplicates. Keep the device
id in storage that is excluded from backups, and create a new id when it is missing.

**First sync.** Download metadata first so that the list appears, then content for recent
items, then the rest in the background. Let the user write during the bootstrap.

**Long absence.** Give devices a lease, for example 90 days since the last contact, and purge
tombstones older than the lease. One number then answers three questions: how long to keep
tombstones, when to reject a cursor, and when to drop a device from the list.

**Revoked access.** The next request returns "this space is gone", and the client deletes the
local copy. A device that never connects again cannot be wiped by the server. Encrypt the local
database and limit how long it opens without contact if the data requires it.

**Wake-ups.** Mobile systems ration background time. Apple's documentation says not to send
more than two or three background notifications per hour, and delivery is not guaranteed.
Android's `PeriodicWorkRequest` has a minimum interval of 15 minutes. Promise freshness when
the app is open, and pull each time the app comes to the foreground.

---

## 7. Real-World Examples

**Google Calendar and Google Drive APIs.** Both expose token-based delta sync to third
parties. Calendar returns a `syncToken`. Its guide states that an incremental result "will
always contain deleted entries, so that the clients get the chance to remove them from
storage". Drive pages through `changes.list` with a `pageToken` and gives a
`newStartPageToken` on the last page.

**JMAP.** RFC 8620 defines a state string per data type for reads, and an `ifInState` argument
for writes. If the state differs, the server aborts the write with `stateMismatch`. That is a
version check for a whole collection.

**Figma.** The 2019 engineering post says the system is inspired by CRDTs and adds that "Figma
isn't using true CRDTs". The server keeps the latest value sent for each property of each
object, so it is LWW per field in server order. The post explains why no stamp is needed: "the
server can define the order of events". The server also rejects a parent change that would
create a cycle, which is a rule that a merge function alone cannot check.

**Notion.** Its post on offline mode describes a local SQLite store and a
`lastDownloadedTimestamp` for each offline page. On reconnect the client fetches only pages
with a newer server version. Pages marked for offline use are migrated to a CRDT data model.
The team made offline a per-page property, so the whole workspace did not have to change.

**Obsidian Sync.** The policy depends on the file type. Markdown files are merged with
diff-match-patch. Other files, including canvases, use "last modified wins". A setting creates
a separate conflict file instead of a merge.

**Joplin.** The conflicting local note goes to a "Conflict" notebook and the synced note takes
the remote content. Nothing is lost, and the user merges by hand.

**CouchDB.** Each peer runs the same deterministic algorithm to pick a winning revision, so all
peers show the same one. The losing revisions stay stored as conflicts until the application
merges and deletes them.

---

## 8. Tradeoffs

### Feed Designs

| Design | Read cost of catch-up | Storage | Main problem |
|---|---|---|---|
| State feed, one sequence per space | One index range scan per space | One extra column | One writer at a time per space |
| Operation log | Proportional to operations missed | Grows with every edit | Needs snapshots and truncation |
| Database log (CDC) to a feed table | Same as the state feed | A second copy | An extra system, and delay between write and feed |
| Compare full listings (hash or Merkle tree) | Proportional to data size, or `log n` round trips per difference | Hashes | Works with no history, slow as the main path |

### Where the Merge Runs

| Place | Gain | Cost |
|---|---|---|
| **Server** | One implementation, can validate, can refuse | Must read the content, holds merge CPU, no end-to-end encryption |
| **Client, server checks versions** | Simple server, content can be encrypted | Old app versions merge with old rules; a busy record causes retries |
| **Every replica (CRDT)** | No server needed for correctness | Metadata, no global rules, every client needs a compatible library |

### Sync vs an Online-Only App

| Aspect | Offline-first | Online-only with a cache |
|---|---|---|
| Write latency | Local disk | One round trip |
| Behaviour with a bad network | Same as with a good one | Spinners and failed saves |
| Business rules | Checked again at sync, may fail minutes later | Checked at the click |
| Schema change | Old clients hold old data for months | Deploy the server |
| Support cost | "Which device has the right version?" | "It did not save" |
| Security | Data at rest on every device | Data on the server |

---

## 9. When to Use / When NOT to Use

**Use offline sync when:**

- users work where the network is absent or poor: field service, travel, aircraft, warehouses;
- the data belongs to one person or a small group, so conflicts are uncommon;
- interaction speed matters and the working set fits on the device.

**Avoid it when:**

- the action needs a global check at the moment of the click: a payment, a seat, stock. Queue
  the *request* offline if you must, and show it as pending;
- the data set is large and shared by thousands of writers;
- regulation forbids copies on devices that you do not manage;
- a cached read-only view gives most of the benefit. Reads without offline writes need §6.1
  and §6.5 and none of the conflict policy.

**Choose LWW per field** for values that a user can set again in seconds.
**Choose version check plus three-way merge** for documents that one person edits on several
devices.
**Choose OT** when a server hosts live editing sessions and you have a tested implementation.
**Choose a CRDT** for peer-to-peer sync, for encrypted content that the server cannot merge,
and for long offline edits to shared text.
**Do not choose a CRDT** to avoid designing the policy. It decides *that* replicas agree. The
data type you pick decides *what* they agree on.

---

## 10. Common Pitfalls

**Timestamp cursor skips a long transaction.** A team used `updated_at > :last_sync` as its
delta query. A bulk import ran in one 40-second transaction, and all its rows carried the start
time of that transaction. Devices that synced during the import had already saved a later
timestamp. They skipped the import, and only a reinstall fixed them. Use a sequence that is
assigned in commit order (§6.1).

**Tombstone purge without a horizon.** A nightly job deleted tombstones older than 30
days with no horizon check. A laptop returned after six weeks, still had the old projects, and
its client uploaded every item that the server did not list. The other devices then downloaded
them. Record the horizon, reject old cursors, and never treat "the server does not have it" as
"the server needs it".

**Resync deletes unsent work.** The handler for an expired cursor dropped the whole
local database, including the outbox. The users with the longest offline periods lost the most.
Keep `pending` apart from `base`, and test this path with a non-empty queue.

**One rejected change blocks the queue.** Mutations were sent in order. The server rejected
one with a validation error, and the client retried it forever while 300 later edits waited.
Separate the two kinds of failure. Retry a timeout or a 5xx. For a permanent rejection, consume
the mutation number, store the reason, and show the user what was not applied.

**Client clock decides the winner.** With client timestamps, a phone set two days ahead won
every conflict for two days. Use server order when there is a server. Otherwise use a hybrid
logical clock and refuse stamps too far in the future
([Time, Clocks and Ordering](../time_clocks_and_ordering/time_clocks_and_ordering.md)).

**Concurrent moves create a cycle.** Offline, one device moved folder A into B and another moved B
into A. Both moves are valid alone. Together they form a loop that is connected to nothing.
Kleppmann and co-authors ran this test against Google Drive and Dropbox for a 2021 paper: one
Drive client showed an "unknown error", and Dropbox duplicated the folders. Let the server
check each move against the current tree and refuse the second one, or use a tree CRDT with a
move operation.

**Old app version erases a new field.** Version 9 of the app added `priority`. Version 8 read
the record, dropped the unknown field, and uploaded the whole record. Every edit from an old
device cleared the priority. Send patches, and make clients keep fields that they do not
understand.

**Synchronized pulls after an outage.** A cell in the push service recovered and told 400,000 devices
to pull in the same second. Add random delay to the hint handler and to reconnects, and limit
pulls per device ([Resilience Patterns](../resilience_patterns/resilience_patterns.md)).

---

## 11. Technologies & Tools

| Tool | Category | Role in sync |
|---|---|---|
| SQLite | Local store | Holds `base`, `pending`, and the cursor in one transactional file |
| IndexedDB | Local store in the browser | The same role on the web |
| PowerSync | Sync engine | Applies server checkpoints and holds them back while the upload queue has entries |
| ElectricSQL | Read-path sync | Streams a shape log over HTTP with an `offset` and a `handle` |
| Zero | Sync engine | Syncs query results; mutators run on the client first, then with authority on the server |
| CouchDB and PouchDB | Replicating database | Revision trees, deterministic winner, conflicts kept |
| Yjs | CRDT library | Text and structured types, state vectors for delta exchange |
| Automerge | CRDT library | JSON-like documents with full history, per-document sync protocol |
| ShareDB | OT server | JSON and rich-text OT through a central server |
| APNs, FCM, Web Push | Wake-up hint | Tell a device to pull |

---

## 12. Interview Questions with Answers

**Q: Why is an updated_at timestamp a bad sync cursor?**
**Short:** Rows become visible at commit, not at their timestamp, so a row with an older stamp can commit after a device has already moved its cursor past that time and is never delivered.

A long transaction in PostgreSQL stamps its rows with the transaction start time. A device that
pulls while it is open saves a later cursor and skips those rows for good. Clock differences
between application servers cause the same loss on a smaller scale. Use a sequence that is
assigned in commit order, such as a per-space counter row that is incremented in the writing
transaction. Overlapping the window by a few minutes hides the bug without removing it.

**Q: An auto-increment id is monotonic, so why can a cursor over it still miss rows?**
**Short:** The id is allocated before commit, so transaction 42 can become visible while 41 is still open, and a reader that saves 42 never asks for 41 again.

The sequence gives each transaction a distinct number and says nothing about the order of
commits. Lock a counter row per space until commit, read the database log, or stop the reader
below the oldest open transaction. The counter row needs no extra system and limits one space to one
writer at a time.

**Q: How do you make sure that a retried upload is not applied twice?**
**Short:** Number each device's mutations from 1, store the highest applied number per device in the same transaction as the data, and skip any number at or below it.

The client cannot distinguish a lost request from a lost response, so it must resend. A
contiguous counter needs one row per device, while random idempotency keys need one row per
request and an expiry rule. The server should also reject a gap, because a gap means that the
client lost part of its queue.

**Q: Why does a sync system need tombstones?**
**Short:** A missing row means either deleted or unchanged, so the delete must travel through the feed as an explicit record that tells each device to remove its copy.

If the server just removes the row, other devices keep it, and a client that uploads "items the
server does not have" brings it back. Keep the id, the deleted flag, and the sequence number,
and drop the content. The content should go at once for privacy reasons anyway.

**Q: How long do you keep tombstones, and what happens to a device that returns later?**
**Short:** Keep them for a fixed device lease such as 90 days, record the highest purged sequence as a horizon, and force any device with an older cursor to do a full resync.

In the resync, the device replaces its confirmed data with a full listing and removes confirmed
items that are absent. It keeps its unsent changes and applies them on top. Google Calendar
signals this state with HTTP 410, and JMAP with `cannotCalculateChanges`. Choose the lease from
the absence you see in device data.

**Q: When do you choose a CRDT over last-writer-wins?**
**Short:** Choose a CRDT when both concurrent edits must survive and no trusted server can order or read them, and choose last-writer-wins when dropping one value is acceptable.

A theme color or a due date needs only LWW per field. Shared text edited offline, peer-to-peer
sync, and end-to-end encrypted content are the CRDT cases. With a central server that can read
the data, a version check plus a three-way merge often gives the same result with less
metadata. The choice is made per field.

**Q: What is the practical difference between OT and CRDTs for offline editing?**
**Short:** OT must transform each buffered operation against everything the server accepted meanwhile, while a CRDT applies operations in any order because each one refers to stable element ids.

OT needs a sequencer and the operation history back to the client's revision, so long absences
cost history and CPU. A CRDT pays with an id per element and delete markers. OT fits live
sessions through a server. The transform rules and the sequence CRDT are worked through in the
[Google Docs case study](../case_studies/design_google_docs.md).

**Q: Do you need a CRDT if all writes go through one server?**
**Short:** Usually no, because the server already defines one order for all replicas, so the merge only has to be correct once and does not have to be commutative.

Figma's published design is an example: the last value the server receives for a property wins,
and no timestamp is stored. You still need a CRDT or OT inside a text field that several people
edit at once, because "the last value wins" would drop typed text. You also need one if the
server cannot read the content.

**Q: How does a client show local edits at once and still accept server changes?**
**Short:** It keeps the last confirmed state and a list of unconfirmed changes separately, and it recomputes the screen by replaying the unconfirmed changes on each new confirmed state.

This is optimistic UI with a rebase. When the server confirms change 7, the client removes it
from the list, and the confirmed state already contains its effect. If the server refuses it,
the screen corrects itself at the next pull because the change is no longer replayed. Tell the
user when that happens.

**Q: What does the client do when the server permanently rejects a queued mutation?**
**Short:** The server consumes the mutation number, returns the reason, and lets later mutations continue, and the client reverts the change and shows the user what failed.

If the client keeps retrying, one invalid change blocks the whole queue. Retry only network
errors and 5xx responses. Rejections are normal offline: a member lost access or a limit was
reached while the device was away. Keep the rejected content so that the user can copy it.

**Q: Why should a push notification not carry the data?**
**Short:** Push delivery is delayed, merged, or dropped by the platform, so correctness must come from a pull with a cursor and the push can only shorten the wait.

Apple advises at most two or three background notifications per hour and does not guarantee
delivery. If data arrived by push, one lost message would leave a permanent hole. A content-free
hint can be lost or repeated safely, and it keeps user data out of the push provider.

**Q: How do you bootstrap a new device while others keep writing?**
**Short:** Record the feed head first, download the full listing in pages, and then pull changes from the recorded head, because applying the same row twice is harmless.

If the head is recorded after the download, changes made to early pages during the download are
missed. Purging tombstones above the recorded head must wait until the bootstrap ends. Send
metadata before content so that the app is usable in seconds.

**Q: Two devices move folders offline and create a cycle. How do you prevent it?**
**Short:** Have the server apply moves one at a time against the current tree and refuse a move whose new parent is a descendant of the moved folder.

Each move is valid on its own device, so no client-side check can find the problem. Per-field
LWW on `parent_id` accepts both moves and detaches the subtree. Figma's server rejects such an
update. Without a server, use a tree CRDT that defines a move operation and skips moves that
would create a cycle.

**Q: Which conflicts can a CRDT not resolve?**
**Short:** A CRDT cannot enforce rules that span replicas, such as unique names, capacity limits, or non-negative balances, because each replica checks only the state it has seen.

Two devices each add a fifth member to a team with a limit of five, and the merge has six. The
CRDT converged correctly on an invalid state. Send such actions to the server as mutations that
can be refused, or reserve capacity in advance. The [CAP theorem](../cap_theorem/cap_theorem.md)
module explains why the check needs coordination.

**Q: How do you test a sync engine?**
**Short:** Run random schedules of edits, lost responses, purges, and pulls over several simulated devices, then assert that all replicas are equal and that no user content disappeared.

Fix the seed so that failures can be replayed. Equality alone is a weak check, because an engine
that deletes everything also converges. Give each edit a unique token and check that each one
survives unless a user removed it. Then remove a safety check from the code and confirm that
the test fails.

**Q: What happens when a phone backup is restored to a second phone?**
**Short:** Both phones have the same device id and mutation counter, so the server treats the second phone's new changes as retries and silently drops them.

Store the device id where backups do not copy it, and generate a new id and counter if it is
missing. The server can also detect the case: a repeated number with different content is a sign
of a cloned device, and the correct answer is an error that forces a new registration.

**Q: What does a database restore do to client cursors?**
**Short:** The server's sequence moves back while devices keep higher cursors, so they receive nothing until the head passes their cursor and they miss every change in between.

Put an epoch in the cursor and change it with each restore. A cursor with an old epoch, or one
above the current head, forces a resync. Devices may also hold confirmed data that the restored
server lost. Decide in advance whether to upload it again, because the devices are then the
only copy.

**Q: How do you change the data schema when old clients stay offline for months?**
**Short:** Make changes additive, send patches instead of whole records, keep unknown fields on the client, and let the server reject app versions below a stated minimum.

An old client that uploads a full record erases fields that it does not know. Patches avoid
that. When a breaking change is needed, the server translates between versions for the length of
the device lease. See [System Migrations](../system_migrations/system_migrations.md) for the
dual-write and cutover steps on the server side.

---

## 13. Best Practices

1. **Assign sequence numbers in commit order**, one counter per space.
2. **Treat the cursor as opaque** and put an epoch in it.
3. **Number mutations per device** and store the last applied number with the data.
4. **Save a page and its cursor in one local transaction.**
5. **Keep unsent changes in their own table** that no resync or wipe touches without a prompt.
6. **Send patches or named mutations.** Whole-record uploads create conflicts that did not
   exist.
7. **Write the conflict policy as a table with one row per field**, and review it with the
   product owner.
8. **Tie tombstone retention to a device lease** and reject cursors below the horizon.
9. **Make lost content recoverable.** Keep the losing version in history or in a conflict copy.
10. **Send hints without content**, add random delay, and pull on foreground.
11. **Run random-schedule tests in CI** for convergence and for content survival.
12. **Measure sync from the device:** age of the oldest unsent change, time from write to
    visible on a second device, resync rate, and conflict rate per field.

---

## 14. Case Study: Checklist Loss in an Inspection App

> Illustrative composite. The mechanisms are exact, and the counts are constructed.

### Problem Statement

A building inspection app is used by 6,000 inspectors with a tablet and a phone each. They fill
in checklists in basements with no signal and sync at the office. Every week about 40 reports
said that a checklist was "missing on the other device" or "came back after I deleted it".
Server logs showed no errors.

### Requirements

- A change is visible on the second device within 5 seconds when both are open.
- A device can be offline for 60 days and return without data loss.
- Two inspectors can work on one building at the same time.

### Root Causes

| Symptom | Cause |
|---|---|
| Checklist missing on one device only | The pull used `updated_at > last_sync`, and template imports ran in long transactions |
| Deleted checklist returned | Tombstones were purged after 14 days, with no horizon |
| Answers overwritten | The tablet uploaded the whole checklist, so the last upload replaced answers from the other inspector |

### Design After the Fix

```mermaid
flowchart LR
    classDef dev   fill:#61afef,stroke:#2e86c1,color:#1a1a1a
    classDef srv   fill:#d19a66,stroke:#e67e22,color:#1a1a1a
    classDef store fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef warn  fill:#e06c75,stroke:#c0392b,color:#fff

    t(["Tablet"])
    p(["Phone"])
    api("Sync API")
    apply("Apply patch<br/>per answer")
    head[("building head<br/>counter row")]
    items[("answers<br/>and tombstones")]
    re("Resync<br/>keep pending")

    t -->|"patches 1..n"| api
    api --> apply
    apply -->|"head + 1"| head
    apply --> items
    items -->|"seq > cursor"| api
    api -->|"rows, cursor"| p
    api -->|"cursor below<br/>horizon"| re
    re --> t

    class t,p dev
    class api,apply srv
    class head,items store
    class re srv
```

- **Space:** one feed per building. A building has at most a few inspectors, so one writer at a
  time is not a limit.
- **Unit of conflict:** each answer is an item. Two inspectors rarely answer the same question.
- **Policy:** LWW per answer in server order, with the previous value kept in history. A signed
  checklist accepts no more changes, and only the server applies the signature.
- **Lease:** 90 days for devices and tombstones, which is above the 60-day requirement.

### Decisions and Tradeoffs

| Decision | Alternative | Reason |
|---|---|---|
| Counter row per building | Log-based feed | No new system to run, and write rates are low |
| LWW per answer | CRDT | Each answer is one short value, and a server is always the meeting point |
| Server refuses edits after signature | Merge them | A signed report is a legal record |
| 90-day lease | Keep tombstones forever | The full listing for one building is small, so a resync is cheap |

### Rollout

The team ran the old and the new pull together for two weeks and compared the results on the
device. The comparison found the import bug in more buildings than support had reported. Old
app versions kept the old endpoint until fewer than 1% of devices used it.

### Results (Illustrative)

| Metric | Before | After |
|---|---|---|
| "Missing" or "returned" reports per week | 40 | 1 |
| Checklists with an overwritten answer per month | 210 | 3, all visible in history |
| Devices forced to resync per month | Not measured | 0.4% |

### Lessons Learned

1. The conflict policy was a small part of the problem. Two of the three causes were in the
   feed.
2. The unit of conflict decides how many conflicts exist. Splitting a checklist into answers
   removed most of them before any policy ran.
3. A resync path that runs for 0.4% of devices each month is tested by use. One that never runs
   is broken when it is needed.

---

## Cross-References

- [Design an Offline-First Notes App](../case_studies/design_offline_first_notes_sync.md): this module applied to one product, with three-way merge and conflict copies.
- [Realtime Updates](../realtime_updates/realtime_updates.md): how the "pull now" hint reaches an open app.
- [Coordination and Contention](../coordination_and_contention/coordination_and_contention.md): the counter row as a contended resource.
- [Failure Detection and Membership](../failure_detection_and_membership/failure_detection_and_membership.md): anti-entropy and repair between servers.
- [Cost-Aware Architecture](../cost_aware_architecture/cost_aware_architecture.md): the cost of idle connections and polling.
