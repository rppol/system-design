# TypeScript — Senior Engineer & Interview Prep Guide

The language half of the front-end track. The browser, the build pipeline and the toolchain
live in [../frontend_platform/](../frontend_platform/README.md); React itself lives in
[../react/](../react/README.md).

A comprehensive reference for **TypeScript as a language** — the type system from
assignability through type-level programming, the runtime boundary where types stop
existing, the compiler that checks them, and the judgment to know when a clever type is the
wrong answer. Covers what a senior TypeScript engineer is expected to know in interviews,
and what a staff engineer is expected to decide.

> **No runnable application** — all content is Markdown with compilable-shaped TypeScript 7 code blocks.

---

## 1. Section Overview

This section covers:

- **The type system** — structural typing and the assignability relation, narrowing and
  exhaustiveness, generics and variance, conditional and mapped types, template literal
  types and the point at which type-level programming stops paying for itself
- **The runtime boundary** — where erasure bites: classes and decorators, ESM/CJS
  resolution and package `exports`, `.d.ts` authoring, runtime validation, and running
  TypeScript directly under Node, Deno and Bun
- **Compiler, scale and the server** — the TypeScript 7 native compiler, why a build is
  slow and how to measure it, typed backend services, project references, and the patterns
  and antipatterns that separate a codebase you can refactor from one you cannot

**Primary target: TypeScript 7.1** (2026-12-17). Inline `[5.x]` / `[6.0]` / `[7.0]` / `[7.1]` tags
mark the version a feature arrived in.

**JavaScript language semantics** — prototypes, closures, `this`, `Proxy`/`Reflect` — are
deliberately **not** here. They live in
[`../frontend_platform/javascript_language_semantics/`](../frontend_platform/javascript_language_semantics/javascript_language_semantics.md),
so the runtime substrate is taught once rather than three times. **Linting, bundling and
workspace tooling** are likewise in `frontend_platform/`: they are JavaScript-toolchain
topics, not TypeScript ones.

---

## 2. Module Table

Module numbers are stable IDs that prose across the section cites, so modules 17-19 sit at
their phase position with the next free number. The `#` column in the generated tier tables
below is the study position from `STUDY_ORDER`, not this ID.

