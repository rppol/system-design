# Case Study: Design the Type Layer for a Schema-Driven Form Engine

## Intuition

> **Design intuition**: A schema-driven form engine reads a form definition at runtime and renders it. The application code around it wants compile-time types: `onSubmit(values)` should know that `values.incident.vehicleType` is `"car" | "van" | "motorcycle"`, and `watch("policy.number")` should reject a typo. There are two ways to get from the runtime schema to those types. The type system can compute them from the schema with conditional, mapped and template literal types. Or a build step can read the schema and write the types out as plain `.ts`. The first feels like the "real" TypeScript answer. The second is the one this design ends with.

**Key insight for this design**: the type-level version works, and that is what makes the decision hard. It handles 419 of 420 forms. Then one form with 10 independent conditional sections hits the checker's 5,000,000-instantiation cap and fails with `TS2589`, and the measurements show why: cost grows with the **product** of the conditional sections, not their sum. Each extra section multiplies the work. No restructuring of the types removes a cross product the value type genuinely contains. Codegen computes the paths once, at build time, and hands the checker flat interfaces and an indexed-access map. On the same form it needs 1,636 instantiations instead of hitting the cap. The honest answer is codegen, and this case study shows the measurements that get you there.

Prerequisite modules:
[Conditional and Mapped Types](../conditional_and_mapped_types/conditional_and_mapped_types.md) owns `infer`, distribution and the instantiation limits.
[Template Literal Types and Type-Level Programming](../template_literal_types_and_type_level_programming/template_literal_types_and_type_level_programming.md) owns path types and when to stop.
[The TypeScript Compiler and Type Performance](../the_typescript_compiler_and_type_performance/the_typescript_compiler_and_type_performance.md) owns `--extendedDiagnostics` and `--generateTrace`.
[Runtime Validation and Parse, Don't Validate](../runtime_validation_and_parse_dont_validate/runtime_validation_and_parse_dont_validate.md) owns the gap between a type and the value that arrives.

---

## 1. Requirements Clarification

### The system

An insurance company runs a forms platform. A forms team builds claim, quote and policy-change forms in a visual builder, which saves each form as a JSON file in the repo (`forms/*.form.json`). A runtime engine renders any form from its JSON. Twelve product teams write the code around the forms: submit handlers, conditional logic, prefill from the policy system.

```ts
import { motorClaimForm } from "./forms/generated/motor-claim.js";

motorClaimForm.watch("incident.vehicleType");
//             ^? "car" | "van" | "motorcycle"

motorClaimForm.submit(async (values) => {
  //                          ^? MotorClaimValues
  await claims.create(values.policy.number, values.incident);
});
```

### Functional requirements

- Field kinds: `text`, `number`, `date`, `select` (fixed options), `group` (nested object), `repeat` (array of a sub-form) and `switch` (a conditional section: one select drives which set of fields exists).
- `values` passed to `submit` is typed from the schema, including the discriminated union a `switch` produces.
- `watch(path)` and `setValue(path, value)` accept only paths that exist, and type the value by path, including array items (`drivers.2.licenceNumber`).
- Field-level `when` rules (`{ field: "incident.vehicleType", equals: "van" }`) must reference a real field and a real option. A typo is a build error, not a form that silently never shows a section.
- The schema stays JSON, because the visual builder writes it.

### Non-functional requirements

- **Check-time budget:** the whole forms layer adds at most 3 s to a cold `tsc` run and at most 1 s to an incremental editor check after a schema change.
- **Hard limit:** no form may fail to type-check because of its size or shape. The largest form today has 412 fields, 6 levels of nesting and 10 conditional sections in one group.
- **Type and runtime agree:** the runtime validator and the static types are derived from the same JSON, so they cannot drift.
- **Readable errors:** a mistake in a schema or a call site produces a message a product engineer can act on without reading the engine's types.

### Explicitly out of scope

- Rendering, layout and accessibility of the form UI. [`../../react/`](../../react/README.md) owns component design. This study stops at the types.
- Schemas fetched at runtime from a CMS. A schema that does not exist at build time cannot produce a compile-time type at all. Those forms get `unknown` values and a runtime parse, and nothing in this study helps them.
- The visual builder itself.

### Clarifying questions worth asking in the interview

1. **Is the schema known at build time?** If it arrives at runtime, the question of compile-time types is closed: parse into `unknown` and validate. Everything below assumes the schema is a file in the repo.
2. **Who writes the schema: an engineer in TypeScript, or a tool in JSON?** JSON imports lose literal types (§4.2), which removes the main precondition of type-level inference before any measurement.
3. **How precise must the values type be?** Modelling each conditional section as a discriminated union is the most precise type. It is also the shape that multiplies cost. Ask whether product teams actually narrow on those discriminants.
4. **What is the check-time budget, and who pays it?** The editor, `tsc` in CI, and type-aware lint all pay. Lint runs on the TypeScript 6.0 API, where the same types cost about 7x more (§2).

---

## 2. Scale Estimation

### The forms

```
Forms in the repo:                  420
Fields per form:                    median 24, p90 120, max 412 (motor claim)
Nesting depth:                      max 6
Conditional sections (switch):      median 1, max 10 in one group (motor claim, incident)
Call sites of watch/setValue:       ~9,000 across 12 apps (~150 on the motor claim form)
Schema changes merged per week:     ~60
```

### The variant count is the number that matters

A group with independent `switch` sections has one value shape per combination of their cases. In the motor claim incident group, the sections alternate between 3 and 2 cases:

```
switches  cases multiplied                 value variants
   4      3 x 2 x 3 x 2                         36
   6      ... x 3 x 2                          216
   8      ... x 3 x 2                        1,296
   9      ... x 3                            3,888
  10      ... x 2                            7,776
```

Field count grows linearly. Variant count grows geometrically. Any type that walks every variant, and a path type does, costs in proportion to the right-hand column.

### Measured cost of the type-level version

All numbers come from `tsc --noEmit --extendedDiagnostics` on TypeScript 7.0.2 (default `--checkers 4`) and on `tsc6` (6.0.3), run on a generated schema with the motor claim's shape: about 412 fields, 6 levels deep, a repeat group, and N switch sections in the incident group, with 150 `watch()` call sites.

| Switch sections | Variants | Instantiations | Check time (7.0) | Memory (7.0) | Check time (tsc6) |
|----------------:|---------:|---------------:|-----------------:|-------------:|------------------:|
| 0 | 1 | 86,248 | 0.16 s | 74 MB | not run |
| 4 | 36 | 96,907 | 0.10 s | 75 MB | not run |
| 6 | 216 | 225,680 | 0.11 s | 79 MB | not run |
| 8 | 1,296 | 1,135,876 | 0.26 s | 110 MB | not run |
| 9 | 3,888 | 3,541,776 | 0.80 s | 186 MB | 2.59 s, 568 MB |
| 10 | 7,776 | 5,034,767, then `TS2589` | 2.06 s | 288 MB | 2.97 s, then `TS2589` |

```mermaid
xychart-beta
title "Instantiations by switch sections (type-level, tsc 7.0.2)"
x-axis "switch sections" [0, 4, 6, 8, 9, 10]
y-axis "instantiations (thousands)" 0 --> 5500
bar [86, 97, 226, 1136, 3542, 5035]
```

From 8 to 9 sections the instantiation count grows by 3.1x, and the step from 9 to 10 reaches the cap. The cap is the checker's limit of 5,000,000 instantiations, the same number [module 5](../conditional_and_mapped_types/conditional_and_mapped_types.md) gives.

### The whole repo, projected

A sample of 40 medium forms (about 120 fields, 5 switch sections, 30 call sites each) measured:

| Approach | Instantiations | Check (7.0, 4 checkers) | Check (7.0, single thread) | Memory (7.0) | Check (tsc6) | Memory (tsc6) |
|----------|---------------:|------------------------:|---------------------------:|-------------:|-------------:|--------------:|
| Type-level | 3,453,611 | 0.35 s | 0.90 s | 327 MB | 2.44 s | 627 MB |
| Codegen | 14,369 | 0.09 s | not run | 136 MB | 0.36 s | 202 MB |

Scaling linearly by 10.5x to all 420 forms gives about 36 million instantiations, about 3.7 s of 7.0 check time with 4 checkers, and about 26 s on `tsc6` for the type-level version. The codegen version projects to about 150,000 instantiations and about 1 s on 7.0. These are linear projections from a sample, not measurements of the full repo, and the motor claim form alone does not fit in the type-level column at all.

---

## 3. High-Level Architecture

### The type-level design (built, measured, rejected)

```mermaid
flowchart LR
    classDef src  fill:#2c313a,stroke:#61afef,color:#abb2bf
    classDef step fill:#2c313a,stroke:#c678dd,color:#abb2bf
    classDef hot  fill:#2c313a,stroke:#e06c75,color:#abb2bf
    json(["form.json<br/>from builder"]) --> conv("convert to .ts<br/>as const")
    conv --> infer("InferValues<br/>conditional types")
    infer --> path("Path over<br/>every variant")
    path --> site("each watch()<br/>call site")
    path --> cap(["TS2589 at<br/>10 switches"])
    class json src
    class conv,infer,site step
    class path,cap hot
```

The first box is already a code generator. JSON imports lose literal types, so a type-level design needs the schema as a `.ts` file with `as const`. The type-level approach started by writing a build step anyway.

### The codegen design (chosen)

```mermaid
flowchart LR
    classDef src  fill:#2c313a,stroke:#61afef,color:#abb2bf
    classDef step fill:#2c313a,stroke:#c678dd,color:#abb2bf
    classDef ok   fill:#2c313a,stroke:#98c379,color:#abb2bf
    classDef bad  fill:#2c313a,stroke:#e06c75,color:#abb2bf
    json(["form.json<br/>from builder"]) --> gen("gen-forms.mjs<br/>validate + emit")
    gen --> ts("generated .ts<br/>interfaces + path map")
    gen --> err(["build error<br/>with field path"])
    ts --> app("app code<br/>indexed access")
    json --> rt("engine runtime<br/>validator")
    rt --> app
    class json src
    class gen,rt step
    class ts,app ok
    class err bad
```

One JSON file feeds two consumers: the generator, which writes types, and the runtime engine, which validates submitted values. Both read the same file, so a schema change updates both or neither.

### What each design asks of the checker

| Question at a call site | Type-level answer | Codegen answer |
|-------------------------|-------------------|----------------|
| Is `"incident.vehicleType"` a valid path? | compute `Path<MotorClaimValues>` over all variants, then check membership | is it a key of `MotorClaimPathValues`? |
| What type does it hold? | `PathValue` walks the path through the variant union | one indexed access, `MotorClaimPathValues[K]` |
| When is the work done? | in every checker that loads the file: `tsc`, the editor, lint | once, in the generator |

---

## 4. Component Deep Dives

### 4.1 The schema format and the engine contract

```json
{
  "name": "motorClaim",
  "fields": [
    { "kind": "group", "name": "policy", "fields": [
      { "kind": "text", "name": "number", "required": true },
      { "kind": "date", "name": "incidentDate", "required": true }
    ]},
    { "kind": "group", "name": "incident", "fields": [
      { "kind": "text", "name": "description" },
      { "kind": "switch", "name": "vehicleType", "cases": {
        "car": [{ "kind": "number", "name": "doors", "required": true }],
        "van": [{ "kind": "number", "name": "payloadKg", "required": true }],
        "motorcycle": [{ "kind": "select", "name": "engine", "options": ["under125", "over125"] }]
      }},
      { "kind": "text", "name": "goodsDamaged",
        "when": { "field": "incident.vehicleType", "equals": "van" } }
    ]},
    { "kind": "repeat", "name": "drivers", "fields": [
      { "kind": "text", "name": "licenceNumber", "required": true }
    ]}
  ]
}
```

The engine's runtime contract is small. It is generic in two types, the values type and the path-to-value map, and it does not compute either:

```ts
// src/engine.ts
export type FieldSchema =
  | { kind: "text" | "date" | "number"; name: string; required?: boolean; when?: When }
  | { kind: "select"; name: string; options: string[]; required?: boolean; when?: When }
  | { kind: "group" | "repeat"; name: string; fields: FieldSchema[]; when?: When }
  | { kind: "switch"; name: string; cases: Record<string, FieldSchema[]>; when?: When };

export interface When { field: string; equals: string }
export interface FormSchema { name: string; fields: FieldSchema[] }

export interface Form<V, P> {
  readonly schema: FormSchema;
  watch<K extends keyof P & string>(path: K): P[K];
  setValue<K extends keyof P & string>(path: K, value: P[K]): void;
  submit(handler: (values: V) => void | Promise<void>): void;
}

export function defineForm<V, P>(schema: FormSchema): Form<V, P> {
  const state = new Map<string, unknown>();
  return {
    schema,
    watch: (path) => state.get(path) as never,
    setValue: (path, value) => void state.set(path, value),
    submit: () => {},
  };
}
```

The real engine has rendering, validation and subscriptions behind these methods. The types above are the whole surface the application sees.

### 4.2 The type-level version

The first precondition fails before any type is written. TypeScript widens JSON imports:

```ts
import schema from "../forms/motor-claim.form.json" with { type: "json" };
const k: "group" = schema.fields[0].kind;
// error TS2322: Type 'string' is not assignable to type '"group"'.
```

`kind` is `string`, and every option list is `string[]`. TypeScript issue #32063, opened in 2019, asks for `as const` on JSON imports. Without it, the type-level design converts each JSON file into a `.ts` file that ends in `as const`. That conversion was a 30-line script. It is also a code generator, which is worth noticing before going further.

With literal types available, the inference reads well and is correct:

```ts
// src/form-types.ts (type-level version)
export type FieldSchema =
  | { readonly kind: "text" | "date"; readonly name: string; readonly required?: boolean }
  | { readonly kind: "number"; readonly name: string; readonly required?: boolean }
  | { readonly kind: "select"; readonly name: string;
      readonly options: readonly string[]; readonly required?: boolean }
  | { readonly kind: "group"; readonly name: string; readonly fields: readonly FieldSchema[] }
  | { readonly kind: "repeat"; readonly name: string; readonly fields: readonly FieldSchema[] }
  | { readonly kind: "switch"; readonly name: string;
      readonly cases: { readonly [k: string]: readonly FieldSchema[] } };

type Simplify<T> = { [K in keyof T]: T[K] } & {};

type ValueOf<F> =
  F extends { kind: "text" | "date" } ? string :
  F extends { kind: "number" } ? number :
  F extends { kind: "select"; options: readonly (infer O)[] } ? O :
  F extends { kind: "group"; fields: infer C extends readonly FieldSchema[] } ? InferValues<C> :
  F extends { kind: "repeat"; fields: infer C extends readonly FieldSchema[] } ? InferValues<C>[] :
  never;

type IsRequired<F> = F extends { required: true } | { kind: "group" | "repeat" } ? true : false;

type Plain<Fs extends readonly FieldSchema[]> =
  { [F in Fs[number] as F extends { kind: "switch" } ? never
      : IsRequired<F> extends true ? F["name"] : never]: ValueOf<F> } &
  { [F in Fs[number] as F extends { kind: "switch" } ? never
      : IsRequired<F> extends true ? never : F["name"]]?: ValueOf<F> };

// One switch: a union with one member per case, each tagged by the switch value.
type SwitchVariants<F> = F extends { kind: "switch"; name: infer N extends string; cases: infer C }
  ? { [K in keyof C & string]: { [P in N]: K } &
      (C[K] extends readonly FieldSchema[] ? InferValues<C[K]> : never) }[keyof C & string]
  : never;

// All switches in one list: the intersection of their unions.
type SwitchPart<Fs extends readonly FieldSchema[]> = Intersect<{
  -readonly [I in keyof Fs]: Fs[I] extends { kind: "switch" } ? SwitchVariants<Fs[I]> : unknown;
}>;
type Intersect<T extends readonly unknown[]> =
  T extends [infer H, ...infer R] ? H & Intersect<R> : unknown;

export type InferValues<Fs extends readonly FieldSchema[]> = Simplify<Plain<Fs> & SwitchPart<Fs>>;
```

The intersection in `SwitchPart` is where the cost comes from. TypeScript normalizes an intersection of unions into a union of intersections: `(A | B) & (C | D)` becomes `A & C | A & D | B & C | B & D`. Ten switches with 3 or 2 cases become 7,776 object types. That is the correct type. It describes exactly the values the form can produce.

The path types walk every member of that union:

```ts
// BROKEN at scale: correct, and its cost follows the variant count
export type Path<T> = T extends readonly (infer E)[]
  ? `${number}` | `${number}.${Path<E>}`
  : T extends object
    ? { [K in keyof T & string]-?: K | `${K}.${Path<NonNullable<T[K]>>}` }[keyof T & string]
    : never;

export type PathValue<T, P extends string> =
  T extends readonly (infer E)[]
    ? P extends `${number}.${infer R}` ? PathValue<E, R> : P extends `${number}` ? E : never
    : P extends `${infer K}.${infer R}`
      ? K extends keyof T ? PathValue<NonNullable<T[K]>, R> : never
      : P extends keyof T ? T[P] : never;

export interface Form<V> {
  watch<P extends Path<V>>(path: P): PathValue<V, P>;
  setValue<P extends Path<V>>(path: P, value: PathValue<V, P>): void;
  submit(handler: (values: V) => void): void;
}

export declare function defineForm<const S extends readonly FieldSchema[]>(
  schema: S,
): Form<InferValues<S>>;
```

`T extends object ? ...` distributes over a union, so `Path<MotorClaimValues>` runs the mapped type once per variant of every group that contains switches. On the motor claim form:

```
motor-claim.ts(15,1): error TS2589: Type instantiation is excessively deep and possibly infinite.
```

Line 15 is the first `watch()` call, where `Path<MotorClaimValues>` is first needed.

### 4.3 Measuring before deciding

Three tools, in the order [module 12](../the_typescript_compiler_and_type_performance/the_typescript_compiler_and_type_performance.md) §6.6 recommends.

```bash
tsc --noEmit --extendedDiagnostics            # how much: Instantiations, Check time, Memory
tsc --noEmit --generateTrace ./trace          # where: the widest checkExpression spans
tsc6 --noEmit --extendedDiagnostics           # what lint pays: the 6.0 compiler typescript-eslint uses
```

`--extendedDiagnostics` on the 9-switch version (the largest that still compiles):

```
Instantiations:  3,541,776
Memory used:     185,937K
Check time:      0.799s
```

`--generateTrace` on TypeScript 7.0 writes `trace.json` plus one `types_N.json` per checker (`types_0.json` to `types_3.json` with 4 checkers). Sorting `trace.json` by duration:

```
651.4 ms  checkExpression   first watch() call     (Path<MotorClaimValues> computed here)
 21 ms    checkExpression   defineForm(schema)     (InferValues: the schema itself is cheap)
~20 ms    checkExpression   each later watch()     (PathValue on the variant union)
```

The trace corrects a wrong guess. The team expected `InferValues` over 412 fields to be the problem. It costs 21 ms. The cost is the path type distributing over 3,888 variants, paid once per checker that loads the file, then about 20 ms per call site for `PathValue`.

### 4.4 The restructurings that did not fix it

Before choosing codegen, the team tried the standard type-level fixes from modules 5 and 6. Each is the right fix for a different problem.

| Attempt | What it fixes | Why it did not help here |
|---------|---------------|--------------------------|
| Depth cap on `Path`, as react-hook-form does with a counter that starts at 9 | runaway recursion on deep or recursive types | the schema is 6 levels deep. Depth is not the cost, breadth is |
| Tail-recursive accumulator in `Path` | `TS2589` from nested, non-tail recursion | the cap hit is the 5,000,000 instantiation count, not the depth limit of 100 |
| Optional fields instead of a discriminated union per switch | the cross product, by removing it | it works, and it deletes the narrowing the requirement asked for: `values.incident.payloadKg` becomes `number \| undefined` for a car |
| `Path` computed on `Plain<Fs>` only, ignoring switch fields | the cross product | paths inside switch sections, 30% of motor claim call sites, are no longer checked |

The last two rows are the important ones. The only type-level fixes that work remove precision the product teams asked for. That is the moment to ask whether the checker is the right place for this computation.

### 4.5 The codegen version

The generator reads each JSON schema once, validates it, and writes a `.ts` file. All path computation happens in JavaScript, at build time, where a loop over 7,776 combinations is not needed at all: the generator emits each switch as its own named union and lets TypeScript keep the intersection lazy.

```js
// scripts/gen-forms.mjs: forms/*.form.json -> forms/generated/*.ts
// Usage: node scripts/gen-forms.mjs [--check]
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from "node:fs";
import { join } from "node:path";

const SRC = "forms";
const OUT = join(SRC, "generated");
const check = process.argv.includes("--check");
const pascal = (s) => s.replace(/(^|[_-])([a-z0-9])/gi, (_, __, c) => c.toUpperCase());
const lit = JSON.stringify;
const IDENT = /^[a-z][a-zA-Z0-9]*$/;

function leafType(f) {
  if (f.kind === "text" || f.kind === "date") return "string";
  if (f.kind === "number") return "number";
  if (f.kind === "select") return f.options.map(lit).join(" | ");
  throw new Error(`unknown field kind ${lit(f.kind)} on ${lit(f.name)}`);
}

// Walks one field list. Writes interfaces into ctx.decls and path entries into ctx.paths.
// Returns the type name for the object the list describes.
function walk(fields, typeName, ctx, prefix, partial) {
  const seen = new Set();
  const props = [];
  const unions = [];
  for (const f of fields) {
    if (!IDENT.test(f.name)) throw new Error(`${ctx.file}: bad field name ${lit(f.name)}`);
    if (seen.has(f.name)) throw new Error(`${ctx.file}: duplicate field ${lit(prefix + f.name)}`);
    seen.add(f.name);
    const path = prefix + f.name;
    const maybe = (t) => (partial ? `${t} | undefined` : t);
    if (f.kind === "group") {
      const t = walk(f.fields, typeName + pascal(f.name), ctx, path + ".", partial);
      props.push(`  ${f.name}: ${t};`);
      ctx.paths.push([lit(path), maybe(t)]);
    } else if (f.kind === "repeat") {
      const t = walk(f.fields, typeName + pascal(f.name) + "Item", ctx, "", false);
      props.push(`  ${f.name}: ${t}[];`);
      ctx.paths.push([lit(path), maybe(`${t}[]`)]);
      for (const sub of f.fields) {
        const leaf = ["group", "repeat", "switch"].includes(sub.kind) ? "unknown" : leafType(sub);
        ctx.paths.push([`[p: \`${path}.\${number}.${sub.name}\`]`, `${leaf} | undefined`]);
      }
    } else if (f.kind === "switch") {
      const variants = Object.entries(f.cases).map(([c, caseFields]) => {
        const t = walk(caseFields, typeName + pascal(f.name) + pascal(c), ctx, prefix, true);
        return `({ ${f.name}: ${lit(c)} } & ${t})`;
      });
      const alias = typeName + pascal(f.name);
      ctx.decls.push(`export type ${alias} =\n  | ${variants.join("\n  | ")};`);
      unions.push(alias);
      ctx.paths.push([lit(path), maybe(Object.keys(f.cases).map(lit).join(" | "))]);
    } else {
      const t = leafType(f);
      props.push(`  ${f.name}${f.required ? "" : "?"}: ${t};`);
      ctx.paths.push([lit(path), f.required ? maybe(t) : `${t} | undefined`]);
    }
    if (f.when) ctx.whens.push({ from: path, ...f.when });
  }
  const base = unions.length ? `${typeName}Base` : typeName;
  ctx.decls.push(`export interface ${base} {\n${props.join("\n")}\n}`);
  if (unions.length) ctx.decls.push(`export type ${typeName} = ${base} & ${unions.join(" & ")};`);
  return typeName;
}

