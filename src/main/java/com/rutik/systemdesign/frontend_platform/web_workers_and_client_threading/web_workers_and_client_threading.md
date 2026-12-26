# Web Workers and Client Threading

---

## 1. Concept Overview

A browser tab gets **one main thread** for its DOM, and as many extra threads as you create
with workers. A worker is a separate JavaScript environment with its own heap, its own event
loop and its own global object. It has no `document`, no `window` and no access to the page's
DOM. The two sides talk by message, or, under cross-origin isolation, by shared memory.

[The Event Loop and Scheduling](../the_event_loop_and_scheduling/the_event_loop_and_scheduling.md)
introduces the worker as one of the four places to put work. This module is what happens after
you pick that option: what a worker costs to start and keep, what a message costs to send,
when shared memory is worth its headers, how to run several workers as a pool, how to draw from
a worker, and how to coordinate one worker or one tab across many open tabs.

| Topic | Owner |
|-------|-------|
| Tasks, microtasks, `scheduler.yield()`, when to move work off the thread at all | [The Event Loop and Scheduling](../the_event_loop_and_scheduling/the_event_loop_and_scheduling.md) |
| Why `SharedArrayBuffer` needs isolation: the Spectre threat and the COOP/COEP headers as a security control | [Browser Security and the Client Threat Model](../browser_security_and_the_client_threat_model/browser_security_and_the_client_threat_model.md) |
| Service workers: lifecycle, fetch interception, caching | [PWA, Service Workers and Offline](../pwa_service_workers_and_offline/pwa_service_workers_and_offline.md) |
| The WebSocket client, reconnect and the one-socket-per-tab cost | [Realtime in the Browser](../realtime_in_the_browser/realtime_in_the_browser.md) |
| Node's `worker_threads` and libuv's thread pool | [The Node and Edge Runtimes](../the_node_and_edge_runtimes/the_node_and_edge_runtimes.md) |
| Heap snapshots, the WASM boundary, retained memory | [Client Memory and Performance Debugging](../client_memory_and_performance_debugging/client_memory_and_performance_debugging.md) |
| IndexedDB and OPFS, which workers often own | [Client Storage and IndexedDB](../client_storage_and_indexeddb/client_storage_and_indexeddb.md) |

The security module tells you what COOP and COEP block. This module tells you what they buy:
`SharedArrayBuffer`, `Atomics.wait` in a worker, and WebAssembly threads.

---

## 2. Intuition

> A worker is a **colleague in another room**. You cannot hand them the whiteboard (the DOM).
> You can pass a photocopy under the door (structured clone), hand over the original and lose
> it yourself (transfer), or, if the building passes inspection (cross-origin isolation),
> share one notebook that you both write in with care (`SharedArrayBuffer` plus `Atomics`).

**Mental model.** Every message has a price, and the price is paid by the thread that copies.
A photocopy of a 100,000-row array of objects costs tens of milliseconds to make, which is a
long task on the very thread you moved the work off. A handover of a 64 MB buffer costs about
the same as handing over 64 bytes.

**Why it matters.** INP is graded at p75 on real devices, and the main thread is where input
waits. A worker is the only way to run more than 50 ms of computation without a long task, and
it is also the easiest way to make a page slower if the messages cost more than the work.

**Key insight.** A worker helps when the work is **large computation over compact data**. It
does nothing for layout and paint, and it hurts when the data is a big graph of small objects
that must cross the boundary every frame.

---

## 3. Core Principles

1. **No DOM in a worker, ever.** A worker can compute, fetch, open IndexedDB and OPFS, use
   `WebSocket`, and draw to an `OffscreenCanvas`. It cannot read or write an element.
2. **A message is a copy unless you say otherwise.** `postMessage` runs the structured clone
   algorithm. The sender pays to serialize and the receiver pays to deserialize.
3. **Transfer moves ownership in constant time.** An `ArrayBuffer`, `MessagePort`,
   `ImageBitmap` or `OffscreenCanvas` in the transfer list changes owner, and the sender's
   handle is detached.
4. **Shared memory requires cross-origin isolation.** `SharedArrayBuffer` exists only when
   `self.crossOriginIsolated` is `true`, which needs COOP `same-origin` plus COEP
   `require-corp` or `credentialless`.
5. **The main thread may never block.** `Atomics.wait` throws on the main thread. Use
   `Atomics.waitAsync` there and keep blocking waits inside workers.
6. **Workers are not free to create.** Each one has its own heap and event loop. Create a
   fixed pool once, and send it tasks.
7. **One tab is not the unit, the user is.** A `SharedWorker` or a Web Locks leader turns N
   tabs into one connection, one cache and one writer.

---

## 4. Types / Architectures / Strategies

### 4.1 The worker kinds

| Kind | Created with | Lifetime | Shared across tabs | Use it for |
|------|-------------|----------|--------------------|------------|
| Dedicated worker | `new Worker(url, { type: "module" })` | until `terminate()`, `self.close()`, or the page goes | no | computation for one page |
| Shared worker | `new SharedWorker(url, { name })` | while any same-origin document holds a port | **yes**, same origin and same name | one socket, cache or database writer for every tab |
| Service worker | `navigator.serviceWorker.register()` | browser starts and stops it at will | yes, by scope | network proxy and offline, see the PWA module |
| Worklet | `CSS.paintWorklet`, `audioContext.audioWorklet` | owned by the rendering or audio engine | no | paint and audio callbacks, not general compute |

A service worker is not a compute thread. The browser stops it when idle, often within 30
seconds, so long computation in one is unreliable.

### 4.2 The three ways to move data

| Mechanism | Cost | After the send | Requires |
|-----------|------|----------------|----------|
| Structured clone | proportional to the object graph, paid on both sides | both sides hold separate copies | nothing |
| Transfer | constant, independent of size | sender's handle is detached, `byteLength` 0 | a transferable type |
| `SharedArrayBuffer` | zero per access after the first post | both sides see the same bytes | `crossOriginIsolated === true` |

### 4.3 Four architectures

