# Design a Typed Plugin Host

## Intuition

> **The type checker sees one program. A plugin host exists to run code that was not in that
> program.** Every type you write about a plugin is a claim about a module the compiler never
> reads. You can make those claims precise, generic and beautiful, and the compiler checks each
> one against nothing.

**Key insight:** this study is a negative result, measured. A team spent nine engineer-weeks
building a fully typed plugin host: a registry typed through module augmentation, a hook bus
typed through mapped types, and per-plugin option types flowing into `host.run()`. Then it ran a
mutation experiment: 40 realistic plugin bugs injected into real plugin packages. `tsc` caught 0
of them, in the typed host and in the untyped one. Runtime checks at load time caught 36. The
typed registry did catch bugs, in the host's own tests, against 4 fixture plugins that do not
exist in production.

[TypeScript Patterns and Antipatterns](../typescript_patterns_and_antipatterns/typescript_patterns_and_antipatterns.md)
section 9 says that a genuinely dynamic boundary, such as a plugin host loading unknown modules,
is a place where TypeScript buys nothing over JavaScript with the same parse. That page states it
and moves on. This study builds the typed version, measures it, and keeps only the parts of
TypeScript whose inputs are inside a program: the author-facing type package and the host's own
core. The boundary itself becomes plain JavaScript with JSDoc and a runtime validator.

The study stops at the process boundary. Sandboxing untrusted plugins in separate processes is
noted where it changes a decision, and the Python version of the same problem lives in
[Design a Plugin System](../../python/case_studies/design_a_plugin_system.md).

---

## 1. Requirements Clarification

### Functional requirements

- **An export host.** A Node service runs data-export jobs: read rows from the warehouse, write
  them to a destination. Each format or destination is a plugin: CSV, Parquet, S3, SFTP,
  Salesforce, NetSuite, and 134 more.
- **Plugins ship separately from the host.** 31 teams publish 140 plugins to the private npm
  registry. The deploy pipeline installs the approved set into `/opt/plugins`. The host build
  never sees them.
- **Discovery at startup, loading on first use.** The host reads each plugin's manifest at boot
  and imports the plugin module with `import()` the first time a job needs it.
- **Mixed authoring.** 87 plugins (62%) are plain JavaScript, written by data-engineering teams.
  53 are TypeScript.
- **A versioned plugin API.** The host is on API v3. 22 plugins still target v2.
- **One broken plugin must not stop the host,** or any job that does not use it.

### Non-functional requirements

- **Cold start under 2 seconds** with 140 plugins installed.
- **A plugin that cannot work must fail at load time** with a message naming the plugin, the
  field and the rule, not at 02:00 in the middle of an export.
- **Plugin authors in JavaScript get editor completion** and inline docs for the host API with
  no TypeScript toolchain in their repositories.
- **Host CI under 4 minutes.**

### Out of scope

- Running untrusted third-party code. All 140 plugins come from internal teams through a reviewed
  registry. Section 5 covers what changes when that stops being true.
- Hot reload of a plugin in a running host.
- The export scheduler and the warehouse reader, which are ordinary host code.

---

## 2. Scale Estimation

### Load path

| Step | Count | Time | Note |
|------|-------|------|------|
| Read 140 `plugin.json` manifests | 140 files | 18 ms | 2 KB each |
| Parse and check manifests | 140 | 9 ms | Zod 4 schema plus a semver range check |
| `import()` on first use, median plugin | per job type | 35 ms | |
| `import()` on first use, p99 plugin | per job type | 410 ms | the Salesforce and NetSuite SDKs |
| All 140 imported eagerly | once | 6.1 s, 1.9 GB RSS | the first host version did this |
| Lazy, typical day | 38 distinct plugins used | 1.4 s spread over the day, 410 MB RSS | |

Eager loading was the first thing to go. It is unrelated to typing, and it set the cold-start
budget: discovery reads manifests, and only a job imports code.

### Jobs and failures

- 52,000 export jobs a day, peaking at 140 a minute at 01:00 UTC.
- Before this work, plugin-shape failures (a plugin that loaded but did not match what the host
  called) caused 3 production incidents a quarter. The worst failed 1,900 nightly exports for one
  customer segment, and support handled 212 tickets the next morning.

### The typed host, measured after nine weeks

| Metric | JavaScript host (start) | Typed TypeScript host (after Phase 1) |
|--------|------------------------|---------------------------------------|
| Host source lines | 6,000 | 8,700 |
| Lines that exist only for types | 0 | 2,900 (33%) |
| `as` casts at the plugin boundary | n/a | 23 |
| Host type-check time | n/a | 41 s |
| Plugins visible to the type checker in production builds | 0 | 0 |
| Plugins visible to the type checker in host tests | 0 | 4 fixtures |
| Plugin-shape incidents per quarter | 3 | 3 |

The row that matters is "plugins visible to the type checker in production builds". It was 0
before the project and 0 after. Every per-plugin type in the typed host was checked against
the 4 fixture plugins in the host's own test folder.

---

## 3. High-Level Architecture

The first diagram shows the line the type checker cannot cross. Everything left of it is in the
host's program. Everything right of it arrives at runtime.

