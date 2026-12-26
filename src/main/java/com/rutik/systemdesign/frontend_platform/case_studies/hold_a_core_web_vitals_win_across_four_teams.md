# Hold a Core Web Vitals Win Across Four Teams

> A performance win is a snapshot. Four teams ship into the same pages every week, a marketing tool can add a script without a deploy, and CrUX reports a rolling 28-day window. Keeping the win is a control system with an owner, a budget per team, a ratchet in CI and a way to catch the regressions that never pass through CI at all.

> **Version anchor (2026-12-06).** Core Web Vitals: LCP good at or below **2.5 s**, INP good at or below **200 ms**, CLS good at or below **0.1**, each at the **75th percentile** of page loads, and a page passes only when all three pass. **INP replaced FID in March 2024.** CrUX: the CrUX API serves a **28-day rolling window updated daily**, the CrUX History API releases **40 weekly 28-day collection periods** every Monday, and CrUX on BigQuery releases monthly on the second Tuesday after each period. **Lighthouse 13.7** is current, Lighthouse 12.0 removed the built-in `budgets` feature, so byte and timing budgets live in **Lighthouse CI 0.16** assertions (`resource-summary:<type>:size`, `maxNumericValue`, `aggregationMethod: "median-run"`). The **Long Animation Frames API** (LoAF) shipped in **Chrome 123** and attributes main-thread time to the script URL that caused it. Firefox and Safari do not implement LoAF. **web-vitals 6** exposes LoAF entries in its INP attribution build.

> **This case study is an illustrative composite.** The metric definitions, the CrUX windows, the Lighthouse CI configuration and the LoAF attribution code are exact. The retailer, its four teams and its timeline are constructed so that every mechanism appears in one followable story.

**Key insight:** The original win came from one tuning pass, which [Web Performance and Core Web Vitals](../web_performance_and_core_web_vitals/web_performance_and_core_web_vitals.md) §14 walks through. Keeping it needs different machinery. Field data is the grade and lab data is the regression detector, and you must never let one stand in for the other. Every byte and every millisecond of main-thread time needs a named owning team. CI must tighten budgets automatically and loosen them only through a reviewed change. A channel that ships code without a pull request, such as a tag manager, needs its own detector, because Lighthouse CI never sees it.

---

## Intuition

At the end of Q1 a home-goods retailer passed Core Web Vitals on mobile for the first time. Origin-level CrUX at p75 on phones went from LCP 3.9 s, INP 290 ms and CLS 0.19 to LCP 2.2 s, INP 160 ms and CLS 0.05. A two-person tiger team did the work in eleven weeks. Organic sessions from mobile search rose, and the work got a slide in the all-hands.

Then the tiger team went back to their own teams, and the pages kept changing. Four teams ship into the same five templates:

| Team | Owns | Engineers | Ships |
|------|------|-----------|-------|
| Storefront | home, product listing (PLP), product detail (PDP) | 9 | 3 to 5 deploys a day |
| Checkout | cart, checkout | 6 | 1 to 2 deploys a day |
| Growth | A/B experiments, the tag manager container, marketing integrations | 4, plus 3 marketing ops users with publish rights | experiments weekly, tags any time |
| Platform | app shell, design system, build, CI, the RUM pipeline | 5 | 1 deploy a day |

Nobody owns the aggregate. Storefront adds a carousel that costs 18 KB. Checkout adds an address-autocomplete SDK that costs 40 ms of main-thread time. Growth turns on an experiment that renders a banner after load. Each change passes review, because each one is small. Six months later, LCP is back at 2.8 s and nobody can name the change that did it, because no single change did.

The design in this study is a feedback loop with four parts:

1. **A measurement contract.** Field data from your own RUM decides whether you pass. CrUX confirms it. Lighthouse in CI detects regressions before they ship. §4.1 covers what to do when they disagree.
2. **A budget per team.** The page budget is split into allowances with a named owner, including a third-party allowance that Growth holds on behalf of marketing (§4.2, §4.5).
3. **A ratchet.** Lighthouse CI budgets tighten when the main branch improves and never loosen without a reviewed pull request (§4.3).
4. **A detector for the side door.** A tag manager publishes JavaScript to production with no build and no pull request. LoAF attribution in RUM and a scheduled lab run against production catch what CI cannot see (§4.4).

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    pr(["Pull request<br/>4 teams"]) --> lhci(["Lighthouse CI<br/>per-team budgets"])
    lhci --> prod(["Production"])
    tags(["Tag manager<br/>publish, no PR"]) --> prod
    prod --> rum(["RUM p75<br/>+ LoAF by script"])
    rum --> review(["Weekly review<br/>owner per regression"])
    review -.->|"tighten on win"| ratchet(["Ratchet<br/>budget file"])
    ratchet -.-> lhci
    rum -.->|"alert"| tagsAlert(["Tag owner<br/>paged"])

    class pr,prod io
    class lhci,ratchet mathOp
    class tags io
    class tagsAlert mathOp
    class rum req
    class review train