| Architecture | Shape | Fits |
|--------------|-------|------|
| Offload one call | main posts a job, worker replies | a parse, a diff, a hash, an image decode |
| Model in the worker | worker owns state, main sends intents and gets view patches | games, editors, large client caches |
| Worker pool | N workers, one task queue | many independent jobs: thumbnails, tiles, search shards |
| Leader per user | a `SharedWorker` or a Web Locks leader tab owns the shared resource | sockets, a SQLite file in OPFS, a sync engine |

---

## 5. Architecture Diagrams

### 5.1 Worker lifecycle

```mermaid
stateDiagram-v2
    classDef live fill:#2c313a,stroke:#98c379,color:#abb2bf
    classDef wait fill:#2c313a,stroke:#e5c07b,color:#abb2bf
    classDef dead fill:#2c313a,stroke:#e06c75,color:#abb2bf
    [*] --> Fetching: new Worker(url)
    Fetching --> Evaluating: script loaded
    Fetching --> Failed: 404, CSP, MIME
    Evaluating --> Idle: top level done
    Idle --> Running: message event
    Running --> Idle: handler returns
    Idle --> Closed: terminate() or self.close()
    Running --> Closed: terminate() mid task
    Failed --> [*]
    Closed --> [*]
    class Fetching,Evaluating wait
    class Idle,Running live
    class Failed,Closed dead
```

Messages posted while the worker is still `Fetching` are queued, not lost. `terminate()` kills
the worker mid-task with no cleanup handler, so a worker holding an IndexedDB transaction loses
the writes that were not yet committed.

### 5.2 Clone, transfer and share

```mermaid
flowchart LR
    classDef main fill:#2c313a,stroke:#e06c75,color:#abb2bf
    classDef copy fill:#2c313a,stroke:#e5c07b,color:#abb2bf
    classDef move fill:#2c313a,stroke:#61afef,color:#abb2bf
    classDef wrk fill:#2c313a,stroke:#98c379,color:#abb2bf
    M(["Main thread"])
    C(["Clone<br/>serialize, then<br/>deserialize"])
    T(["Transfer<br/>owner changes,<br/>sender detached"])
    S(["SharedArrayBuffer<br/>same bytes,<br/>Atomics to sync"])
    W(["Worker"])
    M --> C --> W
    M --> T --> W
    M <--> S <--> W
    class M move
    class C copy
    class T,S move
    class W wrk
```

### 5.3 Measured copy cost

```mermaid
xychart-beta
    title "structuredClone vs transfer, ms (Node 26.13, Apple M5)"
    x-axis ["1 MB", "16 MB", "64 MB"]
    y-axis "milliseconds" 0 --> 10
    bar "clone" [0.43, 3.19, 7.95]
    bar "transfer" [0.02, 0.03, 0.04]
```

The first bar is a clone of an `ArrayBuffer`, the second is a transfer of the same buffer. Values are
medians of 9 runs of `structuredClone`, which uses the same V8 serializer as Chromium's
`postMessage`. An object graph costs far more than raw bytes: an array of 100,000 six-field
objects (7.9 MB as JSON) took **50-82 ms** to clone across repeat runs, and the same rows held
as two typed arrays took **0.27 ms**. A mid-tier phone is slower by a large multiple, so measure
on the target device.

### 5.4 One socket for many tabs

```mermaid
flowchart LR
    classDef tab fill:#2c313a,stroke:#61afef,color:#abb2bf
    classDef lead fill:#2c313a,stroke:#98c379,color:#abb2bf
    classDef bus fill:#2c313a,stroke:#c678dd,color:#abb2bf
    classDef net fill:#2c313a,stroke:#e5c07b,color:#abb2bf
    T1(["Tab 1<br/>holds the lock"])
    T2(["Tab 2<br/>waits on lock"])
    T3(["Tab 3<br/>waits on lock"])
    B(["BroadcastChannel"])
    WS(["One WebSocket"])
    T1 --> WS
    WS --> T1
    T1 --> B
    B --> T2
    B --> T3
    class T1 lead
    class T2,T3 tab
    class B bus
    class WS net
```

When tab 1 closes, the browser releases its lock and the next queued `navigator.locks.request`
callback runs in tab 2, which opens the socket. No heartbeat and no election protocol are
needed.

---

## 6. How It Works - Detailed Mechanics

### 6.1 Creating a worker, and what it costs

```js
// main.js: module worker; bundlers (Vite, webpack 5, Rolldown) detect this exact pattern
// and emit the worker as its own hashed chunk.
const worker = new Worker(new URL("./search.worker.js", import.meta.url), {
  type: "module",
  name: "search",                  // shows in DevTools thread list
});
worker.onerror = (e) => report("worker failed to load or threw", e.message);
worker.onmessageerror = (e) => report("message could not be deserialized", e);

// search.worker.js
import { buildIndex } from "./index.js";        // static imports work in a module worker
let index;
self.onmessage = ({ data }) => {
  if (data.type === "load") index = buildIndex(data.docs);
  if (data.type === "query") self.postMessage({ id: data.id, hits: index.search(data.q) });
};
```

Module workers (`type: "module"`) are in Chrome 80, Firefox 114 and Safari 15. The script must
be same-origin with the page, or a `blob:` URL. A cross-origin CDN URL fails, and the CSP
`worker-src` directive (falling back to `script-src`) governs what may load.

**The start-up cost.** A worker needs a new JavaScript environment and a fetch, parse and
evaluate of its script. Mozilla measured about **40 ms** to instantiate a worker on Firefox OS
hardware in 2015, with a `postMessage` round trip of about **0.5 ms** once it was running. Your
number depends on the device and the script size, so measure it:

```js
const t0 = performance.now();
const w = new Worker(new URL("./noop.worker.js", import.meta.url), { type: "module" });
w.onmessage = () => console.log("first reply after", performance.now() - t0, "ms");
w.postMessage("ping");             // queued until the worker finishes evaluating
```

Each worker also keeps its own heap for as long as it lives. Create workers once, early, and
reuse them.

