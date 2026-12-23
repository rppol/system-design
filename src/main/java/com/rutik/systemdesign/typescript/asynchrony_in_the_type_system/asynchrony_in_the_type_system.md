# Asynchrony in the Type System

---

## 1. Concept Overview

Asynchronous code produces values later. TypeScript describes those values with a small set of
library types and checker rules, and the rules are spread across features that other modules
teach for other reasons: variance in
[Generics and Type Parameters](../generics_and_type_parameters/generics_and_type_parameters.md),
discriminated unions in
[Unions, Narrowing and Exhaustiveness](../unions_narrowing_and_exhaustiveness/unions_narrowing_and_exhaustiveness.md),
recursive conditional types in
[Conditional and Mapped Types](../conditional_and_mapped_types/conditional_and_mapped_types.md),
and `using` in
[Classes, Decorators and Resource Management](../classes_decorators_and_resource_management/classes_decorators_and_resource_management.md).
This module puts them in one place, because async bugs come from the seams between them.

| Type or rule | What it models | The trap |
|--------------|----------------|----------|
| `Promise<T>` | One value of type `T`, later | It has no error type parameter. A rejection is `any` |
| `Awaited<T>` | What `await` produces from `T` | It unwraps any object with a callable `then`, not only `Promise` |
| `PromiseLike<T>` | A thenable: only `then` | No `catch`, no `finally` |
| `Promise.all` / `allSettled` | Many values, later | A tuple only when the argument is a tuple |
| `AbortSignal` | A request to stop | `reason` is typed `any` |
| `AsyncGenerator<T, TReturn, TNext>` | A stream of `T`, a final `TReturn`, inputs of `TNext` | `for await` always sends `undefined` |
| `() => void` callback | "I ignore your return value" | A function returning a `Promise` is assignable, so the rejection is lost |
| `await using` `[5.2]` | Async cleanup at scope exit | Disposers run one at a time, in reverse order |

The target is **TypeScript 7.1** (2026-12-17, on the native Go compiler from 7.0). Every error message quoted below
comes from the native `tsc` under `strict`. The event loop and the microtask queue are runtime topics; they
belong to
[The Event Loop and Scheduling](../../frontend_platform/the_event_loop_and_scheduling/the_event_loop_and_scheduling.md).

---

## 2. Intuition

> A `Promise<T>` is a typed receipt for a value. The type tells you what you collect when it
> succeeds, and tells you nothing about why it might fail.

**Mental model.** Split every async value into three channels. The **success channel** carries
`T` and is fully typed. The **failure channel** carries an untyped reason. The **control
channel** carries cancellation (`AbortSignal`) and cleanup (`await using`), and the type system
sees it only if you pass it explicitly. Most async bugs in TypeScript code are a value that
went down the failure or control channel while the types watched only the success channel.

**Why it matters.** The compiler catches a wrong `T` every time. It does not catch a promise
that nobody awaits, a rejection passed to a callback that returns `void`, or a timeout that
fires after the caller gave up. Those are the production incidents: a silent dropped write, an
unhandled rejection that crashes a Node process, a request that keeps a connection open after
the user left.

**Key insight.** The type system models async **values** well and async **control flow**
poorly. Know which questions the checker answers (what type does this resolve to) and which it
leaves to lint rules and to you (was it awaited, can it be cancelled, what does it reject with).

---

## 3. Core Principles

1. **`Promise<T>` is covariant in `T`.** A `Promise<"a">` is a `Promise<string>`. This is safe
   because a promise is read-only.
2. **`await` unwraps recursively.** `Awaited<Promise<Promise<number>>>` is `number`, because the
   runtime flattens nested thenables too.
3. **Rejections are untyped.** `PromiseRejectedResult.reason` is `any`, `.catch` callbacks
   receive `any`, and a `catch (e)` binding is `unknown` under `strict`.
4. **An `async` function always returns the global `Promise`.** Annotate it `Promise<T>` or let
   the checker infer it. Any other annotation is error `TS1064`.
5. **Tuple in, tuple out.** `Promise.all` and `allSettled` keep per-position types only for an
   array literal or a `readonly` tuple.
6. **`void` means "ignored", not "nothing".** A callback typed `() => void` accepts an async
   function, and whatever it returns is thrown away, rejections included.
7. **Cancellation is a parameter.** No type tracks whether a function honors an `AbortSignal`.
   Put `signal` in the signature and pass it down.
8. **Name all three generator parameters.** `AsyncGenerator` defaults `TReturn` and `TNext` to
   `any`, which turns two checks off.

---

## 4. Types / Architectures / Strategies

### 4.1 Promise-shaped types

| Type | Members | Use for |
|------|---------|---------|
| `Promise<T>` | `then`, `catch`, `finally` | Return types of your own async functions |
| `PromiseLike<T>` | `then` only | Parameters that accept any thenable |
| `Awaited<T>` | A type, not an object | The result of `await` on a generic `T` |
| `PromiseWithResolvers<T>` | `promise`, `resolve`, `reject` | `Promise.withResolvers<T>()` (ES2024 lib) |
| `PromiseSettledResult<T>` | `{ status: "fulfilled"; value: T } \| { status: "rejected"; reason: any }` | Results of `allSettled` |

