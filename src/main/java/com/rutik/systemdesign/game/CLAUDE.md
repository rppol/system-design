# CLAUDE.md — Game — LORA (Learn Often, Recall Always), by Rutik (browser app, template-exempt)

The `game/` directory is an application, not study content — see
[README.md](README.md) for architecture, features, and how to run it.

## Hard limits (user-set, do NOT change these, in any mode or redesign)

1. **The reader background is pitch black `#000000`, opaque, in BOTH modes.**
   Never translucent, never tinted. The `--rd-bg` token in
   `style.css` must stay `#000000`, and no `[data-mode=...]` block may
   override the reader surface tokens.
2. **Reader prose text is pure white `#ffffff`** (`--rd-text`; changed from
   `#e6e6e6` on 2026-07-03 by owner request). Code blocks and ASCII
   diagrams keep the One Dark palette on their dark islands. A drawn diagram has no box:
   it sits on the reader ground.

## Other invariants

- Vanilla JS + CSS, no framework, and **no runtime dependencies** — the app source
  is hand-authored and ships as-is. CI has *content* build steps (`build_banks.sh`
  → banks + graphs; `scripts/build_diagrams.mjs` → diagram SVGs, see
  the "Diagrams" note below), but none bundle or transform the app
  source, and none add a runtime dep. `package.json`/Puppeteer are **CI-only build
  tooling** (gitignored `node_modules/`), not shipped. The app
  has no diagram engine: it can only show a drawing that the build made.
- **Diagrams are drawn by our own code at build time.** The study files hold Mermaid text,
  because GitHub shows it. `scripts/build_diagrams.mjs` parses that text with Mermaid from
  `node_modules` and draws it with `scripts/diagrams/`: `graph.js` (flowchart, state,
  class; ELK does the layout), `sequence.js`, `charts*.js`, `scenes.js`, `logos.js` and the
  shared `kit.js`. It draws each block for columns of 358, 588 and 900px and drops a view that
  does not help.
  - Output, gitignored: `game/diagrams/<mmKey>.mmz` (gzipped `{ v, ctype, views }`) and
    `game/diagrams/sizes/<section>.json` (the size of each view). The total is about 12 MB.
  - The reader (`renderMermaid`) reads the sizes first and keeps the exact room, so the page
    does not move. It then mounts the one view that fits the real column width, and picks
    again on resize and rotation. Text never goes under 11px: a wider drawing scrolls
    sideways in its own box.
  - `mmPick` in `app.js` and `pick()` in the build use the same rule. Change them together.
  - Raise `MM_REV` in `app.js` when the drawings change, because the reader fetches them
    with `force-cache`.
  - **Each flowchart node has a picture.** `scripts/diagrams/pictures/<section>.json` maps
    the key of a block to `{ node id: name }`. A name is a Phosphor icon (`"gear"`), a scene
    from `scenes.js` (`"scene:cache"`) or `"-"` for a plain dot. A product logo from
    `logos.js` wins over the picture. To show the picture and not the logo, start the name
    with `=` (`"=scene:cache"`).
  - The key is a hash of the Mermaid text. After you change a flowchart, run
    `node scripts/check_render.mjs FILE.md`. It prints the new key and the node ids. Move the
    entry to that key. An entry that no block uses fails `--strict`.
  - The text of a link stands on its line. `check.js` also fails on a link that ends away from
    its node, on nodes in another order than the source, and on names that stand too close.
  - `--strict` (on in `prerender_diagrams.sh`) fails on cut or crossed text and on any
    node, edge, label or value that differs from the source. A block that Mermaid cannot
    draw also fails, because GitHub would show an error there.
- **Product logos.** `scripts/diagrams/logos.js` is the one list. The Tech screen and the
  diagrams both use it. A tool without a readable logo gets none, never a similar one.
  `scripts/build_icons.mjs` writes `vendor/icons-tech.json` (fetched with the first tool
  list) and the three full packs that only the build reads (logos and Phosphor icons). Pages and the APK do not ship
  the full packs.
- **Exactly two APK seams, and no others may exist.** LORA also ships as an
  offline Android APK (see `android/README.md`). The first is
  gated on `IS_APK` (`app.js`, keyed on `location.hostname ===
  "appassets.androidplatform.net"`): the early return in `registerServiceWorker()`
  (every asset is already local; SW registration fails noisily against the WebView
  asset loader). The second, the
  `SDAndroid.saveBackup` native bridge in `exportProgress()` (no browser
  download chrome in a WebView), is deliberately **feature-detected on
  `window.SDAndroid`, not on `IS_APK`**: the code needs the bridge, not the
  hostname, so it degrades correctly anywhere the bridge is absent. The invariant
  is **one functional `IS_APK` use plus the definition**; `grep -c IS_APK app.js`
  reports **2**. Every other line must render byte-identically on Pages and in the APK.
