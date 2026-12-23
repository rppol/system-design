# Policy as Code and Compliance

> Phase 7 — DevSecOps & Reliability · Difficulty: Advanced

> **Version anchor (2026-11-25).** Current releases: **OPA v1.22.4** (2026-11-12), **Gatekeeper v3.23.1** (2026-08-27), **Kyverno v1.20.0** (2026-11-12), **Conftest v0.71.1** (2026-10-06) and **Checkov 3.4.10** (2026-11-24).

---

## 1. Concept Overview

Policy as Code (PaC) expresses governance rules — "no privileged containers," "every S3 bucket must be encrypted," "images must come from approved registries" — as version-controlled, testable code rather than wiki pages and manual review checklists. The rules execute automatically: at CI time against Terraform plans and Kubernetes manifests, and at admission time against live API-server requests. Compliance frameworks (SOC2, PCI-DSS, HIPAA, CIS benchmarks) define *what* must be true; policy as code makes those requirements *continuously enforced and auditable* instead of a once-a-year point-in-time assessment.

The dominant engine is the Open Policy Agent (OPA) with its Rego language, which evaluates JSON input against declarative rules. On Kubernetes, two enforcement layers wrap OPA-style policy: **Gatekeeper** (OPA-based, ConstraintTemplate + Constraint CRDs) and **Kyverno** (Kubernetes-native YAML policies that validate, mutate, and generate resources). For pipeline-time checks on IaC and configuration files, **Conftest** runs Rego against any structured file before it ever reaches a cluster.

This module covers writing and testing Rego, the Gatekeeper and Kyverno enforcement models, Conftest in CI, mapping policies to the CIS Kubernetes Benchmark (~120 controls) and to SOC2/PCI-DSS/HIPAA controls, the admission-time vs CI-time tradeoff, and the human side: exceptions, waivers, and policy testing. It builds on the pod-security controls in [kubernetes_security](../kubernetes_security/kubernetes_security.md) and the IaC workflows in [infrastructure_as_code_terraform](../infrastructure_as_code_terraform/infrastructure_as_code_terraform.md).

Model risk controls, approvals, and audit evidence for AI systems are covered in [AI Governance and Model Risk Operations](../../mlops/ai_governance_and_model_risk_operations/ai_governance_and_model_risk_operations.md).

---

## 2. Intuition

> **One-line analogy**: Policy as code is a building inspector who is also a robot — every blueprint and every doorway is checked against the exact same written code, automatically, with no "the inspector was in a good mood today."

**Mental model**: A policy is a pure function: given the JSON of a resource, it returns either silence (allowed) or a deny message (violation). The same function runs in CI against a Terraform plan and at the cluster door against a live request, so the rule is enforced identically wherever the resource tries to enter.

**Why it matters**: Manual compliance review is slow, inconsistent, and only samples a point in time; an auditor checks 30 configs and signs off, while the other 3,000 drift unchecked. Policy as code evaluates 100% of resources on every change, turning compliance from a periodic event into a continuous property and producing an audit trail for free.

**Key insight**: **A policy that only runs at CI time can be bypassed; a policy that only runs at admission time gives no early feedback.** Mature platforms run the same rules in both places — Conftest in the pipeline for fast developer feedback, Gatekeeper or Kyverno at the cluster as the non-bypassable backstop.

---

## 3. Core Principles

- **Declarative over imperative.** Express *what* must be true, not *how* to check it. Rego rules describe the forbidden state; the engine handles evaluation, so policies read like specifications.
- **Same policy, multiple gates.** Run identical logic in CI (Conftest) and at admission (Gatekeeper/Kyverno). CI gives fast feedback; admission is the enforcement that cannot be skipped by editing the pipeline.
- **Default deny for high-risk, default allow with exceptions for the rest.** Privileged containers default deny; everything-else evolves from audit mode to enforcement once the violation backlog is cleared.
- **Policies are code: test them.** Every rule ships with unit tests covering an allowed input and a denied input. An untested policy is a guess about what it rejects.
- **Exceptions are explicit and expiring.** Waivers live in version control with an owner and an expiry date, not as a forgotten `--skip` flag.
- **Map every policy to a control.** Tie each rule to a CIS/SOC2/PCI line item so auditors and engineers share one vocabulary and you can prove coverage.
- **Mutate to make compliance the default.** The cheapest way to pass a validate rule is to inject the secure value automatically. A Kyverno mutate that adds `seccompProfile: RuntimeDefault` means developers never have to think about it, and the validate rule rarely fires.
- **Observe before you enforce.** Every new rule starts in audit/dryrun. The violation count is data; only after it reaches zero (fixes or waivers) do you flip to deny, so enforcement never breaks pre-existing workloads.

---

## 4. Types / Architectures / Strategies

**Enforcement points:**

| Point | Tool | When | Bypassable? |
|-------|------|------|-------------|
| Pre-commit / CI | Conftest, Checkov | Before merge | Yes (edit pipeline) |
| Admission webhook | Gatekeeper, Kyverno | At API-server request | No (cluster-enforced) |
| Manifest-loaded admission | `staticManifestsDir` policy files on the control-plane host (Kubernetes 1.37 beta) | At API-server request, from startup | Not through the API; only by editing host files (see [kubernetes_security](../kubernetes_security/kubernetes_security.md)) |
| Audit / background | Gatekeeper audit, kube-bench | Periodic scan of live state | N/A (reporting) |

