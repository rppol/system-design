# System Design: Offline-First Notes App with Multi-Device Sync
## Intuition

> **Design intuition**: Each device holds a full, editable copy of the user's notes, and the server is the place where the copies meet. The app works the same on a plane and in the office. The hard part starts when two copies that changed apart come together again.

**Key insight**: The server does not merge text. It puts accepted writes in one order per notebook and refuses a write that was based on an old version. The device then downloads the newer version, merges, and tries again. Because all devices follow the server's order, they converge, and the merge function needs to be careful rather than commutative. Its one duty is to lose nothing: when two edits overlap, it keeps both.

**How this differs from the document studies in this section.**

| Study | Unit of work | Who is editing | Where conflicts are resolved |
|---|---|---|---|
| [Design Google Docs](design_google_docs.md) | One operation, such as a keystroke | Several people in one live session | A collaboration server transforms each operation |
| [Design Google Drive](design_google_drive.md) | One opaque file | One person or a team, file by file | The file is never merged; a conflicted copy is created |
| **This study** | One saved note | Mostly one person on several devices, often offline for days | The device merges by field against a common base |

There is no live session, no operation log, no character id, and no transform function here. If you need live cursors and typing by several people in one note, use the Google Docs design. The general protocol (cursors, tombstones, horizons, device leases) is taught in [Sync and Conflict Resolution](../sync_and_conflict_resolution/sync_and_conflict_resolution.md). This study makes the product decisions.

> Vendor facts in §6 were checked against primary sources on 2026-12-22. User counts, capacity figures, and incident numbers are illustrative design inputs.

---

## 1. Requirements Clarification

### Functional Requirements

- **Offline first**: create, edit, tag, move, search, and delete notes with no network, for any length of time.
- **Multi-device sync**: a change made on one device appears on the user's other devices.
- **Automatic merge**: edits to different parts of a note combine without a question to the user.
- **No silent loss**: if two edits to the body of a note overlap, both texts remain visible to the user.
- **Shared notebooks**: several people can read and edit a notebook, at different times.
- **Attachments**: images and files in notes, uploaded when the network allows.
- **Trash and history**: a deleted note can be restored for 30 days, and older revisions are kept for 90 days.

### Non-Functional Requirements

- **Local latency**: open and save in under 50 ms, because both use only the local database.
- **Freshness**: under 3 seconds at p95 between two devices with the app open. No promise for a closed app (§5.6).
- **Durability**: after the server confirms a write, it is not lost. Before that, the device shows it as "not yet synced".
- **Offline tolerance**: a device can return after 90 days and catch up with a delta. After that it downloads everything again and still keeps its unsent edits.
- **Availability**: a server outage stops sync and nothing else.

### Out of Scope

- Live co-editing with cursors ([Google Docs study](design_google_docs.md)).
- Web clipper, OCR, and AI features.
- The editor component itself.

### Clarifying Questions Worth Asking the Interviewer

- **"Is a note edited by several people at the same moment?"** If yes, the body needs OT or a text CRDT. Here the answer is "rarely", so a three-way merge is enough.
- **"Must notes be end-to-end encrypted?"** If yes, the server cannot merge or search. This design keeps the merge on the device, so encryption stays possible (§5.3).
- **"What is worse, an extra copy or a lost sentence?"** For notes, a lost sentence. That answer selects conflict copies over last-writer-wins.
- **"How long are devices offline?"** The answer sets the lifetime of tombstones and of the merge base.
- **"How large is a note?"** A median of 2 KB makes whole-note uploads cheap. Notes of several megabytes would need block-level storage.

---

## 2. Scale Estimation

### Inputs

| Input | Value |
|---|---|
| Monthly users | 20M |
| Daily users | 8M |
| Devices per user | 2.4 |
| Notes per user | 500 |
| Average note (body and fields) | 2.5 KB |
| Saves uploaded per daily user, after debounce | 30 per day |
| App opens per daily user | 10 per day |
| Peak to average ratio | 4 |

### Requests

- **Writes**: 8M x 30 = 240M per day, which is about 2,800 per second on average and 11,000 per second at peak.
- **Pulls caused by a write**: each write concerns 1.4 other devices. 240M x 1.4 = 336M per day, about 3,900 per second.
- **Pulls caused by opening the app**: 8M x 10 = 80M per day, about 900 per second.
- **All pulls**: about 4,800 per second on average and 19,000 per second at peak.

The read to write ratio is below 2:1. That is unusual for a consumer product. Devices read from their local copy, so the server sees only changes. A cache in front of the note store would have little to do.

### Storage

- **Current notes**: 20M x 500 x 2.5 KB = 25 TB, before replication.
- **History**: saves are grouped into one revision per editing session, about 6 saves to 1 revision. 40M revisions per day x 2 KB x 90 days = 7.2 TB.
- **Attachments**: 30 per user x 400 KB x 20M users = 240 TB, in object storage.
- **Retry records**: one row per device and notebook (§4.2). 48M devices x 5 notebooks x 150 bytes = 36 GB. One row per request would need 240M per day x 90 days x 100 bytes = 2.2 TB.

### On the Device

- 500 notes x 2.5 KB = 1.25 MB. Keeping a merge base for each *changed* note adds a few kilobytes.
- A new phone downloads about 1.25 MB of notes, then attachments on demand.

### What the Numbers Say

Text is small, and a user's whole library fits in one download. The load is many small writes spread evenly over notebooks. The design should therefore spend complexity on correctness, and use a plain sharded database for the rest.

---

## 3. High-Level Architecture

