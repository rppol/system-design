# Shell Scripting & Automation

> Phase 1 — Foundations · Difficulty: Beginner

> **Version anchor (2026-10-19).** **Bash 5.3** (2025-07-30) is the current release, at patch level 20 (2026-09-14). **ShellCheck v0.11.0** (2025-08-04) is the current linter release. `shopt -s inherit_errexit` exists since Bash 4.4; macOS still ships Bash 3.2 as `/bin/bash`, where the option is unknown.

Shell scripting is the connective tissue of DevOps. Every CI pipeline, container entrypoint, health check, and break-glass runbook step is ultimately a shell command. Writing scripts that are **idempotent**, **fail loudly**, and **handle edge cases** is the difference between automation you trust at 3 a.m. and automation that silently corrupts state.

---

## 1. Concept Overview

The shell (`bash`, `sh`, `zsh`) is both an interactive REPL and a programming language. In DevOps it shows up in three roles:

1. **Glue** — chaining tools (`kubectl … | jq … | xargs …`), wiring CI steps, container `ENTRYPOINT` scripts.
2. **Automation** — provisioning, deployment, backup, and cleanup scripts run by cron, systemd timers, or CI.
3. **Diagnosis** — one-liners that slice logs and `/proc` to answer "what's broken" fast.

The single most important concept is **failure semantics**: by default a shell script keeps running after a command fails, and `$?` (the exit code) of a pipeline is the *last* command's. Production scripts override this with `set -euo pipefail`.

For anything past ~50 lines or needing data structures, JSON, or robust error handling, **Python is the right escalation** — `bash` is for orchestration, not algorithms.

---

## 2. Intuition

> **One-line analogy**: A shell script is an assembly line — each station (command) passes its output to the next; without guardrails, a jammed station lets defective parts roll on undetected to the end.

**Mental model**: A script is a sequence of processes the shell forks and waits on, threaded together by file descriptors (stdin=0, stdout=1, stderr=2) and pipes. Exit code 0 means success; non-zero means failure. The shell's job is to start processes, route their streams, and branch on their exit codes — your job is to make sure a failure anywhere stops the line.

**Why it matters**: A deploy script that doesn't `set -e` will happily run "delete old version" even after "upload new version" failed — taking the service down. Idempotency matters because automation runs repeatedly (retries, cron, re-applied CI): a script must converge to the same end state whether run once or five times.

**Key insight**: Treat scripts like production code — they fail, they're retried, they run unattended. `set -euo pipefail`, quoting, and idempotency are not pedantry; they are the equivalent of input validation and error handling in any other language.

---

## 3. Core Principles

1. **Fail fast and loud.** `set -euo pipefail` turns silent failures into immediate exits.
2. **Quote everything.** `"$var"` prevents word-splitting and globbing disasters (`rm -rf "$dir"/` vs `rm -rf $dir /`).
3. **Be idempotent.** Re-running should not duplicate or break. Check-before-create; use `mkdir -p`, `kubectl apply` (not `create`).
4. **Make output structured and parseable.** Prefer `jq` over `grep|awk|cut` chains for JSON; emit machine-readable status.
5. **Separate orchestration from logic.** Bash orchestrates; complex logic belongs in Python/Go.
6. **Use exit codes as a contract.** 0 = success; document non-zero meanings; `trap` for cleanup.

---

## 4. Types / Architectures / Strategies

| Pattern | Use | Example |
|---------|-----|---------|
| One-liner pipeline | Ad-hoc diagnosis | `kubectl get po -o json \| jq -r '.items[].metadata.name'` |
| Entrypoint script | Container startup (config render, wait-for-deps, exec) | `exec "$@"` at the end |
| Idempotent provisioning | Cloud-init, bootstrap | `command -v docker \|\| install_docker` |
| Wrapper/guard | CI step with retries + cleanup | `trap cleanup EXIT` |
| Escalate to Python | JSON manipulation, API calls, retries with backoff | `boto3`, `requests`, `subprocess` |

### `set` flags decoded

| Flag | Effect |
|------|--------|
| `-e` (errexit) | Exit on any command returning non-zero |
| `-u` (nounset) | Error on use of an unset variable (catches typos) |
| `-o pipefail` | Pipeline returns the **rightmost non-zero** exit code instead of only the last command's |
| `-x` (xtrace) | Print each command before running (debugging) |
| `shopt -s inherit_errexit` | Command substitutions `$(...)` keep `-e` instead of running with it cleared (Bash 4.4+) |
| `IFS=$'\n\t'` | Safer word-splitting (no space-splitting surprises) |

---

## 5. Architecture Diagrams