| # | Module Directory | Phase | Difficulty | Key Topics |
|---|-----------------|-------|-----------|-----------|
| 1 | [typescript_fundamentals_and_tsconfig](typescript_fundamentals_and_tsconfig/typescript_fundamentals_and_tsconfig.md) | 1 — Type System Core | Beginner | Erasure vs emit, `tsconfig` anatomy, the TS 6.0 strict defaults, `strict` flag-by-flag |
| 2 | [structural_typing_and_assignability](structural_typing_and_assignability/structural_typing_and_assignability.md) | 1 — Type System Core | Intermediate | Structural vs nominal, assignability, excess property checks and freshness, widening, `satisfies` `[4.9]` |
| 3 | [unions_narrowing_and_exhaustiveness](unions_narrowing_and_exhaustiveness/unions_narrowing_and_exhaustiveness.md) | 1 — Type System Core | Intermediate | Discriminated unions, control-flow analysis, type predicates, inferred predicates `[5.5]`, `unknown`/`any`/`never` |
| 4 | [generics_and_type_parameters](generics_and_type_parameters/generics_and_type_parameters.md) | 1 — Type System Core | Advanced | Constraints, inference sites, `const` type params `[5.0]`, `NoInfer` `[5.4]`, overloads, variance, `strictFunctionTypes` |
| 5 | [conditional_and_mapped_types](conditional_and_mapped_types/conditional_and_mapped_types.md) | 1 — Type System Core | Advanced | `infer`, distributive conditionals, mapped modifiers, key remapping, the utility types, recursion depth |
| 6 | [template_literal_types_and_type_level_programming](template_literal_types_and_type_level_programming/template_literal_types_and_type_level_programming.md) | 1 — Type System Core | Advanced | Template literal types, tuple manipulation, type-level arithmetic, when to stop |
| 7 | [classes_decorators_and_resource_management](classes_decorators_and_resource_management/classes_decorators_and_resource_management.md) | 2 — The Runtime Boundary | Intermediate | Class typing, `this` types, decorators `[5.0]` vs `experimentalDecorators`, enums vs unions, `using` `[5.2]` |
| 17 | [asynchrony_in_the_type_system](asynchrony_in_the_type_system/asynchrony_in_the_type_system.md) | 2 - The Runtime Boundary | Intermediate | `Promise<T>` variance, `Awaited` vs `PromiseLike`, `all`/`allSettled` inference, typed `AbortSignal`, `AsyncGenerator<T, TReturn, TNext>`, `void` callbacks, `await using` order |
| 8 | [modules_resolution_and_package_exports](modules_resolution_and_package_exports/modules_resolution_and_package_exports.md) | 2 — The Runtime Boundary | Advanced | ESM vs CJS, `moduleResolution`, `exports` maps, the dual-package hazard, `verbatimModuleSyntax` |
| 9 | [declaration_files_and_library_authoring](declaration_files_and_library_authoring/declaration_files_and_library_authoring.md) | 2 — The Runtime Boundary | Advanced | `.d.ts` authoring, declaration merging, module augmentation, `isolatedDeclarations` `[5.5]` |
| 10 | [runtime_validation_and_parse_dont_validate](runtime_validation_and_parse_dont_validate/runtime_validation_and_parse_dont_validate.md) | 2 — The Runtime Boundary | Intermediate | The type/runtime gap, Zod v4, Standard Schema v1, branded types, trust boundaries |
| 11 | [typescript_at_runtime_node_deno_bun](typescript_at_runtime_node_deno_bun/typescript_at_runtime_node_deno_bun.md) | 2 - The Runtime Boundary | Intermediate | Node type stripping, `--erasableSyntaxOnly` `[5.8]`, Deno's type-check, Bun's opt-in check |
| 12 | [the_typescript_compiler_and_type_performance](the_typescript_compiler_and_type_performance/the_typescript_compiler_and_type_performance.md) | 3 — Compiler, Scale & Server | Advanced | The compiler pipeline, the TS 7 Go port, `--checkers`, why builds are slow, `skipLibCheck` |
| 13 | [typescript_for_node_and_backend_services](typescript_for_node_and_backend_services/typescript_for_node_and_backend_services.md) | 3 — Compiler, Scale & Server | Advanced | Typed HTTP servers, end-to-end contracts with tRPC and OpenAPI codegen, typed env, error types |
| 14 | [typescript_in_large_codebases](typescript_in_large_codebases/typescript_in_large_codebases.md) | 3 — Compiler, Scale & Server | Advanced | Project references, composite builds, enforced module boundaries, incremental CI, JS to TS migration |
| 18 | [typed_javascript_and_jsdoc](typed_javascript_and_jsdoc/typed_javascript_and_jsdoc.md) | 3 - Compiler, Scale & Server | Intermediate | `checkJs` and JSDoc syntax, `@import` `[5.5]`, `@satisfies`/`@overload` `[5.0]`, declaration emit from JS, JSDoc forms 7.0 dropped |
| 19 | [compiler_api_and_codemods](compiler_api_and_codemods/compiler_api_and_codemods.md) | 3 - Compiler, Scale & Server | Advanced | AST vs symbol vs type, ts-morph vs raw API vs jscodeshift, rename-safe transforms, `tsc6` and the 7.1 API, testing codemods |
| 15 | [testing_typed_code](testing_typed_code/testing_typed_code.md) | 4 — Practice & Judgment | Intermediate | `expectTypeOf`, `tsd`, `@ts-expect-error` as an assertion, typing mocks, testing inference |
| 16 | [typescript_patterns_and_antipatterns](typescript_patterns_and_antipatterns/typescript_patterns_and_antipatterns.md) | 4 — Practice & Judgment | Advanced | Branded types over `as`, containing `any`, HKT workarounds, over-abstraction, when to stop |

---

## 3. 4-Phase Learning Path

```mermaid
flowchart LR
    p1(["Phase 1<br/>Type System Core<br/>6 modules"]) --> p2(["Phase 2<br/>The Runtime Boundary<br/>6 modules"])
    p2 --> p3(["Phase 3<br/>Compiler, Scale<br/>and the Server<br/>5 modules"])
    p3 --> p4(["Phase 4<br/>Practice and<br/>Judgment<br/>2 modules"])
    classDef core fill:#2c313a,stroke:#61afef,color:#abb2bf
    classDef edge fill:#2c313a,stroke:#c678dd,color:#abb2bf
    classDef comp fill:#2c313a,stroke:#98c379,color:#abb2bf
    classDef prac fill:#2c313a,stroke:#e5c07b,color:#abb2bf
    class p1 core
    class p2 edge
    class p3 comp
    class p4 prac
```

### Phase 1 — Type System Core (6 modules)

| # | Module | Why it is here |
|---|--------|----------------|
| 1 | [TypeScript Fundamentals & tsconfig](typescript_fundamentals_and_tsconfig/typescript_fundamentals_and_tsconfig.md) | Every later module assumes you know what the compiler is and is not doing |
| 2 | [Structural Typing & Assignability](structural_typing_and_assignability/structural_typing_and_assignability.md) | The single rule the whole type system is built on |
| 3 | [Unions, Narrowing & Exhaustiveness](unions_narrowing_and_exhaustiveness/unions_narrowing_and_exhaustiveness.md) | How TypeScript models "one of these", and how it proves you handled all of them |
| 4 | [Generics & Type Parameters](generics_and_type_parameters/generics_and_type_parameters.md) | Where inference stops being invisible and starts needing to be understood |
| 5 | [Conditional & Mapped Types](conditional_and_mapped_types/conditional_and_mapped_types.md) | Types that compute types — and every utility type explained by implementing it |
| 6 | [Template Literal Types & Type-Level Programming](template_literal_types_and_type_level_programming/template_literal_types_and_type_level_programming.md) | The far end, and the judgment to not go there |

### Phase 2 - The Runtime Boundary (6 modules)

