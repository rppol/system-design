# Typed JavaScript and JSDoc

---

## 1. Concept Overview

TypeScript checks JavaScript files too. With `checkJs` (or `// @ts-check` at the top of one
file), the compiler reads types from **JSDoc comments** in `.js` files and applies the same
checker, the same assignability rules and the same error codes it applies to `.ts` files. The
source stays plain JavaScript: any runtime runs it, and no build step removes anything, because
the types are comments.

This is a full type system, and two well-known projects ship on it. Svelte's source in
`packages/svelte/src` is `.js` with JSDoc, checked by `tsc` in its `check` script, and its
published `.d.ts` files are generated from that JSDoc with `dts-buddy`. webpack's `lib/**/*.js`
is checked by a `tsconfig.json` with `allowJs`, `checkJs` and `strict`, and the package ships a
`types.d.ts`.

| Need | In a `.ts` file | In a checked `.js` file |
|------|-----------------|------------------------|
| Annotate a variable | `const n: number = 1` | `/** @type {number} */ const n = 1` |
| Parameters and return | `(a: string): number` | `@param {string} a`, `@returns {number}` |
| Named object type | `type Invoice = {...}` | `@typedef {object} Invoice` + `@property` |
| Import a type | `import type { User } from "./types.js"` | `/** @import { User } from "./types.js" */` `[5.5]` |
| Generic | `function f<T extends X>(...)` | `@template {X} T` |
| Cast | `x as T` | `/** @type {T} */ (x)` |
| Check without widening | `satisfies T` | `/** @satisfies {T} */` `[5.0]` |
| Overloads | Overload signatures | `@overload` tags `[5.0]`, function declarations only in 7.0 |

The target is **TypeScript 7.1** (2026-12-17, on the native Go compiler from 7.0), and 7.0 changed this area more than any
other. The Go port trimmed JavaScript support toward modern JavaScript: Closure-style type
syntax, `@enum`, `@class`, constructor functions and several CommonJS patterns are gone. A file
that checked clean on TypeScript 6.0 can fail on 7.0. §6.8 lists every change, each verified
against both compilers.

The migration mechanics (`allowJs`, `checkJs` and the per-file ratchet) belong to
[TypeScript in Large Codebases](../typescript_in_large_codebases/typescript_in_large_codebases.md).
This module teaches what goes **inside** the comment.

---

## 2. Intuition

> JSDoc types are TypeScript written in the margin. The checker reads the margin, the runtime
> never sees it.

**Mental model.** A checked `.js` file is a `.ts` file whose annotations moved into comments.
The checker builds the same program, the same symbols and the same types. Only the syntax for
saying "this is a `User`" changes. Everything you know about structural typing, narrowing and
generics applies unchanged.

**Why it matters.** Some code cannot or should not have a build step: a library that wants its
published source to be its real source, a config file, a script a CLI loads with `require`, a
team that will not adopt `.ts`. JSDoc gives that code the same checks. It is also the honest
intermediate state of every JavaScript-to-TypeScript migration: you learn a module's real shape
in place, then rename the file.

**Key insight.** JSDoc is not a weaker type system. It is the same type system with a worse
syntax for complex types, and since 7.0 a smaller set of accepted forms. The expensive parts are
generic-heavy code and overloads, where the comment syntax costs readability. Put those types in
a `.d.ts` file and import them.

---

## 3. Core Principles

1. **Same checker, different syntax.** Errors in a `.js` file use the same codes (`TS2322`,
   `TS2345`) as in a `.ts` file.
2. **Types in JSDoc count only in JavaScript files.** In a `.ts` file, `@param {string}` is
   documentation, and the annotation is what the checker reads.
3. **Write TypeScript syntax inside the braces.** Arrow function types, unions, generics, mapped
   types and `typeof` all work. Closure syntax does not in 7.0.
4. **A cast needs parentheses.** `/** @type {T} */ (expr)` casts. Without the parentheses the
   comment annotates the declaration instead.
5. **Complex types belong in a `.d.ts` file.** Import them with `@import`, and keep the `.js`
   file readable.
6. **Use classes, not constructor functions.** 7.0 no longer types `function C() { this.x = 1 }`.
7. **Declaration emit works from JSDoc.** `allowJs` with `declaration` produces `.d.ts` files a
   TypeScript consumer can use, but 7.0's output is not byte-identical to 6.0's.
8. **No construct here changes the runtime.** Every check is erased because it was never code.

---

## 4. Types / Architectures / Strategies

### 4.1 Ways to type JavaScript

