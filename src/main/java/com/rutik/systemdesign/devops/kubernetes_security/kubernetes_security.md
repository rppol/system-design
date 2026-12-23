# Kubernetes Security

> Phase 2 — Containers & Kubernetes · Difficulty: Advanced

> **Version anchor (2026-11-25).** **Kubernetes v1.37 "Garhwal"** (2026-08-26) is current; **v1.36 "Haru"** (2026-04-22) is the prior minor. **User namespaces** (`hostUsers: false`) reached **stable/GA in v1.36** (beta and on-by-default since v1.33). `ValidatingAdmissionPolicy` has been **stable since v1.30**; `MutatingAdmissionPolicy` reached **stable and enabled-by-default in v1.36**, removing the feature gate. The OCI **image volume source** (mounting an OCI artifact as a read-only volume) reached **GA in v1.36** (alpha v1.31, beta v1.32). In v1.37, **Pod certificates** and **ClusterTrustBundles** reached **stable**, and **manifest-based admission configuration** (`staticManifestsDir`, KEP-5793) reached **beta, on by default**. Every version-tagged claim on this page is checked against these anchors.

A Kubernetes cluster is a large attack surface: an API server, thousands of credentials (ServiceAccount tokens), Secrets, a shared kernel across tenants, and a network where everything talks to everything by default. Securing it means defense in depth across four planes — **authentication/authorization (RBAC)**, **workload hardening (Pod Security, securityContext)**, **network segmentation (NetworkPolicy)**, and **secrets + admission control**. This is among the most-tested DevOps interview areas.

---

## 1. Concept Overview

Kubernetes security spans the request lifecycle and the workload runtime:

**Access control (who can do what):**
- **Authentication** — who are you (client certs, OIDC, ServiceAccount tokens). Kubernetes has no built-in user store; identity is external.
- **Authorization (RBAC)** — what you can do, via Roles/ClusterRoles bound to subjects. Default-deny.
- **Admission control** — policy enforcement before persistence (Pod Security Admission, in-tree CEL policies via `ValidatingAdmissionPolicy`/`MutatingAdmissionPolicy`, and webhook engines like OPA Gatekeeper and Kyverno).

**Workload hardening (what a Pod can do):**
- **securityContext** — non-root, read-only rootfs, dropped capabilities, no privilege escalation, seccomp.
- **Pod Security Standards (PSS)** — Privileged / Baseline / Restricted profiles enforced by Pod Security Admission.

**Network & data:**
- **NetworkPolicy** — segment Pod-to-Pod traffic (default-allow until a policy applies — see [kubernetes_networking](../kubernetes_networking/kubernetes_networking.md)).
- **Secrets** — base64-encoded by default; require encryption-at-rest and tight RBAC (see [secrets_management](../secrets_management/secrets_management.md)).
- **Supply chain** — image scanning, signing, admission gating (see [devsecops_and_supply_chain_security](../devsecops_and_supply_chain_security/devsecops_and_supply_chain_security.md)).

---

## 2. Intuition

> **One-line analogy**: Securing Kubernetes is securing an office building: badges decide who enters (authentication), badge permissions decide which rooms they open (RBAC), the security desk inspects packages before they're allowed in (admission control), each office is locked down so a break-in doesn't spread (securityContext + NetworkPolicy), and the safe is actually locked, not just labeled "private" (encrypted Secrets).

**Mental model**: Assume breach. A container *will* eventually be compromised — your job is to minimize what that buys an attacker. Each layer shrinks the blast radius: a non-root, capability-dropped, read-only container limits what code execution achieves; RBAC scoped to least privilege limits what a stolen ServiceAccount token can do; NetworkPolicy limits lateral movement; encrypted Secrets limit data exfiltration. No single control is sufficient; defense in depth is the model.

**Why it matters**: The default Kubernetes posture is dangerously permissive — Pods run as root, mount a ServiceAccount token, can talk to any other Pod, and Secrets are merely base64. Real breaches (cryptojacking, data theft, cluster takeover) almost always exploit these defaults: an over-privileged ServiceAccount, a root container with a host mount, a Secret readable cluster-wide, or an exposed Kubelet/API.

**Key insight**: The most dangerous Kubernetes credential is the **ServiceAccount token** automatically mounted into every Pod. If a workload is compromised and that token has broad RBAC (or the default has more than it should), the attacker can query/modify the cluster. Disabling auto-mount where unneeded and scoping RBAC to least privilege closes the most common escalation path.

---

## 3. Core Principles

1. **Least privilege everywhere.** RBAC, ServiceAccounts, capabilities — grant the minimum, default-deny.
2. **Assume breach; minimize blast radius.** Non-root, read-only, dropped caps, segmented network.
3. **Identity is external.** No user store; integrate OIDC; ServiceAccounts are workload identities.
4. **Enforce at admission.** Policy-as-code rejects insecure workloads before they run.
5. **Defense in depth.** No single control suffices; layer access, workload, network, and data controls.
6. **Secrets need real protection.** Base64 ≠ encryption; encrypt at rest, restrict RBAC, prefer external stores.

---

## 4. Types / Architectures / Strategies

### RBAC building blocks

| Object | Scope | Binds |
|--------|-------|-------|
| Role | Namespace | Permissions within a namespace |
| ClusterRole | Cluster-wide | Permissions across namespaces / cluster resources |
| RoleBinding | Namespace | Subject → Role (or ClusterRole) in a namespace |
| ClusterRoleBinding | Cluster | Subject → ClusterRole cluster-wide (dangerous if broad) |

Subjects: users, groups (from the authenticator), and ServiceAccounts.

**RBAC object relationships**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subj(["Subject<br/>user / group / SA"])
    rb{"RoleBinding<br/>namespace-scoped"}
    crb{"ClusterRoleBinding<br/>cluster-scoped"}
    role["Role<br/>perms in 1 namespace"]
    crole["ClusterRole<br/>perms cluster-wide"]
    danger(["blast radius<br/>= whole cluster"])

    subj --> rb
    subj --> crb
    rb --> role
    rb -.->|"may bind a ClusterRole<br/>stays namespace-scoped"| crole
    crb --> crole
    crb -.->|"e.g. cluster-admin"| danger

    class subj io
    class rb,crb mathOp
    class role base
    class crole frozen
    class danger lossN
