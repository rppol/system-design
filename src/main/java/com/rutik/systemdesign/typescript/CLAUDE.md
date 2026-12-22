# TypeScript Section — CLAUDE.md

Section root: `src/main/java/com/rutik/systemdesign/typescript/`
Global conventions (formatting, templates, Q&A rules): see root `CLAUDE.md`.
Build manifest / status tracker: `README.md` §8 — check it before starting a new module.

---

## Why this section exists

The repository claimed to be a one-stop destination for AI plus full-stack engineering
while containing **no TypeScript language module at all** — `npm` appeared only as a
Dockerfile layer-caching example, and the only TypeScript-first page in 1,248 content files
was an LLM agent-framework page. This section is the language half of a three-section
front-end track:

- **`typescript/`** (here) — the language and its type system
- **`../frontend_platform/`** — the browser, the network from the client, runtimes, build
- **`../react/`** — the library, Server Components, and front-end system design

The split is deliberate and enforced. Material that is *JavaScript* rather than
*TypeScript* — prototypes, closures, `this`, `Proxy`/`Reflect`, the event loop — lives in
`frontend_platform/javascript_language_semantics/`. Toolchain material — ESLint, Prettier,
bundlers, pnpm, Turborepo — lives in `frontend_platform/` Phase 3. Both were moved out
because keeping them here would have meant three modules across two sections teaching
overlapping runtime semantics.

---

## PRIMARY TARGET VERSION: TypeScript 7.1

Stable **2026-12-17**, published as 7.1.2. It adds a programmatic API, `es2026` as a `target` and `lib`
(and the default `target`), content mappers, and a stricter check on distributed type parameters.
Against 7.0 it measured 1.2-2.2x faster with 27-49% less memory. **7.0** (GA 2026-07-08) made the
compiler a native Go binary (internally "Project Corsa"): 7.7-11.9x faster full builds than 6.0, memory
down 6-26%, `--checkers` / `--builders` / `--singleThreaded` controlling parallelism. Measured figures
keep the version they were measured on. Releases now land **every 3-4 months**, so this pin goes stale
several times a year — verify against the TypeScript devblog before writing anything
version-gated, never from memory.

**TypeScript 6.0** (2026-03-23) was the last JavaScript-codebase release and an explicit
deprecation bridge. Get this distinction right, because it is the easiest thing in the
section to state wrongly:

- **6.0 deprecates, 7.0 removes:** `--moduleResolution classic`, `--outFile`,
  AMD/UMD/SystemJS module emit, `esModuleInterop: false` and
  `allowSyntheticDefaultImports: false`, `--baseUrl` as a resolution root,
  `--alwaysStrict false`, `--moduleResolution node` (i.e. `node10`), `target: es5`,
  `--downlevelIteration`
- **On `tsc` 6.0.3** each one is error TS5101 or TS5107 until `"ignoreDeprecations": "6.0"`
  silences it and restores the old behaviour. The 6.0 release notes call `classic` and
  `outFile` removed, but the 6.0 compiler still runs both behind that flag.
- **On 7.0 and later** each one fails with TS5102 or TS5108 ("has been removed"), and
  `ignoreDeprecations` does not help. `moduleResolution: "node10"` gives
  `error TS5108: Option 'moduleResolution=node10' has been removed`.

Do not write "still compiles" for any option in the list on 7.0 or 7.1.
Modules 1 and 8 carry the tested detail.

**The practical TS 7 caveat.** The 7.1 API (`typescript/sync`, `typescript/ast` and others) is not
compatible with the 6.0 Compiler API, and 7.0 has no API. ts-jest, ts-morph (29.0.1 bundles TypeScript
6.0.3), API Extractor, the Vue, Astro and Angular checkers, and typescript-eslint by default (8.77.0,
peer range `typescript <6.1.0`) still run on 6.0, usually through
`typescript@npm:@typescript/typescript6` (binary `tsc6`). svelte-check 4.8.2 and TSTyche 8.0.0 accept
7.1, and typescript-eslint has an experimental 7.1 backend. Module 12 §6.5 has the table. Any module that discusses tooling
must say this; it is the single most consequential fact for a team on TS 7 today.