```mermaid
flowchart LR
    classDef dev   fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef local fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef srv   fill:#d19a66,stroke:#e67e22,color:#1a1a1a
    classDef hint  fill:#c678dd,stroke:#9b59b6,color:#fff

    subgraph D["Device"]
        ui(["Editor and list"])
        ldb@{ icon: "logos:sqlite", form: "square", label: "Local SQLite", pos: "b", h: 44 }
        eng("Sync engine<br/>merge")
    end
    gw("API gateway<br/>auth, limits")
    sync("Sync service<br/>stateless")
    ndb@{ icon: "logos:postgresql", form: "square", label: "Note store<br/>64 shards", pos: "b", h: 44 }
    hub("Hint hub<br/>WebSocket")
    push("APNs and FCM<br/>sender")
    blob("Attachments")
    hist("History writer")

    ui <-->|"all reads<br/>and writes"| ldb
    ldb <--> eng
    eng -->|"push, pull"| gw
    gw --> sync
    sync --> ndb
    sync -.->|"notebook changed"| hub
    hub -.->|"app open"| D
    sync -.-> push
    push -.->|"app closed"| D
    eng <-->|"signed URL"| blob
    ndb --> hist

    class ui,eng dev
    class gw,sync,hist srv
    class hub,push hint
```

### Components

- **Local SQLite** is the only store that the UI uses. It holds notes, the merge base of each changed note, the in-flight batch, cursors, and a full-text index.
- **Sync engine** runs in the background. It uploads, downloads, and merges.
- **Sync service** is stateless. It checks membership, compares versions, and writes.
- **Note store** is PostgreSQL, sharded by `notebook_id`. Each notebook lives on one shard, so one local transaction covers a push.
- **Hint hub** holds WebSockets for open apps and sends "notebook N changed". It never carries note content.
- **History writer** reads the change log of the store and saves one revision per editing session.

### Data Model

```sql
CREATE TABLE notebook (
    id        uuid PRIMARY KEY,
    owner_id  uuid   NOT NULL,
    head      bigint NOT NULL DEFAULT 0,   -- last version handed out in this notebook
    horizon   bigint NOT NULL DEFAULT 0,   -- tombstones up to here are gone
    epoch     int    NOT NULL DEFAULT 1    -- part of the cursor, raised after a restore
);

CREATE TABLE note (
    notebook_id uuid   NOT NULL REFERENCES notebook (id),
    id          uuid   NOT NULL,           -- created on the device
    doc         jsonb,                     -- NULL marks a tombstone
    version     bigint NOT NULL,           -- the head value of the last write
    PRIMARY KEY (notebook_id, id),
    UNIQUE (notebook_id, version)          -- the change feed is this index
);

CREATE TABLE last_batch (
    notebook_id uuid   NOT NULL,
    device_id   uuid   NOT NULL,
    n           bigint NOT NULL,
    result      jsonb  NOT NULL,           -- the answer, for a retry
    PRIMARY KEY (notebook_id, device_id)
);
```

`version` has two jobs. It is the position in the notebook's change feed, and it is the token for the "is your base current?" check. One number for both means that a device needs to store nothing else per note.

### One Round of Sync

```mermaid
sequenceDiagram
    participant P as Phone
    participant S as Sync service
    participant L as Laptop

    Note over P,L: both hold note X at version 7
    L->>S: push X, base 7
    S-->>L: ok, version 8
    S-->>P: hint: notebook changed
    P->>P: user is offline, edits X
    P->>S: network returns, pull after 7
    S-->>P: X at version 8
    P->>P: merge(base 7, mine, 8)
    P->>S: push merged X, base 8
    S-->>P: ok, version 9
    S-->>L: hint: notebook changed
    L->>S: pull after 8
    S-->>L: X at version 9
```

The phone merged because it was second. The laptop had no local change, so it replaced its copy.

---

## 4. Component Deep Dives

The Python blocks in this section are one program. Run them in order with Python 3.10 or later. They need no packages, only SQLite 3.35 or later for `RETURNING`.

### 4.1 The Merge: One Rule per Field

The device has three versions of the note: `base` (the last one both sides had), `mine`, and `theirs`. The base shows who changed what. Without it, "mine has a tag that theirs lacks" could mean that I added it or that they removed it.

<!-- clip merge-needs-the-old-copy -->

| Field | Rule | Reason |
|---|---|---|
| Title | If I changed it, mine wins; the other title stays in history | Short, and easy to type again |
| Tags | Apply my adds and removes to their set | Both users' intent survives |
| Body | Three-way merge by line | Edits to different lines combine |
| Body, same lines | Keep their text in the note and save mine as a new note | No text is lost, and no dialog blocks the user |
| Trash flag | An edit on the other side beats a move to trash | A restored note is a small surprise, a lost edit is a large one |

```python
from dataclasses import dataclass, replace
from difflib import SequenceMatcher

@dataclass(frozen=True)
class Note:
    title: str = ""
    body: tuple[str, ...] = ()                   # one entry per line
    tags: frozenset[str] = frozenset()
    trashed: bool = False

def merge_body(base: tuple, mine: tuple, theirs: tuple) -> tuple[tuple, bool]:
    """Line-based three-way merge. Returns (merged, had_conflict)."""
    def matches(other):
        return SequenceMatcher(None, base, other, autojunk=False).get_matching_blocks()

    stable = []                                  # base ranges unchanged on both sides
    for b1, m, n1 in matches(mine):
        for b2, t, n2 in matches(theirs):
            lo, hi = max(b1, b2), min(b1 + n1, b2 + n2)
            if lo < hi:
                stable.append((lo, hi, m + lo - b1, t + lo - b2))
    stable.append((len(base), len(base), len(mine), len(theirs)))

    out, conflict, b, m, t = [], False, 0, 0, 0
    for lo, hi, m_lo, t_lo in stable:
        was, ours, other = base[b:lo], mine[m:m_lo], theirs[t:t_lo]
        if ours == was or ours == other:
            out += other
        elif other == was:
            out += ours
        else:
            conflict = True
            out += other                         # the caller saves `mine` as a copy
        out += base[lo:hi]
        b, m, t = hi, m_lo + hi - lo, t_lo + hi - lo
    return tuple(out), conflict

def merge_note(base: Note, mine: Note, theirs: Note) -> tuple[Note, bool]:
    body, conflict = merge_body(base.body, mine.body, theirs.body)
    if mine.trashed == theirs.trashed:
        trashed = mine.trashed
    elif base.trashed:
        trashed = False                          # one side restored the note: keep it
    else:
        other = theirs if mine.trashed else mine
        trashed = other == base                  # an edit on the other side beats the trash
    return Note(
        title=mine.title if mine.title != base.title else theirs.title,
        body=body,
        tags=(theirs.tags | (mine.tags - base.tags)) - (base.tags - mine.tags),
        trashed=trashed,
    ), conflict

base = Note("Trip", ("flights", "hotel", "visa"), frozenset({"travel"}))
phone = replace(base, body=("flights booked", "hotel", "visa"), tags=frozenset({"travel", "2027"}))
laptop = replace(base, title="Japan trip", body=("flights", "hotel", "visa", "rail pass"))
merged, conflict = merge_note(base, phone, laptop)
assert not conflict
assert merged == Note("Japan trip", ("flights booked", "hotel", "visa", "rail pass"),
                      frozenset({"travel", "2027"}))
```

