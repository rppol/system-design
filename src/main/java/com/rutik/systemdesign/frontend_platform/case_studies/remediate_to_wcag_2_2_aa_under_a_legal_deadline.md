# Remediate to WCAG 2.2 AA Under a Legal Deadline

> An accessibility audit is a list. A remediation plan is a sequence with a date at the end. The
> engineering work is to turn 41 findings into the order that removes the most harm, and the most
> legal exposure, before the date arrives, with a claim at the end that is true.

> **Version anchor (2026-12-06).** **WCAG 2.2** (W3C Recommendation, 2023-10-05) adds nine
> success criteria, six of them at Level A or AA, and removes 4.1.1 Parsing. **ADA Title II**: the
> 2024 rule adopts WCAG 2.1 AA, and a DOJ interim final rule of 2026-04-20 moved compliance to
> **2027-04-26** for public entities of 50,000 or more people and to **2028-04-26** for smaller
> entities and special districts. The **European Accessibility Act** has applied to consumer
> e-commerce and ticketing services since 2025-06-28 through EN 301 549 v3.2.1, which maps to WCAG
> 2.1 AA. **axe-core 4.14.1** ships exactly one WCAG 2.2 A/AA rule, `target-size`, and it is
> disabled by default. **VPAT 2.5Rev** (April 2025) has WCAG, 508, EU and INT editions. The vendor,
> its customers, the audit and every measured delta below are an **illustrative composite**. Every
> regulation, ruling, tool behavior and survey figure is real and sourced in §6.

**Key insight:** The deadline is fixed and the team is fixed, so the plan is a scheduling problem
with three inputs per finding: does it block a user from finishing a task, is it in the standard
that the law cites, and how many places does one fix reach. Sort by those and 41 findings
collapse into 13 root causes, 8 of which live in shared code. Then hold the ground you take:
an axe ratchet in CI that only lets the baseline shrink, and a screen-reader protocol for the part
that no tool can see. The last artifact, the ACR, must say "Partially Supports" wherever that is
the truth, because an overclaim converts an accessibility gap into a misrepresentation.

---

## Intuition

Think of a hospital emergency department on a night with 41 patients. Nobody treats them in the
order they arrived, or by how loudly they complain. Triage sorts by who will be harmed first, and
it notices when 7 patients have the same food poisoning from one kitchen, so it fixes the kitchen.
An accessibility audit arrives in criterion order, sorted by WCAG number, and with automated
"impact" labels. Neither order is the order of harm.

The page-level fix of one component, the
[accessibility module](../accessibility_and_wcag/accessibility_and_wcag.md) §14 checkout, is the
unit of work here. This study is the program around 41 of them:

1. **Triage against the date.** Score each finding on harm, legal exposure and reach, then
   schedule by capacity, so the work that removes a blocker on a critical journey ships first.
2. **Fix the root cause in the shared component.** 8 of 13 root causes are in the design system
   or the app shell.
   One fix there closes findings on every page that uses the component.
3. **Hold the ground.** An axe baseline in CI that can only shrink, and a manual screen-reader
   protocol on the 9 journeys, run before each release that touches them.
4. **Tell the truth in the ACR.** List what fails in the conformance report. Put fix dates in the cover letter.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    audit(["Audit<br/>41 findings"]) --> cluster(["Root causes<br/>13, 8 in shared<br/>code"])
    cluster --> score(["Triage score<br/>harm, law,<br/>reach, cost"])
    score --> waves(["Waves<br/>by capacity"])
    waves --> hold(["Hold<br/>axe ratchet +<br/>SR protocol"])
    hold --> reaudit(["Re-audit"])
    reaudit --> acr(["ACR<br/>true claim"])
    reaudit -.->|"new finding"| cluster

    class audit io
    class cluster mathOp
    class score base
    class waves train
    class hold req
    class reaudit io
    class acr frozen