| # | Module | Why it is here |
|---|--------|----------------|
| 7 | [Classes, Decorators & Resource Management](classes_decorators_and_resource_management/classes_decorators_and_resource_management.md) | The constructs that do not fully erase, and what that costs |
| 17 | [Asynchrony in the Type System](asynchrony_in_the_type_system/asynchrony_in_the_type_system.md) | How promises, async iterators and cancellation are typed, and where the types lie |
| 8 | [Modules, Resolution & Package Exports](modules_resolution_and_package_exports/modules_resolution_and_package_exports.md) | Why "it works locally but not when published" |
| 9 | [Declaration Files & Library Authoring](declaration_files_and_library_authoring/declaration_files_and_library_authoring.md) | Shipping types other people depend on |
| 10 | [Runtime Validation & Parse, Don't Validate](runtime_validation_and_parse_dont_validate/runtime_validation_and_parse_dont_validate.md) | Types are gone at runtime; the trust boundary is not |
| 11 | [TypeScript at Runtime — Node, Deno, Bun](typescript_at_runtime_node_deno_bun/typescript_at_runtime_node_deno_bun.md) | Running `.ts` with no build step, and exactly what that forbids |

### Phase 3 - Compiler, Scale & the Server (5 modules)

| # | Module | Why it is here |
|---|--------|----------------|
| 12 | [The TypeScript Compiler & Type Performance](the_typescript_compiler_and_type_performance/the_typescript_compiler_and_type_performance.md) | The pipeline is in this curriculum *because* of build speed |
| 13 | [TypeScript for Node & Backend Services](typescript_for_node_and_backend_services/typescript_for_node_and_backend_services.md) | The section's claim to full-stack: typed servers and end-to-end contracts |
| 14 | [TypeScript in Large Codebases](typescript_in_large_codebases/typescript_in_large_codebases.md) | Project references, enforced boundaries, and migrating a JavaScript codebase |
| 18 | [Typed JavaScript & JSDoc](typed_javascript_and_jsdoc/typed_javascript_and_jsdoc.md) | The JSDoc syntax that `checkJs` reads, for a migration or a codebase that stays JavaScript |
| 19 | [Compiler API & Codemods](compiler_api_and_codemods/compiler_api_and_codemods.md) | The codemods that large migrations depend on, written against `tsc6`, with the same rename on the 7.1 API |

### Phase 4 — Practice & Judgment (2 modules)

| # | Module | Why it is here |
|---|--------|----------------|
| 15 | [Testing Typed Code](testing_typed_code/testing_typed_code.md) | Asserting on types, not just on values |
| 16 | [TypeScript Patterns & Antipatterns](typescript_patterns_and_antipatterns/typescript_patterns_and_antipatterns.md) | The capstone: what to reach for, and what to refuse |

**Dependencies to note:**

- Phase 1 is strictly ordered. Module 5 assumes module 4's generics; module 6 assumes
  module 5's `infer`.
- Module 9 assumes module 8's resolution model — you cannot ship types correctly without
  knowing how they are found.
- Module 19 assumes module 12's split between the 6.0 and 7.1 APIs and module 14's migration plan.
- **This section is a prerequisite for [`../react/`](../react/README.md)**, whose every
  example is TypeScript. It is *not* a prerequisite for
  [`../frontend_platform/`](../frontend_platform/README.md) Phase 1, which is browser-level.

---

## Learning Paths

This section is exhaustive by design. That is right for a reference and wrong for someone
two weeks from an interview, so there are **three ways through it**; the game's Study view
surfaces them as a Full / Senior / Principal toggle.

### Full Path (19 modules)

The complete curriculum in the order above — see
[4-Phase Learning Path](#3-4-phase-learning-path). Nothing is dropped.

The two curated tiers below are **different cuts, not nested depths**. Senior is the craft
of using the type system; Principal is the judgment about what it costs — which approach at
what build-time price, and what you tell a team *not* to reach for.

<!-- study-path-table senior -->
### Senior Path (11 modules)

| # | Module | Files |
|---|--------|-------|
| 1 | [typescript_fundamentals_and_tsconfig](typescript_fundamentals_and_tsconfig/typescript_fundamentals_and_tsconfig.md) | module page only |
| 2 | [structural_typing_and_assignability](structural_typing_and_assignability/structural_typing_and_assignability.md) | module page only |
| 3 | [unions_narrowing_and_exhaustiveness](unions_narrowing_and_exhaustiveness/unions_narrowing_and_exhaustiveness.md) | module page only |
| 4 | [generics_and_type_parameters](generics_and_type_parameters/generics_and_type_parameters.md) | module page only |
| 5 | [conditional_and_mapped_types](conditional_and_mapped_types/conditional_and_mapped_types.md) | module page only |
| 7 | [classes_decorators_and_resource_management](classes_decorators_and_resource_management/classes_decorators_and_resource_management.md) | module page only |
| 8 | [asynchrony_in_the_type_system](asynchrony_in_the_type_system/asynchrony_in_the_type_system.md) | module page only |
| 9 | [modules_resolution_and_package_exports](modules_resolution_and_package_exports/modules_resolution_and_package_exports.md) | module page only |
| 11 | [runtime_validation_and_parse_dont_validate](runtime_validation_and_parse_dont_validate/runtime_validation_and_parse_dont_validate.md) | module page only |
| 12 | [typescript_at_runtime_node_deno_bun](typescript_at_runtime_node_deno_bun/typescript_at_runtime_node_deno_bun.md) | module page only |
| 18 | [testing_typed_code](testing_typed_code/testing_typed_code.md) | module page only |

**Not in this path** (8 of 19): `template_literal_types_and_type_level_programming`, `declaration_files_and_library_authoring`, `the_typescript_compiler_and_type_performance`, `typescript_for_node_and_backend_services`, `typescript_in_large_codebases`, `typed_javascript_and_jsdoc`, `compiler_api_and_codemods`, `typescript_patterns_and_antipatterns`
<!-- /study-path-table -->

<!-- study-path-table principal -->
### Principal Path (7 modules)

| # | Module | Files |
|---|--------|-------|
| 9 | [modules_resolution_and_package_exports](modules_resolution_and_package_exports/modules_resolution_and_package_exports.md) | module page only |
| 10 | [declaration_files_and_library_authoring](declaration_files_and_library_authoring/declaration_files_and_library_authoring.md) | module page only |
| 13 | [the_typescript_compiler_and_type_performance](the_typescript_compiler_and_type_performance/the_typescript_compiler_and_type_performance.md) | module page only |
| 14 | [typescript_for_node_and_backend_services](typescript_for_node_and_backend_services/typescript_for_node_and_backend_services.md) | module page only |
| 15 | [typescript_in_large_codebases](typescript_in_large_codebases/typescript_in_large_codebases.md) | module page only |
| 17 | [compiler_api_and_codemods](compiler_api_and_codemods/compiler_api_and_codemods.md) | module page only |
| 19 | [typescript_patterns_and_antipatterns](typescript_patterns_and_antipatterns/typescript_patterns_and_antipatterns.md) | module page only |

**Not in this path** (12 of 19): `typescript_fundamentals_and_tsconfig`, `structural_typing_and_assignability`, `unions_narrowing_and_exhaustiveness`, `generics_and_type_parameters`, `conditional_and_mapped_types`, `template_literal_types_and_type_level_programming`, `classes_decorators_and_resource_management`, `asynchrony_in_the_type_system`, `runtime_validation_and_parse_dont_validate`, `typescript_at_runtime_node_deno_bun`, `typed_javascript_and_jsdoc`, `testing_typed_code`
<!-- /study-path-table -->

---

## 4. Version Notes

**Primary target: TypeScript 7.1**, stable **2026-12-17** as 7.1.2 on npm. It adds a programmatic API,
`es2026` as a `target` and `lib` (and the default `target`), content mappers behind
`--runExternalCode`, `import source`, and a stricter check on distributed type parameters. Against 7.0,
Microsoft measured 1.2-2.2x faster checks and 27-49% less memory.

**TypeScript 7.0** (GA 2026-07-08) made the compiler a native Go binary (internally "Project Corsa"):
7.7-11.9x faster full builds than 6.0, memory down 6-26%, with `--checkers` / `--builders` /
`--singleThreaded` controlling parallelism.

**TypeScript 6.0** (2026-03-23) was the last JavaScript-codebase release and an explicit
deprecation bridge, and the removed/deprecated split is load-bearing — most write-ups get
it wrong by putting too much in the first list.

- **The list:** `--moduleResolution classic`, `--outFile`, AMD/UMD/SystemJS module emit,
  `esModuleInterop: false` and `allowSyntheticDefaultImports: false`, `--baseUrl` as a
  resolution root, `--alwaysStrict false`, `--moduleResolution node` (`node10`),
  `target: es5`, `--downlevelIteration`.
- **On `tsc` 6.0.3** each one is error TS5101 or TS5107 until `"ignoreDeprecations": "6.0"`
  silences it and restores the old behaviour.
- **On 7.0 and later** each one fails with TS5102 or TS5108 ("has been removed"), and
  `ignoreDeprecations` does not help.

New 6.0 defaults: `strict: true`, `module: esnext`, `target` floating to the
current year (`es2025` on 6.0 and 7.0, `es2026` on 7.1), `types: []`, `rootDir: "."`, `noUncheckedSideEffectImports: true`.

**The TS 7 caveat that matters most in practice:** the 7.1 API is not compatible with the 6.0 Compiler
API, and 7.0 has no API. ts-jest (29.4.15), ts-morph (29.0.1), API Extractor (7.61.2), the Vue, Astro
and Angular template checkers, and typescript-eslint (8.77.0) by default still run on 6.0, through the
aliased `typescript@npm:@typescript/typescript6` package (binary `tsc6`) or a bundled copy. svelte-check
(4.8.2) and TSTyche (8.0.0) accept 7.1. typescript-eslint has an experimental 7.1 backend.

Releases now land every 3-4 months, so this pin goes stale several times a year. Verify
against the TypeScript devblog rather than memory.

| Tag | What it gates |
|-----|---------------|
| `[7.1]` | `typescript/sync`, `typescript/async` and `typescript/ast` API; `es2026` target and lib; content mappers |
| `[7.0]` | Native Go compiler; `--checkers` / `--builders` / `--singleThreaded` |
| `[6.0]` | New strict defaults; ES2025 target; `Map`/`WeakMap` `getOrInsert`; Temporal types; `--stableTypeOrdering` |
| `[5.8]` | `--erasableSyntaxOnly` |
| `[5.5]` | Inferred type predicates; `isolatedDeclarations` |
| `[5.4]` | `NoInfer` |
| `[5.2]` | `using` / `await using` (explicit resource management) |
| `[5.0]` | Stage-3-shaped decorators; `const` type parameters; `--moduleResolution bundler` |
| `[4.9]` | `satisfies` |

**REPLACE, DO NOT ANNOTATE.** An answer names the current API, never "`foo()` is
deprecated, use `bar()`". The three exceptions are in root `CLAUDE.md`.

### Ecosystem pins (verified 2026-12-22)

Re-check any of these against the project's own release page before writing a version
number into prose.

| Tool | Version | Note |
|------|---------|------|
| Node.js | **26 "Lithium" Active LTS / 24 "Krypton" Maintenance LTS** | type stripping non-experimental at v24.12.0 / v25.2.0; flag removed at v26.0.0 |
| Deno / Bun | **2.9** / **1.5.0** | Bun 1.5.0 (2026-12-18) added `bun check`; `bun run` still does not check by default |
| Zod / Valibot / ArkType | **4.6.7** / **1.6.0** / **3.0.11** | no Zod v5; ArkType 3.0.0 shipped 2026-12-02 with a new error API |
| `@standard-schema/spec` | **1.1.0** | a spec, not a runtime library — the `~standard` interface |
| tRPC | **11.37.2** | accepts any Standard Schema validator natively |
| typescript-eslint | **8.77.0** | peer range `typescript <6.1.0`; TS 7.1 only through `projectService.EXPERIMENTAL_backend` |
| ts-morph | **29.0.1** | bundles TypeScript 6.0.3 through `@ts-morph/common` 0.30.0 |
| Vitest | **5.1.2** | 5.0.0 shipped 2026-09-03; 4.1.11 is the last 4.x |
| pnpm / npm / Yarn Berry | **12.30.1** / **12.2.3** / **4.19.0** | pnpm 12 (Rust) holds the `latest` tag; 11.x is `latest-11` |
| ts-node / tsup | **10.9.2** / **9.0.0** | ts-node's last release is 2023-12-08; prefer `tsx` (4.23.16) or native stripping to run code |

### Spec status

Check `github.com/tc39/proposals` before repeating any of this.

| Proposal | Stage | Note |
|----------|-------|------|
| Temporal | **4** | Stage 4 at the 2026-03 TC39 meeting, listed for ES2027, not ES2026. MDN marks it "Limited availability, not Baseline" |
| Decorators | **2.7** | Reached Stage 3 in March 2022. On 2026-05-19 TC39 moved it back to 2.7: no shipping engine, open spec issues, the Test262 semantics PR unmerged, and V8 halted its implementation. Decorator Metadata moved with it |
| Pipeline operator | **2** | Hack-style won over F#-style, but the topic token is **not** final — the proposal says `%` "could instead be `^`, or many other tokens" |
| Type Annotations | **1**, dormant | its own README says "not updated regularly" |
| Records & Tuples | **withdrawn** | repo archived 2025-04-15 |

**ECMAScript 2026 was ratified 2026-06-30** (Ecma 131st General Assembly, ECMA-262 17th
edition). Also Stage 4 in it: `JSON.parse` source-text access, Iterator Sequencing,
`Uint8Array` to/from Base64, `Math.sumPrecise`, `Error.isError`, `Array.fromAsync`,
`RegExp.escape`.

---

## 5. Case Studies

Six case studies on the 11-section principal template, all on the principal tier. The
learning path, shared primitives, dependency map and interview shortcuts are in
[`case_studies/case_studies.md`](case_studies/case_studies.md).

| Case Study | Focus |
|-----------|-------|
| [Design a Typed SDK for a Public API](case_studies/design_a_typed_sdk_for_a_public_api.md) | Declaration emit, `exports` conditions, `attw`/`publint`/`tsd` and semver of types, in that order, across three releases |
| [Migrate a 400k-Line JavaScript Monorepo](case_studies/migrate_a_400k_line_javascript_monorepo.md) | Conversion, strict flags and project references conflict; one program first, references earned per package |
| [Design the Type Layer for a Schema-Driven Form Engine](case_studies/design_the_type_layer_for_a_schema_driven_form_engine.md) | Type-level inference hits the 5,000,000-instantiation cap on one form in 420; measured, then replaced by codegen |
| [Diagnose a Fourteen-Minute Type Check](case_studies/diagnose_a_fourteen_minute_type_check.md) | Three compounding causes plus a red herring, ranked by removal and proved with `--generateTrace` |
| [Design an End-to-End Contract for Three Consumers](case_studies/design_an_end_to_end_contract_for_three_consumers.md) | Zod as the single source, OpenAPI 3.1 plus a 3.0 projection, `oasdiff` against 15 client snapshots |
| [Design a Typed Plugin Host](case_studies/design_a_typed_plugin_host.md) | A negative result: `tsc` caught 0 of 40 injected plugin bugs, load-time checks caught 36 |

What *is* true is the boundary: applied, end-to-end **product** design lives in
[`../react/case_studies/`](../react/case_studies/case_studies.md), where the client system
is the thing being designed. A TypeScript case study designs a *type surface*, a migration,
or a build, and stops there.

---

## 6. Cross-Section Links

| Topic | Owner | This section's boundary |
|-------|-------|------------------------|
| JavaScript language semantics | [`../frontend_platform/javascript_language_semantics/`](../frontend_platform/javascript_language_semantics/javascript_language_semantics.md) | that module owns the substrate; this section starts where types are added |
| Bundling, linting, package management | [`../frontend_platform/`](../frontend_platform/README.md) Phase 3 | JavaScript-toolchain topics. Only typescript-eslint's *type-aware* rule cost is discussed here, inside module 12 |
| Runtime validation / parse-don't-validate | [`../fastapi/pydantic_v2_deep_dive/`](../fastapi/pydantic_v2_deep_dive/pydantic_v2_deep_dive.md), [`../backend/api_contracts_and_schema_governance/`](../backend/api_contracts_and_schema_governance/api_contracts_and_schema_governance.md) | same idea, different runtime — module 10 states the parallel and cross-links rather than re-deriving it |
| Typed API contracts, codegen, BFF | [`../backend/rest_api_design/`](../backend/rest_api_design/rest_api_design.md), [`../backend/api_contracts_and_schema_governance/`](../backend/api_contracts_and_schema_governance/api_contracts_and_schema_governance.md) | those own the contract; module 13 owns typing the TypeScript side of it |
| Type systems in other languages | [`../python/the_type_system_and_typing/`](../python/the_type_system_and_typing/the_type_system_and_typing.md), [`../go/generics_and_type_parameters/`](../go/generics_and_type_parameters/generics_and_type_parameters.md) | modules 2 and 4 contrast structural typing here with Python `Protocol` and Go interfaces |
| Typing React components | [`../react/typing_react_components/`](../react/typing_react_components/typing_react_components.md) | React-specific typing belongs to React, not here |

---

## 7. Known Gaps & Planned Work

All items in §7.1 to §7.4 are done. The briefs stay here as the record of what each unit
of work had to cover.

### 7.1 Case studies: DONE, 6 of 6 written

Template: the 11-section principal case study, 900-1100 lines. Scope boundary: a TypeScript
case study designs a type surface, a migration, or a build, and stops at the process
boundary — product-shaped, end-to-end client design belongs to `../react/case_studies/`.

| # | File | Concern | What no module teaches |
|---|------|---------|------------------------|
| 1 | `design_a_typed_sdk_for_a_public_api` **done** | Shipping a type surface as a versioned product | The **sequencing**. It chains declaration emit to `exports` conditions to `tsd`/`attw`/`publint` to semver-of-types across three releases. Module 9 owns emit and module 8 owns resolution and module 15 owns type tests, and each one assumes the others already happened. |
| 2 | `migrate_a_400k_line_javascript_monorepo` **done** | Strictness and structure adopted at once, under feature pressure | That the prescriptions **conflict**. Modules 1, 14 and 12 each give an ordering and the three fight each other: `composite` forces `declaration: true` on files still under `allowJs`. Only a case study can pick one and pay for it. |
| 3 | `design_the_type_layer_for_a_schema_driven_form_engine` **done** | A runtime schema producing compile-time-typed values | The case where the honest answer is **codegen**, arrived at after building the type-level version and measuring it with `--extendedDiagnostics`. Modules 5 and 6 teach how far the type system goes; none shows someone deciding it went too far. |
| 4 | `diagnose_a_fourteen_minute_type_check` **done** | Attribution when causes compound | **Compounding.** Every example in module 12 has exactly one cause. This one has three plus a red herring, ordered by payoff and proven with `--generateTrace` rather than guessed. |
| 5 | `design_an_end_to_end_contract_for_three_consumers` **done** | Typed contracts when one consumer is not TypeScript | The non-TypeScript consumer. Module 13 §7 sketches this in eight lines of prose and never works it through. |
| 6 | `design_a_typed_plugin_host` **done** | The case where TypeScript is the wrong tool | The **negative result**, demonstrated. Module 16 §9 asserts it and never shows it. |

### 7.2 Modules: DONE, 3 of 3 written (modules 17, 18, 19)

| Proposed module | Placement | Why it is missing, and what it covers |
|-----------------|-----------|----------------------------------------|
| `compiler_api_and_codemods` **done** | Phase 3, beside `typescript_in_large_codebases` | Five §14 case studies resolve their migration with a codemod this section never teaches. Module 12 §6.5 explains the TS 7.1 Compiler-API gap, which makes the topic *topical* rather than evergreen, so write it while that gap is live. Cover: AST vs symbol vs type; `ts-morph` vs the raw Compiler API vs jscodeshift; a rename-safe transform through `getReferencesAtPosition`; why these still run on `tsc6` today; how to test a codemod. |
| `asynchrony_in_the_type_system` **done** | Phase 2, after `classes_decorators_and_resource_management` | The pieces are scattered across modules 3, 4, 5 and 13, and nothing owns them. Cover: `Promise<T>` variance; `Awaited` vs `PromiseLike`; `Promise.all` tuple inference against `allSettled`'s discriminated union; typed `AbortSignal`; `AsyncGenerator<T, TReturn, TNext>`; `void`-returning callbacks and `no-misused-promises`; `await using` ordering. |
| `typed_javascript_and_jsdoc` **done** | Phase 1 or Phase 3 | Module 16 §9 twice recommends "JSDoc types with `checkJs`" and the section shows **not one line of JSDoc syntax**. Module 14 §6.6 treats `// @ts-check` as a migration step without teaching what goes inside it. |


### 7.3 Expansions: DONE, §7 "Real-World Examples" expanded in all six modules below

Measured across the first 16 module pages before the expansion: §7 has a median of **27 lines** against §6's **245**,
and **10 of 16 pages have no code block in §7 at all**. Thinnest first:

| Module | §7 lines | Code in §7 |
|--------|---------:|------------|
| `typescript_for_node_and_backend_services` | 17 | no |
| `classes_decorators_and_resource_management` | 18 | no |
| `modules_resolution_and_package_exports` | 18 | no |
| `the_typescript_compiler_and_type_performance` | 20 | no |
| `testing_typed_code` | 22 | no |
| `typescript_patterns_and_antipatterns` | 22 | no |


### 7.4 Cross-links: DONE, all four back-links added

Each module below now links back to the module in the second column.

| Other section's module | Should link back to |
|------------------------|---------------------|
| `../react/forms_and_validation/` | `runtime_validation_and_parse_dont_validate` |
| `../backend/api_contracts_and_schema_governance/` | `typescript_for_node_and_backend_services` |
| `../fastapi/pydantic_v2_deep_dive/` | `runtime_validation_and_parse_dont_validate` |
| `../react/react_architecture_and_antipatterns/` | `typescript_patterns_and_antipatterns` |

`runtime_validation_and_parse_dont_validate` has inbound links from `../react/`,
`../fastapi/`, `../lld/` and `../rust/`.

---

## 8. Build Manifest

Per-file status tracker. **This is the resume point** — the first `pending` row is the next
unit of work. Flip `pending` to `done` in the same commit as the file, filling in the
measured counts; a `done` row with no counts is not trustworthy.

Target per module page: **700-900 lines, 6-8 Mermaid fences, 15-18 Q&As** (every one
carrying an authored `**Short:**` line), all 14 template sections.

| # | File | Phase | Status | Q&As | Lines |
|---|------|-------|--------|-----:|------:|
| 1 | `typescript_fundamentals_and_tsconfig/typescript_fundamentals_and_tsconfig.md` | 1 | **done** | 17 | 898 |
| 2 | `structural_typing_and_assignability/structural_typing_and_assignability.md` | 1 | **done** | 18 | 850 |
| 3 | `unions_narrowing_and_exhaustiveness/unions_narrowing_and_exhaustiveness.md` | 1 | **done** | 18 | 900 |
| 4 | `generics_and_type_parameters/generics_and_type_parameters.md` | 1 | **done** | 18 | 889 |
| 5 | `conditional_and_mapped_types/conditional_and_mapped_types.md` | 1 | **done** | 18 | 898 |
| 6 | `template_literal_types_and_type_level_programming/template_literal_types_and_type_level_programming.md` | 1 | **done** | 17 | 911 |
| 7 | `classes_decorators_and_resource_management/classes_decorators_and_resource_management.md` | 2 | **done** | 16 | 1007 |
| 8 | `modules_resolution_and_package_exports/modules_resolution_and_package_exports.md` | 2 | **done** | 18 | 1010 |
| 9 | `declaration_files_and_library_authoring/declaration_files_and_library_authoring.md` | 2 | **done** | 20 | 950 |
| 10 | `runtime_validation_and_parse_dont_validate/runtime_validation_and_parse_dont_validate.md` | 2 | **done** | 17 | 917 |
| 11 | `typescript_at_runtime_node_deno_bun/typescript_at_runtime_node_deno_bun.md` | 2 | **done** | 18 | 976 |
| 12 | `the_typescript_compiler_and_type_performance/the_typescript_compiler_and_type_performance.md` | 3 | **done** | 18 | 1018 |
| 13 | `typescript_for_node_and_backend_services/typescript_for_node_and_backend_services.md` | 3 | **done** | 16 | 1040 |
| 14 | `typescript_in_large_codebases/typescript_in_large_codebases.md` | 3 | **done** | 18 | 998 |
| 15 | `testing_typed_code/testing_typed_code.md` | 4 | **done** | 18 | 1035 |
| 16 | `typescript_patterns_and_antipatterns/typescript_patterns_and_antipatterns.md` | 4 | **done** | 16 | 991 |
| 17 | `asynchrony_in_the_type_system/asynchrony_in_the_type_system.md` | 2 | **done** | 16 | 853 |
| 18 | `typed_javascript_and_jsdoc/typed_javascript_and_jsdoc.md` | 3 | **done** | 16 | 849 |
| 19 | `compiler_api_and_codemods/compiler_api_and_codemods.md` | 3 | **done** | 16 | 948 |
| - | `case_studies/design_a_typed_sdk_for_a_public_api.md` | case study | **done** | 13 | 904 |
| - | `case_studies/migrate_a_400k_line_javascript_monorepo.md` | case study | **done** | 15 | 905 |
| - | `case_studies/design_the_type_layer_for_a_schema_driven_form_engine.md` | case study | **done** | 14 | 905 |
| - | `case_studies/diagnose_a_fourteen_minute_type_check.md` | case study | **done** | 12 | 1005 |
| - | `case_studies/design_an_end_to_end_contract_for_three_consumers.md` | case study | **done** | 12 | 947 |
| - | `case_studies/design_a_typed_plugin_host.md` | case study | **done** | 11 | 920 |

### Conventions reminder (for future batch agents)

- The page is named for its folder: `<module>/<module>.md`. A `README.md` below a section
  root is invisible to `extract.py`.
- **Never** name a file `*_deep_dive.md` or `*_internals.md` — `DEEP_NAME_RE` in
  `game/build_tech.py` makes that a FATAL `--strict` error unless hand-listed.
- Q&As go under `## 12. Interview Questions with Answers`. `## 12. Interview Tips` matches
  nothing and contributes **zero** questions, silently.
- Tag code fences ` ```ts ` / ` ```tsx `, **not** ` ```typescript ` — the reader's
  `LANG_ALIAS` map does not alias the long form, so it renders unhighlighted.
- Adding a file means adding its line to the `<!-- study-paths -->` block below **in the
  same commit**, then running `python3 game/extract.py --write-paths`.

<!-- study-paths
     THE source of truth for this section's file inventory and study-tier membership.
     Every module and every file it owns is listed here with the tiers it belongs to;
     `-` means Full path only. Content files carry NO structural metadata. Order is never
     declared here: it comes from STUDY_ORDER in game/app.js. The tier TABLES in this file
     are generated from this block by `python3 game/extract.py --write-paths`. A file on
     disk missing from this block, or listed here and absent from disk, FAILS
     `extract.py --strict`.

     Entries are added AS EACH FILE LANDS -- listing a not-yet-written file is fatal.
     A column-0 `@id  Label` line opens an area. The module stanzas below it belong to it.
     A case line can end in `@id` or `@id1,id2`. An untagged case shows in every area.

@types  Type system core
typescript_fundamentals_and_tsconfig
  typescript_fundamentals_and_tsconfig.md  senior
structural_typing_and_assignability
  structural_typing_and_assignability.md  senior
unions_narrowing_and_exhaustiveness
  unions_narrowing_and_exhaustiveness.md  senior
generics_and_type_parameters
  generics_and_type_parameters.md  senior
conditional_and_mapped_types
  conditional_and_mapped_types.md  senior
template_literal_types_and_type_level_programming
  template_literal_types_and_type_level_programming.md  -
@runtime  Runtime boundary
classes_decorators_and_resource_management
  classes_decorators_and_resource_management.md  senior
asynchrony_in_the_type_system
  asynchrony_in_the_type_system.md  senior
modules_resolution_and_package_exports
  modules_resolution_and_package_exports.md  senior, principal
declaration_files_and_library_authoring
  declaration_files_and_library_authoring.md  principal
runtime_validation_and_parse_dont_validate
  runtime_validation_and_parse_dont_validate.md  senior
typescript_at_runtime_node_deno_bun
  typescript_at_runtime_node_deno_bun.md  senior
@compiler  Compiler, scale and server
the_typescript_compiler_and_type_performance
  the_typescript_compiler_and_type_performance.md  principal
typescript_for_node_and_backend_services
  typescript_for_node_and_backend_services.md  principal
typescript_in_large_codebases
  typescript_in_large_codebases.md  principal
typed_javascript_and_jsdoc
  typed_javascript_and_jsdoc.md  -
compiler_api_and_codemods
  compiler_api_and_codemods.md  principal
@practice  Practice and judgment
testing_typed_code
  testing_typed_code.md  senior
typescript_patterns_and_antipatterns
  typescript_patterns_and_antipatterns.md  principal
case_studies
  design_a_typed_sdk_for_a_public_api.md  principal
  migrate_a_400k_line_javascript_monorepo.md  principal @compiler
  design_the_type_layer_for_a_schema_driven_form_engine.md  principal @types,compiler
  diagnose_a_fourteen_minute_type_check.md  principal
  design_an_end_to_end_contract_for_three_consumers.md  principal
  design_a_typed_plugin_host.md  principal @runtime,practice
-->
