# Design a Client Observability and RUM Pipeline

> Server telemetry has a fixed number of hosts. Client telemetry has one host per user, on networks you do not control, behind ad blockers, inside privacy law, and it can send you anything a page can see, including passwords. The design question is not how to collect more. It is which signals to keep at which rate, what must never leave the browser, how to join a click to a database query, how to alert on the percentile that grades you, and how to stop the bill from growing faster than the traffic.

> **Version anchor (2026-12-06).** Core Web Vitals: LCP good at or below **2.5 s**, INP at or below **200 ms**, CLS at or below **0.1**, each at **p75**. **web-vitals 6** provides the metrics and the attribution build. **Sentry JavaScript SDK 11** (11.23 is current) replaced `sendDefaultPii` with `dataCollection`, and **an unset `dataCollection` collects user info, cookies, HTTP headers and request and response bodies by default**, where v10 was restrictive when the option was unset. The **OpenTelemetry JS** web tracer (`WebTracerProvider`, `FetchInstrumentation` with `propagateTraceHeaderCorsUrls`) propagates **W3C Trace Context** in a `traceparent` header, which is not CORS-safelisted, so a cross-origin request that carries it is preflighted. Browsers cap the preflight cache: **Chromium at 7,200 s**, **Firefox at 86,400 s**. `navigator.sendBeacon` and `fetch(..., { keepalive: true })` share an in-flight quota of about **64 KiB**. The **OpenTelemetry Collector** contrib `redaction` processor is **fail-closed** (an empty `allowed_keys` removes every attribute) and has a `url_sanitizer`, and the `tail_sampling` processor decides per trace after a `decision_wait`.

> **This case study is an illustrative composite.** The APIs, configuration options, browser limits and processor behavior are exact. The travel company, its traffic and its volume quotas are constructed. Where a cost appears, it is expressed as a volume quota, because vendor contract rates differ by customer.

**Key insight:** A client telemetry pipeline is four separate budgets, not one firehose. Vitals are small and must be kept at 100%, because p75 for a small segment needs every sample. Errors are kept at 100% but deduplicated and capped per fingerprint. Traces are expensive and must be sampled by **session and by flow value**, decided once in the browser and honored by the backend. Metric labels are the hidden cost, and they must come from allowlists with an "other" bucket. PII is removed in the browser first and again in the collector, fail-closed, because the SDK defaults can change under you. And the cheapest way to add tracing to API calls is to make the API same-origin, so the trace header never triggers a CORS preflight.

---

## Intuition

A travel booking site has 2.4 million sessions a day. Its front end is an SPA with server rendering for the landing pages. The company has one front-end observability story today: an error tracker on default settings and a vendor RUM script that reports a single "average page load time". When checkout slowed down last quarter, it took 9 days to find out that a payment API call had gone from 400 ms to 2.1 s for users in one region, because nothing joined the browser's view of the click to the backend's view of the request.

The new design has to answer five questions on one screen:

1. **Is the experience good at p75?** Per route, per device class, per release, for LCP, INP and CLS.
2. **What broke, for whom, since which release?** Errors with readable stack traces, grouped, attributed to a release, without noise from extensions and bots.
3. **Why is this click slow?** One trace from the browser interaction through the API to the database.
4. **What did the user see?** A short replay or breadcrumb trail for a failed session, with every input masked.
5. **What does it cost?** A volume quota per signal that the finance team agreed to, with a dashboard that shows spend against it daily.

[Frontend Delivery and Observability](../frontend_delivery_and_observability/frontend_delivery_and_observability.md) teaches each signal on its own: the web-vitals beacon, the error tracker and source maps, and the client OpenTelemetry tracer. This study puts them into one system with a budget, and shows the decisions that only appear when they share one.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    v(["Vitals<br/>100%"]) --> q(["Volume quotas<br/>per signal"])
    e(["Errors<br/>100%, capped"]) --> q
    t(["Traces<br/>by session + flow"]) --> q
    r(["Replay<br/>on error"]) --> q
    pii(["PII scrub<br/>browser + collector"]) -.-> q
    card(["Label allowlists<br/>+ other"]) -.-> q

    class v,e io
    class t,r req
    class q mathOp
    class pii base
    class card base
```

---

## 1. Requirements Clarification

**Questions to ask, and the answers this design commits to:**

- *What is the cost budget, and in what unit?* Finance set a monthly figure. The platform team turned it into daily volume quotas using its contract rates: **6 M spans**, **60,000 error events**, **120,000 active metric series**, **12,000 replay sessions**, and **10 GB of raw vitals beacons into the warehouse**. Every design choice below is checked against these numbers.
- *Which percentile do alerts use?* p75 for the Core Web Vitals, computed from histograms, never from averages. Error alerts use rates per page view.
- *Which flows matter most?* Search, results, hotel detail and checkout. Checkout is 3% of sessions and most of the revenue, so it gets a higher trace rate.
- *What counts as personal data here?* Names, emails, phone numbers, passport and loyalty numbers, payment details, full IP addresses, booking references, and any free text a user typed. None of it may reach a telemetry backend.
- *Where may telemetry go?* Only to endpoints on the company's own origin. No third-party vendor key in the bundle, and no direct browser-to-vendor traffic.
- *How long is data kept?* Vitals aggregates 13 months, raw vitals beacons 90 days, errors 90 days, traces 30 days, replays 30 days.
- *Must we see backend spans for a slow click?* Yes, for sampled sessions. The browser decides the sample, and the backend honors it.

### Functional requirements

- Collect LCP, INP, CLS and TTFB with attribution on every page view, including soft navigations in the SPA.
- Capture unhandled errors and rejections with source-mapped stacks, a release id and a breadcrumb trail.
- Trace document load, `fetch` calls and key interactions in sampled sessions, and propagate W3C Trace Context to the backend.
- Record a masked replay for a sample of sessions and for a share of sessions with an error.
- Compute p75 per route, device class, connection class, country group and release, and alert on it.
- Show daily spend per signal against its quota, and degrade sampling automatically before a quota is exceeded.

### Non-functional requirements

- Telemetry JavaScript on the critical path: none. The vitals collector loads after the LCP element. Total telemetry JavaScript under 45 KB gzip, with replay loaded only when the session is selected for it.
- Beacon loss: under 5% of page views, measured by comparing server-rendered page counts with vitals beacons.
- PII: zero known PII fields in any backend, verified weekly by a scanner over a sample of stored events.
- Freshness: vitals and errors queryable within 2 minutes, traces within 5 minutes.
- Availability: telemetry failure must never break the page. Every send is fire-and-forget.

### Out of scope

- How to fix a slow LCP or INP once the pipeline finds it. See [Web Performance and Core Web Vitals](../web_performance_and_core_web_vitals/web_performance_and_core_web_vitals.md).
- Server-side observability design, metrics backends and trace storage internals. See [Observability and Monitoring](../../backend/observability_and_monitoring/observability_and_monitoring.md) and [design_observability_platform.md](../../devops/case_studies/design_observability_platform.md).
- The organizational process of holding a performance win. See [hold_a_core_web_vitals_win_across_four_teams.md](hold_a_core_web_vitals_win_across_four_teams.md).
- Consent management as a legal design. This study assumes a consent decision is available and shows only how the pipeline reads it.

---

## 2. Scale Estimation

### Traffic

| Quantity | Value | Basis |
|----------|-------|-------|
| Sessions per day | 2.4 M | |
| Page views per session, including soft navigations | 3.8 | SPA route changes count |
| Page views per day | about 9.1 M | 2.4 M x 3.8 |
| Peak page views per second | about 260 | 2.5x the daily average of 105 |
| Sessions with at least one JavaScript error | 2.1% | about 50,000 a day |
| Checkout sessions | 3% | about 72,000 a day |
| API calls per session | about 40 | search, filters, availability, pricing |
| Distinct API URLs per session | about 25 | ids in the path, for example `/hotels/88213/rooms` |

### What "collect everything" would cost

| Signal | Unit volume | Per day at 100% | Quota | Ratio |
|--------|-------------|-----------------|-------|-------|
| Vitals beacons | 1 per page view, about 700 bytes | 9.1 M beacons, about 6.4 GB | 10 GB | fits |
| Error events, raw | about 1.4 per errored session, plus noise | about 210,000 | 60,000 | 3.5x over |
| Spans | about 60 per session | about 144 M | 6 M | 24x over |
| Replay sessions | all sessions | 2.4 M | 12,000 | 200x over |
| Metric series, naive labels | see §4.6 | about 11.9 M active series | 120,000 | about 99x the quota |

Vitals fit at 100%. Everything else needs a decision, and each decision costs some diagnostic power. §4.1 makes those costs explicit.

### Why vitals stay at 100%

A p75 needs enough samples in each segment you alert on. Take a route with 4,000 page views a day, split by 3 device classes, so the smallest segment has about 800 views. A 10% sample leaves 80 views, and the 95% confidence interval on a p75 from 80 samples spans roughly the 65th to the 84th percentile of the true distribution. For INP on a mixed page, that can be the difference between 160 ms and 260 ms, which is the difference between "good" and "needs improvement". At 100%, the interval narrows to about the 72nd to 78th percentile. The beacon is small, so the quota allows it.

### The cost of trace propagation across origins

If the API stays on `api.example.com` while the app is on `www.example.com`, adding `traceparent` to every API call turns each call into a preflighted request. The browser caches a preflight per origin, URL and credentials mode, so 25 distinct URLs per session need about 25 preflights in the first two hours (Chromium's cache cap):

```
preflights per day  = 2.4 M sessions x 25 distinct URLs  = 60 M extra OPTIONS requests
extra latency       = one RTT before the first call to each URL, about 60 ms on 4G at p50,
                      about 180 ms at p75 on the mobile networks in this traffic mix
