#!/usr/bin/env bash
set -euo pipefail

# Pre-renders every Mermaid fence in the repo to game/diagrams/<hash>.mmz.
#
# Single source of truth for the diagram pre-render, shared by the Pages workflow
# and the Android APK asset build for exactly the reason build_banks.sh is shared:
# this was five duplicated steps in two files, and two copies of a sequence drift.
# A drifted pair means Pages and the APK render diagrams on different inputs — the
# one failure neither surface's smoke test can see, because each is internally
# consistent.
#
# A fence that cannot be drawn FAILS THE BUILD (build_diagrams.mjs exits 1, owner-set
# 2026-07-30). It was non-blocking once, which let 20 broken fences accumulate unseen.
#
# Deliberately NOT here: `rm -rf node_modules`. That is Pages-only — its artifact step
# uploads the whole tree with `path: .`, so node_modules would ship to the CDN. The APK
# build rsyncs a filtered subtree and never sees it.

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

cd "$REPO_ROOT"

npm ci --no-audit --no-fund

# Bundle the iconify icon packs (logos, simple-icons) into game/vendor/ BEFORE the render, so icon
# nodes (product logos) bake into the .mmz and ship offline. Registered from a
# relative fetch on both surfaces, which is why this adds no IS_APK seam.
node scripts/build_icons.mjs

npx --yes puppeteer browsers install chrome >/dev/null

npm test
node scripts/build_diagrams.mjs
