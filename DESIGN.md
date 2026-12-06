---
name: LORA (Learn Often, Recall Always)
description: A daily study and recall app whose shell is a server rack you operate, with a pitch-black reader island.
colors:
  floor: "#0a0c12"
  text: "#eef2fa"
  muted: "#a3adc4"
  faint: "#6d7890"
  accent: "#7cabff"
  accent-2: "#9d8cff"
  accent-ink: "#071021"
  mesh-1: "#3a5fe0"
  led-good: "#34d399"
  led-warn: "#fbbf24"
  led-bad: "#f87171"
  flame: "#ff8c42"
  light-text: "#141b2b"
  light-good: "#087a52"
  light-warn: "#a04a06"
  light-bad: "#c2222f"
  reader-bg: "#000000"
  reader-text: "#ffffff"
typography:
  display:
    fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica, Arial, sans-serif"
    fontSize: "clamp(1.75rem, 1.2rem + 2.2vw, 2.375rem)"
    fontWeight: 700
    lineHeight: 1.1
    letterSpacing: "-0.022em"
  title:
    fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica, Arial, sans-serif"
    fontSize: "1.6875rem"
    fontWeight: 700
    lineHeight: 1.15
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica, Arial, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 650
    lineHeight: 1.3
    letterSpacing: "-0.012em"
  section:
    fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica, Arial, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 650
    lineHeight: 1.35
    letterSpacing: "-0.01em"
  body:
    fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica, Arial, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.6
  ui:
    fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica, Arial, sans-serif"
    fontSize: "0.84375rem"
    fontWeight: 500
  silkscreen:
    fontFamily: "ui-monospace, SF Mono, SFMono-Regular, Menlo, Consolas, monospace"
    fontSize: "0.6875rem"
    fontWeight: 400
    lineHeight: 1.2
    letterSpacing: "0.02em"
    fontFeature: "tnum"
rounded:
  unit: "2px"
  plate: "4px"
  sm: "6px"
  md: "8px"
  lg: "10px"
  reader-sm: "12px"
  reader-md: "16px"
  reader-lg: "20px"
components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.accent-ink}"
    rounded: "{rounded.sm}"
  button-primary-light:
    textColor: "#ffffff"
    rounded: "{rounded.sm}"
  rack-unit:
    textColor: "{colors.text}"
    rounded: "{rounded.unit}"
    height: "35px"
  practice-unit:
    textColor: "{colors.text}"
    rounded: "{rounded.unit}"
    height: "34px"
  quiz-card:
    rounded: "{rounded.md}"
    padding: "30px 36px 28px"
  command-palette:
    rounded: "{rounded.sm}"
    typography: "{typography.silkscreen}"
    width: "720px"
  touch-target:
    height: "44px"
---

# Design System: LORA

The visual system for the game shell and the study content it renders. Companion to `PRODUCT.md`. The token source of truth is `src/main/java/com/rutik/systemdesign/game/style.css`: `:root` and the `[data-theme]`, `[data-mode]` and `[data-rack]` blocks, then one `[RACK:<lane>]` block per surface.

## Overview

**Creative North Star: "Rack and Topology"**

The study repo is a datacenter you operate. Each module is a rack unit with live status, each section is a cabinet, and the module graph is the network between units. The left rail is the cabinet door. Faceplates carry rack ears, screw holes, a section-hue bezel stripe, a mono silkscreen designator (`U01`), status LEDs and a load bar. Every shell surface is opaque. Glass and the aurora mesh are gone, so `backdrop-filter` is forced to `none` everywhere outside the reader.

The shell is dense and quiet. Numbers are tabular mono. Colour comes from three sources only: the theme (ground, door, accent cable), the section hue (bezel stripes and fills), and the LED semantics (good, warn, bad). The reader is a separate pitch-black island and takes none of this.

**Wordmark:** LORA, Learn Often, Recall Always. The topbar lockup reads "LORA by Rutik". The "by Rutik" byline appears in lockups (topbar, splash, store listings) but never inside the launcher icon.

**Mark, "The Expert Gate":** a mixture-of-experts router diamond, a single gold-gated path on a midnight base with every other path unlit. Master file: `src/main/java/com/rutik/systemdesign/game/logo.svg`. Derived app icons and favicons are exported from it, not redrawn.

