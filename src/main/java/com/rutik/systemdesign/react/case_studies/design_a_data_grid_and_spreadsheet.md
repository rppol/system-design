# Design a Data Grid and Spreadsheet at 100k Cells

---

## Intuition

A data grid looks like a table and behaves like a small operating system. It has a memory model (where the 100,000 values live), a display system (which 600 of them have DOM nodes this frame), an input system (a focus that must survive its own cell being deleted from the DOM), a clipboard driver that has to speak Excel's format, and a transaction log so that `Ctrl+Z` can undo a paste of 20,000 cells in one step. Each of those is a solved problem on its own. The design is hard because all five share one main thread and one frame budget of 16.7 ms, and the user drives all five at once with a keyboard.

The second thing to internalize is that the grid's data cannot live in React state in the ordinary way. A `useState` holding the sheet means every edit, every remote update and every paste re-renders every mounted cell, which is about 600 components for a one-character change. The design keeps the cells in a store outside React and lets each mounted cell subscribe to exactly one value through `useSyncExternalStore`, so a remote update to cell C7 re-renders one component and not six hundred.

This file owns the client: the data model, two-axis virtualization, keyboard and focus, editing, clipboard, undo, and the use of concurrent rendering for sort and filter. It does not re-teach list virtualization ([`../react_performance_and_profiling/react_performance_and_profiling.md`](../react_performance_and_profiling/react_performance_and_profiling.md)), tear-free external stores ([`../concurrent_rendering_and_transitions/concurrent_rendering_and_transitions.md`](../concurrent_rendering_and_transitions/concurrent_rendering_and_transitions.md)), the ARIA grid and roving-focus contracts ([`../accessible_component_patterns/accessible_component_patterns.md`](../accessible_component_patterns/accessible_component_patterns.md)), or store libraries ([`../client_state_management/client_state_management.md`](../client_state_management/client_state_management.md)). The one-axis version of the windowing problem, with scroll restoration and variable row heights, is [Design a News Feed with Infinite Scroll](design_a_news_feed_with_infinite_scroll.md). Multi-user editing with presence and conflict resolution is [Design a Realtime Collaborative Editor](design_a_realtime_collaborative_editor.md).

---

## 1. Requirements Clarification

A grid round fails the same way a feed round does: the candidate draws `<table>` with a `map` over rows in the second minute. The constraints that decide this architecture are the cell count, the input model (keyboard first or mouse first), and whether data changes while the user is looking at it.

**Questions to ask, and the answers this design commits to:**

- *How many cells per sheet?* - A baseline of 100,000 cells (5,000 rows by 20 columns), which must be fast on a 2021 mid-range laptop, and a stretch target of 2,000,000 cells (50,000 rows by 40 columns), which must stay usable. This answer alone forces virtualization on both axes (§2).
- *Is it a data grid or a spreadsheet?* - A data grid with spreadsheet input: typed columns, range selection, keyboard editing, copy and paste with Excel and Google Sheets, and undo. A formula engine is out of scope, which removes the dependency graph and keeps every cell a plain value.
- *Do values change under the user?* - Yes. Up to 50 cell updates per second arrive over a WebSocket from upstream systems (order status, prices, stock). An update must repaint its cell within one frame and must never move the user's selection or interrupt an edit.
- *Keyboard or mouse?* - Keyboard first. The users are operations staff who live in Excel: arrows, `Tab`, `Enter`, `F2`, `Ctrl+Arrow`, `Shift+Arrow`, `PageUp`, `Home`, and `Ctrl+C`/`Ctrl+V` must behave as they do in a spreadsheet, and a screen reader user must be able to use the same grid.
- *Paste size?* - Up to 20,000 rows by 20 columns from Excel (400,000 cells, about 4 MB of text) in one paste, applied and undoable as one step.
- *Single user or collaborative?* - Single editor per sheet with live upstream updates. Multi-user cursors and conflict UI are the collaborative-editor study.

**Functional requirements:**

- Two-axis virtualized grid with a frozen header row and a frozen first column.
- Single-cell and range selection by mouse and keyboard, including `Shift+Click`, `Shift+Arrow` and `Ctrl+A`.
- Inline editing through one overlay editor, started by typing, `Enter` or `F2`, ended by `Enter`, `Tab`, `Escape` or a click elsewhere.
- Copy and paste as tab-separated text compatible with Excel and Google Sheets, with quoted fields that contain tabs and line breaks.
- Undo and redo for edits, pastes, fills and deletes, with a paste or a fill as one step.
- Sort and filter across all rows without freezing input.
- Live cell updates from the server without moving the selection or interrupting an edit.
- Full ARIA grid semantics: correct row and column counts and indexes for a virtualized grid.

**Non-functional requirements:**

- Scroll at 60 fps on the baseline sheet: each scroll frame's script work under 8 ms, leaving the rest of the 16.7 ms frame for style, layout and paint.
- Keystroke-to-paint (INP) under 100 ms at p75 for navigation and typing, well inside the 200 ms "good" line.
- Under 2,000 DOM elements in the grid at any time, regardless of sheet size.
- JavaScript heap under 150 MB at the baseline and under 400 MB at the stretch target.
- A paste of 400,000 cells completes in under 1.5 s with a progress indicator and never blocks input for more than 50 ms at a time.

**Explicitly out of scope:**

- Formulas, recalculation and the dependency graph.
- Charts, pivot tables and conditional formatting rules beyond a per-column format.
- Multi-user cursors, presence and merge (see the collaborative-editor study).
- Mobile touch editing. The grid is read-only below 768 px wide.

---

## 2. Scale Estimation

The numbers below decide three things: whether the DOM can hold the sheet (it cannot), how many cells a frame must touch (about 600), and whether one-object-per-cell fits in memory (at the baseline yes, at the stretch target no).

**The DOM, rendered naively**

| Step | Arithmetic | Result |
|------|-----------|--------|
| Cells in the baseline sheet | 5,000 x 20 | 100,000 |
| DOM elements per cell (cell `div`, text `span`) | design | 2 |
| Elements if every cell is mounted | 100,000 x 2 | 200,000 |
| Elements at the stretch target | 2,000,000 x 2 | 4,000,000 |
| DOM budget for the whole grid | requirement | 2,000 |

200,000 elements is two orders of magnitude over the budget before a single feature is added. Every style recalculation and layout pass walks them, and a sort that reorders 5,000 rows would rewrite every one. Virtualization is a requirement here, not a later improvement.

**The window that must be mounted**

| Step | Arithmetic | Result |
|------|-----------|--------|
| Grid viewport on a 1440 x 900 laptop, after toolbar and header | design | 1,380 x 720 px |
| Row height | design | 32 px |
| Mean column width | design | 120 px |
| Visible rows | 720 / 32 | 22.5, so 23 |
| Visible columns | 1,380 / 120 | 11.5, so 12 |
| Overscan | design | 6 rows and 2 columns each side |
| Mounted rows | 23 + 12 | 35 |
| Mounted columns | 12 + 4 | 16 |
| **Mounted cells** | 35 x 16 | **560** |
| Grid DOM elements (cells plus headers and frozen column) | 560 x 2 + 16 + 35 + overhead | ~1,250 |

The mounted cell count does not depend on sheet size. A 100,000-cell sheet and a 2,000,000-cell sheet both mount about 560 cells, which is the property that makes the stretch target possible at all.

**The scroll frame budget**

| Step | Arithmetic | Result |
|------|-----------|--------|
| Frame at 60 Hz | 1,000 / 60 | 16.7 ms |
| Script budget per scroll frame | requirement | 8 ms |
| Rows that enter per frame on a fast wheel flick (3,000 px/s) | 3,000 / 60 / 32 | ~1.6 rows |
| Rows that enter on `PageDown` | one viewport | 23 rows, 368 cells |
| Cell render budget on `PageDown` | 8 ms / 368 | ~22 microseconds per cell |

A full-page jump is the worst case. At 22 microseconds per cell, a cell component cannot format a date with a fresh `Intl.DateTimeFormat`, cannot read the whole row, and cannot subscribe to the whole sheet. The cell is a pure function of one value and one column format, and the formatter is created once per column.

