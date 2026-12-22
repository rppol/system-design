# Case Study: Migrate a 400k-Line JavaScript Monorepo to TypeScript

## Intuition

> **Design intuition**: A migration this size is not one change. It is three changes that each have a correct order on their own: convert files (leaf first), turn on strictness (cheap flags first, `strictNullChecks` last), and add structure (project references, so packages build and check on their own). Each module in this section teaches one of those orders well. Run all three at once and they collide: a composite project forces `declaration: true` on JavaScript files still under `allowJs`, a project with `strictNullChecks` off writes `.d.ts` files that lie to a strict consumer, and legacy import cycles block project references before any file is converted. You cannot follow all three orders. You have to pick one to lead, and you pay for the other two arriving late.

**Key insight for this design**: put strictness and conversion first, inside **one program**, and let each package **earn** its project reference only when it holds zero JavaScript and passes `strictNullChecks`. The price is 6 months without incremental build skipping and without compiler-enforced boundaries, plus a type-aware lint job that becomes the slowest thing in CI. TypeScript 7.0 is what makes that price affordable: one program over 400,000 lines checks in about 9 seconds on the native compiler, so the main reason to split early (check time) is mostly gone. The reasons that remain (boundaries, editor memory, per-package strictness) can wait until the code is ready for them.

Prerequisite modules:
[TypeScript Fundamentals and tsconfig](../typescript_fundamentals_and_tsconfig/typescript_fundamentals_and_tsconfig.md) owns the strict flags and their cost order.
[TypeScript in Large Codebases](../typescript_in_large_codebases/typescript_in_large_codebases.md) owns project references, composite builds and the leaf-first migration.
[The TypeScript Compiler and Type Performance](../the_typescript_compiler_and_type_performance/the_typescript_compiler_and_type_performance.md) owns check-time measurement and the `tsc6` API gap.
[Declaration Files and Library Authoring](../declaration_files_and_library_authoring/declaration_files_and_library_authoring.md) owns what declaration emit can and cannot name.

---

## 1. Requirements Clarification

### The system

A commerce product in one pnpm workspace:

```
apps/
  web/        React 19 SPA            118k lines JS
  api/        Express HTTP service     96k lines JS
  worker/     queue consumers          31k lines JS
packages/
  core/       domain models, money     38k lines JS
  db/         query layer              29k lines JS
  billing/    pricing, invoices        27k lines JS
  auth/       sessions, tokens         14k lines JS
  ui/         design system            24k lines JS
  events/     event schemas, bus        9k lines JS
  utils/      shared helpers            8k lines JS
  config/     env and flags             6k lines JS
                                      ---------
                                      400k lines, 3,300 files
```

Babel transpiles everything. Jest runs 14,000 tests. About 6% of files carry JSDoc types. 90 engineers in 12 teams merge about 140 pull requests per day, and the product roadmap does not stop for the migration.

### Functional requirements

- Every file is `.ts` or `.tsx` under full `strict` at the end, with zero `@ts-ignore` and a bounded, owned count of `@ts-expect-error`.
- Every package is a composite project with `references`, so `tsc --build` skips unchanged packages and the compiler rejects an import that crosses a package boundary without a declared dependency.
- No feature freeze, no long-lived migration branch, no week where the team cannot ship.
- New code is TypeScript from week 1.

### Non-functional requirements

- **Duration:** 12 months to the end state.
- **CI type-check budget:** under 3 minutes wall time on every pull request, including type-aware lint.
- **Editor budget:** the language server under 3 GB of memory on a 16 GB laptop.
- **Regression rule:** no change may increase the strict error count of a file already on the strict list, or the number of suppressions in a package.

### Explicitly out of scope

- Replacing Babel or webpack. Type-checking runs as its own job. The build keeps transpiling, and the move to a faster bundler belongs to [`../../frontend_platform/`](../../frontend_platform/README.md).
- Rewriting any module while converting it. A conversion diff is a rename plus annotations. Logic changes go in separate pull requests.
- Typing third-party packages with no types, beyond a local `.d.ts` stub per package.

### Clarifying questions worth asking in the interview

1. **Which order do you lead with: files, flags, or structure?** This is the real question. The other answers follow from it, and §4.1 shows why the three cannot all lead.
2. **What does the type check cost today, on TypeScript 7.0?** If one program checks in seconds, splitting for speed is premature. If it takes minutes, structure has to come earlier and the design changes.
3. **Is there an import cycle between packages?** A cycle blocks project references outright (`TS6202`). Untangling it can take longer than converting the packages involved.
4. **Who owns the migration?** A platform team of 3 engineers cannot convert 3,300 files. They can build the tooling, convert the leaves and keep the ratchets honest while feature teams convert what they touch.

---

## 2. Scale Estimation

### Code and errors

```
Files:                         3,300   (avg 121 lines)
JSDoc-typed files:             ~200    (6%)

Measured on day 0 (tsc 7.0, one program, allowJs + checkJs on, strict off):
  JavaScript check errors:     21,400
With strict on (estimate from a 10% sample renamed to .ts):
  noImplicitAny errors:        ~19,000
  strictNullChecks errors:     ~31,000   (about 60% of strict errors, in line with module 1)
  everything else:             ~2,000
```

### Conversion throughput

```
Leaf files (no first-party imports):          1,050
Middle files:                                 1,700
Root files (apps, entry points):                550

Throughput per engineer-week (module 14 figures):
  leaf files       ~40 per week
  root files       ~8 per week

Platform team (3 engineers, codemod + review):   ~240 files/week at the leaves
Touch-to-convert by feature teams:
  distinct JS files touched per week (git log, 8-week average):  ~260
  converted under the rule (files < 200 lines, or leaves):       ~90 per week

Combined:  ~330 files/week while leaves last, ~120 files/week after
Projection: 1,050 leaves in ~4 months, everything converted by month 9,
            strictNullChecks finished by month 11
```

### Type-check cost

