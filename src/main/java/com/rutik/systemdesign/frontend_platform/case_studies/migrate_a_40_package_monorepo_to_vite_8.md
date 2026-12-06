# Migrate a 40-Package Monorepo to Vite 8

> A bundler migration looks like a config diff, and the diff is the easy part. The project is the schedule around it: which packages move first, how you prove the new output matches the old one, what you do when a plugin gap appears after the decision is made, how you keep the CI cache honest while two build tools write artifacts, when you roll back, and which package you agree to leave behind.

> **Version anchor (2026-12-06).** **Vite 8.0** shipped on **2026-03-12**, and the current line is **8.4.x**. It requires **Node.js 20.19+ or 22.12+**. Vite 8 uses **Rolldown** as its single bundler for the dependency optimizer and the production build, **Oxc** for JavaScript transforms and minification, and **Lightning CSS** (now a regular dependency) for CSS minification. A compatibility layer converts the `esbuild` option to `oxc` and `build.rollupOptions` to `build.rolldownOptions`, and both old names are deprecated. `optimizeDeps.esbuildOptions` is converted to `optimizeDeps.rolldownOptions`, with **partial** support for esbuild plugins. The **object form of `output.manualChunks` is removed** and the function form is deprecated in favor of Rolldown's `codeSplitting`. `build.commonjsOptions` is a **no-op**. The `default` import from a CommonJS module now follows one consistent rule, with `legacy.inconsistentCjsInterop: true` as a deprecated escape hatch. `resolve.alias[].customResolver` is deprecated in favor of a plugin with a `resolveId` hook and `enforce: "pre"`. For large projects the Vite team recommends a **gradual path**: Vite 7, then the `rolldown-vite` package, then Vite 8. **Turborepo 2.11** runs tasks in **Strict Environment Mode** by default, and `passThroughEnv` values do **not** contribute to the cache key.

> **This case study is an illustrative composite.** The Vite 8 migration rules, the Turborepo cache semantics and the code are exact. The company, its 40 packages, its schedule and its measured numbers are constructed so that each migration problem appears once, in the order it usually appears.

**Key insight:** Treat the migration as a strangler, not a cutover. Both bundlers build every migrated package in CI, an edge rule sends a growing share of real traffic to the new output, and a parity check compares module inventories, not total bytes. Expect the gaps to show up in week three, after the decision, and budget for them at the start. Keep the rollback a routing change, not a rebuild. Decide early which package will not migrate, and give it an owner and a deletion date instead of letting it block the finish.

---

## Intuition

[Modules, Bundling and the Build Pipeline](../modules_bundling_and_the_build_pipeline/modules_bundling_and_the_build_pipeline.md) teaches the destination: ESM, tree-shaking, code splitting, Vite 8 on Rolldown, the dev server and source maps. It says nothing about the journey. This study is the journey for one organization:

- **40 packages** in one pnpm workspace with Turborepo: 6 apps and 34 libraries.
- **Starting tools:** 4 apps on webpack 5 with `babel-loader`, 2 apps and 1 library on Vite 7, and 31 libraries built with `tsc` or Rollup 4.
- **85 front-end engineers** across 9 teams, all of whom run the dev server daily.
- **The pain:** main-app dev server cold start 94 s, HMR p50 4.1 s, production build 9 min 40 s on CI, full CI p50 31 min.

The decision to move to Vite 8 was easy to make. The work was in four places that a config diff does not show:

1. **Sequencing.** Libraries before apps, leaves before roots, and each app through a period where both bundlers build it and real traffic picks one of the outputs.
2. **Proof.** A parity check that compares which modules each entry ships, not only how many bytes, and a chunk-hash check that shows a one-line change does not invalidate every cached asset.
3. **Gaps.** Plugins and config shapes that do not move cleanly, found in week three when the first app with real build plugins migrated.
4. **The end state.** One app stays on webpack, on purpose, with a fence around it.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    inv(["Inventory<br/>40 packages"]) --> leaf(["Leaf libraries<br/>first"])
    leaf --> dual(["Dual build<br/>per app"])
    dual --> parity(["Parity check<br/>modules + hashes"])
    parity --> canary(["Edge canary<br/>1% to 100%"])
    canary --> retire(["Remove webpack<br/>config"])
    canary -.->|"trigger"| back(["Rollback<br/>routing flip"])
    retire --> fence(["One package<br/>fenced on webpack"])

    class inv,leaf io
    class dual,parity mathOp
    class canary req
    class retire train
    class back lossN
    class fence frozen