| Strategy | Where the types live | Checked | Consumer sees types | Fits |
|----------|---------------------|---------|---------------------|------|
| JSDoc + `checkJs` | Comments in `.js` | Yes | Yes, with generated `.d.ts` | Libraries that ship source, tooling scripts |
| JSDoc + `.d.ts` sidecar | Complex types in `.d.ts`, simple ones in comments | Yes | Yes | Generic-heavy APIs in a JS codebase |
| Hand-written `.d.ts` only | A `.d.ts` beside untyped `.js` | No, implementation is unchecked | Yes | Typing a JS library you do not want to change |
| `.ts` with type stripping | Annotations in `.ts` | Yes | Yes, with emitted `.d.ts` | Apps on Node 24 or later, Deno, Bun |
| `allowJs` only | Nowhere | No, types inferred | Inferred only | Day one of a migration |

### 4.2 The tag set that 7.0 reads

| Tag | Purpose | Example |
|-----|---------|---------|
| `@type` | Type of a declaration, or a cast with parentheses | `/** @type {Map<string, User>} */` |
| `@param`, `@returns` | Function signature | `@param {string} [name]` optional |
| `@typedef`, `@property` | Named type | `@typedef {object} Invoice` |
| `@callback` | Named function type | `@callback Reducer` |
| `@template` | Type parameter, with a constraint | `@template {{ id: string }} T` |
| `@import` `[5.5]` | Type-only import | `@import { User } from "./types.js"` |
| `@satisfies` `[5.0]` | Check without widening | `@satisfies {Record<string, number>}` |
| `@overload` `[5.0]` | One overload signature | Function declarations only |
| `@extends`, `@implements` | Generic base class, interface | `@extends {Array<T>}` |
| `@public`, `@private`, `@protected`, `@readonly` | Compile-time modifiers | `@readonly` on a field |
| `@this` | Type of `this` in a function | `@this {HTMLElement}` |
| `@deprecated` | Editor strikethrough | No error |

---

## 5. Architecture Diagrams

### What the checker reads from a `.js` file

```mermaid
flowchart LR
    classDef src  fill:#2c313a,stroke:#61afef,color:#abb2bf
    classDef step fill:#2c313a,stroke:#c678dd,color:#abb2bf
    classDef ok   fill:#2c313a,stroke:#98c379,color:#abb2bf
    classDef bad  fill:#2c313a,stroke:#e06c75,color:#abb2bf
    f(["a .js file in<br/>the program"]) --> chk("checkJs on, or<br/>ts-check comment?")
    chk --> no("no") --> inf(["types inferred,<br/>no errors reported"])
    chk --> yes("yes") --> doc("JSDoc tag in<br/>a form 7.0 reads?")
    doc --> y2("yes") --> typed(["checked like .ts,<br/>same error codes"])
    doc --> n2("Closure form,<br/>enum, class tag") --> err(["parse error or<br/>untyped, see 6.8"])
    class f src
    class chk,doc,no,yes,y2,n2 step
    class typed ok
    class inf,err bad
```

The bottom branch is new in 7.0. On 6.0 those forms were read as types.

### Where the types end up

```mermaid
flowchart LR
    classDef src  fill:#2c313a,stroke:#61afef,color:#abb2bf
    classDef step fill:#2c313a,stroke:#c678dd,color:#abb2bf
    classDef ok   fill:#2c313a,stroke:#98c379,color:#abb2bf
    classDef acc  fill:#2c313a,stroke:#e5c07b,color:#abb2bf
    js(["src/retry.js<br/>with JSDoc"]) --> run("Node, browser, Bun:<br/>runs the file as is")
    js --> tsc("tsc with allowJs,<br/>declaration, emitDeclarationOnly")
    tsc --> dts(["dist/retry.d.ts"])
    dts --> cons(["TypeScript consumer<br/>gets full types"])
    run --> rt(["no build step,<br/>no source map"])
    class js src
    class run,tsc step
    class dts,cons ok
    class rt acc
```

One file, two outputs: the runtime uses the source and TypeScript users use the generated declarations.

### The cast and the annotation

```mermaid
flowchart LR
    classDef src  fill:#2c313a,stroke:#61afef,color:#abb2bf
    classDef step fill:#2c313a,stroke:#c678dd,color:#abb2bf
    classDef ok   fill:#2c313a,stroke:#98c379,color:#abb2bf
    c(["a type comment<br/>before an expression"]) --> p("is the expression<br/>in parentheses?")
    p --> y("yes") --> cast(["cast: like<br/>expr as T"])
    p --> n("no, before<br/>a declaration") --> ann(["annotation: like<br/>const x: T"])
    class c src
    class p,y,n step
    class cast,ann ok
```

An annotation checks the value against the type. A cast overrides the inferred type, with the same limits as `as`.

### Choosing where a type lives

```mermaid
flowchart LR
    classDef src  fill:#2c313a,stroke:#61afef,color:#abb2bf
    classDef step fill:#2c313a,stroke:#c678dd,color:#abb2bf
    classDef ok   fill:#2c313a,stroke:#98c379,color:#abb2bf
    t(["a type to write<br/>in a JS codebase"]) --> s("one line,<br/>no type parameters?")
    s --> y("yes") --> inl(["inline JSDoc"])
    s --> n("no") --> shared("used in more<br/>than one file?")
    shared --> y2("yes") --> dts(["types.d.ts, then<br/>an import tag"])
    shared --> n2("no") --> td(["typedef in<br/>the same file"])
    class t src
    class s,shared,y,n,y2,n2 step
    class inl,dts,td ok
```

