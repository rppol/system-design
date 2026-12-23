# CI/CD Fundamentals

> Phase 3 — CI/CD & GitOps · Difficulty: Intermediate

> **Version anchor (2026-12-06).** Node.js **26** is the active LTS line (since 2026-10-28), so the pipeline builds on `node-version: 26`. GitHub Actions concurrency now has a `queue: max` option (up to 100 pending runs per group, not combinable with `cancel-in-progress: true`), and a matrix is capped at 256 jobs per workflow run. GitHub Actions majors used on this page: **`actions/checkout@v7`** (v7.0.1, 2026-07-20), **`actions/setup-node@v7`** (v7.1.0, 2026-10-08), **`docker/build-push-action@v7`** (v7.4.0, 2026-09-15) **`aws-actions/configure-aws-credentials@v6`** (v6.3.0, 2026-09-15) and **`actions/cache@v6`** (v6.1.0, 2026-06-26). The Actions cache facts (10 GB default per repository, 7-day eviction, read-only cache tokens for untrusted default-branch triggers since 2026-06-26) and GitLab's `cache:key:files` limit of 10 files were checked on 2026-12-06. The pipeline example pins each action to its full commit SHA with the version in a trailing comment, because a tag can be moved.

CI/CD is the automated path from a code commit to running software. **Continuous Integration** merges and verifies every change frequently (build + test on each commit); **Continuous Delivery/Deployment** automates the release of verified changes to production. Done well, it turns deployment from a risky quarterly event into a boring, many-times-a-day non-event — the single biggest lever on engineering velocity and reliability.

---

## 1. Concept Overview

The pipeline is a sequence of stages a commit must pass to reach production:

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    commit([commit]) --> build["build"]
    build --> unit["unit test"]
    unit --> scan["scan / lint"]
    scan --> pkg["package<br/>artifact"]
    pkg --> integ["integration<br/>test"]
    integ --> stage["deploy<br/>staging"]
    stage --> prod["deploy<br/>prod"]

    class commit io
    class build mathOp
    class unit,scan,integ train
    class pkg base
    class stage req
    class prod mathOp
```

*Any stage can stop the line; only a commit that clears every gate reaches production.*

Definitions that interviews probe:
- **Continuous Integration (CI)** — every commit is automatically built and tested, integrated into the mainline frequently (catches breakage early).
- **Continuous Delivery** — every passing change is *deployable* to production at the push of a button (a human approves the release).
- **Continuous Deployment** — every passing change is *automatically* deployed to production (no human gate).

Key mechanics: **artifacts** (the built, versioned, immutable output — e.g., a container image — promoted unchanged through environments), **caching** (reuse dependencies/layers to speed builds), **parallelism** (run independent jobs concurrently), and **ephemeral runners** (clean, isolated execution environments per job).

**The golden rule: build once, promote the same artifact.** You build the artifact a single time and deploy that exact, immutable artifact to staging then prod — never rebuild per environment.

---

## 2. Intuition

> **One-line analogy**: CI/CD is a factory assembly line with quality gates. Raw material (a commit) moves through stations (build, test, scan); any station can stop the line (fail the pipeline); a part that passes every gate is the *same* part shipped to the customer — you don't re-manufacture it at the loading dock.

**Mental model**: Think of the pipeline as a function from commit → (verified artifact → environments). The artifact is produced once and is immutable; environments differ only in *configuration*, not in the binary. Each stage is a gate that either passes the change forward or stops it with clear feedback. Speed (cache, parallelism) and isolation (ephemeral runners) determine whether the loop is tight enough that developers trust and use it.

**Why it matters**: Deployment frequency and change lead time are the DORA metrics that correlate with high-performing teams. Slow, flaky, or manual pipelines push teams toward big-bang releases — which are riskier and harder to debug. A fast, reliable pipeline makes small, frequent, low-risk deploys the path of least resistance.

**Key insight**: "Build once, promote the same artifact" is the principle that prevents an entire class of "works in staging, breaks in prod" bugs. If you rebuild per environment, the prod artifact was never the thing you tested. Inject environment differences as *configuration at deploy time*, not by recompiling.

---

## 3. Core Principles

1. **Integrate frequently, fail fast.** Every commit builds and tests; breakage surfaces in minutes, not weeks.
2. **Build once, promote the artifact.** Immutable, versioned artifact deployed unchanged across environments.
3. **Pipeline as code.** The pipeline lives in the repo, versioned and reviewed like any code.
4. **Fast feedback.** Cache and parallelize so developers get results quickly; slow pipelines get bypassed.
5. **Ephemeral, reproducible runners.** Clean isolated environment per job; no state bleed between builds.
6. **Shift left.** Run cheap, fast checks (lint, unit, scan) early; expensive checks (integration, e2e) later.

---

## 4. Types / Architectures / Strategies

### CI vs CD vs CD

| Term | Automated up to | Human gate before prod? |
|------|-----------------|-------------------------|
| Continuous Integration | Build + test on every commit | N/A (no deploy) |
| Continuous Delivery | Deployable artifact, deploy to staging | Yes — a button to release to prod |
| Continuous Deployment | Auto-deploy to prod | No — fully automated |

### Pipeline stages (typical)

| Stage | Purpose | Speed |
|-------|---------|-------|
| Build/compile | Produce binaries | Fast-ish |
| Unit tests | Verify logic | Fast (run first) |
| Lint / static analysis / SAST | Style, bugs, security | Fast |
| Package artifact | Build + tag image, push to registry | Medium |
| Integration / contract tests | Cross-component verification | Medium |
| Deploy staging + smoke/e2e | Real-environment verification | Slow |
| Deploy prod (progressive) | Release (canary/blue-green) | Gated |

### Runner models

| Model | Notes |
|-------|-------|
| Ephemeral (container/VM per job) | Clean state, reproducible, scalable (the standard) |
| Static/self-hosted | Persistent; risk of state bleed; for special hardware |
| Managed (GitHub/GitLab cloud) | No infra to run; cost per minute |

---

## 5. Architecture Diagrams

**Build once, promote the same artifact:**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    commit([commit]) --> build["CI builds image<br/>registry/app:sha-abc123<br/>(ONE build)"]
    build --> staging["deploy staging<br/>config: staging"]
    build --> prod["deploy prod<br/>config: prod"]

    class commit io
    class build mathOp
    class staging req
    class prod mathOp
```