```
One program, all 3,300 files (allowJs on, JS files parsed and bound, not checked):
  tsc 7.0 (--checkers 4):     ~9 s      memory ~2.4 GB
  tsc6 (6.0 API):             ~78 s     memory ~3.1 GB

Type-aware lint (typescript-eslint, runs on the 6.0 API):
  full repo:                  ~6 min
  changed files only, PR:     ~45 s
```

The lint row is the line that matters. TypeScript 7.0 cuts the type check by about 8x. Lint still runs on the 6.0 API, as [module 12](../the_typescript_compiler_and_type_performance/the_typescript_compiler_and_type_performance.md) §6.5 explains, so lint becomes the long pole of CI the week the repo moves to 7.0.

### Strict-list growth

```
Strict-null allowlist (files in tsconfig.snc.json):
  month 3:      400
  month 6:    1,500
  month 9:    2,600
  month 11:   3,300 -> delete the overlay, strictNullChecks on in the base config
```

---

## 3. High-Level Architecture

### The three orders, and where they collide

```mermaid
flowchart LR
    classDef src  fill:#2c313a,stroke:#61afef,color:#abb2bf
    classDef hot  fill:#2c313a,stroke:#e06c75,color:#abb2bf
    classDef note fill:#2c313a,stroke:#e5c07b,color:#abb2bf
    files(["Files: leaf first<br/>module 14"]) --> c1("JS still present<br/>in a package")
    struct(["Structure: references<br/>module 14, module 12"]) -.-> c1
    struct -.-> c2("per-package<br/>strict flags")
    flags(["Flags: strictNullChecks<br/>last, module 1"]) --> c2
    struct -.-> c3("legacy import<br/>cycles")
    c1 --> x1(["composite forces .d.ts<br/>from JavaScript"])
    c2 --> x2(["non-strict .d.ts<br/>drops undefined"])
    c3 --> x3(["TS6202 blocks<br/>the reference"])
    class files,struct,flags src
    class c1,c2,c3 note
    class x1,x2,x3 hot
```

The dotted lines start at Structure, which is part of all three collisions. Each collision is real and reproducible on TypeScript 7.0. §4.1 shows the compiler output for all three.

### The chosen sequence

```mermaid
flowchart LR
    classDef src  fill:#2c313a,stroke:#61afef,color:#abb2bf
    classDef step fill:#2c313a,stroke:#c678dd,color:#abb2bf
    classDef ok   fill:#2c313a,stroke:#98c379,color:#abb2bf
    p0(["Phase 0<br/>one program,<br/>lint boundaries"]) --> p1("Phase 1<br/>convert files<br/>leaf first")
    p1 --> p2("Phase 2<br/>strictNullChecks<br/>allowlist")
    p2 --> p3("Phase 3<br/>package earns<br/>composite")
    p3 --> p4(["End state<br/>references,<br/>full strict"])
    class p0 src
    class p1,p2,p3 step
    class p4 ok
```

Phases 1, 2 and 3 overlap in time. They do not overlap per package. A package enters phase 3 only after phases 1 and 2 are complete for it, and the compiler enforces part of that order by itself: a project can only reference a composite project (`TS6306`), so composite packages appear from the leaves of the dependency graph upward.

### One file's path through the phases

```mermaid
stateDiagram-v2
    classDef hot  fill:#2c313a,stroke:#e06c75,color:#abb2bf
    classDef step fill:#2c313a,stroke:#c678dd,color:#abb2bf
    classDef ok   fill:#2c313a,stroke:#98c379,color:#abb2bf
    [*] --> UncheckedJS
    UncheckedJS --> CheckedJS: touched,<br/>ts-check added
    UncheckedJS --> Renamed: leaf, codemod batch
    CheckedJS --> Renamed: imports all .ts
    Renamed --> Listed: imports all listed
    Listed --> InComposite: package<br/>passes gate
    InComposite --> [*]
    class UncheckedJS hot
    class CheckedJS,Renamed step
    class Listed,InComposite ok
```

A file never skips a state, and the only backward edge in practice is a revert. The two gates
that matter are both import-based: a file can be renamed once its imports are TypeScript, and it
can join the allowlist once its imports are listed. Both rules push the work from the leaves up.

### Phase gates

| Phase | Entry condition | Exit condition | Enforced by |
|-------|-----------------|----------------|-------------|
| 0 | none | root tsconfig green with `allowJs`, deep cross-package imports banned | CI type check, ESLint `no-restricted-imports` |
| 1 (per file) | file is a leaf, or all its imports are `.ts` | file renamed, compiles under `strict` minus `strictNullChecks` | suppression ratchet per package |
| 2 (per file) | all first-party imports already on the allowlist | file on the allowlist, zero errors under the overlay | `snc-eligible` script, overlay check in CI |
| 3 (per package) | zero `.js` files, every file on the allowlist | package is composite and referenced | `check-composite` gate, `tsc --build` |

---

## 4. Component Deep Dives

### 4.1 The collision, reproduced

All three outputs below come from `tsc` 7.0.2.

**Collision 1: composite plus `allowJs`.** `composite: true` forces `declaration: true`, and `composite` cannot turn it off:

```
tsconfig.json(1,101): error TS6304: Composite projects may not disable declaration emit.
```

So every JavaScript file inside a composite project gets a `.d.ts` inferred from its code. With `checkJs: false` nothing reports on the quality of that inference. Given this legacy file:

```js
// packages/billing/src/legacy.js
module.exports.makeThing = function (cfg) {
  return { id: cfg.id, nested: { a: [1, 2] } };
};
class Hidden { constructor() { this.x = 1; } }
module.exports.make = function () { return new Hidden(); };
```

`tsc --build` writes, with no error and no warning:

```ts
// packages/billing/dist/legacy.d.ts
export declare var makeThing: (cfg: any) => {
    id: any;
    nested: {
        a: number[];
    };
};
export declare var make: () => Hidden;
declare class Hidden {
    x: number;
    constructor();
}
```

A strict TypeScript file in `apps/web` that imports `makeThing` now reads `cfg: any` and `id: any` from a declaration file, which is exactly the place nobody reviews. The discipline that would catch it, `isolatedDeclarations`, cannot be switched on while JavaScript is present:

```
tsconfig.json(1,43): error TS5053: Option 'allowJs' cannot be specified with option 'isolatedDeclarations'.
```

