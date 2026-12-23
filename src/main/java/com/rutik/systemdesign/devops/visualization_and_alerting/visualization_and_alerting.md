# Visualization & Alerting

> Phase 6 — Observability & SRE · Difficulty: Intermediate

> **Version anchor (2026-11-25).** Current releases: **Grafana v13.3.2** (2026-11-24), **Alertmanager v0.35.1** (2026-11-24) and **Prometheus v3.16.0** (2026-11-05). Grafana **Git Sync** is generally available from Grafana 13.0 (the `provisioning.grafana.app/v0alpha1` `Repository` resource). **Perses v0.55.1** (2026-11-02) is the latest stable release of the CNCF Sandbox dashboard project. The **Grafana Foundation SDK** (Apache-2.0) ships builders for Go, TypeScript, Python, PHP and Java.

Visualization turns raw telemetry into **dashboards humans can read at a glance**; alerting turns telemetry into **pages that wake the right person at the right time — and only when action is needed**. **Grafana** is the de-facto dashboard layer over metrics/logs/traces; **Alertmanager** (and Grafana Alerting) dedupes, groups, silences, and routes alerts to **PagerDuty / Jira Service Management Operations / Slack**. The hardest problem here is not building dashboards — it's **alert quality**: too many alerts cause fatigue and missed incidents; too few mean outages go unnoticed. The modern answer is **SLO burn-rate alerting** instead of static thresholds.

---

## 1. Concept Overview

Two distinct jobs, often conflated:

**Visualization** — dashboards that present metrics (Prometheus), logs (Loki/ELK), and traces (Tempo/Jaeger) in panels: time series, heatmaps, stat tiles, tables. Good dashboards answer a specific question (is the API healthy? is the queue backed up?) and follow conventions like the **RED method** (Rate, Errors, Duration per service) for request-driven systems and the **USE method** (Utilization, Saturation, Errors per resource) for infrastructure. Dashboards are for *investigation and situational awareness*, not for alerting.

**Alerting** — the pipeline that converts a condition (PromQL rule firing) into a human notification:

1. **Detect** — Prometheus (or Grafana) evaluates an alerting rule; when true for the `for:` duration it sends an alert to Alertmanager.
2. **Process** — Alertmanager **groups** related alerts (so 50 pods down = 1 page, not 50), **dedupes** identical alerts from HA Prometheus pairs, applies **inhibition** (a higher-severity alert suppresses dependent lower ones) and **silences** (mute during maintenance).
3. **Route** — a routing tree maps alerts (by labels like `severity`, `team`) to **receivers**: page (PagerDuty, JSM Operations) for urgent, ticket/Slack for non-urgent.
4. **Notify** — the on-call tool escalates per its policy if unacknowledged (see [incident_management_and_oncall](../incident_management_and_oncall/incident_management_and_oncall.md)).

The central tension is **alert fatigue**: an alert that fires without requiring human action trains people to ignore alerts, which eventually causes a real one to be missed. Every alert must be **actionable, urgent (if it pages), and tied to user impact**. The discipline that achieves this is alerting on **SLO error-budget burn rate** — page only when you're consuming the budget fast enough to threaten the SLO — instead of on raw symptoms like CPU > 80%.

---

## 2. Intuition

> **One-line analogy**: A dashboard is the hospital monitor a doctor watches at the bedside; an alert is the code-blue klaxon. You don't want the klaxon firing every time a heart rate ticks up — only when a patient is genuinely crashing. A klaxon that cries wolf gets muted, and then a real arrest is missed.

**Mental model**: Telemetry flows in; dashboards are *pull* (a human looks when they want to know) and alerts are *push* (the system interrupts a human because action is needed now). Alertmanager sits between "a rule fired" and "a human's phone buzzes," collapsing a storm of correlated firings into one meaningful, routed, deduplicated notification.

**Why it matters**: Observability data is worthless if no human notices the right signal at the right time. The quality of your alerts directly determines your MTTD (mean time to detect) and your on-call team's sanity. Alert fatigue is a leading cause of both burnout and missed incidents — paradoxically, *more* alerts make you *less* safe.

**Key insight**: The goal is **the minimum number of pages that still catches every real, urgent, user-impacting problem**. Page on *symptoms users feel* (SLO burn, error rate, latency) — not on *causes* (high CPU, a full disk) which belong on dashboards or tickets. A page must always mean "a human must act now," or it shouldn't be a page.

---

## 3. Core Principles

1. **Page on symptoms, not causes.** Alert on user-visible impact (SLO burn, errors, latency); dashboard the causes.
2. **Every page must be actionable and urgent.** If no immediate human action is needed, it's a ticket, not a page.
3. **Group and dedupe.** One root cause = one page; collapse correlated firings; dedupe HA pairs.
4. **Route by severity and ownership.** `severity=page` → on-call tool; `severity=ticket` → Slack/Jira; per-team trees.
5. **Use SLO burn-rate alerting** (multi-window, multi-burn) over static thresholds to balance fast detection and low noise.
6. **Dashboards answer one question well** (RED/USE), include the SLO and error budget, and link to runbooks.
7. **Inhibit and silence deliberately** — suppress dependent alerts and mute during planned maintenance.

---

## 4. Types / Architectures / Strategies

### Dashboard methods

| Method | For | Signals |
|--------|-----|---------|
| RED | Request-driven services | Rate, Errors, Duration |
| USE | Resources (CPU, disk, network) | Utilization, Saturation, Errors |
| Four Golden Signals (Google SRE) | Services | Latency, Traffic, Errors, Saturation |

### Alert severity tiers

| Severity | Means | Routes to | Response |
|----------|-------|-----------|----------|
| page / critical | User impact now, act immediately | PagerDuty / JSM Operations (24/7) | Wake on-call |
| ticket / warning | Degraded, fix in business hours | Slack/Jira | Triage soon |
| info | Awareness only | Slack channel / dashboard | No action |

### Alertmanager processing stages

| Stage | Purpose |
|-------|---------|
| Grouping | Collapse alerts sharing labels into one notification (`group_by`) |
| Deduplication | Drop identical alerts from HA Prometheus replicas |
| Inhibition | A firing high-severity alert suppresses dependent lower-severity ones |
| Silencing | Mute matching alerts for a window (maintenance) |
| Routing | Match labels → receiver (the routing tree) |

### Burn-rate alert windows (for a 99.9% SLO, 30-day budget)

| Burn rate | Long window | Short window | Budget consumed before page | Severity |
|-----------|-------------|--------------|------------------------------|----------|
| 14.4x | 1h | 5m | ~2% in 1h | page (fast) |
| 6x | 6h | 30m | ~5% in 6h | page/ticket |
| 3x | 1d | 2h | ~10% in 1d | ticket (slow) |

**What this actually says.** "Burn rate is a speed limit on failure: 1x is the exact pace that would use up the whole month's budget in exactly a month, so 14.4x means you are failing 14.4 times faster than the SLO can afford."