*The image is built exactly once and promoted unchanged to every environment — only the deploy-time configuration differs; the binary itself (the digest) is identical in staging and prod.*

**Pipeline with gates and parallelism:**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    commit([commit]) --> build["build"]
    build --> unit["unit tests"]
    build --> lint["lint"]
    build --> sast["SAST / scan"]
    unit --> gate{"all pass?"}
    lint --> gate
    sast --> gate
    gate -->|"yes"| pkg["package<br/>artifact"]
    pkg --> registry([registry])
    pkg --> integ["integration<br/>tests"]
    integ --> stage["deploy<br/>staging"]
    stage --> smoke["smoke / e2e"]
    smoke --> gate2{"pass + approved?<br/>(if Delivery)"}
    gate2 -->|"yes"| prod["deploy prod<br/>(canary then full)"]

    class commit io
    class build,gate,gate2 mathOp
    class unit,lint,sast,integ,smoke train
    class pkg,registry base
    class stage req
    class prod mathOp
```

*Unit tests, lint, and SAST/scan run in parallel so wall-clock time is bounded by the slowest check, not their sum; the final canary-then-full prod rollout waits behind a pass-plus-approval gate under Continuous Delivery.*

---

## 6. How It Works — Detailed Mechanics

### A pipeline as code (GitHub Actions shape; concepts apply to any platform)

```yaml
name: ci-cd
on: {push: {branches: [main]}, pull_request: {}}
jobs:
  test:
    runs-on: ubuntu-latest          # ephemeral runner: fresh VM per job
    steps:
      # full commit SHAs: a tag can be moved to malicious code, a SHA cannot.
      # Renovate/Dependabot read the trailing version comment and bump both together.
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1     # v7.0.1
      - uses: actions/setup-node@949feb2413d6458794dcd2491c4babbbce0c15c1   # v7.1.0
        with: {node-version: 26, cache: npm}    # dependency cache -> faster installs
      - run: |
          set -euo pipefail          # fail fast (see shell module)
          npm ci
          npm run lint
          npm test                   # unit tests run early/fast
  build:
    needs: test                      # gate: only build if tests pass
    if: github.event_name == 'push'  # PR runs stop after test; the deploy jobs need build, so they are skipped too
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1           # v7.0.1
      - uses: docker/build-push-action@c3c9e263c25d99ce0380d002d59b67737d91b0dc   # v7.4.0
        with:
          push: true
          tags: registry/app:${{ github.sha }}   # tag by commit SHA -> traceable, immutable
          cache-from: type=gha                    # reuse layer cache across runs
          cache-to: type=gha,mode=max
  deploy-staging:
    needs: build
    runs-on: ubuntu-latest
    steps:
      - run: deploy.sh staging registry/app:${{ github.sha }}   # promote THIS artifact
  deploy-prod:
    needs: deploy-staging
    environment: production          # required reviewers on the environment = the Delivery gate
    runs-on: ubuntu-latest
    steps:
      - run: deploy.sh prod registry/app:${{ github.sha }}      # SAME artifact, prod config
```

### Caching (the biggest speed lever)

```mermaid
xychart-beta
    title "Pipeline run time: cache impact"
    x-axis ["No cache", "With cache"]
    y-axis "Seconds per run" 0 --> 400
    bar [390, 48]
```

*Caching turns a 6.5-minute run (90s npm ci + 5min docker build) into about 50 seconds (8s + 40s) — roughly an 8x speedup, the single biggest lever on pipeline wall-clock time.*
Cache dependency directories and build layers keyed by lockfile/Dockerfile hashes; invalidate when inputs change.

```
speedup       = uncached wall-clock / cached wall-clock
saved per run = uncached - cached
```

**Put simply.** "A cache does not shave a percentage off every step. It takes most of the work out of the heavy steps, so the speedup is set by how much of the run was cacheable work in the first place."

That is why caching is the single biggest lever here and not merely one optimization among several: the dependency install and the image build were essentially *all* of the runtime, so shrinking both collapses the run rather than trimming it.

| Symbol | What it is |
|--------|------------|
| `uncached wall-clock` | Cold run: every dependency downloaded, every layer rebuilt |
| `cached wall-clock` | Warm run: cache restored, only genuinely-changed work re-executed |
| `speedup` | Ratio of the two — the "8x" figure, not a subtraction |
| `saved per run` | Absolute seconds returned to every developer waiting on the PR |

**Walk one example.** The two bars in the chart above, step by step:

```
                       npm ci    docker build    total
  no cache               90s        300s          390s   (6.5 min)
  with cache              8s         40s           48s   (about 50s)

  speedup       = 390 / 48  = 8.125x
  saved per run = 390 - 48  = 342s
  over 100 runs = 342 x 100 = 34,200s = 9.5 engineer-hours per day
```

The 8x is a ratio, so it is unaffected by which step dominates; the 342s is what a developer actually feels per push. Multiply it by daily pipeline volume and the cache stops looking like a nicety — at 100 runs a day it is 9.5 hours of returned waiting, which is exactly the difference between the sub-10-minute PR feedback the Best Practices call for and the 40-minute pipeline Pitfall 3 warns gets bypassed.

### Cache-key design

A cache entry has a key, a path and a scope. The key decides when the cache is reused, the path decides what is saved, and the scope decides who can read and write it. Most cache bugs come from treating the three as one decision.

```yaml
- uses: actions/cache@55cc8345863c7cc4c66a329aec7e433d2d1c52a9   # v6.1.0
  id: npm-cache
  with:
    path: ~/.npm                      # the download cache, not node_modules
    key: npm-${{ runner.os }}-node26-${{ hashFiles('**/package-lock.json') }}
    restore-keys: |
      npm-${{ runner.os }}-node26-
      npm-${{ runner.os }}-
