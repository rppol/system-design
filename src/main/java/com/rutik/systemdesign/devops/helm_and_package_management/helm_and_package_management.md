# Helm & Package Management

> Phase 2 — Containers & Kubernetes · Difficulty: Intermediate

> **Version anchor (2026-11-25).** **Helm v4.3.2** (2026-11-13) is the current major line; Helm 4 renames `--atomic` to `--rollback-on-failure` and uses server-side apply for releases it creates. Helm 3 shipped its final feature release on 2026-09-09 and gets security fixes only until 2027-02-10 (**v3.22.1**, 2026-10-15, is one of them); after that date no Helm 3 release of any kind ships ([Helm 3 end of life](https://helm.sh/blog/helm-v3-end-of-life)).

Raw Kubernetes YAML doesn't scale: the same Deployment differs across dev/staging/prod, and a real app is a dozen interrelated objects. **Helm** packages them into versioned, templated, parameterized **charts** with release tracking and rollback. **Kustomize** takes the opposite, template-free approach — patch a base with overlays. Knowing both, and when each fits, is core DevOps fluency.

---

## 1. Concept Overview

Two dominant approaches to managing Kubernetes manifests across environments:

**Helm** — a package manager for Kubernetes:
- A **chart** is a versioned bundle of templated manifests (`templates/`) + default values (`values.yaml`) + metadata (`Chart.yaml`).
- `helm install`/`upgrade` renders templates with values and applies them, tracking a **release** (a named, versioned installation) with revision history for **rollback**.
- Charts can depend on subcharts and are distributed via **repositories** (or OCI registries).

**Kustomize** — template-free overlays (built into `kubectl`):
- A **base** holds common manifests; **overlays** apply patches (strategic-merge or JSON6902) per environment.
- No templating language — pure YAML patching, so output is predictable and diffable.

Both solve "one definition, many environments" and "manage many objects as a unit." Helm adds packaging/versioning/rollback; Kustomize adds simplicity and transparency.

---

## 2. Intuition

> **One-line analogy**: Helm is like an installer package (`.deb`/`.msi`) for your app — parameterized, versioned, with an uninstall and a rollback. Kustomize is like applying a diff/patch to a known-good base config — no magic substitution, just "take this YAML and change these specific fields for prod."

**Mental model**: Helm is a *templating + release* engine: values flow into Go templates to produce manifests, and Helm remembers what it installed so it can upgrade or roll back in one command. Kustomize is a *patch* engine: you never template; you declare a base and say "for prod, set replicas to 10 and image to v2" as overlays merged at apply time. Helm trades transparency for power (logic, packaging, sharing); Kustomize trades power for predictability.

**Why it matters**: Configuration drift across environments is a top incident source. A packaging tool gives you one source of truth parameterized per environment, plus the ability to roll back a bad release in one command. Choosing Helm vs Kustomize (or both) shapes how your whole deployment pipeline and GitOps repo are structured.

**Key insight**: Helm's superpower isn't templating — it's the **release**: Helm records each install/upgrade as a revision, so `helm rollback` returns to a previous known-good state in one command. It is not a transaction: Helm patches the objects one after another, so a failure in the middle leaves some of them changed (Pitfall 2). Kustomize has no concept of a release or rollback; that's why GitOps tools (which provide their own revisioning via Git) often pair beautifully with Kustomize, while Helm shines for distributing third-party apps.

---

## 3. Core Principles

1. **One definition, many environments.** Parameterize (Helm values) or patch (Kustomize overlays) per env.
2. **Manage related objects as a unit.** Install/upgrade/delete an app's many manifests together.
3. **Version everything.** Charts have versions; releases have revisions; rollback is first-class (Helm).
4. **Template power vs predictability.** Helm = logic + packaging; Kustomize = transparent patching.
5. **Don't template secrets.** Keep sensitive values out of `values.yaml`; inject via external stores.
6. **Pin and review dependencies.** Subcharts/third-party charts are supply-chain surface.

---

## 4. Types / Architectures / Strategies

### Helm vs Kustomize

| Dimension | Helm | Kustomize |
|-----------|------|-----------|
| Mechanism | Go templating + values | Strategic-merge / JSON patches |
| Logic | Conditionals, loops, functions | None (declarative patches) |
| Packaging/sharing | Charts in repos/OCI | No packaging (just dirs) |
| Release tracking | Yes (revisions, rollback) | No (relies on Git/GitOps) |
| Transparency | Rendered output can surprise | Output = base + patch, predictable |
| Install | `helm` CLI | Built into `kubectl -k` |
| Best for | Distributing apps, third-party software | First-party env overlays, GitOps |

### Chart anatomy

```
mychart/
  Chart.yaml          # name, version, appVersion, dependencies
  values.yaml         # default parameters
  values-prod.yaml    # env override (or -f at install)
  templates/
    deployment.yaml   # Go-templated manifests
    service.yaml
    _helpers.tpl      # reusable template snippets
  charts/             # vendored subcharts (dependencies)
```

---

## 5. Architecture Diagrams

**Helm render + release lifecycle.** Values flow into the Go template engine to produce concrete manifests; `helm upgrade --install` applies them and records a new Release revision, and a failed rollout can be reverted with `helm rollback`.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    V(["values.yaml<br/>+ values-prod.yaml<br/>+ --set image.tag=2.1"]) --> T("Go template engine<br/>renders templates")
    T -->|"concrete manifests"| U("helm upgrade --install")
    U -->|"apply"| C[("Cluster<br/>Release revision N")]
    C --> D{"Bad deploy?"}
    D -->|"yes"| R("helm rollback N-1")
    R -.->|"re-apply N-1"| C
    D -->|"no"| S("Release N stable")

    class V io
    class T,D mathOp
    class U req
    class C base
    class R train
    class S train
```

**Kustomize overlay model.** A base of common manifests merges with a per-environment overlay's patches at apply time — the output is exactly base + patch, so it stays predictable and diffable.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    B(["base/<br/>deployment.yaml (replicas: 1)<br/>service.yaml"]) --> K("kubectl apply -k<br/>overlays/prod")
    O(["overlays/prod/<br/>kustomization.yaml<br/>patches: replicas to 10, image to v2"]) --> K
    K --> F("Final manifests<br/>= base + prod patches")

    class B base
    class O io
    class K mathOp
    class F train
```

---

## 6. How It Works — Detailed Mechanics

### A Helm template (values-driven)

```yaml
# templates/deployment.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: {{ include "mychart.fullname" . }}
spec:
  replicas: {{ .Values.replicaCount }}        # from values.yaml / -f / --set
  template:
    spec:
      containers:
        - name: {{ .Chart.Name }}
          image: "{{ .Values.image.repository }}:{{ .Values.image.tag }}"
          resources:
            {{- toYaml .Values.resources | nindent 12 }}   # inject a values block
          {{- if .Values.env }}
          env:
            {{- range $k, $v := .Values.env }}
            - name: {{ $k }}
              value: {{ $v | quote }}
            {{- end }}
          {{- end }}
```

```yaml
# values.yaml (defaults) ; override per env with -f values-prod.yaml or --set
replicaCount: 1
image: {repository: registry/web, tag: "1.0"}
resources:
  requests: {cpu: 100m, memory: 128Mi}
  limits:   {memory: 256Mi}
```

### Install, upgrade, rollback

```bash
helm upgrade --install web ./mychart -f values-prod.yaml --set image.tag=2.1 --rollback-on-failure
#  --install: install if absent; --rollback-on-failure: revert to the last successful revision
#  if the upgrade fails. It implies --wait=watcher, which blocks until resources are Ready;
#  with --wait omitted entirely Helm only waits on hooks ("hookOnly").
helm history web                 # list revisions
helm rollback web 4              # apply the manifests of revision 4 again, as a new revision
helm diff upgrade web ./mychart  # (plugin) preview changes before applying
```

### Dependencies (subcharts)

```yaml
# Chart.yaml
dependencies:
  - name: postgresql
    version: "16.4.2"                          # exact pin, not a range
    repository: "oci://ghcr.io/myorg/charts"   # OCI registry; classic https:// repos still work
    condition: postgresql.enabled              # toggle via values
```

```bash
helm dependency update     # vendors subcharts into charts/
```

### Kustomize overlay

```yaml
# base/kustomization.yaml
resources: [deployment.yaml, service.yaml]
---
# overlays/prod/kustomization.yaml
resources: [../../base]
replicas: [{name: web, count: 10}]
images: [{name: registry/web, newTag: "2.1"}]
patches:
  - target: {kind: Deployment, name: web}
    patch: |-
      - op: add
        path: /spec/template/spec/containers/0/resources/limits/memory
        value: 1Gi
```

```bash
kubectl apply -k overlays/prod
kubectl kustomize overlays/prod    # render to stdout (inspect before applying)
```

### Kustomize generators: content-hash name suffixes

A plain ConfigMap edit does not restart anything. The Deployment's pod template still names `web-config`, the template did not change, so the Deployment controller sees no reason to roll. Pods that read the ConfigMap as environment variables keep the old values until they restart for some other reason. `configMapGenerator` and `secretGenerator` fix this by building the object from literals or files and appending a hash of its contents to the name.

```yaml
# base/kustomization.yaml
resources: [deployment.yaml]
configMapGenerator:
  - name: web-config
    literals:
      - LOG_LEVEL=info
      - ENABLE_CACHE=true
secretGenerator:
  - name: web-tls
    files: [tls.crt, tls.key]
    type: kubernetes.io/tls
---
# overlays/prod/kustomization.yaml
resources: [../../base]
configMapGenerator:
  - name: web-config
    behavior: merge            # add or override keys in the base's generated ConfigMap
    literals:
      - LOG_LEVEL=warn
```

```bash
kubectl kustomize overlays/prod | grep -E 'name: web-config'
#   name: web-config-<hash>          the ConfigMap, renamed
#   name: web-config-<hash>          the Deployment's envFrom/volume reference, rewritten to match
```

The rollout chain:

1. You change `LOG_LEVEL` in the overlay.
2. The content changes, so the hash changes, so the ConfigMap gets a new name.
3. Kustomize rewrites every reference it knows about (pod `envFrom`, `env.valueFrom`, `volumes`) to the new name.
4. The pod template is now different, so the Deployment starts a normal rolling update.
5. The old ConfigMap stays in the cluster, so the old ReplicaSet can still start pods and `kubectl rollout undo` works.

<!-- clip new-config-hash-rolls-the-pods -->

`behavior` takes `create` (the default), `merge` (add or override keys of a generator with the same name in a base) or `replace` (discard the base's keys). Set `disableNameSuffixHash: true`, per generator under `options` or for all generators under `generatorOptions`, only when something outside Kustomize looks the object up by a fixed name, for example a Helm chart or an operator that reads `web-config` literally. With the suffix off you lose the automatic rollout.

Two limits of the mechanism:

- **Name rewriting covers only fields Kustomize knows.** Built-in workload kinds are covered. A custom resource that names a ConfigMap in its own spec keeps the old, unsuffixed name unless you teach Kustomize the field with a `configurations:` entry (a `nameReference` transformer config). The symptom is a CR pointing at a ConfigMap that does not exist.
- **Old generated objects pile up.** Each edit leaves one more `web-config-<hash>` behind. Argo CD and Flux prune objects that left the rendered set, and plain `kubectl apply` needs `--prune` with a label selector.

### Kustomize `replacements`: copy one field into another

`replacements` copies a value from a field of one resource into fields of other resources. It replaces the deprecated `vars`, which substituted `$(VAR)` strings and only worked in a fixed list of fields. A common use: put the Service name, after `namePrefix` has changed it, into a client's environment variable.

```yaml
# overlays/prod/kustomization.yaml
resources: [../../base]
namePrefix: prod-
replacements:
  - source:
      kind: Service
      name: prod-db              # the name AFTER namePrefix
      fieldPath: metadata.name   # the default when fieldPath is omitted
    targets:
      - select: {kind: Deployment, name: prod-web}
        fieldPaths:
          - spec.template.spec.containers.[name=web].env.[name=DB_HOST].value
```

The base holds a placeholder value (`DB_HOST: placeholder`), so the base still renders as valid YAML on its own.

### Helm hooks

A hook is an ordinary manifest with a `helm.sh/hook` annotation. Helm runs it at a fixed point in the release lifecycle and does not track it as part of the release. The hook points are `pre-install`, `post-install`, `pre-upgrade`, `post-upgrade`, `pre-rollback`, `post-rollback`, `pre-delete`, `post-delete` and `test`.

```yaml
# templates/db-migrate-job.yaml
apiVersion: batch/v1
kind: Job
metadata:
  name: {{ include "mychart.fullname" . }}-migrate
  annotations:
    "helm.sh/hook": pre-upgrade,pre-install
    "helm.sh/hook-weight": "-5"                    # string; lower weights run first
    "helm.sh/hook-delete-policy": before-hook-creation,hook-succeeded
spec:
  backoffLimit: 1
  template:
    spec:
      restartPolicy: Never
      containers:
        - name: migrate
          image: "{{ .Values.image.repository }}:{{ .Values.image.tag }}"
          args: ["migrate", "up"]
          envFrom:
            - secretRef: {name: db-credentials}    # must exist BEFORE the hook runs (Pitfall 4)
```

How Helm runs it:

1. Helm renders all templates, then sorts the hooks for the current lifecycle point by weight in ascending order (ties sort by kind, then name).
2. It creates each hook and, for a Job or Pod, waits until it runs to completion. A failed hook fails the whole `install` or `upgrade`. For other kinds, Helm moves on as soon as the API server accepts the object.
3. Only after the `pre-upgrade` hooks succeed does Helm update the release's normal resources.
4. `hook-delete-policy` decides cleanup: `before-hook-creation` (the default) deletes the previous hook object just before the next run, `hook-succeeded` deletes it after success, and `hook-failed` deletes it after failure. Keep a failed Job around (do not set `hook-failed`) when you need its logs.

Because hook objects are outside the release, `helm uninstall` does not delete them. Use a delete policy, or `ttlSecondsAfterFinished` on the Job.

### `helm test`

A test is a hook with `helm.sh/hook: test`: a Pod or Job whose container exits 0 on success. `helm test <release>` runs the tests against the live release. Add `--logs` to print the test pods' output, which CI needs to explain a failure.

```yaml
# templates/tests/test-connection.yaml
apiVersion: v1
kind: Pod
metadata:
  name: "{{ include "mychart.fullname" . }}-test-connection"
  annotations:
    "helm.sh/hook": test
    "helm.sh/hook-delete-policy": before-hook-creation,hook-succeeded
spec:
  restartPolicy: Never
  containers:
    - name: wget
      image: busybox:1.37
      command: ["wget", "-qO-", "http://{{ include "mychart.fullname" . }}:{{ .Values.service.port }}/healthz"]
```

```bash
helm upgrade --install web ./mychart -f values-ci.yaml --rollback-on-failure --timeout 5m
helm test web --logs --timeout 2m    # exit code is non-zero if any test pod fails
```

`helm test` proves the chart deployed something that answers. It does not replace `helm lint`, schema validation (`values.schema.json`) or `ct install` from chart-testing, which installs and tests every changed chart in a throwaway cluster.

### Chart signing and provenance

Helm's own signing is PGP based. `helm package --sign` writes `mychart-0.1.0.tgz` and `mychart-0.1.0.tgz.prov`. The `.prov` file is a PGP clear-signed document that holds the chart's `Chart.yaml` and the SHA-256 digest of the `.tgz`. A consumer checks it with `helm verify`, or with `--verify` on `install`, `upgrade` and `pull`. If verification fails, Helm aborts before it renders the chart.

```bash
gpg --export-secret-keys > ~/.gnupg/secring.gpg          # Helm signs only from a keyring FILE
helm package --sign --key 'Release Bot' --keyring ~/.gnupg/secring.gpg ./mychart
helm verify mychart-0.1.0.tgz --keyring release-bot.pub.asc
helm push mychart-0.1.0.tgz oci://registry.example.com/charts   # .prov next to the .tgz is pushed too
helm install web oci://registry.example.com/charts/mychart --version 0.1.0 --verify --keyring release-bot.pub.asc
```

`--key` matches a substring of the key's user ID (a name or email), not its fingerprint. In an OCI registry, `helm push` uploads a `.prov` file that sits next to the `.tgz` as an extra manifest layer with media type `application/vnd.cncf.helm.chart.provenance.v1.prov`, so `--verify` works against `oci://` charts as well.

Many teams use Sigstore instead, because an OCI chart is an ordinary OCI artifact. Sign the pushed chart's digest with `cosign sign registry.example.com/charts/mychart@sha256:...` and check it at deploy time with `cosign verify`, or with Flux's `HelmRepository`/`OCIRepository` verification. One signing system then covers images and charts.

### Worked example: release history size

Helm stores each revision as a Secret named `sh.helm.release.v1.<release>.v<N>`. Its payload is base64(gzip(release JSON)), and the JSON holds the rendered manifest, the values and the chart's templates. A Kubernetes Secret is capped at 1 MiB (1,048,576 bytes).

```
Chart: kube-prometheus-stack style, many dashboards and rules
Release JSON, gzip-compressed:            720 KiB
base64 expansion (x 4/3):                 720 x 4/3 = 960 KiB
Secret metadata, labels:                  ~1 KiB
Total:                                    ~961 KiB of a 1,024 KiB cap  -> ~94% used

Add 80 KiB of compressed dashboards:      800 x 4/3 = 1,067 KiB  -> over the cap
Result: upgrade fails, "Too long: must have at most 1048576 bytes"

History in etcd at the default --history-max 10:
10 revisions x ~961 KiB                   ~9.4 MiB for ONE release
```

Two fixes follow from the arithmetic. Move bulky static content (dashboards as JSON) out of the chart into ConfigMaps that a sidecar or operator loads, which shrinks every revision. Keep `--history-max` at a small number such as 5 to 10, never 0 (unlimited). On large fleets, a few hundred releases with unlimited history is a measurable share of the 2 GiB default etcd quota.

### Helm + Kustomize together (and GitOps)

ArgoCD/Flux can render a Helm chart *and* post-process with Kustomize, or use either natively. A common pattern: third-party software via Helm charts, first-party apps via Kustomize overlays, all committed to a GitOps repo (see [gitops_argocd_flux](../gitops_argocd_flux/gitops_argocd_flux.md)).

**Combined GitOps flow.** Both artifact types live in the same Git repo; ArgoCD/Flux renders each and reconciles the live cluster to match, so the Git repo — not `helm history` — becomes the single source of truth for what's running.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    HC(["Helm charts<br/>(third-party)"]) --> GR[("GitOps repo")]
    KO(["Kustomize overlays<br/>(first-party)"]) --> GR
    GR --> AF("ArgoCD / Flux<br/>renders + reconciles")
    AF --> CL[("Cluster")]

    class HC frozen
    class KO io
    class GR base
    class AF mathOp
    class CL train
```

---

## 7. Real-World Examples

- **Vendor and community charts**: installing cert-manager, Envoy Gateway, or Grafana via `helm install` is the standard way to deploy complex third-party software with sane defaults and configurability.
- **kube-prometheus-stack**: a single Helm chart deploying Prometheus, Grafana, Alertmanager, and dozens of CRDs/dashboards — manually managing those manifests would be untenable (see [observability_metrics_prometheus](../observability_metrics_prometheus/observability_metrics_prometheus.md)).
- **ArgoCD + Kustomize for first-party apps**: many teams keep app manifests as Kustomize bases + per-env overlays in Git, letting ArgoCD provide the revisioning/rollback that Helm would otherwise supply.
- **Helm chart museums / OCI registries**: organizations publish internal charts to OCI registries (`helm push`) for reuse across teams (see [artifact_and_registry_management](../artifact_and_registry_management/artifact_and_registry_management.md)).

---

## 8. Tradeoffs

| Decision | Helm | Kustomize | Key factor |
|----------|------|-----------|-----------|
| Templating logic | Powerful (loops/conditionals) | None | Need conditionals vs want predictability |
| Packaging/sharing | First-class (charts/repos) | None | Distributing reusable software |
| Rollback | Built-in (`helm rollback`) | Via Git/GitOps | Do you have GitOps revisioning? |
| Transparency | Rendered output can surprise | Output is base+patch | Auditability |
| Learning curve | Higher (template language) | Lower (plain YAML) | Team familiarity |
| Third-party software | Excellent | Awkward | Source of the manifests |

---

## 9. When to Use / When NOT to Use

**Helm when:** distributing/consuming reusable software (your own or third-party), you need conditionals/loops in manifests, or you want built-in release rollback without GitOps.

**Kustomize when:** managing first-party apps across environments where you value transparency and diffability, especially under GitOps (which supplies revisioning). **Both** is common: Helm for third-party, Kustomize for first-party.

**Avoid:** over-templating Helm charts into unreadable logic; putting secrets in `values.yaml`; using Helm's Tiller-era mental model (Helm is client-only, no Tiller).

**Which tool do I reach for?** The decision collapses to two questions: does the software need packaging or template logic, and does GitOps already provide release revisioning — if not, Helm's built-in rollback earns its place even for first-party apps.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Q1{"Third-party software<br/>or need template logic?"} -->|"yes"| H("Helm")
    Q1 -->|"no"| Q2{"GitOps already<br/>revisions the cluster?"}
    Q2 -->|"no"| H
    Q2 -->|"yes"| K("Kustomize")

    class Q1,Q2 mathOp
    class H frozen
    class K train
```

---

## 10. Common Pitfalls

**Pitfall 1 — Secrets committed in `values.yaml`.**

```yaml
# BROKEN: real credentials in values.yaml, committed to Git -> leaked forever.
database:
  password: "S3cr3tP@ss!"        # in the chart, in Git history
```

```yaml
# FIX: never template secrets. Reference an externally-managed Secret, and inject the
# real value via External Secrets Operator / Vault (see secrets_management).
env:
  - name: DB_PASSWORD
    valueFrom: {secretKeyRef: {name: db-secret, key: password}}   # Secret synced from Vault
```

**Pitfall 2 — `helm upgrade` without `--rollback-on-failure`, leaving a half-applied release.** A failed upgrade (bad image, failing readiness) can leave some objects updated and others not. FIX: `--rollback-on-failure` waits for readiness and auto-rolls-back on failure; preview with `helm diff` first.

**Pitfall 3 — Unpinned chart/subchart versions.** `helm install jetstack/cert-manager` without a version pulls "latest," so the same command yields different results over time and pulls unreviewed changes (supply-chain risk). FIX: pin `--version`, vendor dependencies, and review chart contents.

**Pitfall 4: A `pre-install` migration hook that needs a Secret from the same chart.** The migration Job works on every upgrade in staging, then the first install into a new prod namespace hangs until `--timeout` and fails. `pre-install` hooks run after rendering but before Helm creates any of the release's normal resources, so the `db-credentials` Secret the Job mounts does not exist yet. The pod sits in `CreateContainerConfigError`.

```yaml
# BROKEN: the Job's Secret is a normal release resource -> it does not exist during pre-install.
# templates/db-credentials.yaml   (no hook annotation)
# templates/db-migrate-job.yaml   "helm.sh/hook": pre-install,pre-upgrade  + envFrom db-credentials
```

```yaml
# FIX: make the dependency a hook too, with a LOWER weight, so it exists first.
# templates/db-credentials.yaml
metadata:
  name: db-credentials
  annotations:
    "helm.sh/hook": pre-install,pre-upgrade
    "helm.sh/hook-weight": "-10"                 # runs before the Job at -5
    "helm.sh/hook-delete-policy": before-hook-creation
# Better still: let External Secrets Operator create the Secret outside the chart,
# so neither the hook nor the release owns the credential.
```

<!-- clip hook-waits-for-a-secret-that-comes-later -->

**Pitfall 5: A ConfigMap edit that never reaches the pods.** A team changes `LOG_LEVEL` in a ConfigMap rendered by Helm, `helm upgrade` succeeds, and the pods keep logging at the old level for days. The pods read the value through `envFrom`, and environment variables are fixed at container start. The pod template did not change, so no rollout happened. FIX: in Kustomize, generate the ConfigMap with `configMapGenerator` so the hash suffix changes the template. In Helm, add a checksum annotation to the pod template, `checksum/config: {{ include (print $.Template.BasePath "/configmap.yaml") . | sha256sum }}`, so any config change changes the template and triggers a rolling update.

---

## 11. Technologies & Tools

| Tool | Purpose |
|------|---------|
| Helm 4 | Chart packaging, releases, rollback |
| Kustomize (`kubectl -k`) | Template-free overlays |
| helm-diff (plugin) | Preview upgrade changes |
| helm-secrets / SOPS | Encrypt values for Git |
| chart-testing (ct) | Lint/test charts in CI |
| Artifact Hub | Discover public charts |
| GnuPG / `helm verify` | Sign charts and check `.prov` provenance files |
| cosign | Sign and verify OCI charts by digest |
| ArgoCD / Flux | Render Helm/Kustomize under GitOps |
| OCI registries | Distribute charts (`helm push`) |

---

## 12. Interview Questions with Answers

**Q: What problem does Helm solve over raw `kubectl apply`?**
**Short:** Helm packages many interrelated manifests into a versioned, templated chart with per-environment values, tracked as one named release with one-command upgrade and rollback.
A real app is many interrelated manifests that differ per environment. Helm packages them into a versioned, templated chart with default values you override per environment, manages them as one named release, and provides one-command upgrade and rollback. Raw YAML forces you to copy-paste per-env variants and manually track what's installed — Helm gives you parameterization, packaging, and release lifecycle.

**Q: Helm vs Kustomize: how do they differ fundamentally?**
**Short:** Helm substitutes values into Go templates and tracks releases for rollback, while Kustomize patches a template-free base with overlays, producing predictable base+patch output.
Helm uses Go templating: values are substituted into templates to produce manifests, and it tracks releases for rollback. Kustomize is template-free: you patch a base with overlays (strategic-merge/JSON patches), so the output is base+patch — predictable and diffable, with no logic. Helm offers power and packaging; Kustomize offers transparency and simplicity. They're often combined.

**Q: What is a Helm release and why does it matter?**
**Short:** A release is a named, versioned chart installation whose revisions Helm records, letting `helm rollback` return to a prior known-good state in one command.
A release is a named, versioned instance of a chart installed in the cluster. Each `install`/`upgrade` creates a new revision, and Helm stores the rendered manifests, enabling `helm rollback` to re-apply a prior known-good revision. This release lifecycle — not templating — is Helm's distinguishing capability versus plain manifests or Kustomize.

**Q: How do you safely perform a Helm upgrade?**
**Short:** Run `helm upgrade --install --rollback-on-failure`, which installs if absent and automatically reverts to the last successful revision if the upgrade fails.
Use `helm upgrade --install --rollback-on-failure`: `--install` handles first-time installs, and `--rollback-on-failure` reverts to the last successful revision if the upgrade fails (so a failed upgrade is not left half-applied). It implies `--wait=watcher`, which blocks until resources report Ready; left to itself `--wait` defaults to `hookOnly`, meaning Helm waits only on hook Jobs and returns before your Pods are healthy. Preview changes first with the `helm diff` plugin, pin chart versions, and keep `--timeout` sane so a stuck rollout fails cleanly.

**Q: How do you handle secrets in Helm charts?**
**Short:** Never put secrets in `values.yaml` — reference an externally-managed Secret via `secretKeyRef` and populate it from Vault via External Secrets Operator or SOPS.
Never put secrets in `values.yaml` — it ends up in Git. Reference an externally-managed Kubernetes Secret via `secretKeyRef`, and populate that Secret from an external store (Vault) using the External Secrets Operator, or encrypt values with SOPS/helm-secrets if they must live in Git. The chart should reference secret *names*, not secret *values*.

**Q: Why doesn't editing a ConfigMap restart the pods that use it, and how do you make it roll out?**
**Short:** The pod template still names the same ConfigMap, so nothing changes and no rollout starts; a hash in the name (Kustomize generator) or a checksum annotation (Helm) changes the template.
A Deployment rolls only when its pod template changes, and a ConfigMap edit leaves the template untouched because the template refers to the ConfigMap by name. Environment variables from `envFrom` are fixed at container start, so running pods keep the old values. A mounted volume does update after the kubelet sync delay, but only if the app rereads the file, and never for a `subPath` mount. Kustomize's `configMapGenerator` appends a content hash to the name and rewrites the references, so a value change produces a new name, a new template, and a normal rolling update. The old ConfigMap stays, so a rollback still has its config. In Helm, put `checksum/config: {{ include (print $.Template.BasePath "/configmap.yaml") . | sha256sum }}` in the pod template annotations for the same effect.

**Q: What changed between Helm 2 and Helm 3?**
**Short:** Helm 3 removed the in-cluster Tiller server for client-only operation using kubeconfig RBAC; Helm 4 keeps that, renames `--atomic` to `--rollback-on-failure`, and Helm 3 security fixes end 2027-02-10.
Helm 3 removed Tiller, the in-cluster server component that was a major security concern because it held broad cluster permissions. Helm stays client-only, using your kubeconfig credentials and RBAC, and stores release state as Secrets in the release's namespace. Helm 3 also added OCI registry support and three-way merge for drift handling. Helm 4 is the current major version and keeps all of that while replacing three-way merge with server-side apply for new releases (releases created under Helm 3 stay client-side until you opt in with `--server-side`), reworking plugins onto an optional WebAssembly runtime, and renaming `--atomic` to `--rollback-on-failure` and `--force` to `--force-replace` (the old flags still work but print deprecation warnings). Post-renderers are now plugins, so `--post-renderer` takes a plugin name instead of an executable path; a CI job that pipes output through a script breaks on Helm 4 until that script is wrapped as a plugin. Helm 3 had its final feature release on 2026-09-09 and receives security fixes only until 2027-02-10, so CI images still on Helm 3 need to move before then.

**Q: When would you choose Kustomize over Helm?**
**Short:** Choose Kustomize for first-party apps under GitOps, where transparent base+patch overlays and the GitOps tool's own revisioning make Helm's release feature redundant.
For first-party applications where you want transparent, diffable, logic-free environment overlays — especially under GitOps, where the GitOps tool (ArgoCD/Flux) already provides revisioning and rollback, so Helm's release feature is redundant. Kustomize's predictability (output is exactly base+patch) also eases code review and avoids template surprises.

**Q: How do chart dependencies (subcharts) work?**
**Short:** `Chart.yaml` lists dependencies with versions and an optional `condition` toggle; `helm dependency update` vendors them into `charts/` with their own overridable values.
A chart's `Chart.yaml` lists dependencies (other charts + versions + repos), optionally toggled by `condition`. `helm dependency update` vendors them into `charts/`. On install, subcharts render with their own (overridable) values. This lets an app chart bundle its datastore (e.g., a PostgreSQL subchart) — but pin versions and review subcharts, as they're third-party code in your cluster.

**Q: What's a common Helm anti-pattern?**
**Short:** Over-templating — cramming so much conditional logic into charts that the rendered output becomes unpredictable and hard to review.
Over-templating: cramming so much conditional logic and indirection into templates that the chart becomes unreadable and the rendered output is hard to predict — the opposite of Kustomize's transparency. Other anti-patterns: secrets in values, unpinned dependency versions, and skipping `--rollback-on-failure`. Keep charts as simple as the use case allows; `helm template` to inspect rendered output.

**Q: How do Helm/Kustomize fit into GitOps?**
**Short:** GitOps tools like ArgoCD/Flux natively render Helm charts or Kustomize overlays from Git and reconcile the cluster, making the Git repo the source of truth.
GitOps tools (ArgoCD/Flux) natively render Helm charts or Kustomize overlays from a Git repo and reconcile the cluster to match. A common split: third-party software via Helm charts (values in Git), first-party apps via Kustomize overlays. The Git repo is the source of truth and provides revisioning, so a `git revert` rolls back the change (see [gitops_argocd_flux](../gitops_argocd_flux/gitops_argocd_flux.md)).

**Q: How does Helm resolve values when multiple `-f` files and `--set` flags are given?**
**Short:** Helm merges defaults first, then each `-f` file left-to-right, with `--set`/`--set-string` always winning regardless of position — a deep per-key merge, not file replacement.
Helm merges values with a strict precedence order where later sources always override earlier ones. Defaults come from the chart's own values.yaml, then each `-f` file listed on the command line merges left-to-right so the last `-f` file's keys win over earlier ones, and `--set`/`--set-string` always win over every `-f` file regardless of where they appear on the command line. The merge is per-key (a deep merge), not whole-file replacement, so an override file only needs to specify the keys that actually change. Keep environment-specific overrides in one explicit, last-listed `-f` file such as values-prod.yaml, and reserve `--set` for one-off CLI overrides like image.tag in a CI pipeline, so precedence stays predictable at a glance.

**Q: How do you override a subchart's values from the parent chart, and what does `global:` do?**
**Short:** A parent chart overrides a subchart by nesting values under a key matching the subchart's name, while `global:` is visible to the parent and every subchart at once.
A parent chart overrides a subchart's values by nesting them under a key that matches the subchart's name in the parent's values.yaml. For a postgresql dependency declared in Chart.yaml, setting postgresql.auth.password in the parent's values.yaml flows down into that subchart's own auth.password value without touching the subchart itself. The special global: block sits outside any single subchart's namespace and is visible to the parent chart and every subchart simultaneously, which is the mechanism for values that must stay consistent everywhere, like global.imageRegistry. Use global sparingly for genuinely cross-cutting values only — overusing it turns subchart behavior into action-at-a-distance that's hard to trace back to its source.

**Q: How does `helm upgrade --rollback-on-failure` actually perform its automatic rollback?**
**Short:** Each release revision persists as a Kubernetes Secret, and the flag uses that stored history to revert automatically to the last successful revision within `--timeout`.
Helm stores every release revision as a Kubernetes Secret, and `--rollback-on-failure` uses that stored history to roll back automatically when an upgrade fails. Each revision persists as a Secret holding the rendered manifests for that revision, so when the flag detects a failed upgrade within the `--timeout` window, Helm rolls back to the last successful revision using that stored history — the same mechanism `helm rollback` uses manually. The flag also forces `--wait=watcher`, since Helm has to actually watch the rollout to know it failed. If the failure takes out the release's namespace or its Secrets along with the upgrade, there is nothing left to roll back from. Size `--timeout` to your actual rollout time so a slow-but-healthy startup isn't mistaken for a failure and rolled back prematurely.

**Q: Why doesn't `helm upgrade` update CRDs defined in a chart's `crds/` directory?**
**Short:** Helm installs CRDs from `crds/` only on the initial install and never upgrades or deletes them afterward, since an automatic change could orphan existing custom resources.
Helm installs CRDs from a chart's crds/ directory only once, during the initial helm install, and never upgrades or deletes them afterward. This is a deliberate safety choice: automatically upgrading or deleting a CRD on every release could destroy existing custom resources, since a removed or incompatible CRD field can orphan or corrupt live CRs, so Helm intentionally leaves that step to the operator. In practice a chart bump that changes its CRDs, like kube-prometheus-stack, requires a manual step — running kubectl apply -f against the chart's crds/ directory before helm upgrade. Never assume helm upgrade updated your CRDs; check the chart's release notes for CRD changes and apply them explicitly as a reviewed step in the pipeline.

**Q: When would you use a Helm hook versus a Kubernetes Operator for lifecycle logic?**
**Short:** A Helm hook runs a one-off Job at a specific lifecycle point and finishes, while a Kubernetes Operator continuously reconciles a resource's state indefinitely.
Helm hooks run a one-off Job at a specific point in a release's lifecycle, while a Kubernetes Operator continuously reconciles a resource's state. A hook is declared with an annotation like helm.sh/hook: pre-upgrade plus a hook-weight for ordering, and it runs imperatively once — a database migration before the new version's Pods start, for example — then it's done until the next release event triggers it again. An Operator's reconcile loop runs indefinitely, reacting to spec changes and correcting drift the moment live state diverges from desired state, which a one-shot hook can never do between releases. Reach for a hook when the task is finite and tied to install/upgrade/delete events; reach for an Operator when the resource needs ongoing management beyond any single release.

**Q: What do `helm.sh/hook-weight` and `helm.sh/hook-delete-policy` control?**
**Short:** Weight orders hooks at one lifecycle point (lowest first, as a quoted string), and the delete policy decides when Helm removes the hook object, defaulting to `before-hook-creation`.
For each lifecycle point, Helm sorts the hooks by weight in ascending order, then by kind and name, and runs them one after another. A Job or Pod hook must run to completion before the next starts, and a failed hook fails the release. Weights are integers written as strings (`"-5"`), and the default is 0. The delete policy takes `before-hook-creation` (the default: delete the old object just before the next run), `hook-succeeded` or `hook-failed`, and you can combine them. Hook objects are not part of the release, so `helm uninstall` leaves them behind unless a delete policy or a Job `ttlSecondsAfterFinished` removes them. Avoid `hook-failed` on a migration Job, because the failed Job's logs are the evidence you need.

**Q: Why does a `pre-install` migration hook hang when it mounts a Secret from the same chart?**
**Short:** `pre-install` hooks run before Helm creates the release's normal resources, so the Secret the Job needs does not exist yet on a first install.
Helm renders every template, runs the `pre-install` hooks, and only then creates the normal resources. A Secret or ConfigMap defined as a normal template is therefore missing when the Job starts, the pod stays in `CreateContainerConfigError`, and the install fails at `--timeout`. The bug hides in staging because there the Secret already exists from earlier installs, and `pre-upgrade` finds it. Make the dependency a hook with a lower weight so it is created first, or have External Secrets Operator create it outside the chart. Test every chart with a fresh install into an empty namespace in CI, not only with upgrades.

**Q: How do you sign a Helm chart and verify it before install?**
**Short:** `helm package --sign` writes a PGP-signed `.prov` file with the chart digest, and `helm verify` or `--verify` checks it; OCI charts can also be signed by digest with cosign.
`helm package --sign --key <uid> --keyring <file>` produces the `.tgz` and a `.prov` file, a PGP clear-signed document holding `Chart.yaml` and the SHA-256 of the archive. `helm verify`, or `--verify` on `install`, `upgrade` and `pull`, checks the signature and digest, and Helm aborts before rendering if either is wrong. `helm push` uploads a `.prov` that sits next to the `.tgz` as an extra OCI layer, so `--verify` also works with `oci://` charts. Helm still needs the private key exported to a keyring file, because it does not sign from GnuPG's keybox. Teams that already sign images with Sigstore often sign the chart's OCI digest with `cosign sign` instead, so one verification policy covers images and charts.

**Q: What does `helm test` verify, and what does it not?**
**Short:** It runs Pods or Jobs annotated `helm.sh/hook: test` against the live release and passes if they exit 0; it does not lint, validate values, or test upgrades.
A test is a hook manifest, usually a Pod that calls the Service or runs a client command, and `helm test <release>` creates it and checks its exit code. `--logs` prints the test pods' output, which a CI job needs to report why a test failed. It proves the release answers after deploy. It does not check that templates render cleanly (`helm lint`), that values match a schema (`values.schema.json`), or that an upgrade from the previous version works. `ct install` from chart-testing covers that last part by installing and testing each changed chart in a throwaway cluster.

**Q: What is Kustomize `replacements`, and why did it replace `vars`?**
**Short:** `replacements` copies a value from a field of one resource into chosen fields of others; it replaced `vars`, whose `$(VAR)` substitution worked only in a fixed set of fields.
A replacement names a source (kind, name, `fieldPath`, which defaults to `metadata.name`) and one or more targets, each with a selector and `fieldPaths` such as `spec.template.spec.containers.[name=web].env.[name=DB_HOST].value`. The usual case is a value that only exists after a transform, such as a Service name after `namePrefix`, copied into a client's environment variable. `vars` did string substitution of `$(VAR)` and only in fields Kustomize had listed, so it failed silently elsewhere. `replacements` targets explicit paths and keeps the base valid, since the base holds a plain placeholder value instead of a `$(VAR)` token.

**Q: When should you set `disableNameSuffixHash` on a Kustomize generator?**
**Short:** Only when something outside Kustomize looks the object up by a fixed name, because turning the hash off also turns off the automatic rollout on change.
The content hash is what makes a config change roll the pods, so disabling it gives up that benefit. Disable it when a consumer that Kustomize cannot rewrite needs a stable name: a Helm chart rendered elsewhere, an operator that reads `web-config` literally, or a manually written reference in another repo. For a custom resource you control, prefer to keep the hash and add a `configurations:` `nameReference` entry, so Kustomize rewrites the CR's field too. When you do disable it, add a Helm-style checksum annotation or a manual restart step, or config changes will stop reaching running pods.

**Q: Why can a Helm upgrade of a large chart fail with a 1 MiB error?**
**Short:** Helm stores each revision as a Secret holding base64(gzip(release JSON)), and a Kubernetes Secret is capped at 1 MiB, so a large chart can exceed the cap.
Each revision becomes a Secret named `sh.helm.release.v1.<release>.v<N>` that holds the rendered manifest, the values and the chart templates. After gzip, base64 adds a third, so 800 KiB of compressed release data becomes about 1,067 KiB and the API server rejects it with `Too long: must have at most 1048576 bytes`. Charts with many embedded dashboards or large CRDs hit this. Move bulky static content into separately managed ConfigMaps, and keep `--history-max` small (the default is 10), because every retained revision also sits in etcd.

**Q: Why do GitOps pipelines often render with `helm template` instead of running `helm install`/`upgrade` directly?**
**Short:** ArgoCD renders charts locally like `helm template` and owns the deployed state itself, while Flux's helm-controller drives real `helm install`/`upgrade` actions with genuine Helm release Secrets.
helm template renders manifests locally without contacting the cluster, which is why GitOps pipelines use it to produce plain YAML for diffing and syncing. That description fits ArgoCD's default Helm integration specifically: it renders a chart with its own internal equivalent of helm template and then applies and reconciles that plain output like any other manifest set, so under ArgoCD the GitOps tool itself — not Helm's release/Secret mechanism — owns the deployed state and drift detection. Flux is the contrast case: its helm-controller reconciles a HelmRelease custom resource by driving genuine helm install/upgrade/test/rollback actions through the Helm SDK and creates real Helm release Secrets, so helm list and helm history return meaningful results against a Flux-managed release in a way they never do under ArgoCD's template-and-apply mode. Never run helm upgrade manually against a release that ArgoCD or Flux also reconciles — under ArgoCD it fights the tool's own template-and-apply loop, and under Flux it races the helm-controller's own install/upgrade actions on that same release.

---

## 13. Best Practices

- Use **`helm upgrade --install --rollback-on-failure`**; preview with **`helm diff`**.
- **Pin chart and subchart versions**; review/vendor third-party charts (supply chain).
- **Never put secrets in values**; reference external-managed Secrets (Vault/ESO/SOPS).
- Keep templates **simple and readable**; inspect with `helm template`; lint with `chart-testing`.
- Prefer **Kustomize for first-party apps under GitOps**, **Helm for distributing software**.
- Store charts in an **OCI registry** for internal reuse; version with SemVer.
- **Sign charts** (`.prov` or cosign) and install with `--verify` or a GitOps verification policy.
- Generate config with **`configMapGenerator`** (or a checksum annotation in Helm) so config changes roll the pods.
- Test every chart with a **fresh install into an empty namespace** in CI, so `pre-install` hook ordering bugs show up before prod.
- Use **`--rollback-on-failure`** or GitOps `git revert` as the rollback mechanism — define which is authoritative.
- **Move CI and GitOps tooling to Helm 4 before 2027-02-10**, when Helm 3 security fixes stop; rename `--atomic`/`--force` and convert `--post-renderer` scripts to plugins first.

---

## 14. Case Study

### Scenario: Config drift across environments causes a prod-only outage

A team manages three environments (dev/staging/prod) by maintaining three near-duplicate copies of ~20 YAML files. A new env var added to dev/staging is forgotten in prod's copy; a deploy ships and prod crashes on startup because the var is missing. The duplicated YAML has silently diverged in a dozen places.

**BROKEN: three hand-edited copies drift apart.** The same `ENABLE_CACHE` change reaches dev and staging but is never copied into prod — replica counts, image tags, and limits have also diverged ad hoc across the three trees, and nothing catches it until prod crashloops on deploy.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    CH(["New env var<br/>ENABLE_CACHE added"]) --> DEV("k8s/dev/<br/>20 files, updated")
    CH --> STG("k8s/staging/<br/>20 files, updated")
    CH --> PROD("k8s/prod/<br/>20 files, NOT updated")
    DEV --> DEVOK("Dev: OK")
    STG --> STGOK("Staging: OK")
    PROD --> CRASH("App reads missing var<br/>Prod: crashloop")

    class CH io
    class DEV,STG,DEVOK,STGOK train
    class PROD,CRASH lossN
```

```yaml
# FIX (Kustomize): one base, thin per-env overlays. The env var is defined ONCE in base,
# so it can't be "forgotten" in prod; overlays only express true per-env differences.
# base/kustomization.yaml
resources: [deployment.yaml, service.yaml, configmap.yaml]   # ENABLE_CACHE lives here, once
---
# overlays/prod/kustomization.yaml
resources: [../../base]
replicas: [{name: web, count: 10}]            # prod-only: more replicas
images: [{name: registry/web, newTag: "2.1"}] # prod-only: pinned tag
patches:
  - target: {kind: Deployment, name: web}
    patch: |-
      - op: replace
        path: /spec/template/spec/containers/0/resources/limits/memory
        value: 1Gi                            # prod-only: bigger limit
```

The team committed base + overlays to a GitOps repo; ArgoCD renders `overlays/<env>` and reconciles. Now a shared change (like a new env var) is made once in `base/` and automatically applies to every environment — drift is structurally impossible for shared config, and `kubectl kustomize overlays/prod` shows exactly what prod will get.

**Outcome:** prod-only "forgot to copy the change" outages went to zero; environment diffs shrank from "20 files, unknown drift" to "a 15-line overlay listing only real differences"; reviewers can see at a glance what makes prod different. (A Helm chart with `values-<env>.yaml` would solve the same problem the templating way — the lesson is *one parameterized source of truth*, not three copies.)

**Discussion questions:**
1. Why does duplicating full manifests per environment inevitably drift, and how do overlays/values prevent it structurally?
2. When would Helm's `values-prod.yaml` be a better fit than Kustomize overlays here, and vice versa?
3. How does committing this to GitOps (ArgoCD) change the rollback story versus `helm rollback`?

---

**Cross-references:** [kubernetes_workloads_and_objects](../kubernetes_workloads_and_objects/kubernetes_workloads_and_objects.md) (the manifests being packaged), [gitops_argocd_flux](../gitops_argocd_flux/gitops_argocd_flux.md) (rendering charts/overlays under GitOps), [secrets_management](../secrets_management/secrets_management.md) (keeping secrets out of values), [artifact_and_registry_management](../artifact_and_registry_management/artifact_and_registry_management.md) (chart distribution via OCI).