```mermaid
flowchart LR
    classDef ct   fill:#2c313a,stroke:#98c379,color:#abb2bf
    classDef rt   fill:#2c313a,stroke:#d19a66,color:#abb2bf
    classDef gate fill:#2c313a,stroke:#e06c75,color:#abb2bf
    classDef kit  fill:#2c313a,stroke:#61afef,color:#abb2bf
    subgraph compile["checked by tsc in the host build"]
        core("host core<br/>scheduler, reader")
        api("plugin API<br/>types v3")
    end
    subgraph runtime["exists only at runtime"]
        dir("/opt/plugins<br/>140 packages")
        mod("plugin module<br/>from import()")
    end
    kit("plugin kit<br/>.d.ts for authors") --> authors("31 author teams<br/>JS and TS")
    authors --> dir
    dir --> load("loader:<br/>manifest, range,<br/>shape checks")
    load --> mod
    mod --> cap("capability<br/>object")
    cap --> core
    api -.-> kit
    class core,api ct
    class dir,mod rt
    class load,cap gate
    class kit,authors kit
```

The second diagram is the load path in the final design. Each step can reject one plugin and
leave the rest running.

```mermaid
flowchart LR
    classDef step fill:#2c313a,stroke:#c678dd,color:#abb2bf
    classDef ok   fill:#2c313a,stroke:#98c379,color:#abb2bf
    classDef bad  fill:#2c313a,stroke:#e06c75,color:#abb2bf
    classDef src  fill:#2c313a,stroke:#61afef,color:#abb2bf
    boot(["host boot"]) --> scan("read 140<br/>plugin.json")
    scan --> man("Zod parse<br/>manifest")
    man --> rng("semver check<br/>hostRange")
    rng --> reg("register<br/>name and formats")
    job(["first job<br/>for a format"]) --> imp("import()<br/>module")
    reg --> imp
    imp --> shape("shape check<br/>exports and arity")
    shape --> adapt("v2 adapter<br/>if needed")
    adapt --> run(["run in job<br/>with capabilities"])
    man --> q(["quarantine<br/>with reason"])
    rng --> q
    shape --> q
    class boot,job src
    class scan,man,rng,reg,imp,shape,adapt step
    class run ok
    class q bad
```

---

## 4. Component Deep Dives

### 4.1 Phase 1: the typed registry (BROKEN)

The first design gave the host a statically known set of plugins through declaration merging.
Each plugin package augmented an interface exported by the host.

```ts
// host: src/registry.ts
export interface PluginRegistry {}                            // plugins merge into this

export interface Plugin<O> {
  name: string;
  formats: readonly string[];
  write(rows: AsyncIterable<Row>, options: O, ctx: Ctx): AsyncIterable<WriteResult>;
}

type OptionsOf<K extends keyof PluginRegistry> =
  PluginRegistry[K] extends Plugin<infer O> ? O : never;

export async function run<K extends keyof PluginRegistry>(
  name: K,
  options: OptionsOf<K>,
  rows: AsyncIterable<Row>,
): Promise<void> {
  const mod = (await import(pluginPath(name))) as { default: PluginRegistry[K] };
  for await (const r of mod.default.write(rows, options, makeCtx(name))) report(r);
}
```

```ts
// plugin package @acme/export-sftp: src/index.ts
import type { Plugin } from "@acme/export-host";

export interface SftpOptions { host: string; port?: number; path: string }

declare module "@acme/export-host" {
  interface PluginRegistry { sftp: Plugin<SftpOptions> }
}

const plugin: Plugin<SftpOptions> = { name: "sftp", formats: ["csv"], async *write() { /* ... */ } };
export default plugin;
```

In the host's test suite this is a pleasure to use. `run("sftp", { host: "x" })` reports a missing
`path`. `run("sftpp", ...)` reports an unknown plugin. The registry was the centrepiece of the
nine weeks.

Three facts break it.

1. **The augmentation only applies to code compiled together with the plugin.** In production
   the host is built from its own repository. `@acme/export-sftp` is installed into
   `/opt/plugins` by the deploy pipeline, months later, at a version the host build never saw.
   `keyof PluginRegistry` in the production build contains the 4 fixture plugins and nothing else.
   The scheduler calls `run(job.plugin as keyof PluginRegistry, job.options as never, rows)`,
   because `job.plugin` is a string from the database. That line is the whole registry in
   production, and it is two casts.
2. **`import()` with a computed specifier is typed `Promise<any>`.** The `as { default: ... }`
   cast after it states a fact about a file the compiler cannot open. A plugin compiled to
   CommonJS with `exports.default = plugin` arrives as `{ default: { default: plugin } }`, because
   Node exposes `module.exports` as the default export. A plugin with only named exports has no
   `default` at all. Both pass this cast and fail at `mod.default.write`.
3. **The plugin was compiled against a different host.** `@acme/export-netsuite` was built against
   API v2, where `write` returned `Promise<void>`. Host v3 iterates the result with `for await`.
   Types erase. The plugin's own build was green, and the host's build was green, and the first
   NetSuite job threw `TypeError: mod.default.write(...) is not async iterable`.

The third failure was one of the quarter's three incidents. All three were shape mismatches at
this boundary. None of them was a type error in either program.

### 4.2 The mutation experiment

To replace an argument with a number, the team wrote 40 plugin mutations, each modelled on a real
past bug or near miss, and ran each against both the Phase 1 typed host and the original
JavaScript host.