### 4.2 Combinators and their result types

| Call | Result type (argument is a tuple `[A, B]`) | Rejects when |
|------|---------------------------------------------|--------------|
| `Promise.all` | `Promise<[Awaited<A>, Awaited<B>]>` | The first input rejects |
| `Promise.allSettled` | `Promise<[PromiseSettledResult<Awaited<A>>, PromiseSettledResult<Awaited<B>>]>` | Never |
| `Promise.race` | `Promise<Awaited<A \| B>>` | The first input to settle rejects |
| `Promise.any` | `Promise<Awaited<A \| B>>` | All inputs reject, with an `AggregateError` |
| `Promise.try(fn)` | `Promise<Awaited<ReturnType<fn>>>` | `fn` throws or returns a rejected promise (ES2025 lib) |

### 4.3 Async iteration types

| Type | Defaults | Meaning |
|------|----------|---------|
| `AsyncIterable<T>` | `TReturn = any`, `TNext = any` | Has `[Symbol.asyncIterator]()` |
| `AsyncIterator<T, TReturn, TNext>` | `any`, `any` | `next(...[value]: [] \| [TNext])` returns `Promise<IteratorResult<T, TReturn>>` |
| `AsyncIteratorObject<T, TReturn, TNext>` | `unknown`, `unknown` | Built-in async iterators, with `[Symbol.asyncDispose]` under `esnext` lib |
| `AsyncGenerator<T, TReturn, TNext>` | `T = unknown`, `any`, `any` | What an `async function*` returns |

### 4.4 Cancellation members on `AbortSignal`

| Member | Type | Note |
|--------|------|------|
| `aborted` | `boolean` | Read it in loops |
| `reason` | `any` | Default is a `DOMException` named `AbortError` |
| `throwIfAborted()` | `void` | Throws `reason` if aborted |
| `AbortSignal.timeout(ms)` | `AbortSignal` | Aborts with a `DOMException` named `TimeoutError` |
| `AbortSignal.any(signals)` | `AbortSignal` | Aborts when any input aborts |

---

## 5. Architecture Diagrams

### How `Awaited<T>` decides

```mermaid
flowchart LR
    classDef src  fill:#2c313a,stroke:#61afef,color:#abb2bf
    classDef step fill:#2c313a,stroke:#c678dd,color:#abb2bf
    classDef ok   fill:#2c313a,stroke:#98c379,color:#abb2bf
    classDef bad  fill:#2c313a,stroke:#e06c75,color:#abb2bf
    t(["Awaited of T"]) --> nul("T is null<br/>or undefined?")
    nul --> y0("yes") --> keep0(["T"])
    nul --> n0("no") --> obj("object with a<br/>callable then?")
    obj --> n1("no") --> keep1(["T, as is"])
    obj --> y1("yes") --> cb("first parameter of<br/>then is callable?")
    cb --> y2("yes, value V") --> rec(["Awaited of V,<br/>recursively"])
    cb --> n2("no") --> nev(["never"])
    class t src
    class nul,obj,cb,y0,n0,n1,y1,y2,n2 step
    class keep0,keep1,rec ok
    class nev step
```

This is the lib definition in `lib.es5.d.ts`. Any thenable unwraps, which is why the type is not called `UnwrapPromise`.

### Where a `void` callback loses a rejection

```mermaid
flowchart LR
    classDef src  fill:#2c313a,stroke:#61afef,color:#abb2bf
    classDef step fill:#2c313a,stroke:#c678dd,color:#abb2bf
    classDef bad  fill:#2c313a,stroke:#e06c75,color:#abb2bf
    fn(["async handler<br/>returns a Promise"]) --> asg("assigned to a<br/>void callback slot")
    asg --> cl("caller runs it,<br/>ignores the result")
    cl --> rej("the Promise<br/>rejects later")
    rej --> lost(["no await, no catch:<br/>unhandled rejection"])
    class fn src
    class asg,cl,rej step
    class lost bad
```

Every box passes the type-check. Only `no-misused-promises` with `checksVoidReturn` flags the second box.

### The async generator protocol

```mermaid
sequenceDiagram
    participant C as Consumer
    participant G as async generator
    C->>G: next() first call, no value
    G-->>C: value T, done false
    C->>G: next(v) with v of type TNext
    Note over G: v becomes the result of yield
    G-->>C: value T, done false
    C->>G: next(v)
    G-->>C: value TReturn, done true
    Note over C: for await sends undefined every time
```

`for await` calls `next()` with no argument, so a generator whose `TNext` excludes `undefined` cannot be iterated that way (error `TS2763`).

### `await using` disposal order

```mermaid
stateDiagram-v2
    classDef step fill:#2c313a,stroke:#c678dd,color:#abb2bf
    classDef ok   fill:#2c313a,stroke:#98c379,color:#abb2bf
    [*] --> Acquire
    Acquire: await using db,<br/>then await using cache
    Acquire --> Body: the block runs
    Body --> DisposeCache: scope exit
    DisposeCache: await cache asyncDispose
    DisposeCache --> DisposeDb: settled
    DisposeDb: await db asyncDispose
    DisposeDb --> [*]: then the caller resumes
    class Acquire,Body,DisposeCache step
    class DisposeDb ok
```