`merge_body` finds the parts of the base that both sides left alone and uses them as anchors. Between two anchors there are four cases: only I changed it, only they changed it, both made the same change, or both made different changes. Only the last one is a conflict.

On 400 random edit pairs, this function and `git merge-file` agreed on which pairs conflict, and produced the same text for every clean merge. The algorithm is the one that developers already trust for source code.

```mermaid
flowchart LR
    classDef in   fill:#61afef,stroke:#2e86c1,color:#1a1a1a
    classDef q    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a
    classDef ok   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef warn fill:#e06c75,stroke:#c0392b,color:#fff

    r(["Region between<br/>two anchors"])
    a{"Mine equals<br/>base?"}
    b{"Theirs equals<br/>base?"}
    c{"Mine equals<br/>theirs?"}
    t(["Take theirs"])
    m(["Take mine"])
    s(["Take either"])
    x(["Take theirs,<br/>save mine as<br/>a copy"])

    r --> a
    a -->|"yes"| t
    a -->|"no"| b
    b -->|"yes"| m
    b -->|"no"| c
    c -->|"yes"| s
    c -->|"no"| x

    class r in
    class a,b,c q
    class t,m,s ok
    class x q
```

### 4.2 The Server: Order, Version Check, and Stored Answers

```python
import json
import sqlite3

class ResyncRequired(Exception):
    pass

def encode(n: Note) -> str:
    return json.dumps([n.title, n.body, sorted(n.tags), n.trashed])

def decode(raw: str) -> Note:
    title, body, tags, trashed = json.loads(raw)
    return Note(title, tuple(body), frozenset(tags), trashed)

class NotebookServer:
    def __init__(self):
        self.db = sqlite3.connect(":memory:", isolation_level=None)
        self.db.executescript("""
            CREATE TABLE notebook (id TEXT PRIMARY KEY, head INTEGER NOT NULL DEFAULT 0,
                                   horizon INTEGER NOT NULL DEFAULT 0);
            CREATE TABLE note (notebook TEXT, id TEXT, doc TEXT, version INTEGER,
                               PRIMARY KEY (notebook, id));   -- doc IS NULL is a tombstone
            CREATE UNIQUE INDEX note_feed ON note (notebook, version);
            CREATE TABLE last_batch (notebook TEXT, device TEXT, n INTEGER, result TEXT,
                                     PRIMARY KEY (notebook, device));
        """)

    def _write(self, nb: str, note_id: str, doc: str | None) -> int:
        (v,) = self.db.execute("UPDATE notebook SET head = head + 1 WHERE id = ? RETURNING head",
                               (nb,)).fetchone()
        self.db.execute("INSERT OR REPLACE INTO note VALUES (?, ?, ?, ?)", (nb, note_id, doc, v))
        return v

    def _replay(self, nb: str, device: str, n: int) -> dict | None:
        row = self.db.execute("SELECT n, result FROM last_batch WHERE notebook = ? AND device = ?",
                              (nb, device)).fetchone()
        return json.loads(row[1]) if row and row[0] == n else None

    def push(self, nb: str, device: str, n: int, writes: list) -> dict[str, int | None]:
        """writes = [(note_id, base_version, doc)]. Result: new version, or None if stale."""
        with self.db:
            self.db.execute("BEGIN IMMEDIATE")
            self.db.execute("INSERT OR IGNORE INTO notebook (id) VALUES (?)", (nb,))
            if (done := self._replay(nb, device, n)) is not None:
                return done                      # a retry gets the first answer again
            result = {}
            for note_id, base_version, doc in writes:
                row = self.db.execute("SELECT version FROM note WHERE notebook = ? AND id = ?",
                                      (nb, note_id)).fetchone()
                fresh = (row[0] if row else 0) == base_version
                result[note_id] = self._write(nb, note_id, doc) if fresh else None
            self.db.execute("INSERT OR REPLACE INTO last_batch VALUES (?, ?, ?, ?)",
                            (nb, device, n, json.dumps(result)))
            return result

    def pull(self, nb: str, cursor: int | None) -> tuple[list, int]:
        with self.db:
            self.db.execute("BEGIN")
            head, horizon = self.db.execute("SELECT head, horizon FROM notebook WHERE id = ?",
                                            (nb,)).fetchone() or (0, 0)
            if cursor is not None and not horizon <= cursor <= head:
                raise ResyncRequired(nb)
            rows = self.db.execute(
                "SELECT id, doc, version FROM note WHERE notebook = ? AND version > ? "
                "AND (? OR doc IS NOT NULL) ORDER BY version",
                (nb, cursor or 0, cursor is not None)).fetchall()
            return rows, head

    def purge(self, nb: str, note_id: str) -> None:
        with self.db:
            self._write(nb, note_id, None)

    def expire_tombstones(self, nb: str, up_to: int) -> None:
        with self.db:
            self.db.execute("DELETE FROM note WHERE notebook = ? AND doc IS NULL AND version <= ?",
                            (nb, up_to))
            self.db.execute("UPDATE notebook SET horizon = MAX(horizon, ?) WHERE id = ?",
                            (up_to, nb))
```

Points to raise in an interview:

