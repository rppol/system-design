# Frontend & web platform - technology bank

<!-- tech-bank tier: frontend -->

The 4 tools whose PRIMARY role, the first and best-weighted one, sits in
the **Frontend & web platform** tier. A tool appears in exactly one shard and carries all
of its roles here, so Redis is filed under Caching and still declares its
key-value, rate-limiting, broker and semantic-cache roles.

Record format and the full rules: [tech_bank.md](tech_bank.md).

### Dioxus
**Short:** Rust UI framework with a React-like component model that targets the web through WebAssembly, desktop and mobile.
**Kind:** tech
**Lang:** rust
**Roles:** frontend/ui-framework @1, apis-frameworks/web-framework-and-http-client @2

### gradio ChatInterface
**Short:** Gradio helper that wraps a Python chat function in a ready-made web chat UI for demos.
**Kind:** api
**Lang:** python
**Roles:** frontend/ui-framework @1, llm-apps/agent-framework @2

### Leptos
**Short:** Full-stack Rust web framework with fine-grained reactive signals, server-side rendering and WebAssembly hydration.
**Kind:** tech
**Lang:** rust
**Roles:** frontend/meta-framework-and-rendering @1, apis-frameworks/web-framework-and-http-client @2

### react-diff-viewer
**Short:** React component rendering side-by-side or inline text diffs, used to show an agent's proposed edits.
**Kind:** tech
**Lang:** js
**Roles:** frontend/ui-framework @1, llm-apps/agentic-environments @3

A React component that takes old and new strings, computes a line diff, and renders it as side-by-side or inline columns with additions and deletions highlighted, word-level changes marked within a line, optional line-folding of unchanged regions and a custom renderer hook for syntax highlighting. Everything runs in the browser with no server round trip.

It is the standard building block for a review-before-apply UI, which is why it turns up in agent tooling: an LLM proposes an edit and the user has to see exactly what would change before approving. Diffing very large files in the browser is the limit — computation and DOM size both grow with the input — so truncate or virtualise, and remember it displays a diff rather than producing a patch you can apply.
