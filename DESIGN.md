---
name: LORA
description: A quiet daily learning app where colour lives in the pictograms and in data.
colors:
  {
    bg: "#101a30", bg-2: "#16223c", text: "#f6f8fc", muted: "#a3afc6", faint: "#8d9ab4", line: "#2b3855", accent-text: "#8ab8ff", good: "#6fce80", bad: "#ff8a75",
    sky: "#5aaee6", blue: "#6f9cf0", green: "#58b368", lime: "#a9d15c", orange: "#f58a3c", yellow: "#ffc247", silver: "#b5c1d0",
    light-bg: "#ffffff", light-bg-2: "#f3f5f9", light-text: "#14213d", light-muted: "#5d6882", light-faint: "#69748d", light-line: "#dfe4ec", light-accent-text: "#2456ad", light-good: "#1f7a35", light-bad: "#b83218",
    light-blue: "#2f62b8", light-silver: "#9aa9ba", light-next: "#cc5f14", light-mark-lime: "#86b232", light-mark-yellow: "#eaa400", reader-bg: "#000000", reader-text: "#ffffff",
  }
typography:
  statement: { fontFamily: "Archivo, system-ui, sans-serif", fontSize: "clamp(2.375rem, 1.6rem + 3vw, 3.25rem)", fontWeight: 560, lineHeight: 1.1, letterSpacing: "-0.015em" }
  question: { fontFamily: "Archivo, system-ui, sans-serif", fontSize: "2.75rem", fontWeight: 560, lineHeight: 1.12, letterSpacing: "-0.015em" }
  lede: { fontFamily: "Archivo, system-ui, sans-serif", fontSize: "1.125rem", fontWeight: 400, lineHeight: 1.5 }
  group-heading: { fontFamily: "Archivo, system-ui, sans-serif", fontSize: "1.0625rem", fontWeight: 500 }
  body: { fontFamily: "Archivo, system-ui, sans-serif", fontSize: "1rem", fontWeight: 400, lineHeight: 1.6 }
  reader-prose: { fontFamily: "-apple-system, BlinkMacSystemFont, SF Pro Text, Segoe UI, Roboto, sans-serif", fontSize: "14.5px", fontWeight: 400, lineHeight: 1.65 }
rounded: { option: "0.875rem", panel: "1.25rem", pill: "99px" }
spacing: { gutter: "2.5rem", gutter-phone: "1.25rem", group-gap: "4.5rem", group-gap-phone: "3.25rem" }
components:
  pill: { backgroundColor: "{colors.text}", textColor: "{colors.bg}", rounded: "{rounded.pill}", padding: "0 2.5rem", height: "3.5rem" }
  pill-small: { backgroundColor: "{colors.text}", textColor: "{colors.bg}", rounded: "{rounded.pill}", padding: "0 2rem", height: "3rem" }
  quiet-link: { textColor: "{colors.muted}", rounded: "{rounded.pill}", padding: "0 0.75rem", height: "2.75rem" }
  quiz-option: { textColor: "{colors.text}", rounded: "{rounded.option}", padding: "1rem" }
---

# LORA design system

The app is in `src/main/java/com/rutik/systemdesign/game/`. `style.css` has the tokens, the reader and the Markdown styles. `ui.css` has the shell and the screens, one `[UI:<name>]` block for each. If this file and the CSS disagree, the CSS is right.

## Overview

LORA takes its discipline from Otl Aicher's design programme for Munich 1972: one grotesk typeface, flat colour, and pictograms on a strict grid. The rest is quiet: a plain ground, one statement and one button, with space in place of boxes.

Each screen has one job. It shows one statement, at most one line under it, one pill, and quiet links for the rest. Show a number only if it changes what the user does, and show each fact once per screen.

## Colors

The mode is `data-mode` on `<html>`, set before first paint. Dark is the default. Light and OLED replace only the values that differ.

OLED is dark mode on a black ground: `--bg` is `#000000`, `--bg-2` is `#0f1319` and `--line` is `#262d3a`. A shadow does not show on black, so `--shadow` is a 1px `--line` edge, and the reader has the same edge at its left side.

