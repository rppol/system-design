# Design a Secrets Management Platform

> A secrets platform is the bank vault and the teller window combined: it does not just lock valuables away, it hands out single-use, time-limited cashier's checks to whoever proves who they are at the counter. **Key insight:** the goal is not "store secrets safely" — it is to make long-lived static secrets *disappear* entirely, replacing them with short-TTL credentials minted on demand and auto-revoked, so a leaked credential dies at most one TTL after its owner stops renewing it, and within seconds when you revoke it.

---

## Intuition

Most breaches are not cryptographic failures — they are a database password sitting in a committed `.env` file, a cloud key in a Slack message, or an API token in a CI log that nobody rotated for three years. The fundamental problem is **static, long-lived, broadly-shared secrets**. One leak compromises everything, blast radius is unbounded, and you cannot tell who used the credential because everybody shares it.

A secrets management platform inverts this. Instead of an application *holding* a database password, it presents an identity (a Kubernetes ServiceAccount token, an OIDC JWT, an AWS IAM role) to a central authority. The authority verifies the identity, then **dynamically generates a brand-new database user** with a 1-hour TTL, hands it back, and remembers the lease. When the lease expires the user is dropped. No human ever sees the password; no password is ever written to disk in plaintext; every issuance is audited.

**Mental model:** think of it as three layers stacked on one identity plane.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    ID(["IDENTITY<br/>who are you?<br/>K8s SA / OIDC · IRSA / JWT"])
    AUTHZ{"AUTHORIZATION<br/>what can you get?<br/>policy: db-read<br/>path: database/creds/*"}
    GEN(["GENERATION + LEASE<br/>a fresh, expiring secret<br/>dynamic DB user TTL=1h<br/>PKI cert · transit grant"])

    ID --> AUTHZ --> GEN

    class ID io
    class AUTHZ mathOp
    class GEN train
```

**Why it exists:** at 5 services you can rotate by hand. At 3,000 services across 40 clusters, manual rotation is impossible, shared secrets are inevitable, and a single leaked static credential is an existential breach. The platform makes "rotate everything in 60 minutes" the *default behavior of the system*, not a heroic incident response.

This builds on [`../secrets_management/secrets_management.md`](../secrets_management/secrets_management.md) (the concept module) and [`../kubernetes_security/kubernetes_security.md`](../kubernetes_security/kubernetes_security.md) (workload identity).

See also: [certificate_and_pki_lifecycle](../certificate_and_pki_lifecycle/certificate_and_pki_lifecycle.md) for cert-manager, ACME, the private CA hierarchy and certificate expiry as an incident class.

---

## 1. Requirements Clarification

### Functional Requirements

- **FR1 — Dynamic database credentials.** Issue per-request, per-service database users (Postgres, MySQL, MongoDB, Redis) with bounded TTL. The platform creates the user, sets grants, returns credentials, and revokes on lease expiry.
- **FR2 — PKI / certificate issuance.** Act as an intermediate CA. Issue X.509 leaf certs for mTLS between services with short TTL (24h–72h), auto-renewed before expiry.
- **FR3 — Encryption-as-a-service (transit).** Encrypt/decrypt/sign/HMAC payloads without the app ever holding the key material. Support key rotation and rewrapping of historical ciphertext.
- **FR4 — Pluggable auth methods.** Authenticate workloads via Kubernetes ServiceAccount JWT, generic OIDC, an AWS IAM identity (obtained through IRSA or EKS Pod Identity), and short-lived AppRole for legacy/CI. No static auth tokens for apps.
- **FR5 — Static-secret sync (KV).** Hold KV secrets (third-party API keys that cannot be made dynamic) and sync them into clusters via the External Secrets Operator (ESO), refreshed on an interval.
- **FR6 — Rotation.** Automatic rotation of root/static credentials (DB root, cloud keys) on a schedule, and lease-driven rotation of dynamic creds.
- **FR7 — Full audit.** Every read, lease grant, revoke, login, and policy change is logged with request hash, identity, path, and timestamp — tamper-evident, append-only.
- **FR8 — Revocation.** Revoke a single lease, all leases for an identity, or all leases under a path within seconds (incident response).

### Non-Functional Requirements

| NFR | Target |
|-----|--------|
| Scale | 3,000 services across 40 Kubernetes clusters, 8 regions |
| Throughput | 50,000 secret reads/sec peak (mostly cached token-authenticated KV + transit) |
| Dynamic-cred issuance latency | p99 < 100 ms (DB user creation is the slow path) |
| Transit encrypt/decrypt latency | p99 < 10 ms |
| Availability | 99.99% (52 min/year downtime budget) |
| Default lease TTL | 1 hour (dynamic DB); max TTL 24h |
| Cert TTL | 48 hours, renew at 50% lifetime |
| Audit completeness | 100% — a request MUST NOT succeed if it cannot be audited |
| RPO / RTO (DR) | RPO ≤ 5 min, RTO ≤ 15 min |
| Unseal | Auto-unseal via cloud KMS; no manual key-shard ceremony on restart |

### Out of Scope

- Secret *consumption* correctness inside apps (app bugs that log secrets — covered by linting/CI).
- Human password vaults / employee SSO (1Password / Okta domain).
- HSM-backed root-of-trust hardware procurement (we use cloud KMS as the unseal root).
- Code-signing key custody (separate sigstore/cosign pipeline, see [`cross_cutting/supply_chain_security_pipeline.md`](cross_cutting/supply_chain_security_pipeline.md)).

---

## 2. Scale Estimation

### Read traffic and lease math

- 3,000 services. Assume each service replica calls the platform on startup and renews on TTL.
- Peak read rate target: **50,000 reads/sec**. Breakdown: ~70% transit encrypt/decrypt (35k/s), ~25% cached KV reads (12.5k/s), ~5% dynamic credential issuance/renewal (2.5k/s).

**Active lease count.** In normal operation each replica holds one database lease and renews it, so 3,000 services with about 10 replicas each hold about 30,000 leases. The number to size for is the worst case: nobody renews, and the issuance peak of 2,500/sec lasts for a full 1-hour (3,600 s) TTL:

```
active_leases = issuance_rate × TTL
             = 2,500 /s × 3,600 s
             = 9,000,000 active leases
