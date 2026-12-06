# Govern the Third-Party Scripts on a Commercial Site

> A commercial page runs code from dozens of companies that never signed your change-review
> policy. Governance is the system that decides which of that code may run, when it may run,
> where its data may go, and who answers for it when it breaks something.

> **Version anchor (2026-12-06).** Core Web Vitals: INP good below 200 ms, LCP below
> 2.5 s, CLS below 0.1, all at the 75th percentile of real users. The **Long Animation
> Frames API** (`long-animation-frame`) shipped in Chrome 123 and is not in Firefox or Safari.
> It gives no script attribution for code in cross-origin iframes, workers or service workers,
> and only a `sourceURL` for a `no-cors` cross-origin script. **Lighthouse 13** (2025-10-10)
> removed the old audits: `third-parties-insight` replaced `third-party-summary`, and the
> `third-party-facades` audit is gone. **Partytown** is `QwikDev/partytown`, v1.0.6
> (2026-12-01). Google **consent mode** has a basic mode (tags do not load before consent) and an
> advanced mode (tags load and send cookieless pings while consent is `denied`). GTM supports
> `gtm.allowlist` and `gtm.blocklist`, and a blocklist overrides an allowlist. The site, its
> traffic, its tag inventory and every measured delta below are an **illustrative composite**.
> Every mechanism, API, regulation and company fact is real and sourced in §6.

**Key insight:** A third-party script runs with the full privileges of your origin. People
outside engineering add it, through a tool built to skip code review. Four mechanisms that a
browser enforces or a build checks govern it: a **registry** with an owner, purpose, consent
category and expiry per tag, **attribution** of milliseconds and bytes per tag, a **loader**
that is the only code allowed to create a third-party script element, and a **CSP generated from
the registry**, so an unregistered tag cannot send data anywhere.

---

## Intuition

Think of the page as a building with one front door and forty contractors who each hold a key.
Nobody remembers who issued half the keys. Some contractors bring their own subcontractors.
One of them props a fire door open every afternoon. The fix is a key register, a badge that
expires, a door log, and a rule that a badge with no name on it stops working.

The engineering team usually meets this problem from one of three directions:

1. **Performance.** INP fails at p75 and the attribution data says most of the input delay is
   code you did not write. The
   [web performance module](../web_performance_and_core_web_vitals/web_performance_and_core_web_vitals.md)
   §6.2 shows a tag manager task in the input-delay segment of one interaction. This study is
   what you do when that task is twenty tags deep and owned by four departments.
2. **Security.** A script on the checkout reads form fields. The
   [browser security module](../browser_security_and_the_client_threat_model/browser_security_and_the_client_threat_model.md)
   §14 is that incident end to end. This study is the standing system that makes the next one
   detectable in minutes and limits what it can send.
3. **Privacy.** A regulator or a lawyer asks which tags set cookies before the user answered
   the consent banner. The honest answer is often "we do not know", because the banner and the
   tags are independent scripts and nothing forces one to wait for the other.

All three have the same root cause: **no system knows what is on the page**. The design below
builds that system first and then attaches the three controls to it.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    inv(["Inventory<br/>what runs today"]) --> reg(["Registry<br/>owner, purpose,<br/>consent, expiry"])
    reg --> cost(["Attribution<br/>ms and KB<br/>per tag"])
    cost --> talk(["Budget talk<br/>with marketing"])
    talk --> reg
    reg --> csp(["Generated CSP<br/>connect-src"])
    reg --> load(["Loader<br/>consent gate,<br/>facade, worker"])
    csp -.->|"violation report"| inv

    class inv io
    class reg base
    class cost mathOp
    class talk req
    class csp frozen
    class load train
```

The loop is the point. The inventory is never finished, because marketing adds tags every week
and vendors change what their scripts load. The CSP violation feed is the sensor that tells the
inventory it is out of date.

---

## 1. Requirements Clarification

**Questions to ask, and the answers this design commits to:**

- *Who can add a tag today, and through what?* Marketing, growth and the analytics team add
  tags through a tag manager container with publish rights for 23 people. Engineering adds
  some tags in the HTML template. Two vendors are loaded by other vendors (fourth parties).
  Nobody holds the full list.
- *Is the goal fewer tags, faster tags, or controlled tags?* Controlled tags. Marketing keeps
  the tags that earn their cost. The design must make that cost visible and enforce a budget,
  not delete tags by engineering decree.
- *Which markets?* EU and US. EU traffic falls under GDPR and the ePrivacy cookie rules, so a
  non-essential cookie needs prior consent. US traffic includes California and Colorado, where
  a Global Privacy Control signal is a legally recognized opt-out of sale and sharing.
- *Does the site take payment on its own pages?* Yes, on a checkout that embeds the payment
  provider's card iframe. PCI DSS 6.4.3 and 11.6.1 apply to the scripts on that page.
- *Can engineering block a tag?* Only through the registry process. A unilateral block ends the
  cooperation the whole system depends on (§4.7).

**Functional requirements:**

- An inventory of every script, frame, pixel and beacon destination that each page template
  loads, for each consent state and market, refreshed nightly.
- A registry, versioned in the application repository, with one entry per tag: owner, business
  purpose, consent category, permitted destinations, page types, load strategy, budget, expiry.
- Per-tag cost attribution from real users: main-thread milliseconds, share of INP input delay,
  and transfer bytes.
- A single loader that creates every third-party script element, holds each tag until its
  consent category is granted, and applies the tag's load strategy (eager, idle, interaction,
  worker).
- A Content Security Policy generated at build time from the registry, so the registry and the
  enforced policy cannot drift apart.
- A request process for new tags with a decision inside five working days, and an expiry sweep
  that disables a tag whose owner does not renew it.

**Non-functional requirements:**

- INP p75 below 200 ms on mobile for the product, listing and cart templates.
- Third-party JavaScript transfer per template within its allowance: 250 KB gzip on listing and
  product, 120 KB on cart, 60 KB on checkout.
- Zero non-essential cookies or beacons before consent for EU sessions, verified nightly by the
  crawler in the "no answer" consent state.
- Time to detect an unregistered destination: under 10 minutes, from CSP reports.
- The loader adds at most 4 KB gzip and no render-blocking request.

**Explicitly out of scope:**

- XSS sinks, Trusted Types and nonce mechanics, owned by
  [browser security](../browser_security_and_the_client_threat_model/browser_security_and_the_client_threat_model.md).
  This study uses them.
- npm dependency confusion and lockfile provenance, owned by
  [package management and supply chain](../package_management_and_supply_chain/package_management_and_supply_chain.md).
  A bundled dependency is first-party code from the browser's view.
- Cookie attributes, `SameSite` and partitioned cookies, owned by
  [CORS, cookies and the same-origin model](../cors_cookies_and_the_same_origin_model/cors_cookies_and_the_same_origin_model.md).
- RUM pipeline design and source maps, owned by
  [frontend delivery and observability](../frontend_delivery_and_observability/frontend_delivery_and_observability.md).
  This study adds three fields to an existing beacon.
- Legal interpretation. The design records the consent category that the privacy team assigns.
  Engineering does not decide whether a tag is "strictly necessary".

---

## 2. Scale Estimation

### Traffic

| Quantity | Arithmetic | Result |
|----------|-----------|--------|
| Sessions per month | given | 9.6 M |
| Page views per session | measured | 4.5 |
| Page views per month | 9.6 M x 4.5 | 43.2 M |
| Page views per second, average | 43.2 M / (30 x 86,400) | 16.7 |
| Page views per second, peak | 3 x average | 50 |
| Mobile share | measured | 62% |
| EU share of sessions | measured | 41% |

### First crawl inventory

The first crawl (§4.1) ran 38 templates through 3 consent states, 2 markets and 2 device
profiles. It found:

| Quantity | Result |
|----------|--------|
| Distinct third-party scripts | 47 |
| Distinct vendors, grouped by registrable domain | 31 |
| Loaded by the tag manager container | 29 |
| Loaded in the HTML template by engineering | 9 |
| Loaded by another vendor's script (fourth parties) | 9 |
| Tags with no person who would claim them | 14 |
| Tags that fire before consent in the EU "no answer" state | 19 |
| Third-party requests per product page view, median | 112 |
| Third-party JS transfer on the product page, median | 610 KB gzip |

14 tags with no owner is 30% of the inventory. Those 14 cost 180 KB of the 610 KB.

### Main-thread cost

| Quantity | Source | Result |
|----------|--------|--------|
| INP p75, mobile, product template | RUM | 340 ms |
| Input delay share of that INP | `web-vitals` attribution | 150 ms |
| Input delay overlapped by a long animation frame | LoAF join | 81% of interactions |
| LoAF script time attributed to third-party `sourceURL`s | LoAF | 64% of the overlapping time |
| Third-party script time in the first 10 s, p75 mid-tier Android | LoAF | 1,850 ms |

The decisive line is the fourth. Of the input delay that INP measures, about two thirds is a
third-party script that was already running when the user tapped. Your own handlers are not the
problem on this page, so optimizing them cannot reach 200 ms.

### Third-party transfer per month

With a 55% cache hit share on repeat views, the effective third-party transfer is
610 x 0.45 + 610 x 0.55 x 0.1 = 308 KB per page view, or 43.2 M x 308 KB = 13.3 TB a month
across all users. Your users pay it in data plans and battery, not your egress bill, and on
a mid-tier phone the parse and compile of that JavaScript is the 1,850 ms above.

### Consent rates

In the EU, 54% of sessions accept all, 31% reject all and 15% ignore the banner. Before
governance, marketing tags fired for 100% of EU sessions. After the gate they fire for 54%. That
46-point drop is the number marketing hears first, and §4.7 explains why it must be on the table
before the gate ships, not after.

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

    subgraph REPO["Application repo"]
        reg("tags.json<br/>registry")
        ci{"CI checks<br/>owner, expiry,<br/>budget"}
        gen("Build step<br/>CSP + loader<br/>config")
    end

    subgraph PAGE["Browser page"]
        cmp("Consent<br/>banner")
        loader("Tag loader<br/>only creator of<br/>3P scripts")
        tags("Tags: eager,<br/>idle, facade,<br/>worker")
        rum("RUM beacon<br/>LoAF per vendor")
    end

    subgraph OPS["Observability"]
        rep("CSP report<br/>endpoint")
        crawl("Nightly crawler<br/>Playwright + CDP")
        dash("Tag scorecard<br/>per owner")
    end

    reg --> ci --> gen
    gen -->|"header + config"| loader
    cmp -->|"categories"| loader
    loader --> tags
    tags -.->|"blocked destination"| rep
    tags --> rum
    rum --> dash
    rep --> dash
    crawl --> dash
    dash -.->|"new or stale tag"| reg

    class reg base
    class ci,gen mathOp
    class cmp req
    class loader train
    class tags io
    class rum,rep,crawl io
    class dash frozen
```