Conditional types, overload sets and anything with more than one type parameter go to the `.d.ts` side.

---

## 6. How It Works - Detailed Mechanics

### 6.1 Variables, parameters and returns

```js
// @ts-check
/** @import { User } from "./types.js" */

/**
 * @typedef {object} Invoice
 * @property {string} id
 * @property {number} amountCents
 * @property {string} [note]          optional property
 */

/**
 * @param {User} user
 * @param {Invoice[]} invoices
 * @returns {number}
 */
export function totalFor(user, invoices) {
  return invoices.reduce((sum, inv) => sum + inv.amountCents, 0);
}

totalFor({ id: "1", email: "a@x.io" }, []);
// error TS2741: Property 'plan' is missing in type '{ id: string; email: string; }' but required in type 'User'.
```

`User` comes from `types.ts`, a normal TypeScript file in the same program. `@import` `[5.5]` is a
type-only import that the runtime never sees. Before 5.5 the form was an inline
`@param {import("./types.js").User} user`, which still works and is verbose.

Optional parameters use brackets, with an optional default for documentation:

```js
/**
 * @param {string} name
 * @param {number} [retries]          number | undefined
 * @param {boolean} [verbose=false]
 */
export function connect(name, retries, verbose = false) { return retries ?? 3; }
```

### 6.2 Casts, `@satisfies` and literal types

```js
const input = /** @type {HTMLInputElement} */ (document.querySelector("#q"));
input.value = 1;
// error TS2322: Type 'number' is not assignable to type 'string'.

/** @satisfies {Record<string, number>} */
export const LIMITS = { free: 10, pro: "100" };
// error TS2322: Type 'string' is not assignable to type 'number'.

/** @type {Record<"free" | "pro", { seats: number }>} */
const PLANS = { free: { seats: 1 }, pro: { seats: "10" } };
// error TS2322: Type 'string' is not assignable to type 'number'.
```

The parentheses around `document.querySelector("#q")` make the comment a cast. A cast has the
limits of `as`: it allows a narrowing to a subtype and rejects unrelated types. In 7.0 an
`@type` cast no longer narrows the variable in control flow, matching `as`.

`@satisfies` `[5.0]` checks `LIMITS` and keeps its inferred type, so `LIMITS.free` stays a
`number` property and a typo in a key is still an error. `@type` widens the value to the
annotation, which is what you want for `PLANS`.

### 6.3 `@typedef`, `@callback` and unions

```js
/** @typedef {{ kind: "card"; last4: string } | { kind: "bank"; iban: string }} Method */

/** @param {Method} m */
function label(m) {
  switch (m.kind) {
    case "card": return m.last4;          // narrowed to the card member
    case "bank": return m.iban;
    default: {
      /** @type {never} */
      const unreachable = m;              // fails to compile when a third kind is added
      return unreachable;
    }
  }
}

/**
 * @callback Reducer
 * @param {number} acc
 * @param {number} x
 * @returns {number}
 */
/** @type {Reducer} */
const add = (a, b) => a + b;              // a and b are number from the callback type
```

Discriminated unions, narrowing and exhaustiveness work as in
[Unions, Narrowing and Exhaustiveness](../unions_narrowing_and_exhaustiveness/unions_narrowing_and_exhaustiveness.md).
A typedef inside a class body is hoisted out of the class in 7.0, so it can collide with a
typedef of the same name at file level.

### 6.4 Generics with `@template`

```js
/**
 * @template {{ id: string }} T
 * @param {T[]} xs
 * @returns {Map<string, T>}
 */
export function byId(xs) {
  return new Map(xs.map((x) => [x.id, x]));
}

/**
 * @template T
 * @extends {Array<T>}
 */
export class Stack extends Array {
  /** @returns {T | undefined} */
  peek() { return this.at(-1); }
}
const s = /** @type {Stack<number>} */ (new Stack());
s.push("x");
// error TS2345: Argument of type 'string' is not assignable to parameter of type 'number'.
```

The constraint goes in braces before the name: `@template {X} T` means `T extends X`. Several
parameters each get their own `@template` line. `@extends {Array<T>}` passes the class's type
parameter to its base, which a plain `extends Array` cannot express in JavaScript syntax.

### 6.5 Classes and modifiers

```js
export class Account {
  /** @readonly */
  id = "a1";
  /** @private */
  secret = 1;
  #pin = "0000";                          // real privacy, enforced by the engine
}
const acc = new Account();
acc.id = "b";      // error TS2540: Cannot assign to 'id' because it is a read-only property.
acc.secret;        // error TS2341: Property 'secret' is private and only accessible within class 'Account'.
```