```

---

## 1. Requirements Clarification

**Questions to ask, and the answers this design commits to:**

- *Which number is the grade?* Your own RUM p75 on phones, per template, over a trailing 7 days. CrUX p75 is the external confirmation, because it is what Google Search uses. Lighthouse scores are never the grade.
- *Per origin or per template?* Per template. An origin can pass while PDP fails, because the home page has the most traffic and pulls the origin p75 down. Search Console groups URLs with similar templates, and so does this design.
- *Who owns a regression?* The team whose change caused it, found through attribution, not through a meeting. When attribution is not possible within one business day, Platform owns it by default and hands it on.
- *Can a team spend another team's budget?* No. A team that needs more makes a trade with the owning team in a pull request to the budget file, and the Platform team reviews it.
- *Do tags count?* Yes. Every byte and every millisecond a third-party script costs is charged to the third-party allowance that Growth holds.
- *What about the lab score?* Lighthouse runs on every pull request against a preview deploy and fails the build on a budget breach. The Lighthouse performance score itself is not asserted, because it is a weighted blend that moves when Lighthouse changes its weights.
- *How fast must we detect?* A code regression at the pull request. A tag regression within 48 hours. Any regression before it moves the 28-day CrUX p75 across a threshold, which §2 shows takes about six days at full traffic.

### Functional requirements

- Collect LCP, INP and CLS with attribution from every page view on every template, plus LoAF script attribution for INP.
- Compute p75 per template, per form factor and per segment (device class, connection, navigation type) daily.
- Run Lighthouse CI on every pull request against a preview deploy, with per-route budgets and per-team byte budgets.
- Tighten budgets automatically from main-branch history. Loosening requires a pull request approved by the budget owner and by Platform.
- Run Lighthouse on a schedule against production, with the live tag manager container, to cover tags that never pass through a pull request.
- Attribute main-thread time per script origin in the field and alert when one origin exceeds its allowance.

### Non-functional requirements

- RUM overhead: under 3 KB gzip of JavaScript and one `sendBeacon` per page view, loaded after the LCP element.
- Lighthouse CI adds no more than 6 minutes to a pull request at p90.
- A budget breach must fail the build, never warn. A warning that nobody reads is the same as no budget.
- False positive rate on the PR gate: under 5% of runs, measured weekly. A gate that flakes gets bypassed.

### Out of scope

- How to fix an LCP, INP or CLS problem. The fixes belong to [Web Performance and Core Web Vitals](../web_performance_and_core_web_vitals/web_performance_and_core_web_vitals.md).
- How RUM beacons, sampling and source maps are collected and stored. That pipeline is [design_a_client_observability_and_rum_pipeline.md](design_a_client_observability_and_rum_pipeline.md).
- CSP enforcement, script facades and consent gating for tags as a full program. This study covers only the byte and INP allowance.
- The Playwright and visual-regression parts of CI. See [Frontend Testing and CI](../frontend_testing_and_ci/frontend_testing_and_ci.md).

---

## 2. Scale Estimation

### Traffic and samples

| Quantity | Value | Basis |
|----------|-------|-------|
| Page views per month | 11.2 M | 72% phone, 26% desktop, 2% tablet |
| Page views per day | about 370,000 | 11.2 M / 30 |
| Phone page views per day | about 266,000 | 72% |
| PDP share of phone views | 41% | about 109,000 a day |
| RUM beacons per day | about 370,000 | one per page view, 100% sampled |
| Beacon size | about 600 bytes with attribution | LCP, INP, CLS, LoAF top 3 scripts |
| RUM storage per day | about 220 MB raw | 370,000 x 600 bytes |

A daily p75 on PDP phone traffic rests on about 109,000 samples. With that many samples, the 95% confidence interval on a p75 is a few milliseconds wide, so a 20 ms daily move is real. CrUX for the same URL group includes only eligible Chrome users, so its sample is smaller, but its window is 28 days, so it is also stable.

### How fast a regression shows up in each source

Take an INP regression that ships to 100% of traffic on day 0. Before it, 18% of phone page views had INP above 200 ms. After it, 48% do. The p75 crosses 200 ms when more than 25% of samples in the window sit above 200 ms.

For a 28-day window that is `k` days into the regression, the share above 200 ms is:

```
share(k) = 0.18 x (28 - k)/28 + 0.48 x k/28
share(k) > 0.25   when   k > 0.07 x 28 / 0.30 = 6.5 days
```

| Source | Window | Crosses 200 ms at | Fully reflects the regression at |
|--------|--------|-------------------|----------------------------------|
| Your RUM, daily p75 | 1 day | day 1 | day 1 |
| Your RUM, 7-day p75 | 7 days | day 2 | day 7 |
| CrUX API | 28 days, daily refresh | day 7 | day 28 |
| CrUX History API | 28 days, weekly points | first Monday after day 7 | day 28 |
| Search Console CWV report | 28 days | about day 7, often shown later | day 28 |

The arithmetic gives two rules. **Your own RUM is the only source that can page someone.** In this example CrUX crosses the threshold after about one week. And **a fix can take up to 28 days to clear CrUX**, because pre-fix samples stay in the window that long. Here a regression that lived for 10 days keeps the failing grade for about 22 days after the fix. Tell the business that before it happens.

### Change volume

| Source of change | Per week | Passes through Lighthouse CI |
|------------------|----------|------------------------------|
| Storefront pull requests | 70 | yes |
| Checkout pull requests | 30 | yes |
| Platform pull requests | 25 | yes |
| Growth experiment configs | 6 | only if the experiment code is in the repo |
| Tag manager publishes | 4 to 9 | **no** |
| CMS content changes (hero images, banners) | 200+ | **no** |

About 125 pull requests a week pass through the gate. The rest of the change volume does not. Tag publishes and CMS content are the two side doors, and they are where §9's worst regressions came from.

### The page budget, split into allowances

The PDP on a mid-range phone over 4G must load its LCP image by 2.5 s at p75 in the field. The lab target is tighter, 2.0 s, because lab runs have no extensions and a warm CDN. The first-load JavaScript budget that keeps INP and LCP inside those targets on PDP is 300 KB gzip, measured on the slowest route. The budget is split by owner:

| Allowance | Owner | gzip JS on PDP | Main-thread time at p75 |
|-----------|-------|----------------|-------------------------|
| App shell, router, design system | Platform | 110 KB | 60 ms |
| PDP route code | Storefront | 75 KB | 45 ms |
| Experiment SDK and active variants | Growth | 25 KB | 20 ms |
| Third-party scripts (tags) | Growth, for marketing | 60 KB | 50 ms |
| Headroom | Platform holds | 30 KB | 25 ms |
| **Total** | | **300 KB** | **200 ms** |

Main-thread time here is the sum of LoAF script durations during page load and the first interaction, at p75. It is a proxy, not INP itself, but it is the unit you can charge to an owner. The headroom line exists so that a team can borrow for a launch and repay in the next sprint without a negotiation each time.

---

## 3. High-Level Architecture

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph CI["Pull request path"]
        pr(["PR"]) --> prev(["Preview<br/>deploy"])
        prev --> lh(["LHCI 5 runs<br/>median-run"])
        lh --> gate(["Budget gate<br/>perf-budgets.json"])
    end
    subgraph Prod["Production"]
        app(["App bundles"])
        gtm(["Tag manager<br/>container"])
    end
    subgraph Field["Field data"]
        rum(["RUM beacons<br/>web-vitals 6"])
        wh(["Warehouse<br/>p75 by segment"])
        crux(["CrUX API<br/>+ History API"])
    end
    gate --> app
    gtm -.->|"no PR"| sched(["Scheduled LHCI<br/>against prod"])
    app --> rum
    gtm --> rum
    rum --> wh
    wh --> dash(["Per-team<br/>dashboards"])
    wh --> alert(["Alerts<br/>owner routing"])
    crux --> dash
    wh -.->|"weekly"| ratchet(["Ratchet job"])
    ratchet -.-> gate

    class pr,prev,app io
    class lh,gate,ratchet,sched mathOp
    class gtm lossN
    class rum,wh,crux req
    class dash,alert train
```

### Component inventory

| Component | Owner | Job |
|-----------|-------|-----|
| `perf-budgets.json` | Platform, with a CODEOWNERS line per allowance | the single source of every budget, its owner and its last change |
| Lighthouse CI on PR | Platform | 5 runs per route against the preview, assert per-route metrics and per-type bytes |
| Ratchet job | Platform | weekly, tightens budgets from main-branch history, opens a PR, never loosens |
| Scheduled production run | Platform | Lighthouse every 6 hours against production with the live tag container |
| RUM collector | Platform | web-vitals attribution build plus a LoAF observer, one beacon per page view |
| Warehouse model | Platform | p75 per template, form factor, segment and script origin, daily |
| Tag registry | Growth | every tag, its owner, its business purpose, its byte and main-thread cost, its review date |
| CrUX poller | Platform | daily CrUX API pull per URL group, weekly History API pull |
| Weekly performance review | rotating chair from the four teams | 30 minutes, every regression gets an owner and a date |

### Data flow for one regression

1. A change ships. If it came through a pull request, Lighthouse CI compared it against the budget first.
2. RUM beacons carry the new metric values, the release id and LoAF script attribution.
3. The warehouse computes daily p75 per template and per script origin.
4. An alert fires when a template's 3-day p75 crosses its alert line, or when one script origin exceeds its main-thread allowance.
5. The alert routes to the owner from the budget file, using the attribution in the beacon: the release id for first-party code, the script origin for tags.
6. The weekly review confirms the owner and the fix date. The team checks recovery in CrUX as pre-fix samples leave the window.

---

## 4. Component Deep Dives

### 4.1 A legitimate CrUX versus lab disagreement, and how to adjudicate it

In week 3 of Q2 the PDP showed this:

| Source | LCP | Verdict |
|--------|-----|---------|
| Lighthouse CI on PR, median of 5, mobile preset | 1.9 s | pass |
| Scheduled Lighthouse against production | 2.0 s | pass |
| Own RUM, phone, 7-day p75 | 2.7 s | fail |
| CrUX API, PDP URL group, phone p75 | 2.8 s | fail |

The Storefront team said the lab proved the page was fast. Platform said the field proved it was slow. Both were right about what they measured, and the argument stopped only when someone wrote down what each source measures. [Web Performance and Core Web Vitals](../web_performance_and_core_web_vitals/web_performance_and_core_web_vitals.md) §4.2 lists the five structural reasons that lab and field disagree: sample, cache, extensions, CPU and network. The adjudication procedure turns that list into a sequence:

1. **Confirm the two field sources agree.** Own RUM at 2.7 s and CrUX at 2.8 s agree within the difference in population (CrUX is Chrome only, RUM is every browser that supports LCP). If they did not agree, the RUM pipeline would be the first suspect, not the page.
2. **Segment the field data until one segment explains the gap.** Split p75 by device memory, effective connection type, navigation type and LCP element.
3. **Reproduce the worst segment in the lab.** When the lab can produce the field number for that segment, you have the cause. When it cannot, keep segmenting.
4. **Decide which number moves.** The field is the grade. The lab budget changes only if the lab profile no longer represents the segment that sets the p75.

The segmentation query that ended the argument:

```sql
-- p75 LCP for PDP on phones, split by the segments that explain lab versus field gaps
SELECT
  device_memory_gb,
  effective_type,
  navigation_type,
  lcp_element_kind,
  COUNT(*)                                        AS views,
  APPROX_QUANTILES(lcp_ms, 100)[OFFSET(75)]       AS p75_lcp_ms,
  APPROX_QUANTILES(lcp_resource_delay_ms, 100)[OFFSET(75)] AS p75_resource_delay_ms
FROM rum.page_views
WHERE template = 'pdp'
  AND form_factor = 'phone'
  AND day >= DATE_SUB(CURRENT_DATE(), INTERVAL 7 DAY)
  AND day < CURRENT_DATE()
GROUP BY 1, 2, 3, 4
HAVING views > 2000
ORDER BY p75_lcp_ms DESC;
```

The result had one row that mattered. On devices reporting 2 GB of memory or less, with `lcp_element_kind = 'text'`, p75 LCP was 4.6 s, and that segment was 14% of PDP phone views. The LCP element was not the product image. It was the consent banner's text block, which rendered larger than the product image on small viewports and appeared after the consent script loaded. The Lighthouse run never saw the banner, because its profile had a consent cookie set from an earlier test fixture.

Both numbers were correct. The lab missed a slow segment that made up 14% of PDP phone views. The segment's p75 cannot identify which views set the overall p75. The fix was to render the consent banner from server HTML with reserved space, so that the banner was no longer a late LCP candidate. The lab profile also changed: Lighthouse CI now runs PDP twice, once with and once without the consent cookie, and both runs must pass.

**The rule this produces:** the lab cannot be wrong about what it measured, but it can be measuring the wrong page. When lab and field disagree, assume the lab profile is missing a segment and go find it in the field data before you argue about methodology.

### 4.2 Budgets per team, and the file that owns them

A budget nobody owns is a number in a config file. The budget file names an owner for every line, and CODEOWNERS makes the owner a required reviewer:

```json
{
  "version": 14,
  "routes": {
    "/p/:sku": {
      "owner": "storefront",
      "lab": { "lcpMs": 2000, "tbtMs": 180, "cls": 0.05 },
      "field": { "lcpMs": 2500, "inpMs": 200, "cls": 0.1 }
    },
    "/checkout": {
      "owner": "checkout",
      "lab": { "lcpMs": 1800, "tbtMs": 150, "cls": 0.02 },
      "field": { "lcpMs": 2500, "inpMs": 200, "cls": 0.1 }
    }
  },
  "allowances": {
    "platform":     { "scriptBytes": 112640, "mainThreadMs": 60 },
    "storefront":   { "scriptBytes": 76800,  "mainThreadMs": 45 },
    "growth":       { "scriptBytes": 25600,  "mainThreadMs": 20 },
    "third-party":  { "scriptBytes": 61440,  "mainThreadMs": 50, "owner": "growth" },
    "headroom":     { "scriptBytes": 30720,  "mainThreadMs": 25, "owner": "platform" }
  }
}
```

```
# .github/CODEOWNERS
/perf-budgets.json   @acme/platform-perf
# each team must also approve a change to its own allowance, enforced by a CI check
```

Three rules keep the file honest:

- **Byte budgets are charged by chunk ownership.** The build emits a manifest, and a check maps each chunk to its owning package through the workspace layout. A chunk that two teams import is charged to the package that defines it, not split. This makes the shared design system expensive to Platform, which is correct, because Platform decides what goes in it.
- **Main-thread allowances are measured in the field, not the lab.** The lab cannot measure the INP of a click nobody makes, and Lighthouse reports Total Blocking Time as a proxy. The allowance is checked against LoAF script time from RUM (§4.4).
- **A trade is a pull request.** If Checkout needs 15 KB for a payments SDK, it either takes the bytes from its own allowance, borrows from headroom with a repayment date in the PR description, or buys them from another team, who must approve. The history of the file is the history of every performance decision, with a name on each.

### 4.3 Lighthouse CI as a ratchet

The gate runs 5 Lighthouse runs per route against the preview deploy and asserts on the `median-run`, which is the run Lighthouse CI judges most representative on its key metrics. Five runs are the minimum that keep the false failure rate under the 5% requirement on shared CI runners, where Total Blocking Time on a single run varies by 10 to 20%.

```js
// lighthouserc.cjs, generated from perf-budgets.json by scripts/lhci-config.mjs
module.exports = {
  ci: {
    collect: {
      url: [
        "https://preview.example.com/",
        "https://preview.example.com/c/sofas",
        "https://preview.example.com/p/sku-10442",
        "https://preview.example.com/p/sku-10442?consent=none",
        "https://preview.example.com/checkout",
      ],
      numberOfRuns: 5,
      settings: { preset: "perf" },
    },
    assert: {
      aggregationMethod: "median-run",
      assertMatrix: [
        {
          matchingUrlPattern: "/p/",
          assertions: {
            "largest-contentful-paint": ["error", { maxNumericValue: 2000 }],
            "total-blocking-time": ["error", { maxNumericValue: 180 }],
            "cumulative-layout-shift": ["error", { maxNumericValue: 0.05 }],
            "resource-summary:script:size": ["error", { maxNumericValue: 307200 }],
            "resource-summary:third-party:size": ["error", { maxNumericValue: 61440 }],
          },
        },
        {
          matchingUrlPattern: "/checkout",
          assertions: {
            "largest-contentful-paint": ["error", { maxNumericValue: 1800 }],
            "total-blocking-time": ["error", { maxNumericValue: 150 }],
            "cumulative-layout-shift": ["error", { maxNumericValue: 0.02 }],
          },
        },
      ],
    },
    upload: { target: "lhci", serverBaseUrl: "https://lhci.internal.example.com" },
  },
};
```

A gate that only holds the line still lets the win erode, because a budget set at 2.0 s allows a page that loads at 1.6 s today to slide to 1.99 s one change at a time. A **ratchet** moves the budget down when the main branch improves and never moves it up by itself. The first ratchet the team wrote was wrong:

```js
// BROKEN: tighten the budget to the latest main-branch value
// One lucky run on a quiet runner sets the bar. The next 30 PRs fail on noise,
// engineers learn to re-run until green, and the gate is dead within two weeks.
function ratchetBroken(budget, mainRuns) {
  const latest = mainRuns[mainRuns.length - 1];
  return Math.min(budget, latest);
}
```

The fixed ratchet tightens only from a stable statistic over many main-branch runs, keeps headroom above it, moves in bounded steps, and never loosens. It writes a pull request instead of committing, so that the owning team sees every change to its budget:

```js
// ratchet.mjs  - run with: node ratchet.mjs
// FIX: tighten from the p90 of 14 days of main-branch median-run values, plus 10% headroom,
// at most 10% per week, never loosen. Loosening is a human pull request.

const HEADROOM = 1.10;
const MAX_STEP = 0.10;
const MIN_SAMPLES = 20;

export function quantile(values, q) {
  const s = [...values].sort((a, b) => a - b);
  const pos = (s.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return s[lo] + (s[hi] - s[lo]) * (pos - lo);
}

export function ratchet(current, mainRuns, { roundTo = 10 } = {}) {
  if (mainRuns.length < MIN_SAMPLES) return { next: current, reason: "too few samples" };
  const stable = quantile(mainRuns, 0.9) * HEADROOM;
  const floor = current * (1 - MAX_STEP);
  const candidate = Math.ceil(Math.max(stable, floor) / roundTo) * roundTo;
  if (candidate >= current) return { next: current, reason: "no sustained improvement" };
  return { next: candidate, reason: `p90 ${Math.round(stable / HEADROOM)} x ${HEADROOM}` };
}

// Demo: PDP LCP budget 2000 ms, 24 main-branch runs after an image change landed.
const pdpLcpRuns = [
  1540, 1580, 1510, 1620, 1555, 1600, 1490, 1575, 1530, 1610, 1565, 1590,
  1520, 1545, 1600, 1585, 1560, 1630, 1515, 1570, 1595, 1550, 1605, 1540,
];
const result = ratchet(2000, pdpLcpRuns);
console.log(result); // { next: 1800, reason: ... }: capped at a 10% step, the next week goes lower

console.assert(ratchet(2000, pdpLcpRuns.slice(0, 5)).next === 2000, "needs MIN_SAMPLES");
console.assert(ratchet(1700, pdpLcpRuns).next === 1700, "never loosens");
console.assert(result.next === 1800, "bounded step");
```