### Component inventory

| Component | Owns | Runs where | Fails how |
|-----------|------|-----------|-----------|
| `tags.json` registry | the list of permitted tags and their rules | repo, reviewed by CODEOWNERS | a tag added in the tag manager but not here is blocked by CSP |
| CI checks | owner present, expiry not past, budget sums within allowance | build | a red build, which forces the renewal conversation |
| Build step | CSP header per template, loader config | build | a policy that does not match the registry is impossible by construction |
| Consent banner (CMP) | the user's choice per category, GPC detection | page | if it fails to load, every non-essential category stays denied |
| Tag loader | creating every third-party script element | page, inline, about 3 KB | if it fails, only first-party code runs, and the page still works |
| Nightly crawler | ground truth of what loads, per consent state | CI runner | a missed template, so it reads the sitemap, not a hand list |
| CSP report endpoint | detection of unregistered destinations | edge function | report floods from extensions, filtered by source |
| Tag scorecard | cost and value per tag, per owner | dashboard | stale data if RUM sampling drops, so it shows sample counts |

### Page load sequence

```mermaid
sequenceDiagram
    autonumber
    participant B as Browser
    participant E as Edge
    participant L as Tag loader
    participant C as Consent banner
    participant V as Vendor host

    B->>E: GET /product/oak-table
    E-->>B: HTML + CSP header, nonce N
    Note over B: Loader is inline, carries nonce N
    B->>L: run, consent state read from cookie
    L->>L: queue all non-necessary tags
    B->>C: load banner script, idle
    C-->>L: user grants analytics only
    L->>V: inject analytics tag, trusted by strict-dynamic
    V-->>B: tag tries beacon to unlisted host
    Note over B: connect-src blocks it, report sent
```

Step 4 is the design: the loader reads consent before anything third party runs, and it is the
only script that adds a third-party script element. Step 9 is the safety net: the browser, not a
reviewer, stops a beacon to a host the registry did not list.

---

## 4. Component Deep Dives

### 4.1 Inventory: HTML scan, crawler and CSP reports

No single source sees every tag. Each of the three below has a blind spot, and the blind spots
do not overlap.

| Source | Sees | Misses |
|--------|------|--------|
| HTML template scan | tags that engineering hard-coded | everything the tag manager adds at runtime |
| Nightly crawler (Playwright + CDP) | every request in a scripted session, with the initiator chain | tags that fire only after a scroll, a click, or a real user's cookie state |
| CSP reports from real browsers | every destination a real session tried, on every path | anything the policy already allows, so it only finds the unregistered |

The crawler is the core. It loads each template in each consent state and records, for every
request, which script started it. The initiator chain is what turns "a request to
`px.example-ads.net`" into "the session-replay tag loaded an ad pixel nobody asked for". That is
how the first crawl found the 9 fourth parties.