```

That worst case is the dominant scaling pressure. Each lease is a row in storage (~300 bytes: lease ID, path, identity, expiry, renewal count). Lease storage:

```
9,000,000 leases × 300 B ≈ 2.7 GB resident in storage backend
```

Lease expiration is a background sweep. One TTL after such a peak, expiry rate ≈ issuance rate = 2,500/s of revocations — each revocation issues a `DROP USER`/`REVOKE` to the target DB. **The downstream databases, not Vault, are the real bottleneck**, and by a wide margin: role DDL writes the shared `pg_authid` catalog and invalidates catalog caches cluster-wide, so a PostgreSQL cluster tolerates *tens* of role creations per second, not thousands. The §9 lease-storm war story is the calibration point — ~67 CREATE ROLE/s put one cluster at 80% CPU on DDL alone. Treat 2,500/s as a **peak** (a fleet-wide rollout re-authenticating at once), not a steady state; the §4.1 renew-in-place pattern is what keeps the steady-state rate down to pod-churn levels, and §10 sizes the shard count against the peak.

**Mitigation already baked in:** push transit + KV (cacheable, no lease) to the front; reserve dynamic creds for things that genuinely need them.

Note carefully what shortening the TTL does and does not do. If we put every service on a 1-minute TTL, the active-lease count is **unchanged** — issuance rises to 150k/s and 150,000 × 60 s is still 9,000,000 leases — because `issuance_rate × TTL` holds the product constant when the same population of clients each holds one lease. What changes is the *issuance and revocation rate*: 150k CREATE/DROP USER per second, which no database survives. Shortening the TTL does not shrink your lease table; it multiplies your DDL rate. TTL choice is a capacity decision, not a security knob alone.

<!-- clip shorter-leases-keep-the-same-seats-full -->

### Storage backend (Raft)

```
KV secrets:        20,000 secrets × 4 KB avg          ≈ 80 MB
Leases:            9.0 M × 300 B                       ≈ 2.7 GB
Tokens:            ~200k active × 600 B                ≈ 120 MB
PKI cert metadata: 3,000 svc × 2 active certs × 1 KB  ≈ 6 MB
Policies/mounts/identity:                              ≈ 200 MB
------------------------------------------------------------
Raft DB working set                                    ≈ 3.1 GB
```

Comfortably fits in RAM on an `r6i.2xlarge` (64 GB). Raft snapshots ~3 GB every few minutes; keep on EBS (`r6i` has no local disk) + ship to S3.

```mermaid
pie title Raft Working Set Composition (~3.1 GB total)
    "Leases (2.7 GB)" : 2700
    "Policies / mounts / identity (200 MB)" : 200
    "Tokens (120 MB)" : 120
    "KV secrets (80 MB)" : 80
    "PKI cert metadata (6 MB)" : 6
```

In the worst case, leases alone account for ~87% of the Raft working set. That is the reason lease math (issuance rate × TTL), not KV or token storage, is the dominant capacity-planning driver for this platform.

### Audit log volume

Every operation is audited. At 50k ops/sec, each audit entry ~1.2 KB JSON (request + response hashed):

```
50,000 /s × 1.2 KB = 60 MB/s
60 MB/s × 86,400 s  ≈ 5.0 TB/day raw audit
```

That is large. We log audit to a local file device *and* a socket device shipping to a SIEM. Compressed (~8:1) → ~640 GB/day stored, ~230 TB/year at 1-year retention. This dictates a dedicated log pipeline (see [`cross_cutting/prometheus_cardinality_and_scale.md`](cross_cutting/prometheus_cardinality_and_scale.md) for the metrics-vs-logs split).

### HA sizing and KMS unseal

- **Vault HA cluster:** 5 Raft voters (tolerates 2 failures) in the primary region; 3-node performance secondaries in 3 read-heavy regions. Services in the other 4 regions use the nearest of these.
- **KMS unseal calls:** one per node start/restart. With auto-unseal, ~5 nodes × a few restarts/day = trivial (<100 KMS calls/day). KMS is *not* in the hot path — it wraps the master key only at seal/unseal, not per-request.
- **Token/lease throughput per node:** a tuned Vault node handles ~10–15k req/s. To serve 50k/s with headroom we need ~5 active-capable replicas via performance secondaries fronted by request forwarding.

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

    subgraph APPS["Applications<br/>3000 svc / 40 clusters / 8 regions"]
        A1(["payments-svc<br/>K8s SA"])
        A2(["orders-svc<br/>K8s SA"])
        A3(["ci-runner<br/>OIDC JWT"])
        A4(["batch-job<br/>IRSA / AWS"])
    end

    AUTHM{"Auth methods:<br/>k8s · oidc · aws · approle"}

    subgraph VAULTHA["Vault HA Cluster<br/>5x Raft voters"]
        ACTIVE(["ACTIVE"])
        STANDBY(["STANDBY<br/>+2 more"])
        subgraph ENGINES["Secrets Engines"]
            DBENG(["database/<br/>dynamic DB users"])
            PKIENG(["pki/<br/>leaf certs TTL 48h"])
            TRENG(["transit/<br/>encrypt / decrypt"])
            KVENG(["kv-v2/<br/>versioned static"])
        end
    end

    subgraph AUDIT["Audit Devices"]
        AFILE(["file device"])
        ASOCK(["socket device"])
    end

    SIEM(["SIEM · Splunk · Loki"])
    DR(["DR secondary<br/>warm standby, other region"])
    TARGETDB(["Postgres / MySQL /<br/>MongoDB / Redis"])

    subgraph ESOSYNC["In-cluster sync path"]
        CSSTORE(["ClusterSecretStore"])
        EXTSEC(["ExternalSecret"])
        K8SEC(["native k8s Secret"])
    end

    A1 -- "login + read" --> AUTHM
    A2 -- "login + read" --> AUTHM
    A3 -- "login + read" --> AUTHM
    A4 -- "login + read" --> AUTHM
    AUTHM -- "short-lived token<br/>+ policies" --> ACTIVE
    ACTIVE -. "raft" .-> STANDBY
    ACTIVE -- "auto-unseal via<br/>cloud KMS" --> ENGINES
    ENGINES -- "every op" --> AUDIT
    ASOCK --> SIEM
    VAULTHA -. "replicate" .-> DR
    ENGINES -- "generate creds" --> TARGETDB
    CSSTORE -- "auth K8s SA" --> KVENG
    EXTSEC -- "poll 1h, reconcile" --> K8SEC

    class A1,A2,A3,A4 io
    class AUTHM mathOp
    class ACTIVE train
    class STANDBY,DR frozen
    class DBENG,PKIENG,TRENG,KVENG,TARGETDB base
    class AFILE,ASOCK,SIEM req
    class CSSTORE,EXTSEC,K8SEC io
```

Applications authenticate through pluggable auth methods, receive a policy-scoped Vault token, and read from the matching secrets engine; every engine operation is audited to two devices, the cluster replicates to a DR region, and the in-cluster sync path lets External Secrets Operator materialize static KV as native Kubernetes Secrets.

### Component inventory

| Component | Responsibility |
|-----------|----------------|
| Auth methods | Verify workload identity (K8s TokenReview, OIDC iss/aud, AWS STS), map to policies |
| Vault HA cluster | Active node serves writes; Raft replicates; standbys forward |
| `database/` engine | Connect to target DBs as a privileged role; mint/drop dynamic users |
| `pki/` engine | Intermediate CA; sign leaf CSRs; maintain CRL/OCSP |
| `transit/` engine | Hold encryption keys; never export; encrypt/decrypt/sign on request |
| `kv-v2/` engine | Versioned static secret store with soft-delete + metadata |
| Lease manager | Track expiry, fire revocations, handle renewals |
| Audit devices | file + socket, fail-closed |
| Auto-unseal | Cloud KMS unwraps the master key on start |
| DR secondary | Replicated warm standby in another region |
| Performance secondaries | Read-scaling replicas in read-heavy regions |
| External Secrets Operator | Per-cluster reconciler syncing Vault KV → native k8s Secrets |

### Data flow (dynamic DB credential, happy path)

1. `payments-svc` pod has a projected ServiceAccount JWT. It POSTs to `auth/kubernetes/login` with that JWT and a role name.
2. Vault calls the cluster's `TokenReview` API to verify the JWT, maps the SA to policy `payments-db`, returns a Vault token (TTL 1h).
3. App requests `database/creds/payments-ro`. Policy allows it.
4. `database/` engine opens its admin connection to Postgres, runs `CREATE ROLE v-payments-<rand> ... VALID UNTIL ...`, grants read, returns username/password + a **lease ID**.
5. App connects to Postgres with those creds. At ~2/3 of TTL the Vault Agent / SDK renews the lease.
6. On expiry (or explicit revoke), the lease manager runs `DROP ROLE v-payments-<rand>`. Every step audited.

---

## 4. Component Deep Dives