**Termination.** `worker.terminate()` can interrupt running work, so cleanup in `finally` is not guaranteed. `self.close()` discards queued tasks and lets the current task finish, including its synchronous `finally` block. Call `terminate()` when the job is done, and do not rely on garbage collection to end the worker.

### 6.2 `postMessage` and the structured clone algorithm

Structured clone copies plain objects, arrays, primitives, `Date`, `RegExp`, `Map`, `Set`,
`ArrayBuffer`, typed arrays, `Blob`, `File`, `ImageData`, `Error` objects and cyclic graphs. It
refuses or changes some values:

| Value | Result |
|-------|--------|
| A function, or an object with a function property | `DataCloneError`, the whole message fails |
| A DOM node | `DataCloneError` |
| A class instance | arrives as a plain object, prototype and methods gone |
| A getter | invoked once on send, the result is copied as a data property |
| A property keyed by a `Symbol` | dropped |
| A `RegExp`'s `lastIndex` | reset |

```js
class Order { constructor(px, qty) { this.px = px; this.qty = qty; } notional() { return this.px * this.qty; } }

worker.postMessage(new Order(64000, 2));
// worker: data.notional is undefined. data instanceof Order is false. It is { px, qty }.

worker.postMessage({ order, onDone: () => {} });
// DataCloneError: () => {} could not be cloned. Nothing is sent.
```

**Where the cost lands.** The sender serializes before `postMessage` returns, so that part is a
synchronous cost on the sending thread. The receiver deserializes when it reads `event.data`.
A worker that posts a 100,000-object array back to the page every update makes the main
thread pay the deserialize, which on the measurement in 5.3 is tens of milliseconds per post.

Surma's 2019 measurements give the practical budgets: payloads up to **100 KiB** stay inside a
100 ms response budget even on the slowest devices he tested, and up to **10 KiB** are safe
inside a 16 ms animation frame. Above that, send a patch instead of the whole state, or switch
to a binary format in an `ArrayBuffer` and transfer it.

### 6.3 Transferables

```js
const buf = new ArrayBuffer(64 * 1024 * 1024);
worker.postMessage({ buf }, [buf]);     // second argument is the transfer list
buf.byteLength;                         // 0, detached on this side

// The same option exists without a worker:
const moved = structuredClone(buf2, { transfer: [buf2] });
```

The transferable types that matter in practice: `ArrayBuffer`, `MessagePort`, `ImageBitmap`,
`OffscreenCanvas`, `VideoFrame`, `AudioData`, and the stream types (`ReadableStream` is
transferable in Chrome 87, Firefox 103 and Safari 27).

A typed array is **not** a transferable. You transfer its `.buffer`, and that is the whole
buffer, not the view:

```js
const all = new Float64Array(1_000_000);          // 8 MB
const page = all.subarray(0, 1000);               // a view of 8 KB
worker.postMessage(page, [page.buffer]);          // transfers all 8 MB
all.length;                                       // 0, the main thread lost everything
```

**Double buffering** keeps both sides busy without copying. The worker fills buffer A, transfers
it, and starts on buffer B. The main thread reads A and transfers it back for reuse. Two
buffers are allocated once, and no frame allocates or copies.

### 6.4 `SharedArrayBuffer` and `Atomics`

```http
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: credentialless
```

```js
if (!self.crossOriginIsolated) throw new Error("SharedArrayBuffer unavailable");
const sab = new SharedArrayBuffer(4 + 4 * 1024);  // 4-byte flag, then 1,024 int32 slots
const flag = new Int32Array(sab, 0, 1);
const data = new Int32Array(sab, 4);
worker.postMessage(sab);                          // shares, does not copy or detach
```

The two COEP values differ in what they demand of embedded resources:

| COEP value | Cross-origin `no-cors` subresource | Support |
|------------|-----------------------------------|---------|
| `require-corp` | blocked unless it sends `Cross-Origin-Resource-Policy` | Chrome 83, Firefox 79, Safari 15.2 |
| `credentialless` | loads without credentials | Chrome 96, Firefox 119, **not Safari** |

`credentialless` is the practical choice for a page full of third-party images and scripts, because those vendors rarely send CORP. Safari does not support it, so a page that wants `SharedArrayBuffer` in Safari needs `require-corp`. For a cross-origin subresource, use a successful CORS load or send an appropriate CORP header for a `no-cors` load. A same-origin proxy can also serve the resource.

**Why `Atomics` and not plain reads.** Plain reads and writes to shared memory have no ordering
guarantee across threads. The compiler and CPU may reorder them, and one side can see a flag
set before the data it guards. `Atomics.store` and `Atomics.load` are sequentially consistent.

```js
// worker.js: producer. A blocking wait is legal in a worker.
data[0] = result;
Atomics.store(flag, 0, 1);       // publish, ordered after the data write
Atomics.notify(flag, 0);         // wake one waiter

// consumer in another worker: blocks the worker's thread until notified or 1,000 ms pass
Atomics.wait(flag, 0, 0, 1000);  // returns "ok", "not-equal" or "timed-out"

// main thread: Atomics.wait would throw a TypeError here. Use the async form.
const { async, value } = Atomics.waitAsync(flag, 0, 0, 1000);
if (async) await value;          // a promise of "ok" or "timed-out"
```

`Atomics.waitAsync` shipped in Chrome 90, Safari 16.4 and Firefox 145, which made it Baseline
in November 2025. `Atomics.pause` (Chrome 133, Firefox 137, Safari 18.4) is a CPU hint for a
short spin loop before falling back to `wait`.

**What isolation costs.** Every cross-origin iframe must also opt in, popups to other origins
lose their `window.opener` link (which breaks some OAuth and payment popup flows), and any
third-party resource without CORS or CORP fails under `require-corp`. Notion rejected the
cross-origin-isolated variant of its SQLite cache for exactly this reason (see section 7).

### 6.5 Worker pools