| Tag | What it gates |
|-----|---------------|
| `[7.1]` | `typescript/sync`, `typescript/async` and `typescript/ast` API; `es2026` target and lib; content mappers |
| `[7.0]` | Native Go compiler; `--checkers` / `--builders` / `--singleThreaded` |
| `[6.0]` | New strict defaults; ES2025 target; `Map`/`WeakMap` `getOrInsert`; Temporal types |
| `[5.8]` | `--erasableSyntaxOnly` |
| `[5.5]` | Inferred type predicates; `isolatedDeclarations` |
| `[5.4]` | `NoInfer` |
| `[5.2]` | `using` / `await using` |
| `[5.0]` | Stage-3-shaped decorators; `const` type parameters; `--moduleResolution bundler` |
| `[4.9]` | `satisfies` |

Version tags are **sparse** here by design — tag a feature where its availability is the
point, not on every mention.

**REPLACE, DO NOT ANNOTATE.** Never write "`foo()` is deprecated, use `bar()`" — write
`bar()`. The three exceptions live in root `CLAUDE.md`.

### Spec facts this section will get asked about

Check `github.com/tc39/proposals` before repeating any of these; several are commonly
stated wrongly in blog posts.

- **Decorators are at Stage 2.7, not Stage 3.** They reached Stage 3 in March 2022. On
  2026-05-19 TC39 moved them back to 2.7: no engine had shipped them, spec issues were open,
  the Test262 semantics PR was unmerged, and V8 halted its implementation. Decorator Metadata
  moved to 2.7 with them. Never write "Stage 3", which most sources still say.
- **Temporal reached Stage 4 at the 2026-03 TC39 meeting and is listed for ES2027**, not
  ES2026. MDN marks it "Limited availability, not Baseline". Do not write that it ships
  everywhere.
- **Records & Tuples were withdrawn**; the repo was archived 2025-04-15.
- **The Type Annotations proposal is Stage 1 and dormant** — its own README says it is "not
  updated regularly".
- **ECMAScript 2026 was ratified 2026-06-30** (Ecma 131st GA, ECMA-262 17th edition).

---

## Module List - 19 Modules (4 Phases)

Module numbers are stable IDs. Prose across the section cites modules by number, so a new
module takes the next free number and sits at its phase position. Do not renumber. The `#`
in the generated tier tables is the `STUDY_ORDER` position, which differs from the ID from
module 8 on.

| # | Module Directory | Phase | Key Concepts |
|---|-----------------|-------|-------------|
| 1 | `typescript_fundamentals_and_tsconfig/` | 1 — Type System Core | Erasure vs emit, `tsconfig` anatomy, the TS 6.0 strict defaults, `strict` flag-by-flag |
| 2 | `structural_typing_and_assignability/` | 1 | Structural vs nominal, assignability, excess property checks and freshness, widening, `satisfies` `[4.9]` |
| 3 | `unions_narrowing_and_exhaustiveness/` | 1 | Discriminated unions, control-flow analysis, predicates, inferred predicates `[5.5]`, `unknown`/`any`/`never` |
| 4 | `generics_and_type_parameters/` | 1 | Constraints, inference sites, `const` type params, `NoInfer` `[5.4]`, overload resolution, variance, `strictFunctionTypes` |
| 5 | `conditional_and_mapped_types/` | 1 | `infer`, distributive conditionals, mapped modifiers, key remapping, utility types by implementation, recursion depth |
| 6 | `template_literal_types_and_type_level_programming/` | 1 | Template literal types, tuple manipulation, type-level arithmetic, when to stop |
| 7 | `classes_decorators_and_resource_management/` | 2 — The Runtime Boundary | Class typing, `this` types, decorators `[5.0]` vs `experimentalDecorators`, enums vs unions, `using` `[5.2]` |
| 17 | `asynchrony_in_the_type_system/` | 2 | `Promise<T>` variance, `Awaited` vs `PromiseLike`, `all`/`allSettled` inference, typed `AbortSignal`, `AsyncGenerator<T, TReturn, TNext>`, `void` callbacks, `await using` order |
| 8 | `modules_resolution_and_package_exports/` | 2 | ESM vs CJS, `moduleResolution`, `exports` maps, the dual-package hazard, `verbatimModuleSyntax`, `arethetypeswrong` |
| 9 | `declaration_files_and_library_authoring/` | 2 | `.d.ts`, declaration merging, module augmentation, `isolatedDeclarations` `[5.5]`, versioning a type surface |
| 10 | `runtime_validation_and_parse_dont_validate/` | 2 | The type/runtime gap, Zod v4, Standard Schema v1, branded types, trust boundaries |
| 11 | `typescript_at_runtime_node_deno_bun/` | 2 | Node type stripping, `--erasableSyntaxOnly` `[5.8]`, Deno's type-check, Bun's opt-in check |
| 12 | `the_typescript_compiler_and_type_performance/` | 3 — Compiler, Scale & Server | The pipeline, the TS 7 Go port, `--checkers`, union blowup, `skipLibCheck`, `--generateTrace` |
| 13 | `typescript_for_node_and_backend_services/` | 3 | Typed HTTP servers, tRPC and OpenAPI codegen, typed env, error types across the wire |
| 14 | `typescript_in_large_codebases/` | 3 | Project references, composite builds, enforced module boundaries, incremental CI, JS to TS migration |
| 18 | `typed_javascript_and_jsdoc/` | 3 | `checkJs` and JSDoc syntax, `@import` `[5.5]`, `@satisfies`/`@overload` `[5.0]`, declaration emit from JS, JSDoc forms 7.0 dropped |
| 19 | `compiler_api_and_codemods/` | 3 | AST vs symbol vs type, ts-morph vs raw API vs jscodeshift, rename-safe transforms, `tsc6` and the 7.1 API, testing codemods |
| 15 | `testing_typed_code/` | 4 — Practice & Judgment | `expectTypeOf`, `tsd`, `@ts-expect-error` as an assertion, typing mocks, testing inference |
| 16 | `typescript_patterns_and_antipatterns/` | 4 | Branded types over `as`, containing `any`, HKT workarounds, over-abstraction, when to stop |