```ts
// crawl-tags.ts  (run: npx tsx crawl-tags.ts https://shop.example/sitemap.xml)
import { chromium, type Page } from "playwright";
import { getDomain } from "tldts";

type Hit = { url: string; type: string; bytes: number; initiator: string; parent: string };
const FIRST_PARTY = "shop.example";

async function crawl(page: Page, url: string): Promise<Hit[]> {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Network.enable");
  const pending = new Map<string, Omit<Hit, "bytes">>();
  const hits: Hit[] = [];

  cdp.on("Network.requestWillBeSent", (e) => {
    const frames = e.initiator.stack?.callFrames ?? [];
    const by = frames.find((f) => f.url)?.url ?? e.initiator.url ?? "(parser)";
    pending.set(e.requestId, {
      url: e.request.url,
      type: e.type ?? "Other",
      initiator: getDomain(by) ?? by,
      parent: getDomain(e.request.url) ?? "",
    });
  });
  // Byte counts come from CDP, not Resource Timing: cross-origin transferSize
  // is 0 in RUM unless the vendor sends Timing-Allow-Origin.
  cdp.on("Network.loadingFinished", (e) => {
    const p = pending.get(e.requestId);
    if (p) hits.push({ ...p, bytes: e.encodedDataLength });
  });

  await page.goto(url, { waitUntil: "load" });
  await page.mouse.wheel(0, 4000);            // trigger lazy tags
  await page.waitForTimeout(8000);            // idle-loaded tags fire late
  return hits.filter((h) => h.parent !== FIRST_PARTY);
}

const consentCookie = {
  none: [],
  all: [{ name: "consent", value: "necessary,analytics,marketing", domain: FIRST_PARTY, path: "/" }],
  reject: [{ name: "consent", value: "necessary", domain: FIRST_PARTY, path: "/" }],
} as const;

const browser = await chromium.launch();
for (const [state, cookies] of Object.entries(consentCookie)) {
  const ctx = await browser.newContext({ locale: "de-DE" });   // EU market profile
  await ctx.addCookies([...cookies]);
  const page = await ctx.newPage();
  const hits = await crawl(page, process.argv[2].replace("sitemap.xml", "product/oak-table"));
  const byVendor = Object.groupBy(hits, (h) => h.parent);
  for (const [vendor, rows] of Object.entries(byVendor)) {
    const kb = rows!.reduce((s, r) => s + r.bytes, 0) / 1024;
    console.log(state, vendor, `${rows!.length} req`, `${kb.toFixed(0)} KB`, `via ${rows![0].initiator}`);
  }
  await ctx.close();
}
await browser.close();
```

Group by registrable domain (`getDomain`, from the public suffix list), because `cdn.`, `api.`
and `px.vendor.com` are one vendor. Run each consent state in a fresh context: any marketing
vendor in the "none" state fires before consent. Read bytes from CDP, because the field number is
zero for most vendors (§4.2) and a budget computed from zeros is one everyone passes.

The output feeds the registry. Each vendor that appears and has no registry entry opens a
ticket assigned to whoever owns the template, with the initiator chain attached.

### 4.2 `tags.json` registry and per-tag attribution

The registry is a JSON file in the application repository, protected by a CODEOWNERS rule that
requires one approval from the privacy team and one from the front-end platform team.

```json
{
  "id": "session-replay-a",
  "vendor": "replay-a.example",
  "owner": "growth-analytics@shop.example",
  "purpose": "funnel drop-off diagnosis on cart and checkout",
  "consent": "analytics",
  "pages": ["cart", "checkout"],
  "strategy": "idle",
  "src": "https://cdn.replay-a.example/r.js",
  "connect": ["https://ingest.replay-a.example"],
  "img": [],
  "frame": [],
  "budget": { "kb": 48, "mainThreadMs": 120 },
  "expires": "2027-03-31",
  "pci": false
}
```

Every field is a decision made once, in writing. `owner` is a distribution list, because people
change teams and tags outlive them. `expires` is at most two quarters out. `pages` limits the tag
to templates where its purpose applies: this replay tag loaded on all 38 templates and needs 2.

**Attribution in the field.** The cost of a tag on a real phone is a number only RUM can
produce. The Long Animation Frames API reports each frame of 50 ms or more, with the scripts
that ran in it. Join that with INP attribution and you get, per vendor, the share of input
delay that the vendor caused.

```js
// BROKEN: long tasks say a task happened, never whose it was.
new PerformanceObserver((list) => {
  for (const t of list.getEntries()) {
    report({ name: "longtask", ms: t.duration });   // "320 ms of something"
  }
}).observe({ type: "longtask", buffered: true });

// BROKEN: field bytes per vendor from Resource Timing.
const kb = performance.getEntriesByType("resource")
  .filter((r) => !r.name.startsWith(location.origin))
  .reduce((s, r) => s + r.transferSize, 0) / 1024;  // ~0: no Timing-Allow-Origin
```

Both numbers are wrong in a way that helps the tags. The first assigns no owner, so the
conversation stops at "the main thread is busy". The second reads zero for every cross-origin
response that lacks a `Timing-Allow-Origin` header, which is most of them, so every vendor
appears to be free.

```js
// FIX: per-vendor main-thread time and INP share, from LoAF (Chromium only).
import { onINP } from "web-vitals/attribution";

const vendorOf = (url) => {  // dashboard re-groups with the public suffix list (co.uk)
  if (!url) return "(unattributed)";
  const host = new URL(url).hostname;
  return host.endsWith(location.hostname) ? "first-party" : host.split(".").slice(-2).join(".");
};

const loadMs = new Map();
new PerformanceObserver((list) => {
  for (const frame of list.getEntries()) {
    for (const s of frame.scripts) {
      const v = vendorOf(s.sourceURL);
      loadMs.set(v, (loadMs.get(v) ?? 0) + s.duration);
    }
  }
}).observe({ type: "long-animation-frame", buffered: true });

onINP((m) => {
  const inInp = new Map();
  for (const frame of m.attribution.longAnimationFrameEntries) {
    for (const s of frame.scripts) {
      const v = vendorOf(s.sourceURL);
      inInp.set(v, (inInp.get(v) ?? 0) + s.duration);
    }
  }
  report({
    name: "INP", value: m.value, inputDelay: m.attribution.inputDelay,
    vendorsInInp: Object.fromEntries(inInp),       // who was running during the tap
    vendorsLoad: Object.fromEntries(loadMs),       // who ran during the whole visit
  });
}, { reportAllChanges: false });
```

**Two attribution limits to state on the dashboard.** LoAF is Chromium only, so the numbers
describe Chrome and Edge users, which is 71% of this site's mobile sessions. And LoAF reports no
script attribution for code in a cross-origin iframe, a worker or a service worker. A tag you
move into a worker (§4.4) disappears from this table even if its main-thread proxy still costs
time. Track the Partytown main-thread library as its own row so the win is not overstated.

The output, 28 days after the attribution build shipped, for the product template on mobile:

| Tag | Owner | Consent | KB gzip | Main thread p75 | Share of INP input delay | Decision |
|-----|-------|---------|---------|-----------------|--------------------------|----------|
| Tag manager container | marketing-ops | n/a | 96 | 410 ms | 22% | keep, prune contents |
| Session replay A | growth-analytics | analytics | 48 | 380 ms | 19% | limit to cart and checkout |
| A/B testing B | product | functional | 71 | 290 ms | 14% | keep, server-side for 3 tests |
| Chat widget C | support | functional | 214 | 260 ms | 9% | facade (§4.3) |
| Ad pixel D | paid-social | marketing | 38 | 150 ms | 6% | worker (§4.4) |
| Ad pixel E | paid-search | marketing | 22 | 90 ms | 3% | worker (§4.4) |
| Reviews widget F | ecommerce | functional | 64 | 120 ms | 4% | load on scroll into view |
| Heatmap G | (none) | analytics | 41 | 140 ms | 5% | removed, no owner after 14 days |
| Survey H | (none) | analytics | 29 | 60 ms | 2% | removed, no owner after 14 days |
| 5 more unowned tags | (none) | mixed | 110 | 230 ms | 7% | removed |
| 19 remaining tags | various | mixed | 88 | 170 ms | 9% | keep within budget |

The table is the first artifact that marketing has seen with their tags as rows and a cost in
each cell. §4.7 is about what happens in that meeting.

### 4.3 Facades for interaction-only embeds

A facade is a lightweight stand-in that looks like the embed and loads the real thing on
interaction. Chrome's documentation gives the reference case: a 3 KB facade in place of a
540 KB video player that loads on click. The chat widget here is the same shape: 214 KB of
JavaScript and an iframe, for a feature that 1.8% of product page sessions open.