**Key Characteristics:**
- Opaque cabinet surfaces derived from the theme hue, no blur.
- Rack hardware (ears, screws, rails, bezel stripes) drawn with pseudo-elements and gradients, no image files.
- Status shown by two LEDs per unit: green read, amber due, red weak, unlit idle.
- Topology cables: solid accent patch cables for links, dashed grey fiber for related Q&A.
- Three rack styles as a runtime preference, on top of 8 themes times light and dark.

### Theme, mode and rack style attributes

Three independent attributes on `<html>`, all stamped pre-paint by the boot script in `index.html`:

| Attribute | Values | Stored in | Set by |
|-----------|--------|-----------|--------|
| `data-theme` | midnight (default), ocean, forest, ember, fire, rose, orchid, obsidian | `sd_theme` | Appearance popover; `?theme=` previews without saving |
| `data-mode` | `dark`, `light` | `sd_theme_mode` | Appearance popover |
| `data-rack` | `restrained`, `themed` (default), `hardware` | `sd_rack_style` | `setRackStyle()` in `app.js` (`RACK_STYLES`) |

A saved `daylight` theme migrates to midnight plus light mode. `sd_rack_style` and `sd_study_view` are in `BACKUP_KEYS`, so they travel with an export.

## Colors

Theme-tinted cabinet darks, one accent per theme, and three LED lamps.

### Primary
- **Accent Cable** (`accent`): the active cable colour. It fills the primary button, lights topology patch cables (`--cable`), marks the selected unit, fills the current quiz lamp and colours heatmap level 4. In light mode, cables, selected states and primary fills switch to `--accent-text` (accent mixed 35% into `#0a1020`), because the pale accents fail on white.
- **Accent Two** (`accent-2`): the second stop of each theme. Used for the Appearance swatch sweep, the concept well border in the quiz, and the "learned" lamp on results.

### Secondary
- **LED Good / Warn / Bad** (`led-good`, `led-warn`, `led-bad`): lamp colours only. `.led .g` is read, `.led .a` is due, `.led .r` is weak. Light mode darkens them (`light-good`, `light-warn`, `light-bad`).
- **Section Hue** (`--tile-accent`, from `SECTION_IDENTITY` in `app.js`): one hue per section. It colours the rack unit bezel stripe, the Practice and Today hue ticks, the cabinet tile border and fill bar, and the reader masthead, progress ring, TOC markers and drop-cap.

### Neutral
- **Floor** (`floor`): the neutral base every dark ground mixes into.
- **Ground** (`--bg`): `mesh-1` 17% into the floor. Light mode: `mesh-1` 15% into `#eceef4`.
- **Cabinet Door** (`--door`): the rail. `mesh-1` 24% into the floor (dark), 18% into `#dde1ea` (light).
- **Faceplate** (`--face`): text 7% into the ground (dark). Light: `mesh-1` 3% into `#ffffff`.
- **Well / Cabinet** (`--cab`, `--td-well`, `--pg-well`, `--tx-well`, `--well`): the recessed backing behind units, the ground mixed 55-62% into black. Light mode lifts it to near-white.
- **Rails and hairlines** (`--glass-brd`, `--glass-brd-hi`): text at 13% and 26% (dark), 16% and 32% (light).
- **Text ladder** (`text`, `muted`, `faint`): outside the reader, `--muted` and `--faint` take `--ui-muted` and `--ui-faint`, which clear 4.5:1 on the shell surfaces.
- **Fiber** (`--fiber`): `--faint`, used for dashed related-Q&A cables and dashed nodes.

### Themes

`mesh-1` is the most saturated hue a theme owns. Ground, door and light-mode tints all derive from it, so a theme moves its whole cabinet by changing one value.

| Theme | Accent pair | `mesh-1` |
|-------|-------------|----------|
| midnight (default) | `#7cabff` + `#9d8cff` | `#3a5fe0` |
| ocean | `#38bdf8` + `#22d3ee` | `#3b82f6` |
| forest | `#34d399` + `#a3e635` | `#10b981` |
| ember | `#fb923c` + `#f87171` | `#f4634f` |
| fire | `#f5484e` + `#ff8c42` | `#ef4444` |
| rose | `#fda4af` + `#f0abfc` | `#f472b6` |
| orchid | `#c084fc` + `#f472b6` | `#a366e8` |
| obsidian | `#cbd1dc` + `#8b93a3` | `#4b5566` |