```mermaid
quadrantChart
    title Enforcement point tradeoff space
    x-axis Bypassable --> Non-bypassable
    y-axis Slow feedback --> Fast feedback
    quadrant-1 Ideal, rarely achievable
    quadrant-2 Developer guardrail
    quadrant-3 Weakest control
    quadrant-4 Last backstop
    "Conftest (CI)": [0.15, 0.88]
    "Gatekeeper / Kyverno (Admission)": [0.85, 0.42]
    "Audit / kube-bench (Background)": [0.72, 0.31]
```

Conftest sits top-left — seconds-fast PR feedback that is bypassable by editing the pipeline; the admission webhook sits bottom-right — non-bypassable but adding roughly 5-50ms per request and firing only after merge; the periodic audit is slowest of all yet still closes the drift gap, which is why mature platforms combine more than one gate instead of relying on a single point in this space.

**Gatekeeper model:** A `ConstraintTemplate` defines reusable Rego with parameters; a `Constraint` instantiates it with concrete values and a scope. This two-layer design lets one template (e.g., "allowed registries") be reused across many constraints.

**Kyverno model:** Policies are plain YAML with three capabilities:
- **validate** — reject resources that violate a pattern (e.g., require `runAsNonRoot: true`).
- **mutate** — inject defaults (e.g., add `seccompProfile: RuntimeDefault` if missing).
- **generate** — create dependent resources (e.g., a default NetworkPolicy per new namespace).

**Compliance mapping strategy:** Maintain a matrix linking each policy to framework controls.

| Policy | CIS K8s | SOC2 | PCI-DSS | HIPAA |
|--------|---------|------|---------|-------|
| No privileged containers | 5.2.2 | CC6.1 | 2.2 | §164.312(a) |
| Image from approved registry | 5.5.1 | CC6.8 | 6.3 | §164.312(c) |
| Secret encryption at rest | 1.2.27, 1.2.28 | CC6.7 | 3.4 | §164.312(a)(2)(iv) |
| Audit logging enabled | 3.2.1 | CC7.2 | 10.2 | §164.312(b) |
| Owner/cost-centre tag on every resource | — | — | — | — |

```mermaid
stateDiagram-v2
    state "New Rule" as New
    state "Audit / Dryrun" as Dryrun
    state "Enforced (Deny)" as Enforced

    [*] --> New
    New --> Dryrun: opa test passes
    Dryrun --> Dryrun: violation found, fix or waive
    Dryrun --> Enforced: violations near zero
    Enforced --> Dryrun: backlog reappears
    Enforced --> [*]
```

Every policy is authored and unit-tested, then rolled out in Audit/Dryrun where it loops until the violation backlog clears — the Section 14 case study's 2-week dryrun surfaced 23 privileged pods and 11 public-registry images to fix or waive — before flipping to Enforced, after which a violating request is rejected at the API server in about 12ms.

---

## 5. Architecture Diagrams

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    dev(["Developer<br/>edits manifest / *.tf"]) --> conftest{"Conftest<br/>Rego vs files"}
    conftest -->|"deny"| ciReject(["privileged pod<br/>rejected"])
    conftest -->|"pass"| merged(["merge"]) --> kubectl["kubectl apply"] --> webhook{"Admission webhook<br/>Gatekeeper / Kyverno"}
    webhook -->|"ADMIT"| etcd[("etcd")]
    webhook -->|"DENY"| reject403(["403 to user"])
    etcd -.->|"every 60s"| audit["Gatekeeper audit<br/>scans objects"]
    audit -.-> violations(["violations in<br/>Constraint status"])

    class dev io
    class conftest,webhook mathOp
    class ciReject,reject403 lossN
    class merged,kubectl req
    class etcd base
    class audit,violations frozen
```

Two enforcement gates run the same intent: Conftest gives fast, bypassable feedback in CI before merge, while the Gatekeeper/Kyverno admission webhook evaluates every `kubectl apply` at the API server and cannot be skipped; Gatekeeper's background audit separately re-scans etcd every 60 seconds and records drift in the Constraint's status.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    template(["ConstraintTemplate<br/>Rego + param schema"]) -->|"reused by"| constraintA["Constraint A<br/>allowedRepos: myrepo/<br/>scope: ns=prod"]
    template -->|"reused by"| constraintB["Constraint B<br/>allowedRepos: test/<br/>scope: ns=dev"]

    class template base
    class constraintA train
    class constraintB req
```

One `ConstraintTemplate` — the reusable Rego plus its parameter schema — is instantiated by multiple `Constraint` objects that each supply their own `allowedRepos` list and namespace scope; here prod and dev enforce different registry allow-lists from the same underlying rule.

---

## 6. How It Works — Detailed Mechanics