With this data the p90 is about 1,610 ms, so the stable target is about 1,770 ms. The 10% step cap stops the budget at 1,800 ms this week, and the next run takes it to about 1,770 ms. Two weeks after the image change merged, the PDP LCP budget had moved from 2,000 ms to 1,770 ms with no failed pull request caused by noise.

**Never assert on the Lighthouse performance score.** It is a weighted blend of metrics, and Lighthouse has changed the weights between major versions. A score assertion fails or passes when Lighthouse is upgraded, with no change to your page. Assert on the metrics and on bytes.

### 4.4 The quarter the regression came back through a tag nobody owned

In week 6 of Q3 the INP alert fired on PDP. The daily phone p75 had moved from 160 ms to 240 ms over nine days. No pull request had failed the gate, and the Lighthouse CI history for that period was flat. The Storefront team checked its deploys and found nothing. Two days passed in a shared channel while each team showed that its own changes were clean, which they were.

The cause was a session-recording and heatmap tag that marketing ops had added through the tag manager to study a new PDP layout. It was configured to fire on all PDP views, it registered listeners for every pointer and scroll event, and it serialized DOM mutations on the main thread. It was never in a pull request, so Lighthouse CI never loaded it. The scheduled production run did load it, but its `total-blocking-time` moved only from 140 to 175 ms, inside the alert line, because a lab run does not scroll or click.

The first attempt to attribute the INP regression used the Long Tasks API:

```ts
// BROKEN: long tasks say a task was long, not whose script ran in it.
// attribution[0].name is "self" or "unknown" for almost every entry, and
// containerSrc only names an iframe, never a script. Every tag looks the same.
new PerformanceObserver((list) => {
  for (const task of list.getEntries() as PerformanceEntry[]) {
    const a = (task as any).attribution?.[0];
    record({ ms: task.duration, culprit: a?.containerSrc || a?.name }); // "self", useless
  }
}).observe({ type: "longtask", buffered: true });
```

Long Animation Frames solve this. Each `long-animation-frame` entry carries a `scripts` array, and each script entry has a `sourceURL`, an `invoker` (for example `Window.requestAnimationFrame`, `IMG#hero.onload` or `Response.json.then`), a `duration` and a `forcedStyleAndLayoutDuration`. Group by the origin of `sourceURL` and the culprit names itself:

```ts
// FIX: charge main-thread time per script origin with LoAF. Chromium 123+.
// Fragment: runs in the page, loaded after LCP, beacon assembled by the RUM collector.
type Cost = { ms: number; forcedLayoutMs: number; frames: number };
const costByOrigin = new Map<string, Cost>();

function originOf(url: string): string {
  if (!url) return "inline-or-eval";
  try { return new URL(url).origin; } catch { return "unparseable"; }
}

if (PerformanceObserver.supportedEntryTypes?.includes("long-animation-frame")) {
  new PerformanceObserver((list) => {
    for (const frame of list.getEntries() as PerformanceLongAnimationFrameTiming[]) {
      for (const s of frame.scripts) {
        const key = originOf(s.sourceURL);
        const c = costByOrigin.get(key) ?? { ms: 0, forcedLayoutMs: 0, frames: 0 };
        c.ms += s.duration;
        c.forcedLayoutMs += s.forcedStyleAndLayoutDuration;
        c.frames += 1;
        costByOrigin.set(key, c);
      }
    }
  }).observe({ type: "long-animation-frame", buffered: true });
}

addEventListener("pagehide", () => {
  const top = [...costByOrigin.entries()]
    .sort((a, b) => b[1].ms - a[1].ms)
    .slice(0, 5)
    .map(([origin, c]) => ({ origin, ms: Math.round(c.ms), forcedLayoutMs: Math.round(c.forcedLayoutMs) }));
  navigator.sendBeacon("/rum/loaf", JSON.stringify({ release: __BUILD_ID__, template: TEMPLATE, top }));
});
```

LoAF only reports frames longer than 50 ms, and script entries only for scripts that ran longer than 5 ms, so short work does not appear. That is acceptable here, because INP regressions are made of long frames. A `sourceURL` of empty string means inline script or `eval`, which is common for tag manager custom HTML tags, so the tag registry also requires every custom HTML tag to load from a named `src`.

The web-vitals attribution build gives the same data scoped to the INP interaction itself, through `attribution.longAnimationFrameEntries` and `attribution.longestScript`, which is the better signal for the INP alert. The page-wide observer above is what charges the third-party allowance.

With the LoAF beacons deployed, the warehouse showed the answer within one day: the recording vendor's origin accounted for 118 ms of main-thread time per PDP view at p75, against a third-party allowance of 50 ms for all tags combined. The tag was paused within the hour, and daily p75 INP returned to 165 ms the next day. CrUX needed 28 more days to show full recovery, which is the delay §2 predicted.

```mermaid
timeline
    title PDP INP regression through the tag manager, Q3
    Day 0 : Recording tag published to 100% of PDP views : No PR, no Lighthouse CI run
    Day 3 : Daily RUM p75 INP 205 ms : No alert yet, 3-day line at 185 ms not crossed
    Day 7 : CrUX URL group p75 crosses 200 ms : Search Console shows needs improvement later
    Day 9 : 3-day RUM p75 240 ms, alert fires : Teams check own deploys for two days
    Day 11 : LoAF beacon ships : Vendor origin 118 ms main-thread at p75
    Day 12 : Tag paused : Daily RUM p75 INP 165 ms
    Day 40 : CrUX 28-day window clears : Search Console back to good
```

The alert line was set correctly, but the 3-day window smoothed the first days of the regression. After this incident the INP alert also fires when the daily p75 is above 200 ms on two consecutive days, which would have paged on day 4.

What changed afterwards:

| Gap | Change |
|-----|--------|
| A tag could ship with no owner | The tag registry requires an owner, a purpose and a removal date before the tag manager publish is approved |
| A tag could fire on 100% of traffic for a study that needed 5% | Recording and heatmap tags are capped at a 5% sample in the registry, enforced in the tag trigger |
| Lab runs could not see the tag cost | The scheduled production run adds a Lighthouse user flow that scrolls and clicks, so TBT and main-thread time reflect the listeners |
| Field data could not name a tag | The LoAF beacon above, with an alert per origin at 80% of the third-party allowance |
| Two days of "not my change" | The alert routes by script origin to the tag owner from the registry, and by release id to the deploying team |

### 4.5 Negotiating a third-party byte allowance with the team that wants the tag

After the incident the obvious response was to ban new tags. That would have failed within a quarter, because marketing has a real budget, real goals and the publish button. The working response was to treat the third-party allowance as a currency and give marketing the means to spend it.

The negotiation started with numbers both sides accepted:

- **What the allowance is.** 60 KB gzip and 50 ms of main-thread time per page view at p75, for all third-party scripts combined, per template. These come from the §2 budget split.
- **What it is spent on today.** The registry, populated from LoAF and resource timing, priced every live tag. Nine tags were live on PDP. Three of them cost 71% of the allowance. Two had no owner who could name their purpose, and they were removed in the first meeting.
- **What a regression costs.** The retailer had run its own holdout test during the Q1 work: phone sessions in the slower variant converted measurably worse, and the team converted that into a figure in revenue per 100 ms of INP at p75 on PDP. Marketing could compare that figure against the expected revenue from each tag. The published Vodafone, Rakuten 24 and redBus results in the [module's real-world examples](../web_performance_and_core_web_vitals/web_performance_and_core_web_vitals.md) helped frame the conversation, but the internal number decided it.

The agreement that came out of it:

| Term | Rule |
|------|------|
| Allowance | 60 KB gzip, 50 ms main-thread at p75, per template, all tags |
| Spending | Growth decides how marketing spends it, no engineering approval needed inside the allowance |
| Exceeding | A tag that pushes the total over the allowance needs a trade (buy from headroom with a repayment date) or a removal |
| Loading | No tag loads before the LCP element renders. Analytics loads after `load`. Chat and recording load on interaction or idle |
| Facades | Chat widgets and embedded video show a static facade until the user interacts |
| Sampling | Recording, heatmap and survey tags run on a sampled share of sessions, 5% by default |
| Review | Each tag has a removal date. On that date it is removed unless the owner renews it |
| Visibility | A weekly dashboard shows the allowance spend per tag, sent to the marketing lead, not only to engineering |

The last line mattered most. Before the agreement, the cost of a tag was visible only to engineers reading flame charts. After it, the marketing lead saw "recording vendor: 38 ms of your 50 ms" every Monday, and made the trade-offs without being asked. Two quarters later the PDP ran seven tags inside the allowance, and marketing had removed two tags on its own to make room for a new one.

The mechanism is what transfers to other organizations: an allowance with a currency, an owner with spending authority and a weekly bill. How to enforce the loading rules with CSP and a consent gate is in [Browser Security and the Client Threat Model](../browser_security_and_the_client_threat_model/browser_security_and_the_client_threat_model.md). The full governance program for tags, including facades, worker sandboxing and the consent gate, is [govern_the_third_party_scripts_on_a_commercial_site.md](govern_the_third_party_scripts_on_a_commercial_site.md).

### 4.6 Why grading at p75 rather than p50 changes which fix you pick

In Q4 the team had capacity for one LCP project on PDP and two candidates:

- **Fix A: cache the PDP HTML at the edge** for anonymous users. Saves about 300 ms of TTFB for every user who hits a warm edge.
- **Fix B: serve the hero image as AVIF at the right size** through `srcset`, cutting the median hero from 180 KB to 70 KB. Saves about 0.1 s on a fast connection and about 0.9 s on a slow 4G connection.

On the team's own phones both fixes looked similar. The decision depends on where the p75 user is. PDP phone traffic split into three device and network tiers:

| Tier | Share of views | Typical LCP before | Fix A saves | Fix B saves |
|------|----------------|--------------------|-------------|-------------|
| Fast phone, good network | 40% | 1.4 s | 0.3 s | 0.1 s |
| Mid phone, average 4G | 35% | 2.2 s | 0.3 s | 0.4 s |
| Low-end phone or slow network | 25% | 3.6 s | 0.3 s | 0.9 s |

The p50 sits inside the mid tier. The p75 sits at the boundary between the mid tier and the low-end tier, because 40% plus 35% is exactly 75%. So the p75 user is the slowest mid-tier user and the fastest low-end user, and Fix B saves them roughly 0.6 to 0.9 s while Fix A saves them 0.3 s.

```mermaid
xychart-beta
    title "PDP phone LCP at each percentile, before and after each fix (s)"
    x-axis ["p25", "p50", "p75", "p90"]
    y-axis "LCP (s)" 0 --> 5
    bar "before" [1.4, 2.1, 2.9, 4.1]
    bar "Fix A" [1.1, 1.8, 2.6, 3.8]
    bar "Fix B" [1.3, 1.8, 2.2, 3.2]
```

In each group, the first bar is the starting distribution. The second bar is Fix A, a flat 0.3 s off every percentile. The third bar is Fix B, which helps the tail more than the middle. At p50 both fixes give about 1.8 s. At p75, Fix A gives 2.6 s, which still fails, and Fix B gives 2.2 s, which passes.

The rule generalizes. **A fix whose saving scales with network or CPU slowness moves p75 more than p50. A fix that saves a fixed amount for everyone moves every percentile equally.** Because the grade is p75, prefer the first kind. INP follows the same logic: main-thread work that costs 40 ms on a fast phone can cost four or five times as much on a low-end one, so removing JavaScript helps the p75 user far more than it helps the developer testing on a new laptop.

The team shipped Fix B first. Fix A came the next quarter and moved p50 and p75 by the same 0.3 s, which was still worth having.

### 4.7 The CrUX poller, and the quarterly view the business reads

Your own RUM pages people. CrUX is what the business and Search Console see, so the system keeps a copy of it next to the RUM data, and the quarterly review compares the two. The poller calls the CrUX History API once a week for each URL group and form factor. The API returns 25 collection periods by default and 40 when you ask for them with `collectionPeriodCount`. A period with too little data comes back as `null` in `p75s`, and the first version of the poller did not handle that:

```js
// crux-history.mjs - run with: CRUX_API_KEY=... node crux-history.mjs
// Weekly pull of 40 x 28-day collection periods for one URL and form factor.
const ENDPOINT = "https://chromeuxreport.googleapis.com/v1/records:queryHistoryRecord";

export async function cruxHistory({ url, formFactor = "PHONE", key = process.env.CRUX_API_KEY }) {
  const res = await fetch(`${ENDPOINT}?key=${key}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      url,
      formFactor,
      collectionPeriodCount: 40,
      metrics: ["largest_contentful_paint", "interaction_to_next_paint", "cumulative_layout_shift"],
    }),
  });
  if (res.status === 404) return []; // URL not eligible: too little Chrome traffic
  if (!res.ok) throw new Error(`CrUX ${res.status}: ${await res.text()}`);
  const { record } = await res.json();
  return record.collectionPeriods.map((period, i) => ({
    lastDay: `${period.lastDate.year}-${String(period.lastDate.month).padStart(2, "0")}-${String(period.lastDate.day).padStart(2, "0")}`,
    lcpP75: record.metrics.largest_contentful_paint?.percentilesTimeseries.p75s[i] ?? null,
    inpP75: record.metrics.interaction_to_next_paint?.percentilesTimeseries.p75s[i] ?? null,
    clsP75: record.metrics.cumulative_layout_shift?.percentilesTimeseries.p75s[i] ?? null,
  }));
}

