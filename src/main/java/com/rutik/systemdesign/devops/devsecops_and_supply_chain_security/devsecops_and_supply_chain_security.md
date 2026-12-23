# DevSecOps and Supply Chain Security

> Phase 7 — DevSecOps & Reliability · Difficulty: Advanced

> **Version anchor (2026-12-06).** **cosign v3.1.6** (2026-11-25); the v2 line still gets maintenance releases (v2.6.6, 2026-12-03). **Rekor v2** reached GA on 2025-10-10 (tile-backed, sharded by year); the public-good instance still defaults to **Rekor v1**, which runs in parallel, and cosign requires a signed timestamp from a timestamp authority for a Rekor v2 entry. **SLSA v1.2** is the approved specification, with a Build track (L0 to L3, no L4) and a Source track. Fulcio certificates are valid for 10 minutes. **in-toto specification v1.0** defines layouts and links; the in-toto Attestation Framework defines the `Statement/v1` envelope that SLSA provenance uses. The `slsa-framework/slsa-verifier` repository was archived on 2026-12-02 and its `verify-artifact`/`verify-image` CLI is read-only; its replacement, `slsa-framework/verifier` (v0.1.2, 2026-11-22), still installs a binary named `slsa-verifier` with `build`, `source` and `vsa` subcommands. BuildKit's `rewrite-timestamp` image-exporter option needs **BuildKit v0.13** or later, and Buildx 0.10+ passes `SOURCE_DATE_EPOCH` from the client environment to the build. The CRA reporting and SBOM obligations are in [regulated_supply_chain](regulated_supply_chain.md).

---

## 1. Concept Overview

DevSecOps embeds security controls into every stage of the software delivery lifecycle rather than bolting them on as a pre-release gate. Supply chain security is the subset that protects the integrity of everything that flows into a build: source code, third-party dependencies, base images, build tooling, and the artifacts you ship. The 2020 SolarWinds compromise (18,000 organizations affected via a poisoned build server) and the 2021 Log4Shell vulnerability (CVE-2021-44228, CVSS 10.0, present in an estimated 35,000 Java packages) turned supply chain security from a niche concern into a board-level priority.

The practical surface area covers four pillars. **Code-level scanning**: SAST (static analysis of source), DAST (dynamic analysis of a running app), and SCA (software composition analysis of dependencies). **Artifact integrity**: image scanning with Trivy or Grype, SBOM generation with syft, and cryptographic signing with cosign. **Provenance**: SLSA attestations that prove how and where an artifact was built, anchored in a tamper-evident transparency log (Rekor). **Admission enforcement**: a Kubernetes gate that refuses to run any image lacking a valid signature and provenance.

This module assumes you already understand pod-level controls (see [`kubernetes_security`](../kubernetes_security/kubernetes_security.md)) and secret storage (see [`secrets_management`](../secrets_management/secrets_management.md)). Here the focus is the pipeline: shift-left scanning, signing with Sigstore keyless flows, the SLSA Build track (L1-L3), and the verification chain that ends at an admission controller.

Signing, provenance, and scanning for model weights, datasets, and ML dependencies are covered in [ML Supply Chain Security](../../mlops/ml_supply_chain_security/ml_supply_chain_security.md).

For cargo-deny, cargo-vet and cargo-auditable in a Rust build, see [Rust Build, Deployment and Supply Chain](../../rust/build_deployment_and_supply_chain/build_deployment_and_supply_chain.md) in `rust/`.

---

## 2. Intuition

> **One-line analogy**: DevSecOps is a food-safety chain — every supplier is inspected, every ingredient is traceable to its origin, and the kitchen door refuses any crate without an unbroken tamper seal.

**Mental model**: Think of an artifact as a sealed package with a notarized chain-of-custody slip. Each handoff (commit, build, scan, sign) adds a tamper-evident stamp, and the consumer at the end verifies the entire chain before opening the box. If any stamp is missing or forged, the box is rejected at the door, not after it's already on the shelf.

**Why it matters**: An attacker who can inject one malicious line into a widely used dependency reaches thousands of downstream consumers at once. Catching that injection at deploy time is too late — by then it has been built, signed by your own pipeline, and trusted. The only defense is verifiable provenance at every step plus enforcement that fails closed.

**Key insight**: **You cannot trust an artifact you cannot trace.** A green CI run proves your tests passed; it proves nothing about whether the binary in production is the one that emerged from that pipeline. Provenance and signatures convert "I think this is safe" into "I can cryptographically prove this is the artifact my hardened builder produced from this exact commit."

---

## 3. Core Principles

- **Shift left, but verify right.** Run cheap fast checks (SAST, secret scanning, lint) on every push; run expensive checks (DAST, full SCA) on PRs; enforce non-bypassable gates (signature verification) at admission. A scan that developers can skip is decoration.
- **Fail closed, not open.** When the signature service is unreachable or a scan times out, default to rejecting the deploy. SolarWinds-class attacks succeed precisely when controls fail open under operational pressure.
- **Provenance over inspection.** Scanning an image tells you what known-bad things it contains today; provenance tells you whether the image is even the one you built. The second is stronger because it resists unknown threats.
- **Non-falsifiable evidence.** Signatures and attestations must be produced by infrastructure the developer cannot tamper with — a hosted runner with OIDC identity, not a laptop. SLSA Level 3 formalizes this.
- **Least-privilege CI.** A build job that can push to any registry and read every secret is a single point of total compromise. Scope tokens to one repo, one registry path, short TTL (OIDC tokens default to 1 hour).
- **Reproducibility aids forensics.** When you can rebuild the exact artifact from a commit, you can compare it byte-for-byte against what shipped and detect tampering.
- **Defense in depth, no single gate.** Secret scanning, SCA, image scan, signing, and admission each catch a different class of failure. No one control is sufficient; the SolarWinds attack passed code review and tests but would have been caught by reproducible-build verification.
- **Time-box every suppression.** A waiver without an expiry becomes permanent technical debt. Encode VEX justifications with a review date so the gate stays meaningful and the suppression list does not silently grow unbounded.

---

## 4. Types / Architectures / Strategies

**Scanning categories:**

| Category | What it analyzes | Example tools | Stage |
|----------|------------------|---------------|-------|
| SAST | Source code patterns (taint, injection) | Semgrep, CodeQL, SonarQube | Pre-commit / PR |
| DAST | Running application (HTTP fuzzing) | OWASP ZAP, Burp | Staging |
| SCA | Dependency manifests vs CVE DB | Trivy, Grype, Snyk, Dependabot | PR / build |
| Image scan | OS + language layers in container | Trivy, Grype, Clair | Build / registry |
| Secret scan | Hardcoded credentials in git | gitleaks, trufflehog | Pre-commit / push |
| IaC scan | Terraform/K8s misconfig | Checkov, Trivy (`config` mode), Conftest | PR |

**Signing strategies:**

- **Key-based signing**: a long-lived private key (KMS-backed) signs artifacts. Strong but key rotation and theft are operational burdens.
- **Keyless signing (Sigstore)**: cosign requests a short-lived certificate from Fulcio bound to an OIDC identity (GitHub Actions token, Google account). The signature plus certificate are recorded in Rekor, a public append-only transparency log. No long-lived key to steal — the certificate expires in 10 minutes.

**SLSA (Supply-chain Levels for Software Artifacts) Build track:**

| Level | Requirement | Resists |
|-------|-------------|---------|
| L0 | Nothing — the absence of SLSA | Nothing |
| L1 | Provenance exists, consistent scripted build | Mistakes, wrong-commit releases |
| L2 | Hosted build platform generates and signs the provenance | Tampering after the build |
| L3 | Hardened builder: runs isolated from one another, signing material unreachable from user build steps | Tampering during the build — a malicious build job or a hostile tenant |