**Rego basics.** A Rego policy receives `input` (the resource JSON) and accumulates `violation` or `deny` messages. A non-empty result set means rejected. Here is a Gatekeeper-style rule denying privileged containers:

```rego
package k8sprivileged

# A file is the object itself; an admission review holds it one level down.
resource := input.review.object if input.review else := input

# A Pod holds its containers in spec, a Deployment in spec.template.spec.
pod := resource.spec.template.spec if resource.spec.template else := resource.spec

containers contains c if {
  some field in ["containers", "initContainers", "ephemeralContainers"]
  c := pod[field][_]
}

violation contains {"msg": msg} if {
  c := containers[_]
  c.securityContext.privileged == true
  msg := sprintf("privileged container not allowed: %v", [c.name])
}
```

The two helper rules let one policy serve both gates. A rule that reads only `input.review.object.spec.containers` finds nothing in a Deployment file and lets every init container through. A CronJob holds its Pod in `spec.jobTemplate.spec.template.spec`, so it needs one more branch in `pod`. Without that branch, its file passes unchecked.

The `contains` and `if` keywords are mandatory in Rego v1, the syntax OPA and Conftest evaluate by default. Gatekeeper still parses ConstraintTemplates as Rego v0 unless the template opts in with `source.version: "v1"`, shown below — so a policy copied between the two gates needs the opt-in to keep one dialect everywhere.

**Read it like this.** "Build the set of all reasons to reject this object; if that set is non-empty, reject it."

Rego rules of this shape are not functions returning true or false — they are *set comprehensions*. The rule body is a filter, and every combination of variable bindings that satisfies every line contributes one element to the set.

```
violation contains msg if { line1; line2; line3 }

  read as:  msg is IN the violation set  IF  line1 AND line2 AND line3 all hold
  the [_]:  "for SOME element of this array" -- one set entry per element that matches
  verdict:  count(violation) == 0  ->  admit        count(violation) > 0  ->  deny
```

| Symbol | What it is |
|--------|------------|
| `violation contains ...` | A partial set rule — each satisfying binding adds one element, not a boolean |
| `input` | The JSON handed to OPA: the admission review, manifest, or Terraform plan |
| `[_]` | Anonymous iteration variable — "try every element of this array in turn" |
| `;` / newline | Implicit AND between conditions inside a rule body |
| `count(violation)` | Number of distinct violations found; zero means the object is admitted |
| `sprintf` | Builds the human-readable message that becomes the set element |

**Walk one example.** The privileged-container rule above, against a 3-container Pod:

```
   container      privileged?      matches rule body?      contributes to set?
     nginx           false                 no                     no
     sidecar          true                yes                    yes  -> 1 msg
     istio           absent                no                     no

   count(violation) = 1   ->   non-empty   ->   Pod REJECTED
```

Now the same rule against a Pod where all three are unprivileged: no binding satisfies the body, the set stays empty, `count(violation) = 0`, and the Pod is admitted. That is precisely what the two `opa test` cases below assert — `== 1` for the privileged fixture, `== 0` for the clean one.

The `[_]` is where the safety comes from. Written with `containers[0]` instead, the rule would only inspect the first container and a privileged container in second position would sail through — which is exactly the "a Rego typo can silently allow everything" pitfall in section 10. An empty set is indistinguishable from a policy that never fired, so a rule that matches nothing and a rule that is broken look identical in production. Only the test suite tells them apart.

<!-- clip rule-that-checks-nothing-stays-green -->

**Conftest in CI.** Conftest runs the same Rego against files. Point it at a Kubernetes manifest or a `terraform show -json` plan:

```bash
conftest test deployment.yaml --policy ./policies --all-namespaces
# FAIL - deployment.yaml - k8sprivileged - privileged container not allowed: nginx
# exit code 1 fails the pipeline
```

Conftest reads only the Rego package `main` by default. Without `--all-namespaces` the rule in `k8sprivileged` never runs, and the test passes.

**Gatekeeper deployment.** The ConstraintTemplate registers the Rego; the Constraint scopes and parameterizes it.

```yaml
apiVersion: templates.gatekeeper.sh/v1
kind: ConstraintTemplate
metadata:
  name: k8sallowedrepos
spec:
  crd:
    spec:
      names: { kind: K8sAllowedRepos }
      validation:
        openAPIV3Schema:
          type: object
          properties:
            repos: { type: array, items: { type: string } }
  targets:
    - target: admission.k8s.gatekeeper.sh
      code:
        - engine: Rego
          source:
            version: "v1"      # opt in to Rego v1; Gatekeeper parses v0 without this
            rego: |
              package k8sallowedrepos
              violation contains {"msg": msg} if {
                some field in ["containers", "initContainers", "ephemeralContainers"]
                image := input.review.object.spec[field][_].image
                not startswith_any(image, input.parameters.repos)
                msg := sprintf("image %v not from an approved registry", [image])
              }
              startswith_any(s, prefixes) if { startswith(s, prefixes[_]) }
---
apiVersion: constraints.gatekeeper.sh/v1beta1
kind: K8sAllowedRepos
metadata:
  name: prod-approved-repos
spec:
  enforcementAction: deny      # or 'dryrun' / 'warn' during rollout
  match:
    kinds: [{ apiGroups: [""], kinds: ["Pod"] }]
    namespaces: ["prod"]
  parameters:
    repos: ["myrepo/", "registry.internal/"]
```