```html
<!-- BROKEN: the vendor snippet, verbatim from the vendor's install guide -->
<script async src="https://widget.chat-c.example/loader.js" data-account="8821"></script>
<!-- 214 KB, 260 ms of main thread on every product page, for 1.8% of sessions -->
```

```html
<!-- FIX: a real button that loads the vendor on intent and opens it on click -->
<button type="button" class="chat-launcher" aria-haspopup="dialog">
  <svg aria-hidden="true" width="20" height="20"><use href="#icon-chat"></use></svg>
  <span>Chat with us</span>
</button>
<script type="module" nonce="{{nonce}}">
  const btn = document.querySelector(".chat-launcher");
  let ready;
  const load = () => (ready ??= new Promise((resolve, reject) => {
    const s = document.createElement("script");   // trusted via 'strict-dynamic'
    s.src = "https://widget.chat-c.example/loader.js";
    s.dataset.account = "8821";
    s.onload = () => window.ChatC.onReady(resolve);
    s.onerror = reject;
    document.head.append(s);
  }));
  // Warm on intent so the click feels instant, open on click.
  btn.addEventListener("pointerenter", load, { once: true });
  btn.addEventListener("focus", load, { once: true });
  btn.addEventListener("click", async () => {
    btn.setAttribute("aria-busy", "true");
    try { await load(); window.ChatC.open(); btn.hidden = true; }
    catch { location.href = "/help/contact"; }      // vendor down: fall back to a page
    finally { btn.removeAttribute("aria-busy"); }
  });
</script>
```

Four rules make a facade correct rather than merely fast:

1. **It is a real `<button>` with a visible name.** A facade built from a `div` with a click
   handler fails WCAG 2.1.1 and 4.1.2 (see
   [accessibility and WCAG](../accessibility_and_wcag/accessibility_and_wcag.md)). The vendor's
   own launcher often has the same defect, and the facade is your chance to fix it.
2. **Warm on intent.** `pointerenter` and `focus` start the download 150 to 300 ms before a
   typical click, which hides most of the load on a fast connection.
3. **Reserve the space.** The facade has the same box as the vendor launcher, so the swap
   causes no layout shift.
4. **Have a failure path.** If the vendor is down, the click goes to a contact page. Without
   this, the facade turns a vendor outage into a dead button.

Facades fit embeds that do nothing until the user acts: chat, video, maps, social embeds and
schedulers. Analytics and session replay observe the page from load, so they need §4.4.

### 4.4 Partytown workers and sandboxed iframes

**Partytown** runs a third-party script in a web worker and gives it what looks like
synchronous DOM access. The worker calls the DOM through JavaScript proxies. Each call is
forwarded to the main thread, either through `Atomics.wait` on a shared buffer (the faster path,
which needs a cross-origin-isolated page for `SharedArrayBuffer`) or through a synchronous XHR
that a service worker answers. Partytown's own docs list the trade-offs, and each one decides
whether a tag qualifies:

| Partytown trade-off | Consequence for tag selection |
|---------------------|-------------------------------|
| DOM operations from the worker are throttled and slower | a tag that builds UI (dialogs, forms, widgets) is a poor fit |
| `event.preventDefault()` has no effect | a tag that intercepts clicks or form submits breaks |
| the vendor host needs CORS headers, or you proxy it | each tag needs a CORS check or a proxy route, and a `connect-src` entry for the script URL |
| `pagehide`, `visibilitychange` and `beforeunload` handlers are unreliable at real unload | a tag that sends its last beacon at exit loses that beacon |
| cookies cannot be read or set in Partytown-created cross-origin iframes | a pixel that depends on a third-party iframe cookie stops matching |

The good fits are fire-and-forget pixels that read the URL and the data layer and send a beacon:
ad conversion pixels, some analytics tags. Partytown's docs name Google Tag Manager and the
Facebook Pixel as the kind of script it suits. The bad fits are anything with UI and anything
that must send a beacon at unload.

```html
<script nonce="{{nonce}}">
  partytown = {
    forward: ["dataLayer.push", "fbq"],              // main-thread calls queued into the worker
    resolveUrl(url, location, type) {
      if (type === "script" && url.hostname === "connect.ads-d.example") {
        const proxy = new URL("https://shop.example/3p-proxy/ads-d");
        proxy.searchParams.set("u", url.href);       // vendor sends no CORS headers
        return proxy;
      }
      return url;
    },
  };
</script>
<script nonce="{{nonce}}" src="/~partytown/partytown.js"></script>
<script type="text/partytown" src="https://connect.ads-d.example/pixel.js"></script>
```

The proxy route is a new piece of first-party infrastructure that serves a vendor's bytes from
your origin. Restrict it to an allowlist of exact vendor URLs. An open proxy on your origin is a
worse problem than the INP it fixes.

**Sandboxed iframe for a tag that needs a DOM of its own.** Some tags cannot run in a worker
but do not need your DOM either. Run them in a sandboxed iframe on a separate origin and send
them events with `postMessage`. Shopify's platform does this at scale: app pixels run in a
"strict" sandbox built on web workers, custom pixels run in a "lax" sandbox that is an iframe
with `sandbox="allow-scripts allow-forms"`, and neither can read the top frame's DOM. The cost
is the same one Shopify documents: a pixel that scrapes form fields for an email address stops
working, and each event the tag needs must be published to it explicitly. That cost is the
point. The tag receives the events you choose, not the page.

`sandbox="allow-scripts"` without `allow-same-origin` gives the frame an opaque origin, so it
cannot read its own cookies or the parent's storage. Its network destinations still need the
frame's own CSP, served by `tags.shop-sandbox.example`.

### 4.5 Generated CSP: `connect-src`, `img-src`, `frame-src`

A policy document says "tags must be approved". A Content Security Policy makes the browser
refuse a request that was not approved. The registry is the approval, so the policy must be
generated from it, never written by hand.

There is one CSP fact that decides the whole design. The site uses a nonce with
`'strict-dynamic'` (the shape the
[browser security module](../browser_security_and_the_client_threat_model/browser_security_and_the_client_threat_model.md)
§6.6 recommends). Under `'strict-dynamic'`, a script that a trusted script creates is itself
trusted, and **host allowlists in `script-src` are ignored**. That is what lets a tag manager
work under a strict policy. It also means `script-src` cannot limit which vendors the tag
manager loads. The enforcement moves to the directives that govern where data goes:

| Directive | Governs | Why it is the enforcement point |
|-----------|---------|---------------------------------|
| `connect-src` | `fetch`, XHR, `WebSocket`, `EventSource`, `navigator.sendBeacon` | beacons and skimmers exfiltrate through these calls |
| `img-src` | image pixels, including the classic 1x1 tracking GIF | a pixel tag that is not listed cannot report |
| `frame-src` | iframes the page creates | vendor frames, sync iframes, sandboxed tag frames |
| `script-src` with nonce and `'strict-dynamic'` | which scripts may start the chain | only the loader and first-party bundles carry the nonce |