```

Subject → RoleBinding → Role stays namespace-scoped even when the RoleBinding points at a ClusterRole; only a ClusterRoleBinding grants cluster-wide reach, which is why binding it to `cluster-admin` (Pitfall 1, §10) hands over the whole cluster.

### Pod Security Standards (replaced PodSecurityPolicy)

| Profile | Allows | Use |
|---------|--------|-----|
| Privileged | Everything (host access) | Trusted system components only |
| Baseline | Blocks known privilege escalations | Default for most apps |
| Restricted | Hardened: non-root, no caps, seccomp, read-only-ish | Security-sensitive / multi-tenant |

Enforced per namespace via labels (`pod-security.kubernetes.io/enforce: restricted`), with `audit`/`warn` modes for rollout.

### securityContext hardening checklist

| Setting | Hardened value |
|---------|----------------|
| `runAsNonRoot` | `true` |
| `runAsUser` | non-zero UID |
| `allowPrivilegeEscalation` | `false` |
| `readOnlyRootFilesystem` | `true` |
| `capabilities.drop` | `["ALL"]` (add back minimum) |
| `seccompProfile.type` | `RuntimeDefault` |
| `privileged` | `false` (never true for apps) |

---

## 5. Architecture Diagrams

**API request security pipeline** (every kubectl/Pod API call): authentication and RBAC gate the request before mutating and validating admission run; only a passing request is persisted to etcd.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    reqIn(["request + credential"]) --> authn{"Authentication<br/>cert / OIDC / SA token"}
    authn -->|"fail"| e401(["401 Unauthorized"])
    authn -->|"ok"| authz{"Authorization RBAC<br/>allowed verb on resource?"}
    authz -->|"fail"| e403(["403 Forbidden"])
    authz -->|"ok"| mut("Admission: Mutating<br/>inject / default")
    mut --> val{"Admission: Validating<br/>PSA / CEL policy / webhooks"}
    val -->|"fail"| erej(["Rejected"])
    val -->|"ok"| etcd[("etcd")]

    class reqIn io
    class authn,authz,val mathOp
    class e401,e403,erej lossN
    class mut train
    class etcd base
```

A failure at any gate short-circuits the request — 401, 403, or an admission rejection — before it ever reaches etcd.

**Blast-radius minimization** (assume the container is popped): each hardening control blocks one specific escalation path, so a single compromised container never becomes a cluster-wide breach.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    popped(["compromised container"]) --> rc1("runAsNonRoot<br/>+ drop ALL caps<br/>+ read-only rootFS")
    popped --> rc2("no SA token automount<br/>or least-priv RBAC")
    popped --> rc3("NetworkPolicy<br/>default-deny")
    popped --> rc4("Secrets encrypted<br/>+ tight RBAC")
    rc1 -->|"limited local damage"| contained(["breach contained to<br/>one workload"])
    rc2 -->|"can't query / modify cluster"| contained
    rc3 -->|"can't pivot to other Pods"| contained
    rc4 -->|"can't read others' secrets"| contained

    class popped lossN
    class rc1,rc2,rc3,rc4,contained train
```

The case study in §14 walks this exact pattern through a real incident.

---

## 6. How It Works — Detailed Mechanics

### Least-privilege RBAC for a workload

```yaml
# A ServiceAccount the app runs as:
apiVersion: v1
kind: ServiceAccount
metadata: {name: orders-sa, namespace: shop}
automountServiceAccountToken: false      # don't mount a token unless the app calls the API
---
# A narrowly scoped Role (read only the configmaps it needs, in its namespace):
apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata: {namespace: shop, name: orders-reader}
rules:
  - apiGroups: [""]
    resources: ["configmaps"]
    resourceNames: ["orders-config"]     # even narrower: only this object
    verbs: ["get", "list", "watch"]
---
apiVersion: rbac.authorization.k8s.io/v1
kind: RoleBinding
metadata: {namespace: shop, name: orders-reader-binding}
subjects: [{kind: ServiceAccount, name: orders-sa, namespace: shop}]
roleRef: {kind: Role, name: orders-reader, apiGroup: rbac.authorization.k8s.io}
```

### Hardened securityContext

```yaml
spec:
  securityContext:                       # pod-level
    runAsNonRoot: true
    runAsUser: 10001
    fsGroup: 10001
    seccompProfile: {type: RuntimeDefault}
  containers:
    - name: app
      image: registry/app@sha256:...
      securityContext:                    # container-level
        allowPrivilegeEscalation: false
        readOnlyRootFilesystem: true
        capabilities: {drop: ["ALL"], add: ["NET_BIND_SERVICE"]}  # only if binding <1024
      volumeMounts: [{name: tmp, mountPath: /tmp}]   # read-only rootfs needs writable /tmp
  volumes: [{name: tmp, emptyDir: {}}]
```

### Enforce Pod Security Standards per namespace

```yaml
apiVersion: v1
kind: Namespace
metadata:
  name: shop
  labels:
    pod-security.kubernetes.io/enforce: restricted   # reject Pods that violate Restricted
    pod-security.kubernetes.io/warn: restricted       # warn on apply
    pod-security.kubernetes.io/audit: restricted      # audit-log violations
```

### Encrypt Secrets at rest (they're only base64 by default)

```yaml
# EncryptionConfiguration on the API server: encrypt secrets in etcd with a KMS provider.
apiVersion: apiserver.config.k8s.io/v1
kind: EncryptionConfiguration
resources:
  - resources: ["secrets"]
    providers:
      - kms:                                     # envelope encryption via cloud KMS
          apiVersion: v2                         # KMS v2: DEK-per-write via KDF, no cachesize knob
          name: aws-kms
          endpoint: unix:///var/run/kmsplugin/socket.sock
          timeout: 3s
      - identity: {}                             # fallback (unencrypted) for migration