```

Sixty million extra requests a day hit the API gateway, and many first calls on the checkout path wait one more round trip. §4.4 removes this cost by making the API same-origin.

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

    subgraph Browser["Browser, www.example.com"]
        sdk(["Telemetry SDKs<br/>web-vitals 6, Sentry 11,<br/>OTel web"])
        scrub1(["Scrub + route<br/>templating"])
        sdk --> scrub1
    end
    subgraph Edge["Edge, same origin"]
        ing(["/t ingest<br/>size + rate limits"])
        norm(["Label allowlists<br/>to other"])
        api(["/api proxy<br/>no CORS"])
    end
    subgraph Collect["Collector tier"]
        col(["OTel Collector<br/>redaction"])
        tail(["tail_sampling<br/>errors, slow"])
    end
    scrub1 -->|"sendBeacon"| ing
    sdk -->|"traceparent"| api
    ing --> norm
    norm --> col
    col --> tail
    tail --> traces(["Trace store<br/>30 days"])
    col --> errs(["Error tracker<br/>90 days"])
    norm --> metrics(["Histograms<br/>p75 alerts"])
    norm --> wh(["Warehouse<br/>raw vitals 90 days"])
    api --> be(["Backend<br/>ParentBased"])
    be --> col

    class sdk io
    class scrub1 io
    class ing,norm,api req
    class col,tail mathOp
    class traces,errs,metrics,wh base
    class be train
```

### Component inventory

| Component | Job | Budget it protects |
|-----------|-----|--------------------|
| Browser SDK bundle | vitals, errors, tracer, replay loader, scrubbing, session sampling decision | all |
| `/t` ingest on the app origin | accept beacons, enforce 16 KiB per request and per-session rate limits, drop malformed data | all |
| Label normalizer | map every label to an allowlist value or `other` | metric series |
| `/api` same-origin proxy | send API calls through the app origin so `traceparent` needs no preflight | latency, gateway load |
| OTel Collector | redaction (fail-closed), URL sanitizing, attribute drops, tail sampling | PII, spans |
| Histogram metrics store | p75 per route and segment, alert rules | series |
| Error tracker | grouping, releases, source maps, replays | error events, replays |
| Warehouse | raw vitals beacons for ad hoc segmentation | raw GB |
| Quota controller | reads daily spend, lowers sample rates through remote config before a quota is hit | all |

### One sampled click, end to end

```mermaid
sequenceDiagram
    autonumber
    participant U as User
    participant B as Browser SDK
    participant E as Edge /api
    participant S as Pricing service
    participant D as Database
    participant C as Collector
    U->>B: clicks Book
    B->>B: session sampled, start interaction span
    B->>E: POST /api/price with traceparent 00-...-01
    Note over B,E: same origin, no preflight
    E->>S: forward, traceparent unchanged
    S->>D: query, child span
    D-->>S: 1.9 s
    S-->>E: 200 with Server-Timing
    E-->>B: 200
    B->>C: spans via /t, batched
    S->>C: spans via OTLP
    Note over C: one trace id, browser span is the root
```

---

## 4. Component Deep Dives

### 4.1 Sampling strategy, and the diagnostic cost of each choice

Every sampling choice gives up some question you could have answered. The design writes those down per signal:

| Signal | Rate | What it costs diagnostically | Why accepted |
|--------|------|------------------------------|--------------|
| Vitals | 100% of page views | nothing | small beacon, p75 needs every sample (§2) |
| Errors | 100%, deduplicated, max 50 events per fingerprint per hour | you lose the 51st copy of a known error, not the error | counts are kept, only payloads are capped |
| Traces, base | 2% of sessions | a route with 5,000 sessions a day gets about 100 traced sessions: enough for a p75 of API latency, not for p99 | the 24x overrun leaves no other option |
| Traces, checkout | 25% of checkout sessions, checkout pages only | 4 pages per session at full detail for about 18,000 sessions a day | checkout is the flow where one slow call costs revenue |
| Replay, base | 0.5% of sessions | almost no replay for a random session | replays are the most expensive per session |
| Replay, on error | 20% of sessions with an error, buffered | 4 of 5 errored sessions have breadcrumbs only | breadcrumbs answer most questions |

The span budget works out as:

```
base:      2.4 M sessions x 2%  x 60 spans                    = 2.9 M spans
checkout:  72,000 x 25% x 4 pages x 15 spans                  = 1.1 M spans
backend:   server spans for sampled requests, about 0.5 per browser fetch span = 1.2 M spans
total                                                         = 5.2 M spans, quota 6 M
```

For browser-rooted traces, keep one sampling bucket per session. Apply the rate for the current route to each new trace. The first implementation sampled each browser trace independently and made another decision on the server:

```ts
// BROKEN: per-trace random sampling in the browser, independent sampling in the backend.
// Each page load and each interaction is its own trace, so a session gets 2% of its traces,
// which usually leaves gaps in the journey. Independent backend sampling keeps the server half
// for 1% of sampled browser traces: 2% x 1% = 0.02% of all eligible pairs.
const provider = new WebTracerProvider({
  sampler: new TraceIdRatioBasedSampler(0.02),
  spanProcessors: [new BatchSpanProcessor(new OTLPTraceExporter({ url: "/t/traces" }))],
});
// backend: new TraceIdRatioBasedSampler(0.01)   <- ignores the browser's decision
```