function generate(file) {
  const schema = JSON.parse(readFileSync(join(SRC, file), "utf8"));
  const ctx = { file, decls: [], paths: [], whens: [] };
  const root = pascal(schema.name) + "Values";
  walk(schema.fields, root, ctx, "", false);
  const known = new Map(ctx.paths);
  for (const w of ctx.whens) {
    const t = known.get(lit(w.field));
    if (!t) throw new Error(`${file}: ${lit(w.from)} has when.field ${lit(w.field)}, which is not a field`);
    if (!t.includes(lit(w.equals))) {
      throw new Error(`${file}: ${lit(w.from)} compares ${lit(w.field)} to ${lit(w.equals)}, allowed: ${t}`);
    }
  }
  const pv = pascal(schema.name) + "PathValues";
  return [
    "// Generated by scripts/gen-forms.mjs. Do not edit.",
    `import { defineForm, type FormSchema } from "../../src/engine.js";`,
    `import schemaJson from "../${file}" with { type: "json" };`,
    "",
    ...ctx.decls,
    "",
    `export interface ${pv} {`,
    ...ctx.paths.map(([k, v]) => `  ${k}: ${v};`),
    "}",
    "",
    `export const ${schema.name}Form = defineForm<${root}, ${pv}>(schemaJson as FormSchema);`,
    "",
  ].join("\n");
}