**Memory for the values**

| Representation | Arithmetic | Baseline (100k cells) | Stretch (2M cells) |
|----------------|-----------|----------------------|--------------------|
| One JS object per cell `{ value, format, dirty }` | ~80 B object + ~40 B string | ~12 MB | ~240 MB |
| Columnar: one array per column, raw values only | ~8 B slot + ~40 B string average | ~4.8 MB | ~96 MB |
| Columnar with `Float64Array` for the 60% numeric columns | 8 B per number, strings as above | ~3.4 MB | ~67 MB |

At the baseline any representation fits. At the stretch target an object per cell puts the values alone at 240 MB, over half of the 400 MB heap budget, before undo history and the DOM. The store is columnar from the start because the migration later would touch every reader.

**Network**

| Step | Arithmetic | Result |
|------|-----------|--------|
| Baseline sheet as JSON rows, ~20 B per value with keys elided | 100,000 x 20 B | ~2 MB raw |
| With Brotli (~0.2 on repetitive tabular JSON) | 2 MB x 0.2 | ~400 KB |
| Stretch sheet raw | 2,000,000 x 20 B | ~40 MB |
| Stretch sheet over the wire | 40 MB x 0.2 | ~8 MB |
| Live updates at peak | 50/s x ~80 B per message | ~4 KB/s |

The baseline loads in one response. The stretch target does not: 8 MB at 10 Mbps is 6.4 s before the first row paints. The stretch design loads the first 2,000 rows in the initial response, renders them, and streams the rest by row range in the background (§10.3).

**Paste**

| Step | Arithmetic | Result |
|------|-----------|--------|
| Largest paste | 20,000 x 20 | 400,000 cells |
| Text size at ~10 B per value plus separators | 400,000 x 10 B | ~4 MB |
| Parse cost, assuming ~100 ns per character for a JavaScript state-machine parser | 4,000,000 x 100 ns | ~400 ms |
| Undo entry for the paste (old values only) | 400,000 x ~40 B | ~16 MB |

400 ms of parsing in one task is a frozen grid. The parser yields every 20,000 rows of input or runs in a worker (§4.6), and the undo entry stores old values columnar, not as 400,000 patch objects.

---

## 3. High-Level Architecture

```mermaid
flowchart LR
    subgraph client["Browser tab"]
        store(["Sheet store<br/>columnar, outside React"])
        rowsV(["Row virtualizer"])
        colsV(["Column virtualizer"])
        cells(["Mounted cells<br/>560 of 100,000"])
        sel(["Selection model<br/>anchor and focus"])
        keys(["Keyboard controller"])
        editor(["Overlay editor<br/>one input"])
        clip(["Clipboard adapter<br/>TSV and HTML"])
        undo(["Command stack<br/>undo and redo"])
        worker(["Sort and filter<br/>worker"])
    end
    ws(["Sync service<br/>WebSocket"])
    api(["Sheet API<br/>row ranges"])

    rowsV --> cells
    colsV --> cells
    store -->|"one value<br/>per cell"| cells
    keys --> sel
    keys --> editor
    sel --> cells
    editor -->|"commit"| undo
    clip -->|"paste"| undo
    undo -->|"apply patch"| store
    store -->|"row order"| worker
    worker -->|"index map"| store
    ws -->|"cell updates,<br/>batched per frame"| store
    api -->|"initial and<br/>streamed ranges"| store

    classDef ui fill:#2c313a,stroke:#61afef,color:#abb2bf
    classDef state fill:#2c313a,stroke:#98c379,color:#abb2bf
    classDef input fill:#2c313a,stroke:#e5c07b,color:#abb2bf
    classDef work fill:#2c313a,stroke:#56b6c2,color:#abb2bf
    classDef server fill:#2c313a,stroke:#c678dd,color:#abb2bf
    class cells,editor ui
    class store,sel,undo state
    class rowsV,colsV,keys,clip input
    class worker work
    class ws,api server
```

Three seams carry the design. The **store** owns values and knows nothing about pixels or focus. The **virtualizers** own pixels and know nothing about values. The **command stack** is the only writer to the store for user actions, which is what makes every change undoable without special cases. Remote updates write to the store directly and are recorded so undo can skip cells someone else changed (§4.7).

**A paste, end to end:**

```mermaid
sequenceDiagram
    participant U as User
    participant K as Keyboard controller
    participant C as Clipboard adapter
    participant W as Parser
    participant S as Command stack
    participant T as Sheet store
    participant V as Mounted cells

    U->>K: Ctrl+V on cell B2
    K->>C: paste event with clipboardData
    C->>W: text/plain, 4 MB of TSV
    W-->>C: rows of values, yields every 20,000 rows
    C->>S: one PasteCommand at B2, 20,000 x 20
    S->>T: read old values, write new values
    T-->>V: notify only the 560 mounted cell keys
    V->>V: 560 cells re-render, one commit
    S-->>U: selection grows to the pasted range
```

The store notifies by cell key, so a 400,000-cell paste re-renders only the cells that are on screen. The other 399,440 values change in memory and render when they scroll into view.

**Component inventory:**

| Component | Role |
|-----------|------|
| Sheet store | Columnar values, a row-order index, per-key subscriptions, and batching of notifications per frame |
| Row and column virtualizers (TanStack Virtual) | Map scroll offsets to row and column index ranges plus overscan |
| Cell component | Renders one formatted value and subscribes to one key through `useSyncExternalStore` |
| Frozen panes | Header row and first column with `position: sticky`, fed by the same virtualizers |
| Selection model | Anchor cell, focus cell and the derived range, as a small external store |
| Keyboard controller | One `onKeyDown` on the grid container that maps keys to commands |
| Overlay editor | One absolutely positioned `<input>` over the active cell, never one input per cell |
| Clipboard adapter | Builds TSV and an HTML table on copy, parses TSV on paste |
| Command stack | Undo and redo of commands with inverse patches, capped by memory, not count |
| Sort and filter worker | Computes a row-order index off the main thread for 50,000 rows |
| Sync client | WebSocket with reconnect, batching updates per animation frame |
| RUM collector | INP with attribution, Long Animation Frames, paste and sort durations |

---

## 4. Component Deep Dives

### 4.1 The data model: a store outside React

The first design most teams ship holds the sheet in React state. It works at 50 rows and fails at 5,000.

```tsx
// BROKEN: the sheet lives in one useState. Every edit, every remote update and
// every paste creates a new rows array and re-renders all 560 mounted cells.
// At 50 remote updates per second that is 28,000 cell renders per second.
function Grid({ initial }: { initial: Row[] }) {
  const [rows, setRows] = useState(initial);

  useEffect(() => socket.onUpdate((u) => {
    setRows((rs) => rs.map((r, i) => (i === u.row ? { ...r, [u.col]: u.value } : r)));
  }), []);

  return <Window rows={rows} />;   // every Cell receives a new row object each time
}
```

The React Compiler cannot save this. The rows array really is new on every update, so memoization sees a changed input and re-renders. The fix moves values out of React and gives each cell a subscription to one key.

```ts
// src/grid/store.ts -- columnar values, per-key listeners, one flush per frame.
type Key = number;                                   // row * MAX_COLS + col
const MAX_COLS = 1024;
export const keyOf = (row: number, col: number): Key => row * MAX_COLS + col;

export function createSheetStore(columns: number, rows: number) {
  const data: unknown[][] = Array.from({ length: columns }, () => new Array(rows));
  const listeners = new Map<Key, Set<() => void>>();
  const pending = new Set<Key>();
  let scheduled = false;

  function flush() {
    scheduled = false;
    const keys = [...pending];
    pending.clear();
    for (const k of keys) listeners.get(k)?.forEach((fn) => fn());
  }

  return {
    get(row: number, col: number) {
      return data[col][row];
    },
    set(row: number, col: number, value: unknown) {
      if (data[col][row] === value) return;
      data[col][row] = value;
      const k = keyOf(row, col);
      if (!listeners.has(k)) return;                 // off-screen cells notify nobody
      pending.add(k);
      if (!scheduled) { scheduled = true; requestAnimationFrame(flush); }
    },
    subscribe(row: number, col: number, fn: () => void) {
      const k = keyOf(row, col);
      let set = listeners.get(k);
      if (!set) listeners.set(k, (set = new Set()));
      set.add(fn);
      return () => { set!.delete(fn); if (set!.size === 0) listeners.delete(k); };
    },
  };
}
```