```

```bash
# Without this, anyone with etcd access reads secrets trivially:
etcdctl get /registry/secrets/shop/db-password   # base64 -> plaintext
```

### Audit the surface

```bash
kube-bench run                          # CIS Kubernetes Benchmark checks
kubectl auth can-i --list --as=system:serviceaccount:shop:orders-sa  # what can this SA do?
kubectl get clusterrolebindings -o wide | grep cluster-admin         # who is cluster-admin?
```

### User namespaces — isolation stronger than `runAsNonRoot`

`runAsNonRoot` only forbids UID 0 *inside* the container — the container's UID namespace is still the **host's** UID namespace, so a container running as UID 1000 genuinely is host UID 1000, and any capability leak or kernel exploit acts with that real host identity. A pod-level **user namespace** (`hostUsers: false`, stable/GA in v1.36) is a different, stronger control: it gives the pod its own UID/GID namespace mapped to a range of **unprivileged host UIDs**, so a container can run as UID 0 *inside* the container while that UID resolves to something like host UID 131072 outside it — root in the container buys nothing on the node.

```yaml
apiVersion: v1
kind: Pod
metadata: {name: build-job, namespace: ci}
spec:
  hostUsers: false                      # opt in to a pod-level user namespace
  containers:
    - name: builder
      image: registry/builder@sha256:...
      securityContext:
        runAsUser: 0                    # root INSIDE the container...
        allowPrivilegeEscalation: false
        capabilities: {drop: ["ALL"]}
# ...but the kubelet maps this pod's UIDs to an unprivileged, non-overlapping
# 65536-wide range on the host — UID 0 in-container never means UID 0 on the node.
```

**UID-mapping mechanics.** By default each pod using user namespaces is mapped to **65,536 UIDs/GIDs** (the full 0-65535 in-container range), and the kubelet hands out non-overlapping 65536-wide blocks per pod from a node-level subordinate range — a node provisioned for the default 110-pod maximum needs `65536 x 110 = 7,208,960` subordinate IDs reserved for the `kubelet` user (`/etc/subuid` / `/etc/subgid`). Two pods on the same node never share a mapping, so a container escape from one pod cannot reach another pod's files even though both are "unprivileged" on the host.

**Requirements — this is why it isn't on by default everywhere.** A container runtime that understands user namespaces (containerd 2.0+ or CRI-O 1.25+ — an older runtime silently ignores `hostUsers: false` rather than rejecting it, so verify with `kubectl describe pod` that the mapping actually applied) and Linux 6.3 or later, because Kubernetes mounts Secrets and service account tokens on tmpfs and tmpfs supports idmapped mounts from 6.3. A pod using a user namespace cannot also set any other `hostX` namespace option (`hostNetwork`, `hostPID`, `hostIPC`) — the two are mutually exclusive, because sharing a host namespace while your UIDs are remapped defeats the isolation.

<!-- clip files-look-ownerless-until-the-mount-translates -->

### Admission webhook timeout budgets — and the fail-open/fail-closed choice

Every `ValidatingWebhookConfiguration` / `MutatingWebhookConfiguration` entry defaults to **`timeoutSeconds: 10`** when unset, and the API server rejects any value outside **1-30 seconds** — there is no "wait forever" option. How the timeouts combine depends on the phase. **Mutating webhooks are called in serial**, because each one may change the object the next one sees, so their timeouts **add up**: a sidecar injector, a defaults injector and a label mutator at the 10-second default is up to 30 seconds of added latency on one write. A mutating webhook with `reinvocationPolicy: IfNeeded` may be called again when a later plugin changes the object. For example, a webhook that sets `imagePullPolicy` on every container has not seen the container that a sidecar injector adds after it, so that container only has the default policy. Kubernetes does not guarantee that the number of repeat calls is exactly one, and it may reorder these webhooks to need fewer repeats. **Validating webhooks are called in parallel** (the request is rejected if any one of them rejects it), so the validating phase costs roughly the **slowest** webhook, not the sum: Gatekeeper, an image-policy webhook and a quota webhook at 10 seconds each add up to about 10 seconds, not 30 ([Kubernetes admission controllers reference](https://kubernetes.io/docs/reference/access-authn-authz/admission-controllers/)). The limit for one write is the sum of the timeouts of all mutating calls, repeat calls included, plus the largest validating timeout. With three mutating webhooks, one repeat call and three validating webhooks, all set to 5 seconds, that is 15 + 5 + 5 = 25 seconds. At the 10-second default the sum is 30 + 10 + 10 = 50 seconds, but the API server ends every create, update and patch after 34 seconds, so such a write fails before the webhooks use up their timeouts.

<!-- clip later-mutation-sends-the-object-back -->

Since v1.37 the `ExcludeAdmissionWebhookVirtualResources` feature gate is on by default, so webhooks no longer receive the virtual writes to TokenReview, SelfSubjectReview, SubjectAccessReview and the other access-review kinds, and a webhook configuration whose rules name them now draws a deprecation warning. Budget for it explicitly — set `timeoutSeconds` per webhook to the lowest value the policy logic actually needs (2-5s is typical for an in-cluster CEL-backed check) rather than leaving every webhook at the 10-second default, and prefer expressing what you can as a `ValidatingAdmissionPolicy`/`MutatingAdmissionPolicy` (stable since v1.30 / v1.36) precisely because CEL evaluated inside the API server has no network hop and no timeout budget to spend at all.

The `failurePolicy` choice on each webhook is the other half of the tradeoff: `Fail` (the safer default for security-critical policy) means a slow or crashed webhook blocks **every** matching write cluster-wide, turning a webhook outage into a cluster-wide outage; `Ignore` means the same outage silently admits everything the webhook would have rejected. Neither is free — choose per webhook based on whether "reject writes" or "silently stop enforcing" is the safer failure mode for that specific policy, and keep `Fail`-policy webhooks highly available and fast enough that their timeout is never the thing that fires.

### Manifest-based admission configuration (`staticManifestsDir`)

A `ValidatingAdmissionPolicy` stored in the API is an object like any other: anyone whose RBAC allows `delete` on `validatingadmissionpolicies` or its binding can remove the policy, and it does nothing until the API server has read it from etcd. Since v1.37 (beta, `ManifestBasedAdmissionControlConfig` on by default) the API server can also load webhook configurations and CEL policies from files. Point the plugin entry in the `AdmissionConfiguration` passed by `--admission-control-config-file` at a directory:

```yaml
apiVersion: apiserver.config.k8s.io/v1
kind: AdmissionConfiguration
plugins:
- name: ValidatingAdmissionPolicy
  configuration:
    apiVersion: apiserver.config.k8s.io/v1
    kind: ValidatingAdmissionPolicyConfiguration
    staticManifestsDir: "/etc/kubernetes/admission/policies/"   # absolute path, direct-child .yaml/.yml/.json only