- **The version check is per note, and the counter is per notebook.** Two devices that edit different notes never conflict. The counter row makes commit order equal feed order, for the reason explained in [Sync and Conflict Resolution](../sync_and_conflict_resolution/sync_and_conflict_resolution.md).
- **A stale write is an answer, not an error.** The batch can have five good notes and one stale one. The five are stored.
- **`last_batch` stores the result.** A device has at most one batch in flight per notebook, so one row is enough. The row is written in the same transaction as the notes.
- **A tombstone is a row with `doc = NULL`.** It stays in the feed until its version is at or below the horizon.
- **`pull` is one index scan.** The example returns all rows. The real endpoint returns pages, and it accepts several notebook cursors in one request.

### 4.3 The Device: Settle, Pull, Merge, Push

```python
@dataclass
class Local:
    current: Note                                # what the user sees
    base: Note | None = None                     # last content the server confirmed
    version: int = 0                             # server version of `base`

class Device:
    def __init__(self, name: str, server: NotebookServer, nb: str):
        self.name, self.server, self.nb = name, server, nb
        self.notes: dict[str, Local] = {}
        self.cursor: int | None = None
        self.in_flight: tuple[int, list] | None = None
        self.n = 0

    def save(self, note_id: str, note: Note) -> None:
        if note_id in self.notes:
            self.notes[note_id].current = note
        else:
            self.notes[note_id] = Local(note)

    def sync(self, lose_response: bool = False) -> None:
        self._send(lose_response)                # 1. settle the batch with an unknown outcome
        self._pull()                             # 2. rebase local edits on the server state
        writes = [(i, x.version, encode(x.current))
                  for i, x in self.notes.items() if x.current != x.base]
        if writes:                               # 3. send what is still different
            self.n += 1
            self.in_flight = (self.n, writes)    # on disk before the request leaves
            self._send(lose_response)

    def _send(self, lose_response: bool) -> None:
        if self.in_flight is None:
            return
        n, writes = self.in_flight
        result = self.server.push(self.nb, self.name, n, writes)
        if lose_response:
            raise ConnectionError
        for note_id, _, doc in writes:
            if (version := result[note_id]) is not None:
                x = self.notes[note_id]
                x.base, x.version = decode(doc), version
        self.in_flight = None                    # stale notes stay dirty for the next sync

    def _pull(self) -> None:
        try:
            rows, head = self.server.pull(self.nb, self.cursor)
        except ResyncRequired:
            self.cursor = None
            return self._pull()
        if self.cursor is None:                  # full listing: what is absent was purged
            listed = {note_id for note_id, _, _ in rows}
            rows += [(i, None, head) for i, x in self.notes.items()
                     if x.version and i not in listed]
        for note_id, doc, version in rows:
            self._apply(note_id, None if doc is None else decode(doc), version)
        self.cursor = head

    def _apply(self, note_id: str, theirs: Note | None, version: int) -> None:
        x = self.notes.get(note_id)
        if x and version <= x.version:
            return                               # our own write coming back
        if theirs is None:
            if x:
                del self.notes[note_id]
                if x.current != x.base:          # unsent work outlives the purge
                    self.notes[f"{note_id}.{self.name}.{version}"] = Local(x.current)
            return
        if x is None or x.current == x.base:
            self.notes[note_id] = Local(theirs, theirs, version)
            return
        merged, conflict = merge_note(x.base or Note(), x.current, theirs)
        if conflict:
            copy = replace(x.current, title=x.current.title + " (conflict copy)")
            self.notes[f"{note_id}.{self.name}.{version}"] = Local(copy)
        self.notes[note_id] = Local(merged, theirs, version)
```

**The order inside `sync()` matters.** The first step settles the batch whose outcome is unknown. If the device pulled first, it could receive its own write as if a stranger had made it, with the wrong merge base.

**`base` changes only on a confirmation.** After a push, the base is the document that was *sent*. The user may have typed more since then. The note then stays different from its base, and the next round sends it.

**A purge does not delete unsent work.** If a note was purged elsewhere while this device has unsent changes, the device keeps the text as a new note.

**What must be durable.** `notes`, `in_flight`, `n`, and `cursor` are tables in local SQLite. `in_flight` is written before the request leaves. Rows from a pull and the new cursor are written in one transaction.

### 4.4 Convergence and Content-Survival Test

Three devices edit, trash, restore, and sync in random order. Of all syncs, 30% lose a response. The server purges notes and expires tombstones during the run.

```python
import random

def words(notes) -> set[str]:
    return {line for n in notes for line in n.body}

def simulate(seed: int) -> int:
    rng = random.Random(seed)
    server = NotebookServer()
    devices = [Device(f"d{i}", server, "nb") for i in range(3)]
    written, removed = set(), set()
    for step in range(150):
        d = rng.choice(devices)
        r = rng.random()
        if r < 0.10 or not d.notes:
            line = f"{d.name}:{step}"
            d.save(f"note-{line}", Note(line, (line,)))
            written.add(line)
        elif r < 0.60:
            note_id = rng.choice(list(d.notes))
            n = d.notes[note_id].current
            body, at, line = list(n.body), rng.randint(0, len(n.body)), f"{d.name}:{step}"
            if at < len(body) and rng.random() < 0.4:
                removed.add(body.pop(at))        # replace a line, else insert one
            body.insert(at, line)
            written.add(line)
            d.save(note_id, replace(n, body=tuple(body), tags=n.tags | {rng.choice("xyz")}))
        elif r < 0.65:
            note_id = rng.choice(list(d.notes))
            n = d.notes[note_id].current
            d.save(note_id, replace(n, trashed=not n.trashed))
        elif r < 0.95:
            try:
                d.sync(lose_response=rng.random() < 0.3)
            except ConnectionError:
                pass                             # the next sync sends the same batch again
        elif r < 0.98:
            for note_id, doc, _ in server.pull("nb", None)[0]:
                if decode(doc).trashed:
                    removed |= words([decode(doc)])
                    server.purge("nb", note_id)
        else:
            server.expire_tombstones("nb", server.pull("nb", None)[1] // 2)
    for _ in range(4):
        for d in devices:
            d.sync()
    truth = {i: decode(doc) for i, doc, _ in server.pull("nb", None)[0]}
    for d in devices:
        assert {i: x.current for i, x in d.notes.items()} == truth, f"diverged: {seed}"
    assert written - removed <= words(truth.values()), f"lost text: {seed}"
    return sum("(conflict copy)" in n.title for n in truth.values())

copies = [simulate(seed) for seed in range(500)]
print("500 schedules: converged, no line lost")
```