- run: npm ci                         # always runs: npm ci deletes node_modules and installs from the lockfile
```

How `actions/cache` looks up an entry:

1. It tries the exact `key`. A match sets the `cache-hit` output to `true`.
2. If there is no exact match, it tries each `restore-keys` line in order as a prefix. If one prefix matches several entries, it restores the most recently created one. `cache-hit` stays `false`.
3. After the job, if the exact key did not exist, it saves a new entry under `key`. An entry is immutable, so a changed cache needs a new key.

Build the key from everything that changes the cached content, most stable part first: the OS, the toolchain version, then `hashFiles()` of the lockfile. The restore keys then step down from most to least specific. A partial hit after a lockfile change restores most packages, and `npm ci` downloads only the few that changed.

**Scope.** A run can restore caches created on its own branch or on the default branch. A `pull_request` run can also restore from the base branch, and its own saves go to the merge ref `refs/pull/<n>/merge`, so only re-runs of that PR can read them. This is why the first PR run after a lockfile change misses: the new key exists nowhere yet, so the run falls back to the restore keys. It also means a cache saved on `main` warms every new branch. Saves on feature branches do not help each other.

**Size and eviction.** Each repository gets 10 GB by default. Admins can raise the limit, and use above 10 GB is billed. GitHub deletes entries not accessed for 7 days, and at the limit it deletes the least recently accessed entries first. There is no limit on the number of entries, only on total size.

**What eviction thrash costs.** Assume a monorepo that saves a 1.2 GB Docker layer cache (`type=gha`) and a 300 MB dependency cache on every branch push:

```
  bytes per branch          1.2 GB + 0.3 GB         = 1.5 GB
  branches that fit         10 GB / 1.5 GB          = 6 branches
  active branches per week                          = 40

  -> entries from main are evicted within hours by feature-branch saves
  -> a new branch starts cold: 390s run instead of 48s (the table above)
  -> worst case, every push starts cold:
     40 branches x 5 pushes/day x 342s lost         = 19 hours of waiting per day
```

Two fixes, both cheaper than a larger quota: save the large layer cache only from `main` (feature branches restore it but do not write it), and keep per-branch keys for the small dependency cache only.

**GitLab uses the same ideas with different keywords.** `cache:key:files` takes up to 10 files or patterns and builds the key from a SHA of their content. `cache:key:prefix` adds a fixed part such as the job name, and `cache:fallback_keys` lists keys to try in order, like `restore-keys`. `cache:policy: pull` makes a job read without uploading, which is the GitLab form of "only main writes". GitLab keeps caches for protected and unprotected branches apart by default, so a feature branch cannot write a cache that a protected branch reads.

```yaml
test:
  cache:
    key:
      files: [package-lock.json]
      prefix: $CI_JOB_NAME
    fallback_keys: [$CI_JOB_NAME-default]
    paths: [.npm/]
    policy: pull-push
  script: [npm ci --cache .npm --prefer-offline, npm test]
```

<!-- clip fork-run-writes-the-cache-the-release-reads -->

**Cache poisoning.** A cache is a write path into later builds. If untrusted code can save an entry under a key that a release job restores, it can plant a modified dependency or build tool, and the release job runs it with release credentials. The classic route was a `pull_request_target` or `issue_comment` workflow that checked out a fork's code: those triggers run in the default-branch context, so their saves landed in the cache that `main` reads. Since 2026-06-26 GitHub issues read-only cache tokens to triggers that a non-collaborator can start in default-branch context, and `actions/cache` logs a warning and skips the save. An explicit `cache-mode: write` on such a workflow gives the write access back, so leave it at the `read` default. The rule still applies on every platform: a job that runs untrusted code must not write a cache that a trusted job reads, and a release job should build from a clean install rather than from a restored cache.

### Parallelism and the dependency graph

Independent jobs run concurrently and `needs:` expresses ordering, so test, lint and scan in parallel cost the slowest of the three, not the sum. Three more controls decide how a real pipeline behaves under load.

**Concurrency groups: cancel superseded runs, never a deploy.**

```yaml
# Workflow level: a new push to the same PR branch cancels the older run still in progress.
concurrency:
  group: ci-${{ github.workflow }}-${{ github.ref }}
  cancel-in-progress: ${{ github.event_name == 'pull_request' }}   # cancel PR runs only

jobs:
  deploy-prod:
    needs: [build, test]
    if: github.ref == 'refs/heads/main'
    concurrency:
      group: deploy-prod            # one production deploy at a time, repo-wide
      cancel-in-progress: false     # never kill a deploy halfway through
      queue: max                    # keep up to 100 waiting deploys instead of dropping all but one
```

Within a group at most one run executes. By default only one run may wait: a newer queued run cancels the older *pending* one. `cancel-in-progress: true` also kills the *running* one, which is right for PR checks (only the newest commit matters) and wrong for deploys, where a half-applied migration is worse than a slow queue. The `queue: max` option keeps up to 100 pending runs in order and cannot be combined with `cancel-in-progress: true`.

**Matrix strategy: one job definition, many combinations.**

```yaml
test:
  strategy:
    fail-fast: false                # default is true: one failing cell cancels every other cell
    max-parallel: 6
    matrix:
      node: [24, 26]
      shard: [1, 2, 3, 4, 5, 6, 7, 8]
  runs-on: ubuntu-latest
  steps:
    - uses: actions/checkout@v7
    - uses: actions/setup-node@v7
      with: {node-version: "${{ matrix.node }}", cache: npm}
    - run: npm ci
    - run: npx jest --shard=${{ matrix.shard }}/8
