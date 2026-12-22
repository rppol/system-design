#!/usr/bin/env bash
set -euo pipefail

# Draws every Mermaid fence in the repo to game/diagrams/<key>.mmz, and lists the sizes of the
# drawings in game/diagrams/sizes/<section>.json.
#
# Single source of truth for the diagram build, shared by the Pages workflow
# and the Android APK asset build for exactly the reason build_banks.sh is shared:
# this was five duplicated steps in two files, and two copies of a sequence drift.
# A drifted pair means Pages and the APK draw diagrams from different inputs — the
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

# The diagram build reads the logo packs, so they come first.
node scripts/build_icons.mjs

npx --yes puppeteer browsers install chrome >/dev/null

npm test
node scripts/build_diagrams.mjs --strict
node scripts/build_clips.mjs --strict