```ts
// build/csp.ts: the registry is the policy. Run in CI and at build.
import { readFileSync } from "node:fs";

type Tag = {
  id: string; owner: string; consent: string; pages: string[];
  connect: string[]; img: string[]; frame: string[];
  budget: { kb: number; mainThreadMs: number }; expires: string; pci: boolean;
};
const tags: Tag[] = JSON.parse(readFileSync("tags.json", "utf8"));
const ALLOWANCE_KB: Record<string, number> = { listing: 250, product: 250, cart: 120, checkout: 60 };

export function checkRegistry(today = new Date()): string[] {
  const errors: string[] = [];
  for (const t of tags) {
    if (!t.owner.includes("@")) errors.push(`${t.id}: no owner`);
    if (new Date(t.expires) < today) errors.push(`${t.id}: expired ${t.expires}, owner must renew`);
  }
  for (const [page, kb] of Object.entries(ALLOWANCE_KB)) {
    const used = tags.filter((t) => t.pages.includes(page)).reduce((s, t) => s + t.budget.kb, 0);
    if (used > kb) errors.push(`${page}: tags declare ${used} KB, allowance ${kb} KB`);
  }
  return errors;
}

export function policyFor(page: string, nonce: string): string {
  const onPage = tags.filter((t) => t.pages.includes(page) && (page !== "checkout" || t.pci));
  const list = (k: "connect" | "img" | "frame") =>
    [...new Set(onPage.flatMap((t) => t[k]))].sort().join(" ");
  return [
    `script-src 'nonce-${nonce}' 'strict-dynamic' 'unsafe-inline' https:`,
    `connect-src 'self' ${list("connect")}`,
    `img-src 'self' data: ${list("img")}`,
    `frame-src ${list("frame") || "'none'"}`,
    `object-src 'none'`, `base-uri 'none'`, `frame-ancestors 'self'`,
    `report-to csp`,
  ].join("; ");
}

const errors = checkRegistry();
if (errors.length) { console.error(errors.join("\n")); process.exit(1); }
```

`'unsafe-inline' https:` in `script-src` is inert in browsers that support nonces and
`'strict-dynamic'`. It is there only for old browsers that ignore both. The checkout filter
(`t.pci`) is the PCI DSS 6.4.3 inventory expressed as code: only tags marked as justified for
the payment page can reach it.

**Rollout.** The policy shipped as `Content-Security-Policy-Report-Only` for 21 days before
enforcement. Reports arrive at a `Reporting-Endpoints` URL as JSON. The first week produced
6.0 M reports. Three filters cut that to signal:

1. Drop reports whose `sourceFile` or `blockedURL` scheme is `chrome-extension:`,
   `moz-extension:` or `safari-web-extension:`. That removed 71%.
2. Group the rest by blocked registrable domain and by the page template.
3. Alert on a domain that is new in the last 24 hours and seen on at least 50 distinct
   sessions. Below 50 sessions it is usually one user's extension or malware on their machine.

After enforcement, a tag published in the tag manager without a registry entry still loads,
because it inherits trust through the container, but it cannot send a beacon. The marketer sees no
data in the vendor dashboard, and the CSP alert names the domain within 10 minutes. That pair, a
broken tag plus a precise alert, brought every later tag through the registry without policing.

### 4.6 Consent gate in the tag loader

The most common consent defect is an ordering bug. The banner and the tags are independent
scripts, so the tags fire on page load and the banner asks afterwards.

```html
<!-- BROKEN: both load in parallel. The container fires "All Pages" tags at once. -->
<head>
  <script async src="https://www.googletagmanager.com/gtm.js?id=GTM-XXXX"></script>
  <script async src="https://cmp.example/banner.js"></script>
</head>
<!-- Crawler, EU "no answer" state: 19 tags fire, 11 set cookies, before any click. -->
```

Two variants of the same defect hide inside "compliant" setups. A tag configured to "respect
consent" often reads the consent state on its first call, after it already wrote a cookie. And a
consent-mode setup in **advanced** mode loads Google tags before consent by design and sends
cookieless pings while consent is `denied`. Whether advanced mode is acceptable is a legal
decision for each market. Engineering's job is to make the choice explicit, and to make basic
mode possible, where nothing loads until the user grants the category.

```ts
// FIX: tag-loader.ts, inlined in <head> with the nonce. The ONLY creator of 3P scripts.
type Category = "necessary" | "functional" | "analytics" | "marketing";
type Strategy = "eager" | "idle" | "interaction" | "worker";
type Tag = { id: string; src: string; consent: Category; strategy: Strategy };

const granted = new Set<Category>(["necessary"]);
const queue: Tag[] = [];

export function boot(tags: Tag[], stored: Category[] | null) {
  // Default deny. A missing or unreadable cookie means "no answer", not "yes".
  for (const c of stored ?? []) granted.add(c);
  applyGpc();
  for (const t of tags) granted.has(t.consent) ? schedule(t) : queue.push(t);
}

export function onConsentChange(next: Category[]) {
  const revoked = [...granted].some((c) => c !== "necessary" && !next.includes(c));
  if (revoked) {
    // A running script cannot be unloaded. Persist the choice, clear its cookies, reload.
    document.cookie = `consent=${next.join(",")}; path=/; max-age=15552000; SameSite=Lax; Secure`;
    location.reload();
    return;
  }
  for (const c of next) granted.add(c);
  applyGpc();
  for (let i = queue.length - 1; i >= 0; i--) {
    if (granted.has(queue[i].consent)) schedule(queue.splice(i, 1)[0]);
  }
}

function applyGpc() {
  // Global Privacy Control: a legal opt-out of sale or sharing in California and Colorado.
  if ((navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl) {
    granted.delete("marketing");
  }
}

function schedule(t: Tag) {
  if (t.strategy === "eager") return inject(t);
  if (t.strategy === "idle") {
    return "requestIdleCallback" in window
      ? requestIdleCallback(() => inject(t), { timeout: 4000 })
      : setTimeout(() => inject(t), 2000);
  }
  if (t.strategy === "worker") return inject(t, "text/partytown");
  // "interaction" tags are owned by their facade (§4.3) and never injected here.
}

function inject(t: Tag, type?: string) {
  const s = document.createElement("script");
  s.src = t.src;
  s.async = true;
  if (type) s.type = type;
  s.dataset.tag = t.id;          // lets the crawler map a DOM script back to the registry
  document.head.append(s);       // trusted through 'strict-dynamic': no nonce needed
  if (type) window.dispatchEvent(new CustomEvent("ptupdate"));  // Partytown rescans
}
```

Three properties make this a gate:

- **Default deny.** With no stored choice, only `necessary` is granted. The crawler's "none"
  state checks this every night, and any marketing domain in that state fails the run.
- **Revocation reloads.** GDPR requires that withdrawing consent is as easy as giving it. A
  script that already runs cannot be removed from memory, so the honest implementation persists
  the new choice and reloads the page. Withdrawal is rare (0.4% of sessions here), so the
  reload costs little.
- **One code path.** Because the loader is the only creator of third-party scripts, "which
  tags respect consent" has one answer, and it is in one file. The tag manager container is
  itself a registry entry in the `functional` category, and inside it every tag carries a
  consent trigger. `gtm.blocklist` set to `["nonGoogleScripts"]` before the container loads
  stops a marketer from publishing a custom HTML tag that bypasses the loader entirely.

For Google tags, set the consent-mode defaults before the container loads, so the container
starts in the denied state even if the banner is slow:

```html
<script nonce="{{nonce}}">
  window.dataLayer = window.dataLayer || [];
  function gtag() { dataLayer.push(arguments); }
  gtag("consent", "default", {
    ad_storage: "denied", analytics_storage: "denied",
    ad_user_data: "denied", ad_personalization: "denied",
    wait_for_update: 500,
  });
  dataLayer.push({ "gtm.blocklist": ["nonGoogleScripts"] });
</script>
```

### 4.7 Tag budget agreement with marketing