```

That is 2 x 8 = 16 jobs; GitHub caps one matrix at 256 jobs per workflow run. Set `fail-fast: false` on test matrices, otherwise the first failing cell cancels the rest and you learn about one failure per push instead of all of them.

**Test sharding: the wall-clock arithmetic.** Assume a suite that takes 40 minutes on one runner and a fixed 1.5 minutes per job for checkout, cached install and report upload.

```
  1 runner:                       40 + 1.5            = 41.5 min wall clock,  41.5 runner-min
  8 shards, split by file count:  slowest shard 11.0 + 1.5 = 12.5 min wall clock
  8 shards, split by timing data: 40 / 8 = 5.0 + 1.5  =  6.5 min wall clock
                                  runner-minutes = 8 x 6.5 = 52 (+25% vs 41.5)
```

Sharding buys latency with runner-minutes: 6.4x faster feedback for 25% more compute. The split method matters as much as the shard count. Splitting by file count lets one shard collect the slow integration files and become the critical path; splitting by recorded test durations (JUnit timing reports fed back into the next run, which most runners and test tools support) keeps the shards even. Past the point where the fixed 1.5 minutes dominates, more shards add cost without adding speed.

**Path filters: skip what a commit did not touch.** `on.push.paths` / `on.pull_request.paths` skip a whole workflow when no matching file changed; in a monorepo, affected-target tools (Bazel, Nx, Turborepo) go further and compute the dependency graph. A workflow skipped by `paths` never reports a status, so a required status check on it blocks the merge forever; gate on a small always-running job that inspects changes instead.

Action references in these snippets use major-version tags for readability; production workflows should pin full commit SHAs, as the pipeline above does and as [ci_cd_platforms](../ci_cd_platforms/ci_cd_platforms.md) explains with the `tj-actions/changed-files` compromise.

### Secrets in pipelines

```yaml
# Never echo secrets; use the platform's secret store + OIDC to the cloud (no static keys).
- uses: aws-actions/configure-aws-credentials@v6
  with: {role-to-assume: arn:aws:iam::...:role/ci-deploy, aws-region: us-east-1}
  # OIDC: the runner exchanges a short-lived token for the role -> no long-lived AWS keys in CI.
```

**How OIDC federation replaces static keys:**

```mermaid
sequenceDiagram
    participant J as Runner
    participant I as OIDC Provider
    participant C as Cloud IAM

    J->>I: request identity token
    I-->>J: signed OIDC token (short-lived)
    J->>C: present token, assume role
    C->>C: validate trust policy<br/>(repo, branch, workflow)
    C-->>J: short-lived cloud credentials
    Note over J,C: no long-lived keys stored in CI
```

*The runner never holds a static cloud key — it trades a short-lived, workflow-scoped identity token for temporary credentials on every run, eliminating the most commonly leaked secret class.*

---

## 7. Real-World Examples

- **DORA research**: top performers deploy on demand, keep change lead time short, hold change fail rate low, and recover from a failed deployment quickly — all enabled by fast, automated pipelines.
- **Monorepo affected-target CI** (Google/Meta with Bazel; Nx/Turborepo): only build/test the projects a commit actually affects, keeping CI fast at huge scale (see [version_control_and_git_workflows](../version_control_and_git_workflows/version_control_and_git_workflows.md)).
- **OIDC to cloud** (GitHub Actions → AWS/GCP): replaced long-lived CI cloud keys with short-lived federated tokens, eliminating the most-leaked secret class.
- **Build once, promote**: shipping the identical container digest from CI through staging to prod is the standard at virtually every container-native org.

---

## 8. Tradeoffs

| Decision | Option A | Option B | Key factor |
|----------|----------|----------|-----------|
| Release model | Continuous Delivery (human gate) | Continuous Deployment (auto) | Risk tolerance, test confidence |
| Runners | Managed (no infra) | Self-hosted (control/cost/HW) | Scale, special hardware, cost |
| Artifact | Build once, promote | Rebuild per env | Always build once |
| Test depth in PR | Full e2e (safe, slow) | Unit+contract (fast) | Feedback speed vs coverage |
| Mono- vs multi-pipeline | One big pipeline | Per-service pipelines | Coupling, repo layout |
| Cache | Aggressive (fast) | Minimal (simple, fresh) | Speed vs cache-correctness risk |

---

## 9. When to Use / When NOT to Use

**Invest in CI/CD when:** any team shipping software regularly — it's table stakes. Deeper automation (progressive delivery, full CD) pays off as deploy frequency and team size grow.

**Right-size when:** a tiny project may need only build+test+manual deploy. Don't add full Continuous Deployment before you have the test coverage and observability to trust it — auto-shipping unverified changes is worse than a manual gate. Don't build elaborate pipelines that are slower than the work they automate.

---

## 10. Common Pitfalls

**Pitfall 1 — Rebuilding the artifact per environment.**

```yaml
# BROKEN: build in staging deploy, build AGAIN in prod deploy -> prod runs a DIFFERENT binary
# than the one tested in staging. "Worked in staging" means nothing.
deploy-staging: {steps: [{run: docker build -t app:staging . && deploy staging app:staging}]}
deploy-prod:    {steps: [{run: docker build -t app:prod . && deploy prod app:prod}]}   # rebuilt!
```

```yaml
# FIX: build once, tag by SHA, promote the SAME digest; environments differ only in config.
build:       {steps: [{run: docker build -t registry/app:${SHA} . && docker push registry/app:${SHA}}]}
deploy-staging: {needs: build, steps: [{run: deploy staging registry/app:${SHA}}]}
deploy-prod:    {needs: deploy-staging, steps: [{run: deploy prod registry/app:${SHA}}]}  # same artifact
```

**Pitfall 2 — Flaky tests eroding trust.** Tests that fail randomly (timing, shared state, network) train developers to "just re-run it," which masks real failures and lets bugs through. FIX: quarantine flaky tests, make them deterministic (no real sleeps/network, isolated state), and track flakiness as a first-class defect (see [`../../backend/backend_testing_strategies`](../../backend/backend_testing_strategies/backend_testing_strategies.md)).

**Pitfall 3 — Slow pipelines that get bypassed.** A 40-minute pipeline pushes developers to batch changes and skip CI locally. FIX: cache aggressively, parallelize, run only affected tests, and put fast checks first — keep PR feedback under ~10 minutes.

**Pitfall 4 — `cancel-in-progress` on the deploy job.** A team adds one workflow-level concurrency block to stop wasted PR runs, and it also covers the production deploy job. Two merges land 40 seconds apart; the second run cancels the first while its database migration is half applied, and the second run then fails on the inconsistent schema.

<!-- clip newer-push-kills-the-half-done-deploy -->

```yaml
# BROKEN: one group for everything, so a newer push kills an in-flight deploy
concurrency:
  group: ${{ github.workflow }}-${{ github.ref }}
  cancel-in-progress: true