Each level only defends against a strictly stronger adversary than the one before it; the climb is cumulative, not additive — you cannot skip from L1 to L3. Requirements are organized into independent **tracks**, so a build level says nothing about the source: the separate Source track runs L1 (version controlled) through L4 (two-party review of every change to a protected branch), and hermetic/reproducible builds are not a level requirement at all.

```mermaid
stateDiagram-v2
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    state "Build L0: no provenance" as L0
    state "Build L1: provenance exists,<br/>consistent build" as L1
    state "Build L2: hosted platform<br/>signs the provenance" as L2
    state "Build L3: hardened builder,<br/>isolated runs" as L3

    [*] --> L0
    L0 --> L1: resists mistakes,<br/>wrong-commit releases
    L1 --> L2: resists tampering<br/>after build
    L2 --> L3: resists tampering<br/>during the build
    L3 --> [*]

    class L0 frozen
    class L1 lossN
    class L2 mathOp
    class L3 train
```

The L2-to-L3 jump matters most: it is the point where even a malicious build job running inside your own pipeline can no longer forge its own provenance or reach the platform's signing material. L3 is the top of the Build track, so "SLSA L3" is the realistic target for a production pipeline rather than a waypoint on the way to something stricter.

**Two in-toto models, often confused:**

| Model | What it proves | Signed by | Verified with |
|-------|----------------|-----------|---------------|
| in-toto layout + links (spec v1.0) | Every step of a defined supply chain ran, by the right people, and passed artifacts between steps unmodified | Project owner signs the layout; each functionary signs the link for its step | `in-toto-verify` against the owner's public key |
| in-toto attestation (`Statement/v1`) | One typed claim about one or more artifact digests, for example SLSA provenance or a vulnerability scan | Whoever makes the claim, usually the build platform | cosign, `slsa-verifier`, `gh attestation verify`, an admission policy |

The layout model checks a whole chain against a policy the owner wrote in advance. The attestation model is a container for single claims, and a policy engine decides which claims to require. SLSA provenance is one predicate type inside the second model.

**Provenance verifiers:**

| Verifier | Input | Use it for |
|----------|-------|-----------|
| `cosign verify-attestation` | Image digest in a registry | Checking a signed attestation of a given `--type` and its signer identity |
| `slsa-verifier build` | Attestation file (in-toto statement, DSSE envelope, or Sigstore bundle) plus the artifact or its digest | Checking the SLSA Build-track controls up to a required level, with the builder bound to its signer |
| `gh attestation verify` | File or `oci://` image | GitHub artifact attestations |
| Admission controller (policy-controller, Kyverno) | Every Pod's images | The non-bypassable deploy-time gate |

---

## 5. Architecture Diagrams

**Supply chain — end to end.**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    dev(["Developer<br/>git push"]) --> secretscan("Secret Scan")
    secretscan --> sast("SAST")
    sast --> build("Build Image")

    subgraph CI["CI - hosted, OIDC identity"]
        build --> trivy("Trivy Scan")
        trivy --> cve{"CVE Gate<br/>fail on HIGH/CRIT"}

        build --> syftnode("syft")
        syftnode --> sbom(["SBOM<br/>CycloneDX JSON"])

        cve -->|"pass"| push(["push"])
        fulcio("Fulcio cert<br/>OIDC, 10-min TTL") -.-> sign("cosign sign<br/>by digest")
        push --> sign
        sign --> rekor[["Rekor<br/>append-only log"]]

        push --> attest("cosign attest<br/>SLSA provenance")
    end

    cve -->|"fail"| halt(["STOP"])
    push --> registry[("Registry")]
    sign --> registry
    attest --> registry
    registry --> admission{"Admission Controller<br/>verify sig + identity + Rekor"}
    admission -->|"pass"| admit(["ADMIT"])
    admission -->|"fail"| deny(["DENY"])

    class dev io
    class secretscan,sast,build,trivy,syftnode,sign,attest,admission,cve mathOp
    class fulcio,rekor frozen
    class sbom,push io
    class registry base
    class admit train
    class deny,halt lossN
```

A failed CVE gate stops the pipeline. An image that passes is pushed, and then cosign signs its digest and attaches the SLSA attestation, because both are stored in the registry next to the image. The registry then hands the image to the cluster, where the admission controller performs the one non-bypassable gate: verifying signature, identity, and Rekor inclusion before it admits or denies the pod.

**Keyless signing trust flow.**

```mermaid
sequenceDiagram
    participant CI as CI Job
    participant Fulcio as Fulcio
    participant Rekor as Rekor
    participant Verifier as Verifier

    CI->>Fulcio: OIDC token
    Fulcio-->>CI: X.509 cert (subject = repo identity)
    Note over CI: sign digest with<br/>ephemeral key
    CI->>Rekor: publish signature
    Rekor-->>CI: log entry (UUID, inclusion proof)
    Verifier->>Rekor: fetch cert + entry
    Rekor-->>Verifier: cert + entry
    Note over Verifier: checks: cert issuer = Fulcio,<br/>identity matches policy,<br/>entry present in Rekor
```

The CI job never holds a long-lived key: it trades a short-lived OIDC token for a 10-minute Fulcio certificate, signs with an ephemeral key, and publishes the event to Rekor; a verifier later fetches the cert and log entry to confirm the issuer, the identity, and transparency-log inclusion before trusting the artifact.

<!-- clip ten-minute-certificate-and-no-key-to-steal -->

**in-toto layout verification.**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    owner(["Owner key"]) --> layout[["root.layout<br/>steps, keys,<br/>rules, expires"]]
    dev(["Dev key"]) --> l1[["clone.link<br/>products: src/*"]]
    ci(["CI key"]) --> l2[["build.link<br/>materials: src/*<br/>products: dist/*"]]

    layout --> v1("1. layout sig<br/>+ not expired")
    v1 --> v2("2. link sigs<br/>+ threshold")
    l1 --> v2
    l2 --> v2
    v2 --> v3("3. artifact rules<br/>MATCH hashes")
    v3 --> v4("4. run<br/>inspections")
    v4 -->|"all pass"| ok(["PASS"])
    v4 -->|"any fail"| bad(["FAIL"])

    class owner,dev,ci io
    class layout,l1,l2 frozen
    class v1,v2,v3,v4 mathOp
    class ok train
    class bad lossN
```

The owner signs the policy once; each functionary signs evidence for its own step. Verification fails if any link is missing or signed by a key the layout does not list, or if a `MATCH` rule finds that the `build` step consumed a source file whose hash differs from what `clone` produced. A file changed between two steps shows up as a hash mismatch, and an extra source file slipped into the build fails the trailing `DISALLOW *` rule. The layout cannot see what happens inside one step: a compromised compiler that rewrites code in memory still produces a valid link, which is why the build step needs an isolated builder (SLSA L3) or an independent rebuild.

---

## 6. How It Works — Detailed Mechanics

**Step 1 — Secret scanning on push.** gitleaks scans the diff against ~150 built-in regex rules plus entropy heuristics. A leaked AWS key (`AKIA[0-9A-Z]{16}`) blocks the push in under 2 seconds for a typical commit.

```bash
gitleaks protect --staged --redact --exit-code 1
# scans staged changes; exit 1 fails the pre-commit hook
```

**Step 2 — SCA + image scan with Trivy.** Trivy pulls a vulnerability DB (~600 MB, refreshed every 6 hours) and matches it against OS packages and language lockfiles. Gate the build on severity.

```bash
trivy image --severity HIGH,CRITICAL --exit-code 1 myrepo/api:${GIT_SHA}
# exit 1 → pipeline fails, also for a CVE that has no fix yet
```

**Step 3 — Generate an SBOM with syft.** A Software Bill of Materials lists every component. CycloneDX and SPDX are the two standard formats.