Every mechanism above can be technically correct and still fail, because the people who add
tags can route around engineering. They can buy a vendor's "no-code" plugin, ask the vendor to
inject through an existing tag, or escalate to a vice president with a revenue number.
Governance holds only if marketing gets something they value from it.

**Coverage drop.** "Your marketing tags will fire for 54% of EU sessions instead
of 100%." Say it before the gate ships, with the legal reason, and with the privacy team in the
room. If marketing finds out from a dashboard drop, they will treat the governance program as
the cause of lost attribution, and they will be partly right.

**What marketing gets:**

1. **Faster approval.** The request form has eight fields and a five-working-day decision.
   Before, a tag request that needed engineering waited for a sprint, which is why marketing
   used the tag manager to avoid engineering.
2. **Cleaner data.** Unowned tags and duplicates inflate conversion counts. Removing two
   duplicate conversion pixels here fixed a 9% over-count that marketing had already
   suspected.
3. **A byte allowance they control.** Each template has an allowance (250 KB on product). The
   registry shows how much is used. Marketing can add a tag without engineering approval of the
   cost, as long as the sum stays within the allowance. To add a 60 KB tag to a full template,
   they choose which tag to remove. Engineering no longer decides which tag matters more, and
   marketing owns that trade.
4. **Evidence for the vendor conversation.** A table that says "your pixel costs 150 ms of main
   thread on a mid-tier phone" is something marketing can take to the vendor's account manager.
   Two vendors shipped lighter builds within a quarter of seeing their row.

**Holdout experiment.** A 5% traffic holdout ran for 14 days with every
non-essential tag removed. Conversion in the holdout was 1.1% higher (95% interval 0.5% to
1.7%). That number did not mean "remove all tags". It meant every tag had to show a value
greater than its share of that 1.1%, and it gave both sides one number to argue from.

| Decision | Owner | Engineering's role |
|----------|-------|-------------------|
| Whether a tag earns its cost | the requesting team | supply the cost |
| Consent category of a tag | privacy team | enforce it in the loader |
| Byte allowance per template | front-end platform with product | measure it and fail the build over it |
| Load strategy (eager, idle, facade, worker) | front-end platform | implement it |
| Vendor selection | the requesting team, procurement | security review of what the script does |
| Removing an unowned tag | front-end platform, after 14 days' notice | announce, wait, remove |

The last row is the Telegraph's rule (§6): remove what nobody claims, and wait for someone to
complain. Here, of the 14 unowned tags, 2 were claimed in the 14-day window and 12 were
removed. Nobody asked for any of the 12 back.

---

## 5. Design Decisions & Tradeoffs

### 5.1 Per-tag options

| Option | Main-thread cost | Data fidelity | Engineering cost | Use when |
|--------|------------------|---------------|------------------|----------|
| Remove | none | none | none | no owner, or value below cost in the holdout |
| Limit to pages | full, on fewer pages | full where it runs | registry edit | purpose applies to a few templates |
| Idle load | full, after the critical window | loses events before load | none | analytics that tolerates a 2 to 4 s delay |
| Facade | none until intent | full after open | about one day per embed | the embed does nothing until the user acts |
| Worker (Partytown) | proxy cost only | loses unload beacons, `preventDefault` | CORS check or proxy route | fire-and-forget pixels |
| Sandboxed iframe | off the main document | only events you publish | event bridge per tag | tag needs a DOM but not yours |
| Server-side tagging | none in the browser | depends on what you forward | a tagging server to run | high-volume conversion events, data minimization |

### 5.2 Tag manager container vs repository tags

| Concern | Tag manager container | Tags in the repository |
|---------|----------------------|------------------------|
| Speed of change | minutes, no deploy | a deploy |
| Review | none by default | code review, CODEOWNERS |
| CSP fit | needs `'strict-dynamic'`, cannot be host-restricted | full control |
| Who can break the page | 23 publishers | engineers |
| Verdict | keep for marketing tags, limited by `gtm.blocklist` and the generated `connect-src` | required for checkout, consent banner and loader |

### 5.3 Consent mode: basic vs advanced

| | Basic | Advanced |
|---|---|---|
| Google tags before consent | do not load | load, consent defaults to `denied` |
| Data sent while denied | nothing | cookieless pings (timestamp, user agent, referrer, consent state) |
| Conversion modeling | general model | advertiser-specific model |
| Legal posture | the conservative default | a decision for the privacy team, per market |

The design ships basic mode in the EU and lets the privacy team change one flag per market. The
engineering point is that the choice is visible and reversible.

---

## 6. Real-World Implementations

**Ticketmaster UK and the Inbenta chatbot.** In 2018, attackers modified the JavaScript of a chatbot from the vendor Inbenta, which Ticketmaster had placed on its payment page, and harvested card data. The UK Information Commissioner's Office fined Ticketmaster UK GBP 1.25 million on 2020-11-13, down from GBP 1.5 million in its notice of intent. The ICO's reasoning is the governance lesson: Ticketmaster had not assessed the risk of a chatbot on a payment page, and it had assessed the vendor in 2013 and then not until 2018, which the ICO called too long an interval. Ticketmaster said it would appeal. This is the case for the `pci` field in the registry and for expiry dates that force a re-review.

**polyfill.io, 2024.** The `cdn.polyfill.io` domain and its GitHub account changed hands in February 2024 to a company called Funnull. In late June 2024, Sansec reported that the service was injecting malicious redirects into more than 100,000 sites that loaded the script. Cloudflare and Fastly stood up their own mirrors, and Cloudflare rewrote `polyfill.io` links automatically for sites on its network. The owners denied the allegations. The lesson is that a script that was harmless for a decade can change owner without any change on your side, which is why a domain's registrant change appears in the security module's §14 incident and why the CSP alert keys on new destinations rather than on new scripts.

**The Telegraph's tag cleanup.** web.dev's guide to third-party governance cites the Telegraph's web team, which removed old tags whose requester it could not identify, on the reasoning that the owner of a needed tag would get in touch. Nobody did. The same guide recommends a named owner per tag, legal review before performance review, scheduled audits, and a cap on the number of tags per page type checked with Lighthouse CI. §4.7's 14-day rule is that practice with a notice period.

**Shopify Web Pixels.** Shopify runs merchants' tracking code in sandboxes rather than in the storefront document. App pixels run in a "strict" sandbox on web workers, where code that touches `window.document` does not work and network requests must support CORS. Custom pixels run in a "lax" sandbox, an iframe with `allow-scripts` and `allow-forms` that cannot reach the top frame. Pixels receive published events and honor the customer's consent signals. This is §4.4 run as a platform for millions of stores, and Shopify documents the same cost: form-scraping features stop working.

**Partytown and Next.js.** Partytown (`QwikDev/partytown`, v1.0.6 on 2026-12-01) moves opt-in scripts marked `type="text/partytown"` into a web worker, preferring an `Atomics`-based bridge that its docs describe as roughly 10 times faster than the service-worker fallback. Next.js exposes it as `<Script strategy="worker">` behind the experimental `nextScriptWorkers` flag, which its docs state does not work with the App Router. Next.js also ships `@next/third-parties`, whose `YouTubeEmbed` uses `lite-youtube-embed`, a facade.

**Lighthouse 13.** Lighthouse 13 (2025-10-10) moved to performance insights: `third-parties-insight` replaced `third-party-summary`, and the `third-party-facades` audit was removed. A CI budget that keyed on the old audit IDs fails silently on upgrade, so key it on the registry's declared bytes plus the crawler's measured bytes, which no Lighthouse version change can rename.

