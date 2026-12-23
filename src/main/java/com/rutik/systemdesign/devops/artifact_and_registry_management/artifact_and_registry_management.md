# Artifact & Registry Management

> Phase 3 — CI/CD & GitOps · Difficulty: Intermediate

> **Version anchor (2026-11-25).** Docker Hub pull limits per 6 hours: **100 for unauthenticated pulls per IPv4 address or IPv6 /64**, 200 for authenticated Personal accounts, unlimited for Pro, Team and Business. **Harbor v2.15.5** (2026-11-12) is the current self-hosted OCI registry release. Examples use `node:26`, the active Node.js LTS line since 2026-10-28. Checked 2026-12-06: `KubeletEnsureSecretPulledImages` is beta and on by default since Kubernetes 1.35, and ServiceAccount tokens for kubelet credential providers are beta since 1.34. Checked 2026-12-23: **ORAS v1.5.0** (2026-12-16) is current.

Build outputs — container images, language packages (npm/Maven/PyPI), Helm charts, OS packages — are **artifacts** that must be stored, versioned, secured, and promoted from build to production. Artifact repositories (Artifactory, Nexus) and container registries (ECR, GAR, Harbor) are the system of record for "what can run." Getting versioning, immutability, retention, and promotion right is what makes "build once, promote the same artifact" (see [ci_cd_fundamentals](../ci_cd_fundamentals/ci_cd_fundamentals.md)) actually work.

---

## 1. Concept Overview

An **artifact** is the immutable, versioned output of a build. A **repository/registry** stores artifacts, serves them to builds and clusters, and provides:

- **Hosting** — your own published artifacts (internal libraries, images, charts).
- **Proxying/caching** — a pull-through cache of public registries (Docker Hub, npmjs, Maven Central) so builds don't depend on (or get rate-limited by) the public internet.
- **Virtual/aggregated repos** — one URL fronting hosted + proxied repos.
- **Metadata & promotion** — labels, properties, and the ability to move an artifact through `dev → staging → prod` *without rebuilding*.
- **Security** — RBAC, vulnerability scanning, signing/verification, retention/cleanup.

Two overlapping product categories: **universal artifact managers** (JFrog Artifactory, Sonatype Nexus) that handle many package types, and **container registries** (AWS ECR, Google Artifact Registry, Harbor, GHCR) specialized for OCI images (which now also store Helm charts and other OCI artifacts).

Versioning and lineage for model weights, datasets, and prompts are covered in [Artifact Versioning and Lineage](../../mlops/artifact_versioning_and_lineage/artifact_versioning_and_lineage.md), and model registries and model packaging in [Model Registry and Packaging](../../mlops/model_registry_and_packaging/model_registry_and_packaging.md).

---

## 2. Intuition

> **One-line analogy**: An artifact registry is a bonded warehouse for finished goods. Each item has an immutable serial number (digest/version), a paper trail (provenance/metadata), and a customs process to move it from the bonded zone (dev) to the showroom (prod) — you never re-manufacture the item at the showroom door, you ship the exact crate that passed inspection.

**Mental model**: The registry is the boundary between "built" and "deployed." CI pushes a versioned, immutable artifact in; CD pulls the *same* artifact out for each environment. Promotion is metadata/movement, not a rebuild. A proxy/cache layer insulates you from public-registry outages and rate limits, and retention policies stop storage from growing forever.

**Why it matters**: Without a controlled registry you get untraceable deploys (`latest` tags that change underneath you), supply-chain risk (pulling unverified public images directly), build fragility (Docker Hub rate limits or an npm outage breaks CI), and runaway storage cost. The registry is also a prime supply-chain attack target — it's where "what runs in prod" is decided.

**Key insight**: **Mutable tags are the enemy of reproducibility.** `myapp:latest` (or even `myapp:1.4`) can be re-pushed to point at different bytes. Pin and promote by **immutable digest** (`sha256:...`), enforce tag immutability where possible, and you get traceability ("this exact digest is in prod"), reproducibility, and a foundation for signing/verification.

---

## 3. Core Principles

1. **Artifacts are immutable and versioned.** Identify by digest or unique version, never a moving tag.
2. **Build once, promote — don't rebuild.** Move the same artifact through environments via metadata.
3. **Proxy/cache public dependencies.** Insulate builds from public-registry outages, rate limits, and removals.
4. **Secure the registry.** RBAC, scanning, signing/verification, and admission gating on what runs.
5. **Retention is mandatory.** Without cleanup policies, artifact storage grows without bound.
6. **The registry is supply-chain critical.** Treat provenance, signing, and access control as first-class.

---

## 4. Types / Architectures / Strategies

### Repository types

| Type | Purpose |
|------|---------|
| Hosted/local | Your published artifacts |
| Remote/proxy | Pull-through cache of a public registry (Docker Hub, npm, Maven Central) |
| Virtual/aggregated | Single URL fronting hosted + proxied repos |

### Tools

| Tool | Focus |
|------|-------|
| JFrog Artifactory | Universal (Docker, npm, Maven, PyPI, Helm, generic), promotion, replication |
| Sonatype Nexus | Universal artifact manager |
| AWS ECR / Google Artifact Registry | Cloud-native OCI registries (IAM-integrated, scanning) |
| Harbor | Self-hosted OCI registry (scanning, signing, RBAC, replication) |
| GHCR / GitLab Registry | SCM-integrated container registries |

### Promotion models

| Model | How |
|-------|-----|
| Repo-per-stage | Copy/move artifact `docker-dev → docker-prod` repos on gate pass |
| Property/label promotion | Tag the same artifact `status=prod` (Artifactory properties) |
| Registry replication | Replicate verified images to a prod/region registry |