```

---

## 1. Requirements Clarification

**Questions to ask, and the answers this design commits to:**

- *What is the product, and who is the customer?* A booking platform for recreation classes,
  facility rentals and event tickets. 140 US city and county governments license it, and 30 EU
  cultural venues sell tickets through it. Residents and visitors use it to book.
- *Which law, which standard, which date?* The three largest US customers are cities of more than
  50,000 people. Title II covers web content that a public entity provides through a contractor,
  so their 2027-04-26 date becomes the vendor's date by contract amendment. The amendments ask
  for WCAG 2.1 AA conformance and an ACR. Their procurement renewals ask for the ACR against WCAG
  2.2 AA. EU venues sell to consumers, so the EAA applies. A demand letter under ADA Title III,
  from a blind resident who could not book a pool lane, arrived the same month.
- *What date does engineering work to?* The ACR goes to customers on 2027-02-01, which gives them
  12 weeks before their own date. The audit landed 26 weeks before that.
- *Which standard do we build to?* WCAG 2.2 AA. It meets 2.1 AA for Title II and EN 301 549, and
  the renewals ask for it. Findings under the six criteria new in 2.2 rank below 2.1 findings of
  equal harm, because 2.1 is what the law cites.
- *Is "conformant by the date" the goal?* No team can promise zero defects in a live product. The
  goal is no known Level A or AA failure on the 9 critical journeys, a documented plan for the
  rest, and an ACR that says exactly that.
- *Is an overlay an option?* No. §4.7 and §6 give the reasons, including an FTC order.

**Functional requirements:**

- A triage model that scores every finding and produces a schedule that fits team capacity.
- Root-cause fixes in the design system for every finding that a shared component causes.
- An automated axe run in CI, per template and state, that fails on any violation not in a
  committed baseline, and fails if the baseline holds an entry that no longer occurs.
- A written screen-reader test protocol for the 9 critical journeys across NVDA, JAWS and
  VoiceOver, with pass criteria and a defect template.
- An external re-audit 6 weeks before the ACR date, and an ACR in the VPAT 2.5Rev INT edition.

**Non-functional requirements:**

- Every critical journey completable by keyboard alone and by each screen-reader pairing in the
  matrix, measured by scripted runs.
- axe run per pull request under 6 minutes wall time, sharded.
- Zero new axe violations merged after the ratchet ships.
- Feature work continues at 40% of team capacity. Remediation takes 60%, not 100%, because a
  frozen roadmap for 26 weeks loses the customers the ACR is for.

**Explicitly out of scope:**

- The accessibility tree, name computation and per-criterion mechanics, owned by
  [accessibility and WCAG](../accessibility_and_wcag/accessibility_and_wcag.md). This study
  applies them.
- Playwright configuration, sharding and flake handling, owned by
  [frontend testing and CI](../frontend_testing_and_ci/frontend_testing_and_ci.md).
- Passkey ceremony details for 3.3.8, owned by
  [auth in the browser](../auth_in_the_browser/auth_in_the_browser.md).
- Legal advice. Counsel decides what the ACR may claim and how to answer the demand letter.
  Engineering supplies evidence.

---

## 2. Scale Estimation

### Surface

| Quantity | Result |
|----------|--------|
| Indexed URLs | 2,400 |
| Page templates | 38 |
| Design-system components in use | 64 |
| Critical journeys (sign in, create account, search, book a class, rent a facility, pick a seat, pay, manage or cancel, contact help) | 9 |
| Templates the 9 journeys touch | 17 |
| Component states that matter for testing (open menu, error, modal, expired hold) | 112 |

### The audit

The external audit tested 17 templates against WCAG 2.2 AA with manual testing, keyboard testing,
NVDA and VoiceOver. It reported 41 findings covering 312 occurrences.

| Group | Findings | Occurrences |
|-------|----------|-------------|
| Level A, in WCAG 2.1 | 20 | 151 |
| Level AA, in WCAG 2.1 | 10 | 108 |
| Level AA or A, new in 2.2 | 11 | 53 |
| Block a critical journey for at least one user group | 12 | 64 |
| Flagged by axe on the same pages | 14 | 197 |

Two numbers drive the plan. Only 12 findings block a journey, and those are the harm. Only 14 of
41 (34%) are visible to axe, so the CI ratchet protects one third of the work and the
screen-reader protocol protects the rest.

### Capacity

| Quantity | Arithmetic | Result |
|----------|-----------|--------|
| Front-end engineers | given | 6 |
| Weeks to the ACR date | given | 26 |
| Remediation share | given | 60% |
| Engineer-days available | 6 x 26 x 5 x 0.6 | 468 |
| Re-audit fix buffer, last 6 weeks | 6 x 6 x 5 x 0.6 | 108 |
| Engineer-days for planned fixes | 468 - 108 | 360 |
| Estimated cost of all 13 root causes (§4.2) | sum of estimates | 286 |
| Slack against planned fixes | 360 - 286 | 74 (21%) |

21% slack is thin for estimates made before anyone opened the code. Historically, accessibility
estimates on custom widgets run over by 30 to 50%, and the combobox alone is 45 days. So the
schedule puts the largest-variance item first, where an overrun still has 20 weeks to absorb it.

### Manual testing cost

| Quantity | Arithmetic | Result |
|----------|-----------|--------|
| Screen-reader pairings in the matrix | §4.4 | 5 |
| Journeys | given | 9 |
| Minutes per journey per pairing, scripted | measured on a pilot | 35 |
| One full pass | 5 x 9 x 35 / 60 | 26 h |
| Full passes before the ACR | baseline, mid-program, pre-re-audit, post-re-audit | 4 |
| Targeted passes, per release touching a journey | 2 pairings x 1 journey x 35 min | 1.2 h |

### CI cost

| Quantity | Arithmetic | Result |
|----------|-----------|--------|
| Template-state pairs scanned | 38 templates x 3 states, average | 114 |
| axe analyze time, average | measured | 4.2 s |
| Page load and state setup, average | measured | 6.5 s |
| Serial wall time | 114 x 10.7 s | 20.3 min |
| Wall time on 4 shards | 20.3 / 4 | 5.1 min |

---

## 3. High-Level Architecture

The "architecture" here is a program, with three systems that run inside the existing engineering
process: the triage model, the CI ratchet, and the manual protocol.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph PLAN["Triage"]
        f("findings.json<br/>41 rows")
        rc("Root-cause<br/>map")
        tri("triage.ts<br/>score + waves")
    end

    subgraph BUILD["Delivery"]
        ds("Design system<br/>fixes")
        pg("Page fixes")
        ci{"axe ratchet<br/>per PR"}
    end

    subgraph VERIFY["Evidence"]
        sr("SR protocol<br/>5 pairings")
        ext("External<br/>re-audit")
        acr("ACR<br/>VPAT 2.5Rev INT")
    end

    f --> rc --> tri
    tri --> ds
    tri --> pg
    ds --> ci
    pg --> ci
    ci --> sr
    sr --> ext --> acr
    ext -.->|"new findings"| f
    ci -.->|"new violation<br/>blocks merge"| pg

    class f,rc io
    class tri base
    class ds,pg train
    class ci mathOp
    class sr req
    class ext io
    class acr frozen
```

### The schedule

```mermaid
gantt
    title 26 weeks to the ACR
    dateFormat YYYY-MM-DD
    axisFormat %b %d
    section Wave 1, blockers
    Dropdown combobox rebuild      :w1a, 2026-08-03, 8w
    Seat map keyboard and list     :w1b, 2026-08-03, 7w
    Login paste, OTP, CAPTCHA      :w1c, 2026-08-17, 4w
    Seat hold timeout warning      :w1d, 2026-09-14, 2w
    section Wave 2, cited in 2.1
    Focus ring tokens              :w2a, 2026-09-28, 2w
    Contrast tokens                :w2b, 2026-09-28, 2w
    Route focus, titles, headings  :w2c, 2026-10-12, 4w
    Form errors announced          :w2d, 2026-10-05, 5w
    Reflow and PDF tickets         :w2e, 2026-10-05, 6w
    section Wave 3, new in 2.2
    Focus not obscured             :w3a, 2026-11-16, 2w
    Consistent help slot           :w3b, 2026-11-16, 1w
    Target size                    :w3c, 2026-11-16, 3w
    Redundant entry                :w3d, 2026-11-23, 3w
    section Evidence
    Axe ratchet live               :milestone, 2026-08-24, 0d
    SR pass mid-program            :2026-10-26, 1w
    External re-audit              :2026-12-14, 2w
    Fix buffer                     :2026-12-14, 6w
    ACR to customers               :milestone, 2027-02-01, 0d
```

Wave 1 holds the four root causes that block a journey. They cover 14 findings, and the audit counts
12 of those as blockers. Wave 1 starts on day one and runs in parallel across the team. Wave 2 holds the other findings under criteria that WCAG 2.1 already had, which the law
cites. Wave 3 holds four criteria added in WCAG 2.2. Wave 1 covers the other two, 2.5.7 and 3.3.8. Close all six before the re-audit. The ratchet goes
live in week 4, after the baseline is recorded, so no fix in Wave 1 can be undone by a later
merge.

### Component inventory

| Component | Owns | Fails how |
|-----------|------|-----------|
| `findings.json` | one row per audit finding, with criterion, templates, journey impact, root cause | drifts from the audit tracker, so it is the tracker's export, never a copy |
| `triage.ts` | score, wave assignment, capacity check | a model nobody trusts, so every weight is written next to its reason |
| axe ratchet | merge gate on new automated violations | a baseline that grows, so stale or new entries both fail |
| SR protocol | manual evidence for the 66% axe cannot see | skipped under release pressure, so it gates the journeys it covers |
| External re-audit | independent check before the claim | late findings, so it lands 6 weeks before the ACR date |
| ACR | the claim per criterion | an overclaim, so counsel reviews every "Supports" |