The swatch literals in `.ap-dot[data-sw]` are the only per-theme literals outside the theme blocks, because a swatch must show a theme you are not in.

### Rack style colour overrides

- **Themed:** the token values above.
- **Hardware:** a darker door (`mesh-1` 20% into `#161823`), a brighter face (text 11%), near-black rails (`rgba(0,0,0,0.72)`) and a two-edge highlight.
- **Restrained:** a near-neutral ground (`mesh-1` 4% into `#0e1116`), a near-black door (3%), and no highlight. Light restrained uses a pure white face.

### Named Rules
**The Firewall Rule.** Every rack token and rack selector sits inside `:where(body > :not(#reader, .mermaid-overlay))`. The reader and the diagram lightbox compute the `:root` values in every theme, mode and rack style.

**The Derived Ground Rule.** A colour is a token or a `color-mix()` of tokens, and it must read in dark and light. A theme never authors its ground, door or face directly.

**The Lamp Rule.** Green, amber and red mean read, due and weak. Do not use them for decoration.

## Typography

**UI Font:** `system-ui` stack (`--font-ui`)
**Label/Mono Font:** `ui-monospace` stack (`--mono`)
**Reader Font:** `-apple-system` stack with "SF Pro Text" (`--font`), reader only

**Character:** the system sans carries names and actions. Tabular mono carries every number, every unit designator and every silkscreen label, like print on a faceplate.

### Hierarchy
- **Display** (700, `clamp(1.75rem, 1.2rem + 2.2vw, 2.375rem)`, 1.1): splash and large headings.
- **Title** (700, 1.6875rem, 1.15): the screen `h1` on Today, Study, Practice, Tech and Progress.
- **Headline** (650, 1.25rem, 1.3): the inspector unit name, sheet titles, the Today queue title.
- **Section** (600-650, 1.0625rem, 1.35): cabinet and shelf names.
- **Body** (400, 1rem, 1.6): prose. The Today message caps at 75ch, the Progress readiness line at 80ch.
- **UI** (500-650, 0.84375rem): buttons, segmented controls, unit names.
- **Silkscreen** (400, mono 0.6875rem, letter-spacing 0.02em, tabular): counts, U numbers, frame notes, legends. Mono labels in the Appearance popover, path switch and length bar are uppercase with 0.08-0.1em tracking.
- **Quiz question** (600, 1.375rem, 1.3; 1.1875rem below 40rem).

The shell raises `--fs-2xs` to 0.6875rem (11px), the smallest text size outside the reader.

### Named Rules
**The Tabular Numbers Rule.** A number in the shell is mono with `font-variant-numeric: tabular-nums`, so columns of counts align.

## Layout

The shell is a rail plus a content column. Each surface sets its own max width: Today 96rem, Tech 90rem, Practice 72rem, Quiz 55.25rem. Study goes wide: `min(1560px, 100vw - --nav-inset - 48px)`, and it uses `env(viewport-segment-width)` on dual-screen devices.

### Breakpoints the code uses

Viewport media queries:

| Threshold | Source | Effect |
|-----------|--------|--------|
| 47rem (`--rail-w` 13rem + `--measure` 34rem) | rail breakpoint | Left rail at 47rem and up, bottom tab bar (`--tabbar-h` 58px) below. Quiz card frame drops below it. Practice narrows its unit columns below it. |
| 40rem | density threshold | Phone typography. Quiz top bar wraps to two rows. Tech filters stack. |
| landscape, max-height 30rem | short screens | Door handle hidden, rail padding reduced. |
| 30rem | Practice, nested in the 47rem query | Hides the tier badge on section rows. |

Container queries:

| Container | Thresholds | Effect |
|-----------|-----------|--------|
| `.rk-today` | 46rem, 45.99rem, 30rem | Two columns (`1fr` + `18-26rem`) at 46rem and up, one ordered stack below. Actions go full width at 30rem. |
| `.td-cab` | 32rem | Section status rows fold to two lines. |
| `.td-primary` / `.td-stat` | 30rem / 20rem | Counts and key-value grids drop to two columns. |
| `study` (`.rk-study`) | 520px, 700px, 800px, 1000px, 1140px | See Study in Components. |
| `rack` (`.st-rack`) | 400px, 340px | Rack rails hide at 400px. The Q count hides at 340px. |
| `.rk-tech` | 50rem | Sticky tier column (15rem) at 50rem and up, a horizontal tier strip below. |
| `.rk-progress` | 60rem, 40rem | Two-column plates fold at 60rem. Cabinets shrink (232px to 150px tall) at 40rem. |
| `.palette` | 34rem | Palette rows drop the hint and shortcut columns. |

The sizing rule in `style.css` section 22 asks for rem thresholds derived from content, not px. The Study and rack containers use px. They are recorded here as built.

### Touch targets
- `(pointer: coarse)` sets a 44px floor on every interactive control in every lane: units, fans, file leaves, inspector rows, segmented options, palette rows, chips, quiz buttons.
- Practice, Quiz, Progress and the overlays also apply the 44px floor below 47rem. Tech applies it below 40rem.
- Practice units grow from `--unit-h` 34px to 44px. Study units grow from 35px to 44px, and the fan button from 24px to 40px wide.
- Small targets keep their size and widen the hit area with a pseudo-element: network topology nodes (`inset: -14px` on coarse pointers), Tech role chips (32px tall plus 6px above and below).
- `--rail-w-collapsed` (3.75rem, 44px) and `env(safe-area-*)` are the only absolute sizes the sizing rule allows.
- Hover affordances sit behind `(hover: hover)`. Touch is never inferred from width alone.

### Named Rules
**The Container First Rule.** Inside a pane or card, use `@container`, not `@media`. The rail and the reader panes make the content box much narrower than the viewport.

## Elevation & Depth

Depth is physical: plates sit on recessed wells, and shadows stay small. The rack style sets how much depth shows.

### Shadow Vocabulary
- **Plate** (`--shadow-sm: 0 1px 3px rgba(0,0,0,0.3)`; light `0 1px 3px rgba(15,23,42,0.12)`): faceplates, tiles, ghost buttons.
- **Raised** (`--shadow: 0 10px 28px rgba(0,0,0,0.38), 0 2px 6px rgba(0,0,0,0.28)`): the inspector popover, selected ego nodes.
- **Top edge** (`--glass-hilite: inset 0 1px 0 rgba(255,255,255,0.05)`; light `#ffffff`): a 1px lit edge on every faceplate.
- **Quiz card** (`0 16px 40px -20px rgba(0,0,0,0.8)`): the single floating card.
- **Overlay** (`0 30px 70px -20px rgba(0,0,0,0.85), 0 8px 20px rgba(0,0,0,0.5)`): palette, popovers, sheets, toasts.
- **Well inset** (`inset 0 2px 6px rgba(0,0,0,0.45)`): quiz wells, hardware cabinets and frames.
- **LED glow** (`0 0 6px 1px` of the lamp at 70%): lit LEDs, the current quiz lamp, done quest lamps, the active rail icon.

### Named Rules
**The Dark Glow Rule.** Glow appears only in dark mode and only outside the restrained style (`:root:not([data-rack="restrained"]):not([data-mode="light"])`). Light mode and restrained show lit lamps as flat colour.

**The Restrained Flat Rule.** Restrained drops plate shadows, the top edge, screws, ears, bezel stripes, rails and the door hardware. Units become ruled rows.

## Shapes

Corners are small and get smaller as the hardware gets more literal.

| Token | Restrained | Themed | Hardware |
|-------|-----------|--------|----------|
| `--radius-sm` | 8px | 6px | 4px |
| `--radius` | 10px | 8px | 5px |
| `--radius-lg` | 12px | 10px | 6px |

Fixed shapes inside lanes: rack units 2px, Practice units and ears 3px, Today plates 4px, bars 2px (1px segmented in hardware), LEDs 7px circles, screw heads radial gradients in 8px cells. The reader keeps its own 12 / 16 / 20px radii.

Rack hardware is drawn without markup changes:
- **Ears:** 17px end caps (`::before`, `::after`) with a centred screw hole on Today and Practice units, 11px ear columns on Study units.
- **Screws:** four radial-gradient heads at 6px from each corner of a plate.
- **Door:** two metal hinges on the left edge and a 7 x 96px handle on the right (themed and hardware). Themed adds a 10px inset frame. Hardware adds a 7px perforation dot pattern.
- **Shelves (Tech):** a 6px faceplate lip under each shelf, 8px with a gradient in hardware.