```bash
syft myrepo/api:${GIT_SHA} -o cyclonedx-json > sbom.json
# typical microservice SBOM: 200-800 components, ~1-3 MB JSON
```

**Step 4 — Keyless sign with cosign.** In GitHub Actions, the `id-token: write` permission mints an OIDC token. cosign exchanges it at Fulcio for a 10-minute certificate, signs the image digest, and uploads the entry to Rekor. A `cosign verify` later takes ~200ms.

```bash
cosign sign --yes myrepo/api@${DIGEST}
# Fulcio cert subject = https://github.com/org/repo/.github/workflows/ci.yml@refs/heads/main
# Rekor returns an entry UUID; the signature is now publicly auditable
```

**Step 5 — Attach SLSA provenance.** cosign attest binds the build metadata (builder ID, source commit, materials) as an in-toto attestation. Build L3 requires the build platform itself to generate and sign this provenance outside the user-controlled job, so a compromised build step cannot forge it. A job that writes `provenance.json` itself, as below, is at Build L1. GitHub artifact attestations reach L2, and L3 when the build runs in a reusable workflow.

```bash
cosign attest --yes --type slsaprovenance1 \
  --predicate provenance.json myrepo/api@${DIGEST}
```

**Step 6 — Admission verification.** The Sigstore policy-controller (or Kyverno) admission webhook intercepts every pod and runs the equivalent of `cosign verify`, checking the signature, the certificate identity regexp, and Rekor inclusion. Unsigned or wrong-identity images are denied. See [`kubernetes_security`](../kubernetes_security/kubernetes_security.md) for how this sits alongside Pod Security Standards.

**GitHub Actions OIDC** is the keystone: instead of storing a long-lived `AWS_SECRET_ACCESS_KEY`, the workflow assumes an IAM role via a federated OIDC trust, getting credentials scoped to ~1 hour. This also feeds the Fulcio identity. See [`secrets_management`](../secrets_management/secrets_management.md) for the broader OIDC-to-cloud pattern. The workflow declares the minimal permissions explicitly:

```yaml
permissions:
  id-token: write    # mint OIDC token for Fulcio + AWS role assumption
  contents: read     # checkout source, nothing more
  packages: write    # push to this repo's registry path only
```

**Dependency pinning** closes the typosquat and dependency-confusion gap. Lockfiles must pin to a digest or exact version with an integrity hash, never a floating range. A `package.json` entry of `"left-pad": "^1.0.0"` lets a hijacked 1.9.9 land silently; the `package-lock.json` integrity hash (`sha512-...`) is what actually protects you, so the lockfile must be committed and CI must run `npm ci` (lockfile-strict), not `npm install`.

**Trusted publishing** removes the long-lived registry token from the publishing side. The package registry (npm, PyPI) trusts one named CI workflow through OIDC: the CI run presents its identity token, and the registry returns a short-lived publish credential bound to that repo and workflow, so no npm or PyPI token exists on a maintainer laptop or in CI secrets to steal. npm needs CLI 11.5.1+ and Node 22.14.0+, accepts GitHub Actions, GitLab CI/CD, and CircleCI cloud runners, and attaches Sigstore provenance automatically when publishing a public package from a public repo on GitHub Actions or GitLab. After enabling it, set the package's publishing access to "Require two-factor authentication and disallow tokens" so a stolen token cannot publish at all.

<!-- clip one-stolen-token-republishes-every-package -->

### in-toto layouts and links

A **layout** is the owner's signed policy for the whole chain. Its fields, from the in-toto v1.0 specification: `expires` (a client must not trust an expired layout), `keys` (the functionaries' public keys, by key ID), `steps` (the work functionaries do), `inspect` (commands the verifying client runs itself), and an optional `readme`. Each step names the `pubkeys` allowed to sign its evidence, a `threshold` (how many distinct functionaries must report the step, 1 for a single signer), an `expected_command`, and two lists of **artifact rules**: `expected_materials` (files the step reads) and `expected_products` (files it writes).

```json
{
  "signed": {
    "_type": "layout",
    "expires": "2027-06-01T00:00:00Z",
    "readme": "api service: clone, then build",
    "keys": { "<dev-keyid>": {}, "<ci-keyid>": {} },
    "steps": [
      {
        "_type": "step", "name": "clone", "threshold": 1,
        "pubkeys": ["<dev-keyid>"],
        "expected_command": ["git", "clone", "https://github.com/org/api.git"],
        "expected_materials": [],
        "expected_products": [["CREATE", "src/*"], ["DISALLOW", "*"]]
      },
      {
        "_type": "step", "name": "build", "threshold": 1,
        "pubkeys": ["<ci-keyid>"],
        "expected_command": ["make", "dist"],
        "expected_materials": [["MATCH", "src/*", "WITH", "PRODUCTS", "FROM", "clone"], ["DISALLOW", "*"]],
        "expected_products": [["CREATE", "dist/api.tar.gz"], ["DISALLOW", "*"]]
      }
    ],
    "inspect": [
      {
        "_type": "inspection", "name": "check-sums",
        "run": ["sha256sum", "--check", "dist/SHA256SUMS"],
        "expected_materials": [["MATCH", "dist/*", "WITH", "PRODUCTS", "FROM", "build"], ["DISALLOW", "*"]],
        "expected_products": [["ALLOW", "*"]]
      }
    ]
  },
  "signatures": [{ "keyid": "<owner-keyid>", "sig": "..." }]
}
```

The key objects are elided (`{}`); a real layout carries each key's type, scheme and public value. The seven artifact rule types:

| Rule | Meaning |
|------|---------|
| `MATCH` | Pair this step's artifacts with another step's materials or products by path and hash. Matched artifacts are consumed |
| `ALLOW` | Permit matching artifacts |
| `DISALLOW` | Fail if any matching artifact is still unconsumed |
| `CREATE` | A matching product must not appear among the materials |
| `DELETE` | A matching material must not appear among the products |
| `MODIFY` | A matching product must appear among the materials with a different hash |
| `REQUIRE` | The named artifact must be present |

Rules run in order against a queue of artifacts, and each rule consumes what it matched. An implicit `ALLOW *` ends every list, so end each list with an explicit `DISALLOW *` or any unexpected file passes.

<!-- clip extra-file-slips-past-an-open-rule-list -->

A **link** is the evidence one functionary signs for one step. `in-toto-run` wraps the command, hashes the materials before it runs and the products after, records `byproducts` (stdout, stderr and `return-value`) and the `command`, and signs the result as `<step>.<keyid prefix>.link`:

```bash
# CI functionary records the build step
in-toto-run --step-name build --signing-key ci_key \
  --materials src --products dist/api.tar.gz -- make dist

# Client verifies the whole chain with the owner's public key
in-toto-verify --layout root.layout --verification-keys owner.pub --link-dir links/
# exit 0 = pass, 1 = verification failed, 2 = bad arguments
```

`in-toto-verify` checks, in order: the layout signature against the owner key, the expiry date, the functionary keys, a threshold of signed links for each step, every step's artifact rules, then it runs each inspection and applies the inspection's rules. A sublayout makes it recurse into a subdirectory named after the step. A mismatch on `expected_command` is only a warning, so the artifact rules, not the command, are the security boundary.

### in-toto attestations and SLSA provenance

The in-toto Attestation Framework reuses the in-toto name for a different, smaller object: a **Statement** that binds one typed **predicate** to a list of artifact digests, wrapped in a DSSE envelope or a Sigstore bundle for signing. SLSA provenance is the predicate type `https://slsa.dev/provenance/v1`:

```json
{
  "_type": "https://in-toto.io/Statement/v1",
  "subject": [{ "name": "ghcr.io/org/api", "digest": { "sha256": "3f1c...e9" } }],
  "predicateType": "https://slsa.dev/provenance/v1",
  "predicate": {
    "buildDefinition": {
      "buildType": "https://ci.example.com/buildtypes/container/v1",
      "externalParameters": { "repository": "https://github.com/org/api", "ref": "refs/tags/v1.2.3" },
      "resolvedDependencies": [
        { "uri": "git+https://github.com/org/api@refs/tags/v1.2.3", "digest": { "gitCommit": "9a1b...c4" } }
      ]
    },
    "runDetails": {
      "builder": { "id": "https://ci.example.com/builder" },
      "metadata": { "invocationId": "run-48213" }
    }
  }
}
```

`subject` is what the claim is about, and a verifier must check that its digest equals the artifact in hand. `externalParameters` are the inputs a user controlled (repo, ref), which a policy must pin. `builder.id` is only a claim until the verifier ties it to the identity that signed the statement. The same envelope carries other predicates: an SPDX or CycloneDX SBOM, a vulnerability scan, a VSA (Verification Summary Attestation).

### Verifying provenance with slsa-verifier

`slsa-verifier build` takes the attestation (plain statement, DSSE envelope, or Sigstore bundle) and, optionally, the artifacts it describes. It hashes each artifact and fails unless the attestation's subjects cover all of them, evaluates the SLSA Build-track controls, and binds `builder.id` to the signer through a built-in registry that knows the slsa-github-generator workflows and GitHub Actions workflows that sign their own provenance:

```bash
slsa-verifier build --require-signatures --level 3 \
  --param expected_source:github.com/org/api \
  --param trusted_builders:[https://github.com/slsa-framework/slsa-github-generator/.github/workflows/generator_generic_slsa3.yml@refs/tags/v2.1.0] \
  --param expected_tag:v1.2.3 \
  api.intoto.jsonl api-linux-amd64.tgz
# prints PASS or FAIL with a per-control roster
# exit 0 = pass, 1 = verification failed, 2 = could not run
```

For a container image, download its attestation (`gh attestation download oci://ghcr.io/org/api@sha256:3f1c...e9 -R org/api`, or `cosign download attestation`) and pass the digest with `--subject sha256:3f1c...e9` in place of a file. For a builder of your own, name the identity you expect with `--signer`, written as `sigstore::<issuer>::<identity>` or `sigstore(identityMatch=regex)::<issuer>::<regexp>`, or bind it with `--builder <id>=<signer spec>`.

The defaults are permissive on purpose, so the tool can inspect attestations without key material: without `--require-signatures`, `--signer` or a registry binding, an unsigned statement is evaluated on its content alone. Run it with signatures required in the release job that publishes a binary, and in any consumer that installs one. For images in Kubernetes, the admission controller does the same check on every Pod.

### Reproducible builds

A build is reproducible when the same source, toolchain and instructions give a bit-for-bit identical artifact on any machine. Then a second, independent builder can rebuild from the commit and compare digests, and a mismatch is evidence of tampering or of hidden nondeterminism. The usual sources of drift, and the fix for each:

| Source of drift | Example | Fix |
|-----------------|---------|-----|
| Timestamps | File mtimes in a tar layer, a build date compiled into the binary | Set `SOURCE_DATE_EPOCH` (seconds since 1970-01-01 UTC) to the last commit time and have tools use it |
| File ordering | `readdir` order differs between filesystems, so archive entry order differs | Sort inputs and archive entries |
| Build paths | Absolute paths embedded in debug info | Build in a fixed path or strip it (`go build -trimpath`) |
| Locale and timezone | Sort order and date formatting differ | `LC_ALL=C`, `TZ=UTC` in the build environment |
| Randomness | Hash seeds, random temp names in output | Fix the seed, keep temp names out of the output |
| Toolchain and inputs | `FROM node:26` moves, `apt-get install curl` gets a newer package, floating version ranges | Pin base images by digest, pin package versions (a dated mirror such as snapshot.debian.org), commit lockfiles |

BuildKit applies `SOURCE_DATE_EPOCH` to image metadata. With `rewrite-timestamp=true` on the image exporter it also rewrites the file timestamps inside the layers. That rewrite is off by default because it costs time:

```bash
export SOURCE_DATE_EPOCH=$(git log -1 --pretty=%ct)

docker buildx build \
  --build-arg SOURCE_DATE_EPOCH=${SOURCE_DATE_EPOCH} \
  --output type=image,name=ghcr.io/org/api:${GIT_SHA},push=true,rewrite-timestamp=true .

# Independent rebuild on a second runner, pushed to a scratch tag, then compare
crane digest ghcr.io/org/api:${GIT_SHA}
crane digest ghcr.io/org/api:${GIT_SHA}-rebuild
# equal digests = reproduced. Different digests: export both and run diffoscope to see why
```

`SOURCE_DATE_EPOCH=context` takes the time from a Git build context, but a local directory context leaves it unset, so CI that checks out the repo and builds `.` must set the number itself.

<!-- clip second-builder-catches-the-poisoned-one -->

### Worked arithmetic

**The 10-minute certificate, checked a year later.** A Fulcio certificate is valid for 10 minutes, but verification normally happens long after it expired:

```text
Fulcio cert       NotBefore 2026-12-06 10:00:00Z   NotAfter 10:10:00Z  (10 min)
Signature made    10:03:12Z  (Rekor v1 integrated time, or a TSA timestamp)
Verify on         2027-12-06 (cert expired 365 days ago)

Check: NotBefore <= 10:03:12 <= NotAfter  ->  10:00:00 <= 10:03:12 <= 10:10:00  ->  valid
Wall-clock check: 2027-12-06 > 10:10:00Z  ->  would fail, so verifiers do not use it
```

The verifier asks "was the certificate valid when the signature was made?", and the trusted time comes from the transparency log entry or a signed timestamp, never from the signer's clock. A signature without either has no trusted time, so the expired certificate cannot be honoured. The short window also limits a stolen ephemeral key: a signature it makes after the 10 minutes carries a trusted time outside the window and fails, and a signature made inside the window passes only if it was logged in Rekor or timestamped by a TSA, and a Rekor entry is public.

<!-- clip expired-certificate-still-verifies -->

**CVE triage volume across a fleet.** Use the 40-service platform from the case study and the SBOM size from Step 3:

```text
Assumptions
  services                       40
  components per image (syft)    500      (inside the 200-800 range)
  shared base image OS packages  120 of the 500, same base in all 40
  HIGH/CRITICAL in base image    6 CVEs
  HIGH/CRITICAL in app deps      25 distinct (package, version) pairs across the fleet

Raw scanner findings
  base:  6 CVEs x 40 images                          = 240 findings
  apps:  25 pairs, each in about 3 services           =  75 findings
  total                                               = 315 findings

Distinct fixes
  base:  1 rebuild of the base image fixes            all 240
  apps:  25 dependency bumps                          the other 75
  total                                               = 26 changes
```

Triage by distinct (package, version), not by finding: 315 tickets turn into 26 changes, and 240 of the 315 disappear with one base-image rebuild. This is why a shared, nightly-rebuilt base image cuts CVE work more than any scanner setting.

**Cost of independent rebuild checks.** Rebuilding every artifact a second time doubles build minutes, so scope it:

```text
On every build:   40 services x 30 builds/day x 8 min = 9,600 runner-min/day
On releases only: 40 services x  2 releases/day x 8 min =   640 runner-min/day
```

Under these assumptions, checking releases costs one fifteenth of checking every build and still covers every artifact that reaches production.

---

## 7. Real-World Examples