- **`html.is-apk` is NOT a third seam.** The class is wrapper-injected
  (`MainActivity.onPageFinished` stamps it on `<html>`) and is a presentation-only
  CSS hook: `app.js` logic never branches on it — in the reader
  it only hides the close button (system Back closes the page). The phone bars come from
  the `#reader` container query in `ui.css`, on both surfaces. Add APK presentation via an
  `html.is-apk`-scoped CSS rule, never a new `IS_APK` branch (`grep -c IS_APK
  app.js` must stay **2**).
- **Pages-only (2026-07-03): `localStorage` `sd_progress` is the single source of
  truth and the single write path for all progress.** There is no server, no
  `/api`, no database, and no local scheduling stack. Every `localStorage` write —
  progress and UI prefs alike — goes through the quota-safe `safeSet()` wrapper
  (wraps `localStorage.setItem`, never throws, shows a one-time toast nudging
  export on first failure), except the one-shot backup-import path, which
  deliberately writes `BACKUP_KEYS` raw inside its own try/catch so a failed
  restore is loud; `saveSessionLocal()` remains the session-aggregate path
  (streak, XP, history, reviews) and persists via `safeSet()` underneath. The reader fetches
  content at `../<path>`; **export/import from the Progress screen is the only
  backup path** between browsers.
- **The mirror-seam rule is DEAD** — there is no server to sync to, so there is no
  round-trip and no `POST`. A finished session writes straight to `localStorage`.
- **All persisted fields are additive** — never rename, repurpose, or drop an
  existing `sd_progress` field (old exports must still import). New state = a new
  field or a new `sd_*` key. `sd_last_mastery` (Home-render accuracy snapshot for
  the mastery-delta shine) is the only key E2 added.
- **The moments engine (`queueMoments`/`moment`) is the single celebration
  system** — level-ups, tier promotions, streak milestones, capsules, cleared
  backlog, goal all queue through it; do not add a parallel overlay/toast for a
  milestone. **`bonusXp` is the only XP side-channel** (everything above
  `correct × 10` — combos, boss, recall, double-down, seal — lands in it).
- **Deterministic randomness only** for anything that must survive a reload
  (gauntlet recipe, flip selection): seed on `todayISO()` via `cyrb53`/
  `mulberry32`/`seededShuffle`, never `Math.random()`.
- All app colors flow from tokens on `:root` in `style.css`; `data-mode` on `<html>` sets dark
  or light. Any new color uses a token or `color-mix`, and must read in both modes.
- Screen styles live in the `[UI:<screen>]` blocks of `ui.css`. Follow `DESIGN.md` at the repo
  root: no boxes around content, one `.pill` per screen, and no text that wraps in a pill or
  leaves the screen from 320px up.
- Open every menu, popover, and sheet through `openPanel()` or `togglePanel()`, so that Esc,
  Back, focus, and `closeTop()` work.
- Date/time math flows through `todayISO()` / `nowHM()` (honoring the `?qa_date=` /
  `?qa_time=` QA seams); animations are `prefers-reduced-motion`-gated.
- Question ids are content-stable hashes (`module#md5(module|question)[:12]`);
  never revert to position-based ids — they orphan spaced-repetition state.
- `extract.py` emits, per question: `id`, `section`, `module`, `moduleName`,
  `sourceFile`, `difficulty`, `question`/`questionMd`, `answerFull`/`answerFullMd`,
  `correct`/`correctMd`, `distractors`/`distractorsMd`, `distractorIds`, `concepts`.
  **Re-run `python3 extract.py` after editing any module's Q&A**, then reload.
- **`index["career"]` comes from `build_career.py`**, which reads the page list in
  `career/README.md` and the pages. It holds `levels`, `placement`, `tracks` (each with its
  step keys, and `parent` for a side track), `steps`, `shared` (the proof ids for each level)
  and `proofs` with their tasks. A side track has its own steps with the proofs already
  replaced, so a reader of the index needs no special case.
  `career` is in `SKIP_SECTIONS`, so it has no bank, no `STUDY_ORDER` entry and no quiz.
  A format error fails `--strict`. A source older than 180 days only prints a warning. The
  format is in `career/CLAUDE.md`. After a parser change, run `python3 test_career.py`.