**Regulators and pixels.** In September 2025 the French CNIL fined SHEIN's Irish subsidiary EUR 150 million for cookies placed before consent and for an opt-out that had no effect, and fined Google a total of EUR 325 million in a decision that covered cookies at account sign-up and ads in Gmail. On 2024-08-30 Sweden's IMY fined the pharmacy Apoteket SEK 37 million and Apohem SEK 8 million after a Meta Pixel sub-feature, once enabled, sent customer data to Meta. The Apoteket case is the one engineers should remember: the defect was a vendor setting toggled inside a tag, which no code review of the site would have seen.

**How common this is.** The HTTP Archive Web Almanac 2025 found that at least 90% of pages load one or more third parties in every rank group, with a median of 79 third-party requests per mobile page and 106 for the top 1,000 sites. `googletagmanager.com` and `google-analytics.com` are in the top 10 third-party domains, and `facebook.com` is the only non-Google domain in it, on 21% of pages.

---

## 7. Technologies & Tools

| Tool | Role here | Note |
|------|-----------|------|
| Playwright | nightly crawler, one context per consent state | CDP session for initiator chains and byte counts |
| Chrome DevTools Protocol | `Network.requestWillBeSent` initiator, `Network.loadingFinished` bytes | Chromium only, which is fine for a crawler |
| tldts | registrable-domain grouping | public suffix list, so `co.uk` groups correctly |
| web-vitals | INP attribution with LoAF entries | the attribution build, about 3 KB more |
| Long Animation Frames API | per-script main-thread time in the field | Chrome 123+, no cross-origin iframe or worker attribution |
| Partytown | worker execution for fire-and-forget pixels | `QwikDev/partytown` v1.0.6 |
| Google Tag Manager | marketing tag container | `gtm.blocklist`, consent triggers, CSP nonce propagation |
| Consent management platform | banner, category choice, TCF strings | must be loaded by the loader, not beside it |
| Lighthouse CI | per-template budget check in CI | key budgets on registry bytes, not audit IDs |
| Reporting API | CSP violation delivery | `Reporting-Endpoints` header plus `report-to` |

---

## 8. Operational Playbook

### Adding a tag

1. The requester fills the form: vendor, purpose, owner list, pages, consent category, data
   sent, expected value, expiry.
2. The privacy team assigns the consent category inside 2 working days.
3. The front-end platform team runs the crawler against the vendor's test page, records bytes
   and destinations, and proposes a load strategy.
4. A pull request adds the registry entry. CI checks the allowance and generates the CSP.
5. Marketing publishes the tag in the container after the deploy. If they publish first, the
   tag loads but its beacons are blocked and the CSP alert names it.

### Weekly and quarterly

- Weekly: every new CSP destination is added to a registry entry or traced and removed. A tag
  over its declared budget for 7 days is flagged to its owner.
- Quarterly: CI fails on entries that expire within 14 days, so renewals happen in a planned
  window. A 7-day holdout at 2% refreshes the cost-of-all-tags number.

### Runbook: unregistered destination alert

1. Read the blocked domain and the template from the alert.
2. Re-run the crawler on that template with all consents granted. Read the initiator of the
   request. In most cases it is a registered vendor loading a new fourth party.
3. If the initiator is a registered tag, contact its owner and the vendor. Do not add the
   destination to `connect-src` until the owner states what it receives.
4. If the initiator is unknown, or the request carries form data, treat it as a security
   incident and follow the skimmer response in the
   [browser security module](../browser_security_and_the_client_threat_model/browser_security_and_the_client_threat_model.md)
   §14. The CSP already blocks the send. Find out what else the script does.

### Runbook: INP regression after a marketing publish

1. Compare `vendorsInInp` for the last 24 hours against the previous 7 days.
2. If one vendor's share rose, pause its tag in the container. The loader keeps the page
   working without it.
3. Ask the owner to restore it with a lighter strategy, or to accept a budget breach in writing
   with an end date.

---

## 9. Common Pitfalls & War Stories

### 9.1 Session replay on all 38 templates, checkout included