*A robust container entrypoint script — guardrails go on first, config and dependency checks happen next, then `exec` hands the process off to the app.*

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Start([start]) --> Flags(set -euo pipefail<br/>guardrails ON)
    Flags --> Render(render config from env<br/>via envsubst)
    Render -.-> ConfigFile(config.yaml<br/>in /etc/app)
    Render --> Wait(wait for db<br/>nc -z db 5432)
    Wait -.-> Timeout{"ready within 30s?"}
    Timeout -- "no" --> Fail(exit 1)
    Timeout -- "yes" --> Exec(["exec $@ <br/>app becomes PID 1<br/>and gets SIGTERM"])

    class Start io
    class Flags mathOp
    class Render mathOp
    class ConfigFile base
    class Wait mathOp
    class Timeout mathOp
    class Fail lossN
    class Exec train
```

---

## 6. How It Works — Detailed Mechanics

### A production-grade script skeleton

```bash
#!/usr/bin/env bash
set -euo pipefail
shopt -s inherit_errexit   # Bash 4.4+; $(...) keeps errexit
IFS=$'\n\t'

log()  { printf '%s [%s] %s\n' "$(date -u +%FT%TZ)" "$1" "${*:2}" >&2; }
die()  { log ERROR "$*"; exit 1; }

cleanup() { log INFO "cleaning up"; rm -f "${TMP:-}"; }
trap cleanup EXIT          # runs on any exit (success, error, or signal)

TMP="$(mktemp)"
: "${TARGET_ENV:?TARGET_ENV must be set}"   # fail with message if unset

main() {
  log INFO "deploying to ${TARGET_ENV}"
  kubectl apply -f manifests/ --context "$TARGET_ENV" \
    || die "kubectl apply failed"
  kubectl rollout status deploy/app --context "$TARGET_ENV" --timeout=120s \
    || die "rollout did not complete in 120s"
  log INFO "deploy complete"
}
main "$@"
```

### Why `pipefail` matters

```bash
# WITHOUT pipefail: this "succeeds" because grep's exit is masked by the last command.
curl -s https://api.example.com/health | grep -q '"status":"ok"' | tee /dev/null
echo $?   # 0  even if the health string was absent!

# WITH set -o pipefail: the same pipeline now reports grep's exit 1.
set -o pipefail
curl -s https://api.example.com/health | grep -q '"status":"ok"' | tee /dev/null
echo $?   # 1  -> script with set -e exits here
```

*How `$?` propagates through the same three-stage pipeline with and without `pipefail` — the middle command's failure is invisible until `pipefail` makes the pipeline report it.*

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph WO["without pipefail"]
        C1(curl -s health) --> G1(grep -q pattern<br/>fails, exit 1)
        G1 --> T1(tee /dev/null<br/>exit 0)
        T1 --> R1(["$? = 0<br/>reports success"])
    end

    subgraph WP["with set -o pipefail"]
        C2(curl -s health) --> G2(grep -q pattern<br/>fails, exit 1)
        G2 --> T2(tee /dev/null<br/>exit 0)
        T2 --> R2(["$? = 1<br/>set -e aborts"])
    end

    WO ~~~ WP

    class C1,C2 io
    class G1,G2 lossN
    class T1,T2 mathOp
    class R1 lossN
    class R2 train
```

### Where `set -e` does not apply

`set -e` is not "exit on any failure". The Bash manual lists contexts where a failing command is ignored, and each one has caught production scripts. Every row below was run under Bash 5.3 with `set -euo pipefail`:

| Code | What `-e` does | Why |
|---|---|---|
| `v=$(false; echo cont)` | Continues, `v=cont` | Bash clears `-e` inside command substitution unless `inherit_errexit` (or POSIX mode) is on |
| same, after `shopt -s inherit_errexit` | Exits 1 | The substitution's shell now stops at `false` and the assignment returns its status |
| `v=$(false)` | Exits 1 | A plain assignment returns the status of its last command substitution |
| `local v=$(false)` | Continues, `v` empty | `local` (also `export`, `declare`, `readonly`) returns its own status, 0 |
| `if f; then`, `f \|\| die`, `f && x` | Every command inside `f` ignores `-e` | A function or compound command called in a condition or `&&`/`\|\|` list runs with `-e` suspended for its whole body |
| `k(){ [[ -f x ]] && echo yes; }; k` | Exits 1 at the call | The `&&` list ends the function with status 1, and the call itself is not in a condition |

```bash
# BROKEN: the failure inside deploy is swallowed, and die never runs.
deploy() {
  kubectl apply -f manifests/      # fails...
  echo "applied"                   # ...runs anyway: -e is off for the whole body
}
deploy || die "deploy failed"      # deploy returns echo's 0

# FIX: check each step explicitly inside the function, or call it outside any condition.
deploy() {
  kubectl apply -f manifests/ || return
  echo "applied"
}
deploy || die "deploy failed"

# BROKEN (inside a function): local hides the status; v is empty and the script carries on.
local v=$(aws sts get-caller-identity --query Account --output text)
# FIX: declare, then assign, so the assignment's status reaches -e.
local v
v=$(aws sts get-caller-identity --query Account --output text)
```

<!-- clip die-never-runs-after-a-failed-apply -->