## Components

### Buttons
- **Primary** (`.cta`, `.next`, `.row .primary`): accent fill, accent-ink text, `--radius-sm`, a 1px lit top edge plus the plate shadow. Hover mixes 14% white in. Light mode fills with `--accent-text` and white text. Hardware adds a lower dark edge. Restrained has no shadow.
- **Ghost** (`.ghost`, `.btn2`): faceplate fill, text colour, 600 weight, rail border, top edge and plate shadow. Hardware uses a top-lit gradient.
- **Press:** every shell button scales to 0.97 on `:active`. See Motion.

### Segmented controls
Path filter, sub-navigation, deck length, mode and rack style. A recessed strip (ground mixed 55% into black), options split by 1px rails. The selected option takes the faceplate and a 2px accent-text underline. Hardware raises the selected option as a lit key with a glowing LED dot. Restrained drops the underline.

### Status LEDs
`ledHTML()` renders two 7px lamps: the first green when read, the second amber when due or red when weak. An unlit lamp is text 16% into the face with an inset shadow. Each LED group carries an `aria-label` ("read, due").

### Today: LED panel
A status board in two columns (container 46rem and up) or one ordered stack. Order on a narrow screen: review queue, status plate, waiting units, nudges, quests, this week, section status.
- **Review queue plate:** four count cells in a ruled grid (two below 30rem), title, message, deck length segmented control.
- **Section status cabinet:** one row per section: LED, 3px hue tick, name, due, accuracy, seen, tier, load bar, under a mono column header. Below 32rem each row folds to two lines and the header hides.
- **Waiting units:** 54px faceplates with ears and screws.
- **Quests:** ruled rows with a lamp that turns green and glows when done.
- **This week:** seven mono-labelled bars. Today's bar is solid accent.

### Practice: 1U units
Cabinets in an auto-fill grid (`minmax(min(100%, 30rem), 1fr)`). Each slot is a mono U number plus a 1U unit 34px tall with ears and screw holes, a 3px hue stripe, name, tier badge (gold, silver, bronze tints), Q count and a load bar. A suggested unit gets an accent-text outline. Units with sub-files open a sub-list of 30px rows. Interview units carry an LED and a state line. Restrained: ruled rows, no ears, hue hidden. Hardware: recessed cabinet, brushed plates, 8px segmented meters.

### Quiz: quiet card
One faceplate card (`--radius`, padding 30 / 36 / 28px) on the ground.
- **Top bar:** exit button, mono deck name and position, and a recessed meter of 7px position lamps. Done lamps are half accent, the current lamp glows, boss lamps are amber.
- **Options:** hairline rows, no cards. Each has a keycap (`kbd`, 2px bottom border) at the left. Picked rows tint with the accent at 10%, correct with good, wrong with bad.
- **Wells:** answer reveal and confidence bar sit in recessed wells.
- Hardware puts four screws on the card corners. Below 47rem the card frame drops and the content runs full width.

### Study: rack and topology
The section page. Header: section name, mono counts, the Panel button (gold tier only) and **Quiz this section** as the primary accent button. A Continue strip, the topic filter, the path filter (Full, Senior, Principal, Case studies) and a view switch.