```ts
// FIX: keep the session bucket fixed and use a higher sampling threshold at checkout.
// Fragment: the app sets SESSION_ID, and currentRoute() reads the route from its router.
import { WebTracerProvider } from "@opentelemetry/sdk-trace-web";
import { BatchSpanProcessor, SamplingDecision, type Sampler, type SamplingResult } from "@opentelemetry/sdk-trace-base";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";

const RATES = { base: 0.02, checkout: 0.25 }; // overwritten from remote config by the quota controller

function bucket(sessionId: string): number {
  let h = 2166136261;
  for (let i = 0; i < sessionId.length; i++) h = Math.imul(h ^ sessionId.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967296; // stable value in [0, 1) for the whole session
}

class SessionSampler implements Sampler {
  shouldSample(): SamplingResult {
    const rate = currentRoute().startsWith("/checkout") ? RATES.checkout : RATES.base;
    return { decision: bucket(SESSION_ID) < rate ? SamplingDecision.RECORD_AND_SAMPLED : SamplingDecision.NOT_RECORD };
  }
  toString() { return "SessionSampler"; }
}

const provider = new WebTracerProvider({
  sampler: new SessionSampler(),
  spanProcessors: [new BatchSpanProcessor(new OTLPTraceExporter({ url: "/t/traces" }))],
});
provider.register();
// backend: new ParentBasedSampler({ root: new TraceIdRatioBasedSampler(0.01) })
// A request with traceparent flags 01 is always sampled, 00 is never sampled, no header uses 1%.
```

Because the bucket is stable for the session and the checkout rate is higher than the base rate, a session sampled on the search page stays sampled into checkout, and 25% of sessions that reach checkout are traced there even if they were not traced before. On the backend, `ParentBasedSampler` reads the sampled flag from `traceparent`, so every sampled browser trace has its server half.

**Tail sampling adds what head sampling cannot know.** The browser decides before it knows whether a request will be slow. For backend-originated traces (jobs, webhooks, mobile clients), the collector's `tail_sampling` processor keeps traces with an error status or a duration above 2 s after a `decision_wait` of 10 s, plus a 1% probabilistic baseline. Browser-rooted traces are already decided, so the tail policy passes them through.

**The quota controller closes the loop.** It reads spend per signal every 15 minutes. If the projected daily span count passes 90% of quota, it lowers `RATES.base` in remote config in steps of 0.5 percentage points, never below 0.5%, and it never touches the checkout rate without a human. The SDK reads remote config at session start, so a change applies to new sessions within minutes.

### 4.2 PII scrubbing in breadcrumbs, URLs and request bodies

PII reaches telemetry through five paths: URLs (path segments and query strings), breadcrumbs (console messages, clicked element text, fetch URLs), request and response bodies, error messages that interpolate user input, and replay recordings of the DOM. The defense has three layers, and each layer assumes the one before it failed.

**Layer 1, the browser.** Turn every URL into a route pattern before anything records it, allowlist query parameters, and drop bodies. The error SDK's defaults are the first thing to pin, because they can change across major versions. In Sentry JavaScript SDK 11, leaving `dataCollection` unset collects user info, cookies, HTTP headers and request and response bodies. The team found this during the upgrade from v10, where the same unset option had been restrictive:

```ts
// BROKEN after the v11 upgrade: no dataCollection, so the v11 defaults apply.
// Request bodies from the booking form (traveler names, passport numbers) and cookies
// were attached to error events for 3 days before the weekly PII scan found them.
Sentry.init({ dsn: SENTRY_DSN, release: RELEASE_ID });
```

```ts
// FIX: every category set explicitly, events routed through the app origin, and
// URL and breadcrumb scrubbing before send. Fragment: the scrub helpers are below.
import * as Sentry from "@sentry/browser";

Sentry.init({
  dsn: SENTRY_DSN,
  tunnel: "/t/errors",                 // same origin: no vendor endpoint, no ad-block loss
  release: RELEASE_ID,
  dataCollection: {
    userInfo: false,
    cookies: false,
    httpBodies: [],
    urlQueryParams: { deny: ["email", "token", "code", "ref", "phone", "name", "passport"] },
  },
  replaysSessionSampleRate: 0.005,
  replaysOnErrorSampleRate: 0.2,
  integrations: [Sentry.replayIntegration({ maskAllText: true, blockAllMedia: true })],
  beforeBreadcrumb(crumb) {
    if (crumb.category === "console") return null;               // console output is free text
    if (crumb.data?.url) crumb.data.url = scrubUrl(crumb.data.url);
    if (crumb.category === "ui.click") crumb.message = crumb.message?.replace(/"[^"]*"/g, '"[text]"');
    return crumb;
  },
  beforeSend(event) {
    if (event.request?.url) event.request.url = scrubUrl(event.request.url);
    for (const ex of event.exception?.values ?? []) if (ex.value) ex.value = scrubText(ex.value);
    return event;
  },
});
```

The scrub helpers are plain functions with their own tests, because they are the part most likely to be edited by someone in a hurry:

```js
// scrub.mjs - run with: node scrub.mjs
const ROUTES = [
  [/^\/hotels\/\d+\/rooms$/, "/hotels/:id/rooms"],
  [/^\/hotels\/\d+$/, "/hotels/:id"],
  [/^\/bookings\/[A-Z0-9]{6}$/, "/bookings/:ref"],
  [/^\/account\/reset\/[^/]+$/, "/account/reset/:token"],
];
const ALLOWED_QUERY = new Set(["page", "sort", "currency", "lang", "rooms", "adults"]);

export function routeOf(pathname) {
  for (const [re, pattern] of ROUTES) if (re.test(pathname)) return pattern;
  return "/other";                                  // unknown paths never pass through raw
}

export function scrubUrl(raw) {
  const u = new URL(raw, "https://www.example.com");
  const kept = [...u.searchParams].filter(([k]) => ALLOWED_QUERY.has(k));
  const qs = kept.length ? "?" + new URLSearchParams(kept).toString() : "";
  return `${u.origin}${routeOf(u.pathname)}${qs}`;
}

const EMAIL = /[^\s@"']+@[^\s@"']+\.[a-z]{2,}/gi;
const CARD = /\b(?:\d[ -]?){13,19}\b/g;
const LONG_DIGITS = /\b\d{6,}\b/g;
export function scrubText(s) {
  return s.replace(EMAIL, "[email]").replace(CARD, "[number]").replace(LONG_DIGITS, "[number]");
}

console.assert(scrubUrl("/account/reset/9f8e7d6c?email=a@b.co") === "https://www.example.com/account/reset/:token");
console.assert(scrubUrl("/hotels/88213/rooms?adults=2&name=Ana") === "https://www.example.com/hotels/:id/rooms?adults=2");
console.assert(scrubUrl("/some/new/page?x=1") === "https://www.example.com/other", "unknown path");
console.assert(scrubText("No booking for ana@example.com, card 4111 1111 1111 1111") === "No booking for [email], card [number]");
console.log("scrub tests passed");
```

Two design choices in these helpers matter more than the regexes. Unknown paths become `/other` rather than passing through, so a new route with an id in the path cannot leak until someone adds a pattern. And the query string is an **allowlist**, not a denylist, so a new parameter is dropped by default. The `deny` list in `dataCollection` is a second net under the allowlist, not the main control.

**Layer 2, the collector.** The OpenTelemetry Collector's `redaction` processor removes every attribute that is not in `allowed_keys`, masks values that match `blocked_values` patterns, and can sanitize URL attributes to cut cardinality. It is fail-closed: an empty `allowed_keys` removes every attribute, which is the right default for data that came from a browser.

```yaml
processors:
  redaction/browser:
    allow_all_keys: false
    allowed_keys:
      - http.request.method
      - http.response.status_code
      - url.template
      - app.route
      - app.release
      - device.class
      - net.connection.class
      - geo.country_group
      - web_vital.name
      - web_vital.rating
    blocked_values:
      - "[^\\s@]+@[^\\s@]+\\.[a-zA-Z]{2,}"      # email
      - "4[0-9]{12}(?:[0-9]{3})?"                # Visa card number
      - "(5[1-5][0-9]{14})"                      # MasterCard number
    url_sanitizer:
      enabled: true
      attributes: ["url.full", "http.url"]
    summary: info
```