`@private` and `@readonly` erase like their TypeScript keywords: a caller in another `.js` file
that is not checked reads `secret` freely. `#pin` is a JavaScript feature and is private at
runtime. The tradeoff is the one in
[Classes, Decorators and Resource Management](../classes_decorators_and_resource_management/classes_decorators_and_resource_management.md).

### 6.6 Overloads

```js
/**
 * @overload
 * @param {string} x
 * @returns {string}
 */
/**
 * @overload
 * @param {number} x
 * @returns {number}
 */
/** @param {string | number} x */
export function id(x) { return x; }
```

`@overload` `[5.0]` works on a function declaration. On an arrow function or a function
expression, 7.0 ignores it: the same tags above `export const ident = (x) => x` make
`ident(1)` return `string | number`, and an assignment to a `number` variable fails with
`TS2322`. On 6.0 it returned `number`. The 7.0 replacement is an `@type` with call signatures:

```js
/** @type {{ (x: string): string; (x: number): number }} */
export const ident = (/** @type {any} */ x) => x;
```

### 6.7 Declaration emit from JavaScript

```bash
tsc src/retry.js --allowJs --declaration --emitDeclarationOnly --outDir dist --strict
```

```js
// src/retry.js
/**
 * @typedef {object} RetryOptions
 * @property {number} [attempts]
 * @property {number} [baseMs]
 */

/**
 * @template T
 * @param {() => Promise<T>} fn
 * @param {RetryOptions} [opts]
 * @returns {Promise<T>}
 */
export async function retry(fn, opts = {}) { /* ... */ }
```

```ts
// dist/retry.d.ts, emitted by tsc 7.0
export type RetryOptions = {
    attempts?: number;
    baseMs?: number;
};
export declare function retry<T>(fn: () => Promise<T>, opts?: RetryOptions): Promise<T>;
```

The emitted file also copies the JSDoc comments. The typescript-go changelog states that
declaration emit from `.js` files changed substantially and that matching 6.0's output exactly
is a non-goal. Diff `dist/*.d.ts` on the upgrade, and check the package with `attw` and
`publint` as in
[Declaration Files and Library Authoring](../declaration_files_and_library_authoring/declaration_files_and_library_authoring.md).

### 6.8 What TypeScript 7.0 stopped reading

The Go port removed most Closure-era JavaScript features. Each row was run on `tsc` 7.0.2 and
`tsc6` 6.0 with `checkJs` and `strict`:

| Form | 6.0 | 7.0 | Write instead |
|------|-----|-----|---------------|
| `@type {function(string): void}` | Accepted | `TS1005: '}' expected.` | `@type {(s: string) => void}` |
| `@enum {string}` on an object, then `@param {Color} c` | Accepted | `TS2749: 'Color' refers to a value, but is being used as a type here. Did you mean 'typeof Color'?` | A `@typedef` union of literals |
| Constructor function `function Point(x) { this.x = x }` with `new Point(3)` | Typed | `TS7009: 'new' expression, whose target lacks a construct signature, implicitly has an 'any' type.` plus `TS2683` on `this` | A `class` |
| `@overload` on an arrow function | Honored | Ignored, result is the implementation signature | `@type` with call signatures |
| Standalone `{?}` type | `any` | Parse error | `{any}` or `{unknown}` |
| `@class` / `@constructor` on a function | Made it a constructor | No effect | A `class` |
| A value used as a type, `@type {someValue}` | Accepted | Error | `@type {typeof someValue}` |
| `@param {...number} ns` | Made `ns` a rest parameter | Only `number[]` | Write `...ns` in the parameter list |
| `module.exports = {}` (empty) | Read | Ignored | Delete it |
| Mixing `module.exports = x` and `module.exports.y = ...` | Allowed | Not allowed | One style per module |
| `this` at the top level of a CommonJS module | Alias of `module.exports` | Not an alias | `exports.p = ...` |

`@typedef` with a name after the tag, `@callback`, `@template`, `@import`, `@satisfies` and
`@overload` on declarations work as before. The safe upgrade order is to run the 7.0 `tsc`
over the checked JavaScript files before the version bump and fix these in their own commit.

---

## 7. Real-World Examples

**Svelte.** In 2023, during the Svelte 3 to 4 work, the team moved the Svelte codebase from
TypeScript files to JavaScript with JSDoc. The source in `packages/svelte/src` is `.js`, the
`check` script runs `tsc` against several tsconfigs, a `check:tsgo` script runs the TypeScript 7
native compiler, and `generate:types` builds the published `types/index.d.ts` with
`dts-buddy`. Consumers get full TypeScript types, and the files in the repository are the files
that run.

**webpack.** `lib/**/*.js` is plain CommonJS JavaScript. The repository `tsconfig.json` sets
`allowJs`, `checkJs`, `noEmit` and `strict`, includes `lib/**/*.js`, and the package's `types`
field points at `types.d.ts`. Its `lint:types` scripts run the checker across several
tsconfigs, so the type check is part of CI, not an editor hint.