TypeScript issue #58262 asks for that restriction to be lifted, and it is still open.

**Collision 2: per-package strictness.** Project references let each package set its own flags, which is how module 1 recommends turning on `strictNullChecks` "per directory". The flags govern the package's own files, but the package's `.d.ts` is what its dependents read. In a package with `strictNullChecks: false`:

```ts
// packages/billing/src/coupons.ts
export interface Coupon { code: string; percentOff: number }
export function findCoupon(all: Coupon[], code: string) {
  const c = all.find((x) => x.code === code);
  return c ? c : undefined;
}
```

emits:

```ts
// packages/billing/dist/coupons.d.ts
export declare function findCoupon(all: Coupon[], code: string): Coupon;
```

Without `strictNullChecks`, `undefined` belongs to every type, so `Coupon | undefined` reduces to `Coupon` and the declaration says so. A strict consumer reads `Coupon`, calls `.code` on it without a check, and the compiler agrees. The strict package is only as strict as the least strict package it references.

Paths in the next two outputs are shortened to the repo root.

**Collision 3: cycles.** `core` imports a formatter from `billing`, and `billing` imports `Money` from `core`. Adding references both ways:

```
error TS6202: Project references may not form a circular graph. Cycle detected:
packages/core/tsconfig.json
packages/billing/tsconfig.json
```

And a file that reaches outside its project by a relative path fails the closed-input rule that composite needs:

```
error TS6307: File 'packages/shared/money.ts' is not listed within the file list of project
'packages/billing/tsconfig.json'. Projects must list all files or use an 'include' pattern.
```

The repo has 11 cross-package cycles and 214 relative imports that cross a package folder. Structure-first means fixing all of them before the first reference works.

### 4.2 The decision: lead with strictness and conversion in one program

| Lead with | First benefit | What arrives late, and the cost |
|-----------|---------------|---------------------------------|
| Structure (references first) | Incremental builds, compiler-enforced boundaries | Every JS file emits an `any`-filled `.d.ts` (collision 1). Per-package strictness leaks (collision 2). 11 cycles block week 1 (collision 3) |
| Files and strictness, one program (chosen) | Every converted file is checked by the strictest flags it can pass, from week 1 | No build skipping for ~6 months. Boundaries enforced by lint, not the compiler. Lint becomes the slowest CI job |
| Strictness only, no conversion (`checkJs` everywhere) | Types in JSDoc without renames | JSDoc typing is slower to write than TS, and 7.0 reads less JSDoc than 6.0 did. The rename still has to happen later |

The chosen order wins on one measured fact: on TypeScript 7.0, one program over the whole repo checks in about 9 seconds. Splitting early would save seconds of check time and cost months of collisions. On TypeScript 6.0 the same program takes about 78 seconds, and that changes the trade: at that cost per PR, earlier structure starts to pay. The design is tied to the compiler version, and the document says so.

### 4.3 Phase 0: one program, boundaries by lint

```json
// tsconfig.json (repo root, phase 0 to phase 2)
{
  "compilerOptions": {
    "target": "es2023",
    "module": "nodenext",
    "moduleResolution": "nodenext",
    "jsx": "react-jsx",
    "noEmit": true,
    "allowJs": true,
    "checkJs": false,
    "strict": true,
    "strictNullChecks": false,
    "skipLibCheck": true,
    "verbatimModuleSyntax": true,
    "types": ["node", "jest"]
  },
  "include": ["apps/*/src/**/*", "packages/*/src/**/*", "types/**/*.d.ts"]
}
```

`strict: true` with `strictNullChecks: false` is legal and is the standard partial-migration setting. Every renamed file is held to `noImplicitAny`, `strictFunctionTypes`, `useUnknownInCatchVariables` and the rest from the moment it becomes `.ts`. JavaScript files enter the program so TypeScript files can import them, and nothing reports on them.

Phase 0 also does the boundary work that phase 3 will need, while it is still cheap. The 214 deep relative imports become package imports, and a lint rule stops new ones:

```js
// eslint.config.js (phase 0)
export default [
  {
    files: ["apps/**/*.{js,ts,tsx}", "packages/**/*.{js,ts,tsx}"],
    rules: {
      "no-restricted-imports": ["error", {
        patterns: [
          { group: ["../../packages/*", "../../../packages/*"],
            message: "Import the workspace package (@shop/x), not its folder." },
          { group: ["@shop/*/src/*"],
            message: "Deep imports are not a public API. Import the package root." },
        ],
      }],
    },
  },
];
```

The 11 cycles get a ticket each and a named owner, but they do not block anything until their packages reach phase 3. Figma's strict-null migration hit the same shape at a larger scale: its largest dependency cycle covered more than 500 files (§6).

### 4.4 Phase 1: convert leaf first, with a suppression ratchet

A codemod renames a batch of leaf files and adds `@ts-expect-error` above each remaining error, with a fixed reason so the suppressions can be counted and owned:

```ts
// After the codemod (packages/utils/src/currency.ts)
export function formatCents(cents: number, currency: string): string {
  // @ts-expect-error migration: Intl options typed from untyped config
  return new Intl.NumberFormat(locale(), config.moneyFormat).format(cents / 100);
}
```

`@ts-expect-error` and not `@ts-ignore`: when someone fixes the underlying type, the directive itself becomes an error (`Unused '@ts-expect-error' directive`), so a suppression cannot outlive its reason. The ratchet counts them per package and fails CI on any increase:

```js
// scripts/suppression-ratchet.mjs
// Usage: node scripts/suppression-ratchet.mjs [--update]
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const BASELINE = "migration/suppressions.json";
const MARK = "@ts-expect-error migration:";

const counts = {};
for (const root of ["apps", "packages"]) {
  for (const pkg of readdirSync(root)) {
    const src = join(root, pkg, "src");
    counts[`${root}/${pkg}`] = readdirSync(src, { recursive: true })
      .filter((f) => /\.(ts|tsx)$/.test(f))
      .reduce((n, f) => n + readFileSync(join(src, f), "utf8").split(MARK).length - 1, 0);
  }
}

const baseline = JSON.parse(readFileSync(BASELINE, "utf8"));
let failed = false;
for (const [pkg, n] of Object.entries(counts)) {
  const was = baseline[pkg] ?? 0;
  if (n > was) {
    console.error(`${pkg}: ${n} migration suppressions, baseline ${was}`);
    failed = true;
  }
}
if (process.argv.includes("--update") || !failed) {
  writeFileSync(BASELINE, JSON.stringify(counts, null, 2) + "\n");
}
process.exit(failed ? 1 : 0);
```