With `summary: info` the processor adds counts of redacted keys to each span, without the key names. A sudden rise in the redacted count for one route is the alert that a new release started sending something it should not.

**Layer 3, storage.** Telemetry backends get the same access control as production logs, a 30 to 90 day retention, and a documented purge procedure (§8). A weekly scanner samples 10,000 stored events per signal and searches for email, card and passport patterns. It found the v11 regression above, three days after it shipped.

### 4.3 Source-map upload keyed to release tags

A minified stack trace is useless, and a public source map discloses your source. The mechanics of hidden source maps and debug ids are in [Frontend Delivery and Observability](../frontend_delivery_and_observability/frontend_delivery_and_observability.md). The pipeline adds the release discipline around them:

1. **One release id for everything.** The git commit SHA is the release id for the bundle, the error SDK, the RUM beacons, the trace resource attributes and the deploy record. Every signal can be filtered by it.
2. **Upload before deploy.** The CI job builds with hidden source maps, uploads them with the release id, deletes the `.map` files from the artifact, and only then lets the deploy start. A deploy whose maps failed to upload does not ship.
3. **Verify after upload.** CI throws a synthetic error from a test page built from the same artifact and checks that the error tracker shows a symbolicated top frame with the expected file and line. It catches a broken upload in 2 minutes instead of during the next incident.
4. **Retention matches asset retention.** Old hashed assets stay on the CDN for 30 days, so a user can run an old release for that long. Source maps are kept 90 days, so every error from any release still being served symbolicates.

```js
// ci/verify-symbolication.mjs - runs after the source-map upload step
// Fragment: issuesFor() queries the error tracker's API for the canary error by release.
const release = process.env.GIT_SHA;
const marker = `symbolication-check-${release.slice(0, 8)}`;

await fetch(`${process.env.PREVIEW_URL}/__telemetry_check?marker=${marker}`); // page throws Error(marker)

for (let attempt = 0; attempt < 12; attempt++) {
  const issue = await issuesFor({ release, query: marker });
  const frame = issue?.latestEvent?.exception?.values?.[0]?.stacktrace?.frames?.at(-1);
  if (frame?.filename?.endsWith("src/telemetry/check.ts") && frame.lineno > 0) {
    console.log("symbolicated:", frame.filename, frame.lineno);
    process.exit(0);
  }
  await new Promise((r) => setTimeout(r, 10_000));
}
console.error("no symbolicated frame within 2 minutes: maps missing or release mismatch");
process.exit(1);
```

The check failed twice in its first month. Once the release id in the SDK came from a stale environment variable cached in CI, and once the upload step ran against the wrong build output folder after a build tool change. Both would have shipped unreadable stacks to production.

### 4.4 Browser-to-backend trace propagation and the CORS preflight it adds

A trace that starts at a click and ends in a database query needs the browser to send `traceparent` with each API call. `traceparent` is not a CORS-safelisted request header. For a cross-origin request, adding it means the browser first sends an `OPTIONS` preflight, and the server must answer with `Access-Control-Allow-Headers` that includes `traceparent` (and `tracestate` if used). The preflight mechanics are in [CORS, Cookies and the Same-Origin Model](../cors_cookies_and_the_same_origin_model/cors_cookies_and_the_same_origin_model.md). This section is about what it costs at scale and how to avoid it.

The preflight cache does not help as much as people expect:

| Property | Effect |
|----------|--------|
| Cache key includes the request URL | `/hotels/88213/rooms` and `/hotels/88214/rooms` each need their own preflight |
| Chromium caps `Access-Control-Max-Age` at 7,200 s | a long session repeats preflights every 2 hours even if the server asks for 24 hours |
| The cache is per browser profile and network partition | a new device or a new top-level site starts cold |
| The preflight is sequential | the real request waits one full round trip |

§2 put the cost at about 60 M extra `OPTIONS` requests a day and one extra round trip on the first call to each URL. There were three options:

| Option | Preflights | Trace coverage | Cost |
|--------|------------|----------------|------|
| Propagate to `api.example.com` for every request | about 25 per session | full | 60 M requests a day, latency on first calls |
| Propagate only in sampled sessions | about 25 per sampled session, 2% of sessions | full for sampled sessions | about 1.2 M requests a day, but sampled sessions are slower, which biases the traces |
| Route the API through the app origin at `/api` | **none** | full | one edge route, and API cookies become first-party |

The team chose the third. The edge forwards `www.example.com/api/*` to the API service, so every API call is same-origin, needs no CORS at all, and carries `traceparent` for free. `FetchInstrumentation` adds the header to same-origin requests by default, and `propagateTraceHeaderCorsUrls` stays empty:

```ts
// Fragment: tracer instrumentation for a same-origin API. No CORS URL list is needed.
import { registerInstrumentations } from "@opentelemetry/instrumentation";
import { FetchInstrumentation } from "@opentelemetry/instrumentation-fetch";
import { DocumentLoadInstrumentation } from "@opentelemetry/instrumentation-document-load";

registerInstrumentations({
  instrumentations: [
    new DocumentLoadInstrumentation(),
    new FetchInstrumentation({
      ignoreUrls: [/\/t\//],          // never trace the telemetry beacons themselves
      clearTimingResources: true,
      // propagateTraceHeaderCorsUrls: [] stays empty: /api is same-origin
    }),
  ],
});
```

The second option was rejected for a reason worth stating in an interview: when only sampled sessions pay the preflight, the traces you collect are from sessions that are slower than the ones you do not collect, by about one round trip per new URL. A sampling scheme must not change the behavior of the sampled population.

<!-- clip the-trace-header-slows-its-own-sample -->

Two cross-origin calls remained: a maps provider and a payment provider's tokenization endpoint. Neither is yours to change, so the tracer does not propagate to them. Their spans are client-only, and their timing detail needs the provider to send `Timing-Allow-Origin`, which the maps provider does and the payment provider does not.

### 4.5 Alerting on a p75 Core Web Vital rather than an average

Core Web Vitals are graded at p75, and an average hides exactly the shape that fails it. If 70% of page views report INP of 80 ms and 30% report 450 ms, the mean is 191 ms. The p75 is 450 ms, which needs improvement. One device class or one heavy handler can account for the slow group.

```promql
# BROKEN: alerts on the mean, which stays under 200 ms for the mix of page views above
avg_over_time(web_vitals_inp_ms_avg{route="/hotels/:id"}[1h]) > 200
```

The fix has two parts. First, store vitals as histograms whose bucket boundaries sit exactly on the thresholds, so that "share of good page views" is an exact bucket ratio, not an interpolation:

| Metric | Bucket boundaries |
|--------|-------------------|
| LCP, ms | 500, 1000, 1500, 2000, **2500**, 3000, **4000**, 6000, 10000 |
| INP, ms | 50, 100, 150, **200**, 300, 400, **500**, 800, 1500 |
| CLS, x1000 | 25, 50, **100**, 150, **250**, 400, 1000 |

The bold values mark the upper bounds for good and needs improvement. Second, alert on the p75 and on the share of good page views, both computed from merged histograms per route, with a minimum sample count:

```promql
# FIX 1: p75 INP per route over 1 hour, with at least 500 INP samples
histogram_quantile(0.75, sum by (le, route) (rate(web_vitals_inp_ms_bucket[1h])))
  > 200
and on (route)
  sum by (route) (increase(web_vitals_inp_ms_count[1h])) >= 500

# FIX 2: share of good page views, the SLI form of the same grade. p75 passes when this is >= 0.75
sum by (route) (rate(web_vitals_inp_ms_bucket{le="200"}[1h]))
  /
sum by (route) (rate(web_vitals_inp_ms_count[1h]))
  < 0.75
and on (route)
  sum by (route) (increase(web_vitals_inp_ms_count[1h])) >= 500
```