```

---

## 1. Requirements Clarification

**Questions to ask, and the answers this design commits to:**

- *What is the goal in numbers?* Main-app dev server cold start under 10 s, HMR p50 under 500 ms, production build under 3 min, full CI p50 under 20 min. A migration with no target number cannot be called done.
- *Is a big-bang cutover acceptable?* No. The main app takes about 40,000 orders a day. Every app migrates behind a traffic split with an instant rollback.
- *How long may two build tools coexist?* Per app, at most 4 weeks from first dual build to webpack removal. Across the repo, the project has a 14-week schedule. Dual builds that never end are the most common way these projects fail.
- *Must every package migrate?* No. A package may stay on its old tool if it has an owner, a written reason and a deletion or migration date, and if it shares no build plugins with migrated packages.
- *Does the output have to be byte-identical?* No. It has to be **behaviorally** equivalent: the same modules in each entry (with listed, reviewed exceptions), the same CSS, the same public assets, no duplicated packages, and Core Web Vitals and error rates no worse at p75 in the canary.
- *Who can stop the migration?* Any app owner can roll their app back without asking. Only the migration lead can pause the whole project.

### Functional requirements

- Build each migrated package with both webpack and Vite 8 in CI until its cutover is complete.
- Serve either build to a configurable share of production traffic per app, by edge routing, with sticky assignment per user.
- Compare the two builds automatically: module inventory per entry, CSS per entry, duplicate packages, public assets and chunk-hash stability.
- Keep Turborepo cache hits correct while two tools produce different artifacts for the same source.
- Roll back any app in under 5 minutes, with no rebuild.

### Non-functional requirements

- No customer-visible incident caused by the migration. Canary error rate within 0.1 percentage points of the control cohort.
- Phone p75 LCP, INP and CLS in the canary no worse than control by more than 5%.
- CI time during the dual-build period no more than 25% above the starting baseline.
- Developer workflow disruption: no more than one day per team spent on migration chores outside their own packages.

### Out of scope

- Bundler internals, tree-shaking rules and code-splitting strategy. See [Modules, Bundling and the Build Pipeline](../modules_bundling_and_the_build_pipeline/modules_bundling_and_the_build_pipeline.md).
- Workspace resolution, lockfiles and duplicate dependencies as a topic. See [Package Management and Supply Chain](../package_management_and_supply_chain/package_management_and_supply_chain.md).
- Moving tests from Jest to Vitest. It was done as a separate project after this one, and running both projects together would have doubled the number of possible causes for each failure.
- Moving lint to a new tool. See [Linting, Formatting and Code Quality](../linting_formatting_and_code_quality/linting_formatting_and_code_quality.md).

### Assumptions

| Assumption | Value |
|------------|-------|
| Hosting | static assets on a CDN, HTML from an edge function that can route per cookie |
| Deploy model | immutable hashed assets, atomic HTML switch, old assets kept 30 days |
| CI | GitHub Actions, 16-core runners for builds, Turborepo remote cache |
| Package manager | pnpm workspace, one lockfile |
| Team for the migration | 3 engineers from the Platform team for 14 weeks, plus one day per product team |

### The Node.js floor

Vite 8 needs Node.js 20.19+ or 22.12+, the versions that can `require()` an ES module without a flag, which lets Vite ship as ESM only. Two CI images and one deploy container were still on Node 20.11. The team moved every image to Node 24 LTS in week 0, as a separate change with its own rollback, before any package changed bundler. Upgrading Node in the same pull request as the bundler would have mixed two causes for every failure. How `require(esm)` works and why it matters for tooling is covered in [The Node and Edge Runtimes](../the_node_and_edge_runtimes/the_node_and_edge_runtimes.md).

---

## 2. Scale Estimation

### The package graph

| Kind | Count | Starting build tool | Target |
|------|-------|---------------------|--------|
| Customer web app (`apps/web`) | 1 | webpack 5 + Babel | Vite 8 |
| Admin console (`apps/admin`) | 1 | webpack 5 + Babel | Vite 8 |
| Embeddable checkout widget (`apps/widget`) | 1 | webpack 5, UMD output | Vite 8 library mode |
| Legacy reports (`apps/reports`) | 1 | webpack 5, custom loaders | **stays on webpack** (§4.6) |
| Marketing site, docs | 2 | Vite 7 | Vite 8 through `rolldown-vite` |
| Design system | 1 | Vite 7 library mode | Vite 8 through `rolldown-vite` |
| Libraries | 33 | `tsc` (24) or Rollup 4 (9) | `tsc` stays for 24, Vite 8 library mode for 9 |
| **Total** | **40** | | **39 on the target, 1 fenced** |

Twenty-four libraries ship plain ESM with type declarations and have no reason to bundle. They keep `tsc`. Migrating them would have added risk for no gain, and the project counted them as done on day one. That leaves 15 packages that actually change build tool.

The dependency graph sets the order. A library must build with the new tool before any app that bundles it moves, because an app's dual build must consume the same library output in both arms, or a parity difference cannot be pinned on the bundler.

### Build and dev-server times, before

| Measure | Value |
|---------|-------|
| `apps/web` modules in the production graph | about 11,800 |
| `apps/web` dev server cold start | 94 s |
| `apps/web` HMR p50 / p90 | 4.1 s / 8.2 s |
| `apps/web` production build on a 16-core runner | 9 min 40 s |
| Full CI pipeline p50 | 31 min |
| Turborepo remote cache hit rate on PRs | 71% |
| Dev server starts per engineer per day | about 6 |

### What the slowness cost

Waiting time per engineer per day: 6 cold starts x 94 s, plus about 120 HMR updates x 4.1 s, is about 9.4 + 8.2 = **17.6 minutes**. Across 85 engineers that is about 25 engineer-hours a day, or roughly 3 full-time engineers spent waiting. The migration team was 3 engineers for 14 weeks. At the target numbers (6 s cold start, 300 ms HMR) the wait falls to about 1.2 minutes a day per engineer, so the project repays its staffing cost in about 15 weeks after cutover, before any CI savings.

### CI cost of the dual-build period

| Item | Before | During dual build | After |
|------|--------|-------------------|-------|
| `apps/web` build | 9 min 40 s | 9 min 40 s (webpack) + 2 min 10 s (Vite 8), parallel | 2 min 10 s |
| Parity check | none | about 90 s | none |
| Wall clock for the build stage | 9 min 40 s | about 11 min | 2 min 10 s |
| Runner minutes for the build stage | 9.7 | 13.3 | 2.2 |

The dual build adds about 37% runner minutes to the build stage of one app, and less to the full pipeline because tests and lint do not change. Across all apps the pipeline cost peaked at about 18% above baseline in week 8, inside the 25% requirement.

### Pipeline time across the project

```mermaid
xychart-beta
    title "Full CI pipeline p50 by project week (minutes)"
    x-axis ["W0", "W2", "W3", "W4", "W6", "W8", "W10", "W12", "W14"]
    y-axis "minutes" 0 --> 50
    line [31, 41, 44, 34, 33, 36, 30, 21, 17]
```

The peak at weeks 2 to 3 came from lockfile churn, not from the dual build (§4.4). The second, smaller rise at week 8 was the dual build of `apps/web` at its most expensive. The drop after week 10 came from removing webpack from the two largest apps.

### The rollback window

Old hashed assets stay on the CDN for 30 days. The edge routes HTML by cookie. A rollback is a change to one edge config value, which propagates in under 60 seconds on the CDN in use. Both builds of the current commit are always deployed, so the rollback never waits for a build.

---

## 3. High-Level Architecture

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph CI["CI per commit"]
        src(["Source<br/>+ libs"]) --> wp(["build:webpack<br/>dist-webpack/"])
        src --> vt(["build:vite<br/>dist-vite/"])
        wp --> par(["Parity check<br/>inventory diff"])
        vt --> par
    end
    subgraph CDN["CDN"]
        a1(["webpack assets<br/>immutable"])
        a2(["Vite assets<br/>immutable"])
    end
    par --> a1
    par --> a2
    edge(["Edge function<br/>cookie split"]) --> h1(["HTML<br/>webpack arm"])
    edge --> h2(["HTML<br/>Vite arm"])
    h1 -.-> a1
    h2 -.-> a2
    h1 --> rum(["RUM + errors<br/>tagged by arm"])
    h2 --> rum
    rum --> gate(["Canary gate<br/>triggers"])
    gate -.->|"rollback"| edge

    class src io
    class wp frozen
    class vt train
    class par,gate mathOp
    class a1,a2 base
    class edge,h1,h2 req
    class rum io
```

### Component inventory

| Component | Owner | Job |
|-----------|-------|-----|
| `build:webpack` and `build:vite` Turborepo tasks | Platform | separate tasks, separate output folders, separate cache keys |
| Inventory adapters | Platform | turn webpack stats and the Rolldown bundle into one common JSON shape |
| Parity check | Platform | diff module inventories per entry, CSS, duplicate packages, public assets |
| Hash stability check | Platform | rebuild with one changed leaf module and count changed chunk names |
| Edge split | Platform | assign a sticky arm per user, by cookie, with a percentage per app |
| Arm tagging | Platform | every RUM beacon and error event carries `build_tool` and the release id |
| Canary gate | Platform, app owner can override | compares arms on error rate, chunk-load failures and Core Web Vitals |
| Migration tracker | migration lead | one row per package: state, owner, blockers, target week |

### Per-app states

```mermaid
stateDiagram-v2
    direction LR
    [*] --> Inventory
    Inventory --> DualBuild: libraries ready
    DualBuild --> Parity: both arms build
    Parity --> Canary: diff reviewed
    Canary --> Full: gate green at 50%
    Canary --> DualBuild: rollback
    Full --> Retired: 2 weeks at 100%
    Retired --> [*]
```

An app moves forward one state at a time, and only the canary gate can move it from Canary to Full. A rollback always lands in DualBuild, where both builds still run, so a fix can be tested and the app can return to Canary without starting over.

---

## 4. Component Deep Dives

### 4.1 Strangler sequencing with dual builds side by side

The schedule followed the dependency graph from the leaves:

| Weeks | Packages | Why this order |
|-------|----------|----------------|
| 0 to 1 | inventory, parity tooling, edge split | the proof tools must exist before the first package moves |
| 2 to 3 | 9 Rollup libraries to Vite 8 library mode | leaves have no consumers inside an app arm yet, and their output is easy to diff |
| 3 to 4 | design system, marketing site, docs: Vite 7 to `rolldown-vite`, then Vite 8 | the gradual path isolates Rolldown problems from other Vite 8 changes |
| 4 to 7 | `apps/admin` dual build and canary | internal users, about 900 a day, tolerant of a rollback |
| 6 to 10 | `apps/web` dual build and canary | the revenue app, after admin has shaken out the shared problems |
| 9 to 11 | `apps/widget` library mode with UMD output | runs on partner pages, so it needs the longest canary per partner |
| 12 to 14 | remove webpack configs, fence `apps/reports` | |