---

## 5. Architecture Diagrams

**Build-once, promote across registries (no rebuild)**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    A([CI build]) -->|"push"| B([dev registry<br/>app@sha256:abc])
    B --> C(scan Trivy<br/>+ sign cosign)
    C --> D{gate: scan passed<br/>and signed?}
    D -->|"yes"| E(promote:<br/>copy same digest)
    D -->|"no"| R(build blocked)
    E --> F([prod registry<br/>app@sha256:abc])
    F --> G([cluster admission:<br/>signed + scanned only])

    class A io
    class B,F base
    class C,D mathOp
    class E,G train
    class R lossN
```

*The exact digest that clears the scan-and-sign gate is copied — never rebuilt — into the prod registry, and cluster admission enforces that only signed, scanned digests from that registry are allowed to run.*

**Proxy/cache insulating builds from public registries**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    A([build]) -->|"pull"| B(virtual repo)
    B --> C{cache hit?}
    C -->|"hit"| D([served locally<br/>fast, no rate limit])
    C -->|"miss"| E(remote proxy)
    E --> F([Docker Hub, npm,<br/>Maven Central])
    F -.->|"caches result<br/>for next time"| B

    class A io
    class B base
    class C mathOp
    class D train
    class E req
    class F frozen
```

*A cache hit is served locally with no rate-limit exposure; a miss falls through to the remote proxy and the public registry, whose result is cached for next time — so a public-registry outage or rate limit no longer blocks the build.*

**Artifact lifecycle: build to rollback or retirement**

```mermaid
stateDiagram-v2
    [*] --> Built
    Built --> Pushed: push tag + digest
    Pushed --> Scanned: Trivy scan
    Scanned --> Blocked: CVE found, exit 1
    Scanned --> Signed: clean, cosign sign
    Signed --> Promoted: copy same digest to prod
    Promoted --> Deployed: cluster admission, signed + scanned only
    Deployed --> RolledBack: incident, redeploy prior digest
    RolledBack --> Deployed: prior digest verified good
    Deployed --> Expired: retention policy, age or count threshold
    Blocked --> [*]
    Expired --> [*]
```

*One digest moves through every state here without ever being rebuilt: a failed scan blocks it before signing, a bad deploy rolls back to the exact prior digest instead of an unknown rebuild, and retention only expires it once enough newer releases exist.*

---

## 6. How It Works — Detailed Mechanics

### Pin and promote by digest (not tag)

```bash
# CI: build, capture the IMMUTABLE digest, push.
docker build -t registry.example.com/dev/app:${GIT_SHA} .
docker push registry.example.com/dev/app:${GIT_SHA}
DIGEST=$(docker inspect --format='{{index .RepoDigests 0}}' registry.example.com/dev/app:${GIT_SHA})
# DIGEST = registry.example.com/dev/app@sha256:abc123...

# Scan + sign the exact digest:
trivy image --exit-code 1 --severity HIGH,CRITICAL "$DIGEST"   # fail build on serious CVEs
cosign sign "$DIGEST"                                          # supply-chain signature

# Promote the SAME digest to prod (copy, not rebuild), with its signature and attestations (referrers).
# `crane copy` moves only the image, so admission in prod would find no signature.
oras cp --include-referrers "$DIGEST" registry.example.com/prod/app:${GIT_SHA}
# Deploy references the digest -> prod runs exactly what was scanned and signed.
```

### Enforce tag immutability (ECR example)

```hcl
resource "aws_ecr_repository" "app" {
  name                 = "app"
  image_tag_mutability = "IMMUTABLE"      # re-pushing a tag is rejected -> no silent swaps
  image_scanning_configuration { scan_on_push = true }
}
```

### Retention / lifecycle (stop unbounded growth)

```json
// ECR lifecycle policy: expire untagged images after 14 days; keep last 30 prod images.
{
  "rules": [
    {"rulePriority": 1, "selection": {"tagStatus": "untagged", "countType": "sinceImagePushed",
      "countUnit": "days", "countNumber": 14}, "action": {"type": "expire"}},
    {"rulePriority": 2, "selection": {"tagStatus": "tagged", "tagPrefixList": ["prod"],
      "countType": "imageCountMoreThan", "countNumber": 30}, "action": {"type": "expire"}}
  ]
}
```

### Pull-through cache (insulate from public outages/rate limits)

A pull-through cache is a remote repository that fetches an image from the public registry on the first pull and serves later pulls from its own storage. ECR creates one rule per upstream and Region:

```bash
# Docker Hub needs credentials: store a Docker Hub access token as a Secrets Manager secret.
# The secret name must start with ecr-pullthroughcache/ and be in the same account and Region.
aws ecr create-pull-through-cache-rule \
  --ecr-repository-prefix docker-hub \
  --upstream-registry-url registry-1.docker.io \
  --credential-arn "$DOCKERHUB_SECRET_ARN" \
  --region us-east-1

# Public registries without auth need no secret.
aws ecr create-pull-through-cache-rule \
  --ecr-repository-prefix k8s --upstream-registry-url registry.k8s.io --region us-east-1
```

```dockerfile
# Before: FROM node:26   (an official image lives under library/ on Docker Hub)
FROM 111122223333.dkr.ecr.us-east-1.amazonaws.com/docker-hub/library/node:26
```

The first pull creates the repository `docker-hub/library/node` in ECR and caches the image. Later pulls come from ECR and use IAM, not Docker Hub's anonymous limit. Add a repository creation template so cached repositories get your lifecycle policy and scan settings. Artifactory and Nexus do the same with a remote (proxy) repository, and Harbor with a proxy cache project.