```

```yaml
# FIX: cancel PR runs only; give deploys their own non-cancelling, queued group
concurrency:
  group: ${{ github.workflow }}-${{ github.ref }}
  cancel-in-progress: ${{ github.event_name == 'pull_request' }}
jobs:
  deploy-prod:
    concurrency: {group: deploy-prod, cancel-in-progress: false, queue: max}
```


**Pitfall 5: Caching `node_modules` and skipping the install on any restore.** A team caches `node_modules` with a lockfile-hash key plus a broad restore key, and skips `npm install` when the cache step reports a restore. After a dependency bump, the restore key brings back last week's tree, the install step is skipped, and CI tests a package set that matches no lockfile. Production, built from a clean `npm ci`, behaves differently. `cache-hit` is `true` only for an exact key match, so the bug appears when the skip condition checks something else, or when the team drops the hash from the key to "get more hits".

```yaml
# BROKEN: stale node_modules restored by prefix, install skipped
- uses: actions/cache@55cc8345863c7cc4c66a329aec7e433d2d1c52a9   # v6.1.0
  with: {path: node_modules, key: deps-${{ runner.os }}, restore-keys: deps-}
- run: test -d node_modules || npm install
```

```yaml
# FIX: cache the download directory, key on the lockfile, always install from the lockfile
- uses: actions/cache@55cc8345863c7cc4c66a329aec7e433d2d1c52a9   # v6.1.0
  with:
    path: ~/.npm
    key: npm-${{ runner.os }}-${{ hashFiles('**/package-lock.json') }}
    restore-keys: npm-${{ runner.os }}-