The `rolldown-vite` step is cheap insurance. It swaps the bundler under a Vite 7 config, so a failure in that step is a Rolldown problem, and a failure in the next step is a Vite 8 problem. For the three packages already on Vite 7 it took one afternoon each, and it found the design system's one Rolldown-specific build failure, a circular import that Rollup had tolerated in a different order, before any app depended on the new output.

For the webpack apps, the dual build is two Turborepo tasks that read the same source and write different folders:

```json
{
  "tasks": {
    "build:webpack": {
      "dependsOn": ["^build"],
      "inputs": ["$TURBO_DEFAULT$", "webpack.config.js", "babel.config.json"],
      "outputs": ["dist-webpack/**"],
      "env": ["PUBLIC_API_URL", "RELEASE_ID"]
    },
    "build:vite": {
      "dependsOn": ["^build"],
      "inputs": ["$TURBO_DEFAULT$", "vite.config.ts"],
      "outputs": ["dist-vite/**"],
      "env": ["PUBLIC_API_URL", "RELEASE_ID"]
    },
    "parity": {
      "dependsOn": ["build:webpack", "build:vite"],
      "inputs": ["dist-webpack/inventory.json", "dist-vite/inventory.json"],
      "outputs": ["parity-report.json"]
    }
  }
}
```

Each app's HTML template is built twice, once per arm, and both are deployed. The edge function picks one per request. The assignment is sticky per user through a cookie, because a user who switches arms in the middle of a session loads a mix of chunks from two asset graphs, and a lazy route from one arm cannot run against a runtime from the other.

```js
// edge/route-build.js - runs in the edge function before the HTML response
const SHARE = { web: 0.10, admin: 1.0, widget: 0.0 }; // edited by the canary gate

export function pickArm(app, cookieValue, userId) {
  if (cookieValue === "vite" || cookieValue === "webpack") return cookieValue; // sticky
  const bucket = hash32(`${app}:${userId}`) % 10000;
  return bucket < SHARE[app] * 10000 ? "vite" : "webpack";
}

function hash32(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
```

Hashing on a stable user id (or an anonymous id cookie) rather than calling `Math.random()` means raising the share from 10% to 50% only adds users to the Vite arm. Nobody who was already on Vite moves back, so the canary cohorts stay comparable from one step to the next.

### 4.2 Proving parity: inventory diff and chunk-hash stability

The first parity check compared total bytes per entry. It reported the Vite build of `apps/admin` as 6% smaller and green, and the canary went to 10% of admin users. Within an hour, error reports showed that the date-picker on the scheduling page had no styles.

```js
// BROKEN: compares total bytes per entry. A 6% smaller build "passes",
// even though a side-effect CSS import was dropped and a polyfill went missing.
function parityBroken(a, b) {
  const total = (inv) => inv.entries.reduce((n, e) => n + e.bytes, 0);
  return Math.abs(total(a) - total(b)) / total(a) < 0.10;
}
```

The cause was a library whose `package.json` declared `"sideEffects": false` while one of its modules imported a CSS file for its side effect. webpack had kept the import because of a loader rule in the old config. Rolldown honored the declaration and removed it. The byte total went down, which looked like an improvement. The fixed check compares what ships, module by module:

```js
// parity.mjs - run with: node parity.mjs
// FIX: compare module inventories per entry, CSS per entry, and duplicate packages.
// Both builds emit inventory.json in this shape through small adapters (webpack stats,
// a Vite plugin with generateBundle). Allowed differences are listed and reviewed.

export function packageOf(id) {
  const m = id.match(/node_modules\/(?:\.pnpm\/[^/]+\/node_modules\/)?((?:@[^/]+\/)?[^/]+)/);
  return m ? m[1] : "workspace";
}

export function diffInventories(webpackInv, viteInv, allow = {}) {
  const findings = [];
  for (const entry of Object.keys(webpackInv.entries)) {
    const a = webpackInv.entries[entry];
    const b = viteInv.entries[entry];
    if (!b) { findings.push({ entry, kind: "missing-entry" }); continue; }

    const onlyA = a.modules.filter((m) => !b.modules.includes(m));
    const onlyB = b.modules.filter((m) => !a.modules.includes(m));
    for (const m of onlyA) if (!allow.dropped?.some((re) => re.test(m))) findings.push({ entry, kind: "dropped", module: m });
    for (const m of onlyB) if (!allow.added?.some((re) => re.test(m))) findings.push({ entry, kind: "added", module: m });

    const cssA = new Set(a.css.map((c) => c.source));
    for (const c of b.css) cssA.delete(c.source);
    for (const src of cssA) findings.push({ entry, kind: "css-missing", module: src });

    const versions = new Map();
    for (const m of b.resolved) {
      const key = packageOf(m.id);
      versions.set(key, new Set([...(versions.get(key) ?? []), m.version]));
    }
    for (const [pkg, v] of versions) if (pkg !== "workspace" && v.size > 1) findings.push({ entry, kind: "duplicate", module: `${pkg}@${[...v].join(",")}` });
  }
  return findings;
}

// Demo with the admin incident: the date-picker CSS is missing in the Vite arm.
const webpackInv = { entries: { scheduling: {
  modules: ["src/scheduling/page.tsx", "node_modules/date-kit/dist/picker.js", "node_modules/date-kit/dist/picker.css", "node_modules/core-js/modules/es.array.at.js"],
  css: [{ source: "node_modules/date-kit/dist/picker.css" }],
  resolved: [{ id: "node_modules/react/index.js", version: "19.2.1" }],
} } };
const viteInv = { entries: { scheduling: {
  modules: ["src/scheduling/page.tsx", "node_modules/date-kit/dist/picker.js"],
  css: [],
  resolved: [{ id: "node_modules/react/index.js", version: "19.2.1" }],
} } };

const findings = diffInventories(webpackInv, viteInv, { dropped: [/core-js\//] });
console.table(findings);
console.assert(findings.some((f) => f.kind === "css-missing"), "must catch the dropped side-effect CSS");
console.assert(!findings.some((f) => f.module?.includes("core-js")), "core-js removal is an allowed, reviewed difference");
```

The allowlist is where the review happens. Removing `core-js` polyfills was a deliberate change, because the Vite arm targets the browsers in the support matrix and no longer needs them, so the team added a pattern for it in a reviewed pull request. Every other difference fails the check until someone adds an explained exception.

The Vite side of the inventory is a small plugin that runs in `generateBundle`:

```ts
// tools/inventory-plugin.ts - Vite 8 plugin, writes dist-vite/inventory.json
import type { Plugin } from "vite";

export function inventory(): Plugin {
  return {
    name: "inventory",
    apply: "build",
    generateBundle(_options, bundle) {
      const entries: Record<string, { modules: string[]; css: { source: string }[]; bytes: number }> = {};
      for (const out of Object.values(bundle)) {
        if (out.type !== "chunk" || !out.isEntry) continue;
        entries[out.name] = {
          modules: out.moduleIds.map((id) => id.replace(process.cwd() + "/", "")),
          css: out.moduleIds.filter((id) => id.endsWith(".css")).map((source) => ({ source })),
          bytes: out.code.length,
        };
      }
      this.emitFile({ type: "asset", fileName: "inventory.json", source: JSON.stringify({ entries }, null, 2) });
    },
  };
}
```

The webpack side reads the stats file that `webpack --json` writes. Initial chunks belong to the entry that names them, and their modules give the inventory:

```js
// tools/webpack-inventory.mjs - run with: node tools/webpack-inventory.mjs dist-webpack/stats.json
import { readFile, writeFile } from "node:fs/promises";

const stats = JSON.parse(await readFile(process.argv[2], "utf8"));
const entries = {};
for (const chunk of stats.chunks.filter((c) => c.initial)) {
  for (const name of chunk.names) {
    const e = (entries[name] ??= { modules: [], css: [], bytes: 0 });
    for (const m of chunk.modules ?? []) {
      const id = m.name.replace(/^\.\//, "").replace(/ \+ \d+ modules$/, "");
      e.modules.push(id);
      if (id.endsWith(".css")) e.css.push({ source: id });
      e.bytes += m.size;
    }
  }
}
await writeFile("dist-webpack/inventory.json", JSON.stringify({ entries }, null, 2));
```

Concatenated modules appear in webpack stats with a `+ N modules` suffix, which the adapter strips, and the stats must be generated with chunk modules enabled. Both adapters normalize paths relative to the package root so that the two inventories use the same module ids.

The real plugin also walks each entry's static `imports` so that shared chunks count toward every entry that loads them, and it reads package versions from the resolved `package.json` for the duplicate check. The webpack adapter does the same from `stats.json` with `chunks` and `modules` enabled.

**Chunk-hash stability** is the second half of parity. With content-hashed file names, a one-line change in a leaf module should change the name of the chunk that contains it, the chunks that import it by name, and the HTML. It should not rename unrelated vendor chunks, because every renamed file is a cache miss for every returning user. [Frontend Delivery and Observability](../frontend_delivery_and_observability/frontend_delivery_and_observability.md) explains why immutable hashed assets make this the main lever on second-visit performance.

The check builds twice, with one comment added to a leaf module in the second build, and counts renamed files:

| Arm | Chunks | Renamed after a one-line leaf change | Renamed vendor chunks |
|-----|--------|--------------------------------------|-----------------------|
| webpack, `contenthash`, no `moduleIds: 'deterministic'` override | 214 | 31 | 4 |
| Vite 8 first config, function-form `manualChunks` | 188 | 46 | 9 |
| Vite 8 with `codeSplitting` groups and a stable vendor group | 172 | 7 | 0 |

The first Vite configuration renamed 46 files for a one-line change, because the function-form `manualChunks` put a frequently edited shared utility into the vendor chunk, so every change to it renamed the 380 KB vendor file. Moving to `codeSplitting` groups with an explicit vendor test fixed it (§4.3).

### 4.3 The plugin-API gaps found in week three

The decision to adopt Vite 8 was made in week 0 on the strength of a spike that migrated `apps/admin` in two days. The spike skipped the custom build plugins. In week three, `apps/web` started its dual build, and five gaps appeared in four days:

| Gap | Where it hit | Fix | Time |
|-----|--------------|-----|------|
| Object-form `manualChunks` is removed | `apps/web` vendor split | rewrite as `codeSplitting` groups | 1 day |
| `require.context` over 300 locale files | i18n loader in `apps/web` | `import.meta.glob("./locales/*.json")` | 1 day |
| `resolve.alias[].customResolver` deprecated | brand-theme resolver | plugin with `resolveId` and `enforce: "pre"` | half a day |
| `build.commonjsOptions` is a no-op | a CommonJS charting library with mixed ESM | rely on Rolldown's built-in CJS handling, fix one default import | 1 day |
| An esbuild plugin in `optimizeDeps.esbuildOptions.plugins` | SVG-to-component transform in dev | Vite plugin with a `transform` hook, used in dev and build | 2 days |

The `manualChunks` rewrite:

```js
// vite.config.ts (excerpt). Vite 8 removed the object form of manualChunks.
// Before: build.rollupOptions.output.manualChunks = { vendor: ["react", "react-dom", "@tanstack/query"] }
export default {
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: "react", test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
            // vendor excludes the react packages, so no module matches two groups
            { name: "vendor", test: /node_modules[\\/](?!(react|react-dom|scheduler)[\\/])/ },
          ],
        },
      },
    },
  },
};
```

The CommonJS change was the one that reached the canary. Vite 8 resolves a `default` import from a CommonJS module with one rule: the default is `module.exports` when the importer is `.mjs` or `.mts`, when the importer's nearest `package.json` has `"type": "module"`, or when the CommonJS module does not set `__esModule: true`. Otherwise the default is `module.exports.default`. The charting library set `__esModule: true` but had no `default` export, and the design system's chart wrapper imported it as a default:

```js
// BROKEN under Vite 8: the CJS module sets __esModule: true and exports no "default",
// and design-system has no "type": "module", so Chart is undefined at runtime.
import Chart from "legacy-charts";
const chart = new Chart(el, config); // TypeError: Chart is not a constructor
```

```js
// FIX: import the named export the library actually provides.
import { Chart } from "legacy-charts";
const chart = new Chart(el, config);
```

`legacy.inconsistentCjsInterop: true` would have restored the old behavior in one line, and the team used it for three days while the fix was reviewed. It is deprecated, and leaving it on hides the next library with the same problem, so a lint rule now fails the build if the flag is present in any config.

**The lesson about the decision.** None of the five gaps was a reason to reverse the choice of Vite 8. Together they cost 5.5 engineer-days that the plan did not have. The schedule survived because it held 20% contingency in each phase. A migration plan with no contingency treats the spike as proof, and a spike that skips the hard plugins proves only that the easy parts are easy.

### 4.4 CI cache invalidation during cutover

Turborepo caches a task by hashing its inputs: files, declared environment variables, the lockfile and the root `package.json`. During the cutover two things threatened the cache.

**Lockfile churn.** The root lockfile is part of Turborepo's global hash, so every change to it misses the cache for every task in the repo. In weeks 2 to 4 the team bumped Vite and plugin versions almost daily while fixing gaps, and the PR cache hit rate fell from 71% to 23%. CI p50 rose from 31 to 44 minutes, which breached the 25% requirement. The fix was procedural: version bumps were batched into one pull request on Mondays, and gap fixes used the versions already in the lockfile. The hit rate recovered to 68% the following week.

**One environment variable that should have split the cache.** Early in the project, a single `build` task chose the bundler from an environment variable:

```json
{
  "tasks": {
    "build": {
      "outputs": ["dist/**"],
      "passThroughEnv": ["BUILD_TOOL"]
    }
  }
}
```

`passThroughEnv` makes `BUILD_TOOL` available to the script in Strict Environment Mode, but values in `passThroughEnv` do not contribute to the cache key. A CI job with `BUILD_TOOL=vite` hit the cache entry written by a job with `BUILD_TOOL=webpack` for the same source, restored `dist/` from webpack, and deployed it as the Vite arm. The canary dashboard showed identical metrics in both arms for two days before anyone noticed that both arms served the same bytes.

The fix is the shape already shown in §4.1: two tasks with separate output folders, and every variable that changes the output declared in `env`, which does contribute to the hash. Two checks keep it that way:

- The parity task fails if the two inventories are identical. During a migration, identical output means the arms are not independent.
- The deploy step writes the `build_tool` and the release id into a `<meta>` tag in each HTML file, and a smoke test reads it from production for each arm after every deploy.

A third effect was expected and did not need a fix: the first Vite build of each package was a cache miss by definition. Warming the remote cache with a nightly `turbo run build:vite` on `main` meant that PR builds after week 3 mostly hit the cache for libraries.

### 4.5 The rollback plan and its trigger

Every canary step had a written trigger. The gate compared the Vite arm against the webpack arm over the same hours, never against last week, because traffic mix changes by day and hour.

| Signal | Trigger for automatic rollback | Window |
|--------|-------------------------------|--------|
| JavaScript error rate per page view | Vite arm above webpack arm by 0.2 percentage points | 30 min, minimum 5,000 page views per arm |
| Chunk-load failures (`Failed to fetch dynamically imported module`) | any increase above 2x the webpack arm | 30 min |
| Checkout completion rate (`apps/web` only) | Vite arm below webpack arm by more than 1% relative | 2 hours, minimum 2,000 checkout starts per arm |
| Phone p75 INP or LCP | Vite arm worse by more than 5% | 24 hours |
| Parity check on the deployed commit | any unreviewed finding | per deploy |