```tsx
// src/grid/Cell.tsx -- one value, one subscription, a pure render.
export function Cell({ row, col, format }: { row: number; col: number; format: Format }) {
  const store = useSheetStore();
  const value = useSyncExternalStore(
    (fn) => store.subscribe(row, col, fn),
    () => store.get(row, col),
  );
  return (
    <div role="gridcell" aria-colindex={col + 1} className="cell">
      {format(value)}
    </div>
  );
}
```

Four properties matter. **Off-screen writes cost nothing in React.** Only keys with listeners are queued, so a paste of 400,000 values notifies about 560. **Notifications batch per animation frame.** 50 WebSocket messages in one second become at most 60 flushes, and two updates to one cell in one frame render once. **Reads are tear-free.** `useSyncExternalStore` forces a consistent re-render if the store changes during a concurrent render, so a sort running as a Transition cannot show a cell from before an update next to a cell from after it. **The snapshot is a primitive.** `get` returns the stored value itself, so `Object.is` comparison works and the hook does not loop.

The `subscribe` function passed inline creates a new function on every render, which makes React resubscribe. With the compiler on this is memoized automatically. Without it, wrap it in `useCallback` keyed on `row` and `col`, because 560 resubscriptions per scroll frame is measurable.

### 4.2 Two-axis virtualization and frozen panes

Two virtualizers, one per axis, share one scroll container. Each turns a scroll offset into an index range plus overscan, and the grid renders the cross product.

```tsx
// src/grid/Window.tsx
import { useVirtualizer } from "@tanstack/react-virtual";

export function Window({ rowCount, columns }: { rowCount: number; columns: Column[] }) {
  const scrollRef = useRef<HTMLDivElement>(null);

  const rows = useVirtualizer({
    count: rowCount,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 32,                          // fixed row height, no measuring
    overscan: 6,
  });
  const cols = useVirtualizer({
    horizontal: true,
    count: columns.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: (i) => columns[i].width,
    overscan: 2,
  });

  return (
    <div ref={scrollRef} className="scroller" role="grid"
         aria-rowcount={rowCount + 1} aria-colcount={columns.length}>
      <div style={{ height: rows.getTotalSize(), width: cols.getTotalSize(), position: "relative" }}>
        {rows.getVirtualItems().map((r) => (
          <div key={r.key} role="row" aria-rowindex={r.index + 2}
               style={{ position: "absolute", top: 0, transform: `translateY(${r.start}px)` }}>
            {cols.getVirtualItems().map((c) => (
              <div key={c.key} style={{ position: "absolute", left: c.start, width: c.size }}>
                <Cell row={r.index} col={c.index} format={columns[c.index].format} />
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
```

The window the two virtualizers produce, for a viewport sitting at row 3,400 and column 6:

```
              col 1 (frozen) | cols 4-5      cols 6-17 visible       cols 18-19
                             | overscan                              overscan
            +----------------+-----------+----------------------------+-----------+
  header    | sticky top:0   |  sticky   |  sticky header cells       |  sticky   |
            +----------------+-----------+----------------------------+-----------+
  rows      | sticky left:0  |  mounted  |  mounted                   |  mounted  |
  3,394-99  |                |           |  (overscan rows)           |           |
            +----------------+-----------+----------------------------+-----------+
  rows      | sticky left:0  |  mounted  |  VISIBLE: 23 x 12 cells    |  mounted  |
  3,400-22  |                |           |                            |           |
            +----------------+-----------+----------------------------+-----------+
  rows      | sticky left:0  |  mounted  |  mounted                   |  mounted  |
  3,423-28  |                |           |  (overscan rows)           |           |
            +----------------+-----------+----------------------------+-----------+
  rows 1-3,393 and 3,429-5,000, cols 2-3 and 20: not in the DOM, height and width kept by
  the spacer element's getTotalSize()
```

Everything inside the box is 35 rows by 16 columns, the 560 cells from §2. The frozen column and header are rendered for the same row and column ranges, so they never show a row the body has not mounted.

**Fixed row height is a decision, not a limitation.** A grid with 32 px rows needs no measurement, so `estimateSize` is exact and the scrollbar never drifts. The feed study needs a measurement cache because posts vary from 180 px to 800 px. Spreadsheet users expect uniform rows, and wrapped text expands one row on demand through a per-row override map, not through measuring every row.

**Frozen panes use `position: sticky`.** The header row is a sticky element at `top: 0` inside the scroller, and the first column is sticky at `left: 0`. Both read the same virtualizer ranges, so they scroll in lockstep with the body without a second scroll container and without syncing `scrollLeft` in a scroll handler, which always lags one frame.

**`aria-rowindex` starts at 2.** The header row is row 1. In a virtualized grid, `aria-rowcount` tells assistive technology the true size of the sheet and `aria-rowindex` on each mounted row tells it where that row sits, so "row 3,412 of 5,001" is read correctly even though only 35 rows exist in the DOM.

**The browser's element-size limit.** A scroll container cannot be taller than the browser's maximum element size. Eric Meyer's 2025 measurements put Chrome and Safari near 2^25 px, about 33.5 million px, and Firefox lower. At 32 px per row, 50,000 rows is 1.6 million px, far inside the limit, but 1,000,000 rows would be 32 million px and close to it. A grid that must go past that maps a capped scroll height onto the true row range with a multiplier. This design caps the stretch target at 50,000 rows, so it does not need one.

### 4.3 DOM or canvas

At some size every grid team asks whether to draw cells on a `<canvas>`. Google Docs moved its rendering to canvas in 2021, and Glide Data Grid moved from virtualized DOM to canvas after scrolling became choppy when hundreds of DOM elements had to be loaded or unloaded per frame (§6).

