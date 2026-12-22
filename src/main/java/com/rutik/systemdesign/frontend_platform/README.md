# Frontend Platform — Senior Engineer & Interview Prep Guide

The platform half of the front-end track: the browser, the network seen from the client,
the runtimes, the build pipeline, and the quality gates. The language lives in
[../typescript/](../typescript/README.md); the library lives in [../react/](../react/README.md).

This section exists because the rest of this repository already teaches the *server* half of
every front-end concern and none of the client half. CORS is deep in `fastapi/` and
`spring/` — as server configuration. WebSocket framing is thorough in `backend/` — from the
server. Asset caching is thorough in `hld/cdn/` — from the CDN. **What was missing is every
one of those concerns seen from the browser**, plus the platform a front-end engineer
actually ships onto.

> **No runnable application** — all content is Markdown with runnable-shaped TypeScript, JavaScript and CSS blocks.

---

## 1. Section Overview

This section covers:

- **The browser**: JavaScript language semantics, the multi-process architecture and the
  critical rendering path, the DOM and its event model, CSS layout and the cascade,
  internationalization and `Intl`, animation and motion, the event loop that schedules all
  of it, and the workers that take work off the main thread
- **The network from the client** — `fetch` and the browser HTTP cache, the same-origin
  model and preflight *as the browser performs it*, the client threat model, browser auth,
  and realtime transports
- **Runtimes, build and toolchain** — client memory and leak debugging, the Node and edge
  runtimes, bundling, package management and the JavaScript supply chain, and linting
- **Quality and delivery**: Core Web Vitals, images, media and fonts, accessibility, service
  workers and offline, client storage and IndexedDB, and shipping a front-end with
  observability that survives contact with production

**Nothing here is React-specific.** Every technique applies to a React app, a Vue app, or
the dependency-free vanilla JavaScript that powers this repository's own learning
game — which is used throughout as a worked example of the platform without a framework.

---

## 2. Module Table

| # | Module Directory | Phase | Difficulty | Key Topics |
|---|-----------------|-------|-----------|-----------|
| 1 | [javascript_language_semantics](javascript_language_semantics/javascript_language_semantics.md) | 1 - The Browser | Intermediate | Prototypes, closures, `this` binding, coercion, iterators/generators, `Proxy`/`Reflect`/`Symbol`/`WeakRef`, ESM live bindings |
| 2 | [browser_architecture_and_the_rendering_pipeline](browser_architecture_and_the_rendering_pipeline/browser_architecture_and_the_rendering_pipeline.md) | 1 - The Browser | Advanced | Multi-process, site isolation, parse to style to layout to paint to composite, reflow vs repaint, forced synchronous layout |
| 3 | [the_dom_and_web_apis](the_dom_and_web_apis/the_dom_and_web_apis.md) | 1 - The Browser | Intermediate | DOM as tree and API, capture/bubble/delegation, passive listeners, the three observers, custom elements, shadow DOM |
| 4 | [css_layout_and_the_cascade](css_layout_and_the_cascade/css_layout_and_the_cascade.md) | 1 - The Browser | Intermediate | Box model, flexbox vs grid, specificity, cascade layers, container queries, logical properties and RTL, stacking contexts |
| 5 | [internationalization_and_intl](internationalization_and_intl/internationalization_and_intl.md) | 1 - The Browser | Intermediate | Locale negotiation, the Intl formatter family, ICU MessageFormat and MF2, per-locale bundle splitting, lang/dir and bidi isolation, hreflang, currency and time zone traps, Temporal |
| 6 | [css_animation_and_motion](css_animation_and_motion/css_animation_and_motion.md) | 1 - The Browser | Intermediate | Compositor-only properties, FLIP, Web Animations API, the View Transitions API, scroll-driven animation, `prefers-reduced-motion` |
| 7 | [the_event_loop_and_scheduling](the_event_loop_and_scheduling/the_event_loop_and_scheduling.md) | 1 - The Browser | Advanced | Tasks vs microtasks, `requestAnimationFrame`, `requestIdleCallback`, long tasks, `scheduler.yield`, Web Workers |
| 8 | [web_workers_and_client_threading](web_workers_and_client_threading/web_workers_and_client_threading.md) | 1 - The Browser | Advanced | Worker lifecycle and cost, structured clone vs transfer, SharedArrayBuffer and Atomics under COOP/COEP, worker pools, OffscreenCanvas, SharedWorker and Web Locks leader election |
| 9 | [http_in_the_browser_and_fetch](http_in_the_browser_and_fetch/http_in_the_browser_and_fetch.md) | 2 - Network from the Client | Intermediate | `fetch`, streams, `AbortController`, retry and timeout, the browser HTTP cache, ETag, HTTP/2 and HTTP/3 request strategy |
| 10 | [cors_cookies_and_the_same_origin_model](cors_cookies_and_the_same_origin_model/cors_cookies_and_the_same_origin_model.md) | 2 - Network from the Client | Advanced | Same-origin policy, preflight from the browser side, `credentials`, opaque responses, `SameSite`, partitioned cookies |
| 11 | [browser_security_and_the_client_threat_model](browser_security_and_the_client_threat_model/browser_security_and_the_client_threat_model.md) | 2 - Network from the Client | Advanced | XSS sinks, CSP and nonces, Trusted Types, SRI, prototype pollution, `postMessage`, build-time env leaks |
| 12 | [auth_in_the_browser](auth_in_the_browser/auth_in_the_browser.md) | 2 - Network from the Client | Advanced | Token storage tradeoffs, OAuth 2.1 with PKCE, silent refresh, passkeys and WebAuthn, logout and session invalidation |
| 13 | [realtime_in_the_browser](realtime_in_the_browser/realtime_in_the_browser.md) | 2 - Network from the Client | Intermediate | `WebSocket` and `EventSource` clients, reconnect with backoff and jitter, heartbeats, ordering, WebTransport |
| 14 | [client_memory_and_performance_debugging](client_memory_and_performance_debugging/client_memory_and_performance_debugging.md) | 3 - Runtimes, Build & Toolchain | Advanced | Heap snapshots, detached DOM and listener retention, GC-hostile shapes, hidden classes, the WASM boundary |
| 15 | [the_node_and_edge_runtimes](the_node_and_edge_runtimes/the_node_and_edge_runtimes.md) | 3 - Runtimes, Build & Toolchain | Advanced | libuv event-loop phases, streams and backpressure, ESM/CJS interop, worker threads, edge runtimes and their constraints |
| 16 | [modules_bundling_and_the_build_pipeline](modules_bundling_and_the_build_pipeline/modules_bundling_and_the_build_pipeline.md) | 3 - Runtimes, Build & Toolchain | Advanced | ESM semantics, tree-shaking and what defeats it, code splitting, Vite 8 on Rolldown, Turbopack, HMR, source maps |
| 17 | [package_management_and_supply_chain](package_management_and_supply_chain/package_management_and_supply_chain.md) | 3 - Runtimes, Build & Toolchain | Intermediate | npm/pnpm/yarn resolution, lockfiles, workspaces and task graphs, peer deps and duplicate React, provenance |
| 18 | [linting_formatting_and_code_quality](linting_formatting_and_code_quality/linting_formatting_and_code_quality.md) | 3 - Runtimes, Build & Toolchain | Intermediate | ESLint 10 flat config, typescript-eslint type-aware rules and their cost, Biome, oxlint, Prettier |
| 19 | [frontend_testing_and_ci](frontend_testing_and_ci/frontend_testing_and_ci.md) | 3 - Runtimes, Build & Toolchain | Advanced | jsdom vs happy-dom vs a real browser, Vitest 5 browser mode, MSW 3 at the network boundary, Playwright traces and sharding, flake taxonomy and quarantine, visual regression economics, CI budget gates |
| 20 | [web_performance_and_core_web_vitals](web_performance_and_core_web_vitals/web_performance_and_core_web_vitals.md) | 4 - Quality & Delivery | Advanced | LCP, INP, CLS at p75 via CrUX; lab vs field; resource hints; images and fonts; the performance budget |
| 21 | [images_media_and_fonts](images_media_and_fonts/images_media_and_fonts.md) | 4 - Quality & Delivery | Intermediate | srcset/sizes arithmetic, art direction, AVIF/WebP/JPEG XL byte and decode math, loading/decoding/fetchpriority, video and HLS, variable fonts, unicode-range subsetting, size-adjust and ascent-override, media CLS |
| 22 | [accessibility_and_wcag](accessibility_and_wcag/accessibility_and_wcag.md) | 4 - Quality & Delivery | Intermediate | WCAG 2.2 AA, the accessibility tree, semantic HTML first, ARIA as last resort, keyboard and focus, axe in CI |
| 23 | [pwa_service_workers_and_offline](pwa_service_workers_and_offline/pwa_service_workers_and_offline.md) | 4 - Quality & Delivery | Advanced | Storage APIs and quotas, SW lifecycle and scope traps, caching strategies, background sync, install and update UX |
| 24 | [client_storage_and_indexeddb](client_storage_and_indexeddb/client_storage_and_indexeddb.md) | 4 - Quality & Delivery | Advanced | localStorage vs IndexedDB vs Cache API vs OPFS, transactions and indexes, quota and eviction, persist(), Storage Buckets, schema migration across releases, the structured-clone boundary |
| 25 | [frontend_delivery_and_observability](frontend_delivery_and_observability/frontend_delivery_and_observability.md) | 4 - Quality & Delivery | Advanced | Static hosting and edge, immutable hashed assets, the post-deploy chunk 404, RUM, source-map upload, client OpenTelemetry |

