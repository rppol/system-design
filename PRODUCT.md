# PRODUCT.md — LORA (Learn Often, Recall Always), by Rutik

A personal daily-learning PWA built over the owner's own study repository: the repo is the content, the game makes showing up every day the easy part.

---

## What It Is

A static single-page application deployed on GitHub Pages. The repository itself is the CMS: every module page and deep-dive sub-file feeds the app, and `game/extract.py` is the build step that turns their interview Q&As, over 22,000 across every content section, into a multiple-choice question bank. On top of that bank sit a 5-minute MCQ blitz, an SM-2 spaced-repetition review deck, and a full-content reader, so studying the repo and playing the game are the same activity.

---

## Audience & Register

Single user — the repo owner. This is a product/tool for one person, not a service: no accounts, no social features, no telemetry. Every design decision optimizes for the owner's daily loop, not for growth.

---

## Problem

The problem is consistency, not content. The repo already holds more study material than anyone could exhaust; what fails is the habit around it:

- **Nudge** — nothing chooses what to study today, so nothing gets studied.
- **Boredom** — re-reading long files does not survive contact with a tired evening.
- **Friction** — any setup step (server, install, build) is a reason to skip a day.
- **Invisible progress** — without a ledger, weeks of effort feel like nothing happened.

---

## Surfaces

| Surface | Route | What it does |
|---------|-------|--------------|
| Today | `#/home` | Coach pick of the day, blitz launcher, review-due count, weak spots, drills, streak display |
| Practice | `#/practice`, `#/practice/<due\|weak\|interview>`, `#/topics/<section>` | Sections by mastery, due reviews, weak spots, interviewer entry, sub-topic picker |
| Quiz | `#/quiz/<section\|review\|weak>` | 5-minute blitz; redemption round, Skip-then-teach, card flip, confidence rating |
| Interviewer | `#/interview/<section>` | 12-question core-to-advanced escalation; unlocks at Silver in that section |
| Gauntlet | `#/gauntlet` | Daily sealed 10-question run, same 10 for the day, one attempt |
| Study | `#/study`, `#/study/<section>`, `#/study/book/<book>` | Full / Senior / Principal / Case Studies paths per section, filtered in the View menu |
| Reader | `#/reader/<path>` | One-Dark full-content reader with think-first recall prompts and continue-your-path navigation |
| Tech | `#/tech` | Repo-wide technology index |
| Progress | `#/progress` (`#/insights` for the insights view) | Insights, activity ledger, export/import of all state |
| Awards | `#/awards` | Awards and interview passes |
| Topics | `#/codex` | Every module, and how well it is held |
| Week | `#/debrief` | Weekly summary, XP per day, and quests that start a deck |
| Command palette | Cmd/Ctrl+K or `/` | Jump to any surface or section from anywhere |

---

## Career Path

The `career/` section answers a different question from the quiz: what to do next to reach the next engineering level. It holds step pages with proofs, pass lines, and tasks, and the build puts them into `questions/index.json` under `career`. It has no quiz questions, because hiring facts expire. It never promises an interview, an offer, or a promotion, and it gives no readiness percentage, XP, or streaks.

---

## Hard Limits

These are constraints the product treats as non-negotiable:

- **Reader is pitch black**: `#000000` background with `#ffffff` prose in both modes; nothing may tint it.
- **Vanilla JS/CSS, no bundler, no frameworks**: the app source ships as written; CI generates only content artifacts (question banks, graphs, pre-rendered diagrams, icon packs). The pinned Mermaid engine is the sole runtime dependency, loaded only for a fence with no pre-rendered asset.
- **Pages-only** — no server, no API, no database, no scheduler. If it cannot run as static files, it does not ship.
- **`localStorage` (`sd_progress`) is the single source of truth** — all streaks, mastery, and review state live there.
- **Export/import is the only backup** — there is no cloud sync to fall back on.
- **Persisted fields are additive-only** — new code must read old saves; existing fields are never repurposed or removed.

---

## Out of Scope

Accounts and login, any server component, cloud sync, JS frameworks, Play Store publishing, hearts/lives-style punishment mechanics, and social features (leaderboards against other people, sharing, feeds). These are permanent non-goals, not backlog items.

---

## Android APK

LORA also ships as a fully-offline personal build: a raw-WebView wrapper around
the same static app, packaged with the whole repo's content and a vendored
Mermaid renderer, assembled and signed on CI and published as a GitHub Release
on every push to `main`. It is sideload-only — no Play Store, no distinct
backend — and progress is carried across from the Pages site with a one-time
export/import. See `android/README.md`.

---

## Pointers

- `src/main/java/com/rutik/systemdesign/game/README.md` — architecture and feature inventory
- `src/main/java/com/rutik/systemdesign/game/CLAUDE.md` — authoring contract and maintenance rules