## Sub-Files (0)

None. A sub-file exists only to carry a **different study tier from its parent page** —
that is the one thing a sub-file expresses that a longer module page cannot. None is
justified at this depth.

**If you add one, never name it `*_deep_dive.md` or `*_internals.md`.** `DEEP_NAME_RE` in
`game/build_tech.py` makes any such page a FATAL `--strict` error unless it is hand-listed
in `PRODUCT_DEEP_DIVES` / `CONCEPT_DEEP_DIVES`.

## Case Studies - 6

All six use the 11-section principal template, sit flat in `case_studies/`, and are on the
principal tier only. Each one designs a type surface, a migration, or a build, and stops at
the process boundary. Product-shaped client design belongs to `../react/case_studies/`. The
index is `case_studies/case_studies.md`, with the 5 sections root `CLAUDE.md` requires.
There is no `cross_cutting/` directory: the index maps shared primitives to module pages.

| Case study | Group in the index |
|------------|--------------------|
| `design_a_typed_sdk_for_a_public_api.md` | Publishing a type surface |
| `design_an_end_to_end_contract_for_three_consumers.md` | Publishing a type surface |
| `migrate_a_400k_line_javascript_monorepo.md` | Scale and compiler cost |
| `diagnose_a_fourteen_minute_type_check.md` | Scale and compiler cost |
| `design_the_type_layer_for_a_schema_driven_form_engine.md` | Limits of the type system |
| `design_a_typed_plugin_host.md` | Limits of the type system |

---

## Learning Paths (Full + Senior + Principal)

`README.md` documents the **Full Path** (all 19 modules, the "4-Phase Learning Path") plus
two curated tiers. They are **different cuts, not nested depths** — senior is the craft
(can you build it, debug it, say why it broke), principal is the judgment (which approach
at what cost, what you tell a team *not* to do). Principal is the smaller list, and all but
one of its modules are material senior never sees.

Membership is declared ONCE, in the `<!-- study-paths -->` block in this section's
`README.md`, naming every module, every file it owns, and the tiers each file takes.
Listing a tier joins it; omitting it opts out; the module page must always be listed and
must carry every tier the module is in. **Order is never declared** — it comes from
`STUDY_ORDER.typescript` in `game/app.js`, so a tier is an ordered subset by construction.
**There is no path array in `app.js` to edit**: `extract.py` walks the markers and emits the
gitignored `questions/paths.json`, which the game fetches at boot.