**Worked example: when a CI fleet hits the Docker Hub limit.** Docker Hub counts a pull as one `GET` of a manifest. Unauthenticated pulls are limited to 100 per 6 hours per IPv4 address. CI runners in private subnets reach the internet through a NAT gateway, so they all share its public IP.

```
  Assumptions
    400 CI jobs/hour, each pulls 3 images from Docker Hub
    all runners leave through 1 NAT gateway  ->  1 public IPv4

  Pull rate through the NAT IP
    400 x 3                        = 1,200 pulls/hour
    limit                          = 100 pulls / 6 h per IP
    time to exhaust the limit      = 100 / 1,200 h  = 5 minutes
    blocked for the rest of the window: 5 h 55 min of "toomanyrequests"

  Authenticated Personal account (200 / 6 h): 200 / 1,200 h = 10 minutes. Still not enough.

  With a pull-through cache, 12 distinct images in use
    upstream pulls                 = about 12 (one per image on first pull, plus refreshes)
    CI pulls served from ECR       = 1,200/hour, under IAM, no Docker Hub limit
```

The arithmetic shows why the fix is a cache and not a paid account alone. A paid Docker Hub plan raises the limit, but the cache also removes Docker Hub from the build's critical path, so a Docker Hub outage no longer stops CI.

### Provenance & SBOM attach (supply chain)

```bash
syft scan "$DIGEST" -o spdx-json > sbom.json     # generate SBOM
cosign attest --predicate sbom.json --type spdxjson "$DIGEST"   # attach signed SBOM attestation
# --type must match the SBOM encoding: spdxjson for SPDX JSON, spdx for SPDX tag-value,
# cyclonedx for CycloneDX JSON. A mismatch signs fine and fails at verify/decode time.
# Admission can later verify both the signature AND the SBOM attestation (see devsecops module).
```

### Dependency confusion: how a public package beats a private one

In February 2021 Alex Birsan showed that he could run code inside more than 35 organizations, including Apple, Microsoft, PayPal, Shopify, Netflix, Yelp and Uber, all under bug bounty or pre-approved test terms. He collected over $130,000 in bounties. He found internal package names in leaked `package.json` files and public JavaScript, published packages with the same names and a higher version on npm, PyPI and RubyGems, and the build systems installed them.

The mechanism is version resolution across more than one source:

1. A build is set up to read from the internal registry and the public one.
2. The internal registry has `acme-billing` at `1.4.2`. The attacker publishes `acme-billing` at `99.0.0` on the public registry.
3. The resolver sees both and picks the highest version that satisfies the constraint, `99.0.0`.
4. The package's install script runs on the build agent or developer laptop.

<!-- clip highest-version-wins-from-any-index -->

`pip install --extra-index-url` is the classic case: pip treats every index as equal and takes the highest version from any of them. Fixes, from most to least important:

| Fix | How |
|-----|-----|
| One source per package name | Point every client at one virtual repository only (`--index-url`, not `--extra-index-url`). Configure the virtual repository so internal names never resolve from the public proxy: Artifactory exclude patterns on the remote repository or priority resolution on the local one, Nexus routing rules |
| Scopes and namespaces | npm: put internal packages under a scope you own and pin that scope to the internal registry. Maven: use a `groupId` from a domain you own |
| Claim the public name | Register the scope or organization on npm and the project names on PyPI, so nobody else can publish them |
| Resolver that stops at the first index | uv's default index strategy uses the first index that has the package and does not compare versions across indexes |
| Lockfiles with hashes | `package-lock.json` integrity hashes and `pip install --require-hashes` refuse a different artifact, even with the same name and version |

```ini
# .npmrc: every @acme package comes only from the internal registry
@acme:registry=https://npm.internal.example.com/
registry=https://npm.internal.example.com/   # public packages through the internal proxy
```

### `imagePullSecrets` and kubelet credential providers

The kubelet, not the Pod, pulls the image. It gets registry credentials from one of two places.

**A Secret on the Pod or its ServiceAccount.** The Secret has type `kubernetes.io/dockerconfigjson` and must be in the Pod's namespace.

```bash
kubectl create secret docker-registry regcred -n payments \
  --docker-server=registry.example.com --docker-username=ci-puller --docker-password="$TOKEN"
# Attach it to the ServiceAccount: every new Pod that uses it gets the secret added.
kubectl patch serviceaccount default -n payments \
  -p '{"imagePullSecrets":[{"name":"regcred"}]}'
```

The ServiceAccount admission plugin copies `imagePullSecrets` from the ServiceAccount into each new Pod, so patching the ServiceAccount does not change Pods that already exist. A Secret in another namespace is invisible to the Pod.

**A kubelet credential provider plugin.** For cloud registries, a static Secret is the wrong tool: an ECR authorization token is valid for 12 hours, so a Secret made from one breaks the next day. The kubelet instead runs an exec plugin that returns fresh credentials for matching image names:

```yaml
# /etc/kubernetes/credential-provider.yaml, passed with
#   --image-credential-provider-config=... --image-credential-provider-bin-dir=/usr/local/bin
apiVersion: kubelet.config.k8s.io/v1
kind: CredentialProviderConfig
providers:
  - name: ecr-credential-provider
    matchImages: ["*.dkr.ecr.*.amazonaws.com"]
    defaultCacheDuration: "12h"
    apiVersion: credentialprovider.kubelet.k8s.io/v1
```

Managed node images (EKS, GKE, AKS) ship and configure their provider, which is why pulls from the cloud's own registry work with no Secret. Since Kubernetes 1.34 (beta, on by default) a provider can also receive the Pod's ServiceAccount token, so the credential can be scoped per workload instead of per node.

