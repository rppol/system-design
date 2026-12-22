# Compiler API and Codemods

---

## 1. Concept Overview

A **codemod** is a program that rewrites source code. You write one when a change touches too
many files to edit by hand and is too semantic for find-and-replace: rename an exported
function across 600 files, move every caller of a deprecated option to its replacement, add
explicit return types to 1,200 exported functions before you turn on `isolatedDeclarations`.

Every codemod works at one of three levels of knowledge about the code, and the level decides
which mistakes it can make:

| Level | What the tool knows | Question it can answer | Typical tool |
|-------|--------------------|-----------------------|--------------|
| Syntax (AST) | The shape of one file | "Is this a call to something named `fetchJson`?" | jscodeshift, ast-grep |
| Binding (symbols) | Which declaration each name refers to | "Is this `toCents` the one exported from `money.ts`?" | Language service, ts-morph |
| Types | What value flows through each expression | "Is this argument a `Promise`?" | Type checker, ts-morph |

The TypeScript compiler exposes all three levels through its **Compiler API**: the parser
produces the AST, the binder creates symbols, the checker computes types, and the **language
service** builds editor features (find references, rename, quick fixes) on top of them. A
rename-safe codemod is, in practice, a script that asks the language service the same question
your editor asks when you press F2.

The target is **TypeScript 7.1** (2026-12-17, on the native Go compiler from 7.0). Two
Compiler APIs exist. The 6.0 API is one `ts` namespace with a full language service. TypeScript 7.0
shipped without an API, and **7.1 added a new one that is not compatible with 6.0**: separate entry
points such as `typescript/sync` and `typescript/ast`. A script you write yourself can use either. The
wrapper tools still use 6.0, installed as `@typescript/typescript6` (binary `tsc6`). On 2026-12-22,
ts-morph 29.0.1 bundles TypeScript 6.0.3, and typescript-eslint 8.77.0 declares the peer range
`typescript >=4.8.4 <6.1.0` and offers an experimental 7.1 backend. jscodeshift 17.4.1 parses with Babel and never loads the compiler, so it is not blocked, and
it also never sees a type.

---

## 2. Intuition

> A codemod is a scripted pull request. The script is the reviewed artifact, and the 600-file
> diff is its output.

**Mental model.** Think of three readers of your code. A **text reader** (sed, your IDE's
"replace in files") sees characters. A **syntax reader** sees calls, imports and properties
inside one file. A **semantic reader** sees what each name means across the whole program. Each
step up costs more setup and more time per run, and removes one class of wrong edit.

**Why it matters.** The cost of a large change is rarely the edit. It is the review, the merge
conflicts with 40 open branches, and the bug from the one call site the edit missed. A codemod
turns a two-week manual change into a script you can review in an hour, run again after every
rebase, and test against fixtures.

**Key insight.** The hard part of a codemod is not finding the code to change. It is proving
that you changed **only** that code. That proof needs the semantic level, and the semantic level
needs a type checker, which for ts-morph and most tools means a second compiler install beside 7.1.

---

## 3. Core Principles

1. **Pick the lowest level that can answer the question.** A syntax-only tool is faster and has
   fewer dependencies. Move up only when two things with the same text can mean different things.
2. **Names are not identities.** Two functions called `toCents` in two files are two symbols. A
   rename must follow the symbol, which only the binder knows.
3. **Ask the language service, do not re-implement it.** `findRenameLocations` already handles
   import aliases, re-exports, namespace imports and shorthand properties.
4. **Edit text spans, not trees, when you want a small diff.** The printer re-formats what it
   prints. Splicing new text into exact spans keeps every other byte.
5. **A codemod is code, so it gets tests.** Input and output fixtures, an idempotence check, and
   a type-check of the result.
6. **Run it twice.** A second run on its own output must produce zero edits. If it does not, the
   codemod will fight you on every rebase.
7. **Separate the mechanical commit from the manual one.** Reviewers read the script and sample
   the output. They read every line of a hand fix.
8. **Know which checker answers.** ts-morph and the raw 6.0 API ask TypeScript 6.0 while your build
   is 7.1. Know where those two disagree, or write the script on the 7.1 API.

---

## 4. Types / Architectures / Strategies

### 4.1 The tools, by level

| Tool | Version (2026-12-22) | Parser | Sees types | Strength | Limit |
|------|---------------------|--------|-----------|----------|-------|
| Raw Compiler API | TypeScript 6.0 via `@typescript/typescript6` | `tsc` | Yes | Full access, language service included | Verbose, low-level positions |
| ts-morph | 29.0.1, bundles TypeScript 6.0.3 | `tsc` | Yes | Object wrapper, `rename()`, `findReferencesAsNodes()` | Slow on big programs, memory heavy |
| jscodeshift | 17.4.1 | Babel (`ts`, `tsx`) | No | Large ecosystem, recast keeps formatting | Same-name collisions are invisible |
| ast-grep | 0.51.4 | tree-sitter | No | Fast pattern rewrite from a CLI or YAML rule | No binding, no types |
| typescript-eslint fixer | 8.77.0 | `tsc` (6.x range) | Yes, with `parserOptions.projectService` | Runs on every commit, not once | One file at a time, fix must be safe alone |
| TypeScript 7.1 API | 7.1.2 (2026-12-17) | `tsc` 7 (Go) | Yes | Same checker as the build, references, snapshots, AST factory | No rename call, ts-morph has not ported |

### 4.2 Three ways to write the output

| Strategy | How | Diff size | Formatting | Use when |
|----------|-----|-----------|-----------|----------|
| Text splice | Replace exact `[start, end)` spans from right to left | Minimal | Untouched | Renames, small token edits |
| Recast print | Parse with recast, change nodes, print only changed nodes | Small | Kept for unchanged nodes | jscodeshift structural edits |
| Full reprint | `ts.createPrinter().printFile(...)` or a transformer | Whole file | Lost (comments mostly kept, blank lines lost) | Generated code nobody reads |