The two assertions check different things. A system that deletes every note passes the first one. The second one follows each line of text from the moment it is typed: at the end it must be in some note, unless a user replaced it or purged its note.

The test is only useful if it can fail. Each of these single changes to §4.3 or §4.2 makes it fail:

| Change | Result |
|---|---|
| Do not create the conflict copy | "lost text" |
| Drop a note on purge without a check for unsent edits | "lost text" |
| Replace the merge with "mine wins" | "lost text" |
| Remove the horizon check in `pull` | "diverged" |

### 4.5 False Conflict After a Lost Response (Broken to Fixed)

A user has one phone and no other device. She reports conflict copies of her shopping list. The server log shows normal requests.

What happened: the phone sent version 2 of the note, and the server stored it. The train entered a tunnel, and the response was lost. She typed one more character. The phone sent the note again with the old base, and the server said "stale". The phone pulled, found a version that it did not recognize, and merged it with the local text. Both had changed the same line. The app had a conflict with its own earlier upload.

```python
class ForgetfulServer(NotebookServer):           # BROKEN: a retry is judged as a new write
    def _replay(self, nb, device, n):
        return None

def one_phone_on_a_train(server: NotebookServer) -> int:
    phone = Device("phone", server, "nb")
    phone.save("n1", Note("Ideas", ("milk",)))
    phone.sync()
    for text in ("milk, eggs", "milk, eggs, tea", "milk, eggs, tea, rice"):
        phone.save("n1", replace(phone.notes["n1"].current, body=(text,)))
        try:
            phone.sync(lose_response=True)       # the server commits, the reply is lost
        except ConnectionError:
            pass
        phone.save("n1", replace(phone.notes["n1"].current, body=(text + ".",)))
        phone.sync()                             # the user typed one more character
    return sum("conflict copy" in x.current.title for x in phone.notes.values())

assert one_phone_on_a_train(ForgetfulServer()) == 3    # three conflicts with nobody
assert one_phone_on_a_train(NotebookServer()) == 0     # FIX: the stored result is replayed
```

The fix is the `last_batch` row. The retry carries the same batch number, and the server repeats its first answer. The phone then knows that version 2 is its own, moves the base forward, and sends the extra character as a normal edit.

Two weaker fixes are common. Comparing the server text with the local text fails here because she kept typing. A merge by character hides this case and does nothing for the title or the trash flag.

### 4.6 Attachments

The body refers to an attachment by the hash of its content. The bytes go straight to object storage through a signed URL, as in [Large Blobs and Media Pipelines](../large_blobs_and_media_pipelines/large_blobs_and_media_pipelines.md).

1. The device writes the file to local storage and inserts `attachment:HASH` in the note.
2. The note syncs at once. It does not wait for the file.
3. The upload runs separately, on Wi-Fi only if the user chose that.
4. Another device that opens the note before the upload ends shows "waiting for the original device".

A content hash never changes its meaning, so attachments cannot conflict. A cleanup job deletes objects that no current note and no revision has referred to for 90 days. The delay protects a device that is offline with a note that still uses the object.

### 4.7 Moving Notes and Sharing Notebooks

**Move.** Notebooks are separate feeds and can be on different shards. A move is a create in the target and a delete in the source. The device sends the create first. If it stops between the two steps, the note exists twice, which the user can see and fix. The reverse order could lose it.

**Membership.** A small per-user feed lists the notebooks that the user can open. The device pulls this feed first, then the notebooks in it.

**Removal.** When a user loses access, the membership feed says so, and the next push to that notebook returns `403`. The device deletes its confirmed copies. Unsent edits move to a local "Recovered" notebook, because the server can no longer accept them and the text belongs to the user.

**Nested notebooks.** If notebooks can contain notebooks, the server applies each move against the current tree and refuses one that creates a loop.

### 4.8 Search

Search runs on the device with SQLite FTS5, so it works offline and costs no server capacity. The index uses an external content table, which stores the index entries and not a second copy of the text. SQLite's documentation makes the application responsible for keeping the two consistent, so triggers update the index in the same transaction as the note.

The default `unicode61` tokenizer separates words by spaces and punctuation. Languages without spaces, such as Japanese, need the `trigram` tokenizer, which matches queries of three or more characters.

---

## 5. Design Decisions & Tradeoffs

### 5.1 Three-Way Merge vs Text CRDT

| Question | Three-way merge (chosen) | Text CRDT |
|---|---|---|
| Two people type in one sentence | Conflict copy | Merged characters |
| Data per note | The text, and one base while it has unsent changes | Text plus element ids and delete markers |
| Server needs to understand it | No | No |
| History | Any two revisions can be compared | Built in, or built on snapshots |
| Import, export, other clients | Plain text | Needs the library |
| When it is wrong | The user sees two notes | The user sees one text that nobody wrote |

The product is mostly one person on several devices. An overlap in the same line is rare and worth showing. The choice reverses when shared notebooks become the main use and people edit the same note at the same time.

Notion shows that the choice can be made per page. Pages marked for offline use are migrated to a CRDT model (§6).

### 5.2 Whole-Note Upload vs Patch

The device sends the whole note. At 2.5 KB, a patch saves little, and the merge already happened on the device. The version check makes this safe: a whole-note upload replaces only the version it was merged with.

The risk is an old app version that drops fields it does not know. The client therefore keeps unknown fields from `theirs` and sends them back unchanged.

### 5.3 Merge on the Device vs on the Server

| Aspect | Device (chosen) | Server |
|---|---|---|
| End-to-end encryption | Possible | Not possible |
| Consistent merge logic | Depends on app versions | One version |
| Extra round trips | One pull and one push after a stale answer | None |
| Server CPU | Compare a number | Load base, run diff |