---

## 3. 4-Phase Learning Path

```mermaid
flowchart LR
    p1(["Phase 1<br/>The Browser<br/>8 modules"]) --> p2(["Phase 2<br/>The Network from<br/>the Client<br/>5 modules"])
    p2 --> p3(["Phase 3<br/>Runtimes, Build<br/>and Toolchain<br/>6 modules"])
    p3 --> p4(["Phase 4<br/>Quality and<br/>Delivery<br/>6 modules"])
    classDef brow fill:#2c313a,stroke:#61afef,color:#abb2bf
    classDef netw fill:#2c313a,stroke:#e06c75,color:#abb2bf
    classDef buil fill:#2c313a,stroke:#98c379,color:#abb2bf
    classDef qual fill:#2c313a,stroke:#e5c07b,color:#abb2bf
    class p1 brow
    class p2 netw
    class p3 buil
    class p4 qual
```

### Phase 1 - The Browser (8 modules)

| # | Module | Why it is here |
|---|--------|----------------|
| 1 | [JavaScript Language Semantics](javascript_language_semantics/javascript_language_semantics.md) | The substrate everything else runs on, taught once for the whole track |
| 2 | [Browser Architecture & the Rendering Pipeline](browser_architecture_and_the_rendering_pipeline/browser_architecture_and_the_rendering_pipeline.md) | You cannot reason about jank without knowing which stage you triggered |
| 3 | [The DOM & Web APIs](the_dom_and_web_apis/the_dom_and_web_apis.md) | The API every framework is a wrapper over |
| 4 | [CSS Layout & the Cascade](css_layout_and_the_cascade/css_layout_and_the_cascade.md) | Layout is a correctness concern, not a styling preference |
| 5 | [Internationalization & Intl](internationalization_and_intl/internationalization_and_intl.md) | Plurals, bidi text and per-locale bundles, where string concatenation breaks |
| 6 | [CSS Animation & Motion](css_animation_and_motion/css_animation_and_motion.md) | Simultaneously a performance topic and an accessibility requirement |
| 7 | [The Event Loop & Scheduling](the_event_loop_and_scheduling/the_event_loop_and_scheduling.md) | Why the page froze, and where the work should have gone instead |
| 8 | [Web Workers & Client Threading](web_workers_and_client_threading/web_workers_and_client_threading.md) | Where main-thread work goes when yielding is not enough |