- run: npm ci
```

---

## 11. Technologies & Tools

| Tool | Purpose |
|------|---------|
| GitHub Actions / GitLab CI / Jenkins | Pipeline orchestration (see [ci_cd_platforms](../ci_cd_platforms/ci_cd_platforms.md)) |
| Argo Workflows / Tekton | Kubernetes-native pipelines |
| Docker buildx / rootless BuildKit | Image builds (with cache) |
| `actions/cache` / GitLab `cache:` | Keyed dependency caches with prefix fallback (`restore-keys`, `fallback_keys`) |
| Artifact registries (ECR, GAR, Artifactory) | Store/promote artifacts (see [artifact_and_registry_management](../artifact_and_registry_management/artifact_and_registry_management.md)) |
| Trivy / SonarQube / Semgrep | Scanning, SAST, quality gates |
| OIDC (cloud federation) | Keyless cloud auth from CI |
| Nx / Turborepo / Bazel | Affected-target builds (monorepos) |
| k6 / Gatling | Load testing in pipeline (see [`../../backend/load_and_performance_testing`](../../backend/load_and_performance_testing/load_and_performance_testing.md)) |

---

## 12. Interview Questions with Answers

**Q: Define CI, Continuous Delivery, and Continuous Deployment.**
**Short:** CI builds and tests every commit; Continuous Delivery makes every passing change deployable on human demand; Continuous Deployment auto-releases with no human gate.
CI automatically builds and tests every commit and integrates changes frequently, catching breakage early. Continuous Delivery extends this so every passing change is *deployable* to production on demand — a human presses the button. Continuous Deployment removes that human gate: every change passing the pipeline is *automatically* released to production. The progression is about how far automation extends and whether a human approves the prod release.

**Q: Why "build once, promote the same artifact"?**
**Short:** Rebuilding per environment risks prod running different bytes than what staging tested, so the same immutable, versioned artifact should be promoted through every environment unchanged.
Because rebuilding per environment means prod runs a different binary than the one tested in staging, reintroducing the "works in staging, breaks in prod" class of bugs. You build the artifact once, version it (by commit SHA/digest), and deploy that exact immutable artifact through environments, injecting differences as *configuration at deploy time*. What you tested is precisely what ships.

**Q: What makes a pipeline fast, and why does speed matter?**
**Short:** Caching, parallelism, running only affected tests, and ordering cheap checks first keep pipelines fast, because slow pipelines erode trust and push developers to skip checks.
Caching (reuse dependencies and build layers), parallelism (run independent jobs concurrently so wall-clock = slowest job, not the sum), running only affected tests, and ordering fast cheap checks first. Speed matters because slow pipelines erode trust: developers batch changes, skip checks, and lose the tight feedback loop that makes small, safe, frequent deploys possible — the behavior that correlates with high-performing teams.

**Q: What are ephemeral runners and why prefer them?**
**Short:** Ephemeral runners are fresh, isolated environments created per job and destroyed after, guaranteeing reproducibility and preventing cross-job contamination or secret leakage.
Ephemeral runners are fresh, isolated execution environments (container/VM) created per job and destroyed after. They guarantee reproducibility (no leftover state from a previous build), prevent cross-job contamination and secret leakage, and scale horizontally. Persistent/static runners risk "works because of leftover state" bugs and are a security/cleanliness liability — used only for special hardware needs.

<!-- clip secret-stays-on-the-reused-runner -->

**Q: How should secrets be handled in CI/CD?**
**Short:** Secrets belong in the platform's encrypted store, masked and scoped narrowly, with OIDC federation preferred so runners exchange a short-lived token instead of holding long-lived cloud keys.
Store them in the platform's encrypted secret store (never in the repo or logs), mask them in output, and scope them to the minimum jobs. Best practice for cloud access is OIDC federation: the runner exchanges a short-lived identity token for a cloud role, so no long-lived cloud keys live in CI at all — eliminating the most commonly leaked secret. Rotate any secret that must be static.

**Q: What is "shift left" and give examples?**
**Short:** Shift left means running checks like linting, unit tests, SAST, and dependency scanning as early and cheaply as possible, since fixing at PR time is far cheaper than in production.
Shift left means running checks as early (and cheaply) as possible in the lifecycle. Examples: linting and unit tests on every commit/PR, SAST and dependency scanning in CI before merge, and infrastructure policy checks before apply. Catching a bug or vulnerability at PR time is far cheaper than in production, and early fast checks give developers immediate feedback.

**Q: How do flaky tests damage a pipeline, and how do you handle them?**
**Short:** Flaky tests train developers to reflexively re-run instead of investigating, masking real failures, so they should be quarantined out of gating and fixed at the root cause.
Flaky tests (random pass/fail) train developers to reflexively re-run, which masks genuine failures and lets real bugs through, destroying trust in the suite. Handle them by quarantining flaky tests out of the gating path, fixing the root cause (timing, shared mutable state, real network/sleep), and tracking flakiness as a defect with metrics — not by adding retries that hide the problem.

**Q: What's the difference between Continuous Delivery and Continuous Deployment, and when choose each?**
**Short:** Continuous Delivery keeps a human approval gate before production, while Continuous Deployment auto-ships every passing change; choose Delivery when confidence or compliance requires sign-off.
Both fully automate up to production-readiness; the difference is the final gate. Continuous Delivery keeps a human approval before prod (appropriate when test confidence/observability isn't yet sufficient, or compliance requires sign-off). Continuous Deployment auto-ships every passing change (appropriate when you have strong automated tests, progressive delivery, and fast rollback). Many teams start with Delivery and graduate to Deployment as confidence grows.

**Q: How do you keep CI fast in a large monorepo?**
**Short:** Affected-target detection tools like Bazel, Nx, or Turborepo build and test only what a commit touches, combined with remote build caching, so CI time tracks the change, not the repo.
Use affected-target detection (Bazel, Nx, Turborepo) to build and test only the projects a commit actually touches, rather than the whole repo. Combine with remote build caching (reuse outputs across runs/developers) and parallelism. Without this, monorepo CI time grows with the repo, not the change — the classic monorepo scaling failure.

**Q: What artifact should move through the pipeline, and how is it identified?**
**Short:** An immutable, versioned artifact identified by digest or commit SHA, not a mutable tag like `latest`, giving traceability, reproducibility, and a stable target to sign and scan.
An immutable, versioned artifact — typically a container image — built once and identified by content (the image digest) or commit SHA, not a mutable tag like `latest`. This gives full traceability (which commit is in prod), reproducibility (the digest is exact bits), and supply-chain integrity (you can sign/scan that specific artifact and gate on it — see [devsecops_and_supply_chain_security](../devsecops_and_supply_chain_security/devsecops_and_supply_chain_security.md)).

**Q: What are the DORA metrics and how do they relate to CI/CD?**
**Short:** DORA's five metrics are change lead time, deployment frequency, failed deployment recovery time, change fail rate, and deployment rework rate, all improved by a fast automated pipeline.
DORA measures software delivery performance with five metrics: change lead time, deployment frequency, failed deployment recovery time, change fail rate, and deployment rework rate. High performers score well across all of them, and a fast, reliable, automated CI/CD pipeline is the primary enabler: it shortens change lead time, raises deployment frequency, and (with good tests + fast rollback) lowers change fail rate, rework, and recovery time. They're the standard way to measure delivery performance.

**Q: How does CI/CD relate to GitOps?**
**Short:** CI builds, tests, and verifies the artifact, while CD deploys it either by the pipeline pushing directly or by an in-cluster agent reconciling from a Git-declared state.
CI produces and verifies the artifact (build, test, scan, push image). CD can be push-based (the pipeline runs `kubectl apply`) or pull-based GitOps (CI updates a manifests repo, and an in-cluster agent like ArgoCD reconciles). GitOps separates "build/verify" (CI) from "deploy" (Git-driven reconciliation), giving auditability and drift detection (see [gitops_argocd_flux](../gitops_argocd_flux/gitops_argocd_flux.md)). CI/CD fundamentals underpin both models.

**Q: Should a pull request pipeline run the full end-to-end test suite before merge?**
**Short:** Usually not — PR pipelines should run fast unit and contract tests under about 10 minutes, saving slower full end-to-end coverage for the deployed staging environment.
Usually not — PRs should run fast unit and contract tests to keep feedback under about 10 minutes, saving full end-to-end coverage for the later staging stage. Full e2e and integration suites are slower and more expensive, so they run against the deployed staging environment rather than gating every commit. The tradeoffs table frames this exact choice as full e2e (safe, slow) versus unit+contract (fast) — you're trading feedback speed for coverage at the PR stage. Running everything on every PR is what turns a fast pipeline into the 40-minute pipeline that Pitfall 3 warns gets bypassed. Reserve full e2e for the staging/pre-prod gate and keep the PR gate limited to fast, deterministic checks.

**Q: How should build caches be keyed, and what breaks if you get it wrong?**
**Short:** Caches should be keyed by hashing the lockfile or Dockerfile so they invalidate only on real input changes; too loose reuses a stale install, too tight loses the speedup entirely.
Cache dependency directories and build layers by hashing the lockfile or Dockerfile, so the cache invalidates only when those inputs actually change. This is the mechanism behind the module's roughly 8x cache speedup — a 6.5-minute run collapsing to about 50 seconds — where `cache-from`/`cache-to` keyed on `type=gha` reuses layers whenever the Dockerfile and its context are unchanged. Key the cache too loosely (say, ignoring the lockfile) and a dependency bump silently reuses a stale cached install, exactly the drift "build once, promote the same artifact" is meant to prevent. Key it too tightly and you lose the speedup entirely because every run counts as a cache miss. Hash the actual inputs that determine build output so cache correctness and cache speed move together instead of trading off.

**Q: In GitHub Actions, in what order does `actions/cache` look for a cache, and what does `cache-hit` tell you?**
**Short:** It tries the exact key first, then each restore-keys prefix in order, taking the newest entry per prefix; cache-hit is true only for an exact key match.
The action first looks for an entry whose key equals `key`. If none exists, it walks the `restore-keys` lines in order, treats each as a prefix, and restores the most recently created entry that matches the first prefix with any match. The `cache-hit` output is `true` only for the exact match, and `false` for a restore-key match or no match. At the end of the job it saves a new entry under `key` if that key did not exist, because entries are immutable. So a partial restore is a starting point, not a finished install: run the package manager in lockfile mode (`npm ci`) after every restore, and never use a restore as a reason to skip the install.

**Q: Why does a pull request's cache not help the next pull request or `main`?**
**Short:** PR runs save to their merge ref, readable only by re-runs of that PR; runs read their own branch, the base branch and the default branch, so only main's caches are shared widely.
GitHub scopes caches by ref. A run can restore entries from its own branch and from the default branch, and a `pull_request` run can also read its base branch. A PR run saves to `refs/pull/<n>/merge`, so only later runs of the same PR can restore it. The consequence is that the cache that warms everyone is the one saved on `main`. Make sure `main` runs the same cached steps with the same keys as PRs, or every new branch starts cold. GitLab keeps a similar wall between protected and unprotected branches by default.

**Q: How can a CI cache become a supply-chain attack path?**
**Short:** If untrusted code can save an entry under a key a trusted job restores, it can plant a modified dependency or tool that later runs with release credentials.
A cache is code or data that a later job runs without checking it. The known route on GitHub was a `pull_request_target`, `issue_comment` or similar workflow that ran fork code in the default-branch context, where its saves went into the cache `main` and release jobs read. GitHub has issued read-only cache tokens to those untrusted triggers since 2026-06-26, so `actions/cache` skips the save with a warning, unless the workflow sets `cache-mode: write` itself. The design rules still hold on any platform: jobs that run untrusted code must not write caches that trusted jobs read, use `cache-mode: read` on GitHub or `cache:policy: pull` on GitLab for such jobs, and build release artifacts from a clean, lockfile-pinned install.

**Q: Your repository's Actions cache keeps missing even though keys look correct. What do you check?**
**Short:** Check eviction: at the 10 GB default limit GitHub drops least recently used entries and deletes ones unused for 7 days, so large per-branch saves can push out main's cache.
Each repository gets 10 GB by default, entries unused for 7 days are deleted, and at the limit the least recently accessed entries go first. A large Docker layer cache saved by every branch push fills the quota fast: at 1.5 GB per branch only about six branches fit, so the entries from `main` that every new branch needs are evicted within hours. Look at the cache list in the repository settings or the API for total size and entry ages. Then let only `main` write the large caches, keep per-branch keys for small dependency caches, and raise the limit only if that still does not fit.

**Q: When would you choose self-hosted runners over a managed CI runner fleet?**
**Short:** Self-hosted runners suit special hardware like GPUs or ARM or tighter cost control, while managed runners trade that control for zero infrastructure upkeep billed per minute.
Choose self-hosted runners for special hardware (GPUs, ARM) or tighter cost/environment control; managed runners trade that control for zero infrastructure upkeep billed per minute. The runner-models table frames ephemeral container/VM-per-job as the reproducible standard regardless of who hosts it, static self-hosted runners as existing mainly for special hardware needs, and managed cloud runners (GitHub/GitLab) as removing infrastructure ownership entirely. Self-hosted runners should still be ephemeral — spin up a fresh container per job on your own hardware rather than reusing one long-lived box. At high build volume, self-hosted can undercut per-minute managed pricing, but you take on patching, scaling, and runner security yourself. Default to managed runners unless a concrete hardware or cost driver forces you to operate your own fleet.

**Q: How do you stop CI from wasting runners on superseded pushes without ever cancelling a deploy?**
**Short:** Put PR runs in a concurrency group with `cancel-in-progress: true`, and give deploy jobs their own group with `cancel-in-progress: false` so they queue instead of being killed.
A concurrency group allows one running job or workflow per group key, so keying the group on the branch (`${{ github.workflow }}-${{ github.ref }}`) and setting `cancel-in-progress: true` kills the older run when a developer pushes again to the same PR, which is pure savings because only the newest commit matters. Deploys are the opposite case: killing one halfway can leave a half-applied migration or a split rollout. Give the deploy job its own group, such as `deploy-prod`, with `cancel-in-progress: false`; by default only one deploy can wait in the group and a newer one replaces it, and `queue: max` keeps up to 100 waiting in order. `cancel-in-progress` accepts an expression, so one workflow-level block can cancel PR runs and leave pushes to `main` alone.

**Q: An 8-way sharded test job finishes in 12 minutes when the serial suite takes 40. Why not 5, and how do you fix it?**
**Short:** Wall clock is the slowest shard plus fixed per-job setup, so an uneven split by file count dominates; split by recorded test timings and stop adding shards once setup dominates.
Sharding divides the suite across parallel jobs, and the job finishes when its slowest shard finishes. Splitting by file count puts slow integration files together, so one shard takes 11 minutes while the others average about 4 (29 minutes over 7 shards), and every shard also pays the fixed setup cost (checkout, cached install, report upload, about 1.5 minutes here). Splitting by recorded durations evens the shards to about 40 / 8 = 5 minutes, giving roughly 6.5 minutes of wall clock for 8 x 6.5 = 52 runner-minutes, 25% more compute than one 41.5-minute runner. Feed JUnit timing reports from the last run into the splitter, set `fail-fast: false` so one failing shard does not hide the others' results, and stop adding shards when the fixed setup becomes the larger part of each job.

**Q: In a multi-service repo, would you run one big pipeline or a separate pipeline per service?**
**Short:** Tightly coupled services in a monorepo often share one pipeline, while independently deployable services are better served by per-service pipelines that isolate blast radius.
It depends on coupling: tightly coupled services in a monorepo often share one pipeline, while independently deployable services are better served by per-service pipelines. The tradeoffs table lists this exactly as mono- versus multi-pipeline, with the deciding factor being coupling and repo layout rather than a universal rule. A single pipeline is simpler to reason about but means one team's unrelated change can block or slow another team's deploy if the whole repo builds together. Per-service pipelines isolate blast radius and let each service deploy independently, pairing naturally with the monorepo affected-target tooling (Bazel/Nx/Turborepo) that only builds what a commit actually touches. Pick per-service pipelines once services deploy independently in production, and keep one pipeline only while the codebase truly ships as a single unit.

---

## 13. Best Practices

- **Build once, promote the same artifact**; inject env differences as config at deploy time.
- Keep PR feedback **fast (<~10 min)**: cache, parallelize, run affected tests, fast checks first.
- **Pipeline as code** in the repo; reviewed and versioned like application code.
- Use **ephemeral runners**; **OIDC** for keyless cloud auth; never log secrets.
- **Shift left**: lint/unit/SAST/dependency-scan early; integration/e2e later.
- Treat **flaky tests as defects**; quarantine and fix, don't paper over with retries.
- Tag artifacts by **commit SHA/digest**; sign and scan them (supply chain).
- Track **DORA metrics**; graduate from Delivery to Deployment as test/observability confidence grows.
- Cancel superseded **PR** runs with a concurrency group; give **deploys** their own non-cancelling group.
- Shard long test suites by **recorded timings**, with `fail-fast: false` on the matrix.

---

## 14. Case Study

### Scenario: "It passed staging" — a prod outage from a rebuilt artifact

A team's pipeline builds the image separately in the staging-deploy and prod-deploy jobs. A change merges, passes all tests against the staging-built image, and is promoted. Minutes later prod crashes: a transitive dependency published a new patch version *between* the two builds, and the prod-built image pulled the broken version. Staging was fine; prod was a different binary.

**BROKEN: two builds, two binaries**

```mermaid
sequenceDiagram
    participant S as Staging Deploy Job
    participant R as Package Registry
    participant P as Prod Deploy Job

    Note over S,R: t0
    S->>R: docker build (resolve libfoo)
    R-->>S: libfoo 1.4.2 (good)
    Note over S: tests pass

    Note over R: t1 — libfoo 1.4.3 published (regression)

    Note over P,R: t2
    P->>R: docker build AGAIN (resolve libfoo)
    R-->>P: libfoo 1.4.3 (bad)
    Note over P: prod crashes
