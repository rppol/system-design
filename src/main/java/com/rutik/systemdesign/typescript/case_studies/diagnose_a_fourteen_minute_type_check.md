# Diagnose a Fourteen-Minute Type Check

## Intuition

> **A slow type check with one cause is a search problem. A slow type check with three causes
> is an attribution problem.** Each cause multiplies the others, so removing any one of them
> alone looks like a large win, and the wins do not add up. The team that guesses picks the
> cause it already suspects, sees a real improvement, and stops while the build is still slow.

**Key insight:** every example in
[The TypeScript Compiler and Type Performance](../the_typescript_compiler_and_type_performance/the_typescript_compiler_and_type_performance.md)
has exactly one cause and one fix. Production builds rarely do. This study takes a monorepo
whose CI type check grew from 3m 38s to 14m 02s over five months, on TypeScript 7.0. Three
independent changes caused it, and a fourth change took the blame. The method is the lesson:
measure per project, trace the worst project, prove each suspect from the trace, then remove
each cause alone and in sequence. The single-removal savings add to more than the total. That
gap is the compounding, and it decides the order in which you fix things.

The study stops at the compiler's process boundary. It does not redesign CI, the bundler or
the lint job. Lint cost on TypeScript 7.0 belongs to
[Linting, Formatting and Code Quality](../../frontend_platform/linting_formatting_and_code_quality/linting_formatting_and_code_quality.md).

---

## 1. Requirements Clarification

### Functional requirements

- **Find every cause that contributes more than 30 seconds** to the CI type check, with
  evidence from the compiler, not from a profile of opinion in the team channel.
- **Rank the causes by payoff.** Payoff is seconds saved per engineering day, measured in the
  order the fixes will actually land, because the saving of a fix depends on which fixes came
  before it.
- **Keep every diagnostic the build reports today.** A fix that makes the check faster by
  making it check less (a wider `any`, a `skipLibCheck` on the project's own declarations,
  a transpile-only job) fails the requirement.
- **Leave a regression guard.** The build must fail, or a dashboard must turn red, when one of
  the three causes comes back.

### Non-functional requirements

- **CI type check under 3 minutes cold** on the existing runner: 8 vCPU, 32 GB RAM. This is
  the budget the team had six months ago (3m 38s), with 20% headroom taken back.
- **Editor responsiveness:** hover on a translation call under 500 ms. At the start it takes
  6 seconds in the two app packages, and the language server holds 9 GB.
- **No new runner spend.** A bigger machine is a valid answer only after the program stops
  doing waste work. Section 10 shows why it buys little here.

### Out of scope

- The bundler, test runner and lint job. They run in parallel with the type check and are
  not on its critical path.
- Rewriting the i18n library or the data layer. The fixes change how types are produced, not
  what the runtime code does.
- The TypeScript 7.0 migration itself. It already happened. The 14 minutes are on `tsc` 7.0.2
  with the native compiler.

### The repository

| Fact | Value |
|------|-------|
| Workspace | pnpm, 14 projects linked by `references`, built with `tsc -b` |
| Source | 6,850 `.ts`/`.tsx` files, about 820,000 lines |
| Compiler | TypeScript 7.0.2, `--builders 4`, default `--checkers 4` per project |
| CI type check, May | 3m 38s cold |
| CI type check, October | 14m 02s cold, 9m 40s with a warm `.tsbuildinfo` cache |
| App projects | `apps/web` (3,100 files), `apps/admin` (1,240 files) |
| Shared projects | `packages/data`, `packages/ui`, `packages/i18n`, `packages/legacy-ui` and 8 more |

---

## 2. Scale Estimation

Every number in this study comes from the scenario's own runs: cold cache, `--incremental
false`, same runner, median of three. They show the shape of the problem. They are not a
benchmark of TypeScript.

### What the aggregate numbers say

```bash
tsc -b --extendedDiagnostics --incremental false
```

TypeScript 7.0 prints an aggregate block in build mode. The field names differ from the 6.0
output: there is one `Lines` field, and `Memory allocs` is new.

```
Projects in scope:                    14
Projects built:                       14
Aggregate Files:                    9412
Aggregate Lines:                 2310455
Aggregate Identifiers:           3118240
Aggregate Symbols:               2944871
Aggregate Types:                48113902
Aggregate Instantiations:     1402551870
Aggregate Memory used:         21877120K
Aggregate Memory allocs:      1893224051
Aggregate Config time:            0.081s
Aggregate Parse time:             9.412s
Aggregate Bind time:              3.904s
Aggregate Check time:          2911.208s
Aggregate Emit time:             188.733s
Aggregate Total time:          3120.471s
```

Read it against the wall clock. `Total time` is 3,120 seconds, and the job took 842. The
aggregate sums the time of each project, and `--builders 4` runs up to four projects at once,
so the aggregate can exceed the wall clock. Use the aggregate for proportions and the wall
clock for the budget.

Three ratios matter:

- **Check is 93% of total.** Parse, bind and resolution together are under 1%. The program is
  not too large. It does too much work per line.
- **Instantiations per line: 1,402,551,870 / 2,310,455 = 607.** The module-12 rule of thumb
  puts a healthy program near 10 per line and calls 30 per line a reason to trace. This is 20
  times past that line.
- **Emit is 188 seconds for a build whose JavaScript output nobody uses.** Every project is
  `composite`, so every project writes `.d.ts`. Declaration emit that costs this much points at
  inferred types that are expensive to print.

### Per-project breakdown

The aggregate hides where the work is. A loop over the projects (section 4.1 has the script)
gives this table:

| Project | Files | Check time | Instantiations | Emit time |
|---------|-------|-----------|----------------|-----------|
| `apps/web` | 3,104 | 1,288.4s | 612,004,118 | 0.0s (`noEmit`) |
| `apps/admin` | 1,241 | 701.9s | 388,190,442 | 0.0s (`noEmit`) |
| `packages/data` | 212 | 96.2s | 41,882,019 | 141.3s |
| `packages/ui` | 640 | 211.7s | 97,310,551 | 22.8s |
| 10 other projects | 1,653 | 613.0s | 263,164,740 | 24.6s |

Two app projects own 68% of check time. `packages/data` is small, yet its emit time is larger
than its check time. That is the first anomaly worth a trace.

### The time line, and why it misled

| Month | Change merged | CI wall clock after |
|-------|---------------|---------------------|
| May | baseline | 3m 38s |
| May | typed translation keys in `packages/i18n` | 6m 01s |
| July | `packages/data` exports 212 hooks with inferred return types | 9m 50s |
| August | `packages/legacy-ui` pins `@types/react` 19.2.18, the root has 19.3.3 | 11m 40s |
| September | GraphQL codegen output grows to 61,000 lines | 12m 05s |
| October | organic growth, no single change | 14m 02s |

The GraphQL file landed the week the job crossed 12 minutes. It is the largest file in the
repository, it is generated, and nobody reads it, so the team blamed it. Section 4.6 shows it
costs 9 seconds.

### The budget arithmetic

```
target                       = 180 s
baseline                     = 842 s
required reduction           = 662 s  (79%)