| Token | Dark | Light | Use |
|---|---|---|---|
| `--bg` | `#101a30` | `#ffffff` | Page ground, text on a pill |
| `--bg-2` | `#16223c` | `#f3f5f9` | Panel surface in dark mode. Light panels are `#fff` |
| `--text` | `#f6f8fc` | `#14213d` | Main text, pill fill |
| `--muted` | `#a3afc6` | `#5d6882` | Second-level text, links at rest |
| `--faint` | `#8d9ab4` | `#69748d` | Empty mastery marks |
| `--line` | `#2b3855` | `#dfe4ec` | Table rules, meter tracks |
| `--accent-text` | `#8ab8ff` | `#2456ad` | Focus ring, selected search row, small text links |
| `--good` | `#6fce80` | `#1f7a35` | Correct answer |
| `--bad` | `#ff8a75` | `#b83218` | Wrong answer |
| `--next` | `var(--orange)` | `#cc5f14` | The next stop, the active quiz dot |
| `--read` | `var(--sky)` | `var(--blue)` | Read stops |
| `--mark` | `var(--sky)` | `var(--blue)` | Meters, bars and the heat map in Progress |

The artwork colours are for pictograms, marks and data:

| Token | Dark | Light |
|---|---|---|
| `--sky` | `#5aaee6` | same |
| `--blue` | `#6f9cf0` | `#2f62b8` |
| `--green` | `#58b368` | same |
| `--lime` | `#a9d15c` | `#86b232` in pictograms |
| `--orange` | `#f58a3c` | same |
| `--yellow` | `#ffc247` | `#eaa400` in pictograms |
| `--silver` | `#b5c1d0` | `#9aa9ba` |

**The Artwork Rule.** Colour goes in pictograms, marks and data. The ground and the main button use `--bg` and `--text`. A low-strength tint shows only a state: a hovered, picked or graded option, a selected search row, or a hidden word in a quiz.

The milestone screen is the one exception. It fills the screen with `#5aaee6` for 3.2 seconds, or until a tap or a key.

On `--bg`, `--text` and `--muted` pass WCAG AA in all modes, as do `--faint`, `--accent-text`, `--good` and `--bad`. Do not set text in an artwork colour. Light `--next` has a contrast of 4.03 to 1, so use it for graphics only.

## Typography

Archivo is a local variable font, `assets/fonts/archivo.woff2`. The arrows, Greek and maths signs that it does not have come from `assets/fonts/symbols.woff2`, a subset of Inter and Noto Sans Math, under the same family name. The UI uses it at normal width. Weight and size show rank. Use the monospace stack `--mono` only for code.

| Role | Size | Weight | Line height |
|---|---|---|---|
| Statement on Today | `clamp(2.75rem, 1.9rem + 3.4vw, 4.25rem)` | 560 | 1.1 |
| Statement, `.h1` | `clamp(2.375rem, 1.6rem + 3vw, 3.25rem)` | 560 | 1.1 |
| Question | 2.75rem, or 2.125rem if long | 560 | 1.12, or 1.18 |
| Question on a phone | 1.75rem, or 1.5rem if long | 560 | 1.18, or 1.22 |
| Next stop | 1.875rem, about 1.56rem on a phone | 560 | 1.2 |
| Quiz option | 1.25rem, 1.0625rem on a phone | 400 | 1.4 |
| Line under the statement, `.lede` | 1.125rem | 400 | 1.5 |
| Group heading, `.h2` | 1.0625rem, in `--muted` | 500 | 1.6 |
| Subject name | 1.0625rem, 0.9375rem on a phone | 550 | 1.25 |
| Body | 1rem | 400 | 1.6 |

**Letter and word spacing.** Archivo has a narrow word space, so the UI adds to it.