The tier tables in `README.md` sit between `<!-- study-path-table <tier> -->` markers and
are **generated** — regenerate with `python3 game/extract.py --write-paths`. A hand-edited
or stale block fails `--strict` and takes the Pages deploy red. **`--write-paths` only
fills marker pairs that already exist**; paste the empty pair by hand once, at the
editorial position you want.

Tier shape - senior is the craft of using the type system, principal is the judgment about
what it costs:

- **Senior:** 1, 2, 3, 4, 5, 7, 17, 8, 10, 11, 15
- **Principal:** 8, 9, 12, 13, 14, 19, 16, and all six case studies
- **Full path only:** 6, 18

---

## Q&A Minimums

- **15+** per module page — the hard floor from root `CLAUDE.md`, not a target
- **18+** for the high-frequency modules: `structural_typing_and_assignability`,
  `generics_and_type_parameters`, `conditional_and_mapped_types`,
  `modules_resolution_and_package_exports`,
  `the_typescript_compiler_and_type_performance`
- Order by interview frequency: **gotchas and traps first**, then internals, then edge cases
- Every answer opens with its `**Short:**` line — 15-220 characters, self-contained, no code
  fence, no list. `--strict` fails the build outside that range
- **Any pass that edits an answer MUST update the `**Short:**` above it in the same edit**,
  or a stale summary ships as the correct MCQ option

**A distractor warning specific to this section.** TypeScript Q&A answers cluster hard on
the words "type", "infer", "generic" and "assignable". Distractors are drawn from sibling
answers' first sentences and ranked by IDF, so near-identical openers produce a question
where all four options read the same. **Keep first sentences lexically distinct.**

---

## Code Style in This Section

- Fences are tagged ` ```ts ` and ` ```tsx `, **never** ` ```typescript ` — the reader's
  `LANG_ALIAS` map in `app.js` aliases `ts`/`tsx`/`jsx` to JavaScript highlighting but not
  the long form, so ` ```typescript ` renders unhighlighted. No `--strict` check catches it.
- Every non-trivial example type-checks under `strict`, or is explicitly marked a fragment.
- Show the compiler's actual error text when the error *is* the lesson — `Type 'X' is not
  assignable to type 'Y'` with the real elaboration, not a paraphrase.
- At least one **`// BROKEN` → `// FIX`** pair in §10 and one in §14 of every module.
- Concrete numbers everywhere. Never "a few", "some", "significant".
- `X | undefined`, never `Optional<X>`-style paraphrase; modern syntax throughout.

---

## Boundary with the neighbouring sections — who owns what

| Topic | Owner | Rule |
|-------|-------|------|
| Prototypes, closures, `this`, `Proxy`/`Reflect`, coercion | `frontend_platform/javascript_language_semantics/` | Do not re-teach. Cross-link |
| Event loop, microtasks | `frontend_platform/the_event_loop_and_scheduling/` | Module 11 may reference it; it does not explain it |
| ESLint, Prettier, Biome, bundlers, pnpm, Turborepo, Nx | `frontend_platform/` Phase 3 | Only typescript-eslint's *type-aware rule cost* is discussed here, inside module 12 |
| Typing React components, hooks, props | `react/typing_react_components/` | React-specific typing is React's |
| Pydantic, "parse don't validate" in Python | `fastapi/pydantic_v2_deep_dive/` | Module 10 states the parallel and cross-links; it does not re-derive the idea |
| REST/GraphQL/gRPC contract design | `backend/api_contracts_and_schema_governance/`, `backend/rest_api_design/` | Those own the contract; module 13 owns typing the TypeScript side |
| Test runners, RTL, Playwright, MSW | `react/testing_and_frontend_ci/` | Module 15 owns type-level assertions only; it does not re-teach Vitest |

---

## Section §11 stays `## 11. Technologies & Tools`

Unlike `soft_skills/`, this section **wants** to feed the technology index. Do not retitle
§11. Per `technologies/CLAUDE.md`, a §11 row's first cell must be a bare product name,
under 42 characters, at most 5 spaces. A **spaced** ` / ` is split correctly into two
records by `NAME_SPLIT_RE`; an **unspaced** slash (`Vite/Rolldown`) is kept as one literal
name — that form becomes a single garbled record. Use two rows.