- **Kubernetes project itself** signs every release artifact — tarballs, binaries, SBOMs, container images, and the build provenance — with cosign keyless; consumers verify images against `--certificate-identity krel-trust@k8s-releng-prod.iam.gserviceaccount.com --certificate-oidc-issuer https://accounts.google.com` before deploying (binaries use the `krel-staging@` identity).
- **Google's Binary Authorization** (GKE) enforces an admission policy requiring attestations from named attestors; a deploy of an unattested image is rejected at the API server.
- **Chainguard Images** ship with SBOMs and signatures by default and are rebuilt nightly to keep CVE counts near zero — a direct response to the cost of patching long-lived base images.
- **The npm `ua-parser-js` hijack (2021)**: a maintainer account takeover pushed crypto-mining payloads to a package with 8 million weekly downloads. Provenance signing (npm now supports Sigstore attestations) is the structural fix.
- **The Shai-Hulud npm worm (September 2025)**: malware in a compromised package searched developer and CI machines for GitHub tokens and AWS, GCP, and Azure keys, then used the victim's npm token to inject itself into the other packages that maintainer could publish, reaching more than 500 packages (CISA alert, 2025-09-23). It spread because a stolen long-lived publish token was enough to release a new version. GitHub's response on 2025-09-22: deprecate classic npm tokens, limit granular publish tokens to seven days, replace TOTP with FIDO-based 2FA for local publishing, and move publishers to OIDC trusted publishing.
- **GitHub's own artifact attestations** GA in 2024 let any repo produce SLSA provenance with one workflow step, verified by `gh attestation verify`.

---

## 8. Tradeoffs

| Dimension | Lightweight (scan-only) | Full supply chain (sign + provenance + admission) |
|-----------|-------------------------|---------------------------------------------------|
| Setup effort | Low — add Trivy step | High — Fulcio/Rekor, policy-controller, identity policy |
| Resists unknown threats | No (CVE-DB bound) | Yes (provenance is threat-agnostic) |
| Deploy latency added | ~10-30s scan | +~200ms verify per image at admission |
| Failure mode risk | Scan noise blocks merges | Fail-closed can block all deploys if Rekor is down |
| Key management | None | Keyless removes keys; key-based needs KMS rotation |
| Auditability | Local scan logs | Public Rekor entries, queryable forever |
| Best for | Small teams, internal tools | Regulated / high-blast-radius platforms |

Keyless signing trades a private-key-theft risk for a dependency on Sigstore public-good infrastructure availability; mirroring Rekor or running a private Sigstore stack mitigates this for critical paths.

---

## 9. When to Use / When NOT to Use

**Use the full chain when:**
- You ship software to external customers or run a multi-tenant platform (blast radius is large).
- You face SOC2, FedRAMP, or EO 14028 requirements that mandate SBOMs and provenance.
- Your supply chain includes many third-party dependencies or base images you do not control.
- A compromised artifact would be catastrophic (payments, healthcare, infrastructure).

**Use lighter controls (scan + secret-scan only) when:**
- The artifact never leaves an isolated internal network with no untrusted consumers.
- You are an early-stage team where fail-closed admission would block more deploys than it protects.
- Build volume is tiny and provenance overhead outweighs the marginal risk reduction.

**Do NOT** enable fail-closed admission verification before you have a tested break-glass path and Rekor/registry monitoring — a transparency-log outage will otherwise freeze all deployments.

---

## 10. Common Pitfalls

- **Scanning the wrong tag.** Scanning `:latest` while deploying a different digest means you verified nothing. Always pin to the immutable digest.
- **Treating SBOM generation as compliance theater.** An SBOM you never query during an incident is wasted effort; wire it into a tool that answers "which images contain log4j 2.14?".
- **Fail-open verification.** A webhook that admits pods when the verifier errors is worse than no webhook because it creates false confidence.
- **Overly broad CI tokens.** A `GITHUB_TOKEN` with `packages: write` on every job lets one compromised step poison every package.
- **Provenance verified with no signer bound.** `slsa-verifier build` without `--require-signatures`, `--signer` or a registry binding evaluates an unsigned statement on its content alone. Anyone can write a JSON file that names your builder in `builder.id`. Require signatures and name the signer.
- **"Reproducible" claimed, never checked.** Setting `SOURCE_DATE_EPOCH` without an independent rebuild and digest compare proves nothing. One unpinned `apt-get install` makes every rebuild differ, and nobody notices until the first forensic rebuild after an incident.
- **in-toto rule lists without a closing `DISALLOW *`.** Each list ends in an implicit `ALLOW *`, so a build step that picks up an extra, unreviewed file still passes verification.

**BROKEN → FIX: dependency confusion through a fallback index.** Alex Birsan's 2021 research showed the mechanism: when a resolver can see two registries, it takes the highest version of a name from either one. An internal package `acme-billing` at version 1.4.2 loses to a public `acme-billing` 99.0.0 that an attacker uploaded.

<!-- clip highest-version-wins-from-any-index -->

```bash
# BROKEN (pip): --extra-index-url ADDS an index, it does not rank them.
# pip collects candidates from PyPI and the internal index and installs the highest version.
pip install --index-url https://pypi.org/simple \
            --extra-index-url https://pypi.internal.example.com/simple \
            acme-billing
# resolves acme-billing==99.0.0 from PyPI, and its setup code runs on the CI runner
```

```bash
# FIX (pip): one index only. The internal index proxies PyPI for public packages,
# configured to never fetch a company-owned name from upstream.
pip install --index-url https://pypi.internal.example.com/simple \
            --require-hashes -r requirements.txt
```

```ini
# BROKEN (.npmrc): no scope mapping, so @acme/billing and acme-billing
# both resolve against the default public registry
registry=https://registry.npmjs.org/

# FIX (.npmrc): internal packages live under a scope bound to the internal registry
@acme:registry=https://npm.internal.example.com/
registry=https://registry.npmjs.org/
```

The npm fix depends on naming: every internal package must be published under `@acme/`, and the company must own the `acme` scope on the public registry so nobody else can publish into it. An unscoped internal name is still exposed. In both ecosystems, a committed lockfile with integrity hashes (`--require-hashes`, `package-lock.json` with `npm ci`) stops a new version from landing silently even if the index setup is wrong, because the hash of 99.0.0 does not match the pinned 1.4.2.

**BROKEN → FIX: admission verification that fails open and matches any signer.**

```yaml
# BROKEN: policy-controller image policy with no identity binding and silent passthrough
apiVersion: policy.sigstore.dev/v1beta1
kind: ClusterImagePolicy
metadata:
  name: any-signature
spec:
  images:
    - glob: "myrepo/**"
  authorities:
    - keyless:
        url: https://fulcio.sigstore.dev
        identities:
          - issuerRegExp: ".*"      # accepts ANY Fulcio identity
            subjectRegExp: ".*"
      signatureFormat: bundle
      attestations:
        - name: signed-by-anyone
          predicateType: https://sigstore.dev/cosign/sign/v1
  mode: warn   # warn-only: unsigned/forged images are ADMITTED
```

```yaml
# FIX: pin the exact OIDC identity, require Rekor, and enforce (deny on failure)
apiVersion: policy.sigstore.dev/v1beta1
kind: ClusterImagePolicy
metadata:
  name: ci-signed-only
spec:
  images:
    - glob: "myrepo/**"
  authorities:
    - keyless:
        url: https://fulcio.sigstore.dev
        identities:
          - issuer: https://token.actions.githubusercontent.com
            subjectRegExp: "^https://github.com/org/repo/.github/workflows/ci.yml@refs/heads/main$"
      ctlog:
        url: https://rekor.sigstore.dev   # require transparency-log inclusion
      signatureFormat: bundle   # cosign v3 signs in this format, the default here is "legacy"
      attestations:             # policy-controller v0.15.1 reads a bundle signature only from this list
        - name: signed-by-ci
          predicateType: https://sigstore.dev/cosign/sign/v1
  mode: enforce   # deny pods whose images fail verification
```

