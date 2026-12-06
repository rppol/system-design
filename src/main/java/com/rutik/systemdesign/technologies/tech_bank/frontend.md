# Frontend & web platform - technology bank

<!-- tech-bank tier: frontend -->

The 187 tools whose PRIMARY role, the first and best-weighted one, sits in
the **Frontend & web platform** tier. A tool appears in exactly one shard and carries all
of its roles here, so Redis is filed under Caching and still declares its
key-value, rate-limiting, broker and semantic-cache roles.

Record format and the full rules: [tech_bank.md](tech_bank.md).


### Alpine.js
**Short:** Small library that adds reactive behavior to server-rendered HTML through attributes such as x-data and x-on.
**Kind:** tech
**Lang:** js
**Roles:** frontend/ui-framework @1
**Link:** https://alpinejs.dev/

### Analog
**Short:** Full-stack meta-framework for Angular on Vite, with file-based routing, server-side rendering and API routes.
**Kind:** tech
**Lang:** js
**Roles:** frontend/meta-framework-and-rendering @1
**Link:** https://analogjs.org/

### Angular
**Short:** Google TypeScript component framework with dependency injection, signals, a router and a CLI built in.
**Kind:** tech
**Lang:** js
**Roles:** frontend/ui-framework @1
**Link:** https://angular.dev/

### Astro
**Short:** Web framework for content sites that ships static HTML and hydrates only the interactive islands.
**Kind:** tech
**Lang:** js
**Roles:** frontend/meta-framework-and-rendering @1

### AutoAnimate
**Short:** Library that animates list changes in the DOM with one ref and no config.
**Kind:** tech
**Lang:** js
**Roles:** frontend/ui-framework @1

### Autoprefixer
**Short:** PostCSS plugin that adds vendor prefixes based on Browserslist targets.
**Kind:** tech
**Lang:** js
**Roles:** frontend/bundler-and-js-toolchain @1

### axe DevTools
**Short:** Deque accessibility testing tool that finds missing labels, ARIA errors and contrast issues.
**Kind:** tech
**Lang:** js
**Roles:** frontend/web-performance-and-accessibility @1

### axe-core
**Short:** Rules engine that finds accessibility defects in rendered HTML and powers many a11y scanners.
**Kind:** tech
**Lang:** js
**Roles:** frontend/web-performance-and-accessibility @1, devtools/testing-and-mocking @2

### Babel
**Short:** JavaScript compiler that turns JSX and newer syntax into code that older engines can run.
**Kind:** tech
**Lang:** js
**Roles:** frontend/bundler-and-js-toolchain @1

### babel-plugin-react-compiler
**Short:** Babel plugin that applies the React Compiler to memoize components and hooks at build time.
**Kind:** tech
**Lang:** js
**Roles:** frontend/bundler-and-js-toolchain @1, frontend/ui-framework @2

### Base UI
**Short:** Unstyled accessible UI component primitives from the Radix, Floating UI and Material UI authors.
**Kind:** tech
**Lang:** js
**Roles:** frontend/styling-and-design-system @1

### Baseline
**Short:** Browser-support label for a web feature, set when all major engines ship it, used to judge if the feature is safe to use.
**Kind:** spec
**Lang:** js
**Roles:** frontend/browser-platform-apis @1

### bippy
**Short:** Small library that installs the React DevTools global hook before React loads and exposes fiber traversal.
**Kind:** tech
**Lang:** js
**Roles:** frontend/web-performance-and-accessibility @1, frontend/ui-framework @2

### Capacitor
**Short:** Native runtime that wraps a web app in an iOS or Android shell and exposes device features through plugins.
**Kind:** tech
**Lang:** js
**Roles:** frontend/mobile-and-cross-platform @1
**Link:** https://capacitorjs.com/

### Capsize
**Short:** Library that computes CSS font metric overrides to cut layout shift and trim line boxes.
**Kind:** tech
**Lang:** js
**Roles:** frontend/styling-and-design-system @1

### Chakra UI
**Short:** Accessible React component system with style props and theming.
**Kind:** tech
**Lang:** js
**Roles:** frontend/styling-and-design-system @1
**Link:** https://chakra-ui.com/

### CHIPS
**Short:** Cookies Having Independent Partitioned State: browser cookie attribute that keys third-party cookies per top-level site.
**Kind:** spec
**Lang:** *
**Roles:** frontend/browser-platform-apis @1, security/privacy-and-compliance @2

### Chromatic
**Short:** Hosted service that runs visual regression tests on Storybook stories for each pull request.
**Kind:** tech
**Lang:** js
**Roles:** frontend/styling-and-design-system @1, devtools/testing-and-mocking @2

### Chrome DevTools
**Short:** Profiler and inspector built into Chrome: flame charts, layer view, and network and paint debugging for web pages.
**Kind:** tech
**Lang:** js
**Roles:** frontend/web-performance-and-accessibility @1

### Chrome UX Report
**Short:** Public dataset from Google of real-user Core Web Vitals collected in Chrome, queryable by origin and through an API.
**Kind:** dataset
**Lang:** *
**Roles:** frontend/web-performance-and-accessibility @1
**Link:** https://developer.chrome.com/docs/crux