```ts
// experiments/mutate.mts  (node experiments/mutate.mts ./hosts/typed ./hosts/js)
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";

interface Mutation { id: string; plugin: string; file: string; from: string; to: string }
type Outcome = "tsc" | "load" | "test" | "missed";

const mutations = JSON.parse(readFileSync("experiments/mutations.json", "utf8")) as Mutation[];
const hosts = process.argv.slice(2);

function attempt(host: string, m: Mutation): Outcome {
  const dir = mkdtempSync(join(tmpdir(), `mut-${m.id}-`));
  cpSync(host, join(dir, "host"), { recursive: true });
  cpSync(`plugins/${m.plugin}`, join(dir, "plugins", m.plugin), { recursive: true });
  const target = join(dir, "plugins", m.plugin, m.file);
  writeFileSync(target, readFileSync(target, "utf8").replace(m.from, m.to));

  const ok = (cmd: string, args: string[]) => {
    try { execFileSync(cmd, args, { cwd: join(dir, "host"), stdio: "ignore" }); return true; }
    catch { return false; }
  };
  if (!ok("npm", ["run", "typecheck"])) return "tsc";          // the host's own CI check
  if (!ok("node", ["bin/host.js", "verify", "--plugins", "../plugins"])) return "load";
  if (!ok("npm", ["run", "test:plugins", "--", "--plugins", "../plugins"])) return "test";
  return "missed";
}

for (const host of hosts) {
  const counts: Record<Outcome, number> = { tsc: 0, load: 0, test: 0, missed: 0 };
  for (const m of mutations) counts[attempt(host, m)]++;
  console.log(host, counts);
}
```

The `typecheck` step is what each host's CI really runs. The plugins are copied next to the host,
as they are in production, not into the host's `include`.

| Mutation class | Count | Example |
|----------------|-------|---------|
| Export shape | 8 | named export instead of `default`, CommonJS `module.exports` |
| Missing or renamed method | 6 | `write` renamed to `export`, `close` missing |
| Return shape | 7 | `Promise<void>` instead of an async iterable, a result missing `rowsWritten` |
| Options handling | 7 | reads `opts.hostname` where the host passes `host` |
| Manifest | 6 | `formats` as a string, `hostRange` absent, duplicate plugin name |
| Version skew | 6 | v2 plugin with no adapter, plugin requiring host `^4.0.0` |

Results:

| Caught by | Phase 1 typed host | Original JavaScript host | Phase 2 final host |
|-----------|-------------------|--------------------------|---------------------|
| `tsc` | 0 | 0 | 0 |
| load-time checks | 9 | 4 | 36 |
| plugin contract tests | 6 | 5 | 3 |
| missed, reaches production | 25 | 31 | 1 |

`tsc` caught nothing in any host, because no mutated file was in any host's program. The typed
host did better than the JavaScript host on load-time checks (9 against 4), and the reason is
instructive: Phase 1 added a few `typeof x === "function"` guards while writing the casts, because
the engineers did not trust them. The typing effort helped only where it produced runtime code.

The one Phase 2 miss was an options bug that wrote the right number of rows to the wrong SFTP
directory. No check that does not know the customer's intent can catch it.

A second experiment ran 25 mutations inside the host's own core (a renamed job field, swapped
arguments, a missing `await`, a wrong union member). There the checker does its job: the
TypeScript core caught 18 of 25, and the same core written in JavaScript with JSDoc and `checkJs`
caught 16. The two misses traced to a JSDoc `@typedef` written as `{ kind: string }` where the
TypeScript version had a discriminated union, an authoring difference, not a checker one.

### 4.3 Phase 2: the boundary as JavaScript with JSDoc (FIX)

The final loader is a JavaScript module in a package named `@acme/export-plugin-kit`. The TypeScript
checker still reads it, through `allowJs` and `checkJs`, and emits its `.d.ts`. Values that come
from plugins are `unknown` until a check narrows them.