### Phase 2 - The Network from the Client (5 modules)

| # | Module | Why it is here |
|---|--------|----------------|
| 9 | [HTTP in the Browser & fetch](http_in_the_browser_and_fetch/http_in_the_browser_and_fetch.md) | The client half of `backend/http_protocols` |
| 10 | [CORS, Cookies & the Same-Origin Model](cors_cookies_and_the_same_origin_model/cors_cookies_and_the_same_origin_model.md) | The half that server-side CORS documentation never shows you |
| 11 | [Browser Security & the Client Threat Model](browser_security_and_the_client_threat_model/browser_security_and_the_client_threat_model.md) | The attacks that land in the browser, not on the server |
| 12 | [Auth in the Browser](auth_in_the_browser/auth_in_the_browser.md) | Where the token actually lives, and what that costs you |
| 13 | [Realtime in the Browser](realtime_in_the_browser/realtime_in_the_browser.md) | Reconnect, ordering and presence from the client's side |

### Phase 3 - Runtimes, Build & Toolchain (6 modules)

| # | Module | Why it is here |
|---|--------|----------------|
| 14 | [Client Memory & Performance Debugging](client_memory_and_performance_debugging/client_memory_and_performance_debugging.md) | The SPA that gets slower the longer it is open |
| 15 | [The Node & Edge Runtimes](the_node_and_edge_runtimes/the_node_and_edge_runtimes.md) | Node is on the critical path even for a browser-only product |
| 16 | [Modules, Bundling & the Build Pipeline](modules_bundling_and_the_build_pipeline/modules_bundling_and_the_build_pipeline.md) | What actually ships, and why it is bigger than you think |
| 17 | [Package Management & Supply Chain](package_management_and_supply_chain/package_management_and_supply_chain.md) | Resolution, lockfiles, and the attack surface of `node_modules` |
| 18 | [Linting, Formatting & Code Quality](linting_formatting_and_code_quality/linting_formatting_and_code_quality.md) | And the classes of bug a linter structurally cannot catch |
| 19 | [Front-End Testing & CI](frontend_testing_and_ci/frontend_testing_and_ci.md) | Which environment owns each fact under test, and how CI keeps the suite fast and trusted |

### Phase 4 - Quality & Delivery (6 modules)

| # | Module | Why it is here |
|---|--------|----------------|
| 20 | [Web Performance & Core Web Vitals](web_performance_and_core_web_vitals/web_performance_and_core_web_vitals.md) | The metrics you are measured on, and the incident narrative behind them |
| 21 | [Images, Media & Fonts](images_media_and_fonts/images_media_and_fonts.md) | The bytes, decode time and layout shifts that media and fonts add to a page |
| 22 | [Accessibility & WCAG](accessibility_and_wcag/accessibility_and_wcag.md) | A legal requirement, a quality bar, and an interview topic |
| 23 | [PWA, Service Workers & Offline](pwa_service_workers_and_offline/pwa_service_workers_and_offline.md) | Storage, caching strategy, and the update trap that bricks a deploy |
| 24 | [Client Storage & IndexedDB](client_storage_and_indexeddb/client_storage_and_indexeddb.md) | Which store holds which data, and what survives eviction and a schema change |
| 25 | [Frontend Delivery & Observability](frontend_delivery_and_observability/frontend_delivery_and_observability.md) | Shipping it, and knowing what happened after you did |

**Dependencies to note:**

- **Phase 1 is a prerequisite for [`../react/`](../react/README.md).** React's styling,
  performance and rendering modules all assume the pipeline, the DOM and the cascade.
- Module 7 (event loop) precedes module 14 (memory and performance debugging) and module 20
  (Web Vitals). INP is a scheduling problem before it is anything else.
- Module 8 (workers) follows module 7 directly: a worker is where main-thread work goes when
  yielding is not enough.
- Module 16 (bundling) precedes module 25 (delivery): you cannot reason about cache
  invalidation without knowing what a content hash is over.
- Module 21 (images, media and fonts) follows module 20: it owns the media half of LCP and CLS.
- Module 24 (client storage) follows module 23 (service workers), which uses IndexedDB and the
  Cache API without teaching how to choose between them.
- Modules 6 and 22 are deliberately adjacent in concern: `prefers-reduced-motion` is an
  accessibility requirement, not a nicety.

---

## Learning Paths

This section is exhaustive by design. That is right for a reference and wrong for someone
two weeks from an interview, so there are **three ways through it**; the game's Study view
surfaces them as a Full / Senior / Principal toggle.

### Full Path (25 modules)