TypeScript 7.0 was already applied, so the compiler speedup is spent.
A 16-vCPU runner at --builders 8 scales only the parallel part (section 10).
The remaining lever is the work itself.
```

---

## 3. High-Level Architecture

The "architecture" of a diagnosis is the order of the measurements. Each stage narrows the
search and produces the input for the next one.

```mermaid
flowchart LR
    classDef src  fill:#2c313a,stroke:#61afef,color:#abb2bf
    classDef step fill:#2c313a,stroke:#c678dd,color:#abb2bf
    classDef ok   fill:#2c313a,stroke:#98c379,color:#abb2bf
    classDef hot  fill:#2c313a,stroke:#e06c75,color:#abb2bf
    ci(["CI job:<br/>14m 02s"]) --> agg("extendedDiagnostics<br/>aggregate")
    agg --> per("per-project<br/>loop")
    per --> trace("generateTrace<br/>on worst project")
    trace --> hot("analyze-trace<br/>hot spots")
    hot --> types("types_N.json<br/>id lookup")
    types --> sus("three suspects<br/>plus one blamed")
    sus --> abl("ablation runs:<br/>alone and in sequence")
    abl --> order(["fix order<br/>by payoff"])
    order --> guard(["regression<br/>guards in CI"])
    class ci src
    class agg,per,trace,hot,types step
    class sus hot
    class abl step
    class order,guard ok
```

The second diagram is the finding. The three causes do not sit side by side. Two of them feed
each other through the declaration files, and the third one doubles the cost of every
comparison that touches a React type.

```mermaid
flowchart LR
    classDef cause fill:#2c313a,stroke:#e06c75,color:#abb2bf
    classDef proj  fill:#2c313a,stroke:#61afef,color:#abb2bf
    classDef cost  fill:#2c313a,stroke:#d19a66,color:#abb2bf
    classDef herr  fill:#2c313a,stroke:#5c6370,color:#abb2bf
    a("A: recursive<br/>Paths type") --> web("apps/web<br/>apps/admin")
    a --> data("packages/data<br/>hooks")
    c("C: inferred hook<br/>return types") --> data
    data --> dts("hooks.d.ts<br/>3.8 MB")
    dts --> deps("9 dependent<br/>projects")
    deps --> web
    b("B: two copies of<br/>@types/react") --> rel("structural compare<br/>of ReactNode")
    rel --> web
    rel --> ui("packages/ui")
    g("blamed: 61k-line<br/>GraphQL file") --> small("1.9 s<br/>check")
    class a,b,c cause
    class web,data,ui,deps proj
    class dts,rel cost
    class g,small herr
```

**Cause A** is a recursive conditional type that turns a 9,400-key translation file into a
union of dotted paths. Every `t("billing.invoice.title")` call relates a string literal to it.
**Cause C** is 212 exported hooks with no return annotations. Declaration emit must print each
inferred type, and those types contain cause A's expansion. **Cause B** is two versions of
`@types/react`. A `ReactNode` from one copy and a `ReactNode` from the other are different
types with the same shape, so every comparison between them is a full structural walk instead
of an identity check.

---

## 4. Component Deep Dives

### 4.1 Per-project measurement

The aggregate block cannot say which project to trace. This script runs each project alone,
cold, and prints one row per project. Node 24 runs the `.mts` file directly with type
stripping, so it needs no build step.

```ts
// scripts/measure.mts  (run: node scripts/measure.mts)
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

interface Row { project: string; check: number; inst: number; emit: number; files: number }

const root = JSON.parse(readFileSync("tsconfig.json", "utf8")) as {
  references: { path: string }[];
};

function field(out: string, name: string): number {
  const m = out.match(new RegExp(`^${name}:\\s+([\\d.]+)`, "m"));
  if (!m) throw new Error(`missing field ${name}`);
  return Number(m[1]);
}