The whole table is generated from one definition, `burn_rate = observed_bad_ratio / error_budget`. Nothing here is a tuned magic number — pick how much budget you are willing to lose before someone's phone rings, and the multiplier falls out.

| Symbol | What it is |
|--------|------------|
| SLO target | The promise, here 99.9% of requests succeed over a rolling 30 days |
| Error budget | `1 - SLO` = `1 - 0.999` = `0.001`, the fraction of requests allowed to fail |
| Observed bad ratio | Failed requests / total requests, measured over the window |
| Burn rate | `observed_bad_ratio / 0.001`. 1x exhausts the budget in exactly 30 days |
| Long window | The window that must confirm the burn is real (1h / 6h / 1d) |
| Short window | The confirmation window that lets the alert clear fast (5m / 30m / 2h) |
| Budget consumed | Share of the 30-day budget spent during one long window at that burn rate |

**Walk one example.** Push the 30-day budget through each row and watch the last column appear:

```
  SLO 99.9%  ->  budget = 1 - 0.999 = 0.001
  30 days    = 30 x 24 x 60          = 43,200 minutes
  budget in minutes = 43,200 x 0.001 =     43.2 minutes of badness per month

  row        burn   long win   bad ratio       bad minutes in window   / 43.2   consumed
  fast page  14.4x     1h      14.4x0.001 =    60 x 0.0144 =  0.864     0.864     2%
                               0.0144
  mid        6.0x      6h      6x0.001    =   360 x 0.006  =  2.160     2.160     5%
                               0.006
  slow       3.0x      1d      3x0.001    =  1440 x 0.003  =  4.320     4.320    10%
                               0.003

  Time to burn the entire month at each rate:  720h / 14.4 =  50h
                                               720h /  6   = 120h
                                               720h /  3   = 240h
```

So the fast page fires having spent only 2% of the month's budget, while the slow ticket is allowed to spend 10% before it bothers anyone. That asymmetry is deliberate: a 14.4x burn would empty the entire month in 50 hours, so it must interrupt a human tonight; a 3x burn takes 240 hours to do the same damage and can wait for business hours.

**Why the threshold is written as `14.4 * 0.001` and not `0.0144`.** Keeping the budget factored out means one edit re-targets every rule. Move to a 99.95% SLO and the budget becomes `0.0005`, so the same 14.4x page now fires at a `0.0072` error ratio — half the previous trigger, because you promised twice the reliability. Hardcoding `0.0144` silently leaves the alert calibrated to the old, looser promise.

---

## 5. Architecture Diagrams

**Alerting pipeline: rule to Alertmanager to human**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    prom@{ icon: "logos:prometheus", form: "square", label: "Prometheus<br/>HA pair A+B", pos: "b", h: 44 }
    prom -->|"rule fires, for: 10m"| am["Alertmanager cluster"]
    am --> proc["Group by alertname/cluster/service<br/>Dedupe HA replicas A vs B<br/>Inhibit: ClusterDown suppresses PodDown<br/>Silence: muted 02:00-03:00"]
    proc --> route{"Routing tree<br/>match severity / team"}

    route -->|"severity=page"| pd(["PagerDuty<br/>on-call phone, escalate if no ack"])
    route -->|"severity=ticket"| slack(["Slack #team-alerts<br/>Jira"])
    route -->|"team=payments"| payTeam(["Payments<br/>on-call only"])

    class am,proc,route mathOp
    class pd,payTeam mathOp
    class slack train
```

Alertmanager collapses a firing storm into one deduplicated, routed notification: grouping turns 200 `PodDown` alerts into 1 notification, HA dedup turns the A/B replica pair's identical firings into 1 page, and inhibition/silencing suppress the rest before the routing tree sends `severity=page` to PagerDuty, `severity=ticket` to Slack/Jira, and team-scoped alerts to the right on-call.

**Dashboard hierarchy: drill down from overview to root cause**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    overview(["Overview<br/>RED + SLO + error budget remaining"]) -->|"click a red service"| service(["Service<br/>Rate / Errors / Duration + deploy markers"])
    service -->|"click a latency exemplar"| trace(["Trace<br/>span waterfall for the slow request"])
    trace -->|"trace_id"| logs(["Logs<br/>the exact log lines"])

    class overview io
    class service req
    class trace req
    class logs base
```

Each click narrows scope by one level — overview to service to trace to logs — turning a vague "something's slow" into the exact failing span and its logs in three hops (see the dashboards question in section 12).

**Symptom vs cause: what earns a page versus a dashboard panel**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    signal(["Telemetry condition fires"]) --> decide{"Does a user<br/>feel it right now?"}
    decide -->|"yes: symptom"| page["PAGE<br/>SLO burn 14.4x · error ratio over 5%<br/>p99 over 1s · queue never draining"]
    decide -->|"no: cause"| dash["DASHBOARD<br/>CPU 85% · disk 70%<br/>GC pauses · per-pod memory"]

    class signal req
    class decide mathOp
    class page lossN
    class dash train
```

The same decision rule from Core Principle 1 drawn as a fork: anything a user would feel right now pages; everything else — the causes an engineer investigates afterward — stays on a dashboard.

---

## 6. How It Works — Detailed Mechanics

### Alertmanager configuration — routing, grouping, inhibition

```yaml
# alertmanager.yml
route:
  receiver: default-slack            # catch-all
  group_by: [alertname, cluster, service]   # collapse correlated firings
  group_wait: 30s                    # wait to batch initial alerts in a group
  group_interval: 5m                 # wait before notifying about NEW alerts in an existing group
  repeat_interval: 4h                # re-page if still firing and unresolved
  routes:                            # first match wins, so the narrow route comes first
    - matchers: [team="payments", severity="page"]
      receiver: pagerduty-payments   # team-specific escalation
      group_wait: 10s
    - matchers: [severity="page"]    # urgent -> PagerDuty
      receiver: pagerduty-critical
      group_wait: 10s                # page faster for criticals
      continue: false
    - matchers: [severity="ticket"]
      receiver: slack-tickets

inhibit_rules:
  # If the whole cluster is down, don't also page for every pod being down.
  - source_matchers: [alertname="ClusterDown"]
    target_matchers: [severity="page"]
    equal: [cluster]

receivers:
  - name: pagerduty-critical
    pagerduty_configs:
      - routing_key: "<integration-key>"
        severity: critical
  - name: slack-tickets
    slack_configs:
      - api_url: "<webhook>"
        channel: "#team-alerts"
        title: "{{ .CommonAnnotations.summary }}"
        text: "{{ .CommonAnnotations.runbook }}"
  - name: pagerduty-payments
    pagerduty_configs: [{ routing_key: "<payments-key>" }]