The canary steps for `apps/web` were 1%, 10%, 25%, 50% and 100%, with at least 24 hours at each step and a full weekday at 50%. The gate could roll back on its own. Raising the share always needed the app owner's approval.

The rollback itself:

1. The gate (or a human) sets the app's share to 0 in the edge config.
2. New sessions get the webpack arm within 60 seconds. Existing Vite-arm users keep their cookie until it expires at the end of the session, which is safe because their assets stay on the CDN for 30 days.
3. The app's state returns to DualBuild, and the migration tracker records the trigger and the cause.

`apps/web` rolled back once, at 10%, when the chunk-load failure rate in the Vite arm reached 3.1 times the webpack arm. The Vite build's lazy-route chunks were requested from a path that the CDN's 404 caching rule handled differently from the webpack path. The fix was a one-line CDN rule. The app returned to 10% two days later.

After 100%, the webpack build kept running in CI and deploying for 2 more weeks. Rolling back after webpack was removed would have meant a rebuild from an old commit, which is a different, slower and riskier operation. Two weeks at 100% with no trigger was the condition for removing it.

### 4.6 The one package that never migrates, and why that is acceptable

`apps/reports` is an internal reporting tool with about 60 daily users. It uses two custom webpack loaders for a proprietary report-template format, `require.context` across 1,400 template files with webpack-specific magic comments for chunk names, and a webpack plugin that writes a report catalog at build time. The estimate to migrate it was 6 engineer-weeks, mostly to rewrite the loaders as Vite plugins and to rebuild the catalog step. The product owner had already scheduled the tool's replacement by a vendor analytics product, with a decommission date 9 months out.

Spending 6 weeks to move a tool that would be deleted in 9 months was the wrong trade. Leaving it unmanaged was also wrong, because an unmaintained webpack config with shared plugins tends to pin shared dependencies for the whole repo. The agreement put a fence around it:

| Rule | Why |
|------|-----|
| `apps/reports` has its own `build` task and imports no build plugin or config package from the workspace | a fix to shared Vite tooling can never break it, and its webpack plugins can never pin shared versions |
| webpack, Babel and its loaders are dependencies of `apps/reports` only, not of the workspace root | removing it later removes them cleanly |
| It consumes libraries only through their published ESM output | the same `dist/` that the Vite apps consume, so libraries have one output shape |
| A named owner on the reports team, and a decommission date in the migration tracker | a fenced package without an owner turns into the next migration project |
| A CI budget: if its build exceeds 5 minutes or breaks for more than 2 days, the owner fixes it or the decommission date moves earlier | the fence has a cost, and the owner pays it |

The fence turned the last 2.5% of the project from a blocker into an item with a date. The migration was declared complete in week 14 with 39 of 40 packages on the target and one fenced. Seven months later the vendor tool launched, and `apps/reports` was deleted along with webpack, Babel and its loaders, a 1,900-line reduction in the lockfile.

**When a fenced package is not acceptable.** It shares runtime code with migrated apps through a non-published path, it has external users who would notice a divergence, it blocks a security upgrade of a shared dependency, or nobody will own it. If any of these holds, migrate it or delete it first.

### 4.7 The hash stability check as code

The table in §4.2 comes from a script that runs in CI on every pull request that touches a Vite config or a `codeSplitting` group. It builds the app in memory twice, appends a comment to one leaf module before the second build, and reports which output files changed name:

```js
// hash-stability.mjs - run from an app folder with: node hash-stability.mjs src/utils/format-price.ts
import { build } from "vite";
import { readFile, writeFile } from "node:fs/promises";

async function fileNames() {
  const result = await build({ logLevel: "silent", build: { write: false } });
  const outputs = Array.isArray(result) ? result : [result];
  return new Set(outputs.flatMap((o) => o.output.map((f) => f.fileName)));
}

const leaf = process.argv[2];
const original = await readFile(leaf, "utf8");
const before = await fileNames();
try {
  await writeFile(leaf, `${original}\n// hash-stability probe\n`);
  const after = await fileNames();
  const renamed = [...before].filter((f) => !after.has(f));
  const vendor = renamed.filter((f) => /(^|\/)(vendor|react)-/.test(f));
  console.log({ total: before.size, renamed: renamed.length, vendor });
  if (vendor.length > 0) process.exitCode = 1; // a leaf change must never rename a vendor chunk
} finally {
  await writeFile(leaf, original);
}
```

The check picks the leaf module from a list of the 10 most frequently edited files in the last 90 days, from `git log`, because those are the files whose changes cost returning users the most. A vendor rename fails the build. A total rename count above 15 posts a warning on the pull request with the list of renamed files, which is usually enough for the author to see that a shared module landed in the wrong group.

### 4.8 The developer experience during the dual period

Developers spend more hours with the dev server than with the production build, so the dev server moved first for each app. From the day an app entered DualBuild, `pnpm dev` started Vite, and `pnpm dev:webpack` stayed available for two weeks as a fallback. That gave the team about 85 engineers testing the Vite path every day before any customer saw it, and it produced most of the early bug reports.

It also created a gap that the team had to manage on purpose. For the whole dual period, developers ran Vite in development while production for most users still came from webpack. A bug that existed only in the webpack output, or only in the Vite production output, could pass local testing. Three rules closed most of the gap:

1. **Preview deploys serve both arms.** Each pull request gets two preview URLs, one per arm, and the Playwright smoke suite runs against both. The smoke suite is the same one described in [Frontend Testing and CI](../frontend_testing_and_ci/frontend_testing_and_ci.md), parameterized by base URL.
2. **Production-mode local builds.** `pnpm preview` builds the Vite production output and serves it, and the PR template asks authors of changes to routing, lazy loading or assets to check it once.
3. **Arm-aware error reports.** Internal users can force an arm with a query parameter that sets the cookie, so a support engineer can reproduce a report on the arm the customer had.

```mermaid
timeline
    title Monorepo migration to Vite 8, 14 weeks
    Weeks 0 to 1 : Inventory of 40 packages : Parity, hash and edge-split tooling
    Weeks 2 to 4 : 9 Rollup libraries to library mode : 3 Vite 7 packages through rolldown-vite
    Week 3 : 5 plugin gaps found in apps/web : 5.5 engineer-days from contingency
    Weeks 4 to 7 : apps/admin dual build and canary : Missing CSS found at 10 percent
    Weeks 6 to 10 : apps/web dual build : 1, 10, 25, 50, 100 percent, one rollback
    Weeks 9 to 11 : apps/widget per partner canary : UMD output in library mode
    Weeks 12 to 14 : webpack removed from 3 apps : apps/reports fenced with owner and date
