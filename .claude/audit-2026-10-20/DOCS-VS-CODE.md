# Docs vs code backlog: status

Status on 2026-12-22. Source: the docs-vs-code audit of 2026-10-18. Commit `ab05f73e` (2026-10-22) applied most items; each one was checked again against the files on disk and `extract.py` output.

Item ids are the content-agent id for a deferred item, and the doc path plus the audited line number for a verified item. Line numbers are those of the October audit.

## Applied on 2026-12-22

These items had been fixed in October and were stale again, or had a part left over.

| Item | Change |
|---|---|
| `hld/README.md` 554, `hld/CLAUDE.md` 80 | database module count 34 to 40 |
| `README.md` 9, `PRODUCT.md` 9, `game/README.md` 4 and 28 | Q&A total about 22,000 (22,265 in `extract.py`), smallest bank 0.7 MB |
| `python` version-policy items | Python 3.10 end-of-life is in the past tense; two Lines cells in `python/README.md` 382; root `CLAUDE.md` module count 24 to 25; root `README.md` gains the `debugging_and_introspection` row and the case-study link |
| `ml/case_studies/case_studies.md` 226 | Q&A cells of 14 case studies set to the measured count |
| `react/README.md` 471 | Q&A cells for C3, C4 and C7 |
| `frontend_platform/README.md` 432 | Lines cell for `auth_in_the_browser` |
| `typescript` ecosystem pin item | pnpm, npm and Yarn row matched to `frontend_platform/README.md`; Q&A and Lines cells in the build manifest |
| `lld` navigation item | root `README.md` gains the `architecture_patterns` row |

## Already fixed

All other items. No action was needed.

Deferred items by id (number of items):

`backend-1` (1), `cs_fundamentals` (5), `cuda` (5), `database-1` (6), `database-2` (2), `devops-1` (1), `devops-2` (1), `fastapi` (9), `frontend_platform` (7), `go` (1), `hld` (6), `java-1` (2), `java-2` (1), `lld` (4), `llm-1` (1), `llm-2` (1), `llm-3` (1), `llm-4` (2), `ml-1` (1), `ml-2` (3), `ml-3` (1), `python` (6), `react` (1), `spring-1` (2), `spring-2` (1), `technologies` (4), `typescript` (4).

The `backend-1` file rename is done: the page is `backend/auth_and_authorization_systems/authorization_frontier.md`.

Verified items by file and audited line:

- `PRODUCT.md`: 9, 32, 51
- `game/README.md`: 4, 60, 184, 28, 27, 292, 297, 46, 218, 226, 211, 34, 190, 117, 175, 66, 232, 256, 258, 277, 142, 338, 4, 183
- `README.md`: 9, 13, 9, 200, 300, 392, 490, 751, 807, 854, 885, 934, 986, 1093, 1166, 1182, 1253, 1266, 1283, 1343
- `game/CLAUDE.md`: 220, 226, 42, 38, 265, 220
- `DESIGN.md`: 44, 40, 26, 72
- `CLAUDE.md`: 542, 556, 595, 481, 740, 9, 19, 22, 95, 107, 111, 117, 217
- `android/README.md`: 32
- `game/app.js`: 10198, 462, 481, 4295, 9248, 6988
- `game/extract.py`: 490, 711, 24
- `scripts/build_diagrams.mjs`: 12
- `game/style.css`: 3231
- `game/sw.js`: 4
- `scripts/check_render.mjs`: 2
- `scripts/build_icons.mjs`: 29
- `scripts/prerender_diagrams.sh`: 30
- `scripts/build_android_assets.sh`: 8
- `package.json`: 5
- `backend/CLAUDE.md`: 67
- `backend/README.md`: 392
- `backend/case_studies/case_studies.md`: 21, 130
- `book/CLAUDE.md`: 11, 92, 121
- `book/README.md`: 347, 396
- `cs_fundamentals/CLAUDE.md`: 14, 100, 203, 263, 290
- `cs_fundamentals/README.md`: 9, 65, 110, 245, 247, 400, 437, 465, 505
- `cuda/CLAUDE.md`: 116, 137
- `cuda/README.md`: 395, 444
- `cuda/case_studies/case_studies.md`: 5, 68
- `database/CLAUDE.md`: 23
- `database/README.md`: 50, 437
- `devops/CLAUDE.md`: 107
- `devops/README.md`: 9, 65, 373, 593, 649, 661
- `fastapi/CLAUDE.md`: 33, 45, 87, 91, 107
- `fastapi/README.md`: 21, 54, 164, 166, 277
- `fastapi/case_studies/case_studies.md`: 47
- `frontend_platform/CLAUDE.md`: 120
- `frontend_platform/README.md`: 147, 432
- `go/CLAUDE.md`: 141
- `hld/CLAUDE.md`: 46, 59, 80
- `hld/README.md`: 89, 115, 142, 265, 267, 269, 299, 554
- `hld/case_studies/case_studies.md`: 3, 97
- `java/CLAUDE.md`: 48, 57, 93
- `java/README.md`: 22, 74, 216, 218, 382, 415
- `java/case_studies/case_studies.md`: 3, 154
- `lld/CLAUDE.md`: 14, 62, 177, 198
- `lld/README.md`: 50, 54, 150, 379, 386
- `lld/case_studies/case_studies.md`: 3
- `llm/CLAUDE.md`: 20, 115, 143
- `llm/README.md`: 21, 47, 55, 57, 82, 96, 884
- `llm/case_studies/case_studies.md`: 3
- `ml/CLAUDE.md`: 16, 62, 81, 116
- `ml/README.md`: 21, 81, 180
- `ml/case_studies/case_studies.md`: 3, 226, 230
- `python/CLAUDE.md`: 40, 52, 56, 64, 74
- `python/README.md`: 23, 64, 178, 180, 366, 378, 382
- `python/case_studies/case_studies.md`: 3, 54
- `react/README.md`: 449, 471
- `spring/CLAUDE.md`: 8, 63, 100
- `spring/README.md`: 28, 280, 282, 522
- `spring/case_studies/case_studies.md`: 3
- `technologies/CLAUDE.md`: 117, 232, 239, 552
- `technologies/README.md`: 67, 84, 185, 194
- `typescript/CLAUDE.md`: 144

## Left open

- `typescript` ecosystem pins: the npm registry on 2026-12-22 lists TypeScript 7.1.2, ArkType 3.0.11, Valibot 1.6.0, pnpm 12.30.1, npm 12.2.3 and Yarn 4.19.0 as `latest`. The module pages still describe TypeScript 7.1 as a release candidate and ArkType 2. That is a content audit of the section, not a doc fix, so the pin table keeps its dated values.