- **The Career screens are `#/career` (next task), `/path`, `/track/<id>`, `/proof/<id>` and
  `/start[/<level>]`**, all in `renderCareer()`. Study lists every track (`careerSection()`), and
  `/track/<id>` shows a track that the user did not choose, without progress (`careerBrowse()`). `sd_career` stores the track, the start level, the done tasks and the
  passed proofs. `careerNext()` works out the rest on each paint, so do not store it. A career page
  gives no XP and no read mark, and Study's "Continue with" never points at one (`isCareer()`).
- **`tech_index.json` is GENERATED and gitignored, like every other bank artifact.**
  Its source is `technologies/tech_bank/*.md` (a taxonomy file plus 19 tier shards);
  `build_tech.py`'s `build_tech_bank()` parses it, validates it, and writes the JSON at the
  game root. It was committed only because deriving a tool's roles needed a judgement
  pass — that judgement lives in markdown now, so **the `[BANK]` comment's old "NOT
  CI-regenerable" claim is dead.** The bank directory is excluded from BOTH `extract.py`
  walks by exact path (`TECH_BANK_DIR`), and a `## NN.` template heading anywhere under
  it fails `--strict`. `scripts/build_banks.sh` guards existence, at least 18 tiers, non-empty
  tools, and the **round-trip**: every record must still carry `k`/`r`/`l`/`s` and no key
  beyond those plus the optional authored description `d`. The file lives at the game
  ROOT, not in `questions/`, so the APK smoke test's `BANKS == SEC + 3` is unaffected.
- **The Technologies screen's per-render derivations are PRECOMPUTED into
  `questions/tech.json`.** Same philosophy as `build_diagrams.mjs`, which draws
  the diagrams before the app needs them: `h` is the lowercase, pre-joined search haystack per tool (name + every
  citing module's title and blurb + the bank's authored short line and description — the
  short line was never searchable before), `s` is the row's section list, top-level
  `secs` lists the sections present (the select orders them with `sectionsInOrder()`), and
  `deep` replaces a whole-index pass over ~5,800 use-pairs. The
  `trade` array arrives sorted by section then `STUDY_ORDER` position, so the runtime sort
  is a stable no-op. **Deliberately left at runtime:** the tradeoff tab's own haystack
  (+53.5 KB gzip to save ~1.7 ms) and every facet count — `tierCounts`/`roleCounts` depend
  on the *other* active facets and the live query, so they genuinely cannot be precomputed.