```

`group_wait` (default 30s) batches the first burst of a group; `group_interval` (5m) paces updates; `repeat_interval` (4h) re-notifies for unresolved alerts. These knobs are the primary anti-fatigue controls.

<!-- clip first-route-takes-the-payments-page -->

**Read it like this.** "Three stopwatches guard three different moments: how long to wait before the first buzz, how long before the next update about the same problem, and how long before nagging you that it is still broken."

| Symbol | What it is |
|--------|------------|
| `group_by` | The label set that defines a group; alerts sharing these values collapse into one notification |
| `group_wait` | Delay after a group's *first* alert before the initial notification, so siblings can join |
| `group_interval` | Minimum gap before notifying about *new* alerts joining an already-notified group |
| `repeat_interval` | How often a still-firing, unresolved group is re-sent |
| `continue: false` | Stop walking the routing tree after this match, so one alert hits one receiver |

**Walk one example.** A node dies at `t = 0` and 200 pods start reporting down:

```
  t = 0.0s    first PodDown alert reaches Alertmanager, group opens
  t = 0.4s    remaining 199 PodDown alerts arrive, same group_by key
  t = 30.0s   group_wait expires -> 1 notification listing 200 pods
              (with group_by: ['...'] this is 200 separate notifications, a 200:1 collapse)

  t = 45.0s   a 201st pod fails and joins the already-notified group
  t = 5m30s   group_interval (300s) since the last send expires -> update notification
              not at t = 45s: the group already notified, so updates are paced

  incident stays unresolved for 12h, repeat_interval = 4h
              re-notified at 4h, 8h, 12h  ->  12 / 4 = 3 reminders
              if each 15s rule evaluation sent a notification you would instead get
              12 x 3600 / 15 = 2,880 notifications for one incident
```

The critical route overrides `group_wait: 10s`, trading 20 seconds of batching for 20 seconds of faster detection — worth it when a human is being woken, not worth it for a Slack ticket.

**What breaks with a very long `repeat_interval`.** Alertmanager notifies once and then stays quiet for days, so an incident acknowledged at 2am and then forgotten stays silent. Four hours is the default, also when you leave the setting out, and it is the usual compromise: long enough that an engineer actively working the incident is not interrupted, short enough that a dropped handoff resurfaces before the next business day.

### SLO multi-window, multi-burn-rate alert rules

```yaml
# Page on a severe burn (14.4x over 1h, confirmed by 5m) and ticket on a slow burn (6x over 6h).
# SLO = 99.9%  ->  error budget = 1 - 0.999 = 0.001 (0.1%).
# Burn rate = (bad / total) / budget.  14.4x burns ~2% of a 30-day budget in 1 hour.
groups:
  - name: slo-burn-api
    rules:
      - alert: APIErrorBudgetBurnFast
        expr: |
          (job:slo_errors:ratio_rate1h{job="api"}  > (14.4 * 0.001))
          and
          (job:slo_errors:ratio_rate5m{job="api"}  > (14.4 * 0.001))
        for: 2m
        labels: { severity: page, team: api }
        annotations:
          summary: "API burning error budget at 14.4x (fast) - {{ $value | humanizePercentage }}"
          runbook: "https://runbooks/api-error-budget-burn"
      - alert: APIErrorBudgetBurnSlow
        expr: |
          (job:slo_errors:ratio_rate6h{job="api"}  > (6 * 0.001))
          and
          (job:slo_errors:ratio_rate30m{job="api"} > (6 * 0.001))
        for: 15m
        labels: { severity: ticket, team: api }
        annotations:
          summary: "API burning error budget at 6x (slow)"
          runbook: "https://runbooks/api-error-budget-burn"
```

The short window (5m/30m) makes the alert clear quickly once the burn stops; the long window (1h/6h) confirms the burn is real before paging. Burn-rate math lives in [sre_principles_and_slos](../sre_principles_and_slos/sre_principles_and_slos.md).

**Put simply.** "Fire only if the failure rate is 14.4 times the affordable rate *and* it is still that bad right now — the long window proves it happened, the short window proves it is still happening."

| Symbol | What it is |
|--------|------------|
| `job:slo_errors:ratio_rate1h` | Recording rule: failed requests / total requests over the trailing 1h |
| `job:slo_errors:ratio_rate5m` | Same ratio over the trailing 5m — the "is it still burning" check |
| `14.4 * 0.001` | The trigger ratio: 14.4x burn times the 99.9% SLO's `0.001` budget = `0.0144` |
| `and` | PromQL set intersection; both windows must exceed the threshold for the same series |
| `for: 2m` | The condition must hold continuously for 2m before the alert leaves pending |

**Walk one example.** An API serving 1,000 req/s, watched across a spike and a blip:

```
  threshold = 14.4 x 0.001 = 0.0144  (1.44% of requests failing)
  1h of traffic at 1,000 rps = 3,600,000 requests
  a sustained 1.44% failure rate = 3,600,000 x 0.0144 = 51,840 failed requests in 1h

  30-day budget at 1,000 rps: 30x24x3600x1000 = 2,592,000,000 requests
                              allowed failures = x 0.001 = 2,592,000
  51,840 / 2,592,000 = 0.02  ->  one hour just spent 2% of the month. Page.

  scenario          rate1h    rate5m    1h>thr   5m>thr   and   result
  real outage       0.0180    0.0210     yes      yes     yes   pages after for: 2m
  blip, 90s spike   0.0021    0.0250     no       yes     no    never pages
  outage recovered  0.0160    0.0002     yes      no      no    alert clears fast
```

Row two is why the long window exists: a 90-second spike barely moves the 1h average (0.0250 over 5 of the 60 minutes is 0.0250 x 5 / 60 = 0.0021), so nobody is woken. Row three is why the short window exists — without it the alert would keep paging for nearly an hour after the incident was fixed, because the 1h average stays polluted by the outage.

<!-- clip two-windows-before-the-page -->

**Why `for: 2m` and not `for: 0`.** The `and` already suppresses blips, but recording rules are evaluated on a schedule and a single scrape gap can momentarily spike a ratio. Two minutes costs almost nothing against a burn that takes 50 hours to exhaust the budget, and it removes the single-evaluation false page.

```mermaid
stateDiagram-v2
    [*] --> Idle

    state "Confirming Fast Burn" as ConfirmFast
    state "Confirming Slow Burn" as ConfirmSlow
    state "Paged to PagerDuty" as Paged
    state "Ticketed to Slack or Jira" as Ticketed

    Idle --> ConfirmFast: 1h AND 5m ratio over 14.4x budget
    Idle --> ConfirmSlow: 6h AND 30m ratio over 6x budget

    ConfirmFast --> Paged: sustained for 2m
    ConfirmSlow --> Ticketed: sustained for 15m

    ConfirmFast --> Idle: 5m window clears early
    ConfirmSlow --> Idle: 30m window clears early

    Paged --> Idle: burn rate drops
    Ticketed --> Idle: burn rate drops