The fix pins the signer to one workflow on one branch, requires Rekor inclusion, and enforces denial — a forged or unsigned image is now rejected at the API server.

<!-- clip attacker-signature-passes-until-the-name-is-pinned -->

---

## 11. Technologies & Tools

| Tool | Role | Key trait | Notable limit |
|------|------|-----------|---------------|
| Trivy | Image + SCA + IaC scan | One binary, ~600 MB DB, fast | DB freshness lag up to 6h |
| Grype | Image + SCA scan | Pairs with syft SBOMs | OS coverage narrower than Trivy |
| syft | SBOM generation | CycloneDX + SPDX output | Not a scanner itself |
| cosign | Sign + attest + verify | Keyless via Sigstore | Depends on Fulcio/Rekor uptime |
| gitleaks | Secret scanning | ~150 rules + entropy, fast | Regex false positives |
| Kyverno / policy-controller | Admission verification | Native K8s CRDs | Webhook latency on every pod |
| in-toto (`in-toto-run`, `in-toto-verify`) | Layout and link metadata for a whole chain | Owner policy plus per-step signed evidence | Cannot see inside a step |
| `slsa-verifier` (`slsa-framework/verifier`) | SLSA build, source and VSA verification | Binds `builder.id` to the signer, per-control PASS/FAIL | Permissive unless signatures are required |
| `gh attestation` | GitHub artifact attestations: download, verify | Works on files and `oci://` images | Built for GitHub's attestation format |
| BuildKit `rewrite-timestamp` + `SOURCE_DATE_EPOCH` | Reproducible image layers | Normalises file times in layers | Off by default, adds layer rewrite time |
| diffoscope | Explains why two builds differ | Recursive diff into archives and binaries | Diagnosis only, not a gate |

---

## 12. Interview Questions with Answers

**Q: What is the difference between SAST, DAST, and SCA?**
**Short:** SAST statically analyzes your own source code, DAST probes a running app with crafted requests, and SCA checks dependencies against a CVE database, catching the most real-world risk.
SAST analyzes source code statically for vulnerable patterns; DAST probes a running application with crafted requests; SCA inspects your dependency manifests against a CVE database. SAST catches injection-style bugs in your own code early but produces false positives, DAST catches runtime-only issues like misconfigured auth but needs a deployed environment, and SCA catches the vast majority of real-world risk because most code is third-party. Run all three but gate hardest on SCA since vulnerable dependencies are the most common attack vector.

**Q: Why is keyless signing considered more secure than key-based signing?**
**Short:** Keyless signing eliminates the long-lived private key by using a short-lived Fulcio certificate bound to an OIDC identity, removing the most commonly stolen secret in signing systems.
Keyless signing eliminates the long-lived private key, which is the single most stolen secret in signing systems. cosign requests a 10-minute certificate from Fulcio bound to an OIDC identity, signs with an ephemeral key, and records the event in Rekor; there is no key sitting in a vault to exfiltrate. The tradeoff is a runtime dependency on Sigstore infrastructure, so for critical paths you mirror Rekor or run a private Sigstore deployment.

**Q: How can a verifier accept a keyless signature a year later if the Fulcio certificate expired after 10 minutes?**
**Short:** The verifier checks that the certificate was valid at signing time, using the Rekor entry time or a TSA timestamp as trusted time, not the current wall clock.
The question the verifier asks is "was the certificate valid when the signature was made?", not "is it valid now?". The trusted signing time comes from the Rekor v1 integrated time or from an RFC 3161 timestamp issued by a timestamp authority, and cosign requires the timestamp for a Rekor v2 entry. If the certificate's window is 10:00:00 to 10:10:00 and the trusted time is 10:03:12, the signature verifies in any later year. A signature with neither a log entry nor a timestamp has no trusted time, so it fails once the certificate expires. Always keep the bundle (certificate, signature, log entry or timestamp) with the artifact so offline verification works.

**Q: What is an SBOM and why does it matter operationally?**
**Short:** An SBOM is a machine-readable component inventory that lets you query exactly which artifacts contain a vulnerable package in seconds instead of guessing during an incident.
An SBOM is a machine-readable inventory of every component in an artifact, typically in CycloneDX or SPDX format. Its operational value appears during an incident like Log4Shell: instead of guessing which of 400 services are affected, you query your SBOM store for `log4j-core < 2.17` and get an exact list in seconds. Generate SBOMs with syft at build time and store them queryably; an SBOM you cannot search is compliance theater.

**Q: Walk through the SLSA levels.**
**Short:** SLSA's Build track runs L0 through L3, where L2 adds a hosted platform that signs provenance and L3 requires an isolated builder whose signing material user-controlled steps cannot reach.
SLSA organizes requirements into tracks, and the Build track runs L0 to L3: L0 is the absence of SLSA, L1 requires a consistent build process that produces provenance, L2 adds a hosted build platform that generates and signs that provenance (resisting tampering after the build), and L3 requires a hardened builder whose runs are isolated from one another and whose signing material is unreachable from user-defined build steps (resisting tampering during the build). The jump from L2 to L3 is the most important because L3 means even a malicious build step cannot forge the provenance, and L3 is the top of the Build track. Source-side guarantees live in a separate Source track (L1 version-controlled through L4 two-party review), so quoting a build level says nothing about how the code got reviewed.

**Q: What does Rekor provide that a signature alone does not?**
**Short:** Rekor is an append-only transparency log giving tamper-evident, publicly auditable proof a signature existed at a point in time, so a signing event can't be forged retroactively.
Rekor is an append-only transparency log that provides tamper-evident, publicly auditable proof that a signature existed at a point in time. A bare signature can be created and discarded silently; a Rekor entry (with its UUID and inclusion proof) means an attacker cannot retroactively sign a malicious artifact without leaving a permanent public record. Verifiers should require Rekor inclusion so that signing events are auditable and non-repudiable.

**Q: How does GitHub Actions OIDC remove the need for stored cloud credentials?**
**Short:** GitHub Actions requests an OIDC token that the cloud exchanges for short-lived, role-scoped credentials, eliminating long-lived stored secrets and binding trust to a specific repo or branch.
The workflow requests an OIDC token from GitHub's identity provider, and the cloud (e.g., AWS via an IAM OIDC trust) exchanges it for temporary credentials scoped to a specific role, typically valid ~1 hour. There is no long-lived `AWS_SECRET_ACCESS_KEY` in repo secrets to leak, and the trust policy can restrict which repo, branch, or environment may assume the role. This same OIDC identity also feeds Fulcio, binding signatures to the exact workflow that produced them.

**Q: How does trusted publishing change the blast radius of a compromised maintainer machine?**
**Short:** With OIDC trusted publishing and token publishing disallowed, no reusable publish token exists to steal; an attacker must get code merged into the trusted workflow, which also leaves signed provenance.
Under token-based publishing, a long-lived npm or PyPI token on a laptop or in CI secrets is the whole key: whoever steals it can publish any version of every package it covers, from anywhere. That is how the Shai-Hulud worm (September 2025) moved from one infected maintainer to more than 500 packages. With trusted publishing, the registry accepts a publish only from a named CI workflow, which proves itself with an OIDC token and receives a short-lived credential scoped to that workflow. Once the package also disallows token publishing, malware on the maintainer's machine finds nothing it can reuse. The attacker now has to change the trusted workflow's source, which goes through branch protection and review, and any version it does publish carries Sigstore provenance naming the commit and workflow, so consumers and incident responders can trace it. Trusted publishing does not stop a malicious change that gets merged, so keep reviews and least-privilege CI tokens.

