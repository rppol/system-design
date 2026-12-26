# Client Storage and IndexedDB

---

## 1. Concept Overview

A web origin can keep data on the user's device in five places: `localStorage`,
`sessionStorage`, IndexedDB, the Cache API and the Origin Private File System (OPFS). Cookies
are a sixth, but they travel with requests and belong to the cookie module. All of the others
share one quota per origin, and the browser may delete all of it at once with no event.

This module owns the store itself: which one to pick, how IndexedDB transactions, indexes and
version upgrades behave, how much space you get and when you lose it, how to ask to keep it,
how to change the schema across releases while old tabs are still open, and what the
structured clone algorithm does to the values you write.

| Topic | Owner |
|-------|-------|
| Service worker lifecycle, caching strategies, the outbox and replay | [PWA, Service Workers and Offline](../pwa_service_workers_and_offline/pwa_service_workers_and_offline.md) |
| One writer per origin, SQLite in OPFS behind a leader tab, `SharedWorker` | [Web Workers and Client Threading](../web_workers_and_client_threading/web_workers_and_client_threading.md) |
| Where to keep an access token, and why | [Auth in the Browser](../auth_in_the_browser/auth_in_the_browser.md) |
| Cookies, `SameSite`, partitioned cookies, the Storage Access API | [CORS, Cookies and the Same-Origin Model](../cors_cookies_and_the_same_origin_model/cors_cookies_and_the_same_origin_model.md) |
| XSS, which can read every store in this module | [Browser Security and the Client Threat Model](../browser_security_and_the_client_threat_model/browser_security_and_the_client_threat_model.md) |
| The HTTP cache, which the browser manages and you do not | [HTTP in the Browser and Fetch](../http_in_the_browser_and_fetch/http_in_the_browser_and_fetch.md) |

The PWA module gives the one-paragraph choice of store and the quota summary. This module
starts where that paragraph stops.

---

## 2. Intuition

> Client storage is a **hotel room, not a house**. You get a lot of space, you can arrange it
> as you like, and the hotel can still clear the room while you are out unless you have asked
> for it to be kept, and sometimes even then.

**Mental model.** IndexedDB is a small transactional database with no query language: object
stores are tables, indexes are sorted lookup structures you declare in advance, and a version
number is the only way to change the schema. Every write is a structured clone of your value,
taken at the moment you call `put()`.

**Why it matters.** Offline apps, local-first editors, large client caches and anything that
must survive a reload depend on it. The failures are quiet: a query that returns nothing
because a field was a boolean, a tab that hangs because another tab holds the old schema, a
week of drafts gone because the user did not visit the site in Safari.

**Key insight.** Treat every client store as a cache with a good hit rate, not as the system
of record. Design for the day it is empty, and make the server the place where data that
matters ends up.

---

## 3. Core Principles

1. **Web Storage uses synchronous calls on the main thread.** IndexedDB, Cache API, and OPFS have asynchronous APIs. OPFS also offers synchronous file handles in dedicated workers.
2. **One quota, one eviction unit.** IndexedDB, the Cache API and OPFS share an origin's
   quota, and eviction deletes the whole origin's data together.
3. **IndexedDB transactions commit themselves.** A transaction commits once it has no pending
   requests and control has returned to the event loop. You cannot hold one open across a
   network call.
4. **The schema changes only in `upgradeneeded`.** Stores and indexes are created in a
   `versionchange` transaction that needs every other connection closed.
5. **Indexes see only valid keys.** Numbers, dates, strings, binary and arrays are keys.
   Booleans, `null` and objects are not, and records holding them are left out of the index
   with no error.
6. **A write is a clone, taken synchronously.** `put()` serializes the value before it
   returns, on the calling thread, with the structured clone rules.
7. **Best-effort is the default.** Data stays until disk pressure, the user, or Safari's
   7-day rule removes it. `navigator.storage.persist()` asks for more and may be refused.

---

## 4. Types / Architectures / Strategies

### 4.1 Choosing a store on criteria

| Criterion | `localStorage` | `sessionStorage` | IndexedDB | Cache API | OPFS |
|-----------|----------------|------------------|-----------|-----------|------|
| API | sync | sync | async, events (or `idb` promises) | async, promises | async, plus sync handles in a worker |
| In workers and service workers | **no** | **no** | yes | yes | yes, sync handle in dedicated workers only |
| Value types | strings | strings | structured clone | `Request`/`Response` | bytes in files |
| Query | by key | by key | key, index, key range, cursor | by URL | by path, byte offset |
| Transactions | none | none | yes, multi-store | none | none, exclusive sync handle |
| Size | 5 MiB per origin | 5 MiB per origin | origin quota | origin quota | origin quota |
| Cross-tab signal | `storage` event | none, per tab | none built in | none | none |

`localStorage` fits a few small flags read once at boot. IndexedDB is the general store.
The Cache API holds HTTP responses for a service worker. OPFS holds files and is the backing
store that SQLite compiled to WebAssembly needs.

### 4.2 The IndexedDB object model

| Concept | What it is | Declared |
|---------|------------|----------|
| Database | named, versioned container per origin | `indexedDB.open(name, version)` |
| Object store | a table of records sorted by primary key | in `upgradeneeded` only |
| Key path | where the primary key lives in the record, e.g. `"id"` | at store creation |
| Out-of-line key | key passed to `put(value, key)` instead | at store creation |
| `autoIncrement` | the store generates integer keys | at store creation |
| Index | a second sorted tree from an index key to the primary key | in `upgradeneeded` only |
| `unique` | index rejects a second record with the same index key | at index creation |
| `multiEntry` | an array value adds one index entry per element | at index creation |
| Transaction | a scope of stores plus a mode: `readonly`, `readwrite` | per operation |