```js
// pool.js: fixed size, FIFO queue, one task per worker at a time.
export function createPool(url, size = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1))) {
  const idle = [];
  const queue = [];
  const workers = Array.from({ length: size }, () => {
    const w = new Worker(url, { type: "module" });
    w.onmessage = ({ data }) => { w.job.resolve(data); next(w); };
    w.onerror = (e) => { e.preventDefault(); w.job.reject(new Error(e.message)); next(w); };
    idle.push(w);
    return w;
  });
  function next(w) {
    w.job = null;
    const job = queue.shift();
    if (job) run(w, job); else idle.push(w);
  }
  function run(w, job) { w.job = job; w.postMessage(job.msg, job.transfer); }
  return {
    exec(msg, transfer = []) {
      return new Promise((resolve, reject) => {
        const job = { msg, transfer, resolve, reject };
        const w = idle.pop();
        if (w) run(w, job); else queue.push(job);
      });
    },
    destroy() { workers.forEach((w) => w.terminate()); },
  };
}

// usage: 120 thumbnails, 3 workers on a 4-core phone, each buffer transferred
const pool = createPool(new URL("./thumb.worker.js", import.meta.url));
const thumbs = await Promise.all(files.map(async (f) => {
  const buf = await f.arrayBuffer();
  return pool.exec({ buf, size: 256 }, [buf]);
}));
```

**Sizing.** `navigator.hardwareConcurrency` reports logical cores. Leave one for the main
thread and the compositor, and cap the pool, because a phone reports 8 cores of which several
are slow efficiency cores and the device throttles under sustained load. More workers than
cores only adds context switches and heaps.

**What the pool skips on purpose.** No priority, no cancellation and no work stealing. Add
cancellation when a user can abandon a job: send `{ type: "cancel", id }` and have the worker
check a flag between chunks, or `terminate()` and replace the worker when the job has no
chunk boundary. An `AbortSignal` cannot be posted to a worker.

Comlink (4.4.2) wraps this request and response plumbing in an ES `Proxy`, so a worker method
reads as `await api.search(q)`. It does not change the clone costs underneath.

### 6.6 `OffscreenCanvas`

```js
// main.js: hand the canvas to a worker. The element stays in the DOM and keeps its layout.
const canvas = document.querySelector("#chart");
const offscreen = canvas.transferControlToOffscreen();
chartWorker.postMessage({ canvas: offscreen }, [offscreen]);

// chart.worker.js
let ctx;
self.onmessage = ({ data }) => {
  if (data.canvas) ctx = data.canvas.getContext("2d");
  if (data.ticks) { latest = data.ticks; }
};
function frame() {
  draw(ctx, latest);                       // presents without the main thread
  self.requestAnimationFrame(frame);       // rAF exists in dedicated workers
}
self.requestAnimationFrame(frame);
```

| Support | Chrome | Firefox | Safari |
|---------|--------|---------|--------|
| `OffscreenCanvas`, 2D context, `transferControlToOffscreen` | 69 | 105 | 16.4 |
| WebGL and WebGL2 contexts | 69 | 105 | 17 |
| `requestAnimationFrame` in a dedicated worker | 69 | 99 | 16.4 |

The worker draws and the frame presents even while the main thread is stuck in a 300 ms task.
What stays on the main thread: pointer and wheel events, hit testing, tooltips drawn as DOM, the
canvas size in CSS, and `devicePixelRatio`. Forward resize and pointer positions to the worker
as messages. After `transferControlToOffscreen()`, the main thread cannot call `getContext()` on
that element again. To draw new data during such a task, the worker needs its own source, such as a
`WebSocket` that it opened itself.

<!-- clip the-chart-keeps-drawing-while-the-pointer-waits -->

### 6.7 `SharedWorker` and cross-tab leader election

```js
// main.js: every tab connects to the same instance (same origin, same URL, same name)
const sw = new SharedWorker(new URL("./feed.shared.js", import.meta.url), { type: "module", name: "feed" });
sw.port.onmessage = ({ data }) => render(data);
sw.port.postMessage({ type: "subscribe", topic: "BTCUSD" });

// Tell the worker when this tab dies. A port has no close event, so use a lock that is
// held for the tab's life and released by the browser when the tab goes.
const id = crypto.randomUUID();
navigator.locks.request(`tab:${id}`, () => new Promise(() => {}));
sw.port.postMessage({ type: "hello", id });

// feed.shared.js
const ports = new Map();
const ws = new WebSocket("wss://feed.example.com");
ws.onmessage = (e) => { for (const p of ports.values()) p.postMessage(e.data); };
self.onconnect = (e) => {
  const port = e.ports[0];
  port.onmessage = ({ data }) => {
    if (data.type !== "hello") return ws.send(JSON.stringify(data));
    ports.set(data.id, port);
    navigator.locks.request(`tab:${data.id}`, () => ports.delete(data.id));  // runs when the tab's lock frees
  };
};
```

**Support and the fallback.** `SharedWorker` is in Chrome desktop since version 5, Firefox 29
and Safari 16. Chrome for Android had none until Chrome 148 re-enabled it after an origin trial,
so a large share of Android traffic still has no `SharedWorker`. Web Locks (Chrome 69,
Firefox 96, Safari 15.4) and `BroadcastChannel` (Chrome 54, Firefox 38, Safari 15.4) are
broadly available, which makes the leader-tab pattern the default and the `SharedWorker` the
optimisation:

```js
// Leader election with Web Locks. Exactly one tab runs the callback at a time.
const bus = new BroadcastChannel("feed");
let ws = null;                                    // set only in the leader tab
bus.onmessage = ({ data }) => {
  if (data.in) render(data.in);                   // followers render broadcasts
  if (data.out && ws) ws.send(data.out);          // the leader forwards follower sends
};
export const send = (out) => (ws ? ws.send(out) : bus.postMessage({ out }));

navigator.locks.request("feed-leader", async () => {
  ws = new WebSocket("wss://feed.example.com");
  ws.onmessage = (e) => { render(e.data); bus.postMessage({ in: e.data }); };
  await new Promise(() => {});                    // hold the lock until this tab dies
});
```

`BroadcastChannel` does not deliver a message to the object that sent it, so the leader renders
its own copy. A follower's outbound message goes on the bus with an `out` field and the leader
forwards it.

