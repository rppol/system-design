# TypeScript Case Studies - Learning Path

Six case studies on the 11-section principal template. Each one designs a type surface, a
migration, or a build, and stops at the process boundary. Product-shaped, end-to-end client
design belongs to [`../../react/case_studies/`](../../react/case_studies/case_studies.md).
HTTP route design and schema governance belong to [`../../backend/`](../../backend/README.md).

> **Case-study Q&As never enter the quiz bank.** `extract.py` skips every `case_studies/`
> path. The questions are discussion prompts tied to one scenario, and distractors drawn
> from other scenarios would make bad MCQs.

---

## 1. Quick Start

| # | Case Study | Why read it first |
|---|-----------|-------------------|
| 1 | [Design a Typed SDK for a Public API](design_a_typed_sdk_for_a_public_api.md) | It chains declaration emit, the `exports` map, type tests and type-surface semver in the one order that works. Modules 8, 9 and 15 each assume the other steps already happened. The contract and plugin-host studies build on it. |
| 2 | [Migrate a 400k-Line JavaScript Monorepo](migrate_a_400k_line_javascript_monorepo.md) | The task you are most likely to own. Three correct orderings (files, strict flags, project references) conflict, and the study picks one and shows its cost. The type-check and form-engine studies build on it. |
| 3 | [Design a Typed Plugin Host](design_a_typed_plugin_host.md) | A measured negative result: `tsc` caught 0 of 40 injected plugin bugs, and load-time checks caught 36. It shows where the type system has no input to check. |

---

## 2. Full Learning Path

Grouped by engineering concern. Within a group, read in the order given.

### Publishing a type surface

| Case Study | Concern | Summary |
|-----------|---------|---------|
| [Design a Typed SDK for a Public API](design_a_typed_sdk_for_a_public_api.md) | Shipping a type surface as a versioned product | `@acme/billing`, four engineers, weekly API changes. The JavaScript can stay byte-identical while the `.d.ts` breaks consumer builds, so the SDK gets its own release discipline: emit, then the `exports` map, then `attw`, `publint` and `tsd` against what the map points at, then a semver call on an explicit surface. |
| [Design an End-to-End Contract for Three Consumers](design_an_end_to_end_contract_for_three_consumers.md) | Typed contracts when one consumer is not TypeScript | A web app, a mobile app with old builds still in use, and a Kotlin service. Zod schemas on the server are the single source, with an OpenAPI 3.1 document and a 3.0 projection. An `oasdiff` check runs against 15 client snapshots, and enum values are released by client contract version. |

### Scale and compiler cost

| Case Study | Concern | Summary |
|-----------|---------|---------|
| [Migrate a 400k-Line JavaScript Monorepo](migrate_a_400k_line_javascript_monorepo.md) | Strictness and structure adopted at once, under feature pressure | Conversion and strictness happen first, inside one program. A package gets its project reference only when it holds zero JavaScript and passes `strictNullChecks`. The price is 6 months without incremental build skipping, and a type-aware lint job on `tsc6` that becomes the slowest step in CI. |
| [Diagnose a Fourteen-Minute Type Check](diagnose_a_fourteen_minute_type_check.md) | Attribution when causes compound | A CI type check grew from 3m 38s to 14m 02s on TypeScript 7.0. Three independent causes and one red herring. The method: measure per project, trace the worst one with `--generateTrace`, prove each suspect from the trace, then remove each cause alone and in sequence to rank them. |

### Limits of the type system

| Case Study | Concern | Summary |
|-----------|---------|---------|
| [Design the Type Layer for a Schema-Driven Form Engine](design_the_type_layer_for_a_schema_driven_form_engine.md) | A runtime schema that produces compile-time types | The type-level version handles 419 of 420 forms. One form with 10 conditional sections hits the 5,000,000-instantiation cap with `TS2589`, because cost grows with the product of the sections. `--extendedDiagnostics` measurements lead to codegen. |
| [Design a Typed Plugin Host](design_a_typed_plugin_host.md) | The case where TypeScript is the wrong tool | Nine engineer-weeks built a typed registry and hook bus. A mutation test of 40 plugin bugs found that `tsc` caught none. The design keeps TypeScript for the author-facing type package and the host core. The load boundary becomes JavaScript with JSDoc and a runtime validator. |

---

## 3. Cross-Cutting / Shared Primitives

This section has no `cross_cutting/` directory, as in `../../react/`. The shared primitives
are module pages in this section and in its neighbours. The table shows the module that owns
each primitive and the studies that use it.