const rows: Row[] = root.references.map(({ path }) => {
  const out = execFileSync(
    "tsc",
    ["-p", path, "--extendedDiagnostics", "--incremental", "false", "--noEmit", "false"],
    { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
  );
  return {
    project: path,
    files: field(out, "Files"),
    inst: field(out, "Instantiations"),
    check: field(out, "Check time"),
    emit: out.includes("Emit time:") ? field(out, "Emit time") : 0,
  };
});

rows.sort((a, b) => b.check - a.check);
console.table(rows.map((r) => ({ ...r, instPerFile: Math.round(r.inst / r.files) })));
```

The `instPerFile` column is the one to sort by in your head. `apps/web` has 197,166
instantiations per file. `packages/legacy-ui`, which nobody suspected, has 4,100. The ratio
separates "large" from "expensive" faster than any absolute number.

### 4.2 Tracing the worst project

```bash
tsc -p apps/web --generateTrace trace/web --incremental false --checkers 1
npm install --no-save @typescript/analyze-trace@0.11.1
npx analyze-trace trace/web --forceMillis 300
```

Three choices in that command matter.

- **`--incremental false`.** The TypeScript wiki's tracing guide asks for a non-incremental
  build. An incremental run skips files, and the trace then shows what changed, not what costs.
- **`--checkers 1`.** TypeScript 7.0 writes one `types_N.json` per checker, plus a
  `legend.json` that maps each checker id to its file, because each checker has its own type-id
  space. With four checkers, type `48211` means four different types. One checker gives one
  types file and one id space, which is easier to read by hand. `@typescript/analyze-trace`
  0.11.0 and later reads the multi-checker layout too, so this is for the human, not the tool.
- **`--forceMillis 300`.** The default reports events over 500 ms. On a build this slow, the
  300 to 500 ms band holds the comparisons that repeat thousands of times.

The output, trimmed to the first branches:

```
Hot Spots
├─ Check file apps/web/src/features/billing/InvoiceTable.tsx (8412ms)
│  ├─ Check expression from (88,14) to (88,52) (2207ms)
│  │  └─ Compare types 48211 and 51907 (2190ms)
│  │     └─ Compare types 48211 and 51908 (2188ms)
│  └─ Check expression from (141,9) to (141,61) (1960ms)
├─ Check file apps/web/src/features/settings/Locale.tsx (7015ms)
├─ Check file packages/ui/src/Table/Table.tsx (3880ms)
│  └─ Compare types 30117 and 30542 (3101ms)
│     └─ Determine variance of type 30117 (2950ms)
└─ ... 312 more files over 300ms

Duplicate packages
└─ @types/react
   ├─ Version 19.2.18 from node_modules/.pnpm/@types+react@19.2.18/node_modules/@types/react
   └─ Version 19.3.3 from node_modules/.pnpm/@types+react@19.3.3/node_modules/@types/react
```

Line 88 of `InvoiceTable.tsx` is `t("billing.invoice.columns.dueDate")`. A string literal
argument taking 2.2 seconds is the signature of cause A. The "Duplicate packages" block is
cause B, reported by the tool before anyone looked for it.

### 4.3 Proving a suspect from the types file

A hot spot names type ids. The proof is what those ids are. Each entry in `types_0.json` has
`id`, `symbolName`, `flags`, `display`, `aliasTypeArguments` and a `firstDeclaration` with a
`path`. This script answers two questions at once: which named types exist in more than one
package version, and how much `structuredTypeRelatedTo` time is spent comparing such pairs.

```ts
// scripts/dupes.mts  (run: node scripts/dupes.mts trace/web)
import { readFileSync } from "node:fs";
import { join } from "node:path";

interface Loc { path: string }
interface TypeEntry { id: number; symbolName?: string; firstDeclaration?: Loc }
interface Legend { checkerId: number; typesPath: string }
interface TraceEvent { name: string; dur?: number; args?: Record<string, number> }

const dir = process.argv[2] ?? "trace";
const legend = JSON.parse(readFileSync(join(dir, "legend.json"), "utf8")) as Legend[];
const events = JSON.parse(readFileSync(join(dir, "trace.json"), "utf8")) as TraceEvent[];

const PKG = /node_modules\/\.pnpm\/([^/]+)@(\d[^/]*)\//;
const byChecker = new Map<number, Map<number, TypeEntry>>();
for (const { checkerId, typesPath } of legend) {
  const entries = JSON.parse(readFileSync(typesPath, "utf8")) as TypeEntry[];
  byChecker.set(checkerId, new Map(entries.map((t) => [t.id, t])));
}

function pkgOf(t: TypeEntry | undefined): string | undefined {
  const m = t?.firstDeclaration?.path.match(PKG);
  return m ? `${m[1]}@${m[2]}` : undefined;
}

const versions = new Map<string, Set<string>>();
for (const types of byChecker.values()) {
  for (const t of types.values()) {
    const pkg = pkgOf(t);
    if (!t.symbolName || !pkg) continue;
    const key = `${pkg.replace(/@[^@]+$/, "")}:${t.symbolName}`;
    versions.set(key, (versions.get(key) ?? new Set()).add(pkg));
  }
}

let crossMs = 0;
for (const e of events) {
  if (e.name !== "structuredTypeRelatedTo" || !e.args || e.dur === undefined) continue;
  const types = byChecker.get(e.args.checkerId ?? 0);
  const s = types?.get(e.args.sourceId);
  const t = types?.get(e.args.targetId);
  const ps = pkgOf(s);
  const pt = pkgOf(t);
  if (ps && pt && ps !== pt && s?.symbolName === t?.symbolName) crossMs += e.dur / 1000;
}

const dup = [...versions].filter(([, v]) => v.size > 1);
console.log(`${dup.length} named types declared in more than one version`);
for (const [k, v] of dup.slice(0, 15)) console.log(`  ${k}  ${[...v].join("  ")}`);
console.log(`structuredTypeRelatedTo between same-name, cross-version types: ${crossMs.toFixed(0)} ms`);
```

On `apps/web` it prints 1,184 named types in two versions (`ReactNode`, `ReactElement`,
`CSSProperties`, `JSX.Element` and the rest of the React surface) and 71,400 ms of comparison
time between same-name pairs. That is the cause-B evidence. Section 4.5 fixes it.

For cause A, the same lookup on type `51907` returns an entry whose `display` begins
`"billing" | "billing.invoice" | "billing.invoice.columns" | ...` with an `aliasTypeArguments`
that points at the `Paths` alias. For cause C, the analyzer prints a hot spot the team had
never seen:

```
├─ Emit declaration file packages/data/src/hooks.ts (21300ms)
│  └─ Consider adding `import "@tanstack/query-core"` which is used in 1912 places
```

`ls -l packages/data/dist/hooks.d.ts` then shows 3.8 MB for a 1,900-line source file.

### 4.4 Cause A: the recursive key type (BROKEN, then FIX)

```ts
// BROKEN: packages/i18n/src/types.ts
import type en from "../locales/en.json";          // 9,400 leaf keys, resolveJsonModule

type Join<K, P> = K extends string ? (P extends string ? `${K}.${P}` : never) : never;

export type Paths<T, D extends number[] = []> = D["length"] extends 8
  ? never
  : T extends object
    ? { [K in keyof T]-?: K extends string ? K | Join<K, Paths<T[K], [...D, 1]>> : never }[keyof T]
    : never;

export type TKey = Paths<typeof en>;

export declare function t<K extends TKey>(key: K, params?: Record<string, unknown>): string;
```

What it costs. `Paths` walks the JSON type to depth 8, builds a template literal per branch,
and unions the results: about 14,600 members once the intermediate prefixes count. Each
checker computes it once. With the default four checkers per project, it is computed four
times per project, in each of the 9 projects that import `packages/i18n` through a hook or
component. Each `t()` call then relates its literal argument to the union through the
generic constraint, and 4,800 call sites do that. The trace puts 61% of `apps/web` check time
under `Paths` and its relation checks.

It also lies a little. The `params` argument is `Record<string, unknown>`, so
`t("billing.invoice.total", { cnt: 3 })` passes even though the message expects `{count}`.
The type that costs the most protects the least.

The fix moves the work out of the checker. A generator reads the locale file once per build
and writes a flat interface. An interface keyed by literal strings is a lookup table to the
checker, and indexed access on it is cheap.

```ts
// FIX, part 1: packages/i18n/scripts/gen-keys.mts  (runs in the i18n project's prebuild)
import { readFileSync, writeFileSync } from "node:fs";

type Tree = { [k: string]: string | Tree };
const en = JSON.parse(readFileSync("locales/en.json", "utf8")) as Tree;
const lines: string[] = [];

function walk(node: Tree, prefix: string): void {
  for (const [k, v] of Object.entries(node)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (typeof v !== "string") { walk(v, key); continue; }
    const params = [...v.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
    const args = params.length
      ? `[params: { ${[...new Set(params)].map((p) => `${p}: string | number`).join("; ")} }]`
      : "[]";
    lines.push(`  ${JSON.stringify(key)}: ${args};`);
  }
}

walk(en, "");
writeFileSync(
  "src/keys.generated.ts",
  `// generated by scripts/gen-keys.mts, do not edit\nexport interface Messages {\n${lines.join("\n")}\n}\n`,
);
console.log(`wrote ${lines.length} keys`);
```

```ts
// FIX, part 2: packages/i18n/src/t.ts
import type { Messages } from "./keys.generated.ts";

export type TKey = keyof Messages;

export declare function t<K extends TKey>(key: K, ...params: Messages[K]): string;

t("billing.invoice.total", { count: 3 });          // ok
t("billing.invoice.total", { cnt: 3 });
// Object literal may only specify known properties, and 'cnt' does not exist
// in type '{ count: string | number; }'. (2353)
t("billing.invoice.titel");
// Argument of type '"billing.invoice.titel"' is not assignable to parameter
// of type 'keyof Messages'. (2345)
```

The generated file is 9,400 lines and checks in 0.3 seconds. `apps/web` drops from 612 million
instantiations to 151 million. The call sites do not change, and the fix is stricter than the
code it replaces, because parameter names are now checked. The generator runs in under a
second, and a CI step fails if `src/keys.generated.ts` differs from a fresh run.

Why codegen beats a smarter type: any type-level version still makes every checker in every
importing project rebuild the key set from the JSON type. A generated file moves that work to
one script run per build. When the input is data the build already has, the type system is
the wrong place to compute over it.
[Template Literal Types and Type-Level Programming](../template_literal_types_and_type_level_programming/template_literal_types_and_type_level_programming.md)
covers where type-level computation stops paying, and
[Conditional and Mapped Types](../conditional_and_mapped_types/conditional_and_mapped_types.md)
covers why a mapped type indexed by `[keyof T]` distributes over every key.

### 4.5 Cause B: two copies of `@types/react`

```bash
pnpm why @types/react
```

```
@acme/legacy-ui packages/legacy-ui
└── @types/react 19.2.18
@acme/web apps/web
├── @types/react 19.3.3
└─┬ @acme/legacy-ui link:../../packages/legacy-ui
  └── @types/react 19.2.18
```

`packages/legacy-ui` pinned an exact version in August to work around a build break that a
later release fixed. Since then the program has loaded both copies. A component from
`legacy-ui` returns the 19.2.18 `ReactElement`. A slot in `apps/web` expects the 19.3.3
`ReactNode`. The two declarations are separate symbols, so the checker cannot use identity or
cached variance. It compares them member by member, and `ReactNode` is a union of 9 members,
one of which is the large `ReactElement` interface.

```yaml
# FIX: pnpm-workspace.yaml (root)
overrides:
  "@types/react": "19.3.3"
  "@types/react-dom": "19.3.0"
```

```jsonc
// packages/legacy-ui/package.json: the exact pin goes, the range follows the root
{ "devDependencies": { "@types/react": "^19.3.3" } }
```

After `pnpm install`, `dupes.mts` reports 0 duplicated names and 0 ms of cross-version
comparison. The fix also removed two real errors that had been hidden: 19.3 changed one event
handler type, and two `legacy-ui` components had silently compiled against the older shape.
A duplicated types package is a correctness problem before it is a speed problem.
[Modules, Resolution and Package Exports](../modules_resolution_and_package_exports/modules_resolution_and_package_exports.md)
covers why two physical copies are two types, and
[Package Management and Supply Chain](../../frontend_platform/package_management_and_supply_chain/package_management_and_supply_chain.md)
owns the lockfile side.

### 4.6 The blamed file

```bash
npx analyze-trace trace/web --skipMillis 50 | grep graphql.generated
```

```
├─ Check file packages/api-client/src/graphql.generated.ts (1904ms)
```

61,000 lines, 1.9 seconds to check, 0.4 seconds to parse. It is large and flat: 2,300 object
types and string-literal enums, no generics, no conditional types. Flat generated code is the
cheapest code per line the checker sees. Excluding it in an experiment saved 9 seconds of wall
clock. It stays.

### 4.7 Cause C: inferred hook return types (BROKEN, then FIX)

```ts
// BROKEN: packages/data/src/hooks.ts, one of 212 exported hooks
import { useQuery } from "@tanstack/react-query";
import { t } from "@acme/i18n";
import { api } from "./client.ts";

export function useInvoices(filter: InvoiceFilter) {
  return useQuery({
    queryKey: ["invoices", filter],
    queryFn: () => api.invoices.list(filter),
    select: (rows) => rows.map((r) => ({ ...r, label: t("billing.invoice.row", { id: r.id }) })),
  });
}
```

No return annotation. With `composite: true`, the project must emit `hooks.d.ts`, so the
emitter asks the checker for the full inferred type of each hook: a `UseQueryResult` of a
mapped row type, spelled out with every import path the checker can find. Before the cause-A
fix, those rows also carried the `TKey` union, because `t` was generic over it. The analyzer's
"used in 1912 places" note is the emitter writing the same import path 1,912 times. Nine
dependent projects then parse and check a 3.8 MB declaration file.

The fix is the one the TypeScript wiki lists under "Using Type Annotations", enforced by the
compiler so it cannot drift back.

```jsonc
// FIX, part 1: packages/data/tsconfig.json
{
  "compilerOptions": {
    "composite": true,
    "isolatedDeclarations": true
  }
}
```

```ts
// error before the annotation:
// Function must have an explicit return type annotation with --isolatedDeclarations. (9007)

// FIX, part 2: one named row type, one annotation per hook
import type { UseQueryResult } from "@tanstack/react-query";

export interface InvoiceRow extends Invoice { label: string }

export function useInvoices(filter: InvoiceFilter): UseQueryResult<InvoiceRow[], ApiError> {
  return useQuery({
    queryKey: ["invoices", filter],
    queryFn: () => api.invoices.list(filter),
    select: (rows): InvoiceRow[] => rows.map((r) => ({ ...r, label: t("billing.invoice.row", { id: r.id }) })),
  });
}
```

`isolatedDeclarations` makes the compiler reject any export whose declaration cannot be
written from its own syntax. That turns "please annotate your hooks" from a review comment into
error 9007 on 212 lines. A codemod added the return types by asking the language service for
each inferred type and printing the named alias. That took two days with human review of the
19 hooks where the inferred type was wrong. `hooks.d.ts` went from 3.8 MB to 46 KB. The
annotation is also the documentation the hook never had.
[Declaration Files and Library Authoring](../declaration_files_and_library_authoring/declaration_files_and_library_authoring.md)
owns `isolatedDeclarations`, and
[TypeScript in Large Codebases](../typescript_in_large_codebases/typescript_in_large_codebases.md)
owns the `composite` graph that made the emit mandatory.

### 4.8 Ablation: alone, then in sequence

Each cause was removed on a throwaway branch, from the same baseline commit, three cold runs
each:

| Removed from baseline | Wall clock | Saved alone |
|-----------------------|-----------|-------------|
| nothing | 842 s | - |
| B only (one `@types/react`) | 760 s | 82 s |
| C only (annotated hooks, `isolatedDeclarations`) | 582 s | 260 s |
| A only (generated keys) | 371 s | 471 s |
| blamed file excluded | 833 s | 9 s |
| A, B and C together | 118 s | 724 s |

The single savings add to 813 seconds. Removing all three saves 724. The 89-second gap is the
interaction: cause A's expansion sat inside cause C's declarations, so each single run removed
that shared cost and both rows count it. **When single-removal savings add to more than the
joint saving, the causes multiply.** When they add to less, a fix only helps after another fix
has landed. Either result tells you something a guess cannot.

The landing order was B, then A, then C:

| Step | Engineering days | Wall clock after | Marginal saving | Seconds per day |
|------|-----------------|-----------------|-----------------|-----------------|
| B: override `@types/react` | 0.5 | 760 s | 82 s | 164 |
| A: generated key interface | 3 | 295 s | 465 s | 155 |
| C: annotations plus `isolatedDeclarations` | 4 | 118 s | 177 s | 44 |

C saved 260 seconds alone and 177 seconds after A. Ranking by single-removal savings would put
C second at 65 seconds per day. Measured in the order it actually landed, it is a distant third.
It still shipped, because 177 seconds was the difference between 4m 55s and the 3-minute budget,
and because it made the next emit regression a compile error.

---

## 5. Design Decisions & Tradeoffs

### Decision 1: measure per project before tracing

| Option | Time to first lead | Risk |
|--------|-------------------|------|
| Trace the whole build with `-b` | 1 run, but a 2.4 GB `trace.json` that `about://tracing` will not load | the hot project drowns in 14 projects of events |
| Per-project `extendedDiagnostics` loop, then trace one | 14 short runs | none, the loop is 30 lines |
| Guess from `git log` | instant | picks the blamed file, which this case shows |

The loop won. It also exposed `packages/data`'s emit anomaly, which no full-build trace
summary surfaces because emit spans sit far below check spans in the sort.

### Decision 2: codegen versus a cheaper type-level `Paths`

The team tried two type-level fixes first. A tail-recursive `Paths` with an accumulator cut
`apps/web` instantiations from 612 million to 340 million. Caching the key type behind an
interface (`interface Keys { all: Paths<typeof en> }`) changed little, because each checker
still computed it once per project. The generated interface reached 151 million with stricter
parameter checking. Codegen costs a build step and a "generated file is stale" CI check. That
cost is a fixed 40 lines. The type-level cost grows with the locale file.

### Decision 3: `isolatedDeclarations` versus a lint rule

`@typescript-eslint/explicit-module-boundary-types` asks for the same annotations. It runs in
the lint job, which runs on the `tsc6` Compiler API by default and is the slowest
job in CI. The compiler flag fails in the type-check job, costs nothing extra, and also lets
other tools emit declarations without a type check. The flag won. The lint rule stays off.

### Decision 4: fix order by marginal payoff, not by size

Ordering by single-removal savings says A, C, B. Ordering by marginal seconds per day in the
real landing order says B, A, C. B shipped first because it took half a day, fixed two hidden
errors, and made every later measurement cleaner: a trace with duplicate packages adds noise
to every comparison count.

### Decision 5: leave `--checkers` at the default

Raising `--checkers` to 8 on the 8-vCPU runner made the baseline slower (881 s) because
`--builders 4` already used the cores, and each extra checker recomputed `Paths` again. After
the fixes, `--checkers 8` saved 6 seconds. The default stayed.

---

## 6. Real-World Implementations

**TypeScript 7.0 release benchmarks (Microsoft, July 2026).** The announcement measured vscode at
125.7 s on TypeScript 6 and 10.6 s on 7.0 (11.9x), and 7.51 s with `--checkers 8` (16.7x).
Sentry went from 139.8 s to 15.7 s (8.9x), and bluesky from 24.3 s to 2.8 s. Memory dropped 6
to 26% by codebase. The relevance here: a constant speedup scales a bad type and a good type by
the same factor. This repository was already on 7.0 when it hit 14 minutes.

**TypeScript Performance wiki (microsoft/TypeScript).** The four "easy to compile" rules map
onto this case: prefer interfaces over intersections, annotate return types, prefer base types
over large unions ("more than a dozen elements, it can cause real problems"), and name complex
types so the checker can cache them. The wiki also suggests 5 to 20 projects as a reference
graph size. This repository has 14.

**TypeScript Performance-Tracing wiki.** It asks for a non-incremental build when tracing, starts
the reader at `checkSourceFile` and `checkExpression` spans, and explains the `types.json`
lookup by id. Build mode writes `legend.json` plus numbered files.

**`--generateTrace` in the native compiler (microsoft/typescript-go).** Tracing landed in the Go
port in April 2026. A May 2026 change made it readable by `@typescript/analyze-trace`. It gives
each checker its own `types_N.json` because each checker has its own type-id space, adds
`legend.json`, and tags checker events with `checkerId`. Analyzer 0.11.0 and later support the
layout. Both changes shipped before the 7.0 GA on July 8, 2026.

**Checker guard rails (typescript-go `checker.go`).** The checker stops an instantiation after
100 levels of recursion, or 5,000,000 instantiations from one statement or expression, with error
2589 "Type instantiation is excessively deep and possibly infinite". A cross-product union of
100,000 or more members gives error 2590. Cause A never hit either limit. A type can cost
minutes per build and stay under both, so the limits are a crash guard, not a budget.

**Zod 4 and vendor numbers.** Zod's v4 release notes report a 100x reduction in `tsc`
instantiations on the project's own benchmark. A Viget write-up of a roughly 100,000-line
application measured 16.4 million to 14.1 million instantiations, about 14%. Both numbers can be
true. A library claim measures the library on a synthetic file, and only an ablation in your own
repository measures your program.

---

## 7. Technologies & Tools

| Tool | Role | Relevance here |
|------|------|----------------|
| TypeScript | Compiler and checker, 7.0.2 | `--extendedDiagnostics`, `--generateTrace`, `isolatedDeclarations` |
| `@typescript/analyze-trace` | Hot-spot report for traces, 0.11.1 | Found causes B and C before anyone named them |
| Perfetto | Trace viewer | Flame chart for the one project, when a hot spot needs context |
| pnpm | Package manager | `pnpm why` and root `overrides` fixed cause B |
| Node.js | Runtime, v24 | Runs `measure.mts` and `dupes.mts` without a build step |
| TanStack Query | Data-fetching library | Its `UseQueryResult` was the type being printed 1,912 times |
| typescript-eslint | Type-aware lint, 8.77.0 | Not used for the boundary rule, it runs on `tsc6` by default |

---

## 8. Operational Playbook

### Runbook: "the type check got slow"

1. Run `tsc -b --extendedDiagnostics --incremental false` once. Check `Instantiations` divided by
   `Lines`. Under 30 is scale, so go to step 6. Over 30 is a type problem.
2. Run the per-project loop. Sort by check time, then by instantiations per file.
3. Trace the worst project with `--incremental false --checkers 1`. Run `analyze-trace` with
   `--forceMillis 300`.
4. Read the "Duplicate packages" block first. It is the cheapest fix in the report.
5. For each hot spot, look up the type ids in `types_0.json`. Write down a named suspect and the
   file that defines it. Do not fix anything yet.
6. Ablate: remove each suspect alone on a branch, then all together. Three cold runs each.
7. Rank by marginal seconds per engineering day in the order you will land them.
8. After each fix, re-run the loop. A fix that saved less than its ablation predicted means a
   remaining cause shares cost with it.

### Regression guards that stayed

| Guard | Mechanism | Fails when |
|-------|-----------|-----------|
| Instantiation budget | CI step parses `Aggregate Instantiations`, fails over 220 million | a new recursive type lands |
| Duplicate types | `dupes.mts` on a nightly trace, fails on any `@types/*` in two versions | a pin drifts |
| Declaration size | CI fails if any `dist/**/*.d.ts` exceeds 200 KB | an export loses its annotation outside `packages/data` |
| Emit annotations | `isolatedDeclarations: true` in every `composite` project | error 9007 or 9010 at the source |
| Generated keys fresh | `gen-keys.mts` then `git diff --exit-code` | someone edits the locale file without regenerating |

The instantiation budget is a ratchet. It sits 25% above the post-fix value (176 million) and
moves down after each improvement, never up without a reviewed PR.

### Reading the dashboard

The team plots three numbers per main-branch build: wall clock, aggregate instantiations, and
the largest `.d.ts` size. Wall clock is noisy on shared runners, plus or minus 8% between runs.
Instantiations are deterministic for a given commit, so a step change in that line is a code
change, every time.

---

## 9. Common Pitfalls & War Stories

### Pitfall 1: fixing the blamed file first

The team spent four days splitting `graphql.generated.ts` into 40 files before the trace. The
build went from 842 to 836 seconds, inside the noise. The file was large, generated and new, which
made it a natural suspect and a poor one: flat generated types are the cheapest code the checker
sees. The four days bought nothing, and the codegen config change had to be reverted when the
API client broke on a circular import between two of the new files.

### Pitfall 2: trusting a single-removal number as the payoff

A first planning doc promised "C saves 4m 20s". It did, alone, from the baseline. Landed after
A, it saved 2m 57s. The doc had added the single savings and promised 13m 33s total, which is
89 seconds more than all three fixes together could deliver. The fix is to state savings only as marginal
numbers in a declared order.

### Pitfall 3: tracing an incremental build

The first trace came from a developer laptop with a warm `.tsbuildinfo`. It showed 41 files, all
recently edited, and put `Locale.tsx` at the top because that was the file being worked on.
Cause B did not appear at all, because the files that compared the two React copies were
unchanged and skipped. Always trace with `--incremental false`.

### Pitfall 4: raising `--checkers` to "use the cores"

`--checkers 8` made the baseline 39 seconds slower on 8 vCPU. Each checker holds its own type
cache, so an expensive type is paid once per checker, and `--builders 4` already filled the cores
with whole projects. Parallelism multiplies the cost of a bad type as readily as it divides the
cost of a good program.

### Pitfall 5: `skipLibCheck` proposed as the fix for cause B

`skipLibCheck: true` was already on. It skips checking the contents of `.d.ts` files. It does not
stop your code from comparing a type from one copy against a type from the other, which is where
all 71 seconds were. Turning `skipLibCheck` off made the build 50 seconds slower and found the two
hidden errors that the dedupe also found.

### Pitfall 6: the generator that was not in the build graph

The first version of `gen-keys.mts` ran in a `postinstall` hook. A translator added 40 keys,
CI used a cached `node_modules`, the hook did not run, and `t("onboarding.step4.title")` failed to
compile for everyone who pulled. Moving the generator into the i18n project's `prebuild` script,
with the stale check in CI, fixed it.

### Quantified impact

| Metric | Before | After |
|--------|--------|-------|
| CI type check, cold | 14m 02s | 1m 58s |
| CI type check, warm cache | 9m 40s | 41s |
| Aggregate instantiations | 1,402,551,870 | 176,040,912 |
| Peak memory, `apps/web` | 21.9 GB | 4.1 GB |
| `hooks.d.ts` size | 3.8 MB | 46 KB |
| Hover on `t(` in editor | 6.0 s | 140 ms |
| Language server memory | 9 GB | 2.3 GB |
| Hidden type errors found | 0 | 2 (dedupe) plus 31 (stricter `t` params) |
| Engineering time | - | 7.5 days, plus 4 days lost on the blamed file |

---

## 10. Capacity Planning

### Where the remaining 118 seconds go

| Phase | Seconds | Note |
|-------|---------|------|
| Program creation, parse, bind | 9 | scales with files |
| Check, 4 builders | 92 | scales with work per line |
| Declaration emit | 11 | was 141 in `packages/data` alone |
| Process start, config, I/O | 6 | fixed |

### Bigger runner arithmetic

The reference graph has a critical path: `i18n` to `data` to `ui` to `apps/web`. `apps/web` is 41
seconds of the 118 and cannot start before its dependencies finish. Doubling to 16 vCPU and
`--builders 8` helps only the projects off that path:

```
critical path (serial)  = 9 (i18n) + 14 (data) + 22 (ui) + 41 (web) = 86 s
off-path work           = 118 - 86 = 32 s of wall, already overlapped
16 vCPU estimate        = about 86 to 90 s, for double the runner cost
```

Before the fixes, the same arithmetic gave a 16-vCPU estimate of about 700 seconds, because
`apps/web` alone was 1,288 seconds of check time spread over four checkers. More hardware could
never have reached the budget. That is the argument to bring when someone proposes a bigger
machine first.

### Growth headroom

Check time per file after the fixes is about 13 ms on average, and instantiations grow roughly
with files. At the five-month growth rate (about 60 files a month), the build reaches the
3-minute budget in about 6 years with no new pathology. A new recursive type shows up in a week,
because the instantiation ratchet fails the PR that adds it.

### When to split a project

`apps/web` is the critical-path tail at 3,104 files. The wiki's 5-to-20-project guidance and
module 14's boundary rules both point at splitting it when its check time passes about 60 seconds.
Split along feature boundaries with `references`, not along folders, or every feature still
depends on every other one and the split buys no parallelism.

---

## 11. Interview Discussion Points

**Q: Why do single-removal savings add to more than the joint saving, and what does that tell you?**
**Short:** The causes share cost, so each single removal also removes the shared part and both rows count it; the gap measures the interaction.

Here A's union sat inside C's emitted declarations. Removing A alone removed that shared cost,
and so did removing C alone, so 471 plus 260 counts it twice. The gap was 89 seconds. If the
single savings add to less than the joint saving, the reverse is true: one fix only pays after
another has landed. Either way, you cannot plan with single numbers. Measure in the order you will
land the fixes and report marginal savings.

**Q: How do you decide which project to trace in a fourteen-project build?**
**Short:** Run extendedDiagnostics per project, sort by check time, then by instantiations per file, and trace the worst project alone.

A full-build trace is gigabytes and mixes every project's events. The per-project loop takes
minutes and gives two rankings: absolute check time, which says where wall clock goes, and
instantiations per file, which separates a large project from an expensive one. In this case
the loop also showed emit time larger than check time in `packages/data`, which pointed at
declaration emit before any trace ran.

**Q: Why trace with `--checkers 1` on TypeScript 7.0?**
**Short:** Each checker has its own type-id space and its own types file, so one checker gives one id space that a human can look up directly.

TypeScript 7.0 writes `types_0.json`, `types_1.json` and so on, plus `legend.json` that maps
checker ids to files, and checker events carry a `checkerId`. The analyzer handles that layout
from 0.11.0. A person reading ids by hand makes mistakes across four id spaces, and the per-checker
duplication of an expensive type also inflates the trace. One checker is slower to trace and much
easier to read.

**Q: What made the translation-key type expensive, and why is codegen the right fix?**
**Short:** A recursive mapped type rebuilt a 14,600-member path union in every checker of every importing project, while a generator computes it once per build.

`Paths<typeof en>` walks a 9,400-leaf JSON type, builds a template literal per branch, and indexes
the mapped type by `keyof T`, which unions every branch. Each checker computes it once, and there
were four checkers in each of nine projects. A generated `interface Messages` turns the same data
into a lookup table the checker reads by key. The input is data the build already has, so there is
nothing for the type system to infer. It also checked parameter names, which the old type did not.

**Q: Why are two copies of `@types/react` slow and not only wasteful?**
**Short:** Same-name types from two package copies are different symbols, so every comparison walks both structures instead of using identity or cached variance.

The checker treats each declaration as its own type. A `ReactElement` from 19.2.18 and one from
19.3.3 can only be related structurally, member by member, and `ReactNode` is a 9-member union
around a large interface. That cost appears at every component boundary between the two copies.
It is also a correctness risk: the older copy compiled two components against an event type that
the newer one had changed.

**Q: How did `isolatedDeclarations` fix a speed problem?**
**Short:** It forces every export to carry an annotation, so declaration emit copies the written type instead of printing a huge inferred one.

Without annotations, `composite` emit asks the checker to print each hook's inferred
`UseQueryResult` in full, with import paths it must compute, and dependents parse the result.
With the flag, an unannotated export is error 9007 or 9010 at the source. The declaration file
went from 3.8 MB to 46 KB. The flag also stops the regression in the type-check job, which is
cheaper than a type-aware lint rule on `tsc6`.

**Q: Why was the blamed generated file not a cause?**
**Short:** It was large but flat, with no generics or conditionals, and flat generated types are among the cheapest code the checker sees per line.

The 61,000-line GraphQL file had 2,300 object types and literal unions. The analyzer put it at
1.9 seconds, and excluding it saved 9 seconds of wall clock. Line count predicts parse time,
which was under 1% of the build. Check time follows instantiations, and those come from generic
and recursive types, not from size.

**Q: Would a larger CI runner have solved this?**
**Short:** No: the critical path through the reference graph kept wall clock near 700 seconds on double the cores, so only removing work could reach 3 minutes.

`apps/web` depends on `data`, `ui` and `i18n`, so it cannot start early, and it held 1,288 seconds
of check time across four checkers. More builders help only projects off the critical path. More
checkers recompute expensive types per checker. After the fixes the same arithmetic shows a 16-vCPU
runner saving about 30 seconds at double the cost, which is why the runner stayed.

**Q: Why not raise `--checkers` to match the core count?**
**Short:** Each checker has its own type cache, so an expensive type is paid once per checker, and builders already used the cores.

At the baseline, `--checkers 8` was 39 seconds slower than the default 4, because `Paths` was
computed twice as often and memory pressure rose. Parallelism divides the work of a healthy
program and multiplies the cost of a pathological type. After the fixes it saved 6 seconds, which
was not worth the memory.

**Q: What regression guard would you leave behind, and why that one?**
**Short:** An instantiation budget in CI, because instantiations are deterministic per commit while wall clock varies by about 8% between runs.

A wall-clock threshold flakes on shared runners and teaches the team to ignore it. Aggregate
instantiations for a commit come out the same on every run, so a step change is always a code
change. The budget sits 25% above the post-fix number and only moves down. It pairs with three
narrower guards: duplicate `@types` packages, maximum `.d.ts` size, and a stale-generated-file check.

**Q: The checker has a 5-million-instantiation limit. Why did this build never hit it?**
**Short:** The limit counts instantiations per statement or expression and stops runaway recursion; it is not a per-build budget.

Error 2589 fires at 100 levels of recursion or 5,000,000 instantiations caused by one statement.
Cause A spent about 100,000 instantiations per `t()` call, across 4,800 calls and four checkers
per project. Each call was well under the limit, and the total was over 600 million. The guard
rails catch infinite types. They do not catch expensive ones.

**Q: How do you present this to a team that wants to start with the TypeScript upgrade or the generated file?**
**Short:** Show the ablation table: each suspect removed alone and together, three cold runs each, with marginal savings in the planned order.

Opinions about causes are cheap and they cluster on what is large, new or disliked. An ablation
table costs a day of CI time and ends the argument with numbers anyone can reproduce. Here it
showed the generated file at 9 seconds and ranked the half-day dedupe above the four-day annotation
work per day spent, which nobody had proposed.

---

### Cross-references

- [The TypeScript Compiler and Type Performance](../the_typescript_compiler_and_type_performance/the_typescript_compiler_and_type_performance.md): the single-cause mechanics this study combines
- [Conditional and Mapped Types](../conditional_and_mapped_types/conditional_and_mapped_types.md): why `{...}[keyof T]` distributes over every key
- [Template Literal Types and Type-Level Programming](../template_literal_types_and_type_level_programming/template_literal_types_and_type_level_programming.md): where type-level computation stops paying
- [Declaration Files and Library Authoring](../declaration_files_and_library_authoring/declaration_files_and_library_authoring.md): `isolatedDeclarations` and emitted surface size
- [TypeScript in Large Codebases](../typescript_in_large_codebases/typescript_in_large_codebases.md): `composite` graphs and the critical path
- [Modules, Resolution and Package Exports](../modules_resolution_and_package_exports/modules_resolution_and_package_exports.md): why two package copies are two types
- [Testing Typed Code](../testing_typed_code/testing_typed_code.md): type tests that keep the generated `t` signature honest