### class-variance-authority
**Short:** Library that makes typed variant APIs that generate class strings from props.
**Kind:** tech
**Lang:** js
**Roles:** frontend/styling-and-design-system @1

### client-only
**Short:** npm package that makes a build fail when a browser-only module is imported on the server.
**Kind:** tech
**Lang:** js
**Roles:** frontend/meta-framework-and-rendering @1

### clsx
**Short:** Utility that joins CSS class names conditionally.
**Kind:** tech
**Lang:** js
**Roles:** frontend/styling-and-design-system @1

### CodeMirror
**Short:** Code editor component that embeds in web pages, with syntax highlighting and an extension system.
**Kind:** tech
**Lang:** js
**Roles:** frontend/ui-framework @1

### Compression Dictionary Transport
**Short:** HTTP shared dictionary compression, RFC 9842: a server sends a delta against a resource the client stored.
**Kind:** spec
**Lang:** *
**Roles:** frontend/browser-platform-apis @1, caching/http-and-cdn-cache @2

### CompressionStream
**Short:** Browser API that gzip or deflate compresses a stream inside the page.
**Kind:** api
**Lang:** js
**Roles:** frontend/browser-platform-apis @1

### Conform
**Short:** Form validation library based on FormData that works without JavaScript.
**Kind:** tech
**Lang:** js
**Roles:** frontend/state-and-data-fetching @1

### Content Security Policy
**Short:** Browser security standard, set as a response header, that limits which scripts and resources a page may load.
**Kind:** spec
**Lang:** *
**Roles:** frontend/browser-platform-apis @1, security/supply-chain-and-runtime-security @2

### core-js
**Short:** Polyfill library for the JavaScript standard library.
**Kind:** tech
**Lang:** js
**Roles:** frontend/bundler-and-js-toolchain @1

### CORS
**Short:** Cross-Origin Resource Sharing: HTTP headers that let a server allow cross-origin browser reads.
**Kind:** spec
**Lang:** *
**Roles:** frontend/browser-platform-apis @1, security/supply-chain-and-runtime-security @2

### CrUX
**Short:** Google Chrome User Experience Report: a field dataset of real-user Core Web Vitals measured in Chrome, grouped by origin.
**Kind:** dataset
**Lang:** *
**Roles:** frontend/web-performance-and-accessibility @1

### CSS anchor positioning
**Short:** CSS module that tethers one element to another, such as a tooltip to its button, with fallback placement when it overflows.
**Kind:** spec
**Lang:** js
**Roles:** frontend/browser-platform-apis @1
**Link:** https://developer.mozilla.org/docs/Web/CSS/CSS_anchor_positioning

### CSS Modules
**Short:** CSS files with locally scoped class names, supported natively in Vite and Next.js.
**Kind:** tech
**Lang:** js
**Roles:** frontend/styling-and-design-system @1

### Dioxus
**Short:** Rust UI framework with a React-like component model that targets the web through WebAssembly, desktop and mobile.
**Kind:** tech
**Lang:** rust
**Roles:** frontend/ui-framework @1, apis-frameworks/web-framework-and-http-client @2

### Docusaurus
**Short:** React static site generator for documentation sites, with versioning, search and MDX support.
**Kind:** tech
**Lang:** js
**Roles:** frontend/meta-framework-and-rendering @1
**Link:** https://docusaurus.io/

### Electron
**Short:** Framework that packages a web app with Chromium and Node.js into a desktop app for Windows, macOS and Linux.
**Kind:** tech
**Lang:** js
**Roles:** frontend/mobile-and-cross-platform @1
**Link:** https://www.electronjs.org/

### Emotion
**Short:** Runtime CSS-in-JS library, the default styling engine of MUI.
**Kind:** tech
**Lang:** js
**Roles:** frontend/styling-and-design-system @1

### esbuild
**Short:** JavaScript and TypeScript bundler and transformer written in Go.
**Kind:** tech
**Lang:** go
**Roles:** frontend/bundler-and-js-toolchain @1

### eslint-plugin-jsx-a11y
**Short:** ESLint plugin that checks JSX for accessibility problems.
**Kind:** tech
**Lang:** js
**Roles:** frontend/web-performance-and-accessibility @1, devtools/static-analysis-and-linting @2

### EventSource
**Short:** Browser SSE client with automatic reconnect and resume.
**Kind:** api
**Lang:** js
**Roles:** frontend/browser-platform-apis @1, apis-frameworks/rpc-graphql-and-streaming @2

### Expo
**Short:** Framework and toolchain for building React Native apps, with a native module API and build services.
**Kind:** tech
**Lang:** js
**Roles:** frontend/mobile-and-cross-platform @1

### Fetch API
**Short:** Browser API for HTTP requests that returns promises, with credentials and CORS controls.
**Kind:** api
**Lang:** js
**Roles:** frontend/browser-platform-apis @1, apis-frameworks/web-framework-and-http-client @2

### Figma
**Short:** Browser-based interface design tool where teams edit shared files together, with a Dev Mode that exposes specs and code.
**Kind:** tech
**Lang:** *
**Roles:** frontend/styling-and-design-system @1
**Link:** https://www.figma.com/