`shopt -s inherit_errexit` fails on Bash 3.2, and under `set -e` that failure ends the script at the `shopt` line on a stock macOS `/bin/bash`. Scripts that must run there either use `#!/usr/bin/env bash` with a Homebrew Bash on `PATH` or write `shopt -s inherit_errexit 2>/dev/null || true`. ShellCheck flags the `local v=$(...)` form as SC2155.

### jq for JSON (don't parse JSON with grep/awk)

```bash
# Get names of pods not in Running phase:
kubectl get pods -o json \
  | jq -r '.items[] | select(.status.phase != "Running") | .metadata.name'

# Build a JSON payload safely (jq handles escaping):
jq -n --arg env "$TARGET_ENV" --argjson replicas 3 \
  '{environment: $env, replicas: $replicas}'
```

### Idempotency in practice

```bash
# NOT idempotent: appends every run, duplicates the line.
echo "export PATH=$PATH:/opt/bin" >> ~/.bashrc

# Idempotent: only add if absent.
grep -qxF 'export PATH=$PATH:/opt/bin' ~/.bashrc \
  || echo 'export PATH=$PATH:/opt/bin' >> ~/.bashrc
```

<!-- clip second-run-changes-nothing-or-appends-again -->

### Retry with exponential backoff

```bash
retry() {
  local max=$1 delay=$2; shift 2
  local n=0
  until "$@"; do
    n=$((n+1))
    [ "$n" -ge "$max" ] && return 1
    sleep "$delay"; delay=$((delay*2))
  done
}
retry 5 2 curl -sf https://api.example.com/ready   # 2s,4s,8s,16s backoff
```

#### Decoding `delay=$((delay*2))`

```
delay_k    = initialDelay x 2^(k-1)              (wait before attempt k+1)
sleeps     = max - 1                             (the last failure returns, it never sleeps)
totalWait  = initialDelay x (2^(max-1) - 1)      (geometric series sum)
```

**Stated plainly.** "Wait twice as long after every failure, so a service that is briefly busy gets retried almost immediately while a service that is genuinely down stops being hammered within a few rounds."

The doubling exists to protect the *callee*, not the caller. A fixed 2-second retry from a hundred script instances is a sustained 50 requests/sec against something already struggling — the classic retry storm that turns a blip into an outage. Exponential growth makes the aggregate load decay on its own.

| Symbol | What it is |
|--------|------------|
| `max` (`$1`) | Total attempts, `5` here — not the number of *retries* |
| `initialDelay` (`$2`) | `2` seconds, the first backoff |
| `n` | Attempts made so far; the loop returns `1` once `n >= max` |
| `2^(k-1)` | The doubling factor after `k` failures |
| `until "$@"` | Runs the command first, sleeps only on failure — a healthy service costs 0 seconds |

**Walk one example.** `retry 5 2 curl ...` against a service that never comes back:

```
  attempt   command   n after   sleeps    cumulative wait
     1       fails       1        2 s          2 s
     2       fails       2        4 s          6 s
     3       fails       3        8 s         14 s
     4       fails       4       16 s         30 s
     5       fails       5      none          30 s   -> n >= max, return 1

  totalWait = 2 x (2^4 - 1) = 2 x 15 = 30 s across 5 attempts.
```

**Why one more attempt costs so much.** The total is exponential in `max`, so raising it feels cheap and is not:

```
  max = 3   ->  2 sleeps,  total wait     6 s
  max = 5   ->  4 sleeps,  total wait    30 s
  max = 7   ->  6 sleeps,  total wait   126 s   (over 2 minutes)
  max = 10  ->  9 sleeps,  total wait 1,022 s   (17 minutes)
```

Going from 5 to 10 attempts is a 2x change in the parameter and a **34x** change in wall-clock time. This is why retry loops need a total-deadline cap alongside the attempt count, and why the `--timeout=120s` on the `kubectl rollout status` above matters: without an outer bound, a backoff loop inside a CI job can silently hold a runner for a quarter of an hour.

One thing this implementation omits deliberately worth naming: there is no **jitter**. Every instance that started together retries at exactly 2s, 4s, 8s, 16s, so a fleet of 100 nodes recovering from the same outage arrives in synchronized waves. Production retry helpers randomize each delay (e.g. `sleep $((RANDOM % delay + 1))`) to spread the herd.

---

## 7. Real-World Examples

- **Container `ENTRYPOINT` scripts** render config from env vars (`envsubst`), wait for dependencies, then `exec "$@"` so the app inherits PID 1 and signals.
- **CI pipeline steps** are shell: GitHub Actions `run:` blocks, GitLab `script:`, Jenkins `sh`. They almost always need `set -euo pipefail`, because the runner's default shell does not give you those flags. See the GitHub Actions `run:` question in section 12 for the exact invocations and why a masked pipeline failure is a common cause of "green but broken" jobs.
- **Cloud bootstrap** via EC2 user-data / cloud-init runs shell to install agents and join a cluster; must be idempotent because re-runs happen.
- **Kubernetes liveness/readiness `exec` probes** are commands (`sh -c 'pg_isready -h localhost'`); their exit code is the health signal.