**Cached images and `IfNotPresent`.** Without extra checks, a Pod with `imagePullPolicy: IfNotPresent` can start a private image that another Pod already pulled to the node, with no credentials at all. `KubeletEnsureSecretPulledImages` (beta and on by default since 1.35) makes the kubelet check that the Pod's credentials were the ones used for a successful pull before it reuses the image. The kubelet's `imagePullCredentialsVerificationPolicy` sets how strict this is, from `NeverVerify` to `AlwaysVerify`. The default, `NeverVerifyPreloadedImages`, skips only images that were pulled outside the kubelet.

<!-- clip cached-image-needs-no-password -->

### Air-gapped mirroring

An air-gapped cluster has no route to any public registry. Images must cross the gap as files and land in an internal registry that the nodes use as a mirror.

```bash
# Connected side: copy the image AND its signatures and attestations (referrers) to an OCI layout on disk.
oras cp --include-referrers \
  --to-oci-layout registry.example.com/prod/app@sha256:4f1c... ./transfer/app:1.8.0

# Or many images from a list with skopeo:
skopeo sync --all --src yaml --dest dir images.yaml ./transfer     # --all keeps every platform

# Move ./transfer across the gap (approved media, data diode), then on the isolated side:
oras cp --include-referrers --from-oci-layout ./transfer/app:1.8.0 registry.internal/prod/app:1.8.0
```

The digest does not change in the copy because it is the hash of the content. A manifest that pins `@sha256:4f1c...` and a cosign signature made on the connected side both stay valid on the isolated side. That is the main reason to pin by digest in an air-gapped flow: the same reference works in both environments, and verification proves that nothing changed in transit. Copy the referrers too, or admission policies that require a signature will reject every image.

Nodes keep their original image names, and containerd redirects the pull to the mirror:

```toml
# /etc/containerd/certs.d/docker.io/hosts.toml
# (containerd config.toml: [plugins."io.containerd.cri.v1.images".registry] config_path = "/etc/containerd/certs.d")
server = "https://registry-1.docker.io"     # unreachable in the air gap; remove it to fail fast

[host."https://registry.internal"]
  capabilities = ["pull", "resolve"]         # "resolve" lets this host turn tags into digests
  ca = "/etc/containerd/certs.d/docker.io/internal-ca.crt"
```

A host with only `pull` serves content by digest but cannot resolve a tag, which is the safer setting for a mirror you trust less. Create one directory per upstream (`docker.io`, `registry.k8s.io`, `quay.io`), or a `_default` directory that applies to every registry.

---

## 7. Real-World Examples

- **Docker Hub rate-limit outages**: many teams hit anonymous/free pull limits in CI and migrated to a pull-through cache (ECR/Artifactory) so builds stopped failing with `toomanyrequests`.
- **Artifactory promotion pipelines**: enterprises promote the same artifact across `dev → staging → release` repos by setting properties/labels on a gate pass — never rebuilding — with replication to regional/prod instances.
- **Harbor with cosign + Trivy**: self-hosted registries scan on push and store signatures, and clusters admit only signed, scan-clean images (Connaisseur/Kyverno verify-images) — see [devsecops_and_supply_chain_security](../devsecops_and_supply_chain_security/devsecops_and_supply_chain_security.md).
- **Language package registries**: internal npm/PyPI/Maven repos host private packages and proxy public ones, so a public package yank/outage doesn't break builds and internal libs are access-controlled.

---

## 8. Tradeoffs

| Decision | Option A | Option B | Key factor |
|----------|----------|----------|-----------|
| Identifier | Mutable tag (convenient) | Immutable digest (reproducible) | Always promote by digest |
| Registry | Cloud-native (ECR/GAR, IAM) | Self-hosted (Harbor/Artifactory) | Cloud integration vs control/multi-type |
| Manager | Artifactory/Nexus (universal) | Per-type registries | Many package types vs simplicity |
| Promotion | Copy across repos | Property/label same artifact | Storage cost vs simplicity |
| Public deps | Proxy/cache (resilient) | Direct pull (simple) | Build reliability + rate limits |
| Retention | Aggressive cleanup | Keep everything | Cost vs auditability/rollback depth |

---

## 9. When to Use / When NOT to Use

**Invest in artifact/registry management when:** any team running CI/CD at scale, pulling many public dependencies (rate-limit/outage risk), needing reproducible/traceable deploys, supply-chain security, or multi-region/multi-cluster distribution.

**Keep it simple when:** a tiny project can use the cloud's default registry (ECR/GHCR) with scan-on-push and a basic lifecycle policy — you don't need a full Artifactory deployment. Don't run heavyweight self-hosted managers without the need or ops capacity; don't skip retention (storage grows silently) or rely on `latest` (untraceable).

---

## 10. Common Pitfalls

**Pitfall 1 — Deploying mutable `latest`/floating tags.**

```yaml
# BROKEN: prod references a mutable tag -> the bytes can change underneath you;
# you can't say which build is running, and a re-push silently changes prod on next pull.
image: registry.example.com/prod/app:latest
```

```yaml
# FIX: reference an immutable digest (and enforce tag immutability in the registry).
image: registry.example.com/prod/app@sha256:abc123...   # exact, traceable, signable
```

<!-- clip tag-moves-digest-stays -->

**Pitfall 2 — No pull-through cache; public rate limits break CI intermittently.** A busy CI fleet pulling base images directly from Docker Hub hits anonymous rate limits and fails with `toomanyrequests` at random. FIX: configure a pull-through cache/proxy repo so builds pull cached layers locally and survive public-registry throttling/outages.

**Pitfall 3 — No retention policy; storage (and cost) grow unbounded.** Every CI run pushes an image; untagged/old images accumulate into terabytes. FIX: lifecycle policies — expire untagged images after N days, keep the last N tagged releases per repo — and exempt signed/prod artifacts you need for rollback/audit.