Keys of different types sort in a fixed order across types:

```
number  <  Date  <  string  <  binary (ArrayBuffer, typed array)  <  array
  -5      2026-01-01   "a"         Uint8Array [0x01]                 [1, "x"]

not keys: true, false, null, undefined, NaN, plain objects
```

A key range over numbers never returns a string key, and an array key sorts after every
string. Booleans have no place on this line, which is the root of pitfall 1 in section 10.

### 4.3 Storage modes and buckets

| Mode | Evicted by | How you get it |
|------|-----------|----------------|
| Best-effort | disk pressure (LRU by origin), Safari's 7-day rule, the user | the default |
| Persistent | user clearing or separate browser policies | `navigator.storage.persist()` returns `true` |
| A named bucket (Chromium) | its own policy, separately from other buckets | `navigator.storageBuckets.open(name, { persisted, durability })`, Chrome 122 |

A bucket has its own IndexedDB, Cache API and OPFS. Chrome can evict a cache bucket and keep the
bucket that holds unsynced drafts, which a single origin-wide bucket cannot do. Firefox and
Safari do not ship the Storage Buckets API.

---

## 5. Architecture Diagrams

### 5.1 A schema upgrade with another tab open

```mermaid
sequenceDiagram
    participant A as Tab A (app v1, DB v1)
    participant IDB as IndexedDB
    participant B as Tab B (app v2)
    B->>IDB: open("app", 2)
    IDB->>A: versionchange event
    alt Tab A has an onversionchange handler
        A->>IDB: db.close()
        IDB->>B: upgradeneeded (oldVersion 1)
        B->>IDB: create stores, indexes, migrate
        IDB->>B: success, DB is v2
        A->>A: show reload prompt
    else Tab A ignores it
        IDB->>B: blocked event
        Note over B: open waits. No success, no error, until A closes.
    end
```

The upgrade cannot start while any other connection to the database is open. A tab running old
code with no `onversionchange` handler blocks every newer tab for as long as it stays open.

### 5.2 Transaction lifecycle

```mermaid
stateDiagram-v2
    classDef ok fill:#2c313a,stroke:#98c379,color:#abb2bf
    classDef mid fill:#2c313a,stroke:#e5c07b,color:#abb2bf
    classDef bad fill:#2c313a,stroke:#e06c75,color:#abb2bf
    [*] --> Active: db.transaction()
    Active --> Inactive: task returns to event loop
    Inactive --> Active: a request on it fires success or error
    Inactive --> Committing: no pending requests, or commit()
    Committing --> Finished: complete event
    Active --> Aborted: abort() or uncaught request error
    Inactive --> Aborted: quota exceeded at commit
    Finished --> [*]
    Aborted --> [*]
    class Active ok
    class Inactive,Committing mid
    class Finished ok
    class Aborted bad
```

A request can be placed only while the transaction is `Active`. An `await fetch()` lets the
task end, the transaction goes `Inactive`, nothing is pending, and it commits. The next `put()`
throws `TransactionInactiveError`. Do the `fetch()` first, then open the transaction and write.

<!-- clip the-network-reply-misses-the-transaction -->

### 5.3 Deciding what happens when space runs out

```mermaid
flowchart LR
    classDef q fill:#2c313a,stroke:#61afef,color:#abb2bf
    classDef ok fill:#2c313a,stroke:#98c379,color:#abb2bf
    classDef bad fill:#2c313a,stroke:#e06c75,color:#abb2bf
    classDef mid fill:#2c313a,stroke:#e5c07b,color:#abb2bf
    W(["write"]) --> Q{"over origin<br/>quota?"}
    Q -->|"no"| D{"disk<br/>pressure?"}
    Q -->|"yes"| E(["transaction aborts<br/>QuotaExceededError"])
    D -->|"no"| S(["stored"])
    D -->|"yes"| P{"origin<br/>persisted?"}
    P -->|"yes"| S
    P -->|"no"| L(["LRU origins<br/>deleted whole"])
    class W,Q,D,P q
    class S ok
    class E bad
    class L mid
```

The write that triggers eviction may succeed. The origin that loses its data is the least
recently used best-effort origin, which may be yours, on a later visit, with no event fired.

---

## 6. How It Works - Detailed Mechanics

### 6.1 Opening a database and upgrading it

```js
const req = indexedDB.open("app", 3);           // version is a positive integer

req.onupgradeneeded = (e) => {
  const db = req.result;
  const tx = req.transaction;                   // the versionchange transaction
  // Cumulative: a user on v1 runs case 1, then 2. A new install runs all three.
  switch (e.oldVersion) {
    case 0:
      db.createObjectStore("notes", { keyPath: "id" });
    // falls through
    case 1:
      tx.objectStore("notes").createIndex("byUpdated", "updatedAt");
    // falls through
    case 2:
      tx.objectStore("notes").createIndex("byTag", "tags", { multiEntry: true });
  }
};
req.onsuccess = () => start(req.result);
req.onerror = () => report(req.error);          // VersionError if the DB is already newer
req.onblocked = () => showBanner("Close other tabs of this app to finish updating");
```

Creating or deleting an object store or index is legal only inside `upgradeneeded`. Opening
with a lower version than the stored one fails with `VersionError`, so a rollback to older code
cannot open the newer database: ship rollbacks as a new, higher version.