- UI text: `word-spacing: 0.07em`. Buttons and inputs inherit it, because browsers reset it on controls.
- Large text: `letter-spacing: -0.015em` and `word-spacing: 0.06em`. Do not make large text tighter.
- Pill: `letter-spacing: 0.005em` and `word-spacing: 0.08em`.
- Reader bars and lists: `word-spacing: 0.04em`. Reader prose has no extra spacing.

Write in sentence case. Use `text-wrap: balance` on statements and short centred text. Use `tabular-nums` where numbers change or line up.

## Layout

The main column is at most 65rem wide. Narrower parts have their own limits: 47.5rem for a subject page and for results, 42rem for a quiz, and 44rem for a topic list. The side gutter is 2.5rem, and 1.25rem on a phone. A group heading has 4.5rem above it, and 3.25rem on a phone.

The top bar is 5rem high, and 3.75rem on a phone. It holds the name, five links (Today, Practice, Study, Tech, Progress), the streak, Search and More. On a phone the five links move to a bottom bar, 3.75rem high plus the safe area. A quiz hides both bars.

| Threshold | Change |
|---|---|
| Below 47rem (`max-width: 46.99rem`) | Phone: bottom bar, small gutter, sheets in place of popovers, full-width reader |
| Below 62rem (`max-width: 61.99rem`) | Practice subjects go from 6 columns to 4 |
| Below 75rem, reader open | The top links hide. The reader and the page share the screen |
| 80rem and up | The area index shows beside the study line |
| `max-height: 30rem` | Phone on its side: short bars, small type, full-width reader |
| `max-width: 22.5rem` and `21.99rem` | Smallest phones: 2 Practice columns, smaller artwork |
| `max-width: 17rem` | Very large text on a phone. A pill label can wrap here |
| Reader pane below 35rem | Container query: the reader gets its phone bars |

Set breakpoints in rem, because they then follow the user's text size. Use a container query in the reader, because its pane is narrower than the window.

### Fit

- A pill, link, tab or nav word stays on one line from 320px up. The `17rem` rule is the only exception.
- Nothing leaves the screen from 320px up. Only wide code, tables and diagrams in the reader scroll sideways, inside their own box.
- Keep a button label to 22 characters. Put the detail in the line above it.
- Names wrap between words. Do not cut a name with an ellipsis on a phone. Only the title in the reader bar has a limit, of two lines.
- Put `min-width: 0` on text cells in a grid or a flex row. Use `overflow-wrap: anywhere` where a long code word can occur.
- On a touch screen, each target is at least 2.75rem (44px) on both axes. Put the size on the element, or on a pseudo-element if it sits inside a line of text.
- Add `env(safe-area-inset-*)` to anything fixed to a screen edge.
- Check a change at 320, 360, 390, 768, 1024 and 1440px, on a phone on its side, and with the root font at 130%.

## Elevation & Depth

Pages are flat. Only parts that float over the page have a shadow: popovers, help, toasts and tips. They use `--shadow`, which is `0 16px 48px` in a dark tint of the mode. A sheet has a 55% black scrim behind it. Panels use `--pop-bg`, and the panel surface in the reader is `#171a20`.

Panels are opaque. Do not add blur, glass or glow.

## Shapes

Buttons are full pills. An option has a 0.875rem radius. A popover, a toast and the top of a sheet have 1.25rem. A 1px `--line` rule goes between the rows of a real table, not between the rows of a list. A text field has only a 1px line below it.

### Pictograms

Each subject has one mark, and the mark goes with it to Today, Practice, Study, the subject page, results and Progress. `assets/pictograms.svg` holds 41 symbols: 23 subjects, 6 app marks, 3 medals and 9 awards. `pictogram(id, cls)` in `app.js` draws one.

The drawing rules:

- The view box is `0 0 96 96` with a 6-unit margin. Main edges sit on a 6-unit grid.
- Straight lines run at 0, 45 or 90 degrees. Curves are full circles.
- The main stroke is 12. Detail strokes are 8 or 10. Three marks use 4, 11 or 14 to fit their form. Line ends are flat.
- A figure's head is a disc with a radius of 9 or 10.
- Shapes are flat, with no outline, shading or text.
- Each mark has at most two tones, `--pa` and `--pb`. A gap or a hole shows the ground.