```js
// plugin-kit/src/load.js
// @ts-check
/** @import { PluginV3, Capabilities, LoadResult } from "./types.js" */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import semver from "semver";
import { z } from "zod";
import { adaptV2 } from "./adapt-v2.js";

export const HOST_API = "3.4.0";

const Manifest = z.object({
  name: z.string().regex(/^[a-z][a-z0-9-]{1,40}$/),
  version: z.string(),
  hostRange: z.string().refine((r) => semver.validRange(r) !== null, "not a semver range"),
  formats: z.array(z.string()).min(1),
  entry: z.string().default("index.js"),
});

/**
 * @param {string} dir  one installed plugin package
 * @returns {Promise<LoadResult>}
 */
export async function readManifest(dir) {
  const raw = JSON.parse(await readFile(join(dir, "plugin.json"), "utf8"));
  const parsed = Manifest.safeParse(raw);
  if (!parsed.success) return { ok: false, dir, reason: z.prettifyError(parsed.error) };
  const m = parsed.data;
  if (!semver.satisfies(HOST_API, m.hostRange)) {
    const v2 = semver.satisfies("2.9.0", m.hostRange);
    if (!v2) return { ok: false, dir, reason: `${m.name} needs host ${m.hostRange}, this is ${HOST_API}` };
    return { ok: true, dir, manifest: m, api: 2 };
  }
  return { ok: true, dir, manifest: m, api: 3 };
}

/**
 * @param {unknown} mod  whatever import() returned
 * @param {string} name
 * @returns {PluginV3}
 */
export function checkShape(mod, name) {
  let candidate = typeof mod === "object" && mod !== null && "default" in mod ? mod.default : mod;
  if (typeof candidate === "object" && candidate !== null && "__esModule" in candidate && "default" in candidate) {
    candidate = candidate.default;                       // CommonJS output of a compiled ES module
  }
  if (typeof candidate !== "object" || candidate === null) {
    throw new Error(`${name}: module has no default export object`);
  }
  if (!("write" in candidate) || typeof candidate.write !== "function") {
    throw new Error(`${name}: default export has no write() function`);
  }
  if (candidate.write.length < 2) {
    throw new Error(`${name}: write(rows, options, ctx) takes at least 2 parameters, found ${candidate.write.length}`);
  }
  return /** @type {PluginV3} */ (candidate);
}

/**
 * @param {LoadResult & { ok: true }} entry
 * @returns {Promise<PluginV3>}
 */
export async function importPlugin(entry) {
  const url = pathToFileURL(join(entry.dir, entry.manifest.entry)).href;
  const plugin = checkShape(await import(url), entry.manifest.name);
  return entry.api === 2 ? adaptV2(plugin) : plugin;
}
```

There is exactly one cast in the file, `/** @type {PluginV3} */`, and it sits after three runtime
checks that justify it. Phase 1 had 23 casts and no checks behind 20 of them. `checkShape` cannot
prove that `write` returns an async iterable without calling it. The adapter and the job runner
check that on the first result, which section 4.5 covers.

Why JavaScript and not a `.ts` file with the same `unknown` and the same checks? The two versions
were within 4% of each other in length and caught the same mutations. That makes it a close call,
and the tie-breaker was the readers. The plugin kit ships as source into 31 teams' development
setups through `npx export-plugin-kit dev ./my-plugin`. 62% of those authors write JavaScript and
step through the loader in a debugger when their plugin is rejected. With a JavaScript loader they
read the code that ran. A `.ts` loader works too. Pick either one. Do not pick the version with a
type-level registry.

### 4.4 Types where they do work: the author kit

The plugin author's code is inside the author's program. That is where types pay, so the kit
publishes them.

```js
// plugin-kit/src/define.js
// @ts-check
/** @import { PluginDef } from "./types.js" */

/**
 * Identity at runtime. At compile time it checks the plugin against the v3 API
 * and infers the options type from the `options` schema.
 * @template {Record<string, unknown>} O
 * @param {PluginDef<O>} def
 * @returns {PluginDef<O>}
 */
export function definePlugin(def) {
  return def;
}
```

```ts
// plugin-kit/src/types.ts  (types only: tsc emits types.d.ts, nothing runs)
export interface Row { [column: string]: string | number | boolean | null }

export interface WriteResult { rowsWritten: number; bytes: number }

export interface Capabilities {
  log(level: "info" | "warn" | "error", msg: string): void;
  secret(name: string): Promise<string>;           // scoped to the plugin's manifest
  signal: AbortSignal;
}

export interface PluginDef<O extends Record<string, unknown>> {
  name: string;
  formats: readonly string[];
  write(rows: AsyncIterable<Row>, options: O, ctx: Capabilities): AsyncIterable<WriteResult>;
  close?(): Promise<void>;
}

export type PluginV3 = PluginDef<Record<string, unknown>>;

export interface ManifestData {
  name: string; version: string; hostRange: string; formats: string[]; entry: string;
}

export type LoadResult =
  | { ok: true; dir: string; manifest: ManifestData; api: 2 | 3 }
  | { ok: false; dir: string; reason: string };
```

```js
// a JavaScript plugin author's file: @acme/export-sftp/index.js
// @ts-check
import { definePlugin } from "@acme/export-plugin-kit";

export default definePlugin({
  name: "sftp",
  formats: ["csv"],
  async *write(rows, options, ctx) {
    const password = await ctx.secret("SFTP_PASSWORD");
    let n = 0;
    for await (const row of rows) { /* ... */ n++; }
    yield { rowsWritten: n, bytes: 0 };
  },
});
```

The author gets completion on `ctx`, an error if `write` is not a generator, and docs on hover.
In a JavaScript file VS Code reads the package's `.d.ts` through the TypeScript language service,
so nobody in that repository installed TypeScript. Authors who add `// @ts-check` get errors in
the editor, and 19 of the 87 JavaScript teams added `tsc --noEmit --allowJs --checkJs` to their CI
on their own.

JSDoc on TypeScript 7.0 follows the TypeScript dialect: the 7.0 release dropped special handling
for `@enum`, `@class`, postfix `!`, a standalone `?`, and Closure-style function types. The kit
uses `@import`, `@template`, `@param`, `@returns` and `@type` only, all of which 7.0 reads.

The kit's types are a published surface, so they are tested like one:

```ts
// plugin-kit/test/types.test-d.ts  (vitest --typecheck)
import { expectTypeOf } from "vitest";
import { definePlugin } from "../src/define.js";
import type { WriteResult } from "../src/types.js";

const p = definePlugin({
  name: "x",
  formats: ["csv"],
  async *write(_rows, options: { bucket: string }, _ctx) { yield { rowsWritten: 0, bytes: 0 }; },
});

expectTypeOf(p.write).returns.toEqualTypeOf<AsyncIterable<WriteResult>>();
expectTypeOf(p.write).parameter(1).toEqualTypeOf<{ bucket: string }>();

// @ts-expect-error  write must yield WriteResult
definePlugin({ name: "y", formats: ["csv"], async *write() { yield { rows: 1 }; } });
```

[Testing Typed Code](../testing_typed_code/testing_typed_code.md) covers `expectTypeOf` and
`@ts-expect-error` as assertions, and
[Declaration Files and Library Authoring](../declaration_files_and_library_authoring/declaration_files_and_library_authoring.md)
covers versioning a `.d.ts` surface.

### 4.5 Version skew: refuse early, adapt explicitly

The v2 API returned `Promise<void>` from `write` and reported progress through a callback. The
host does not pretend a v2 plugin is a v3 plugin. It wraps it.

```js
// plugin-kit/src/adapt-v2.js
// @ts-check
/** @import { PluginV3, WriteResult } from "./types.js" */

/**
 * @param {any} v2  checked by checkShape: has write(rows, options, onProgress)
 * @returns {PluginV3}
 */
export function adaptV2(v2) {
  return {
    name: v2.name,
    formats: v2.formats,
    async *write(rows, options, ctx) {
      /** @type {WriteResult} */
      const total = { rowsWritten: 0, bytes: 0 };
      const done = v2.write(rows, options, (/** @type {number} */ n) => { total.rowsWritten += n; });
      if (!(done instanceof Promise)) throw new Error(`${v2.name}: v2 write() must return a Promise`);
      await done;
      ctx.log("info", `${v2.name} ran through the v2 adapter`);
      yield total;
    },
  };
}
```

The job runner checks the first value from any `write`:

```js
// host: src/run-job.js (excerpt)
const out = plugin.write(rows, options, caps);
if (out == null || typeof out[Symbol.asyncIterator] !== "function") {
  throw new PluginContractError(plugin.name, "write() must return an async iterable");
}
```

This is the VS Code pattern at smaller scale. A VS Code extension declares `engines.vscode`, the
extension types come from `@types/vscode`, and the packaging tool refuses an extension whose
`@types/vscode` is newer than its declared engine. The types help the author write against one
version. The declared range is what the host checks at load.

### 4.6 Isolation and failure containment

`readManifest` failures and `checkShape` throws put the plugin in a quarantine list with the
reason, served at `/admin/plugins` and sent to the owning team's channel. Jobs that need a
quarantined plugin fail fast with the same reason. Other jobs run.

Two isolation layers were considered and only one was built:

| Layer | Built | Why |
|-------|-------|-----|
| One plugin per `worker_threads` worker | yes, for 6 plugins with native SDK memory leaks | a leak kills the worker, not the host |
| `node:vm` contexts | no | the Node documentation states that `node:vm` is not a security mechanism, and it adds no fault isolation over a worker |
| Separate process per plugin | no, for internal plugins | needed only for untrusted code, where it is the minimum |

ShadowRealm, the TC39 proposal for an in-language isolated global, is at Stage 2.7, so it is not
an option a host can ship on.

---

## 5. Design Decisions & Tradeoffs

### Decision 1: drop the typed registry

| Option | Catches in production | Cost |
|--------|----------------------|------|
| Module-augmentation registry | 0 of 40 mutations | 2,900 lines of types, 23 casts, 41 s check |
| Runtime manifest and shape checks | 36 of 40 | about 380 lines of JavaScript, 9 ms at boot |
| Both | 36 of 40 | both costs |

The registry stayed in one place: the host's test helpers, where the 4 fixture plugins really
are compiled together with the host. It is 60 lines there, and it is honest about what it is.

### Decision 2: when the typed registry is the right design

The pattern is not wrong in general. It is wrong when plugins arrive after the build.

| Host shape | Plugins compiled with the host? | Typed registry works? | Example |
|------------|-------------------------------|-----------------------|---------|
| Config-time plugins | yes, imported in a config file | yes | Vite and Rollup plugins in `vite.config.ts` |
| Framework extensions | yes, imported by the application | yes | Fastify decorators via `declare module "fastify"` |
| Install-time plugins | no, installed by a deploy step | no | this export host |
| Runtime-loaded plugins | no, chosen by data or users | no | VS Code extensions, Figma plugins |

The test is one question: does `tsc` read the plugin's source or declarations when it checks the
code that calls the plugin? For a Vite config, yes, because the config imports the plugin. For
this host, no.

### Decision 3: JavaScript with JSDoc for the boundary package, TypeScript for the core

The core scheduler and warehouse reader stayed TypeScript. The 25-mutation core experiment showed
the checker earning its keep there (18 caught), and rewriting working code to save 2 catches would
be waste in the other direction. The boundary package became JavaScript with JSDoc because a `.ts`
version bought nothing measurable, and its readers are mostly JavaScript authors. Section 4.3 is
explicit that this was a tie broken by the audience.

### Decision 4: runtime validation library