A file in this style reads like this:

```js
// @ts-check
/** @import { Compiler, Compilation } from "./types.js" */

const PLUGIN = "BannerPlugin";

export class BannerPlugin {
  /** @param {{ banner: string, test?: RegExp }} options */
  constructor(options) {
    /** @readonly */
    this.options = options;
  }

  /** @param {Compiler} compiler */
  apply(compiler) {
    compiler.hooks.compilation.tap(PLUGIN, (/** @type {Compilation} */ compilation) => {
      for (const file of compilation.assetNames()) {
        if (this.options.test && !this.options.test.test(file)) continue;
        compilation.prepend(file, `/*! ${this.options.banner} */\n`);
      }
    });
  }
}
```

`Compiler` and `Compilation` here stand for types declared in a local `.d.ts` file. The class
needs no build step, and a typo in `this.options.banerr` is a compile error.

---

## 8. Tradeoffs

| Decision | Cheaper option | Costlier option | What the cost buys |
|----------|----------------|-----------------|--------------------|
| Annotation syntax | JSDoc, no build step | `.ts`, a strip or compile step | Shorter syntax for generics and overloads |
| Complex types | Inline JSDoc | A `.d.ts` sidecar plus `@import` | Readable source, one place to change a type |
| Consumer types | Hand-written `.d.ts` | Generated from JSDoc | Types that cannot drift from the code |
| Privacy | `@private` | `#name` | Enforcement at runtime |
| Overloads on a `const` | Implementation type only | `@type` with call signatures | Correct per-call result types in 7.0 |
| Check scope | `// @ts-check` per file | `checkJs` repo-wide | One setting, no file left unchecked |
| Upgrade to 7.0 | Bump and fix errors | Run 7.0 over JS first, separate commit | A clean version-bump diff |

---

## 9. When to Use / When NOT to Use

```mermaid
flowchart LR
    classDef src  fill:#2c313a,stroke:#61afef,color:#abb2bf
    classDef step fill:#2c313a,stroke:#c678dd,color:#abb2bf
    classDef ok   fill:#2c313a,stroke:#98c379,color:#abb2bf
    classDef bad  fill:#2c313a,stroke:#e06c75,color:#abb2bf
    q(["new or existing<br/>JavaScript code"]) --> lib("is the published<br/>source the product?")
    lib --> y("yes, a library") --> js(["JSDoc, checkJs,<br/>generated d.ts"])
    lib --> n("no, an app") --> rt("runs on Node 24+,<br/>Deno or Bun?")
    rt --> y2("yes") --> ts(["erasable .ts,<br/>type stripping"])
    rt --> n2("no, browser<br/>without a bundler") --> js2(["JSDoc, checkJs"])
    q --> mig("mid-migration<br/>to .ts?") --> step(["JSDoc as the<br/>step before rename"])
    class q src
    class lib,rt,y,n,y2,n2,mig step
    class js,ts,js2,step ok
```

**Use JSDoc types when** the source must run as written: a library that ships source, a
script loaded without a build, a browser page with native modules and no bundler, or a team
that will not use `.ts`. **Use it as a migration step when** you want a module's real shape
checked before you rename it.

**Do NOT choose JSDoc for an application on Node 24 or later** only to avoid a build step:
Node strips erasable types from `.ts` files natively (non-experimental from v24.12.0 and
v25.2.0), so the build step is already gone. **Do NOT write type-level programs in comments.**
A conditional type or a five-signature overload set belongs in a `.d.ts` file. **Do NOT carry
Closure-style forms into a 7.0 codebase**; they stop type-checking or stop typing silently.

---

## 10. Common Pitfalls

### Pitfall 1: Closure syntax after the 7.0 upgrade (BROKEN -> FIX)

```js
// BROKEN: src/events.js, clean on TypeScript 6.0
// @ts-check
/** @enum {string} */
export const Level = { Info: "info", Warn: "warn" };

/** @type {function(string, Level): void} */
export let emit;

/** @param {Level} level */
export function log(level) { emit("msg", level); }
```

```
src/events.js(6,20): error TS1005: '}' expected.
src/events.js(9,13): error TS2749: 'Level' refers to a value, but is being used as a type here. Did you mean 'typeof Level'?
```

```js
// FIX: TypeScript syntax inside the braces, a typedef for the union
// @ts-check
export const Level = /** @type {const} */ ({ Info: "info", Warn: "warn" });
/** @typedef {(typeof Level)[keyof typeof Level]} LevelName */

/** @type {(msg: string, level: LevelName) => void} */
export let emit;

/** @param {LevelName} level */
export function log(level) { emit("msg", level); }
```

`/** @type {const} */ (...)` is the JSDoc spelling of `as const`. The `LevelName` typedef is
the `"info" | "warn"` union that `@enum` used to imply.

### Pitfall 2: the cast that annotated instead