### 4.3 Codemod versus lint fixer

| Property | Codemod | Lint rule with a fixer |
|----------|---------|------------------------|
| Runs | Once, by one engineer | On every save and every CI run |
| Scope | Whole program | One file |
| Can be unsafe and reviewed | Yes, a human reads the diff | No, autofix must always be safe |
| Stops regressions | No | Yes |

The common pattern uses both: a codemod migrates the existing code in one commit, and a lint
rule stops anyone from writing the old form again.

---

## 5. Architecture Diagrams

### What each tool can reach in the compiler pipeline

```mermaid
flowchart LR
    classDef src  fill:#2c313a,stroke:#61afef,color:#abb2bf
    classDef step fill:#2c313a,stroke:#c678dd,color:#abb2bf
    classDef ok   fill:#2c313a,stroke:#98c379,color:#abb2bf
    classDef acc  fill:#2c313a,stroke:#e5c07b,color:#abb2bf
    txt(["source text"]) --> parse("parser:<br/>AST per file")
    parse --> bind("binder:<br/>symbols, scopes")
    bind --> check("checker:<br/>types")
    check --> ls("language service:<br/>references, rename")
    sg(["ast-grep,<br/>jscodeshift"]) -.-> parse
    tsm(["ts-morph,<br/>raw API on tsc6"]) -.-> ls
    class txt src
    class parse,bind,check step
    class ls ok
    class sg,tsm acc
```

Syntax tools stop at the first box. Only the right-hand tools can tell two same-named functions apart.

### Rename: references versus rename locations

```mermaid
flowchart LR
    classDef src  fill:#2c313a,stroke:#61afef,color:#abb2bf
    classDef step fill:#2c313a,stroke:#c678dd,color:#abb2bf
    classDef ok   fill:#2c313a,stroke:#98c379,color:#abb2bf
    classDef bad  fill:#2c313a,stroke:#e06c75,color:#abb2bf
    d(["declaration:<br/>toCents in money.ts"]) --> q("which API<br/>gives the spans?")
    q --> refs("getReferencesAtPosition:<br/>every use, same text")
    q --> ren("findRenameLocations with<br/>prefix and suffix text")
    refs --> b(["shorthand key renamed,<br/>callers break: TS2339"])
    ren --> g(["shorthand becomes<br/>toCents: toMinorUnits"])
    class d src
    class q,refs,ren step
    class g ok
    class b bad
```

Both calls return the same six spans in the example from §6.5. Only one of them knows that a shorthand property is both a key and a value.

### Life of a codemod run

```mermaid
stateDiagram-v2
    classDef step fill:#2c313a,stroke:#c678dd,color:#abb2bf
    classDef ok   fill:#2c313a,stroke:#98c379,color:#abb2bf
    classDef bad  fill:#2c313a,stroke:#e06c75,color:#abb2bf
    [*] --> Load
    Load: load tsconfig,<br/>build the program
    Load --> Analyze: collect every target<br/>before any edit
    Analyze --> Edit: splice spans,<br/>right to left
    Edit --> Format: run the formatter
    Format --> TypeCheck: tsc --noEmit
    TypeCheck --> Rerun: errors are zero
    TypeCheck --> Fix: errors found
    Fix --> Analyze: fix the script,<br/>not the output
    Rerun --> [*]: second run<br/>makes zero edits
    class Load,Analyze,Edit,Format step
    class Rerun ok
    class Fix bad
```

The loop back from `Fix` goes to the script. A hand edit to the output is lost on the next rebase.

### The two compilers in one repository

```mermaid
flowchart LR
    classDef src  fill:#2c313a,stroke:#61afef,color:#abb2bf
    classDef step fill:#2c313a,stroke:#c678dd,color:#abb2bf
    classDef ok   fill:#2c313a,stroke:#98c379,color:#abb2bf
    classDef acc  fill:#2c313a,stroke:#e5c07b,color:#abb2bf
    pkg(["package.json"]) --> nat("@typescript/native<br/>alias of typescript 7")
    pkg --> six("typescript alias of<br/>@typescript/typescript6")
    nat --> build(["tsc 7.1:<br/>build and type-check"])
    nat --> napi(["typescript/sync:<br/>scripts on the 7.1 API"])
    six --> api("require of typescript<br/>returns the 6.0 API")
    api --> tools(["ts-morph, typescript-eslint,<br/>scripts on the 6.0 API"])
    class pkg src
    class nat,six,api step
    class build,napi ok
    class tools acc
```

The alias exists because the tools call `require("typescript")` and expect the 6.0 API. A tool leaves the lower branch when it ports to the 7.1 entry points.

### Pick a level

```mermaid
flowchart LR
    classDef src  fill:#2c313a,stroke:#61afef,color:#abb2bf
    classDef step fill:#2c313a,stroke:#c678dd,color:#abb2bf
    classDef ok   fill:#2c313a,stroke:#98c379,color:#abb2bf
    q(["a change touches<br/>200 files"]) --> same("can two matches with<br/>the same text differ?")
    same --> no("no") --> syn(["syntax tool:<br/>ast-grep or jscodeshift"])
    same --> yes("yes") --> ty("does the edit depend<br/>on a type?")
    ty --> n2("no, only on<br/>the declaration") --> ren(["language service:<br/>rename or references"])
    ty --> y2("yes") --> chk(["checker query:<br/>ts-morph getType"])
    class q src
    class same,ty,no,yes,n2,y2 step
    class syn,ren,chk ok
```

Most real migrations end at the middle box. A type query is the expensive exception.

---

## 6. How It Works - Detailed Mechanics

### 6.1 The AST: nodes, kinds and positions

Every node has a `kind` (a `ts.SyntaxKind` member), a parent, and two start positions. `node.pos`
includes the leading trivia (whitespace and comments) before the token. `node.getStart()` is the
first character of the token itself. A codemod that splices at `pos` deletes the comment above a
function. Use `getStart()` for edits and `getFullStart()` only when you mean to keep or move the
trivia with the node.