Counts only go down. The codemod raises a package's baseline in the same commit that converts its files, so the ratchet guards against new suppressions written by hand, not against conversions.

The touch-to-convert rule for feature teams is narrow on purpose: convert a JS file you edit if it has fewer than 200 lines or is a leaf. Otherwise add `// @ts-check` and fix what it reports. A rule that forces a 900-line conversion into a feature PR gets ignored within a month.

TypeScript 7.0 reads less JSDoc than 6.0, so the ~200 JSDoc-typed files get a separate pass before the compiler upgrade: `@enum` on an object, `@class` on a function, Closure-style function types and value names used as types all stop working. That table is in [module 14](../typescript_in_large_codebases/typescript_in_large_codebases.md) §6.6. Fixing it first keeps each conversion diff a pure rename.

### 4.5 Phase 2: `strictNullChecks` by allowlist

One program cannot set `strictNullChecks` per directory. An overlay config can: it extends the root, turns the flag on, and lists only the files that pass. This is the approach VS Code and Figma both published (§6).

```json
// tsconfig.snc.json (generated from migration/snc-allowlist.txt)
{
  "extends": "./tsconfig.json",
  "compilerOptions": { "strictNullChecks": true },
  "include": ["types/**/*.d.ts"],
  "files": [
    "packages/utils/src/currency.ts",
    "packages/utils/src/dates.ts",
    "packages/config/src/env.ts"
  ]
}
```

The list lives in a sorted text file, one path per line, so two teams adding files on the same day get a clean merge instead of a JSON conflict. A file is eligible when every first-party file it imports is already on the list. That rule stops a file from joining before its dependencies, which would import non-strict types into a strict file.

```js
// scripts/snc-eligible.mjs
// Prints .ts/.tsx files whose first-party imports are all on the allowlist.
// Uses the 6.0 API for preProcessFile. TypeScript 7.0 ships no programmatic API.
import ts from "@typescript/typescript6";
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { dirname, join, resolve, relative } from "node:path";

const root = process.cwd();
const listed = new Set(
  readFileSync("migration/snc-allowlist.txt", "utf8").split("\n").filter(Boolean),
);

// Workspace package name -> entry file, e.g. "@shop/core" -> "packages/core/src/index.ts"
const entries = new Map();
for (const group of ["packages", "apps"]) {
  for (const dir of readdirSync(group)) {
    const pj = join(group, dir, "package.json");
    if (!existsSync(pj)) continue;
    const { name } = JSON.parse(readFileSync(pj, "utf8"));
    for (const ext of [".ts", ".tsx", ".js"]) {
      const e = join(group, dir, "src", `index${ext}`);
      if (existsSync(e)) { entries.set(name, e); break; }
    }
  }
}

function resolveSpecifier(fromFile, spec) {
  if (entries.has(spec)) return entries.get(spec);
  if (!spec.startsWith(".")) return null; // third-party: not ours to list
  const base = resolve(dirname(fromFile), spec).replace(/\.(js|jsx|ts|tsx)$/, "");
  for (const cand of [".ts", ".tsx", ".js", "/index.ts", "/index.tsx", "/index.js"]) {
    if (existsSync(base + cand)) return relative(root, base + cand);
  }
  return null;
}

const candidates = ["packages", "apps"]
  .flatMap((group) => readdirSync(group).map((pkg) => join(group, pkg, "src")))
  .filter((src) => existsSync(src))
  .flatMap((src) => readdirSync(src, { recursive: true }).map((f) => join(src, f)))
  .filter((f) => /\.(ts|tsx)$/.test(f) && !f.endsWith(".d.ts") && !listed.has(f));
const eligible = candidates.filter((file) => {
  const info = ts.preProcessFile(readFileSync(file, "utf8"), true, true);
  return info.importedFiles.every(({ fileName }) => {
    const target = resolveSpecifier(file, fileName);
    if (target === null) return true;
    if (target.endsWith(".js")) return false; // importing JS: convert it first
    return listed.has(target);
  });
});

console.log(eligible.sort().join("\n"));
```

`ts.preProcessFile` only scans import syntax, so the script runs over 3,300 files in under 2 seconds on the 6.0 package, without building a program. A second script tries each eligible file against the overlay and appends the ones that compile clean, which is the auto-add loop VS Code used. CI runs `tsc -p tsconfig.snc.json` on every PR, so a change that breaks a listed file fails the build. In month 11, when the list holds every file, the overlay is deleted and `strictNullChecks` goes into the root config.

### 4.6 Phase 3: a package earns composite

A package becomes a composite project only when it has nothing left for collisions 1 and 2 to act on. The rule exists because the platform team broke it once (§9.1). The gate makes it mechanical:

```json
// BROKEN: packages/billing/tsconfig.json in month 2, structure first
{
  "compilerOptions": {
    "composite": true,
    "allowJs": true,
    "checkJs": false,
    "strictNullChecks": false,
    "rootDir": "src",
    "outDir": "dist"
  },
  "include": ["src"],
  "references": [{ "path": "../core" }]
}
```

This config compiles. It also publishes `any`-filled declarations for 61 JavaScript files and a `Coupon` return type with the `undefined` erased, to every app that references it.