| Concern | DOM cells | Canvas |
|---------|-----------|--------|
| Cells touched per frame on `PageDown` | 368 elements created or updated | 368 draw calls, no elements |
| Screen readers | Native, through ARIA grid roles on real elements | Needs a parallel hidden DOM or ARIA tree kept in sync |
| Text selection, browser find, translation, extensions | Work on mounted cells | Do not work without extra layers |
| Custom cell content (buttons, chips, links) | React components | Hand-drawn, with hit-testing |
| Styling | CSS and the design system | Imperative drawing code |
| Ceiling | A few hundred elements per frame | Millions of rows (Glide's published claim) |

This design stays on the DOM. The baseline mounts 560 cells and touches at most 368 per frame, which the budget in §2 covers. The users rely on screen readers and on browser translation, and the cells contain links and status chips from the design system. Canvas becomes the right answer when the frame budget, not the cell count, fails: a grid that must repaint thousands of cells per frame, such as a market-data ladder. Section 10.4 names that trigger.

### 4.4 Selection, keyboard and focus that survive virtualization

Selection is three values: an **anchor** (where `Shift` selection started), a **focus** (the active cell), and the range they span. It lives in a small external store, like the values, so moving the focus re-renders only the old and new active cells.

```ts
// src/grid/keys.ts -- one handler on the grid container, mapped to commands.
export function onGridKeyDown(e: React.KeyboardEvent, g: GridApi) {
  if (g.isEditing()) return;                         // the editor owns keys while open
  const { row, col } = g.focus();
  const page = g.visibleRowCount();
  const ext = e.shiftKey;                            // Shift extends from the anchor

  switch (e.key) {
    case "ArrowDown":  g.moveTo(e.ctrlKey || e.metaKey ? g.edgeDown(row, col) : row + 1, col, ext); break;
    case "ArrowUp":    g.moveTo(e.ctrlKey || e.metaKey ? g.edgeUp(row, col) : row - 1, col, ext); break;
    case "ArrowRight": g.moveTo(row, col + 1, ext); break;
    case "ArrowLeft":  g.moveTo(row, col - 1, ext); break;
    case "PageDown":   g.moveTo(row + page, col, ext); break;
    case "PageUp":     g.moveTo(row - page, col, ext); break;
    case "Home":       g.moveTo(e.ctrlKey ? 0 : row, 0, ext); break;
    case "End":        g.moveTo(e.ctrlKey ? g.lastRow() : row, g.lastCol(), ext); break;
    case "Tab":        g.moveTo(row, col + (e.shiftKey ? -1 : 1), false); break;
    case "Enter":
    case "F2":         g.startEdit(); break;
    case "Delete":
    case "Backspace":  g.clearSelection(); break;
    default:
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) { g.startEdit(e.key); return; }
      return;                                        // let the browser have everything else
  }
  e.preventDefault();
}
```

`moveTo` clamps the target, updates the selection store, and calls the row and column virtualizers' `scrollToIndex` with `align: "auto"`, so the grid scrolls only when the target leaves the viewport.

**The focused cell can be unmounted.** Press `PageDown` four times and the cell that held DOM focus scrolls out of the window and is removed. If DOM focus sits on a cell element, it falls to `<body>` and the next arrow key scrolls the page instead of moving in the grid. Two patterns solve this:

| Pattern | How it works | Cost |
|---------|-------------|------|
| `aria-activedescendant` | DOM focus stays on the grid container. The container's `aria-activedescendant` names the id of the active cell, which React renders because the virtualizer always includes the focus row | The active cell must always be mounted. Some screen reader and browser pairs announce it less reliably than real focus |
| Roving `tabindex` | The active cell has `tabIndex={0}` and real focus, every other cell has `-1` | When the active cell unmounts, focus must move to the container and come back when it remounts |

This design uses `aria-activedescendant` with the focus row and column pinned into the virtualizer's range (TanStack Virtual's `rangeExtractor` can add indexes outside the window), so the active cell is always in the DOM and focus never leaves the container. The pattern details and their screen reader caveats are in [`../accessible_component_patterns/accessible_component_patterns.md`](../accessible_component_patterns/accessible_component_patterns.md).

<!-- clip virtual-grid-loses-focus -->

**`Ctrl+Arrow` jumps to the data edge.** `edgeDown` walks the column from the focus row to the last non-empty cell before a blank, or to the next non-empty cell after a blank, as Excel does. On a 50,000-row column that walk is a tight loop over one array, about 0.2 ms, which is why the columnar store pays off here too.

### 4.5 Editing with one overlay editor

Mounting an `<input>` in every cell costs 560 inputs and breaks the virtualizer's recycling. The grid has one editor, positioned over the active cell when editing starts.

```tsx
// src/grid/Editor.tsx
export function Editor({ g }: { g: GridApi }) {
  const edit = useSyncExternalStore(g.subscribeEdit, g.getEdit);   // null when not editing
  const inputRef = useRef<HTMLInputElement>(null);

  useLayoutEffect(() => { inputRef.current?.focus(); }, [edit?.row, edit?.col]);
  if (!edit) return null;

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.nativeEvent.isComposing) return;           // Enter confirms an IME word, not the cell
    if (e.key === "Enter") { e.preventDefault(); g.commitEdit(e.currentTarget.value, { row: e.shiftKey ? -1 : 1 }); }
    if (e.key === "Tab")   { e.preventDefault(); g.commitEdit(e.currentTarget.value, { col: e.shiftKey ? -1 : 1 }); }
    if (e.key === "Escape") g.cancelEdit();
  }

  return (
    <input
      ref={inputRef}
      className="cell-editor"
      style={{ top: edit.top, left: edit.left, width: edit.width, height: 32 }}
      defaultValue={edit.initial}                    // uncontrolled: typing never re-renders the grid
      onKeyDown={onKeyDown}
      onBlur={(e) => g.commitEdit(e.currentTarget.value)}
      aria-label={`Edit ${edit.columnName}, row ${edit.row + 1}`}
    />
  );
}
```

The editor's lifecycle is a small state machine, and every key binding in §4.4 and above maps to one edge:

```mermaid
stateDiagram-v2
    direction LR
    [*] --> Navigating
    Navigating --> Editing: printable key, Enter or F2
    Editing --> Composing: IME composition starts
    Composing --> Editing: composition ends
    Editing --> Navigating: Enter or Tab, commit and move
    Editing --> Navigating: Escape, discard draft
    Editing --> Navigating: blur, commit in place
    Navigating --> Navigating: arrows, PageDown, Ctrl+Arrow
```

`Composing` exists only to swallow `Enter`. While an input method is composing, `Enter` confirms the word and must not leave the state.

Three details are easy to miss. **The editor is uncontrolled.** A controlled input re-renders on every keystroke, and if the editor lives under the grid component, every keystroke re-renders the grid. `defaultValue` plus a read on commit keeps typing at zero React work. **IME composition must not commit.** A user typing Japanese presses `Enter` to confirm a word, and `keydown` fires with `isComposing` set. Without the guard, the cell commits half a word. **A live update must not overwrite the draft.** When a WebSocket update arrives for the cell being edited, the store changes but the editor's `defaultValue` does not, so the user's draft survives. On commit, the grid compares the base value with the current store value and shows a small "changed while you were editing" marker if they differ.

### 4.6 Clipboard: speaking Excel's format

Excel and Google Sheets put two formats on the clipboard when a user copies a range: `text/plain` as tab-separated values and `text/html` as a `<table>`. Pasting into the grid reads `text/plain`. Copying from the grid writes both, so a paste into Excel keeps cell boundaries and a paste into an email keeps a table.

The format has one rule that a naive parser breaks. A value that contains a tab, a line break or a double quote is wrapped in double quotes, and an inner quote is doubled.

```ts
// BROKEN: splits a quoted multi-line cell into two rows and leaves the quotes in.
// "Ship by Friday\nthen invoice" pasted into one cell lands in two rows, and every
// row below it shifts down by one.
export const parseTsvBroken = (text: string) =>
  text.replace(/\r\n?/g, "\n").split("\n").map((line) => line.split("\t"));
```

```ts
// FIX: a small state machine that respects quoted fields.
export function parseTsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i++; }   // escaped quote
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"' && field === "") quoted = true;
    else if (ch === "\t") { row.push(field); field = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field); rows.push(row); row = []; field = "";
    } else field += ch;
  }
  if (field !== "" || row.length > 0) { row.push(field); rows.push(row); }
  return rows;
}

// Self-check: save as tsv.mts and run `node tsv.mts` (Node 23.6+ strips the types).
const sample = 'A\t"Ship by Friday\nthen invoice"\n"say ""hi"""\t42\n';
console.assert(JSON.stringify(parseTsv(sample)) ===
  JSON.stringify([["A", "Ship by Friday\nthen invoice"], ['say "hi"', "42"]]));
```

Excel ends a copied range with a trailing line break, which is why the final `if` does not push an empty row. On the copy side, the writer quotes any value containing a tab, a line break or a quote, and doubles inner quotes, so a round trip through Excel is lossless.

**Read the paste event, not the async API.** The `paste` event's `clipboardData.getData("text/plain")` is available synchronously inside the user's own paste gesture. `navigator.clipboard.readText()` needs a permission prompt or a browser paste confirmation in some browsers, which is the wrong experience for `Ctrl+V`. The async API is for a toolbar "Paste" button, where no paste event exists.

**Large pastes yield.** Parsing 4 MB in one task is about 400 ms of frozen grid (§2). The adapter parses in slices of 20,000 rows and awaits `scheduler.yield()` where available, or a `MessageChannel` tick where not, between slices, and shows a progress bar after 100 ms. A worker is the next step if parsing ever exceeds a second, at the cost of copying the string across. The parsed result goes to the command stack as one command, so the store applies it in one pass and notifies once per mounted key.

### 4.7 Undo and redo as commands with inverse patches