if (!existsSync(OUT)) mkdirSync(OUT, { recursive: true });
let stale = 0;
for (const file of readdirSync(SRC).filter((f) => f.endsWith(".form.json"))) {
  const target = join(OUT, file.replace(/\.form\.json$/, ".ts"));
  const text = generate(file);
  const current = existsSync(target) ? readFileSync(target, "utf8") : "";
  if (current === text) continue;
  if (check) { console.error(`stale: ${target}`); stale++; continue; }
  writeFileSync(target, text);
  console.log(`wrote ${target}`);
}
process.exit(stale ? 1 : 0);
```

About 100 lines with no dependencies. Run on the motor claim schema it writes a 1,234-line file with 522 path entries. An excerpt:

```ts
// forms/generated/motor-claim.ts (excerpt)
export interface MotorClaimValuesIncidentVehicleTypeVan {
  payloadKg: number;
}
export type MotorClaimValuesIncidentVehicleType =
  | ({ vehicleType: "car" } & MotorClaimValuesIncidentVehicleTypeCar)
  | ({ vehicleType: "van" } & MotorClaimValuesIncidentVehicleTypeVan)
  | ({ vehicleType: "motorcycle" } & MotorClaimValuesIncidentVehicleTypeMotorcycle);
export interface MotorClaimValuesIncidentBase {
  description?: string;
  goodsDamaged?: string;
}
export type MotorClaimValuesIncident =
  MotorClaimValuesIncidentBase & MotorClaimValuesIncidentVehicleType & MotorClaimValuesIncidentInjury;

