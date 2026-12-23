# Developer Experience Metrics

> Phase 7 - DevSecOps & Reliability · Difficulty: Advanced · Follows [Platform Engineering & IDP](../platform_engineering_and_idp/platform_engineering_and_idp.md)

> **Framework anchor (2026-12-06).** **DORA** defines five software delivery metrics on [dora.dev](https://dora.dev/guides/dora-metrics/): throughput is change lead time, deployment frequency and failed deployment recovery time, and instability is change fail rate and deployment rework rate (added 2024). dora.dev publishes no benchmark values. The **2025 DORA report**, *State of AI-assisted Software Development* (published 2025-09-23, about 5,000 respondents), replaces a single ranking with **seven team profiles** and adds the **DORA AI Capabilities Model** (seven capabilities). **SPACE**: Forsgren et al., *ACM Queue* 19(1), 2021. **DevEx**: Noda, Storey, Forsgren and Greiler, *ACM Queue*, 2023. **DX Core 4**: DX, December 2024. Atlassian completed its acquisition of DX on 2025-11-10. **Apache DevLake v1.0.3** (2026-11-30) is a top-level Apache project. The Google `dora-team/fourkeys` repository is **archived** (last push 2024-01-23). GitLab's built-in DORA metrics need the Ultimate tier.

The [platform engineering module](../platform_engineering_and_idp/platform_engineering_and_idp.md) says a platform is a product and that DORA outcomes measure it. This page is how to build that measurement so that it survives contact with real data: what counts as a deployment, which timestamp starts the lead-time clock, how to link an incident to the change that caused it, how many deploys you need before a change fail rate means anything, and where surveys beat telemetry. The leadership side (how to present the numbers, keeping them out of performance reviews) is in [`soft_skills` team health and sustainable pace](../../soft_skills/team_health_and_sustainable_pace/team_health_and_sustainable_pace.md).

---

## 1. Concept Overview

**Developer experience metrics** measure how well the software delivery system works for the people who use it. Two families exist, and a useful program needs both:

| Family | Source | Answers | Example |
|--------|--------|---------|---------|
| **System telemetry** | VCS, CI/CD, deploy controller, incident tool | How fast and how safely does change flow? | Change lead time, deployment frequency, CI duration |
| **Perceptual data** | Surveys, interviews | Where does work feel slow or hard, and why? | "Waiting for CI interrupts my work weekly" |

**The frameworks.**

| Framework | Origin | Measures | Unit | Use it to answer |
|-----------|--------|----------|------|------------------|
| DORA five metrics | *Accelerate* (2018), annual DORA reports | Delivery throughput and instability | One application or service | Is delivery healthy, and is it getting better? |
| SPACE | Forsgren et al., 2021 | Five dimensions: Satisfaction and well-being, Performance, Activity, Communication and collaboration, Efficiency and flow | Individual, team or system, chosen per metric | Which balanced set of metrics should we pick? |
| DevEx | Noda et al., 2023 | Feedback loops, cognitive load, flow state | Developer, aggregated to team | Where is the friction? |
| DX Core 4 | DX, 2024 | Speed, effectiveness, quality, impact | Organization and team | What do we report to leadership? |
| Platform product metrics | Platform teams | Adoption, time to first deploy, CSAT | Platform | Is the platform used, and does it help? |

**Boundaries.** DORA's definitions and the case for measuring with them are summarized in [Platform Engineering & IDP](../platform_engineering_and_idp/platform_engineering_and_idp.md). SLO and error-budget math for the services themselves is in [SRE principles and SLOs](../sre_principles_and_slos/sre_principles_and_slos.md). CI pipeline mechanics (caching, sharding, runners) are in [CI/CD fundamentals](../ci_cd_fundamentals/ci_cd_fundamentals.md) and [CI/CD platforms](../ci_cd_platforms/ci_cd_platforms.md). This page owns the **instrumentation**: event model, definitions, computation, statistics, surveys, and the failure modes of using the numbers.

---

## 2. Intuition

> **One-line analogy**: DORA metrics are the car's speedometer and crash log. A DevEx survey is asking the driver what makes the drive hard. You need both: the speedometer cannot tell you the seat is broken, and the driver cannot tell you the average speed.

**Mental model.** Delivery is a pipeline of queues: write code, wait for review, wait for CI, wait for a deploy window, wait for a rollout. Throughput metrics measure how long a change sits in the whole pipeline. Instability metrics measure how often the output is broken. Surveys find the queue that developers feel most, which is often not the longest one on the dashboard.

**Why it matters.** Platform teams spend headcount on golden paths, faster CI and self-service infrastructure. Without measurement they cannot say which investment worked. With bad measurement they say the wrong thing confidently: deployment frequency doubles because teams split deploys, or change fail rate falls because the formula divides by staging deploys.

**Key insight.** Every DORA number is a definition first and a query second. "Lead time" from merge and lead time from first commit differ by the review queue, which is often the largest part. Two tools that both report "change failure rate" can differ by 3x. Write the definitions down before you build the first dashboard, and keep them stable.

---

## 3. Core Principles

1. **Measure services and teams, never individuals.** DORA states that its metrics suit one application or service at a time. Individual use turns them into targets and invites gaming.
2. **Pair speed with stability, and telemetry with perception.** A throughput gain that raises change fail rate is not a gain. A telemetry gain that developers do not feel is suspect.
3. **Compare a team with its own trend.** dora.dev warns that comparing very different applications can mislead and that teams should not compete.
4. **Define the event before the metric.** What is a deployment, a change, a failure, a recovery. Publish the definitions with the dashboard.
5. **Link by ID, not by time.** A deployment lists the commits it carried. An incident names the deployment that caused it.
6. **Use medians and percentiles.** Lead times are heavy-tailed. The mean follows the outliers.
7. **Respect sample size.** A change fail rate from 40 deploys has a confidence interval wider than the value. Use rolling windows.
8. **Measure the platform as a product.** Adoption, time to first deploy and developer satisfaction show whether the platform is used. DORA shows whether it helps.
9. **Never set a metric as a target with a reward.** Goodhart's law: when a measure becomes a target, people optimize the measure.

---

## 4. Types / Architectures / Strategies

### 4.1 The five DORA metrics, operationally

| Metric | dora.dev definition | Event needed | Computation | Usual trap |
|--------|---------------------|--------------|-------------|-----------|
| Change lead time | Time for a change to go from committed to version control to deployed in production | Commit timestamp, deployment finish, deployment-to-commit list | Per commit: `deploy_finished - committed_at`. Median and p90 per service per window | Starting the clock at merge, which hides review time |
| Deployment frequency | Number of deployments over a period, or time between deployments | Successful production deployments | Count per service per day or week | Counting staging, no-op redeploys or rollbacks as new deploys |
| Failed deployment recovery time | Time to recover from a deployment that fails and requires immediate intervention | Failed deployment, recovery (rollback, fix-forward deploy) | Median of `recovered_at - deploy_finished` for failed deploys | Using every incident's MTTR, including ones no deploy caused |
| Change fail rate | Ratio of deployments that require immediate intervention following a deployment | Deployment flagged as needing intervention | `failed_deploys / deploys` | Dividing all incidents by all deploys |
| Deployment rework rate | Ratio of deployments that are unplanned but happen as a result of an incident in production | Deployment flagged unplanned and incident-linked | `rework_deploys / deploys` | No field that marks a deploy as unplanned |

### 4.2 Perceptual instruments

| Instrument | Cadence | Example item | Notes |
|------------|---------|--------------|-------|
| DevEx survey | Quarterly | "In the last two weeks, how often did waiting for CI interrupt your work?" | Map each item to feedback loops, cognitive load or flow state |
| SPACE-balanced set | Quarterly | Satisfaction score next to PR throughput and review latency | At least three dimensions, at least one perceptual |
| Platform CSAT | After key journeys | "How easy was it to create a new service?" (1-5) | Trigger after scaffolder use |
| Experience sampling | Short in-tool prompts | "Was this build fast enough?" | Low effort per answer, high volume |
| Interviews | Ongoing | Open questions with five to eight developers per quarter | Finds friction no survey item anticipated |

### 4.3 Platform product metrics

| Metric | Definition | Why |
|--------|-----------|-----|
| Golden-path adoption | Share of services created from the scaffolder and deployed through the paved pipeline | Core product-health signal |
| Time to first deploy | Hours from a new engineer's account creation to their first production deploy | Onboarding friction end to end |
| Time to new service | Minutes from scaffolder start to first production deploy of a new service | Measures the paved road itself |
| CI duration p50 and p90 | Wall time from push to green per pipeline | The feedback loop developers wait on most |
| Review wait | Time from PR ready to first review | Often the largest part of lead time |
| Catalog ownership completeness | Share of catalog entities with a valid owner | Prerequisite for any per-team metric |

### 4.4 Build or buy

| Option | What you get | Cost | Fits |
|--------|--------------|------|------|
| GitLab built-in DORA | Four metrics from GitLab deployments and incidents (Ultimate) | Licence tier | All-GitLab shops that accept GitLab's definitions |
| Apache DevLake | Open-source collectors for VCS, CI, issue trackers, DORA dashboards in Grafana | Self-hosting | Mixed toolchains, teams that want SQL access |
| Own pipeline (Four Keys pattern) | Webhooks into a warehouse, scheduled SQL, dashboards | Engineering time | Custom definitions, existing data warehouse |
| Commercial platforms (DX, LinearB, Jellyfish, Swarmia, Faros) | Connectors, benchmarks, surveys | Per-seat price | Large orgs that want surveys and telemetry together |

---

## 5. Architecture Diagrams

### 5.1 The measurement pipeline

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    VCS("GitHub or GitLab<br/>push, PR, review") --> COL("Event collector<br/>webhook endpoint")
    CD("Argo CD or CI<br/>deploy finished") --> COL
    INC("PagerDuty or<br/>incident tool") --> COL
    COL --> RAW[("events_raw<br/>append only")]
    RAW --> SQL("Scheduled SQL<br/>derive tables")
    SQL --> CH[("changes")]
    SQL --> DEP[("deployments<br/>+ commit list")]
    SQL --> INCT[("incidents<br/>+ deployment_id")]
    CH --> MET("Five DORA metrics<br/>per service, weekly")
    DEP --> MET
    INCT --> MET
    SURV("DevEx survey<br/>quarterly") --> DASH
    MET --> DASH(["Team dashboard<br/>own trend only"])
    CAT("Service catalog<br/>owner, repo") --> SQL

    class VCS,CD,INC,SURV io
    class COL,SQL mathOp
    class RAW,CH,DEP,INCT frozen
    class MET base
    class CAT req
    class DASH train
```

Raw events are kept forever and never edited. Derived tables are rebuilt by SQL, so a definition change (for example, excluding config-only deploys) is a query change and a backfill, not a pipeline change. The catalog maps repos to services and owners, and every per-team view depends on it.

### 5.2 Which framework answers which question

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph FW["Question and framework"]
    direction LR
    Q1("Is delivery<br/>healthy?") --> DORA("DORA five<br/>per service")
    Q2("Where is the<br/>friction?") --> DEVEX("DevEx survey<br/>+ workflow data")
    Q3("Which metrics<br/>should we pick?") --> SPACE("SPACE<br/>3+ dimensions")
    Q4("What goes to<br/>leadership?") --> CORE("Core 4 style<br/>four dimensions")
    Q5("Is the platform<br/>used?") --> PLAT("Adoption, time<br/>to first deploy")
    end
    FW --> ACT(["Pick one bottleneck<br/>fix, re-measure"])

    class Q1,Q2,Q3,Q4,Q5 io
    class DORA base
    class DEVEX req
    class SPACE mathOp
    class CORE frozen
    class PLAT train
    class ACT train
```

### 5.3 Where change lead time goes

```
one change: committed Monday 09:00, running in production Tuesday 16:00

stage                        from          to            hours
commit -> PR opened          Mon 09:00     Mon 10:30       1.5
PR opened -> first review    Mon 10:30     Mon 17:00       6.5   review queue
first review -> approval     Mon 17:00     Tue 11:00      18.0   review queue
approval -> merge            Tue 11:00     Tue 11:30       0.5
merge -> CI green            Tue 11:30     Tue 12:00       0.5
CI green -> staging          Tue 12:00     Tue 13:00       1.0
staging -> production        Tue 13:00     Tue 16:00       3.0   deploy window
                                                         -----
lead time from commit                                     31.0
lead time from merge  (11:30 -> 16:00)                     4.5
review queue          (6.5 + 18.0)                        24.5  = 79% of 31 h
```

*The same change has a 31-hour lead time by DORA's definition and a 4.5-hour lead time by a merge-based tool. The difference is the review queue, which is the part a platform team is often asked to shrink.*

### 5.4 How wide is a change fail rate?

```
failed deploys out of N: 3, 3 and 77          95% interval half-width = 1.96 x sqrt(p(1-p)/N)

N =    40   p = 7.5%   +/- 8.2 pp   |...[=================*=================]...|
N =   200   p = 1.5%   +/- 1.7 pp   |.......[====*====]..........................|
N = 1,100   p = 7.0%   +/- 1.5 pp   |.............[==*==]........................|  (77 of 1,100)
```

*With 40 deploys, a 7.5% change fail rate is consistent with anything from 0% to about 16%. A month-to-month move from 5% to 10% at that volume is noise. Use 90-day rolling windows, or pool services with similar risk.*

### 5.5 The Goodhart loop

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    M("Deploy frequency<br/>on a leaderboard") --> T("Target:<br/>deploy daily")
    T --> G("Teams split deploys<br/>redeploy config")
    G --> N("Metric doubles<br/>lead time flat")
    N --> X(["Metric stops<br/>measuring delivery"])
    M -.-> OK("Team trend beside<br/>CFR and survey")

    class M io
    class T base
    class G,N,X lossN
    class OK train
```

---

## 6. How It Works - Detailed Mechanics

### 6.1 The event model

Four event types carry everything the five DORA metrics need. Store them raw, then derive.

```sql
-- Postgres schema for derived tables. events_raw keeps the original JSON payloads.
CREATE TABLE changes (
  sha           text PRIMARY KEY,
  repo          text NOT NULL,
  committed_at  timestamptz NOT NULL,   -- author or committer time, chosen once and documented
  pr_opened_at  timestamptz,
  first_review_at timestamptz,
  merged_at     timestamptz
);

CREATE TABLE deployments (
  deploy_id     text PRIMARY KEY,
  service       text NOT NULL,          -- from the service catalog, not the repo
  environment   text NOT NULL,          -- only 'production' feeds DORA
  status        text NOT NULL,          -- 'success' | 'failure'
  finished_at   timestamptz NOT NULL,
  image_digest  text NOT NULL,
  prev_digest   text,                   -- digest that was running before this deploy
  unplanned     boolean NOT NULL DEFAULT false,  -- hotfix or incident-driven
  needs_intervention boolean NOT NULL DEFAULT false
);

CREATE TABLE deployment_changes (       -- which commits each deploy carried
  deploy_id text REFERENCES deployments,
  sha       text REFERENCES changes,
  PRIMARY KEY (deploy_id, sha)
);

CREATE TABLE incidents (
  incident_id   text PRIMARY KEY,
  service       text NOT NULL,
  opened_at     timestamptz NOT NULL,
  resolved_at   timestamptz,
  caused_by_deploy text REFERENCES deployments   -- set in the postmortem, may stay NULL
);
```

**Which commits did a deploy carry?** The deploy controller knows the new SHA. The previous successful production deploy of the same service knows the old one. The commits in between (`git rev-list old..new`) are the deploy's changes. Each SHA is credited to the **first** production deploy that contained it, so a rollback and redeploy does not reset the clock.

### 6.2 Emitting deployment events from Argo CD

```yaml
# argocd-notifications-cm: send one event per deployed revision to the collector.
apiVersion: v1
kind: ConfigMap
metadata: {name: argocd-notifications-cm, namespace: argocd}
data:
  service.webhook.dora: |
    url: https://dora-collector.platform.svc/events
    headers:
      - name: Authorization
        value: Bearer $dora-token
  template.dora-deployed: |
    webhook:
      dora:
        method: POST
        body: |
          {"type":"deployment","app":"{{.app.metadata.name}}",
           "revision":"{{.app.status.operationState.syncResult.revision}}",
           "finished_at":"{{.app.status.operationState.finishedAt}}",
           "environment":"{{index .app.metadata.labels "env"}}"}
  trigger.on-deployed: |
    - description: Application is synced and healthy. Once per revision.
      oncePer: app.status.operationState?.syncResult?.revision
      send: [dora-deployed]
      when: app.status.operationState != nil and app.status.operationState.phase in ['Succeeded'] and app.status.health.status == 'Healthy'
```

Subscribe each production Application with the annotation `notifications.argoproj.io/subscribe.on-deployed.dora: ""`. The `$dora-token` value comes from the `argocd-notifications-secret` Secret. Sending on "synced and healthy", not on "sync started", makes `finished_at` mean "running in production". On GitHub Actions, a job that references an `environment` creates a deployment record, and the collector can read the `deployment_status` webhook instead.

### 6.3 Change lead time

```sql
-- Median and p90 change lead time per service per ISO week, from commit to first prod deploy.
WITH first_deploy AS (
  SELECT dc.sha, d.service, MIN(d.finished_at) AS deployed_at
  FROM deployment_changes dc
  JOIN deployments d USING (deploy_id)
  WHERE d.environment = 'production' AND d.status = 'success'
  GROUP BY dc.sha, d.service
)
SELECT f.service,
       date_trunc('week', f.deployed_at)                         AS week,
       percentile_cont(0.5) WITHIN GROUP (ORDER BY f.deployed_at - c.committed_at) AS p50,
       percentile_cont(0.9) WITHIN GROUP (ORDER BY f.deployed_at - c.committed_at) AS p90,
       count(*)                                                  AS changes
FROM first_deploy f
JOIN changes c USING (sha)
GROUP BY 1, 2;
```

**Why median and p90.** Ten changes in one week:

```
lead times (h): 2, 3, 3, 4, 5, 6, 8, 30, 72, 240
mean   = 373 / 10           = 37.3 h   (pulled up by one 10-day change)
median = (5 + 6) / 2        = 5.5 h
p90    = between 72 and 240 (one long-lived branch)
```

The mean says "a day and a half". Most changes took under a working day, and one change waited ten days. Report p50 for the typical change and p90 for the tail, and look at the tail's individual changes: they are usually long-lived branches or blocked reviews.

**Commit time choice.** Git stores an author time and a committer time. A rebase rewrites the committer time and keeps the author time. Pick one, document it, and never mix them. Author time includes time a change sat on a local branch. Committer time after a rebase can be minutes before merge, which hides the queue.

**Squash merges.** A squash merge creates one new commit with a new SHA. If you credit only that SHA, lead time starts at merge. Record the PR's first commit time (or first push) in `changes` for squash-merged PRs.

<!-- clip squash-merge-restarts-the-lead-clock -->

### 6.4 Deployment frequency

```sql
-- Deploys that changed what runs: exclude same-digest redeploys and non-production.
SELECT service, date_trunc('week', finished_at) AS week, count(*) AS deploys
FROM deployments
WHERE environment = 'production'
  AND status = 'success'
  AND image_digest IS DISTINCT FROM prev_digest
GROUP BY 1, 2;
```

A rollback is a deployment (it changes what runs), but it is also evidence of a failure. Count it in frequency, and mark the deploy it reversed as `needs_intervention`. Feature flags decouple deploy from release: deployment frequency measures deploys, so a team that ships dark code daily and flips flags weekly has a high deploy frequency and a weekly release cadence. Track flag flips separately if release cadence matters.

### 6.5 Change fail rate, rework rate and recovery time

```
service checkout, last 90 days
production deploys (digest changed)           = 120
deploys needing immediate intervention        =   9   (rollback, hotfix, or flag kill within 24 h)
unplanned deploys caused by an incident        =   6
recovery times of the 9 failures (min)         = 8, 11, 14, 19, 22, 35, 41, 90, 300

change fail rate          = 9 / 120     = 7.5%
deployment rework rate    = 6 / 120     = 5.0%
failed deploy recovery    = median(...) = 22 min   (p90 = 132 min, max 300 min)
```

Change fail rate and rework rate overlap but differ. A failed deploy fixed by rollback counts in change fail rate but not in rework (a rollback redeploys a known version). A failed deploy fixed forward with a hotfix produces one failed deploy and one rework deploy. The 2024 report added rework rate to test whether change fail rate works as a proxy for rework.

**"Requires immediate intervention" needs a rule.** Use an explicit list: a rollback within 24 hours, a hotfix deploy linked to an incident, a feature-flag kill switch for the change, or a postmortem that names the deploy. Record it on the deployment row (`needs_intervention`). An incident tool's MTTR is not failed deployment recovery time, because most incidents are not caused by a deployment.

### 6.6 Statistics for small numbers

Change fail rate is a proportion, so its uncertainty shrinks with the square root of the deploy count.

```
3 failures in 40 deploys:  p = 0.075,  SE = sqrt(0.075 x 0.925 / 40)  = 0.0416
                           95% interval = 7.5% +/- 8.2 pp  -> about 0% to 15.7%
77 failures in 1,100:      p = 0.070,  SE = sqrt(0.07 x 0.93 / 1100)   = 0.0077
                           95% interval = 7.0% +/- 1.5 pp
```

Rules that follow: show the deploy count next to every rate, use 90-day rolling windows for low-volume services, and do not discuss a month-to-month change smaller than the interval. For lead time, show the number of changes behind each median.

### 6.7 Survey design and sample size

A quarterly DevEx survey is the cheapest way to find friction that telemetry cannot see (unclear ownership, flaky test suites people work around, documentation gaps).

```
margin of error for a proportion near 50%, 95% confidence:
  MoE = 1.96 x sqrt(0.25 / n) x sqrt((N - n) / (N - 1))     (finite population correction)

N = 300 engineers, n = 100 responses  -> 1.96 x 0.0500 x 0.8179 = +/- 8.0 pp
N = 300 engineers, n = 150 responses  -> 1.96 x 0.0408 x 0.7083 = +/- 5.7 pp
N = 300 engineers, n = 210 responses  -> 1.96 x 0.0345 x 0.5486 = +/- 3.7 pp
```

Design rules:
- Ask about specific, recent experience ("in the last two weeks"), not general sentiment.
- Map every item to a dimension (feedback loops, cognitive load, flow state) and to a team that owns the fix.
- Keep it under 15 minutes. Response rate matters more than item count.
- Report per team only when the team has at least five respondents, so answers stay anonymous.
- Close the loop: publish what changed because of the last survey before you send the next one.

### 6.8 Converting friction into cost

```
assumption: each engineer waits on 2 blocking CI runs per working day
median CI before = 22 min, after = 9 min, saving = 13 min per run
weekly saving = 13 min x 2 runs x 5 days x 300 engineers = 39,000 min = 650 h
in FTE        = 650 h / 40 h                               = 16.25 engineers
```

Treat this as an upper bound. A developer often does other work while CI runs, so not every waiting minute is lost. The survey item "waiting for CI interrupts my work" tells you how much of the wait is real interruption. DX states that each one-point gain on its Developer Experience Index saves about 13 minutes per developer per week. That is a vendor figure from its own benchmark data, so cite it as such.

### 6.9 Measuring the effect of AI coding tools

| Measure | What it shows | Weakness |
|---------|---------------|----------|
| Suggestion acceptance rate | How often developers keep generated code | Says nothing about delivery or quality |
| PRs or diffs per engineer | Activity | Easy to inflate, rewards splitting |
| DORA throughput and instability, per service, before and after rollout | Delivery outcome | Many other changes happen at the same time |
| DevEx survey items on review load and cognitive load | Where friction moved | Self-report |
| Controlled comparison on real tasks | Causal effect on task time | Expensive, small samples |

Two published results show why perception alone fails. The 2024 DORA report estimated that higher AI adoption went with a 1.5% decrease in delivery throughput and a 7.2% decrease in delivery stability (correlational estimates). METR's July 2025 randomized study of 16 experienced open-source developers on 246 tasks in their own repositories found tasks took 19% longer with early-2025 AI tools, while the developers had forecast a 24% speed-up and afterwards still believed they had been 20% faster. METR described the result as a point-in-time measurement. The 2025 DORA report found AI use no longer correlated with lower throughput but still went with more instability. Measure AI rollouts with the same delivery metrics and surveys as any platform change, and watch change fail rate and review load, not acceptance rate.

### 6.10 The 2025 DORA report: profiles and capabilities

The 2025 report clusters teams by performance, stability and well-being into seven profiles, from "foundational challenges" and "legacy bottleneck" through "constrained by process", "high impact, low cadence", "stable and methodical" and "pragmatic performers" to "harmonious high-achievers". Its **AI Capabilities Model** names seven capabilities that amplify the benefit of AI adoption: a clear and communicated AI stance, healthy data ecosystems, AI-accessible internal data, strong version control practices, working in small batches, a user-centric focus, and quality internal platforms. Two of the seven (small batches, quality internal platforms) are core platform-engineering work. For an operator, the change is the move away from one league table: describe your team's profile and its bottleneck, not its rank.

---

## 7. Real-World Examples

- **Google's Four Keys project.** Published by Google Cloud on 2020-09-23, it ingested webhooks from GitHub, GitLab and Cloud Build into a BigQuery table `four_keys.events_raw`, then used scheduled queries to build changes, deployments and incidents. Lead time joined each deployment's list of SHAs back to commit timestamps. Change failure rate needed every incident to carry the ID of the deployment that caused it. The repository `dora-team/fourkeys` is archived, but the event model is still the standard pattern.
- **GitLab's built-in DORA metrics.** GitLab (Ultimate tier) measures lead time for changes from merge request merge to production, not from commit, uses the median, counts only successful deployments to production-tier environments, and computes change failure rate as incidents divided by production deployments, counting all incidents regardless of environment. It does not list deployment rework rate. Its metric names (`lead_time_for_changes`, `time_to_restore_service`) predate DORA's 2023 rename. The lesson: read a tool's definitions before comparing its numbers with anyone else's.
- **Apache DevLake.** An Apache top-level project that collects from VCS, CI and issue trackers and computes DORA metrics per project from pull requests, deployments and incidents, with dashboards in a bundled Grafana.
- **DORA 2025 report.** Nearly 5,000 respondents, survey run 2025-06-13 to 2025-07-21. It introduced the seven team profiles and the AI Capabilities Model (§6.10).
- **DX and Atlassian.** Atlassian agreed to acquire DX for about $1 billion on 2025-09-18 and completed the deal on 2025-11-10. DX named Dropbox, Block, Pinterest and BNY as customers. DX's Core 4 pairs diffs per engineer with its Developer Experience Index and warns against targets or rewards tied to diffs.
- **METR's developer study.** The 2025 randomized trial in §6.9 is the clearest public case of a perception gap between how fast developers feel and how fast they are.

Related designs: [Design an Internal Developer Platform](../case_studies/design_internal_developer_platform.md) for the platform these metrics measure, and [Design a CI/CD Platform](../case_studies/design_ci_cd_platform.md) for the pipeline that emits most of the events.

---

## 8. Tradeoffs

| Decision | Option A | Option B | Key factor |
|----------|----------|----------|-----------|
| Lead-time start | First commit (DORA) | PR merge (GitLab default) | Includes review queue vs measures only the pipeline |
| Commit timestamp | Author time | Committer time | Includes local branch time vs rewritten by rebase |
| Unit | Per service | Per team | DORA's intended unit vs what managers ask for |
| Aggregation window | Weekly | 90-day rolling | Fast feedback vs statistical stability |
| Failure definition | Linked incident only | Rollback, hotfix, flag kill, or linked incident | Simple vs complete |
| Data source | Built-in tool metrics | Own pipeline over raw events | Speed to start vs control of definitions |
| Perception | Annual survey | Quarterly survey plus experience sampling | Low effort vs timely signal |
| Audience | Team-only dashboards | Org-wide comparison | Honest use vs pressure to game |
| AI impact | Acceptance rate | Delivery metrics plus survey | Easy number vs outcome |
| Benchmarks | Vendor benchmark bands | Own trend | External reference vs like-for-like comparison |

---

## 9. When to Use / When NOT to Use

**Use developer experience metrics when:**
- A platform team needs to show whether golden paths, CI work or self-service changed delivery.
- Leadership asks "are we getting faster" and you want an answer with a definition behind it.
- You plan a large tooling change (new CI, AI assistants, a monorepo move) and need a before and after.
- Teams report friction and you need to rank where to invest.

**Do not:**
- Use any of these metrics to rate, rank or pay individuals.
- Publish a cross-team leaderboard. dora.dev says teams should not compete.
- Set deploy frequency or lead time as a target with a reward attached.
- Build dashboards before the service catalog has owners. Per-team views on an incomplete catalog are wrong in ways nobody can see.
- Spend months on a pipeline for a 15-engineer company. A quarterly DORA Quick Check from dora.dev and a short survey give the same direction.
- Report a change fail rate without its deploy count.

---

## 10. Common Pitfalls

**Pitfall 1: Change fail rate divides all incidents by all deploys.** A platform team reported a 2% change fail rate for a quarter. The query counted every incident, including capacity and third-party outages, and divided by staging plus production deploys.

```sql
-- BROKEN: every incident over every deploy, any environment.
SELECT count(DISTINCT i.incident_id)::numeric / count(DISTINCT d.deploy_id) AS change_fail_rate
FROM deployments d, incidents i
WHERE d.finished_at >= now() - interval '90 days'
  AND i.opened_at  >= now() - interval '90 days';
```

```sql
-- FIX: production deploys that changed what runs, failed by an explicit rule.
SELECT service,
       (count(*) FILTER (WHERE needs_intervention))::numeric / count(*) AS change_fail_rate,
       count(*)                                                     AS deploys
FROM deployments
WHERE environment = 'production'
  AND status = 'success'
  AND image_digest IS DISTINCT FROM prev_digest
  AND finished_at >= now() - interval '90 days'
GROUP BY service;
```

**Pitfall 2: Lead time from merge.** A tool reported a 4-hour median lead time. Developers said changes took two days. The tool started the clock at merge, and the review queue took most of the time (§5.3). Start at first commit or first push, and report the review queue as its own stage.

**Pitfall 3: Squash merges reset the clock.** After a repository switched to squash merges, lead time fell by 60% overnight. The new squash commit had a fresh timestamp. Record the PR's first commit time for squash-merged PRs.

**Pitfall 4: No-op redeploys inflate frequency.** A team redeployed the same image every night to refresh config from a secrets store. Deployment frequency showed seven per week with no code change. Filter on a changed image digest, or on a non-empty commit list.

**Pitfall 5: Monorepo attribution.** One merge to a monorepo triggered deploys of 30 services, and every service got credit for the change. Map changed paths to services through the catalog, and credit a commit only to the services whose code or config it touched.

**Pitfall 6: A leaderboard turns metrics into targets.** A director ranked teams by deploy frequency. Within a quarter, two teams split each release into five deploys and frequency tripled while lead time stayed flat. Remove the ranking, show each team its own trend, and put change fail rate and the survey next to frequency.

<!-- clip split-releases-raise-the-count-only -->

**Pitfall 7: Individual dashboards.** A tool shipped per-engineer PR counts by default. Senior engineers who spent their week on reviews and design looked "unproductive". Turn off individual views, and say in writing that none of these numbers feed performance reviews.

**Pitfall 8: Surveys nobody acts on.** Response rate fell from 72% to 31% over four quarters because nothing changed between surveys. Publish "you said, we did" before each survey, and drop items no team owns.

**Pitfall 9: Measuring AI tools by acceptance rate.** A rollout report showed a high suggestion acceptance rate. Change fail rate rose over the same period, and reviewers reported more time spent per PR. Measure delivery and review load, not acceptance.

**Pitfall 10: Comparing tools' numbers.** Two business units compared change failure rates from GitLab and from an in-house pipeline. GitLab counted all incidents. The in-house pipeline counted only linked failures. The difference was the formula, not the teams.

---

## 11. Technologies & Tools

| Tool | Role | Notes |
|------|------|-------|
| dora.dev Quick Check | Self-assessment against the five metrics | Baseline with no integration work |
| Apache DevLake | Open-source collection and DORA dashboards | Grafana dashboards, project-level DORA |
| GitLab DORA metrics | Built-in (Ultimate) | Merge-based lead time, all-incidents change failure rate |
| GitHub deployments API | Deployment records from Actions environments | `deployment_status` webhook for the collector |
| Argo CD Notifications | Deploy-finished events | `on-deployed` trigger, webhook service |
| PagerDuty / incident.io | Incident events | Add a "caused by deploy" field to the postmortem template |
| Backstage catalog | Service-to-owner and repo mapping | Required for per-team views, see [Platform Engineering & IDP](../platform_engineering_and_idp/platform_engineering_and_idp.md) |
| BigQuery / Snowflake / PostgreSQL | Data warehouse for raw events and derived tables | Definitions as versioned SQL |
| Grafana / Looker Studio | Dashboards | Show counts next to rates |
| DX / LinearB / Jellyfish / Swarmia / Faros | Commercial engineering-intelligence platforms | Check their definitions against dora.dev |

- Survey tools, such as internal forms or vendor DevEx surveys, collect perceptual data. Keep an anonymity threshold of five per team.

---

## 12. Interview Questions with Answers

**Q: How many DORA metrics are there, and what are they?**
**Short:** Five: change lead time, deployment frequency and failed deployment recovery time measure throughput, while change fail rate and deployment rework rate measure instability.
The original four keys came from *Accelerate*. DORA renamed MTTR to failed deployment recovery time and limited it to failures caused by a deployment, and the 2024 report added deployment rework rate, the share of deployments that are unplanned and caused by a production incident. dora.dev now groups recovery time under throughput. All five describe one application or service and are read together, because speed bought with broken deploys shows up in the instability pair.

**Q: Why should DORA metrics never be used to rank teams or individuals?**
**Short:** They describe a service's delivery system, so ranking turns them into targets that people game, and dora.dev warns that comparing different applications misleads.
dora.dev says the metrics suit one application or service at a time, that blending across teams is problematic, and that teams should not compete. A leaderboard on deploy frequency produces split deploys and config redeploys within a quarter. Individual use is worse: reviewers and designers look unproductive. Show each team its own trend next to a stability metric and a survey result, and state in writing that none of it feeds performance reviews.

**Q: Does change lead time start at the commit or at the merge?**
**Short:** DORA starts it at the commit to version control; merge-based tools such as GitLab's built-in metric start at merge, which hides the review queue that is often the largest part.
In a typical change the review wait can be most of the elapsed time. A merge-based number can read 4 hours while the commit-based number reads 31 hours for the same change. Neither is wrong as a pipeline measure, but only the commit-based one matches DORA. If you use a merge-based tool, report review wait as a separate stage so the queue stays visible.

**Q: What counts as a deployment for deployment frequency?**
**Short:** A successful production deployment that changed what runs, counted per service; staging deploys, failed attempts and same-image redeploys do not count.
Filter on the production environment, a success status and a changed image digest or non-empty commit list. A rollback changes what runs, so it counts as a deployment, but it also marks the deploy it reversed as failed. In a monorepo, credit a deploy to the services whose code or config it touched. Feature flags make deploy frequency higher than release frequency, which is fine as long as you do not present one as the other.

**Q: How do you compute change fail rate correctly?**
**Short:** Divide production deploys that needed immediate intervention, by an explicit rule such as rollback, hotfix or flag kill, by all production deploys of that service in the window.
The common broken version divides every incident by every deploy, which mixes in capacity and third-party incidents and divides by staging. Record `needs_intervention` on the deployment row from a written rule, and link postmortems to the deploy that caused them. GitLab's built-in formula counts all incidents over production deploys, so its numbers are not comparable with a linked-failure definition. Always show the deploy count beside the rate.

**Q: Why report median and p90 lead time instead of the mean?**
**Short:** Lead times are heavy-tailed, so one long-lived branch pulls the mean far above the typical change; the median shows the usual case and p90 shows the tail.
Ten changes of 2, 3, 3, 4, 5, 6, 8, 30, 72 and 240 hours have a mean of 37.3 hours and a median of 5.5 hours. The mean describes no real change. The p90 tells you a tenth of changes wait three days or more, and those individual changes usually point at long-lived branches or stuck reviews. Show the change count behind each percentile.

**Q: What is the difference between change fail rate and deployment rework rate?**
**Short:** Change fail rate counts deploys that needed immediate intervention; rework rate counts unplanned deploys made because of a production incident, such as a hotfix.
A failed deploy fixed by rollback adds to change fail rate but creates no rework deploy, because the rollback redeploys a known version. A failed deploy fixed forward adds one failure and one rework deploy. DORA added rework rate in 2024 to test whether change fail rate works as a proxy for rework. You need a field that marks a deploy as unplanned and incident-driven, which most pipelines lack until you add it.

**Q: A service had 3 failed deploys out of 40 this month. Is its change fail rate 7.5%?**
**Short:** The point estimate is 7.5%, but the 95% interval is about 0% to 16%, so the number is too noisy to compare month to month; use a 90-day window or pool similar services.
The standard error of a proportion is `sqrt(p(1-p)/n)`, which is 4.2 points at 40 deploys. At 1,100 deploys the same method gives plus or minus 1.5 points. Show the deploy count next to every rate and do not discuss changes smaller than the interval. Low-volume services need longer windows, not more attention to each month.

**Q: What is the SPACE framework and how do you use it?**
**Short:** SPACE names five dimensions of productivity, satisfaction, performance, activity, communication and efficiency, and asks you to pick metrics from at least three, including one perceptual measure.
Forsgren and co-authors published it in *ACM Queue* in 2021 as a menu, not a scorecard. Activity counts (commits, PRs) are one dimension of five and the easiest to game. A balanced set might pair a satisfaction survey item with PR review latency and change lead time. Choose the level (individual, team, system) per metric, and keep individual-level data private to the individual.

**Q: What does the DevEx framework measure, and why does it rely on surveys?**
**Short:** DevEx measures developer friction in three dimensions, feedback loops, cognitive load and flow state, mostly by survey because much friction leaves no trace in system telemetry.
Noda, Storey, Forsgren and Greiler published it in 2023. Slow CI is visible in logs, but unclear ownership, confusing docs and constant interruptions are not. Survey items about the last two weeks, mapped to a dimension and an owning team, give a ranked list of friction. Pair the survey with workflow data such as CI duration and review wait to confirm the biggest items.

**Q: What is DX Core 4, and what warning comes with its speed metric?**
**Short:** Core 4 picks one key metric each for speed, effectiveness, quality and impact, and DX warns that diffs per engineer must not carry targets or rewards and must be read against its experience index.
The key metrics are diffs per engineer (speed), the Developer Experience Index (effectiveness), change failure rate (quality) and the share of time on new capabilities (impact). DX says speed metrics used alone "often incite fear and counterproductive behaviors". It is a reporting package for leadership that combines DORA, SPACE and DevEx ideas. Use it as a team and org view, never as an individual measure.

**Q: How should you measure the impact of AI coding tools?**
**Short:** With the same delivery metrics and surveys as any platform change, watching change fail rate and review load, because acceptance rates and self-reported speed-ups can mislead.
The 2024 DORA report estimated that higher AI adoption went with a 1.5% drop in throughput and a 7.2% drop in stability. The 2025 report found no throughput penalty but still more instability. METR's 2025 randomized study found experienced developers took 19% longer with early-2025 tools while believing they were 20% faster. Compare services before and after rollout, read the instability pair, and survey review and cognitive load.

**Q: When do you trust a survey result over telemetry, or the reverse?**
**Short:** Trust telemetry for how long and how often, trust surveys for why and how it feels, and treat a disagreement between them as the finding to investigate.
If CI got faster but developers still report waiting, the wait may have moved (flaky retries, queueing for runners) or the dashboard measures the wrong pipeline. If developers feel faster but lead time is flat, as in METR's study, perception is not evidence of speed. Use both, and make the investigation of disagreements part of the quarterly review.

**Q: How do you build a DORA metrics pipeline from scratch?**
**Short:** Collect push, PR, deploy-finished and incident events by webhook into an append-only raw table, derive changes, deployments and incidents with SQL, and compute the five metrics per service.
This is the Four Keys pattern. Each deployment needs the list of commits it carried, from the SHA range since the previous successful production deploy. Each incident needs the ID of the deploy that caused it, set in the postmortem. Keep raw events forever so that a definition change is a SQL change and a backfill. Map repos to services through the catalog. Apache DevLake or GitLab give a faster start if their definitions suit you.

**Q: Which metrics should a platform team track besides DORA?**
**Short:** Golden-path adoption, time to first deploy for new engineers, time to new service, CI duration p50 and p90, review wait, and developer satisfaction with the platform.
DORA shows whether delivery improved. Platform metrics show whether the platform is used and where it hurts. Adoption is the core product signal, because developers route around a worse path. Time to first deploy measures onboarding end to end. CI p90 is the feedback loop most developers wait on. Compare on-platform and off-platform services to attribute DORA changes to the platform.

**Q: How many survey responses do you need for a team-level result to mean anything?**
**Short:** For a 300-engineer org, 150 responses give about plus or minus 5.7 points at 95% confidence, and team views need at least five respondents to stay anonymous and a few more to be stable.
The margin of error for a proportion near 50% is `1.96 x sqrt(0.25/n)` times the finite population correction `sqrt((N-n)/(N-1))`. One hundred responses give about plus or minus 8 points, 210 give about 3.7. Response rate depends on whether people saw the last survey change anything, so publish actions before each new survey.

**Q: How do you turn a developer-friction finding into an investment case?**
**Short:** Multiply the time saved per event by events per day, working days and engineers, convert to FTE, and present it as an upper bound checked against survey data on interruption.
Cutting median CI from 22 to 9 minutes, with an assumed two blocking runs per engineer per day across 300 engineers, saves 39,000 minutes a week, about 16 FTE. Developers do other work during some waits, so the real number is lower. A survey item on how often CI waits interrupt work calibrates the fraction. Vendor conversion factors such as DX's 13 minutes per index point are vendor claims.

**Q: How do feature flags change what deployment frequency means?**
**Short:** Flags separate deploy from release, so deployment frequency counts code shipped to production, possibly dark, not features turned on for users.
A team may deploy daily and release weekly by flipping flags. That is healthy, because small deploys lower risk, but it means deploy frequency is not release cadence. A flag kill switch used to stop a bad change counts as an immediate intervention for change fail rate. Track flag flips separately if product release cadence matters.

**Q: How do you attribute lead time and deploys in a monorepo?**
**Short:** Map changed paths to services through the catalog and credit each commit only to the services whose code or config it touched, or every service gets credit for every change.
A single merge can trigger deploys of dozens of services through a shared CI graph. Without path mapping, one shared-library change appears as 30 changes with 30 lead times. Use the build tool's dependency graph (Bazel, Nx, Turborepo) or CODEOWNERS-style path rules. Shared-library changes can be counted once per consuming service if each service really redeployed with them.

**Q: What does the 2025 DORA report change about how teams are compared?**
**Short:** It clusters teams into seven profiles by performance, stability and well-being instead of one ranking, and adds an AI Capabilities Model of seven capabilities that amplify AI's benefit.
The profiles run from "foundational challenges" and "legacy bottleneck" to "pragmatic performers" and "harmonious high-achievers". The capabilities include a clear AI stance, healthy data ecosystems, AI-accessible internal data, strong version control, small batches, user-centric focus and quality internal platforms. For an operator, the useful shift is describing a team's profile and bottleneck rather than its rank, which matches dora.dev's advice not to compare teams.

**Q: Why not adopt published benchmark bands as targets?**
**Short:** dora.dev publishes no benchmark values in its metrics guide, vendor bands use their own definitions and populations, and a team's own trend is the only like-for-like comparison.
Earlier reports published elite-to-low tiers. The guide now notes only that top performers do well across all five metrics. A vendor benchmark built on merge-based lead time cannot be compared with a commit-based one. Use external figures for orientation at most, and set improvement goals against the team's own baseline.

**Q: What is Goodhart's law in this context, and how do you defend against it?**
**Short:** When a delivery metric becomes a target with consequences, teams improve the number instead of delivery; defend by measuring teams not people, pairing metrics, and attaching no reward to any single one.
Typical gaming: splitting releases to raise deploy frequency, reopening tickets to reset lead time, not declaring incidents to protect change fail rate. Pair every throughput metric with an instability metric and a survey item, publish definitions, and filter no-op deploys. Use the numbers to choose the next bottleneck to fix, then re-measure.

---

## 13. Best Practices

- Write a one-page definitions document (deployment, change, failure, recovery, unplanned) and version it with the SQL.
- Start lead time at first commit or first push. Show review wait as its own stage.
- Count only successful production deploys that changed the running digest. Credit each commit to its first production deploy.
- Add `needs_intervention`, `unplanned` and `caused_by_deploy` fields, and fill them from a written rule and the postmortem template.
- Report p50 and p90, never only the mean, and show counts beside every rate.
- Use 90-day rolling windows for services with fewer than about 100 deploys per quarter.
- Keep raw events append-only, and rebuild derived tables when a definition changes.
- Fix catalog ownership before building per-team views.
- Run a quarterly DevEx survey with items mapped to owners, a five-respondent anonymity floor, and a published "you said, we did".
- Compare each team with its own trend. Never publish a cross-team leaderboard.
- Keep all of these numbers out of individual performance reviews, in writing.
- Evaluate AI tools, CI changes and platform launches with the same before-and-after method: delivery metrics plus survey.
- Read a tool's metric definitions before comparing its numbers with another tool's.

---

## 14. Case Study

### Scenario: A DORA leaderboard improves every number and nothing gets faster

A 300-engineer company with 40 services on Kubernetes and Argo CD bought a dashboard and ranked teams by deploy frequency and change failure rate. The numbers are illustrative; the definitions and failure modes are documented behavior. After two quarters, monthly deploys had doubled from 900 to 1,800 and the reported change failure rate was 2.0%. A DevEx survey answered by 210 engineers said 61% were interrupted weekly by CI waits, and two senior engineers had left citing "PR count" in their reviews.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph BAD["Before: definitions nobody wrote down"]
        direction LR
        B1("Leaderboard<br/>deploy frequency") --> B2(["700 no-op<br/>redeploys"])
        B3("CFR = all incidents<br/>/ all deploys") --> B4(["2.0% reported,<br/>7.0% real"])
        B5("Lead time<br/>from merge") --> B6(["6 h reported,<br/>31 h real"])
    end
    subgraph GOOD["After: defined, linked, per service"]
        direction LR
        G1("Digest-changed<br/>prod deploys") --> G2("Linked failures<br/>commit-based lead time")
        G2 --> G3("Survey says CI<br/>fix CI first")
        G3 --> G4(["Lead time 31 h<br/>to 19 h"])
    end

    class B1,B3,B5 io
    class B2,B4,B6 lossN
    class G1,G2 req
    class G3 mathOp
    class G4 train
```

```sql
-- BROKEN: the dashboard's definitions.
-- deploy frequency: every Argo CD sync, any environment, same image included
SELECT count(*) FROM deployments WHERE status = 'success';
-- change failure rate: every incident over every deploy
SELECT (SELECT count(*) FROM incidents)::numeric / (SELECT count(*) FROM deployments);
-- lead time: merge to deploy
SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY d.finished_at - c.merged_at)
FROM deployment_changes dc JOIN deployments d USING (deploy_id) JOIN changes c USING (sha);
```

```sql
-- FIX: production only, digest changed, linked failures, commit-based lead time.
WITH prod AS (
  SELECT * FROM deployments
  WHERE environment = 'production' AND status = 'success'
    AND image_digest IS DISTINCT FROM prev_digest
    AND finished_at >= now() - interval '30 days'
), first_deploy AS (
  SELECT dc.sha, MIN(p.finished_at) AS deployed_at
  FROM deployment_changes dc JOIN prod p USING (deploy_id)
  GROUP BY dc.sha
)
SELECT
  (SELECT count(*) FROM prod)                                              AS deploys,
  (SELECT (count(*) FILTER (WHERE needs_intervention))::numeric / count(*) FROM prod) AS change_fail_rate,
  (SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY f.deployed_at - c.committed_at)
     FROM first_deploy f JOIN changes c USING (sha))                       AS lead_time_p50;
```

The corrected numbers showed the real bottleneck: the review queue and CI. The platform team removed the leaderboard, gave each team its own trend, and spent the quarter on remote build caching and test sharding ([CI/CD platforms](../ci_cd_platforms/ci_cd_platforms.md)). Review wait got its own panel and each team set its own review-response norm.

**Outcome metrics (illustrative):**

| Metric | Reported before | Corrected before | After one quarter |
|--------|-----------------|------------------|-------------------|
| Production deploys per month | 1,800 (all syncs) | 1,100 (digest changed) | 1,150 |
| Change fail rate | 2.0% | 7.0% (77 of 1,100) | 5.2% (60 of 1,150) |
| Lead time p50 | 6 h (from merge) | 31 h (from commit) | 19 h |
| CI duration p50 / p90 | not tracked | 22 / 38 min | 9 / 14 min |
| "CI waits interrupt me weekly" | not asked | 61% (n = 210) | 34% (n = 205) |

### Where the numbers come from

```
no-op redeploys            = 1,800 - 1,100                          = 700
reported CFR               = 84 incidents / 4,200 deploys (2,400 staging + 1,800 prod) = 2.0%
corrected CFR              = 77 / 1,100                             = 7.0%   (+/- 1.5 pp)
after CFR                  = 60 / 1,150                             = 5.2%   (+/- 1.3 pp)
survey MoE (n=210, N=300)  = 1.96 x sqrt(0.25/210) x sqrt(90/299)   = +/- 3.7 pp
survey MoE (n=205, N=300)  = 1.96 x sqrt(0.25/205) x sqrt(95/299)   = +/- 3.9 pp
CI time saved (assumed 2 blocking runs/day)
                           = (22 - 9) min x 2 x 5 days x 300        = 39,000 min/week = 650 h
in FTE                     = 650 / 40                               = 16.25 (upper bound)
```

The 27-point drop in the survey item is far outside both margins, so it is a real change. The change fail rate intervals still overlap (5.5% to 8.5% before, 3.9% to 6.5% after), so that drop needs another quarter of data to confirm.

**Stated plainly.** The dashboard did not lie about its data. It measured staging syncs, unrelated incidents and the post-merge pipeline, and the leaderboard rewarded teams for moving those numbers. The real lead time was five times the reported one, and most of it was waiting for review and CI.

**What to do differently.** Write definitions before buying or building a dashboard, and check any tool's formulas against dora.dev. Link every failure to a deployment in the postmortem template ([incident management and on-call](../incident_management_and_oncall/incident_management_and_oncall.md)). Run the survey from the first quarter, because it pointed at CI before the corrected telemetry did. Treat DORA metrics as the outcome check for platform work ([Platform Engineering & IDP](../platform_engineering_and_idp/platform_engineering_and_idp.md)), with deploy strategies that keep change fail rate low as frequency rises ([deployment strategies](../deployment_strategies/deployment_strategies.md)). For how to present these numbers to leadership without turning them into individual targets, see [`soft_skills` team health and sustainable pace](../../soft_skills/team_health_and_sustainable_pace/team_health_and_sustainable_pace.md).