**Gatekeeper audit** runs every 60 seconds by default (`--audit-interval=60`), re-evaluating existing objects and recording violations in the Constraint's `status.violations` so you find pre-existing non-compliance without blocking it.

**In plain terms.** "Admission checks a change once, at the moment it happens; audit re-checks everything that already exists, on a fixed clock."

```
worst-case detection delay = audit-interval           (drift appeared just after a pass)
average detection delay    = audit-interval / 2
audit passes over a window = window seconds / audit-interval
admission overhead per API write = one webhook round trip (~5-50 ms)
```

| Symbol | What it is |
|--------|------------|
| `audit-interval` | Seconds between full re-evaluations of existing objects; default 60 |
| `status.violations` | Where audit records what it found — the evidence trail, not a block |
| `enforcementAction` | `dryrun` records only; `deny` rejects at admission. Audit runs under both |
| admission latency | Per-write cost of the webhook call, paid on every matching CREATE/UPDATE |

**Walk one example.** The section 14 rollout: a 2-week dryrun at the default interval.

```
   audit passes   =  14 days x 24 h x 60 min  =  20,160 evaluations of the whole cluster
   worst detection delay                      =      60 s
   mean detection delay                       =      30 s
   backlog surfaced   23 privileged pods + 11 public-registry images  =  34 violations
```

Twenty thousand passes over two weeks is the point: audit is not a scan you schedule, it is a loop that keeps running, so a violation introduced on day 9 shows up within a minute rather than waiting for the next quarterly sweep. That continuity is what turns "point-in-time snapshot" into the continuous evidence section 9 requires.

**Walk the admission cost.** Now the other side — what enforcement charges you per write, using the ~12 ms measured in section 14 and the 5-50 ms band from section 8:

```
   per admission call                     5 ms  ..  12 ms  ..  50 ms
   a Deployment rollout of 50 pods      250 ms  .. 600 ms  ..  2500 ms added
```

Sub-second on a 50-pod rollout is why admission enforcement is affordable. The number that actually matters is not this one, though: it is the failure mode. At `failurePolicy: Fail`, a webhook that stops responding does not add 50 ms — it rejects 100% of matching writes, including the writes that would restart the webhook. That asymmetry, not the latency, is why section 10 insists on excluding `kube-system` and `gatekeeper-system` from the selector.

**Kyverno mutate example** — inject a secure default so developers do not have to:

```yaml
apiVersion: policies.kyverno.io/v1
kind: MutatingPolicy
metadata: { name: add-seccomp }
spec:
  matchConstraints:
    resourceRules:
      - apiGroups: [""]
        apiVersions: [v1]
        operations: [CREATE, UPDATE]
        resources: [pods]
  matchConditions:             # leave a Pod alone that sets its own profile
    - name: no-profile-yet
      expression: >-
        !has(object.spec.securityContext) ||
        !has(object.spec.securityContext.seccompProfile)
  mutations:
    - patchType: ApplyConfiguration
      applyConfiguration:
        expression: >-
          Object{ spec: Object.spec{
            securityContext: Object.spec.securityContext{
              seccompProfile: Object.spec.securityContext.seccompProfile{
                type: "RuntimeDefault" } } } }
```

Kyverno 1.17 shipped the CEL policy types at GA, splitting a ClusterPolicy's rule kinds
into separate types under `policies.kyverno.io/v1`: `ValidatingPolicy`, `MutatingPolicy`,
`GeneratingPolicy`, `ImageValidatingPolicy` and `DeletingPolicy`. **Kyverno 1.20
(2026-11-12) does not run `kyverno.io/v1` `ClusterPolicy` and `Policy` objects.** They stay
in the cluster and you can read, export and delete them, but they enforce nothing. Kyverno
1.19 is the last release that runs them, so move every policy to the CEL types before you
upgrade to 1.20. A mutation is a CEL `ApplyConfiguration` expression rather than a
strategic-merge patch — more verbose, but one expression language across every policy
type instead of a per-rule DSL.

**Policy testing.** OPA ships a test runner; a policy without tests is unverified.

```rego
package k8sprivileged
test_denies_privileged if {
  count(violation) == 1 with input as {"review": {"object": {"spec":
    {"containers": [{"name": "x", "securityContext": {"privileged": true}}]}}}}
}
test_allows_unprivileged if {
  count(violation) == 0 with input as {"review": {"object": {"spec":
    {"containers": [{"name": "x", "securityContext": {"privileged": false}}]}}}}
}
```

```bash
opa test . -v   # PASS: 2/2
```

**Conftest against a Terraform plan** is the IaC-time gate. Render the plan to JSON, then assert on it before apply:

```bash
terraform plan -out=tf.plan && terraform show -json tf.plan > plan.json
conftest test plan.json --policy ./policies/terraform --all-namespaces
# FAIL - plan.json - terraform.sg - security group sg-web allows 0.0.0.0/0 on port 22
```