export interface MotorClaimPathValues {
  "policy.number": string;
  "incident.vehicleType": "car" | "van" | "motorcycle";
  "incident.payloadKg": number | undefined;
  [p: `drivers.${number}.licenceNumber`]: string | undefined;
}

export const motorClaimForm =
  defineForm<MotorClaimValues, MotorClaimPathValues>(schemaJson as FormSchema);
```

Three details carry the design.

- **Paths are keys, not computed types.** `watch<K extends keyof P & string>(path: K): P[K]` is one indexed access. Paths inside switch sections are typed `T | undefined`, because they exist only in some variants.
- **Array paths use a template literal index signature.** ``[p: `drivers.${number}.licenceNumber`]`` accepts `"drivers.2.licenceNumber"` and rejects `"drivers.x.licenceNumber"`, with no recursion.
- **The `as FormSchema` cast is backed by a check.** The JSON import is widened, so the cast is needed. It is safe only because the generator walked and validated the same file before emitting the import. The cast and the validation sit in one generated file, from one source.

Measured on the 10-switch motor claim with the same 150 call sites:

```
                     type-level (10 switches)       codegen (10 switches)
Instantiations       5,034,767, then TS2589         1,636
Check time (7.0)     2.06 s, does not compile       0.16 s
Memory (7.0)         288 MB                         70 MB
Check time (tsc6)    2.97 s, does not compile       0.60 s
```

### 4.6 Errors a product engineer can read

The generator owns the schema checks, so it can print errors in the schema's own words:

```
$ node scripts/gen-forms.mjs
Error: motor-claim.form.json: "incident.goodsDamaged" compares "incident.vehicleType" to "lorry",
allowed: "car" | "van" | "motorcycle"
```

The type-level version could also reject that `when` rule, with a constraint on a template literal type. Its message names the type, not the field:

```
error TS2322: Type '"lorry"' is not assignable to type '"car" | "van" | "motorcycle"'.
```

and, for a wrong path, prints the first few members of a union with hundreds of paths followed by `... N more ...`. The generator's message names the file, the field that holds the rule, the field it points at and the allowed values.

### 4.7 Keeping the generated files honest

Generated files are committed. That choice has a cost (noisy diffs) and two benefits that decide it: the editor works on a fresh clone with no build step, and a schema change shows its type change in the same pull request, where a reviewer can see that `payloadKg` became optional.

```json
// package.json (scripts)
{
  "scripts": {
    "forms:gen": "node scripts/gen-forms.mjs",
    "forms:check": "node scripts/gen-forms.mjs --check",
    "forms:watch": "node --watch-path=forms scripts/gen-forms.mjs",
    "typecheck": "npm run forms:check && tsc --noEmit"
  }
}
```

`forms:check` fails CI when a JSON file changed and its generated file did not. `forms:watch` regenerates on save during development. The generator finishes all 420 forms in under 1 s, well inside the 1 s incremental budget when only one file changes.

The runtime validator in the engine interprets the same JSON. A contract test ties the two together: for each form, generate 200 random valid value objects from the schema, run them through the runtime validator, and type-check a file that assigns one of them to the generated values type. If the generator and the validator disagree about which fields are optional, one side fails.

### 4.8 The ceiling codegen still has

Codegen removes the repeated path work. It does not remove the cross product from the values type
itself, because `MotorClaimValuesIncident` is still an intersection of one union per switch. Most
code never forces TypeScript to expand it: reading `values.incident.vehicleType` or calling
`watch()` stays cheap. Prefill code does force it, because assigning a whole object literal to
the incident type makes the checker compare the literal against the union of all combinations.

Measured on TypeScript 7.0.2 with the generated types and one object literal for the incident
group:

| Switch sections | Combinations | Check time | Memory | Result |
|----------------:|-------------:|-----------:|-------:|--------|
| 8 | 1,296 | 0.06 s | 33 MB | ok |
| 10 | 7,776 | 0.35 s | 68 MB | ok |
| 12 | 46,656 | 3.74 s | 273 MB | ok, over the editor budget |
| 14 | 279,936 | | | `TS2590` in the generated file itself |

```
forms/generated/motor-claim.ts(741,35): error TS2590: Expression produces a union type that is
too complex to represent.
```

At 14 sections the intersection passes the checker's limit of 100,000 union members, and the
generated alias stops compiling before any app code runs. That limit is not a property of
codegen or of type-level inference. It is a property of the value shape: 14 independent choices
stored side by side in one object have 279,936 legal combinations, and a precise type has to list
them.

Two changes follow, one in the generator and one in the schema format. The generator refuses a
group whose combination count would make the types unusable, with a message in the forms team's
terms:

```js
// scripts/gen-forms.mjs, in walk(), before the interface is emitted
const combos = fields
  .filter((f) => f.kind === "switch")
  .reduce((n, f) => n * Object.keys(f.cases).length, 1);