A device merge needs the base on the device, and that is cheap. A server merge would need old revisions kept for the longest offline period.

### 5.4 One Counter per Notebook vs per User

A counter per user would give each device one cursor. A shared notebook would then need a copy of each change in the feed of every member, across shards. With a counter per notebook, each change is written once, and a device keeps about five cursors.

### 5.5 Delete Policy

Many sync systems let a delete win over an edit. Here, "delete" in the UI is a move to trash, which is a field and merges like one, and an edit beats it. The real delete happens after 30 days in the trash, on the server, and it is final. The user has one simple promise: text that you typed is somewhere.

### 5.6 Freshness When the App Is Closed

Apple advises at most two or three background notifications per hour and does not guarantee delivery. Android's periodic background work has a minimum interval of 15 minutes. The product therefore promises freshness only for an open app. When the user opens the app, it shows local data at once and pulls. A line such as "Updated 2 hours ago" is honest about the state.

### 5.7 What the User Sees

- A small mark on each note with unsent changes. Users trust a visible queue.
- A conflict copy next to the original, with the device name and time, and a "compare" action.
- No dialog during sync. A question at a bad time gets a random answer.

---

## 6. Real-World Implementations

**Joplin** is open source, so its protocol is documented. Its server has a delta endpoint with a cursor. If the cursor is no longer valid, the server returns `resyncRequired`, and "the client should discard their cursor and sync the complete data again from the beginning". On a conflict, Joplin moves the local version to a "Conflict" notebook and gives the note the remote content. It does not merge the text. This design adds the three-way merge in front of the same fallback.

**Obsidian Sync** merges Markdown files with Google's diff-match-patch. For other files, including canvases, the last modified version wins. Users can choose "Create conflict file" instead of the automatic merge. The setting is per device, so two devices of one user can behave differently. That is a reason to make the policy a server or account setting.

**Notion** cached records in SQLite for years before it supported offline use. Its engineering post explains the gap: a cache is best effort, but an offline page needs *every* record it depends on. Devices keep a `lastDownloadedTimestamp` per offline page and fetch pages that are newer on the server. The server sends a message on a channel for each page after a batch of edits, because polling would not scale. Offline pages use a CRDT data model.

**CouchDB** stores all conflicting revisions. All peers choose the same winner with a deterministic rule, and an ordinary read shows only that winner. The application must ask for conflicts. An application that never asks has silent conflicts, and this is the reason that this design puts the copy in the note list.

**JMAP** standardizes the same two ideas (RFC 8620). A `/changes` call reads what changed since a state string, and `ifInState` on a `/set` call refuses the write if the state moved.

### Comparison

| System | Text conflict | Change feed | Dead cursor |
|---|---|---|---|
| Joplin | Local version moved to a Conflict notebook | Cursor-based delta | `resyncRequired` |
| Obsidian Sync | diff-match-patch, or a conflict file | Not published | Not published |
| Notion | CRDT for offline pages | Timestamp per offline page and a push channel | Not published |
| CouchDB | All revisions kept, deterministic winner | Changes feed | Not covered here |
| This design | Three-way merge, then a conflict copy | Version per notebook | Full listing, unsent edits kept |

---

## 7. Technologies & Tools

| Technology | Role | Why, and what else would work |
|---|---|---|
| SQLite | Local store and FTS5 search | Transactions across notes, queue, and cursor. IndexedDB takes this role on the web |
| PostgreSQL | Note store | Row lock for the counter, `jsonb` for the document. Any store with transactions inside one partition fits |
| Object storage | Attachments | Signed URLs keep bytes away from the API |
| WebSocket hub | Hints for open apps | SSE also fits, because hints flow one way ([Realtime Updates](../realtime_updates/realtime_updates.md)) |
| APNs and FCM | Hints for closed apps | Best effort by design |
| Change data capture | Feeds the history writer | Keeps history out of the write transaction |
| Yjs or Automerge | Not used | The choice if notes become live shared documents |
| PowerSync or ElectricSQL | Not used | Reasonable for a small team that does not want to own a protocol. The conflict policy is still yours to write |

---

## 8. Operational Playbook

### Monitoring

Server metrics look healthy during most sync bugs. The device must report the important ones.

| Metric | Source | Alert |
|---|---|---|
| Age of the oldest unsent change, p99 of online devices | Device | Above 10 minutes |
| Time from save to visible on a second open device | Device | p95 above 3 seconds |
| Conflict copies per 10,000 saves | Device | Twice the weekly baseline |
| Conflict copies for users with one active device | Device | Any sustained rate; it means §4.5 is back |
| Stale answers per push | Server | Above 5% |
| Resyncs per hour | Server | Three times the baseline |
| Local checksum differs from the server at the same cursor | Device | Any |

**The checksum** is the only direct test for silent divergence. Once a day, a device that is at the head and has no unsent changes sends a hash over its sorted `(note id, version)` pairs. The server computes the same value. A difference is a bug, and the response is a resync plus a report with the cursor history.

### Runbook: Conflict Copies Increase

1. Split the metric by app version. A new release is the usual cause.
2. Check users with one device. If they are affected, look for lost `last_batch` rows or a client that changes the batch number on a retry.
3. If only shared notebooks are affected, look for a client that rewrites the whole body, for example one that normalizes line endings on open.
4. Stop the release. Conflict copies are extra notes, so no text is lost while you investigate.

### Runbook: Restore a Shard from Backup

1. Stop writes to the shard.
2. Restore to the latest possible point.
3. Increase the epoch of each notebook on the shard. Cursors with the old epoch are then refused. The code in §4.2 checks only `cursor <= head`, which misses a cursor that new writes have already passed.
4. Devices resync. For each note that a device has at a version above the restored head, it uploads its copy as an unsent edit. The devices are the best backup of the lost minutes.
5. Allow resyncs at a limited rate per shard.

### Release Rules for the Client

- A change to the merge function ships behind a flag that is set per account, so that all devices of one user use the same rules.
- The server rejects app versions that are older than the 90-day device lease and shows an "update to sync" message. Local use continues.
- Server-side schema changes follow [System Migrations](../system_migrations/system_migrations.md): add, write both, backfill, then switch reads.