Almost every tool this section names is **new** to the bank — React, Vite, TypeScript,
Zod, tRPC, ESLint, Prettier, Biome, pnpm, esbuild and Rollup are not currently banked at
all — so expect new records rather than merges. One live collision: **`yarn` in the bank is
already YaRN**, the RoPE rescaling method (`tech_bank/llm-apps.md`, `Kind: concept`). A
bare "Yarn" citation key-collides with it and needs a `TECH_HOMONYMS` entry keyed by
section.

---

## Diagram Traps

Diagrams are **appeal-first** (root `CLAUDE.md`): pick the form whose topology matches the
concept. Mermaid is the default — `flowchart LR` for directed flows, `stateDiagram-v2` for
lifecycles, `xychart-beta` for magnitudes. Run `/mermaid-diagrams` before authoring one,
colour every node with the One-Dark `classDef` palette, keep labels short (`<br/>`), use
rounded shapes.

**A fence that does not parse FAILS THE BUILD** — `scripts/build_diagrams.mjs` exits 1 and
takes both Pages and the APK red. These parse failures are silent in review, because the
source reads perfectly:

| Trap | Breaks | Fix |
|------|--------|-----|
| `;` in a `sequenceDiagram` `Note` or message body | statement separator cuts the text | use `,` or `.` |
| `call` as a node id | reserved (`click X call fn()`) | rename |
| Extra spaces **after** an edge label's closing `\|` | flowchart parse error | single space |
| `\"` inside a node label | no backslash escape exists | `#quot;` |
| A generic in a label — `Array<T>` | `<` starts a tag with `htmlLabels: false` | quote the label |
| `:` or `()` in a `quadrant-N` label | `:` is the data separator | quote it |

**Validate anything you touch:** `node scripts/check_render.mjs <absolute-file.md>`
(exit 0 = every fence renders).

**ASCII remains** for constraint grids, alignment-critical layout maps, and vector
geometry — for this section, a type-lattice or assignability grid is genuinely better as
ASCII. Use `/visual-intuition-diagrams`; conventions (no tabs, no emojis, widest line
<= 100 cols, caption every diagram) are in root `CLAUDE.md`.

---

## Adding a New TypeScript Module

1. Create `<module_name>/<module_name>.md` — the 14-section template. The page is named for
   its folder; a `README.md` here is invisible to `extract.py`
2. Target TypeScript 7.1; verify anything version-gated against the devblog before writing it
3. Meet the Q&A minimum above, every answer opening with its `**Short:**` line
4. Add the module dir to `STUDY_ORDER.typescript` in `game/app.js` at its phase position — a
   module missing from it falls to the 9999 sort (dead-last in Study) and fails `--strict`
5. Add the module and EVERY file it owns to the `<!-- study-paths -->` block in this
   section's `README.md`, tagging each file with its tiers (`-` for Full path only; the
   module page must carry every tier the module is in). **Do NOT put a block in the module
   page. Content files hold only content.**
   Put the stanza under the `@id  Label` area header for its topic. Then run
   `python3 game/extract.py --write-paths` to regenerate the README's tier tables
6. Flip the module's Status from `pending` to `done` in `README.md` §8, filling in the
   measured Q&A and line counts
7. Update this file's Module List table and `README.md` §2 Module Table + §3 phase table
8. Update root `README.md` phase table under the TypeScript section
9. Update root `CLAUDE.md` TypeScript section row

---

## HARD RULE — structure lives in `README.md`, content files hold only content

**The section `README.md` is the single source of truth for this section's file inventory
and study-tier membership.** Its `<!-- study-paths -->` block lists EVERY module, EVERY file
that module owns (the module page AND every deep-dive sub-file), each tagged with the tiers
it belongs to — `-` means Full path only. Reading that one block tells you every file in the
section and which paths it is on.

**A content file carries NO structural metadata.** A module page or a deep-dive sub-file
holds the content of its topic and nothing else — no `<!-- study-paths -->` block, no tier
declaration, no path membership.

**Adding a file? Add its line to the section README's block in the same commit.** A file on
disk that is missing from the block — or listed there and absent from disk — FAILS
`python3 game/extract.py --strict` and takes the Pages deploy red. Both directions are
fatal, which is why the block is grown file-by-file rather than pre-populated.

Order is never declared in the block: it comes from `STUDY_ORDER` in `game/app.js`. The
tier TABLES in the README are GENERATED from the block by
`python3 game/extract.py --write-paths` — never hand-edit them.