Every user change is a command with `apply` and `invert`. The stack holds commands, not snapshots of the sheet, because a snapshot of 2,000,000 cells per edit would exhaust memory in a dozen steps.

```ts
// src/grid/commands.ts
interface Command { apply(s: SheetStore): void; invert(): Command; bytes: number; }

export function setRange(top: number, left: number, values: unknown[][], s: SheetStore): Command {
  return {
    apply: (st) => values.forEach((r, i) => r.forEach((v, j) => st.set(top + i, left + j, v))),
    // The inverse writes back whatever the range holds at the moment invert() is called.
    invert: () => setRange(top, left, values.map((r, i) => r.map((_, j) => s.get(top + i, left + j))), s),
    bytes: values.length * (values[0]?.length ?? 0) * 40,
  };
}

export class CommandStack {
  private undoStack: Command[] = [];
  private redoStack: Command[] = [];
  private bytes = 0;
  constructor(private store: SheetStore, private maxBytes = 64 * 1024 * 1024) {}

  run(cmd: Command) {
    const inverse = cmd.invert();                    // must run before apply, while old values exist
    cmd.apply(this.store);
    this.undoStack.push(inverse);
    this.bytes += inverse.bytes;
    this.redoStack = [];
    while (this.bytes > this.maxBytes && this.undoStack.length > 1) {
      this.bytes -= this.undoStack.shift()!.bytes;   // drop the oldest, keep the newest
    }
  }
  undo() { this.swap(this.undoStack, this.redoStack); }
  redo() { this.swap(this.redoStack, this.undoStack); }

  private swap(from: Command[], to: Command[]) {
    const cmd = from.pop();
    if (!cmd) return;
    to.push(cmd.invert());                           // capture the current values, then overwrite them
    cmd.apply(this.store);
  }
}
```

**Cap by bytes, not by count.** A count cap of 100 steps holds 100 single-cell edits (4 KB) or 100 pastes of 400,000 cells (1.6 GB). The 64 MB byte cap holds about four of the largest pastes or a million small edits, and drops the oldest first.

**Coalesce typing.** One cell edit is one command. A user who fills 30 cells by typing and pressing `Enter` expects 30 undo steps, which is what Excel does, so this design does not merge them. A fill-down or a paste is one command.

**Remote changes and undo.** If a WebSocket update changed cell D4 after the user's paste, undoing the paste must not overwrite the remote value with the user's old value from before the paste. The store keeps a per-cell version counter, each command records the versions it wrote, and `invert` skips any cell whose version moved since. The grid then shows a toast: "3 cells were changed by someone else and were not undone." The convergence problem in general belongs to the collaborative-editor study.

### 4.8 Sort and filter without freezing input

Sorting 50,000 rows by a string column with `localeCompare` costs about 120 ms on the target laptop. Filtering 2,000,000 cells for a substring costs about 90 ms. Both are long tasks that would freeze the caret and the selection.

The design separates the urgent part from the expensive part, the same split [`../concurrent_rendering_and_transitions/concurrent_rendering_and_transitions.md`](../concurrent_rendering_and_transitions/concurrent_rendering_and_transitions.md) teaches for a search box:

```tsx
// src/grid/FilterBar.tsx
export function FilterBar({ g }: { g: GridApi }) {
  const [text, setText] = useState("");              // urgent: the input's own value
  const deferred = useDeferredValue(text);

  useEffect(() => {
    const job = g.worker.filter(deferred);           // off the main thread
    job.then((order) => startTransition(() => g.setRowOrder(order)));
    return () => job.cancel();                       // a newer query cancels the older one
  }, [deferred, g]);

  return <input value={text} onChange={(e) => setText(e.target.value)} aria-label="Filter rows" />;
}
```

```mermaid
sequenceDiagram
    participant U as User
    participant I as Filter input
    participant M as Main thread
    participant W as Worker
    participant G as Mounted cells
    U->>I: types inv
    I->>I: urgent commit, caret paints this frame
    M->>W: filter job for inv, previous job cancelled
    W-->>M: Int32Array row order, transferred
    M->>G: startTransition, setRowOrder
    G->>G: 560 cells re-render, interruptible
    Note over M,W: the 90 ms scan never runs on the main thread
```

**The worker computes, React renders.** The worker owns a copy of the sortable columns and returns an `Int32Array` row-order index: position to source row. It is transferred, not copied, so 50,000 indexes cross the boundary in microseconds. The main thread never runs the 120 ms sort. **The transition protects the commit.** Applying a new row order changes which source row each of the 35 mounted rows shows, so all 560 cells re-render at once. Inside `startTransition` that render can be interrupted by a keystroke. **Scroll stays urgent.** The scroll position and the virtualizer ranges are never set inside a transition. A transition-priority scroll would let the viewport lag behind the scrollbar, which reads as broken.

**The row-order index is the only thing that moves.** Values stay in source order in the columnar arrays. The store maps a visible row to a source row through the index, and every cell key uses the source row. A sort therefore never invalidates the undo stack, the subscriptions of cells that stay mounted, or a pending edit.

### 4.9 Live updates without moving anything

Up to 50 updates per second arrive over the WebSocket. The client writes each to the store, and the store's per-frame batching (§4.1) turns them into at most 60 small commits per second, each re-rendering only the cells that changed and are mounted.

Three rules keep live updates from disturbing the user. **Selection is by source row and column, never by screen position.** An update that re-sorts a row out of view does not move the selection onto a different row. **A sorted view does not re-sort on every update.** A live price change in the sort column would make rows jump under the cursor, so the grid marks the order as stale with a small "re-sort" button, the same reasoning as the feed study's new-post pill. **A change flash is CSS only.** The cell adds a `data-changed` attribute for 600 ms and a CSS animation tints the background. A cross-fade through `<ViewTransition>` would snapshot the whole grid on every update, and a JavaScript timer per cell would create 50 timers per second.

The transport itself, reconnect and backoff are [`../../frontend_platform/realtime_in_the_browser/realtime_in_the_browser.md`](../../frontend_platform/realtime_in_the_browser/realtime_in_the_browser.md).

---

## 5. Design Decisions & Tradeoffs

### 5.1 Build on a grid library or on headless primitives

| Option | Gains | Costs |
|--------|-------|-------|
| AG Grid | Virtualization, selection, clipboard, keyboard and accessibility already built and tested | A large dependency, its own state model beside React's, enterprise features under a commercial license |
| TanStack Table v9 plus TanStack Virtual | Headless, so rendering, the store and the design system stay yours | You build selection, editing, clipboard and undo, which is most of this document |
| Glide Data Grid | Canvas speed at millions of rows | The accessibility caveats in §6, and custom cells are drawn, not rendered |

This design builds on TanStack primitives because the store, the undo model and the live-update rules are product-specific and would fight a library's internal state. A team without those constraints should start with AG Grid and measure.

### 5.2 Per-cell subscriptions versus per-row components

Per-row subscriptions halve the subscription count (35 rows instead of 560 cells) but re-render 16 cells when one value in the row changes. At 50 updates per second, per-cell costs 50 cell renders per second and per-row costs 800. Per-cell wins on the live-update path, and the extra 525 listener entries cost under 100 KB.

### 5.3 `aria-activedescendant` versus roving `tabindex`

Covered in §4.4. `aria-activedescendant` keeps DOM focus on one stable element, which is what a virtualized grid needs. The price is pinning the active cell into the render window and testing with real screen readers, because announcement quality varies by screen reader and browser.

### 5.4 Worker versus main-thread sort

A main-thread sort inside `startTransition` does not help: the sort is one synchronous JavaScript call, and a transition can only interrupt React's rendering, not a 120 ms `Array.prototype.sort`. A worker removes the long task. Below about 5,000 rows the sort takes under 15 ms, and the worker's message round trip is not worth it, so the grid sorts small sheets on the main thread.

### 5.5 Columnar store versus objects per row

Rows as objects match the API's JSON shape and are easier to debug. Columns as arrays cut memory by more than half at the stretch target (§2), make `Ctrl+Arrow` and filtering one tight loop over one array, and let numeric columns use `Float64Array`. The API layer converts once on load.