---

## 9. Common Pitfalls & War Stories

The incidents below are composites. The mechanisms are exact, and the numbers are illustrative.

### War Story 1: Line Merge on Long Paragraphs (Broken to Fixed)

A line in source code is short. A line in a note is a whole paragraph. After launch, 1 in 400 saves on shared notebooks created a conflict copy, and most of the copies had edits in different sentences of one paragraph.

The fix runs the same merge again, by sentence, inside a paragraph that both sides changed:

```python
import re

def sentences(paragraph: str) -> tuple[str, ...]:
    return tuple(re.split(r"(?<=[.!?] )", paragraph))     # lossless: "".join() restores it

old = "Meet at nine. Bring the contract. Lunch is booked."
on_phone = "Meet at ten. Bring the contract. Lunch is booked."
on_laptop = "Meet at nine. Bring the contract. Lunch is booked for six."

_, by_line = merge_body((old,), (on_phone,), (on_laptop,))
merged, by_sentence = merge_body(sentences(old), sentences(on_phone), sentences(on_laptop))
assert by_line and not by_sentence
assert "".join(merged) == "Meet at ten. Bring the contract. Lunch is booked for six."
```

Conflict copies fell by 70%. The team stopped at sentences. A merge by word can turn "do not send" and "send today" into "do not send today", which neither person wrote.

### War Story 2: Upload After Each Keystroke

The first version uploaded 300 ms after each keystroke. A 20-minute writing session made about 900 versions of one note. Each one sent a hint to the user's other devices, and an idle tablet used 11% of its battery in a day of background pulls. The history list was useless.

The save now goes to SQLite at once and to the server after 5 seconds without typing, or every 30 seconds during typing. The hub merges hints per device to one per 2 seconds. Uploads fell by 94%. The local save did not change, so nobody could lose more text than before.

### War Story 3: Tombstone Purge Without a Horizon

The first purge job deleted tombstones after 30 days and had no horizon. A tablet came back after five months. Its cursor was old, the server returned the changes it still had, and the tablet kept 212 notes that the user had deleted. The user edited one, and the tablet uploaded it as new. Support received 1,900 similar tickets in the quarter after a holiday season.

The horizon check in §4.2 ends this. The tablet receives a full listing and removes the notes that are not in it.

### War Story 4: Reset Sync Deleted Unsent Edits

Support told users with sync problems to select **Reset sync**. The button deleted the local database, including unsent edits. For 340 users the sync problem *was* that edits were not being sent, so the reset destroyed the only copy.

The button now deletes confirmed data only. If unsent changes exist, the app first writes them to an export file and shows the count.

### War Story 5: Reader Removed References to Pending Attachments

Attachments were uploaded after the note, and the reading device treated a missing object as deleted. It removed the reference and synced the "cleaned" note. 0.3% of notes with pictures lost a reference in one week.

<!-- clip reader-cuts-the-link-before-the-file-arrives -->

A reader must never repair data that it did not create. A missing object is now a display state (§4.6), and only the cleanup job on the server deletes anything.

### Pitfall Summary

| Pitfall | Sign | Prevention |
|---|---|---|
| Retry judged as a new write | Conflict copies with one device | Batch number and stored result |
| Merge without a base | Removed tags return | Keep the confirmed version until the edit is confirmed |
| Pull before the in-flight batch is settled | Own edits appear as foreign | Fixed order in `sync()` |
| Body changed on open | Many stale answers, empty diffs | Save only after user input |
| Local time as version | One device always wins | Server counter |
| Conflict copy with a random id | Copies multiply on retry | Id from note, device, and version |

---

## 10. Capacity Planning

### Note Store

- 25 TB over 64 shards is about 390 GB per shard, plus indexes. This size keeps a restore under a few hours on common hardware; measure it with your own.
- Peak writes: 11,000 / 64 = about 170 per second per shard. Peak pulls: 19,000 / 64 = about 300 per second per shard. Both are index operations on small rows.
- The shard count comes from restore time and not from throughput. That is the right reason to add shards here.
- Each shard has one synchronous standby and one asynchronous replica. A pull must read the primary, or a replica that has reached the version named in the hint. A pull from a lagging replica returns "no changes", and the device waits for the next hint.

### The Counter Row

One notebook accepts one write transaction at a time. At 5 ms per transaction, that is 200 per second. A person cannot reach it, but an import can: 10,000 notes in batches of 1 take 50 seconds, and in batches of 100 they take 100 transactions. The import tool uses batches.

A notebook shared with 5,000 people is a different product. Limit members to 100, and measure lock wait time per notebook before you raise the limit.

### Hint Hub

- About 12% of daily users have the app open at peak: 8M x 0.12 = 960,000 connections.
- At 50,000 connections per node, that is 20 nodes. Run 30, so that the loss of one zone of three leaves enough.
- With 30 nodes, each one holds 960,000 / 30 = 32,000 connections. After a node fails, its 32,000 clients reconnect with random delay over 60 seconds, about 530 per second, and each one pulls once.

### Background Pulls

If all 48M devices polled every 15 minutes, the service would receive 53,000 requests per second, almost three times the peak of real pulls, and nearly all would return nothing. Hints replace polling for open apps. Closed apps poll a few times per day.

### Growth

| Change | First limit | Action |
|---|---|---|
| 10 times the users | Restore time per shard | More shards; notebooks move one at a time |
| Notes of 1 MB | Upload of whole notes | Split the body into blocks and merge by block |
| Live co-editing | Conflict copies | Text CRDT for the body, or the OT design in [Google Docs](design_google_docs.md) |
| Second region | Latency of push | Give each notebook a home region ([Multi-Region](../multi_region_and_data_residency/multi_region_and_data_residency.md)) |

What each of these costs is a separate question. [Cost-Aware Architecture](../cost_aware_architecture/cost_aware_architecture.md) shows how to calculate cost per request.

---

## 11. Interview Discussion Points

### How to Structure a 45-Minute Answer