**The hidden leader.** The leader is an ordinary tab, so when it is hidden its timers are
throttled like any background tab (see the event loop module). Keep the leader's work driven by
socket events, not by `setInterval`, and send heartbeats from the server side where you can.

**`SharedWorker` after the last tab.** Chrome 148 added `extendedLifetime: true` to the
`SharedWorker` constructor. It keeps the worker alive after all its documents unload, for about
the 30 seconds a service worker may stay idle, so a page can finish async work such as a save
without a service worker.

This is the fix for the problem [Realtime in the Browser](../realtime_in_the_browser/realtime_in_the_browser.md)
raises in its §10 pitfall on one socket per tab: 5,000 users with 2.4 tabs each make 12,000
connections, and a leader per user brings that back to 5,000.

### 6.8 Errors and debugging

An exception thrown at the top level of a worker, or in a message handler, fires `error` on the
`Worker` object in the page. Call `event.preventDefault()` there to stop it reaching the
console as uncaught. An unhandled promise rejection inside the worker fires
`unhandledrejection` on the worker's `self`, not in the page, so forward it explicitly:

```js
// inside every worker
self.addEventListener("unhandledrejection", (e) => {
  self.postMessage({ type: "error", message: String(e.reason?.stack ?? e.reason) });
});
```

A `messageerror` event fires when a message arrives that the receiver cannot deserialize.
DevTools lists every worker as its own thread in the Sources panel and as its own track in the
Performance panel. Clone cost shows as time inside the `postMessage` call on the sender, and as
time before the `message` handler body starts on the receiver. Those two gaps are where a "the
worker made it slower" bug becomes visible.

---

## 7. Real-World Examples

**Notion: SQLite in OPFS behind a SharedWorker (July 2024).** Notion added a WebAssembly build
of SQLite to its web app, stored in the Origin Private File System and run in Web Workers with
Comlink for messaging. Early tests with several tabs writing the same OPFS file corrupted data:
users saw comments attributed to the wrong coworker, and affected databases had rows with
duplicate IDs. Web Locks plus writing only from the focused tab reduced the corruption but did
not stop it. The shipped design gives each tab its own dedicated worker, and a `SharedWorker`
picks one active tab whose worker runs SQLite, routing every other tab's queries to it. Notion
detects a closed tab with a Web Lock held for the tab's whole life. It chose the OPFS
SyncAccessHandle Pool VFS because that variant does not need cross-origin isolation, which was
impractical with Notion's third-party scripts. Page navigation got **20%** faster in all modern
browsers, and **28%**, **31%** and **33%** faster for users in Australia, China and India. Two
regressions needed fixes: the few-hundred-kilobyte WASM library blocked initial load until it
was made asynchronous, and slow-disk Android devices were slower from cache than from the
network at p95 until Notion raced SQLite against the API.

**Partytown: third-party scripts in a worker.** Partytown (0.10.3) runs scripts marked
`type="text/partytown"` in a web worker and proxies their DOM calls back to the main thread.
The worker needs those calls to look synchronous, so Partytown uses one of two channels: a
synchronous XHR that its service worker intercepts and answers, or, when the page is
cross-origin isolated, `Atomics.store` plus `Atomics.wait` on shared memory. Its docs state the
Atomics path is roughly **10x** faster at moving data between the threads. Every argument must
be serializable, and scripts are moved only when marked.

**PROXX: game state in a worker.** Surma's 2019 measurements came from PROXX, a Minesweeper
clone from the Chrome team that ran its game logic in a worker. A 40 x 40 grid is about
**134 KiB** as JSON, and the first reveal can produce a patch of about **70 KiB**. That is why
the game sends patches rather than whole boards, and why the 100 KiB budget in 6.2 is a real
design limit.

---

## 8. Tradeoffs

| Dimension | Stay on main thread, chunked | Dedicated worker | Worker pool | `SharedArrayBuffer` |
|-----------|-----------------------------|------------------|-------------|---------------------|
| DOM access | yes | no | no | no |
| Parallelism | none | 1 extra core | N extra cores | N cores, zero-copy |
| Per-message cost | none | clone or transfer | clone or transfer | none after setup |
| Setup cost | none | one worker start | N worker starts | headers on every resource |
| Breaks third-party embeds | no | no | no | **yes**, under `require-corp` |
| Debugging | one stack | two threads | N threads | data races possible |

| Dimension | `SharedWorker` | Web Locks leader tab |
|-----------|---------------|----------------------|
| Survives the first tab closing | yes, while any tab is open | yes, the next tab takes the lock |
| Chrome for Android | from 148 only | yes |
| State during handover | kept in the worker | lost, the new leader reconnects |
| Lifetime tied to | any connected tab | the leader tab alone |
| Code | one extra file | about 15 lines in the page |

---

## 9. When to Use / When NOT to Use

**Use a dedicated worker when** a profile shows more than 50 ms of scripting in one function
and its input and output are compact: a buffer, a string, a few numbers. Parsing, search
indexing, diffing, compression, crypto, image decoding and WASM are the usual fits.

**Use a pool when** the jobs are independent and there are more of them than one worker can
finish in time: thumbnails, map tiles, per-file linting.

**Use `SharedArrayBuffer` when** you run WebAssembly threads (Emscripten pthreads, ffmpeg.wasm,
SQLite variants that need it) or exchange data at frame rate, and you control every embedded
resource.

**Use a `SharedWorker` or a leader tab when** a resource should exist once per user rather
than once per tab: a socket, a sync engine, a SQLite file, a rate-limited API client.

**Do NOT** use a worker to fix a profile dominated by `Layout`, `Recalculate Style` or `Paint`.
**Do NOT** post a large object graph every frame; transfer a buffer or send a patch. **Do NOT**
create a worker per task. **Do NOT** turn on COOP/COEP to fix a problem that a transferable
already solves, because the headers can break embeds, popups and ads for the whole site.

---

## 10. Common Pitfalls

### Pitfall 1: the worker that made INP worse

A team moved an order-book merge into a worker and INP at p75 rose from 240 ms to 310 ms. The
merge had cost 30 ms. The worker posted the merged book back as 4,000 row objects 20 times a
second, and the main thread spent more time deserializing than it had spent merging.