### 5.6 One overlay editor versus inline inputs

Covered in §4.5. One editor means one focusable input, one IME context and zero inputs in the virtualized cells. The cost is positioning: the editor must follow the cell when the grid scrolls during an edit, which it does by subscribing to the virtualizers' offsets.

---

## 6. Real-World Implementations

Every claim below is from a published source, with the URL inline.

**Google Docs moved document rendering from HTML to canvas.** In May 2021 Google announced that Docs would change from HTML-based rendering to canvas-based rendering "to improve performance and consistency", and warned that some Chrome extensions that read the document's DOM would stop working ([9to5google.com/2021/05/11/google-docs-canvas-rendering](https://9to5google.com/2021/05/11/google-docs-canvas-rendering/)). The lesson for §4.3: canvas trades away every tool that depends on real DOM elements, including extensions, and a product that relies on screen readers, browser translation or extensions pays for that trade.

**Google Sheets runs its calculation engine in a worker, compiled to WasmGC.** Google's case study describes the Sheets calculation engine running in a Web Worker that talks to the main thread over a `MessageChannel`. The engine is written in Java, was compiled to JavaScript from 2013, and was later compiled to WasmGC. The first WasmGC build was about two times slower than JavaScript. Speculative inlining and devirtualization gained about 40%, switching regular expressions to the browser's `RegExp` gave nearly 100x on those operations, and the final result was about two times faster than JavaScript ([web.dev/case-studies/google-sheets-wasmgc](https://web.dev/case-studies/google-sheets-wasmgc)). The lesson for §4.8: the heavy computation of a spreadsheet belongs off the main thread, and the worker boundary is the architecture decision, while the compile target is an optimization inside it.

**Google Sheets doubled its cell limit and published large-sheet speedups.** On April 22, 2026, Google raised the Sheets cell limit from 10 million to 20 million cells in a beta, and reported that large spreadsheets of 1 million or more cells open up to 30% faster, filter up to 60% faster, and apply conditional formatting up to 60% faster ([workspaceupdates.googleblog.com/2026/04/faster-performance-and-doubled-cell-limits-in-Google-Sheets.html](https://workspaceupdates.googleblog.com/2026/04/faster-performance-and-doubled-cell-limits-in-Google-Sheets.html)). The lesson: filtering is one of the operations users feel at a million cells, which is why §4.8 moves it to a worker and §8 tracks its duration as a first-class metric.

**AG Grid documents DOM virtualization with explicit buffers and a render cap.** AG Grid renders only the rows and columns in the viewport plus buffers: `rowBuffer` defaults to 10 rows above and below, columns within 200 px of either side are rendered, and with row virtualization turned off the grid still caps rendering at 500 rows unless `suppressMaxRenderedRowRestriction` is set ([ag-grid.com/react-data-grid/dom-virtualisation](https://www.ag-grid.com/react-data-grid/dom-virtualisation/)). The lesson for §2: a mature DOM grid treats the mounted-row count as a safety limit, not a default, and this design's overscan of 6 rows and 2 columns sits in the same range.

**Glide Data Grid switched to canvas because DOM scrolling became choppy.** The Glide Data Grid README describes "a canvas-based data grid, supporting millions of rows, rapid updating, and native scrolling". Its FAQ says the team first built the grid with virtualized DOM rendering on react-virtualized, and that scrolling became choppy once hundreds of DOM elements had to be loaded or unloaded per frame. The same FAQ says the grid works with screen readers but that none of the primary developers use accessibility tools, so unknown flaws are likely ([github.com/glideapps/glide-data-grid](https://github.com/glideapps/glide-data-grid)). The lesson for §4.3: the canvas trigger is elements per frame, and the accessibility cost is real enough that its own authors state it.

**The WAI-ARIA Authoring Practices grid pattern.** The W3C's grid pattern defines `role="grid"`, `row` and `gridcell`, keyboard behavior for arrows, `Home`, `End`, `PageUp`, `PageDown` and `Ctrl+Home`, and the `aria-rowcount`, `aria-colcount`, `aria-rowindex` and `aria-colindex` attributes for grids where not every row is in the DOM ([w3.org/WAI/ARIA/apg/patterns/grid](https://www.w3.org/WAI/ARIA/apg/patterns/grid/)). The lesson for §4.4: the keyboard map in this design is the pattern's map, and the index attributes are what let a screen reader describe a virtualized grid correctly.

---

## 7. Technologies & Tools

| Component | Usage |
|-----------|-------|
| React | 19.3. `useSyncExternalStore` per cell, `useDeferredValue` and `startTransition` for filter and sort, `useLayoutEffect` for editor focus |
| React Compiler | 1.0. Memoizes the cell's inline `subscribe` and the row map, so scroll frames do not resubscribe 560 cells |
| TanStack Virtual | 3.x. Row and column virtualizers, `rangeExtractor` to pin the active cell, `scrollToIndex` for keyboard moves |
| TanStack Table | v9 headless column model: sorting state, column sizing and visibility |
| AG Grid | 36. The build-versus-buy baseline in §5.1 |
| Glide Data Grid | 6. The canvas alternative in §4.3 |
| Web Workers | Sort and filter over the columnar copy, results returned as a transferred `Int32Array` |
| Clipboard events | `copy` and `paste` with `clipboardData` for TSV and HTML |
| Async Clipboard API | Toolbar Copy and Paste buttons only, where no clipboard event exists |
| Intl.NumberFormat | One formatter per column, created once, never per cell render |
| web-vitals | INP with attribution on keyboard navigation and editing |
| Long Animation Frames API | Finds scroll frames and paste slices that exceed 50 ms, with script attribution |
| Playwright | Keyboard navigation, paste from a fixture TSV, undo of a paste, and screen reader name checks |
| axe-core | Automated ARIA checks on the grid roles and index attributes |
| Chrome DevTools | Performance panel with React Performance Tracks, and heap snapshots for detached cells |

---

## 8. Operational Playbook

### 8.1 What is measured, and where from

The grid's failures are slow interactions, not errors. Telemetry measures each interaction by name.

```ts
// src/telemetry/grid.ts
import { onINP } from "web-vitals/attribution";

const SAMPLE = 0.1;
const send = (name: string, data: Record<string, unknown>) =>
  navigator.sendBeacon("/rum", JSON.stringify({ name, route: "grid", ...data }));

if (Math.random() < SAMPLE) {
  onINP((m) => send("inp", {
    value: m.value,
    target: m.attribution.interactionTarget,           // "div.cell-editor" or "div.scroller"
    type: m.attribution.interactionType,
  }));

  new PerformanceObserver((list) => {
    for (const e of list.getEntries() as PerformanceEntry[]) {
      if (e.duration > 50) send("loaf", { duration: e.duration });
    }
  }).observe({ type: "long-animation-frame", buffered: true });
}

export function timeOp<T>(op: "paste" | "sort" | "filter" | "undo", cells: number, fn: () => Promise<T>) {
  const t0 = performance.now();
  return fn().finally(() => send("op", { op, cells, ms: performance.now() - t0 }));
}
```

The `cells` field matters. A paste p95 of 900 ms is fine for 400,000 cells and a defect for 400, so the dashboard plots duration per 10,000 cells, not raw duration.

### 8.2 Alerting

| Metric | Why it matters | Alert threshold |
|--------|----------------|-----------------|
| Grid-route INP, p75 | The keyboard-first requirement in §1 | > 100 ms for 30 min |
| Long animation frames per minute of scrolling, p75 | A virtualizer that stopped windowing or a cell that got expensive shows here first | > 3 |
| Paste duration per 10,000 cells, p95 | Parser or store regression | > 40 ms |
| Sort duration on 50,000 rows, p95 | Worker regression, or a sort that fell back to the main thread | > 300 ms |
| Grid DOM element count, p95 | Direct check of the 2,000-element budget | > 2,000 |
| JS heap after 30 minutes, p95 | Undo stack or detached-cell leak | > 300 MB |
| Undo skipped-cell toasts per 1,000 undos | Rising rate means remote updates and user edits collide more than the design assumed | > 20 |

### 8.3 Rolling out the store migration

Moving from `useState` rows to the external store changes the render path of every cell at once, and the visible failures are stale values, not exceptions. Ship it behind a flag with both paths compiled in. At 1% of sessions, run a shadow check: every 10 seconds, compare 50 random mounted cells' rendered text with the store value and report mismatches. Go to 10% only at zero mismatches over a day, then 50%, then 100%, and delete the old path a release later.

### 8.4 Runbook: users report "the grid stops responding to arrows"

The usual cause is DOM focus that fell to `<body>` after the focused cell unmounted. Check the RUM INP attribution for keyboard interactions targeting `body`. Confirm that the active cell is pinned into the virtualizer range and that focus sits on the grid container. A quick user-side recovery is a click in the grid, which is why the bug reports describe it as intermittent.

### 8.5 Runbook: paste from Excel lands in the wrong rows

Almost always a quoted multi-line value parsed by a line splitter (§4.6, §9.2). Ask for the source file, copy the range, and run the clipboard text through `parseTsv` in a test. If the row count differs from the source's row count, the parser regressed. The `text/html` flavor of the same clipboard is the second source of truth: its `<tr>` count must match the parsed row count.

### 8.6 Runbook: a sorted view shows rows in the wrong order

Check whether the sheet finished loading before the sort ran. A sort over a partly loaded stretch sheet orders only the loaded rows, and the result looks correct for the first screen. The store must block sort and filter until every range has arrived (§10.3), and the RUM `op` event for the sort must carry the loaded-row count. If the count is below the sheet's row count, the guard regressed.

---

## 9. Common Pitfalls & War Stories

### 9.1 The sheet in `useState` that cost a frame per price tick

An operations grid held 3,000 rows in `useState` and applied WebSocket price updates with `setRows`. At 20 updates per second each update re-rendered all 520 mounted cells, about 9 ms per update, so 180 ms of every second went to re-rendering cells whose values had not changed. Scrolling dropped to about 35 fps during market hours and was smooth at night, so the bug was filed as "the grid is slow in the morning". Moving values into the external store with per-cell subscriptions (§4.1) took each update to one cell render, about 0.02 ms, and scroll back to 60 fps at the same update rate. The lesson: when a grid is slow only while data is live, the update path is re-rendering cells it did not change.

### 9.2 The paste that shifted every row below a comment

A finance team pasted 2,400 rows from Excel, and every row after row 312 landed one row lower than expected, writing amounts against the wrong invoice ids. Row 312 had a comment cell with a line break, which Excel wrapped in quotes. The grid's parser split on `\n` first and on `\t` second, so the quoted cell became two rows. The import committed 2,088 misaligned rows before anyone noticed, and the cleanup took two people a day from the undo history and an export. The fix was the quoted-field parser in §4.6 plus a check that compares the parsed row count with the `<tr>` count of the `text/html` flavor and refuses the paste on a mismatch. The lesson: clipboard text is a file format with an escaping rule, and a parser that ignores the rule corrupts data silently.

### 9.3 Focus that fell out of the grid on PageDown

The first accessible version used roving `tabindex` with real focus on the active cell. Pressing `PageDown` four times scrolled the focused cell out of the render window, React unmounted it, and focus fell to `<body>`. The next arrow key scrolled the whole page. Sighted keyboard users saw the grid "stop working" about once every few minutes, and screen reader users heard nothing at all because focus had left the grid. RUM showed 7% of keyboard sessions with at least one keyboard event targeting `body` on the grid route. Moving to `aria-activedescendant` on the container, with the active row and column pinned into the virtualizer range (§4.4), took that rate to under 0.1%. The lesson: in a virtualized grid, the element that holds focus must never be one the virtualizer can remove.

### 9.4 The undo stack that held two gigabytes

The undo stack had a cap of 100 commands and stored each paste's old values as an array of `{ row, col, value }` objects. A data-cleanup team pasted 50,000-row corrections a few dozen times in a session. Each paste of 1,000,000 cells retained about 60 MB of patch objects, and the tab hit the browser's memory limit after about 30 pastes and was killed, losing the unsaved work of the session. Switching to columnar old-value arrays cut each entry by about 60%, and capping by bytes at 64 MB instead of by count (§4.7) kept the stack bounded at four of the largest pastes. Crash reports from the cleanup team went to zero. The lesson: an undo cap must be in the unit that runs out, which is memory, not steps.

### 9.5 A transition around a 120 ms sort that helped nothing

A team wrapped `setRows(sortRows(rows, col))` in `startTransition` and expected the input to stay responsive. Clicking a column header still froze the grid for about 120 ms on 50,000 rows. The sort ran inside the transition callback as one synchronous call, before React had anything to render, and a transition can interrupt rendering, not JavaScript. Moving the sort into the worker and applying only the returned row order inside the transition (§4.8) took the main-thread block on a header click from 120 ms to about 6 ms, the cost of re-rendering the mounted cells. The lesson: `startTransition` schedules a render. Expensive computation needs to leave the main thread or be split up before React sees it.

### 9.6 A number formatter created in every cell render

A currency column called `new Intl.NumberFormat(locale, { style: "currency", currency })` inside the cell component. Each construction cost about 30 microseconds on the target laptop, which is more than the whole 22-microsecond cell budget from §2, and a `PageDown` across 368 cells spent 11 ms on formatter construction alone. Long animation frames on `PageDown` rose from near zero to 40% of presses after the column shipped. Creating one formatter per column when the column definition loads, and passing its `format` function to the cell, took the cost back to the format call alone. The lesson: in a cell render, any allocation that does not depend on the value belongs in the column definition.

---

## 10. Capacity Planning

### 10.1 The device budget

| Resource | Budget | Derivation |
|----------|--------|-----------|
| Grid DOM elements | < 2,000 | 560 cells x 2 + headers and frozen column, about 1,250, plus headroom for overlays |
| Script per scroll frame | < 8 ms | Half of the 16.7 ms frame at 60 Hz, leaving style, layout and paint the rest |
| Cell render | < 22 microseconds | 8 ms over 368 cells on `PageDown` (§2) |
| JS heap at baseline | < 150 MB | ~5 MB values, ~64 MB undo cap, React and DOM for 560 cells, app code |
| JS heap at stretch | < 400 MB | ~96 MB values, 64 MB undo, a ~10 MB worker copy of sortable columns, headroom |
| Paste of 400,000 cells | < 1.5 s, no task > 50 ms | 400 ms parse in 20 slices, 300 ms store write in slices, one commit |

### 10.2 Memory by component at the stretch target

| Component | Arithmetic | Size |
|-----------|-----------|------|
| Columnar values | 2,000,000 x ~48 B | ~96 MB |
| Row-order index | 50,000 x 4 B (`Int32Array`) | 0.2 MB |
| Worker copy of 4 sortable columns | 50,000 x 4 x ~48 B | ~10 MB |
| Undo stack | byte cap | 64 MB |
| Listener map | ~600 keys x ~150 B | ~0.1 MB |
| Mounted React and DOM | ~1,250 elements and fibers | ~5 MB |
| **Total** | sum | **~175 MB** |

The design fits the 400 MB budget with room for the browser's own overhead. The largest single item is the values, which is why §5.5 chose the columnar layout.

### 10.3 Network and loading

| Step | Arithmetic | Result |
|------|-----------|--------|
| Baseline sheet over the wire | §2 | ~400 KB, one response |
| Stretch sheet over the wire | §2 | ~8 MB |
| First range for the stretch sheet | 2,000 rows x 40 columns x 20 B x 0.2 | ~320 KB |
| Time to first rows at 10 Mbps | 320 KB / 1.25 MB/s | ~0.26 s plus RTT |
| Background ranges | 48 ranges of 1,000 rows, 4 in flight | ~6.4 s total, while the user works |
| Sheet API rate at 2,000 concurrent editors opening sheets at 1 per 5 min | 2,000 / 300 x 49 ranges | ~330 rps |

Range loading changes one rule in the store: a cell in an unloaded range renders a placeholder and subscribes as usual, and the store notifies it when the range arrives. Sort and filter wait for the full sheet, with a "loading 38,000 of 50,000 rows" note, because sorting a partial sheet gives a wrong answer that looks right.

### 10.4 What breaks first as scale grows

| Multiplier | First thing that breaks | Fix |
|---|---|---|
| 10x rows (500,000) | Worker sort time and the worker's column copy (~100 MB) | Server-side sort and filter returning row-order ranges, with the client keeping only the visible slice |
| 20x rows (1,000,000) | Scroll height near the browser element-size limit (32 million px at 32 px rows) | Scaled scrolling: a capped scroll height mapped onto the row range with a multiplier |
| 10x live update rate (500/s) | Per-frame flushes touch most mounted cells every frame | Coalesce updates per cell per frame on the server side, drop intermediate values |
| Repaints of thousands of cells per frame (market ladder) | DOM element churn per frame, the Glide trigger | Canvas rendering for that view, with a hidden ARIA grid for assistive technology |
| 10x paste size (4,000,000 cells) | 40 MB clipboard string, 4 s parse | Parse in a worker, and offer file import instead of clipboard above 1,000,000 cells |

---

## 11. Interview Discussion Points

**Q: Why can't a 100,000-cell grid just render a table, and how many cells does the virtualized version mount?**
A fully rendered sheet is about 200,000 DOM elements at two per cell, two orders of magnitude over a 2,000-element budget, and every style and layout pass walks all of them. Virtualizing both axes mounts only the visible window plus overscan: 23 rows by 12 columns on a 1440 x 900 laptop, plus 6 rows and 2 columns of overscan each side, is 35 by 16, or 560 cells. That number is independent of sheet size, so a 2,000,000-cell sheet mounts the same 560 cells. State the derivation from the viewport, not a library default, because the interviewer will change the viewport.

**Q: Where do the cell values live, and why not in React state?**
In a columnar store outside React, with each mounted cell subscribing to one key through `useSyncExternalStore`. A sheet held in `useState` produces a new array on every edit, so every mounted cell re-renders: at 50 live updates per second that is 28,000 cell renders per second for 50 changed values. The external store notifies only keys that have listeners, batches notifications per animation frame, and returns primitive snapshots so `Object.is` comparison works. `useSyncExternalStore` also makes the reads tear-free during a transition-priority sort.

**Q: How does keyboard focus survive a virtualizer that unmounts the focused cell?**
Keep DOM focus on the grid container and point at the active cell with `aria-activedescendant`, and pin the active row and column into the virtualizer's render range so that cell is always in the DOM. With roving `tabindex`, real focus sits on a cell element, and `PageDown` four times unmounts it and drops focus to `<body>`, after which arrow keys scroll the page. The pinned-range trick works with TanStack Virtual's `rangeExtractor`. Test the result with real screen readers, because announcement of active descendants differs by screen reader and browser.

**Q: Walk through copy and paste with Excel. What is the trap?**
Excel puts `text/plain` tab-separated values and `text/html` on the clipboard. The trap is quoting: a value that contains a tab, a line break or a quote is wrapped in double quotes with inner quotes doubled, so splitting on line breaks and then tabs turns one multi-line cell into two rows and shifts everything below it. Use a small state-machine parser, read the paste event's `clipboardData` instead of the permission-gated async API, slice large pastes so no task exceeds 50 ms, and apply the result as one undoable command. Cross-check the parsed row count against the HTML flavor's row count before committing.

**Q: How do you design undo for a grid where one paste changes 400,000 cells?**
Commands with inverse patches, not snapshots. Each command captures the old values of the cells it writes before it writes them, so its inverse is another command. Store old values columnar rather than as one object per cell, and cap the stack by bytes, 64 MB here, because a count cap of 100 can mean 4 KB or 1.6 GB depending on what the user did. A paste or a fill is one command. For live data, record per-cell versions so undo skips cells that someone else changed after the command, and tell the user how many it skipped.

**Q: Why does wrapping a sort in startTransition not stop the freeze?**
A transition makes React's render interruptible, but the sort is one synchronous JavaScript call that runs inside the transition callback before React renders anything. A 120 ms `Array.prototype.sort` over 50,000 rows blocks the thread no matter what priority the following render has. Move the sort to a worker that returns a transferred `Int32Array` row order, and apply only that order inside `startTransition`, so the interruptible part is the re-render of the 560 mounted cells. Below about 5,000 rows, sort on the main thread, because the worker round trip costs more than the sort.

**Q: How do live updates avoid disturbing a user who is selecting or editing?**
Selection and edits refer to source row and column, never to screen position, so an update that moves a row cannot move the selection to another row. A sorted view marks itself stale instead of re-sorting on each update, so rows do not jump under the cursor. An update to the cell being edited changes the store but not the uncontrolled editor's value, so the draft survives, and the grid flags the conflict on commit. The change flash is a CSS animation on a data attribute, not a timer or a view transition per update.

**Q: Would you render the grid with canvas instead of DOM?**
Not at this scale. The baseline touches at most 368 cells per frame on `PageDown`, which fits the 8 ms script budget with DOM cells, and the DOM keeps screen readers, text selection, browser translation, extensions and design-system components working. Canvas becomes right when the per-frame element churn is the bottleneck, which is what Glide Data Grid's authors reported when they left virtualized DOM, or when the view repaints thousands of cells per frame. Google Docs' 2021 move to canvas broke extensions that read the DOM, and that cost is part of the decision.

**Q: Why one overlay editor instead of an input in every cell?**
560 inputs cost memory, break the virtualizer's recycling of cell elements, and multiply IME and focus edge cases. One absolutely positioned, uncontrolled input over the active cell means typing never re-renders the grid, there is one IME context, and the editor follows the cell by subscribing to the virtualizer offsets. Guard `Enter` with `isComposing`, or users of Japanese, Chinese and Korean input methods commit half-finished words. Commit on `Enter`, `Tab` and blur, and cancel on `Escape`.

**Q: What breaks first if the sheet grows to a million rows?**
Two things at once. The worker's copy of the sortable columns and the sort time grow tenfold, so sort and filter move to the server, which returns row-order ranges, and the client keeps only the visible slice of the order. And the scroll container approaches the browser's maximum element size: 1,000,000 rows at 32 px is 32 million px against about 33.5 million in Chrome and Safari and less in Firefox, so the grid needs scaled scrolling that maps a capped height onto the row range. Loading also changes to row ranges streamed in the background.

**Q: How do you make the ARIA semantics correct when only 35 rows exist in the DOM?**
Put `role="grid"` on the container with `aria-rowcount` and `aria-colcount` set to the true sheet size, and set `aria-rowindex` on each mounted row and `aria-colindex` on each cell to their real positions, starting at 2 for rows when the header is row 1. A screen reader then announces "row 3,412 of 5,001" for a row that is the fourth element in the DOM. Without the counts and indexes, assistive technology reports a 35-row table, which is wrong and changes on every scroll. The keyboard map should follow the W3C grid pattern so screen reader users meet the behavior they expect.

**Q: How do you keep the frozen header and first column in sync with the body?**
Render them inside the same scroll container with `position: sticky`, at `top: 0` for the header row and `left: 0` for the first column, and feed them the same row and column ranges the body virtualizers produce. A separate scroll container that copies `scrollLeft` in a scroll handler always lags one frame behind the body, which users see as the header wobbling during a fast horizontal scroll. With sticky positioning the browser moves both in the same compositor frame. Give the corner cell the highest stacking order, or body cells slide over it on a diagonal scroll.

**Q: What would you measure in production, and why per 10,000 cells?**
INP with attribution on keyboard navigation and the editor, long animation frames during scroll, paste, sort, filter and undo durations, the grid's DOM element count, and the heap after 30 minutes. Durations are normalized by cell count, because a 900 ms paste is fine for 400,000 cells and a regression for 400, and a raw p95 mixes both. The element count is the direct check that virtualization still works, and the heap after 30 minutes is the check on the undo cap and on detached cells.