Measured on Node 26: `body`, `start cache`, `end cache`, `start db`, `end db`, then the caller. The disposers never overlap.

### Composing cancellation

```mermaid
flowchart LR
    classDef src  fill:#2c313a,stroke:#61afef,color:#abb2bf
    classDef step fill:#2c313a,stroke:#c678dd,color:#abb2bf
    classDef ok   fill:#2c313a,stroke:#98c379,color:#abb2bf
    req(["request signal:<br/>client disconnected"]) --> anyS("AbortSignal.any")
    tmo(["AbortSignal.timeout<br/>5000 ms"]) --> anyS
    anyS --> f1("fetch with signal")
    anyS --> f2("db query with signal")
    f1 --> out(["first abort wins,<br/>reason tells which"])
    f2 --> out
    class req,tmo src
    class anyS,f1,f2 step
    class out ok
```

The reason names the cause: `AbortError` from the client, `TimeoutError` from the timer. Both arrive as `any`.

---

## 6. How It Works - Detailed Mechanics

### 6.1 `Promise<T>` variance and async return types

```ts
declare let literal: Promise<"a">;
let wide: Promise<string> = literal;   // OK: covariant
let narrow: Promise<"a"> = wide;
// error TS2322: Type 'Promise<string>' is not assignable to type 'Promise<"a">'.
//   Type 'string' is not assignable to type '"a"'.
```

Covariance is sound here because nothing can write into a promise after creation. Compare
arrays: `string[]` is also covariant in TypeScript, and that one is unsound, because you can
push a `number` through a `(string | number)[]` alias.

An `async` function's return type is always the global `Promise`:

```ts
async function count(): number { return 1; }
// error TS1064: The return type of an async function or method must be the global Promise<T> type.
//   Did you mean to write 'Promise<number>'?

async function code() { return 1 as const; }    // inferred Promise<1>
async function fail(msg: string): Promise<never> { throw new Error(msg); }
async function parse(x: number) { if (x > 0) return x; return fail("negative"); } // Promise<number>
```

`Promise<never>` is the honest type for a function that always rejects, and it disappears from
unions, so `parse` stays `Promise<number>`. A non-async function that returns `getUser()` where
`number` is declared gets the plain
`Type 'Promise<{ id: string; }>' is not assignable to type 'number'.` The checker never inserts
an `await` for you.

### 6.2 `Awaited`, thenables and `PromiseLike`

```ts
type A = Awaited<Promise<Promise<number>>>;                     // number
type B = Awaited<{ then(cb: (v: string) => void): void }>;      // string: any thenable unwraps
type C = Awaited<number>;                                       // number: non-thenables pass through
```

`Awaited` exists because `Promise<Promise<T>>` cannot exist at runtime: `resolve(p)` with a
thenable `p` adopts its state. Generic code that returns `T` from an `await` should return
`Promise<Awaited<T>>`, which is exactly what the lib does for `Promise.all` and `Promise.try`.

Accept `PromiseLike<T>` in parameters and return `Promise<T>`. A thenable from an old library
or an ORM query builder has `then` and nothing else:

```ts
const q: PromiseLike<number> = Promise.resolve(1);
q.catch(() => 0);
// error TS2339: Property 'catch' does not exist on type 'PromiseLike<number>'.
const safe = Promise.resolve(q).catch(() => 0);   // Promise<number>: wrap it once at the boundary
```

### 6.3 `Promise.all` and `allSettled` inference

The lib signature is the reason a tuple comes out:

```ts
all<T extends readonly unknown[] | []>(values: T): Promise<{ -readonly [P in keyof T]: Awaited<T[P]> }>;
```

The `| []` in the constraint is a hint that makes the checker infer an array literal argument
as a tuple. The mapped type then awaits each position.

```ts
const [user, orders] = await Promise.all([getUser(), getOrders()]);  // { id: string }, number[]

const ps = [getUser(), getOrders()];          // (Promise<{ id: string }> | Promise<number[]>)[]
const [u2, o2] = await Promise.all(ps);       // o2: number[] | { id: string }  tuple lost

const ps3 = [getUser(), getOrders()] as const;
const [u3, o3] = await Promise.all(ps3);      // o3: number[]  tuple kept
```

A variable holding an array literal widens to an array before `all` sees it. Inline the
literal or add `as const`.

`allSettled` returns a discriminated union per position. The `value` property exists only on
the fulfilled member:

```ts
const results = await Promise.allSettled([getUser(), getOrders()]);
results[0].value;
// error TS2339: Property 'value' does not exist on type 'PromiseSettledResult<{ id: string; }>'.
//   Property 'value' does not exist on type 'PromiseRejectedResult'.

if (results[1].status === "fulfilled") results[1].value;  // number[]
else results[1].reason;                                    // any
const values = results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
```

### 6.4 Rejections have no type

`Promise<T>` has one type parameter. There is no `Promise<T, E>`, because any `throw` anywhere
in the chain, from any depth, can reject it, and the checker does not track exceptions.

| Where the error appears | Its type |
|-------------------------|----------|
| `catch (e)` under `strict` (`useUnknownInCatchVariables`) | `unknown` |
| `.catch((e) => ...)` callback | `any` |
| `.then(ok, (e) => ...)` second callback | `any` |
| `PromiseRejectedResult.reason` | `any` |
| `AbortSignal.reason` | `any` |