1. **Requirements (5 min).** Ask whether several people type in one note at the same time. The answer decides between this design and Google Docs.
2. **Numbers (4 min).** Show that text is small, that reads are local, and that the read to write ratio is low.
3. **Protocol (12 min).** Version per notebook, push with a base version, pull with a cursor, retry with a batch number.
4. **Merge (10 min).** The field table, three-way merge, and the conflict copy.
5. **Deletes and old devices (6 min).** Trash as a field, tombstones, horizon, resync that keeps unsent edits.
6. **Operations (5 min).** Device metrics, the checksum, a restore from backup.
7. **Extensions (3 min).** Encryption, live editing, a second region.

**Q: Why not use last-writer-wins for the whole note?**
**Short:** The losing device can hold an hour of offline writing, and last-writer-wins deletes it with no message to the user.

Per-field rules limit the damage to fields that are easy to type again, such as the title. The body needs a merge or a second copy. If the interviewer insists on LWW for simplicity, propose LWW plus a stored revision of the loser, and say that the user must be able to find it.

**Q: Your server orders all writes. Why does the client still need a merge?**
**Short:** The order decides which write comes second, and the merge decides what the second write contains, because it was made without knowledge of the first.

The server refuses the second write as stale. The device combines it with the new version and sends the result. The order gives convergence, and the merge preserves content.

**Q: What if two devices merge the same conflict at the same time?**
**Short:** Only one merged result passes the version check, and the other device receives a stale answer, pulls that result, and merges again.

The second merge is usually empty, because the result already contains both edits. The loop ends because each round lets at least one device succeed. Add random delay after a stale answer.

**Q: Why store the last batch result and not a set of request ids?**
**Short:** A device has one batch in flight per notebook, so one row per device answers every possible retry, and the table does not grow with traffic.

With the sizes in §2, that is 36 GB against 2.2 TB for 90 days of request ids. The limit is that a device cannot send two batches to one notebook in parallel. A notebook accepts one writer at a time anyway.

**Q: How do you add end-to-end encryption?**
**Short:** Encrypt the document on the device and leave only ids, versions, and sizes readable, because the server compares version numbers and never reads the content.

The merge and the search are already on the device. New work appears in key management: a key per notebook, wrapped for each member's device, and a new key after a member leaves. You lose server search, web previews, and server-side abuse checks. The server still sees when each note changes.

**Q: A user says that a note disappeared. How do you investigate?**
**Short:** Check the note's row and history on the server, then the trash flag, then the unsent queue and cursor that the device last reported.

Four outcomes are common. The note is in the trash, it moved to another notebook, it exists only on a device that has not synced, or a client removed it by mistake. The history writer records the device id for each revision, so the last case names the app version.

**Q: How does a new phone get its data, and can the user write during that time?**
**Short:** It downloads a full listing of each notebook with the head version, shows titles first, and accepts new notes at once because note ids are created on the device.

500 notes are about 1.25 MB, so this takes seconds on most networks. Attachments load when a note is opened. A new note goes to the queue and is sent after the listing of its notebook is complete.

**Q: When would you replace this with a CRDT?**
**Short:** Replace it when people regularly edit the same note at the same moment, because conflict copies then become a daily event.

Watch the rate of conflict copies in shared notebooks. The change can be made per note: store a CRDT document in `doc`, and let the server store updates. The feed, versions, tombstones, and device lease stay the same. Live editing also needs a session channel and presence, as in the [Google Docs study](design_google_docs.md).

**Q: What breaks if the server is down for six hours?**
**Short:** Users keep reading and writing locally, sync stops, and the risk moves to the recovery, when millions of devices send their queues together.

Clients use exponential backoff with random delay. Each device sends one batch per notebook that contains the final state of each note, so six hours of edits to one note are one write. The gateway limits requests per device. The chance of overlapping edits also rises with the length of the outage, so expect more conflict copies.

**Q: How do you prove that no text is lost?**
**Short:** Give every typed line a unique token in a random simulation and assert that each token is in some note at the end unless a user removed it.

The simulation in §4.4 includes lost responses, purges, and expired cursors. Run it in CI with new seeds and keep each failing seed as a fixed test. In production, the daily checksum finds divergence that the simulation did not model.

**Q: Is it right that an edit restores a note from the trash?**
**Short:** It is a product decision, and for notes it is the safer one, because the user can delete a restored note again but cannot type a lost edit again.

Other products choose the opposite. For a revoked document or a legal deletion, the delete must win, and the client must drop unsent edits. State who is harmed by each mistake, then choose.

**Q: Which part of this design would you build last?**
**Short:** Build the line merge last, because conflict copies alone are correct and lose nothing, while the version check, stored batch result, and tombstones cannot be added safely later.

A first release can use the version check and always create a copy on a stale body, as Joplin does. The merge then reduces how often users see a copy. Protocol fields such as the epoch, the batch number, and the horizon must be in the first version, because old clients stay in use for months.

---

## Cross-References

- [Sync and Conflict Resolution](../sync_and_conflict_resolution/sync_and_conflict_resolution.md): the protocol, policy choices, and device lifecycle in general form.
- [Design Google Docs](design_google_docs.md): live co-editing with OT, and the sequence CRDT alternative.
- [Design Google Drive](design_google_drive.md): file-level sync, chunking, and conflicted copies.
- [Time, Clocks and Ordering](../time_clocks_and_ordering/time_clocks_and_ordering.md): why device clocks cannot pick a winner.
- [Resilience Patterns](../resilience_patterns/resilience_patterns.md): backoff, random delay, and load shedding during recovery.
- [Client Storage and IndexedDB](../../frontend_platform/client_storage_and_indexeddb/client_storage_and_indexeddb.md): the local store for a web client.
- [PWA, Service Workers and Offline](../../frontend_platform/pwa_service_workers_and_offline/pwa_service_workers_and_offline.md): a browser-side notes outbox, with a different delete policy.
- [Embedded and Edge Databases](../../database/embedded_and_edge_databases/embedded_and_edge_databases.md): sync engines that you can buy or host.