The manifest uses Zod 4 because the host already depends on it and `z.prettifyError` gives the
quarantine message for free. Any Standard Schema validator would do. Plugin functions are checked
by hand (`typeof`, `.length`, `Symbol.asyncIterator`), because a schema library cannot describe
"returns an async iterable of this shape" without calling the function.

### Decision 5: what changes for untrusted plugins

If customers could upload plugins, every decision above gets stricter and none gets more typed.
The plugin runs in a separate process or a WebAssembly sandbox, talks to the host through
messages, and the host parses every message. Figma runs plugin logic in a sandbox and plugin UI
in an iframe for this reason. Types for authors still help, and the host still trusts none of them.

---

## 6. Real-World Implementations

**VS Code.** Extensions run in a separate extension host process. The API types are published as
`@types/vscode` (version 1.146.0), and an extension declares the editor versions it supports in
`engines.vscode`. The `vsce` packaging tool refuses to package an extension whose `@types/vscode`
version is newer than its `engines.vscode`, because the types would promise APIs that older
editors lack. Authors get types. The host gets a declared range and checks it.

**Figma.** Figma publishes `@figma/plugin-typings` (version 1.143.0) for plugin authors. Its 2019
engineering post "How to build a plugin system on the web and also sleep well at night" describes
running plugin code in a sandbox. After a vulnerability in the Realms shim it first used, Figma
moved to a JavaScript VM written in C and compiled to WebAssembly (QuickJS), with the plugin UI in
an iframe. The host and the plugin share types at authoring time and nothing at runtime.

**Obsidian.** The `obsidian` npm package (version 1.16.0) is the type definitions for Obsidian's
plugin API. Plugins are loaded by the app at runtime. Again: a published type package for authors,
runtime loading by the host.

**Vite and Rollup.** A Vite plugin is a function imported into `vite.config.ts`. The config file
is compiled with the plugin's declarations, so the `Plugin` type checks hook names and signatures
for real. This is the case where typing a plugin system works, and the reason is that the plugin is
inside the program.

**Fastify.** Fastify plugins extend the instance with decorators, and the TypeScript docs tell
authors to declare those decorators with `declare module "fastify"` merging. It works because the
application imports every plugin it registers, so the merged declarations are in the program.

**TC39 ShadowRealm.** The proposal for an isolated global object in the language is listed at
Stage 2.7 in `tc39/proposals`. A host that needs isolation uses workers, processes or a WebAssembly
VM.

---

## 7. Technologies & Tools

| Tool | Role | Relevance here |
|------|------|----------------|
| TypeScript | Checker for `.ts` and for JSDoc via `checkJs`, 7.0 | Checks the core and the kit, emits the kit's `.d.ts` |
| Node.js | Runtime, v24 | `import()` with file URLs, `worker_threads` for leaky plugins |
| Zod | Schema validator, 4.6.7 | Manifest parsing and readable rejection messages |
| semver | Version range library | `hostRange` checks at load |
| Vitest | Test runner with type tests | `expectTypeOf` for the kit's published types |
| VS Code | Editor | Reads the kit's `.d.ts` for JavaScript authors with no setup |
| Verdaccio | Private npm registry | Where the 140 plugins are published |

---

## 8. Operational Playbook

### Plugin rejected at load

1. Open `/admin/plugins`. Each quarantined plugin shows the step (manifest, range, shape) and the
   message.
2. A range rejection names both versions. The owning team either releases a build with a wider
   `hostRange`, after testing, or the platform team adds an adapter if a whole API version is
   affected.
3. A shape rejection names the missing export or function. The owning team runs
   `npx export-plugin-kit verify ./` locally, which runs the same loader.

### Releasing a new host API version

1. Add the new types to the kit and publish a minor version. Authors can adopt it with no host
   change.
2. Write the adapter from the previous API before the host stops accepting it.
3. Count plugins by API version (a startup metric). Remove an adapter only when its count has been
   0 for 30 days.
4. Bump `HOST_API`. Plugins whose `hostRange` excludes it go to quarantine on the next deploy, not
   at job time.

### Signals

| Signal | Alert |
|--------|-------|
| Quarantined plugins after deploy | any plugin used by a job in the last 7 days |
| `PluginContractError` at job time | any, it means a check moved too late |
| Plugins on the v2 adapter | trend only, drives the adapter removal date |
| Worker restarts per plugin | more than 3 an hour for one plugin |
| Cold start | above 1.5 s |

### Pre-deploy gate

The deploy pipeline runs the loader's `verify` mode over the exact `/opt/plugins` set it is about
to ship, before the host starts. In the first month it blocked 11 deploys, each one a plugin that
would have been quarantined at boot. Running the same code in CI and at boot means there is one
definition of "loadable".

---

## 9. Common Pitfalls & War Stories

### Pitfall 1: the registry that was only ever checked against fixtures

The typed registry's pull requests showed beautiful compile errors in review: wrong options, an
unknown plugin name, a missing field. Every one of those errors came from the 4 fixture plugins in
the host's test folder. Production called `run()` through two casts on a database string. The team
measured the effect of nine weeks of work as "no change in incidents" only after the mutation
experiment, and could have learned it on day one by asking which plugin sources `tsc` reads in the
production build.

### Pitfall 2: the cast after `import()`