The `any` in callback positions is the leak. typescript-eslint's
`use-unknown-in-catch-callback-variable` forces `(e: unknown)`, `prefer-promise-reject-errors`
requires an `Error` in `reject(...)`, and `only-throw-error` does the same for `throw`. When a
caller must branch on the failure, return it as a value instead:

```ts
type Result<T, E = Error> = { ok: true; value: T } | { ok: false; error: E };

async function settle<T>(p: PromiseLike<T>): Promise<Result<T, unknown>> {
  try { return { ok: true, value: await p }; }
  catch (error) { return { ok: false, error }; }
}
```

The error is still `unknown` inside, but now the caller must check `ok` before it can read a
value, and the type system enforces that check.

### 6.5 `void`-returning callbacks and the lost promise

A function type that returns `void` accepts a function that returns anything. That rule makes
`arr.forEach((x) => list.push(x))` legal, since `push` returns a number. It also makes this
legal:

```ts
items.forEach(async (id) => { await save(id); });   // compiles: forEach does not await
const cb: () => void = async () => 1;               // compiles
items.filter(async (i) => i.length > 3);            // compiles, and keeps every item: a Promise is truthy

function run(cb: () => void) { const r = cb(); r.then; }
// error TS2339: Property 'then' does not exist on type 'void'.
```

The last line shows the other half: inside `run`, the return value is typed `void`, so the
caller has no typed way to await it even when it is a promise. `forEach` returns before any
`save` finishes, and a rejection from `save` becomes an unhandled rejection. Node's default
`--unhandled-rejections=throw` turns that into a process crash.

The compiler has no option for this. typescript-eslint's `no-misused-promises` flags a
promise-returning function in a `void` slot, with `checksVoidReturn` sub-options `arguments`,
`attributes`, `inheritedMethods`, `properties`, `returns` and `variables`. Its sibling
`no-floating-promises` flags a promise expression statement that is neither awaited nor
handled (`void p` marks a deliberate fire-and-forget, controlled by `ignoreVoid`). Both need
type information, so both run on `tsc6` by default with native `tsc` in the build.

```ts
for (const id of items) await save(id);               // sequential
await Promise.all(items.map((id) => save(id)));      // concurrent, first failure rejects
```

### 6.6 Typed cancellation with `AbortSignal`

```ts
async function load(url: string, outer: AbortSignal): Promise<unknown> {
  const signal = AbortSignal.any([outer, AbortSignal.timeout(5_000)]);
  try {
    const res = await fetch(url, { signal });
    return await res.json();
  } catch (err) {
    if (err instanceof DOMException && err.name === "TimeoutError") return null;
    throw err;   // AbortError from the outer signal propagates
  }
}
```

The `return await` matters: without `await`, a rejection of `res.json()` leaves the function
after the `try` block has exited, and the `catch` never runs. typescript-eslint's
`return-await` (default `"in-try-catch"`) enforces this.

`signal.reason` is `any`, so `const why: number = controller.signal.reason` compiles. Narrow it
with `instanceof` like any `unknown`. A function you write that does async work takes the
signal as a parameter and checks it at each await point:

```ts
function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    signal?.throwIfAborted();
    const t = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => { clearTimeout(t); reject(signal.reason); }, { once: true });
  });
}
```

No type says "this function honors cancellation". A `signal?: AbortSignal` parameter that the
body ignores type-checks perfectly, so review it like a resource leak.

### 6.7 `AsyncGenerator<T, TReturn, TNext>`

```ts
type Page<T> = { items: T[]; next: string | null };

async function* paginate<T>(signal: AbortSignal): AsyncGenerator<T, number, undefined> {
  let cursor: string | null = null;
  let pages = 0;
  do {
    const page: Page<T> = await getPage<T>(cursor, signal);
    pages++;
    yield* page.items;          // each item is one T
    cursor = page.next;
  } while (cursor !== null);
  return pages;                 // TReturn: visible only through next()
}

for await (const user of paginate<User>(signal)) render(user);   // user: User

const it = paginate<string>(signal);
let r = await it.next();
while (!r.done) r = await it.next();
const pageCount: number = r.value;   // done: true narrows value to TReturn
```

Two rules come from the parameters:

- **`TReturn` never reaches `for await`.** The loop drops the final value. Read it through
  `next()` after `done` is `true`, which narrows `value` from `T | TReturn` to `TReturn`.
- **`TNext` must include `undefined` for `for await` to work.** With
  `AsyncGenerator<number, string, boolean>`, a `for await` loop is
  `error TS2763: Cannot iterate value because the 'next' method of its iterator expects type 'boolean', but for-of will always send 'undefined'.`

Leaving the parameters off gives `AsyncGenerator<T, any, any>`: the return value is `any` and
any `next(x)` argument is accepted. `Array.fromAsync(paginate(signal))` collects a stream into
`Promise<T[]>`. It is part of ECMAScript 2026, so it needs `lib: ["es2026"]` `[7.1]` or later.

### 6.8 `await using` and asynchronous disposal `[5.2]`