```

The AND of both windows is what makes this safe. A real burn lifts the 5m ratio first and the 1h ratio later, and `for: 2m` starts only when both are over the limit. With all requests failing, the 1h ratio crosses 1.44% after about 52 seconds, so the page comes after about 3 minutes; at a 1.8% error ratio the crossing takes 48 minutes. A small blip like row two (about 8% of requests failing for 90 seconds) lifts only the 5m ratio, so the state never leaves `Idle` and nobody gets paged.

### A symptom alert vs the cause it replaces

```yaml
# BROKEN: alert on a CAUSE. CPU > 80% pages constantly but often has zero user impact
# (autoscaler handles it, or it's a batch job). Trains on-call to ignore pages.
- alert: HighCPU
  expr: instance:cpu:rate5m > 0.8
  for: 5m
  labels: { severity: page }
```

```yaml
# FIX: alert on the SYMPTOM users feel. Pages only when latency/errors actually degrade.
- alert: APILatencyHigh
  expr: |
    histogram_quantile(0.99, sum by (le) (rate(http_request_duration_seconds_bucket{job="api"}[5m]))) > 1
  for: 10m
  labels: { severity: page }
  annotations: { runbook: "https://runbooks/api-latency" }
# CPU stays on a dashboard for investigation, not as a page.
```

### Grafana panel and alert provisioning (as code)

```yaml
# Provision dashboards/alerts from Git (GitOps for observability - see ../gitops_argocd_flux).
apiVersion: 1
providers:
  - name: 'team-api'
    type: file
    options: { path: /var/lib/grafana/dashboards }
# A panel query (RED - error rate) using the recording rule from Prometheus:
#   expr:  job:http_errors:ratio_rate5m{job="api"}
#   thresholds: green < 0.01, yellow 0.01-0.05, red > 0.05
# Add a deploy annotation source so dashboards mark releases on the timeline.
```

File provisioning is one-way. Grafana reads the files and, with the default `allowUiUpdates: false`, refuses to save a provisioned dashboard from the UI, so every change has to go through the files.

### Dashboards as code: Git Sync, the Foundation SDK and Perses

Three layers solve three different problems: where the dashboard lives (Git Sync), how the JSON is produced (an SDK), and whether the dashboard format is Grafana's at all (Perses).

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold

    code(["Go / TS code<br/>Foundation SDK"]) -->|"build JSON in CI"| pr["Pull request<br/>grafana/ path"]
    pr --> repo["Git repo<br/>branch main"]
    repo -->|"poll 60 s<br/>or webhook"| graf["Grafana 13<br/>Git Sync"]
    graf -->|"UI save:<br/>commit or PR"| repo
    cue(["CUE / Go<br/>Perses SDK"]) -->|"percli dac build"| perses["Perses server<br/>or operator CRDs"]

    class code,cue io
    class pr,repo mathOp
    class graf train
    class perses frozen
```

**Git Sync** (GA in Grafana 13.0) connects a Grafana instance to a Git location: repository, branch and path. It is bidirectional. Grafana polls the branch every `intervalSeconds` (default 60), or reacts within seconds when the provider webhook is configured, and writes changes into its database. A dashboard saved in the UI becomes a commit; `workflows: [write]` commits directly, `workflows: [branch]` opens a branch for a pull request, so the review rule lives in Git branch protection. GitHub, GitHub Enterprise, GitLab and Bitbucket have dedicated integrations, and any other host works as a pure Git repository.

```yaml
apiVersion: provisioning.grafana.app/v0alpha1
kind: Repository
metadata: {name: team-api-dashboards}
spec:
  title: team-api dashboards
  type: github
  github: {url: "https://github.com/acme/observability", branch: main, path: grafana/team-api/}
  sync: {enabled: true, intervalSeconds: 60, target: folder}
  workflows: [branch]          # UI saves open a PR; no direct commits to main
```

Its limits are explicit: 10 repository connections by default on self-managed Grafana (`[provisioning] max_repositories`), 1 on Grafana Cloud Free and 10 on paid Cloud tiers, and Grafana recommends no more than 1,000 resources per connection because sync load on the Grafana database grows past that. Shard by capacity, not by team: group teams into a few shard folders of up to about 1,000 resources each and connect each folder separately, because one connection per team uses up the 10-connection limit.

**The Grafana Foundation SDK** generates the dashboard JSON from typed builders, so a fleet of 40 service dashboards is one function called 40 times instead of 40 copied JSON files that drift:

```go
func serviceDashboard(svc string) dashboard.Dashboard {
    d, _ := dashboard.NewDashboardBuilder(svc + " RED").
        Uid("red-" + svc).
        WithPanel(timeseries.NewPanelBuilder().Title("Error ratio").
            WithTarget(prometheus.NewDataqueryBuilder().
                Expr(`job:http_errors:ratio_rate5m{job="` + svc + `"}`))).
        Build()   // a wrong field type fails at compile time, not on a 3am dashboard
    return d
}
```

CI marshals the result to JSON and commits it under the Git Sync path, or applies it with Terraform. Reviewers then read a 10-line Go diff instead of a 2,000-line JSON diff.

**Perses** (Apache-2.0, CNCF Sandbox) is a separate dashboard server with an open dashboard specification, Go and CUE SDKs, static validation with `percli lint`, a `percli migrate` path from Grafana JSON, and a Kubernetes operator that reads dashboards as CRDs from application namespaces. It covers Prometheus, Tempo, Loki and Pyroscope data. Choose it when dashboards must be vendor-neutral or deployed per namespace with the app; stay on Grafana when you need its plugin and data-source breadth.

---

## 7. Real-World Examples

- **Google SRE (Golden Signals + burn-rate)**: the SRE Workbook codified alerting on the four golden signals and the multi-window multi-burn-rate pattern that the whole industry now copies — page on user-facing symptoms tied to SLOs, not on resource causes.
- **Grafana + Alertmanager standard stack**: the near-universal open-source pairing — Prometheus rules → Alertmanager routing/dedup → PagerDuty, with Grafana dashboards drilling from overview → service → trace.
- **PagerDuty / JSM Operations escalation**: companies route `severity=page` to an on-call schedule with escalation policies (ack within 5–15 min or escalate to the next responder, then the manager) and quiet `severity=ticket` to Slack.
- **Alert-fatigue cleanups**: teams that cut alert count by 70–90% (deleting non-actionable cause-based alerts, consolidating with grouping, converting most to tickets) routinely report faster real-incident response and lower on-call burnout.
- **Inhibition during regional outages**: when a region goes down, an inhibition rule suppresses the hundreds of dependent per-service alerts so on-call gets the one meaningful "region down" page instead of a pager storm.

---

## 8. Tradeoffs