```

| | API-stored policy | Manifest-loaded policy |
|---|---|---|
| Who can remove it | anyone with RBAC `delete` on the policy or binding | only someone who can write files on the control-plane host |
| Enforced from | after the API server reads it from etcd | API server startup |
| etcd outage | policy objects cannot be read or changed | keeps enforcing from the files |
| Visible to `kubectl get` | yes | no; names must end in `.static.k8s.io`, and audit annotations and metrics carry that suffix |
| Changes | `kubectl apply` | edit the file; a valid change reloads within about a minute, an invalid one keeps the last good set, and an invalid file at startup stops the API server from starting |

Put a policy and its binding in the same file so they reload together. Use the manifest path for the few policies a compromised cluster-admin must not be able to switch off, such as a policy that blocks edits to the API-stored admission objects themselves; keep team-owned policies in the API, where `kubectl apply` and GitOps manage them.

### KMS v2 envelope encryption — why it replaced v1

KMS v1 called out to the external KMS plugin on **every** Secret write to encrypt a fresh Data Encryption Key (DEK), which is why it needed a configurable DEK cache (`cacheSize`) just to keep write latency and KMS API cost bounded. **KMS v2** removes that tradeoff structurally: it generates one 32-byte random **DEK seed** on API server startup and again only when the KMS plugin reports the remote Key Encryption Key (KEK) has rotated — not on every write. Each individual write still gets its own unique derived key (via HKDF-Expand from that seed, keyed by a per-write random nonce), so no two Secrets ever share literal key material, but deriving a key from an in-memory seed is a cheap, deterministic, memoized CPU operation rather than a network call — which is also why KMS v2 has **no `cacheSize` knob**: there is nothing sized to tune, the seed just lives in memory until the next KEK rotation.

```yaml
apiVersion: apiserver.config.k8s.io/v1
kind: EncryptionConfiguration
resources:
  - resources: ["secrets"]
    providers:
      - kms:
          apiVersion: v2                          # v1 is legacy; v2 is what production clusters run
          name: aws-kms
          endpoint: unix:///var/run/kmsplugin/socket.sock
          timeout: 3s
      - identity: {}                              # fallback (unencrypted) for migration