```ts
// BROKEN: a fact about a file the compiler cannot open
const mod = (await import(path)) as { default: Plugin<unknown> };
await mod.default.write(rows, opts, ctx);
// TypeError: Cannot read properties of undefined (reading 'write')
```

Node exposes a CommonJS module's `module.exports` as the default export when ESM imports it. A
plugin compiled to CommonJS with `exports.default = plugin` therefore arrives with its plugin one
level deeper, under `default.default`. One written with only named exports has no `default`. The
cast accepted both.
The fix is `checkShape` in section 4.3: treat the import result as `unknown` and narrow it with
checks that throw a message naming the plugin.

### Pitfall 3: the v2 plugin that type-checked twice

`@acme/export-netsuite` compiled green against host API v2 in its own repository. The host
compiled green against API v3 in its own repository. On the first NetSuite job, `for await` over a
`Promise<void>` threw, and 1,900 nightly exports failed for one customer segment. Two green builds
against two different contracts prove nothing about each other. The fix was `hostRange` in the
manifest, checked at boot, plus the v2 adapter.

### Pitfall 4: `skipLibCheck` hid a broken kit release

Kit version 3.2.0 shipped a `.d.ts` that referenced a type it did not export. Author repositories
had `skipLibCheck: true`, so `tsc` stayed quiet, and `ctx` silently became `any` in 53 TypeScript
plugins for nine days. The type tests in section 4.4 now run against the packed tarball, and the
kit's CI runs `attw --pack` before publishing.

### Pitfall 5: the JSDoc that 7.0 stopped reading

Six JavaScript plugins used Closure-style annotations such as `@type {function(string): void}` and
`@enum`. After the platform team moved the kit's CI to TypeScript 7.0, `checkJs` reported errors
in those plugins' example files, because 7.0 reads JSDoc in the TypeScript dialect only. The fix
was mechanical (`(s: string) => void`, a string-literal union), and the kit's docs now show only the
tags 7.0 supports.

### Quantified impact

| Metric | Phase 1 typed host | Phase 2 final host |
|--------|-------------------|--------------------|
| Plugin-boundary mutations reaching production | 25 of 40 | 1 of 40 |
| Plugin-shape incidents per quarter | 3 | 0 in two quarters |
| Host source lines | 8,700 | 5,600, plus a 420-line generated `.d.ts` |
| Type-only lines in the host | 2,900 | 0 at the boundary, 310 in the core |
| Casts at the boundary | 23 | 1, after three checks |
| Host type-check time | 41 s | 9 s |
| Deploys blocked by the pre-deploy gate (first month) | n/a | 11, each a would-be quarantine |
| JavaScript author teams with editor types | 0 | 87 |
| Engineering time | 9 engineer-weeks | 2 engineer-weeks |

---

## 10. Capacity Planning

### Boot

```
manifest read + parse + range check = 140 x (0.13 + 0.06) ms   = about 27 ms
host core init                                                   = about 600 ms
budget                                                           = 2,000 ms
headroom                                                         = about 7,000 more plugins at boot
```

Plugin count is not the boot constraint while modules load lazily. If someone reintroduces eager
loading, 140 plugins cost 6.1 seconds and 1.9 GB, which is why the loader has no "preload all"
option.

### Memory

Median imported plugin: 2.8 MB RSS. Six plugins with native SDKs run in workers at about 60 to
140 MB each, recycled after 500 jobs. A typical day imports 38 plugins: about 410 MB for the host,
plus about 500 MB of workers at peak. A 2 GB container keeps 50% headroom.

### Adapter count

Each host API version that keeps an adapter adds a test matrix row. The rule from the playbook (an
adapter dies after 30 days at zero use) kept the count at 1 adapter through the period. Two live
adapters at once is the signal to slow down API releases.

### When the design must change

- **Untrusted plugins:** move every plugin into a separate process or a WebAssembly VM, parse every
  message, and expect 5 to 20 ms per call boundary instead of a function call. Section 5 notes that
  typing does not increase.
- **More than about 1,000 plugins:** move manifests into the registry's metadata so boot reads one
  index instead of 1,000 files.
- **Plugins chosen at build time:** if the product ever bundles a fixed plugin set into the host
  build, the typed registry becomes correct for that set. Decision 2's test question decides it.

---

## 11. Interview Discussion Points

**Q: Why did nine weeks of plugin typing catch zero production plugin bugs?**
**Short:** The plugins were installed after the host build, so no plugin source or declaration was in the program that tsc checked.

Module augmentation merges declarations only for code compiled together. In production, the host
was built from its own repository and the plugins arrived through a deploy step. `keyof
PluginRegistry` held 4 test fixtures, and the scheduler reached `run()` through casts on a database
string. The mutation experiment confirmed it: 0 of 40 plugin mutations failed `tsc`, in the typed
host and in the untyped one.

**Q: What is the one question that decides whether typing a plugin system works?**
**Short:** Ask whether tsc reads the plugin's source or declarations when it checks the code that calls the plugin.

For a Vite config, the config file imports the plugin, so its types are checked for real. For
Fastify, the application imports each plugin it registers. For a host that installs plugins at
deploy time or loads them from data, the answer is no, and per-plugin types are claims about files
the compiler cannot open. Answer this before writing any type-level registry.