`.pg` sets the two tones from the subject's group in `SECTION_GROUPS`:

| Group | Class | `--pa` | `--pb` |
|---|---|---|---|
| System design, app marks | `.pg` | sky | blue |
| Backend languages | `.pg-lang` | green | lime |
| Frontend | `.pg-front` | orange | yellow |
| AI and ML | `.pg-ai` | blue | orange |
| Infrastructure | `.pg-infra` | silver | sky |
| Domains and skills | `.pg-domain` | orange | lime |

Medals use the bronze, silver or gold medal colour for `--pa`. An award you hold uses orange. An award you do not hold uses two silver tints.

To add a mark:

1. Draw it on the grid. Pick an object that shows what the subject does. Do not copy a logo or a published pictogram.
2. Add a `<symbol id="pg-ID" viewBox="0 0 96 96">`, where `ID` is the section folder name.
3. Fill the shapes with `var(--pa, currentColor)` and `var(--pb, currentColor)`.
4. For a subject, add the folder name to its group in `SECTION_GROUPS`. The group sets the colours.
5. Check it at 20, 40 and 112px in all modes, next to the other marks.

A pictogram is hidden from screen readers. Always put the name next to it.

## Components

**Pill.** The one main action of a screen: `--text` fill, `--bg` label, weight 600. `.pill.small` is for a main action inside a list. `.pill.soft` has a 10% text tint and is for equal choices, such as confidence. On a phone the main pill of Today and Practice is full width.

**Quiet link.** `.quiet` is for all other actions. It is muted text with no fill or border, and it turns to `--text` on hover. It keeps a 44px target. Offset its 0.75rem side padding with a negative margin if its text must line up with a column.

**Popover and sheet.** Open both through `openPanel()`, or `togglePanel()` for a button that opens and closes one. A panel belongs to its button. It is a popover on a wide screen and a bottom sheet on a phone or in a narrow reader. The helper sets the focus trap, Escape, the tap outside, `aria-expanded`, and `inert` on the page behind a sheet. A sheet follows the finger down. It closes past 40% of its height or on a flick, and its handle is a Close button. The Android Back button closes it through `closeTop()`.

**Rows.** A row is a grid with no box: mark, name, state. The name takes the free space, and each state keeps a fixed column. Space separates rows. The whole row is the button. On hover the name gets an underline or the accent colour.

**Study line.** A subject page is one ordered line of stops on a 2px rule. A stop is an open dot when unread, half filled when part read, and filled with `--read` when read. The next stop has a larger `--next` dot, larger text, a summary and its actions. Other stops open on request.

**Quiz option.** An option is a full-width text row with a number key. It has no border at rest. Hover adds a 12% sky tint. A pick adds a 20% tint and a 2px `--text` ring. After grading, a correct option gets an 18% `--good` tint and a wrong one a 16% `--bad` tint. Both also get an icon and a word, so colour is never the only sign.

**Focus.** `:focus-visible` is a 2px `--accent-text` outline with a 3px offset. If a field draws its own focus line, it can drop the outline.

### Motion

Motion shows where something came from or what changed. Animate `transform`, `opacity` and `clip-path`. Do not animate layout.

| Token | Value | Use |
|---|---|---|
| `--dur-press` | 100ms | Press, to `scale(0.97)` |
| `--dur-fast` | 160ms | Hover, popover fade |
| `--dur-base` | 200ms | Next question, answer fill, toast |
| `--dur-move` | 320ms | Reader pane, subject mark between pages |
| `--ease-out` | `cubic-bezier(0.22, 1, 0.36, 1)` | Parts that enter or leave |
| `--ease-move` | `cubic-bezier(0.77, 0, 0.175, 1)` | Parts that move on the page |
| `--ease-sheet` | `cubic-bezier(0.32, 0.72, 0, 1)` | Reader pane, sheets |
| `--spring` | 404ms, no bounce | Popover scale from 0.96 |