### Firefox DevTools
**Short:** Firefox browser inspector with a grid inspector and font and inactive-CSS panels.
**Kind:** tech
**Lang:** js
**Roles:** frontend/web-performance-and-accessibility @1

### Firefox Profiler
**Short:** Firefox browser profiler for CPU and allocation traces with shareable links.
**Kind:** tech
**Lang:** js
**Roles:** frontend/web-performance-and-accessibility @1

### Floating UI
**Short:** Library that positions popups, tooltips and menus with collision handling.
**Kind:** tech
**Lang:** js
**Roles:** frontend/styling-and-design-system @1, frontend/ui-framework @2

### Flutter
**Short:** Google UI toolkit that draws its own widgets from one Dart codebase for mobile, web and desktop apps.
**Kind:** tech
**Lang:** *
**Roles:** frontend/ui-framework @1
**Link:** https://flutter.dev/

### focus-trap
**Short:** Library that traps keyboard focus inside a container.
**Kind:** tech
**Lang:** js
**Roles:** frontend/ui-framework @1

### Fontaine
**Short:** Library that generates fallback @font-face rules with font metric overrides.
**Kind:** tech
**Lang:** js
**Roles:** frontend/styling-and-design-system @1

### Gatsby
**Short:** React static site framework that pulls content through a GraphQL data layer and builds pages ahead of time.
**Kind:** tech
**Lang:** js
**Roles:** frontend/meta-framework-and-rendering @1
**Link:** https://www.gatsbyjs.com/

### Google Search Console
**Short:** Google service that reports indexing coverage and the HTML a crawler saw.
**Kind:** tech
**Lang:** *
**Roles:** frontend/web-performance-and-accessibility @1

### gradio ChatInterface
**Short:** Gradio helper that wraps a Python chat function in a ready-made web chat UI for demos.
**Kind:** api
**Lang:** python
**Roles:** frontend/ui-framework @1, llm-apps/agent-framework @2

### Graphcache
**Short:** urql cache exchange that stores query results by entity, so one update refreshes every view of that entity.
**Kind:** tech
**Lang:** js
**Roles:** frontend/state-and-data-fetching @1

### GSAP
**Short:** JavaScript animation library with timelines and sequencing.
**Kind:** tech
**Lang:** js
**Roles:** frontend/ui-framework @1

### hls.js
**Short:** JavaScript HLS player built on Media Source Extensions.
**Kind:** tech
**Lang:** js
**Roles:** frontend/ui-framework @1

### HTML Sanitizer API
**Short:** Browser API that parses and sanitizes HTML into an element with setHTML.
**Kind:** api
**Lang:** js
**Roles:** frontend/browser-platform-apis @1, security/supply-chain-and-runtime-security @2

### htmx
**Short:** Library that adds HTML attributes so elements issue AJAX requests and swap the returned HTML fragments into the page.
**Kind:** tech
**Lang:** js
**Roles:** frontend/ui-framework @1
**Link:** https://htmx.org/

### Immer
**Short:** Library that makes immutable updates by letting you edit a mutable-style draft, using Proxy.
**Kind:** tech
**Lang:** js
**Roles:** frontend/state-and-data-fetching @1

### Import maps
**Short:** Browser feature that maps bare module specifiers like react to URLs, so ES modules load with no bundler.
**Kind:** spec
**Lang:** js
**Roles:** frontend/browser-platform-apis @1
**Link:** https://developer.mozilla.org/docs/Web/HTML/Reference/Elements/script/type/importmap

### IntersectionObserver
**Short:** Browser API that reports when an element enters the viewport.
**Kind:** api
**Lang:** js
**Roles:** frontend/browser-platform-apis @1

### JAWS
**Short:** Commercial Windows screen reader common in enterprise accessibility tests.
**Kind:** tech
**Lang:** *
**Roles:** frontend/web-performance-and-accessibility @1, devtools/testing-and-mocking @2

### jest-axe
**Short:** Jest matcher that runs axe-core accessibility checks in component tests.
**Kind:** tech
**Lang:** js
**Roles:** frontend/web-performance-and-accessibility @1, devtools/testing-and-mocking @2

### Jetpack Compose
**Short:** Android declarative UI toolkit written in Kotlin, where composable functions describe the screen.
**Kind:** tech
**Lang:** *
**Roles:** frontend/mobile-and-cross-platform @1
**Link:** https://developer.android.com/compose

### Jotai
**Short:** Atom-based state library for React with automatic dependency tracking.
**Kind:** tech
**Lang:** js
**Roles:** frontend/state-and-data-fetching @1

### Kotlin Multiplatform
**Short:** Kotlin technology that shares code across Android, iOS, desktop and web, with native or shared UI per platform.
**Kind:** tech
**Lang:** *
**Roles:** frontend/mobile-and-cross-platform @1
**Link:** https://kotlinlang.org/multiplatform/

### Leptos
**Short:** Full-stack Rust web framework with fine-grained reactive signals, server-side rendering and WebAssembly hydration.
**Kind:** tech
**Lang:** rust
**Roles:** frontend/meta-framework-and-rendering @1, apis-frameworks/web-framework-and-http-client @2

### Lexical
**Short:** Text editor framework from Meta that keeps editor state in a model separate from the DOM.
**Kind:** tech
**Lang:** js
**Roles:** frontend/ui-framework @1