The complete curriculum in the order above — see
[4-Phase Learning Path](#3-4-phase-learning-path). Nothing is dropped.

The two curated tiers below nest: Senior covers every module, and Principal is a subset of it. Senior is the craft:
can you build it, debug it at 3am, and say why it broke. Principal is the judgment: which
approach at what cost, what the failure modes are, and what you tell a team *not* to do.

<!-- study-path-table senior -->
### Senior Path (25 modules)

| # | Module | Files |
|---|--------|-------|
| 1 | [javascript_language_semantics](javascript_language_semantics/javascript_language_semantics.md) | module page only |
| 2 | [browser_architecture_and_the_rendering_pipeline](browser_architecture_and_the_rendering_pipeline/browser_architecture_and_the_rendering_pipeline.md) | module page only |
| 3 | [the_dom_and_web_apis](the_dom_and_web_apis/the_dom_and_web_apis.md) | module page only |
| 4 | [css_layout_and_the_cascade](css_layout_and_the_cascade/css_layout_and_the_cascade.md) | module page only |
| 5 | [internationalization_and_intl](internationalization_and_intl/internationalization_and_intl.md) | module page only |
| 6 | [css_animation_and_motion](css_animation_and_motion/css_animation_and_motion.md) | module page only |
| 7 | [the_event_loop_and_scheduling](the_event_loop_and_scheduling/the_event_loop_and_scheduling.md) | module page only |
| 8 | [web_workers_and_client_threading](web_workers_and_client_threading/web_workers_and_client_threading.md) | module page only |
| 9 | [http_in_the_browser_and_fetch](http_in_the_browser_and_fetch/http_in_the_browser_and_fetch.md) | module page only |
| 10 | [cors_cookies_and_the_same_origin_model](cors_cookies_and_the_same_origin_model/cors_cookies_and_the_same_origin_model.md) | module page only |
| 11 | [browser_security_and_the_client_threat_model](browser_security_and_the_client_threat_model/browser_security_and_the_client_threat_model.md) | module page only |
| 12 | [auth_in_the_browser](auth_in_the_browser/auth_in_the_browser.md) | module page only |
| 13 | [realtime_in_the_browser](realtime_in_the_browser/realtime_in_the_browser.md) | module page only |
| 14 | [client_memory_and_performance_debugging](client_memory_and_performance_debugging/client_memory_and_performance_debugging.md) | module page only |
| 15 | [the_node_and_edge_runtimes](the_node_and_edge_runtimes/the_node_and_edge_runtimes.md) | module page only |
| 16 | [modules_bundling_and_the_build_pipeline](modules_bundling_and_the_build_pipeline/modules_bundling_and_the_build_pipeline.md) | module page only |
| 17 | [package_management_and_supply_chain](package_management_and_supply_chain/package_management_and_supply_chain.md) | module page only |
| 18 | [linting_formatting_and_code_quality](linting_formatting_and_code_quality/linting_formatting_and_code_quality.md) | module page only |
| 19 | [frontend_testing_and_ci](frontend_testing_and_ci/frontend_testing_and_ci.md) | module page only |
| 20 | [web_performance_and_core_web_vitals](web_performance_and_core_web_vitals/web_performance_and_core_web_vitals.md) | module page only |
| 21 | [images_media_and_fonts](images_media_and_fonts/images_media_and_fonts.md) | module page only |
| 22 | [accessibility_and_wcag](accessibility_and_wcag/accessibility_and_wcag.md) | module page only |
| 23 | [pwa_service_workers_and_offline](pwa_service_workers_and_offline/pwa_service_workers_and_offline.md) | module page only |
| 24 | [client_storage_and_indexeddb](client_storage_and_indexeddb/client_storage_and_indexeddb.md) | module page only |
| 25 | [frontend_delivery_and_observability](frontend_delivery_and_observability/frontend_delivery_and_observability.md) | module page only |
<!-- /study-path-table -->

<!-- study-path-table principal -->
### Principal Path (14 modules)

| # | Module | Files |
|---|--------|-------|
| 7 | [the_event_loop_and_scheduling](the_event_loop_and_scheduling/the_event_loop_and_scheduling.md) | module page only |
| 8 | [web_workers_and_client_threading](web_workers_and_client_threading/web_workers_and_client_threading.md) | module page only |
| 9 | [http_in_the_browser_and_fetch](http_in_the_browser_and_fetch/http_in_the_browser_and_fetch.md) | module page only |
| 10 | [cors_cookies_and_the_same_origin_model](cors_cookies_and_the_same_origin_model/cors_cookies_and_the_same_origin_model.md) | module page only |
| 11 | [browser_security_and_the_client_threat_model](browser_security_and_the_client_threat_model/browser_security_and_the_client_threat_model.md) | module page only |
| 12 | [auth_in_the_browser](auth_in_the_browser/auth_in_the_browser.md) | module page only |
| 14 | [client_memory_and_performance_debugging](client_memory_and_performance_debugging/client_memory_and_performance_debugging.md) | module page only |
| 15 | [the_node_and_edge_runtimes](the_node_and_edge_runtimes/the_node_and_edge_runtimes.md) | module page only |
| 16 | [modules_bundling_and_the_build_pipeline](modules_bundling_and_the_build_pipeline/modules_bundling_and_the_build_pipeline.md) | module page only |
| 17 | [package_management_and_supply_chain](package_management_and_supply_chain/package_management_and_supply_chain.md) | module page only |
| 19 | [frontend_testing_and_ci](frontend_testing_and_ci/frontend_testing_and_ci.md) | module page only |
| 20 | [web_performance_and_core_web_vitals](web_performance_and_core_web_vitals/web_performance_and_core_web_vitals.md) | module page only |
| 23 | [pwa_service_workers_and_offline](pwa_service_workers_and_offline/pwa_service_workers_and_offline.md) | module page only |
| 25 | [frontend_delivery_and_observability](frontend_delivery_and_observability/frontend_delivery_and_observability.md) | module page only |

**Not in this path** (11 of 25): `javascript_language_semantics`, `browser_architecture_and_the_rendering_pipeline`, `the_dom_and_web_apis`, `css_layout_and_the_cascade`, `internationalization_and_intl`, `css_animation_and_motion`, `realtime_in_the_browser`, `linting_formatting_and_code_quality`, `images_media_and_fonts`, `accessibility_and_wcag`, `client_storage_and_indexeddb`
<!-- /study-path-table -->

---

## 4. Version Notes

Verified 2026-10-18 (the Node.js, typescript-eslint, package manager, Turborepo, Nx and Bun rows on 2026-12-22) against each project's registry dist-tags or release page. Re-check against each project's own release page before writing a
version number into prose. This section pins faster-moving things than any other in the repo.

| Area | Pin | Note |
|------|-----|------|
| Node.js | **26 "Lithium" Active LTS**, **24 "Krypton" Maintenance LTS** | 26 LTS since 2026-10-28; 24 ends 2028-04-30 |
| Vite | **8**, on **Rolldown** | Rolldown bundles both dev and build; Oxc transforms and minifies JS and Lightning CSS minifies CSS |
| ESLint | **10** | flat config only — `eslintrc` fully removed. ESLint 9 reached EOL 2026-08-06 |
| typescript-eslint | **8.77.0** | runs on the TypeScript 6 checker; TypeScript 7.1 support is an experimental opt-in |
| Biome / oxlint | **2.5** / type-aware **GA 2026-07-22** | oxlint's type-aware linting is no longer alpha; docs still note incomplete rule coverage |
| esbuild / swc | **0.28.2** / **1.16.18** | neither is declared legacy; Vite 8 calls esbuild only on opt-in (`build.minify: 'esbuild'`), so it is an optional peer dependency |
| pnpm / npm / Yarn Berry | **12.30.1** / **12.2.3** / **4.19.0** | pnpm 12 (Rust rewrite) is `latest` since 2026-10-15, 11.x is `latest-11` (11.29.1); npm 12 blocks dependency lifecycle scripts unless `allowScripts` permits them |
| Turborepo / Nx | **2.11.17** / **24.1.1** | |
| Prettier | **3.9.10** | |
| Deno / Bun | **2.9** / **1.5.0** | |

### The metric and standard pins that answers are graded against

**Core Web Vitals.** LCP good below **2.5s**, INP good below **200ms**, CLS good below
**0.1** — all measured at the **75th percentile** of real users via the CrUX dataset, and a
URL must pass all three to pass overall. **INP fully replaced FID in March 2024**; do not
teach FID as current. INP is the most commonly failed of the three.

**Accessibility.** **WCAG 2.2 AA is the engineering target** and what an audit tests
against. The laws cite older versions: the ADA Title II rule adopts 2.1 AA, Section 508
incorporates 2.0 AA, and the European Accessibility Act applies through EN 301 549 v3.2.1,
which maps to 2.1 AA. Content that meets 2.2 AA meets all three.
**WCAG 3.0 is a W3C Working Draft** (latest 2026-09-10): 180 requirements (106 core, 74
supplemental) plus 35 assertions; conformance means every core requirement is met, and
Bronze/Silver/Gold are reporting tiers above it. Candidate Recommendation is targeted for **Q4 2027** and legal
adoption is estimated 2030 or later. Teach 2.2 AA as actionable; mention 3.0 as direction
only.

**REPLACE, DO NOT ANNOTATE.** An answer names the current API, never "`foo()` is
deprecated, use `bar()`". The three exceptions are in root `CLAUDE.md`.

---

## 5. Case Studies

Five standalone case studies on the 11-section principal template. The browser and the
delivery pipeline are the system under design, and no framework is in the problem statement.
The learning path, dependency map and interview shortcuts are in
[case_studies/case_studies.md](case_studies/case_studies.md). React-shaped client design
studies are in [`../react/case_studies/`](../react/case_studies/case_studies.md).

| Case Study | Focus |
|-----------|-------|
| [Hold a Core Web Vitals Win Across Four Teams](case_studies/hold_a_core_web_vitals_win_across_four_teams.md) | Org mechanics of keeping a CWV win: CrUX vs lab adjudication, per-team budgets, LHCI ratchet, LoAF tag attribution, p75 vs p50 |
| [Migrate a 40-Package Monorepo to Vite 8](case_studies/migrate_a_40_package_monorepo_to_vite_8.md) | Migration as a project: strangler dual builds, inventory parity and hash stability, week-3 plugin gaps, Turborepo cache keys, rollback triggers, fenced package |
| [Design a Client Observability and RUM Pipeline](case_studies/design_a_client_observability_and_rum_pipeline.md) | Telemetry under volume quotas: session and flow sampling, PII scrubbing, source maps keyed to releases, same-origin trace propagation, p75 histogram alerts, cardinality control |
| [Govern the Third-Party Scripts on a Commercial Site](case_studies/govern_the_third_party_scripts_on_a_commercial_site.md) | Tag registry, per-tag INP and byte attribution, facades, Partytown, generated CSP `connect-src`, consent gate, tag budget agreed with marketing |
| [Remediate to WCAG 2.2 AA Under a Legal Deadline](case_studies/remediate_to_wcag_2_2_aa_under_a_legal_deadline.md) | 41 findings into 13 root causes, triage against capacity, six criteria new in 2.2, axe ratchet, screen-reader protocol, VPAT 2.5Rev ACR |

**Case-study Q&As never enter the quiz bank.** `extract.py` skips every `case_studies/` path.

Two module `## 14. Case Study` sections are also held to a higher bar than a normal §14:

- **`web_performance_and_core_web_vitals`** — a full before-and-after performance incident
  with real numbers at every stage. This is the most transferable single artifact in the
  track and the section's most-cited page.
- **`pwa_service_workers_and_offline`** — an offline-first sync and conflict-resolution
  design, which is the half of "offline" that is genuinely hard.

---

## 6. Cross-Section Links

Every row below is a real collision. The rule is the same in each case: the existing module
owns the server or theory side, this section owns the client side, and neither restates the
other.

| This section's module | Existing owner | Boundary |
|-----------------------|----------------|----------|
| `http_in_the_browser_and_fetch` | [`../backend/http_protocols/`](../backend/http_protocols/http_protocols.md) | backend owns the protocol — HTTP/2, HPACK, TLS, ALPN. This owns the client: `fetch`, the browser cache, request strategy |
| `cors_cookies_and_the_same_origin_model` | [`../fastapi/middleware_and_lifecycle/`](../fastapi/middleware_and_lifecycle/middleware_and_lifecycle.md), [`../spring/spring_security_architecture/`](../spring/spring_security_architecture/spring_security_architecture.md) | those own server configuration. This owns preflight, `credentials`, opaque responses |
| `auth_in_the_browser` | [`../backend/auth_and_authorization_systems/`](../backend/auth_and_authorization_systems/auth_and_authorization_systems.md), [`../hld/security_and_auth/`](../hld/security_and_auth/security_and_auth.md) | those own issuance and the storage verdict. This owns PKCE, silent refresh, the WebAuthn ceremony |
| `realtime_in_the_browser` | [`../backend/websockets_and_sse/`](../backend/websockets_and_sse/websockets_and_sse.md), [`../hld/realtime_updates/`](../hld/realtime_updates/realtime_updates.md) | those own framing and server scaling. This owns the client, reconnect and ordering |
| `the_node_and_edge_runtimes` | [`../backend/os_and_io_performance/`](../backend/os_and_io_performance/os_and_io_performance.md), [`../cs_fundamentals/processes_threads_and_context_switching/async_io_and_event_loops.md`](../cs_fundamentals/processes_threads_and_context_switching/async_io_and_event_loops.md) | those own OS-level I/O and the general event-loop concept. This owns Node's phases and edge constraints |
| `client_memory_and_performance_debugging` | [`../cs_fundamentals/how_code_runs_compilers_and_interpreters/`](../cs_fundamentals/how_code_runs_compilers_and_interpreters/how_code_runs_compilers_and_interpreters.md) | that owns JIT and interpreter theory. This owns heap snapshots and SPA leak patterns |
| `package_management_and_supply_chain` | [`../python/packaging_and_project_tooling/`](../python/packaging_and_project_tooling/packaging_and_project_tooling.md), [`../devops/`](../devops/README.md) | those own their language's packaging. This owns npm resolution and the JavaScript supply chain |
| `frontend_delivery_and_observability` | [`../hld/cdn/`](../hld/cdn/cdn.md), [`../devops/cloud_networking_and_cdn/`](../devops/cloud_networking_and_cdn/cloud_networking_and_cdn.md) | those own CDN mechanics. This owns asset invalidation, RUM, source maps, browser-to-backend trace propagation |
| `browser_security_and_the_client_threat_model` | [`../backend/backend_security_owasp/`](../backend/backend_security_owasp/backend_security_owasp.md) | that owns server-side OWASP. This owns the browser-resident attack classes |
| `the_dom_and_web_apis` §6.12 | [`../react/meta_frameworks_and_routing/`](../react/meta_frameworks_and_routing/meta_frameworks_and_routing.md) | that owns framework routers. This owns client-side routing on the platform: the Navigation API and the History API |
| `browser_architecture_and_the_rendering_pipeline` vs `css_layout_and_the_cascade` | each other | the pipeline module owns layout/paint/composite *mechanics*; the CSS module owns *authoring*. Both state the line |

---

## Known Gaps & Planned Work

Recorded 2026-09-04 after a section-wide gap review. Every item below was verified against
the live files — the "zero mentions" claims are grep results across all 20 module pages, not
impressions. Each entry is written to be briefable on its own, so a session can pick up any
one line without reading the rest.

### Planned case studies (5): DONE

All five shipped as standalone files and are indexed in
[case_studies/case_studies.md](case_studies/case_studies.md). The scope notes below record
what each one was briefed to teach.

1. **`hold_a_core_web_vitals_win_across_four_teams`** (DONE): the org mechanics of *keeping* a
   performance win, not getting one. Distinct from `web_performance_and_core_web_vitals`
   §14, which is a single tuning pass and self-labels as a composite. Teaches: a legitimate
   CrUX-versus-lab disagreement and how to adjudicate it; per-team budgets wired as a
   Lighthouse CI ratchet; the quarter the regression came back through a marketing tag
   nobody owned; negotiating a third-party byte allowance with the team that wants the tag;
   and why grading at p75 rather than p50 changes which fix you pick.
2. **`migrate_a_40_package_monorepo_to_vite_8`** (DONE): migration as a project with a schedule
   and a rollback, not a config diff. Teaches: strangler sequencing with dual builds
   running side by side; proving parity through bundle diff and chunk-hash stability; the
   plugin-API gaps discovered in week three, after the decision was already made; CI cache
   invalidation during cutover; the rollback plan and its trigger; and the one package that
   never migrates and why that is an acceptable end state.
   `modules_bundling_and_the_build_pipeline` teaches the destination and nothing about the
   journey.
3. **`design_a_client_observability_and_rum_pipeline`** (DONE): the whole telemetry system under
   an explicit cost budget. Teaches: sampling strategy and the diagnostic cost of each
   choice; PII scrubbing in breadcrumbs, URLs and request bodies; source-map upload keyed to
   release tags; browser-to-backend trace propagation and the CORS preflight it adds;
   alerting on a p75 Core Web Vital rather than an average; and cardinality control before
   the bill arrives.
4. **`govern_the_third_party_scripts_on_a_commercial_site`** (DONE): the tags nobody in
   engineering owns. Teaches: inventorying scripts with no owner; attributing INP and byte
   cost per tag so the conversation has numbers in it; the facade pattern and worker
   sandboxing; CSP `connect-src` as the enforcement mechanism rather than a policy document;
   a consent gate that actually gates rather than one that fires the tag and asks after; and
   the conversation with marketing, which is the part that decides the outcome.
5. **`remediate_to_wcag_2_2_aa_under_a_legal_deadline`** (DONE): triage against a date. Teaches:
   turning 41 audit findings into a sequenced plan; the six criteria new in 2.2 encountered
   in situ rather than as a table; a screen-reader test protocol spanning NVDA, JAWS and
   VoiceOver; axe-in-CI as a ratchet rather than a gate; writing the VPAT/ACR; and the
   roughly 30-40% of real barriers that no automated tool can see.

### Planned modules (4, ranked): DONE

1. **`images_media_and_fonts`** (DONE): sibling of `web_performance_and_core_web_vitals`, which
   currently rents the entire topic. Cover: `sizes`/`srcset` arithmetic and the specific
   ways it goes wrong; art direction versus resolution switching; AVIF/WebP/JPEG-XL with
   byte math rather than adjectives; how `loading`, `decoding` and `fetchpriority` interact;
   video and HLS basics; variable fonts; subsetting and `unicode-range` (**0** hits
   repo-wide); `size-adjust` and `ascent-override`; and the CLS that is attributable to
   media specifically.
2. **`internationalization_and_intl`** (DONE): sibling of `css_layout_and_the_cascade`, which owns
   logical properties and RTL today and has nothing to hand off to. Near-total zero:
   `Intl.` **2** hits, "i18n" **0**, "pluraliz" **0**, "hreflang" **0**. Cover: locale
   negotiation; the `Intl` formatter family; ICU message format and why string concatenation
   breaks under plurals and gender; per-locale bundle splitting — the bundling module's own
   §14 uses a locale glob as its BROKEN example and never explains i18n; `lang`/`dir` and
   bidi isolation; and currency and timezone traps.
3. **`web_workers_and_client_threading`** (DONE): sibling of `the_event_loop_and_scheduling`.
   Cover: worker lifecycle and its real cost; `postMessage` structured clone versus
   transferables with measured copy cost; SharedArrayBuffer and Atomics under cross-origin
   isolation (COOP/COEP is taught in the security module and currently has nowhere to land);
   worker pools; OffscreenCanvas; and SharedWorker plus cross-tab leader election — which is
   also the fix for the 30-open-sockets problem `realtime_in_the_browser` raises in its own
   §10 and §12.
4. **`client_storage_and_indexeddb`** (DONE): sibling of `pwa_service_workers_and_offline`. All
   23 IndexedDB hits in the section sit inside the PWA module, and `the_dom_and_web_apis`
   mentions it **zero** times. Cover: choosing among localStorage, IndexedDB, the Cache API
   and OPFS; transaction and index semantics; quota estimation and eviction (Chromium at
   roughly 60% of disk, WebKit's 7-day script-writable eviction); `navigator.storage.persist()`;
   migrating a client schema across releases; and the structured-clone boundary.

### Planned in-module topic gaps

Every row was verified at zero or near-zero mentions section-wide.

| Gap | Belongs in | Status |
|---|---|---|
| FedCM | `auth_in_the_browser` | done |
| Storage Access API; Local Network Access (prose in §6) | `cors_cookies_and_the_same_origin_model` | done |
| DOM clobbering | `browser_security_and_the_client_threat_model` | done |
| Speculation Rules API | `web_performance_and_core_web_vitals`, `http_in_the_browser_and_fetch` | done |
| Early Hints (103) | `http_in_the_browser_and_fetch` | done |
| Web Push / VAPID | `pwa_service_workers_and_offline` | done |
| `:has()`, anchor positioning, native nesting, `@scope`, `@property` | `css_layout_and_the_cascade` | done |
| bfcache | `browser_architecture_and_the_rendering_pipeline` | done |
| Module federation, import maps, persistent build caching | `modules_bundling_and_the_build_pipeline` (Vite 8's own release notes name these) | done |
| WebRTC data channels; BroadcastChannel mechanics | `realtime_in_the_browser` | done |
| Node permission model (`--permission`), single-executable applications | `the_node_and_edge_runtimes` | done |
| WASM boundary mechanics (named twice in the section, never taught) | `client_memory_and_performance_debugging` | done |
| `isInputPending` | `the_event_loop_and_scheduling` | done |
| Feature detection / progressive enhancement / Baseline-as-method | `the_dom_and_web_apis` §6.11 | done |
| Client-side routing and the Navigation API | `the_dom_and_web_apis` §6.12, linking `react/meta_frameworks_and_routing` | done |

The FedCM, Storage Access and Local Network Access rows closed together. `auth_in_the_browser`
teaches FedCM. `cors_cookies_and_the_same_origin_model` §6.9 and §6.10 hold the Storage Access
and Local Network Access prose, and the module links to `auth_in_the_browser`.

### Planned section-level expansions

| Module | Section | What is wrong | Status |
|---|---|---|---|
| `css_layout_and_the_cascade` | §10 | only 2 pitfalls, and **neither is quantified**, unique in the section | done |
| `javascript_language_semantics` | §10 | correctness demos where the template asks for production war stories | done |
| `the_node_and_edge_runtimes` | §10 | only 2 pitfalls | done |
| `the_dom_and_web_apis` | §6.10 | a persuasive essay with no numbers in it | done |
| `browser_architecture_and_the_rendering_pipeline` | §9 | restates §6 rather than adding pitfalls | done |
| `linting_formatting_and_code_quality` | §7 | anonymizes both incidents, where `web_performance_and_core_web_vitals` §7 names real companies. Pick one convention | done |

### Planned cross-links

| From | To | Why | Status |
|---|---|---|---|
| `the_dom_and_web_apis` | `pwa_service_workers_and_offline` | IndexedDB lives entirely in the PWA module | done |
| `browser_architecture_and_the_rendering_pipeline` | `web_performance_and_core_web_vitals` | bfcache and font loading | done |
| `cors_cookies_and_the_same_origin_model` | `auth_in_the_browser` | third-party cookies and FedCM; the reverse link exists | done |
| `accessibility_and_wcag` | `auth_in_the_browser` | added 2026-09-04 for SC 3.3.8; reverse link added 2026-12-06 in §6.9 | done |

---

## 7. Build Manifest

Per-file status tracker. **This is the resume point** — the first `pending` row is the next
unit of work. Flip `pending` to `done` in the same commit as the file, filling in the
measured counts; a `done` row with no counts is not trustworthy.

Target per module page: **700-900 lines, 6-8 Mermaid fences, 15-18 Q&As** (every one
carrying an authored `**Short:**` line), all 14 template sections.

| # | File | Phase | Status | Q&As | Lines |
|---|------|-------|--------|-----:|------:|
| 1 | `javascript_language_semantics/javascript_language_semantics.md` | 1 | **done** | 21 | 1081 |
| 2 | `browser_architecture_and_the_rendering_pipeline/browser_architecture_and_the_rendering_pipeline.md` | 1 | **done** | 20 | 991 |
| 3 | `the_dom_and_web_apis/the_dom_and_web_apis.md` | 1 | **done** | 22 | 1072 |
| 4 | `css_layout_and_the_cascade/css_layout_and_the_cascade.md` | 1 | **done** | 21 | 1053 |
| 5 | `internationalization_and_intl/internationalization_and_intl.md` | 1 | **done** | 17 | 930 |
| 6 | `css_animation_and_motion/css_animation_and_motion.md` | 1 | **done** | 16 | 937 |
| 7 | `the_event_loop_and_scheduling/the_event_loop_and_scheduling.md` | 1 | **done** | 19 | 925 |
| 8 | `web_workers_and_client_threading/web_workers_and_client_threading.md` | 1 | **done** | 18 | 964 |
| 9 | `http_in_the_browser_and_fetch/http_in_the_browser_and_fetch.md` | 2 | **done** | 23 | 1080 |
| 10 | `cors_cookies_and_the_same_origin_model/cors_cookies_and_the_same_origin_model.md` | 2 | **done** | 18 | 960 |
| 11 | `browser_security_and_the_client_threat_model/browser_security_and_the_client_threat_model.md` | 2 | **done** | 22 | 1054 |
| 12 | `auth_in_the_browser/auth_in_the_browser.md` | 2 | **done** | 18 | 971 |
| 13 | `realtime_in_the_browser/realtime_in_the_browser.md` | 2 | **done** | 19 | 1075 |
| 14 | `client_memory_and_performance_debugging/client_memory_and_performance_debugging.md` | 3 | **done** | 20 | 991 |
| 15 | `the_node_and_edge_runtimes/the_node_and_edge_runtimes.md` | 3 | **done** | 21 | 1043 |
| 16 | `modules_bundling_and_the_build_pipeline/modules_bundling_and_the_build_pipeline.md` | 3 | **done** | 22 | 1101 |
| 17 | `package_management_and_supply_chain/package_management_and_supply_chain.md` | 3 | **done** | 19 | 896 |
| 18 | `linting_formatting_and_code_quality/linting_formatting_and_code_quality.md` | 3 | **done** | 16 | 904 |
| 19 | `frontend_testing_and_ci/frontend_testing_and_ci.md` | 3 | **done** | 17 | 899 |
| 20 | `web_performance_and_core_web_vitals/web_performance_and_core_web_vitals.md` | 4 | **done** | 19 | 983 |
| 21 | `images_media_and_fonts/images_media_and_fonts.md` | 4 | **done** | 17 | 957 |
| 22 | `accessibility_and_wcag/accessibility_and_wcag.md` | 4 | **done** | 18 | 940 |
| 23 | `pwa_service_workers_and_offline/pwa_service_workers_and_offline.md` | 4 | **done** | 21 | 1031 |
| 24 | `client_storage_and_indexeddb/client_storage_and_indexeddb.md` | 4 | **done** | 19 | 891 |
| 25 | `frontend_delivery_and_observability/frontend_delivery_and_observability.md` | 4 | **done** | 18 | 995 |

### Conventions reminder (for future batch agents)

- The page is named for its folder: `<module>/<module>.md`.
- **Never** name a file `*_deep_dive.md` or `*_internals.md` — FATAL under `--strict`.
- Q&As go under `## 12. Interview Questions with Answers`, each with a `**Short:**` line of
  15-220 characters as the first non-blank line of the answer.
- Tag code fences ` ```ts ` / ` ```js ` / ` ```css `, not ` ```typescript `.
- Say **"client hydration"**, never bare "hydration" — the word already means feed-object
  hydration in 14 files across `backend/` and `hld/`, and the MCQ distractor pool will mix
  them.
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

@browser  The browser
javascript_language_semantics
  javascript_language_semantics.md  senior
browser_architecture_and_the_rendering_pipeline
  browser_architecture_and_the_rendering_pipeline.md  senior
the_dom_and_web_apis
  the_dom_and_web_apis.md  senior
css_layout_and_the_cascade
  css_layout_and_the_cascade.md  senior
internationalization_and_intl
  internationalization_and_intl.md  senior
css_animation_and_motion
  css_animation_and_motion.md  senior
the_event_loop_and_scheduling
  the_event_loop_and_scheduling.md  senior, principal
web_workers_and_client_threading
  web_workers_and_client_threading.md  senior, principal
@network  Network and security
http_in_the_browser_and_fetch
  http_in_the_browser_and_fetch.md  senior, principal
cors_cookies_and_the_same_origin_model
  cors_cookies_and_the_same_origin_model.md  senior, principal
browser_security_and_the_client_threat_model
  browser_security_and_the_client_threat_model.md  senior, principal
auth_in_the_browser
  auth_in_the_browser.md  senior, principal
realtime_in_the_browser
  realtime_in_the_browser.md  senior
@toolchain  Runtimes and toolchain
client_memory_and_performance_debugging
  client_memory_and_performance_debugging.md  senior, principal
the_node_and_edge_runtimes
  the_node_and_edge_runtimes.md  senior, principal
modules_bundling_and_the_build_pipeline
  modules_bundling_and_the_build_pipeline.md  senior, principal
package_management_and_supply_chain
  package_management_and_supply_chain.md  senior, principal
linting_formatting_and_code_quality
  linting_formatting_and_code_quality.md  senior
frontend_testing_and_ci
  frontend_testing_and_ci.md  senior, principal
@quality  Quality and delivery
web_performance_and_core_web_vitals
  web_performance_and_core_web_vitals.md  senior, principal
images_media_and_fonts
  images_media_and_fonts.md  senior
accessibility_and_wcag
  accessibility_and_wcag.md  senior
pwa_service_workers_and_offline
  pwa_service_workers_and_offline.md  senior, principal
client_storage_and_indexeddb
  client_storage_and_indexeddb.md  senior
frontend_delivery_and_observability
  frontend_delivery_and_observability.md  senior, principal
case_studies
  hold_a_core_web_vitals_win_across_four_teams.md  senior, principal @quality
  migrate_a_40_package_monorepo_to_vite_8.md  principal @toolchain
  design_a_client_observability_and_rum_pipeline.md  senior, principal @network,quality
  govern_the_third_party_scripts_on_a_commercial_site.md  principal
  remediate_to_wcag_2_2_aa_under_a_legal_deadline.md  principal @quality
-->