```

*The artifact tested != the artifact shipped.*

<!-- clip second-build-pulls-another-library -->

```yaml
# FIX: single build, immutable digest, promoted unchanged; deps locked.
build:
  outputs:
    digest: ${{ steps.push.outputs.digest }}                 # job output: visible to later jobs
  steps:
    - id: push
      run: |
        docker build -t registry/app:${{ github.sha }} .
        docker push registry/app:${{ github.sha }}
        # capture the immutable digest for promotion ($GITHUB_ENV is job-scoped; outputs cross jobs)
        echo "digest=$(docker inspect --format='{{index .RepoDigests 0}}' registry/app:${{ github.sha }})" >> $GITHUB_OUTPUT
deploy-staging:
  needs: build
  steps: [{run: "deploy.sh staging ${{ needs.build.outputs.digest }}"}]      # exact digest
deploy-prod:
  needs: [build, deploy-staging]
  environment: production                                    # human approval (Delivery)
  steps: [{run: "deploy.sh prod ${{ needs.build.outputs.digest }}"}]         # SAME digest tested in staging
# Plus: lockfiles committed (package-lock.json) so dependency versions are pinned and reproducible.
```

**Outcome:** prod now runs the byte-identical image validated in staging; the "different binary in prod" failure class is eliminated. The team also pinned dependencies via committed lockfiles so even the *build* is reproducible, and added image scanning on the single artifact so a known-bad dependency would block promotion rather than surface in prod.

**Discussion questions:**
1. Why is "passed staging" meaningless when the prod artifact is rebuilt?
2. How do committed lockfiles and "build once" together guarantee reproducibility from commit to prod?
3. Where would image signing + an admission gate (see [devsecops_and_supply_chain_security](../devsecops_and_supply_chain_security/devsecops_and_supply_chain_security.md)) add another layer of "only this exact, scanned artifact runs in prod"?

---

**Cross-references:** [ci_cd_platforms](../ci_cd_platforms/ci_cd_platforms.md) (GitHub Actions/GitLab/Jenkins/Tekton), [deployment_strategies](../deployment_strategies/deployment_strategies.md) (canary/blue-green for the prod stage), [gitops_argocd_flux](../gitops_argocd_flux/gitops_argocd_flux.md) (pull-based CD), [artifact_and_registry_management](../artifact_and_registry_management/artifact_and_registry_management.md) (artifact storage/promotion), [version_control_and_git_workflows](../version_control_and_git_workflows/version_control_and_git_workflows.md) (commit → pipeline trigger), [devsecops_and_supply_chain_security](../devsecops_and_supply_chain_security/devsecops_and_supply_chain_security.md) (scan/sign in the pipeline).