### Lighthouse
**Short:** Google tool that audits a web page for performance, accessibility and best practices in a lab run.
**Kind:** tech
**Lang:** js
**Roles:** frontend/web-performance-and-accessibility @1

### Lighthouse CI
**Short:** Runs Lighthouse audits in CI and fails the build when performance budgets or assertions break.
**Kind:** tech
**Lang:** js
**Roles:** frontend/web-performance-and-accessibility @1, platform-delivery/ci-cd-and-release @2

### Lightning CSS
**Short:** Rust CSS parser, transformer and minifier with autoprefixing and syntax lowering.
**Kind:** tech
**Lang:** rust
**Roles:** frontend/bundler-and-js-toolchain @1

### Lit
**Short:** Google library for building web components with reactive properties and templates.
**Kind:** tech
**Lang:** js
**Roles:** frontend/ui-framework @1, frontend/browser-platform-apis @2

### Lottie
**Short:** Library that plays After Effects animations exported as JSON.
**Kind:** tech
**Lang:** js
**Roles:** frontend/ui-framework @1

### MapLibre GL JS
**Short:** Open-source JavaScript library for interactive vector maps.
**Kind:** tech
**Lang:** js
**Roles:** frontend/ui-framework @1

### Material UI
**Short:** React component library that implements Material Design, with theming and a large set of ready components.
**Kind:** tech
**Lang:** js
**Roles:** frontend/styling-and-design-system @1
**Link:** https://mui.com/

### memlab
**Short:** Meta tool that finds memory leaks in web apps from scripted scenarios.
**Kind:** tech
**Lang:** js
**Roles:** frontend/web-performance-and-accessibility @1

### MobX
**Short:** Observable state library that re-runs derived values and views when the observables they read change.
**Kind:** tech
**Lang:** js
**Roles:** frontend/state-and-data-fetching @1

### Module Federation
**Short:** Webpack feature that composes independently deployed bundles at runtime.
**Kind:** tech
**Lang:** js
**Roles:** frontend/bundler-and-js-toolchain @1

### Motion
**Short:** Animation library for the web with WAAPI springs, layout animations and gesture handling.
**Kind:** tech
**Lang:** js
**Roles:** frontend/ui-framework @1

### MUI
**Short:** React component library that follows Material Design, from the MUI organization.
**Kind:** tech
**Lang:** js
**Roles:** frontend/styling-and-design-system @1

### Navigation API
**Short:** Browser API that intercepts navigations and manages history entries, built for single-page app routing.
**Kind:** api
**Lang:** js
**Roles:** frontend/browser-platform-apis @1
**Link:** https://developer.mozilla.org/docs/Web/API/Navigation_API

### Next.js
**Short:** React framework with file-based routing, server components, and server-side and static rendering.
**Kind:** tech
**Lang:** js
**Roles:** frontend/meta-framework-and-rendering @1, apis-frameworks/web-framework-and-http-client @2

### Nitro
**Short:** Server engine under TanStack Start and Nuxt that builds a deployable server with adapters for many hosts.
**Kind:** tech
**Lang:** js
**Roles:** frontend/meta-framework-and-rendering @1, apis-frameworks/web-framework-and-http-client @2

### nuqs
**Short:** Typed URL search-param hooks for React.
**Kind:** tech
**Lang:** js
**Roles:** frontend/state-and-data-fetching @1

### Nuxt
**Short:** Full-stack Vue framework that adds file-based routing, server-side rendering and data loading.
**Kind:** tech
**Lang:** js
**Roles:** frontend/meta-framework-and-rendering @1
**Link:** https://nuxt.com/

### NVDA
**Short:** Free Windows screen reader used to test web accessibility.
**Kind:** tech
**Lang:** *
**Roles:** frontend/web-performance-and-accessibility @1, devtools/testing-and-mocking @2

### OffscreenCanvas
**Short:** Browser API for canvas and WebGL drawing inside a worker.
**Kind:** api
**Lang:** js
**Roles:** frontend/browser-platform-apis @1

### Open Props
**Short:** CSS library of design tokens as plain custom properties.
**Kind:** tech
**Lang:** js
**Roles:** frontend/styling-and-design-system @1

### openapi-fetch
**Short:** Typed fetch wrapper that uses types generated by openapi-typescript.
**Kind:** tech
**Lang:** js
**Roles:** frontend/state-and-data-fetching @1

### Oxc
**Short:** Rust JavaScript toolchain with parser, transformer and minifier, used in Vite 8.
**Kind:** tech
**Lang:** rust
**Roles:** frontend/bundler-and-js-toolchain @1, devtools/static-analysis-and-linting @2

### oxc-transform-react
**Short:** Rust port of the React JSX transform used by Vite for React Compiler support.
**Kind:** tech
**Lang:** rust
**Roles:** frontend/bundler-and-js-toolchain @1

### Pa11y
**Short:** Command-line tool that runs automated accessibility checks on web pages and reports WCAG violations.
**Kind:** tech
**Lang:** js
**Roles:** frontend/web-performance-and-accessibility @1
**Link:** https://pa11y.org/