---

## 8. Tradeoffs

| Decision | Bash | Python | Key factor |
|----------|------|--------|-----------|
| Tool gluing / piping | Excellent | Verbose | Bash wins for short pipelines |
| JSON/YAML manipulation | Painful (needs jq/yq) | Native | Python for structured data |
| Error handling | `set -e` + `trap` (coarse) | `try/except` (precise) | Python for complex flows |
| API calls + retries | `curl` + hand-rolled | `requests`/SDKs | Python for real logic |
| Portability/footprint | Everywhere, no deps | Needs interpreter + libs | Bash for minimal images |
| Readability past 100 lines | Degrades | Holds up | Escalate to Python |

---

## 9. When to Use / When NOT to Use

**Use shell when:** orchestrating CLI tools, writing entrypoints/probes, quick log/`/proc` diagnosis, and minimal-dependency bootstrap scripts.

**Escalate to Python/Go when:** you need data structures, robust error handling, JSON/HTTP work, concurrency, or the script exceeds ~100 lines. "If it has more than two `if`s and a loop over structured data, it wants to be Python."

*The escalation call as a decision tree — the same criteria as the tradeoffs table above, applied in the order that catches most scripts fastest.*

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Start([new automation script]) --> Q1{"gluing CLIs,<br/>short pipeline?"}
    Q1 -- "yes" --> Bash(["stay in bash"])
    Q1 -- "no" --> Q2{"JSON/YAML, HTTP+retries,<br/>or concurrency?"}
    Q2 -- "yes" --> Py(["escalate to Python"])
    Q2 -- "no" --> Q3{"over 100 lines,<br/>2+ ifs over structured data?"}
    Q3 -- "yes" --> Py
    Q3 -- "no" --> Bash

    class Start io
    class Q1 mathOp
    class Q2 mathOp
    class Q3 mathOp
    class Bash train
    class Py frozen