| Decision | Option A | Option B | Key factor |
|----------|----------|----------|-----------|
| Alert basis | Static thresholds | SLO burn-rate | Simplicity vs noise/impact-alignment |
| Alert target | Symptoms (user impact) | Causes (CPU/disk) | Fewer/meaningful pages vs early-but-noisy |
| Sensitivity | More alerts (catch everything) | Fewer alerts (low fatigue) | Detection coverage vs fatigue/burnout |
| Engine | Alertmanager (Prometheus-native) | Grafana Alerting (unified) | Mature routing vs single pane over many sources |
| Routing | Single catch-all | Per-team severity tree | Simplicity vs ownership/escalation |
| Dashboards in Git | File provisioning (one-way, UI read-only) | Git Sync (bidirectional, UI saves become commits or PRs) | Strict code-only change path vs letting UI authors keep editing |
| Dashboard source | Exported JSON | SDK code (Foundation SDK, Perses CUE/Go) | Few hand-built dashboards vs a fleet generated from one template |
| Notification | Page everything urgent | Page critical, ticket the rest | Coverage vs sleep/sanity |

---

## 9. When to Use / When NOT to Use

**Use dashboards for:** investigation, situational awareness, capacity trends, post-incident review, and showing SLO/error-budget status. Use **paging alerts for:** user-impacting, urgent, actionable conditions (SLO burn, error spikes, latency breaches, hard-down components) — anything that genuinely requires a human to act *now*.

**Do NOT page for:** causes without user impact (CPU/memory/disk that the autoscaler or headroom absorbs), predictable noise (deploy blips, batch-job churn), anything you'd just acknowledge and ignore, or conditions where no action is possible. Those belong on dashboards or as tickets. Don't build a dashboard for every metric either — dashboard sprawl is its own fatigue; build dashboards that answer a specific operational question (RED/USE) and delete the rest. If an alert has fired 20 times this month and nobody acted, delete it or convert it to a ticket.

---

## 10. Common Pitfalls

**Pitfall 1 — Paging on causes instead of symptoms (alert fatigue).**

```yaml
# BROKEN: CPU/disk/memory threshold pages. These fire constantly with no user impact;
# on-call learns to swipe them away, then misses the one real page.
- alert: HighMemory
  expr: container_memory_usage_bytes / container_spec_memory_limit_bytes > 0.85
  for: 5m
  labels: { severity: page }
```

```yaml
# FIX: page on the user-visible symptom; keep memory as a dashboard panel / ticket.
- alert: APIErrorBudgetBurnFast
  expr: |
    (job:slo_errors:ratio_rate1h{job="api"} > (14.4 * 0.001))
    and (job:slo_errors:ratio_rate5m{job="api"} > (14.4 * 0.001))
  for: 2m
  labels: { severity: page }
  annotations: { runbook: "https://runbooks/api-error-budget-burn" }
```

**Pitfall 2 — No grouping, so one outage = a pager storm.** With `group_by: ['...']`, which turns grouping off, a node failure that drops 200 pods sends 200 separate pages, drowning the signal and the on-call. (With no `group_by` at all, Alertmanager puts every alert of the route in one group, which hides unrelated faults.) FIX: `group_by: [alertname, cluster, service]`, add inhibition rules so a `ClusterDown` suppresses dependent `PodDown` alerts, and tune `group_wait`/`group_interval`.

<!-- clip forty-one-alerts-one-page -->

**Pitfall 3 — Alerts with no runbook and no severity routing.** A page that says only "HighErrorRate" with no link, no severity label, and routed to a generic channel leaves the responder guessing at 3am. FIX: every alerting rule carries a `severity` label, a `summary`, and a `runbook` annotation; the routing tree sends `page` to PagerDuty and `ticket` to Slack (runbooks: see [incident_management_and_oncall](../incident_management_and_oncall/incident_management_and_oncall.md)).

**Pitfall 4 — Forgetting to silence during maintenance.** A planned deploy or DB migration triggers a flood of expected alerts, paging on-call for work they already know about and desensitizing them. FIX: create a scoped Alertmanager silence for the maintenance window/labels (and ideally automate it from the deploy pipeline), then ensure it expires.

**Pitfall 5: committing UI-exported JSON as "dashboards as code".** The export carries the source instance's data-source UIDs, a `version` counter and every default the UI filled in, so the file is thousands of lines no one reviews, and on another instance the panels report the data source as not found. FIX: generate dashboards from an SDK with data sources passed as variables, or let Git Sync own the files so the instance that edits them also writes them.

---

## 11. Technologies & Tools

| Tool | Purpose |
|------|---------|
| Grafana | Dashboards over metrics/logs/traces (AGPLv3); unified Grafana Alerting |
| Alertmanager | Group/dedupe/inhibit/silence/route Prometheus alerts |
| PagerDuty | On-call scheduling, escalation, paging |
| Jira Service Management Operations | On-call scheduling and escalation (Atlassian) |
| Slack / Microsoft Teams | Non-urgent ticket/notification channels |
| Prometheus alerting rules | Detect conditions, emit alerts (see [observability_metrics_prometheus](../observability_metrics_prometheus/observability_metrics_prometheus.md)) |
| Sloth / Pyrra | Generate SLO + burn-rate alert rules from SLO specs |
| Kibana / OpenSearch Dashboards | Log dashboards/alerts for ELK |
| Grafana IRM | On-call scheduling, escalation and incident response, integrated with Grafana Alerting |
| Statuspage / Atlassian Statuspage | Public status communication |
| Grafana Git Sync | Bidirectional sync of dashboards and folders between Grafana 13+ and a Git branch/path |
| Grafana Foundation SDK | Typed builders (Go, TypeScript, Python, PHP, Java) that emit dashboard JSON |
| Perses / `percli` | CNCF Sandbox dashboard server with an open spec, CUE and Go SDKs, lint, and a Kubernetes operator |
| Grafonnet | Jsonnet library for generating Grafana dashboards |

---

## 12. Interview Questions with Answers

**Q: A team edits a provisioned dashboard in the Grafana UI and the save fails, or the edit vanishes on the next reload. Why, and how does Git Sync change that?**
**Short:** File provisioning is one-way, so Grafana blocks or overwrites UI edits; Git Sync is bidirectional and turns a UI save into a commit or pull request on the synced branch.
Classic file provisioning loads JSON from disk and treats the files as the source of truth. With the default `allowUiUpdates: false` the UI refuses to save, and with it set to `true` the edit is saved to the database only, so the next change to the provisioning file overwrites it. Git Sync (GA in Grafana 13.0) is a `Repository` resource pointing at a repository, branch and path. Grafana polls it every 60 seconds by default, or reacts within seconds to a webhook, and a UI save is written back as a direct commit (`workflows: [write]`) or a branch for a pull request (`workflows: [branch]`). Branch protection then decides who may change production dashboards, and UI authors keep their editor.

**Q: Why generate dashboards with the Grafana Foundation SDK or Perses CUE instead of committing exported JSON?**
**Short:** Exported JSON is a huge, unreviewable diff that copies and drifts per service; an SDK builds every service's dashboard from one typed function and catches errors at compile time.
An exported dashboard is thousands of lines including data-source UIDs from the source instance and defaults the UI filled in, so a one-threshold change shows up as a large diff and the 40 per-service copies diverge. The Foundation SDK (Go, TypeScript, Python, PHP, Java) gives builders such as `dashboard.NewDashboardBuilder` and `timeseries.NewPanelBuilder`; a function takes the service name and returns the dashboard, CI marshals it to JSON, and Git Sync or Terraform deploys it. A wrong field type fails the build, and a template change updates all 40 dashboards in one reviewed PR. Perses offers the same model through CUE and Go SDKs plus `percli lint` for static validation.