### 4.1 Dynamic Database Secrets Engine + Lease Lifecycle

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    APP(["app"])
    ENGINE("vault database/ engine<br/>admin conn, rotated root")
    PG@{ icon: "logos:postgresql", form: "square", label: "PostgreSQL", pos: "b", h: 44 }
    LEASE(["lease: id, expiry,<br/>revocation_stmt"])
    RAFTN(["Raft"])
    DECISION{"renew or<br/>expire / revoke?"}
    RENEW(["extend VALID UNTIL"])
    DROP(["DROP ROLE<br/>v-payments-ab12cd"])

    APP -- "creds/payments-ro" --> ENGINE
    ENGINE -- "CREATE ROLE v-payments-ab12cd<br/>VALID UNTIL now()+1h" --> PG
    PG --> LEASE
    LEASE --> RAFTN
    RAFTN --> DECISION
    DECISION -- "renew, 2/3 TTL" --> RENEW
    DECISION -- "expire / revoke" --> DROP

    class APP io
    class ENGINE mathOp
    class LEASE,RAFTN base
    class DECISION mathOp
    class RENEW train
    class DROP mathOp
```

A dynamic credential's whole lifecycle — mint, use, renew at 2/3 TTL, or drop on expiry/revoke — runs without a human ever seeing the password.

Configure the connection with a role Vault itself rotates, so even the *admin* password is never static:

```hcl
# database secrets engine: connection + role (HCL via terraform vault provider)
resource "vault_database_secret_backend_connection" "payments" {
  backend       = "database"
  name          = "payments-pg"
  allowed_roles = ["payments-ro", "payments-rw"]

  postgresql {
    connection_url = "postgresql://{{username}}:{{password}}@pg-payments.internal:5432/payments?sslmode=require"
    username       = "vault_admin"          # rotated by vault, see below
    password       = "BOOTSTRAP_ONLY"        # replaced on first root rotation
    max_open_connections = 10
  }
}

resource "vault_database_secret_backend_role" "payments_ro" {
  backend = "database"
  name    = "payments-ro"
  db_name = vault_database_secret_backend_connection.payments.name
  creation_statements = [
    "CREATE ROLE \"{{name}}\" WITH LOGIN PASSWORD '{{password}}' VALID UNTIL '{{expiration}}';",
    "GRANT SELECT ON ALL TABLES IN SCHEMA public TO \"{{name}}\";"
  ]
  revocation_statements = [
    "REVOKE ALL PRIVILEGES ON ALL TABLES IN SCHEMA public FROM \"{{name}}\";",
    "DROP ROLE IF EXISTS \"{{name}}\";"
  ]
  default_ttl = 3600   # 1h
  max_ttl     = 86400  # 24h
}
```

Rotate the admin password itself so no human knows it after bootstrap:

```bash
# one-time: vault takes ownership of vault_admin's password
vault write -force database/rotate-root/payments-pg
# now the bootstrap password is dead; only vault holds the admin credential
```

**Reading creds from a Go service (no static password anywhere):**

```go
func fetchDBCreds(ctx context.Context, c *api.Client) (user, pass, leaseID string, err error) {
    secret, err := c.Logical().ReadWithContext(ctx, "database/creds/payments-ro")
    if err != nil {
        return "", "", "", fmt.Errorf("read db creds: %w", err)
    }
    user = secret.Data["username"].(string)
    pass = secret.Data["password"].(string)
    return user, pass, secret.LeaseID, nil
}
// A background goroutine renews secret.LeaseID at 2/3 of LeaseDuration; on
// failure it re-reads fresh creds and reconnects the pool. No DROP storms
// because each replica holds exactly one lease, renewed in place.
```

#### BROKEN → FIX

**BROKEN** — the pattern this entire platform exists to kill. A shared static DB password committed as a plain Kubernetes Secret, base64 is *not encryption*:

```yaml
# k8s-secret.yaml  -- committed to git, used by 14 services
apiVersion: v1
kind: Secret
metadata:
  name: payments-db
type: Opaque
data:
  # echo -n 'Sup3rSecret!' | base64   <-- reversible, in git history forever
  username: cGF5bWVudHM=          # payments
  password: U3VwM3JTZWNyZXQh      # Sup3rSecret!
```

Problems: one password shared by 14 services (unbounded blast radius), in git history (irrevocable leak), never rotated, no audit of who used it, base64 trivially decoded by anyone with repo read.

**FIX**: per-service dynamic creds with 1h TTL, nothing secret in git. Vault Agent, which renews the lease, is the default for dynamic creds (D3). For an app that can only read a Kubernetes Secret, ESO can mint them:

```yaml
# externalsecret-payments-db.yaml -- references a path, holds no secret value
apiVersion: external-secrets.io/v1
kind: ExternalSecret
metadata:
  name: payments-db
  namespace: payments
spec:
  refreshInterval: 30m
  secretStoreRef:
    name: vault-backend
    kind: ClusterSecretStore
  target:
    name: payments-db        # native k8s Secret ESO will create/refresh
    creationPolicy: Owner
  dataFrom:
    - sourceRef:
        generatorRef:           # generator = dynamic creds, fresh each refresh
          apiVersion: generators.external-secrets.io/v1alpha1
          kind: VaultDynamicSecret
          name: payments-db-dynamic
---
apiVersion: generators.external-secrets.io/v1alpha1
kind: VaultDynamicSecret
metadata:
  name: payments-db-dynamic
  namespace: payments
spec:
  path: database/creds/payments-ro   # 1h-TTL, per-service, auto-revoked
  provider:
    server: https://vault.internal:8200
    auth:
      kubernetes:
        mountPath: kubernetes
        role: payments
        serviceAccountRef:
          name: payments
```

Now: each service gets its own credential, scoped read-only, 1h TTL, auto-revoked, fully audited, and there is *nothing secret in the repo*, only a path reference. A leaked manifest is harmless. ESO does not renew: each refresh mints a new database user, and the old one lives until its TTL ends. So keep `refreshInterval` shorter than the TTL, make the app reload the Secret, and count two users per service.

---

### 4.2 Kubernetes Auth + IRSA (workload identity, zero static tokens)

```mermaid
sequenceDiagram
    participant Pod as K8s Pod (SA JWT)
    participant VK as auth/kubernetes
    participant API as Cluster API
    participant EKS as EKS Pod (IRSA)
    participant VA as auth/aws
    participant STS as AWS STS

    Pod->>VK: login (JWT)
    VK->>API: TokenReview(JWT)
    API-->>VK: verify bound SA, namespace, aud
    VK-->>Pod: Vault token (TTL 1h, policy=payments)

    Note over EKS,STS: Parallel path for AWS workloads (IRSA)
    EKS->>VA: login (signed request)
    VA->>STS: sts:GetCallerIdentity
    STS-->>VA: verify ARN matches bound role
    VA-->>EKS: Vault token (policy=batch)
```

Both auth methods verify workload identity against an external source of truth — the cluster's TokenReview API or AWS STS — before Vault issues a short-lived, policy-scoped token; no static credential is ever presented.

Kubernetes auth uses *short-lived projected tokens*, not the legacy long-lived SA secret:

```yaml
# pod spec: projected SA token, audience-bound, 1h, auto-rotated by kubelet
volumes:
  - name: vault-token
    projected:
      sources:
        - serviceAccountToken:
            path: vault-token
            expirationSeconds: 3600
            audience: vault            # MUST match vault role's bound audience