The share-of-good form is easier to alert on with burn rates, because it is a ratio that maps directly to an objective: "at least 75% of page views on this route have INP at or below 200 ms". The paging rule uses two windows, 1 hour and 6 hours, and pages only when both show the share below 0.75, which removes most single-hour noise without waiting a full day.

Three rules prevent wrong alerts:

- **Never average percentiles.** The p75 of a route is computed from merged histogram buckets across all instances and segments, never as the mean of per-segment p75 values.
- **Require a minimum sample.** A route with 40 page views in an hour has a p75 that moves by 100 ms on noise. The 500-view floor sends low-traffic routes to a daily report instead of a page.
- **Alert per route, report per segment.** Paging on every device-by-country segment multiplies false positives. Segments appear on the dashboard and in the alert payload, so the on-call engineer sees which segment moved.

### 4.6 Cardinality control before the bill arrives

Metric series cost money per active series, and a browser can produce labels with unbounded values: full URLs, user agents, error messages, user ids. The first label set the team proposed for the vitals histograms:

| Label | Distinct values |
|-------|-----------------|
| `route` (templated) | 300 |
| `device_class` | 3 |
| `connection_class` | 4 |
| `country` | 180 |
| `release` | 6 live at once |
| `metric` x histogram series | 34 total: 9 + 9 + 7 finite buckets, plus `+Inf`, count, and sum for each metric |

```
series = 300 x 3 x 4 x 180 x 6 x 34  = 132,192,000 possible
active (not every combination occurs, about 9%)   = about 11.9 M
quota                                              = 120,000
```

The fix is to decide the label budget per metric and enforce it at ingest, where the data still has one shape:

| Label | Change | Values after |
|-------|--------|--------------|
| `country` | top 20 countries by traffic, then `other` | 21 |
| `release` | last 3 releases, then `older` | 4 |
| `connection_class` | removed from histograms, kept in raw beacons in the warehouse | 1 |
| `route` | 300 templated routes, unchanged, new routes default to `other` until registered | 300 |

```
series = 300 routes x 3 devices x 21 countries x 4 releases x 34  = about 2.57 M possible
active, about 4% of combinations                                   = about 100,000
```

That leaves about 17% of the quota free. Nothing was lost for good: the raw beacons in the warehouse keep every field, so a question like "INP by connection class in Brazil for release X" is a warehouse query, not a metric. **Metrics answer the questions you alert on. The warehouse answers the questions you investigate.**

The normalizer runs at the edge on every beacon. It is the only place where a label value is created, so it is the only place that needs to be right:

```js
// normalize.mjs - run with: node normalize.mjs
const TOP_COUNTRIES = new Set(["US", "GB", "DE", "FR", "ES", "IT", "NL", "BR", "MX", "IN",
  "JP", "AU", "CA", "PL", "SE", "PT", "IE", "CH", "AT", "BE"]);
const ROUTES = new Set(["/", "/search", "/hotels/:id", "/hotels/:id/rooms", "/checkout", "/bookings/:ref"]);
const DEVICES = new Set(["high", "mid", "low"]);

export function labels(beacon, liveReleases) {
  return {
    route: ROUTES.has(beacon.route) ? beacon.route : "other",
    device_class: DEVICES.has(beacon.device) ? beacon.device : "unknown",
    country: TOP_COUNTRIES.has(beacon.country) ? beacon.country : "other",
    release: liveReleases.slice(0, 3).includes(beacon.release) ? beacon.release : "older",
  };
}

// labels() returns only these four keys, so any other field in the beacon never becomes a label.

const live = ["9f2c1ab", "77de010", "b41aa2c", "0c13f9e"];
const out = labels({ route: "/hotels/88213", device: "mid", country: "UY", release: "0c13f9e" }, live);
console.assert(out.route === "other", "raw path must never become a label");
console.assert(out.country === "other", "long-tail country folds into other");
console.assert(out.release === "older", "fourth release folds into older");
console.assert(labels({ route: "/checkout", device: "x", country: "US", release: "9f2c1ab" }, live).device_class === "unknown");
console.log("normalizer tests passed", out);
```

The route check above sees `/hotels/88213` as `other` because the browser is supposed to send the templated route. When `other` grows above 2% of beacons for a release, that release shipped a route the browser did not template, and the dashboard flags it. This is the same "unknown becomes other" rule as the URL scrubber in §4.2, applied to labels.

What must never be a metric label, with where it goes instead:

| Value | Where it goes |
|-------|---------------|
| raw URL | trace attribute `url.template` after sanitizing, warehouse |
| user id, session id | trace attribute (hashed), warehouse, never a metric label |
| error message | error tracker grouping, never a label |
| user agent string | parsed into `device_class` and browser family, raw string dropped |
| A/B experiment variant | label only for the experiment's own metric, for the experiment's duration |

### 4.7 The beacon itself: when to send, how big, and what happens when it fails

The vitals collector has one job on each page: send one small beacon with the final values, after the page is done changing them. LCP is final after the first interaction or when the page is hidden, INP and CLS can change until the page is hidden, and web-vitals reports each metric when it is final, or at every change with `reportAllChanges`. So the collector buffers the values and sends at `visibilitychange` to `hidden` and at `pagehide`, which are the last events a page reliably gets, especially on mobile where `unload` often never fires. How `keepalive` requests survive navigation is covered in [HTTP in the Browser and Fetch](../http_in_the_browser_and_fetch/http_in_the_browser_and_fetch.md).

```ts
// Fragment: the vitals collector. Loaded after the LCP element, about 3 KB gzip with web-vitals.
import { onLCP, onINP, onCLS, onTTFB, type MetricWithAttribution } from "web-vitals/attribution";

const MAX_BYTES = 16 * 1024;
const encoder = new TextEncoder();
const pending = new Map<string, object>();

function record(m: MetricWithAttribution) {
  pending.set(m.name, {
    v: Math.round(m.name === "CLS" ? m.value * 1000 : m.value), // CLS sent as x1000, matching the histogram
    rating: m.rating,
    nav: m.navigationType,
    attr: compact(m),                                           // top 3 scripts, element selector, sub-parts
  });
}

function flush() {
  if (pending.size === 0) return;
  let body = JSON.stringify({ route: ROUTE_TEMPLATE, release: RELEASE_ID, device: DEVICE_CLASS, m: Object.fromEntries(pending) });
  if (encoder.encode(body).byteLength > MAX_BYTES) {
    body = JSON.stringify({ route: ROUTE_TEMPLATE, release: RELEASE_ID, device: DEVICE_CLASS, m: stripAttribution(pending), truncated: true });
    if (encoder.encode(body).byteLength > MAX_BYTES) {
      pending.clear();
      return;
    }
  }
  const queued = navigator.sendBeacon("/t/vitals", body);
  if (!queued && document.visibilityState === "visible") {
    fetch("/t/vitals", { method: "POST", body, headers: { "Content-Type": "application/json" } }).catch(() => {});
  }
  pending.clear();
}

onLCP(record); onINP(record); onCLS(record); onTTFB(record);
addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flush(); });
addEventListener("pagehide", flush);
```

Three details come from incidents. The size cap and the attribution strip came from §9.6, where large beacons silently failed the 64 KiB keepalive quota. The `sendBeacon` return value is checked, because `false` means the browser refused to queue it. And the payload carries the route **template**, never `location.href`, because the URL may contain an id or a token and a metric that finalizes after a soft navigation would otherwise be filed under the next route.