**Q: When would you pick Perses over Grafana for dashboards?**
**Short:** When dashboards must follow an open, vendor-neutral spec and ship per namespace as Kubernetes CRDs; Perses is an Apache-2.0 CNCF Sandbox project with CUE and Go SDKs.
Perses is a dashboard server built around an open dashboard specification, with Go and CUE SDKs, a CLI (`percli`) that lints and applies dashboards, a migration path from Grafana JSON, and an operator that reads dashboards as CRDs from each application's namespace, so a service ships its dashboard with its Helm chart. It reads Prometheus, Tempo, Loki and Pyroscope. Grafana remains the choice when you need its large plugin and data-source catalogue, Grafana Alerting or Grafana Cloud. The licence differs too: Perses is Apache-2.0, Grafana is AGPLv3, which matters if you embed the dashboard UI in a product.

**Q: What's the difference between a dashboard and an alert, and when do you use each?**
**Short:** A dashboard is a pull tool a human checks for investigation; an alert is a push tool that interrupts someone because urgent action is needed.

A dashboard is a *pull* tool — a human looks at it to investigate or maintain situational awareness — while an alert is a *push* tool that interrupts a human because action is needed. Use dashboards for investigation, trends, capacity, and showing SLO/error-budget status (RED/USE methods); use paging alerts only for urgent, user-impacting, actionable conditions. Conflating them (dashboarding what should page, or paging what should be a dashboard) is the root of most observability dysfunction.

**Q: Why alert on symptoms rather than causes?**
**Short:** Symptoms like error rate and latency are what users experience, catching every problem that matters, while a cause like high CPU pages constantly with no guaranteed user impact.

Symptoms (high error rate, latency, SLO burn) are what users actually experience, so alerting on them catches every problem that matters and ignores causes that have no user impact. A cause like CPU > 80% pages constantly even when the autoscaler absorbs it or it's a harmless batch job, training on-call to ignore pages — which eventually causes a real page to be missed. Page on symptoms tied to user impact; keep causes on dashboards for investigation once a symptom alert fires.

**Q: What is alert fatigue and how do you fight it?**
**Short:** Alert fatigue is the desensitization from frequent non-actionable pages that eventually causes a real incident to be missed, fought by keeping every page actionable.

Alert fatigue is the desensitization that happens when on-call receives frequent non-actionable alerts, so they start ignoring or auto-acking pages and eventually miss a real incident. Fight it by ensuring every page is actionable and urgent, deleting or converting noisy cause-based alerts to tickets, grouping correlated alerts so one outage is one page, using SLO burn-rate alerting instead of static thresholds, and auditing alert-to-action ratios (if nobody acts on an alert, kill it). The counterintuitive truth is that fewer, higher-quality alerts make you safer.

**Q: How do multi-window, multi-burn-rate SLO alerts work and why are they better than static thresholds?**
**Short:** Multi-window burn-rate alerts fire only when a threshold is exceeded over both a long and short window simultaneously, tying paging directly to SLO breach risk.

They alert when the error-budget burn rate exceeds a threshold over both a long window and a short confirmation window simultaneously — e.g. a fast page at 14.4x burn over 1h confirmed by a 5m window, a slower ticket at 6x over 6h confirmed by 30m. The long window confirms the burn is real (avoiding flapping); the short window makes the alert clear quickly once it resolves and ensures prompt detection of severe burns. They're better than a static threshold because they tie paging directly to the risk of breaching the SLO, balancing fast detection against low noise.

**Q: What does Alertmanager do between a rule firing and a page?**
**Short:** Alertmanager groups related alerts into one notification, deduplicates HA replicas, applies inhibition to suppress dependent alerts, and routes by label to the right receiver.

Alertmanager groups related alerts so one root cause produces one notification (not 200), deduplicates identical alerts from HA Prometheus replicas, applies inhibition so a higher-severity alert suppresses dependent lower ones, honors silences during maintenance, and routes alerts by label through a tree to the right receiver. The result is that a node failure dropping 50 pods pages on-call once with a meaningful message rather than 50 times. It's the policy layer that turns raw rule firings into sane human notifications.

**Q: Explain grouping, inhibition, and silencing with examples.**
**Short:** Grouping collapses alerts sharing labels into one notification, inhibition suppresses dependent alerts when a parent fires, and silencing mutes matches for a time window.

Grouping collapses alerts sharing labels into a single notification — `group_by: [alertname, cluster]` turns 50 `PodDown` alerts on one cluster into one page. Inhibition suppresses dependent alerts when a parent fires — a `ClusterDown` alert inhibits all the `PodDown` alerts for that cluster so you get the meaningful page only. Silencing mutes matching alerts for a window — you silence a service's alerts during a planned migration so expected noise doesn't page anyone.

**Q: How do you route alerts to the right people?**
**Short:** Route alerts with a label-keyed tree — `severity=page` to 24/7 on-call paging, `severity=ticket` to business-hours triage — tuning timing knobs per route.

Use a routing tree keyed on labels: `severity=page` goes to the on-call escalation tool (PagerDuty, Jira Service Management Operations) for 24/7 paging, `severity=ticket` goes to Slack/Jira for business-hours triage, and team labels (`team=payments`) route to that team's specific on-call. The first matching route wins, so put the narrow team route above the general `severity=page` route. Tune `group_wait`/`group_interval`/`repeat_interval` per route so criticals page fast and unresolved ones re-notify. The escalation policy (ack within N minutes or escalate) lives in the on-call tool (see [incident_management_and_oncall](../incident_management_and_oncall/incident_management_and_oncall.md)).

**Q: What are the RED and USE methods, and when do you use each?**
**Short:** RED (rate, errors, duration) fits request-driven services and maps to user experience; USE (utilization, saturation, errors) fits resources for capacity investigation.

RED (Rate, Errors, Duration) is for request-driven services — it tells you how busy a service is, how often it fails, and how slow it is, which maps directly to user experience. USE (Utilization, Saturation, Errors) is for resources like CPU, disk, and network — it tells you how full and stressed the infrastructure is. Use RED for service dashboards and (its symptoms) for alerts; use USE for infrastructure dashboards and capacity investigation, generally not for paging.

**Q: How do you handle a planned maintenance window without paging everyone?**
**Short:** Create a scoped, time-boxed Alertmanager silence matching the affected labels, ideally automated from the deploy pipeline so it's reliably created and expires.