```rego
package terraform.sg
deny contains msg if {
  r := input.resource_changes[_]
  r.type == "aws_security_group_rule"
  r.change.after.cidr_blocks[_] == "0.0.0.0/0"
  r.change.after.to_port == 22
  msg := sprintf("security group %v allows 0.0.0.0/0 on port 22", [r.name])
}
```

These admission policies complement the Pod Security Standards covered in [kubernetes_security](../kubernetes_security/kubernetes_security.md); the Conftest-against-Terraform pattern above extends the IaC workflow in [infrastructure_as_code_terraform](../infrastructure_as_code_terraform/infrastructure_as_code_terraform.md).

---

## 7. Real-World Examples

- **Capital One** open-sourced its Cloud Custodian usage and uses OPA-style policy to enforce encryption and tagging across thousands of AWS accounts continuously rather than via quarterly audits.
- **CNCF projects** standardized on Gatekeeper and Kyverno as the two admission engines — Kyverno graduated in March 2026, and Gatekeeper ships under the graduated Open Policy Agent project; many regulated enterprises run both in audit mode before enforcement.
- **Netflix** built policy gates into its CI/CD (Spinnaker) so a non-compliant deployment is stopped before it reaches a cluster, shifting compliance left.
- **PCI-DSS audited fintechs** use Conftest to assert "no security group allows 0.0.0.0/0 on port 22" against the Terraform plan, blocking the change at PR time and producing the evidence the QSA needs.
- **kube-bench** (Aqua) automates the full CIS Kubernetes Benchmark (~120 controls) as a Job, outputting pass/fail per control for SOC2 evidence collection.

---

## 8. Tradeoffs

| Dimension | CI-time policy (Conftest) | Admission-time policy (Gatekeeper/Kyverno) |
|-----------|---------------------------|--------------------------------------------|
| Feedback speed | Fast — at PR, in seconds | At deploy, after merge |
| Bypassable | Yes — edit the pipeline | No — enforced by API server |
| Covers drift / kubectl apply | No | Yes — every request is checked |
| Latency impact | None on cluster | ~5-50ms added per admission call |
| Failure blast radius | Blocks a merge | Webhook down can block ALL writes (failurePolicy) |
| Best role | Developer guardrail | Non-bypassable backstop |

A key admission-specific risk: a `failurePolicy: Fail` webhook that becomes unavailable can block all matching API writes cluster-wide, so scope `namespaceSelector` tightly and monitor webhook health. Gatekeeper vs Kyverno: Gatekeeper offers full Rego expressiveness for complex logic, while Kyverno's YAML is easier for teams without Rego skills and can also generate resources. Both can mutate a request: Kyverno with a `MutatingPolicy`, Gatekeeper with mutators such as `Assign`.

---

## 9. When to Use / When NOT to Use

**Use policy as code when:**
- You operate multi-tenant or regulated clusters where consistent enforcement matters more than per-team flexibility.
- You must produce continuous compliance evidence for SOC2, PCI-DSS, or HIPAA rather than point-in-time snapshots.
- Misconfigurations (public buckets, privileged pods, open security groups) are a recurring incident source.
- You have enough resource volume that manual review cannot scale.

**Use lighter controls when:**
- A single small team owns one cluster and informal review is genuinely sufficient.
- The overhead of maintaining and testing policies exceeds the risk they mitigate for a non-production sandbox.

**Do NOT** deploy admission webhooks in `enforce`/`Fail` mode before running them in audit/dryrun long enough to clear the existing violation backlog — flipping straight to enforce will block legitimate, pre-existing workloads and can freeze the cluster.

---

## 10. Common Pitfalls

- **Enforce before audit.** Turning on `deny` while hundreds of non-compliant objects exist breaks deploys and erodes trust in the platform.
- **Untested policies.** A Rego typo can silently allow everything; without `opa test` you ship a policy that enforces nothing.
- **`failurePolicy: Fail` with broad scope.** If the webhook pod crashes, every matching create/update is rejected — including the pods that would heal the webhook.
- **Waivers as permanent exceptions.** A skip annotation with no expiry becomes a forever hole; track exceptions in version control with owners and dates.

<!-- clip dead-webhook-blocks-every-write -->

**BROKEN → FIX: a webhook that blocks the entire cluster when it fails.**

```yaml
# BROKEN: fail-closed webhook matching ALL namespaces, no health exclusion
apiVersion: admissionregistration.k8s.io/v1
kind: ValidatingWebhookConfiguration
metadata: { name: policy-webhook }
webhooks:
  - name: validate.policy.io
    failurePolicy: Fail          # any webhook outage = cluster-wide write block
    namespaceSelector: {}        # matches kube-system, gatekeeper itself, everything
    rules:
      - apiGroups: ["*"]
        apiVersions: ["*"]
        operations: ["CREATE", "UPDATE"]
        resources: ["*"]
```