```js
// BROKEN: a fresh object graph every update. The main thread pays the deserialize.
self.onmessage = ({ data }) => {
  book = merge(book, data);
  self.postMessage(book.rows);                // 4,000 objects, 20 times a second
};

// FIX: typed columns in a buffer, transferred. The page reads Float64Array views.
self.onmessage = ({ data }) => {
  book = merge(book, data);
  const buf = new ArrayBuffer(book.rows.length * 16);
  const cols = new Float64Array(buf);
  book.rows.forEach((r, i) => { cols[2 * i] = r.px; cols[2 * i + 1] = r.qty; });
  self.postMessage({ buf, n: book.rows.length }, [buf]);   // constant-time handover
};
```

Receive cost dropped below 1 ms per message and INP at p75 fell to 160 ms. The profile showed
the cause from the start: the gap before each `message` handler on the main thread was longer
than the merge itself had been.

### Pitfall 2: a worker per request

```js
// BROKEN: each keystroke starts a worker, loads a 400 KB index into it, and kills it.
input.oninput = async () => {
  const w = new Worker(new URL("./search.worker.js", import.meta.url), { type: "module" });
  w.postMessage({ q: input.value });
  render(await once(w, "message"));
  w.terminate();
};

// FIX: one long-lived worker, index loaded once, stale replies dropped by id.
const w = new Worker(new URL("./search.worker.js", import.meta.url), { type: "module" });
let seq = 0;
w.onmessage = ({ data }) => { if (data.id === seq) render(data.hits); };
input.oninput = () => w.postMessage({ id: ++seq, q: input.value });
```

The broken form paid worker start-up, a module fetch and an index build on every keystroke,
and with fast typing several workers ran at once. The fix pays them once at page load.

### Pitfall 3: `SharedArrayBuffer` worked in staging and was undefined in production

Staging served the app from one origin with COOP and COEP set. Production put the HTML behind a
CDN rule that dropped unknown response headers, so `crossOriginIsolated` was `false` and
`typeof SharedArrayBuffer` was `"undefined"`. The WASM build used pthreads and failed at start
with no clear error. A second outage followed when the headers were fixed: COEP
`require-corp` blocked a marketing pixel and an embedded video player with no CORP header, and
both went blank.

```js
// FIX: check at start, fall back, and report it.
if (!self.crossOriginIsolated) {
  telemetry("coi-missing", { coop: true });
  loadSingleThreadedBuild();                  // a non-threaded WASM build ships alongside
} else {
  loadThreadedBuild();
}
```

Ship COEP `credentialless` where Chromium and Firefox are the audience, add a header check to
the deploy smoke test, and keep a single-threaded build for Safari pages with third-party
content.

### Pitfall 4: two tabs, one OPFS file

Two tabs each opened a `FileSystemSyncAccessHandle` on the same SQLite file. The second call
threw `NoModificationAllowedError` because a sync handle is exclusive. The first fix, retrying
until the handle was free, let both tabs write in turns with separate page caches, and the
database corrupted. The working fix is one writer per origin: a leader tab or a `SharedWorker`
owns the file and every other tab sends queries to it, which is the design Notion shipped.

---

## 11. Technologies & Tools

| Tool | Role | Relevance |
|------|------|-----------|
| Web Workers | Browser API | dedicated and module workers, `postMessage`, transfer |
| SharedWorker | Browser API | one instance for all same-origin tabs |
| Web Locks API | Browser API | `navigator.locks`, leader election, tab liveness |
| BroadcastChannel | Browser API | fan-out from a leader tab to followers |
| OffscreenCanvas | Browser API | canvas and WebGL drawing in a worker |
| Comlink | Library | RPC over `postMessage` through an ES `Proxy`, version 4.4.2 |
| workerpool | Library | task pool for browser and Node, version 10.0.3 |
| Partytown | Library | third-party scripts in a worker, version 0.10.3 |
| SQLite Wasm | Library | `@sqlite.org/sqlite-wasm` 3.54.1, OPFS-backed SQLite in a worker |
| Chrome DevTools | Profiler | one track per worker, clone time around each message |

---

## 12. Interview Questions with Answers

**Q: You moved a slow function into a Web Worker and the page got slower. What went wrong?**
**Short:** The result crossed back as a large object graph, so the main thread paid a structured clone deserialize that cost more than the work the worker saved.

`postMessage` copies by default: the sender serializes and the receiver deserializes. On Node
26.13, cloning 100,000 small objects took 50-82 ms, while the same rows as two typed arrays
took 0.27 ms. In the Performance panel, look at the time before each `message` handler runs. Fix it by
sending typed columns in a transferred `ArrayBuffer`, or a patch instead of the whole state.

**Q: What is the difference between structured clone and transfer in postMessage?**
**Short:** A clone copies the data and both sides keep a copy, while a transfer moves ownership of a buffer in constant time and leaves the sender's handle detached.

Clone cost grows with the object graph: 8 ms for a 64 MB buffer and 50-82 ms for 100,000
objects in the 5.3 measurement. A transfer of the same 64 MB buffer took 0.04 ms. Only
transferable types qualify: `ArrayBuffer`, `MessagePort`, `ImageBitmap`, `OffscreenCanvas`,
`VideoFrame`, `AudioData` and streams. Use transfer for anything over about 100 KiB.

**Q: After postMessage, your ArrayBuffer has byteLength 0. Why?**
**Short:** The buffer was in the transfer list, so ownership moved to the worker and the sending side's buffer was detached, which reads as zero length.

A detached buffer cannot be read or written, and any typed array view on it reports length 0.
This is by design: the bytes now belong to the receiver. If you still need the data, either
clone it (accepting the copy), have the worker transfer it back when done, or use two buffers
and swap them each round.

**Q: Why is SharedArrayBuffer undefined on your production site?**
**Short:** The page is not cross-origin isolated, because COOP same-origin and COEP require-corp or credentialless are missing from the document response.