A sheet rises in 320ms and leaves in 200ms. Screens cross-fade in 120ms. Only the milestone text has a bounce.

**The Keyboard Rule.** A key press starts no motion. `app.js` sets `data-input="key"` on `<html>`. Give each new animation a `[data-input="key"]` rule in CSS, or test `noMotion()` in JavaScript.

**The Reduced Motion Rule.** With `prefers-reduced-motion: reduce`, CSS animations and transitions end at once. The CSS rule does not reach JavaScript animation, so test `noMotion()` there too. Content must be complete and readable without the motion.

Put hover styles inside `@media (hover: hover) and (pointer: fine)`. A user must be able to interrupt an animation.

### Reader

These rules are fixed in all modes:

- The ground is opaque `#000000` (`--rd-bg`). The prose is `#ffffff` (`--rd-text`). Nothing tints them.
- The prose uses the system font at 14.5px and 1.65. The user can set 12px to 19px, and a serif font.
- The text column fills the pane by default. The user can set it to 620, 760 or 960px. In full screen the default is 860px.
- Code, tables and diagrams keep their dark colours in light mode.
- Labels and buttons in the text use the UI font in sentence case. They have no border and no fill.
- A table has row lines only. A code name in a cell does not split.
- A code block or table that scrolls sideways shows a light edge until the end.
- The back-to-top button hides on scroll down, with the bars.
- A diagram has no box. It starts at the left edge of the text, in the UI font, on the reader ground.
- A node of a flowchart is a picture with a white name under it or at its right side. It has no box. The picture is a scene from `scripts/diagrams/scenes.js`, a Phosphor duotone icon or a product logo, in the colour of the node.
- The hues are blue `#5fb2f5`, green `#58c987`, orange `#ff9550`, gold `#ffc94d`, purple `#a18cff`, red `#ff6f91` and teal `#54cfc4`. A node without a colour uses `#a9b8d6`.
- A node without a picture is a small dot. A decision without a picture is a small diamond. A short value, such as `7`, stands inside a circle.
- A name is 15px at weight 560. The lines below it are 13px in `#9aa7bf`.
- A link is a 2px line in `#66748f` with round corners, 1.6px in a sequence diagram. Its arrow head is brighter, `#aab7d0`. Links that part from one node or meet at one node share a line.
- The text of a link is 13px in `#c4cede`. It stands on the line, in a gap of the line. It stands beside the line only when the line has no room. In a sequence diagram it stands above the line.
- Nodes that have the same neighbours stand in the order of the source. Names in one row are at least 16px apart, and texts of links at least 12px.
- A group has a faint fill, `#0b0f17` or `#131a26`, a grey title and no edge.
- A class box and an actor are a dark tint of one hue with a 1px edge. `tint()` in `scripts/diagrams/kit.js` mixes them.
- Chart marks and coloured group titles have the same hues, without a tint. Text inside a bar is `#000000`.
- Diagram text is never under 11px. A drawing that is wider than the column scrolls sideways.
- The pane is `min(58%, 760px)` wide, and the user can drag its edge. It takes the full width on a phone.

A shell change must not touch `.md-body`. The bars around the prose follow the shell rules with `#ffffff` text, `#a0a9ba` muted text and `#262a32` lines. The module list is closed by default. The contents show as a thin rail with one tick for each section. On a phone the bars hide on scroll down.

## Do's and Don'ts

- Do remove first, move second and restyle last.
- Do use the shared parts before you write a style.
- Do check each change in all modes.
- Don't put content in a card, tile, bordered chip or coloured panel.
- Don't add a second filled pill for a lower-rank action.
- Don't add a colour theme besides light, dark and OLED, or a hex value where a token exists.
- Don't use uppercase labels or a small label above a heading.
- Don't use emoji or text symbols as icons. Use `icon("lucide:...")` or `pictogram()`.
- Don't use a gradient as decoration.
- Don't add a caption that explains the interface.
- Don't copy the reader's Markdown ornaments into the shell.
- Don't add a library, a remote font or a remote image. The app works offline.