```ts
import ts from "typescript"; // resolves to @typescript/typescript6 through the alias

const sf = ts.createSourceFile("a.ts", "/** money */\nexport function toCents() {}", ts.ScriptTarget.Latest, true);
const fn = sf.statements[0] as ts.FunctionDeclaration;
fn.pos;            // 0   includes the JSDoc comment
fn.getStart();     // 13  the `export` keyword
fn.name!.getStart(); // 29  the identifier, the position the language service wants
```

The last argument `true` sets parent pointers, which `getStart()` needs. `ts.forEachChild(node, cb)`
walks real children only. `node.getChildren()` also returns tokens and is slower.

### 6.2 Symbols: what a name refers to

The checker maps an identifier to a `ts.Symbol`, and the symbol owns the declarations. Two
identifiers refer to the same thing exactly when they resolve to the same symbol, after you
follow import aliases.

```ts
const checker = program.getTypeChecker();
function resolve(id: ts.Identifier): ts.Symbol | undefined {
  const s = checker.getSymbolAtLocation(id);
  return s && s.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(s) : s;
}
```

`import { toCents as c } from "./money.js"` creates an alias symbol for `c`. Without
`getAliasedSymbol` a codemod compares the alias to the export, finds them different, and skips
the call site.

### 6.3 Types: what flows through an expression

`checker.getTypeAtLocation(node)` returns a `ts.Type`, and `checker.typeToString(type)` prints
it. Type queries are the expensive part: the first one in a file forces the checker to check
everything that file depends on. Collect all targets in one pass, then edit. An edit changes
the source text, so the next type query needs a fresh program.

### 6.4 The language service host

The language service needs a host that answers "which files, which version, what text". This
is the minimal host for a one-shot codemod:

```ts
import ts from "typescript";
import fs from "node:fs";
import path from "node:path";

function createService(tsconfig = "tsconfig.json"): ts.LanguageService {
  const { config } = ts.readConfigFile(tsconfig, ts.sys.readFile);
  const parsed = ts.parseJsonConfigFileContent(config, ts.sys, path.dirname(path.resolve(tsconfig)));
  const host: ts.LanguageServiceHost = {
    getScriptFileNames: () => parsed.fileNames,
    getScriptVersion: () => "0",               // a one-shot run never changes a file in memory
    getScriptSnapshot: (f) =>
      fs.existsSync(f) ? ts.ScriptSnapshot.fromString(fs.readFileSync(f, "utf8")) : undefined,
    getCurrentDirectory: () => process.cwd(),
    getCompilationSettings: () => parsed.options,
    getDefaultLibFileName: ts.getDefaultLibFilePath,
    fileExists: ts.sys.fileExists,
    readFile: ts.sys.readFile,
  };
  return ts.createLanguageService(host, ts.createDocumentRegistry());
}
```

A watch-mode tool increments `getScriptVersion` per edited file so the service re-parses only
that file. A one-shot codemod edits on disk at the end and never asks again.

### 6.5 A rename-safe transform

The project has `money.ts` exporting `toCents`, three uses in `checkout.ts` (named import,
call, namespace call), a shorthand property in `api.ts`, and an unrelated local `toCents` in
`legacy.ts`. The script renames the export to `toMinorUnits`:

```ts
// rename.ts: run with `node rename.ts src/money.ts toCents toMinorUnits`
export function renameExport(file: string, oldName: string, newName: string): number {
  const service = createService();
  const target = path.resolve(file);
  const source = service.getProgram()!.getSourceFile(target)!;
  const decl = source.statements.find(
    (s): s is ts.FunctionDeclaration => ts.isFunctionDeclaration(s) && s.name?.text === oldName,
  );
  if (!decl?.name) throw new Error(`${oldName} is not declared in ${file}`);

  const locations =
    service.findRenameLocations(target, decl.name.getStart(), false, false, {
      providePrefixAndSuffixTextForRename: true,
    }) ?? [];

  for (const [fileName, locs] of Map.groupBy(locations, (l) => l.fileName)) {
    let text = fs.readFileSync(fileName, "utf8");
    // right to left, so an earlier splice never shifts a later span
    for (const l of locs.toSorted((a, b) => b.textSpan.start - a.textSpan.start)) {
      const { start, length } = l.textSpan;
      const replacement = (l.prefixText ?? "") + newName + (l.suffixText ?? "");
      text = text.slice(0, start) + replacement + text.slice(start + length);
    }
    fs.writeFileSync(fileName, text);
  }
  return locations.length;
}
```

Output, verified with `tsc6` for the script and `tsc` 7.0 for the result (6 edits, zero errors):

```ts
// checkout.ts
import { toMinorUnits } from "./money.js";
import * as money from "./money.js";
export const total = toMinorUnits(12.5) + money.toMinorUnits(1);

// api.ts: the public key stays, the value is renamed
export const helpers = { toCents: toMinorUnits };

// legacy.ts: untouched, a different symbol
function toCents(s: string) { return Number(s.replace(".", "")); }
export const label = "toCents";
```

The two `false` arguments are `findInStrings` and `findInComments`. Leave them off: a string
match is a guess, and a codemod should not guess. `getReferencesAtPosition(file, pos)` returns
the same six spans but has no prefix or suffix text, which is the trap in §10, Pitfall 2.
`Map.groupBy` and `toSorted` need ES2024 and ES2023 lib entries, which Node 24 and 26 ship.

### 6.6 The same work in ts-morph

ts-morph wraps the same compiler (its bundled copy is TypeScript 6.0) in objects that track
their own positions, so you never sort spans by hand:

```ts
import { Project } from "ts-morph";

const project = new Project({
  tsConfigFilePath: "tsconfig.json",
  manipulationSettings: { usePrefixAndSuffixTextForRename: true }, // keeps `{ toCents }` as a public key
});
project.getSourceFileOrThrow("src/money.ts").getFunctionOrThrow("toCents").rename("toMinorUnits");
// ts-morph 29.0.1: project.save() also tries to create /node_modules, and fails without root access
for (const file of project.getSourceFiles()) if (!file.isSaved()) await file.save();
```

`rename()` calls the language service's rename locations. The prefix setting is off by default, and
without it `{ toCents }` becomes `{ toMinorUnits }`, which changes the public key. A type-aware transform reads a type and writes it back as text. This one adds explicit
return types to exported functions, the usual first step before `isolatedDeclarations`:

```ts
import { Project } from "ts-morph";

export function annotateReturns(project: Project): number {
  let count = 0;
  for (const file of project.getSourceFiles()) {
    for (const fn of file.getFunctions()) {
      if (!fn.isExported() || fn.getReturnTypeNode()) continue;
      const text = fn.getReturnType().getText(fn); // printed relative to fn, so local names stay short
      if (text.includes("import(")) continue;      // leave for a human: needs a new import
      fn.setReturnType(text);
      count++;
    }
  }
  return count;
}
// export function find(id: string)       ->  export function find(id: string): User | undefined
// export async function load()            ->  export async function load(): Promise<number[]>
```

Each manipulation changes text and invalidates the wrapped nodes' type information, so analysis
first, edits second still applies. On a large repository, wrap per-file work in
`project.forgetNodesCreatedInBlock(() => { ... })` so ts-morph releases its wrappers.

### 6.7 jscodeshift: syntax-level, formatting-preserving

jscodeshift reads each file with Babel's TypeScript parser and prints with recast, which
reprints only the nodes you changed. Version 17 loads a transform written in TypeScript
directly:

```ts
// timeout-to-signal.ts: fetchJson(url, { timeout: ms }) -> fetchJson(url, { signal: AbortSignal.timeout(ms) })
import type { API, FileInfo } from "jscodeshift";

export const parser = "tsx";

export default function transform(file: FileInfo, api: API): string | undefined {
  const j = api.jscodeshift;
  const root = j(file.source);
  let changed = 0;
  root.find(j.CallExpression, { callee: { name: "fetchJson" } }).forEach((path) => {
    const opts = path.node.arguments[1];
    if (opts?.type !== "ObjectExpression") return;
    for (const prop of opts.properties) {
      if (prop.type !== "ObjectProperty" || prop.key.type !== "Identifier") continue;
      if (prop.key.name !== "timeout") continue;
      prop.shorthand = false; // without this, { timeout } prints as { signal }
      prop.key = j.identifier("signal");
      prop.value = j.callExpression(
        j.memberExpression(j.identifier("AbortSignal"), j.identifier("timeout")),
        [prop.value as any],
      );
      changed++;
    }
  });
  return changed ? root.toSource({ quote: "double" }) : undefined; // undefined means "unchanged"
}
```

```
npx jscodeshift -t timeout-to-signal.ts src --extensions=ts,tsx --dry --print
```

The filter `{ callee: { name: "fetchJson" } }` matches the **text** `fetchJson`. A file that
imports a different `fetchJson` from another package is rewritten too. That is acceptable when
you grep first and the name is unique. It is the exact case where you need §6.5 instead.

### 6.8 The same rename on the TypeScript 7.1 API

```json
{
  "devDependencies": {
    "@typescript/native": "npm:typescript@^7.1.2",
    "typescript": "npm:@typescript/typescript6@^6.0.2",
    "ts-morph": "29.0.1",
    "typescript-eslint": "8.77.0"
  }
}
```

With these aliases, `import ts from "typescript"` gives a script the 6.0 API, and CI runs the native
`tsc` for the build. The consequence for a codemod: its checker is 6.0. For `.ts` files the two agree in
almost every case, since 7.0 kept the type system and 7.1 changed one constraint check. For `.js` files they do not. 7.0 reads less JSDoc (no Closure
`function(string): void` types, no `@enum` as a type, no constructor functions), so a type
query in a codemod can succeed on a `.js` file that `tsc` 7.0 then rejects.

The 7.1 API is not the 6.0 API rebuilt. `require("typescript")` returns only the version. The API is
split into entry points: `typescript/sync` and `typescript/async` (clients with
program and checker APIs), `typescript/fs` (full and layered in-memory file systems),
`typescript/ast`, `typescript/ast/is` and `typescript/ast/factory` (node types, guards, and
`create*` / immutable `update*` functions). `API` and `Program` objects hold state on the Go
side and are `Disposable`, so declare them with `using`. Snapshots (`api.createSnapshot`,
`snapshot.update`) replace the language service host of §6.4 and its version strings.

The 7.1 `LanguageService` class has `getReferencedSymbolsForNode` and no `findRenameLocations`. It finds
every use across the project, and your script must add the text that keeps a shorthand key:

```ts
// rename71.ts: the §6.5 rename on 7.1. With the aliases above, import from "@typescript/native/sync"
import fs from "node:fs";
import path from "node:path";
import { API } from "typescript/sync";
import { isFunctionDeclaration, isShorthandPropertyAssignment } from "typescript/ast/is";

export function renameExport(file: string, oldName: string, newName: string): number {
  using api = new API();
  using snapshot = api.createSnapshot({ openProjects: [path.resolve("tsconfig.json")] });
  const project = snapshot.getProjects()[0]!;
  const source = project.program.getSourceFile(path.resolve(file))!;
  const decl = source.statements.find((s) => isFunctionDeclaration(s) && s.name?.text === oldName);
  if (!decl || !isFunctionDeclaration(decl) || !decl.name) throw new Error(`${oldName} is not declared in ${file}`);

  const nodes = project.languageService
    .getReferencedSymbolsForNode(decl.name, decl.name.getStart())
    .flatMap((entry) => entry.references.map((handle) => handle.resolve(project)!));

  for (const [fileName, uses] of Map.groupBy(nodes, (n) => n.getSourceFile().fileName)) {
    let text = fs.readFileSync(fileName, "utf8");
    for (const n of uses.toSorted((a, b) => b.getStart() - a.getStart())) {
      const key = isShorthandPropertyAssignment(n.parent) ? `${oldName}: ` : ""; // keep the public key
      text = text.slice(0, n.getStart()) + key + newName + text.slice(n.end);
    }
    fs.writeFileSync(fileName, text);
  }
  return nodes.length;
}
```