```

```bash
# configure vault kubernetes auth for the cluster that Vault runs in. Leave
# token_reviewer_jwt unset so Vault reviews incoming JWTs with its OWN
# ServiceAccount token, which the kubelet rotates.
vault write auth/kubernetes/config \
    kubernetes_host="https://$KUBE_API:443" \
    disable_local_ca_jwt=false

vault write auth/kubernetes/role/payments \
    bound_service_account_names=payments \
    bound_service_account_namespaces=payments \
    audience=vault \
    token_policies=payments-db,payments-transit \
    token_ttl=1h
```

Vault's own token means nothing to the other 39 clusters. Each of them gets its own auth mount. With the `jwt` method, Vault checks the ServiceAccount JWT against that cluster's OIDC issuer and stores no reviewer token. The price: a deleted pod's token stays valid until it expires.

```bash
vault auth enable -path=jwt-eu-1 jwt
vault write auth/jwt-eu-1/config oidc_discovery_url="$EU_1_OIDC_ISSUER"
vault write auth/jwt-eu-1/role/payments \
    role_type=jwt \
    bound_audiences=vault \
    user_claim=sub \
    bound_subject=system:serviceaccount:payments:payments \
    token_policies=payments-db,payments-transit \
    token_ttl=1h
```

The `token_policies` / `token_ttl` spelling is deliberate: the bare `policies` and `ttl` parameters are legacy aliases kept for compatibility, and mixing the two spellings on one role is a reliable way to produce a token whose TTL is not what the manifest appears to say.

AWS path for EKS workloads that should authenticate as an AWS identity. This works with either pod-to-role mechanism — **IRSA** (the OIDC-federated original) or **EKS Pod Identity** (AWS's newer association API, and its current recommendation for new clusters) — because Vault only ever sees the resulting signed STS identity, not how the pod obtained it:

```bash
vault write auth/aws/role/batch \
    auth_type=iam \
    bound_iam_principal_arn="arn:aws:iam::123456789012:role/batch-job" \
    token_policies=batch-kv \
    token_ttl=1h
```

#### BROKEN → FIX (the root-token anti-pattern)

**BROKEN** — apps authenticate with the Vault *root token* pasted into a Deployment env var:

```yaml
env:
  - name: VAULT_TOKEN
    value: "hvs.rootXXXXXXXXXXXXXXXXXXXX"   # root token: unlimited, no TTL, no audit identity
```

The root token has unlimited privileges, never expires, and every action shows up in audit as "root" — you lose all attribution, and one leaked manifest = total platform compromise.

**FIX** — root token is revoked after bootstrap; apps use K8s auth, get a 1h policy-scoped token tied to their identity:

```bash
# after initial setup, revoke root entirely (regenerate only via unseal ceremony)
vault token revoke -self
# apps now authenticate as themselves; every audit line shows the real SA
```

---

### 4.3 External Secrets Operator (ESO) Sync

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    CSSTORE(["ClusterSecretStore<br/>per cluster, 1 K8s-auth identity"])
    EXTSEC("ExternalSecret<br/>per app")
    KVV2(["Vault kv-v2"])
    SEC(["native k8s Secret"])
    POD(["mounted / env into pod"])

    CSSTORE --> EXTSEC
    EXTSEC -- "reconcile loop<br/>refreshInterval" --> KVV2
    KVV2 -- "kv read, audited<br/>decoded values" --> SEC
    SEC --> POD

    class CSSTORE,SEC,POD io
    class EXTSEC mathOp
    class KVV2 base
```

ESO's reconcile loop polls Vault kv-v2 on the configured refreshInterval and writes decoded values into a native k8s Secret — the pod sees an ordinary Secret and rotation is transparent to it.

```yaml
apiVersion: external-secrets.io/v1
kind: ClusterSecretStore
metadata:
  name: vault-backend
spec:
  provider:
    vault:
      server: "https://vault.internal:8200"
      path: "kv"
      version: "v2"
      auth:
        kubernetes:
          mountPath: "kubernetes"
          role: "eso-reader"
          serviceAccountRef:
            name: external-secrets
            namespace: external-secrets
---
apiVersion: external-secrets.io/v1
kind: ExternalSecret
metadata:
  name: stripe-api-key
  namespace: payments
spec:
  refreshInterval: 1h
  secretStoreRef: { name: vault-backend, kind: ClusterSecretStore }
  target:
    name: stripe-api-key
    creationPolicy: Owner
  data:
    - secretKey: STRIPE_SECRET_KEY
      remoteRef:
        key: payments/stripe    # ESO adds the mount "kv" and "data"
        property: secret_key
```