---

## 4. Component Deep Dives

### 4.1 Triage: blockers first, then the cited standard, then reach per day

The audit arrives sorted by WCAG criterion number. The backlog tool sorts it again by axe impact
and occurrence count. Both orders are wrong for a deadline.

```ts
// BROKEN: the order the backlog tool produces.
const rank = { critical: 4, serious: 3, moderate: 2, minor: 1 } as const;
const backlog = [...findings].sort((a, b) =>
  (rank[b.axeImpact ?? "minor"] ?? 0) - (rank[a.axeImpact ?? "minor"] ?? 0) ||
  b.occurrences - a.occurrences);
// Top 5: three contrast findings (91 occurrences) and two missing alt texts.
// The Dropdown combobox, which stops screen-reader users booking anything, is 11th.
// The seat map and the paste-blocked login have no axe impact at all and sort last.
```

Occurrence count measures how often a defect repeats, and axe impact measures how bad one
instance is for a rule axe can test. Neither measures whether a person can finish booking a pool
lane, and 9 of the 12 blockers here are invisible to axe. The fix ranks root causes, not findings,
in three keys applied in order.

```ts
// FIX: triage.ts  (run: npx tsx triage.ts findings.json root-causes.json)
import { readFileSync } from "node:fs";

type Finding = {
  id: string; sc: string; level: "A" | "AA";
  in21: boolean;          // false for the six criteria new in WCAG 2.2
  blocksJourney: boolean; // a user group cannot finish one of the 9 journeys
  rootCause: string;
};
type RootCause = { id: string; days: number; templates: number; shared: boolean };

const findings: Finding[] = JSON.parse(readFileSync(process.argv[2], "utf8"));
const causes: RootCause[] = JSON.parse(readFileSync(process.argv[3], "utf8"));

const ranked = causes.map((c) => {
  const fs = findings.filter((f) => f.rootCause === c.id);
  const blocks = fs.some((f) => f.blocksJourney);
  const cited = fs.some((f) => f.in21);           // WCAG 2.1 is what Title II and EN 301 549 cite
  const reachPerDay = c.templates / c.days;       // one shared fix reaches every template
  return { ...c, findings: fs.length, blocks, cited, reachPerDay };
}).sort((a, b) =>
  Number(b.blocks) - Number(a.blocks) ||          // key 1: harm is a gate, not a weight
  Number(b.cited) - Number(a.cited) ||            // key 2: legal exposure
  b.reachPerDay - a.reachPerDay);                 // key 3: reach per engineer-day

const ENGINEERS = 6, SHARE = 0.6, WEEKS = 20;     // 26 weeks minus the 6-week fix buffer
let capacity = ENGINEERS * SHARE * WEEKS * 5;     // 360 engineer-days
for (const c of ranked) {
  const wave = c.blocks ? 1 : c.cited ? 2 : 3;
  capacity -= c.days;
  console.log(`wave ${wave}  ${c.id.padEnd(22)} ${String(c.findings).padStart(2)} findings  ` +
    `${String(c.days).padStart(3)} d  left ${capacity}`);
  if (capacity < 0) console.log("  ^ over capacity: cut scope, add people, or tell counsel now");
}
```

Harm is a sort key, not a weight, for a reason worth stating in the review. As a weight, a cheap
fix with wide reach outscores an expensive blocker: the focus ring (38 templates, 8 days) beats
the seat map (2 templates, 40 days) by a factor of 95. Every blocker would then wait behind
cosmetic wins, and a blind resident still could not pick a seat. The second key puts criteria that
the law cites ahead of the six new in 2.2 at equal harm. The third key picks, within a wave, the
fix that closes the most templates per engineer-day.

The last line of the loop is the program's most important output. If the plan does not fit, the
team learns it in week 1 and counsel learns it in week 1, not in the week before the ACR.

### 4.2 Root causes: 41 findings, 13 causes, 8 in shared code

| Root cause | Locus | Findings | Criteria | Blocks | Days | Wave |
|------------|-------|----------|----------|--------|------|------|
| `Dropdown` is a `div` combobox | design system | 7 | 4.1.2, 2.1.1, 1.3.1, 2.4.3 | yes | 45 | 1 |
| Seat map is drag and pointer only | page | 3 | 2.1.1, 2.5.7 | yes | 40 | 1 |
| Login blocks paste, text CAPTCHA | page | 3 | 3.3.8, 1.1.1 | yes | 22 | 1 |
| Seat hold expires with no warning | page | 1 | 2.2.1 | yes | 9 | 1 |
| Global `outline: none`, 2:1 ring | design system | 3 | 2.4.7, 1.4.11 | no | 8 | 2 |
| Grey text token #8a8a8a, 3.45:1 | design system | 3 | 1.4.3 | no | 12 | 2 |
| Route change: no focus move, no title | app shell | 5 | 2.4.3, 2.4.2, 1.3.1, 1.1.1 | no | 28 | 2 |
| Errors by colour only, not announced | design system | 6 | 1.4.1, 3.3.1, 3.3.2, 3.3.3, 4.1.3 | no | 34 | 2 |
| PDF tickets, no reflow at 320 px | page | 2 | 1.4.10, 1.4.4 | no | 38 | 2 |
| Sticky header plus cookie bar cover focus | design system | 2 | 2.4.11 | no | 10 | 3 |
| Help link moves between layouts | design system | 1 | 3.2.6 | no | 6 | 3 |
| Targets of 16 to 20 px | design system | 3 | 2.5.8 | no | 18 | 3 |
| Attendee details asked per ticket | page | 2 | 3.3.7 | no | 16 | 3 |
| Total | | 41 | | 12 findings | 286 | |

Eight root causes live in the design system or the app shell and account for 30 of the 41
findings. Those fixes ship once and close findings on every consuming template. That is the
argument the program makes to product management for putting design-system engineers on the work
first: their 161 days close 73% of the findings.

The `Dropdown` row is the template for the hardest kind of fix. The audit found it in three
places (facility type, time slot, ticket quantity) and logged three findings for 4.1.2 alone.
Rebuilding it as a native `<select>` where the options are plain text, and as an APG combobox
with `role="combobox"`, `aria-expanded`, `aria-activedescendant` and a `listbox` where the
options need rich content, closes all 7 findings. A page-level patch with `aria-label` on each
instance would have closed 1.

### 4.3 The six criteria new in 2.2, as they appeared in this product

The [accessibility module](../accessibility_and_wcag/accessibility_and_wcag.md) §4.2 lists the six
as a table. Here each one is a defect in a real flow, with its fix.

**2.4.11 Focus Not Obscured (Minimum), AA.** A focused element must not be entirely hidden by
author content. Tabbing down the class list scrolled the focused "Book" button under the cookie
bar, and on short viewports under the sticky header when tabbing back up.