### PageSpeed Insights
**Short:** Google web page audit that shows Lighthouse lab data and CrUX field data.
**Kind:** tech
**Lang:** *
**Roles:** frontend/web-performance-and-accessibility @1

### Panda CSS
**Short:** Zero-runtime CSS-in-JS with static extraction.
**Kind:** tech
**Lang:** js
**Roles:** frontend/styling-and-design-system @1

### Parcel
**Short:** Zero-config web bundler that supports React Server Components.
**Kind:** tech
**Lang:** js
**Roles:** frontend/bundler-and-js-toolchain @1

### PerformanceObserver
**Short:** Browser API that reports performance entries such as long animation frames.
**Kind:** api
**Lang:** js
**Roles:** frontend/browser-platform-apis @1, frontend/web-performance-and-accessibility @2

### Pinia
**Short:** Official state store for Vue with typed stores, devtools support and no mutations.
**Kind:** tech
**Lang:** js
**Roles:** frontend/state-and-data-fetching @1
**Link:** https://pinia.vuejs.org/

### Popover API
**Short:** Browser API that shows an element in the top layer from HTML attributes, with light dismiss and focus handling and no script.
**Kind:** api
**Lang:** js
**Roles:** frontend/browser-platform-apis @1
**Link:** https://developer.mozilla.org/docs/Web/API/Popover_API

### PostCSS
**Short:** CSS transform pipeline with a plugin API.
**Kind:** tech
**Lang:** js
**Roles:** frontend/bundler-and-js-toolchain @1

### Preact
**Short:** Small React-compatible UI library with the same component API, used to cut bundle size.
**Kind:** tech
**Lang:** js
**Roles:** frontend/ui-framework @1
**Link:** https://preactjs.com/

### Preact Signals
**Short:** Signals state library from the Preact team, with a React binding that updates components when a signal changes.
**Kind:** tech
**Lang:** js
**Roles:** frontend/state-and-data-fetching @1

### ProseMirror
**Short:** Rich text editor toolkit with an explicit document model.
**Kind:** tech
**Lang:** js
**Roles:** frontend/ui-framework @1

### Qwik
**Short:** Web framework that serializes app state into HTML and resumes on the client, so pages load without hydration.
**Kind:** tech
**Lang:** js
**Roles:** frontend/ui-framework @1
**Link:** https://qwik.dev/

### Radix Primitives
**Short:** Unstyled accessible UI primitives for React with asChild composition.
**Kind:** tech
**Lang:** js
**Roles:** frontend/styling-and-design-system @1

### Radix UI
**Short:** Unstyled accessible React primitives for dialogs, menus and other widgets that teams style themselves.
**Kind:** tech
**Lang:** js
**Roles:** frontend/styling-and-design-system @1
**Link:** https://www.radix-ui.com/

### React
**Short:** JavaScript library for building user interfaces from components, with hooks and a concurrent renderer.
**Kind:** tech
**Lang:** js
**Roles:** frontend/ui-framework @1

### React Aria
**Short:** Adobe library of accessible hooks and components, with ARIA wiring built in.
**Kind:** tech
**Lang:** js
**Roles:** frontend/styling-and-design-system @1

### React Compiler Playground
**Short:** Web tool that shows React Compiler output for pasted components.
**Kind:** tech
**Lang:** js
**Roles:** frontend/bundler-and-js-toolchain @1

### React DevTools
**Short:** Browser extension that shows the React component tree and profiles renders and re-render causes.
**Kind:** tech
**Lang:** js
**Roles:** frontend/web-performance-and-accessibility @1, frontend/ui-framework @2

### React Hook Form
**Short:** React form library with uncontrolled fields and proxy-based form state.
**Kind:** tech
**Lang:** js
**Roles:** frontend/state-and-data-fetching @1

### React Hook Form Resolvers
**Short:** Resolvers that connect schema validators to React Hook Form.
**Kind:** tech
**Lang:** js
**Roles:** frontend/state-and-data-fetching @1

### React Native
**Short:** Framework that renders React components as native iOS and Android views, so one JavaScript codebase ships mobile apps.
**Kind:** tech
**Lang:** js
**Roles:** frontend/mobile-and-cross-platform @1
**Link:** https://reactnative.dev/

### React Performance Tracks
**Short:** React 19.2 profiler tracks in the Chrome performance panel for scheduler, render and commit phases.
**Kind:** api
**Lang:** js
**Roles:** frontend/web-performance-and-accessibility @1

### React Query Devtools
**Short:** Devtools panel for TanStack Query keys, freshness and refetches.
**Kind:** tech
**Lang:** js
**Roles:** frontend/state-and-data-fetching @1

### React Router
**Short:** Client-side routing library for React with library, data and framework modes.
**Kind:** tech
**Lang:** js
**Roles:** frontend/meta-framework-and-rendering @1

### React Spring
**Short:** Spring-physics animation library for React.
**Kind:** tech
**Lang:** js
**Roles:** frontend/ui-framework @1

### react-compiler-runtime
**Short:** Runtime polyfill for the React Compiler on React 17 and 18.
**Kind:** tech
**Lang:** js
**Roles:** frontend/bundler-and-js-toolchain @1