- **View state:** `sd_study_view` is `rack`, `ego` or `network` (`studyView()`). The header switch is **Rack** / **Rack + topology**. The topology frame has its own **Ego** / **Network** switch. In topology views, a unit click selects; in rack view it opens.
- **Rack frame:** header "Cabinet N" with a unit count, then a rail of mono U numbers and 1U units. A unit is 35px tall with 2px margins (37px pitch): ear, 4px section bezel, U designator, name with "here" and age tags, LEDs, Q count, load bar, ear. A fan button expands the unit's files as leaf chips. In rack view at 1000px and up the rack flows in two columns.
- **Topology frame:** an SVG cable layer under absolutely placed nodes. Ego view uses labelled plates (selected plate up to 168px, cable border, 18% cable tint). Network view uses dots sized by `--r`. Links are solid `--cable`; related Q&A pairs are dashed `--fiber` (4 4); out-of-focus edges dim to text at 16%. A legend sits bottom left. Hardware adds an 18px dot grid.
- **Selection:** the selected unit gets a cable border and tint. Neighbour units light their right-ear screw with the cable colour. Related-Q&A units show a dashed fiber ring.
- **Inspector:** unit name, mono meta, status bar, **Open in reader** and **Quiz** actions, then a list of neighbours with link and Q&A counts.
- **Layout by `study` container width:**
  - 1140px and up: three columns (rack, topology, a sticky 300px inspector column).
  - 800-1139px: rack and topology side by side at full height, the inspector as a 310px popover with a close button.
  - 700-799px: rack and topology stacked, popover inspector.
  - 520-699px: rack, topology and inspector stacked.
  - Below 520px: phone tabs (**Rack**, **Topology**, **Details**) replace the view switch, and a selection strip (44px, cable border) shows the selected unit with its actions.
- **Section tiles:** a 34px mark (product logo, else a mono glyph in the section hue), U count, name, meta and a 3px fill bar.
- Restrained: ruled rows, no ears, bezel or rails. Hardware: radial screw heads, segmented meters, inset frames, mono uppercase frame headers.

### Tech: shelves and catalogue
- **Search bar:** a recessed search field and selects, 36px tall (44px on touch).
- **Tier column:** a sticky 15rem list at container 50rem and up, a horizontal strip below.
- **Shelves:** one per tier, each a well with a heading, a mono count and an auto-fill grid of blocks (`minmax(12.5rem, 1fr)`). A block is a faceplate with product logos inline (14px). The selected block takes an accent-text border. An empty block is dashed. Each shelf ends with a faceplate lip.
- **Catalogue rows:** `details` faceplates. Summary: a 30px logo tile, name, language tag, section dots, a mono count, a short line and role chips. Open: the description, an **Official docs** link as a ghost button when the bank has a URL, and the list of citing modules. Rows group under uppercase band headings.
- **Tradeoff cards:** a faceplate header over a table with mono uppercase column headings.

### Progress: rack fill cabinets and heatmap
- **Level and backup plates:** faceplates with four screws and an accent load bar.
- **Slipping:** a well listing modules whose accuracy fell, each with its previous value in warn text, and a primary action.
- **Section cabinets:** one 232px slot per section (150px below container 40rem), filled from the bottom with stacked segments: mastered (good), solid (accent 45%), seen (text 22%), unseen. Hairlines mark each U. A hue tick and tier sit under each cabinet, with a legend.
- **Activity heatmap:** 10px cells in seven rows, 3px gaps. Level 0 is an outlined well, levels 1-3 mix the accent at 28, 50 and 75%, level 4 is solid accent. Gauntlet days get a 1.5px warn ring.
- **Insights, awards, codex, debrief:** wells and faceplates. Earned awards and captured codex cards light a green LED. Foil uses warn.

### Command palette: terminal
A mono terminal panel, up to 720px wide, at 12dvh from the top over a scrim (floor at 86%). The prompt glyph and the caret are accent. Rows are a grid of cursor, label, hint and shortcut. The selected row tints with the accent at 13% and shows the cursor. Matched characters are accent-text and underlined. Group headings start with `# `. Below a 34rem container, or on coarse pointers, rows are 44px and the hint and shortcut columns drop. Hardware rings the panel with the door colour.

### Overlays
Popovers, sheets, milestones and toasts share one shape: a faceplate with a title bar (lamp, mono label, right-hand readout) and the overlay shadow. The milestone lamp colour follows the moment type (accent, warn for tiers, good for goals, flame for streaks). Toasts are status strips with a leading green lamp. The Appearance popover holds theme swatches, the mode and rack style segmented controls, and a sound switch.

### Motion

| Token | Value | Use |
|-------|-------|-----|
| `--dur-press` | 100ms | Press-down |
| `--dur-fast` | 160ms | Colour, background and border changes |
| `--dur-base` | 220ms | Fades, chevrons, cable fade-in |
| `--dur-spring` / `--spring` | 404ms, `linear()` (damping 1.0, response 0.30s) | Press release, topology moves, sub-list chevrons |
| `--dur-bounce` / `--spring-bounce` | 447ms, `linear()` (damping 0.8, response 0.35s) | Bounce moments |
| `--ease-out` | `cubic-bezier(0.22, 1, 0.36, 1)` | Fallback and exits |