```css
/* BROKEN */
.site-header { position: sticky; top: 0; block-size: 72px; }
.cookie-bar  { position: fixed; inset-block-end: 0; block-size: 112px; }
/* Focus scrolls to the viewport edge, so the target lands 100% under one of them. */

/* FIX: focus scrolling keeps targets clear of both bars */
html { scroll-padding-block: 80px 120px; }
```

`scroll-padding` changes where the browser scrolls a focused element into view (block-axis
logical properties are covered in [CSS layout and the cascade](../css_layout_and_the_cascade/css_layout_and_the_cascade.md)). The cookie bar
also became dismissible with Escape and stops being fixed after the first choice. The CSS line
took an afternoon. Finding which bars covered which controls on which viewport took four days,
which is why the fix ships with a scripted check (§4.5) that tabs through each journey at
1280 x 600 and asserts the focused element's box intersects the visible area outside both bars.

**2.5.7 Dragging Movements, AA.** Anything done by dragging needs a single-pointer alternative.
The seat map selected a block of seats by dragging a box and panned by dragging the canvas. It
also gave keyboard and screen-reader users nothing (2.1.1). One fix closed both: every seat
became a button that toggles on a single click or tap, the map gained zoom and pan buttons, and a
list view was added for the same data.

```html
<!-- FIX: list view of the same seats, keyboard and screen-reader native -->
<table>
  <caption>Available seats, Section B. 24 of 60 free.</caption>
  <thead><tr><th scope="col">Seat</th><th scope="col">Row</th><th scope="col">Price</th>
    <th scope="col">Select</th></tr></thead>
  <tbody>
    <tr><th scope="row">B-14</th><td>4</td><td>EUR 32</td>
      <td><input type="checkbox" name="seat" value="B-14" aria-label="Select seat B-14, row 4, EUR 32"></td></tr>
  </tbody>
</table>
```

The list view cost more than the drag alternative alone, and it was the cheaper path to 2.1.1,
1.3.1 and 2.5.7 together. Booking telemetry later showed 11% of all seat selections, sighted users
included, going through the list.

**2.5.8 Target Size (Minimum), AA.** Pointer targets must be at least 24 by 24 CSS pixels, or be
spaced so that a 24 px circle centred on each target does not intersect another target or another
target's circle. The calendar had 20 px day cells with a 2 px gap. Centres were 22 px apart, so the
circles overlapped and the spacing exception did not apply.

```css
/* BROKEN: 20 px cells, 2 px gap, centres 22 px apart. Fails. */
.cal-grid { display: grid; grid-template-columns: repeat(7, 20px); gap: 2px; }

/* FIX: 24 px minimum, which also passes without relying on spacing */
.cal-grid { display: grid; grid-template-columns: repeat(7, minmax(24px, 1fr)); gap: 4px; }
.cal-grid button { min-block-size: 24px; min-inline-size: 24px; }
.icon-button { min-block-size: 24px; min-inline-size: 24px; padding: 4px; } /* 16 px glyph */
```

axe tests this criterion with its `target-size` rule, which is off by default and must be
enabled in the run (§4.5). With it on, axe reported all 3 findings. With it off, the CI run was
green on a criterion the audit failed.

**3.2.6 Consistent Help, A.** If a help mechanism repeats across pages, it must appear in the same
order relative to other content. Booking pages had "Help" in the header, account pages in the
footer, and checkout had only a chat bubble. The fix moved help into the layout component as one
slot, so no page template can place it.

```html
<!-- FIX: every layout renders the same slot in the same order: nav, help, account -->
<header class="site-header">
  <nav aria-label="Main">...</nav>
  <a class="help-link" href="/help">Help and contact</a>
  <a href="/account">My bookings</a>
</header>
```

"Same relative order" is not "same pixel position". A layout may move the header into a menu on
mobile, as long as help keeps its place in the sequence.

**3.3.7 Redundant Entry, A.** Information the user already entered in the same process must be
auto-filled or available to select. Buying 4 tickets asked for name and email 4 times, and the
billing step asked again for the purchaser's address.

```html
<!-- FIX: copy-forward, still editable, one choice per attendee -->
<fieldset>
  <legend>Attendee 2</legend>
  <label><input type="checkbox" name="att2-same" checked> Same as purchaser (Dana Ruiz)</label>
  <label>Name <input name="att2-name" autocomplete="name" value="Dana Ruiz"></label>
  <label>Email <input name="att2-email" type="email" autocomplete="email" value="dana@example.org"></label>
</fieldset>
```

The criterion has exceptions for re-entry that is essential, that is required for security, or
where the earlier value is no longer valid. A password confirmation field at sign-up falls under
the security exception. Re-asking for an address does not.

**3.3.8 Accessible Authentication (Minimum), AA.** No step of authentication may require a
cognitive function test, such as remembering or transcribing, unless there is an alternative or a
mechanism that helps. The login blocked paste in the password and one-time-code fields, which
defeats password managers, and showed a distorted-text CAPTCHA, which is a transcription test.

```html
<!-- BROKEN -->
<input type="password" name="pw" onpaste="return false">
<input name="otp" onpaste="return false" maxlength="6">
<img src="/captcha.png"> <input name="captcha">  <!-- type the distorted characters -->

<!-- FIX -->
<input type="password" name="pw" autocomplete="current-password">
<input name="otp" inputmode="numeric" autocomplete="one-time-code" maxlength="6">
<!-- CAPTCHA replaced by a server-side risk score. Passkey sign-in offered first. -->
<button type="button" id="passkey">Sign in with a passkey</button>
```

At AA the criterion has an exception for object recognition ("select every image with a bus")
and for recognizing content the user supplied. A text-transcription CAPTCHA has no such
exception. So the image-grid CAPTCHA the security team proposed as the replacement would have
passed 3.3.8 and failed 3.3.9 at AAA, and it would still have been a barrier to blind users
without an audio alternative. The team removed the CAPTCHA. Passkeys remove the memory test
altogether (see [auth in the browser](../auth_in_the_browser/auth_in_the_browser.md)).

### 4.4 The screen-reader test protocol

Three screen readers matter, and testing one is not testing the others. WebAIM's Screen Reader
User Survey #11 reports JAWS as the primary desktop reader for 55.0% of respondents, NVDA for
32.9% and VoiceOver for 6.5%, and 70.3% use more than one desktop reader.

| Pairing | Why it is in the matrix |
|---------|------------------------|
| JAWS + Chrome, Windows | most common primary desktop reader |
| NVDA + Chrome, Windows | second most common, free, used by most testers |
| NVDA + Firefox, Windows | different accessibility API code path than Chrome |
| VoiceOver + Safari, macOS | the only supported macOS pairing |
| VoiceOver + Safari, iOS | the dominant mobile reader, touch gestures instead of keys |