Browsers expose `SharedArrayBuffer` only when `self.crossOriginIsolated` is `true`, because a
shared counter in a worker is a high-resolution timer that Spectre-class attacks can use. A
CDN or proxy that strips the headers, or a page served without them, turns isolation off. Check
`crossOriginIsolated` at start and ship a fallback path.

**Q: Why does sending a typed array subarray to a worker detach more than you sent?**
**Short:** You can only transfer the underlying ArrayBuffer, and a subarray shares its parent's buffer, so the whole parent buffer moves and every view on it is detached.

`new Float64Array(1e6).subarray(0, 1000)` is an 8 KB view of an 8 MB buffer. Putting
`view.buffer` in the transfer list moves all 8 MB. The parent array on the sender reports
length 0 after the send. Copy the slice into its own buffer first with `slice()`, or design the
data so that each message owns a separate buffer.

**Q: Why does Atomics.wait throw on the main thread, and what do you use instead?**
**Short:** The main thread is not allowed to block, so browsers throw a TypeError from Atomics.wait there, and Atomics.waitAsync gives the same wake-up as a promise.

A blocked main thread cannot render or handle input, so the spec lets the host forbid blocking
on that agent. `Atomics.waitAsync(view, index, expected, timeout)` returns
`{ async, value }`, where `value` is a promise of `"ok"` or `"timed-out"`. It is in Chrome 90,
Safari 16.4 and Firefox 145. Blocking `Atomics.wait` stays legal inside workers.

**Q: What can you not send through postMessage?**
**Short:** Functions and DOM nodes throw a DataCloneError, and class instances arrive as plain objects with their prototype and methods gone.

Getters are run once and their values copied, properties keyed by a `Symbol` are dropped, and
a `RegExp`'s `lastIndex` resets. Errors, `Map`, `Set`, `Date`, `Blob` and cyclic graphs do
clone. Send data, not behaviour: post plain records and rebuild the class on the other side, or
use Comlink's `proxy()` to pass a callable reference by port.

**Q: How many workers should a pool have?**
**Short:** About the logical core count minus one, capped at a small number, because more workers than cores adds heaps and context switches without adding throughput.

`navigator.hardwareConcurrency` reports logical cores. The main thread and compositor need one.
Phones report 8 cores with several slow efficiency cores and throttle under sustained load, so
a cap of 3-4 is common. Measure throughput while you raise the count, and stop when it
flattens.

**Q: Why is creating a new worker for each task a mistake?**
**Short:** Each worker pays a script fetch, parse and evaluate plus a fresh heap before it does any work, so per-task workers spend most of their time starting up.

Mozilla measured about 40 ms to instantiate a worker on 2015 Firefox OS hardware, against a
0.5 ms message round trip once it ran. Any state the worker builds, such as a search index,
is rebuilt each time. Create workers at load, keep them, and drop stale replies by request id.

**Q: How do you keep one WebSocket for a user who has many tabs open?**
**Short:** Elect one owner per origin, either a SharedWorker that holds the socket or a leader tab chosen with Web Locks, and fan messages out to the other tabs.

A `SharedWorker` keeps the socket in one place, with each tab connected by a `MessagePort`. Web
Locks plus `BroadcastChannel` works everywhere, including Android Chrome before 148: the tab
that holds the lock opens the socket and broadcasts. Sends from other tabs must go through the
owner. The win is one connection per user instead of one per tab.

**Q: How does Web Locks implement leader election, and what happens when the leader closes?**
**Short:** The leader holds an exclusive lock for its whole life with a never-settling promise, and when its tab closes the browser frees the lock and grants it to the next waiting tab.

`navigator.locks.request("leader", () => new Promise(() => {}))` queues every tab. Only one
callback runs at a time. There is no heartbeat, timeout or split brain to handle because the
browser owns the lock table. The caveat is that the leader is a normal tab, so its timers are
throttled when hidden, and its work should be driven by socket events.

**Q: What does OffscreenCanvas move off the main thread, and what stays?**
**Short:** Drawing and frame presentation move to the worker, while input events, hit testing, CSS sizing and any DOM overlays stay on the main thread.

`transferControlToOffscreen()` hands the element's drawing surface to a worker, which draws
with a 2D or WebGL context and paces with `requestAnimationFrame` in the worker. The chart keeps
animating while the main thread is busy. Forward pointer positions and resizes as messages. It
is in Chrome 69, Firefox 105 and Safari 16.4, with WebGL in Safari 17.

**Q: What is the difference between COEP require-corp and COEP credentialless?**
**Short:** Under require-corp a cross-origin no-cors resource loads only if it sends a CORP header, while credentialless loads it without cookies and needs no header.

Both enable cross-origin isolation together with COOP `same-origin`. `credentialless` is
easier for pages with third-party images and scripts, because few vendors send CORP. It is in
Chrome 96 and Firefox 119 but not in Safari. For Safari, use `require-corp` with successful CORS loads or CORP for cross-origin `no-cors` loads.

**Q: What is the difference between a dedicated worker, a shared worker and a service worker?**
**Short:** A dedicated worker serves one page, a shared worker serves every same-origin tab that connects to it, and a service worker is a network proxy the browser starts and stops at will.

Dedicated workers live until terminated or the page goes. A shared worker lives while any
connected document is open. A service worker has no guaranteed lifetime and is often stopped
after about 30 seconds idle, so it is wrong for long computation. Use the first for compute,
the second for one-per-user resources, the third for fetch handling.

**Q: Why must threads use Atomics instead of plain reads and writes on a SharedArrayBuffer?**
**Short:** Plain accesses have no cross-thread ordering, so another thread can see a ready flag before the data it guards, while Atomics operations are sequentially consistent.

Compilers and CPUs reorder ordinary memory operations when a single thread cannot tell. A
second thread can tell. Write the data, then `Atomics.store` the flag, then `Atomics.notify`.
The reader `Atomics.load`s the flag before it reads the data. Wrap the pattern in a small
queue or mutex rather than writing it in many places.

**Q: How does Partytown let worker code call the DOM synchronously?**
**Short:** It proxies each DOM call to the main thread and blocks the worker until the answer returns, using either a service-worker-answered synchronous XHR or Atomics.wait.