Create a scoped Alertmanager silence matching the affected labels (service/cluster) for the maintenance window so expected alerts are muted, ideally automated from the deploy/maintenance pipeline so it's created and expires reliably. This prevents desensitizing on-call with alerts about work they already know about. Make the silence narrow (only the affected components) and time-boxed so unrelated real problems still page during the window.

**Q: How do dashboards connect to the rest of observability for fast diagnosis?**
**Short:** A dashboard hierarchy drills from an overview's RED/SLO status into a service's detailed view, then via a latency exemplar into its trace and exact logs.

A well-built dashboard hierarchy drills down: an overview shows all services' RED metrics and SLO/error-budget status, clicking a degraded service opens its detailed dashboard with deploy markers, and clicking a latency exemplar jumps to the slow request's trace, whose `trace_id` then pulls the exact logs. This metric → trace → log pivot turns a vague "something's slow" into a precise root cause in minutes, which is why dashboards should embed exemplars and runbook links and align with the metrics, traces, and logs pillars (see [observability_metrics_prometheus](../observability_metrics_prometheus/observability_metrics_prometheus.md), [observability_tracing_and_otel](../observability_tracing_and_otel/observability_tracing_and_otel.md), [observability_logging](../observability_logging/observability_logging.md)).

**Q: How exactly does a 14.4x burn rate translate to consuming 2% of a 30-day error budget in one hour?**
**Short:** A 14.4x burn rate drains a 30-day budget 14.4 times faster than an even rate, consuming 14.4 times 1/720 of the budget — 2% — in a single hour.

Burn rate equals the bad-event ratio divided by the error budget, so a 14.4x burn rate drains the 30-day budget 14.4 times faster than a rate that exhausts it in exactly 30 days. The error budget for a 99.9% SLO is 0.1% (0.001), and a flat rate that exhausts it in exactly 30 days would use 1/720 of the budget every hour, since 720 equals 24 times 30 hours; at 14.4 times that rate, one hour consumes 14.4 × (1/720), which is 0.02, or 2% of the entire budget in a single hour. The same arithmetic gives 6x over 6h as 5% and 3x over 1d as 10% — the design deliberately lets slower, less urgent burns consume a larger share of budget before their ticket-tier alert fires, while the fast page fires early, at only 2% consumed. When adapting these thresholds to a different SLO target, recompute the per-hour budget fraction first, one minus the SLO divided by 720, then choose multipliers based on how much budget you're willing to risk before paging.

**Q: What do `group_wait`, `group_interval`, and `repeat_interval` each control in an Alertmanager route?**
**Short:** `group_wait` sets the wait before a new group's first notification, `group_interval` paces later updates, and `repeat_interval` controls re-notification of unresolved alerts.

Each timing knob controls a different phase: `group_wait` batches an alert group's first notification, `group_interval` paces later updates, and `repeat_interval` re-notifies unresolved alerts. `group_wait`, 30 seconds by default and tuned to 10 seconds for critical routes in the sample config, is how long Alertmanager waits after the first alert in a new group before sending the initial notification, giving a few more correlated alerts time to join that same page. `group_interval`, 5 minutes, is the minimum wait before notifying about alerts that joined an already-notified group, and `repeat_interval`, 4 hours, controls how often a still-firing alert gets re-sent so on-call isn't paged every evaluation cycle for the same ongoing issue. Shorten `group_wait`/`group_interval` for critical routes so real incidents notify fast, and set `repeat_interval` long enough to avoid re-paging noise but short enough that a forgotten, still-firing incident doesn't go silent for hours.

**Q: Using the symptom-vs-cause test, would a never-draining queue and elevated GC pause time each page or stay on a dashboard?**
**Short:** A never-draining queue pages because a request is stuck right now, while elevated GC pause time stays on a dashboard since it only correlates with latency.

A never-draining queue pages because a user-facing request is stuck waiting right now, while elevated GC pause time stays on a dashboard as an investigatable cause. Applying the "does a user feel it right now" test, a queue that never drains means work is backing up and requests are or will imminently be delayed, which is symptom-tier and immediately actionable, matching the diagram's page examples of SLO burn, error ratio, and p99 latency; GC pauses correlate with latency but aren't guaranteed to be user-visible at any given moment, so they're better surfaced as a dashboard panel an engineer checks once a real symptom, like elevated p99, has already paged. Teams that page directly on GC pause count because it's easy to measure reproduce exactly the alert-fatigue pattern described elsewhere in this module. When in doubt, ask whether the metric is the user's experience or merely correlates with it — only the former belongs on a page.

**Q: What are the three standard alert severity tiers, and what response does each require?**
**Short:** The three severity tiers are page/critical for 24/7 wake-up, ticket/warning for business-hours triage, and info for awareness only, chosen deliberately rather than by default.

The three tiers are page/critical, ticket/warning, and info, each mapped to a different urgency and receiver. Page/critical means user impact right now and routes to PagerDuty or Jira Service Management Operations for 24/7 on-call wake-up with an immediate response expected; ticket/warning means something is degraded but not urgent, routing to Slack or Jira for triage within business hours; info is awareness-only, posted to a Slack channel or left on a dashboard with no action expected at all. A common mistake is defaulting new alerts to page/critical "to be safe," which inflates the on-call's page volume with things that were really ticket or info tier and directly causes the alert fatigue described elsewhere in this module. When writing a new alerting rule, choose the severity label deliberately based on the required response time, not by copying whatever severity a similar-looking alert already has.

**Q: Why provision Grafana dashboards and Alertmanager rules from Git instead of editing them in the UI?**
**Short:** Provisioning from Git means dashboard and alert changes go through the same PR review and rollback as code, closing the drift problem of an untracked hand-edited panel.

Provisioning as code means dashboards and alert rules are defined in version-controlled files that Grafana and Prometheus load on startup, rather than being hand-edited through a web UI. A provider config pointing Grafana at a file path, or a Terraform resource for a dashboard, means a change goes through the same pull request review, diff, and rollback as any other code change, and the same is true for alerting rules stored as Prometheus rule YAML or Terraform; this closes the classic drift problem where a critical panel or alert threshold was hand-tweaked in production and nobody else knows it changed. Grafana refuses to save a file-provisioned dashboard from the UI by default; with `allowUiUpdates: true` the save works, but the next change of the source file overwrites it. A dashboard that is not provisioned at all is never overwritten, so it drifts with no review, and its only history is the version list inside Grafana. Once a dashboard or alert rule matters enough to be relied on operationally, move it into the provisioned, Git-backed set immediately, and treat any UI edit as a draft to be ported back into code.

**Q: How do RED, USE, and Google's Four Golden Signals relate, and would you combine them on one dashboard?**
**Short:** RED covers request-driven services and USE covers resources, and they're often combined on one dashboard since a degrading service is frequently caused by a saturated resource beneath it.