```ts
class Conn implements AsyncDisposable {
  async [Symbol.asyncDispose]() { await this.close(); }
}

async function job() {
  await using db = await Conn.open("db");
  await using cache = await Conn.open("cache");
  await work(db, cache);
}   // cache disposes and settles, then db disposes and settles, then job() resolves

function wrong() {
  using c = new Conn();
  // error TS2741: Property '[Symbol.dispose]' is missing in type 'Conn' but required in type 'Disposable'.
  //   This initializer has a '[Symbol.asyncDispose]()' method. Did you mean to use 'await using'?
}
```

`AsyncDisposable` requires `[Symbol.asyncDispose](): PromiseLike<void>`. `await using` also
accepts an object that has only `[Symbol.dispose]`, while plain `using` rejects an async-only
object, as shown. Disposal is sequential and reverse: the second resource's disposer settles
before the first one starts. For two independent pools that each take 2 seconds to drain, that
is 4 seconds at shutdown. When the order does not matter and the time does, dispose them
yourself with `Promise.all` in one `defer` on an `AsyncDisposableStack`.

### 6.9 `Promise.withResolvers` and `Promise.try`

```ts
const { promise, resolve, reject } = Promise.withResolvers<number>();   // ES2024 lib
resolve("x");
// error TS2345: Argument of type 'string' is not assignable to parameter of type 'number | PromiseLike<number>'.

const v = await Promise.try(() => JSON.parse(text) as Config);   // ES2025 lib: Promise<Config>
```

`withResolvers` replaces the `let resolve!: (v: T) => void` pattern and keeps `resolve` typed.
`Promise.try` runs a function that may throw synchronously and turns that throw into a
rejection, so one `catch` covers both paths.

---

## 7. Real-World Examples

**AWS SDK for JavaScript v3 paginators.** `paginateListObjectsV2(...)` returns a
`Paginator<ListObjectsV2CommandOutput>`, and `@smithy/types` defines
`type Paginator<T> = AsyncGenerator<T, undefined, unknown>`. All three parameters are named:
`TReturn` is `undefined` and `TNext` is `unknown`, so `for await` works and nobody reads a
meaningful return value.

```ts
import { S3Client, paginateListObjectsV2 } from "@aws-sdk/client-s3";

const client = new S3Client({});
let bytes = 0;
for await (const page of paginateListObjectsV2({ client }, { Bucket: "logs" })) {
  for (const obj of page.Contents ?? []) bytes += obj.Size ?? 0;
}
```

**Stripe's Node library** supports `for await (const customer of stripe.customers.list())`,
which hides cursor pagination behind the same async iteration protocol.

**Node's promise APIs.** `@types/node` types `setTimeout` from `node:timers/promises` as
`setTimeout<T = void>(delay?: number, value?: T, options?: TimerOptions): Promise<T>`, where
`TimerOptions` carries a `signal`. `fs/promises` `FileHandle` implements
`[Symbol.asyncDispose]`, so `await using fh = await open(path)` closes the file on every exit
path.

**`fetch`** takes `{ signal }` and rejects with the signal's reason, which is why the
`TimeoutError` check in §6.6 works on Node 24 and 26 and in every current browser.

---

## 8. Tradeoffs

| Decision | Cheaper option | Costlier option | What the cost buys |
|----------|----------------|-----------------|--------------------|
| Many independent calls | `Promise.all` | `Promise.allSettled` + narrowing | Partial results when one input fails |
| Error reporting | `throw` and `catch (e: unknown)` | `Result<T, E>` return values | A failure the caller cannot forget to check |
| Parameter type | `Promise<T>` | `PromiseLike<T>` | Accepts thenables from other libraries |
| Generator typing | `AsyncGenerator<T>` | All three parameters | Typed return value and `next()` input |
| Cancellation | None | `signal` threaded through every layer | Stops work the caller no longer wants |
| Callback safety | Trust the reviewer | `no-misused-promises`, `no-floating-promises` | Type-aware lint time on `tsc6` |
| Cleanup | `try` / `finally` | `await using` | Reverse ordering, no forgotten `await` |

---

## 9. When to Use / When NOT to Use

```mermaid
flowchart LR
    classDef src  fill:#2c313a,stroke:#61afef,color:#abb2bf
    classDef step fill:#2c313a,stroke:#c678dd,color:#abb2bf
    classDef ok   fill:#2c313a,stroke:#98c379,color:#abb2bf
    q(["several async<br/>calls to combine"]) --> dep("does each need<br/>the previous result?")
    dep --> y("yes") --> seq(["sequential await"])
    dep --> n("no") --> part("are partial<br/>results useful?")
    part --> p1("yes") --> set(["allSettled,<br/>narrow on status"])
    part --> p2("no") --> first("need only<br/>the fastest?")
    first --> f1("yes, first success") --> anyP(["Promise.any"])
    first --> f2("no, all or nothing") --> all(["Promise.all,<br/>tuple literal"])
    class q src
    class dep,part,first,y,n,p1,p2,f1,f2 step
    class seq,set,anyP,all ok
```

**Use `allSettled` when** a dashboard should render the 9 widgets that loaded and an error for
the tenth. **Use an async generator when** the source is paged or unbounded and the consumer
may stop early. **Use `await using` when** a resource has an async close and more than one exit
path.