```

### Certificate and token TTLs — the numbers that matter

- **Bound ServiceAccount tokens** default to `expirationSeconds: 3600` (1 hour) via the `TokenRequest` API and the projected-volume mechanism every Pod uses; the kubelet proactively rotates a token once it has lived past 80% of its TTL, or after 24 hours, whichever comes first. The API server refuses to issue a token with `expirationSeconds` below **600 (10 minutes)** — there is a floor on how short-lived a token can be, so "rotate every few seconds" is not an available knob.
- Treat a `TokenRequest` audience-bound token (scoped to one API via `audiences:`) as the default for any workload that calls an external service — an unaudienced token is valid wherever the issuer is trusted, while an audience-scoped one is worthless if exfiltrated to anywhere else.
- **Pod certificates** (stable in v1.37): the signer sets `status.beginRefreshAt` on each `PodCertificateRequest` and the kubelet generates a new key and requests a new certificate when that time passes; the API caps third-party signer lifetimes at **91 days**. See [workload_identity_and_federation](workload_identity_and_federation.md).
- Client-certificate authentication (kubeadm-issued control-plane and kubelet client certs) has no equivalent short default — treat any long-lived cert credential as the weaker option versus a bound, auto-rotated token wherever the client can use one.

---

## 7. Real-World Examples

- **Tesla cryptojacking (2018)**: attackers found an unauthenticated Kubernetes dashboard, accessed credentials, and ran cryptomining in the cluster — a textbook lesson in exposed control surfaces and missing authn.
- **Restricted PSS + OPA Gatekeeper/Kyverno** in regulated environments reject any Pod that runs as root, lacks resource limits, or pulls an unsigned image — enforced at admission (see [policy_as_code_and_compliance](../policy_as_code_and_compliance/policy_as_code_and_compliance.md)).
- **IRSA / Workload Identity**: instead of long-lived cloud keys in Secrets, Pods assume cloud IAM roles via a ServiceAccount-bound OIDC token (EKS IRSA, GKE Workload Identity) — eliminating static credentials.
- **External Secrets Operator + Vault** keeps real secrets out of Git and syncs them from Vault, with rotation. The operator writes a normal Kubernetes Secret, so the value is still in etcd and needs encryption at rest (see [secrets_management](../secrets_management/secrets_management.md)).

---

## 8. Tradeoffs

| Decision | Option A | Option B | Key factor |
|----------|----------|----------|-----------|
| Secrets | Native (b64 + encryption-at-rest) | External (Vault/ESO) | Simplicity vs strong protection/rotation |
| Policy enforcement | Pod Security Admission (built-in) | OPA/Kyverno (flexible) | Simple profiles vs custom rules |
| RBAC granularity | Broad roles (convenient) | Least privilege (safe) | Ops friction vs blast radius |
| Multi-tenancy | Namespaces + policy (soft) | Separate clusters (hard) | Cost/overhead vs isolation strength |
| Cloud creds | Static keys in Secrets | IRSA/Workload Identity | Convenience vs no-long-lived-secrets |
| Network | Flat (simple) | Default-deny NetworkPolicy | Simplicity vs lateral-movement defense |

---

## 9. When to Use / When NOT to Use

**Invest heavily when:** multi-tenant clusters, regulated workloads (PCI/HIPAA/SOC2), internet-facing services, or anything running untrusted code. Use Restricted PSS, default-deny NetworkPolicy, external secrets, signed-image admission, and runtime isolation (gVisor/Kata — see [container_runtimes_and_oci](../container_runtimes_and_oci/container_runtimes_and_oci.md)).

**Right-size when:** a small single-tenant internal cluster — you still want non-root, dropped caps, encrypted secrets, and least-privilege RBAC (cheap, high-value), but elaborate multi-tenant isolation may be overkill. Never skip the basics: they're the controls real breaches exploit.

---

## 10. Common Pitfalls

**Pitfall 1 — Over-privileged ServiceAccount (or using `cluster-admin`).**

```yaml
# BROKEN: binding the app's SA to cluster-admin "to make it work" -> a popped Pod owns the cluster.
kind: ClusterRoleBinding
subjects: [{kind: ServiceAccount, name: orders-sa, namespace: shop}]
roleRef: {kind: ClusterRole, name: cluster-admin, apiGroup: rbac.authorization.k8s.io}
```

```yaml
# FIX: a narrowly scoped Role + RoleBinding granting only the verbs/resources actually used,
# and disable token auto-mount if the app never calls the API (see §6).
# Verify with: kubectl auth can-i --list --as=system:serviceaccount:shop:orders-sa
```

**Pitfall 2 — Running containers as root with a writable rootfs.** A compromised root container can write anywhere, install tools, and (with a host mount or capability) escalate.

```yaml
# FIX: enforce non-root + read-only + dropped caps (see §6 hardened securityContext),
# and enforce it cluster-wide via Restricted Pod Security Admission so it can't be forgotten.
```

**Pitfall 3 — Treating Secrets as secure because they're "Secrets".** They're base64-encoded, stored plaintext in etcd by default, and readable by anyone with `get secrets` RBAC or etcd access.

```bash
# FIX: enable encryption-at-rest (KMS), tightly scope `get/list secrets` RBAC,
# and keep the source of truth in an external store (Vault + External Secrets Operator).
```

---

## 11. Technologies & Tools

| Tool | Purpose |
|------|---------|
| RBAC (Roles/Bindings) | Authorization |
| Pod Security Admission | Built-in PSS enforcement |
| ValidatingAdmissionPolicy / MutatingAdmissionPolicy | In-tree CEL admission policy — no webhook to run, no availability risk |
| `staticManifestsDir` in AdmissionConfiguration | Load webhook configs and CEL policies from files on the control-plane host; enforced from startup, not deletable through the API |
| OPA Gatekeeper / Kyverno | Custom admission policy where CEL isn't enough (see [policy_as_code_and_compliance](../policy_as_code_and_compliance/policy_as_code_and_compliance.md)) |
| kube-bench | CIS Benchmark auditing |
| Trivy / Grype | Image + cluster CVE scanning |
| Falco / Tetragon (eBPF) | Runtime threat detection |
| External Secrets Operator / HashiCorp Vault | Secret management |
| cosign / Sigstore | Image signing + verification |
| IRSA / Workload Identity | Keyless cloud access |
| NetworkPolicy (Calico/Cilium) | Network segmentation |

---

## 12. Interview Questions with Answers

**Q: How does authentication work in Kubernetes — is there a user database?**
**Short:** No — Kubernetes has no built-in user store; the API server authenticates via external mechanisms like client certs, OIDC tokens, or ServiceAccount tokens.
No — Kubernetes has no built-in user store. The API server authenticates requests via external mechanisms: client certificates, OIDC tokens (from an IdP), bearer tokens, or ServiceAccount tokens (for workloads). It extracts a username and groups from the credential and hands those to authorization. "Users" are an external concept; only ServiceAccounts are first-class API objects.

**Q: Explain RBAC: Role vs ClusterRole, RoleBinding vs ClusterRoleBinding.**
**Short:** A Role/RoleBinding grant permissions within one namespace, a ClusterRole/ClusterRoleBinding grant them cluster-wide, and RBAC is default-deny until bound.
A Role grants permissions within a single namespace; a ClusterRole grants them cluster-wide or for cluster-scoped resources. A RoleBinding grants a Role's (or ClusterRole's) permissions to subjects *within a namespace*; a ClusterRoleBinding grants a ClusterRole cluster-wide. RBAC is default-deny — subjects have no permissions until bound. The dangerous combination is binding broad ClusterRoles (especially `cluster-admin`) to widely-used subjects.

**Q: Why is the ServiceAccount token the most dangerous default credential?**
**Short:** Every Pod auto-mounts its namespace's default ServiceAccount token, so a compromised Pod inherits whatever RBAC that SA has, making over-privileged SAs a direct escalation path.
By default every Pod auto-mounts its namespace's `default` ServiceAccount token at a known path. If the Pod is compromised, the attacker has that token and can call the API server with whatever RBAC the SA has. If the SA is over-privileged (or `default` was granted broad rights), this is direct cluster escalation. Mitigate by `automountServiceAccountToken: false` where unneeded and scoping every SA's RBAC to least privilege.

**Q: What is a hardened securityContext?**
**Short:** A hardened securityContext runs as non-root, disallows privilege escalation, uses a read-only root filesystem, drops all capabilities, and applies RuntimeDefault seccomp.
`runAsNonRoot: true` with a non-zero `runAsUser`; `allowPrivilegeEscalation: false`; `readOnlyRootFilesystem: true` (with writable `emptyDir` for `/tmp`); `capabilities.drop: ["ALL"]` adding back only what's required (e.g., `NET_BIND_SERVICE`); `seccompProfile: RuntimeDefault`; never `privileged: true`. Together these ensure a code-execution exploit in the container has minimal local power and can't trivially escape.

**Q: What replaced PodSecurityPolicy and how does it work?**
**Short:** Pod Security Admission, enforced per namespace via labels with three built-in Privileged/Baseline/Restricted profiles, is simpler but less flexible than PSP was.
Pod Security Admission (PSA) with Pod Security Standards (Privileged/Baseline/Restricted), enforced per namespace via labels (`pod-security.kubernetes.io/enforce: restricted`). PSP was removed in 1.25 because it was hard to use and inconsistent. PSA is simpler (three built-in profiles, with `warn`/`audit` modes for safe rollout) but less flexible. For custom rules, reach first for the in-tree CEL policies — a `ValidatingAdmissionPolicy` plus a `ValidatingAdmissionPolicyBinding` in `admissionregistration.k8s.io/v1`, which run inside the API server with no webhook to deploy — and layer OPA Gatekeeper or Kyverno when you need policy logic, external data, or reporting that CEL alone can't express.

**Q: Are Kubernetes Secrets encrypted? How do you actually protect them?**
**Short:** Secrets are only base64-encoded plaintext in etcd by default, so protect them with KMS envelope encryption and tight RBAC, and keep the source of truth in a store like Vault.
By default Secrets are only base64-encoded and stored as plaintext in etcd — anyone with `get secrets` RBAC or etcd access can read them. To protect them: enable encryption-at-rest with a KMS provider (envelope encryption) so etcd holds ciphertext; tightly scope RBAC on secrets; and keep the source of truth in an external store such as Vault. The External Secrets Operator copies the value into a Kubernetes Secret, so it is still in etcd. To keep a value out of etcd, mount it straight from the store, for example with the Secrets Store CSI Driver without its optional sync to a Kubernetes Secret.

**Q: How do admission controllers enforce security, and what's the risk?**
**Short:** Mutating then validating webhooks intercept requests after authn/authz to reject non-compliant objects, but a slow or down webhook can block or silently allow writes.
After authn/authz, mutating then validating admission webhooks intercept the request before persistence. Validating admission (Gatekeeper and Kyverno webhooks, plus the built-in Pod Security Admission plugin, which is not a webhook) rejects non-compliant objects — e.g., Pods running as root, missing limits, or using unsigned images. The risk: a slow or unavailable webhook can block all writes (if `failurePolicy: Fail`) or silently allow violations (if `Ignore`), so webhook latency, availability, and failure policy must be designed carefully. That risk is the reason to express what you can as a `ValidatingAdmissionPolicy` or `MutatingAdmissionPolicy` instead: those evaluate CEL inside the API server itself, so there is no extra Deployment to keep highly available and no network hop in the write path.

**Q: How do you avoid storing long-lived cloud credentials in the cluster?**
**Short:** Workload identity federation like EKS IRSA or GKE Workload Identity binds a ServiceAccount to a cloud IAM role via OIDC, issuing short-lived rotated credentials with no static keys.
Use workload identity federation: EKS IRSA or GKE Workload Identity bind a Kubernetes ServiceAccount to a cloud IAM role via a projected OIDC token. The Pod assumes the role and gets short-lived, automatically-rotated cloud credentials — no static access keys in Secrets to leak. This eliminates the most commonly exfiltrated secret type. On EKS there are two supported bindings: IRSA, where the IAM role's trust policy names the cluster's OIDC provider, and EKS Pod Identity, where an association maps a ServiceAccount to a role and EKS itself owns the trust relationship — the latter is the simpler choice for new clusters because one role works across clusters without per-cluster trust-policy edits.

**Q: How does NetworkPolicy contribute to security?**
**Short:** NetworkPolicy lets you default-deny the otherwise-flat Pod network and explicitly allow only required flows, containing a compromised Pod's lateral movement.
By default all Pods can talk to all Pods (flat network), enabling lateral movement after a breach. NetworkPolicy lets you default-deny and explicitly allow only required flows (e.g., api→db on 5432), containing a compromised Pod. It's only enforced if the CNI supports it (Calico/Cilium). Remember to allow DNS egress when default-denying egress (see [kubernetes_networking](../kubernetes_networking/kubernetes_networking.md)).

**Q: What's the difference between Baseline and Restricted Pod Security Standards?**
**Short:** Baseline blocks known privilege escalations while staying broadly compatible, while Restricted additionally requires non-root, drops all capabilities, and restricts volume types.
Baseline blocks known privilege escalations (no host namespaces, no privileged containers, no hostPath) while staying broadly compatible — a sane default for most apps. Restricted is hardened further: requires non-root, drops all capabilities, requires seccomp `RuntimeDefault`, disallows privilege escalation, and restricts volume types — appropriate for security-sensitive or multi-tenant workloads, at the cost of needing apps to be well-behaved.

**Q: How would you secure a multi-tenant cluster?**
**Short:** Layer namespace-per-tenant Restricted PSA, default-deny NetworkPolicy, per-tenant RBAC, resource quotas, and sandboxed runtimes for untrusted workloads.
Layer controls: namespace-per-tenant with Restricted PSA; default-deny NetworkPolicy with explicit allows; per-tenant RBAC (no cross-namespace access); ResourceQuotas/LimitRanges to prevent resource starvation; separate node pools or sandboxed runtimes (gVisor/Kata) for untrusted workloads; encrypted secrets with tenant-scoped RBAC; and admission policy (Gatekeeper/Kyverno) enforcing all of it. For strong isolation (hostile tenants), separate clusters beat soft multi-tenancy.

**Q: How do you detect a compromise at runtime?**
**Short:** Runtime tools like Falco or Tetragon watch syscalls and events via eBPF, alerting on suspicious behavior such as a spawned shell or unexpected outbound connections.
Runtime security tools like Falco or Tetragon (eBPF) watch syscalls/events and alert on suspicious behavior — a shell spawned in a container, writes to sensitive paths, unexpected outbound connections, or privilege escalation attempts. They complement preventive controls (which reduce the chance of breach) by detecting the breaches that get through, feeding alerts into incident response.

**Q: What is the principle of least privilege in a Kubernetes context, concretely?**
**Short:** Every identity — ServiceAccounts, containers, network flows — gets only the narrow permissions it actually needs, verified with `kubectl auth can-i --list`.
Every identity gets the minimum it needs: ServiceAccounts bound to narrow Roles (specific verbs on specific resources, even `resourceNames`), `automountServiceAccountToken: false` when the app doesn't call the API, containers with dropped capabilities and non-root users, NetworkPolicies allowing only required flows, and no use of `cluster-admin` for workloads. You verify it with `kubectl auth can-i --list --as=<sa>`.

**Q: How do you audit a cluster's security posture?**
**Short:** Run `kube-bench` for CIS compliance, `kubectl auth can-i` for effective permissions, image scanning, and checks for root/privileged Pods and encryption.
Run `kube-bench` for CIS Benchmark compliance (control-plane and node config); enumerate dangerous bindings (`grep cluster-admin` in ClusterRoleBindings); use `kubectl auth can-i` to test effective permissions; scan images and running workloads with Trivy/Grype; check for Pods running as root/privileged; verify encryption-at-rest and audit logging are enabled; and review NetworkPolicy coverage. Continuous scanning (in CI and runtime) beats point-in-time audits.

**Q: What's "assume breach" and how does it shape design?**
**Short:** It architects the cluster to minimize what a compromised container can achieve, layering non-root, least-privilege RBAC, default-deny networking, and runtime detection.
It's the assumption that a container *will* be compromised, so you architect to minimize what that achieves rather than only trying to prevent it. Concretely: non-root + read-only + dropped caps (limit local damage), least-privilege RBAC + no auto-mounted token (limit cluster access), default-deny NetworkPolicy (limit lateral movement), encrypted/external secrets (limit data theft), and runtime detection (catch what gets through). Defense in depth so no single failure is catastrophic.

**Q: Three admission webhooks each set `timeoutSeconds: 10`. What's actually at risk, and how do you budget for it?**
**Short:** Mutating webhooks run in serial so their timeouts add up; validating webhooks run in parallel so they cost about the slowest one; any stall also triggers its failurePolicy.
It depends on the phase. Mutating webhooks are called in serial, so three mutating webhooks at the unset default of 10 seconds can add up to 30 seconds to a single write (more if one sets `reinvocationPolicy: IfNeeded` and is called again). The API server ends the write after 34 seconds in any case. Validating webhooks are called in parallel, so three validating webhooks at 10 seconds add about 10 seconds, the slowest one, not 30. Either way, any one of them stalling or crashing hits whatever `failurePolicy` says — `Fail` blocks every matching write cluster-wide, `Ignore` silently stops enforcing the policy the webhook exists to check. Budget by setting each webhook's `timeoutSeconds` (1-30 range) to the smallest value its own logic needs, choosing `failurePolicy` per webhook based on which failure mode — a blocked cluster or a silently unenforced policy — is worse for that specific check, and moving what you can to a `ValidatingAdmissionPolicy`/`MutatingAdmissionPolicy`, which has no timeout budget to spend because it never leaves the API server process.

**Q: Why did Kubernetes replace KMS v1 with KMS v2 for Secrets encryption?**
**Short:** KMS v1 called the external KMS on every write to get a fresh key, while KMS v2 derives a per-write key locally from a seed cached until the next KEK rotation.
KMS v1 generated a brand-new Data Encryption Key (DEK) for every Secret write and had to call the external KMS plugin over the network each time, which is why it needed a configurable DEK cache just to bound latency and KMS API cost. KMS v2 generates one random DEK seed at API server startup (and again only on a reported Key Encryption Key rotation), then derives a unique per-write key from that seed locally via HKDF — a cheap, deterministic, memoized computation instead of a network round trip — which is also why KMS v2 has no `cacheSize` knob to tune. The practical effect: KMS v2 removes the KMS-call-per-write bottleneck entirely while still giving every Secret its own unique key material.

**Q: Why is a pod-level user namespace a stronger control than `runAsNonRoot`, and what does it require?**
**Short:** runAsNonRoot only blocks UID 0 in the host's own UID space, while a user namespace maps in-container UIDs to unprivileged host UIDs, so even root-in-container has no host privilege.
`runAsNonRoot` forbids UID 0 inside the container, but the container's UID namespace is still the host's — a container running as UID 1000 is genuinely host UID 1000. `hostUsers: false` (stable in v1.36) instead gives the pod its own UID/GID namespace, mapping a 65,536-wide block per pod to unprivileged host UIDs, so a container can run as UID 0 internally while that UID resolves to an unprivileged, non-overlapping host identity — a kernel exploit or capability leak inherits no real host privilege. It needs a runtime that understands the mapping (containerd 2.0+/CRI-O 1.25+ — an older runtime silently ignores the field) and Linux 6.3 or later, where tmpfs supports idmapped mounts, and it cannot be combined with `hostNetwork`/`hostPID`/`hostIPC` on the same pod.

**Q: Pods can now mount an OCI artifact directly as a volume. What's the new security surface, and how do you treat it?**
**Short:** An OCI-artifact volume is pulled and trusted the same way a container image is, so it needs the same pull-auth, provenance, and admission-policy coverage as any container image.
The `image` volume source (GA in v1.36) lets a Pod mount an OCI artifact — config, model weights, static data — as a read-only volume without baking it into the container image, which means whoever controls that registry entry controls what the workload sees on disk just as surely as whoever controls a container image controls what it runs. Treat it identically: require pull secrets/registry auth the same as any image reference, verify signatures/provenance before trusting it, and confirm your admission policy actually inspects `spec.volumes[].image` — a policy engine that only scans `spec.containers[].image` has a blind spot for artifacts arriving through this newer path, and coverage there deserves the same audit as image-pull policy gets everywhere else.

---

## 13. Best Practices

- Enforce **Restricted Pod Security** (or Baseline minimum) per namespace; harden every `securityContext` (non-root, read-only, drop caps, seccomp).
- Apply **least-privilege RBAC**; never bind workloads to `cluster-admin`; set `automountServiceAccountToken: false` when unused.
- **Encrypt Secrets at rest** (KMS), scope secret RBAC tightly, prefer **external secret stores** (Vault/ESO).
- Use **IRSA/Workload Identity** instead of static cloud keys.
- **Default-deny NetworkPolicy** with explicit allows (including DNS).
- Enforce policy at admission (**Gatekeeper/Kyverno**): no root, required limits, signed images only.
- **Scan images** (Trivy) and run **runtime detection** (Falco/Tetragon); audit with **kube-bench**.
- For untrusted/multi-tenant workloads, use **sandboxed runtimes** (gVisor/Kata) or separate clusters.

---

## 14. Case Study

### Scenario: A compromised dependency in one service leads to cluster-wide cryptojacking

A node-js service pulls a malicious npm dependency that executes a reverse shell on startup. Within an hour, cryptomining Pods appear across the cluster and the cloud bill spikes. Post-incident analysis traces the escalation path.

**Escalation chain** (BROKEN posture):

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    dep(["malicious npm dependency"]) --> rce("RCE in web container<br/>root, writable rootfs")
    rce --> token("reads auto-mounted<br/>ServiceAccount token")
    token --> admin("SA bound to cluster-admin<br/>never reverted")
    admin --> miner("kubectl create deployment miner<br/>--replicas=50, all namespaces")
    miner --> spread(["miners reach internet<br/>+ other Pods, flat network"])
    admin --> exfil(["reads S3 creds from<br/>base64 Secret, data exfil"])

    class dep frozen
    class rce,token,admin,miner lossN
    class spread,exfil lossN
```