```js
// FIX: scripts/check-composite.mjs, run in CI before tsc --build
// Fails if any composite project still has JavaScript or non-strict null checks.
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";

const hasJs = (dir) => readdirSync(dir, { recursive: true }).some((f) => /\.(js|jsx|cjs|mjs)$/.test(f));

function effectiveOptions(configPath) {
  const cfg = JSON.parse(readFileSync(configPath, "utf8"));
  if (!cfg.extends) return cfg.compilerOptions ?? {};
  const parent = effectiveOptions(join(configPath, "..", cfg.extends));
  return { ...parent, ...(cfg.compilerOptions ?? {}) };
}

const problems = [];
for (const group of ["packages", "apps"]) {
  for (const pkg of readdirSync(group)) {
    const cfgPath = join(group, pkg, "tsconfig.json");
    if (!existsSync(cfgPath)) continue;
    const o = effectiveOptions(cfgPath);
    if (!o.composite) continue;
    if (o.allowJs) problems.push(`${group}/${pkg}: composite with allowJs`);
    if (hasJs(join(group, pkg, "src"))) problems.push(`${group}/${pkg}: composite with .js files`);
    if (o.strict !== true || o.strictNullChecks === false) {
      problems.push(`${group}/${pkg}: composite without full strict`);
    }
  }
}

if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log("composite gate: ok");
```

The script reads `tsconfig.json` with `JSON.parse`, so the configs are kept free of comments. That is a small rule to state in the contributing guide, and much cheaper than pulling in a JSONC parser for one script.

Once a package passes, it gets the composite config and the root gains a reference:

```json
// packages/utils/tsconfig.json (phase 3, passed the gate)
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "composite": true,
    "isolatedDeclarations": true,
    "rootDir": "src",
    "outDir": "dist",
    "tsBuildInfoFile": "../../node_modules/.cache/tsbuildinfo/utils.json"
  },
  "include": ["src/**/*"]
}
```

`tsconfig.base.json` holds the root's compiler options with full `strict`, and without `allowJs`
or `noEmit`. `isolatedDeclarations` comes in at the same moment, because the JavaScript that blocked it (`TS5053`) is gone. From this point the package's `.d.ts` is written from explicit annotations only.

```json
// tsconfig.json (repo root, month 8: a mix of references and one remaining program)
{
  "extends": "./tsconfig.base.json",
  "compilerOptions": { "noEmit": true, "allowJs": true, "strictNullChecks": false },
  "include": ["apps/*/src/**/*", "packages/billing/src/**/*", "packages/db/src/**/*"],
  "references": [
    { "path": "./packages/utils" },
    { "path": "./packages/config" },
    { "path": "./packages/events" },
    { "path": "./packages/core" },
    { "path": "./packages/auth" },
    { "path": "./packages/ui" }
  ]
}
```

The root program now imports six packages through their emitted declarations and checks the remaining ones as source. When the last package and the three apps pass the gate, the root becomes a solution file with `"files": []` and references only.

### 4.7 Untyped third-party packages

The repo depends on 23 packages that ship no types and have no `@types` package. Each one
produces `Could not find a declaration file for module 'x'. ts(7016)` in every converted file
that imports it. The fast fix is a shorthand ambient module, and it is the wrong one:

```ts
// BROKEN: types/vendor/legacy-pdf.d.ts
declare module "legacy-pdf";
```

A shorthand declaration types every import from the module as `any`, so the error count drops to
zero and every value that crosses the import is unchecked. The `no-unsafe-*` lint rules then fire
in 40 files, or worse, nobody runs them on that path. The stub this repo uses declares the parts
the code calls, and returns `unknown` where the shape is not known yet:

```ts
// FIX: types/vendor/legacy-pdf.d.ts
declare module "legacy-pdf" {
  export interface RenderOptions {
    pageSize: "a4" | "letter";
    margins?: { top: number; bottom: number };
  }
  export function render(html: string, options: RenderOptions): Promise<Uint8Array>;
  export function inspect(doc: Uint8Array): unknown;
}
```