**Do NOT pass an `async` function to `forEach`, `filter`, `some` or an event emitter's `on`**
unless you handle the returned promise yourself. **Do NOT type a rejection** with a cast such as
`(e as ApiError)`: it compiles and lies. **Do NOT add a `signal` parameter** that the body
ignores; it reads as a guarantee. **Do NOT use `Promise.race` with a timeout promise for
cancellation**: the losing operation keeps running.

---

## 10. Common Pitfalls

### Pitfall 1: `forEach(async ...)` drops writes (BROKEN -> FIX)

```ts
// BROKEN: an order-import job
async function importOrders(rows: Row[]) {
  rows.forEach(async (row) => {
    await db.insert("orders", row);    // 3 of 12,000 inserts fail on a constraint
  });
  await markImported(rows.length);      // runs immediately, reports 12,000
}
// type-checks clean, then:
// [UnhandledPromiseRejection: ... duplicate key value violates unique constraint "orders_pkey"]
// and the Node process exits with code 1, after markImported already ran
```

`forEach`'s callback is `(value: Row, index: number, array: Row[]) => void`, so the async
function is assignable and its promise is discarded. The job reports success before any insert
finishes, and the first failure crashes the worker.

```ts
// FIX: own the promises, and decide what a partial failure means
async function importOrders(rows: Row[]) {
  const results = await Promise.allSettled(rows.map((row) => db.insert("orders", row)));
  const failed = results.flatMap((r, i) => (r.status === "rejected" ? [{ row: rows[i], reason: r.reason }] : []));
  await markImported(rows.length - failed.length);
  if (failed.length) await deadLetter(failed);
}
```

Turn on `@typescript-eslint/no-misused-promises` so the BROKEN form fails lint.

### Pitfall 2: `Promise.race` as a timeout

```ts
const timeout = new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timeout")), 2_000));
const user = await Promise.race([fetchUser(id), timeout]);   // type: User
```

The type is right and the behavior is wrong. When the timer wins, `fetchUser` keeps running and
holds its socket, and when `fetchUser` wins, the timer still fires and rejects a promise nobody
listens to. Pass `AbortSignal.timeout(2_000)` to `fetchUser` instead, so the work itself stops.

### Pitfall 3: `allSettled` results read without narrowing

A team replaced `Promise.all` with `allSettled` for resilience, then wrote
`results.map((r) => (r as PromiseFulfilledResult<Price>).value)`. The cast removed error
`TS2339`, and every rejected position became `undefined` in a price list, which rendered as
`$NaN`. Narrow on `status`, or filter with a type predicate
`(r): r is PromiseFulfilledResult<Price> => r.status === "fulfilled"`.

### Pitfall 4: a generator typed with defaults

`async function* lines(): AsyncGenerator<string>` leaves `TReturn` as `any`. A caller wrote
`const { value: total } = await gen.next()` after the loop, and `total` was `any`, passed into a
`number` field without a check. The real final value was `undefined`. Write
`AsyncGenerator<string, void, undefined>`, and the same code reports `void` where a `number` is
required.

---

## 11. Technologies & Tools

| Tool | Role | Relevance here |
|------|------|----------------|
| TypeScript | Compiler and checker (7.0) | `Awaited`, combinator types, `TS1064`, `TS2763` |
| typescript-eslint | Type-aware lint rules (8.77.0) | `no-floating-promises`, `no-misused-promises`, `return-await` |
| Node.js | Runtime (26 Current, 24 LTS) | `--unhandled-rejections=throw` default, `timers/promises`, `FileHandle` disposal |
| AWS SDK for JavaScript | Cloud client library (v3) | Paginators typed as `AsyncGenerator<T, undefined, unknown>` |
| Stripe Node library | Payments API client | `for await` over list endpoints |

---

## 12. Interview Questions with Answers

**Q: Why does `items.forEach(async (x) => { await save(x); })` type-check, and why is it a bug?**
**Short:** A callback slot typed to return void accepts any function, so the async callback's Promise is discarded, nothing waits for it, and its rejections go unhandled.

`forEach` returns before any `save` completes, so the next line sees unfinished work. A
rejection has no handler, and Node's default `--unhandled-rejections=throw` crashes the
process. The compiler has no flag for this. Use `for...of` with `await` for sequential work or
`Promise.all(items.map(...))` for concurrent work, and enable `no-misused-promises`.

**Q: What is the type of the error in a rejected promise?**
**Short:** It has no static type: Promise has only a success type parameter, so `.catch` callbacks and settled reasons are `any` and a strict catch binding is `unknown`.

Any `throw` at any depth can reject a promise, and TypeScript does not track exceptions, so
there is no `Promise<T, E>`. Treat every reason as `unknown` and narrow with `instanceof`. Use
`use-unknown-in-catch-callback-variable` to stop `any` leaking from `.catch`, and return a
`Result` union when callers must branch on the failure.

**Q: How does `Promise.all` return a tuple type, and when does it return an array type?**
**Short:** Its constraint `readonly unknown[] | []` makes the checker infer an inline array literal as a tuple, while a variable holding an array has already widened.

`await Promise.all([getUser(), getOrders()])` gives `[{ id: string }, number[]]`. Assign the
same literal to `ps` first and `Promise.all(ps)` gives `({ id: string } | number[])[]`.
Inline the literal or write `as const` on the variable to keep per-position types.