With the `idb` library (8.0.4, about 1.2 KB gzipped) the same code is
`openDB("app", 3, { upgrade(db, oldVersion, newVersion, tx) { ... }, blocked() {...}, blocking() {...} })`.

### 6.2 Upgrades across open tabs

```js
function start(db) {
  // Another tab wants a newer version. Get out of its way.
  db.onversionchange = () => {
    db.close();
    showBanner("A new version is ready", { action: "Reload", onClick: () => location.reload() });
  };
  db.onclose = () => report("db closed by the browser");   // e.g. the user cleared site data
  render(db);
}
```

Every connection needs this handler. The `blocked` event on the new tab fires only after every
old connection has received `versionchange` and at least one has not closed. Closing does not
reload the old tab, so its code must stop using the database and ask the user to reload.

### 6.3 Transactions: scope, mode, commit and durability

```js
const tx = db.transaction(["notes", "outbox"], "readwrite", { durability: "relaxed" });
tx.objectStore("notes").put(note);
tx.objectStore("outbox").add({ op: "put", id: note.id });
tx.commit();                                  // optional: commit now, do not wait for idle
tx.oncomplete = () => markSaved(note.id);
tx.onerror = (e) => report(e.target.error);   // one failed request aborts the whole tx
```

**Concurrency.** `readonly` transactions run in parallel. A `readwrite` transaction waits for
any earlier transaction whose scope overlaps its own, so a long `readwrite` on `notes` stalls
every later read of `notes` that started after it. Keep `readwrite` scopes narrow and short.

**Commit.** A transaction commits when it is inactive and has no pending requests. Promises
are fine inside one, because microtasks run before the task ends. A `fetch`, a `setTimeout`, or
any await on non-IndexedDB work ends the task. The PWA module's §10 shows the resulting
`TransactionInactiveError` in an outbox. `tx.commit()` (Chrome 76, Firefox 74, Safari 15)
skips the wait for the last request callbacks.

**Errors.** A failed request fires `error` on the request, then bubbles to the transaction and
aborts it. Call `event.preventDefault()` in the request's `onerror` to keep the transaction
going, for example after an expected `ConstraintError` from `add()` on a duplicate key.

**Durability.** `"relaxed"` reports success once the data is handed to the operating system.
`"strict"` waits for it to reach disk. Chrome changed its default to relaxed in Chrome 121, to
match Firefox and Safari. Pass `{ durability: "strict" }` for the rare write that must survive
a power cut, such as an encryption key you cannot regenerate, and accept the slower commit.

### 6.4 Indexes, key ranges and cursors

```js
// Compound index: the index key is an array, sorted element by element.
store.createIndex("byFolderUpdated", ["folderId", "updatedAt"]);

// All notes in folder 7, newest first, 50 at a time.
const range = IDBKeyRange.bound([7, 0], [7, Infinity]);
const idx = db.transaction("notes").objectStore("notes").index("byFolderUpdated");
const req = idx.openCursor(range, "prev");
const page = [];
req.onsuccess = () => {
  const c = req.result;
  if (!c || page.length === 50) return render(page);
  page.push(c.value);
  c.continue();
};
```

| Read | Cost | Use it for |
|------|------|-----------|
| `get(key)` | one lookup | one record by primary key |
| `getAll(range, count)` | one request, one clone of every result | bounded lists, under a few thousand records |
| cursor | one request and one callback per record | early exit, large scans, updating in place |
| `getAllRecords({ query, count, direction })` | one request, keys plus values, reverse order allowed | Chrome 141, Firefox 153; feature-detect |

A `multiEntry` index on a `tags` array adds one entry per tag, so `index("byTag").getAll("urgent")`
finds every note tagged `urgent`. A compound key path and `multiEntry` cannot be combined on
the same index.

**What an index silently skips.** A record whose index key path is missing, `null`, a boolean
or an object has no valid key, so the record is stored but left out of that index. Store a flag
as `0`/`1`, or as a string, if you need to query by it.

### 6.5 The structured clone boundary

`put()` and `add()` serialize the value with the structured clone algorithm during the call,
before they return. Reads deserialize a new copy every time.

| You store | You get back |
|-----------|-------------|
| plain object, array, `Date`, `RegExp`, `Map`, `Set` | an equal deep copy |
| `Blob`, `File`, `ArrayBuffer`, typed array | the same bytes |
| a class instance | a plain object, prototype and methods gone |
| an object with a function property | nothing, `DataCloneError` thrown by `put()` |
| a DOM node, a `WeakMap`, a `Promise` | `DataCloneError` |
| a property keyed by a `Symbol` | dropped |

Because the clone runs synchronously, a large write costs main-thread time even though the API
is asynchronous. Cloning 100,000 small objects took 50-82 ms in the measurement in
[Web Workers and Client Threading](../web_workers_and_client_threading/web_workers_and_client_threading.md)
§5.3, so a single `put()` of that array is a long task. Write in batches of a few hundred
records per transaction, store bulk data as a `Blob` or `ArrayBuffer`, or do the writing from a
worker, where IndexedDB is fully available.

Rehydrate classes at the read boundary, in one place:

```js
const toNote = (r) => Object.assign(new Note(), r);     // methods come back
const notes = (await store.getAll()).map(toNote);
```

### 6.6 Quota, usage and eviction

```js
const { usage, quota } = await navigator.storage.estimate();
console.log(`${(usage / 2 ** 20).toFixed(1)} MiB of ${(quota / 2 ** 30).toFixed(1)} GiB`);
```