- **The pinned deep-dive row is AUTHORED, in `build_tech.py`'s `PRODUCT_DEEP_DIVES` /
  `CONCEPT_DEEP_DIVES`** — `deep` in `tech.json` is where it lands. It used to be
  `m.m.startswith("technologies/")`, right only while `technologies/` was the one place a
  product page could live. The placement rule ("a product lives in the section owning its
  DOMAIN; `technologies/` is for the homeless ones") put Kafka and RabbitMQ in `backend/`,
  Redis, Elasticsearch, Postgres and MySQL in `database/`, PyTorch and MLflow in `ml/`,
  FAISS and vLLM in `llm/`, Pydantic in `fastapi/`, the JVM in `java/` and OpenTelemetry in
  `devops/` — thirteen product deep dives the screen linked none of. **The filename is not
  a safe rule either**: ten pages match `*_deep_dive` / `*_internals` and teach a CONCEPT
  (caching strategies, TCP/IP, character encoding, indexing, the asyncio event loop), and
  filing those as tools would be worse than the omission. Hence two explicit sets keyed on
  `"<module>/<source file>"`, so a deep-dive SUB-FILE addresses precisely and anything
  under `technologies/` is pinned with no entry. **A page matching the pattern and listed
  in NEITHER set is FATAL under `--strict`** (`_deep_dive_pins` → `deepErrs` → `bank_errs`);
  without it the next product page is silently absent from the screen on a green build. The
  guard earned itself on its first run, catching
  `python/asyncio_and_event_loop/event_loop_internals.md`, an `*_internals` sub-file the
  author's own enumeration missed. **`app.js` has no browser-side fallback here, on
  purpose** — product-vs-concept is a judgement call that cannot be derived at runtime, so
  `idx.deep || []` and an empty row is the honest degradation. Cards carry their SECTION's
  accent and name that section, so a reader can see RabbitMQ lives in Backend.
- **`STUDY_PATHS` in `app.js` is `let STUDY_PATHS = {}` — a runtime cache, NOT a
  source.** The old 31 KB hand-maintained literal is gone; `boot()` fills it from
  `questions/paths.json`, generated by `extract.py` and gitignored exactly like the
  question banks. **There is no array here to edit.** Membership — and the whole file
  inventory — is declared ONCE per section, in the `<!-- study-paths -->` block in
  `<section>/README.md`. The block lists every module, every file that module owns
  (module page AND deep-dive sub-files) and every case study, each tagged with the tiers
  it belongs to or `-` for Full path only:

      supervised_learning
        supervised_learning.md   senior
        decision_trees.md        senior
        bayesian_methods.md      -

  A module line is at column 0, its files indented. **Content files carry NO structural
  metadata** — a module page or deep-dive sub-file holds its topic and nothing else. This
  moved out of the content files so one place shows a section's whole shape; before that
  it was a genuine dual source (a README table plus an array in `app.js`, hand-synced).
  `_section_inventory()` parses the block and `build_paths_from_markers()` derives
  `{senior, principal, seniorFiles, principalFiles, cases:{senior,principal}}` from it.
  Case studies use the pseudo-module `case_studies` in the same block, and drive the
  Level filter on the Case Studies tab.

  **The inventory is enforced in BOTH directions and is FATAL under `--strict`:** a file on
  disk missing from the block, a listed file that does not exist, a `STUDY_ORDER` module
  the block omits, or a block entry `STUDY_ORDER` does not know. That guard is the whole
  point — the old failure was silent, a new sub-file either invisible to every tier or
  dragged into all of them, with a green build either way.

- **Areas filter a section by sub-topic.** A column-0 `@id  Label` line in the block is an
  area header. It owns every module stanza below it, up to the next header:

      @gpu  NVIDIA CUDA
      kernels
        kernels.md   senior
      @amd  AMD ROCm
      hip
        hip.md       -
      case_studies
        port_to_mi300.md   - @amd
        shared_case.md     senior

  Header order is chip order. Module order still comes from `STUDY_ORDER`. Header prose
  stays indented above the first header. A `case_studies` line may end with
  `@id[,id...]`. An untagged case is shared, so every selection shows it.
  `build_paths_from_markers()` emits `areas: [{id, label, modules}]` and
  `caseAreas: {"<sec>/case_studies/<file>": [id, ...]}` for each section. The reader's
  choice persists in `sd_study_areas` as `{section: [id, ...]}`. **Never rename an area
  id.** Readers store it, and a stored id that no longer exists drops their filter back to
  All. Change the label instead.

  FATAL under `--strict`: a section with modules and no area header, a stanza above the
  first header, a module under two headers, a duplicate id, a header with no label, an
  area with no module, an unknown or malformed case tag, and a tag on a non-case line.
  The filter applies to the Study section page, the Study home tiles, Practice topics,
  and the Practice section count. Progress cabinets, Today, quests, the palette, Weak,
  interview, reviews, gauntlet, codex, the coach and the reader stay section-wide on
  purpose. `book` has one area, so it shows no chip row. After a parser change, run
  `python3 test_study_areas.py` from `game/`.

- **Two tiers, `senior` and `principal`, and they nest (owner-set 2026-12-07).** Senior
  is the craft (build it, debug it at 3am); principal is every Senior file plus the
  judgment material (which approach at what cost, what migration, what you tell a team
  *not* to do). A file tagged `senior` also carries `principal`. Root `CLAUDE.md` lists
  the sections already converted. The Study view renders Full always, then Senior / Principal each iff that
  tier has members, then Case Studies iff the section has >= 2 — the switch shows only
  when >= 2 options exist. Path choice persists in `sd_study_path`; the Case Studies
  tab's own Level filter (All / Senior N / Principal N) persists **independently** in
  `sd_case_tier`, so you can browse Senior case studies from the Full module tree.
- **Order is never declared — `STUDY_ORDER` imposes module order during derivation**, so
  every tier is an ordered subset by construction and the old "order deviates" warning is
  structurally impossible. WITHIN a module, file order is the order the README block lists
  them (module page first), and **both tiers share that one order — a tier is a filter over
  it, not its own sequence.** What `check_wiring()` still enforces: 2-segment module ids,
  tier members present in `STUDY_ORDER`, `<tier>Files` keys in-tier with real files
  including the module page, and case-study paths that resolve outside excluded dirs.
- **The section README's tier table is GENERATED, not written.** It sits between
  `<!-- study-path-table <tier> -->` and `<!-- /study-path-table -->`; `python3
  extract.py --write-paths` rewrites it from the markers, and `--strict` fails the
  deploy when what is on disk does not byte-match what would be regenerated. Hand-
  editing it is an error. `--write-paths` only FILLS blocks that already exist —
  placement is editorial, so a section gaining a tier pastes the empty marker pair once
  by hand. CI checks rather than writes on purpose: mutating content files it never
  commits would make Pages serve a table GitHub does not show. The `#` column is the
  module's position in the FULL path, so the gaps show what the tier skips, and the
  "Not in this path" line beneath is `full - tier`, also generated.
- **Sections with no tiers, and sections with only one.** `book` and `technologies`
  tag no file with a tier. Both are in `paths.json` for their areas, with empty tier
  arrays, so they show no tier tabs. `book` has no
  interview subset to cut from chapter summaries (and its 3-segment ids would fail the
  2-segment tier check outright); `technologies` has TWELVE modules and has
  therefore passed the ">= 4 modules" threshold that was supposed to trigger tiering —
  it stays untiered by a live deferral recorded in `technologies/CLAUDE.md`, not because
  it is too small. The section has deep-dive sub-files, so its two tiers
  could differ per file as well as by module membership. This is an open decision, not a
  settled rule. `cs_fundamentals` has a Senior tier and **zero principal modules**:
  `check_wiring()` skips a tier whose markers declare none, so demanding a Principal
  heading there is a false alarm, not a gap.
- **The book section navigates one level deeper than every other section** (owner-set
  2026-07-16; module ids are `book/<book_slug>/<chapter>`, three segments). Three
  pieces in `app.js` implement it, all keyed on `BOOK_LABELS` + `bookOf()`:
  (1) `#/study/book` renders `renderBookPicker()` — one card per book in
  `STUDY_ORDER.book` order — and `#/study/book/<book_slug>` renders the standard
  serpentine chapter graph scoped to that book (`openStudySection` parses the scope
  from the route); (2) `buildModuleNav()` wraps the reader sidebar's chapter list in
  collapsible per-book groups (`readerBooksOpen` session Set; the current page's book
  auto-opens); (3) module-key resolution matches by prefix against the real module
  list — never assume 2-segment `path.split("/").slice(0, 2)` module keys, book ids
  are 3 segments. **Adding a book = a `BOOK_LABELS` entry (`{ name, author, short }`)
  + `STUDY_ORDER.book` entries**; a missing label degrades to a title-cased slug (no
  author/short), never a broken screen. No other section may nest — the picker and
  sidebar grouping activate only when module ids match `book/*/*`.
- **Module ids are 2 segments; a module's FILES may sit one level deeper.** `book` is the
  only section whose module ids nest (above). But several sections keep files in
  sub-directories of a module — the `lld` pattern folders, e.g.
  `lld/creational/prototype/prototype.md`. `extract.py` folds those into the parent module
  (`lld/creational`) and puts the extra path in `sourceFile` (`prototype/prototype.md`),
  exactly the way a flat deep-dive sub-file already folds in. Emitting a 3-segment key
  instead would fail `check_wiring()` (absent from `STUDY_ORDER`) and break the Pages
  deploy.

  Consequence for `app.js`: **`dirname(path)` is not the module id.** Use
  `splitModulePath(path)` — a longest-prefix match against `state.index.files` returning
  `{ mod, file }`, where `file` IS the bank's `sourceFile`. Three call sites depend on it
  (`appendEvalBlock`, `appendWhatNext`, `navCtx`'s current-index lookup); each would
  silently lose its quiz or its nav on a nested page without it. `fileLabel(file)` is the
  matching display helper: since the 2026-07-30 rename every page is named for its own
  folder, so the basename alone titleizes correctly and the `readme.md` branch inside it
  is a legacy fallback for a section landing page opened directly, not the normal path.
  `modulePage(mod)` (the `app.js` twin of `extract.py`'s `_module_page`) is how the UI
  tells a module's own page from its sub-files — that is what labels it "Overview" in the
  sidebar and the sub-file picker. Never hard-code `"README.md"` or strip a literal
  `/README.md`: doing so was a silent no-op after the rename and collapsed the reader's
  whole file tree to flat rows.
- **Answers may be written as blockquotes.** `parse_md` strips a leading `> ` per line when
  accumulating an answer. The lines are flattened into one space-joined string, so the
  marker could never render as a blockquote anyway — it would only leak a literal `"> "`
  into the MCQ option, which it did for 9 `lld/pattern_comparisons` questions.
