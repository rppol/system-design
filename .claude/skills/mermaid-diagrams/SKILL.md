---
name: mermaid-diagrams
description: Create, convert, or validate Mermaid diagrams (flowchart, sequence, state, xychart, pie, quadrant, timeline, sankey) in this study repo. Use when adding or converting ANY diagram in a study file — the goal is the most visually appealing form that conveys the info accurately. Also use when asked to "convert this ASCII to Mermaid", "make this diagram colorful", or "add a diagram". Invoke BEFORE writing any mermaid fences.
---

# Mermaid Diagrams

**Policy (owner-set, 2026-07-02): appeal-first.** The old "ASCII only" default is
retired for study files. Pick whichever renderable form conveys the information
most accurately AND most appealingly. In practice that means the **Mermaid
diagram family is preferred** wherever it expresses the concept; ASCII remains
only for shapes Mermaid genuinely cannot draw (see below). The first Mermaid
file was `llm/fine_tuning/lora.md`.

The study file holds Mermaid text. GitHub shows it with its own Mermaid. The app does not run
Mermaid: `scripts/build_diagrams.mjs` parses the text and draws it with our own code in
`scripts/diagrams/`, once for each column width. A fence must work in both places.

---

## Four style rules (non-negotiable — owner-set 2026-07-07)

Every Mermaid diagram in this repo must satisfy all four:

1. **Colour every node.** Copy the One-Dark `classDef` block (see [Color System](#color-system)) and give *every* node a semantic class, colour by role, never leave a node unclassed. A node without a class is grey, so its colour has no meaning.
2. **Horizontal-first.** Default to `flowchart LR`. Use `TD`/`TB` only when the topology is genuinely vertical (a tall hierarchy, a top-down lifecycle) or when an `LR` row would be too wide — then group with `subgraph`s rather than one endless line. `sequenceDiagram`/`stateDiagram-v2`/`xychart-beta` keep their natural orientation.
3. **No spillover text.** Keep node labels to a few words; wrap long labels with `<br/>` rather than letting text overflow the box. The app wraps a long label. GitHub does not.
4. **Rounded corners.** The app draws no boxes in a flowchart. For GitHub prefer rounded node shapes (`id(label)` round, `id([label])` stadium) over sharp `id[label]` rectangles. Never hand-set a light fill or a square-corner override.

---

## Pictures

Give each flowchart node a picture. The app draws a flowchart node as a picture with its name. The picture has the colour of the
`classDef` hue. GitHub does not show pictures, so the label must say everything.

`scripts/diagrams/pictures/<section>.json` holds one entry for each flowchart:

```json
"24q96epx49g-r2": {"req": "scene:request", "gw": "scene:gateway", "db": "database", "ok": "-"}
```

| Value | Draws |
|-------|-------|
| `"scene:NAME"` | our own scene from `scripts/diagrams/scenes.js` |
| `"NAME"` | the duotone icon of the Phosphor set |
| `"-"` | a plain dot, or a small diamond for a decision |
| `"=scene:NAME"`, `"=NAME"` | this picture, also when the label names a product with a logo |

- Take the scene for a common part: server, service, cache, queue, worker, database replica,
  balancer, gateway. One part has one picture in all sections.
- Pick the picture for what the node does. If nothing fits, use `"-"`. A wrong picture is
  worse than a dot.
- A label that names a product in `logos.js` shows the logo. No entry is necessary.
- A label with a short value (`7`, `O(1)`) stands inside a circle. Use `"-"`.
- Do not give two nodes with a different meaning the same picture in one diagram.
- The key is a hash of the Mermaid text, so a changed flowchart has a new key.
  `node scripts/check_render.mjs FILE.md` prints the key and the node ids of each flowchart
  that has no entry.

State and class diagrams, sequences and charts have no entries.

---

## Decision: which form?

Match the concept's *topology* to a diagram type. Run this before touching any
diagram.

| Concept shape | Best form |
|---------------|-----------|
| Directed flow, branching pipeline, forward/backward pass | `flowchart LR` / `TD` (One-Dark classDefs below) |
| Actor-based request/response chain | `sequenceDiagram` |
| Lifecycle / mode transitions | `stateDiagram-v2` |
| Comparing magnitudes (was: ASCII bar chart) | `xychart-beta` bar; line for trends/curves |
| Proportions of a whole | `pie` |
| Two-axis positioning / tradeoff space | `quadrantChart` |
| Evolution over time, version history | `timeline` |
| Flow volumes splitting/merging | `sankey-beta` |

### Keep ASCII only when ANY of these hold (Mermaid cannot draw it):
- **Constraint grid / matrix / token×token mask / value table** — no Mermaid grid primitive
- **Column-aligned memory/layout maps** where character alignment IS the information
- **Vector/angle geometry sketches**
- The diagram would merely restate a sentence the text already gives — then use no diagram at all

Before/after deltas and threshold axes, formerly kept ASCII, should now become
grouped `xychart-beta` bars or a labeled `quadrantChart`/`xychart-beta` band when
that reads better; keep the ASCII version only if the chart form loses information.

---

## Color System

Every Mermaid flowchart in this repo uses this One-Dark palette. Copy the
classDef block verbatim at the top of every new diagram and assign the semantic
class that matches the node's role.

```
classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a
```

| Class | Color | Semantic Role |
|-------|-------|---------------|
| `io` | Blue `#61afef` | Input/output tensors, data endpoints, user requests |
| `frozen` | Purple `#c678dd` | Frozen/locked parameters, external dependencies, no-gradient paths |
| `train` | Green `#98c379` | Trainable weights, active adapters, learnable components |
| `mathOp` | Orange `#d19a66` | Math operations, summation nodes, transformations |
| `lossN` | Red `#e06c75` | Loss functions, errors, backward-pass sources, critical path |
| `req` | Teal `#56b6c2` | Requests, tagged inputs, consumers |
| `base` | Gold `#e5c07b` | Base models, foundation components, shared resources |

Assign every node exactly one class. If none fits, use the closest analogy
(e.g. a decoder block is `frozen` if it's shared, `train` if it's updated).

### Edge style conventions
- Solid arrow `-->` — forward pass, data flow, normal call
- Dotted arrow `-.->` — backward pass, gradient signal, soft dependency
- Label on edge `-->|"× alpha/r"|`: use for scale factors or transformation names. The app puts
  the text on the line, so keep it to a few words
- The children of one node stand in the order of the source. Write them in reading order. "left"
  and "right" labels, and values around a parent value, set the sides

---

## Diagram Types

Use exactly one of these types per diagram. Pick the one that matches the
concept's *topology*, not its name. **Flowcharts default to `LR` (horizontal-first,
rule 2 above);** reach for `TD` only for genuinely vertical hierarchies.

### flowchart LR — left-to-right pipeline
Best for: sequential processes, adapter bypass paths, request routing.
Fan-out naturally expands downward without overlap.
```mermaid
flowchart LR
    classDef io fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    ...
    x([input]) --> proc["Processing"] --> y([output])
    class x,y io
```

### flowchart TD — top-to-bottom hierarchy
Best for: pipeline stages with subgraph boxes (Data → Training → Serving →
Eval). Subgraphs group phases clearly; avoid when the chart is wide (>5 nodes
per level).
```mermaid
flowchart TD
    subgraph Phase1["Data Pipeline"]
        A["step 1"] --> B["step 2"]
    end
    Phase1 --> Phase2
```

### sequenceDiagram — request/response across actors
Best for: gRPC call chains, OAuth flows, multi-service request paths.
Do NOT use for ML model internals — they are not actor-based.

---

## Authoring Loop

1. **Decide** — run the Mermaid vs ASCII checklist above. Stop if ASCII wins.
2. **Pick type** — `flowchart LR`, `flowchart TD`, or `sequenceDiagram`.
3. **Draft** — write the mermaid fence. Copy the full `classDef` block at the top. Assign a class to every node via `class nodeId className`.
4. **Pictures**: run `node scripts/check_render.mjs <absolute-file.md>`. Add the entry that it prints to the picture file of the section, and choose the pictures.
5. **Check the drawing**: run the same command with `--strict`. Exit 0 means that every fence is drawn with no fault. Then open the file in the game reader (`http://127.0.0.1:8777`), navigate to the file; the diagram renders as SVG with colors. Confirm node colors match semantic roles.
6. **Charts**: name each series when there is more than one (`line "p99" [..]`), start a bar axis at zero, and do not draw the same data two times.
7. **Caption**: add a caption of 1 or 2 sentences below the fence tying the diagram to the insight.
8. **Don't touch** the adjacent ASCII visual-intuition diagrams (grids, charts) in the same file.

### Common failure: stale readerCache
If colors show correctly in the JS test but not in the reader, the reader has
cached the pre-edit version of the file. Fix:
```js
// In browser console while reader is open:
Object.keys(readerCache).filter(k => k.includes("lora")).forEach(k => delete readerCache[k]);
openReaderPath("llm/fine_tuning/lora.md", "LoRA", null);
```

---

## ASCII → Mermaid Conversion Guide

When converting an existing ASCII flowchart to Mermaid:

### Step 1 — Classify the ASCII block
Run the decision checklist. If the block is a grid, bar chart, or number-line,
stop: it stays ASCII.

### Step 2 — Extract topology
From the ASCII art, identify:
- **Nodes** (boxes, circles, labels) — record their text content
- **Edges** (arrows `-->`, `->`, `|`) — record source → target + any label
- **Groups** (dashed box, label above section) — these become `subgraph`

### Step 3 — Assign semantic classes
For each node, decide: is it I/O, frozen, trainable, a math op, loss, request,
or base? Look at what the surrounding text says about that component.
- Weight matrix that is not updated → `frozen`
- Adapter matrix being trained → `train`
- Summation point (`+`) → `mathOp`
- Input or output token → `io`

### Step 4 — Write the mermaid block
```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    %% nodes (topology from ASCII)
    x([x]) --> W["W frozen"]
    x --> A["A · r×k"]
    A --> B["B · d×r"]
    B --> plus((" + "))
    W --> plus
    plus --> h([h])

    %% semantic coloring
    class x,h io
    class W frozen
    class A,B train
    class plus mathOp
```

### Step 5 — Delete the ASCII block
Replace the fenced block (`` ``` `` ... `` ``` ``) in the file with the mermaid
fence. Preserve the surrounding heading and caption sentence; do not rewrite them.

### Step 6 — Keep the visual-intuition ASCII blocks in the same file
Only convert blocks that are flowcharts. Leave constraint grids, bar charts,
and before/after pairs untouched even if they are in the same section.

---

## Node Shape Reference

GitHub draws these shapes. The app draws a picture, and uses the shape only for a decision and a
circle with a value.

| Syntax | Shape | Use for |
|--------|-------|---------|
| `id["label"]` | Rectangle | Weight matrices, model components, processing steps |
| `id([label])` | Stadium/pill | Inputs, outputs, data nodes |
| `id{label}` | Diamond | Decision points, routing conditions |
| `id((" + "))` | Circle with label | Summation / math operation nodes |
| `id[["label"]]` | Double-border rect | Sub-routines, external services |

---

## Where the drawing code is

| File | Draws |
|------|-------|
| `scripts/diagrams/graph.js` | flowchart, stateDiagram-v2, classDiagram |
| `scripts/diagrams/sequence.js` | sequenceDiagram |
| `scripts/diagrams/charts*.js` | xychart-beta, pie, quadrantChart, timeline, sankey-beta, gantt |
| `scripts/diagrams/scenes.js` | our own pictures for common parts |
| `scripts/diagrams/pictures/<section>.json` | the picture of each flowchart node |
| `scripts/diagrams/logos.js` | the list of product logos |
| `scripts/diagrams/kit.js` | colours, text, arrows, icons |
| `scripts/diagrams/check.js` | the checks for cut text, crossed text, order, gaps and a difference from the source |

If a drawing looks wrong, fix the drawer. Do not change the source to work around it.

---

## Gotchas

- **`classDef` must come before the first node definition** in the block. Mermaid
  parses classDef declarations top-down; placing them after node definitions causes
  silent failures where nodes get no class.
- **`class` assignments must be at the bottom** of the diagram, after `end` for all
  subgraphs. A `class` line inside a subgraph body is sometimes ignored.
- **`\n` in node labels** — use `\n` (backslash-n) for a line break inside a label:
  `["W\nfrozen"]`. This works in Mermaid and passes through `esc()` in the reader
  correctly (no entity-encoding issues).
- **`" + "` in circle nodes** — `((" + "))` (circle with space-padded label) renders
  as a small circle. The space padding is intentional for readability.
- **Subgraph title quotes** — `subgraph tr["During Training"]` — the title must be
  double-quoted if it contains spaces. After `esc()` in the reader, `"` becomes
  `&quot;`; the browser decodes this back before Mermaid reads `textContent`. Safe.
- **Em dash `—` in labels** is one Mermaid "character" and renders fine in SVG.
  Middle dot `·` and times `×` also render fine.
- **`[ ]` square brackets in node labels cause syntax errors** — Mermaid's lexer
  treats `[text]` as a rectangle-node shape token anywhere in the source, even
  inside `{...}` diamond or `([...])` stadium labels. Symptoms: "Syntax error in
  text" bomb icon in the reader. Two safe fixes:
  1. Quote the whole node label: `RE{"score each doc (0.0–1.0)"}` (preferred)
  2. Replace `[x]` with `(x)` or omit the brackets entirely
  This applies to edge labels too — `|"[Retrieve]"|` works because it is
  inside a quoted string, but `{[Retrieve] token\ngenerated?}` fails. Confirmed
  in Mermaid v11.16.0.
- **Semicolon inside a `sequenceDiagram` Note/message breaks it** — `;` is a
  statement separator in sequenceDiagram, so `Note over A,B: charge undone; reserve
  kept` either errors or silently spawns stray floating nodes. Use a comma or em dash
  (`—`) instead. This is the single most common non-flowchart error — five separate
  files hit it during the lld/case-study rollout. Confirmed in v11.16.0.
- **Reserved keywords as node/participant ids** — an id that collides with a Mermaid
  keyword breaks parsing: `rect` (the sequenceDiagram background-block keyword),
  `graph`/`end` (flowchart keywords), `class`/`state`. Symptom: `Expecting 'ACTOR', got
  'rect'` or stray behaviour. Fix: rename the id (`rect`→`Sq`, `graph`→`userGraphSvc`)
  and use `as` for the display label. A literal `$` in a classDiagram id (e.g.
  `ArrayList$Itr`) also breaks — use a display alias `class ArrayListItr["ArrayList.Itr"]`.
- **Colon in a `quadrantChart` quadrant label breaks the parser** — `quadrant-4 Sweet
  spot: fast and cheap` errors on the `:` (the `title` line *does* allow a colon, the
  `quadrant-N` labels do not). Drop the colon or replace with an em dash.
- **Parentheses (and the commas inside them) in `quadrantChart` labels break the lexer
  too** — both in `quadrant-N` labels (`quadrant-1 Online on-device (fresh, offline)`)
  AND in data-point labels (`Spanner (2PC over Paxos): [0.55, 0.92]`). "Unrecognized
  text" lexical error. Replace with an em dash or drop the qualifier; the em dash `—`
  and `/` are safe. Confirmed in v11.16.0 (2026-07-16 render sweep: 3 of the 4 real
  parse errors across 435 book fences were this one family).
- **classDiagram generics use tildes, not angle brackets** — write `class Node~K,V~`
  (renders as `Node<K,V>`) and `+get(key K) V`; a raw `<`/`>` misparses as HTML. And
  do NOT put the flowchart `classDef` palette on a `classDiagram`/`sequenceDiagram`/
  `stateDiagram-v2`, those are not flowcharts; leave them unclassed (the drawer
  colours them). Only flowcharts and decision-tree flowcharts take the One-Dark classDef.
- **Structural linting cannot catch these — render to verify.** A classDef/bracket
  linter validates flowchart *convention* but is blind to sequenceDiagram/classDiagram/
  quadrantChart *syntax*. Before committing non-flowchart diagrams at scale, run
  `node scripts/check_render.mjs <absolute-file.md>` on each file. The rollout's render pass caught 6 real parse errors that both
  the linter and the authoring agents' self-checks missed.
- **Click-to-zoom is wired globally** — `renderMermaid()` adds a click listener to
  every rendered `.mermaid` div. A click opens the drawing full screen, with zoom and drag. No per-diagram work required;
  all diagrams get this automatically.