| Browser | Best-effort quota per origin | Persistent | Notes |
|---------|------------------------------|-----------|-------|
| Chromium | up to 60% of total disk | same 60% | the browser uses at most 80% of disk overall |
| Firefox | smaller of 10% of disk or 10 GiB per site group (eTLD+1) | up to 50% of disk, capped at 8 TiB | group limit does not apply to persistent |
| Safari, macOS 14 and iOS 17 on | about 60% of disk in the browser app, about 15% in an embedded WebView | n/a | cross-origin frames get about 1/10 of the parent; all origins together max 80% (browser) or 20% (other apps) |

Quotas are computed from total disk size, not free space, to resist fingerprinting, so an
origin may hit a full disk long before its nominal quota. `estimate()` is an estimate:
browsers pad the size of cross-origin data, and Chromium counts each opaque (no-cors) response
in the Cache API as roughly **7 MB** regardless of its real size. A service worker that caches
300 third-party images without CORS reports about 2 GB of usage.

**Eviction.** Under storage pressure the browser deletes best-effort origins in
least-recently-used order, **whole**, IndexedDB and Cache API together so the two cannot
disagree. Chrome's own research found that browser-initiated deletion is rare for sites a user
visits regularly. Safari adds a proactive rule: with cross-site tracking prevention on, if an
origin has had **no user interaction for seven days of Safari use**, all of its script-writable
storage is deleted. The WebKit post of March 24, 2020 lists IndexedDB, `localStorage`, media
keys, `sessionStorage`, and service worker registrations and caches. Cookies set by the server
are exempt, and a web app added to the Home Screen keeps its own day counter, so its first-party
data is not expected to be deleted.

**Private browsing.** Quotas may differ and the data is usually deleted when the private
session ends. Do not treat a successful write in a private window as proof the user will see it
again.

**`QuotaExceededError`.** Any write that pushes the origin over quota fails with it, and in
IndexedDB the error aborts the whole transaction at commit. Catch it, delete something (oldest
cache entries first, never unsynced user data), and retry once.

```js
async function put(store, value) {
  try {
    await db.put(store, value);
  } catch (e) {
    if (e.name !== "QuotaExceededError") throw e;
    await evictCacheEntries({ olderThanDays: 7 });   // derived data only
    await db.put(store, value);                      // second failure surfaces to the user
  }
}
```

### 6.7 `navigator.storage.persist()`

```js
const persisted = (await navigator.storage.persisted()) || (await navigator.storage.persist());
```

Firefox shows a permission prompt. Chromium and Safari decide silently from the user's
engagement with the site, and return `false` for a site the user has barely used. Persistence protects against automatic eviction due to storage pressure. The user can still clear the data. Ask after a signal of real use, such as the
first saved document or an install, not on first load. A `false` answer is an input to the
design: sync sooner, show unsynced state, and keep server copies.

Do not count on `persist()` to stop Safari's 7-day rule. MDN documents that rule as a separate,
proactive eviction, and the Home Screen install is the documented exemption.

### 6.8 OPFS

```js
// Any context: async file API.
const root = await navigator.storage.getDirectory();
const fh = await root.getFileHandle("app.sqlite3", { create: true });

// Dedicated worker only: synchronous, byte-addressed, exclusive.
const h = await fh.createSyncAccessHandle();
h.write(new Uint8Array([1, 2, 3]), { at: 0 });
h.flush();
h.close();
```

The origin private file system is a sandboxed directory per origin. The user cannot see it in
the OS file manager, and it counts against the origin quota. `getDirectory()` is in Chrome 86,
Firefox 111 and Safari 15.2. The synchronous `FileSystemSyncAccessHandle` exists only in
dedicated workers, because synchronous I/O on the main thread would block rendering. Only one
sync handle per file can be open at a time, and a second `createSyncAccessHandle()` throws
`NoModificationAllowedError`, which is why a multi-tab app needs one owning tab or worker for
the file.

SQLite's WebAssembly build (`@sqlite.org/sqlite-wasm`, 3.54.1) runs on OPFS from a worker.
Its SyncAccessHandle Pool VFS works without cross-origin isolation. Pick SQLite over IndexedDB
when you need joins, aggregates or full-text search on the client, and accept the few hundred
kilobytes of WASM.

### 6.9 `localStorage` and `sessionStorage`

Both are synchronous, store only strings (as UTF-16), and allow 5 MiB each per origin. A write
past the limit throws `QuotaExceededError`. Neither exists in workers or service workers, so a
value a service worker needs must live in IndexedDB.

A `localStorage` write fires a `storage` event in every **other** same-origin document, not in
the one that wrote it. That makes it a cheap cross-tab signal for a logout flag or a theme
change. `sessionStorage` is per tab and per origin, and a tab opened with "duplicate tab" gets a
copy of it.

The cost is main-thread blocking: the first access may load the whole origin's data from disk,
and every `JSON.parse` of a large value runs on the main thread. Keep it to a few small values.

### 6.10 Migrating a client schema across releases

A client database outlives the code that created it. A user can skip five releases, keep an old
tab open for a week, or roll back. Six rules cover it:

1. **The DB version is part of the release.** Bump it only when stores or indexes change.
2. **Upgrades are cumulative.** `switch (oldVersion)` with fall-through, so any old version
   reaches the newest by running every step in order.
3. **Never edit a shipped step.** Fix forward with a new version.
4. **Keep the upgrade short.** It blocks every tab until done. Schema changes go in
   `upgradeneeded`, and data rewrites of more than a few thousand records go lazy.