```js
/** @type {HTMLCanvasElement} */
const canvas = document.getElementById("c");
// error TS2322: Type 'HTMLElement | null' is not assignable to type 'HTMLCanvasElement'.
//   Type 'null' is not assignable to type 'HTMLCanvasElement'.
```

Without parentheses around the expression, the comment annotates `canvas`, so the checker
compares `HTMLElement | null` with the annotation and rejects it. Developers then reach for
`@type {any}`. Write the cast:
`const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById("c"));`, and handle
`null` if the element can be missing.

### Pitfall 3: constructor functions that became `any`

A 2016-era utility module built objects with `function Money(cents) { this.cents = cents }` and
`Money.prototype.add = ...`. On 6.0 the checker typed `new Money(5)` as `Money`. On 7.0 every
`new Money(...)` is `TS7009` under `noImplicitAny`, and with `noImplicitAny` off the instances
are silently `any`, so 140 downstream call sites lost their checks with no error. Convert the
function to a `class` before the upgrade: the conversion is mechanical and keeps the runtime
shape.

### Pitfall 4: a hand-written `.d.ts` that drifted

A library typed its JavaScript with a separate hand-written `index.d.ts` and no `checkJs`.
Version 3.2 renamed the option `timeoutMs` to `timeout` in the code and not in the `.d.ts`.
TypeScript users passed `timeoutMs`, got no error, and got the default timeout. Generate the
declarations from checked JSDoc, or at least run `checkJs` so the implementation is checked
against the same types consumers see.

---

## 11. Technologies & Tools

| Tool | Role | Relevance here |
|------|------|----------------|
| TypeScript | Compiler and checker (7.0) | Reads JSDoc in `.js` under `checkJs`, emits `.d.ts` from it |
| tsc6 | The 6.0 compiler as `@typescript/typescript6` | Accepts the Closure forms 7.0 rejects, useful to diff behavior |
| dts-buddy | `.d.ts` bundler (0.8.3) | Builds Svelte's published types from JSDoc |
| Svelte | UI framework | Source is JavaScript with JSDoc, checked by `tsc` |
| webpack | Bundler | `lib/` is JavaScript checked with `checkJs` and `strict` |
| Node.js | Runtime (26 Current, 24 LTS) | Runs `.js` as is, and erasable `.ts` with type stripping |

---

## 12. Interview Questions with Answers

**Q: Does TypeScript use JSDoc type annotations in a `.ts` file?**
**Short:** No, in a `.ts` file JSDoc tags are documentation only, and the checker reads types solely from TypeScript annotations, so a wrong `@param` type is never reported.

JSDoc becomes type information only in JavaScript files under `checkJs` or `// @ts-check`.
In `.ts` files tags like `@deprecated` and `@see` still drive editor features, and `@param`
text shows in hovers. A codebase converted from `.js` should delete the duplicated type
braces, which now drift silently.

**Q: How do you write a type cast in JSDoc, and why are the parentheses required?**
**Short:** Write `/** @type {T} */ (expr)`, because only a parenthesized expression marks a cast, while the same comment before a declaration annotates it instead.

`const c = /** @type {HTMLCanvasElement} */ (document.getElementById("c"))` is the equivalent
of `as`. Without the parentheses the comment annotates `c`, and the checker reports that
`HTMLElement | null` is not assignable. A cast has the same limits as `as`, and in 7.0 it no
longer narrows in control flow.

**Q: Which JSDoc forms did TypeScript 7.0 stop accepting?**
**Short:** It dropped Closure-era forms: `function(...)` types, `@enum`, `@class`, constructor functions, standalone `?`, values used as types, and overloads on arrow functions.

`@type {function(string): void}` is `TS1005: '}' expected`, an `@enum` object used as a type is
`TS2749`, and `new` on a constructor function is `TS7009`. Several CommonJS patterns also
changed. Run the 7.0 `tsc` over checked JavaScript before upgrading and fix these in a
separate commit.

**Q: How do you import a type into a JavaScript file without a runtime import?**
**Short:** Use the `@import` tag added in TypeScript 5.5, such as `/** @import { User } from "./types.js" */`, which the runtime ignores because it is a comment.

Before 5.5 the form was an inline `import("./types.js").User` inside each type, which still
works and repeats the path everywhere. A JavaScript `import` of a type-only export would fail
at runtime because there is no value to import. Keep shared types in a `.ts` or `.d.ts` file
and import them this way.

**Q: How do you declare a generic function with a constraint in JSDoc?**
**Short:** Add an `@template` tag with the constraint in braces before the name, such as `@template {{ id: string }} T`, then use `T` in `@param` and `@returns`.

That is the JSDoc spelling of `<T extends { id: string }>`. Each additional parameter gets its
own `@template` line. For a generic class base, `@extends {Array<T>}` passes the parameter,
which plain JavaScript `extends Array` cannot express.