if (combos > 20_000) {
  throw new Error(`${ctx.file}: ${lit(prefix.replace(/\.$/, "") || "(root)")} has ${combos} ` +
    "combinations of switch cases, limit 20000. Move independent switch sections into separate groups.");
}
```

```
Error: motor-claim.form.json: "incident" has 279936 combinations of switch cases, limit 20000.
Move independent switch sections into separate groups.
```

The schema format change is what the message asks for. Independent sections move into their own
sub-groups (`incident.glass`, `incident.towing`), so each switch owns an object and the values
type becomes a set of separate unions instead of one product. Cost then grows with the sum of the
cases. The forms team agreed to the limit after seeing the table: no claims adjuster fills in a
section that depends on 14 independent answers at once, and the builder already shows these
sections as separate panels.

### 4.9 The development loop

```mermaid
sequenceDiagram
    participant B as Visual builder
    participant W as forms:watch
    participant G as gen-forms.mjs
    participant E as Editor (tsserver)
    B->>W: save motor-claim.form.json
    W->>G: run for changed file
    G->>G: validate fields, when rules, combinations
    G-->>E: write forms/generated/motor-claim.ts
    E->>E: re-check files that import it
    E-->>B: errors at call sites in app code
```

The generator runs in a few milliseconds per form, so the loop from "save in the builder" to "red
squiggle at the call site" is bounded by the editor's re-check, not by the generator. A schema
error never reaches the editor: the generator prints it in the terminal and leaves the previous
generated file in place.

---

## 5. Design Decisions & Tradeoffs

| Decision | Chosen | Rejected | Why |
|----------|--------|----------|-----|
| Where types come from | Codegen from JSON | Type-level inference from `as const` schemas | One form hits `TS2589`. Cost grows with the product of switch sections. Codegen is 1,636 instantiations on the same form |
| Precision of switch sections | Discriminated union per switch, kept | Optional fields | Product teams narrow on the discriminant. The type-level fix that removed the cross product removed this |
| Path checking | Flat path-to-value map with template literal index signatures for arrays | Recursive `Path<T>` and `PathValue` | One indexed access per call site against a walk over every variant |
| `when` validation | In the generator, with schema-level messages | Template literal constraint in types | Readable errors. No cost in the checker |
| Generated files | Committed, checked in CI with `--check` | Generated at build time, gitignored | Editor works without a build. Type changes are visible in review |
| Runtime validation | Engine interprets the same JSON, plus a contract test | Generated Zod schemas per form | One interpreter for 420 forms against 420 generated validators. Either works; this one ships less code |
| Cross-product limit | Generator refuses more than 20,000 combinations per group | No limit | At 14 sections even generated types fail with `TS2590`. The limit turns that into a schema error with a fix |
| Hybrid (type-level for small forms) | Rejected | Inference under 30 fields, codegen above | Two type paths for one engine drift apart, and a form that grows past the line changes approach mid-life |

### When type-level inference is the right answer

| Condition | Type-level | Codegen |
|-----------|-----------|---------|
| Schema written in TypeScript by engineers | natural fit | an extra step |
| Schema written by a tool as JSON | needs a conversion step anyway | natural fit |
| Value shape is a product of independent unions | cost multiplies | cost stays flat |
| Schemas change many times per minute during editing | instant feedback | needs a watcher |
| A few dozen schemas, each small | measured cost is negligible on 7.0 | overhead of a build step |

Zod and similar libraries are the first row: the schema is TypeScript code, and `z.infer` is the right tool. The motor claim form is the second and third rows at once.

---

## 6. Real-World Implementations

**react-hook-form** types its `Path<T>` with a depth counter that starts at 9 and decrements on every step, and it tracks the types already visited so a self-referencing type stops recursing. Both are guards against the runaway recursion that §4.4 shows is not the problem here. Its history also contains the most-cited measurement of how fragile this kind of type is: TypeScript issue #46948 reported that a react-hook-form repro took 0.64 s to check on TypeScript 4.4.4 and 93.30 s on 4.5.2, with the type count going from 28,967 to 1,048,793. The cause was a compiler change that stopped giving up early on deep constraints. Adding variance annotations to one type cut a later version from 4.66 s to 1.19 s. Type-level path libraries depend on checker internals that change between releases.

**gql.tada** parses GraphQL documents inside the type system, with no codegen step. For large schemas it added one: `gql-tada turbo` scans the codebase, evaluates the type of each GraphQL document ahead of time, and writes the results to a typings cache that gql.tada reads first. Documents edited after the cache was written fall back to type-level inference until the cache is regenerated. A user in the project's discussions reported that upgrading gql.tada and enabling turbo mode resolved a `TS2589` error. It is a type-level design that kept its developer experience and moved the expensive computation into a generated file, the same move as §4.5.

**Prisma** generates its client types with `prisma generate` instead of inferring them from the schema at type level. Its TypeScript performance guide still shows what large generated types cost when used carelessly: annotating a parameter as `PrismaClient` produced 269,597 types and 2,772,929 instantiations in its benchmark, while `typeof client` produced 222 types and 152 instantiations, and compile time fell from 1.86 s to 0.41 s. Codegen moves cost out of inference. It does not remove the need to measure how consumers use the generated types.

**Zod 4** shows that type-level libraries can cut their own cost with redesign: its release notes report a benchmark file going from more than 25,000 `tsc` instantiations on Zod 3 to about 175 on Zod 4, and a chained `.extend()`/`.omit()` example going from 4,000 ms to 400 ms. That works because a Zod schema is TypeScript code, the library authors control its shape, and its object types are not products of independent unions.

**json-schema-to-ts and json-schema-to-typescript** are the two sides of this decision for JSON Schema. `json-schema-to-ts` provides a type-level `FromSchema<typeof schema>`, which needs the schema as a narrow `as const` type, and its FAQ documents a workaround for `TS2589` when `FromSchema` is used inside a generic function. `json-schema-to-typescript` compiles JSON Schema files into `.ts` declarations ahead of time. Teams pick the first for small inline schemas and the second when schemas are files.

---

## 7. Technologies & Tools

| Tool | Role | Note |
|------|------|------|
| TypeScript | Checks the generated types and the engine | 7.0. `--extendedDiagnostics` and `--generateTrace` for the measurements |
| @typescript/typescript6 | The 6.0 compiler that typescript-eslint uses | Measured separately, because lint pays the type cost at 6.0 speed |
| Node.js | Runs the generator and its watcher | `node --watch-path=forms` for the dev loop |
| Perfetto | Reads `trace.json` from `--generateTrace` | Open the trace at `ui.perfetto.dev` and sort by duration |
| json-schema-to-typescript | Ahead-of-time types from JSON Schema | The off-the-shelf version of §4.5 when schemas are JSON Schema |

---

## 8. Operational Playbook

### Adding or changing a form

1. Save the form from the builder. It writes `forms/<name>.form.json`.
2. Run `npm run forms:gen`, or keep `forms:watch` running.
3. Read the generated diff. A field that became optional or a removed path is a breaking change for the code that uses it, and `tsc` will list every call site.
4. Commit the JSON and the generated file together. CI runs `forms:check`, then `tsc`.

### Moving from the type-level layer to codegen

The switch took one release for all 420 forms, because the public names stayed the same.

1. Write the generator and run it next to the type-level layer. Do not delete anything yet.
2. Add a type test per form that asserts the generated values type and the inferred one are
   mutually assignable, for every form that still compiles under the type-level layer.
3. Fix each disagreement. Most were optional fields inside switch sections, typed `T | undefined`
   by the generator and absent by the inference.
4. Point each `*Form` export at the generated file. App code imports the same names, so no call
   site changes.
5. Replace hand-written uses of `Path<V>` with `keyof <Name>PathValues & string`.
6. Delete `form-types.ts`, the `as const` conversion script, and the type tests from step 2.
7. Record `--extendedDiagnostics` for the forms package before and after, in the release notes.

### Watching the type budget

| Signal | Threshold | Action |
|--------|-----------|--------|
| `Instantiations` in the forms package | above 500,000 | someone added a recursive type to the engine or to app code. Trace it |
| Generated file size | above 5,000 lines for one form | the form is too large for its users before it is too large for the checker. Talk to the forms team |
| `forms:gen` time | above 2 s for all forms | profile the generator. It should be linear in fields |
| Editor check after a schema change | above 1 s | check that `forms/generated` is not pulling in a large shared type |

### Triage table

| Report | First check | Usual cause |
|--------|-------------|-------------|
| "Path X is not assignable" after a builder change | the generated diff | the field moved into a switch section and is now `T \| undefined`, or was renamed |
| CI fails on `forms:check` | `git status forms/generated` | JSON committed without running the generator |
| `TS2589` anywhere in an app | `--generateTrace`, widest span | a hand-written helper type that rebuilds `Path<T>` over generated values. Use the generated map |
| Runtime rejects values the types allowed | the contract test for that form | generator and validator disagree about `required` on a field inside a switch |

---

## 9. Common Pitfalls & War Stories

### 9.1 The form that would not compile

The type-level version shipped first, for 6 months. The forms team then added a tenth conditional section to the motor claim incident group (glass damage, tow required, and so on). The pull request contained only JSON and its generated `as const` file, and CI failed with `TS2589` at the first `watch()` call in an app the forms team does not own.

**Impact:** the motor claim change was blocked for 9 days while two engineers tried the fixes in §4.4. The two that worked removed narrowing that the claims app relied on in 41 places. The codegen version was written in 3 days and replaced the type-level layer for all 420 forms in one release.

### 9.2 Lint paid the cost three times

With the type-level version, `tsc` 7.0 checked the forms layer in well under a second. CI was still slow, because typescript-eslint builds its own program on the 6.0 API, and the type-aware rules made it compute the same path types again at 6.0 speed. The 40-form sample measured 2.44 s on `tsc6` against 0.35 s on 7.0. The editor computed them a third time.

**Impact:** the lint job on the claims app took 3 min 40 s. After codegen it took 1 min 50 s, with no change to lint configuration. The lesson for any type-level design: measure on `tsc6` too, because that is the compiler lint runs.

### 9.3 A `when` rule that never fired

Before the generator validated `when`, a rule pointed at `"incident.vehicle_type"` after the field had been renamed to `vehicleType`. Nothing checked it, at either compile time or runtime. The "goods damaged" section stopped appearing for vans.

**Impact:** 3 weeks of van claims without goods-damage details, about 1,100 claims, found by the claims operations team, not by tests. The generator's `when` check (§4.6) was the first feature written for the codegen version.

### 9.4 Generated files out of date

In the first week of codegen, two pull requests changed JSON without regenerating, because engineers edited JSON by hand instead of through the builder. One merged before `forms:check` was added to CI. The types said a field was required, and the runtime treated it as optional.

**Impact:** a submit handler read `values.policy.reference` without a check and threw on 2% of submissions for 4 hours. `forms:check` has been a required CI step since.

### 9.5 Rebuilding `Path<T>` in app code

A product team wanted a generic `FieldInput<V, P extends Path<V>>` component and copied the old `Path<T>` type into their app, applied to `MotorClaimValues`. `TS2589` came back, now in their code.

**Impact:** half a day to diagnose with `--generateTrace`. The fix was `P extends keyof MotorClaimPathValues & string`, which the generated map already supports. The engine's README now says it in one line: never compute a path type over generated values, use the map.

---

## 10. Capacity Planning

### Generator

```
Estimates, scaled from the motor claim run (74 KB of JSON -> 1,234 generated lines):
Input:           420 JSON files, ~2 MB
Output:          420 .ts files, ~95,000 lines
Time:            under 1 s for all forms, a few ms for one form (watch mode)
Growth:          linear in fields, since the generator walks each field once
```

### Checker cost of the generated layer

```
Per form:        one interface per object, one union alias per switch, one path map
Call site cost:  one indexed access, constant in form size and in switch count
Projected for 420 forms (from the 40-form sample, x10.5):
  instantiations   ~150,000
  check (7.0)      ~1 s
  check (tsc6)     ~3.8 s   (lint pays this)