```yaml
# FIX: exclude control-plane namespaces and narrow the scope
apiVersion: admissionregistration.k8s.io/v1
kind: ValidatingWebhookConfiguration
metadata: { name: policy-webhook }
webhooks:
  - name: validate.policy.io
    failurePolicy: Fail
    namespaceSelector:
      matchExpressions:
        - key: kubernetes.io/metadata.name
          operator: NotIn
          values: ["kube-system", "gatekeeper-system", "kyverno"]
    rules:
      - apiGroups: [""]
        apiVersions: ["v1"]
        operations: ["CREATE", "UPDATE"]
        resources: ["pods"]      # scope to what the policy actually evaluates
```

The fix prevents a webhook outage from blocking the very system namespaces that run the webhook, and limits evaluation to the resources the policy targets, shrinking the blast radius.

---

## 11. Technologies & Tools

| Tool | Layer | Language | Capabilities | Best for |
|------|-------|----------|--------------|----------|
| OPA / Rego | Engine | Rego | Generic decision API | Cross-domain policy, complex logic |
| Gatekeeper | K8s admission | Rego (templates) | validate, mutate, audit | Rego-fluent teams, OPA reuse |
| Kyverno | K8s admission | YAML | validate, mutate, generate | Teams avoiding Rego, defaults injection |
| Conftest | CI / files | Rego | validate any structured file | Terraform/K8s/Dockerfile in pipeline |
| Checkov | CI / IaC | Python rules | IaC misconfig scan, 1000+ built-ins | Fast out-of-box Terraform coverage |
| Trivy (`trivy config`) | CI / IaC | Built-in rules | IaC, Dockerfile, Helm, K8s scan; absorbed the tfsec rule set | One scanner across IaC and images |
| kube-bench | Audit | Go | CIS benchmark (~120 controls) | SOC2 evidence, node hardening checks |

---

## 12. Interview Questions with Answers

**Q: What is policy as code and how does it differ from a compliance checklist?**
**Short:** Policy as code runs version-controlled rules automatically against every resource with a built-in audit trail, unlike a checklist a human samples manually.

Policy as code expresses governance rules as version-controlled, testable code that executes automatically against every resource, whereas a checklist is a manual document sampled by a human at a point in time. The code runs identically in CI and at admission, covering 100% of changes and producing an audit trail for free, while a checklist covers only what the reviewer happened to inspect. Adopt policy as code when you need continuous, consistent enforcement and auditable evidence rather than periodic manual review.

**Q: Explain the Gatekeeper ConstraintTemplate vs Constraint distinction.**
**Short:** A ConstraintTemplate defines reusable Rego logic and a parameter schema; a Constraint instantiates it with concrete values and scope, like a class and its instance.

A ConstraintTemplate defines reusable Rego logic plus a parameter schema (the "what kind of check"), and a Constraint instantiates that template with concrete values and a scope (the "applied here with these settings"). This two-layer design lets one template like "allowed repositories" be reused by many constraints with different repo lists per namespace. It mirrors a class-versus-instance relationship and avoids duplicating Rego for every variation.

**Q: When would you choose Kyverno over Gatekeeper?**
**Short:** Choose Kyverno for Kubernetes-native YAML and for generating resources; choose Gatekeeper for Rego's full expressiveness on complex cross-field logic.

Choose Kyverno when your team prefers Kubernetes-native YAML over learning Rego and when you need to generate resources, not just validate them. Kyverno can create dependent resources like default NetworkPolicies (generate), which Gatekeeper cannot. Both can inject secure defaults (mutate). Choose Gatekeeper when you need the full expressiveness of Rego for complex cross-field logic or want to reuse existing OPA policies.

**Q: Why run the same policy at both CI and admission time?**
**Short:** CI checks give fast, bypassable feedback before merge, while admission checks are enforced by the API server and can't be skipped, so running both closes the gap.

CI-time checks (Conftest) give developers fast feedback before merge but are bypassable by editing the pipeline, while admission-time checks (Gatekeeper/Kyverno) are enforced by the API server and cannot be skipped, but only fire after merge at deploy. Running both gives early feedback and a non-bypassable backstop, so a manifest applied directly with kubectl is still caught. The practical guidance is to keep the policy logic identical in both gates so behavior is consistent.

**Q: What is the danger of `failurePolicy: Fail` on an admission webhook?**
**Short:** `failurePolicy: Fail` rejects every matching request when the webhook is down, which can block cluster-wide writes needed to recover the webhook itself.

With `failurePolicy: Fail`, if the webhook pod is unavailable, every matching create/update request is rejected, which can block cluster-wide writes — including the pods needed to recover the webhook itself. The fix is to exclude control-plane namespaces via a namespaceSelector and scope the webhook rules narrowly to only the resources the policy evaluates. Always monitor webhook health and have a break-glass path to remove the configuration during an incident.

**Q: How do you roll out a new enforcement policy without breaking existing workloads?**
**Short:** Roll it out in audit/dryrun mode first, clear the existing violation backlog, then flip enforcementAction to deny per namespace starting with low-risk ones.

Deploy it first in audit/dryrun mode so it records violations in status without denying anything, then work through the existing violation backlog and fix or waive each. Once violations are near zero, flip `enforcementAction` to deny, ideally per-namespace starting with low-risk environments. This staged approach surfaces pre-existing non-compliance safely instead of breaking deploys the moment enforcement is enabled.