**Q: Why can't you read `.value` directly on an `allSettled` result?**
**Short:** Each position is a union of fulfilled and rejected members, and only the fulfilled member has `value`, so you must narrow on `status` first.

`results[0].value` is error `TS2339: Property 'value' does not exist on type
'PromiseSettledResult<...>'`. After `if (r.status === "fulfilled")`, `value` has the awaited
type. On the other branch `reason` is `any`. Never silence the error with a cast; a rejected
position then reads as `undefined`.

**Q: Is `Promise<T>` covariant, and why is that safe when covariant arrays are not?**
**Short:** Yes, a `Promise<"a">` is assignable to `Promise<string>`, and this is sound because a promise is read-only after creation so no wider value can be written in.

Arrays are covariant in TypeScript too, but a `string[]` seen as `(string | number)[]` can have
a number pushed into it. A promise has no setter and its `then` only produces values. The
reverse assignment, `Promise<string>` to `Promise<"a">`, fails with `TS2322`.

**Q: What does `Awaited<T>` do that a simple `T extends Promise<infer U> ? U : T` does not?**
**Short:** It unwraps any object with a callable `then` recursively, matching runtime `await`, and leaves non-thenables and null or undefined unchanged.

`Awaited<Promise<Promise<number>>>` is `number`, and a custom thenable unwraps to its callback's
value type. A `Promise`-only conditional misses thenables and stops after one level. Generic
async helpers should return `Promise<Awaited<T>>`, as the lib does for `Promise.all`.

**Q: Why should a parameter accept `PromiseLike<T>` instead of `Promise<T>`?**
**Short:** PromiseLike requires only a `then` method, so it accepts thenables from other libraries and older promise implementations that `Promise<T>` would reject.

Inside the function, `await` works on it the same way. It has no `catch` or `finally`
(`TS2339` if you call one), so wrap it with `Promise.resolve(x)` once if you need them. Return
`Promise<T>` from your own functions so callers get the full API.

**Q: Why does `for await` fail on some async generators with error `TS2763`?**
**Short:** A `for await` loop always calls `next()` with no argument, so a generator whose `TNext` type excludes undefined cannot be iterated that way.

`AsyncGenerator<number, string, boolean>` expects a `boolean` from each `next(value)`. The
checker reports `Cannot iterate value because the 'next' method of its iterator expects type
'boolean', but for-of will always send 'undefined'.` Use `undefined` as `TNext` for
generators consumed by loops, and drive two-way generators with explicit `next(v)` calls.

**Q: What do the three type parameters of `AsyncGenerator` mean, and what are the defaults?**
**Short:** They are the yielded type, the final returned type, and the type passed into `next`, and the last two default to `any`, which disables both checks.

`TReturn` is visible only through `next()` once `done` is `true`, because `for await` drops
it. `TNext` becomes the value of the `yield` expression. Write all three, for example
`AsyncGenerator<User, number, undefined>`, so the return value and the inputs are checked.

**Q: What is the type of `AbortSignal.reason`, and how do you tell a timeout from a cancellation?**
**Short:** `reason` is typed `any`, and you separate the causes at runtime by checking for a `DOMException` and comparing its name with `TimeoutError` or `AbortError`.

`AbortSignal.timeout(ms)` aborts with a `DOMException` named `TimeoutError`, and
`controller.abort()` with no argument uses one named `AbortError`. `fetch` rejects with the
signal's reason. Combine sources with `AbortSignal.any([outer, AbortSignal.timeout(5_000)])`
and narrow in the `catch`.

**Q: Why is `return await` required inside a `try` block in an async function?**
**Short:** Without the await, the function returns the pending promise and exits the try block, so a later rejection skips the local catch and finally logic.

`try { return fetchJson(url); } catch { ... }` never catches a network error.
`return await fetchJson(url)` keeps the frame in the `try` until the promise settles.
typescript-eslint `return-await` defaults to `"in-try-catch"`, which requires the `await`
there and removes it elsewhere.

**Q: In what order does `await using` dispose resources, and do disposals overlap?**
**Short:** Resources dispose in reverse declaration order, and each async disposer is awaited to completion before the next one starts, so they never run concurrently.

With `await using db` then `await using cache`, Node 26 runs `cache` disposal fully, then `db`,
then resumes the caller. Two 2-second drains cost 4 seconds. When order does not matter and
shutdown time does, register one `defer` on an `AsyncDisposableStack` that runs
`Promise.all` over the closes.

**Q: Why is `Promise.race` with a timer a poor way to add a timeout?**
**Short:** The race settles the outer promise but cancels nothing, so the slow operation keeps its socket and work, and the timer rejection may go unhandled.

The result type is correct, which is why it passes review. Real cancellation needs the
operation to accept an `AbortSignal` and stop. Pass `AbortSignal.timeout(ms)` down to
`fetch`, the database driver, or your own `sleep`, and let the abort reason tell the caller
what happened.

**Q: What does error `TS1064` mean on an async function?**
**Short:** An async function must declare the global `Promise` type as its return annotation, because the runtime always wraps the result in a native Promise.