On the §6.5 project, `tsc` 7.1.2 as the checker gives the same 6 edits, the same output and zero errors.
It is not a full replacement for `findRenameLocations`. For `import { toCents as c }`, the references
include each use of `c`, so this script renames the alias too: the code compiles, but the diff is larger
than the change. Use §6.5 or ts-morph when the repository aliases imports, and the 7.1 API when the script
must see the same types as the build.

### 6.9 Testing a codemod

Four checks, smallest first:

1. **Fixture pairs.** `input.ts` and `output.ts` per case, including the cases the codemod must
   leave alone.
2. **Idempotence.** Run the transform on its own output and assert zero changes.
3. **Type-check the result.** Run `tsc --noEmit` (7.1) over a fixture project after the run. A
   rename that compiles is worth more than one that matches a snapshot.
4. **A real-repo dry run.** `--dry --print` for jscodeshift, or write to a scratch branch and
   read the diff stat before you read the diff.

```ts
// timeout-to-signal.test.ts, run with `node --test`
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyTransform } from "jscodeshift/src/testUtils.js";
import transform from "./timeout-to-signal.ts";

const run = (source: string) =>
  applyTransform({ default: transform, parser: "tsx" }, {}, { source, path: "a.ts" });

test("rewrites a shorthand timeout", () => {
  assert.equal(run('fetchJson("/a", { timeout });'), 'fetchJson("/a", { signal: AbortSignal.timeout(timeout) });');
});

test("leaves calls without options alone", () => {
  assert.equal(run('fetchJson("/a");'), ""); // applyTransform returns "" when the transform returns undefined
});
```

For ts-morph, `new Project({ useInMemoryFileSystem: true })` plus `project.createSourceFile(...)`
gives a test with no disk I/O. Call the transform twice and assert the second call returns `0`.

### 6.10 Running it on a real repository

- **Land the script first, the output second.** Reviewers approve the transform and its tests,
  then the generated commit is a re-run anyone can reproduce.
- **Regenerate, do not rebase.** On conflict, drop the generated commit, rebase, and run again.
- **Batch by owner.** One commit or PR per team directory keeps review load fair and lets one
  team revert without the others.
- **Hide it from blame.** Add the generated commit's SHA to `.git-blame-ignore-revs` and set
  `git config blame.ignoreRevsFile .git-blame-ignore-revs`. GitHub's blame view reads the same
  file.

---

## 7. Real-World Examples