RED covers request-driven services, USE covers resources, and the Four Golden Signals is a closely related service-level framework covering latency, traffic, errors, and saturation. In practice a single service dashboard often combines both scopes: RED panels for rate, errors, and duration on the service itself, plus USE panels for CPU, memory, and disk saturation on the resources or dependencies it runs on, such as its database or message queue, because a request-driven service degrading is frequently explained by a resource underneath it saturating. The Four Golden Signals' addition of "saturation" alongside RED's three signals is effectively bridging the two views into one service-level checklist. Structure a service's overview dashboard as RED for the service plus USE for its dependencies, which answers both whether the service is healthy and, if not, whether the cause is its own logic or something it depends on, in one screen.

---

## 13. Best Practices

- **Page on symptoms tied to user impact** (SLO burn, errors, latency); dashboard the causes (CPU/disk).
- **Make every page actionable, urgent, and runbook-linked;** convert non-urgent alerts to tickets.
- **Adopt SLO multi-window burn-rate alerts** instead of static thresholds (see [sre_principles_and_slos](../sre_principles_and_slos/sre_principles_and_slos.md)).
- **Group and dedupe** with `group_by` and HA dedup; add inhibition rules to prevent pager storms.
- **Route by `severity`/`team`** to PagerDuty/JSM Operations (page) vs Slack/Jira (ticket); tune the timing knobs.
- **Silence planned maintenance** (ideally automated from the pipeline) and let silences expire.
- **Build RED/USE dashboards that answer one question,** embed SLO/error-budget panels, deploy markers, and exemplars.
- **Provision dashboards and alerts as code** (Git) and audit alert-to-action ratios; delete alerts nobody acts on.
- **Generate dashboards from an SDK, not exported JSON,** and connect Grafana 13+ to the repository with Git Sync using the `branch` workflow so UI edits arrive as pull requests.
- **Shard Git Sync connections by capacity, not by team:** a few path-based shards of up to about 1,000 resources each.

---

## 14. Case Study

### Scenario: On-call gets 400 pages a week and still misses a real outage

A team's Alertmanager pages on every CPU > 80%, memory > 85%, disk > 70%, and per-pod restart — ~400 pages/week, almost all auto-acked. There's no grouping, so a single node failure pages 60 times. When a genuine outage hits (payment service returning 500s for 25 minutes), the page is buried in the noise and nobody notices until customers tweet — MTTD was 25 minutes for a hard-down payment path.

```yaml
# BROKEN: cause-based, ungrouped, un-prioritized pages -> fatigue -> missed real outage.
- alert: HighCPU      # fires constantly, no user impact
  expr: instance:cpu:rate5m > 0.8
  for: 5m
  labels: { severity: page }
- alert: PodRestarted # one node failing pages 60 times
  expr: kube_pod_container_status_restarts_total > 0
  labels: { severity: page }
# alertmanager: group_by: ['...'] (grouping off), no inhibition, single catch-all receiver.
```

```yaml
# FIX 1: replace cause alerts with SLO burn-rate symptom alerts.
- alert: PaymentsErrorBudgetBurnFast
  expr: |
    (job:slo_errors:ratio_rate1h{job="payments"} > (14.4 * 0.001))
    and (job:slo_errors:ratio_rate5m{job="payments"} > (14.4 * 0.001))
  for: 2m
  labels: { severity: page, team: payments }
  annotations: { summary: "Payments burning budget 14.4x", runbook: "https://runbooks/payments-burn" }
```

```yaml
# FIX 2: group, inhibit, and route by severity.
route:
  group_by: [alertname, cluster, service]
  group_wait: 30s
  repeat_interval: 4h
  routes:
    - matchers: [severity="page"]
      receiver: pagerduty-critical
      group_wait: 10s
    - matchers: [severity="ticket"]
      receiver: slack-tickets
inhibit_rules:
  - source_matchers: [alertname="ClusterDown"]
    target_matchers: [severity="page"]
    equal: [cluster]
# CPU/memory/disk -> demoted to dashboards + 'ticket' severity, not pages.
```

After the rework, weekly pages dropped from ~400 to ~12, and every remaining page corresponded to a real, actionable, user-impacting condition. Grouping and inhibition collapsed node failures into a single meaningful page. The next time the payment path failed completely, the burn-rate alert paged after about 3 minutes with a runbook link: 52 seconds until the 1h ratio crossed 1.44%, plus `for: 2m`, plus 10 seconds of `group_wait`. MTTD fell from 25 minutes to about 3.

**Stated plainly.** "The team was not under-alerted before — they were paged so often that a page stopped carrying information, and cutting the volume 33-fold is what made the remaining pages mean something."

| Symbol | What it is |
|--------|------------|
| Pages/week before | ~400, almost all auto-acked cause-based alerts |
| Pages/week after | ~12, all symptom-based and actionable |
| Reduction | `(400 - 12) / 400` = 97% |
| MTTD | Mean time to detect: 25 min before, about 3 min after |
| Storm factor | 60 pages emitted by one node failure with `group_by: ['...']` |

**Walk one example.** Convert the weekly totals into what on-call actually lives through:

```
  before:  400 pages / week   ->  400 / 7  = 57.1 pages per day
                               ->  400 / (7 x 24) = 2.4 pages every hour, day and night
           one node failure alone = 60 of those pages

  after:    12 pages / week   ->   12 / 7  =  1.7 pages per day
           reduction = (400 - 12) / 400 = 0.97 = 97%
           same node failure now = 1 page (group_by + inhibition)

  MTTD on the real payment outage: 25 min  ->  about 3 min
                                   25 / 3  =  8.3x faster detection
```

At 2.4 pages per hour a responder cannot distinguish signal from noise, so the genuine 25-minute payment outage was statistically indistinguishable from the other 399 pages that week. At 1.7 pages per day, every buzz is worth reading — which is precisely why MTTD collapsed even though the detection *machinery* got no faster, only quieter.

**Outcome:** a ~97% reduction in pages, the elimination of fatigue, and a dramatic MTTD improvement on real incidents — proving that fewer, symptom-based, well-routed alerts catch more real problems than a flood of cause-based ones.

**Discussion questions:**
1. Why did 400 cause-based pages a week make the team *less* likely to catch the real payment outage?
2. How do grouping and inhibition turn a 60-page node-failure storm into a single actionable page?
3. Why is a 14.4x burn-rate symptom alert a better page than a CPU > 80% cause alert?

---

**Cross-references:** [observability_metrics_prometheus](../observability_metrics_prometheus/observability_metrics_prometheus.md) (the rules and PromQL behind alerts), [sre_principles_and_slos](../sre_principles_and_slos/sre_principles_and_slos.md) (SLOs and burn-rate math that drive symptom alerts), [incident_management_and_oncall](../incident_management_and_oncall/incident_management_and_oncall.md) (escalation policies, runbooks, what happens after a page fires), [observability_tracing_and_otel](../observability_tracing_and_otel/observability_tracing_and_otel.md) and [observability_logging](../observability_logging/observability_logging.md) (drill-down targets from dashboards), [gitops_argocd_flux](../gitops_argocd_flux/gitops_argocd_flux.md) (provisioning dashboards/alerts as code).