5. **Lazy data migration.** Stamp each record with `v`. On read, upgrade old records and
   write them back. A background task finishes the rest in small transactions.
6. **Test every path.** Keep a fixture database per shipped version, and test open-and-upgrade
   from each one in CI with `fake-indexeddb` or a real browser.

```js
const CURRENT = 3;
function upgradeRecord(r) {
  if (r.v < 2) { r.tags = r.tag ? [r.tag] : []; delete r.tag; }
  if (r.v < 3) { r.updatedAt = Date.parse(r.updated); delete r.updated; }
  r.v = CURRENT;
  return r;
}
async function getNote(id) {
  const r = await db.get("notes", id);
  if (r && r.v < CURRENT) await db.put("notes", upgradeRecord(r));   // write back once
  return r;
}
```

---

## 7. Real-World Examples

**Notion moved its web cache to SQLite in OPFS (July 2024).** Notion ran SQLite's WebAssembly
build on OPFS in workers. Several tabs writing one OPFS file corrupted data, so one active tab
now owns SQLite and the others route queries to it through a `SharedWorker`. It chose the
SyncAccessHandle Pool VFS because the alternative needed cross-origin isolation, which its
third-party scripts ruled out. Page navigation got **20%** faster in all modern browsers. On
slow-disk Android phones the local cache was slower than the API at p95, so Notion races the
two reads. The threading design is in
[Web Workers and Client Threading](../web_workers_and_client_threading/web_workers_and_client_threading.md) §7.

**WebKit's 7-day cap on script-writable storage (March 2020).** WebKit's post "Full
Third-Party Cookie Blocking and More" announced that Safari deletes all of a website's
script-writable storage after seven days of Safari use without user interaction on the site,
covering IndexedDB, `localStorage`, `sessionStorage`, media keys, and service worker
registrations and caches. Web apps added to the Home Screen have their own counter. For any
offline-first product with Safari users, this rule, not the quota, is the most common way local
data disappears.

**Chrome's switch to relaxed durability (Chrome 121).** Chrome changed the default IndexedDB
durability for `readwrite` transactions from strict to relaxed, citing performance and the fact
that Firefox and Safari already used relaxed. A transaction now reports `complete` once the OS
has the data. An app that needs a write to survive power loss asks for
`{ durability: "strict" }` per transaction.

---

## 8. Tradeoffs

| Dimension | `localStorage` | IndexedDB | Cache API | OPFS + SQLite Wasm |
|-----------|----------------|-----------|-----------|--------------------|
| Blocks the main thread | **yes** | clone on write only | no | no, runs in a worker |
| Query power | key only | key, index, range | URL match | full SQL |
| Bundle cost | 0 | 0, or about 1.2 KB with `idb` | 0 | a few hundred KB of WASM |
| Multi-tab safety | last write wins | transactions serialize writers | per-entry | one owner tab needed |
| Schema changes | none | versioned, needs all tabs closed | none | SQL migrations, one owner |
| Works in a service worker | no | yes | yes | no sync handle there |

| Dimension | Eager migration in `upgradeneeded` | Lazy per-record migration |
|-----------|-------------------------------------|---------------------------|
| Code paths | one schema shape after open | every reader handles old shapes |
| Time all tabs stay blocked | the whole rewrite | the schema change only |
| Risk on old devices | a long upgrade can be killed mid-way and retried each open | small writes, resumable |
| Fits | under a few thousand records | large stores, photos, logs |

---

## 9. When to Use / When NOT to Use

**Use IndexedDB when** the data is structured, queried, larger than a few kilobytes, or needed
by a service worker or worker. **Use the Cache API when** the data is an HTTP response you will
serve again. **Use OPFS when** you need files, random-access writes, or SQLite. **Use
`localStorage` when** you have a few small values read at boot, such as a theme or a feature
flag, or you want the `storage` event as a cross-tab signal.

**Use `persist()` when** the user creates data on the device that is not yet on the server.
**Use the Storage Buckets API when** you target Chromium and want caches evicted before drafts.

**Do NOT** keep the only copy of user work on the device. **Do NOT** store access tokens in any
of these stores if XSS is in your threat model, since script can read all of them. **Do NOT**
index a boolean. **Do NOT** run a long data rewrite inside `upgradeneeded`. **Do NOT** cache
opaque third-party responses without a size cap. **Do NOT** read `localStorage` in a hot path.

---

## 10. Common Pitfalls

### Pitfall 1: the index that returns nothing

A task list added an index on `done` to show open tasks. A scan without a key found no index entries. The query that passed `false` as a key failed with `DataError`.

```js
// BROKEN: the index skips boolean values and a boolean query key is invalid.
store.createIndex("byDone", "done");
await db.getAllFromIndex("tasks", "byDone");          // []
await db.getAllFromIndex("tasks", "byDone", false);   // DataError

// FIX: store the flag as a number, and migrate existing records in the same upgrade.
store.createIndex("byDone", "doneN");
await db.getAllFromIndex("tasks", "byDone", 0);        // open tasks
// upgrade step: for each record, r.doneN = r.done ? 1 : 0
```

The index also skips missing fields, `null`, and plain objects. A test must check the result, even when an unfiltered scan succeeds.

### Pitfall 2: the upgrade that never finished

Release 41 bumped the database from version 6 to 7. A share of users saw an endless spinner. The
`open()` request fired neither `success` nor `error`, only `blocked`, which the app did not
handle: each affected user had an older tab, often pinned, still connected to version 6.