**Q: What does `import()` with a computed path return, and what should you do with it?**
**Short:** It is typed Promise of any, so treat the result as unknown and narrow it with runtime checks that throw a message naming the plugin.

`as { default: Plugin }` after a dynamic import states a fact about a file the compiler never sees.
CommonJS plugins, named-export plugins and plugins built for an older API all pass the cast. Check
for the default export, check that `write` is a function, check its arity, and keep exactly one cast
at the end of those checks.

**Q: Why did the typed host still score better than the JavaScript host on load-time checks?**
**Short:** Engineers wrote runtime guards beside the casts because they distrusted them, and those guards, not the types, caught the extra bugs.

The typed host caught 9 mutations at load, the original JavaScript host 4. Every one of the 5 extra
catches came from a `typeof` guard written next to a cast. The type-level code produced no runtime
behaviour and caught nothing. The lesson for a review: count the checks that execute, not the types
that compile.

**Q: Where does TypeScript still pay in this design?**
**Short:** In the author kit's published types, which sit inside each author's program, and in the host core, where the checker caught 18 of 25 mutations.

A plugin author imports the kit, so `definePlugin` checks the author's plugin against the v3 API at
the author's compile time. JavaScript authors get the same types through the editor. The host's own
scheduler and reader are ordinary code where the checker works as designed. The boundary between
host and plugins is the one place it cannot work.

**Q: Why write the boundary in JavaScript with JSDoc instead of TypeScript with `unknown`?**
**Short:** The two versions measured the same, so the tie went to the readers: most plugin authors write JavaScript and debug into the loader.

Both versions had the same checks, the same single cast, and lengths within 4%. Neither caught a
plugin bug through the checker. The kit ships as source into JavaScript teams' development setups,
and those authors step through the loader when a plugin is rejected. `checkJs` still checks the
file and emits its `.d.ts`. A team of TypeScript authors could pick `.ts` with no loss.

**Q: How do you handle a plugin built against an older host API?**
**Short:** Declare a semver hostRange in the manifest, check it at boot, and wrap supported old versions in an explicit adapter instead of hoping types line up.

Two green builds against two different API versions prove nothing about each other, because types
erase. The manifest range turns that skew into a load-time rejection with both versions in the
message. An adapter makes old plugins work deliberately and gives a metric for when to remove it.
VS Code does the same with `engines.vscode`.

**Q: Why not use `node:vm` to isolate plugins?**
**Short:** The Node documentation says node:vm is not a security mechanism, and it gives no fault isolation that a worker does not give better.

A vm context shares the process, so a plugin that leaks memory or blocks the event loop still takes
the host down. Workers give fault isolation for leaky SDKs. Untrusted code needs a separate process
or a WebAssembly VM, as Figma uses. ShadowRealm is at Stage 2.7 and cannot be relied on.

**Q: How do you test a published type surface like the author kit?**
**Short:** Type tests with expectTypeOf and ts-expect-error, run against the packed tarball, plus attw before publish.

The kit's types are a product other teams compile against. `expectTypeOf(p.write).returns` pins the
contract, and `@ts-expect-error` pins what must stay rejected. Running against the packed tarball
caught a release whose `.d.ts` referenced a type it did not export, which `skipLibCheck` in author
repositories had hidden for nine days.

**Q: What would change if customers could upload plugins?**
**Short:** Isolation and validation get stricter, a process or WebAssembly boundary with parsed messages, and the typing gets no stronger at all.

Untrusted code cannot share the host's process. Every call becomes a message, and every message
from the plugin is parsed as untrusted input. Authors would still get a typed SDK. The host would
still trust none of it. That is the same split as the internal design, with a harder wall.

**Q: How would you argue against a typed plugin registry in a design review without a nine-week experiment?**
**Short:** Ask which plugin files tsc reads in the production build, then propose a small mutation test, which settles it in a day.

If the answer is "none", every per-plugin type is checked against test fixtures only, and the
proposal is a cost with no production benefit. A dozen injected plugin bugs run through the real
build and the real loader give a number instead of an opinion. Offer the alternative in the same
review: runtime manifest and shape checks plus a typed author kit.

---

### Cross-references

- [TypeScript Patterns and Antipatterns](../typescript_patterns_and_antipatterns/typescript_patterns_and_antipatterns.md): the "TypeScript is sometimes the wrong tool" claim this study measures
- [Declaration Files and Library Authoring](../declaration_files_and_library_authoring/declaration_files_and_library_authoring.md): module augmentation, and why it needs one program
- [Runtime Validation and Parse, Don't Validate](../runtime_validation_and_parse_dont_validate/runtime_validation_and_parse_dont_validate.md): `unknown` plus a parse at the trust boundary
- [Modules, Resolution and Package Exports](../modules_resolution_and_package_exports/modules_resolution_and_package_exports.md): what a CommonJS module looks like from `import()`
- [Testing Typed Code](../testing_typed_code/testing_typed_code.md): `expectTypeOf` for the author kit
- [TypeScript at Runtime: Node, Deno, Bun](../typescript_at_runtime_node_deno_bun/typescript_at_runtime_node_deno_bun.md): what runs directly and what needs a build
- [Design a Plugin System (Python)](../../python/case_studies/design_a_plugin_system.md): the same discovery and loading problem with entry points