**Q: Why must admission verification fail closed?**
**Short:** Failing closed denies a pod when verification cannot confirm a signature, since failing open would let compromised images through silently during exactly the outage an attacker would exploit.
Failing closed means that when the verifier cannot confirm a signature — Rekor is down, the cert is invalid, no signature exists — the pod is denied rather than admitted. Failing open creates false confidence: operators believe verification is protecting them while compromised images sail through during any outage, which is exactly when an attacker would strike. Pair fail-closed with a tested break-glass annotation and monitoring on Sigstore availability so you are not frozen during a legitimate outage.

**Q: A dependency has a CRITICAL CVE but no fix is available. How do you handle the gate?**
**Short:** Assess whether the vulnerable code path is reachable, and if not, suppress it with a documented, time-boxed VEX justification rather than blanket-ignoring every CRITICAL.
First assess exploitability in your context — is the vulnerable code path reachable? If unreachable, suppress that one CVE with a documented VEX (Vulnerability Exploitability eXchange) statement, which Trivy reads with `--vex`. Do not use `--ignore-unfixed` for this: it hides every CVE that has no fix, reachable or not. The goal is to keep the gate meaningful: unconditional suppression trains developers to ignore the scanner, so every waiver must be time-boxed and reviewed.

**Q: What is provenance and why is it stronger than scanning?**
**Short:** Provenance is signed metadata proving how an artifact was built, letting you reject anything that didn't come from your trusted builder, defending against threats scanning can't catch.
Provenance is signed metadata describing how an artifact was built — the source commit, builder identity, and inputs — bound to the artifact's digest. It is stronger than scanning because scanning only finds known-bad things present today, while provenance lets you reject any artifact that did not come from your trusted builder, defending against unknown and future threats. Scanning answers "is this dirty?"; provenance answers "is this even mine?".

**Q: What does slsa-verifier check, and what does it skip by default?**
**Short:** It checks subject digests, SLSA Build-track controls and the builder-to-signer binding, but without required signatures or a named signer it evaluates an unsigned statement on content alone.
`slsa-verifier build` hashes the artifacts you pass and fails unless the attestation's subjects cover all of them, checks the user-controlled inputs you pin with `--param` (`expected_source`, `expected_tag`, `trusted_builders`), evaluates the Build-track controls up to `--level`, and binds `builder.id` to the identity that signed the statement through its builder registry. The default is permissive so the tool can inspect attestations with no key material: an unsigned statement is judged on its content, and `builder.id` is just a string anyone can write. Pass `--require-signatures`, or `--signer sigstore::<issuer>::<identity>`, which implies it, in every release or install job. Exit code 1 means verification failed and 2 means it could not run, so treat both as a stop. The tool now lives in `slsa-framework/verifier`; the older repository with `verify-artifact` was archived in December 2026.

**Q: What is the difference between an in-toto layout and an in-toto attestation?**
**Short:** A layout is the owner's signed policy for a whole multi-step chain, checked against per-step signed links, while an attestation is one signed typed claim, such as SLSA provenance, about an artifact digest.
An in-toto layout lists the steps of a supply chain, the keys allowed to perform each one, an expiry date, inspections, and artifact rules (`MATCH`, `ALLOW`, `DISALLOW`, `CREATE`, `DELETE`, `MODIFY`, `REQUIRE`) that tie each step's materials to an earlier step's products by hash. Each functionary signs a link recording the materials, products, command and byproducts of its step, and `in-toto-verify` checks all of it against the layout. An in-toto attestation is a `Statement` with a `subject` (artifact names and digests), a `predicateType`, and a `predicate`, signed in a DSSE envelope or Sigstore bundle. SLSA provenance is one predicate type. Most container pipelines use attestations plus an admission policy; the layout model fits when you must prove that a fixed sequence of steps by named people happened in order.

**Q: What makes a build reproducible, and what does `SOURCE_DATE_EPOCH` fix?**
**Short:** A reproducible build gives identical bytes from the same source on any machine, and `SOURCE_DATE_EPOCH` removes the most common difference, embedded build timestamps.
The usual differences between two builds of the same commit are timestamps, file order in archives, absolute build paths, locale and timezone, random seeds, and inputs that moved (an unpinned base image or package). `SOURCE_DATE_EPOCH` is a Unix timestamp, usually the last commit time from `git log -1 --pretty=%ct`, that tools use in place of "now". For images, BuildKit applies it to image metadata, and the exporter option `rewrite-timestamp=true` (BuildKit v0.13+) also rewrites file times inside the layers. The proof is an independent rebuild whose digest equals the shipped one. When it does not match, `diffoscope` shows which file differs and why.

**Q: Why can a valid in-toto layout or SLSA L3 provenance still miss a SolarWinds-style compromise?**
**Short:** Both prove which builder ran on which inputs, but neither sees inside the build step, so a compiler or build tool that injects code mid-build still yields valid, signed evidence.
SUNBURST was inserted into the source during compilation on the build server, so the inputs were the real commit and the output came from the real build system. A layout's artifact rules compare hashes between steps, and SLSA provenance records the builder and inputs, so both would describe that build accurately and sign it. What catches it is a second, independent build: rebuild the same commit on separate infrastructure with a pinned toolchain and compare digests. SLSA L3 isolation makes the attack harder by keeping one build from tampering with another, and reproducible builds make it detectable. Use both on artifacts with a large blast radius.

**Q: How do you prevent a single compromised CI step from poisoning all artifacts?**
**Short:** Scope every CI token to least privilege with OIDC federation, and isolate the signing step in its own job under SLSA L3 so a compromised build step can't forge provenance or reach other repos.
Scope every token to least privilege: a job that builds repo A should hold a token that can push only to repo A's registry path with a short TTL, not org-wide write. Use OIDC federation instead of static secrets, separate the signing step into an isolated job with its own narrow identity, and require SLSA L3 so the provenance itself is generated outside the user-controlled job. This way a compromised build step cannot forge provenance or reach other repositories.

**Q: What is the practical difference between CycloneDX and SPDX?**
**Short:** CycloneDX is security-focused with first-class vulnerability and VEX support, while SPDX is license-and-compliance-focused and broader in scope.
Both are standard SBOM formats; CycloneDX (OWASP, standardized as ECMA-424) is security-focused with first-class vulnerability and VEX support, while SPDX (Linux Foundation, ISO/IEC 5962) is license-and-compliance-focused and broader in scope. In practice CycloneDX is more common in security tooling pipelines and SPDX in legal/compliance contexts. syft emits both, so generate the format your downstream consumers expect rather than betting on one.

**Q: How would you roll out signature enforcement without breaking existing deploys?**
**Short:** Start policy in `warn` mode to log violations without denying, sign everything in CI, then flip to `enforce` per namespace once warnings near zero and break-glass is tested.
Start the policy in `warn` mode so it logs violations without denying, sign all artifacts in CI, then watch the warning rate drop toward zero as old unsigned images age out. Once warnings are near zero and a break-glass path is tested, flip the policy to `enforce` per-namespace, starting with low-risk namespaces. This staged rollout surfaces unsigned legacy workloads before they cause an outage and gives teams time to onboard their signing pipelines.