**Q: Why do `@overload` tags on an arrow function stop working in TypeScript 7.0?**
**Short:** The 7.0 checker reads `@overload` only on function declarations, so on an arrow or function expression the tags are ignored and calls get the implementation signature.

`ident(1)` returns `string | number` instead of `number`, and an assignment to a `number`
fails with `TS2322`. On 6.0 the same code worked. Write the overloads as call signatures in
one tag, `@type {{ (x: string): string; (x: number): number }}`, or convert the constant to a
function declaration.

**Q: What does `@satisfies` do in a JavaScript file?**
**Short:** It checks that a value conforms to a type while keeping the value's own inferred type, the JSDoc form of the `satisfies` operator added in 5.0.

`/** @satisfies {Record<string, number>} */ const LIMITS = { free: 10, pro: "100" }` reports
the string. Unlike `@type`, it does not widen `LIMITS` to the record type, so its keys stay
known and a typo in `LIMITS.fre` is still an error. Use `@type` when you want the wide type.

**Q: Can a JavaScript library ship accurate `.d.ts` files?**
**Short:** Yes, `tsc` with `allowJs`, `declaration` and `emitDeclarationOnly` generates declarations from JSDoc, which keeps consumer types tied to the checked code.

Typedefs become exported types and templated functions become generic declarations. The 7.0
emitter is not designed to match 6.0's output exactly, so diff the `.d.ts` files on upgrade
and run `attw` and `publint`. Svelte uses `dts-buddy` for the same job and bundles the result.

**Q: When is JSDoc a better choice than writing `.ts` files?**
**Short:** It wins when the published source must be the code that runs, such as libraries, build-free scripts and browser modules, or when a team will not adopt `.ts` syntax.

The checker is identical, so safety is the same. The costs are verbose generics and overloads,
and a smaller accepted syntax in 7.0. For an application on Node 24 or later, Deno or Bun,
erasable `.ts` already runs without a build, so JSDoc has little left to offer there.

**Q: Why does a type named by an `@enum` object fail with `TS2749` in 7.0?**
**Short:** 7.0 no longer gives `@enum` special meaning, so the object is only a value and using its name as a type is an error that suggests `typeof`.

The message is `'Color' refers to a value, but is being used as a type here. Did you mean
'typeof Color'?` Replace it with `/** @type {const} */ ({...})` for the object and a typedef
of `(typeof Color)[keyof typeof Color]` for the union of its values.

**Q: How do you express a discriminated union and an exhaustiveness check in JSDoc?**
**Short:** Declare the union with `@typedef`, switch on the shared tag field, and assign the value to a `@type {never}` variable in the default branch.

`/** @typedef {{ kind: "card"; last4: string } | { kind: "bank"; iban: string }} Method */`
narrows exactly as in `.ts`. Adding a third member makes the `never` assignment fail to
compile, which points at every switch that needs a new case.

**Q: What happens to a constructor function in a checked JS file on TypeScript 7.0?**
**Short:** 7.0 no longer recognizes `function C() { this.x = 1 }` plus `C.prototype` as a class, so `new C()` is implicitly `any` and is reported as `TS7009` under `noImplicitAny`.

`this` inside the function is `TS2683` as well. With `noImplicitAny` off, there is no error
and every instance silently becomes `any`. `@class` and `@constructor` tags no longer help.
Convert such functions to `class` declarations, which keeps the runtime behavior.

**Q: How do `@private` and `@readonly` differ from `#private` fields in JavaScript?**
**Short:** The two tags are compile-time checks that erase completely, while a hash-name field is a JavaScript feature the engine enforces at runtime.

`@readonly` gives `TS2540` on assignment and `@private` gives `TS2341` outside the class, but
an unchecked caller or `obj["secret"]` reads the value. `#pin` throws a `TypeError` from
outside and never appears in `JSON.stringify`. Use the tags for API intent, the field for
secrets.

**Q: How does Node's type stripping change the case for JSDoc?**
**Short:** It removes the build-step argument for applications, because Node runs erasable `.ts` directly, so JSDoc keeps its edge mainly where the shipped source must be plain JavaScript.

Type stripping is non-experimental from Node v24.12.0 and v25.2.0, and Deno and Bun run `.ts`
natively. A library published to npm still serves consumers whose tools may not strip types
inside `node_modules`, and a browser loading native modules cannot run `.ts`. Those are the
remaining JSDoc cases.

**Q: Where should complex types live in a JSDoc codebase?**
**Short:** Put conditional types, overload sets and multi-parameter generics in a `.d.ts` or `.ts` file and bring them in with `@import`, keeping comments to simple names.

Comment syntax has no line breaks inside braces that a reader can follow, and a 12-line type in
a comment hides the code. A sidecar `types.d.ts` is checked, reusable across files, and still
needs no build step. This is how the webpack repository keeps its declarations next to the
JavaScript sources.

**Q: Does the TC39 Type Annotations proposal make JSDoc unnecessary?**
**Short:** No, the proposal is at Stage 1 and dormant, its own README says it is not updated regularly, so no engine accepts inline type syntax in JavaScript today.