### react-devtools-core
**Short:** React DevTools backend as a package for React Native and other renderers.
**Kind:** tech
**Lang:** js
**Roles:** frontend/web-performance-and-accessibility @1, frontend/mobile-and-cross-platform @2

### react-diff-viewer
**Short:** React component rendering side-by-side or inline text diffs, used to show an agent's proposed edits.
**Kind:** tech
**Lang:** js
**Roles:** frontend/ui-framework @1, llm-apps/agentic-environments @3

A React component that takes old and new strings, computes a line diff, and renders it as side-by-side or inline columns with additions and deletions highlighted, word-level changes marked within a line, optional line-folding of unchanged regions and a custom renderer hook for syntax highlighting. Everything runs in the browser with no server round trip.

It is the standard building block for a review-before-apply UI, which is why it turns up in agent tooling: an LLM proposes an edit and the user has to see exactly what would change before approving. Diffing very large files in the browser is the limit — computation and DOM size both grow with the input — so truncate or virtualise, and remember it displays a diff rather than producing a patch you can apply.

### react-error-boundary
**Short:** React error boundary component with reset keys and fallback render prop.
**Kind:** tech
**Lang:** js
**Roles:** frontend/ui-framework @1

### react-scan
**Short:** Tool that highlights React components while they render, to find needless re-renders in a live page.
**Kind:** tech
**Lang:** js
**Roles:** frontend/web-performance-and-accessibility @1

### react-virtuoso
**Short:** React virtualized list with grouping, sticky headers and scroll restore.
**Kind:** tech
**Lang:** js
**Roles:** frontend/ui-framework @1

### react-window
**Short:** React library that virtualizes lists and grids to render only visible rows.
**Kind:** tech
**Lang:** js
**Roles:** frontend/ui-framework @1

### Redux DevTools
**Short:** Browser devtools extension for Redux with time-travel and session export.
**Kind:** tech
**Lang:** js
**Roles:** frontend/state-and-data-fetching @1

### Redux Toolkit
**Short:** Official Redux toolset with createSlice, Immer-based reducers and a standard store setup.
**Kind:** tech
**Lang:** js
**Roles:** frontend/state-and-data-fetching @1

### ResizeObserver
**Short:** Browser API that watches element size changes without forced layout.
**Kind:** api
**Lang:** js
**Roles:** frontend/browser-platform-apis @1

### Rolldown
**Short:** Rust bundler with a Rollup-compatible plugin API.
**Kind:** tech
**Lang:** rust
**Roles:** frontend/bundler-and-js-toolchain @1

### Rollup
**Short:** JavaScript module bundler whose plugin API Rolldown implements.
**Kind:** tech
**Lang:** js
**Roles:** frontend/bundler-and-js-toolchain @1

### rollup-plugin-visualizer
**Short:** Rollup plugin that makes a treemap of bundle module sizes.
**Kind:** tech
**Lang:** js
**Roles:** frontend/bundler-and-js-toolchain @1

### Rsbuild
**Short:** Build tool layered on Rspack with a Vite-style entry point.
**Kind:** tech
**Lang:** js,rust
**Roles:** frontend/bundler-and-js-toolchain @1

### Rspack
**Short:** Rust bundler that accepts webpack configs, loaders and plugins.
**Kind:** tech
**Lang:** rust
**Roles:** frontend/bundler-and-js-toolchain @1

### SameSite
**Short:** Cookie attribute that limits cross-site sending of cookies.
**Kind:** spec
**Lang:** *
**Roles:** frontend/browser-platform-apis @1, security/privacy-and-compliance @2

### Sass
**Short:** CSS preprocessor that adds variables, nesting, mixins and modules, and compiles to plain CSS.
**Kind:** tech
**Lang:** js
**Roles:** frontend/styling-and-design-system @1
**Link:** https://sass-lang.com/

### sendBeacon
**Short:** Browser API that sends data reliably as a page unloads.
**Kind:** api
**Lang:** js
**Roles:** frontend/browser-platform-apis @1

### server-only
**Short:** npm package that fails the build if a server module is imported into client code.
**Kind:** tech
**Lang:** js
**Roles:** frontend/meta-framework-and-rendering @1

### shadcn/ui
**Short:** Copy-in React component collection built on Base UI, Radix or React Aria.
**Kind:** tech
**Lang:** js
**Roles:** frontend/styling-and-design-system @1

### Shaka Player
**Short:** Google JavaScript player for HLS and DASH over MSE.
**Kind:** tech
**Lang:** js
**Roles:** frontend/ui-framework @1

### single-spa
**Short:** Framework-agnostic lifecycle orchestrator for micro-frontends.
**Kind:** tech
**Lang:** js
**Roles:** frontend/meta-framework-and-rendering @1

### size-limit
**Short:** Tool that checks JavaScript bundle size against a budget and fails CI when it grows.
**Kind:** tech
**Lang:** js
**Roles:** frontend/bundler-and-js-toolchain @1, frontend/web-performance-and-accessibility @2

### Solid
**Short:** Reactive UI framework with fine-grained signals and no virtual DOM.
**Kind:** tech
**Lang:** js
**Roles:** frontend/ui-framework @1

### SolidJS
**Short:** UI library that compiles templates to direct DOM updates driven by fine-grained signals, with no virtual DOM.
**Kind:** tech
**Lang:** js
**Roles:** frontend/ui-framework @1
**Link:** https://www.solidjs.com/