Third-party scripts expect `document.cookie` to return a value at once, not a promise. With
cross-origin isolation, Partytown uses `Atomics.store`, `postMessage` and `Atomics.wait`, which
its docs call roughly 10x faster. Without it, a synchronous XHR is intercepted by its service
worker. Every value must be serializable, and scripts move only when marked.

**Q: When does a SharedWorker stop, and how does it know a tab has closed?**
**Short:** It stops after the last connected document goes, and because a MessagePort has no close event it learns of a closed tab from a per-tab Web Lock that the browser frees.

Each tab holds `navigator.locks.request("tab:" + id, ...)` forever. The worker requests the
same lock name and its callback runs only once the tab is gone, which is the signal to drop
the port. Without this, the worker posts to dead ports and leaks them. Chrome 148 added an
`extendedLifetime` option that keeps the worker alive for about 30 seconds after the last
document unloads.

**Q: How do you surface errors and cancel work in a worker?**
**Short:** Listen for error and messageerror on the Worker, forward unhandled rejections from inside the worker by message, and cancel with a message flag or terminate.

A top-level throw fires `error` on the `Worker` object, but an unhandled rejection fires only
inside the worker, so post it out. An `AbortSignal` cannot be posted. Send a cancel message and
check a flag between chunks, or `terminate()` and start a fresh worker when the job has no
chunk boundary. `terminate()` runs no cleanup and drops pending messages.

---

## 13. Best Practices

1. **Profile first.** Move work to a worker only when scripting, not layout or paint,
   dominates the long task.
2. **Measure the message, not just the work.** Time the `postMessage` call and the gap before
   the handler, and keep cloned payloads under 100 KiB, or 10 KiB at frame rate.
3. **Transfer buffers and send typed columns** instead of arrays of objects. Double-buffer
   when data flows every frame.
4. **Create workers once.** A fixed pool of `hardwareConcurrency - 1`, capped at 3-4 on phones.
5. **Check `crossOriginIsolated` at start** and ship a fallback path. Prefer COEP
   `credentialless` where the audience allows.
6. **One owner per user** for sockets, databases and sync: Web Locks leader by default,
   `SharedWorker` where supported and useful.
7. **Forward worker errors** and unhandled rejections to the page's telemetry, and give every
   long job a cancel message.
8. **Use `OffscreenCanvas` for charts and maps** that must keep animating while the main thread
   is busy, and forward input as messages.

---

## 14. Case Study

### A market terminal with a frozen chart and a socket per tab

A browser-based trading terminal shows a candlestick chart drawn on a canvas, an order book of
2,000 price levels, and a trades tape. It receives about 40 messages per second over one
WebSocket per tab. Traders keep 3 to 6 tabs open, one per instrument. Field data after a
release showed INP at p75 of **410 ms**, the chart visibly stopping during bursts, and the
server's connection count at **3.1 sockets per active user**.

The trace from a mid-tier laptop with 4x CPU throttling showed three costs on the main thread:
`JSON.parse` of each message at 2-4 ms, an order-book merge at 18-30 ms per burst, and chart
redraws at 12 ms each, often several per frame because each message triggered its own draw.

```js
// BROKEN: everything on the main thread, one socket per tab, one draw per message.
const ws = new WebSocket(FEED_URL);
ws.onmessage = (e) => {
  const msg = JSON.parse(e.data);             // 2-4 ms
  book = mergeBook(book, msg);                // 18-30 ms in a burst
  renderBook(book);
  drawChart(ctx, candles);                    // 12 ms, up to 6 times per frame
};
```

**Step 1, the first attempt.** The team moved parse and merge into a dedicated worker and
posted `book.rows` back after each message. INP rose to 470 ms. The worker posted up to 40 updates per second. Deserializing 2,000 row objects took 25 to 40 ms per post, so arriving work could exceed the main thread's capacity.

**Step 2, typed columns and transfer.** The worker writes price and size into a
`Float64Array`, transfers its buffer, and coalesces: it posts at most once per animation frame
using `requestAnimationFrame` inside the worker.

```js
// FIX: book.worker.js. One post per frame, a transferred buffer, no object graph.
let book = emptyBook();
let dirty = false;
self.onmessage = ({ data }) => { book = mergeBook(book, JSON.parse(data)); dirty = true; };
function frame() {
  if (dirty) {
    const buf = new ArrayBuffer(book.levels * 16);
    const cols = new Float64Array(buf);
    for (let i = 0; i < book.levels; i++) { cols[2 * i] = book.px[i]; cols[2 * i + 1] = book.qty[i]; }
    self.postMessage({ buf, n: book.levels }, [buf]);
    dirty = false;
  }
  self.requestAnimationFrame(frame);
}
self.requestAnimationFrame(frame);
```

The main thread's receive cost fell below 1 ms per frame.

**Step 3, the chart in a worker.** The candlestick canvas moved to a second worker through
`transferControlToOffscreen()`. Pointer positions for the crosshair are forwarded as messages.
The chart kept drawing at the display rate through main-thread bursts.

**Step 4, one socket per user.** A Web Locks leader tab owns the socket and rebroadcasts raw
frames on a `BroadcastChannel`. The leader's main thread receives each socket message and broadcasts it. Each book worker receives the broadcast directly. Desktop
Chrome, Firefox and Safari users could have used a `SharedWorker`, but Android Chrome before 148
could not, and one code path was simpler.

**Outcome after 21 days.** INP at p75 fell from 410 ms to **130 ms**. The longest main-thread
task during a burst fell from 64 ms to 14 ms. Server connections fell from 3.1 to **1.0 per
active user**, and the feed's fan-out bill fell by the same ratio. Total CPU time per tab rose
slightly, because the worker copies into typed arrays that the old code did not need.

**The lesson.** The first worker failed for the reason most first workers fail: the message
cost more than the work. Moving computation is half of the design. The other half is the shape
of what crosses the boundary, how often it crosses, and how many copies of the whole system
the user's tabs are running.