- **Press:** a shell button scales to 0.97 over 100ms with `--ease-out`, then springs back over 404ms. A second press interrupts the spring mid-flight. Practice unit labels do the same.
- **Topology:** nodes move with `translate` and `scale` on the spring. Entering nodes start at opacity 0 and scale 0.85 (`@starting-style`); leaving nodes return there. Cables hide while nodes move, then fade in over 220ms.
- **LED pulse:** an amber or red lamp on a unit that became due since the last visit pulses once (`st-led`, 1.1s, scale to 1.8 with a glow). The row loses its pulse class on `animationend`, so a filter does not replay it.
- **Progress fill:** cabinets fill bottom-up with a `clip-path` over 0.9s, staggered 30ms per section.
- **Palette:** fades in over 160ms.
- The `linear()` springs are assigned only inside `@supports (transition-timing-function: linear(0, 1))`. Without support they fall back to `--ease-out`.

**The Reduced Motion Rule.** Under `prefers-reduced-motion: reduce`, every animation and transition in the shell runs at 0.01ms with one iteration, and animation delays are zeroed. Scripted motion checks `REDUCED()` in `app.js` and lands on the final state (topology fades, count tweens, view transitions, card flips, smooth scrolls).

## Do's and Don'ts

### Do:
- **Do** derive every colour from tokens with `color-mix()`, and check it in all 8 themes, dark and light, and all 3 rack styles.
- **Do** put shell rules inside the firewall `:where(body > :not(#reader, .mermaid-overlay))`, and put a lane's rules in its own `[RACK:<lane>]` block.
- **Do** use tabular mono for every count, U number and silkscreen label.
- **Do** use the two-LED status (green read, amber due, red weak, unlit idle) for module health.
- **Do** draw rack hardware with pseudo-elements and gradients, and remove it under `[data-rack="restrained"]`.
- **Do** set a 44px floor under `(pointer: coarse)` for every control you add.
- **Do** keep the reader at `#000000` and `#ffffff` in every theme, mode and rack style.

### Don't:
- **Don't** add `backdrop-filter`, translucent glass or a mesh backdrop to the shell. Shell surfaces are opaque.
- **Don't** use the LED colours for decoration, or add glow in light mode or the restrained style.
- **Don't** use a pale accent as a fill or text colour on light surfaces. Use `--accent-text`.
- **Don't** let a `[data-theme]`, `[data-mode]` or `[data-rack]` rule reach the reader tokens.
- **Don't** fire a celebration outside the moments engine.
- **Don't** add animation that ignores `prefers-reduced-motion`.

---

## One-Dark Reader Island

**HARD LIMIT:** the reader is an island. `--rd-bg` is `#000000` opaque and `--rd-text` is `#ffffff` in EVERY theme. No `[data-theme]` override may touch reader tokens. No `[data-mode]` or `[data-rack]` rule may touch them either: the rack tokens sit behind the reader firewall.

| Element | Color |
|---------|-------|
| Heading hues (rotating) | `#e06c75`, `#61afef`, `#c678dd`, `#56b6c2` |
| Strong / Q markers | `#e5c07b` |
| Code | `#98c379` |

---

## Study-Content Visual Language

Mermaid diagrams in study files use the One-Dark `classDef` palette, semantic-by-role:

| Class | Hex | Role |
|-------|-----|------|
| io | `#61afef` | inputs/outputs, interfaces |
| frozen | `#c678dd` | fixed/external components |
| train | `#98c379` | mutable/trainable/happy path |
| mathOp | `#d19a66` | computation/transform steps |
| lossN | `#e06c75` | losses, failures, hot paths |
| req | `#56b6c2` | requests, clients, queries |
| base | `#e5c07b` | storage, foundations, hubs |

Four owner rules for every Mermaid diagram: (1) colour every node, (2) horizontal-first (`flowchart LR` default), (3) no spillover text: short labels, wrap with `<br/>`, (4) rounded shapes.

ASCII visual-intuition diagrams (grids, before/after, alignment-critical layouts) stay ASCII: max 100 columns, always captioned. No emojis anywhere in the repo.