The replay tag ran on all 38 templates, including the checkout, where it captured keystrokes in
the address fields. Its masking setting covered `input[type=password]` and nothing else.
Limiting it to its stated purpose (`pages: ["cart", "checkout"]`, masking on every input, card
fields already in the provider's iframe) removed it from 36 templates. **Impact:** 380 ms of main
thread off the product page at p75, and 48 KB off 36 templates.

### 9.2 Resource Timing `transferSize` read as 0

The first budget dashboard read Resource Timing `transferSize` in the field and showed every
vendor under budget. 41 of 47 vendors sent no `Timing-Allow-Origin` header, so their sizes read
as 0. **Impact:** the budget looked green for six weeks while third-party transfer was 610 KB
against a 250 KB allowance. Bytes moved to the crawler (§4.1).

### 9.3 Consent banner loaded in parallel with the tags

The broken snippet in §4.6 shipped for two years. The nightly crawler's first "none" run found 19
tags firing and 11 setting cookies before any choice. **Impact:** after the loader shipped, the
"none" state shows zero non-essential requests, and marketing tags fire for 54% of EU sessions
instead of 100%. Marketing knew in advance (§4.7), so the drop was planned rather than an
escalation.

### 9.4 LoAF blind spot after the Partytown move

Moving two ad pixels into Partytown cut their LoAF time to zero, and the dashboard reported a
240 ms win. INP p75 moved by 70 ms. The difference was LoAF's blind spot: worker code has no
attribution, and the Partytown main-thread library, which applies the proxied DOM writes, was
grouped under "first-party". **Impact:** a separate row for the Partytown library, and a rule that
every strategy change is judged on INP p75, never on the vendor's own row.

### 9.5 Partytown proxy route as an open relay

The first Partytown proxy route forwarded any `u=` parameter. A scanner found it within 9 days and
used it to fetch arbitrary URLs from the site's origin. **Impact:** the route now accepts only exact
URLs listed in the registry's `src` fields and returns 404 for everything else.

### 9.6 Metrics 90 days after the registry shipped

| Metric | Before | After |
|--------|--------|-------|
| Third-party scripts | 47 | 24 |
| Tags with no owner | 14 | 0 |
| Third-party JS on product page, gzip | 610 KB | 231 KB |
| INP p75, mobile, product template | 340 ms | 178 ms |
| LCP p75, mobile, product template | 2.9 s | 2.3 s |
| Tags firing before consent, EU "no answer" | 19 | 0 |
| Time to detect a new destination | unknown | under 10 min |
| Duplicate conversion over-count | 9% | 0% |

---

## 10. Capacity Planning

| Item | Arithmetic | Result |
|------|-----------|--------|
| RUM beacons at 10% sampling | 43.2 M x 0.1 | 4.3 M/month |
| RUM storage, 13 months | 4.3 M x 2.4 KB x 13 | 134 GB |
| CSP reports kept after filtering | 0.9 M x 1.1 KB | about 1 GB/month |
| CSP endpoint peak | 50 page views/s x 0.6 reports (week one) | 30 req/s |
| Crawler runner time | 11.4 min/night x 30 | 5.7 h/month |
| Registry review load | 6 tag requests/month x 1.5 h | 9 h/month |

The crawler matrix grows with templates x consent states x markets: two more markets double it
to 912 loads, still 23 minutes at 8 workers. Review load grows with marketing activity, and one
platform engineer at 20% covers it. The CSP endpoint is the only spiky part, so it runs at the
edge, samples at 5% after enforcement, and drops extension reports before storage.

---

## 11. Interview Discussion Points

**Q: How do you find out which third-party scripts a site actually runs?**
**Short:** Combine an HTML scan, a nightly crawler that records each request's initiator per consent state, and CSP reports from real browsers.
No one source is enough. The HTML scan misses everything the tag manager adds at runtime. A Playwright crawler with a CDP session sees runtime tags and, through `Network.requestWillBeSent`'s initiator stack, which script loaded which, which is how fourth parties appear. It still misses tags that need a real user's state or a scroll path the script did not take. CSP Report-Only reports from real browsers fill that gap, because every session reports every destination the policy did not list. Run the crawler in at least three consent states, because the "no answer" state is your legal test.

**Q: Why can't `script-src` restrict which vendors a tag manager loads?**
**Short:** Under `'strict-dynamic'`, scripts created by a trusted script are trusted and host allowlists in `script-src` are ignored.
A nonce plus `'strict-dynamic'` is the policy shape that works with a tag manager, because the container creates scripts at runtime that cannot carry the nonce. The price is that the host list you might write in `script-src` is ignored. Enforcement therefore moves to `connect-src`, `img-src` and `frame-src`, which govern where data goes. A tag that loads without approval cannot send a beacon, which is the outcome that matters for both privacy and skimming. Add `gtm.blocklist` with `nonGoogleScripts` so the container itself cannot publish custom HTML tags that bypass your loader.

**Q: How do you attribute INP to a specific third-party tag?**
**Short:** Join the web-vitals INP attribution with Long Animation Frames entries and sum script durations by the script's sourceURL domain.
The `web-vitals` attribution build gives input delay, processing and presentation for the INP interaction, plus the LoAF entries that overlapped it. Each LoAF entry lists scripts with `sourceURL` and `duration`, so summing by registrable domain gives each vendor's share of the delay the user felt. State the limits: LoAF is Chromium only, it reports only the URL for a `no-cors` cross-origin script, and it gives no attribution for workers or cross-origin iframes. So a tag moved into a worker vanishes from the table while its main-thread proxy still costs time.

**Q: Why are third-party byte counts from RUM usually wrong?**
**Short:** Resource Timing reports 0 bytes for a cross-origin response unless the vendor sends a Timing-Allow-Origin header.
`transferSize`, `encodedBodySize` and `decodedBodySize` are zeroed for cross-origin resources without `Timing-Allow-Origin`, and most vendors do not send it. A byte budget computed from field data therefore shows most vendors as free. Measure bytes in the lab with CDP's `Network.loadingFinished` `encodedDataLength`, which is exact, and keep the field for milliseconds, which LoAF does attribute.

**Q: What is a facade and when does it not apply?**
**Short:** A facade is a light stand-in that loads the real embed on interaction, and it does not fit tags that must observe the page before any action.
Chat, video, maps and schedulers do nothing until the user acts, so a button that warms the vendor script on `pointerenter` or `focus` and opens it on click removes the whole cost from every page view that never opens it. Chrome's reference example is a 3 KB facade for a 540 KB player. It must be a real `<button>` with a name, reserve the vendor's box to avoid layout shift, and fall back to a page if the vendor fails. Analytics and session replay observe the page from load, so a facade defeats their purpose, and they need idle loading, a worker, or removal.

**Q: When would you move a tag into a web worker, and what breaks?**
**Short:** Move fire-and-forget pixels into a worker with Partytown, and expect slow DOM access, no preventDefault, CORS needs and lost unload beacons.
Partytown proxies DOM calls from the worker to the main thread through `Atomics` or a service-worker sync XHR, so a pixel that reads the URL and the data layer and sends a beacon runs well there. A tag that builds UI is slow, a tag that calls `preventDefault()` silently stops preventing anything, and a beacon sent from `pagehide` is unreliable. The vendor host needs CORS headers or a proxy route on your origin, and that proxy must accept only exact registered URLs or it becomes an open relay. Judge the move on INP p75, not on the vendor's attribution row.

**Q: What makes a consent gate actually gate?**
**Short:** Default deny, a single loader that is the only creator of third-party scripts, and revocation that persists the choice and reloads.
The usual defect is ordering: the banner and the tags load in parallel, so tags fire before the user chooses. A loader that reads the stored choice, grants only `necessary` when there is none, queues everything else by category, and injects only on grant fixes that by construction. A running script cannot be unloaded, so withdrawal must save the choice, clear cookies and reload. Honor Global Privacy Control as a marketing opt-out where the law recognizes it. Then prove it nightly with a crawler run in the "no answer" state.

**Q: Google consent mode has basic and advanced modes. Which do you ship?**
**Short:** Basic mode blocks Google tags until consent, advanced mode loads them and sends cookieless pings while denied, and the privacy team chooses per market.
In basic mode nothing reaches Google before the user grants consent, not even the consent state, and conversion modeling uses a general model. In advanced mode tags load with consent defaulted to `denied` and send pings with a timestamp, user agent, referrer and consent state, which supports an advertiser-specific model. That is a legal posture, not an engineering preference. Engineering's job is to set the defaults with `gtag("consent", "default", ...)` before the container loads and to make the mode a per-market flag.

**Q: How do you get marketing to accept a tag budget?**
**Short:** Give them something they value: fast approval, cleaner data, a byte allowance they control, and per-vendor costs to take to vendors.
If governance only says no, marketing routes around it through the tag manager or a vendor plugin. Announce the consent-driven drop in tag coverage before the gate ships. Offer a five-day decision on new tags. Give each template a byte allowance that marketing spends as they choose, so adding a tag to a full page means they pick which tag to drop. A traffic holdout with all non-essential tags removed gives both sides one number for the cost of all tags.

**Q: What do you do with a tag nobody owns?**
**Short:** Announce it, wait a fixed notice period such as 14 days, and remove it if nobody claims it with a purpose and an owner list.
Unowned tags cost bytes and main thread, nobody watches what they send, and they are the ones that change behavior after a vendor sale or a compromise. The Telegraph removed tags it could not trace to a requester and nobody asked for them back. Give the notice in writing so the removal is a process rather than an engineering decision. Then make ownership durable: an owner field that is a distribution list, and an expiry that forces renewal each two quarters.

**Q: How does third-party governance relate to PCI DSS on a checkout?**
**Short:** PCI DSS 6.4.3 requires an inventory, justification, authorization and integrity method for payment-page scripts, and 11.6.1 requires change detection.
The registry is the inventory and the justification, the `pci` flag limits which tags reach the checkout, the nonce and generated policy are the authorization, and SRI covers the few versioned vendor URLs. CSP reports and the crawler's nightly diff of scripts and headers as the browser receives them are the change detection. The strongest control is still architectural: card fields in the payment provider's cross-origin iframe cannot be read by any tag on your page.

**Q: A new tag appears in production that nobody registered. Walk through the response.**
**Short:** The generated CSP blocks its beacons and reports the destination, then you trace the initiator with the crawler and engage the owner or open an incident.
Because `strict-dynamic` lets the tag load through the container, the first signal is a CSP report for an unlisted `connect-src` or `img-src` host, alerted once 50 sessions report it in 24 hours. Re-run the crawler with all consents to read which script requested it. If a registered vendor started it, it is a fourth party, so the vendor and the tag owner must say what it receives before anyone adds it to the policy. If the initiator is unknown or the request carries form data, treat it as a skimming incident: the policy already blocked the send, so the work is to find what else the script did.