**Protocol for each journey.** The tester follows a written script with numbered steps and an
expected announcement for each, for example: "Tab to the time-slot control. Expect: 'Time slot,
combo box, collapsed, 9:00'. Press Alt+Down. Expect: list opens, '9:00, 1 of 12'." A step passes
when:

1. Focus lands where the script says, and the name, role and state are announced.
2. Every change the user causes is announced, including errors and the seat-hold countdown at
   2 minutes and 30 seconds.
3. The tester completes the step with the reader's normal commands, without switching to a mode
   the script did not call for, and without sighted help.
4. The journey ends in the correct state, verified in the admin view.

**Defect template.** Pairing and versions, journey and step, what was announced (copied from the
reader's speech viewer), what was expected, the criterion, and whether it blocks the journey. The
speech-viewer text is the evidence a developer can act on. "It didn't read right" is not.

**Cadence.** Four full passes of 26 hours (§2). Between them, any pull request that touches a
journey component triggers a targeted pass on NVDA + Chrome and VoiceOver + iOS for that journey,
about 1.2 hours, owned by the a11y specialist. The protocol found 6 defects that the audit had
missed, 4 of them JAWS-only: JAWS announced the combobox as "edit" until `aria-expanded` was set
on the input rather than on its wrapper.

### 4.5 The axe ratchet: a gate that only lets the baseline shrink

On the day the program started, the 38 templates had 197 axe-flagged occurrences across 14
findings. A strict gate fails every build from day one.

```ts
// BROKEN: a gate the team switches off within a week.
test("no accessibility violations", async ({ page }) => {
  await page.goto("/classes");
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations).toEqual([]);   // red on 38 of 38 templates
});
// Week 2: test.skip(...) "until remediation is done". Nothing guards Wave 1 fixes.
```

The ratchet records the current counts as a committed baseline, then fails on any rise and on
any fall that the baseline does not record. A fixed violation therefore forces someone to lower
the number in the same pull request, and the baseline can only go down.

```ts
// FIX: a11y.ratchet.spec.ts  (Playwright Test, @axe-core/playwright, axe-core 4.14)
import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { readFileSync } from "node:fs";
import { states } from "./a11y-states";  // [{ template, name, url, setup?: (page) => Promise<void> }]

// Key: template|state|rule -> node count. Counts survive selector churn, CSS paths do not.
const baseline: Record<string, number> = JSON.parse(readFileSync("a11y-baseline.json", "utf8"));

for (const st of states) {
  test(`axe ${st.template} ${st.name}`, async ({ page }) => {
    await page.goto(st.url);
    await st.setup?.(page);                       // open the menu, submit empty, expire the hold
    const { violations } = await new AxeBuilder({ page })
      .options({
        runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] },
        rules: { "target-size": { enabled: true } },   // the one 2.2 AA rule, off by default
      })
      .analyze();

    const prefix = `${st.template}|${st.name}|`;
    const now = new Map<string, number>();
    for (const v of violations) now.set(prefix + v.id, (now.get(prefix + v.id) ?? 0) + v.nodes.length);
    const keys = new Set([...now.keys(), ...Object.keys(baseline).filter((k) => k.startsWith(prefix))]);

    const rose: string[] = [], fell: string[] = [];
    for (const k of keys) {
      const was = baseline[k] ?? 0, is = now.get(k) ?? 0;
      if (is > was) rose.push(`${k}: ${was} -> ${is}`);
      if (is < was) fell.push(`${k}: ${was} -> ${is}`);
    }
    expect(rose, "new accessibility violations").toEqual([]);
    expect(fell, "fixed, lower these counts in a11y-baseline.json").toEqual([]);
  });
}
```

Three choices in that file matter more than its length suggests:

- **`options()` sets everything.** In `@axe-core/playwright`, `options()` overrides `withTags()`,
  so tags and the `target-size` enable go in one object. Split across both calls, the tags would
  be dropped.
- **States, not URLs.** A page with an unopened menu and no submitted form hides most of its
  defects. `a11y-states.ts` lists 114 template-state pairs, each with a `setup` that puts the page
  in the state an audit would test.
- **Counts per rule, not selectors.** A selector-keyed baseline breaks on every markup refactor
  and teaches the team to regenerate it blindly. A count per template, state and rule changes only
  when the number of violations changes.

The ratchet protects the 34% of the work that axe can see. It went live in week 4 and blocked 9
pull requests in the program, 6 of them feature work that added a new unlabelled control.

### 4.6 What no tool sees

The UK Government Digital Service built a test page with 143 known barriers and ran 10 automated
tools against it in 2017. 42 barriers (29%) were missed by every tool combined. The best single
tool found 37% when only errors and warnings counted, or 41% including prompts for manual
inspection. Deque's 2021 study of first-time audits across more than 13,000 pages reports that
axe found 57% of issues by volume, a figure that counts each occurrence of a repeated defect.
Both can be true: repeated, simple defects such as contrast and alt text dominate counts, and the
defects that block journeys are mostly the ones tools cannot judge.

This program matched the pattern. axe saw 14 of 41 findings, and 3 of the 12 blockers.

| What axe could not judge here | Why a tool cannot | Who catches it |
|-------------------------------|-------------------|----------------|
| Combobox announced as "edit" in JAWS only | correct ARIA in the DOM, wrong behavior in one reader | SR protocol |
| Seat map usable only by drag | a canvas with pointer handlers has no rule to fail | keyboard walk |
| Focus order jumping from step 2 to the footer | DOM order is valid, the sequence is wrong | keyboard walk |
| Error announced before the field it describes | timing of a live region | SR protocol |
| Alt text that exists and is wrong ("image123") | presence is testable, meaning is not | manual review |
| Seat hold expiring with no warning | a timer is behavior, not markup | scripted journey |
| Help moving between layouts | needs a comparison across pages | audit checklist |
| Paste blocked on the OTP field | an event handler, not an attribute | audit checklist |

### 4.7 The ACR, and why the claim must be true

The deliverable is an Accessibility Conformance Report written on the VPAT 2.5Rev template. The
INT edition covers Revised Section 508, EN 301 549 and WCAG 2.2 AA in one document, which fits a
vendor selling to US governments and EU venues. Each criterion gets one of the template's terms
(Supports, Partially Supports, Does Not Support, Not Applicable) and a remarks cell.

| Criterion | Conformance level | Remarks |
|-----------|-------------------|---------|
| 2.1.1 Keyboard | Supports | All functions on the 9 booking journeys operate by keyboard, including seat selection through the list view. |
| 1.4.10 Reflow | Partially Supports | HTML pages reflow at 320 CSS px. Downloadable PDF tickets do not. The HTML ticket view at `/tickets/{id}` carries the same content and reflows. |
| 2.5.8 Target Size (Minimum) | Supports | Interactive targets are at least 24 by 24 CSS px. |
| 3.3.8 Accessible Authentication (Minimum) | Supports | Password and one-time-code fields accept paste and password managers. Passkey sign-in is offered. No CAPTCHA. |

Rules the team held to, with counsel:

1. **"Supports" only with evidence.** A passing re-audit result, the ratchet count at zero for
   that criterion's rules, and an SR protocol pass on the journeys it affects.
2. **"Partially Supports" names the exception and the alternative.** The PDF row says what fails
   and where the accessible equivalent is. A vague remark is worse than an honest gap.
3. **No date promises in the ACR body.** Fix dates go in the cover letter to customers, which
   can change without reissuing the report.
4. **Version and date the report** against a product release, so a later regression does not make
   an old report false.

**Overlays.** In the second month a sales director forwarded an overlay vendor's offer to "make the
site compliant in 48 hours". In April 2025 the FTC finalized an order requiring accessiBe to pay
$1 million and barring it from claiming that its automated products can make any website
WCAG-conformant without evidence. An overlay injects script that patches the DOM at runtime. It
cannot fix a canvas seat map or a JAWS-specific combobox defect, and it adds a third-party script
to every page, with the costs and risks set out in
[governing third-party scripts](govern_the_third_party_scripts_on_a_commercial_site.md) and
[browser security](../browser_security_and_the_client_threat_model/browser_security_and_the_client_threat_model.md). The program's answer was the root-cause table in §4.2.

---

## 5. Design Decisions & Tradeoffs

### 5.1 Ordering strategies

| Order | First fixes ship | Blockers closed by week 8 | Failure mode |
|-------|------------------|---------------------------|--------------|
| WCAG criterion number | 1.1.1 alt text | 2 of 12 | follows the document, not the user |
| axe impact, then occurrences | contrast tokens | 3 of 12 | invisible blockers sort last |
| Cheapest first | focus ring, help slot | 1 of 12 | high finding velocity, users still blocked |
| Blockers, then cited standard, then reach per day | combobox, seat map, login | 10 of 12 | needs a capacity check, or the tail slips |

### 5.2 Fix locus

| | Fix in the shared component | Patch each page |
|---|---|---|
| Findings closed per fix | every consuming template | one |
| Lead time | longer, needs a design-system release | short |
| Regression risk | one change across the product, so test it once, widely | many small changes, each tested lightly |
| Verdict | default for anything the audit found in 2 or more places | only for a one-off page or a fix needed this week |

### 5.3 What to claim, 2.1 AA or 2.2 AA

| | Claim 2.1 AA | Claim 2.2 AA |
|---|---|---|
| Meets Title II and EN 301 549 v3.2.1 | yes | yes, 2.2 AA meets 2.1 AA |
| Meets the procurement renewals | no | yes |
| Extra work here | none | the 11 findings in Wave 3, 50 days |
| Risk | losing renewals to a competitor's 2.2 ACR | a "Partially Supports" row on a new criterion |

The program targeted 2.2 and ordered 2.1 first, so a slip in Wave 3 would cost the procurement
claim, never the legal one.

### 5.4 Who checks

| Check | Strength | Weakness | Used for |
|-------|----------|----------|----------|
| axe ratchet in CI | every pull request, zero marginal cost | sees 34% of findings here | holding fixed ground |
| Internal SR protocol | catches reader-specific defects | tester skill varies, slow | journeys, each release |
| External audit | independent, credible to customers and counsel | expensive, a point in time | baseline and pre-ACR |
| Disabled user testing | finds what experts miss | needs recruiting and paid sessions | 2 sessions on the booking journey |

---

## 6. Real-World Implementations

**The DOJ Title II rule and its extension.** The 2024 ADA Title II rule adopts WCAG 2.1 AA for state and local government web content and mobile apps, including content they provide through contractors. On 2026-04-20 the Department of Justice published an interim final rule, effective at once and four days before the first deadline, moving the compliance date from 2026-04-24 to 2027-04-26 for entities of 50,000 or more people, and from 2027-04-26 to 2028-04-26 for smaller entities and special districts. DOJ said it anticipates implementing the rule at the new dates, and the National Federation of the Blind called for the delay to be reversed. For a vendor, the consequence is the one in §1: the customer's date arrives through a contract amendment.

**Carrefour France and the EAA in court.** On 2026-06-04 the Tribunal judiciaire de Caen ordered Carrefour France to make its online commerce services fully accessible within six months, with a penalty for each day of delay. Carrefour had estimated that it met 71% of the accessibility criteria, and the judge stated that the e-commerce site "cannot just be somewhat accessible, it must be totally accessible." The case followed formal notices from the disability associations apiDV and Droit Pluriel in July 2025. A 71% claim was not a defense, which is the argument for an ACR that names each gap instead of reporting a percentage.

**Robles v. Domino's.** A blind customer sued because he could not order through Domino's website and app with a screen reader. The Ninth Circuit held on 2019-01-15 that the ADA applied, the Supreme Court denied certiorari on 2019-10-07, the district court found on remand that the website was not fully accessible, and the parties settled in June 2022 after six years. It remains the case counsel cites when a business argues that the absence of a federal web standard for private businesses is a defense.

**Title III filing volume.** Seyfarth Shaw counted 3,117 ADA Title III website accessibility lawsuits in US federal courts in 2025, up 27% from 2,452 in 2024, with New York (1,021) and Florida (961) leading. Website cases were 36% of the 8,667 Title III federal filings that year. State-court filings, which Seyfarth notes are significant, are not in those numbers. A demand letter like the one in §1 is the common entry point.

**The FTC and accessiBe.** In April 2025 the FTC approved a final order requiring accessiBe to pay $1 million over claims that its AI overlay could make websites WCAG-compliant, and barring it from claiming that its automated products can make any website conformant or keep it conformant without evidence. §4.7 is how that fact shortens a meeting.

**The WebAIM Million, 2026.** WebAIM's automated scan of the top one million home pages found detectable WCAG 2 failures on 95.9% of them, up from 94.8% in 2025, with an average of 56.1 errors per page. Low-contrast text appeared on 83.9% of pages, and the same six error types have led the list for seven years. These are automated detections only, so the real failure rate is higher.

**GDS and Deque on automation.** The GDS 2017 test of 10 tools against 143 barriers found 29% missed by all tools combined and at most 41% found by any one. Deque's 2021 report on more than 13,000 audited pages credits axe with 57% of issues by volume. §4.6 explains why both numbers hold and which one predicts your blockers.

**WebAIM Screen Reader Survey #11.** JAWS is the primary desktop reader for 55.0% of respondents, NVDA for 32.9% and VoiceOver for 6.5%, and 70.3% use more than one. That distribution is why §4.4 tests three readers, and why the JAWS-only combobox defect would have reached the largest group of respondents had the protocol tested NVDA alone.

---

## 7. Technologies & Tools

| Tool | Role here | Note |
|------|-----------|------|
| axe-core | rule engine in the CI ratchet | 4.14.1, `target-size` must be enabled explicitly |
| @axe-core/playwright | runs axe in a real browser per state | `options()` overrides `withTags()` |
| Playwright | states, keyboard walks, focus-obscured check | scripted Tab paths per journey |
| NVDA | screen reader, Windows | free, speech viewer for evidence |
| JAWS | screen reader, Windows | most common primary desktop reader |
| VoiceOver | screen reader, macOS and iOS | Safari pairing only |
| Accessibility Insights for Web | guided manual assessment | tab-stop visualizer for focus order |
| VPAT 2.5Rev INT | ACR template | 508, EN 301 549 and WCAG 2.2 in one report |
| Colour contrast analyser | token audit | checks the token pairs, not page by page |

---

## 8. Operational Playbook

### Weekly cadence

1. Monday: burn-down of findings by wave and of blockers open, shared with counsel and the three
   customers' accessibility contacts.
2. Wednesday: triage of new findings from the SR protocol and the ratchet, scored by `triage.ts`.
3. Friday: demo of fixed journeys with a screen reader running, recorded, to the whole team.

### Definition of done for a finding

1. The fix is merged, and the ratchet count for its rules dropped in the same pull request.
2. The a11y specialist re-tested the original occurrences with the pairing that found it.
3. A targeted SR pass ran on every journey the component touches.
4. The finding is closed in the tracker with the evidence attached: speech-viewer text or a
   keyboard-walk recording.

### Regression handling

- A ratchet failure blocks the merge. The author fixes it or opens an exception with an end date
  signed by the a11y specialist.
- A regression found in production on a critical journey is a P2 incident, the same severity as a
  payment bug, because for the affected users it is one.
- Any change to the sticky header, cookie bar or a layout re-runs the focus-obscured and help-slot
  checks. Marketing changes those bars more often than engineering does.

### Runbook: re-audit finds a new blocker 6 weeks out

1. Score it. If it blocks a journey, it preempts everything in the buffer.
2. If the fix cannot ship before the ACR date, the ACR row says "Partially Supports" with the
   workaround, and the cover letter gives the date. Counsel signs both.
3. Do not ship a runtime patch through a tag manager to make the re-audit pass. It hides the
   defect from the next audit and from your own ratchet.

### The day after the deadline

The ACR is a snapshot. Keep the ratchet, keep the targeted SR passes, and schedule an external
audit every 12 months and after any redesign of a critical journey. Put an accessibility line in
every ticket's acceptance criteria next to the browser matrix. The program's cost was 286
engineer-days. Letting the product drift back into the same state would cost it again.

---

## 9. Common Pitfalls & War Stories

### 9.1 Six weeks on contrast while booking stayed blocked

A first plan, ordered by axe impact, spent its first six weeks on contrast tokens and alt text.
Finding velocity was excellent, 14 closed. The demand letter's complaint, a resident who could
not book a pool lane, was still true at week six. **Impact:** re-planning with blockers first
closed 10 of 12 blockers by week 8 instead of 3, and the seat map, the longest item, started on
day one of the new plan instead of in week 19.

### 9.2 A green CI run on a criterion the audit failed

The first ratchet used the default axe rule set. `target-size` is disabled by default, so 3 Target
Size findings had no rule running at all, and the dashboard showed 2.5.8 as clean. **Impact:**
enabling the rule added 41 occurrences to the baseline on day one. The lesson generalizes: a
green run means "no enabled rule failed", and you have to know which rules are enabled.

### 9.3 The JAWS-only combobox

The rebuilt `Dropdown` passed axe, passed NVDA and passed VoiceOver. JAWS announced it as "edit"
with no expanded state, because `aria-expanded` sat on a wrapper `div` rather than on the element
with `role="combobox"`. **Impact:** found by the protocol in week 7, two days to fix. Had the
matrix held only NVDA, the defect would have reached JAWS users, the primary desktop reader of
55.0% of WebAIM survey respondents.

### 9.4 The cookie bar came back

Wave 3 fixed 2.4.11 in November. In January, marketing shipped a taller consent banner for a new
market, 168 px, through the CMP's settings with no code change. The `scroll-padding` value no
longer cleared it. **Impact:** the scripted focus-obscured check caught it in the nightly run, 1
day after release, because the check measures the bars at runtime instead of trusting a constant.
The fix replaced the fixed value with a custom property that the banner sets from its measured
height.

### 9.5 An ACR that said "Supports" for reflow

A draft ACR marked 1.4.10 as Supports because every HTML page reflowed. The PDF tickets did not.
Counsel caught it in review. **Impact:** the row became "Partially Supports" with the HTML ticket
view as the alternative. Two customers asked about the row, and both accepted the answer. An
overclaim discovered by a customer's own tester would have put every other row in doubt.

### 9.6 Results at the ACR date

| Metric | Audit | ACR date |
|--------|-------|----------|
| Open findings, Level A and AA | 41 | 1 (PDF reflow, with alternative) |
| Journeys completable by keyboard | 4 of 9 | 9 of 9 |
| Journeys completable in all 5 SR pairings | 2 of 9 | 9 of 9 |
| axe-flagged occurrences on 38 templates | 197 (238 with `target-size`) | 0 |
| Median time to book a class, NVDA + Chrome, 5 participants | not completable | 3 min 40 s |
| ACR rows Supports, of 55 A and AA criteria | not issued | 47, plus 7 Not Applicable and 1 Partially Supports |
| Customer renewals that required a 2.2 ACR | at risk: 3 | renewed: 3 |

---

## 10. Capacity Planning

| Item | Arithmetic | Result |
|------|-----------|--------|
| Remediation engineering | sum of root-cause estimates | 286 engineer-days |
| Actual, after overruns | combobox +12, seat map +9, PDF +6 | 313 engineer-days |
| Buffer used | 313 - 286 of 74 slack plus 108 buffer | 27 of 182 days |
| SR protocol, full passes | 4 x 26 h | 104 h |
| SR protocol, targeted passes | 61 pull requests x 1.2 h | 73 h |
| External audit and re-audit | auditor time, 2 engagements | 2 x 10 auditor-days |
| CI axe ratchet | 5.1 min per PR x 460 PRs | 39 h of runner time |

Two numbers shaped the staffing decision. The SR protocol needed 177 hours over 26 weeks, which is
a part-time specialist, not a task to share among developers who use a screen reader once a
quarter. And the overrun of 27 days fit only because the plan held 74 days of slack plus a 6-week
buffer. A plan at 100% of capacity on day one would have missed the date with the PDF work, the
item with the least user impact, still open, and the honest ACR row would have been the same.

---

## 11. Interview Discussion Points

**Q: An audit gives you 41 findings and a legal deadline. How do you order the work?**
**Short:** Group findings into root causes, then sort by whether they block a journey, whether the cited standard covers them, and templates reached per engineer-day.
Neither the audit's criterion order nor axe impact measures harm. First collapse findings into root causes, because one shared component often causes several findings across pages. Then sort with three keys in order: blocks a user from finishing a critical journey, falls under the WCAG version the law cites, and reach per engineer-day. Run a capacity check on day one so an impossible plan surfaces when there is still time to cut scope or add people.

**Q: Why should harm be a sort key rather than a weight in the triage score?**
**Short:** As a weight, cheap wide fixes outscore expensive blockers, so users stay blocked while the finding count falls.
In this program the focus ring fix (38 templates, 8 days) outscored the seat map (2 templates, 40 days) by a factor of 95 on reach per day. With harm as a multiplier, every blocker waits behind cosmetic wins. As the first sort key, blockers ship first and the reach metric orders work within each wave. That is the difference between a report that looks good at week 8 and a resident who can book a pool lane at week 8.

**Q: Which criteria are new in WCAG 2.2 at A and AA?**
**Short:** Focus Not Obscured (Minimum), Dragging Movements, Target Size (Minimum), Consistent Help, Redundant Entry and Accessible Authentication (Minimum).
2.4.11, 2.5.7, 2.5.8 and 3.3.8 are AA, and 3.2.6 and 3.3.7 are A. WCAG 2.2 also adds three AAA criteria and removes 4.1.1 Parsing. In this product they appeared as a cookie bar covering the focused button, a drag-only seat map, 20 px calendar cells, a help link that moved between layouts, attendee details asked once per ticket, and a login that blocked paste. Each one needed a fix in a shared component or layout, not a page patch.

**Q: Does a CAPTCHA fail 3.3.8 Accessible Authentication (Minimum)?**
**Short:** A text-transcription CAPTCHA fails it, but at AA the criterion excepts object recognition, so an image-grid CAPTCHA passes 3.3.8 and fails 3.3.9 at AAA.
3.3.8 forbids a cognitive function test, such as memorizing or transcribing, without an alternative or an assisting mechanism. Typing distorted characters is transcription. Selecting images of buses is object recognition, which AA allows and AAA does not. Passing the criterion does not make an image CAPTCHA usable by blind users, so the better fix is a server-side risk check, paste allowed on password and one-time-code fields, and passkeys.

**Q: How do you add axe to CI on a codebase that already has hundreds of violations?**
**Short:** Use a ratchet: commit current counts per template, state and rule, fail on any rise, and fail on any fall the baseline does not record.
A strict zero-violation gate is red everywhere on day one and gets skipped within a week. A ratchet freezes the current state, blocks new violations and forces every fix to lower the committed count, so the baseline only shrinks. Key it on counts per template, state and rule rather than CSS selectors, which change on every refactor. Scan states, not URLs, so open menus, error states and modals are tested.

**Q: Your axe run is green. What does that tell you about WCAG 2.2 conformance?**
**Short:** Only that no enabled rule failed in the states you scanned, which covers about a third of real findings and none of the six new criteria unless target-size is enabled.
axe-core 4.14 ships one WCAG 2.2 A/AA rule, `target-size`, and it is off by default. GDS found 29% of barriers missed by every tool combined, and in this program axe saw 14 of 41 findings and 3 of 12 blockers. Focus order, reader-specific announcements, drag-only interaction, timing and meaning all need a keyboard walk or a screen-reader session. Treat green as a floor.

**Q: Which screen readers do you test with, and why more than one?**
**Short:** JAWS, NVDA and VoiceOver, because they differ in behavior and WebAIM reports JAWS 55.0%, NVDA 32.9% and VoiceOver 6.5% as primary desktop readers.
Each reader maps the accessibility tree to speech differently and switches between browse and focus modes by its own rules. In this program a combobox passed NVDA and VoiceOver and failed JAWS, because `aria-expanded` sat on a wrapper rather than the combobox element. A protocol with scripted steps and expected announcements, plus the reader's speech-viewer text as evidence, makes the results repeatable.

**Q: What is a VPAT, what is an ACR, and what goes wrong with them?**
**Short:** The VPAT is the template, the ACR is the filled report stating per criterion Supports, Partially Supports, Does Not Support or Not Applicable.
VPAT 2.5Rev has WCAG, 508, EU and INT editions, and the INT edition covers all three standards in one report. The usual failure is an overclaim: "Supports" where one content type, such as PDF tickets, fails. A customer's tester who finds that gap then doubts every other row. Mark the gap "Partially Supports", name the alternative, keep fix dates in a cover letter, and tie the report to a release version.

**Q: A sales director proposes an accessibility overlay to meet the deadline. What do you say?**
**Short:** No: an overlay patches the DOM at runtime, cannot fix behavior like a drag-only seat map, and the FTC fined accessiBe $1 million over conformance claims.
The FTC's April 2025 final order barred accessiBe from claiming its automated products can make a site WCAG-conformant without evidence. Technically, an overlay adds a third-party script to every page and guesses at names and roles, while the real defects here were behaviors and reader-specific bugs. It also hides defects from your own tests and the next audit. Point to the root-cause table and the capacity plan instead.

**Q: Your customers are city governments. Why is their Title II deadline your deadline?**
**Short:** Title II covers web content a public entity provides through contractors, so cities pass the WCAG 2.1 AA requirement to vendors by contract.
Under the 2024 rule as extended on 2026-04-20, entities of 50,000 or more people must conform by 2027-04-26, and smaller entities by 2028-04-26. A city that licenses a booking platform answers for that platform's content, so it amends the contract and asks for an ACR. Plan to deliver weeks before the customer's date, because they need time to review it.

**Q: How do you stop the product from regressing after the deadline?**
**Short:** Keep the ratchet, gate journey changes on targeted screen-reader passes, re-audit yearly, and treat a critical-journey regression as an incident.
Most regressions come from places outside the remediation code: a taller consent banner configured in a CMP, a new marketing component, a redesigned layout. Checks that measure at runtime (focus visibility against the actual bars) catch these, and constants do not. Put an accessibility line in each ticket's acceptance criteria and keep a part-time specialist, since the protocol is skilled work.

**Q: A court says a site that is 71% accessible is not accessible. What does that change for engineering?**
**Short:** It makes per-criterion evidence on every journey the deliverable, because a percentage score is not a defense when one barrier blocks a task.
In June 2026 a French court ordered Carrefour France to make its online store fully accessible within six months despite Carrefour's estimate that it met 71% of criteria. A single blocker on checkout fails the whole journey for the affected user. So report per criterion, test whole journeys rather than pages, and prioritize blockers over coverage percentage.
