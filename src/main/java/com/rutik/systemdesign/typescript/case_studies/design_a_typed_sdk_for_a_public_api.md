# Case Study: Design a Typed SDK for a Public API

## Intuition

> **Design intuition**: A typed SDK ships two products in one tarball. The JavaScript is a client that sends HTTP requests. The `.d.ts` files are a second API, read by a compiler you do not control, at a version you did not pick, and checked against code you will never see. The JavaScript can stay byte-identical across a release while the declarations break 1,900 builds. So the type surface needs its own release engineering: an emit step that produces it, a resolution map that delivers it, a set of checks that prove it arrived, and a version policy that says what a change to it costs.

**Key insight for this design**: the hard part is the **order**, not any one step. Declaration emit decides what names exist. The `exports` map decides which file each consumer reads. `attw`, `publint` and `tsd` can only check what the map points at. A semver decision can only classify a surface that is explicit and reviewable. Each step assumes the one before it already happened, and each module that teaches one step treats the others as solved. This case study runs the chain end to end across three releases (1.0.0, 1.1.0 and 2.0.0) and shows what each release adds to it.

Prerequisite modules:
[Declaration Files and Library Authoring](../declaration_files_and_library_authoring/declaration_files_and_library_authoring.md) owns emit and type-surface semver.
[Modules, Resolution and Package Exports](../modules_resolution_and_package_exports/modules_resolution_and_package_exports.md) owns `exports` conditions and the dual-package hazard.
[Testing Typed Code](../testing_typed_code/testing_typed_code.md) owns `tsd` and `expectTypeOf`.
[Runtime Validation and Parse, Don't Validate](../runtime_validation_and_parse_dont_validate/runtime_validation_and_parse_dont_validate.md) owns the trust boundary at the response.

---

## 1. Requirements Clarification

### The system

`@acme/billing` is the official TypeScript SDK for the Acme Billing REST API: customers, invoices, subscriptions, payment methods, refunds and webhooks. The API team ships endpoint changes every week. The SDK team is four engineers.

```ts
import { Billing } from "@acme/billing";

const billing = new Billing({ apiKey: process.env.ACME_KEY! });
const invoice = await billing.invoices.create({ customer: "cus_123", currency: "eur" });
//    ^? Invoice

for await (const sub of billing.subscriptions.list({ status: "active" })) {
  //             ^? Subscription
}
```

### Functional requirements

- One client class with a namespace per resource (`billing.invoices`, `billing.customers`, and 20 more), covering 140 endpoints.
- Request and response types for every endpoint. A wrong field name or a wrong literal must be a compile error at the call site, not a 400 at runtime.
- Async iteration over paginated lists, typed by resource.
- Webhook event parsing that returns a discriminated union narrowed by `event.type`.
- Typed errors: `BillingError` subclasses with a `code` literal union a consumer can `switch` on.
- Works from ESM and CommonJS consumers on every supported Node.js line, from Deno and Bun, and from bundlers (Vite, webpack, esbuild).

### Non-functional requirements

- **The type surface is semver-governed.** A consumer on `^1.4.0` never gets a new compile error from `npm update`. This is the requirement every other design choice serves.
- **Consumer TypeScript window:** the SDK's `.d.ts` must type-check on every TypeScript release less than 2 years old. In December 2026 that is 5.8, 5.9, 6.0 and 7.0.
- **Consumer cost:** importing the SDK must add under 0.5 s of check time and under 60 MB of checker memory to a consumer's `tsc` run.
- **Zero runtime dependencies.** The client uses the platform `fetch`.
- **Release cadence:** a minor release every 2 weeks, at most one major per year.

### Explicitly out of scope

- The API contract design itself (resource naming, pagination shape, error envelope). [API Contracts and Schema Governance](../../backend/api_contracts_and_schema_governance/api_contracts_and_schema_governance.md) owns that.
- The OpenAPI-to-TypeScript generator internals. This study treats the generator as a box that writes annotated `.ts` files into `src/generated/`.
- Browser bundle size work beyond tree-shaking per resource.

### Clarifying questions worth asking in the interview

1. **Does the API version independently of the SDK?** If the server can add an enum member to a response at any time, a closed TypeScript union in the SDK is a lie that breaks exhaustive `switch` statements. The answer decides whether response enums are open or closed, and §4.5 shows why it is the most expensive question on the list.
2. **What is the oldest TypeScript you promise to support?** Without a written floor, every new syntax construct in your `.d.ts` is a silent breaking change for someone.
3. **Who are the CommonJS consumers, and are they still on a Node.js line without `require(esm)`?** This decides whether 1.0 ships dual format and whether 2.0 can drop it.
4. **Is "a fix to a wrong type" a patch?** It changes no runtime behaviour. The answer must be no, and the team must agree to that before the first release, not during an incident.

---

## 2. Scale Estimation

### The surface

```
API resources:                 22
Endpoints:                     140
Generated model types:         410   (requests, responses, enums, nested objects)
Hand-written source:           6,200 lines  (client, pagination, errors, webhooks)
Generated source:              38,400 lines (src/generated/*.ts, annotated by the generator)

Emitted declarations (one format):
  .d.ts files:                 96
  .d.ts total size:            1.1 MB
  Lines of declarations:       29,800
Two formats (1.x, ESM + CJS):  2 x 1.1 MB = 2.2 MB of .d.ts in the tarball
```

### The consumers

```
Weekly downloads (npm):                     180,000
Consumers on TypeScript (estimate):         70%  = 126,000
Consumers importing via require():          31% of installs in the 1.0 launch survey
Consumer TypeScript spread (estimate from a scan of 2,400 public dependents):
  7.0          22%
  6.0          41%
  5.9          19%
  5.8           9%
  older         9%   (outside the window, not supported)
```

The 9% below the window is the number that decides whether raising the floor is safe. Raising it from 5.8 to 6.0 would break 28% of TypeScript consumers (5.8 plus 5.9) with no runtime change, which is why the floor only moves in a major.

### Consumer check cost

```
Consumer fixture: 1 file, imports Billing, calls 12 endpoints.

  tsc --noEmit --extendedDiagnostics on the fixture
  Lines of Library:       +29,800   (our .d.ts, one format)
  Types:                  +18,400
  Instantiations:         +41,000
  Check time:             +0.31 s   (budget 0.5 s)
  Memory used:            +44 MB    (budget 60 MB)
```

The per-resource module split keeps this flat. A design that put all 140 endpoints into one mapped type over a 140-member union measured +2.4 s and +310 MB in a prototype, because every call site instantiated the whole map. §4.2 shows the split.

### Release volume

```
Minor releases per year:      26   (every 2 weeks)
Patch releases per year:      ~15  (runtime bug fixes only)
Major releases per year:      <= 1
Release gate runtime target:  < 4 min on a 4-vCPU CI runner
```

---

## 3. High-Level Architecture

The release pipeline is one directed chain. Every box consumes the previous box's output, so a check placed earlier than its input exists checks nothing.

```mermaid
flowchart LR
    classDef src  fill:#2c313a,stroke:#61afef,color:#abb2bf
    classDef step fill:#2c313a,stroke:#c678dd,color:#abb2bf
    classDef gate fill:#2c313a,stroke:#e5c07b,color:#abb2bf
    classDef ok   fill:#2c313a,stroke:#98c379,color:#abb2bf
    spec(["OpenAPI 3.1<br/>spec"]) --> gen("generator<br/>src/generated")
    hand(["hand-written<br/>client"]) --> emit
    gen --> emit("tsc emit<br/>isolatedDeclarations")
    emit --> map("exports map<br/>types first")
    map --> pack("npm pack<br/>tarball")
    pack --> pub("publint")
    pack --> attw("attw")
    pack --> tsd("tsd + version<br/>matrix")
    emit --> rep("API report<br/>billing.api.md")
    rep --> cls("semver<br/>classifier")
    pub --> rel(["publish"])
    attw --> rel
    tsd --> rel
    cls --> rel
    class spec,hand src
    class gen,emit,map,pack step
    class pub,attw,tsd,rep,cls gate
    class rel ok
```

Four stages, each owned by one module of this section:

| Stage | Produces | Fails when | Owned by |
|-------|----------|------------|----------|
| Emit | `.d.ts` per source file | an exported signature needs inference | [module 9](../declaration_files_and_library_authoring/declaration_files_and_library_authoring.md) |
| Resolve | `exports` map, one entry per format | a condition is in the wrong order or a file is missing | [module 8](../modules_resolution_and_package_exports/modules_resolution_and_package_exports.md) |
| Verify | `publint`, `attw`, `tsd` verdicts on the tarball | a consumer would resolve or type something wrong | [module 15](../testing_typed_code/testing_typed_code.md) |
| Classify | a required semver bump | the API report diff removes or changes a line | module 9 §6.6 |

### What each release adds to the chain

| Release | Change set | New chain element |
|---------|-----------|-------------------|
| 1.0.0 | First public release, dual ESM + CJS | Emit, resolve, verify. The API report is created and committed |
| 1.1.0 | 9 new endpoints, 31 new optional fields, 2 deprecations | The classifier. It reads the report diff and blocks a minor that removes anything |
| 2.0.0 | ESM only, TS floor 6.0, `metadata` narrowed from `any`, new pinned API version | The deprecation window, the floor change, and the `esm-only` attw profile |

### Sequence of one release

```mermaid
sequenceDiagram
    participant Dev as Engineer
    participant CI as CI release job
    participant Rep as API report
    participant Reg as npm registry
    Dev->>CI: merge with a changeset (minor)
    CI->>CI: tsc build, two formats
    CI->>Rep: api-extractor run
    Rep-->>CI: diff = 214 added lines, 0 removed
    CI->>CI: classifier says minor is enough
    CI->>CI: npm pack, then publint, attw, tsd matrix
    CI->>Reg: npm publish 1.1.0 with provenance
    Reg-->>Dev: 1.1.0 live
```

---

## 4. Component Deep Dives

### 4.1 Emit: `isolatedDeclarations` makes the surface explicit

The generator already writes annotations. The hand-written client did not, and an inferred return type in a public method is where an unexported helper type leaks into the declaration, or where an upstream `any` propagates outward with no error at all. `isolatedDeclarations` `[5.5]` removes the inference at every export boundary.

```json
// tsconfig.json (source build, TypeScript 7.0)
{
  "compilerOptions": {
    "target": "es2023",
    "module": "nodenext",
    "moduleResolution": "nodenext",
    "strict": true,
    "declaration": true,
    "declarationMap": true,
    "isolatedDeclarations": true,
    "verbatimModuleSyntax": true,
    "exactOptionalPropertyTypes": true,
    "noUncheckedIndexedAccess": true,
    "rootDir": "src",
    "outDir": "dist/esm",
    "skipLibCheck": true
  },
  "include": ["src/**/*"]
}
```

`exactOptionalPropertyTypes` matters for an SDK in particular. Without it, `{ description?: string }` accepts `{ description: undefined }`, and the API treats an explicit `null`-ish field as "clear this value" while an absent field means "leave it". With the flag on, the type tells the two apart, which matches the wire.

```ts
// BROKEN: inferred return type at a public boundary
// src/resources/invoices.ts
type Page<T> = { data: T[]; has_more: boolean; next_cursor: string | null }; // not exported

export class Invoices {
  constructor(private readonly http: HttpClient) {}

  list(params: InvoiceListParams = {}) {
    return this.http.get<Page<Invoice>>("/v1/invoices", params);
  }
}
```

```
src/resources/invoices.ts(7,12): error TS9013: Expression type can't be inferred with
--isolatedDeclarations.
```

That is the TypeScript 7.0 output, which points at the returned expression. `tsc6` reports the
same problem at the method name as `TS9008: Method must have an explicit return type annotation
with --isolatedDeclarations.` Either way the build stops.

Without the flag, this compiles. Declaration emit then either fails with a "cannot be named" error for `Page` or, if `http.get` returns `any` somewhere upstream, writes `list(params?: InvoiceListParams): any` into the `.d.ts` with no error. The consumer's autocomplete goes blank and nobody on the SDK team sees it, because the SDK's own tests run against `src/`.

```ts
// FIX: export the shape and annotate the boundary
// src/resources/invoices.ts
import type { HttpClient } from "../http.js";
import type { Invoice, InvoiceListParams } from "../generated/invoices.js";

export interface Page<T> {
  data: T[];
  has_more: boolean;
  next_cursor: string | null;
}

export class Invoices {
  constructor(private readonly http: HttpClient) {}

  list(params: InvoiceListParams = {}): Promise<Page<Invoice>> {
    return this.http.get<Page<Invoice>>("/v1/invoices", params);
  }
}
```

Turning the flag on in the hand-written 6,200 lines produced 212 errors. 180 were return types on public methods, 32 were exported `const` objects. It took one engineer 3 days. Each annotation is a sentence in the public contract that a reviewer can now read in the diff.

TypeScript 7 reports these errors from the native compiler. API Extractor (§4.4) runs on the TypeScript 6.0 API, because the API that 7.1 ships is a different one and API Extractor has not ported to it, so the SDK's `devDependencies` carry both:

```json
{
  "devDependencies": {
    "typescript": "^7.1.2",
    "typescript6": "npm:@typescript/typescript6@^6.0.2",
    "@microsoft/api-extractor": "^7.61.2",
    "@arethetypeswrong/cli": "^0.18.6",
    "publint": "^0.3.25",
    "tsd": "^0.33.0"
  }
}
```

### 4.2 Shape the surface so consumers pay little for it

Two shapes produce the same autocomplete and very different consumer check cost.

```ts
// Rejected: one mapped type over every endpoint
type Endpoints = {
  "POST /v1/invoices": { body: InvoiceCreateParams; res: Invoice };
  "GET /v1/invoices/{id}": { path: { id: string }; res: Invoice };
  // ... 138 more
};

export declare function request<K extends keyof Endpoints>(
  route: K,
  args: Omit<Endpoints[K], "res">,
): Promise<Endpoints[K]["res"]>;
```

Every call checks `K` against a 140-member key union and instantiates the indexed access. The prototype measured +2.4 s of consumer check time. The chosen shape is plain classes, one per resource, with methods that name their own types:

```ts
// Chosen: one class per resource, explicit signatures
export class Billing {
  readonly invoices: Invoices;
  readonly customers: Customers;
  readonly subscriptions: Subscriptions;
  // ... 19 more

  constructor(options: BillingOptions) {
    const http = new HttpClient(options);
    this.invoices = new Invoices(http);
    this.customers = new Customers(http);
    this.subscriptions = new Subscriptions(http);
  }
}
```

The checker only resolves `Invoices` when a consumer touches `billing.invoices`, so a consumer that calls 12 endpoints pays for 12 signatures. This is the lazy checking described in [The TypeScript Compiler and Type Performance](../the_typescript_compiler_and_type_performance/the_typescript_compiler_and_type_performance.md) §6.2, used on purpose.

Webhook events are the one place a large union is correct, because the consumer narrows it:

```ts
export type WebhookEvent =
  | { type: "invoice.paid"; data: { object: Invoice } }
  | { type: "invoice.payment_failed"; data: { object: Invoice } }
  | { type: "customer.deleted"; data: { object: DeletedCustomer } }
  // ... 61 more members, 64 in total
  ;

export declare function parseWebhook(
  payload: string,
  signature: string,
  secret: string,
): WebhookEvent;
```

64 members with a literal discriminant is cheap: narrowing by `type` is a single property lookup per member, not a cross-product.

### 4.3 Resolve: the `exports` map for two formats

Release 1.0 ships ESM and CJS because 31% of installs came through `require()`. A `.d.ts` describes module shape as well as types, so each format needs its own declaration file. The layout uses a nested `package.json` to mark the CJS folder:

```
dist/
  esm/index.js      esm/index.d.ts      (root package.json says "type": "module")
  cjs/index.js      cjs/index.d.ts
  cjs/package.json  -> { "type": "commonjs" }
```

TypeScript decides the format of `cjs/index.d.ts` from the nearest `package.json`, so the same declaration text is read as CommonJS there and as ESM under `esm/`.

```json
// BROKEN: one declaration for both formats, and "types" after "default"
{
  "name": "@acme/billing",
  "type": "module",
  "exports": {
    ".": {
      "import": "./dist/esm/index.js",
      "require": "./dist/cjs/index.js",
      "default": "./dist/esm/index.js",
      "types": "./dist/esm/index.d.ts"
    }
  }
}
```

Conditions match in object order, and `default` matches everything, so `types` is never reached. A consumer on `node16` resolves `import` to a `.js` file, finds no sibling declaration it trusts, and the import is typed from whatever fallback exists. Under `require`, a CJS consumer would read ESM-shaped declarations. `publint` and `attw` both flag it:

```
publint:  pkg.exports["."].types should be the first in the object as required by TypeScript
attw:     node16 (from CJS)   Masquerading as ESM
```

```json
// FIX: a types condition first inside each format branch
{
  "name": "@acme/billing",
  "version": "1.0.0",
  "type": "module",
  "exports": {
    ".": {
      "import": {
        "types": "./dist/esm/index.d.ts",
        "default": "./dist/esm/index.js"
      },
      "require": {
        "types": "./dist/cjs/index.d.ts",
        "default": "./dist/cjs/index.js"
      }
    },
    "./webhooks": {
      "import": {
        "types": "./dist/esm/webhooks.d.ts",
        "default": "./dist/esm/webhooks.js"
      },
      "require": {
        "types": "./dist/cjs/webhooks.d.ts",
        "default": "./dist/cjs/webhooks.js"
      }
    },
    "./package.json": "./package.json"
  },
  "files": ["dist", "src"],
  "sideEffects": false,
  "engines": { "node": ">=20.19" },
  "peerDependencies": { "typescript": ">=5.8" },
  "peerDependenciesMeta": { "typescript": { "optional": true } }
}
```

Three details in the fix carry weight. `./package.json` is exported so tools that read it through `require("@acme/billing/package.json")` keep working after `exports` hides everything else. `src` ships with `declarationMap` so go-to-definition lands in real source instead of a `.d.ts`. The `typescript` peer dependency is optional so JavaScript consumers do not install a compiler, while package managers still warn a TypeScript 5.6 consumer that they are below the floor.

The build is two `tsc` runs, one per format:

```json
// tsconfig.cjs.json
{
  "extends": "./tsconfig.json",
  "compilerOptions": {
    "module": "commonjs",
    "moduleResolution": "bundler",
    "outDir": "dist/cjs",
    "declarationMap": false
  }
}
```

Do not reach for `moduleResolution: node10` here out of habit. TypeScript 6.0 only deprecated it, but
7.0 rejects it with `error TS5108: Option 'moduleResolution=node10' has been removed`. With
`module: commonjs`, TypeScript 7.0 accepts `bundler`, which resolves the `.js`-suffixed imports in the
source and emits `require()` calls. 2.0 deletes this file.

### 4.4 Verify, then classify: the release gate

The gate runs against the packed tarball, because the tarball is what consumers install. Every check in this script reads an artifact the previous line produced.

```js
// scripts/release-gate.mjs
// Usage: node scripts/release-gate.mjs <declared-bump: patch|minor|major>
import { spawnSync } from "node:child_process";

const declared = process.argv[2];
if (!["patch", "minor", "major"].includes(declared)) {
  console.error("usage: release-gate.mjs patch|minor|major");
  process.exit(2);
}

function run(cmd, args) {
  const r = spawnSync(cmd, args, { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] });
  if (r.status !== 0) {
    console.error(`FAILED: ${cmd} ${args.join(" ")}`);
    process.stdout.write(r.stdout ?? "");
    process.exit(1);
  }
  return r.stdout;
}

// 1. Build both formats with the native compiler.
run("npx", ["tsc", "-p", "tsconfig.json"]);
run("npx", ["tsc", "-p", "tsconfig.cjs.json"]);

// 2. Pack exactly what npm will publish.
const tarball = run("npm", ["pack", "--silent"]).trim().split("\n").pop();

// 3. Packaging and resolution checks on the tarball.
run("npx", ["publint", tarball, "--strict"]);
run("npx", ["@arethetypeswrong/cli", tarball]);

// 4. Type tests resolve the package by name, through exports.
run("npx", ["tsd"]);

// 5. API report on tsc6 (API Extractor needs the 6.0 API).
run("npx", ["api-extractor", "run", "--local"]);

// 6. Classify the report diff against the declared bump.
const diff = run("git", ["diff", "--unified=0", "HEAD", "--", "etc/billing.api.md"]);
const required = classify(diff);
const rank = { patch: 0, minor: 1, major: 2 };
if (rank[declared] < rank[required]) {
  console.error(`Declared ${declared}, but the API report needs ${required}.`);
  process.exit(1);
}
console.log(`OK: declared ${declared}, required ${required}, tarball ${tarball}`);

function classify(unifiedDiff) {
  const lines = unifiedDiff.split("\n");
  const removed = lines.filter((l) => l.startsWith("-") && !l.startsWith("---"));
  const added = lines.filter((l) => l.startsWith("+") && !l.startsWith("+++"));
  const meaningful = (l) => l.slice(1).trim() !== "" && !l.slice(1).trim().startsWith("//");
  if (removed.some(meaningful)) return "major";
  if (added.some(meaningful)) return "minor";
  return "patch";
}
```

The classifier is deliberately blunt. Any removed or changed line in the report means major, any added line means minor. It has false positives: reordering two union members in a declaration shows as a removed line. TypeScript 7.0 makes that rarer, because `stableTypeOrdering` is always on and union order in emitted declarations is deterministic. A false positive costs a human 2 minutes to read the diff and override with a changeset note. A false negative costs every consumer a broken build, so the bias is correct.

The type tests run against the built package, resolved by name:

```ts
// test-d/billing.test-d.ts (run by tsd against the package)
import { expectType, expectError, expectAssignable, expectDeprecated } from "tsd";
import { Billing, type Invoice, type WebhookEvent, parseWebhook } from "@acme/billing";

const billing = new Billing({ apiKey: "k" });

expectType<Promise<Invoice>>(billing.invoices.create({ customer: "cus_1", currency: "eur" }));

// A wrong literal must stay an error in every minor.
expectError(billing.invoices.create({ customer: "cus_1", currency: "euro" }));

// Optional fields reject an explicit undefined (exactOptionalPropertyTypes).
expectError(billing.customers.update("cus_1", { description: undefined }));

// The webhook union narrows by type.
const ev = parseWebhook("{}", "sig", "whsec");
if (ev.type === "invoice.paid") {
  expectType<Invoice>(ev.data.object);
}
expectAssignable<WebhookEvent["type"]>("customer.deleted");

// 1.1: the old method is still present and marked deprecated.
expectDeprecated(billing.invoices.pay);
```

`tsd` ships its own TypeScript copy, so this file proves the declarations work on that compiler. The version matrix proves the window:

```bash
# CI matrix: one consumer fixture, every TypeScript in the support window
for v in 5.8 5.9 6.0 7.0; do
  npx -y -p "typescript@$v" tsc -p test-consumer/tsconfig.json --noEmit || exit 1
done
```

`test-consumer/` is a tiny project with `"@acme/billing": "file:../acme-billing-1.1.0.tgz"` in its dependencies and `skipLibCheck: false`. With `skipLibCheck` on, a `NoInfer<T>` in our declarations would silently degrade to `any` on a compiler that predates it, and the matrix would pass while proving nothing.

### 4.5 Release 1.1.0: what a minor may and may not contain

Release 1.1.0 adds 9 endpoints and 31 optional response fields, and deprecates `invoices.pay()` in favour of `invoices.finalize()`. The API report diff is additions only:

```
+ export interface InvoiceFinalizeParams {
+     auto_advance?: boolean;
+ }
  export class Invoices {
+     finalize(id: string, params?: InvoiceFinalizeParams): Promise<Invoice>;
+     /** @deprecated Use finalize(). Removed in 2.0.0. */
      pay(id: string): Promise<Invoice>;
```

The `@deprecated` tag is an addition to the report, so it fits in a minor, and editors draw a strikethrough at every call site. That strikethrough is the 2.0 migration guide, delivered 6 months early.

The API team also wanted 1.1 to add a fifth invoice status, `"uncollectible"`. It looks additive. It is not.

```ts
// BROKEN: widening a response union in a minor
// 1.0.0: export type InvoiceStatus = "draft" | "open" | "paid" | "void";
// 1.1.0:
export type InvoiceStatus = "draft" | "open" | "paid" | "void" | "uncollectible";

// Consumer code, unchanged, written against 1.0.0:
function label(s: InvoiceStatus): string {
  switch (s) {
    case "draft": return "Draft";
    case "open": return "Due";
    case "paid": return "Paid";
    case "void": return "Cancelled";
    default: return assertNever(s);
  }
}
function assertNever(x: never): never { throw new Error(`unexpected ${x}`); }
```

```
error TS2345: Argument of type '"uncollectible"' is not assignable to parameter of type 'never'.
```

The consumer's exhaustiveness check, the exact practice [Unions, Narrowing and Exhaustiveness](../unions_narrowing_and_exhaustiveness/unions_narrowing_and_exhaustiveness.md) teaches, turns our widening into their build failure. A response type that says more is a widened return, and module 9's table puts that in a major.

There are two honest designs. The first types response enums as open (`"draft" | "open" | (string & {})`), which never breaks and also never lets a consumer write an exhaustive `switch`. The second keeps them closed and makes the server keep them closed: each SDK major pins an API version, and the server never sends a value that did not exist in that version.

```ts
// FIX: pin the API version per SDK major, so a closed union stays true
// src/version.ts (written by the generator, annotated)
export const API_VERSION: "2026-03-01" = "2026-03-01";

// src/http.ts
import { API_VERSION } from "./version.js";

export class HttpClient {
  constructor(private readonly options: BillingOptions) {}

  async get<T>(path: string, query: object): Promise<T> {
    const res = await fetch(this.url(path, query), {
      headers: {
        Authorization: `Bearer ${this.options.apiKey}`,
        "Acme-Version": API_VERSION,
      },
    });
    return (await res.json()) as T;
  }

  private url(path: string, query: object): string {
    const u = new URL(path, this.options.baseUrl ?? "https://api.acme.test");
    for (const [k, v] of Object.entries(query)) {
      if (v !== undefined) u.searchParams.set(k, String(v));
    }
    return u.toString();
  }
}
```

The server maps `"uncollectible"` to `"open"` for clients on `2026-03-01`. The new status ships in 2.0 with the next pinned version. This is the same contract Stripe publishes for its SDKs (§6). The `as T` in `get` is the trust boundary: the SDK trusts the server it versions against, and it validates only webhook payloads, which arrive from the network unsigned until checked. The parse-at-the-edge reasoning is in module 10.

### 4.6 Release 2.0.0: three breaking changes in one major

Majors are expensive for consumers, so 2.0 batches every breaking change the team had queued.

**ESM only.** `require(esm)` is on by default from Node.js 20.19.0 and 22.12.0, and every supported Node.js line in December 2026 (22, 24 and 26) has it. A CommonJS consumer can `require("@acme/billing")` and get the ESM build, provided the module graph has no top-level `await`. TypeScript models this under `--module nodenext` since 5.8. The CJS build, its `tsconfig.cjs.json`, half the tarball and the dual-package hazard all go away.

```json
// 2.0.0 exports: one format
{
  "type": "module",
  "exports": {
    ".": { "types": "./dist/index.d.ts", "default": "./dist/index.js" },
    "./webhooks": { "types": "./dist/webhooks.d.ts", "default": "./dist/webhooks.js" },
    "./package.json": "./package.json"
  },
  "engines": { "node": ">=22" },
  "peerDependencies": { "typescript": ">=6.0" }
}
```

`attw` now runs with `--profile esm-only`, which ignores CJS resolution failures that are expected for an ESM-only package. The gate keeps a separate smoke test: a `.cjs` file that calls `require("@acme/billing")` on Node 22 and asserts the export exists. That test catches an accidental top-level `await`, which would make `require` throw `ERR_REQUIRE_ASYNC_MODULE`.

**TS floor 6.0.** Raising the floor lets the generator emit `NoInfer` and `const` type parameters without a second declaration copy. It breaks 28% of TypeScript consumers (the 5.8 and 5.9 share from §2), so it only ships here.

**`metadata` narrowed from `any`.** 1.x typed `metadata` as `Record<string, any>`. The API only accepts string values. The fix narrows a parameter, which module 9 classifies as major even though it changes no runtime behaviour:

```ts
// 1.x
export interface CustomerCreateParams { email: string; metadata?: Record<string, any> }
// 2.0
export interface CustomerCreateParams { email: string; metadata?: Record<string, string> }
```

The team wanted the stricter type sooner. In 1.3 it shipped as a new export instead of a changed one, `StrictCustomerCreateParams`, plus an overload. Consumers who wanted it opted in during 1.x, and 2.0 made it the only form. A tightening that ships as an addition can go in a minor. The same tightening shipped as an edit needs a major.

---

## 5. Design Decisions & Tradeoffs

| Decision | Chosen | Rejected | Why |
|----------|--------|----------|-----|
| Declaration emit | `tsc` with `isolatedDeclarations` | Inferred returns, or a declaration bundler | Every exported type is written in the source diff where review sees it. A bundler adds a tool on `tsc6` for a 96-file surface that does not need rolling up |
| Surface shape | One class per resource | One generic `request()` over an endpoint map | Consumer check time +0.31 s against +2.4 s. Lazy checking only helps if types are split |
| Formats in 1.x | Dual ESM + CJS with per-format `.d.ts` | ESM only from day one | 31% of installs used `require()`, and Node 20 was still in support at 1.0 |
| Formats in 2.0 | ESM only | Keep dual | Every supported Node line has `require(esm)`. Removes the dual-package hazard and half the tarball |
| Response enums | Closed unions plus an API version pinned per major | Open unions with `(string & {})` | Consumers keep exhaustive `switch`. Costs a server-side version transform |
| Breaking-change detection | API Extractor report plus a blunt diff classifier | Human judgment on each PR | A missed narrowing breaks every consumer. A false positive costs 2 minutes |
| Consumer TS window | Releases under 2 years old, floor in an optional peer dependency | No stated floor | Without a floor, each new construct in `.d.ts` is an unannounced break |
| Type tests | `tsd` on the package plus a `tsc` version matrix on a fixture | `expectTypeOf` on `src/` only | `src/` tests check types the consumer never reads. The tarball is the product |
| Tightening a wrong type | New export in a minor, swap in the next major | Patch release | A narrowed parameter is a major regardless of runtime behaviour |

### The trade nobody can avoid: closed versus open response unions

| Property | Closed union, pinned version | Open union |
|----------|------------------------------|------------|
| Consumer can write exhaustive `switch` | yes | no, `default` is mandatory and silent |
| Server can add a value without an SDK major | no | yes |
| Server cost | a version transform per breaking field | none |
| Consumer experience on upgrade | compile errors at exactly the places that need a new case | runtime surprises in the `default` branch |

An SDK whose API team will not pin versions must choose open unions and say so in the README. Picking closed unions without the server contract is the worst option: it promises exhaustiveness and breaks it in a minor.

---

## 6. Real-World Implementations

**Stripe (`stripe-node`)** publishes the contract this design copies. Its SDK versioning policy states that each SDK version uses the API version that is current at the time of its release, and that a major increment covers breaking changes such as adding a required parameter or changing a type, property, method or parameter. The TypeScript types describe that pinned API version. A consumer can override `apiVersion`, and Stripe's docs warn that the types may then be inaccurate. Preview features ship in separate SDK builds with a `-beta` suffix, so a preview type never enters a stable release line.

**Zod** ran the cleanest public experiment in shipping a new type surface without forcing a major on its dependents. Zod 4 first shipped inside `zod@3.25.0`, at the subpath `zod/v4`, while the package root stayed Zod 3. Library authors were told to build against `zod/v4/core`, which the docs describe as a permanent path, and to declare a peer range of `"^3.25.0 || ^4.0.0"`. When `zod@4.0.0` moved the root to Zod 4, libraries built on the subpath kept working. It is the subpath version of this study's "new export in a minor, swap in the next major" rule, applied to a whole library. Zod 4's release notes also report a type-level gain relevant to §4.2: a benchmark file went from more than 25,000 `tsc` instantiations on Zod 3 to about 175 on Zod 4.

**OpenAI (`openai-node`)** generates its TypeScript SDK from the OpenAI OpenAPI specification with Stainless, and states this in the README. Stainless's TypeScript target uses the built-in `fetch`, which makes generated SDKs free of runtime dependencies by default. That is the same split as this study: generated models, a thin hand-shaped client, and no HTTP dependency.

**AWS SDK for JavaScript v3** is the large-scale version of the per-resource split in §4.2. Each service is its own package (`@aws-sdk/client-s3`, `@aws-sdk/client-dynamodb`, and so on), generated by `smithy-typescript` from Smithy models. A consumer installs and type-checks only the services it uses, so the declaration cost scales with what the consumer imports, not with the size of AWS.

**DefinitelyTyped** sets the reference support window. It tests `@types` packages only on TypeScript versions less than 2 years old and publishes a `tsX.Y` dist-tag per compiler version, so an old compiler installs the last types that supported it. The 2-year floor in §1 is that policy applied to a bundled-types package.

---

## 7. Technologies & Tools

| Tool | Role | Note |
|------|------|------|
| TypeScript | Compiler and declaration emitter | 7.0 for the build. `isolatedDeclarations` since 5.5 |
| @typescript/typescript6 | The 6.0 compiler and API as `tsc6` | Needed by API Extractor, which has not ported to the 7.1 API |
| API Extractor | API report (`etc/*.api.md`) and release tags | The reviewable surface the classifier diffs |
| arethetypeswrong | Resolves the tarball as each consumer would | `--profile esm-only` from 2.0 |
| publint | Lints `package.json` against the tarball contents | Condition order, missing files, format mismatches |
| tsd | Type assertions against the built package | Ships its own TypeScript copy |
| Changesets | Declared semver bump per PR | The input the classifier compares against |
| npm provenance | Signed build attestation on publish | `npm publish --provenance` from CI |

---

## 8. Operational Playbook

### Release checklist

1. Merge PRs, each carrying a changeset that declares `patch`, `minor` or `major`.
2. The release job builds both formats (1.x) or one (2.0) with `tsc` 7.0.
3. `npm pack`. Every later check reads this tarball and nothing else.
4. `publint --strict`, then `attw` with the profile for the release line.
5. `tsd`, then the `tsc` version matrix over the support window with `skipLibCheck: false`.
6. `api-extractor run --local`, then the classifier against the declared bump.
7. `npm publish --provenance`. Tag the release and post the API report diff in the release notes.

### Triage table for consumer reports

| Report | First check | Usual cause |
|--------|-------------|-------------|
| "Types are `any` after upgrading" | `attw` on the published tarball | A condition order regression, or an inferred return that slipped past review before `isolatedDeclarations` |
| "New compile error on a minor" | API report diff for that version | A widened response union or a narrowed parameter classified wrong |
| "Works in ESM, untyped in CJS" (1.x) | Does `dist/cjs/package.json` exist in the tarball? | The nested `"type": "commonjs"` marker missing from `files` |
| "`ERR_REQUIRE_ASYNC_MODULE` on 2.0" | Grep the build for top-level `await` | A module that awaits at load time, which `require(esm)` refuses |
| "Errors on TypeScript 5.7" | The peer dependency floor | Consumer below the window. Point them at the last 1.x that supported it |

### The compatibility checklist for every PR

- Did any exported type lose a member, gain a required member, or narrow a parameter? Major.
- Did any response type gain a union member? Major unless the API version is unchanged and the server transforms it.
- Did a new construct enter the declarations (`NoInfer`, `const` type parameters, a newer utility type)? Check it against the floor.
- Did the API report change at all? If yes, the PR description quotes the diff.

---

## 9. Common Pitfalls & War Stories

### 9.1 The patch that narrowed `currency`

A 1.0.x patch changed `currency: string` to a union of 135 ISO 4217 literals to "fix autocomplete". No runtime change. The changeset said `patch` because the classifier did not exist yet in 1.0.x.

```ts
// Consumer code that compiled on 1.0.3 and failed on 1.0.4
const currency = config.get("currency"); // string
await billing.invoices.create({ customer: id, currency });
// error TS2322: Type 'string' is not assignable to type 'Currency'.
```

**Impact:** 41 GitHub issues in 48 hours, an estimated 3,100 failed CI pipelines across dependents (from issue reports and the download curve), and a 1.0.5 that reverted it. The narrowing shipped again as a new `CurrencyCode` export in 1.1 and as the parameter type in 2.0. The classifier in §4.4 was written that week.

### 9.2 `skipLibCheck` hid a broken declaration for 5 weeks

The version matrix ran with `skipLibCheck: true` copied from the main tsconfig. A generator change emitted `NoInfer<T>` in 1.2.0, while the floor was still 5.8. On 5.8 and newer it resolved. A consumer on 5.3 (below the floor, but the peer dependency was not yet declared) saw `NoInfer` resolve to an unknown type that degraded to `any` under `skipLibCheck`. Their app typed every `create()` argument as `any` for 5 weeks.

**Impact:** no error anywhere, one production incident in that consumer's billing integration (a wrong field name that the types would have caught), and the matrix fixture now sets `skipLibCheck: false`. The `typescript` peer dependency was added in the same release.

### 9.3 The masquerading CJS declaration

In a 1.x minor, `dist/cjs/package.json` was generated by a post-build script that a refactor deleted. The CJS `.d.ts` files were now read as ESM. `tsc` over `src/` passed. Runtime tests passed, because `require` loaded the right `.js`.

**Impact:** `attw` reported `Masquerading as ESM` on the first release job after the refactor and blocked the publish. Cost: 20 minutes. Without the gate, every `require()` consumer on `node16` resolution would have read ESM-shaped declarations for a CommonJS module. This is the one pitfall in this section that the pipeline caught before it shipped, and it is why the gate reads the tarball and not the repo.

### 9.4 The deprecation nobody saw

1.1 deprecated `invoices.pay()` with a line in the changelog only, no `@deprecated` tag. 2.0 removed it. 63% of the issues filed in the first week of 2.0 were about the removed method.

**Impact:** a 2.0.1 that re-added `pay()` as a deprecated alias for one more major. The rule now: nothing is removed in a major unless it carried an `@deprecated` JSDoc tag for at least 2 minors, enforced by `expectDeprecated` in the type tests of the release that adds the tag.

### 9.5 The 2.4-second import

The first prototype used the endpoint-map shape from §4.2. A design partner reported that adding the SDK raised their `tsc` from 11.2 s to 13.6 s and their editor hover latency on `billing.` from instant to about 1 s.

**Impact:** found before 1.0 because the team measured a consumer fixture with `--extendedDiagnostics`. Moving to per-resource classes cut the cost to +0.31 s. Measuring the consumer's compile, not the SDK's own, is the only way to see this cost.

---

## 10. Capacity Planning

### Release gate budget

```
Step                               Time (4 vCPU runner)
tsc build, two formats (1.x)       14 s   (7 s each, tsc 7.0)
npm pack                            2 s
publint --strict                    1 s
attw                                6 s
tsd                                 9 s
tsc matrix, 4 versions             48 s   (12 s each, run in parallel jobs: 12 s wall)
api-extractor (tsc6)               21 s
classifier                         <1 s
Total (serial)                    ~101 s
Total (matrix parallel)            ~65 s   (budget 4 min)
```

API Extractor is the slowest step because it runs on the JavaScript-based `tsc6`. A port to the TypeScript 7.1 API is the change that could make this step faster.

### Declaration size budget

```
1.x tarball:  2.2 MB .d.ts (two formats) + 1.9 MB .js + 1.4 MB src + maps  = 6.8 MB unpacked
2.0 tarball:  1.1 MB .d.ts + 0.95 MB .js + 1.4 MB src + maps              = 3.9 MB unpacked
Budget:       < 8 MB unpacked
```

### Consumer cost budget

The check-time budget (+0.5 s) is measured on every release against the fixture. A growth projection:

```
Endpoints today:       140   -> +0.31 s
Endpoints in 2 years:  ~260  (API adds ~5 per month)
Per-resource classes scale with endpoints a consumer USES, not endpoints that exist:
  fixture with 12 calls stays near +0.31 s
  a consumer touching all 22 resources: measured +0.9 s today, projected +1.5 s
```

If the "touch everything" consumer passes 1.5 s, the next step is splitting resources into subpath exports (`@acme/billing/invoices`), so a consumer never loads the root class that names all of them.

### Team capacity

```
Minor releases:     26 per year, ~1 engineer-hour each (mostly reviewing the report diff)
Majors:             1 per year, ~3 engineer-weeks (migration guide, codemod, deprecation audit)
Version matrix:     grows by one TypeScript release every 3-4 months, drops one every 3-4 months
```

---

## 11. Interview Discussion Points

**Q: Why must declaration emit, the `exports` map, the type tests and the semver policy happen in that order?**
**Short:** Each step consumes the previous step's output: tests can only check what the map points at, and semver can only classify a surface that emit made explicit.

`attw` and `tsd` resolve the package by name, so before `exports` is correct they test a fallback the consumer never reads. The semver classifier diffs an API report, and that report is only meaningful when every exported signature is written down, which is what `isolatedDeclarations` forces. Put any check before its input and it passes while proving nothing.

**Q: Your API adds a new value to a response enum. Is that a minor release of the SDK?**
**Short:** No, a response union that gains a member is a widened return type, and it breaks every consumer's exhaustive switch, so it needs a major or a server that hides it.

A consumer's `assertNever(s)` stops compiling the moment the union grows. Either the server pins an API version per SDK major and maps the new value to an old one for older clients, or the SDK types the enum as open with `(string & {})` and gives up exhaustiveness. Pick one and document it before 1.0.

**Q: A type fix changes no runtime behaviour. Why is it not a patch?**
**Short:** Consumers compile against the types, so narrowing a parameter or removing `any` produces new errors in their builds even though the JavaScript is identical.

The type surface is a public API checked by the consumer's compiler. Fixing `Record<string, any>` to `Record<string, string>` breaks every caller that passed a number. Ship the strict form as a new export in a minor if people want it early, and make it the only form in the next major.

**Q: Why does each format need its own `.d.ts` in a dual package?**
**Short:** A declaration file describes module shape as well as types, so one file cannot honestly describe both an ESM namespace and a CommonJS export.

TypeScript reads a `.d.ts` as ESM or CJS from its extension or the nearest `package.json` `type`. Serving ESM declarations under `require` is what `attw` reports as `Masquerading as ESM`. A nested `package.json` with `"type": "commonjs"` in the CJS output folder is the lightest fix.

**Q: Why put `types` first inside each `exports` branch?**
**Short:** Conditions match in object order and `default` matches everything, so a `types` key after it is never read and the consumer falls back to an untyped or wrong file.

`publint` reports this ordering directly. The failure is quiet because a top-level `types` field can hide it for resolvers that ignore `exports`, while every modern resolver reads only the condition.

**Q: When is it safe to drop the CommonJS build?**
**Short:** When every Node.js line you support runs `require(esm)` by default, which is true from 20.19.0 and 22.12.0, and your module graph has no top-level `await`.

A CJS consumer can then `require()` the ESM build directly. Top-level `await` makes `require` throw `ERR_REQUIRE_ASYNC_MODULE`, so keep a `.cjs` smoke test in the gate. It is still a major: CJS consumers on older Node lines lose the package.

**Q: How do you choose the oldest TypeScript version you support?**
**Short:** Adopt a written window such as releases under 2 years old, declare the floor in an optional `typescript` peer dependency, and type-test every version inside it.

The floor is set by the newest construct in your `.d.ts`, not by your own compiler. Raising it breaks consumers below it with no runtime change, so the floor only moves in a major. The matrix must run with `skipLibCheck: false`, or unresolved new constructs degrade to `any` and the matrix passes on broken output.

**Q: Why run the type tests against the packed tarball instead of the source?**
**Short:** The tarball is what consumers install, and only it exercises the emitted declarations, the exports map and the files list together.

`tsc` over `src/` checks the source types, which no consumer reads. A deleted `package.json` marker, a missing file in `files`, or a wrong condition passes every source test and fails every consumer.

**Q: How do you detect a breaking type change automatically?**
**Short:** Commit an API report of the public surface, diff it in CI, and treat any removed or changed line as major and any added line as minor.

API Extractor produces the report. The classifier is intentionally blunt: a false positive costs a reviewer 2 minutes, while a false negative breaks every dependent build. `stableTypeOrdering`, always on in TypeScript 7.0, removes most reorder noise from the diff.

**Q: Why do API Extractor and similar tools still need TypeScript 6 in a TypeScript 7 project?**
**Short:** The programmatic API in TypeScript 7.1 replaces the 6.0 Compiler API instead of extending it, so a tool that has not ported needs the `@typescript/typescript6` package.

API Extractor 7.61.2 pins TypeScript 6.0.3. The project builds with the native compiler and keeps `typescript6` as an npm alias in `devDependencies` for API Extractor. The report step is the slowest in the gate for this reason.

**Q: How do you keep the SDK cheap for consumers to type-check?**
**Short:** Split the surface into explicit per-resource signatures so the lazy checker only resolves what a consumer touches, and measure a consumer fixture on every release.

One generic `request()` over a 140-member endpoint map made every call site instantiate the map and cost +2.4 s. Per-resource classes cost +0.31 s. AWS SDK v3 applies the same idea at package level with one package per service.

**Q: How do you deprecate something so the major does not surprise anyone?**
**Short:** Add a `@deprecated` JSDoc tag in a minor so editors strike through every call site, keep it for at least 2 minors, and assert it with `expectDeprecated`.

A changelog line reaches almost nobody. The tag reaches every consumer's editor. Removing a method without that window produced a 2.0.1 that put it back.

**Q: How did Zod ship a new major type surface without forcing a major on its dependents?**
**Short:** Zod 4 first shipped inside `zod@3.25` at the subpath `zod/v4`, so libraries could support both majors with one peer range before the root moved.

Library authors built on `zod/v4/core` and declared `"^3.25.0 || ^4.0.0"`. When 4.0.0 moved the package root, those libraries kept working. It is a new export in a minor at package scale.