// BROKEN: treats a null p75 as 0 and reports a perfect week
//   const worst = Math.max(...rows.map((r) => Number(r.inpP75)));   // Number(null) === 0
// FIX: drop nulls, and say how many periods had no data
export function summarize(rows, metric) {
  const values = rows.map((r) => r[metric]).filter((v) => v !== null).map(Number);
  return { periods: rows.length, missing: rows.length - values.length, latest: values.at(-1) ?? null };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const rows = await cruxHistory({ url: "https://www.example.com/p/sku-10442" });
  console.log(summarize(rows, "inpP75"), summarize(rows, "lcpP75"));
}
```

CLS values come back as strings such as `"0.05"`, which is why `summarize` converts with `Number`. A low-traffic PDP URL often has no URL-level record at all, so the poller queries the URL group's highest-traffic URL and also the origin, and the dashboard labels which one it shows.

The quarterly view puts three lines on one chart per template: own RUM 28-day p75, CrUX 28-day p75 and the budget. When the two field lines diverge by more than 10% for two consecutive weeks, the RUM pipeline gets checked before anyone touches the page. In this study that check found one real defect: a release had moved the RUM script behind the consent gate, so users who never answered the banner sent no beacons, and RUM p75 looked 150 ms better than CrUX because it had stopped seeing the slowest sessions. That pipeline failure, and how to avoid it, is part of [design_a_client_observability_and_rum_pipeline.md](design_a_client_observability_and_rum_pipeline.md).

---

## 5. Design Decisions & Tradeoffs

| Decision | Chosen | Alternative | Why |
|----------|--------|-------------|-----|
| The grade | own RUM p75 per template, phone | CrUX origin p75 | RUM is daily and segmentable. CrUX is the external check over a rolling 28-day window |
| Lab role | regression detector, budgets tighter than field | lab as the grade | the lab measures one profile and no interactions. §4.1 |
| Gate behavior | fail the build | warn | a warning that nobody reads is the same as no budget |
| Aggregation | 5 runs, `median-run` | 1 run, or 3 runs | noise on shared runners. 5 runs keep false failures under 5% |
| Budget movement | automatic ratchet down, manual up | static budgets | static budgets allow slow erosion inside the line |
| Ratchet statistic | p90 of 14 days of main, +10%, max 10% step | latest value | §4.3, the latest value turns noise into failures |
| Budget unit | per team, per chunk owner | one page-wide budget | a page-wide budget has no owner when it breaks |
| Tags | allowance owned by Growth, priced weekly | ban new tags | a ban gets bypassed through the publish button within a quarter |
| Tag attribution | LoAF script origin in RUM | Long Tasks API | long tasks cannot name a script. §4.4 |
| Score assertion | none | assert Lighthouse score above 90 | the score weights change between Lighthouse versions |
| Who chairs the review | rotating, from the four teams | Platform always | a Platform-only review makes performance Platform's problem |

### Decisions that were reversed during the year

| First choice | Problem found | Replaced with |
|--------------|---------------|---------------|
| Alert only on the 3-day p75 | smoothed the first days of the tag regression (§4.4) | 3-day line plus a daily line on two consecutive days |
| One lab run per URL to save CI minutes | 22% false failure rate on TBT | 5 runs and `median-run` |
| Ratchet to the latest value | killed the gate in ten days (§9.2) | p90 of 14 days, headroom, step cap |
| Third-party bytes only | the recording tag was small in bytes and large in main-thread time | bytes plus LoAF main-thread milliseconds |
| RUM loaded after consent | lost the slowest sessions and flattered p75 (§4.7) | performance-only RUM with no personal data, loaded for every session |
| Origin-level CrUX in the review | hid a failing PDP behind a fast home page | URL-group CrUX per template |

Every reversal came from a missed or false signal, not from a design review. Plan for that: the first version of each detector is a guess, and the weekly review is where the guesses get corrected. The delivery and RUM side of these choices is covered in [Frontend Delivery and Observability](../frontend_delivery_and_observability/frontend_delivery_and_observability.md).

---

## 6. Real-World Implementations

**Pinterest's performance program.** Pinterest publishes its web performance work on its engineering blog. It tracks a set of custom metrics called **Pinner Wait Time**, which measure when the critical elements of each surface have loaded, and it added Core Web Vitals to Pinner Wait Time as topline metrics. Its three-part series on web performance regression detection describes real-time RUM monitoring of Pinner Wait Time and Core Web Vitals for desktop and mobile web, replacing the daily aggregations the team started with, and regression detection inside A/B experiments. Pinterest reports that it detected and tracked **more than 500 experiment regressions in 2023**. The experiment channel is the Pinterest equivalent of this study's tag manager: changes that reach users without passing through the normal performance gate ([Web Performance Regression Detection, Part 3](https://medium.com/pinterest-engineering/web-performance-regression-detection-part-3-of-3-4251b0fffc3d)).

**Facebook's BrowserLab.** Facebook described BrowserLab in 2016 as an automated system for client-side page-load regression detection. It replays cached requests through an HTTP proxy to remove server and network noise, and it detects changes as small as **20 ms with 95% confidence** across a set of 50 representative test users. It runs every two hours comparing the production branch with trunk, uses change-point analysis to find a step change, then bisects automatically to the responsible commit. The author is notified through the task tracker, and further pushes are blocked until the regression is fixed. Facebook reported that BrowserLab caught regressions every week and helped engineers remove **more than 350 ms** from every page load ([BrowserLab](https://engineering.fb.com/2016/08/31/web/browserlab-automated-regression-detection-for-the-web/)). The design lesson is the ownership step: detection that ends in a named commit and a blocked push holds a win, and detection that ends in a dashboard does not.

**Mozilla's performance sheriffs.** Firefox has a documented sheriffing process. Perfherder raises an alert when a test moves by more than its framework threshold, 2% by default for Talos and Browsertime tests. Sheriffs triage alerts daily, backfill and retrigger jobs because one data point is not trusted, find the culprit commit, and file a bug against it with the `perf-alert` keyword. If the regressing developer does not respond within one business day, the sheriff contacts their manager, and a backout can be requested ([Performance Sheriffing](https://firefox-source-docs.mozilla.org/testing/perfdocs/perf-sheriffing.html)). This is the rotating-review model of §8 run as a full-time function, and its escalation ladder is worth copying even at a much smaller scale.

**Shopify's guidance for storefronts.** Shopify's developer documentation on sustainable performance says improvements from a one-time audit tend to regress within months as apps, features and content accumulate. It recommends real user monitoring as the primary signal, segmented by page type, device and geography, with lab tools for controlled testing, and a named performance owner with decision authority and dedicated time. It calls out third-party apps and marketing scripts as a main source of regression and recommends removing scripts when campaigns end ([Sustainable performance](https://shopify.dev/docs/storefronts/themes/best-practices/performance/sustainable-performance)). The removal date in this study's tag registry is that recommendation turned into a rule.

**Google's CrUX infrastructure.** The CrUX documentation describes the three windows used in §2: the CrUX API's 28-day rolling window refreshed daily, the History API's 40 weekly collection periods released on Mondays, and the monthly BigQuery release ([CrUX methodology: tools](https://developer.chrome.com/docs/crux/methodology/tools)). Every lag calculation in this study comes from those windows.

---

## 7. Technologies & Tools

| Technology | Usage |
|------------|-------|
| web-vitals | version 6, attribution build, LCP/INP/CLS with sub-part splits and LoAF entries |
| Long Animation Frames API | script-level main-thread attribution, Chromium 123 and later |
| Lighthouse | version 13, the lab engine for PR runs and scheduled production runs |
| Lighthouse CI | version 0.16, `assertMatrix`, `median-run`, `resource-summary` byte budgets, history server |
| Lighthouse user flows | scheduled production run that scrolls and clicks, so listener cost appears |
| CrUX API | daily 28-day p75 per URL group and form factor |
| CrUX History API | weekly trend, 40 collection periods, for the quarterly review |
| Search Console | the CWV report the business reads, grouped by similar URLs |
| BigQuery | RUM warehouse, `APPROX_QUANTILES` for p75 by segment |
| Google Tag Manager | the tag container, publish rights restricted, every tag in the registry |
| Partytown | one option for moving a third-party script off the main thread |
| GitHub CODEOWNERS | required review on each allowance in `perf-budgets.json` |
| Playwright | functional tests in the same pipeline, out of scope here |
| SpeedCurve | commercial alternative that combines synthetic and RUM dashboards |
| DebugBear | commercial alternative for scheduled lab runs and CrUX tracking |

---

## 8. Operational Playbook

### The weekly performance review

Thirty minutes, every Tuesday. The chair rotates across the four teams each month. The agenda is fixed:

1. Per-template phone p75 for LCP, INP and CLS, this week against last week and against the budget line.
2. Any alert from the last 7 days, with its owner, cause and fix date. An alert with no owner gets one in the meeting.
3. The third-party allowance spend per tag, with any tag past its removal date.
4. Ratchet pull requests opened by the bot, for the owning team to approve.
5. Any budget loosening request, with the reason and the repayment date.

### Alert rules

| Signal | Threshold | Routes to |
|--------|-----------|-----------|
| Template phone p75 INP, 3-day | above 185 ms (budget 200) | owner of the release with the largest INP delta, else Platform |
| Template phone p75 LCP, 3-day | above 2.3 s (budget 2.5) | same |
| Template phone p75 CLS, 3-day | above 0.08 (budget 0.1) | same |
| One script origin, LoAF ms at p75 | above 80% of the third-party allowance | tag owner from the registry |
| Scheduled production run, TBT or LCP | 2 consecutive breaches | Growth on-call, then Platform |
| CrUX API URL group p75 | crosses "needs improvement" | weekly review, not a page |

The alert lines sit below the budget lines on purpose. An alert at the budget line fires after users already have the regression, and §2 shows that CrUX crosses the threshold about six days later.

### Runbook: field regression alert

1. Open the template dashboard and find the first day the 3-day p75 moved.
2. Compare against releases, experiment launches, tag publishes and CMS changes for that day. All four are logged to the same timeline.
3. Check LoAF top origins. If a third-party origin grew, page the tag owner and pause the tag.
4. If a first-party release lines up, check its Lighthouse CI report. If the lab passed, look for a segment the lab profile does not cover (§4.1).
5. Fix or roll back within one business day. A rollback is preferred when the cause is not understood in 4 hours.
6. Record the cause and the missed detector in the review notes. Every incident must change a detector, a budget or a process.

### Runbook: loosening a budget

1. The owning team opens a pull request to `perf-budgets.json` with the reason and a repayment date.
2. Platform approves only if the loosening comes from headroom or from another team's allowance with that team's approval.
3. The ratchet bot is told the repayment date and reopens the tightening pull request on that date.

### Runbook: a new tag request from marketing

1. Marketing ops opens a request in the tag registry with the vendor, the business purpose, the owner, the pages and the sample rate.
2. Growth loads the tag on a staging container and records its cost from a Lighthouse user flow: transfer bytes, main-thread time and any layout shift.
3. If the cost fits the remaining third-party allowance, Growth approves the publish and sets a removal date, 90 days by default.
4. If it does not fit, the request goes to the weekly review with three options: remove another tag, buy from headroom with a repayment date, or load the tag later (on interaction, on idle or behind a facade).
5. After publish, the LoAF dashboard shows the tag's field cost within 24 hours. If the field cost is more than 1.5 times the staging cost, the tag goes back to step 4.

### Quarter-start checklist

1. Re-read every allowance in `perf-budgets.json` against last quarter's field data. An allowance that a team used less than 60% of for the whole quarter is reduced, and the difference goes to headroom.
2. Remove every tag past its removal date that nobody renewed.
3. Re-check the Lighthouse CI URL list against the top templates by traffic. A template that grew to more than 5% of phone views gets a URL in the gate.
4. Re-check the lab profile against the segment that sets each template's p75 (§4.1). If the slowest large segment changed, change the profile.
5. Compare own RUM and CrUX for each template (§4.7). Investigate any gap above 10%.

---

## 9. Common Pitfalls & War Stories

### 9.1 The tag that cost 80 ms of INP for nine days

The §4.4 incident. A recording tag on 100% of PDP views, added through the tag manager, moved phone p75 INP from 160 ms to 240 ms. Two days were lost to teams proving their own innocence. **Impact:** about 9 days above the INP good threshold on the highest-traffic template, and 28 more days with a failing CrUX value. **Fix:** LoAF script attribution, the tag registry with owners and removal dates, and alert routing by script origin.

### 9.2 The ratchet that killed the gate

The first ratchet tightened to the latest main-branch value (§4.3). Within ten days 31% of pull requests failed Lighthouse CI on noise, engineers started re-running until green, and two teams asked to make the gate a warning. **Impact:** about 40 engineer-hours of re-runs and two weeks without an effective gate. **Fix:** p90 of 14 days plus 10% headroom, a 10% step cap, and a minimum of 20 samples.

### 9.3 The consent fixture that hid the real LCP element

The Lighthouse profile carried a consent cookie from an old test fixture, so the lab never rendered the consent banner. The banner was the LCP element for 14% of PDP phone views (§4.1). **Impact:** field p75 LCP was 2.7 s while the lab said 1.9 s, for about five weeks. **Fix:** run each template with and without consent, and server-render the banner with reserved space.

### 9.4 Averaging p75 across templates

A dashboard showed "site p75 INP" as the mean of the four template p75 values, 178 ms. The actual p75 over all phone page views was 205 ms, because PDP had the most views and the highest INP. **Impact:** a failing page group looked healthy for a month. **Fix:** never average percentiles. Compute p75 over the raw samples, or report each template separately.

### 9.5 The experiment that stayed at 100%

Growth ran an experiment that rendered a promotional banner after load, at 50% allocation. It won on clicks and was set to 100% "for now". The banner caused a 0.06 CLS shift on PDP for every user. **Impact:** phone p75 CLS rose from 0.05 to 0.11 for three weeks, failing CLS on PDP. **Fix:** the experiment framework now reports CLS, LCP and INP per variant, and a variant that breaches a budget cannot be set to 100% without the template owner's approval. This is the same control Pinterest describes for its experiment channel.

### 9.6 The back/forward cache win nobody noticed, then lost

A Storefront change added an `unload` listener for an analytics call. The page stopped being eligible for the back/forward cache, so back navigations, about 11% of PDP views, became full reloads. **Impact:** phone p75 LCP on PDP rose by 0.2 s, and the lab could not see it because Lighthouse loads each page fresh. **Fix:** RUM records `navigationType`, the dashboard tracks the share of `back_forward` restores, and a lint rule forbids `unload` listeners in favor of `pagehide`.

### 9.7 The CMS hero image

A merchandiser uploaded a 2.8 MB PNG hero for a seasonal campaign through the CMS. No pull request, no build. **Impact:** home page phone p75 LCP went from 2.1 s to 3.3 s for six days. **Fix:** the image pipeline rejects uploads over 500 KB and converts every hero to AVIF and WebP at fixed widths. CMS changes are logged to the same regression timeline as deploys.

### 9.8 The design system release that the byte budget caught

Platform upgraded the shared tooltip component to a positioning library that pulled in 31 KB gzip of code on every route, because the old component was imported by the app shell. Lighthouse CI failed the pull request on `resource-summary:script:size` for PDP and checkout. The lab LCP and TBT budgets still passed, because 31 KB on a desktop-class CI runner costs little. **Impact:** zero user impact, one day of Platform time. Without the byte assertion, the cost would have reached users as roughly 40 to 60 ms of extra script evaluation on low-end phones, which is about a quarter of the INP headroom. **Fix:** the tooltip moved to a lazy chunk loaded on first hover or focus. This is the reason byte budgets exist next to metric budgets: bytes regress smoothly and visibly, while the metric falls off a cliff later and on devices CI does not have.

### 9.9 The INP fix that only worked on the developer's laptop

Storefront fixed a slow "add to cart" handler by moving analytics work into a `setTimeout(0)` callback. On a developer laptop the INP of that click fell from 180 ms to 90 ms. In the field, phone p75 INP for the interaction moved from 310 ms to 290 ms. The deferred callback still ran before the next paint on slow devices, because the browser took the timer task first. HTML gives timers and rendering separate task sources and leaves the order between them to the browser. **Impact:** one sprint spent on a fix that moved the grade by 20 ms. **Fix:** yield with `scheduler.yield()` where available, and move the analytics call after the next paint, as described in [The Event Loop and Scheduling](../the_event_loop_and_scheduling/the_event_loop_and_scheduling.md). Field p75 INP for the interaction dropped to 170 ms. The lesson for the review: an INP fix is not done until the field p75 for that interaction moves, which the web-vitals attribution build shows per `interactionTarget`.

<!-- clip the-zero-timer-gets-in-front-of-paint -->

---

## 10. Capacity Planning

### Lighthouse CI minutes

| Item | Value |
|------|-------|
| Pull requests per week | 125 |
| Average pushes per PR | 3 |
| URLs per run | 5 |
| Runs per URL | 5 |
| Time per Lighthouse run | about 25 s |
| Minutes per push | 5 x 5 x 25 s / 60 = about 10.4 minutes of runner time |
| Parallelism | 5 runners, one per URL, so about 2.1 minutes of wall clock |
| Runner minutes per week | 125 x 3 x 10.4 = about 3,900 minutes |

The wall-clock cost meets the 6-minute requirement with room for the preview deploy. The runner cost is about 65 hours a week. If that grows, the first cut is to run Lighthouse only on pull requests that change files under a template's route or a shared package, using the workspace graph from [Package Management and Supply Chain](../package_management_and_supply_chain/package_management_and_supply_chain.md).

### Scheduled production runs

Four runs a day, 5 URLs, 5 runs each, with a user flow that scrolls and clicks: about 100 Lighthouse runs a day, roughly 45 runner minutes. This is cheap, and it is the only lab signal that includes the live tag container.

### RUM storage and query cost

| Item | Value |
|------|-------|
| Beacons per day | 370,000 page views plus LoAF beacons on the same page views |
| Raw storage per day | about 220 MB plus about 110 MB of LoAF data |
| Retention | 13 months raw, so year-over-year comparison is possible |
| Raw storage at steady state | about 130 GB |
| Daily model queries | about 40, scanning one day partition each |

At this volume RUM storage is a small line item. The cost that grows is query cost from dashboards that scan the full table. Partition by day and cluster by template from the start.

### People

| Role | Load |
|------|------|
| Platform performance owner | about 0.5 FTE: the gate, the ratchet, the RUM model, the alert routing |
| Review chair | 1 hour a week, rotating |
| Per-team regression fixes | about 2 to 4 engineer-days a month across all teams, after the first quarter |
| Growth tag registry | about 2 hours a week |

The first quarter costs more, about 1.5 FTE, because the budget file, the LoAF beacon and the tag registry are new. After that the system costs about half an engineer, which is less than one regression investigation of the §9.1 kind.

---

## 11. Interview Discussion Points

**Q: You shipped a Core Web Vitals win. How do you stop it from eroding over the next year?**
**Short:** Give every byte and millisecond an owning team, gate pull requests with a Lighthouse CI ratchet, and catch tag and content changes in field RUM.

A one-time win erodes because many small changes each pass review and nobody owns the total. Split the page budget into per-team allowances in a file with CODEOWNERS, so a breach has an owner. Run Lighthouse CI on every pull request with budgets that tighten automatically from main-branch history and loosen only through a reviewed change. Then cover the channels that skip CI, which are the tag manager and the CMS, with RUM alerts at p75 per template and LoAF attribution by script origin. Finally, run a short weekly review where every regression gets an owner and a date.

**Q: Lighthouse says the page loads in 1.9 s and CrUX says 2.8 s. Which one is right?**
**Short:** Both measure correctly, but the lab measures one profile while CrUX grades the 75th percentile, so segment the field data to find the users the lab misses.

First confirm your own RUM agrees with CrUX, so the field number is trusted. Then split field p75 by device memory, connection type, navigation type and LCP element until one segment explains the gap. Reproduce that segment in the lab. In the example in this study, 14% of phone views saw a consent banner as the LCP element, and the lab profile had a consent cookie set, so it never rendered the banner. The field is the grade. The lab is a regression detector, and its profile must cover the segment that sets the p75.

**Q: Why not just assert a Lighthouse performance score of 90 in CI?**
**Short:** The score is a weighted blend whose weights change between Lighthouse versions, so it moves without your page changing, and it hides which metric regressed.

An upgrade from one Lighthouse major to the next can change the score for an unchanged page. A score assertion therefore fails or passes for reasons unrelated to your code, and when it fails it does not tell you whether LCP, TBT or CLS moved. Assert on the metrics (`largest-contentful-paint`, `total-blocking-time`, `cumulative-layout-shift`) and on byte budgets (`resource-summary:script:size`). Byte budgets regress smoothly and give a warning before a metric falls off a cliff.

**Q: How do you design a budget ratchet that does not become flaky?**
**Short:** Tighten only from a stable statistic over many main-branch runs, add headroom, cap the step size, require a minimum sample, and never loosen automatically.

Tightening to the latest run turns one lucky run into the new bar, and the next pull requests fail on noise. Use something like the p90 of 14 days of main-branch `median-run` values, add 10% headroom, move at most 10% per week, and skip the ratchet below 20 samples. Have the bot open a pull request so the owning team sees the change. Loosening is always a human pull request with a reason and a repayment date.

**Q: A regression appears in the field, and no pull request failed the gate. Where do you look?**
**Short:** At the channels that ship without a pull request: tag manager publishes, CMS content, experiment allocation changes and feature flags.

Put all four on the same timeline as deploys. Then check LoAF attribution grouped by script origin, which names a third-party script directly. In this study a session-recording tag on 100% of PDP views added 118 ms of main-thread time at p75 and moved INP from 160 to 240 ms. Lighthouse CI never loaded the tag, and a scheduled lab run barely moved because it did not scroll or click. The lasting fix is alert routing by script origin to the tag owner, plus a tag registry with owners and removal dates.

**Q: Why use the Long Animation Frames API instead of Long Tasks for attribution?**
**Short:** Long tasks report that a task was long but not which script ran in it, while LoAF lists each script with its source URL, invoker and duration.

A Long Tasks entry's attribution is almost always `self` or `unknown`, and it can only name an iframe container. A `long-animation-frame` entry has a `scripts` array, and each entry carries `sourceURL`, `invoker`, `duration` and `forcedStyleAndLayoutDuration`. Grouping script duration by the origin of `sourceURL` charges main-thread time to a vendor. LoAF shipped in Chrome 123. Firefox and Safari do not support it, so the attribution covers Chromium users only, which is enough to find the culprit.

**Q: How long does a regression take to show up in CrUX, and why does it matter?**
**Short:** CrUX uses a rolling 28-day window, so a large regression can take about a week to cross a threshold and a fix can take up to 28 days to clear.

With 18% of views above 200 ms before and 48% after, the 28-day share passes 25% after about 6.5 days. Daily RUM shows the same regression on day 1. That makes RUM the only source that can page someone, while CrUX is a delayed confirmation. It also means a 10-day regression can leave a failing label in Search Console for weeks after the fix, which you should tell stakeholders before it happens.

**Q: How do you negotiate with marketing about third-party tags?**
**Short:** Give them an allowance in bytes and main-thread milliseconds, with spending authority, a weekly bill per tag and a price per 100 ms of INP.

A ban fails because marketing controls the publish button. Instead, price every live tag from LoAF and resource timing, show the cost per tag every week to the marketing lead, and let marketing decide how to spend the allowance. Agree loading rules (nothing before LCP, chat and recording on interaction or idle, recording sampled at 5%), facades for heavy widgets, and a removal date on every tag. An internal revenue figure per 100 ms of INP turns the trade-off into one that marketing can make without engineering in the room.

**Q: Why does grading at p75 instead of p50 change which fix you choose?**
**Short:** The p75 user sits on a slower device or network than the median user, so fixes whose savings grow with slowness move p75 more than flat savings do.

In the PDP example, edge-caching HTML saved a flat 300 ms for everyone, while right-sized AVIF heroes saved 0.1 s on fast connections and 0.9 s on slow ones. At p50 both gave about 1.8 s. At p75, the image fix reached 2.2 s and passed, and the caching fix reached 2.6 s and failed. The same logic applies to INP, where removing JavaScript helps the low-end CPU tail several times more than it helps a developer laptop.

**Q: Why per-team budgets instead of one page-wide budget?**
**Short:** A page-wide budget has no owner when it breaks, while per-team allowances turn every breach into a named team and every trade into a reviewed change.

When the shared budget breaks, every team can show its own change was small, and all of them are right. Charging bytes by chunk ownership and main-thread time by script origin gives each line of the budget an owner. A team that needs more makes a trade in a pull request: from its own allowance, from Platform's headroom with a repayment date, or from another team that approves. The file history becomes the record of every performance decision.

**Q: Never average percentiles. What goes wrong if you do?**
**Short:** The mean of per-template p75 values ignores how many views each template has, so a high-traffic slow template can fail while the average looks fine.

In this study the mean of four template p75 INP values was 178 ms, while the p75 over all phone views was 205 ms, because PDP had the most traffic and the slowest interactions. Compute percentiles over raw samples, use a mergeable sketch such as a histogram or t-digest when you pre-aggregate, or report each template separately.

**Q: One team keeps breaching its budget. What do you do?**
**Short:** Treat it as a planning problem, not a discipline problem: check whether the allowance matches the team's product scope, then trade or rebuild it in the open.

Look at the history in the budget file first. If the team breaches because its route really needs more, for example checkout adding a required payments SDK, the allowance is wrong and the fix is a trade from headroom or from another team, approved in a pull request. If the team breaches because it ships unreviewed dependencies, add the byte check to its package-level CI so the failure arrives earlier, before the preview deploy. Either way the conversation happens in the weekly review with numbers on the screen, and the gate keeps failing until the trade is made. Turning the gate into a warning for one team removes it for every team.

**Q: What do you build first if you join a team that just shipped a win?**
**Short:** Field RUM with attribution per template, then a failing Lighthouse CI gate on the top templates, then the owner map, then the ratchet.

Without your own RUM you can only see regressions a week late through CrUX. The web-vitals attribution build plus a LoAF observer gives daily p75 with a cause attached. Next, a Lighthouse CI gate that fails the build on the two or three highest-traffic templates. Then the budget file with owners, because alerts without owners are ignored. The ratchet and the tag registry come last, once the basic loop is trusted.