**Q: How does policy as code map to frameworks like SOC2 or PCI-DSS?**
**Short:** Each policy is tagged to specific control IDs like CIS 5.2.2 or SOC2 CC6.1 in a traceability matrix, turning audit evidence into a query instead of a document hunt.

Each policy is tagged to specific control IDs — for example "no privileged containers" maps to CIS Kubernetes Benchmark 5.2.2, SOC2 CC6.1, and PCI-DSS 2.2 — in a maintained traceability matrix. This lets auditors see exactly which automated control satisfies which requirement and lets you prove continuous enforcement rather than a snapshot. The practical payoff is that audit evidence becomes a query against policy results instead of a manual document hunt.

**Q: How do you test Rego policies?**
**Short:** Rego policies are tested with OPA's built-in test runner using mock input for both an allowed and a denied case, run as `opa test` in CI.

Write unit tests using OPA's built-in test runner, providing mock `input` for both an allowed case and a denied case and asserting the violation count. For example, a privileged-container test feeds a privileged pod and asserts exactly one violation, plus a clean pod asserting zero. Run `opa test` in CI so an untested or broken policy — which can silently allow everything — fails the build before it ships.

**Q: What is Conftest and where does it fit?**
**Short:** Conftest runs Rego against structured files like Kubernetes YAML or a Terraform plan at CI time, shifting policy checks left before a resource reaches a cluster.

Conftest runs Rego policies against any structured file — Kubernetes YAML, a `terraform show -json` plan, Dockerfiles, JSON config — at CI time before the resource reaches a cluster. It shifts policy left so a developer sees "security group opens 0.0.0.0/0 on port 22" at the PR instead of after apply. It is a fast guardrail; pair it with admission enforcement since CI checks can be bypassed.

**Q: How should exceptions and waivers be handled?**
**Short:** Exceptions must be explicit, version-controlled, owned, and time-boxed with an expiry date, scoped in git — never a silent, undocumented skip flag.

Exceptions must be explicit, version-controlled, owned, and time-boxed with an expiry date, never an undocumented skip flag. In Gatekeeper you scope constraints with match excludedNamespaces or labels; in Kyverno you use policy exceptions resources — both reviewable in git. The goal is that every waiver is auditable and automatically expires, so temporary holes do not become permanent.

**Q: What does the CIS Kubernetes Benchmark cover and how do you automate it?**
**Short:** The CIS Kubernetes Benchmark is roughly 120 hardening controls automated with kube-bench, which runs as a Job on nodes and reports pass/fail per control.

The CIS Kubernetes Benchmark is a set of roughly 120 hardening controls spanning the API server, etcd, kubelet, RBAC, and pod security configuration. You automate it with kube-bench, which runs as a Job on nodes and outputs pass/fail per control, feeding SOC2 and compliance evidence. Combine it with admission policies so the benchmark covers node/control-plane config while Gatekeeper/Kyverno cover workload config.

**Q: What is the difference between validate, mutate, and generate in Kyverno?**
**Short:** Validate rejects non-compliant resources, mutate silently injects secure defaults into incoming resources, and generate automatically creates dependent resources.

Validate rejects resources that violate a pattern (e.g., require runAsNonRoot), mutate modifies incoming resources to inject defaults (e.g., add seccompProfile RuntimeDefault if missing), and generate creates dependent resources automatically (e.g., a default NetworkPolicy for each new namespace). Validate enforces, mutate fixes silently, and generate provisions. Use mutate to make the secure path the default so developers comply without extra effort, reducing validate-stage friction.

**Q: Conftest vs Checkov — how do you choose between them for scanning Terraform?**
**Short:** Conftest runs custom Rego rules you author yourself; Checkov ships roughly 1,000 built-in Terraform/CloudFormation rules for broad coverage with no authoring effort.

Conftest runs Rego rules you author yourself, so it's the right choice for custom logic tied to your own compliance matrix or one engine shared across Terraform, Kubernetes, and Dockerfiles. Checkov ships roughly 1,000 built-in rules covering common Terraform and CloudFormation misconfigurations out of the box, giving broad coverage with essentially no authoring effort, though it's harder to extend with organization-specific rules than a Rego policy. Many teams run both: Checkov for fast baseline coverage and Conftest for rules specific to their own environment.

**Q: What does the ~5-50ms per-request latency of an admission webhook mean for how you decide what to enforce there?**
**Short:** That latency budget applies to every matching request cluster-wide, so cheap fast rules belong at admission while deep analysis belongs in CI-time Conftest instead.

Every policy evaluated at admission adds to that latency budget on every matching request cluster-wide, so it's the right place for non-bypassable checks but the wrong place for expensive logic better caught earlier. The practical guidance is to push cheap, fast rules into admission and reserve genuinely deep analysis for CI-time Conftest or scheduled scans, so the webhook stays fast enough that developers never notice it. An incident shouldn't turn "add a policy" into "we made every pod creation slower."