### SolidStart
**Short:** Full-stack framework for SolidJS with file-based routing, server functions and server-side rendering.
**Kind:** tech
**Lang:** js
**Roles:** frontend/meta-framework-and-rendering @1
**Link:** https://start.solidjs.com/

### source-map-explorer
**Short:** Tool that shows which source files make up a built chunk using its source map.
**Kind:** tech
**Lang:** js
**Roles:** frontend/bundler-and-js-toolchain @1, frontend/web-performance-and-accessibility @2

### Speculation Rules API
**Short:** Browser API that lets a page declare in JSON which next navigations to prefetch or prerender.
**Kind:** api
**Lang:** js
**Roles:** frontend/browser-platform-apis @1
**Link:** https://developer.mozilla.org/docs/Web/API/Speculation_Rules_API

### Stately Inspector
**Short:** Live visualizer for XState actor transitions.
**Kind:** tech
**Lang:** js
**Roles:** frontend/state-and-data-fetching @1

### Storybook
**Short:** Workshop for building and testing UI components in isolation, with stories, add-ons and visual tests.
**Kind:** tech
**Lang:** js
**Roles:** frontend/styling-and-design-system @1, devtools/testing-and-mocking @2

### Streams API
**Short:** Browser API for incremental reading and writing of streams.
**Kind:** api
**Lang:** js
**Roles:** frontend/browser-platform-apis @1

### Style Dictionary
**Short:** Tool that compiles one design token source into CSS, Swift and XML.
**Kind:** tech
**Lang:** js
**Roles:** frontend/styling-and-design-system @1

### styled-components
**Short:** Runtime CSS-in-JS library, in maintenance mode since January 2024.
**Kind:** tech
**Lang:** js
**Roles:** frontend/styling-and-design-system @1

### Stylelint
**Short:** Linter for CSS that enforces logical properties, specificity and layer usage.
**Kind:** tech
**Lang:** js
**Roles:** frontend/bundler-and-js-toolchain @2

### StyleX
**Short:** Compile-time CSS-in-JS system from Meta that extracts atomic CSS and resolves style conflicts at build time.
**Kind:** tech
**Lang:** js
**Roles:** frontend/styling-and-design-system @1
**Link:** https://stylexjs.com/

### Subresource Integrity
**Short:** Browser feature that pins a third-party file by hash with the integrity attribute.
**Kind:** spec
**Lang:** *
**Roles:** frontend/browser-platform-apis @1, security/supply-chain-and-runtime-security @2

### Svelte
**Short:** Compiler-based UI framework that turns components into small imperative JavaScript, with no virtual DOM.
**Kind:** tech
**Lang:** js
**Roles:** frontend/ui-framework @1

### SvelteKit
**Short:** Full-stack framework for Svelte with file-based routing, server-side rendering and adapters for many hosts.
**Kind:** tech
**Lang:** js
**Roles:** frontend/meta-framework-and-rendering @1
**Link:** https://svelte.dev/docs/kit

### swc
**Short:** Rust-based JavaScript and TypeScript compiler that strips types, transforms JSX and minifies.
**Kind:** tech
**Lang:** rust
**Roles:** frontend/bundler-and-js-toolchain @1

### SwiftUI
**Short:** Apple declarative UI framework for building interfaces on iOS, macOS, watchOS and tvOS in Swift.
**Kind:** tech
**Lang:** *
**Roles:** frontend/mobile-and-cross-platform @1
**Link:** https://developer.apple.com/xcode/swiftui/

### SWR
**Short:** Stale-while-revalidate data fetching hooks for React.
**Kind:** tech
**Lang:** js
**Roles:** frontend/state-and-data-fetching @1

### Tailwind CSS
**Short:** Utility-first CSS framework that generates styles from class names in markup, with v4 on the Oxide engine.
**Kind:** tech
**Lang:** js
**Roles:** frontend/styling-and-design-system @1

### tailwind-merge
**Short:** Library that drops conflicting Tailwind utility classes.
**Kind:** tech
**Lang:** js
**Roles:** frontend/styling-and-design-system @1

### TanStack Form
**Short:** Signals-based form library with native Standard Schema support.
**Kind:** tech
**Lang:** js
**Roles:** frontend/state-and-data-fetching @1

### TanStack Query
**Short:** Library that fetches, caches, dedupes and refetches server state in React and other front ends.
**Kind:** tech
**Lang:** js
**Roles:** frontend/state-and-data-fetching @1

### TanStack Router
**Short:** Type-safe router for React with schema-validated search params.
**Kind:** tech
**Lang:** js
**Roles:** frontend/meta-framework-and-rendering @1

### TanStack Start
**Short:** Full-stack React framework on Vite and Nitro.
**Kind:** tech
**Lang:** js
**Roles:** frontend/meta-framework-and-rendering @1

### TanStack Virtual
**Short:** Headless library that virtualizes long lists and grids in React and other front ends.
**Kind:** tech
**Lang:** js
**Roles:** frontend/ui-framework @1