One over-privileged binding (step 3) is the pivot: it enables both the cluster-wide miner spread (steps 4-5) and the Secret-read exfiltration attempt (step 6).

```yaml
# BROKEN: the conditions that allowed full escalation.
# - container: runAsUser 0 (root), no dropped caps, writable rootfs
# - ServiceAccount: bound to cluster-admin, token auto-mounted
# - namespace: no Pod Security enforcement, no NetworkPolicy
# - secrets: cloud keys in a plain (b64) Secret, broad get-secrets RBAC
```

```yaml
# FIX: defense in depth so the SAME RCE is contained to one workload.
# 1) Hardened workload (limits local damage):
securityContext:
  runAsNonRoot: true
  runAsUser: 10001
  allowPrivilegeEscalation: false
  readOnlyRootFilesystem: true
  capabilities: {drop: ["ALL"]}
  seccompProfile: {type: RuntimeDefault}
---
# 2) Least-privilege SA, no token mount (limits cluster access):
apiVersion: v1
kind: ServiceAccount
metadata: {name: web-sa, namespace: shop}
automountServiceAccountToken: false       # web never calls the API
# (RBAC: none, or a narrow Role -- definitely NOT cluster-admin)
---
# 3) Namespace enforces Restricted + default-deny egress (limits lateral movement + exfil):
apiVersion: v1
kind: Namespace
metadata:
  name: shop
  labels: {pod-security.kubernetes.io/enforce: restricted}
---
# 4) Cloud creds via IRSA (no static keys to steal) + secrets encrypted at rest + scoped RBAC.
#    Runtime detection (Falco) alerts on "shell spawned in container" / outbound to mining pools.
```