**The TypeScript compiler itself.** For TypeScript 5.0 the team converted the compiler's own
source from namespaces to ECMAScript modules (PR #51387, opened November 2022). The
transformation was a set of ts-morph scripts, applied in steps with each step committed
separately, plus git patches for the manual changes. The team's stated reasons were incremental
builds, which only work across modules, and namespaces that made the code hard for other tools
to support.

**Stripe, Flow to TypeScript.** On Sunday, March 6, 2022, Stripe moved its largest JavaScript
codebase, the Dashboard, from Flow to TypeScript in a single pull request of more than 3.7
million lines. The codemod started as a copy of Airtable's open-source Flow-to-TypeScript
codemod. Stripe added a second pass that suppressed the remaining errors with
`@ts-expect-error` comments. The first run produced over 97,000 suppressions, and iteration on
the codemod brought that to about 37,000. The tool is public as `flow-to-typescript-codemod`
and marked not maintained.

**Airbnb, `ts-migrate`.** Airbnb open-sourced `ts-migrate` in 2020. It renames files, then
runs plugins built on the Compiler API that insert `any` and `@ts-expect-error` until the
project compiles. Its last npm release (0.1.35) is from 2022, so treat it as a reference design.

**Framework upgrade codemods.** `react-codemod` and `@next/codemod` (16.5.3, which depends on
jscodeshift 17.0.0) are jscodeshift transforms. Framework authors choose the syntax level
because their codemods must run on JavaScript and TypeScript projects alike, with no tsconfig.

A transform in that style is ten lines because it trusts the name. This one moves an import
from one module specifier to another:

```ts
// "next/legacy/image" -> "next/image" in every import declaration
export default function transform(file: FileInfo, api: API) {
  const j = api.jscodeshift;
  return j(file.source)
    .find(j.ImportDeclaration, { source: { value: "next/legacy/image" } })
    .forEach((p) => { p.node.source = j.stringLiteral("next/image"); })
    .toSource();
}
```

A module specifier string is globally unique, so the syntax level is enough. A local function
name is not, which is the line between these examples and §6.5.

---

## 8. Tradeoffs

| Decision | Cheaper option | Costlier option | What the cost buys |
|----------|----------------|-----------------|--------------------|
| Matching | Text pattern (ast-grep, jscodeshift) | Symbol resolution (language service) | No edits to same-named, unrelated code |
| Type facts | None | Checker queries | Edits that depend on what a value is |
| Output | Full reprint | Span splice or recast | A diff a reviewer can read |
| Wrapper | Raw Compiler API | ts-morph | Less position bookkeeping, at more memory |
| Error strategy | Insert `@ts-expect-error` | Fix each site in the codemod | A clean result, at weeks of codemod work |
| Delivery | One repo-wide commit | Commits per owner | Reviewable chunks, independent reverts |
| Compiler | ts-morph or the 6.0 API through the `tsc6` alias | Your own script on the 7.1 API | The build's own checker, at the cost of writing the rename text yourself |

The codemod is temporary and the output is permanent. Spend effort where the output is wrong,
not on the script's elegance.

---

## 9. When to Use / When NOT to Use

```mermaid
flowchart LR
    classDef src  fill:#2c313a,stroke:#61afef,color:#abb2bf
    classDef step fill:#2c313a,stroke:#c678dd,color:#abb2bf
    classDef ok   fill:#2c313a,stroke:#98c379,color:#abb2bf
    classDef bad  fill:#2c313a,stroke:#e06c75,color:#abb2bf
    q(["a repetitive change"]) --> n("more than<br/>about 50 sites?")
    n --> few("no") --> hand(["edit by hand,<br/>use editor rename"])
    n --> many("yes") --> once("will people keep<br/>writing the old form?")
    once --> y("yes") --> lint(["codemod now, plus<br/>a lint rule after"])
    once --> no("no") --> safe("is every edit<br/>decidable by a rule?")
    safe --> rule("yes") --> cm(["codemod"])
    safe --> judge("no, needs<br/>judgment") --> list(["script a worklist,<br/>humans edit"])
    class q src
    class n,once,safe,few,many,y,no,rule,judge step
    class cm,lint ok
    class hand,list bad
```

**Use a codemod when** the change is mechanical, spans many files, and must survive rebases of
open branches. **Use the language service level when** a name is not unique in the repository.
**Use a checker query when** the edit depends on a type, such as "add `await` only where the
value is a `Promise`".

**Do NOT write a codemod** for 20 call sites: the editor's rename does it, with the same
language service. **Do NOT reach for the type level** to rename a module specifier or a JSX
attribute: the syntax level is exact there and ten times faster. **Do NOT let a codemod make
judgment calls.** When a site needs a decision, have the script print a worklist with file and
line, and let a person edit.

---

## 10. Common Pitfalls

### Pitfall 1: renaming with find-and-replace (BROKEN -> FIX)

```bash
# BROKEN: renames by text
grep -rl 'toCents' src | xargs sed -i '' 's/toCents/toMinorUnits/g'
```

```ts
// legacy.ts after the sed run: a different function, now also renamed
function toMinorUnits(s: string) { return Number(s.replace(".", "")); }
export const label = "toMinorUnits";   // a log label someone greps for in production
// and api.ts:  export const helpers = { toMinorUnits };   public key changed
```

The type-check passes, which is the worst part: every renamed name is consistent with every
other renamed name. The damage shows up in a dashboard query and an SDK consumer.

```ts
// FIX: follow the symbol, keep public keys
service.findRenameLocations(target, decl.name.getStart(), false, false, {
  providePrefixAndSuffixTextForRename: true,
});
```

### Pitfall 2: `getReferencesAtPosition` on a shorthand property

The same script as §6.5 with `getReferencesAtPosition` in place of `findRenameLocations` edits
the same six spans and breaks a caller in another file:

```ts
// api.ts after the run
export const helpers = { toMinorUnits };
// client.ts, unchanged:  helpers.toCents(3)
// error TS2339: Property 'toCents' does not exist on type '{ toMinorUnits: (amount: number) => number; }'.
```

A shorthand property is a key and a value in one token. References treat it as a value.
Rename locations with `providePrefixAndSuffixTextForRename: true` return the prefix
`toCents: `, so the key survives. Use references to **find** and rename locations to **edit**.

### Pitfall 3: a syntax tool that forgets shorthand

The jscodeshift transform in §6.7 without `prop.shorthand = false` turns
`fetchJson("/health", { timeout })` into `fetchJson("/health", { signal })`. Recast keeps the
shorthand flag and prints the new key only. The output parses, and if a variable called
`signal` is in scope it even type-checks. Add a fixture for every shorthand form you touch.

### Pitfall 4: the codemod's checker is not your build's checker

A codemod built on ts-morph 29.0.1 queries types with TypeScript 6.0. On `.js` files under
`checkJs`, 6.0 accepts JSDoc forms that 7.0 rejects (`@type {function(string): void}` fails in
7.0 with `TS1005: '}' expected`). A codemod that reads a parameter type from such a file gets
an answer, writes it into a `.ts` file, and the 7.0 build disagrees. Run the 7.0 `tsc` over the
result, never only the codemod's own diagnostics.

### Pitfall 5: full reprint churn

`ts.createPrinter().printFile(sf)` on a changed file rewrites quotes, removes blank lines and
re-indents. A 3-line semantic change becomes a 400-line diff that nobody reviews. Splice text
spans, or use recast, and run the project formatter after the codemod in the same commit.

---

## 11. Technologies & Tools

| Tool | Role | Relevance here |
|------|------|----------------|
| TypeScript | Compiler, checker and language service (7.1.2, native Go) | `typescript/sync` and `typescript/ast` are its programmatic API |
| tsc6 | The 6.0 compiler as `@typescript/typescript6` | The Compiler API that ts-morph and most codemods use |
| ts-morph | Object wrapper over the Compiler API (29.0.1) | `rename()`, type queries, bundles TypeScript 6.0 |
| jscodeshift | Codemod runner on Babel and recast (17.4.1) | Syntax-level, keeps formatting, no types |
| recast | Formatting-preserving printer (0.24.4) | Reprints only changed nodes |
| ast-grep | tree-sitter pattern search and rewrite (0.51.4) | Fast syntax rewrites from a CLI or YAML rule |
| typescript-eslint | Type-aware lint rules with fixers (8.77.0) | Stops the old form returning after a codemod |
| Prettier | Code formatter | Normalizes codemod output before review |

---

## 12. Interview Questions with Answers

**Q: Why does an existing type-aware codemod break when `typescript` resolves to 7.1?**
**Short:** The 7.1 package has a new API at new entry points, and its main entry exports only the version, so code written for the 6.0 `ts` namespace finds nothing to call.

`ts.createProgram` and `ts.createLanguageService` do not exist on `require("typescript")` in 7.1. The
replacements are at `typescript/sync`, `typescript/async` and `typescript/ast`. For an unported script,
alias `typescript` to `@typescript/typescript6` and keep `@typescript/native` for the build. ts-morph
29.0.1 bundles 6.0.3, so it works without the alias. typescript-eslint 8.77.0 caps its peer range below
6.1 and keeps its 7.1 backend behind an experimental option.

**Q: Why is find-and-replace not a safe way to rename a function across a repository?**
**Short:** Text matching cannot tell two declarations with the same name apart, so it also edits unrelated functions, string literals and public object keys.

After a `sed` rename every changed name agrees with every other changed name, so the type-check
often passes and the damage reaches a log query or an SDK consumer. A rename must follow the
symbol, which needs the binder. Use the editor's rename for a few sites and
`findRenameLocations` in a script for many.

**Q: What is the difference between the AST, a symbol and a type in the Compiler API?**
**Short:** The AST is one file's syntax, a symbol is the declaration a name resolves to across files, and a type is what the checker computes a value to be.

The parser gives you nodes per file with no cross-file knowledge. The binder connects each
identifier to a `ts.Symbol`, which is what tells two `toCents` functions apart. The checker
computes `ts.Type` objects on demand, and that is the slow part. Choose the lowest level that
answers your question.

**Q: When do you use `getReferencesAtPosition` and when `findRenameLocations`?**
**Short:** References are for finding uses, while rename locations are for editing, because only they return prefix and suffix text for shorthand properties and aliased imports.

On `export const helpers = { toCents }`, a references-based rename produces `{ toMinorUnits }`
and breaks every `helpers.toCents` caller with `TS2339`. With
`providePrefixAndSuffixTextForRename: true`, rename locations produce
`{ toCents: toMinorUnits }`. Report with references, edit with rename locations.

**Q: When is jscodeshift the right tool over ts-morph?**
**Short:** jscodeshift fits when the match is unique by text, such as a module specifier or JSX attribute, and the codemod must run without a tsconfig or a type checker.

It parses each file with Babel, keeps formatting through recast, and runs files in parallel
workers, so it is fast and works on JavaScript too. It cannot see that two names refer to
different declarations. Framework upgrade codemods (`react-codemod`, `@next/codemod`) use it
for that reason. Pick ts-morph or the language service when names collide.

**Q: How do you test a codemod before you run it on 600 files?**
**Short:** Use input and output fixtures including cases to skip, assert idempotence by running twice, and type-check the transformed fixture project with the real compiler.

`applyTransform` from `jscodeshift/src/testUtils.js` runs a transform on a string, and ts-morph
accepts `useInMemoryFileSystem: true`. The second run must produce zero edits or the codemod
fights every rebase. Then do a dry run on the real repository and read the diff stat first.

**Q: What does the TypeScript 7.1 API change for someone who writes codemods?**
**Short:** It replaces the monolithic 6.0 API with split entry points for programs, checkers, file systems and AST factories, held in Go-side objects that you must dispose.

The published entry points are `typescript/sync`, `typescript/async`, `typescript/fs`,
`typescript/ast`, `typescript/ast/is` and `typescript/ast/factory`. `API` and `Program` are
`Disposable`, and snapshots replace version strings in a host. The project's language service has
`getReferencedSymbolsForNode` but no `findRenameLocations`, so a rename script must add the
`toCents: ` prefix for a shorthand property itself. Keep a rename on the 6.0 API or ts-morph unless
you need the build's own checker.

**Q: Why does `node.pos` cause comments to disappear in a codemod?**
**Short:** `pos` includes leading trivia such as comments and whitespace, so splicing from `pos` replaces the JSDoc above a declaration along with the token.

`node.getStart()` is the first character of the token and is the right start for an edit.
`getFullStart()` equals `pos` and is correct only when you move a node together with its
comments. `getStart()` needs parent pointers, so pass `true` as `setParentNodes` to
`createSourceFile`.

**Q: Why do codemod outputs need a formatter pass in the same commit?**
**Short:** Generated nodes print in the printer's style, so without the project formatter the diff mixes the semantic change with quote, spacing and line-break noise.

Recast and span splicing keep untouched code as it was, but new code still follows the tool's
defaults (`quote: "double"` in jscodeshift has to be asked for). Running Prettier or Biome on
the changed files makes the generated commit match what a human would have written, and keeps
the next human diff clean.

**Q: How do you stop a 600-file codemod commit from ruining `git blame`?**
**Short:** Put the generated commit's SHA in a `.git-blame-ignore-revs` file and set `blame.ignoreRevsFile`, which both git and GitHub's blame view read.

Keep the mechanical commit separate from any hand fixes, so the ignore list hides only
generated lines. Land the codemod script and tests first, then the output, so anyone can
regenerate the output after a rebase instead of resolving conflicts in it.

**Q: An import uses an alias, `import { toCents as c }`. How does a codemod know `c` is the same function?**
**Short:** The checker gives `c` an alias symbol, and `getAliasedSymbol` follows it, and any re-exports, to the original declaration.

Compare resolved symbols, not names: `checker.getSymbolAtLocation(id)`, then
`getAliasedSymbol` when `flags & SymbolFlags.Alias`. The language service's rename does this
for you, which is one reason to call it instead of walking identifiers yourself.

**Q: Why is a type-aware codemod slow on a large monorepo, and how do you bound it?**
**Short:** The first type query in a file forces the checker over everything that file depends on, and every edit invalidates cached type information for the next query.

Collect all targets in one analysis pass, then apply edits. In ts-morph, wrap per-file work in
`forgetNodesCreatedInBlock` to release wrappers, and run per package with that package's
tsconfig instead of one root program. Use a syntax-level prefilter (grep or ast-grep) to pick
the files that need the checker at all.

**Q: What is ast-grep good at, and where does it stop?**
**Short:** ast-grep rewrites code by structural patterns over a tree-sitter parse, which is fast and needs no config, but it has no symbols and no types.

A pattern like `fetchJson($URL, { timeout: $MS })` matches by shape across a repository in
seconds, from the CLI or a YAML rule kept in the repo. It cannot follow an import or tell two
same-named functions apart. Use it as a prefilter or for globally unique names.

**Q: Should a migration codemod insert `@ts-expect-error` or fix the errors it causes?**
**Short:** Insert suppressions when the goal is to land the migration in one commit, then burn them down with a counted ratchet, as Stripe did with about 37,000.

Fixing every error inside the codemod is weeks of work on edge cases that each appear once.
`@ts-expect-error` is better than `@ts-ignore` because it fails when the error goes away, so the
count only falls. Track the count in CI and fail any PR that raises it.

**Q: How does a typescript-eslint rule with a fixer relate to a codemod?**
**Short:** A codemod migrates existing code once across the whole program, and a lint rule with a fixer stops the old form returning, one file at a time, on every commit.

A fixer must be safe without review, so it cannot do whole-program edits or anything that
needs judgment. A codemod can, because a human reviews its diff. Ship both: the codemod commit,
then a rule (often `no-restricted-imports` or `no-restricted-syntax`) that bans the old API.

**Q: Why can a ts-morph type query on a `.js` file disagree with the TypeScript 7.0 build?**
**Short:** ts-morph 29 bundles the TypeScript 6.0 checker, and 7.0 reads less JSDoc, so forms like Closure function types work in the codemod and fail in the build.

7.0 rejects `@type {function(string): void}` (`TS1005: '}' expected`), treats an `@enum`
object as a value (`TS2749`), and no longer types constructor functions. A codemod that copies
a type it read from such a file into a `.ts` file writes something the 7.0 build may reject.
Always finish with the 7.0 `tsc --noEmit`.

---

## 13. Best Practices

1. **Grep before you script.** Count the sites and the distinct shapes. Under about 50, use
   the editor's rename.
2. **Choose the lowest level that is exact.** Syntax for unique strings, the language service
   for names, the checker only for type-dependent edits.
3. **Edit spans right to left,** or use recast, so the diff contains only the change.
4. **Use `findRenameLocations` with `providePrefixAndSuffixTextForRename: true`** for every
   rename. Never splice reference spans.
5. **Test with fixtures, assert idempotence, then type-check the output with the build's `tsc`.**
6. **Land the script before the output,** and regenerate the output after each rebase.
7. **Add the generated SHA to `.git-blame-ignore-revs`.**
8. **Follow every codemod with a lint rule** that bans the old form.
9. **Pin `@typescript/typescript6` and ts-morph** for scripts on the 6.0 API, and keep a list of
   the scripts you will port to 7.1.

---

## 14. Case Study

### Renaming a money API in a 640-file monorepo

A payments team must rename `toCents(amount)` to `toMinorUnits(amount, currency)`. The old name
is wrong for JPY, which has no minor unit, and the new signature takes the currency. The
function has 1,180 call sites in 640 files across 23 packages, and 31 open branches touch those
files. The repository is on TypeScript 7.0.

The first attempt is a regex in an afternoon:

```ts
// BROKEN: scripts/rename-money.ts, text-level
for (const file of glob.sync("packages/**/src/**/*.ts")) {
  const src = fs.readFileSync(file, "utf8");
  fs.writeFileSync(file, src.replace(/\btoCents\(([^)]*)\)/g, "toMinorUnits($1, currency)"));
}
```

`tsc` reports 1,402 errors. The pattern also caught 3 unrelated `toCents` helpers in a legacy
reporting package, it inserted `currency` into 880 call sites with no such variable in scope,
and `([^)]*)` stopped at the first `)`, so `toCents(sum(items))` became
`toMinorUnits(sum(items, currency))`. The team discards the branch.

The second attempt splits the work by level:

```ts
// FIX, step 1: the rename alone, through the language service (scripts/rename-export.ts, §6.5)
renameExport("packages/money/src/convert.ts", "toCents", "toMinorUnits");

// FIX, step 2 (fragment): add the argument with ts-morph, only where a currency is provably in scope
for (const ref of convertFn.findReferencesAsNodes()) {
  const call = ref.getParentIfKind(SyntaxKind.CallExpression);
  if (!call || call.getArguments().length !== 1) continue;
  const scope = call.getFirstAncestorByKind(SyntaxKind.FunctionDeclaration) ?? call.getSourceFile();
  const currency = scope.getDescendantsOfKind(SyntaxKind.Identifier).find(
    (id) => id.getText() === "currency" && id.getType().getText(id) === "CurrencyCode",
  );
  if (currency) call.addArgument("currency");
  else worklist.push(`${ref.getSourceFile().getFilePath()}:${ref.getStartLineNumber()}`);
}
```

The rename step made 1,822 edits (1,180 calls, 640 import specifiers and 2 re-exports) and
produced zero errors under `tsc` 7.0. The argument step added `currency` at 914 sites where an identifier of
type `CurrencyCode` was in scope, and wrote 266 sites to a worklist. The type query is what
made step 2 safe: 41 sites had a variable named `currency` of type `string` from an old API,
and the codemod left them for a human instead of passing an unchecked string.

**Delivery.** The script and its fixtures merged first, reviewed in 40 minutes. The generated
output went out as 23 PRs, one per package, each a re-run against current `main`, and each
generated SHA went into `.git-blame-ignore-revs`. Owners of the 31 open branches rebased and
re-ran the script on their branch rather than resolving conflicts. The 266 worklist sites took
four engineers two days, and 19 of them turned out to be real JPY bugs.

**What the team kept.** A typescript-eslint `no-restricted-imports` rule now bans `toCents`.
The codemod runs on `tsc6` through the alias in §6.8, and the team noted one port task for when
ts-morph moves to the 7.1 API.

**The lesson.** The rename and the signature change were two different problems at two
different levels. Binding solved the first exactly. The second needed a type query and a human
worklist, and the regex tried to solve both with text.