The edge measures loss directly: the HTML response for each server-rendered page view writes a counter keyed by route and release, and the beacon counter is compared with it every hour. Below 95% coverage for a route, the dashboard marks that route's p75 as unreliable, and the on-call engineer checks for a blocked path, a CSP change or a script error in the collector. The CSP side matters more than it looks: the `/t` endpoint must be allowed by `connect-src`, and a CSP tightening in another team's pull request once dropped beacon coverage to zero for a day. That interaction is covered in [Browser Security and the Client Threat Model](../browser_security_and_the_client_threat_model/browser_security_and_the_client_threat_model.md).

---

## 5. Design Decisions & Tradeoffs

| Decision | Chosen | Alternative | Why |
|----------|--------|-------------|-----|
| Cost unit | daily volume quota per signal | one monthly dollar figure | a quota maps to a sampling rate, a dollar figure does not |
| Vitals rate | 100% | sample like traces | p75 of small segments needs every sample, and beacons are small |
| Trace sampling | fixed session bucket, with a higher cutoff at checkout | per trace random | consistent sampling within a flow, with the backend honoring each trace's flag |
| Backend sampler | `ParentBased` | independent ratio | independent sampling leaves 99% of browser traces without a server half |
| Endpoint | own origin `/t`, SDK `tunnel` | vendor endpoint | no key in the bundle, no ad-block loss, one place to enforce limits |
| API origin | same origin through `/api` | CORS with `traceparent` allowed | removes 60 M preflights a day and a round trip per new URL |
| PII control | browser allowlists plus fail-closed collector redaction | SDK defaults plus a denylist | defaults change across SDK majors, denylists miss new fields |
| Alert statistic | p75 and share-of-good from histograms | mean | the mean hides bimodal pages |
| Bucket boundaries | on the CWV thresholds | default exponential buckets | share-of-good is exact, not interpolated |
| Label policy | allowlists with `other`, enforced at ingest | trust the SDK | one bad release can multiply series by 100 |
| Replay | 0.5% plus 20% of errored sessions, masked | none, or 10% | replays answer "what did the user see" but cost the most per session |
| Build or buy | vendor error tracker and trace store, own ingest and normalizer | all vendor | the ingest layer is where privacy and cost are enforced, so it stays in-house |

### Signals considered and left out

| Signal | Why it was left out | What answers the question instead |
|--------|---------------------|-----------------------------------|
| Browser metrics and logs through the OTel JS SDK | the vitals path already carries them with attribution, and a second path doubles ingest | web-vitals beacons and the error tracker |
| Every resource timing entry | about 80 entries per page view, 30x the vitals volume | LCP attribution names the resource that matters |
| Console logs from production | free text, the main PII risk, low diagnostic value | breadcrumbs with console capture turned off |
| Heap snapshots or memory sampling | heavy, Chromium-only, rarely actionable from the field | lab profiling, see [Client Memory and Performance Debugging](../client_memory_and_performance_debugging/client_memory_and_performance_debugging.md) |
| Click heatmaps from a third-party tag | main-thread cost and a separate data processor | replay on error, plus product analytics events |

---

## 6. Real-World Implementations