```js
// BROKEN: no handler for versionchange in the old code, no handler for blocked in the new.
const db = await openDB("app", 7, { upgrade });

// FIX: every connection yields, and the new tab tells the user what is wrong.
const db = await openDB("app", 7, {
  upgrade,
  blocked: () => showBanner("Close other tabs of this app to finish the update"),
  blocking: () => { db.close(); showBanner("Update ready", { action: "Reload" }); },
});
```

The fix helps only tabs running the fixed code. Tabs already open on the old build still block
once, so ship the `blocking` handler one release before the version bump that needs it.

### Pitfall 3: a migration that skipped users

Version 3 code had `if (oldVersion === 2) createIndex(...)`. A user upgrading from version 1
straight to version 3 got the version 2 store but never the version 3 index, and every query on
that index threw `NotFoundError`. The cumulative `switch` with fall-through in 6.1 runs each step
once, in order, from any starting version. Test it from every shipped version.

### Pitfall 4: 300 cached images, 2 GB of quota

A service worker runtime-cached third-party product images fetched with `no-cors`. Each opaque
response counted as about 7 MB in Chromium. After a few hundred images `estimate()` reported
about 2 GB, writes to IndexedDB started failing with `QuotaExceededError`, and unsynced drafts
could not be saved. The fix was to request the images with CORS (`crossorigin="anonymous"`,
with the CDN sending `Access-Control-Allow-Origin`), cap the image cache at 200 entries, and
treat any `QuotaExceededError` as "evict caches first, then retry".

---

## 11. Technologies & Tools

| Tool | Role | Relevance |
|------|------|-----------|
| IndexedDB | Browser API | the transactional client store |
| Cache API | Browser API | `Request`/`Response` storage for service workers |
| OPFS | Browser API | origin-private files, sync handles in workers |
| Storage Buckets API | Browser API | per-bucket persistence and eviction, Chrome 122 |
| idb | Library | promise wrapper over IndexedDB, version 8.0.4 |
| Dexie.js | Library | query layer and versioned schema over IndexedDB, version 4.4.7 |
| localForage | Library | `localStorage`-style API over IndexedDB, last release 1.10.0 in 2021 |
| SQLite Wasm | Library | `@sqlite.org/sqlite-wasm` 3.54.1 on OPFS |
| fake-indexeddb | Test tool | in-memory IndexedDB for Node tests, version 6.2.9 |
| Chrome DevTools | Debugger | Application panel: stores, quota, clear site data, simulate a custom quota |

---

## 12. Interview Questions with Answers

**Q: Your IndexedDB index on a boolean field returns no records. Why?**
**Short:** IndexedDB skips boolean values when it builds the index and rejects queries that use a boolean key.

Valid keys are numbers, dates, strings, binary values and arrays of those. A record whose index
key path yields `true`, `false`, `null`, `undefined` or an object is skipped by that index with
no error. An unfiltered scan of that empty index returns `[]`. Passing `false` as the query key raises `DataError`. Store the flag as `0`/`1` or a string, and migrate existing records in the upgrade
that creates the new index.

**Q: After a release, some users hang forever on database open. What is happening?**
**Short:** Another tab still holds a connection at the old version and does not close it, so the upgrade is blocked and the open request waits with no success or error.

A version change needs every other connection closed. The old tab gets `versionchange`, and if
it has no handler that calls `db.close()`, the new tab gets only `blocked`. Add
`onversionchange` to every connection, handle `blocked` with a "close other tabs" message, and
ship those handlers one release before you need them.

**Q: Why do users who skip a release end up with a broken client schema?**
**Short:** The upgrade code handled only the previous version, so a user jumping several versions skipped the intermediate steps and never got the stores or indexes they created.

Write `upgradeneeded` as a `switch (oldVersion)` with fall-through, so a user on version 1 runs
steps 1, 2 and 3 in order and a new install runs all of them. Never edit a shipped step. Keep a
fixture database for each shipped version and test opening it with the newest code.

**Q: IndexedDB is asynchronous, so why does a single put freeze the page?**
**Short:** The structured clone of the value happens synchronously inside the put call, so a large object graph is serialized on the main thread before the call returns.

Only the disk write is asynchronous. Cloning 100,000 small objects takes 50-82 ms on a fast
laptop, a long task by itself. Write in batches of a few hundred records, store bulk data as a
`Blob` or `ArrayBuffer`, or move the writes into a worker, where IndexedDB is fully available.

**Q: When does an IndexedDB transaction commit?**
**Short:** It commits automatically once it is inactive with no pending requests, which happens as soon as control returns to the event loop with nothing queued on it.

Requests can be placed only while the transaction is active: during the task that created it
and inside request callbacks. Promise continuations are fine because microtasks run before the
task ends. A `fetch` or timer ends the task, and the next request throws
`TransactionInactiveError`. `tx.commit()` commits at once without waiting.

**Q: What is the difference between relaxed and strict durability?**
**Short:** Relaxed reports a transaction complete once the operating system has the data, while strict waits until it is on disk, which survives a power cut but commits more slowly.

Chrome made relaxed the default in Chrome 121, matching Firefox and Safari. A crash of the
browser does not lose relaxed writes, but a power loss or OS crash can. Ask for
`{ durability: "strict" }` on the few transactions whose loss you cannot recover from, such as a
key you cannot regenerate.

**Q: What does Safari's 7-day rule delete, and what is exempt?**
**Short:** With tracking prevention on, Safari deletes all script-writable storage of a site that had no user interaction in seven days of Safari use, while server-set cookies and Home Screen apps are spared.