**Operational note:** ESO polls. With 3,000 ExternalSecrets at `refreshInterval: 1h`, that is ~0.83 reads/sec average — negligible. But a naive `refreshInterval: 10s` across 3,000 secrets = 300 reads/sec of pure polling overhead, and if all reconcile loops align you get thundering-herd spikes. Jitter the intervals, and for secrets that only change when someone changes them, set `refreshPolicy: OnChange` (sync only when the ExternalSecret's spec/metadata changes or a force-sync annotation is applied) or `refreshPolicy: CreatedOnce` — both remove the object from the polling loop entirely, which `refreshInterval` alone cannot do.

---

### 4.4 Transit (Encryption-as-a-Service) + PKI

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph TRANSIT["transit: encryption-as-a-service"]
        T1(["app plaintext"])
        T2("vault holds key<br/>returns ciphertext")
        T3(["rotate key<br/>new version"])
        T4(["old ciphertext<br/>still decryptable"])
        T5(["rewrap:<br/>re-encrypt to new version"])
        T1 --> T2
        T2 -.-> T3
        T3 --> T4
        T4 -.-> T5
    end

    subgraph PKI["pki: intermediate CA"]
        P1(["app CSR"])
        P2("intermediate CA<br/>signs")
        P3(["leaf cert<br/>TTL 48h"])
        P4(["auto-renew at 50%<br/>CRL / OCSP revocation"])
        P1 --> P2
        P2 --> P3
        P3 -.-> P4
    end

    class T1,P1 io
    class T2,P2 mathOp
    class T3,T4,T5,P3,P4 base
```

Transit never lets key material leave Vault — the app only ever handles ciphertext — while the PKI engine issues short-TTL leaf certificates from an intermediate CA that auto-renew well before expiry.

```bash
# transit: create a rotatable key, encrypt without app ever seeing key bytes
vault secrets enable transit
vault write -f transit/keys/payments-pii

# encrypt (app passes base64 plaintext; gets versioned ciphertext)
vault write transit/encrypt/payments-pii \
    plaintext=$(echo -n "4111-1111-1111-1111" | base64)
# -> ciphertext: vault:v3:abc123...   (v3 = key version, enables rewrap)

# rotate the key; new writes use v4, old ciphertext still decrypts
vault write -f transit/keys/payments-pii/rotate
```

```bash
# pki: intermediate CA issues short-lived leaf certs for mTLS
vault secrets enable -path=pki_int pki
vault write pki_int/roles/svc-mtls \
    allowed_domains="svc.internal" \
    allow_subdomains=true \
    max_ttl=72h
vault write pki_int/issue/svc-mtls common_name="payments.svc.internal" ttl=48h
# returns cert + key + CA chain; agent re-issues at 24h (50% of 48h)
```

The transit pattern means a database breach yields only ciphertext: the attacker has `vault:v3:abc123...` and no way to decrypt without authenticating to Vault, which is audited and revocable.

---

## 5. Design Decisions & Tradeoffs

### D1 — Vault (self-hosted) vs AWS Secrets Manager vs cloud KMS

**Decision:** Self-hosted HashiCorp Vault as the org-wide control plane; cloud KMS only as the unseal root.
**Alternatives:** AWS Secrets Manager (managed), pure cloud KMS + per-cloud secret stores, **OpenBao**.
**Rationale:** We are multi-cloud / multi-cluster and need *dynamic* DB creds + transit + PKI under one policy model. AWS Secrets Manager has no dynamic DB engine of Vault's breadth, no transit, and locks us to AWS. Cloud KMS is key management, not secret lifecycle.
**The licence is part of this decision, not a footnote.** Vault has been under the **BUSL 1.1** source-available licence since August 2023, and HashiCorp is an IBM product line since the acquisition closed in early 2025. **OpenBao** is the Linux Foundation fork of Vault's last MPL-2.0 release, MPL-2.0 licensed under neutral governance, and it is API-compatible for the engines used here (`database/`, `transit/`, `pki/`, `kv-v2`, the k8s and AWS auth methods). We stay on Vault for the Enterprise-only features this design leans on — DR replication and performance secondaries (D7) — which OpenBao does not match; an organization that does not need those, or whose legal team rejects BUSL, should read every Vault reference in this document as an OpenBao reference and lose nothing.
**Consequences:** We own Vault HA, upgrades, and unseal — real operational cost — plus a source-available licence and single-vendor governance. We accept both for capability and breadth.

### D2 — Dynamic vs static secrets

**Decision:** Dynamic by default; static KV only for third-party secrets that cannot be minted (Stripe key, SendGrid key).
**Alternatives:** All-static with scheduled rotation.
**Rationale:** Dynamic creds make a leak self-healing — TTL expiry *is* the rotation. Static rotation is a fragile cron with downtime windows.
**Consequences:** Load shifts onto target databases (DROP/CREATE USER). TTL becomes a capacity parameter (see §2 lease math).

### D3 — ESO vs Vault Agent sidecar vs CSI Secrets Store driver

**Decision:** ESO for KV→native-Secret sync; Vault Agent for dynamic creds that need in-place renewal; CSI driver avoided as default.
**Alternatives:** Vault Agent sidecar everywhere; CSI Secrets Store Provider.
**Rationale:** ESO gives a native `Secret` the whole ecosystem understands, central reconcile, GitOps-friendly. Agent is better when you need lease renewal without a k8s Secret (e.g., short-TTL DB creds in-memory). CSI couples secret lifetime to pod lifetime, and its rotation reconciler ships **disabled** — you must run the driver with `--enable-secret-rotation` or mounts never refresh, which is a silent failure rather than an error.
**Consequences:** ESO materializes secrets as k8s Secrets (etcd) — must enable etcd encryption-at-rest and tight RBAC; see [`cross_cutting/kubernetes_production_hardening.md`](cross_cutting/kubernetes_production_hardening.md).

### D4 — Raft (integrated storage) vs Consul storage backend

**Decision:** Raft integrated storage.
**Alternatives:** Consul as external storage backend.
**Rationale:** Raft removes a whole separate Consul cluster to operate; snapshots are first-class; HA is built in.
**Consequences:** Vault nodes are now stateful — careful with disk, snapshots, and node replacement. No more "stateless Vault, state in Consul" decoupling.

### D5 — Auto-unseal (cloud KMS) vs Shamir key shares

**Decision:** Auto-unseal via cloud KMS.
**Alternatives:** Shamir manual unseal (the default init is 5 key shares with a threshold of 3).
**Rationale:** At 99.99% and frequent pod restarts/autoscaling, a human key-shard ceremony on every restart is incompatible with availability. KMS auto-unseal restarts unattended.
**Consequences:** KMS becomes a hard dependency for unseal; if the KMS key is deleted, Vault is permanently sealed. Protect the KMS key with deletion protection + cross-region replica.

### D6 — Lease TTL = 1h (not 5m, not 24h)

**Decision:** 1h default dynamic TTL.
**Alternatives:** 5m (tighter blast radius), 24h (less DB churn).
**Rationale:** 1h balances leak-window vs DB DROP/CREATE load. 5m → 12× issuance = DB overload; 24h → leaked cred valid a full day.
**Consequences:** A leaked dynamic cred is valid until its lease ends. While the app keeps renewing, that is up to the `max_ttl` of 24h; after the last renewal it is at most 1h. Acceptable given full audit + instant revoke capability.

```mermaid
quadrantChart
    title Dynamic Credential TTL: Leak Window vs DB Churn
    x-axis Shorter leak window --> Longer leak window
    y-axis Lower DB churn --> Higher DB churn
    quadrant-1 Worst of both
    quadrant-2 Short window heavy churn
    quadrant-3 Balanced default
    quadrant-4 Long exposure light churn
    "5 min TTL (12x churn)": [0.12, 0.88]
    "1 hour TTL (chosen)": [0.42, 0.38]
    "24 hour TTL": [0.88, 0.1]
```

The TTL choice trades leak window against database churn: 5 minutes tightens the leak window but multiplies CREATE/DROP load 12x, 24 hours minimizes churn but leaves a leaked credential valid all day — 1 hour is the chosen balance.

### D7 — Performance secondaries vs single big cluster

**Decision:** One primary + regional performance secondaries (Enterprise) / per-region clusters with replication.
**Alternatives:** Single global cluster.
**Rationale:** 50k reads/sec globally with cross-region latency demands local read serving.
**Consequences:** Replication lag means writes go to primary; reads local. Acceptable for read-heavy transit/KV.

### Comparison table

| Dimension | Vault (self-host) | OpenBao | AWS Secrets Mgr | GCP Secret Mgr | Azure Key Vault | KMS only |
|-----------|-------------------|---------|-----------------|----------------|-----------------|----------|
| Dynamic DB creds | Yes (broad) | Yes (same engines) | Limited (rotation lambda) | No | No | No |
| Transit (EaaS) | Yes | Yes | No | No | Partial (keys) | Encrypt only |
| PKI / CA | Yes | Yes | AWS Private CA (separate) | CAS (separate) | Partial | No |
| DR replication / perf secondaries | Enterprise | Not matched | n/a (managed) | n/a | n/a | n/a |
| Licence | BUSL 1.1 (IBM) | MPL 2.0 (Linux Foundation) | Proprietary | Proprietary | Proprietary | Proprietary |
| Multi-cloud | Yes | Yes | No | No | No | No |
| Ops burden | High | High | None | None | None | Low |
| Audit granularity | Per-request | Per-request | CloudTrail | Cloud Audit | Azure Monitor | CloudTrail |
| Cost model | Compute + Enterprise licence | Compute only | Per-secret/mo | Per-version | Per-op | Per-op |

---

## 6. Real-World Implementations

- **Adobe** runs one of the largest known Vault deployments — publicly described handling tens of thousands of requests/sec across hundreds of namespaces, with a heavy emphasis on **transit encryption-as-a-service** so application teams never hold key material. Adobe engineers have written about scaling Vault's storage and the operational discipline of auto-unseal + Raft snapshots, and about per-team namespace isolation to keep blast radius bounded.

- **Cloudflare** built secret distribution around short-lived, frequently-rotated credentials and mTLS everywhere; their internal PKI issues short-TTL certs for service-to-service auth, mirroring the `pki/` short-cert + auto-renew pattern here. Cloudflare's post-incident writeups repeatedly stress that *no long-lived shared secrets* is the design goal, not an aspiration.

- **Shopify** uses Vault extensively for dynamic cloud and database credentials in a very high-throughput commerce environment; they have discussed Kubernetes-auth-based workload identity so that pods authenticate as themselves (ServiceAccount) rather than carrying static tokens — exactly the §4.2 pattern.

- **GitHub** publicly documented a 2022 incident where OAuth tokens issued to third-party integrators (Travis CI, Heroku) were abused; the remediation hardened **token scoping, rotation, and revocation** — a direct argument for short-TTL, narrowly-scoped, instantly-revocable credentials over broad static tokens. GitHub also runs secret-scanning to catch leaked static secrets, complementing (not replacing) dynamic issuance.

- **Roblox** has discussed using Vault for service credentials at scale; their well-known 2021 multi-day outage centered on Consul (used as a backend for HashiCorp tooling) under load, which is part of why integrated **Raft** storage (D4) is now preferred over Consul-backed Vault — fewer moving stateful systems to fail under stress.

Common thread: every one of these organizations treats "static long-lived secret" as a bug class, scopes credentials to identity, keeps TTLs short, and invests heavily in audit + revocation speed.

---

## 7. Technologies & Tools

| Tool | Type | Dynamic creds | Transit/EaaS | Sync to k8s | Multi-cloud | Best for |
|------|------|---------------|--------------|-------------|-------------|----------|
| HashiCorp Vault (BUSL 1.1) | Self-hosted control plane | Yes (DB/cloud/PKI) | Yes | via ESO/Agent/CSI | Yes | Org-wide dynamic secrets, EaaS, PKI |
| OpenBao (MPL 2.0, Linux Foundation) | Self-hosted control plane, Vault fork | Yes (same engines) | Yes | via ESO/Agent/CSI | Yes | The same, where a source-available licence is unacceptable |
| AWS Secrets Manager | Managed | Rotation-lambda only | No | via ESO | No (AWS) | AWS-only static secrets + rotation |
| GCP Secret Manager | Managed | No | No | via ESO | No (GCP) | GCP-only versioned static secrets |
| Azure Key Vault | Managed | No | Keys/HSM | via ESO/CSI | No (Azure) | Azure static secrets + HSM keys |
| External Secrets Operator | Sync controller | Passthrough (Vault gen) | No | Yes (native) | Yes (any backend) | Backend → native k8s Secret |
| SOPS / sealed-secrets | Encrypt-in-git | No | No | Yes (decrypt in cluster) | Yes | GitOps secrets without a live backend |

Guidance: use **Vault** (or **OpenBao**, if BUSL is a blocker and you do not need Enterprise DR replication) as the source of truth for dynamic creds + transit + PKI; **ESO** to surface KV into clusters; **cloud secret managers** only where a managed single-cloud store is simpler and dynamic creds aren't needed; **SOPS/sealed-secrets** for small GitOps setups with no central server. CSI driver where you need pod-lifecycle-bound mounting — remembering that its rotation reconciler is opt-in and off by default; otherwise ESO.

---

## 8. Operational Playbook

### (a) Rotation & eval gate

- **Root credential rotation:** `vault write -force database/rotate-root/<conn>` on a 90-day schedule; the admin password Vault holds is replaced and never logged.
- **Transit key rotation:** rotate monthly (`transit/keys/<k>/rotate`); run a **rewrap job** to migrate old ciphertext forward so you can eventually retire old key versions.
- **PKI:** intermediate CA rotated yearly; leaf certs auto-renew at 50% TTL.
- **Eval/promotion gate:** any policy or auth-role change runs through a CI pipeline that (1) `vault policy fmt` + lints, (2) applies to a **staging Vault** and runs an integration test verifying a sample pod can read exactly the intended paths and *cannot* read others (negative tests), (3) only then promotes via PR. No direct prod policy edits. Tie this into the supply-chain controls in [`cross_cutting/supply_chain_security_pipeline.md`](cross_cutting/supply_chain_security_pipeline.md).

### (b) Observability

Scrape Vault's Prometheus telemetry. Critical signals:

```
vault_core_unsealed                  # 0 = SEALED, page immediately
vault_expire_num_leases              # active lease count -> capacity + lease-storm early warning
vault_token_count                    # active tokens
vault_core_handle_request_count      # request rate
vault_runtime_alloc_bytes            # memory pressure (leases live in RAM)
vault_audit_sink_failure             # one audit device failing -> fix it before the second one fails
vault_audit_log_request_failure      # no device could write -> Vault refuses requests
vault_secret_lease_creation          # issuance rate -> downstream DB load
```

```promql
# alert: Vault sealed
max(vault_core_unsealed) < 1
# alert: lease growth abnormal (storm). vault_expire_num_leases is a GAUGE, so
# rate() is wrong here -- rate() assumes a monotonic counter and swallows every
# decrease as a reset, which is exactly the signal you are trying to see.
# deriv() fits a least-squares line and gives leases-per-second of growth.
# With renew-in-place the count is flat, so 20/s for 10 minutes is a storm (§9: 67/s).
deriv(vault_expire_num_leases[10m]) > 20
# alert: one audit device fails while another may still write
increase(vault_audit_sink_failure[1m]) > 0
# alert: no audit device could write, so Vault refuses requests
increase(vault_audit_log_request_failure[1m]) > 0
```

Watch **lease-count cardinality** in your metrics pipeline — per-mount lease labels can explode; see [`cross_cutting/prometheus_cardinality_and_scale.md`](cross_cutting/prometheus_cardinality_and_scale.md). Trace login→read→lease as an OTel span chain so you can attribute p99 issuance latency to TokenReview vs DB CREATE ROLE. Define SLOs (issuance p99 < 100ms, availability 99.99%) and budget against them per [`cross_cutting/slo_error_budget_math.md`](cross_cutting/slo_error_budget_math.md).

### (c) Runbooks

**Runbook 1 — Vault sealed.**
Symptom: `vault_core_unsealed=0`, all auth/read failing, apps cannot start.
Diagnosis: check whether nodes lost quorum (Raft) or auto-unseal KMS call failed (`vault status`, KMS access logs, IAM on the unseal role).
Mitigation: if KMS-permission regression — restore the IAM policy; nodes auto-unseal on next start. If quorum loss — bring back a voter or restore from snapshot.
Resolution: confirm `vault_core_unsealed=1` on all nodes; verify a test login + read; postmortem the KMS/IAM change.

**Runbook 2 — Lease storm.**
Symptom: `vault_expire_num_leases` climbing fast; target DB CPU spiking from CREATE/DROP ROLE churn; issuance p99 breaching 100ms.
Diagnosis: identify the offending mount/role (`vault list sys/leases/lookup/...`); usually a client that reads new credentials every few seconds instead of renewing.
Mitigation: put a rate-limit quota on `database/creds/<role>` (`sys/quotas/rate-limit`, for example `rate=1 interval=10m`, because Vault counts per client IP and each replica asks only once in 3 s), then roll back or fix the app so that it *renews*. A longer TTL makes it worse: the unused roles live longer. Revoke the unused leases in small batches, because each one is a `DROP ROLE`.
Resolution: confirm lease growth flat; the client fixed; DB CPU normal. Add an alert at the lease-growth threshold.

**Runbook 3 — Audit device blocking writes.**
Symptom: requests timing out / 500s; `vault_audit_log_request_failure` > 0. Vault is **fail-closed**: if it cannot write audit, it refuses the request.
Diagnosis: audit file device disk full, or socket device (SIEM) backpressured/unreachable.
Mitigation: free disk / fix the SIEM sink. Ensure ≥2 audit devices so one failing does not block (Vault succeeds if *any* enabled device writes — but if all fail, it blocks by design).
Resolution: disk/SIEM healthy, failures at zero, requests flowing. Add disk-usage and SIEM-reachability alerts. Never disable auditing to "fix" this.

**Runbook 4 — Leaked secret revocation (incident response).**
Symptom: a credential or token appears in a log/repo/paste.
Diagnosis: identify the lease/token/path from the leaked value; check audit logs for usage since exposure.
Mitigation: `vault lease revoke -prefix database/creds/<role>` (revoke all under a path) or `vault token revoke <id>`; for transit, rotate the key and rewrap; for KV, write a new version and let ESO propagate.
Resolution: confirm revocation in audit; if it was a static KV third-party key, rotate it upstream too. Document exposure window and what the audit log shows was accessed.

---

## 9. Common Pitfalls & War Stories

1. **The committed-Secret leak (industry-wide).** Static DB passwords in base64 `Secret` manifests in git are the single most common breach root cause. GitHub's own secret-scanning blocks **millions** of leaked credentials per year across public repos. Quantified pattern: one company found a 4-year-old Postgres password in git history shared by 14 services — a single repo-read leak would have exposed every payments table; remediation forced a platform-wide migration to dynamic creds (the §4.1 BROKEN→FIX). Pre-platform exposure window: effectively unbounded.

2. **Lease storm melts the primary database.** The retry loop of one service read new credentials every 3 seconds instead of renewing its lease. At 200 replicas that is ~67 CREATE ROLE/sec from one service, and with a 1h TTL none of the old roles went away: after 40 minutes the database held about 160,000 of them. The DB spent 80%+ CPU on role DDL, latency for real queries blew past 2s, and the on-call paged for a "database outage" that was actually a secrets-issuance bug. Impact: ~40 min of degraded payments, est. low-six-figure revenue dip. Fix: renew in place, back off after an error, and a rate-limit quota on `database/creds/<role>` that is low enough for one client IP, such as 1 request in 10 minutes.

<!-- clip relogin-mints-a-new-db-user-each-time -->

3. **Audit fail-closed mistaken for an outage.** The disk of the file device had been full for days with no alert, because the socket device to the SIEM still worked. Then the SIEM went unreachable; with no device left to write to, Vault correctly refused requests it could not audit, and ~600 services failed to fetch creds on rollout. The team's first instinct — "disable auditing to restore service" — would have created a *blind* window during an incident. Correct fix was free disk space for the file device, and an alert for each device on its own. Impact: ~12 min platform-wide secret-read failures before the SIEM was restored.

<!-- clip no-audit-record-no-answer -->

4. **Auto-unseal KMS key over-locked.** An overzealous "least privilege" cleanup removed `kms:Decrypt` from the Vault unseal role. The running cluster was fine, because each node had the root key in memory, until a routine node replacement restarted a pod that could not unseal, then a deploy rolled the rest. With the third sealed node of five the majority was gone and Vault stopped answering. Result: a fully sealed cluster, RTO ~22 min while IAM was restored. Lesson: the unseal KMS grant is load-bearing; protect it with change review and deletion protection, and after each change to the unseal role restart one standby node and check that it unseals.

<!-- clip restart-finds-the-kms-door-shut -->

5. **CSI-mounted secret never rotates.** A team used the CSI Secrets Store driver and assumed rotation was automatic. It is not: the driver's rotation reconciler is **opt-in and off by default** (`--enable-secret-rotation`, with `--rotation-poll-interval`), so secrets were mounted at pod start and stayed stale for the pod's whole 30-day lifetime. A rotated upstream key meant half the fleet was using a dead credential after rotation. Impact: intermittent auth failures across ~120 pods until pods were force-recycled. Lesson: rotation semantics differ per delivery mechanism (ESO polls; CSI needs explicit rotation config; Agent renews leases).

6. **Over-broad policy = lateral movement.** A wildcard policy `path "secret/*" { capabilities = ["read"] }` handed to one service let a compromised pod read *every* team's KV. Tie this to supply-chain hardening — a compromised base image with that policy is catastrophic; see [`cross_cutting/supply_chain_security_pipeline.md`](cross_cutting/supply_chain_security_pipeline.md). Fix: namespace/path-scoped policies, negative integration tests in the §8 eval gate. Estimated exposure: ~2,000 secrets readable by a single service for the months the wildcard existed.

---

## 10. Capacity Planning

### Scaling formulas

```
active_leases        = replicas that hold one (normal, renewed in place)
                     = issuance_rate (/s) × dynamic_TTL (s)  (worst case, nobody renews)
db_revocation_rate   ≈ issuance_rate (steady state)        # each expiry = 1 DROP
audit_volume (B/s)   = total_ops (/s) × avg_entry_bytes
raft_working_set (B) = active_leases×300 + active_tokens×600 + kv_bytes + meta
vault_active_nodes   = ceil(peak_read_rate / per_node_capacity)   # + Raft quorum
perf_secondaries     = ceil(regional_read_rate / per_node_capacity) per region
```

Per-node tuned throughput ≈ 10–15k req/s. Quorum: 5 voters tolerate 2 losses.

### Worked example

Targets: 50k reads/sec peak, 2,500 dynamic issuances/sec, 1h TTL, 8 regions.

```
active_leases     = 2,500 × 3,600 = 9,000,000  (worst case; normal is ~30,000)
db_drop_rate      ≈ 2,500 /s at PEAK. Role DDL is catalog-heavy: §9 shows ~67
                    CREATE ROLE/s taking a PostgreSQL cluster to 80% CPU, so
                    budget ~50/s per cluster, not 250/s. Two levers, used together:
                      - shard the target fleet (50 clusters at 50/s absorbs the peak)
                      - keep STEADY-STATE issuance far below peak with renew-in-place
                        (§4.1), so 2,500/s is only touched during a fleet rollout,
                        which the rollout itself should batch rather than stampede
audit_volume      = 50,000 × 1.2 KB = 60 MB/s = 5.0 TB/day raw (~640 GB/day @8:1)
raft_working_set  ≈ 9.0M×300 + 200k×600 + 80MB + 200MB ≈ 3.1 GB  (fits r6i.2xlarge RAM)
vault_active_caps = 50,000 / 12,000 ≈ 4.2 -> 5 active-capable replicas
```

The 250 DROP/s-per-cluster figure that a first pass produces is the trap here: it is arithmetically fine (2,500 ÷ 10) and contradicted by this document's own incident data. Any "therefore N shards" line has to be checked against a measured per-shard ceiling, not against a round number of shards.

**Topology & cost (AWS, us-east-1 primary + 3 read regions):**

| Item | Spec | Qty | $/mo est. |
|------|------|-----|-----------|
| Primary Vault voters | `r6i.2xlarge` (8 vCPU/64 GB) @ $0.504/hr | 5 | ~$1,840 |
| Perf-secondary nodes (3 regions ×3) | `r6i.xlarge` @ $0.252/hr | 9 | ~$1,656 |
| DR secondary cluster | `r6i.xlarge` @ $0.252/hr | 3 | ~$552 |
| EBS gp3 (snapshots + raft) | 200 GB ×17 @ $0.08/GB-mo | — | ~$272 |
| KMS unseal key + requests | 1 key, low volume | — | ~$5 |
| Audit storage (S3, 1yr, compressed) | ~230 TB | — | ~$5,300 |
| Cross-region replication egress | ~est. | — | ~$900 |
| **Total** | | | **~$10,500/mo** |

All instance lines are us-east-1 on-demand list at 730 hr/month; a Savings Plan or RI would take the compute lines down materially but is deliberately not assumed here. Note that the audit-log line alone is half the bill — this is a platform whose dominant cost is *proving what happened*, not doing it.

Compare to AWS Secrets Manager at this volume: 20,000 secrets × $0.40/secret/mo = $8,000/mo *plus* $0.05 per 10k API calls. Only the KV reads could move there: 12.5k/s is 1.08B calls/day, or 108,000 × $0.05 = **$5,400/day ≈ $162K/month in API charges alone**, 15x the whole Vault bill, before you notice that Secrets Manager cannot mint dynamic database users or do transit at all. Vault's compute model wins decisively at this read volume; the value is dynamic creds + transit, not just price.

For node hardening, etcd-encryption (ESO materializes k8s Secrets), PodSecurity, and seccomp on Vault pods, follow [`cross_cutting/kubernetes_production_hardening.md`](cross_cutting/kubernetes_production_hardening.md).

---

## 11. Interview Discussion Points

**Q1. Why are dynamic secrets fundamentally safer than rotating static secrets?**
Dynamic secrets make the credential's *existence* time-bounded: TTL expiry is the rotation, executed automatically with no downtime window and no shared blast radius. Static rotation is a scheduled job that must coordinate every consumer simultaneously, fails open if any consumer misses the cutover, and still leaves a long-lived secret valid between rotations. With dynamic creds a leaked credential dies one TTL (1h here) after the last renewal, at `max_ttl` (24h) at the latest, and every issuance is uniquely attributable. Practically: reserve static for third-party keys you cannot mint, make everything you control dynamic.

**Q2. How do you choose the dynamic-credential TTL?**
It is a capacity decision as much as a security one. Active leases = issuance_rate × TTL, and each expiry triggers a DROP/REVOKE on the target DB at roughly the issuance rate. Shorter TTL shrinks the leak window but multiplies DB DDL load (5m TTL = 12× the CREATE/DROP churn of 1h). 1h is a common balance: short enough that a leak is contained, long enough that the database isn't drowning in role DDL. If you need a tighter window, shard the target DBs to absorb the revocation rate rather than blindly cutting TTL.

**Q3. Walk through Kubernetes auth — why is it better than a static token?**
The pod presents a projected ServiceAccount JWT (audience-bound, ~1h, kubelet-rotated). Vault verifies it via the cluster's TokenReview API, confirms the bound SA/namespace/audience match a role, and issues a short-lived Vault token scoped to that identity's policies. There is no static credential anywhere: the pod authenticates *as itself*, every action in audit shows the real ServiceAccount, and with TokenReview a deleted pod or ServiceAccount can no longer log in. (A `jwt` mount cannot see the deletion, so there the JWT works until it expires.) A static token, by contrast, is a long-lived bearer secret with no identity binding and no attribution.

**Q4. What is auto-unseal and what's the failure mode?**
Vault encrypts its master key with a cloud KMS key; on start it calls KMS to unwrap and unseal automatically, removing the manual Shamir key-shard ceremony. This is essential for availability when pods restart or autoscale. The failure mode is that KMS becomes a hard unseal dependency: lose `kms:Decrypt` permission and new/restarted nodes seal; *delete* the KMS key and Vault is permanently, unrecoverably sealed. Mitigate with deletion protection, cross-region KMS replicas, and treating the unseal grant as load-bearing in change review (see §9 war story 4).

**Q5. Why is Vault fail-closed on audit, and how do you operate around it?**
If Vault cannot write an audit record, it refuses the request — because a successful operation with no audit trail is worse than a failed one in a security system. Operationally you run at least two audit devices (e.g., a local file device plus a socket device to your SIEM); Vault succeeds if any enabled device writes, so a SIEM outage degrades to file-only rather than blocking. Alert on each device on its own, because one dead device is silent until the second one fails too. The anti-pattern is disabling auditing to "restore service" during an incident — that creates a blind window exactly when you most need attribution.

**Q6. ESO vs Vault Agent sidecar vs CSI driver — when each?**
ESO when you want a native Kubernetes Secret the whole ecosystem consumes, with central reconcile and GitOps workflow — ideal for KV. Vault Agent when you need lease *renewal* in place (short-TTL dynamic DB creds held in memory, renewed at 2/3 TTL) without materializing a k8s Secret. CSI Secrets Store when you want secrets mounted as files tied to pod lifecycle — but beware that its rotation reconciler is opt-in and off by default (`--enable-secret-rotation`), so an unconfigured install leaves mounted secrets stale for the pod's whole lifetime (§9 war story 5). Most orgs use ESO for static + Agent for dynamic, and avoid CSI as a default.

**Q7. How does transit (encryption-as-a-service) change the breach calculus?**
The application sends plaintext and receives versioned ciphertext (`vault:v3:...`); the key never leaves Vault and the app physically cannot exfiltrate key material. A full database breach then yields only ciphertext — useless without authenticating to Vault, which is audited and revocable. Key rotation produces a new version while old ciphertext still decrypts, and a rewrap operation migrates old ciphertext to the new key without ever exposing plaintext. It moves the trust boundary from "every app that touches data" to "Vault plus its audit log."

**Q8. Raft vs Consul storage — why did the industry shift to Raft?**
Raft integrated storage puts Vault's state inside Vault itself with built-in HA, first-class snapshots, and no separate stateful system to operate. Consul-backed Vault meant running and scaling a *second* distributed system whose failure took Vault down — Roblox's multi-day 2021 outage centered on Consul under load is the canonical cautionary tale. Raft trades "stateless Vault nodes" for "stateful Vault nodes you must snapshot and replace carefully," which is the better trade for most operators: fewer moving parts that can fail under stress.

**Q9. How do you revoke a leaked credential fast, and what are the limits?**
For dynamic creds: `vault lease revoke -prefix database/creds/<role>` revokes every lease under a path in seconds, dropping the DB users. For tokens: `vault token revoke`. For transit: rotate the key and rewrap so the leaked key version can be retired. For static KV: write a new version (ESO propagates) and rotate the secret upstream too, since you don't control its lifecycle. The limit: a dynamic cred can still be used within its TTL until you revoke, so detection speed matters — pair revocation with audit-log analysis to determine what was accessed during the exposure window.

**Q10. How do you prevent over-broad policies enabling lateral movement?**
Scope policies to the narrowest path and capability the workload needs — never `secret/*` read for a single service (§9 war story 6). Enforce this with a CI eval gate: policy changes apply to a staging Vault and run *negative* integration tests proving a sample pod can read exactly its intended paths and is denied everything else, gated by PR review before prod. Combine with namespace isolation (Enterprise) or per-team mount paths so a compromised workload's blast radius is bounded to its own secrets.

**Q11. How do you scale reads to 50k/sec across regions?**
Most traffic is cacheable transit + KV, not dynamic issuance. Front the system with performance secondaries (or per-region clusters with replication) so reads serve locally without cross-region latency; the primary handles writes and replicates out. Per tuned node ~10–15k req/s, so ~5 active-capable replicas meet 50k/s with quorum headroom. Push transit and KV to the front (no lease, cacheable) and keep dynamic issuance — the expensive DB-touching path — to the ~5% of traffic that truly needs it.

**Q12. What's your DR strategy and how do you hit RPO ≤ 5 min / RTO ≤ 15 min?**
Run a warm DR secondary in another region receiving continuous replication (RPO bounded by replication lag, kept under 5 min). Snapshot Raft regularly to S3 as a second recovery path. On primary loss, promote the DR secondary (RTO target 15 min: DNS/endpoint cutover + verify unseal + smoke-test a login/read). The KMS unseal key must exist (replicated) in the DR region or the promoted cluster cannot unseal — a frequently-missed dependency. Rehearse promotion regularly; an unrehearsed DR plan is a guess.