| Primitive | Owning module | Phase | Used by |
|-----------|---------------|-------|---------|
| Instantiation limits and recursion depth | [`../conditional_and_mapped_types/`](../conditional_and_mapped_types/conditional_and_mapped_types.md) | 1 | Form engine, type check |
| Path types and when to stop | [`../template_literal_types_and_type_level_programming/`](../template_literal_types_and_type_level_programming/template_literal_types_and_type_level_programming.md) | 1 | Form engine, type check |
| Typed async iteration and `AbortSignal` | [`../asynchrony_in_the_type_system/`](../asynchrony_in_the_type_system/asynchrony_in_the_type_system.md) | 2 | SDK, plugin host |
| `exports` conditions and the dual-package hazard | [`../modules_resolution_and_package_exports/`](../modules_resolution_and_package_exports/modules_resolution_and_package_exports.md) | 2 | SDK, type check, plugin host |
| Declaration emit and type-surface semver | [`../declaration_files_and_library_authoring/`](../declaration_files_and_library_authoring/declaration_files_and_library_authoring.md) | 2 | SDK, migration, type check, contract, plugin host |
| The trust boundary at runtime | [`../runtime_validation_and_parse_dont_validate/`](../runtime_validation_and_parse_dont_validate/runtime_validation_and_parse_dont_validate.md) | 2 | SDK, migration, form engine, contract, plugin host |
| Check-time measurement and the `tsc6` API gap | [`../the_typescript_compiler_and_type_performance/`](../the_typescript_compiler_and_type_performance/the_typescript_compiler_and_type_performance.md) | 3 | Type check, form engine, migration, SDK |
| tRPC against OpenAPI codegen | [`../typescript_for_node_and_backend_services/`](../typescript_for_node_and_backend_services/typescript_for_node_and_backend_services.md) | 3 | Contract |
| Project references and leaf-first migration | [`../typescript_in_large_codebases/`](../typescript_in_large_codebases/typescript_in_large_codebases.md) | 3 | Migration, type check |
| JSDoc types under `checkJs` | [`../typed_javascript_and_jsdoc/`](../typed_javascript_and_jsdoc/typed_javascript_and_jsdoc.md) | 3 | Migration, plugin host |
| Codemods on the Compiler API | [`../compiler_api_and_codemods/`](../compiler_api_and_codemods/compiler_api_and_codemods.md) | 3 | Migration, type check |
| `tsd`, `expectTypeOf` and type tests | [`../testing_typed_code/`](../testing_typed_code/testing_typed_code.md) | 4 | SDK, contract, plugin host |
| Schema governance and breaking-change review | [`../../backend/api_contracts_and_schema_governance/`](../../backend/api_contracts_and_schema_governance/api_contracts_and_schema_governance.md) | Backend | SDK, contract |

---

## 4. Dependency Map

Each study stands alone. An arrow shows which study teaches a prerequisite idea best.

```
design_a_typed_sdk_for_a_public_api          migrate_a_400k_line_javascript_monorepo
(emit -> exports -> type tests -> semver)    (one program first, references earned)
            |                                             |
     +------+---------------+                   +---------+-------------+
     |                      |                   |                       |
     v                      v                   v                       v
design_an_end_to_end_   design_a_typed_    diagnose_a_fourteen_    design_the_type_layer_
contract_for_three_     plugin_host        minute_type_check       for_a_schema_driven_
consumers               (negative result)  (compounding causes)    form_engine
(non-TS consumer)                                                  (codegen over types)
```

The two roots share no prerequisite. Read the SDK study before the contract or plugin-host
study, and the migration study before the type-check or form-engine study.

---

## 5. Interview Prep Shortcuts

| "Design X" question | Best case study | What it gives you |
|---------------------|-----------------|-------------------|
| "Design a TypeScript SDK" / "How do you version library types?" | [Typed SDK for a Public API](design_a_typed_sdk_for_a_public_api.md) | The emit-to-semver order, `attw` and `publint` in CI, breaking changes with identical JavaScript |
| "Migrate a large JavaScript codebase to TypeScript" | [400k-Line JavaScript Monorepo](migrate_a_400k_line_javascript_monorepo.md) | Which ordering to pick when strict flags, conversion and project references conflict |
| "Type a schema-driven or dynamic form" | [Schema-Driven Form Engine](design_the_type_layer_for_a_schema_driven_form_engine.md) | Where type-level inference hits the instantiation cap, and the case for codegen |
| "Why is our type check slow?" | [Fourteen-Minute Type Check](diagnose_a_fourteen_minute_type_check.md) | Per-project measurement, `--generateTrace`, ranking compounding causes by removal |
| "Design an API used by web, mobile and a Kotlin service" | [End-to-End Contract for Three Consumers](design_an_end_to_end_contract_for_three_consumers.md) | One Zod source, OpenAPI projections, breaking-change checks against old client builds |
| "Design a plugin system in TypeScript" | [Typed Plugin Host](design_a_typed_plugin_host.md) | What types can check at a dynamic load boundary, and what needs a runtime validator |

---

## Maintenance

To add a case study, update all five sections above in the same commit. Also add the file to
the `case_studies` entry of the `<!-- study-paths -->` block in
[the section README](../README.md), and add its row to the README §5 table.