The WebKit post from March 2020 lists IndexedDB, `localStorage`, `sessionStorage`, media keys,
and service worker registrations and caches. A Home Screen web app has its own day counter, so
its first-party data is not expected to be deleted. For Safari users, sync drafts to the server
and encourage installation for offline-critical apps.

**Q: Why did storage usage jump by gigabytes after caching a few hundred third-party images?**
**Short:** Opaque no-cors responses are padded in quota accounting, about 7 MB each in Chromium, so a few hundred small cached images can count as gigabytes.

The padding hides the real size of cross-origin data, which would otherwise leak information.
It counts against the same origin quota as IndexedDB, so it can cause `QuotaExceededError` on
user data. Request third-party assets with CORS so the responses are not opaque, and cap
runtime caches by entry count.

**Q: How do readonly and readwrite transactions run concurrently?**
**Short:** Readonly transactions run in parallel, while a readwrite transaction waits for every earlier transaction whose store scope overlaps it, so writers to the same store run one at a time.

Scope is the list of stores passed to `db.transaction()`. Two `readwrite` transactions on
different stores can run together. A long `readwrite` on `notes` delays every later
transaction that includes `notes`, including reads. Keep `readwrite` scopes narrow and do no
slow work inside them.

**Q: How do you query IndexedDB by two fields, such as folder and date?**
**Short:** Create a compound index whose key path is an array of both fields, then query it with an IDBKeyRange bounded on the first field and open on the second.

`createIndex("byFolderUpdated", ["folderId", "updatedAt"])` builds keys like `[7, 1733400000]`,
sorted element by element. `IDBKeyRange.bound([7, 0], [7, Infinity])` selects folder 7, and a
`"prev"` cursor returns newest first. Index order must match the query: this index cannot
answer "by date across all folders" efficiently.

**Q: What does a multiEntry index do?**
**Short:** It adds one index entry per element when the indexed value is an array, so a record with three tags can be found by any one of them.

`createIndex("byTag", "tags", { multiEntry: true })` lets `index.getAll("urgent")` find every
record whose `tags` array contains `"urgent"`. Without `multiEntry` the whole array is one key
and matches only an identical array. It cannot be combined with a compound key path on the same
index.

**Q: What happens to a class instance you store in IndexedDB?**
**Short:** It is stored as a plain object with its own data properties, and on read you get an object with no prototype link and none of the class's methods.

The structured clone algorithm copies data, not behaviour. A function property makes `put()`
throw `DataCloneError`, and `Symbol`-keyed properties are dropped. Rebuild instances at the read
boundary in one place, for example `Object.assign(new Note(), record)`, and keep stored shapes
as plain versioned records.

**Q: Which tabs receive a localStorage storage event?**
**Short:** Every other same-origin document receives it, but the document that made the change does not, so it works as a cross-tab signal and never as a local change listener.

The event carries `key`, `oldValue`, `newValue` and `url`. It is a cheap way to broadcast a
logout or theme change. For structured messages use `BroadcastChannel`, and for state that
workers need use IndexedDB, because Web Storage is not available in workers.

**Q: Why can a service worker not use localStorage, and what should it use?**
**Short:** Web Storage is synchronous and exists only on the window, so workers and service workers do not have it, and IndexedDB is the store they share with the page.

A synchronous disk API in a service worker would block every fetch it handles. IndexedDB and
the Cache API are available in all worker types. Put any value the service worker needs, such
as a user setting or an API base URL, in IndexedDB, and read it there from both sides.

**Q: How does OPFS differ from IndexedDB, and why is the synchronous handle worker-only?**
**Short:** OPFS stores byte files addressed by path and offset rather than records, and its synchronous access handle is restricted to dedicated workers because blocking I/O must not run on the main thread.

OPFS suits random-access writes and is what SQLite Wasm needs. A sync access handle is
exclusive per file, so a second one throws `NoModificationAllowedError`, and multi-tab apps need
a single owning tab or worker. It shares the origin quota with IndexedDB and the Cache API.

**Q: How accurate is navigator.storage.estimate()?**
**Short:** It is deliberately approximate, because browsers pad cross-origin data and compute quota from total disk size to resist fingerprinting, so treat it as a trend rather than an exact figure.

Chromium counts each opaque cached response as about 7 MB. Quota is up to 60% of total disk in
Chromium and Safari, and the smaller of 10% of disk or 10 GiB per site in Firefox, but a full
disk stops writes earlier. Use it to warn at about 80% and to choose what to evict.

**Q: How do you migrate a large client dataset without blocking the upgrade?**
**Short:** Change only the schema in upgradeneeded, stamp each record with a version, and upgrade old records lazily on read plus in small background transactions.

A long rewrite inside `upgradeneeded` blocks every tab of the app until it finishes, and an old
device can be killed mid-way and start again on every open. Lazy migration keeps the upgrade
short and resumable. The price is reader code that accepts every old record shape until the
background task finishes.

**Q: What problem does the Storage Buckets API solve?**
**Short:** It splits one origin's storage into named buckets with their own persistence, durability and eviction, so the browser can drop a cache bucket while keeping the one with unsynced work.