**Pitfall 4: `--extra-index-url` opens the door to dependency confusion.** A Python build reads internal packages from a private index and everything else from PyPI. Someone publishes the internal package name on PyPI with a higher version, and the next build installs it and runs its code on the CI agent.

```bash
# BROKEN: pip merges both indexes and installs the highest version from either one
pip install --extra-index-url https://pypi.internal.example.com/simple acme-billing
```

```bash
# FIX: one index only, a virtual repo that never resolves internal names from the public proxy,
# plus hash-pinned requirements so a different artifact is refused
pip install --index-url https://pypi.internal.example.com/simple \
  --require-hashes -r requirements.lock
```

Also register the internal names on the public registry, so the attack has nothing to publish into.

**Pitfall 5: An `imagePullSecret` built from an ECR token.** A team copies the output of `aws ecr get-login-password` into a `docker-registry` Secret, and every new Pod pulls fine. The next day, Pods on new nodes fail with `ImagePullBackOff` and `no basic auth credentials`, while Pods on old nodes keep running from the node cache. The ECR token expired after 12 hours. FIX: delete the Secret and use the node's ECR credential provider (or, off AWS nodes, a controller that refreshes the Secret on a schedule), and give the node or workload role `ecr:GetAuthorizationToken` plus pull rights on the repository.

---

## 11. Technologies & Tools

| Tool | Purpose |
|------|---------|
| JFrog Artifactory / Sonatype Nexus | Universal artifact management, promotion, replication |
| AWS ECR / Google Artifact Registry / ACR | Cloud-native OCI registries (IAM, scan-on-push) |
| Harbor | Self-hosted OCI registry (scan, sign, RBAC, replication) |
| GHCR / GitLab Registry | SCM-integrated registries |
| Trivy / Grype | Vulnerability scanning (see [devsecops_and_supply_chain_security](../devsecops_and_supply_chain_security/devsecops_and_supply_chain_security.md)) |
| cosign / Sigstore | Sign/verify images and attestations (keyless OIDC by default) |
| Notation (Notary Project) | OCI-native signing on an x.509/PKI trust model — the alternative to cosign where an existing CA hierarchy is mandated |
| syft | SBOM generation (SPDX, CycloneDX) |
| crane / skopeo | Copy/inspect images without a daemon |
| ORAS (`oras cp --include-referrers`) | Copy OCI artifacts with their signatures and attestations, to and from OCI layouts on disk |
| Kubelet credential providers (`ecr-credential-provider` and cloud equivalents) | Short-lived registry credentials for the kubelet without static Secrets |
| containerd `hosts.toml` | Per-registry mirror and CA configuration on each node |

---

## 12. Interview Questions with Answers

**Q: Why promote by digest instead of tag?**
**Short:** A digest is immutable and content-addressed, while a tag can be repointed at different bytes at any time, so only digest-based promotion guarantees reproducibility.
Tags are mutable — `app:1.4` or `app:latest` can be re-pushed to point at different bytes, so you can't guarantee what's running or reproduce a build. A digest (`sha256:...`) is content-addressed and immutable: it always refers to exactly the same bytes. Promoting and deploying by digest gives traceability ("this exact digest is in prod"), reproducibility, and a stable target to sign and verify.

**Q: What does "build once, promote the artifact" require from the registry?**
**Short:** The registry must store the artifact immutably by digest and let it move across environments without rebuilding, so every stage runs the exact same tested bytes.
The registry must store the immutable artifact (by digest) and allow you to move/copy or label it across environments without rebuilding — via repo-per-stage copies, property/label promotion (Artifactory), or replication. The deploy for each environment references the same digest. This ensures prod runs exactly what was tested and scanned, eliminating "rebuilt a different binary for prod" bugs.

**Q: Why use a pull-through cache / proxy repository?**
**Short:** It caches public-registry artifacts locally, giving resilience to outages and rate limits, faster pulls, and a control point to scan what enters the environment.
It caches artifacts from public registries (Docker Hub, npm, Maven Central) locally, so builds don't depend on the public internet for every pull. Benefits: resilience to public-registry outages and removals (yanked packages), immunity to anonymous rate limits (Docker Hub throttles unauthenticated pulls, breaking busy CI), faster pulls, and a control point for scanning/allow-listing what enters your environment.

**Q: What is dependency confusion, and how do you prevent it?**
**Short:** A build that resolves one package name from internal and public registries picks the highest version, so an attacker publishes the internal name publicly with a higher version and their code runs.
Alex Birsan showed it in 2021 against more than 35 organizations, including Apple, Microsoft and PayPal: he found internal package names, published them on npm, PyPI and RubyGems with high version numbers, and build systems installed them because resolvers pick the highest version across all configured sources. `pip --extra-index-url` is the classic trigger. Prevent it by pointing clients at one virtual repository that never resolves internal names from the public proxy (Artifactory exclude patterns or priority resolution, Nexus routing rules), using npm scopes and Maven group IDs you own, registering your internal names on the public registries, and installing from lockfiles with hashes. A resolver that stops at the first index, such as uv's default, also blocks it.

**Q: A Pod gets `ImagePullBackOff` from a private registry although an `imagePullSecret` exists. What do you check?**
**Short:** Check that the Secret is in the Pod's namespace, has type kubernetes.io/dockerconfigjson with the right server, is attached to this Pod or its ServiceAccount, and holds a token that has not expired.
The kubelet only sees Secrets in the Pod's own namespace, and the server in the Secret must match the image's registry host. A Secret attached to the ServiceAccount is copied into Pods only when they are created, so Pods from before the change do not have it. Run `kubectl get pod -o jsonpath='{.spec.imagePullSecrets}'` to see what the Pod really has, and read the event text: `unauthorized` or `no basic auth credentials` means wrong or expired credentials. For a cloud registry, a Secret built from a short-lived token (an ECR token lasts 12 hours) is the usual cause; use the kubelet credential provider instead.