`unknown` forces the caller to narrow before use, which is the parse-at-the-boundary rule from
[Runtime Validation and Parse, Don't Validate](../runtime_validation_and_parse_dont_validate/runtime_validation_and_parse_dont_validate.md).
Each stub has an owning team in `CODEOWNERS`, and a stub is deleted the day its package ships
types. The 23 stubs total 410 lines, against an estimated 1,900 `any`-typed call sites the
shorthand form would have created.

---

## 5. Design Decisions & Tradeoffs

| Decision | Chosen | Rejected | Why |
|----------|--------|----------|-----|
| What leads | Conversion and strictness, one program | Structure first | All three collisions in §4.1 vanish if no composite package holds JS or non-strict code |
| Partial strictness | `strict: true`, `strictNullChecks: false` in the root, overlay for null checks | Per-package `strictNullChecks` via references | Per-package flags leak through `.d.ts` (collision 2). The overlay keeps one set of types |
| Overlay membership | Allowlist, eligible when all imports are listed | Denylist from day 1 | With 3,300 files and 31,000 expected errors, a denylist starts red. Figma switched to a denylist late in its migration, once the list was mostly full |
| Suppressions | `@ts-expect-error` with a fixed reason and a per-package ratchet | `@ts-ignore`, or `any` casts | `@ts-expect-error` errors when the reason disappears. Casts are invisible to counting |
| Conversion method | Codemod at the leaves plus touch-to-convert | Big-bang single PR | A big bang works when the code is already typed (Stripe from Flow). From untyped JS it produces tens of thousands of suppressions in one review |
| Cycles | Fix each when its packages reach phase 3 | Fix all 11 first | Cycle work then runs in parallel with conversion instead of blocking it |
| Boundaries before phase 3 | ESLint `no-restricted-imports` plus `exports` maps | Compiler-enforced via references | References are blocked by collisions 1 to 3. Lint holds the line for 6 months |
| Compiler | `tsc` 7.0 for checking, `tsc6` for typed lint and scripts | Stay on 6.0 until done | 9 s against 78 s per check is what makes the one-program phase affordable |

### What this design pays, stated plainly

| Cost | Size | Mitigation |
|------|------|------------|
| No incremental build skipping until month 6 to 8 | every PR checks the full program, ~9 s on 7.0 | affordable only because of 7.0. On 6.0 this design would add 78 s to every PR |
| Type-aware lint on one large program | ~6 min full, ~45 s changed files | lint only changed files on PRs, full lint nightly |
| Language server memory on one program | ~2.4 GB | within the 3 GB budget. Drops as packages move behind `.d.ts` |
| Boundary violations caught by lint only | 3 slipped through in 6 months (§9.3) | `exports` maps make most deep imports unresolvable anyway |
| Allowlist file churn | ~40 additions per day at peak | text file, one path per line, sorted, generated JSON |

---

## 6. Real-World Implementations

**VS Code** ran the allowlist approach this design copies. The codebase had about 1,800 TypeScript files and more than half a million lines. Turning on `strictNullChecks` produced some 4,500 errors. The team created `tsconfig.strictNullChecks.json` with zero files, added files one at a time, and treated a file as eligible when it imported only files already on the list. One script listed eligible files and another added them when they compiled clean. A CI step compiled the strict project, so a check-in that regressed a listed file broke the build. The end state deleted the temporary config and set the flag in the main one.

**Figma** started from the VS Code tooling for its own `strictNullChecks` migration. Its frontend had about 1,162 TypeScript files, and enabling the flag gave over 4,000 errors. During the migration the codebase grew from 376k to 464k lines, which is the "no feature freeze" constraint in numbers. Its largest dependency cycle was more than 500 files, close to half the codebase, the same obstacle as collision 3 at a larger scale. Figma later moved from an allowlist to a denylist with `exclude`, so new files compiled strict by default, and reported that null errors no longer appear in its error dashboard.

**Stripe** migrated the codebase behind the Stripe Dashboard, more than 3.7 million lines, from Flow to TypeScript in a single pull request merged on Sunday, March 6, 2022. A codemod adapted from Airtable's open-source Flow-to-TypeScript tool did the conversion, and a second pass added `@ts-expect-error` comments: over 97,000 at first, reduced to 37,000, about one per thousand lines. Stripe used project references to manage memory pressure on the compiler. The big bang worked because the code was already typed in Flow. It is the counterexample to "big bang never finishes", and the condition that made it work does not hold for untyped JavaScript.

**Airbnb** built `ts-migrate`, which takes a JavaScript or partly TypeScript project and returns one that compiles, with `@ts-expect-error` comments and `any` types to fix over time. Airbnb's post reports converting projects of more than 50,000 lines and 1,000 files in one day, and InfoQ's coverage put 86% of Airbnb's frontend (6 million lines) as converted at the time. Its README is direct about the trade: the output compiles, and the type safety work starts after.

**The TypeScript team** documents the JSDoc changes in 7.0 that phase 1 front-loads: values can no longer be used as types, `@enum` is not recognised, `@class` does not make a function a constructor, Closure-style function types are unsupported, and postfix `!` is gone. A repo with JSDoc-typed JavaScript sees new errors on the 7.0 upgrade before converting a single file.

---

## 7. Technologies & Tools

| Tool | Role | Note |
|------|------|------|
| TypeScript | Type checking for the whole program | 7.x native compiler, `--checkers 4` by default |
| @typescript/typescript6 | The 6.0 API and `tsc6` | Needed by typescript-eslint by default, and by `snc-eligible.mjs` |
| typescript-eslint | Type-aware lint, `no-unsafe-*` rules | The slowest CI job after the 7.0 upgrade |
| ts-migrate | Codemod that renames and suppresses | Airbnb's tool. Configure its suppression text to match the ratchet |
| pnpm | Workspace and package linking | `workspace:*` dependencies mirror the reference graph |
| Babel | Transpiles both JS and TS during the migration | Type checking is a separate job, so the build never waits for it |

---

## 8. Operational Playbook

### Weekly cadence

1. Monday: `snc-eligible.mjs` and the auto-add loop run in CI and open one PR with every file that now compiles clean under the overlay.
2. Platform team converts the next batch of leaf files with the codemod, one package per PR, about 80 files per PR.
3. Feature teams follow touch-to-convert. The PR template has one checkbox: "JS files I edited are converted or carry `// @ts-check`".
4. Friday: dashboard update. Files converted, allowlist size, suppression count per package, packages through the composite gate.

### CI jobs during the migration

| Job | Command | Wall time | Fails on |
|-----|---------|-----------|----------|
| Type check | `tsc -p tsconfig.json` (7.0) | ~9 s | any error in the root program |
| Null overlay | `tsc -p tsconfig.snc.json` (7.0) | ~7 s | an error in any listed file |
| Composite gate | `node scripts/check-composite.mjs` | <1 s | a composite package with JS or non-strict flags |
| Build graph | `tsc --build` over referenced packages | ~4 s, mostly skipped | errors in a composite package |
| Suppression ratchet | `node scripts/suppression-ratchet.mjs` | ~2 s | a package's count above baseline |
| Typed lint (PR) | ESLint on changed files | ~45 s | `no-unsafe-*` on changed lines |

### Triage table

| Symptom | First check | Usual cause |
|---------|-------------|-------------|
| A strict file reads a type with `any` inside | Which `.d.ts` did it come from? | A package went composite with JS still in it. The gate should have caught it |
| "Possibly undefined" never reported in a strict app | Is the source package on the allowlist? | It is referenced through a `.d.ts` emitted with `strictNullChecks: false` |
| `TS6307` after converting a file | Does it import across a package folder by relative path? | A deep import that phase 0's lint rule missed (dynamic `import()` with a template string) |
| Lint job over 3 min | Changed-file count in the PR | A codemod PR touching 300 files. Run it in the nightly full lint instead |
| New errors in `.js` files after the 7.0 upgrade | JSDoc tags in those files | `@enum`, `@class`, Closure-style types. Fix before converting |

### Definition of done for the whole migration

- `find apps packages -name "*.js" -path "*/src/*"` prints nothing.
- The root `tsconfig.json` has `"files": []` and only `references`. Every package passes `check-composite.mjs`.
- `tsconfig.snc.json` and `migration/snc-allowlist.txt` are deleted, and `strictNullChecks` comes from `strict` in the base config.
- `isolatedDeclarations` is on in every package.
- The suppression baseline is committed with an owning team per package, and the ratchet stays in CI after the migration ends.
- `@ts-ignore` is banned by lint (`@typescript-eslint/ban-ts-comment`), so new suppressions must be `@ts-expect-error`.

### Rolling a package back out of composite

1. Remove the package's entry from the root `references` and add its `src` back to the root `include`.
2. Remove `composite` and `isolatedDeclarations` from its tsconfig. Leave `strict` as it is.
3. Run `tsc -p tsconfig.json` and the null overlay. Both must be green before merging.
4. Open a ticket naming the gate condition that was missed. A rollback without one recurs.

The rollback in §9.1 took 25 minutes with these steps, most of it CI time.

---

## 9. Common Pitfalls & War Stories

### 9.1 The month-2 composite that put `undefined` into checkout

In month 2 the platform team made `@shop/billing` composite to "get structure in early", following the references-first reading of module 14. It still held 61 JavaScript files and had `strictNullChecks: false`. `findCoupon` was emitted as returning `Coupon`. `apps/web`, already strict in that area, read `findCoupon(all, code).code` without a check, and the compiler had no reason to object.

**Impact:** a production `TypeError: Cannot read properties of undefined (reading 'code')` when a user entered an expired coupon. 2,300 failed checkouts over 41 minutes before rollback. The composite flag was reverted the same day, and `check-composite.mjs` was written that week. Billing went composite again in month 7, after its last JS file was converted.

### 9.2 The ratchet that counted the wrong thing

The first ratchet counted total TypeScript errors under a strict config, as in module 14 §6.6. Converting a file adds its errors to the count, so every conversion PR failed the ratchet and needed a manual baseline bump. Within 3 weeks engineers bumped the baseline by habit, including in PRs that added new errors by hand.

**Impact:** about 400 hand-written suppressions accumulated before anyone noticed, found by a grep in week 4. The fix split the two concerns: the null overlay counts errors only for files on the allowlist (which must be zero), and the suppression ratchet counts `@ts-expect-error migration:` markers per package. A ratchet has to measure something that only moves in one direction for honest work.

### 9.3 A boundary violation lint did not see

Before phase 3, boundaries were enforced by `no-restricted-imports`. A worker module loaded a billing internal with ``await import(`../../packages/billing/src/${name}.js`)``. The template string defeated the lint pattern.

**Impact:** three such imports reached `main` in 6 months. All three surfaced as `TS6307` the day `billing` went composite, and they took 2 days to fix because one was a plugin loader with 14 callers. The compiler catches what lint cannot, but only after phase 3, which is the cost §5 lists.

### 9.4 Typed lint became the long pole the day 7.0 landed

The upgrade from 6.0 to 7.0 cut the type check from 78 s to 9 s. The CI job did not get faster, because full typed lint on the 6.0 API took 6 minutes and now dominated the pipeline. Engineers asked why "the faster compiler" changed nothing.

**Impact:** PR wall time stayed at about 7 minutes for 2 weeks, until lint moved to changed files only on PRs (45 s) with a full nightly run. The PR pipeline dropped to 2 minutes 10 seconds. Module 12 §10 describes the same trap.

### 9.5 JSDoc that stopped compiling on the upgrade

About 200 files carried JSDoc. On 7.0, 38 of them reported new errors, mostly `@enum` on objects and `/** @type {someValue} */` naming a value as a type. The upgrade PR had planned for zero JavaScript errors.

**Impact:** the 7.0 upgrade slipped by 6 days while the team fixed JSDoc in files they were going to convert within weeks anyway. The lesson in the playbook now: run `tsc` 7.0 over the JS files before the upgrade lands and fix them as a separate change.

### 9.6 The codemod that wrote value imports for types

The first codemod batch renamed 240 files and kept their import lines as written. The root config
has `verbatimModuleSyntax`, which requires a type to be imported with `import type`, because the
import is kept or removed exactly as written:

```
packages/billing/src/invoice.ts(1,10): error TS1484: 'Coupon' is a type and must be imported
using a type-only import when 'verbatimModuleSyntax' is enabled.
```

**Impact:** 1,900 `TS1484` errors in one PR, which the author first tried to suppress with the
migration marker. The ratchet rejected it, which is the ratchet doing its job. The fix was one
autofix pass of typescript-eslint's `consistent-type-imports` rule inside the codemod, run before
the suppression step. The codemod pipeline is now rename, type-import autofix, then suppression,
and a batch PR may not contain a suppression for an error that an autofix can remove.

---

## 10. Capacity Planning

### People

```
Platform team:                3 engineers, 12 months           = 36 engineer-months
Feature teams (touch-to-convert, ~6% overhead on 87 engineers) ~ 63 engineer-months
Cycle untangling (11 cycles, 2-8 days each)                    ~  3 engineer-months
Total:                                                         ~102 engineer-months
Per line migrated:            400,000 / 102 ~ 3,900 lines per engineer-month
```

### Timeline by package

```
Month   Packages that pass the composite gate
  3     utils, config
  5     events
  6     core (cycle with billing fixed in month 5), auth
  7     ui, billing
  9     db
 10     worker
 11     api
 12     web    -> root becomes a solution file, overlay deleted
```

### CI budget through the migration

```
                     Month 0   Month 6   Month 12
Type check (7.0)        9 s       9 s      ~3 s   (tsc --build skips unchanged packages)
Null overlay             -        7 s        -    (deleted)
Typed lint (PR)       45 s      45 s      30 s   (smaller programs per package)
Tests (Jest)          70 s      70 s      70 s
PR wall time      ~2m 10s   ~2m 20s   ~1m 50s   (budget 3 min)
```

### Error burn-down

```
noImplicitAny suppressions:   peaks at ~11,000 in month 4, ~1,200 by month 12
strictNullChecks errors:      31,000 estimated, fixed file by file through the overlay
@ts-expect-error at the end:  ~1,200, about 3 per 1,000 lines, each with an owning team
```

If a quarter falls behind by more than 15%, the lever is the platform team's codemod batch size at the leaves, not a freeze. The leaves are the cheapest files, and finishing them is what makes the middle files eligible.

---

## 11. Interview Discussion Points

**Q: Why can't you follow the leaf-first, strict-flag and project-reference orderings at the same time?**
**Short:** Composite projects force declaration emit on JavaScript still under allowJs, non-strict packages emit lying .d.ts files, and cycles block references, so one order has to lead.

Each ordering is correct alone. Combined, a composite package with JavaScript publishes `any`-filled declarations, a package with `strictNullChecks` off erases `undefined` from return types its dependents read, and 11 legacy cycles stop `tsc --build` before any file converts. Pick the lead order on purpose and write down what arrives late.

**Q: What exactly happens when a composite project contains JavaScript files?**
**Short:** Composite forces declaration: true, so tsc writes a .d.ts for each JS file from inference, often with any in it, and checkJs: false means nothing reports the quality.

A function with an untyped parameter becomes `(cfg: any) => {...}` in the emitted declaration. Strict dependents read that `.d.ts`, not the source. `isolatedDeclarations`, which would demand annotations, cannot be combined with `allowJs` at all (`TS5053`).

**Q: Why is per-package `strictNullChecks` through project references risky?**
**Short:** A package compiled without strictNullChecks reduces `T | undefined` to `T` in its emitted declarations, so strict consumers receive types that hide undefined.

The flag governs the package's own files, but dependents read its `.d.ts`. `findCoupon` written as `return c ? c : undefined` is emitted as returning `Coupon`. The strict consumer is only as safe as the least strict package it references.

**Q: How do you turn on `strictNullChecks` gradually inside one program?**
**Short:** Use an overlay tsconfig that extends the root, enables the flag, and lists only files whose first-party imports are already on the list, checked in CI.

VS Code and Figma both published this approach. The eligibility rule stops a file from joining before its dependencies. A text allowlist avoids merge conflicts, and when the list holds every file the overlay is deleted and the flag moves into the root config.

**Q: Why did TypeScript 7.0 change this migration plan?**
**Short:** One program over 400,000 lines checks in about 9 seconds on 7.0 against about 78 on 6.0, so splitting early for check time stops being worth the collisions it causes.

References still matter for boundaries, editor memory and per-package strictness, and those can wait until each package is ready. On 6.0, the cost per PR pushes structure earlier and the trade changes, so the design names its compiler version.

**Q: Your CI did not get faster after moving to TypeScript 7. Why?**
**Short:** Type-aware lint runs on the TypeScript 6.0 API by default, since support for the 7.1 API is experimental, so lint becomes the slowest job once the type check speeds up.

Full typed lint on one large program took 6 minutes. Linting only changed files on PRs, with a nightly full run, cut PR wall time to about 2 minutes. Measure the jobs separately before promising a number.

**Q: When is a big-bang migration the right call?**
**Short:** When the code is already typed in another system, as with Stripe's 3.7-million-line Flow to TypeScript move in one pull request, so the codemod maps types instead of inventing them.

From untyped JavaScript a big bang produces tens of thousands of suppressions in a single review, and the branch rebases against a moving trunk. Stripe still ended with 37,000 `@ts-expect-error` comments, about one per thousand lines.

**Q: Why `@ts-expect-error` and not `@ts-ignore` during a migration?**
**Short:** An `@ts-expect-error` becomes an error itself once the underlying problem is fixed, so suppressions cannot outlive their reason, while `@ts-ignore` stays silent forever.

Give every migration suppression a fixed reason string so a script can count them per package. Ratchet that count downward. `@ts-ignore` also hides future errors on the same line that did not exist when it was written.

**Q: What should a migration ratchet measure?**
**Short:** Something that only moves one way under honest work, such as suppressions per package or errors in already-listed files, not a global error count that conversions raise.

A global strict error count goes up every time a file is converted, so engineers learn to bump the baseline by habit. Split the concerns: listed files must have zero errors, and suppressions may only decrease.

**Q: How do you handle import cycles between packages that must become project references?**
**Short:** Ban new deep imports early with lint, then break each cycle when its packages are ready for composite, instead of fixing every cycle before conversion starts.

`TS6202` blocks a reference cycle outright. Fixing all cycles first puts weeks of untangling on the critical path. Figma's largest cycle covered more than 500 files, which shows how large this work can get.

**Q: When does a package get to become a composite project in this design?**
**Short:** When it holds zero JavaScript files, every file passes strictNullChecks, and a CI gate confirms both, so nothing it emits can carry inferred any or erased undefined.

The compiler enforces part of the order by itself: a project can only reference composite projects (`TS6306`), so composite packages appear from the leaves upward. `isolatedDeclarations` turns on in the same change, since the JavaScript that blocked it is gone.

**Q: How do you keep feature teams moving while they also convert code?**
**Short:** Make the rule narrow: convert a touched file if it is small or a leaf, otherwise add `// @ts-check`, and let a platform team convert leaves in codemod batches.

A rule that forces a 900-line conversion into a feature PR gets ignored. The platform team owns tooling, ratchets and leaf batches, and feature teams cover what they already touch. Together that is about 330 files per week while leaves last.

**Q: Why is `declare module "x";` a bad fix for an untyped dependency?**
**Short:** A shorthand ambient module types every import from it as any, so the missing-types error disappears and every value crossing that import goes unchecked.

Write a small stub that declares only the functions the code calls, and return `unknown` where
the shape is not known yet so callers must narrow. Give each stub an owner and delete it when the
package ships its own types.

**Q: What breaks when a codemod renames files under `verbatimModuleSyntax`?**
**Short:** Imports that bring in only types must become `import type`, so a rename that keeps value imports for types fails with TS1484 at every such line.

`verbatimModuleSyntax` keeps or drops each import exactly as written, so the compiler cannot
elide a type import for you. Run an autofix for type-only imports inside the codemod, before the
suppression step, so suppressions are never added for errors a tool can remove.

**Q: Why keep the suppression ratchet after the migration is finished?**
**Short:** The remaining suppressions are still unchecked code, and without the ratchet new ones arrive at the rate engineers meet hard type errors under deadline.

The end state has about 1,200 owned `@ts-expect-error` comments. Keeping the per-package count in
CI makes each new one a visible decision in review, and the count keeps falling as owners fix them.