If it advanced, engines would ignore annotation syntax the way they ignore comments, which is
what JSDoc does now. Plan with what ships: JSDoc for plain JavaScript, `.ts` with type
stripping where the runtime supports it, and a compiler everywhere else.

---

## 13. Best Practices

1. **Write TypeScript syntax inside JSDoc braces:** arrow function types, `typeof`, unions,
   indexed access. Never Closure syntax.
2. **Use `@import` for types,** and keep shared types in a `.d.ts` or `.ts` file.
3. **Put parentheses around every cast,** and prefer `@satisfies` to `@type` when the value's
   own type should survive.
4. **Use `class` declarations,** never constructor functions or `@class`.
5. **Write overloads on function declarations,** or as call signatures in one `@type`.
6. **Generate published `.d.ts` files from checked JSDoc,** then verify them with `attw` and
   `publint`.
7. **Run the 7.0 `tsc` over checked JavaScript before the version bump,** and land the fixes in
   their own commit.
8. **Use `#private` for secrets** and `@private` for API intent.

---

## 14. Case Study

### Upgrading a JSDoc-typed SDK to TypeScript 7.0

An open-source HTTP client SDK is written in JavaScript with JSDoc: 86 `.js` files, `checkJs`
and `strict` in CI, and published types generated with `tsc --allowJs --declaration`. About
14,000 TypeScript projects depend on its types. The maintainers bump the dev dependency from
6.0 to 7.0 and get 312 errors across 41 files, plus a declaration diff in `dist/`.

The error breakdown:

| Cause | Errors | Files |
|-------|--------|-------|
| Closure `function(...)` types | 118 | 22 |
| `@enum` objects used as types | 97 | 9 |
| Constructor functions (`TS7009`, `TS2683`) | 64 | 4 |
| `@overload` on `export const` arrow functions | 33 | 6 |

```js
// BROKEN: src/request.js on 7.0
/** @enum {string} */
export const Method = { GET: "GET", POST: "POST" };

/** @type {function(string, Method=): Promise<Response>} */
export const send = (url, method) => fetch(url, { method: method ?? Method.GET });

/**
 * @overload
 * @param {string} url
 * @returns {Promise<Response>}
 */
/**
 * @overload
 * @param {string} url
 * @param {{ json: true }} opts
 * @returns {Promise<unknown>}
 */
/** @param {string} url @param {{ json?: boolean }} [opts] */
export const get = async (url, opts) => { /* ... */ };
```

The overload rows were the dangerous ones: they produced only 33 errors inside the SDK, where
results were assigned to annotated variables, but the generated declaration lost both
overloads. On 6.0, `dist/request.d.ts` held two `export function get(...)` signatures. On 7.0
it held one `export declare const get: (url: string, opts?: { json?: boolean }) => ...` with
the implementation's union return type, so every consumer lost the per-call result types with
no error in the SDK's own CI. The `send` constant, whose Closure type no longer parsed, was
emitted as `Function`. The maintainers found both only because they diffed `dist/*.d.ts`
between the two builds.

```js
// FIX: src/request.js, clean on 7.0
export const Method = /** @type {const} */ ({ GET: "GET", POST: "POST" });
/** @typedef {(typeof Method)[keyof typeof Method]} MethodName */

/** @type {(url: string, method?: MethodName) => Promise<Response>} */
export const send = (url, method) => fetch(url, { method: method ?? Method.GET });

/**
 * @overload
 * @param {string} url
 * @returns {Promise<Response>}
 */
/**
 * @overload
 * @param {string} url
 * @param {{ json: true }} opts
 * @returns {Promise<unknown>}
 */
/**
 * @param {string} url
 * @param {{ json?: boolean }} [opts]
 */
export async function get(url, opts) { /* ... */ }
```

**The plan they ran.**

1. Added a CI job that runs `tsc` 7.0 beside `tsc6` on the JavaScript sources, without
   changing the published build.
2. Fixed the four causes in four commits, each one passing on both compilers.
3. Converted the 4 constructor-function files to classes, which also removed 9 `this` aliases.
4. Added a type test (`tsd`) that pins the `get` overloads, so a later regression in the
   emitted declarations fails CI.
5. Switched the published build to 7.0 and diffed `dist/*.d.ts`. The remaining differences were
   formatting and comment placement.

**Outcome.** The upgrade shipped as a patch release with no consumer-visible type change. The
type-check job went from 21 seconds on `tsc6` to 3 seconds on 7.0. The overload regression,
which would have reached every consumer, was caught by a declaration diff and is now held by a
type test.

**The lesson.** In a JSDoc codebase the published `.d.ts` is the product, and the SDK's own
errors measure only part of an upgrade. The overload change made no error in the library and
would have broken its consumers. Diff the emitted declarations on every compiler change, and
pin the public signatures with type tests.