**Q: What is a kubelet credential provider, and why is it better than a static `imagePullSecret` for ECR, GAR or ACR?**
**Short:** It is an exec plugin the kubelet runs to get fresh registry credentials for matching image names, so nothing long-lived sits in a Secret and short-lived cloud tokens never go stale.
The kubelet reads a `CredentialProviderConfig` (`kubelet.config.k8s.io/v1`) that maps image patterns such as `*.dkr.ecr.*.amazonaws.com` to a plugin binary. On a pull it runs the plugin, which uses the node's cloud identity to get a token, and caches the result for the returned or default duration. ECR tokens expire after 12 hours, so a Secret built from one fails the next day while the plugin keeps working. Since Kubernetes 1.34 the plugin can also receive the Pod's ServiceAccount token, which lets credentials follow the workload instead of the node. Managed node images configure the provider for their own registry.

**Q: How do you get images into an air-gapped cluster without breaking signature verification?**
**Short:** Copy images by digest together with their referrers to an OCI layout on disk, import them into the internal registry, and point containerd at it with hosts.toml; digests and signatures stay valid.
A digest is the hash of the content, so copying an image to another registry does not change it, and a cosign signature or attestation made on the connected side still verifies on the isolated side. Use `oras cp --include-referrers --to-oci-layout` (or `skopeo sync --all` for lists of images) to write images and their signatures to disk, carry the files across, and push them with `--from-oci-layout`. On each node, a `hosts.toml` under `/etc/containerd/certs.d/<registry>/` sends pulls for `docker.io` or `registry.k8s.io` to the internal mirror, so manifests keep their original image names. If you forget the referrers, admission policies that require signatures reject every image.

**Q: Why can a Pod start a private image it has no credentials for, and what closes that gap?**
**Short:** With imagePullPolicy IfNotPresent the kubelet reuses an image another Pod already pulled to the node; KubeletEnsureSecretPulledImages makes it check the Pod's own credentials before reuse.
Without extra checks, the image cache on a node is shared by every Pod that lands there, so a Pod in another namespace with no `imagePullSecret` can run a private image that a different team pulled earlier. The `KubeletEnsureSecretPulledImages` feature, beta and on by default since Kubernetes 1.35, records which credentials pulled each image and requires a matching successful pull for the requesting Pod, re-pulling from the registry if needed. The kubelet's `imagePullCredentialsVerificationPolicy` sets the strictness; the default `NeverVerifyPreloadedImages` exempts only images pulled outside the kubelet. Before this feature, the common workaround was `imagePullPolicy: Always` on sensitive workloads.

**Q: How do you stop a registry's storage from growing forever?**
**Short:** Retention and lifecycle policies expire untagged images and keep only the last N tagged releases per repo, exempting signed prod artifacts needed for rollback.
Apply retention/lifecycle policies: expire untagged images after N days (CI churn), keep only the last N tagged releases per repo, and exempt signed/prod artifacts needed for rollback and audit. Without this, every CI push accumulates, ballooning storage cost. Cloud registries (ECR lifecycle policies) and Artifactory/Nexus all support rule-based cleanup.

**Q: Why is the registry a supply-chain security concern?**
**Short:** It decides what can run in production, so unverified images, mutable tags, weak access control, and missing provenance all become paths for an attacker.
It decides "what can run in production." Risks: pulling unverified public images (malware/typosquats), mutable tags swapped to malicious content, weak access control letting attackers push images, and missing provenance. Defenses: scan on push (Trivy), sign images and attach SBOMs (cosign/syft), enforce tag immutability, RBAC on push/pull, and cluster admission that only runs signed, scan-clean digests from your registry.

**Q: Artifactory/Nexus vs a cloud container registry: when each?**
**Short:** Artifactory/Nexus handle many package types with promotion and replication for polyglot orgs, while cloud registries like ECR are simpler and IAM-integrated for single-cloud image use.
Universal managers (Artifactory/Nexus) handle many package types (Docker, npm, Maven, PyPI, Helm, generic) with promotion, replication, and proxying — ideal for polyglot orgs wanting one system of record. Cloud container registries (ECR/GAR/ACR) are simpler, IAM-integrated, and managed, ideal when you mostly need OCI images in one cloud. Many orgs use cloud registries for images plus an artifact manager for language packages.

**Q: How does artifact management enable reliable rollback?**
**Short:** Every release is an immutable, retained, digest-identified artifact, so rollback is just deploying the previous digest, guaranteed to be the exact bytes that worked.
Because every release is an immutable, retained, digest-identified artifact, rolling back is "deploy the previous digest" — which is guaranteed to be the exact bytes that previously worked. This requires retention policies that keep enough prior releases and not deleting prod artifacts. Mutable tags or aggressive cleanup that removes old releases break rollback.

**Q: What is tag immutability and why enable it?**
**Short:** Tag immutability rejects re-pushing an existing tag, preventing silent changes to what a running tag points at and making signing and reproducibility trustworthy.
Tag immutability rejects re-pushing an existing tag, so once `app:1.4.0` exists it can never be changed to point at different content. This prevents silent prod changes (a re-pushed `latest` altering what runs on the next pull), supports reproducibility, and is a prerequisite for trustworthy signing. Cloud registries (ECR `IMMUTABLE`) and Harbor support it.