Budget:            3 s on 7.0 -> headroom for ~3x more forms
```

### What breaks next

The values type itself, as §4.8 measured. The generator's limit of 20,000 combinations per group
keeps every form below the point where prefill checks pass 1 s (between 10 and 12 switch sections
at the motor claim's shape). The motor claim incident group sits at 7,776. The next
section the forms team adds to that group goes into a sub-group, and the generator says so if
anyone forgets.

### Team capacity

```
Generator ownership:   1 engineer, ~2 days per quarter (new field kinds, error messages)
Per schema change:     zero extra engineering time. The builder saves, the watcher regenerates
Type-level layer:      retired. It took 2 engineers 9 days to fail to fix one form
```

---

## 11. Interview Discussion Points

**Q: Why did the type-level form types fail on one form when they worked on 419 others?**
**Short:** Independent conditional sections make the value type a cross product, so 10 sections produced 7,776 variants and the path type hit the 5,000,000-instantiation cap.

Field count adds cost linearly. Each `switch` multiplies it. Measured on TypeScript 7.0.2, instantiations went from 1.1 million at 8 sections to 3.5 million at 9 and to the cap at 10. Restructuring cannot remove a cross product that the type genuinely contains.

**Q: How do you find which type is expensive before restructuring anything?**
**Short:** Run `--extendedDiagnostics` for totals, then `--generateTrace` and sort spans by duration, because the slow type is rarely the one you suspect.

Here the team blamed `InferValues` over 412 fields, which cost 21 ms. The first `watch()` call cost 651 ms, because that is where `Path<V>` distributed over every variant. On TypeScript 7.0 the trace writes one `types_N.json` file per checker.

**Q: Why do JSON schemas make type-level inference harder?**
**Short:** TypeScript widens JSON imports, so `kind` becomes `string` and option lists become `string[]`, and inference needs literal types that only an `as const` TypeScript file provides.

A type-level design over JSON therefore starts with a conversion script that writes `.ts` files, which is already code generation. TypeScript issue #32063 asks for `as const` on JSON imports.

**Q: Why didn't a depth cap on the path type fix the problem?**
**Short:** A depth cap stops runaway recursion, but this schema is only 6 levels deep, and the cost came from breadth across thousands of union variants, not from depth.

react-hook-form caps path depth at 9, which is the right guard for deep or self-referencing types. The cap that fired here was the instantiation count. The only type-level fixes that worked removed the discriminated unions the product needed.

**Q: How does codegen make the call sites cheap?**
**Short:** The generator writes a flat map from each path string to its value type, so `watch(path)` is one indexed access instead of a recursive walk over every variant.

Paths inside conditional sections are typed `T | undefined`. Array paths use template literal index signatures such as `` `drivers.${number}.licenceNumber` ``. On the 10-switch form this took 1,636 instantiations against a failed compile.

**Q: When is type-level inference still the right choice?**
**Short:** When engineers write the schema in TypeScript, the shape is not a product of independent unions, and measured cost is small, as with Zod schemas and `z.infer`.

The decision is measured, not ideological. Small inline schemas cost almost nothing on TypeScript 7.0. JSON written by tools, or value shapes that multiply, favour codegen.

**Q: Why measure on `tsc6` when the project builds with TypeScript 7.0?**
**Short:** Type-aware lint runs on the TypeScript 6.0 API, so it computes the same expensive types again at 6.0 speed, about 7x slower in this sample.

The 40-form sample checked in 0.35 s on 7.0 and 2.44 s on `tsc6`. A type-level design that looks free in `tsc` can still double a lint job. The editor pays a third time.

**Q: How do you keep generated types and the runtime validator from drifting?**
**Short:** Derive both from the same JSON file, commit the generated output with a CI staleness check, and run a contract test that feeds generated valid values through the validator.

The `--check` mode fails CI when JSON changed without regeneration. The contract test catches disagreement about which fields are optional inside conditional sections.

**Q: Should generated type files be committed?**
**Short:** Commit them when editors must work on a fresh clone and reviewers should see type changes, and pair that with a CI check that fails on stale output.

The cost is noisy diffs. The benefit is that a schema change and its type change arrive in one reviewable pull request, and nobody needs a build step before the editor understands the code.

**Q: What does gql.tada's turbo mode show about type-level designs?**
**Short:** A type-level library can keep inference for editing and add a generated cache for scale, since `gql-tada turbo` pre-evaluates document types into a typings file it reads first.

Edits fall back to type-level inference until the cache is regenerated. It is the same trade as this study, chosen per document instead of per project.

**Q: Why put `when`-rule validation in the generator instead of in the types?**
**Short:** The generator can name the file, the field, the target and the allowed values, while a type constraint reports a bare assignability error against a large union.

It also costs nothing in the checker. A broken `when` rule once hid a form section for 3 weeks because nothing validated it, which is why the generator checks it first.

**Q: Is the `as FormSchema` cast on the JSON import a problem?**
**Short:** It is safe here because the generator validated the same file before emitting the import, so the cast records a check that already ran instead of skipping one.

A cast with no check behind it is a lie the compiler cannot see. Keep the cast and the validation in one generated file from one source, so neither can change without the other.

**Q: Does codegen remove every type-level cost of conditional sections?**
**Short:** No, it removes the repeated path computation, but the values type is still a product of the sections, and at 14 independent sections even the generated alias fails with TS2590.

Measured on TypeScript 7.0.2, a prefill object literal took 0.35 s against 10 sections, 3.74 s
against 12, and 14 sections passed the 100,000-member union limit. The fix is in the value shape:
put independent sections in separate sub-objects so their unions add instead of multiply.

**Q: Why enforce a combination limit in the generator rather than in code review?**
**Short:** The generator can compute the exact number of case combinations per group and reject a schema with a message that names the group and the fix before any type is written.

A reviewer reading JSON cannot see that one more `switch` multiplies the type by 3. The
generator can, and its error tells the forms team to move the section into a sub-group, which
matches how the builder already lays out those panels.