### Tauri
**Short:** Framework that builds small desktop and mobile apps from a web UI on a Rust core and the system webview.
**Kind:** tech
**Lang:** rust
**Roles:** frontend/mobile-and-cross-platform @1
**Link:** https://tauri.app/

### Trusted Types
**Short:** Browser feature that makes DOM sinks reject unreviewed strings.
**Kind:** spec
**Lang:** js
**Roles:** frontend/browser-platform-apis @1, security/supply-chain-and-runtime-security @2

### tsdown
**Short:** Library bundler built on Rolldown that outputs ESM and CJS bundles with type declarations.
**Kind:** tech
**Lang:** js
**Roles:** frontend/bundler-and-js-toolchain @1
**Link:** https://tsdown.dev/

### Turbopack
**Short:** Rust bundler from the Vercel team, the default bundler in Next.js 16.
**Kind:** tech
**Lang:** rust
**Roles:** frontend/bundler-and-js-toolchain @1, frontend/meta-framework-and-rendering @2

### use-context-selector
**Short:** Community hook for per-field subscriptions over one React context.
**Kind:** tech
**Lang:** js
**Roles:** frontend/state-and-data-fetching @1

### use-sync-external-store
**Short:** React shim package with useSyncExternalStoreWithSelector.
**Kind:** tech
**Lang:** js
**Roles:** frontend/state-and-data-fetching @1

### Valtio
**Short:** Proxy-based state library for React with per-component subscriptions.
**Kind:** tech
**Lang:** js
**Roles:** frontend/state-and-data-fetching @1

### vanilla-extract
**Short:** Zero-runtime CSS in TypeScript with compile-time theme contracts.
**Kind:** tech
**Lang:** js
**Roles:** frontend/styling-and-design-system @1

### Vite
**Short:** Front-end build tool that serves source over native ES modules in development and bundles it for production.
**Kind:** tech
**Lang:** js
**Roles:** frontend/bundler-and-js-toolchain @1

### Vite PWA Plugin
**Short:** Vite plugin that generates the service worker and manifest for a PWA.
**Kind:** tech
**Lang:** js
**Roles:** frontend/bundler-and-js-toolchain @1, frontend/browser-platform-apis @2

### VoiceOver
**Short:** Apple built-in screen reader for macOS and iOS, used to test accessibility.
**Kind:** tech
**Lang:** *
**Roles:** frontend/web-performance-and-accessibility @1, devtools/testing-and-mocking @2

### Vue
**Short:** Component framework with reactive templates and a single-file component format for building web interfaces.
**Kind:** tech
**Lang:** js
**Roles:** frontend/ui-framework @1
**Link:** https://vuejs.org/

### Waku
**Short:** Minimal React framework built around server components.
**Kind:** tech
**Lang:** js
**Roles:** frontend/meta-framework-and-rendering @1

### WCAG 2.2
**Short:** W3C accessibility guidelines for web content, with testable success criteria at levels A, AA and AAA.
**Kind:** spec
**Lang:** *
**Roles:** frontend/web-performance-and-accessibility @1
**Link:** https://www.w3.org/TR/WCAG22/

### Web Animations API
**Short:** Browser API that runs and controls element animations with element.animate.
**Kind:** api
**Lang:** js
**Roles:** frontend/browser-platform-apis @1

### Web Components
**Short:** Browser standards for custom elements, shadow DOM and HTML templates, used to build reusable components with no framework.
**Kind:** spec
**Lang:** js
**Roles:** frontend/browser-platform-apis @1
**Link:** https://developer.mozilla.org/docs/Web/API/Web_components

### Web Crypto API
**Short:** Browser cryptography API with crypto.subtle for hashing and signing.
**Kind:** api
**Lang:** js
**Roles:** frontend/browser-platform-apis @1, security/secrets-and-cryptography @2

### web-vitals
**Short:** Library that measures Core Web Vitals in real user sessions, with attribution for what caused each score.
**Kind:** tech
**Lang:** js
**Roles:** frontend/web-performance-and-accessibility @1

### webpack
**Short:** Module bundler for JavaScript that uses loaders and plugins to build assets into bundles.
**Kind:** tech
**Lang:** js
**Roles:** frontend/bundler-and-js-toolchain @1

### WebPageTest
**Short:** Web performance lab that tests a page on real browsers and shows a frame-by-frame filmstrip.
**Kind:** tech
**Lang:** *
**Roles:** frontend/web-performance-and-accessibility @1

### WebTransport
**Short:** Browser API for HTTP/3 transport that sends data to a server over many streams and datagrams.
**Kind:** spec
**Lang:** js
**Roles:** frontend/browser-platform-apis @1, apis-frameworks/rpc-graphql-and-streaming @2

### why-did-you-render
**Short:** Dev-only patch that logs React re-renders caused by equal props.
**Kind:** tech
**Lang:** js
**Roles:** frontend/web-performance-and-accessibility @1, frontend/ui-framework @2

### XState
**Short:** Statechart library that models a flow as states and transitions and rejects illegal transitions.
**Kind:** tech
**Lang:** js
**Roles:** frontend/state-and-data-fetching @1

### Zustand
**Short:** External store for React with selector subscriptions, built on useSyncExternalStore.
**Kind:** tech
**Lang:** js
**Roles:** frontend/state-and-data-fetching @1