**Sentry's `dataCollection` change in SDK 11.** Sentry's JavaScript SDK migration guide for v10 to v11 states that `sendDefaultPii` is replaced by `dataCollection`, and calls it a behavior change, not a rename: in v10 an unset `sendDefaultPii` was restrictive, while in v11 an unset `dataCollection` collects user info, cookies, request and response headers, and request and response bodies by default. The guide gives an explicit configuration that preserves the v10 baseline ([Sentry JavaScript v10 to v11 migration](https://docs.sentry.io/platforms/javascript/migration/v10-to-v11/)). The design lesson for any client SDK is to set every data category explicitly, so that a major-version upgrade cannot widen collection without a code change that someone reviews.

**The OpenTelemetry Collector's redaction processor.** The contrib `redaction` processor is designed to fail closed: if `allowed_keys` is empty and `allow_all_keys` is false, every attribute is removed. It masks values matching `blocked_values` regular expressions, can hash instead of mask, can sanitize URL attributes and span names to reduce cardinality, and can add a `summary` of what it removed, at `debug` (counts and key names), `info` (counts only) or `silent` level. Its documentation notes that a list of redacted key names can itself leak information, which is why this design uses `info` ([redaction processor README](https://github.com/open-telemetry/opentelemetry-collector-contrib/blob/main/processor/redactionprocessor/README.md)).

**Grafana Faro.** Grafana publishes Faro, a web SDK for real user monitoring, under the Apache 2.0 license. It instruments browser applications for performance metrics, logs, exceptions, events and traces so that front-end telemetry can be correlated with backend data, and its Core Web Vitals collection uses Google's web-vitals library ([grafana/faro-web-sdk](https://github.com/grafana/faro-web-sdk)). It is an example of the "own the pipeline" option: an open SDK sending to infrastructure you choose, rather than a vendor script with a vendor endpoint.

**Pinterest's real-time RUM.** Pinterest's engineering blog describes moving its web performance monitoring from daily aggregations to real-time metrics from real users, for its custom Pinner Wait Time metrics and Core Web Vitals on desktop and mobile web, so that regressions are detected within hours ([Web Performance Regression Detection, Part 2](https://medium.com/pinterest-engineering/web-performance-regression-detection-part-2-of-3-9e0b9d35a11f)). The freshness requirement in §1 comes from the same reasoning: a daily batch finds a regression a day late.

**Airbnb's Page Performance Score.** Airbnb published the design of a 0 to 100 score built from several real-user performance metrics, with platform-specific inputs for web, iOS and Android, and described aligning its web inputs with Web Vitals so that the score and Google's metrics move in the same direction ([Creating Airbnb's Page Performance Score](https://medium.com/airbnb-engineering/creating-airbnbs-page-performance-score-5f664be0936)). A composite score is useful for executives, but this design keeps it out of alerting: a page alerts on the specific vital and route that moved, because a composite can hide one metric's regression behind another's improvement.

---

## 7. Technologies & Tools

| Technology | Usage |
|------------|-------|
| web-vitals | version 6, LCP, INP, CLS and TTFB with attribution, soft navigations |
| Sentry | JavaScript SDK 11, errors, releases, source maps, replays, `tunnel` through the app origin |
| OpenTelemetry JS | `WebTracerProvider`, fetch and document-load instrumentation, custom session sampler |
| OpenTelemetry Collector | `redaction`, `tail_sampling`, batching, export to the trace store |
| W3C Trace Context | the `traceparent` header that joins browser and backend spans |
| Prometheus | histogram metrics and `histogram_quantile` for p75 alerts |
| Grafana | dashboards for vitals, spend per signal and redaction counts |
| Grafana Faro | open-source alternative for the browser SDK layer |
| BigQuery | warehouse for raw vitals beacons, 90-day retention |
| Cloudflare Workers | the `/t` ingest, label normalizer and `/api` proxy at the edge |
| Long Animation Frames API | script attribution for INP in Chromium browsers |
| GitHub Actions | source-map upload and the symbolication check before deploy |

---

## 8. Operational Playbook

### Telemetry has its own SLOs

| SLI | Objective | How it is measured |
|-----|-----------|--------------------|
| Beacon coverage | at least 95% of server-rendered page views produce a vitals beacon | server page count against beacon count, per route, daily |
| Symbolication | at least 99% of error events have a symbolicated top frame | error tracker query per release |
| PII scan | zero matches in the weekly sample | scanner over 10,000 events per signal |
| Freshness | vitals and errors queryable within 2 minutes at p95 | synthetic beacon with a timestamp, every 5 minutes |
| Spend | every signal under 90% of its daily quota at day end | quota controller report |

A pipeline that drops 20% of beacons produces a p75 that is wrong in a direction you cannot predict, which is worse than no number. Beacon coverage is the first panel on the dashboard.

### Runbook: PII found in a backend

1. Stop the source. Roll back the release that started sending it, or push a remote-config flag that disables the offending breadcrumb category or integration.
2. Add the field or pattern to the collector `redaction` config as a block, so that even an old client version cannot send it again.
3. Purge stored data. Use the vendor's deletion API by release id and time window, and delete the warehouse partitions for the affected days.
4. Record the incident with the privacy team, including the count of affected events and the retention they had.
5. Add a test to the scrub helpers (§4.2) that would have caught it.

### Runbook: span spend spike

1. Open the spend panel and find which service or route grew. A browser-side spike usually comes from a polling `fetch` inside a sampled session: a 2-second poll emits 1,800 spans in an hour.
2. Add the URL to `ignoreUrls` in the fetch instrumentation through remote config, or lower the base rate through the quota controller.
3. If the spike is backend-originated, check the tail sampling policies for a new error flood, which makes the error policy keep every trace.

### Runbook: a vitals alert fires

1. Read the alert payload: route, metric, p75 now and before, share of good, and the segment with the largest move.
2. Check releases deployed in the window, filtered by the `release` label.
3. Open the attribution data in the warehouse for that route and segment: the LCP element and sub-parts, the INP target and its long animation frames.
4. Hand off to the owning team with the attribution attached. The process for owning and holding the fix is in [hold_a_core_web_vitals_win_across_four_teams.md](hold_a_core_web_vitals_win_across_four_teams.md).

### Runbook: a release ships without readable stacks

1. The symbolication check (§4.3) should have blocked it. Find out why it passed: wrong release id, wrong output folder, or the check skipped.
2. Re-upload the maps for the release id from the CI artifact store, where the build keeps them for 90 days.
3. Re-run the check against production and confirm symbolicated frames on new events. Events already stored stay minified.

---

## 9. Common Pitfalls & War Stories

### 9.1 The SDK upgrade that started collecting request bodies

The upgrade from Sentry JavaScript SDK 10 to 11 left `dataCollection` unset, which in v11 collects cookies and request and response bodies by default (§4.2). **Impact:** about 41,000 error events over 3 days carried booking-form bodies with traveler names and passport numbers. The data had to be purged and the incident reported to the privacy team. **Fix:** explicit `dataCollection`, fail-closed collector redaction, and a weekly PII scan that found it.

### 9.2 The 60 million preflights

A first version propagated `traceparent` to `api.example.com` with CORS configured to allow it (§4.4). **Impact:** about 60 M extra `OPTIONS` requests a day at the API gateway, a 9% rise in gateway cost, and about 180 ms added at p75 to the first call to each new URL on mobile. Checkout's price call was among them. **Fix:** the API moved behind `/api` on the app origin.

### 9.3 The raw URL label

A release added a new hotel-gallery route without registering its template, and a developer had made the route label fall back to the raw path instead of `other`. Every hotel id became a label value. **Impact:** active series rose from about 100,000 to 1.4 M within 6 hours, and the metrics bill for that day was about 11 times the daily quota before the quota controller's alert fired. **Fix:** unknown routes map to `other` at the edge, and the normalizer has a test for it (§4.6).

### 9.4 The backend that sampled on its own

The browser sampled 2% of sessions and the backend sampled 1% of requests independently (§4.1). **Impact:** about 0.02% of browser traces had a server half. During a checkout slowdown, the team had 9 days of traces and not one that showed the slow pricing query from the click. **Fix:** `ParentBasedSampler` on every backend service, and a dashboard panel for the share of browser traces with a server span, which should be above 95%.

### 9.5 Beacons blocked by ad blockers

The vendor RUM script sent beacons to the vendor's domain. Content blockers matched the domain. **Impact:** about 18% of desktop page views produced no beacon, concentrated in users with blockers, who also skewed toward faster devices, so the measured p75 LCP was about 120 ms worse than reality on desktop. **Fix:** first-party `/t` endpoint and the SDK `tunnel` option, with beacon coverage as an SLO.

### 9.6 The beacon that was too big

A developer added the full LoAF entry list to the vitals beacon. On pages with many long frames, the payload passed 64 KiB, and `sendBeacon` returned `false`, because the beacon and keepalive quota is about 64 KiB in flight. The code did not check the return value. **Impact:** about 6% of beacons from the slowest pages were lost, which removed exactly the samples that set the p75, and INP p75 on two routes looked about 40 ms better than it was. **Fix:** keep the top three scripts and check the 16 KiB cap in UTF-8 bytes. Strip attribution if needed and drop any payload still over the cap. If queuing fails while the page is visible, try `fetch` without `keepalive`.

### 9.7 RUM behind the consent banner

A release loaded the whole RUM bundle only after consent. Users who never answered the banner sent nothing. **Impact:** those users had slower sessions, because the banner itself was often their LCP element, and RUM p75 LCP looked about 150 ms better than CrUX for two weeks. **Fix:** the vitals collector sends no personal data and no identifiers that need consent under the company's legal assessment, so it loads for every session. Replay and the error SDK's user context still wait for consent.

---

## 10. Capacity Planning

### Volume against quota, after the design

| Signal | Daily volume | Quota | Headroom |
|--------|--------------|-------|----------|
| Vitals beacons into the warehouse | about 9.1 M beacons, 6.4 GB raw | 10 GB | 36% |
| Error events after dedupe, filters and caps | about 46,000 | 60,000 | 23% |
| Spans, browser and backend | about 5.2 M | 6 M | 13% |
| Replay sessions | 12,000 base + about 10,000 on error, then capped at 12,000 total | 12,000 | none, capped by the SDK rates and a hard limit at ingest |
| Active metric series | about 100,000 | 120,000 | 17% |

Replay is the tightest signal. The on-error rate is set so that the sum stays under the cap on a normal day, and the ingest layer drops new replay sessions past the cap, keeping error events. On a bad day, when errors spike, replay coverage of errors falls first, which is acceptable because the error events still arrive with breadcrumbs.

### Ingest tier

| Item | Value |
|------|-------|
| Peak beacon rate | about 260 page views/s, about 700 beacons/s including errors and span batches |
| Request size cap | 16 KiB at the edge, 413 above it |
| Per-session rate limit | 120 requests a minute, drops beyond it |
| Edge compute | normalizer and scrubber, under 2 ms per request |
| Collector instances | 3 for redundancy, each sized for the full peak |
| Collector memory for tail sampling | `decision_wait` 10 s x about 60 backend-rooted traces/s x about 40 spans = about 24,000 spans in memory, under 100 MB |

### Retention and stored volume

| Store | Retention | Steady-state size | Who can read it |
|-------|-----------|-------------------|-----------------|
| Raw vitals beacons, warehouse | 90 days | about 580 GB | front-end and performance engineers |
| Vitals histograms | 13 months | about 100,000 series at 1-minute resolution, downsampled to 1 hour after 30 days | everyone |
| Error events | 90 days | about 4.1 M events | engineers, support with masked view |
| Traces | 30 days | about 156 M spans | engineers |
| Replays | 30 days | about 360,000 sessions | engineers with a recorded reason, access logged |
| Source maps | 90 days | about 2 GB per month of releases | CI and the error tracker only |

Replay access is logged and requires a reason, because even a masked replay shows what a person did on the site. The 13-month histogram retention exists for year-over-year comparison of seasonal traffic, which is large in travel.

### Growth

Traffic is growing at about 30% a year. Vitals and errors grow linearly with traffic, so their quotas need to grow with it. Spans and replays do not have to, because the quota controller lowers the base rate as traffic rises. At 2.4 M sessions a 2% base rate fits. At 3.1 M sessions next year, the controller would settle near 1.5%, which still gives about 75 traced sessions a day to a route with 5,000 sessions. The point where sampling stops answering questions is when the smallest flow you care about falls below about 50 traced sessions a day. Plan the quota increase for that point, not for the traffic number.

### People

| Role | Load |
|------|------|
| Front-end platform owner of the SDK bundle, scrubbers and normalizer | about 0.5 FTE |
| Observability team for collector, quotas and storage | about 0.3 FTE of an existing team |
| Privacy review | 2 hours a month, plus each SDK major upgrade |
| Product teams | register new routes in the template list, about 10 minutes per route |

---

## 11. Interview Discussion Points

**Q: How would you design a RUM and client observability pipeline under a fixed budget?**
**Short:** Split it into per-signal volume quotas, keep vitals and deduplicated errors at full rate, sample traces by session and flow value, and enforce labels and PII rules at a first-party ingest.

Turn the budget into daily quotas for spans, error events, metric series and replays, because a quota maps to a sampling rate. Vitals beacons are small and p75 of small segments needs every sample, so keep them at 100%. Errors stay at 100% with deduplication and a cap per fingerprint. The browser compares a fixed session bucket with the cutoff for the current flow. The backend honors each trace's sampled flag. Everything goes through an endpoint on your own origin, where size limits, label allowlists and scrubbing are enforced, and a controller lowers sample rates before a quota is hit.

**Q: Why sample traces per session rather than per trace?**
**Short:** A fixed session bucket keeps sampling consistent within a flow and lets checkout use a higher cutoff.

In an SPA, each page load and each interaction starts a trace. A 2% per-trace sampler gives you 2% of the traces of every session, never a full path from search to checkout. A hash of the session ID gives a fixed bucket. The higher checkout cutoff can start sampling a session that the base cutoff skipped. On the backend, `ParentBasedSampler` reads the `traceparent` flag so every sampled browser trace has its server half. Independent backend sampling at 1% would leave 99% of browser traces without one.

**Q: Why keep Core Web Vitals beacons at 100% when you sample traces?**
**Short:** A p75 for a small segment needs every sample to be stable, and a vitals beacon is about 700 bytes, so full collection is cheap.

A route with 800 views a day in its smallest device segment has 80 samples at a 10% rate, and the confidence interval on a p75 from 80 samples is wide enough to move a page between good and needs-improvement. At 100% the interval narrows to a few percentile points. The beacon costs little, so the budget is better spent here than on more traces.

**Q: How does adding trace propagation change your CORS behavior?**
**Short:** traceparent is not a safelisted header, so every cross-origin API call that carries it is preflighted, and the preflight cache is keyed per URL and capped at 2 hours in Chromium.

With 25 distinct API URLs per session, that is about 25 preflights per session and one extra round trip before the first call to each URL. At 2.4 M sessions a day that is 60 M extra `OPTIONS` requests. The server must also list `traceparent` in `Access-Control-Allow-Headers`, or the browser blocks the call. The cleanest fix is to route the API through the app's own origin, so calls are same-origin and need no CORS at all. Propagating only in sampled sessions is worse than it looks, because it makes the sampled sessions slower than the rest and biases the traces.

**Q: How do you keep PII out of client telemetry?**
**Short:** Template URLs and allowlist query parameters in the browser, set every SDK data category explicitly, then redact again in the collector with a fail-closed allowlist and scan stored data weekly.

PII arrives through URLs, breadcrumbs, request bodies, error messages and replays. In the browser, map paths to route templates with unknown paths becoming `other`, keep only allowlisted query parameters, drop console breadcrumbs, mask replay text and scrub error messages. Pin SDK defaults: in Sentry's JavaScript SDK 11, an unset `dataCollection` collects cookies and request bodies. In the collector, the `redaction` processor removes every attribute not in `allowed_keys` and masks values that match email and card patterns. A weekly scanner over stored events catches what both layers missed.

**Q: Why alert on p75 instead of the average INP?**
**Short:** Grade INP at p75 across page views because a good-looking mean can hide slow views.

Store vitals as histograms with bucket boundaries on the thresholds (200 and 500 ms for INP, 2.5 and 4 s for LCP, 0.1 and 0.25 for CLS). Compute p75 with `histogram_quantile` over merged buckets per route, and also the share of page views at or below the good threshold, which must stay at or above 0.75. Require a minimum sample per window, page only when two windows agree, and never average per-segment percentiles.

**Q: What causes a metrics bill to explode, and how do you prevent it?**
**Short:** Unbounded label values such as raw URLs, user ids or long-tail countries multiply active series, so enforce per-metric allowlists with an other bucket at ingest.

Multiply the distinct values of each label by the histogram's series per metric, and the naive label set in this study reached about 11.9 M active series against a 120,000 quota. Folding countries to the top 20, releases to the last 3, and moving connection class to the warehouse brought it to about 100,000. The normalizer at the edge is the only place labels are created, so one tested function controls the bill. Raw URLs, user ids and error messages go to traces, the error tracker or the warehouse, never to metric labels.

**Q: How do you make sure production stack traces are readable?**
**Short:** Use one release id everywhere, upload hidden source maps before deploy, block the deploy if upload fails, and verify with a synthetic error that the top frame symbolicates.

The git SHA tags the bundle, the error SDK, the beacons and the traces. CI uploads maps keyed to it, deletes the `.map` files from the artifact so they never reach the CDN, and then throws a synthetic error from a preview of the same artifact and checks for a symbolicated frame. Keep maps at least as long as old assets can still run, here 90 days against 30 days of asset retention.

**Q: Why send telemetry to your own origin instead of the vendor's endpoint?**
**Short:** A first-party endpoint avoids ad-block loss, keeps vendor keys out of the bundle, and gives you one place to enforce size limits, scrubbing and label rules.

Content blockers match known telemetry domains, and the users they remove are not a random sample, so the measured p75 shifts. A first-party `/t` endpoint plus the SDK's `tunnel` option fixes coverage. It also means no vendor API key ships to browsers, and the edge can reject oversized payloads, rate-limit a runaway session and normalize labels before data reaches any vendor.

**Q: What can go wrong with sendBeacon?**
**Short:** It shares an in-flight quota of about 64 KiB with keepalive fetches, returns false when the quota is exceeded, and silently loses the largest beacons, which often come from the slowest pages.

Keep beacons small, with at most three LoAF scripts. Check the 16 KiB cap in UTF-8 bytes before and after you strip attribution. If queuing fails while the page is visible, try `fetch` without `keepalive`. Use `sendBeacon` at `pagehide` because a normal `fetch` started during unload can be cancelled. Measure beacon coverage against server-side page counts, because lost beacons bias p75 in the optimistic direction.

**Q: Should a consent decision gate the RUM script?**
**Short:** Gate what needs consent, such as replay and user identifiers, but if performance beacons carry no personal data, gating them removes the slowest sessions and flatters p75.

In this study the users who never answered the consent banner had slower sessions, partly because the banner was their LCP element. Gating all RUM on consent made p75 LCP about 150 ms better than CrUX. Split the bundle: an anonymous vitals collector with route templates and no identifiers, which the company's legal assessment allowed for every session, and the replay and error user context, which wait for consent. The legal call belongs to the privacy team, and the design should make the split possible.

**Q: How would you evolve this design as traffic doubles?**
**Short:** Grow vitals and error quotas with traffic, let the quota controller lower trace and replay rates, and raise those quotas only when the smallest important flow falls below about 50 traced sessions a day.

Vitals and errors scale linearly and must keep full coverage. Spans and replays do not need to grow, because a lower rate on more traffic gives the same number of samples. The real limit is diagnostic, not financial: once a flow that matters gets too few traces to estimate its latency, the quota must rise. Watch label growth separately, because new routes and markets add series even when traffic is flat.