```

The HMR improvement reached developers in week 4 for admin and week 6 for web, four weeks before the production cutover finished. Making the dev server move first was the single change that kept product teams supportive of a project that also asked them for 13 engineer-days.

---

## 5. Design Decisions & Tradeoffs

| Decision | Chosen | Alternative | Why |
|----------|--------|-------------|-----|
| Cutover style | strangler, per app, traffic split | big-bang switch | a revenue app needs a rollback that is a routing change |
| Order | leaf libraries, then low-risk app, then revenue app | revenue app first for impact | the low-risk app shook out 4 of the 5 gaps before revenue was at risk |
| Vite 7 packages | through `rolldown-vite` first | straight to Vite 8 | isolates Rolldown problems from other Vite 8 changes |
| `tsc` libraries | stay on `tsc` | move to Vite library mode | no bundling need, and moving them adds risk for zero gain |
| Parity | module inventory, CSS, duplicates, hashes | total bytes | §4.2: bytes went down while CSS went missing |
| Cache keys | two tasks, `env` for every output-changing variable | one task, `passThroughEnv` | §4.4: `passThroughEnv` is not in the cache key |
| Arm assignment | sticky per user, hashed id | random per request | a session that switches arms mixes two asset graphs |
| Rollback trigger | arm against arm, same hours | arm against last week | traffic mix changes by day and hour |
| Webpack removal | 2 weeks after 100% | at 100% | rollback after removal is a rebuild, not a routing flip |
| `apps/reports` | fenced on webpack with owner and date | migrate everything | 6 engineer-weeks for a tool deleted in 9 months |
| Destination | Vite 8 | Rspack | Rspack's webpack-compatible API would have moved the webpack apps faster, but the org already had 3 Vite packages and wanted one dev server model across all apps |
| Test runner move | separate project after the bundler | together with the bundler | two changes at once double the possible causes of each failure |

### What the team would do differently

| Done | Better |
|------|--------|
| spike on the easiest app | spike on the hardest app's plugin list, even if the spike only lists what breaks |
| one `build` task with an environment switch for the first two weeks | two tasks from day one, with `env` declared |
| daily dependency bumps during gap fixing | weekly batched bumps from the start |
| parity on bytes for the first app | inventory parity before the first canary |
| widget partners told 2 weeks ahead | partners told at project start, with the loader URL check done first |

The Rspack row deserves a note. For an organization that is all webpack, with many custom loaders and plugins, a webpack-compatible bundler can be the cheaper migration, and some teams choose it for that reason. The choice here rested on the existing Vite packages and on wanting one dev-server model. Make the comparison per organization, with the plugin inventory in hand.

---

## 6. Real-World Implementations

**The Vite team's migration guidance.** The Vite 8 announcement and migration guide describe the change as the largest architectural change since Vite 2: Rolldown replaces the earlier pairing of esbuild in development and Rollup in production. The guide lists every automatic conversion in the compatibility layer, the removal of the object-form `manualChunks`, the new CommonJS interop rule and its temporary escape hatch, and recommends that larger or complex projects go through the `rolldown-vite` package first, so that Rolldown-specific problems can be told apart from other Vite 8 changes ([Vite migration guide](https://vite.dev/guide/migration), [Announcing Vite 8](https://vite.dev/blog/announcing-vite8)). The announcement also notes that Vite 8 is about 15 MB larger on install than Vite 7, about 10 MB of it from Lightning CSS becoming a regular dependency, which matters for CI images that are rebuilt often.

**Linear, Ramp, Mercedes-Benz.io and Beehiiv.** The Vite 8 announcement reports production build time results from teams that adopted Rolldown during the preview and beta: **Linear** from 46 s to 6 s, **Ramp** a 57% reduction, **Mercedes-Benz.io** up to 38%, and **Beehiiv** 64% ([Announcing Vite 8](https://vite.dev/blog/announcing-vite8)). The spread is the useful part. A build already fast on Rollup gains less in absolute terms than a slow one, and the number your organization should plan with comes from your own spike on your largest app, not from the best published result.

**GitLab's staged move away from webpack.** GitLab's frontend work is public. A frontend RFC proposed replacing webpack with Vite in stages, from development mode first to matching webpack's production output and then switching production assets. Merge requests added Vite as an opt-in development-mode bundler behind a `vite` feature flag in the GitLab Development Kit, while GitLab's frontend documentation continued to describe webpack as the production build. A later merge request added support for running GitLab on Vite production assets, and later GDK work switches its default development bundler to Rspack ([frontend RFC 106](https://gitlab.com/gitlab-org/frontend/rfcs/-/issues/106), [Vite production assets MR](https://gitlab.com/gitlab-org/gitlab/-/merge_requests/200873)). Two lessons transfer: development mode is a lower-risk first arm than production, and a migration in a large codebase can change destination along the way, which is a reason to keep each stage reversible.

**Turborepo's environment modes.** Turborepo documents Strict Environment Mode as the default: only variables listed in `env`, `globalEnv`, `passThroughEnv` and `globalPassThroughEnv` reach a task, and only `env` and `globalEnv` affect the cache key. Its documentation warns that loose mode makes it much more likely to restore an artifact built with the wrong environment from cache ([Using environment variables](https://turborepo.com/docs/crafting-your-repository/using-environment-variables)). The §4.4 incident is exactly that warning, reached through `passThroughEnv` instead of loose mode.

---

## 7. Technologies & Tools

| Technology | Usage |
|------------|-------|
| Vite | version 8.4, the target dev server and build for 15 packages |
| Rolldown | the bundler inside Vite 8, `codeSplitting` groups replace `manualChunks` |
| rolldown-vite | the intermediate step for the 3 packages already on Vite 7 |
| Oxc | JavaScript transforms and minification inside Vite 8 |
| Lightning CSS | CSS minification inside Vite 8 |
| webpack | version 5, the starting build for 4 apps, fenced for `apps/reports` |
| Babel | the old transform for the webpack apps, removed with them |
| TypeScript | `tsc` keeps building 24 libraries that need no bundler |
| Turborepo | version 2.11, separate `build:webpack` and `build:vite` tasks, remote cache |
| pnpm | the workspace and the single lockfile |
| Rspack | the webpack-compatible alternative that was evaluated |
| rollup-plugin-visualizer | treemaps of each arm for human review of the inventory diff |
| Playwright | smoke tests per arm after each deploy, reads the `build_tool` meta tag |
| Sentry | error rate and chunk-load failures tagged by arm |
| GitHub Actions | CI runners for both arms and the parity task |

---

## 8. Operational Playbook

### Migration tracker

One row per package, reviewed every Monday:

| Field | Example |
|-------|---------|
| Package | `apps/web` |
| State | Inventory, DualBuild, Parity, Canary (share), Full, Retired, Fenced |
| Owner | the product team's named engineer, plus the Platform pair |
| Blockers | open gap issues with links |
| Target week | week 10 |
| Parity findings open | 0 |
| Last rollback | date and trigger |

### Per-app cutover checklist

1. All libraries the app bundles build with Vite 8, and their published `dist/` is what both arms consume.
2. Both arms build in CI, from separate Turborepo tasks with separate outputs and declared `env`.
3. The parity check shows zero unreviewed findings, and the hash stability check renames no vendor chunk for a one-line leaf change.
4. Both arms deploy on every commit, with `build_tool` in a meta tag and in every RUM and error event.
5. The canary gate is configured with the §4.5 triggers for this app.
6. The app owner approves each share increase. At least 24 hours per step, and a full weekday at 50%.
7. Two weeks at 100% with no trigger, then remove the webpack task, config and dependencies in one pull request.

### Communication plan

| Audience | Channel | When | Content |
|----------|---------|------|---------|
| All front-end engineers | engineering channel post | start, each app cutover, end | what changes in `pnpm dev`, how to force an arm, where to report bugs |
| App owners | migration tracker review | every Monday | state, blockers, next share step, open parity findings |
| Support team | support runbook update | before each app's first canary | how to read the arm from a customer report, how to force an arm |
| Partners (widget only) | email from the partner team | 2 weeks before their canary | the loader URL requirement, the canary dates, a contact |
| Leadership | monthly one-page update | monthly | schedule against plan, contingency used, dev-server and CI numbers |

### Definition of done

1. Every package is either on Vite 8, on `tsc` by design, or fenced with an owner and a date.
2. No webpack, Babel or webpack loader remains in the workspace root `package.json` or in any shared config package.
3. The parity and hash stability checks run as permanent CI jobs for future Vite major upgrades.
4. The four target numbers from §1 are met and measured over two weeks.
5. The migration tracker is archived with every rollback, its cause and the check it added.

### Runbook: canary trigger fired

1. Confirm the gate set the share to 0. If it did not, set it by hand.
2. Compare the arms in the error tracker, filtered by `build_tool`. Look first at the new error groups that exist only in the Vite arm.
3. Check chunk-load failures by URL path. A path-specific failure usually means a CDN, base path or `import.meta.url` asset problem, not a bundling problem.
4. Run the parity check on the deployed commit again. A new finding points at the cause.
5. Write the cause and the missed detector into the tracker. Every rollback must add or change a check.

### Runbook: identical arms

If RUM, error rates and bundle sizes are identical in both arms for more than one hour, assume the arms are not independent. Check the `build_tool` meta tag on production HTML for each arm, then the Turborepo cache keys for the two build tasks (§4.4).

---

## 9. Common Pitfalls & War Stories

### 9.1 The missing date-picker styles

A `"sideEffects": false` declaration in a library let Rolldown drop a CSS import that webpack had kept through a loader rule. The byte-total parity check passed because the build got smaller (§4.2). **Impact:** about 90 admin users saw an unstyled scheduling page for 50 minutes at 10% canary. **Fix:** inventory-based parity with a CSS check, and the library's `sideEffects` field changed to `["*.css"]`.

### 9.2 Two days of identical canary metrics

A single `build` task chose the bundler from an environment variable listed in `passThroughEnv`, which is not part of the cache key. CI restored webpack output for the Vite arm. **Impact:** two days of canary data that proved nothing, and a week of schedule lost to re-running the canary. **Fix:** two tasks, `env` instead of `passThroughEnv`, and a parity rule that fails when the arms are identical (§4.4).

### 9.3 The cache hit rate collapse

Daily version bumps to Vite and its plugins changed the root lockfile, which is in Turborepo's global hash. **Impact:** PR cache hit rate fell from 71% to 23%, CI p50 rose from 31 to 44 minutes for two weeks, and about 2,600 extra runner-hours were billed. **Fix:** batched dependency bumps once a week.

### 9.4 The 46 renamed files

The first Vite config used function-form `manualChunks`, which placed a frequently edited shared utility in the vendor chunk. Every change to the utility renamed the 380 KB vendor file. **Impact:** in the 10% canary, returning users downloaded about 2.3 times more JavaScript per visit than in the webpack arm, and second-visit LCP at p75 was 260 ms worse. **Fix:** `codeSplitting` groups with an explicit vendor test, and the hash stability check in CI (§4.2).

### 9.5 The chunk-load failures on one path

Lazy-route chunks in the Vite arm were served from a different path prefix than webpack's, and an old CDN rule cached 404 responses for that prefix for 10 minutes. A deploy that briefly served HTML before its assets finished uploading created cached 404s. **Impact:** 3.1 times the webpack arm's chunk-load failures at 10% share, about 400 users saw a failed route load, and the gate rolled back automatically within 30 minutes. **Fix:** remove 404 caching on the asset prefix, upload assets before HTML (the post-deploy chunk 404 pattern in [Frontend Delivery and Observability](../frontend_delivery_and_observability/frontend_delivery_and_observability.md)).

### 9.6 The `process.env` that became `undefined`

The webpack config used `DefinePlugin` to replace `process.env.PUBLIC_API_URL`. In the Vite arm, three modules still read `process.env.PUBLIC_API_URL` directly, which Vite does not replace by default. Two of them failed loudly in the parity smoke test. The third was a feature-flag fallback that silently read `undefined` and turned a feature off. **Impact:** a promotion banner did not render for Vite-arm users for one day at 25%. **Fix:** move all reads to `import.meta.env.VITE_PUBLIC_API_URL`, and add a lint rule that forbids `process.env` in browser code.

### 9.7 The widget that a partner pinned by file name

`apps/widget` is loaded on 14 partner sites with a script tag. One partner had copied the hashed file name of an old webpack build into its page instead of the stable loader URL. The Vite library-mode build produced different file names, and the partner's copy pointed at an asset that would expire from the CDN after 30 days. **Impact:** none to users, because the per-partner canary found it on day one, but the widget's cutover for that partner waited 3 weeks for the partner's release. **Fix:** the loader URL is the only supported entry, every partner was asked to confirm it, and hashed widget assets are now kept for 180 days instead of 30.

### 9.8 The spike that proved the easy parts

The week-0 spike migrated `apps/admin` in two days and skipped the custom plugins, so the plan assumed two days per app. **Impact:** 5.5 engineer-days of unplanned gap work in week three (§4.3), absorbed by the 20% contingency. Without the contingency, the `apps/web` canary would have slipped by about two weeks. **Fix for next time:** a spike must include the largest app's full plugin list, even if it does not make the plugins work.

---

## 10. Capacity Planning

### People and schedule

| Phase | Weeks | Platform engineers | Product team time |
|-------|-------|--------------------|-------------------|
| Inventory and tooling | 0 to 1 | 3 | none |
| Libraries and `rolldown-vite` step | 2 to 4 | 3 | half a day per library owner |
| `apps/admin` | 4 to 7 | 2 | 2 days from the admin team |
| `apps/web` | 6 to 10 | 3 | 5 days from the web teams |
| `apps/widget` | 9 to 11 | 1 | 3 days, plus partner communication |
| Cleanup and fence | 12 to 14 | 2 | 1 day from the reports team |
| **Total** | **14** | **about 34 engineer-weeks** | **about 13 engineer-days** |

The plan included 20% contingency per phase, about 7 engineer-weeks. The project used 5 of them.

### CI capacity

| Period | Build-stage runner minutes per PR push | Pipeline p50 |
|--------|----------------------------------------|--------------|
| Before | about 22 | 31 min |
| Peak dual build, week 8 | about 26 | 36 min |
| Lockfile churn, weeks 2 to 4 | about 41 (cache misses) | 44 min |
| After | about 9 | 17 min |

Plan runner capacity for the peak, not the average, and plan for the cache-miss period explicitly. The dual build itself was cheap. The cache misses were the expensive part.

### Results at the end

| Measure | Before | After | Target |
|---------|--------|-------|--------|
| `apps/web` dev server cold start | 94 s | 6 s | under 10 s |
| `apps/web` HMR p50 | 4.1 s | 0.3 s | under 0.5 s |
| `apps/web` production build | 9 min 40 s | 2 min 10 s | under 3 min |
| Full CI p50 | 31 min | 17 min | under 20 min |
| Lockfile lines | about 41,000 | about 33,000 | none set |
| `apps/web` first-load JS on the busiest route, gzip | 318 KB | 284 KB | no regression |

The first-load JavaScript went down mostly because the Vite arm dropped polyfills the support matrix no longer needed, which was an explicit, reviewed item in the parity allowlist. A migration should not promise bundle-size wins, because those come from the configuration choices made along the way, not from the bundler alone.

### Risk register at project start

| Risk | Likelihood | Impact | Mitigation | Outcome |
|------|------------|--------|------------|---------|
| Plugin gaps after the decision | high | schedule | 20% contingency per phase | happened in week 3, absorbed |
| Revenue loss from a bad canary | medium | high | sticky split, automatic triggers, 1% first step | one rollback at 10%, no measurable revenue loss |
| CI cost overrun during dual builds | medium | medium | separate tasks, remote cache warming | overran for two weeks from lockfile churn |
| Partner breakage on the widget | medium | high | per-partner canary, loader URL check | one partner delayed 3 weeks |
| A package that cannot move | high | low | fence rule with owner and date | `apps/reports` fenced |
| Team fatigue from a long dual period | medium | medium | 4-week limit per app, dev server first | no app exceeded 4 weeks |

The register was reviewed every Monday with the tracker. Two risks happened, both inside their mitigation, which is the point of writing the register before the work starts.

### Ongoing cost

After the project, keeping the build current costs about one engineer-day a month for the Platform team: Vite and plugin upgrades, batched weekly, with the parity check kept as a permanent CI job for major upgrades. The fenced package costs its owner about two hours a month until it is deleted.

---

## 11. Interview Discussion Points

**Q: How would you migrate a large monorepo from webpack to Vite 8 without a risky cutover?**
**Short:** Migrate leaf libraries first, then build each app with both bundlers in CI and send a growing, sticky share of real traffic to the new output behind automatic rollback triggers.

Order the work by the dependency graph so that both arms of an app consume the same library output. Build both arms on every commit into separate output folders, deploy both, and route by a hashed user id at the edge. Compare the arms on error rate, chunk-load failures and Core Web Vitals over the same hours. Keep the old build running for two weeks after 100%, so rollback stays a routing change. The plan needs contingency, because plugin gaps appear when the first app with real build plugins moves.

**Q: How do you prove the new build is equivalent to the old one?**
**Short:** Compare module inventories per entry, CSS per entry, duplicate packages and chunk-hash stability, with an explicit allowlist for reviewed differences.

Total bytes are not a parity check: a build can get smaller because a side-effect CSS import was dropped. Generate a common inventory from webpack stats and from a Vite plugin in `generateBundle`, then diff the module sets per entry. Every difference fails until it is explained in a reviewed allowlist, such as polyfills removed on purpose. Then check that a one-line change in a leaf module renames only the chunks that contain it and the HTML, not the vendor chunk.

**Q: What is the Vite 8 CommonJS interop change and how does it break code?**
**Short:** Vite 8 resolves a CJS default import with one rule, and a module with __esModule true but no default export now yields undefined for a default import.

The default import is `module.exports` when the importer is `.mjs` or `.mts`, when the importer's nearest `package.json` has `"type": "module"`, or when the CommonJS module does not set `__esModule: true`. Otherwise it is `module.exports.default`. A library that sets `__esModule: true` and has no `default` export makes `import X from "lib"` return `undefined`. Fix the import to use the named export. `legacy.inconsistentCjsInterop: true` restores the old behavior temporarily, but it is deprecated and hides the next case, so remove it quickly.

**Q: Which Vite 8 config changes are most likely to break a migration?**
**Short:** The removed object-form manualChunks, the no-op build.commonjsOptions, deprecated alias customResolver, partial esbuild-plugin support in the optimizer, and the CJS interop rule.

`build.rollupOptions` and the `esbuild` option are converted automatically and only produce deprecation warnings. The object form of `output.manualChunks` is removed outright, so it must become Rolldown `codeSplitting` groups. `build.commonjsOptions` does nothing, so any behavior that depended on it changes. `resolve.alias[].customResolver` becomes a plugin with `resolveId` and `enforce: "pre"`. esbuild plugins passed through `optimizeDeps.esbuildOptions` have only partial support. Inventory these before the decision, not after.

**Q: What happens to your CI cache during a bundler migration?**
**Short:** Lockfile changes miss every task's cache, and an output-changing variable that is not in the cache key lets one tool's artifact be restored for the other.

In Turborepo the root lockfile is in the global hash, so daily version bumps collapse the hit rate. Batch them. Use separate tasks for each tool with separate output folders, and declare every variable that changes the output in `env`. `passThroughEnv` makes a variable available but leaves it out of the cache key, which in this study served webpack output as the Vite arm for two days. Add a check that fails when the two arms are identical.

**Q: What should trigger a rollback, and how fast should it be?**
**Short:** Arm-against-arm signals over the same hours, such as error rate, chunk-load failures, a key conversion and p75 vitals, with rollback as an edge routing change under five minutes.

Compare the new arm with the old arm at the same time, never with last week. Set minimum sample sizes so the gate does not fire on noise, for example 5,000 page views per arm for error rate. Let the gate roll back on its own, and require a human to increase the share. Keep both builds deployed for every commit until two weeks after 100%, because a rollback after the old build is removed is a rebuild from an old commit.

**Q: Why sticky assignment instead of random routing per request?**
**Short:** A user who switches arms mid-session loads chunks from two different asset graphs, and a lazy chunk from one build cannot run against the other build's runtime.

Hash a stable user or anonymous id into buckets and store the arm in a cookie. Then raising the share only moves users from the old arm to the new one, never back, which keeps cohorts comparable across steps. Random per-request routing would also mix the RUM data, so neither arm's metrics would describe a real user experience.

**Q: One package would take six weeks to migrate and will be deleted in nine months. What do you do?**
**Short:** Fence it: own build task, no shared build plugins, its old tooling as its own dependencies, a named owner, a decommission date and a CI budget.

Migrating it is a poor trade, but leaving it unmanaged lets its old plugins pin shared dependency versions for everyone. The fence isolates it, makes it consume libraries only through their published output, and gives it an owner who pays its maintenance cost. Declare the migration complete with the fenced package listed. A fenced package is not acceptable if it shares unpublished runtime code with migrated apps, has external users, blocks a security upgrade, or has no owner.

**Q: Why go through rolldown-vite instead of straight to Vite 8?**
**Short:** rolldown-vite swaps only the bundler under a Vite 7 config, so a failure there is a Rolldown problem and a failure in the next step is a Vite 8 problem.

The Vite team recommends this gradual path for larger or complex projects. It cuts the search space for each failure in half. In this study it took an afternoon per package and found a Rolldown-specific build failure in the design system before any app depended on the new output.

**Q: The spike went well. Why did the project still find gaps in week three?**
**Short:** The spike migrated the easiest app and skipped the custom plugins, so it proved only that the easy parts were easy.

The gaps came from the largest app's real build plugins: object-form `manualChunks`, `require.context`, a custom alias resolver, a CommonJS library that relied on `build.commonjsOptions`, and an esbuild plugin in the optimizer. A useful spike includes the full plugin inventory of the hardest app, even if it only lists what breaks. Hold 20% contingency per phase regardless.

**Q: Should a bundler migration promise a smaller bundle?**
**Short:** No, bundle size changes come from configuration choices such as targets, polyfills and chunk groups, so promise build and dev-server speed and treat size as a separate, reviewed outcome.

In this study first-load JavaScript dropped from 318 to 284 KB because polyfills were removed for the support matrix, which was an explicit, reviewed parity exception. The same migration with a misconfigured vendor group made returning users download 2.3 times more JavaScript per visit. Measure size and hash stability as parity properties, and keep the migration's promise to what the tool itself changes.

**Q: How do you keep developers productive while two bundlers coexist?**
**Short:** Move the dev server first, keep the old one as a fallback for two weeks, and give every pull request preview URLs and smoke tests for both production arms.

Developers spend most of their time in the dev server, so moving it first delivers the speed win early and turns 85 engineers into daily testers of the new path. The risk is a dev-production mismatch while production is still split, so preview deploys serve both arms, Playwright runs against both, and support staff can force an arm with a query parameter to reproduce a customer report. Limit each app's dual period to about four weeks, because dual builds that never end are the most common way these projects stall.

**Q: How do you decide between Vite 8 and a webpack-compatible bundler such as Rspack?**
**Short:** Inventory the custom webpack loaders and plugins first: many of them favor a webpack-compatible bundler, while existing Vite packages and a wish for one dev model favor Vite.

A webpack-compatible API lets most loaders and plugins move unchanged, which shortens the migration for a webpack-only organization. Vite 8 changes the dev-server model and needs plugin rewrites, but gives one toolchain across apps that already use Vite. Decide with the plugin list and a spike on the largest app, and keep each stage reversible, because large migrations sometimes change destination partway, as GitLab's public history shows.