**Q: What does IaC scanning catch that SAST and SCA don't?**
**Short:** IaC scanning analyzes Terraform and Kubernetes manifests for misconfigurations like a public S3 bucket, catching infrastructure-level risk that neither SAST nor SCA inspects.
IaC scanning (Checkov, Trivy's config/misconfiguration mode, Conftest) analyzes Terraform and Kubernetes manifests for misconfiguration, catching things like a public S3 bucket or an overly permissive security group. SAST looks at application source and SCA looks at dependency manifests, so neither would catch an `aws_s3_bucket_acl` resource set to `public-read`; IaC scanning is the category that treats infrastructure definitions as the attack surface they actually are. Run it as its own PR gate alongside SAST and SCA, not as a substitute for either.

**Q: Why is pre-commit secret scanning not sufficient by itself?**
**Short:** A pre-commit hook runs only on the developer's machine and can always be bypassed with `--no-verify`, so it must be paired with a server-side or CI re-scan as the real security boundary.
A pre-commit hook runs entirely on the developer's machine, so it can always be bypassed with `git commit --no-verify` or by simply not installing it, meaning a leaked credential can still reach the remote repository. The fix is defense in depth: pre-commit for fast local feedback plus a server-side push-time check (or a CI job) that re-scans every commit regardless of what ran locally, so the control cannot be silently skipped. Treat pre-commit as a courtesy to developers, not the actual security boundary.

**Q: What is a dependency-confusion attack, and how do you stop it from beating your internal package registry?**
**Short:** A dependency-confusion attack publishes a public package under an internal package's exact name, betting the resolver picks the highest version, stopped by pinning an explicit registry scope.
A dependency-confusion attack publishes a public package under the exact name of an internal, privately-hosted one, betting the resolver picks the highest version number across registries regardless of source. Security researcher Alex Birsan proved this in 2021 by uploading public counterfeits of internal package names from over 35 companies — including PayPal, Apple, and Microsoft — and collected more than $130,000 in bug bounties because build systems silently pulled his higher-versioned public package instead of the real internal one. Pin an explicit registry scope per package manager (npm's `.npmrc` scope mapping, pip's `--index-url` without a fallback `--extra-index-url`) so internal names can never resolve to the public registry, and reserve those exact names as empty placeholder packages on the public registry as a second line of defense.

**Q: Why does pip's `--extra-index-url` not protect an internal package name?**
**Short:** `--extra-index-url` adds an index without ranking it, so pip collects candidates from every index and installs the highest version, which can be an attacker's public upload.
pip treats all configured indexes as one pool of candidates. If the internal index has `acme-billing` 1.4.2 and someone publishes `acme-billing` 99.0.0 on PyPI, pip picks 99.0.0, and its install code runs on the build machine. The fix is a single `--index-url` that points at an internal proxy, which serves public packages from PyPI but never fetches a company-owned name from upstream. Add `--require-hashes` with a pinned requirements file so even a wrong index setup cannot install a version whose hash you did not pin. The npm equivalent is putting every internal package under an owned scope (`@acme/`) mapped to the internal registry in `.npmrc`.

**Q: Why did Log4Shell become a board-level incident rather than just another CVE?**
**Short:** Log4Shell scored a maximum CVSS 10.0 and sat transitively inside roughly 35,000 Java packages, making scanning your own code useless and only an SBOM query fast enough to find exposed services.
Log4Shell (CVE-2021-44228) scored a maximum CVSS 10.0 and sat inside an estimated 35,000 Java packages, so it was transitively present across most of the Java ecosystem rather than confined to one application. Exploitation required only a single crafted string reaching a log statement, making it trivially remote-executable with no authentication, and it was often buried several dependency layers deep where teams didn't know it existed. It became the canonical case for supply chain tooling because scanning your own code was useless; only an SBOM or dependency-tree query could answer "which of our 400 services are exposed" fast enough to matter.

---

## 13. Best Practices

- Pin images by immutable digest (`@sha256:...`), never by mutable tag, everywhere from scan to admission.
- Make secret scanning a pre-commit hook AND a server-side push check — pre-commit can be bypassed.
- Generate and store SBOMs in a searchable system; rehearse a "find all images with package X" query before you need it in an incident.
- Sign with keyless cosign and require Rekor inclusion; pin the signer identity regexp to one workflow on one branch.
- Use OIDC federation for all cloud and registry access; eliminate long-lived static credentials.
- Run scanners in fail-fast mode on PRs and fail-closed verification at admission, but always ship a tested break-glass path.
- Target SLSA L3 as the pragmatic bar: the build platform, not the job, writes and signs the provenance. Document VEX justifications for every suppressed CVE with an expiry date.
- Rebuild base images on a schedule (nightly or weekly) so CVE counts do not silently accumulate.
- Verify provenance with signatures required and the signer named (`slsa-verifier build --signer ...`, or an admission policy with `identities`); a `builder.id` string alone proves nothing.
- Use one package index per ecosystem (an internal proxy), put internal npm packages under an owned scope, and install with hashes.
- Set `SOURCE_DATE_EPOCH` and `rewrite-timestamp=true` for release images, and run an independent rebuild-and-compare on every release.
- End every in-toto artifact rule list with `DISALLOW *`.

---

## 14. Case Study

**Scenario.** A fintech platform ships 40 microservices to EKS. An audit finds that any image pushed to the registry — including a developer's laptop build — can be deployed, and a near-miss occurs when a typosquatted PyPI package (`reqeusts` instead of `requests`) lands in a build. The mandate: only images built by the official CI pipeline, scanned clean, and signed may run in production, verifiable cryptographically.

**Design.** GitHub Actions installs dependencies only from a reviewed, hash-pinned requirements file, builds each service with `id-token: write`, scans with Trivy gating on HIGH/CRITICAL, generates a CycloneDX SBOM with syft, signs keyless with cosign, and attaches SLSA provenance. A Sigstore policy-controller admission webhook in `enforce` mode verifies every pod against the CI workflow identity and Rekor.

**BROKEN → FIX: the CI signing step that signed a mutable tag.**

```bash
# BROKEN: sign the tag, deploy the digest — they can diverge
docker build -t myrepo/api:latest .
docker push myrepo/api:latest
cosign sign --yes myrepo/api:latest    # signs whatever :latest points to NOW
# Later a different push overwrites :latest; deploy pulls an unsigned digest.
```

```bash
# FIX: scan before the push, then capture the immutable digest and sign/deploy exactly that
docker build -t myrepo/api:${GIT_SHA} .
trivy image --severity HIGH,CRITICAL --exit-code 1 myrepo/api:${GIT_SHA}
DIGEST=$(docker push myrepo/api:${GIT_SHA} | grep -oE 'sha256:[a-f0-9]{64}')
syft myrepo/api@${DIGEST} -o cyclonedx-json > sbom.json
cosign sign --yes myrepo/api@${DIGEST}
cosign attest --yes --type slsaprovenance1 --predicate provenance.json myrepo/api@${DIGEST}   # written by this job: Build L1
# Deployment manifest references myrepo/api@${DIGEST} — the exact signed artifact.
```

<!-- clip tag-moves-digest-stays -->

**Outcome.** After a 3-week staged rollout (warn → enforce per namespace), 100% of production images are signed and provenance-bearing. The next typosquat attempt stops at `pip install --require-hashes`, because the misspelled name has no reviewed hash (Trivy finds known CVEs, and a fresh malicious package has none), and an attempted manual `kubectl apply` of a laptop-built image is denied by the webhook in ~200ms with a clear "no matching signatures" error. The SBOM store later answers a Log4Shell-style query across all 40 services in under 5 seconds. See [`kubernetes_security`](../kubernetes_security/kubernetes_security.md) for the complementary pod-runtime controls and [`secrets_management`](../secrets_management/secrets_management.md) for the OIDC-to-cloud trust setup.

**The staged rollout that got there without an outage:**

```mermaid
stateDiagram-v2
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    state "Warn Mode<br/>(unsigned images still admitted)" as Warn
    state "Enforce Mode<br/>(per namespace, low-risk first)" as Enforce

    [*] --> Warn
    Warn --> Warn: sign all artifacts in CI,<br/>watch warnings drop
    Warn --> Enforce: warnings near zero AND<br/>break-glass path tested
    Enforce --> [*]: 100% signed,<br/>provenance-bearing

    class Warn lossN
    class Enforce train
```

The policy spends its first stretch in warn mode, admitting everything but logging every violation, and only flips to enforce — namespace by namespace, low-risk first — once the warning rate has fallen to near zero and the break-glass path has been tested; that ordering is what let this rollout finish in three weeks with zero blocked deploys.