**Q: What does Gatekeeper's background audit catch that CI and admission together might still miss?**
**Short:** The background audit re-scans every existing object in etcd on an interval, catching resources that predate a constraint or slipped in during a webhook outage.

The audit re-scans every existing object in etcd on a fixed interval, independent of any request, so it surfaces resources that predate a constraint or were created while the webhook was briefly down. Neither CI-time Conftest, which only sees a proposed change, nor admission, which only fires on new requests, can detect non-compliant objects already sitting in the cluster; the audit closes exactly that gap by continuously re-evaluating live state. This is why "audit found zero violations" is a meaningful health signal even in enforce mode — it proves nothing has drifted since the last scan.

**Q: What do you do when a policy has no clean equivalent across every compliance framework you map to?**
**Short:** When a policy has no clean framework mapping, the traceability matrix should record the gap with a dash rather than a guessed, fabricated control ID.

Not every control maps one-to-one — an internal rule like "every resource carries an owner and cost-centre tag" is real governance you enforce and audit, but it corresponds to no CIS Kubernetes Benchmark, SOC2, PCI-DSS, or HIPAA line item at all. That's because the frameworks scope themselves to security and privacy outcomes rather than an organization's own operational hygiene, so the traceability matrix should record the gap explicitly with a dash rather than a guessed control ID, and the policy's enforcement doesn't depend on having every framework represented. This matters operationally because an auditor querying "show me every control this policy satisfies" needs an honest answer, not a fabricated cross-reference that later fails scrutiny.

---

## 13. Best Practices

- Store all policies in version control alongside the code they govern; review policy changes like any other PR.
- Ship every policy with `opa test` unit tests covering at least one allow and one deny case; gate CI on them.
- Run the same logic in CI (Conftest) for fast feedback and at admission (Gatekeeper/Kyverno) as the non-bypassable backstop.
- Always roll out new enforcement in audit/dryrun mode first; only flip to deny after the violation backlog is cleared.
- Scope admission webhooks tightly with namespaceSelector, exclude control-plane namespaces, and monitor webhook health.
- Maintain a policy-to-control traceability matrix mapping each rule to CIS/SOC2/PCI/HIPAA IDs for audit evidence.
- Make exceptions explicit, owned, and expiring in version control; never use silent skip flags.
- Prefer Kyverno mutate to inject secure defaults so the compliant path is the default and validate failures are rare.

---

## 14. Case Study

**Scenario.** A healthcare SaaS subject to HIPAA runs three EKS clusters shared by eight teams. A pen test finds privileged containers, images pulled from public Docker Hub, and one pod with `hostNetwork: true`. The compliance team needs continuous, provable enforcement mapped to HIPAA §164.312 controls — not a quarterly manual sweep that misses drift.

**Design.** Conftest runs in every PR against rendered manifests and Terraform plans for fast feedback. Gatekeeper enforces at admission with three constraints — no privileged containers, approved registries only, no hostNetwork — each mapped to a HIPAA control. Policies are rolled out in dryrun, the backlog cleared, then flipped to deny per namespace. kube-bench produces CIS evidence on a weekly Job.

**BROKEN → FIX: the constraint that was enabled in deny mode before auditing.**

```yaml
# BROKEN: deny from day one across all namespaces; existing privileged pods now un-redeployable
apiVersion: constraints.gatekeeper.sh/v1beta1
kind: K8sPSPPrivilegedContainer
metadata: { name: no-privileged }
spec:
  enforcementAction: deny        # flipped straight to deny
  match:
    kinds: [{ apiGroups: [""], kinds: ["Pod"] }]
    namespaces: ["team-a", "team-b", "kube-system"]  # includes system ns -> breakage
```

```yaml
# FIX: start in dryrun, exclude system namespaces, scope to app namespaces, then promote to deny
apiVersion: constraints.gatekeeper.sh/v1beta1
kind: K8sPSPPrivilegedContainer
metadata:
  name: no-privileged
  annotations:
    compliance.io/control: "HIPAA-164.312(a), CIS-5.2.2"
spec:
  enforcementAction: dryrun      # observe violations first; flip to deny after backlog cleared
  match:
    kinds: [{ apiGroups: [""], kinds: ["Pod"] }]
    excludedNamespaces: ["kube-system", "gatekeeper-system"]
    namespaces: ["team-a", "team-b"]
```

<!-- clip flip-to-deny-bites-at-the-next-restart -->

**Outcome.** Over a 2-week dryrun, Gatekeeper's audit (every 60s) surfaces 23 privileged pods and 11 public-registry images across teams; each is fixed or given an expiring, version-controlled waiver. After flipping to deny, the next attempt to deploy a privileged pod is rejected at the API server in ~12ms with a HIPAA-mapped message, and a direct `kubectl apply` of a Docker Hub image is blocked identically. Quarterly audit prep drops from a 3-day manual sweep to a single query over policy results plus the weekly kube-bench report. See [kubernetes_security](../kubernetes_security/kubernetes_security.md) for the pod-runtime baseline these policies enforce and [infrastructure_as_code_terraform](../infrastructure_as_code_terraform/infrastructure_as_code_terraform.md) for the Conftest-against-Terraform integration.