**Outcome:** with the hardened posture, the same compromised dependency yields only a non-root shell in one container with no API token, no network path to other Pods or the internet beyond what's allowed, no readable cloud keys, and a Falco alert firing within seconds. The breach is contained to one workload instead of becoming a cluster takeover — and admission policy (Gatekeeper) would have *rejected* the root container and unsigned image in the first place.

**Contained chain** (HARDENED posture, same RCE):

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    dep2(["same malicious<br/>npm dependency"])
    rce2("RCE limited to<br/>non-root shell, read-only rootfs")
    contained2(["breach contained<br/>to one workload"])

    dep2 --> rce2
    rce2 -->|"no SA token<br/>automount disabled"| contained2
    rce2 -->|"no lateral path<br/>NetworkPolicy deny"| contained2
    rce2 -->|"nothing to steal<br/>IRSA + encrypted Secret"| contained2
    rce2 -.->|"Falco alert<br/>within seconds"| contained2

    class dep2 frozen
    class rce2 lossN
    class contained2 train
```

The same exploit that took over the cluster in the BROKEN chain now dead-ends at three independent controls, with detection as a fourth, parallel layer.

**Discussion questions:**
1. Which single control would have most limited the blast radius, and why isn't relying on it alone sufficient?
2. How does `automountServiceAccountToken: false` break the escalation chain specifically?
3. How would signed-image admission + image scanning (see [devsecops_and_supply_chain_security](../devsecops_and_supply_chain_security/devsecops_and_supply_chain_security.md)) have prevented the malicious dependency from running at all?

---

**Cross-references:** [runtime_security_and_ebpf_observability](../runtime_security_and_ebpf_observability/runtime_security_and_ebpf_observability.md) (Falco, Tetragon, seccomp and AppArmor detection and enforcement), [certificate_and_pki_lifecycle](../certificate_and_pki_lifecycle/certificate_and_pki_lifecycle.md) (certificate and token TTLs, cert-manager), [kubernetes_networking](../kubernetes_networking/kubernetes_networking.md) (NetworkPolicy segmentation), [secrets_management](../secrets_management/secrets_management.md) (Vault, ESO, encryption), [policy_as_code_and_compliance](../policy_as_code_and_compliance/policy_as_code_and_compliance.md) (Gatekeeper/Kyverno admission), [devsecops_and_supply_chain_security](../devsecops_and_supply_chain_security/devsecops_and_supply_chain_security.md) (image scanning/signing), [container_runtimes_and_oci](../container_runtimes_and_oci/container_runtimes_and_oci.md) (sandboxed runtimes), [linux_and_os_fundamentals](../linux_and_os_fundamentals/linux_and_os_fundamentals.md) (capabilities, non-root).