**Q: How do SBOMs and signing fit into the registry workflow?**
**Short:** CI generates an SBOM and signs the image as an attestation on push, so cluster admission can verify both signature and SBOM contents before letting it run.
On push (or promotion), CI scans the image, generates an SBOM (syft), signs the image and attaches the SBOM as a signed attestation (cosign attest). The registry stores these alongside the image. Later, cluster admission (Kyverno/Connaisseur) verifies the signature and attestation before allowing the image to run — so only artifacts with known provenance and a clean bill of materials reach production (see [devsecops_and_supply_chain_security](../devsecops_and_supply_chain_security/devsecops_and_supply_chain_security.md)).

**Q: What are hosted, proxy, and virtual repositories?**
**Short:** Hosted repos store artifacts you publish, proxy repos cache external registries, and virtual repos aggregate both behind one URL for consumers.
Hosted (local) repos store artifacts your org publishes. Proxy (remote) repos are pull-through caches of external public registries. Virtual (aggregated) repos present a single URL that resolves across multiple hosted and proxied repos, so consumers configure one endpoint and the manager decides where each artifact comes from. This structure gives one clean interface while controlling both internal and external sources.

**Q: Are digest pinning and tag immutability redundant, or do they defend different layers?**
**Short:** Digest pinning secures the deploy reference itself, while tag immutability secures the registry's write path for anyone still pulling by tag, so both are worth running.
They defend different layers, so both are worth running rather than picking one. Digest pinning secures the deploy reference itself — a manifest pointing at `app@sha256:abc123` runs those exact bytes no matter what happens to any tag afterward. Tag immutability (like ECR's `IMMUTABLE` setting) secures the registry's write path instead, blocking anyone from ever re-pushing an existing tag, which protects consumers who still pull by tag — a human running a manual `docker pull`, an older script, or a manifest nobody has migrated yet. Use digest pinning for automated deploys and tag immutability as the backstop for everything still tag-based.

**Q: What Docker Hub rate-limit tiers does a pull-through cache protect a CI fleet from?**
**Short:** Docker Hub caps anonymous pulls at 100 per 6 hours per IP and free authenticated pulls at 200 per 6 hours, but a cache serves nearly all fleet pulls without touching that quota.
Docker Hub throttles pulls by identity tier, and a pull-through cache removes your fleet from that quota entirely. Unauthenticated pulls are capped at 100 pulls per 6 hours per IPv4 address (or per IPv6 /64 subnet); an authenticated free Personal account gets 200 per 6 hours; Pro, Team and Business plans are unlimited under a fair-use policy. A pull-through cache (Artifactory, Nexus, or an ECR pull-through cache rule) sits in front of all of it — after the first fetch, every later pull across hundreds of CI runners is served from the cache instead of hitting Docker Hub again, so the fleet's actual upstream request count stays tiny regardless of how many builds run. Skip the cache and a shared office or CI IP burns through the anonymous ceiling within a few busy hours, failing builds at random with `toomanyrequests`.

**Q: How can an overly aggressive lifecycle policy delete an image that's still deployed?**
**Short:** A retention rule keyed only on tag pattern or a flat keep-last-N count can expire a digest that a live deployment or pending rollback still depends on.
A retention rule keyed only on tag pattern or a flat keep-last-N count can expire a digest that a live deployment or a pending rollback still depends on. For example, a rule that keeps only the last 30 `prod`-prefixed images expires the 31st-oldest the moment a new one is pushed, even if a slow-rolling region or an incident runbook still expects to roll back to it. The fix is to make retention aware of what's actually running — check live deployment references before pruning, widen the keep-count with margin for your slowest rollout, and never key expiry purely on push recency. Treat "currently deployed" as a hard exemption from any age- or count-based rule, not an afterthought.

**Q: How does cluster admission actually verify an SBOM or provenance attestation before allowing an image to run?**
**Short:** Admission first verifies the cosign signature for tamper-proofing, then separately evaluates the attestation's SBOM or provenance content against policy.
Admission checks two separate things, not just a signature. First it verifies the cosign signature against a trusted public key or keyless OIDC identity, confirming the artifact wasn't tampered with; then it evaluates the attached attestation's predicate — the SBOM contents or SLSA provenance metadata (builder identity, source repo, build parameters) — against policy, for example rejecting any image whose SBOM lists a package with a known-critical CVE. Tools like Kyverno's `ImageValidatingPolicy` or Connaisseur do both steps inline at deploy time, so an image can be validly signed yet still blocked if its attestation fails the content check. This two-layer check is what turns "signed" into "signed and trustworthy to run."

**Q: Why and how would you replicate a container registry across multiple regions?**
**Short:** Replication copies the same digest byte-for-byte into a second region's registry, cutting pull latency and surviving a primary-region outage.
Multi-region replication copies pushed images into a registry in a second region so distributed clusters pull from a nearby copy instead of crossing regions on every deploy. It cuts pull latency and cross-region data-transfer cost, and it keeps deploys working if one region's registry has an outage. Tools like Artifactory, Harbor, and ECR support asynchronous replication that copies the same digest byte-for-byte, so the copy is still the exact artifact that was scanned and signed — replication is copying, not rebuilding. The gotcha is replication lag: a deploy in the secondary region can reference a digest that hasn't finished replicating yet, so pipelines should gate on replication completion or fall back to pulling from the primary region.

**Q: Why doesn't deleting a tag immediately free up registry storage?**
**Short:** Deleting a tag only removes the manifest pointer, not the shared, content-addressed layer blobs, which are freed only by a separate mark-and-sweep garbage-collection pass.
Deleting a tag only removes the pointer to a manifest, not the underlying image layer blobs, which stay until a separate garbage-collection pass runs. Because layers are content-addressed and shared across many images (a base-image layer might back hundreds of tags), the registry can't safely delete a blob just because one manifest pointing to it was untagged — another tagged image elsewhere might still reference that same blob. Registries like Harbor and the OSS Docker Registry solve this with mark-and-sweep GC. By default a manifest without a tag still keeps its layers, so turn on the option that drops untagged manifests: **Allow garbage collection on untagged artifacts** in Harbor, `--delete-untagged` in `registry garbage-collect`. With it, a first pass marks every blob still reachable from a tagged manifest, and a sweep pass deletes everything left unmarked. GC typically runs as a separate scheduled job rather than inline with every delete. Skipping GC is why pruning old tags alone doesn't reclaim the storage it appears to — you have to run the collector too.

<!-- clip sweep-keeps-shared-layers -->

---

## 13. Best Practices

- **Promote by immutable digest**; enable **tag immutability**; never deploy `latest` to prod.
- **Build once, promote** across environments (copy/label/replicate) — never rebuild per env.
- **Proxy/cache public registries** to survive outages and rate limits; control what enters.
- Resolve each **internal package name from one source only**, and claim those names on the public registries.
- Give nodes a **kubelet credential provider** for cloud registries instead of Secrets built from short-lived tokens.
- **Scan on push** (Trivy), **sign + attach SBOMs** (cosign/syft), and **admit only verified digests**.
- Enforce **RBAC** on push/pull; the registry holds "what runs in prod."
- Apply **retention/lifecycle policies**; keep enough prod releases for rollback/audit.
- Choose **cloud registries** for images + an **artifact manager** for polyglot packages as scale dictates.

---

## 14. Case Study

### Scenario: Docker Hub rate limits and an untraceable prod image cause a bad week

A scaling startup's CI pulls base images directly from Docker Hub. As the team grows, builds start failing intermittently with `toomanyrequests`. Separately, an incident requires answering "which build is in prod?" — but prod runs `app:latest`, which has been re-pushed dozens of times, so nobody can map it to a commit, and a rollback deploys an unknown previous `latest`.

**BROKEN**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    A(CI pulls node:26<br/>anonymously from Hub) --> B(over 100 pulls<br/>per 6h limit hit)
    B --> C(random toomanyrequests<br/>failures across fleet)
    D(prod image:<br/>registry/app:latest) --> E(mutable tag<br/>re-pushed constantly)
    E --> F(what runs in prod<br/>is unknowable)

    class A req
    class B mathOp
    class D base
    class C,E,F lossN
```

*Two independent failures compound: anonymous Docker Hub pulls trip the rate limit and break CI at random, while the mutable `latest` tag in prod means nobody can say what is actually running or which digest to roll back to.*

```hcl
# FIX 1: pull-through cache for base images (Terraform, ECR pull-through cache rule).
resource "aws_ecr_pull_through_cache_rule" "dockerhub" {
  ecr_repository_prefix = "dockerhub"
  upstream_registry_url = "registry-1.docker.io"
  # Docker Hub is an authenticated upstream: the secret name MUST start with
  # ecr-pullthroughcache/ and live in the same account and Region as the rule.
  credential_arn = aws_secretsmanager_secret.dockerhub.arn
}
resource "aws_secretsmanager_secret" "dockerhub" {
  name = "ecr-pullthroughcache/dockerhub"   # holds {"username":..., "accessToken":...}
}
# Dockerfile now: FROM <acct>.dkr.ecr.<region>.amazonaws.com/dockerhub/library/node:26
# -> cached locally, no Hub rate limits, survives Hub outages.
# ECR revalidates a cached tag against the upstream at most once every 24h.
```

```hcl
# FIX 2: immutable, scanned app repo + digest-based deploys.
resource "aws_ecr_repository" "app" {
  name                 = "app"
  image_tag_mutability = "IMMUTABLE"            # tags can't be re-pushed
  image_scanning_configuration { scan_on_push = true }
}
```

```yaml
# FIX 3: CI tags by SHA, deploys reference the digest; lifecycle policy caps storage.
# CI: push registry/app:${GIT_SHA}; capture digest; deploy uses app@sha256:...
# Lifecycle: expire untagged >14d, keep last 30 prod images.
```

**Outcome:** the pull-through cache eliminated the `toomanyrequests` build failures (and made builds resilient to Docker Hub outages); immutable, SHA-tagged, digest-referenced images made "what's in prod" a one-line answer (digest → commit) and rollback deterministic; scan-on-push plus a lifecycle policy added supply-chain hygiene and capped storage growth. The registry went from an afterthought to the reliable system of record for "what runs."

**Discussion questions:**
1. Why do anonymous Docker Hub pulls break CI at scale, and how does a pull-through cache fix both rate limits and outages?
2. Why is `latest` in prod an operational and security problem, and how does digest-based deploy solve it?
3. How would signing (cosign) + admission verification extend this into a full supply-chain guarantee (see [devsecops_and_supply_chain_security](../devsecops_and_supply_chain_security/devsecops_and_supply_chain_security.md))?

---

**Cross-references:** [ci_cd_fundamentals](../ci_cd_fundamentals/ci_cd_fundamentals.md) (build once, promote the artifact), [containers_and_docker](../containers_and_docker/containers_and_docker.md) (image digests/layers), [devsecops_and_supply_chain_security](../devsecops_and_supply_chain_security/devsecops_and_supply_chain_security.md) (scanning, signing, SBOM, admission), [helm_and_package_management](../helm_and_package_management/helm_and_package_management.md) (charts as OCI artifacts), [infrastructure_as_code_terraform](../infrastructure_as_code_terraform/infrastructure_as_code_terraform.md) (provisioning registries as code).