```

---

## 10. Common Pitfalls

**Pitfall 1 — No `set -euo pipefail`; deploy proceeds after a failed build.**

```bash
# BROKEN: build fails, but the script continues and deploys the OLD/empty artifact.
#!/bin/bash
make build              # fails (non-zero) but execution continues
aws s3 cp ./dist s3://releases/ --recursive   # uploads stale/missing files
kubectl rollout restart deploy/app            # ships broken release
```

```bash
# FIX: fail fast.
#!/usr/bin/env bash
set -euo pipefail
make build
aws s3 cp ./dist s3://releases/ --recursive
kubectl rollout restart deploy/app
```

**Pitfall 2 — Unquoted variables cause catastrophic globbing/splitting.**

```bash
DIR=""                          # accidentally empty (set, so set -u does NOT catch it)
rm -rf $DIR/*                   # BROKEN: expands to "rm -rf /*"  -> deletes root
rm -rf "$DIR"/*                 # STILL BROKEN: quoting an empty value still yields "/*"
rm -rf "${DIR:?DIR required}"/* # FIX: :? aborts on unset OR empty, before rm ever runs
```

Quoting is necessary but not sufficient here. `set -u` fires only on an *unset* variable, and
`"$DIR"` with `DIR=""` expands to the empty string, so both unquoted and quoted forms still
glob `/*`. Only `${DIR:?msg}` (or an explicit `[ -n "$DIR" ]` guard) rejects the empty value.

**Pitfall 3 — Parsing structured output with line tools.** `kubectl get … | grep | awk '{print $3}'` breaks the moment column order or spacing changes. Use `-o jsonpath` / `jq` against a stable schema instead.

**Pitfall 4: trusting `set -e` inside functions used as conditions.** A `preflight || die` call runs the whole body of `preflight` with errexit off, so a failed `aws sts get-caller-identity` inside it is ignored and the function returns the status of its last `echo`. FIX: end each critical command in such functions with `|| return`, assign command substitutions on their own line (`local v; v=$(...)`), and enable `shopt -s inherit_errexit` so `$(...)` stops at its first failure.

---

## 11. Technologies & Tools

| Tool | Purpose |
|------|---------|
| `bash` / POSIX `sh` | The shells themselves (sh for minimal images) |
| `jq` | JSON query/transform — essential for API/`kubectl -o json` |
| `yq` | YAML equivalent of jq |
| `sed` / `awk` | Stream editing, column extraction |
| `xargs` | Build command lines from input, parallelism (`-P`) |
| `envsubst` | Render templates from env vars |
| `shellcheck` | Static linter — catches quoting/`set` bugs in CI |
| `shfmt` | Formatter for consistent style |
| Python (`subprocess`, `requests`, SDKs) | Escalation for real logic |

---

## 12. Interview Questions with Answers

**Q: A function called as `deploy || die "failed"` has a failing `kubectl apply` inside it, yet `die` never runs. Why?**
**Short:** A function called in a `||`, `&&` or `if` context runs its whole body with `set -e` suspended, so the failure is ignored and the function returns its last command's 0.
Bash ignores errexit for any command that is part of an `if` test, a `while`/`until` condition, or any element of an `&&`/`||` list except the last, and the manual adds that a function or compound command executed in such a context has `-e` ignored for every command inside it, even if it sets `-e` itself. `kubectl apply` fails, the next `echo "applied"` runs, the function returns 0, and `die` is skipped. Write such functions so they report failure explicitly: `kubectl apply -f manifests/ || return`, or call the function as a plain statement and let `set -e` and an `ERR` trap handle the failure.

**Q: Why does `v=$(curl -fsS "$URL"; echo done)` keep going after curl fails in a `set -e` script, and what does `inherit_errexit` change?**
**Short:** Bash clears `-e` inside command substitution, so the subshell runs on to `echo done`; `shopt -s inherit_errexit` (Bash 4.4+) keeps `-e` there, so `curl` stops it and the assignment fails.
Outside POSIX mode, Bash runs each `$(...)` in a subshell with errexit cleared. A plain `v=$(false)` still stops the script, because an assignment returns the status of its last command substitution, but any later command in the substitution resets that status, so `$(failing; echo done)` succeeds with partial output. `shopt -s inherit_errexit`, available since Bash 4.4 and on by default in POSIX mode, makes the substitution inherit `-e`, so it exits at the failing command and the assignment returns non-zero. Put it right after `set -euo pipefail`; on macOS's Bash 3.2 the `shopt` itself fails, so guard it or require a newer Bash.

**Q: Why does `local account=$(aws sts get-caller-identity ...)` not stop a `set -e` script when AWS credentials are missing?**
**Short:** The line's status is that of `local`, which is 0, not of the command substitution; declare with `local account` first, then assign on its own line so the failure reaches `set -e`.
`local`, `export`, `declare` and `readonly` are builtins whose exit status reports whether the declaration worked. The command substitution inside them runs, fails and leaves `account` empty, but the builtin returns 0 and errexit sees success, so the script continues with an empty account ID and may build an ARN like `arn:aws:iam:::role/deploy`. Splitting the line (`local account` then `account=$(...)`) makes the assignment carry the substitution's status. ShellCheck reports the combined form as SC2155, which is why the lint gate matters even for scripts that already use `set -euo pipefail`.

**Q: What does `set -euo pipefail` do and why is each flag important?**
**Short:** `-e` exits on any failing command, `-u` errors on unset variables, and `pipefail` fails a pipeline if any stage fails — turning silent continuation into immediate failure.

`-e` exits on any non-zero command so failures don't cascade; `-u` errors on unset variables, catching typos like `$DIR` vs `$DIRR`; `-o pipefail` makes a pipeline fail if *any* stage fails, not just the last. Together they convert silent, dangerous continuation into immediate, debuggable failure — the single most important line in any production script.

**Q: Why quote variables, and what breaks without it?**
**Short:** Unquoted `$var` undergoes word-splitting and glob expansion, so `"$var"` must wrap it to preserve a value with spaces or wildcards as one literal token.

Unquoted `$var` undergoes word-splitting (on `IFS`) and glob expansion: a path with spaces becomes multiple arguments, and a value containing `*` or `?` gets expanded against the filesystem. `"$var"` preserves it as a single literal token. The rule: quote unless you specifically want splitting. Quoting alone does not cover the *empty*-value case — `rm -rf "$DIR"/*` with `DIR=""` still expands to `rm -rf /*`, and `set -u` will not save you because the variable is set, just empty; guard those with `"${DIR:?DIR required}"`.

**Q: What makes a script idempotent and why does it matter for automation?**
**Short:** An idempotent script produces the same end state whether run once or N times, which matters because automation like CI and cron retries scripts on failure.

Idempotent = running it N times yields the same end state as running it once. It matters because automation is retried (CI re-runs, cron, failed-then-resumed deploys). Use `mkdir -p`, `kubectl apply` over `create`, check-before-append, and conditional creation. Non-idempotent scripts duplicate resources or fail on the second run.

**Q: When should you stop using bash and switch to Python?**
**Short:** Switch to Python once you need real data structures, JSON/YAML handling, HTTP retries, concurrency, or the script passes roughly 100 lines.

When you need data structures, JSON/YAML manipulation, HTTP calls with retries, concurrency, or precise error handling — or when the script passes ~100 lines. Bash excels at gluing CLIs and short pipelines; beyond that, its lack of real types, error handling, and testing makes Python/Go far safer.

**Q: How do exit codes flow through a pipeline, and how does `pipefail` change it?**
**Short:** Without `pipefail`, `$?` of a pipeline is only the last command's exit code, hiding upstream failures; `pipefail` makes it the rightmost non-zero exit instead.

By default `$?` of `a | b | c` is `c`'s exit code, so a failure in `a` or `b` is hidden. `set -o pipefail` makes the pipeline's exit code the rightmost non-zero one, surfacing upstream failures so `set -e` can act on them.

**Q: What is `trap` used for in production scripts?**
**Short:** `trap 'cmd' SIGNAL` registers a handler so cleanup runs on any exit path or lets an entrypoint forward a shutdown signal to the app it launched.

`trap 'cmd' SIGNAL` registers cleanup/handlers. `trap cleanup EXIT` guarantees temp files are removed and locks released on any exit path; `trap 'graceful_shutdown' TERM INT` lets an entrypoint forward shutdown to the app when the script stays alive and runs the app as a child. After `exec` the shell and its traps are gone, so the app must handle the signal. Traps keep scripts clean under both success and interruption.

**Q: Why `exec "$@"` at the end of a container entrypoint?**
**Short:** `exec "$@"` replaces the shell process with the app so the app becomes PID 1 and receives signals like SIGTERM directly instead of the shell swallowing them.

`exec` replaces the shell process with the app, so the app becomes PID 1 and receives signals (SIGTERM) directly instead of the shell swallowing them. Without `exec`, the shell stays PID 1, doesn't forward signals, and graceful shutdown breaks.

**Q: GitHub Actions `run:` steps — what's a subtle failure mode?**
**Short:** A `run:` step with no `shell:` key runs as `bash -e {0}`, missing both `pipefail` and `-u`, so mid-pipeline failures and typo'd variables go unnoticed.

A `run:` step with no `shell:` key executes as `bash -e {0}`, which gives you `-e` but neither `pipefail` nor `-u` — so a failing stage in the middle of a pipeline is masked by the last stage's exit 0 and the step goes green, and a typo'd variable silently expands to the empty string. Declaring `shell: bash` changes the invocation to `bash --noprofile --norc -eo pipefail {0}`, which adds pipefail but still not `-u`. Put an explicit `set -euo pipefail` at the top of any multi-line `run:` block so the step's failure semantics do not depend on which shell key someone remembered to write.

**Q: How do you parse JSON safely in a shell pipeline?**
**Short:** Use `jq` to parse JSON in a pipeline, since it understands the parsed structure and survives whitespace or ordering changes that break `grep`/`awk`/`cut`.

Use `jq`: `jq -r '.items[].metadata.name'`. It understands JSON structure, handles escaping, and survives whitespace/order changes that break `grep|awk|cut`. For building JSON, `jq -n --arg`/`--argjson` escapes values correctly, avoiding injection from unescaped input.

**Q: What is `shellcheck` and where does it fit?**
**Short:** `shellcheck` is a static analyzer that flags unquoted variables and missing `set` flags, run as a required CI gate to catch these bugs before merge.

`shellcheck` is a static analyzer that flags unquoted variables, missing `set` flags, useless `cat`, and dozens of common bugs. Running it as a required CI gate catches the exact classes of error (quoting, exit-code handling) that cause production incidents, before merge.

**Q: Why can `set -e` combined with `pipefail` abort a script even when `grep` behaves correctly?**
**Short:** `grep` exits 1 on zero matches, a normal outcome, but `set -e` treats that as fatal outside a conditional, killing a script on its best-case result.

`grep` exits with status 1 when it finds zero matches, which is a normal outcome, not a failure, but `set -e` treats that non-zero as fatal. A bare `count=$(grep -c pattern file.log)` run outside any conditional kills the script the moment zero matches is the best-case result, like "no errors found in today's log" — exactly the outcome you wanted to report as success. Inside an `if grep -q pattern file; then` construct this is harmless because the if context suppresses -e's exit-on-error behavior, but a standalone grep, diff, or cmp (all of which use non-zero for a legitimate "no result" case) isn't protected the same way. Guard any command whose "nothing found" case is expected with an explicit `|| true` or an `if`/`case`, and don't rely on `set -e` alone to distinguish "no results" from "broken."

**Q: What happens if a script calls `trap` on EXIT more than once, and how does that bite tmpdir cleanup?**
**Short:** Each `trap ... EXIT` call replaces the previous handler rather than adding to it, so registering it twice silently drops the earlier cleanup and leaks that resource.

Each call to `trap` on EXIT replaces the previous handler instead of adding to it, so only the last-registered cleanup actually runs. A script that runs `trap 'rm -rf "$TMPDIR1"' EXIT` early on and later `trap 'rm -rf "$TMPDIR2"' EXIT` elsewhere silently drops the first handler, so TMPDIR1 leaks on every single run. This is especially common when a script sources helper libraries that each try to register their own EXIT trap, unknowingly clobbering one another with no error or warning. Register exactly one `trap cleanup EXIT` per script, and have that single cleanup function remove every temp file, directory, and lock the script created, tracked in one array.

**Q: Why is `for f in $(ls *.log); do ...` dangerous even though it looks idiomatic?**
**Short:** `for f in $(ls *.log)` word-splits the command substitution's output on whitespace, breaking any filename containing a space into multiple wrong loop items.

The unquoted command substitution word-splits its output on whitespace, so a filename like "March 2024.log" becomes two separate loop items. `for f in $(ls *.log)` first expands the glob, then word-splits the command substitution's output again on IFS, breaking on every space, tab, and newline inside a filename, so "March 2024.log" turns into iterations "March" and "2024.log," neither of which exists on disk. The fix is to let the shell glob directly: `for f in *.log; do ... done` preserves each match as one token because globbing, unlike word-splitting, doesn't split on internal whitespace. Never loop over `ls` output — glob directly for simple cases, or use `find ... -print0` piped to a null-delimited read loop for recursive or complex matching.

**Q: What's a concrete case where a grep-based JSON extraction returns the wrong value that `jq` would get right?**
**Short:** A naive `grep -o` extraction can match the wrong occurrence when a key name is nested at two levels, while `jq` walks the parsed structure and returns the correct field.

A minified JSON payload with the same key name nested at two different levels makes a naive `grep -o` extraction pull the wrong occurrence. Given a payload where `status` appears both at the top level and nested inside a `metadata` object, `grep -o` matches whichever occurrence comes first in the raw text, and reformatting or minifying the JSON silently changes which value that is; `jq -r '.status'` instead walks the parsed structure and always returns the correct top-level field, regardless of nesting, whitespace, or where else that key name appears in the document. This class of bug is especially dangerous because it doesn't error — it returns a plausible-looking but wrong value, and nothing downstream signals a problem. Treat any JSON parsed by regex as a latent correctness bug, not a style nit, and require `jq` or a real parser for anything touching API responses.

**Q: Why should the `retry()` backoff loop add random jitter, not just double the delay each time?**
**Short:** Pure exponential backoff with no jitter makes many clients retry at the exact same instants, recreating the overload; random jitter spreads retries across a window instead.

Pure exponential backoff with no randomness makes many clients retry at the exact same instants, recreating the overload that caused the failures. If 500 clients all failed at once and all back off 2s, 4s, 8s, 16s deterministically, they all retry again at exactly the same wall-clock moments — the classic thundering-herd problem hitting a service that was just starting to recover. Adding jitter, for example sleeping the base delay plus a random amount up to that same delay instead of exactly the delay, spreads those same 500 retries across a window of seconds instead of a single instant. Add jitter by default to any retry loop that calls a shared service rather than a purely local operation — it costs one line and materially reduces cascading-failure risk.

**Q: How do you tune `shellcheck`'s severity in a CI gate versus a developer's local run?**
**Short:** `shellcheck -S warning` fails CI on real bugs like unquoted variables without blocking on pure style nits, while a separate non-blocking job can run at `-S style`.

`shellcheck` classifies findings into four severities — error, warning, info, and style — and the `-S` flag sets the minimum severity that fails the run. A CI gate typically runs `shellcheck -S warning` so it fails the build on real bugs like unquoted-variable warnings without blocking on pure style nits, while a separate, non-blocking job can run at `-S style` for extra polish suggestions. Individual findings can be suppressed inline with a `# shellcheck disable=SC2034` comment directly above the offending line when a warning is a deliberate false positive. Gate CI at `-S warning` or stricter, and require review of any inline disable comment since it silences a real check rather than fixing it.

---

## 13. Best Practices

- Start every script with `#!/usr/bin/env bash`, `set -euo pipefail` and `shopt -s inherit_errexit`.
- Never rely on `set -e` inside a function called from `if`, `&&` or `||`; end its critical commands with `|| return`, and split `local v=$(...)` into a declaration and an assignment.
- Quote all expansions; use `"${var:?msg}"` to require critical inputs.
- Make scripts idempotent; prefer declarative tools (`apply`) over imperative (`create`).
- Use `trap … EXIT` for cleanup; `exec "$@"` in entrypoints.
- Use `jq`/`yq` for structured data; never parse JSON with `grep`.
- Lint with `shellcheck` and format with `shfmt` in CI.
- Log to stderr with timestamps; keep stdout for machine-readable results.
- Escalate to Python past ~100 lines or when logic gets real.

---

## 14. Case Study

### Scenario: A nightly backup script silently produced empty backups for two weeks

A cron job dumps a database to S3 nightly. After a schema migration renamed a credential env var, each backup became an empty archive of about 20 bytes — but the job kept exiting 0, so monitoring stayed green. The gap surfaced only when a restore was attempted.

*The silent-failure cascade: pg_dump's bad-credential failure is masked without `pipefail`, so gzip and `aws s3 cp` happily process and upload an empty stream, and the job still exits 0 — a false green in monitoring.*

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Cron([cron]) --> BackupSh(backup.sh)
    BackupSh --> PgDump(pg_dump<br/>bad creds, empty stdout)
    PgDump -. "no pipefail:<br/>failure masked" .-> Gzip(gzip<br/>empty stream to tiny .gz)
    Gzip --> S3Cp
    S3Cp@{ icon: "logos:aws-s3", form: "square", label: "S3", pos: "b", h: 44 }
    S3Cp --> FalseGreen(["exit 0, monitoring shows success"])

    class Cron req
    class BackupSh mathOp
    class PgDump lossN
    class Gzip mathOp
    class FalseGreen lossN
```

```bash
# BROKEN: pipeline masks pg_dump failure; no size check; no verification.
#!/bin/bash
pg_dump "$DB" | gzip | aws s3 cp - "s3://backups/$(date +%F).sql.gz"
```

<!-- clip failed-dump-uploads-a-green-backup -->

```bash
# FIX: fail fast, verify non-empty, and post-check the object size.
#!/usr/bin/env bash
set -euo pipefail
: "${DB:?DB connection string required}"
KEY="s3://backups/$(date -u +%F).sql.gz"

tmp="$(mktemp)"; trap 'rm -f "$tmp"' EXIT
pg_dump "$DB" | gzip > "$tmp"                       # failure now aborts (pipefail+errexit)

min_bytes=1048576                                   # expect at least 1 MiB
actual=$(stat -c%s "$tmp")
[ "$actual" -ge "$min_bytes" ] || { echo "backup too small: ${actual}B" >&2; exit 1; }

aws s3 cp "$tmp" "$KEY"
remote=$(aws s3api head-object --bucket backups --key "$(basename "$KEY")" --query ContentLength --output text)
[ "$remote" = "$actual" ] || { echo "upload size mismatch" >&2; exit 1; }
echo "backup OK: ${actual} bytes -> $KEY"
```

### Reading `min_bytes=1048576`

```
1048576 = 1024 x 1024 = 2^20 bytes = 1 MiB

  gate:  actual >= min_bytes           -> proceed
         remote == actual              -> upload verified byte-for-byte
```

**What the formula is telling you.** "A real backup of this database is never smaller than a megabyte, so anything under that is proof of failure even when every exit code says success."

The magic number is not arbitrary and it is not a size limit — it is a **liveness assertion** encoded as arithmetic. Exit codes tell you a command ran; a size floor tells you it produced something. The two checks answer different questions, which is why the fix needs both.

| Symbol | What it is |
|--------|------------|
| `1048576` | `2^20`, one mebibyte. Binary MiB, not the decimal 1,000,000-byte MB |
| `actual` | `stat -c%s` — local size of the gzipped dump, in bytes |
| `remote` | `ContentLength` from `head-object`, the size S3 actually stored |
| `actual >= min_bytes` | Catches the empty-dump class of failure |
| `remote = actual` | Catches truncated or interrupted uploads — a different failure entirely |

**Walk one example.** The two weeks of silent failure, scored against each gate:

```
  scenario                    actual bytes   >= 1,048,576?   remote == actual?   verdict
  healthy nightly dump         48,000,000        YES              YES            uploaded
  bad creds, empty stream              20        NO               --             ABORTS
  dump truncated mid-stream       900,000        NO               --             ABORTS
  full dump, upload cut short  48,000,000        YES              NO             ABORTS

  Under the BROKEN script the first three rows exit 0.
```

In rows two and three `pg_dump` exits with an error, so `pipefail` stops the script before the size gate. The gate is the second line of defense, for a dump that exits 0 with too little data.

Row two is the actual incident: gzip of an empty stream produces a valid ~20-byte file, so the artifact exists, the upload succeeds, and monitoring is green — for 14 nights. Note `1 MiB = 1,048,576` bytes is about 1.05x a decimal `1 MB`; the distinction is irrelevant at this threshold but matters the moment someone "rounds" the constant to `1000000` and quietly loosens the gate.

**Outcome:** the new script would have failed on night one with a clear error, paging the team instead of producing 14 useless backups. The lesson: **a backup that is never restore-tested and never size-verified is not a backup.**

**Discussion questions:**
1. `pipefail` stops this incident. Which failures does only the size floor catch? (A dump that exits 0 with too little data, for example of the wrong, empty database.)
2. How would you add a periodic *restore* test to prove backups are usable, not just present?
3. What monitoring signal beyond "exit code 0" should this job emit? (Hint: backup size and age as metrics.)

---

**Cross-references:** [linux_and_os_fundamentals](../linux_and_os_fundamentals/linux_and_os_fundamentals.md) (signals, exec, exit codes), [ci_cd_fundamentals](../ci_cd_fundamentals/ci_cd_fundamentals.md) (scripts as pipeline steps), [`../../python/stdlib_datetime_and_logging`](../../python/stdlib_datetime_and_logging/stdlib_datetime_and_logging.md) (when to escalate to Python — `subprocess`, structured logging).