Without buckets, eviction removes an origin's data whole. `navigator.storageBuckets.open("drafts",
{ persisted: true, durability: "strict" })` returns a bucket with its own `indexedDB`, `caches`
and `getDirectory()`. It ships in Chrome 122 and not in Firefox or Safari, so feature-detect and
fall back to the default bucket.

**Q: How should an app handle QuotaExceededError?**
**Short:** Catch it on every write, delete derived data such as caches before any user data, retry once, and tell the user if the second attempt fails.

In IndexedDB the error aborts the whole transaction at commit, so the retry must redo every
write in it. Evict oldest cache entries first and never unsynced drafts. Ask for `persist()`
after real use, and watch `estimate()` so you warn the user before the error rather than after.

---

## 13. Best Practices

1. **Keep the server as the system of record.** Sync user work early and show what is not yet
   synced.
2. **Use IndexedDB for anything queried or larger than a few kilobytes**, and keep
   `localStorage` to a few boot flags.
3. **Handle `versionchange` and `blocked` on every connection**, one release before any schema
   bump.
4. **Write cumulative upgrades** with `switch (oldVersion)` fall-through, never edit a shipped
   step, and test from a fixture of every shipped version.
5. **Migrate data lazily** when a store holds more than a few thousand records.
6. **Index only valid key types.** Store flags as numbers or strings.
7. **Batch writes** into transactions of a few hundred records, and move bulk writes to a
   worker.
8. **Ask for `persist()` after real engagement**, check `estimate()`, and evict caches before
   user data on `QuotaExceededError`.
9. **Request cross-origin assets with CORS** before caching them, and cap every runtime cache.
10. **Plan for Safari's 7-day rule**: sync before the user leaves and offer a Home Screen
    install for offline-critical apps.

---

## 14. Case Study

### Inspection drafts lost on iPads, and a migration that locked every tab

A building-inspection web app lets inspectors fill in reports offline in Safari on iPads, with
photos, and sync when they get a connection. Data lives in IndexedDB: a `reports` store, a
`photos` store holding `Blob`s, and an outbox. About 1,800 inspectors use it. In one quarter,
support logged two kinds of incident.

**Incident 1: drafts gone after leave.** 43 inspectors reported that unsynced reports had
disappeared. Every one used the app as a Safari tab, and every one had been away for more than a
week, on leave or on another project. The cause was Safari's 7-day rule: no interaction with the
site for seven days of Safari use deleted all script-writable storage, outbox included.

**Incident 2: the release that locked the app.** Version 12 changed the photo schema: every
photo record gained a `takenAt` field derived from EXIF data, and a new index on it.
Inspectors with 4,000 to 9,000 photos on an older iPad saw a spinner for minutes, and inspectors
who had a second tab open saw it forever.

```js
// BROKEN: an eager data rewrite inside upgradeneeded, and no versionchange handling.
openDB("inspect", 12, {
  async upgrade(db, oldVersion, _new, tx) {
    if (oldVersion < 12) {
      const store = tx.objectStore("photos");
      store.createIndex("byTakenAt", "takenAt");
      for (const p of await store.getAll()) {            // 9,000 Blobs cloned at once
        p.takenAt = await readExif(p.blob);              // non-IDB await: tx commits early
        await store.put(p);                              // TransactionInactiveError
      }
    }
  },
});
```

The code had three defects. `getAll()` cloned every photo `Blob` reference and record into
memory at once. `readExif()` awaited non-IndexedDB work, which let the versionchange transaction
commit after creating the index, before the backfill. The next `put()` failed with `TransactionInactiveError`. The callback's rejected promise could not roll back the committed version, so another open at version 12 did not retry the upgrade. Old tabs without an `onversionchange` handler could block the upgrade before it started.

```js
// FIX: schema-only upgrade, lazy data migration, and every connection yields.
const db = await openDB("inspect", 12, {
  upgrade(db, oldVersion, _new, tx) {
    switch (oldVersion) {
      // ... earlier cumulative steps fall through to here
      case 11:
        tx.objectStore("photos").createIndex("byTakenAt", "takenAt");   // schema only
    }
  },
  blocked: () => showBanner("Close other inspection tabs to finish the update"),
  blocking: () => { db.close(); showBanner("Update ready", { action: "Reload" }); },
});

// Background: 50 photos per pass, EXIF read OUTSIDE the transaction.
async function backfillTakenAt() {
  const keys = await db.getAllKeys("photos");
  for (let i = 0; i < keys.length; i += 50) {
    const batch = (await Promise.all(keys.slice(i, i + 50).map((k) => db.get("photos", k))))
      .filter((p) => p && p.takenAt === undefined);
    for (const p of batch) p.takenAt = await readExif(p.blob);   // no transaction open
    const tx = db.transaction("photos", "readwrite");
    await Promise.all([...batch.map((p) => tx.store.put(p)), tx.done]);
    await new Promise((r) => setTimeout(r, 0));                  // yield to the page
  }
}
```

For incident 1 the team made three changes. The outbox now syncs on every reconnect and on
`visibilitychange` to hidden, and a draft is copied to the server as soon as it is saved, not
only when submitted. The app asks inspectors to add it to the Home Screen, which gives it its
own day counter, and shows a banner in the Safari tab after five days without a sync. The
reports screen also shows the count of unsynced items, so a lost draft is visible.

**Outcome over the next quarter.** Lost-draft incidents fell from 43 to 2, both from devices
that had never reconnected at all. 71% of active inspectors moved to the Home Screen app. The
version 13 schema change, built on the same lazy pattern, opened in under 200 ms on the oldest
iPads in the fleet, and the backfill finished in the background within a day of use. No tab
blocked, because every connection from version 12 on had a `blocking` handler.

**The lesson.** Neither incident was a quota problem, which is where most teams look first.
The data was deleted by a policy the team had not read, and the upgrade failed because a
schema change and a data rewrite were treated as one step. Keep the upgrade to schema only, keep
the server as the record, and design for the day the client store is empty.