`async function count(): number` reports `The return type of an async function or method must
be the global Promise<T> type. Did you mean to write 'Promise<number>'?` A custom promise
class or a `PromiseLike` annotation fails the same way. Write `Promise<T>` or omit the
annotation and let the checker infer it.

**Q: Why does `Array.fromAsync` fail to type-check in a project with `lib: ["es2025"]`?**
**Short:** It is an ECMAScript 2026 method, so its declaration loads only with the `es2026` lib or later, and an explicit older `lib` or `target` leaves it out.

`Array.fromAsync(iterable)` returns `Promise<T[]>` and drains an async iterable or an array of
promises in order. With `lib: ["es2025"]` the error is TS2550, and it names the `es2026` lib as the
fix. TypeScript 7.1 added `es2026` as a `target` and a `lib`, and it is the default `target`, so a
config that states neither option already has the method. `lib` adds no runtime code, so check that
your runtime ships the method. Node 24 and 26 do.

**Q: When should an API use `Promise<never>`?**
**Short:** Use it for an async function that always rejects, because `never` disappears from unions, so callers returning it in one branch keep a precise result type.

`async function fail(msg: string): Promise<never>` lets `return fail("x")` sit beside
`return value` in a function inferred as `Promise<number>`. A `Promise<void>` there would
widen the result to `Promise<number | void>`. Use it for assertion helpers and
error-mapping functions.

---

## 13. Best Practices

1. **Enable `no-floating-promises` and `no-misused-promises`.** No compiler flag covers either
   case.
2. **Treat every rejection as `unknown`.** Add `use-unknown-in-catch-callback-variable` and
   never cast a reason to an error class.
3. **Inline the array literal in `Promise.all`,** or use `as const`, to keep the tuple.
4. **Narrow `allSettled` results on `status`,** never with a cast.
5. **Write all three `AsyncGenerator` parameters,** with `undefined` as `TNext` for loop use.
6. **Put `signal?: AbortSignal` in every async function that does I/O,** pass it down, and
   check it at each await.
7. **Use `return await` inside `try`.**
8. **Accept `PromiseLike<T>`, return `Promise<T>`.**
9. **Use `await using` for async resources,** and dispose independent ones with `Promise.all`
   when shutdown time matters.

---

## 14. Case Study

### A webhook fan-out that reported success and lost events

A billing service receives a payment webhook and notifies 5 downstream services: ledger,
email, analytics, CRM and fraud. It handles about 40 webhooks per second. After a CRM outage,
finance found 1,900 payments with no ledger entry over 3 hours, while the service had logged
`delivered` for every one of them and returned `200` to the payment provider.

```ts
// BROKEN: src/webhooks/fanout.ts
const targets: Array<(e: PaymentEvent) => void> = [ledger.post, email.send, analytics.track, crm.sync, fraud.score];

export async function handle(event: PaymentEvent): Promise<void> {
  targets.forEach((notify) => notify(event));   // each notify is async, typed as returning void
  log.info({ id: event.id }, "delivered");
}
```

Each target was an async function returning `Promise<void>`, stored in an array typed
`(e: PaymentEvent) => void`. The assignment compiled, because a `void` slot accepts any return
type. `handle` logged and returned before any call finished. When the CRM timed out, its
rejection was unhandled. The service set `--unhandled-rejections=warn` years earlier to stop
crashes, so the process lived and the rejection went to a log nobody read. The ledger loss had
a second cause: `ledger.post` and `crm.sync` shared a connection pool with no timeouts, so the
CRM outage exhausted the pool and ledger posts failed too, also unhandled.

```ts
// FIX: typed results, bounded time, and a status the provider can retry on
type Target = { name: string; notify: (e: PaymentEvent, signal: AbortSignal) => Promise<void>; required: boolean };

export async function handle(event: PaymentEvent, signal: AbortSignal): Promise<"ok" | "retry"> {
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(3_000)]);
  const results = await Promise.allSettled(targets.map((t) => t.notify(event, deadline)));
  const failed = targets.filter((t, i) => results[i]!.status === "rejected");
  for (const t of failed) await outbox.enqueue({ target: t.name, event });
  log.info({ id: event.id, failed: failed.map((t) => t.name) }, "fan-out settled");
  return failed.some((t) => t.required) ? "retry" : "ok";   // ledger is required: the provider retries
}
```

**What changed.** The callback type now says `Promise<void>`, so `targets.map` returns
promises the function must handle. `allSettled` with narrowing replaced `forEach`, so one slow
target cannot hide another's result. Every target takes the signal, and a 3-second deadline
stops a hung CRM call from holding a pooled connection. `@typescript-eslint/no-misused-promises`
went into the lint config, and it flagged 23 more `void` slots holding async functions across
the service, 4 of them in other webhook handlers.

**Measured after the change.** p99 handler time went from 12 ms (it did no work before
returning) to 410 ms, and the payment provider's 10-second webhook timeout left ample room. In
the next CRM outage, 2,300 CRM notifications went to the outbox and replayed in 14 minutes,
and the ledger had zero gaps.

**The lesson.** Every line of the broken handler type-checked. The bug lived in the control
channel: a promise placed where the type said `void`, a rejection with no handler, and no
deadline. Write `Promise` in callback types, settle every promise you create, and pass a signal
to every call that can hang.
