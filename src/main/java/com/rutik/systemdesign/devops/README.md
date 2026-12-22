# DevOps, Cloud & Platform Engineering — Senior Engineer & Interview Prep Guide

A comprehensive, one-stop reference for mastering **DevOps, SRE, Cloud, and Platform Engineering** — from Linux/OS internals and container runtimes through the full Kubernetes stack, CI/CD and GitOps, Infrastructure as Code, cloud platforms (AWS-primary, GCP/Azure compared), the observability stack, SRE practice, and DevSecOps supply-chain security. Covers everything a senior DevOps / SRE / Platform engineer is expected to know in technical interviews.

> **No runtime application** — all content is Markdown with executable-shaped YAML / HCL / Dockerfile / Bash / PromQL / Rego / Go code blocks.

> **Audited and migrated (2026-08-04).** The repo-wide factual audit is **complete for the original 41
> modules** (~1,560 claims verified, ~215 corrections — commits `7f98bf4`, `9462731`,
> `ecd9414`), and every module Q&A in the section carries **an authored
> `**Short:**` MCQ summary** (first pass in commit `6ce35a6`). The 15 original case studies and 8 cross-cutting
> primitives were audited too, and re-audited 2026-08-05. The four modules and the case study added 2026-11-25 were written against dated version anchors and are not part of that audit. This section is the most
> version-exposed in the repo: see `CLAUDE.md` -> "What the audit found" before writing here,
> and audit a claim before writing a `**Short:**` line against it.

---

## Intuition

> **One-line analogy**: DevOps is the discipline of turning *"it works on my machine"* into *"it works, observably and reproducibly, on ten thousand machines that nobody logs into."*

**Mental model**: Every production system is a control loop. You declare a desired state (Git, Terraform, a Kubernetes manifest), a controller continuously reconciles reality toward it, and an observability pipeline tells you the gap between intent and reality. DevOps engineering is the practice of making that loop fast (CI/CD), safe (progressive delivery, policy gates), cheap (autoscaling, FinOps), and recoverable (DR, error budgets). Almost every tool in this section — Kubernetes controllers, ArgoCD, Terraform plan/apply, Prometheus alerting — is a variation on *declare → reconcile → observe → correct*.

**Why it matters**: Modern software organizations live and die on deployment velocity and reliability. The senior DevOps engineer is the person who can ship 100 times a day without taking the site down, prove the system is healthy with data, and restore service in minutes when it isn't. Interviews test whether you understand the *mechanics* underneath the tools — why a Pod gets OOMKilled, what etcd does during a control-plane outage, how a canary actually shifts traffic — not just which `kubectl` flag to type.

**Key insight**: The hardest problems in DevOps are not "how do I run this container" — they are **state, blast radius, and feedback latency**. Where does the source of truth live (Git vs cluster vs cloud API)? When something breaks, how many users/regions/tenants does it take down? And how long between a bad change shipping and someone (or something) noticing? Master those three axes and the rest is configuration.

---

## 1. Section Overview

This section covers:

- **Foundations** — Linux process/cgroup/namespace internals, shell automation, networking for ops (DNS, CIDR, TLS/mTLS, L4/L7 LB), Git workflows
- **Containers & Kubernetes** — Docker image internals, OCI runtimes (containerd/runc/CRI-O), the full K8s control plane and data plane, networking (CNI/Cilium/Gateway API), storage (CSI), scheduling/autoscaling (HPA/VPA/KEDA/Karpenter), capacity and quota management, security (RBAC/PSS/admission), runtime security and eBPF observability (Falco/Tetragon), Helm/Kustomize, Operators/CRDs, multi-cluster and fleet management
- **CI/CD & GitOps** — pipeline anatomy, GitHub Actions/GitLab CI/Jenkins/Tekton, deployment strategies (blue-green/canary/progressive delivery), ArgoCD/Flux, artifact/registry management
- **Infrastructure as Code & Config** — Terraform (state, modules, drift, remote backends), Terragrunt/Pulumi/CloudFormation/CDK/OpenTofu, Ansible/config management, secrets management (Vault, ESO, SOPS), certificate and PKI lifecycle (cert-manager, ACME, private CA)
- **Cloud platforms** — AWS (IAM/VPC/EC2/S3/EKS/Well-Architected) as the worked default, with GCP/Azure equivalents in comparison tables; serverless/FaaS; cloud networking & CDN; cost optimization / FinOps
- **Observability & SRE** — Prometheus/PromQL/Thanos, logging (Loki/EFK), tracing (OpenTelemetry/Tempo/Jaeger), Grafana/Alertmanager, SLI/SLO/error budgets, incident management & on-call
- **DevSecOps & Reliability** — supply-chain security (SAST/DAST/SCA, image scanning, SBOM, Sigstore/SLSA), policy-as-code (OPA/Gatekeeper/Kyverno), disaster recovery, platform engineering / IDPs
- **Specialized Platforms & Performance** — ML platform / GPU infrastructure on Kubernetes (GPU Operator, MIG/time-slicing, Karpenter GPU pools, Kubeflow/Ray), event-streaming operations (Strimzi/Kafka, partition & disk sizing, consumer lag, rebalancing), performance & load testing (k6, Locust, capacity tests, CI perf gates)

**Primary cloud:** AWS. GCP and Azure equivalents are given in comparison tables where relevant.

---

## 2. Scope & Non-Overlap Boundary

This section is deliberately scoped to **not duplicate** adjacent sections. Where a topic is already covered elsewhere, this section **cross-references it and adds only the DevOps/infrastructure-specific angle**:

| Already covered in... | DevOps section does NOT re-teach | DevOps section DOES cover |
|-----------------------|----------------------------------|---------------------------|
| [`backend/service_mesh_and_service_discovery`](../backend/service_mesh_and_service_discovery/service_mesh_and_service_discovery.md) | Istio/Envoy internals, xDS, mTLS theory | Operating a mesh across clusters; mesh as a platform capability |
| [`backend/chaos_engineering`](../backend/chaos_engineering/chaos_engineering.md) | Steady-state hypothesis, fault-injection taxonomy | DR drills, GameDays as an SRE operational practice |
| [`backend/observability_and_monitoring`](../backend/observability_and_monitoring/observability_and_monitoring.md) | App-level instrumentation (Micrometer, MDC, SLO concepts in code) | Running the observability *infrastructure* — Prometheus/Loki/Tempo/Grafana/Alertmanager at scale |
| [`backend/backend_security_owasp`](../backend/backend_security_owasp/backend_security_owasp.md) | Application code vulnerabilities (SQLi/XSS/CSRF) | Supply-chain & infra security — image scanning, SBOM, signing, admission policy |
| [`backend/container_and_deployment_patterns`](../backend/container_and_deployment_patterns/container_and_deployment_patterns.md) | App-developer view of Docker/K8s deploy basics | Cluster operation, runtime internals, multi-tenant platform concerns |
| [`database/backup_recovery_and_disaster_recovery`](../database/backup_recovery_and_disaster_recovery/backup_recovery_and_disaster_recovery.md) | DB-specific PITR/WAL backup mechanics | Infra-wide multi-region DR architecture and failover |
| [`database/replication_and_high_availability`](../database/replication_and_high_availability/replication_and_high_availability.md) | DB replication/HA internals | Infra HA topology, multi-AZ/region failover |
| [`hld/`](../hld/README.md) | Distributed-systems theory (CAP, consistent hashing, sharding) | Operating those systems in production |

**DevOps owns**: Linux/OS internals for ops, cloud networking, container *runtime internals*, the full Kubernetes stack, CI/CD & GitOps, IaC, cloud platforms, the observability *infrastructure*, SRE practice (SLO math, incident command, on-call), DevSecOps supply chain, policy-as-code, infra DR, platform engineering, and FinOps.

---

## 3. Module Table

| # | Module Directory | Phase | Difficulty | Key Topics |
|---|-----------------|-------|------------|------------|
| 1 | [linux_and_os_fundamentals](linux_and_os_fundamentals/linux_and_os_fundamentals.md) | 1 - Foundations | Intermediate | Processes, signals, file descriptors, cgroups v2, namespaces, systemd, /proc, ulimits, OOM killer |
| 2 | [shell_scripting_and_automation](shell_scripting_and_automation/shell_scripting_and_automation.md) | 1 - Foundations | Beginner | Bash, `sed`/`awk`/`jq`, Python for ops, idempotent scripts, exit codes, `set -euo pipefail` |
| 3 | [networking_for_devops](networking_for_devops/networking_for_devops.md) | 1 - Foundations | Intermediate | DNS, DHCP, CIDR/subnetting (IPv4 and IPv6), NAT, NAT64/DNS64, firewalls, L4/L7 load balancing, TLS/mTLS/certs, Nginx/Envoy reverse proxy |
| 4 | [version_control_and_git_workflows](version_control_and_git_workflows/version_control_and_git_workflows.md) | 1 - Foundations | Beginner | Git internals, trunk-based vs GitFlow, monorepo vs polyrepo, hooks, release tagging |
| 5 | [containers_and_docker](containers_and_docker/containers_and_docker.md) | 2 - Containers & K8s | Intermediate | Namespaces/cgroups, image layers, multi-stage builds, distroless, BuildKit, ENTRYPOINT/CMD, Docker networking, HEALTHCHECK, Docker Compose, Dockerfile best practices |
| 6 | [container_runtimes_and_oci](container_runtimes_and_oci/container_runtimes_and_oci.md) | 2 - Containers & K8s | Advanced | containerd, runc, CRI-O, OCI image/runtime spec, gVisor/Kata isolation, plus 1 deep-dive sub-file |
| 7 | [kubernetes_architecture](kubernetes_architecture/kubernetes_architecture.md) | 2 - Containers & K8s | Advanced | API server, etcd, scheduler, controller-manager, kubelet, kube-proxy, reconciliation loop, plus 1 deep-dive sub-file (cluster lifecycle and fleet upgrades) |
| 8 | [kubernetes_workloads_and_objects](kubernetes_workloads_and_objects/kubernetes_workloads_and_objects.md) | 2 - Containers & K8s | Intermediate | Pods, init and native sidecar containers, Deployments, StatefulSets, DaemonSets, Indexed Jobs and failure policies, CronJobs, Services, Gateway API routes, PodDisruptionBudgets, ConfigMap/Secret, Downward API |
| 9 | [kubernetes_networking](kubernetes_networking/kubernetes_networking.md) | 2 - Containers & K8s | Advanced | CNI (Calico/Cilium/eBPF), kube-proxy modes, Gateway API (and the frozen Ingress API), NetworkPolicy, CoreDNS, dual-stack Services, plus 2 deep-dive sub-files (Cilium/eBPF, IPv6 and dual-stack) |
| 10 | [kubernetes_storage_and_state](kubernetes_storage_and_state/kubernetes_storage_and_state.md) | 2 - Containers & K8s | Intermediate | PV/PVC, StorageClass, CSI, StatefulSet storage, volume snapshots |
| 11 | [kubernetes_scheduling_and_autoscaling](kubernetes_scheduling_and_autoscaling/kubernetes_scheduling_and_autoscaling.md) | 2 - Containers & K8s | Advanced | Affinity/taints/tolerations, requests/limits, QoS, HPA/VPA/KEDA, Cluster Autoscaler/Karpenter, PDB, plus 1 deep-dive sub-file |
| 12 | [capacity_and_quota_management](capacity_and_quota_management/capacity_and_quota_management.md) | 2 - Containers & K8s | Advanced | ResourceQuota, LimitRange, PriorityClass and preemption ordering, cloud service quotas, quota exhaustion as an incident class, headroom math, in-place resize |
| 13 | [kubernetes_security](kubernetes_security/kubernetes_security.md) | 2 - Containers & K8s | Advanced | RBAC, ServiceAccounts, Pod Security Standards, admission control, secrets-at-rest, image policy, plus 1 deep-dive sub-file |
| 14 | [runtime_security_and_ebpf_observability](runtime_security_and_ebpf_observability/runtime_security_and_ebpf_observability.md) | 2 - Containers & K8s | Advanced | Falco and Tetragon, eBPF-for-security, seccomp and AppArmor, runtime detection and enforcement, alert triage and rule tuning |
| 15 | [helm_and_package_management](helm_and_package_management/helm_and_package_management.md) | 2 - Containers & K8s | Intermediate | Helm charts/templating/releases, Kustomize overlays, repositories |
| 16 | [kubernetes_operators_and_crds](kubernetes_operators_and_crds/kubernetes_operators_and_crds.md) | 2 - Containers & K8s | Advanced | CRDs, custom controllers, operator pattern, Operator SDK, reconcile loop |
| 17 | [multi_cluster_and_fleet_management](multi_cluster_and_fleet_management/multi_cluster_and_fleet_management.md) | 2 - Containers & K8s | Advanced | Cluster API, Karmada and Open Cluster Management, placement policy, fleet-wide GitOps, cross-cluster identity and failover, blast-radius control |
| 18 | [ci_cd_fundamentals](ci_cd_fundamentals/ci_cd_fundamentals.md) | 3 - CI/CD & GitOps | Intermediate | Pipeline anatomy, stages, artifacts, caching, parallelism, concurrency groups, matrix builds, test sharding, ephemeral runners |
| 19 | [ci_cd_platforms](ci_cd_platforms/ci_cd_platforms.md) | 3 - CI/CD & GitOps | Intermediate | GitHub Actions, GitLab CI, Jenkins, Argo Workflows/Tekton, CircleCI (comparison), runner sandboxing, deploy serialization |
| 20 | [deployment_strategies](deployment_strategies/deployment_strategies.md) | 3 - CI/CD & GitOps | Advanced | Rolling/blue-green/canary, feature flags, progressive delivery (Argo Rollouts/Flagger) |
| 21 | [gitops_argocd_flux](gitops_argocd_flux/gitops_argocd_flux.md) | 3 - CI/CD & GitOps | Advanced | Declarative delivery, ArgoCD, Flux, drift detection, app-of-apps, sync waves, plus 1 deep-dive sub-file |
| 22 | [artifact_and_registry_management](artifact_and_registry_management/artifact_and_registry_management.md) | 3 - CI/CD & GitOps | Intermediate | Container/artifact registries, Artifactory/Nexus, SemVer, promotion across envs |
| 23 | [infrastructure_as_code_terraform](infrastructure_as_code_terraform/infrastructure_as_code_terraform.md) | 4 - IaC & Config | Advanced | Core, state, modules, providers, workspaces, drift, import, remote backends, locking |
| 24 | [terraform_advanced_and_alternatives](terraform_advanced_and_alternatives/terraform_advanced_and_alternatives.md) | 4 - IaC & Config | Advanced | Terragrunt, Pulumi, CloudFormation/CDK, OpenTofu, Terratest, policy (Sentinel/OPA) |
| 25 | [configuration_management](configuration_management/configuration_management.md) | 4 - IaC & Config | Intermediate | Ansible/Chef/Puppet/Salt, idempotency, push vs pull, immutable infra, Packer |
| 26 | [secrets_management](secrets_management/secrets_management.md) | 4 - IaC & Config | Advanced | HashiCorp Vault, dynamic secrets, AWS/GCP secret managers, External Secrets Operator, SOPS, sealed-secrets, rotation |
| 27 | [certificate_and_pki_lifecycle](certificate_and_pki_lifecycle/certificate_and_pki_lifecycle.md) | 4 - IaC & Config | Advanced | X.509 and chain validation, private CA hierarchy, ACME and DNS-01, cert-manager and trust-manager, mTLS rotation at fleet scale, short-lived certificates, certificate expiry as an incident class |
| 28 | [cloud_fundamentals_and_aws](cloud_fundamentals_and_aws/cloud_fundamentals_and_aws.md) | 5 - Cloud | Intermediate | IAM, VPC, EC2, S3/EBS, ELB/ALB, Route53, RDS, EKS, Well-Architected Framework |
| 29 | [gcp_and_azure_essentials](gcp_and_azure_essentials/gcp_and_azure_essentials.md) | 5 - Cloud | Intermediate | GKE/GCS/Cloud Run/IAM, AKS/Blob/Entra ID; AWS↔GCP↔Azure mapping |
| 30 | [serverless_and_faas](serverless_and_faas/serverless_and_faas.md) | 5 - Cloud | Intermediate | Lambda/Cloud Functions/Knative, cold starts, event-driven, API Gateway, Step Functions |
| 31 | [cloud_networking_and_cdn](cloud_networking_and_cdn/cloud_networking_and_cdn.md) | 5 - Cloud | Advanced | VPC peering, Transit Gateway, PrivateLink, CloudFront/Cloudflare CDN, global LB, DNS strategies |
| 32 | [cloud_cost_optimization_finops](cloud_cost_optimization_finops/cloud_cost_optimization_finops.md) | 5 - Cloud | Intermediate | Tagging, rightsizing, spot/reserved/savings plans, FinOps practice, cost allocation/showback, plus 1 deep-dive sub-file |
| 33 | [observability_metrics_prometheus](observability_metrics_prometheus/observability_metrics_prometheus.md) | 6 - Observability & SRE | Advanced | Prometheus architecture, PromQL, exporters, recording/alerting rules, Thanos/Mimir/Cortex, cardinality |
| 34 | [observability_logging](observability_logging/observability_logging.md) | 6 - Observability & SRE | Intermediate | Aggregation, EFK/ELK, Loki, structured logging, retention/sampling, parsing pipelines |
| 35 | [observability_tracing_and_otel](observability_tracing_and_otel/observability_tracing_and_otel.md) | 6 - Observability & SRE | Advanced | OpenTelemetry collector pipelines, Jaeger/Tempo, sampling, span propagation, plus 1 deep-dive sub-file |
| 36 | [continuous_profiling](continuous_profiling/continuous_profiling.md) | 6 - Observability & SRE | Advanced | Pyroscope v2, Parca, eBPF agents, pprof scrape, span profiles, OTel Profiles (alpha), symbolization, cardinality, overhead and storage math |
| 37 | [visualization_and_alerting](visualization_and_alerting/visualization_and_alerting.md) | 6 - Observability & SRE | Intermediate | Grafana dashboards, Alertmanager routing, PagerDuty / Jira Service Management Operations, alert fatigue, SLO burn-rate alerts |
| 38 | [sre_principles_and_slos](sre_principles_and_slos/sre_principles_and_slos.md) | 6 - Observability & SRE | Advanced | SLI/SLO/SLA, error budgets, toil, capacity planning, Google SRE practices |
| 39 | [incident_management_and_oncall](incident_management_and_oncall/incident_management_and_oncall.md) | 6 - Observability & SRE | Intermediate | Incident command, severity levels, on-call rotations, blameless postmortems, runbooks, MTTR/MTTD |
| 40 | [devsecops_and_supply_chain_security](devsecops_and_supply_chain_security/devsecops_and_supply_chain_security.md) | 7 - DevSecOps & Reliability | Advanced | SAST/DAST/SCA, image scanning (Trivy/Grype), SBOM, Sigstore/cosign, SLSA levels, secret scanning, plus 1 deep-dive sub-file |
| 41 | [policy_as_code_and_compliance](policy_as_code_and_compliance/policy_as_code_and_compliance.md) | 7 - DevSecOps & Reliability | Advanced | OPA/Rego, Gatekeeper, Kyverno, CIS benchmarks, SOC2/PCI/HIPAA controls, admission control |
| 42 | [disaster_recovery_and_resilience](disaster_recovery_and_resilience/disaster_recovery_and_resilience.md) | 7 - DevSecOps & Reliability | Advanced | RTO/RPO, multi-region DR (active-active/passive), failover, restore drills |
| 43 | [platform_engineering_and_idp](platform_engineering_and_idp/platform_engineering_and_idp.md) | 7 - DevSecOps & Reliability | Intermediate | Internal developer platforms, Backstage, golden paths, self-service, Crossplane, plus 1 deep-dive sub-file |
| 44 | [developer_experience_metrics](developer_experience_metrics/developer_experience_metrics.md) | 7 - DevSecOps & Reliability | Advanced | DORA five as event model and SQL, SPACE, DevEx, DX Core 4, DORA 2025 profiles and AI Capabilities Model, small-sample statistics, survey sizing, AI-tool measurement |
| 45 | [ml_platform_and_gpu_infrastructure](ml_platform_and_gpu_infrastructure/ml_platform_and_gpu_infrastructure.md) | 8 - Specialized Platforms & Performance | Advanced | NVIDIA GPU Operator, device plugin, MIG/time-slicing, Karpenter GPU NodePools, Kubeflow/Ray on K8s, training vs serving infra, plus 1 deep-dive sub-file |
| 46 | [event_streaming_operations](event_streaming_operations/event_streaming_operations.md) | 8 - Specialized Platforms & Performance | Advanced | Strimzi/Kafka operator, partition & disk sizing, consumer-lag monitoring, rebalancing, rack awareness, tiered storage |
| 47 | [performance_and_load_testing](performance_and_load_testing/performance_and_load_testing.md) | 8 - Specialized Platforms & Performance | Intermediate | k6, Locust, distributed load generation, soak/spike/capacity tests, latency percentiles, CI performance gates |

---

## 4. 8-Phase Learning Path

```
Phase 1 — Foundations
+------------------------------------------------------------+
|  linux_and_os_fundamentals     shell_scripting_and_        |
|  networking_for_devops         automation                  |
|  version_control_and_git_workflows                         |
+------------------------------------------------------------+
                               |
                               v
Phase 2 — Containers & Kubernetes (the interview core)
+------------------------------------------------------------+
|  containers_and_docker        container_runtimes_and_oci   |
|  kubernetes_architecture      kubernetes_workloads         |
|  kubernetes_networking        kubernetes_storage_and_state |
|  kubernetes_scheduling_and_autoscaling                     |
|  capacity_and_quota_management                             |
|  kubernetes_security          helm_and_package_management  |
|  runtime_security_and_ebpf_observability                   |
|  kubernetes_operators_and_crds                             |
|  multi_cluster_and_fleet_management                        |
+------------------------------------------------------------+
                               |
            +------------------+------------------+
            v                                     v
Phase 3 — CI/CD & GitOps              Phase 4 — IaC & Config
+----------------------------+        +--------------------------+
|  ci_cd_fundamentals        |        |  infrastructure_as_code_ |
|  ci_cd_platforms           |        |  terraform               |
|  deployment_strategies     |        |  terraform_advanced_and_ |
|  gitops_argocd_flux        |        |  alternatives            |
|  artifact_and_registry_    |        |  configuration_management|
|  management                |        |  secrets_management      |
|  certificate_and_pki_    |
|  lifecycle               |
+-------------+--------------+        +------------+-------------+
              |                                    |
              +------------------+-----------------+
                                 v
Phase 5 — Cloud Platforms (AWS-primary)
+------------------------------------------------------------+
|  cloud_fundamentals_and_aws   gcp_and_azure_essentials     |
|  serverless_and_faas          cloud_networking_and_cdn     |
|  cloud_cost_optimization_finops                            |
+------------------------------------------------------------+
                               |
                               v
Phase 6 — Observability & SRE
+------------------------------------------------------------+
|  observability_metrics_prometheus   observability_logging  |
|  observability_tracing_and_otel     visualization_and_     |
|  sre_principles_and_slos            alerting               |
|  incident_management_and_oncall                            |
|  continuous_profiling                                      |
+------------------------------------------------------------+
                               |
                               v
Phase 7 — DevSecOps & Reliability
+------------------------------------------------------------+
|  devsecops_and_supply_chain_security                       |
|  policy_as_code_and_compliance                             |
|  disaster_recovery_and_resilience                          |
|  platform_engineering_and_idp                              |
|  developer_experience_metrics                              |
+------------------------------------------------------------+
                               |
                               v
Phase 8 — Specialized Platforms & Performance (advanced electives)
+------------------------------------------------------------+
|  ml_platform_and_gpu_infrastructure                        |
|  event_streaming_operations                                |
|  performance_and_load_testing                              |
+------------------------------------------------------------+
```

**Dependencies to note:**
- Phase 2 (Kubernetes) depends on Phase 1 container/Linux primitives (namespaces/cgroups *are* containers).
- Phases 3 and 4 can be studied in parallel after Phase 2; they converge at deployment.
- Phase 5 (Cloud) is where IaC (Phase 4) is applied; study Terraform before/alongside the AWS module.
- Phase 6 (Observability/SRE) assumes you can deploy to Kubernetes (Phase 2) and run pipelines (Phase 3).
- Phase 7 (DevSecOps) layers gates onto the CI/CD (Phase 3) and admission control (Phase 2 security) you already understand.
- Phase 8 (Specialized Platforms) is advanced electives that build directly on Phase 2 (Kubernetes scheduling, operators, storage) and Phase 6 (SLOs, observability) — study them after the core path, not instead of it. GPU/MLOps infra and Kafka ops are both "operate a stateful, expensive, scheduling-sensitive workload on Kubernetes"; load testing closes the SRE loop by validating the capacity numbers Phase 6 asks you to commit to.

---

<!-- study-paths
     THE source of truth for this section's file inventory and study-tier membership.
     Every module, every file it owns (module page AND deep-dive sub-files), and every
     case study is listed here with the tiers it belongs to; `-` means Full path only.
     Content files carry NO structural metadata -- a deep dive holds its topic, nothing
     else. Order is never declared here: it comes from STUDY_ORDER in game/app.js.
     The tier TABLES lower in this file are generated from this block by
     `python3 game/extract.py --write-paths`. A file on disk that is missing from this
     block, or listed here and absent from disk, FAILS `extract.py --strict`.
     A column-0 `@id  Label` line starts an area. Each module below it is in that area.
     A case study line can end with `@id` or `@id1,id2`. A case study with no tag is in every area.
@foundations  Foundations
linux_and_os_fundamentals
  linux_and_os_fundamentals.md  senior
shell_scripting_and_automation
  shell_scripting_and_automation.md  -
networking_for_devops
  networking_for_devops.md  senior
version_control_and_git_workflows
  version_control_and_git_workflows.md  -
@containers  Containers
containers_and_docker
  containers_and_docker.md  senior
container_runtimes_and_oci
  container_runtimes_and_oci.md  senior
  oci_image_formats_and_lazy_pulling.md  senior
@kubernetes  Kubernetes
kubernetes_architecture
  kubernetes_architecture.md  senior
  cluster_lifecycle_and_fleet_upgrades.md  senior
kubernetes_workloads_and_objects
  kubernetes_workloads_and_objects.md  senior
kubernetes_networking
  kubernetes_networking.md  senior
  cilium_and_ebpf_dataplane.md  senior
  ipv6_and_dual_stack.md  senior
kubernetes_storage_and_state
  kubernetes_storage_and_state.md  -
kubernetes_scheduling_and_autoscaling
  kubernetes_scheduling_and_autoscaling.md  senior
  device_scheduling_and_dra.md  senior
capacity_and_quota_management
  capacity_and_quota_management.md  senior
kubernetes_security
  kubernetes_security.md  senior
  workload_identity_and_federation.md  senior
runtime_security_and_ebpf_observability
  runtime_security_and_ebpf_observability.md  senior
helm_and_package_management
  helm_and_package_management.md  -
kubernetes_operators_and_crds
  kubernetes_operators_and_crds.md  -
multi_cluster_and_fleet_management
  multi_cluster_and_fleet_management.md  senior
@delivery  CI/CD and GitOps
ci_cd_fundamentals
  ci_cd_fundamentals.md  senior
ci_cd_platforms
  ci_cd_platforms.md  senior
deployment_strategies
  deployment_strategies.md  senior
gitops_argocd_flux
  gitops_argocd_flux.md  senior
  environment_promotion.md  senior
artifact_and_registry_management
  artifact_and_registry_management.md  -
@iac  IaC and config
infrastructure_as_code_terraform
  infrastructure_as_code_terraform.md  senior
terraform_advanced_and_alternatives
  terraform_advanced_and_alternatives.md  -
configuration_management
  configuration_management.md  -
secrets_management
  secrets_management.md  senior
certificate_and_pki_lifecycle
  certificate_and_pki_lifecycle.md  senior
@cloud  Cloud
cloud_fundamentals_and_aws
  cloud_fundamentals_and_aws.md  senior
gcp_and_azure_essentials
  gcp_and_azure_essentials.md  -
serverless_and_faas
  serverless_and_faas.md  senior
cloud_networking_and_cdn
  cloud_networking_and_cdn.md  senior
cloud_cost_optimization_finops
  cloud_cost_optimization_finops.md  senior, principal
  gpu_and_ai_finops.md  senior, principal
@sre  Observability and SRE
observability_metrics_prometheus
  observability_metrics_prometheus.md  senior
observability_logging
  observability_logging.md  senior
observability_tracing_and_otel
  observability_tracing_and_otel.md  senior
  opentelemetry_deep_dive.md         senior
continuous_profiling
  continuous_profiling.md  senior
visualization_and_alerting
  visualization_and_alerting.md  -
sre_principles_and_slos
  sre_principles_and_slos.md  senior
incident_management_and_oncall
  incident_management_and_oncall.md  senior
@devsecops  DevSecOps and reliability
devsecops_and_supply_chain_security
  devsecops_and_supply_chain_security.md  senior
  regulated_supply_chain.md  senior
policy_as_code_and_compliance
  policy_as_code_and_compliance.md  -
disaster_recovery_and_resilience
  disaster_recovery_and_resilience.md  -
platform_engineering_and_idp
  platform_engineering_and_idp.md  senior, principal
  ai_workloads_and_agent_operations.md  senior, principal
developer_experience_metrics
  developer_experience_metrics.md  senior
@platforms  Specialized platforms
ml_platform_and_gpu_infrastructure
  ml_platform_and_gpu_infrastructure.md  senior, principal
  gpu_scheduling_and_inference_ops.md  senior, principal
event_streaming_operations
  event_streaming_operations.md  -
performance_and_load_testing
  performance_and_load_testing.md  -
case_studies
  design_autoscaling_platform.md           - @kubernetes
  design_ci_cd_platform.md                 - @delivery
  design_container_registry.md             - @delivery,containers
  design_gitops_delivery_pipeline.md       - @delivery
  design_incident_response_system.md       - @sre
  design_internal_developer_platform.md    - @devsecops
  design_kubernetes_platform.md            - @kubernetes
  design_kubernetes_fleet_upgrade_program.md  principal @kubernetes
  design_log_aggregation_pipeline.md       - @sre
  design_ml_platform_infrastructure.md     - @platforms
  design_multi_region_dr_architecture.md   - @devsecops,cloud
  design_observability_platform.md         - @sre
  design_secrets_management_platform.md    - @iac
  design_zero_downtime_infra_migration.md  -
  design_gpu_training_and_inference_cluster.md  senior, principal @platforms
  design_multi_tenant_platform.md  - @kubernetes
-->
## Learning Paths

This section is exhaustive by design: 47 modules from Linux/OS internals and container runtimes through the full Kubernetes stack, CI/CD, IaC, cloud platforms, observability, SRE, DevSecOps, and specialized GPU/MLOps and event-streaming platforms. That is the right depth for a reference and the wrong shape for someone two weeks from an interview. So there are **two ways through it**; the browser learning game's **Study** view surfaces them as a **Full / Senior / Principal** toggle (Full is the default).

### Full Path (47 modules)

The complete curriculum in the order above — see [8-Phase Learning Path](#4-8-phase-learning-path). Use it for genuine mastery: Linux/OS and Git foundations, the full Kubernetes stack (storage, Helm, Operators/CRDs), every CI/CD and IaC alternative, GCP/Azure alongside AWS, FinOps, the complete DevSecOps & Reliability phase, and the Specialized Platforms electives (GPU/MLOps, event streaming, performance testing). Nothing is dropped.

<!-- study-path-table senior -->
### Senior Path (33 modules)

| # | Module | Files |
|---|--------|-------|
| 1 | [linux_and_os_fundamentals](linux_and_os_fundamentals/linux_and_os_fundamentals.md) | module page only |
| 3 | [networking_for_devops](networking_for_devops/networking_for_devops.md) | module page only |
| 5 | [containers_and_docker](containers_and_docker/containers_and_docker.md) | module page only |
| 6 | [container_runtimes_and_oci](container_runtimes_and_oci/container_runtimes_and_oci.md) | 2 files |
| 7 | [kubernetes_architecture](kubernetes_architecture/kubernetes_architecture.md) | 2 files |
| 8 | [kubernetes_workloads_and_objects](kubernetes_workloads_and_objects/kubernetes_workloads_and_objects.md) | module page only |
| 9 | [kubernetes_networking](kubernetes_networking/kubernetes_networking.md) | 3 files |
| 11 | [kubernetes_scheduling_and_autoscaling](kubernetes_scheduling_and_autoscaling/kubernetes_scheduling_and_autoscaling.md) | 2 files |
| 12 | [capacity_and_quota_management](capacity_and_quota_management/capacity_and_quota_management.md) | module page only |
| 13 | [kubernetes_security](kubernetes_security/kubernetes_security.md) | 2 files |
| 14 | [runtime_security_and_ebpf_observability](runtime_security_and_ebpf_observability/runtime_security_and_ebpf_observability.md) | module page only |
| 17 | [multi_cluster_and_fleet_management](multi_cluster_and_fleet_management/multi_cluster_and_fleet_management.md) | module page only |
| 18 | [ci_cd_fundamentals](ci_cd_fundamentals/ci_cd_fundamentals.md) | module page only |
| 19 | [ci_cd_platforms](ci_cd_platforms/ci_cd_platforms.md) | module page only |
| 20 | [deployment_strategies](deployment_strategies/deployment_strategies.md) | module page only |
| 21 | [gitops_argocd_flux](gitops_argocd_flux/gitops_argocd_flux.md) | 2 files |
| 23 | [infrastructure_as_code_terraform](infrastructure_as_code_terraform/infrastructure_as_code_terraform.md) | module page only |
| 26 | [secrets_management](secrets_management/secrets_management.md) | module page only |
| 27 | [certificate_and_pki_lifecycle](certificate_and_pki_lifecycle/certificate_and_pki_lifecycle.md) | module page only |
| 28 | [cloud_fundamentals_and_aws](cloud_fundamentals_and_aws/cloud_fundamentals_and_aws.md) | module page only |
| 30 | [serverless_and_faas](serverless_and_faas/serverless_and_faas.md) | module page only |
| 31 | [cloud_networking_and_cdn](cloud_networking_and_cdn/cloud_networking_and_cdn.md) | module page only |
| 32 | [cloud_cost_optimization_finops](cloud_cost_optimization_finops/cloud_cost_optimization_finops.md) | 2 files |
| 33 | [observability_metrics_prometheus](observability_metrics_prometheus/observability_metrics_prometheus.md) | module page only |
| 34 | [observability_logging](observability_logging/observability_logging.md) | module page only |
| 35 | [observability_tracing_and_otel](observability_tracing_and_otel/observability_tracing_and_otel.md) | 2 files |
| 36 | [continuous_profiling](continuous_profiling/continuous_profiling.md) | module page only |
| 38 | [sre_principles_and_slos](sre_principles_and_slos/sre_principles_and_slos.md) | module page only |
| 39 | [incident_management_and_oncall](incident_management_and_oncall/incident_management_and_oncall.md) | module page only |
| 40 | [devsecops_and_supply_chain_security](devsecops_and_supply_chain_security/devsecops_and_supply_chain_security.md) | 2 files |
| 43 | [platform_engineering_and_idp](platform_engineering_and_idp/platform_engineering_and_idp.md) | 2 files |
| 44 | [developer_experience_metrics](developer_experience_metrics/developer_experience_metrics.md) | module page only |
| 45 | [ml_platform_and_gpu_infrastructure](ml_platform_and_gpu_infrastructure/ml_platform_and_gpu_infrastructure.md) | 2 files |

**Not in this path** (14 of 47): `shell_scripting_and_automation`, `version_control_and_git_workflows`, `kubernetes_storage_and_state`, `helm_and_package_management`, `kubernetes_operators_and_crds`, `artifact_and_registry_management`, `terraform_advanced_and_alternatives`, `configuration_management`, `gcp_and_azure_essentials`, `visualization_and_alerting`, `policy_as_code_and_compliance`, `disaster_recovery_and_resilience`, `event_streaming_operations`, `performance_and_load_testing`
<!-- /study-path-table -->

A ruthless cut to what a **senior DevOps / SRE / Platform engineering interview** actually probes, anchored on the phases this section already flags as highest-yield (the Kubernetes core, CI/CD & GitOps, and Observability & SRE). Same learning order, a strict subset of the Full Path. Each group below says why it earns senior time.

| Group | Why it's tested |
|-------|-----------------|
| Foundations | Process/cgroup/OOM-killer mechanics and DNS/CIDR/TLS/mTLS/L4-L7 load balancing are the substrate every "why did this break" question sits on |
| Kubernetes Core | The single highest-signal DevOps interview topic — control-plane reconciliation, workload objects, CNI/NetworkPolicy, HPA/VPA/Karpenter, and RBAC/Pod Security Standards come up in nearly every senior screen |
| CI/CD & GitOps | "How does a deploy actually happen" and "how does a canary shift traffic" are near-universal; push- vs pull-based GitOps is a classic tradeoff question |
| IaC & Secrets | Terraform state/plan/apply semantics and dynamic-secret rotation are the two most-probed "manage infrastructure safely" questions |
| Cloud Platforms | IAM/VPC/EC2/S3/EKS baseline literacy, cold-start/event-driven tradeoffs, and CDN/global routing — assumed knowledge in any cloud-facing interview |
| Observability | "How do you know it's broken, and where" — PromQL/cardinality control, structured logging at scale, and span propagation across services |
| SRE & Incident Response | Error-budget math and incident command/blameless postmortems separate senior candidates from mid — a near-guaranteed technical-behavioral hybrid question |

---


---

## Principal Path

The judgment cut: which approach at what cost, what fails and how you would know, what you would tell a team NOT to do. All three modules on this list are also on the Senior path; Principal reads them for the judgment questions, not for new material.

<!-- study-path-table principal -->
### Principal Path (3 modules)

| # | Module | Files |
|---|--------|-------|
| 32 | [cloud_cost_optimization_finops](cloud_cost_optimization_finops/cloud_cost_optimization_finops.md) | 2 files |
| 43 | [platform_engineering_and_idp](platform_engineering_and_idp/platform_engineering_and_idp.md) | 2 files |
| 45 | [ml_platform_and_gpu_infrastructure](ml_platform_and_gpu_infrastructure/ml_platform_and_gpu_infrastructure.md) | 2 files |

**Not in this path** (44 of 47): `linux_and_os_fundamentals`, `shell_scripting_and_automation`, `networking_for_devops`, `version_control_and_git_workflows`, `containers_and_docker`, `container_runtimes_and_oci`, `kubernetes_architecture`, `kubernetes_workloads_and_objects`, `kubernetes_networking`, `kubernetes_storage_and_state`, `kubernetes_scheduling_and_autoscaling`, `capacity_and_quota_management`, `kubernetes_security`, `runtime_security_and_ebpf_observability`, `helm_and_package_management`, `kubernetes_operators_and_crds`, `multi_cluster_and_fleet_management`, `ci_cd_fundamentals`, `ci_cd_platforms`, `deployment_strategies`, `gitops_argocd_flux`, `artifact_and_registry_management`, `infrastructure_as_code_terraform`, `terraform_advanced_and_alternatives`, `configuration_management`, `secrets_management`, `certificate_and_pki_lifecycle`, `cloud_fundamentals_and_aws`, `gcp_and_azure_essentials`, `serverless_and_faas`, `cloud_networking_and_cdn`, `observability_metrics_prometheus`, `observability_logging`, `observability_tracing_and_otel`, `continuous_profiling`, `visualization_and_alerting`, `sre_principles_and_slos`, `incident_management_and_oncall`, `devsecops_and_supply_chain_security`, `policy_as_code_and_compliance`, `disaster_recovery_and_resilience`, `developer_experience_metrics`, `event_streaming_operations`, `performance_and_load_testing`
<!-- /study-path-table -->

## Knowledge-Question Map

The highest-frequency DevOps *knowledge* questions mapped to the file that answers them. For *system design* ("design a CI/CD platform", "design an observability stack") questions, use the interview-prep shortcuts in [case_studies/case_studies.md](case_studies/case_studies.md).

| Interview question | Where the answer lives |
|--------------------|------------------------|
| Why was my Pod OOMKilled even though the node had free memory? | [linux_and_os_fundamentals](linux_and_os_fundamentals/linux_and_os_fundamentals.md) |
| DNS resolution, CIDR/subnetting, and TLS/mTLS — where does a request actually terminate and route? | [networking_for_devops](networking_for_devops/networking_for_devops.md) |
| What happens end-to-end when you `kubectl apply` a Deployment? | [kubernetes_architecture](kubernetes_architecture/kubernetes_architecture.md) |
| Deployment vs StatefulSet vs DaemonSet vs Job/CronJob — when does each apply? | [kubernetes_workloads_and_objects](kubernetes_workloads_and_objects/kubernetes_workloads_and_objects.md) |
| How does a rolling update stay zero-downtime (maxUnavailable/maxSurge, readiness probes)? | [kubernetes_workloads_and_objects](kubernetes_workloads_and_objects/kubernetes_workloads_and_objects.md), [deployment_strategies](deployment_strategies/deployment_strategies.md) |
| How does a CNI plugin wire Pod-to-Pod networking, and how does NetworkPolicy restrict it? | [kubernetes_networking](kubernetes_networking/kubernetes_networking.md) |
| Requests vs limits, QoS classes, and how HPA/VPA/Cluster Autoscaler/Karpenter interact? | [kubernetes_scheduling_and_autoscaling](kubernetes_scheduling_and_autoscaling/kubernetes_scheduling_and_autoscaling.md) |
| Design RBAC and Pod Security Standards for a multi-tenant cluster. | [kubernetes_security](kubernetes_security/kubernetes_security.md) |
| Design a CI pipeline with caching, parallel stages, and ephemeral runners — how do GitHub Actions/GitLab CI/Jenkins compare? | [ci_cd_fundamentals](ci_cd_fundamentals/ci_cd_fundamentals.md), [ci_cd_platforms](ci_cd_platforms/ci_cd_platforms.md) |
| How does a canary deployment shift traffic and decide to promote or roll back? | [deployment_strategies](deployment_strategies/deployment_strategies.md) |
| Push-based CI/CD vs pull-based GitOps (ArgoCD/Flux) — what's the real security/drift tradeoff? | [gitops_argocd_flux](gitops_argocd_flux/gitops_argocd_flux.md) |
| What is Terraform state, and why is a stale or lost state file dangerous? | [infrastructure_as_code_terraform](infrastructure_as_code_terraform/infrastructure_as_code_terraform.md) |
| Dynamic secrets (Vault) vs static cloud secrets — why does rotation matter? | [secrets_management](secrets_management/secrets_management.md) |
| Walk through IAM, VPC, and security groups for a 3-tier AWS application. | [cloud_fundamentals_and_aws](cloud_fundamentals_and_aws/cloud_fundamentals_and_aws.md) |
| Why do serverless functions have cold starts, and how do you mitigate them? | [serverless_and_faas](serverless_and_faas/serverless_and_faas.md) |
| How does a CDN plus global load balancer cut latency for users worldwide? | [cloud_networking_and_cdn](cloud_networking_and_cdn/cloud_networking_and_cdn.md) |
| Why is high-cardinality labeling dangerous in Prometheus? | [observability_metrics_prometheus](observability_metrics_prometheus/observability_metrics_prometheus.md) |
| Structured logging vs raw text at scale — why standardize on Loki/EFK? | [observability_logging](observability_logging/observability_logging.md) |
| How does a trace context propagate across service boundaries in OpenTelemetry? | [observability_tracing_and_otel](observability_tracing_and_otel/observability_tracing_and_otel.md) |
| What is an error budget, how does it gate release velocity, and how do you run a blameless postmortem? | [sre_principles_and_slos](sre_principles_and_slos/sre_principles_and_slos.md), [incident_management_and_oncall](incident_management_and_oncall/incident_management_and_oncall.md) |

---

## Study Plan

A 6-week plan over the Senior Path. Each week pairs modules with one or two case studies to rehearse the "design X" format.

| Week | Focus | Modules | Case study |
|------|-------|---------|------------|
| 1 | Foundations + Containers | [linux_and_os_fundamentals](linux_and_os_fundamentals/linux_and_os_fundamentals.md), [networking_for_devops](networking_for_devops/networking_for_devops.md), [containers_and_docker](containers_and_docker/containers_and_docker.md) | skim [Kubernetes Platform](case_studies/design_kubernetes_platform.md) |
| 2 | Kubernetes Core | [kubernetes_architecture](kubernetes_architecture/kubernetes_architecture.md), [kubernetes_workloads_and_objects](kubernetes_workloads_and_objects/kubernetes_workloads_and_objects.md), [kubernetes_networking](kubernetes_networking/kubernetes_networking.md), [kubernetes_scheduling_and_autoscaling](kubernetes_scheduling_and_autoscaling/kubernetes_scheduling_and_autoscaling.md), [kubernetes_security](kubernetes_security/kubernetes_security.md) | [Kubernetes Platform](case_studies/design_kubernetes_platform.md) (full), [Autoscaling Platform](case_studies/design_autoscaling_platform.md) |
| 3 | CI/CD & GitOps | [ci_cd_fundamentals](ci_cd_fundamentals/ci_cd_fundamentals.md), [ci_cd_platforms](ci_cd_platforms/ci_cd_platforms.md), [deployment_strategies](deployment_strategies/deployment_strategies.md), [gitops_argocd_flux](gitops_argocd_flux/gitops_argocd_flux.md) | [CI/CD Platform](case_studies/design_ci_cd_platform.md), [GitOps Delivery Pipeline](case_studies/design_gitops_delivery_pipeline.md) |
| 4 | IaC, Secrets & Cloud | [infrastructure_as_code_terraform](infrastructure_as_code_terraform/infrastructure_as_code_terraform.md), [secrets_management](secrets_management/secrets_management.md), [cloud_fundamentals_and_aws](cloud_fundamentals_and_aws/cloud_fundamentals_and_aws.md), [serverless_and_faas](serverless_and_faas/serverless_and_faas.md), [cloud_networking_and_cdn](cloud_networking_and_cdn/cloud_networking_and_cdn.md) | [Secrets Management Platform](case_studies/design_secrets_management_platform.md) |
| 5 | Observability | [observability_metrics_prometheus](observability_metrics_prometheus/observability_metrics_prometheus.md), [observability_logging](observability_logging/observability_logging.md), [observability_tracing_and_otel](observability_tracing_and_otel/observability_tracing_and_otel.md) | [Observability Platform](case_studies/design_observability_platform.md), [Log Aggregation Pipeline](case_studies/design_log_aggregation_pipeline.md) |
| 6 | SRE + Incident + drills | [sre_principles_and_slos](sre_principles_and_slos/sre_principles_and_slos.md), [incident_management_and_oncall](incident_management_and_oncall/incident_management_and_oncall.md) | [Incident Response System](case_studies/design_incident_response_system.md); 2-3 more via the [interview shortcuts](case_studies/case_studies.md) |

---

## 5. Cloud Service Mapping (AWS ↔ GCP ↔ Azure)

Worked examples use AWS; this is the quick translation table referenced throughout the section.

| Capability | AWS | GCP | Azure |
|-----------|-----|-----|-------|
| Managed Kubernetes | EKS | GKE | AKS |
| Object storage | S3 | Cloud Storage (GCS) | Blob Storage |
| Block storage | EBS | Persistent Disk | Managed Disks |
| VM compute | EC2 | Compute Engine | Virtual Machines |
| Serverless functions | Lambda | Cloud Functions | Azure Functions |
| Serverless containers | Fargate / ECS Express Mode | Cloud Run | Container Apps |
| Identity & access | IAM | Cloud IAM | Entra ID + RBAC |
| Virtual network | VPC | VPC | VNet |
| L7 load balancer | ALB | Global HTTP(S) LB | Application Gateway |
| Managed DNS | Route 53 | Cloud DNS | Azure DNS |
| Secrets | Secrets Manager / SSM | Secret Manager | Key Vault |
| Managed relational DB | RDS / Aurora | Cloud SQL / AlloyDB | Azure SQL / Flexible Server |
| Message queue | SQS / SNS | Pub/Sub | Service Bus |
| CDN | CloudFront | Cloud CDN | Azure CDN / Front Door |
| Infra-as-code native | CloudFormation / CDK | Infrastructure Manager / Config Connector | ARM / Bicep |
| Managed Prometheus | AMP | Managed Service for Prometheus | Azure Monitor managed Prometheus |
| Managed AI platform | Bedrock / SageMaker AI | Gemini Enterprise Agent Platform (formerly Vertex AI) | Microsoft Foundry (formerly Azure AI Foundry) |
| Current GPU VMs | P6-B200 / P6-B300, P6e-GB200 / P6e-GB300 | A4 (B200), A4X (GB200), A4X Max (GB300) | ND GB200 v6, ND H200 v5 |
| Non-NVIDIA accelerators | Trainium, Inferentia | Cloud TPU | AMD Instinct MI300X (ND MI300X v5) |

---

## 6. Top Interview Topics by Category

### Kubernetes
1. **What happens when you `kubectl apply` a Deployment?** kubectl POSTs to the API server → validated/admitted/persisted in etcd → Deployment controller creates a ReplicaSet → ReplicaSet controller creates Pods → scheduler binds Pods to nodes → kubelet pulls images and starts containers → kube-proxy/CNI wires networking. Every step is an independent control loop reading desired state from etcd.
2. **Why was my Pod OOMKilled but the node had free memory?** The container exceeded its `resources.limits.memory`; the kernel cgroup limit (not node pressure) triggered the OOM kill. Requests affect scheduling/QoS; limits enforce a hard ceiling.
3. **Requests vs limits and QoS classes.** Guaranteed (requests == limits for all containers), Burstable (requests < limits), BestEffort (none set). QoS drives eviction order under node pressure: BestEffort first, Guaranteed last.
4. **How does a rolling update avoid downtime?** `maxUnavailable`/`maxSurge` bound how many Pods are down/extra at once; readiness probes gate traffic so a new Pod receives requests only after it reports ready; the old ReplicaSet scales down only as new Pods become ready.

### CI/CD & GitOps
1. **Push-based CI/CD vs pull-based GitOps.** Push: the pipeline has cluster credentials and runs `kubectl apply`. Pull: an in-cluster agent (ArgoCD/Flux) watches Git and reconciles — no external credentials, automatic drift detection, Git as the single source of truth.
2. **How does a canary deployment shift traffic?** A controller (Argo Rollouts/Flagger) creates a canary ReplicaSet, points a weighted route (mesh/ingress) at it, queries metrics against a success threshold, and either promotes (100%) or aborts (0%) — all declaratively.

### Infrastructure as Code
1. **What is Terraform state and why does it matter?** State maps real resources to config; `plan` diffs desired config against state, not against the live cloud. Stale/lost state causes resource orphaning or destructive re-creation. Use a remote backend (S3 with `use_lockfile = true` for S3-native locking) so the team shares one locked state.
2. **How do you do a zero-downtime resource replacement?** `create_before_destroy` lifecycle, or refactor to avoid the replacing attribute; for things like an RDS instance, replacement is destructive — plan a migration, not an apply.

### Observability & SRE
1. **What is an error budget and how is it used?** `100% − SLO`. A 99.9% availability SLO permits ~43 minutes of downtime per 30-day window. Burn the budget → freeze risky launches and pay down reliability; budget remaining → ship faster. It turns reliability into a quantitative, shared decision.
2. **Why is Prometheus cardinality dangerous?** Each unique label-set is a separate time series stored in memory; a high-cardinality label (user ID, request ID) can explode series count, blow up RAM, and crash the server. Keep labels bounded; push high-cardinality data to logs/traces.

### DevSecOps
1. **How do you secure a software supply chain?** Pin and scan dependencies (SCA), scan images for CVEs (Trivy), generate an SBOM, sign artifacts (cosign/Sigstore), and enforce at admission (only signed+scanned images run). SLSA levels formalize the provenance guarantees.

---

## 7. Cross-Reference Map

| Module | Also See |
|--------|----------|
| [networking_for_devops](networking_for_devops/networking_for_devops.md) | [`backend/tcp_ip_deep_dive`](../backend/tcp_ip_deep_dive/tcp_ip_deep_dive.md), [`backend/osi_model_and_networking`](../backend/osi_model_and_networking/osi_model_and_networking.md), [cloud_networking_and_cdn](cloud_networking_and_cdn/cloud_networking_and_cdn.md) |
| [containers_and_docker](containers_and_docker/containers_and_docker.md) | [container_runtimes_and_oci](container_runtimes_and_oci/container_runtimes_and_oci.md), [linux_and_os_fundamentals](linux_and_os_fundamentals/linux_and_os_fundamentals.md), [`backend/container_and_deployment_patterns`](../backend/container_and_deployment_patterns/container_and_deployment_patterns.md) |
| [kubernetes_networking](kubernetes_networking/kubernetes_networking.md) | [`backend/service_mesh_and_service_discovery`](../backend/service_mesh_and_service_discovery/service_mesh_and_service_discovery.md), [networking_for_devops](networking_for_devops/networking_for_devops.md) |
| [kubernetes_scheduling_and_autoscaling](kubernetes_scheduling_and_autoscaling/kubernetes_scheduling_and_autoscaling.md) | [cloud_cost_optimization_finops](cloud_cost_optimization_finops/cloud_cost_optimization_finops.md), [sre_principles_and_slos](sre_principles_and_slos/sre_principles_and_slos.md) |
| [gitops_argocd_flux](gitops_argocd_flux/gitops_argocd_flux.md) | [deployment_strategies](deployment_strategies/deployment_strategies.md), [infrastructure_as_code_terraform](infrastructure_as_code_terraform/infrastructure_as_code_terraform.md) |
| [infrastructure_as_code_terraform](infrastructure_as_code_terraform/infrastructure_as_code_terraform.md) | [cloud_fundamentals_and_aws](cloud_fundamentals_and_aws/cloud_fundamentals_and_aws.md), [secrets_management](secrets_management/secrets_management.md), [policy_as_code_and_compliance](policy_as_code_and_compliance/policy_as_code_and_compliance.md) |
| [secrets_management](secrets_management/secrets_management.md) | [kubernetes_security](kubernetes_security/kubernetes_security.md), [`database/database_security_and_compliance`](../database/database_security_and_compliance/database_security_and_compliance.md) |
| [observability_tracing_and_otel](observability_tracing_and_otel/observability_tracing_and_otel.md) | [`backend/observability_and_monitoring`](../backend/observability_and_monitoring/observability_and_monitoring.md), [`llm/case_studies/cross_cutting/opentelemetry_for_llm_apps.md`](../llm/case_studies/cross_cutting/opentelemetry_for_llm_apps.md) |
| [sre_principles_and_slos](sre_principles_and_slos/sre_principles_and_slos.md) | [incident_management_and_oncall](incident_management_and_oncall/incident_management_and_oncall.md), [`backend/observability_and_monitoring`](../backend/observability_and_monitoring/observability_and_monitoring.md) |
| [disaster_recovery_and_resilience](disaster_recovery_and_resilience/disaster_recovery_and_resilience.md) | [`backend/chaos_engineering`](../backend/chaos_engineering/chaos_engineering.md), [`database/backup_recovery_and_disaster_recovery`](../database/backup_recovery_and_disaster_recovery/backup_recovery_and_disaster_recovery.md), [`database/replication_and_high_availability`](../database/replication_and_high_availability/replication_and_high_availability.md) |
| [devsecops_and_supply_chain_security](devsecops_and_supply_chain_security/devsecops_and_supply_chain_security.md) | [`backend/backend_security_owasp`](../backend/backend_security_owasp/backend_security_owasp.md), [policy_as_code_and_compliance](policy_as_code_and_compliance/policy_as_code_and_compliance.md) |
| [policy_as_code_and_compliance](policy_as_code_and_compliance/policy_as_code_and_compliance.md) | [kubernetes_security](kubernetes_security/kubernetes_security.md), [devsecops_and_supply_chain_security](devsecops_and_supply_chain_security/devsecops_and_supply_chain_security.md) |
| [capacity_and_quota_management](capacity_and_quota_management/capacity_and_quota_management.md) | [kubernetes_scheduling_and_autoscaling](kubernetes_scheduling_and_autoscaling/kubernetes_scheduling_and_autoscaling.md), [cloud_cost_optimization_finops](cloud_cost_optimization_finops/cloud_cost_optimization_finops.md), [`mlops/gpu_cluster_scheduling_and_quotas`](../mlops/gpu_cluster_scheduling_and_quotas/gpu_cluster_scheduling_and_quotas.md), [design_multi_tenant_platform](case_studies/design_multi_tenant_platform.md) |
| [runtime_security_and_ebpf_observability](runtime_security_and_ebpf_observability/runtime_security_and_ebpf_observability.md) | [kubernetes_security](kubernetes_security/kubernetes_security.md), [container_runtimes_and_oci](container_runtimes_and_oci/container_runtimes_and_oci.md), [cilium_and_ebpf_dataplane](kubernetes_networking/cilium_and_ebpf_dataplane.md), [`technologies/cilium`](../technologies/cilium/cilium.md) |
| [multi_cluster_and_fleet_management](multi_cluster_and_fleet_management/multi_cluster_and_fleet_management.md) | [cluster_lifecycle_and_fleet_upgrades](kubernetes_architecture/cluster_lifecycle_and_fleet_upgrades.md), [multi_cluster_networking](case_studies/cross_cutting/multi_cluster_networking.md), [gitops_argocd_flux](gitops_argocd_flux/gitops_argocd_flux.md), [design_kubernetes_fleet_upgrade_program](case_studies/design_kubernetes_fleet_upgrade_program.md) |
| [certificate_and_pki_lifecycle](certificate_and_pki_lifecycle/certificate_and_pki_lifecycle.md) | [secrets_management](secrets_management/secrets_management.md), [networking_for_devops](networking_for_devops/networking_for_devops.md), [`technologies/hashicorp_vault`](../technologies/hashicorp_vault/hashicorp_vault.md), [`technologies/envoy_proxy`](../technologies/envoy_proxy/envoy_proxy.md), [design_secrets_management_platform](case_studies/design_secrets_management_platform.md) |

---

## Known Gaps & Planned Work

Recorded 2026-09-04 from a verified gap review of all 51 files; rechecked 2026-11-25 over
57 files (45 module pages + 12 deep-dive sub-files) and the 16 case studies. Updated 2026-12-06
after the B-list expansion and the two new modules (59 files: 47 module pages + 12 sub-files). Every entry
below is briefable on its own — pick one, read the entry, start. Nothing here is a blocker
for the section shipping; it is the ordered backlog of what would make it better.

### A. Version-anchor backfill — done

Rechecked 2026-11-25: all 45 module pages and all 12 sub-files carry a dated anchor. Two use
a label variant on purpose: `cloud_cost_optimization_finops` has a dated `Pricing anchor`,
and `devsecops_and_supply_chain_security/regulated_supply_chain.md` has a dated
`Regulatory anchor` and `Tooling anchor`. No backfill remains; the open work is keeping the
anchors current (`CLAUDE.md` re-verify rule).

### B. Thin modules: 15 of 47 sit under the section's own 700-line bar (median 753)

Counts measured 2026-12-22. Items 1 to 10 were done on 2026-12-06. The list stays as a record of what each expansion added.

1. **`containers_and_docker` (886).** Done 2026-12-06: BuildKit frontend, LLB and solver, and rootless dockerd.
2. **`kubernetes_workloads_and_objects` (864).** Done 2026-12-06: `postStart`/`preStop` hook semantics and grace-period math.
3. **`kubernetes_storage_and_state` (884).** Done 2026-12-06: PVC cloning, raw block volumes, `subPath` gotchas, `CSIStorageCapacity`.
4. **`platform_engineering_and_idp` (698).** Done 2026-12-06: section 6 worked math, the Crossplane v2 pipeline and the `LegacyCluster` scope default.
5. **`devsecops_and_supply_chain_security` (786).** Done 2026-12-06: in-toto layout and link model, SLSA provenance verification, reproducible builds, worked math. The `slsa-framework/slsa-verifier` repo was archived 2026-12-02. The module teaches its successor `slsa-framework/verifier` v0.1.2.
6. **`helm_and_package_management` (713).** Done 2026-12-06: `configMapGenerator`/`secretGenerator` hash suffixes, Helm hooks, chart signing and provenance, `helm test`, Kustomize `replacements`.
7. **`ci_cd_platforms` (676) and `ci_cd_fundamentals` (686).** Done 2026-12-06: cache-key design and a self-hosted runner autoscaling worked example. Both stay a little under the bar.
8. **`artifact_and_registry_management` (621).** Done 2026-12-06: dependency confusion, `imagePullSecrets` mechanics, air-gapped mirroring.
9. **`kubernetes_operators_and_crds` (876).** Done 2026-12-06: garbage-collection propagation policies, conversion-webhook code, admission-webhook implementation.
10. **`observability_tracing_and_otel` (752).** Done 2026-12-06: the parent page grew by about 180 lines. The 2,043-line deep dive is unchanged.

Second tier, done 2026-12-22. The table stays as a record of what each expansion added:

| Module | Lines | Missing |
|--------|-------|---------|
| `kubernetes_architecture` | 949 | Done 2026-12-22: built-in admission plugins, the API aggregation layer, static pods. Encryption at rest and KMS v2 stay in `kubernetes_security`, which this page links. Watch `410 Gone` done 2026-12-06. Upgrades are in the `cluster_lifecycle_and_fleet_upgrades.md` sub-file |
| `cloud_networking_and_cdn` | 1050 | Done 2026-12-22: multi-CDN failover and CNAME flattening at the apex. Origin shield done 2026-12-06 |
| `cloud_fundamentals_and_aws` | 999 | Done 2026-12-22: SCPs, permissions boundaries, VPC Flow Logs. IMDSv2 done 2026-12-06 |
| `serverless_and_faas` | 922 | Done 2026-12-22: Lambda extensions and Cloudflare Workers. Function URLs and response streaming were already on the page |
| `deployment_strategies` | 778 | Done 2026-12-22: ring rollout and session affinity during a canary. Shadow traffic was already on the page |
| `configuration_management` | 753 | Done 2026-12-06: Windows DSC and WinRM |
| `gcp_and_azure_essentials` | 734 | Done 2026-12-22: Shared VPC, VPC Service Controls, Azure Policy vs RBAC, and worked arithmetic (subnets, GKE pod ranges, Cloud NAT ports, Cloud Run cost) |
| `container_runtimes_and_oci` | 661 | Done 2026-12-22: containerd runtime handlers, CDI, and the runtime side of user namespaces. The pod-level policy stays in `kubernetes_security` |
| `version_control_and_git_workflows` | 552 | Done before this batch: commit signing (GPG, SSH, gitsign) is in section 6 with two Q&As. No edit on 2026-12-22 |

### C. Content gaps

- **IPv6 and dual-stack — resolved 2026-11-25.** `networking_for_devops` has an IPv6 addressing and subnetting section, `kubernetes_networking` covers dual-stack Services (`ipFamilyPolicy`, `ipFamilies`), and the new `kubernetes_networking/ipv6_and_dual_stack.md` sub-file carries the full treatment.
- **VictoriaMetrics: done 2026-12-06.** `observability_metrics_prometheus` covers it in the section 4 comparison and in section 11.

### D. Case studies

Resolved 2026-11-25: all 16 case studies are at or above the 900-line principal floor
(`design_kubernetes_fleet_upgrade_program` was added the same day at 1,012 lines;`design_ml_platform_infrastructure` 902, `design_incident_response_system` 903,
`design_log_aggregation_pipeline` 922); `design_multi_tenant_platform` links four
cross-cutting primitives inline in section 4; `design_ml_platform_infrastructure` is
re-scoped to pipelines, tracking and the registry and delegates GPU scheduling to
`design_gpu_training_and_inference_cluster`, and both now reference each other;
`design_kubernetes_platform` Decision 1 links forward to `design_multi_tenant_platform`
instead of re-deriving the ladder; `design_observability_platform` (20 TB/day, 90 days) and
`design_log_aggregation_pipeline` (50 TB/day, 1 year) each state that they are different
organisations. No open case-study items.
### E. Proposed modules: done (6 of 6)

Each is justified by a primitive the section already uses but no module owns. Four of the six were written 2026-11-25 (E1, E2, E3, E6) and the last two on 2026-12-06 (E4, E5).

| # | Module | Placement | Status and justification |
|---|--------|-----------|---------------|
| 1 | `multi_cluster_and_fleet_management` | after `kubernetes_operators_and_crds` | **Done 2026-11-25** (22 Q&As, 1,085 lines). Cluster API, Karmada / Open Cluster Management and placement policy; fleet upgrade orchestration lives in `kubernetes_architecture/cluster_lifecycle_and_fleet_upgrades.md` and the end-to-end program in `design_kubernetes_fleet_upgrade_program`. |
| 2 | `runtime_security_and_ebpf_observability` | after `kubernetes_security` | **Done 2026-11-25** (22 Q&As, 1,099 lines). Falco, Tetragon, seccomp and AppArmor: the eBPF-for-security owner this section lacked. |
| 3 | `certificate_and_pki_lifecycle` | after `secrets_management` | **Done 2026-11-25** (24 Q&As, 1,062 lines). cert-manager, ACME and DNS-01, private CA hierarchy, mTLS rotation at fleet scale, and the expiry outage as an incident class. |
| 4 | `continuous_profiling` | after `observability_tracing_and_otel` | **Done 2026-12-06** (22 Q&As, 870 lines). Pyroscope v2, Parca, eBPF agents, span profiles, OTel Profiles and the overhead and storage math. The OTel deep dive covers the Profiles signal. This module covers the practice. |
| 5 | `developer_experience_metrics` | after `platform_engineering_and_idp` | **Done 2026-12-06** (22 Q&As, 758 lines). DORA as an event model, SPACE, DevEx, DX Core 4 and small-sample statistics. It teaches the frameworks, not benchmark bands. It is in the Senior tier only. The Principal tier is an open owner decision (item F). |
| 6 | `capacity_and_quota_management` | after `kubernetes_scheduling_and_autoscaling` | **Done 2026-11-25** (26 Q&As, 1,104 lines). `ResourceQuota`, `LimitRange`, `PriorityClass` and preemption ordering, cloud service quotas, quota exhaustion as an incident class, headroom math. |

**Already covered — checked, do not re-commission:** eBPF/Cilium dataplane, progressive delivery and feature flags, supply-chain attestation, database operators, cost attribution.

### F. Open decision for the owner

The Principal tier currently has **3 modules** (`cloud_cost_optimization_finops`,
`platform_engineering_and_idp`, `ml_platform_and_gpu_infrastructure`). That cut omits
`sre_principles_and_slos`, `disaster_recovery_and_resilience`, `kubernetes_architecture`
and the multi-tenancy material — precisely the "which approach at what cost, what fails and
how you would know" judgment content the tier is defined as. Widening it is a deliberate
curation call, not a defect to fix automatically. **Needs an owner decision.**

---

## 8. Build Status & Implementation Tracker

> **BUILD COMPLETE through Chunk 13.** Core (chunks 0-10): 38 modules + 6 cross-cutting primitives + 12 case studies + finalized `case_studies/case_studies.md`. **Phase 8 expansion (chunk 11): 41 modules total + 7 cross-cutting primitives + 13 case studies.** Later additions bring the section to 45 modules + 12 deep-dive sub-files + 16 case studies + 8 cross-cutting primitives (`cluster_lifecycle_and_fleet_upgrades` and `ipv6_and_dual_stack` were added 2026-11-25, and chunk 12 added `capacity_and_quota_management`, `runtime_security_and_ebpf_observability`, `multi_cluster_and_fleet_management`, `certificate_and_pki_lifecycle` and `design_kubernetes_fleet_upgrade_program` the same day). Chunk 13 (2026-12-06) added `continuous_profiling` and `developer_experience_metrics`, for 47 modules. No NEXT UP pointer remains.
>
> Chunk 11 added Phase 8 — Specialized Platforms & Performance: 3 modules (`ml_platform_and_gpu_infrastructure`, `event_streaming_operations`, `performance_and_load_testing`), 1 case study (`design_ml_platform_infrastructure`), 1 cross-cutting primitive (`gpu_node_lifecycle`). Future additions should append modules/case studies following the "Adding a DevOps module" instructions in CLAUDE.md and flip new rows below.

### Chunk Plan

| Chunk | Contents | Status |
|-------|----------|--------|
| **0 — Scaffold** | `devops/README.md`, `case_studies/case_studies.md` skeleton, root `README.md` + `CLAUDE.md` + `MEMORY.md` references | done |
| **1** | Phase 1 modules 1–4 | done |
| **2** | Phase 2 modules 5–9 (containers + K8s arch/workloads/networking) | done |
| **3** | Phase 2 modules 10, 11, 13, 15, 16 (K8s storage/scheduling/security/helm/operators) | done |
| **4** | Phase 3 modules 18–22 (CI/CD & GitOps) | done |
| **5** | Phase 4 modules 23–26 (IaC & config) | done |
| **6** | Phase 5 modules 28–32 (Cloud) | done |
| **7** | Phase 6 modules 33-35 and 37-39 (Observability & SRE) | done |
| **8** | Phase 7 modules 40-43 (DevSecOps & reliability) | done |
| **9** | 6 cross-cutting primitives + case studies 1–6 | done |
| **10** | Case studies 7–12 + finalize `case_studies/case_studies.md` | done |
| **11 - Phase 8 expansion** | Modules 45-47 (GPU/MLOps, streaming ops, perf/load testing) + case study `design_ml_platform_infrastructure` + cross-cutting `gpu_node_lifecycle` | done |
| **12 — Fleet, quota, runtime-security and PKI expansion (2026-11-25)** | Modules 12, 14, 17, 27 (`capacity_and_quota_management`, `runtime_security_and_ebpf_observability`, `multi_cluster_and_fleet_management`, `certificate_and_pki_lifecycle`) + case study `design_kubernetes_fleet_upgrade_program` | done |
| **13 - Backlog expansion (2026-12-06)** | Modules 36 and 44 (`continuous_profiling`, `developer_experience_metrics`), thin-module items B1 to B10, five second-tier gaps and VictoriaMetrics | done |

### Module File Status

| # | Module | Phase | Chunk | Status | Q&A Floor |
|---|--------|-------|-------|--------|-----------|
| 1 | `linux_and_os_fundamentals/linux_and_os_fundamentals.md` | 1 | 1 | done | 15 |
| 2 | `shell_scripting_and_automation/shell_scripting_and_automation.md` | 1 | 1 | done | 15 |
| 3 | `networking_for_devops/networking_for_devops.md` | 1 | 1 | done | 15 |
| 4 | `version_control_and_git_workflows/version_control_and_git_workflows.md` | 1 | 1 | done | 15 |
| 5 | `containers_and_docker/containers_and_docker.md` | 2 | 2 | done | 15 |
| 6 | `container_runtimes_and_oci/container_runtimes_and_oci.md` | 2 | 2 | done | 15 |
| 6a | `container_runtimes_and_oci/oci_image_formats_and_lazy_pulling.md` | 2 | - | done | 15 |
| 7 | `kubernetes_architecture/kubernetes_architecture.md` | 2 | 2 | done | 18 |
| 7a | `kubernetes_architecture/cluster_lifecycle_and_fleet_upgrades.md` | 2 | - | done | 15 |
| 8 | `kubernetes_workloads_and_objects/kubernetes_workloads_and_objects.md` | 2 | 2 | done | 15 |
| 9 | `kubernetes_networking/kubernetes_networking.md` | 2 | 2 | done | 18 |
| 9a | `kubernetes_networking/cilium_and_ebpf_dataplane.md` | 2 | - | done | 15 |
| 9b | `kubernetes_networking/ipv6_and_dual_stack.md` | 2 | - | done | 15 |
| 10 | `kubernetes_storage_and_state/kubernetes_storage_and_state.md` | 2 | 3 | done | 15 |
| 11 | `kubernetes_scheduling_and_autoscaling/kubernetes_scheduling_and_autoscaling.md` | 2 | 3 | done | 15 |
| 11a | `kubernetes_scheduling_and_autoscaling/device_scheduling_and_dra.md` | 2 | - | done | 15 |
| 12 | `capacity_and_quota_management/capacity_and_quota_management.md` | 2 | 12 | done | 15 |
| 13 | `kubernetes_security/kubernetes_security.md` | 2 | 3 | done | 18 |
| 13a | `kubernetes_security/workload_identity_and_federation.md` | 2 | - | done | 15 |
| 14 | `runtime_security_and_ebpf_observability/runtime_security_and_ebpf_observability.md` | 2 | 12 | done | 15 |
| 15 | `helm_and_package_management/helm_and_package_management.md` | 2 | 3 | done | 15 |
| 16 | `kubernetes_operators_and_crds/kubernetes_operators_and_crds.md` | 2 | 3 | done | 15 |
| 17 | `multi_cluster_and_fleet_management/multi_cluster_and_fleet_management.md` | 2 | 12 | done | 15 |
| 18 | `ci_cd_fundamentals/ci_cd_fundamentals.md` | 3 | 4 | done | 15 |
| 19 | `ci_cd_platforms/ci_cd_platforms.md` | 3 | 4 | done | 15 |
| 20 | `deployment_strategies/deployment_strategies.md` | 3 | 4 | done | 15 |
| 21 | `gitops_argocd_flux/gitops_argocd_flux.md` | 3 | 4 | done | 15 |
| 21a | `gitops_argocd_flux/environment_promotion.md` | 3 | - | done | 15 |
| 22 | `artifact_and_registry_management/artifact_and_registry_management.md` | 3 | 4 | done | 15 |
| 23 | `infrastructure_as_code_terraform/infrastructure_as_code_terraform.md` | 4 | 5 | done | 18 |
| 24 | `terraform_advanced_and_alternatives/terraform_advanced_and_alternatives.md` | 4 | 5 | done | 15 |
| 25 | `configuration_management/configuration_management.md` | 4 | 5 | done | 15 |
| 26 | `secrets_management/secrets_management.md` | 4 | 5 | done | 15 |
| 27 | `certificate_and_pki_lifecycle/certificate_and_pki_lifecycle.md` | 4 | 12 | done | 15 |
| 28 | `cloud_fundamentals_and_aws/cloud_fundamentals_and_aws.md` | 5 | 6 | done | 15 |
| 29 | `gcp_and_azure_essentials/gcp_and_azure_essentials.md` | 5 | 6 | done | 15 |
| 30 | `serverless_and_faas/serverless_and_faas.md` | 5 | 6 | done | 15 |
| 31 | `cloud_networking_and_cdn/cloud_networking_and_cdn.md` | 5 | 6 | done | 15 |
| 32 | `cloud_cost_optimization_finops/cloud_cost_optimization_finops.md` | 5 | 6 | done | 15 |
| 32a | `cloud_cost_optimization_finops/gpu_and_ai_finops.md` | 5 | - | done | 15 |
| 33 | `observability_metrics_prometheus/observability_metrics_prometheus.md` | 6 | 7 | done | 18 |
| 34 | `observability_logging/observability_logging.md` | 6 | 7 | done | 15 |
| 35 | `observability_tracing_and_otel/observability_tracing_and_otel.md` | 6 | 7 | done | 15 |
| 35a | `observability_tracing_and_otel/opentelemetry_deep_dive.md` | 6 | 7 | done | 15 |
| 36 | `continuous_profiling/continuous_profiling.md` | 6 | 13 | done | 15 |
| 37 | `visualization_and_alerting/visualization_and_alerting.md` | 6 | 7 | done | 15 |
| 38 | `sre_principles_and_slos/sre_principles_and_slos.md` | 6 | 7 | done | 18 |
| 39 | `incident_management_and_oncall/incident_management_and_oncall.md` | 6 | 7 | done | 15 |
| 40 | `devsecops_and_supply_chain_security/devsecops_and_supply_chain_security.md` | 7 | 8 | done | 15 |
| 40a | `devsecops_and_supply_chain_security/regulated_supply_chain.md` | 7 | - | done | 15 |
| 41 | `policy_as_code_and_compliance/policy_as_code_and_compliance.md` | 7 | 8 | done | 15 |
| 42 | `disaster_recovery_and_resilience/disaster_recovery_and_resilience.md` | 7 | 8 | done | 15 |
| 43 | `platform_engineering_and_idp/platform_engineering_and_idp.md` | 7 | 8 | done | 15 |
| 43a | `platform_engineering_and_idp/ai_workloads_and_agent_operations.md` | 7 | - | done | 15 |
| 44 | `developer_experience_metrics/developer_experience_metrics.md` | 7 | 13 | done | 15 |
| 45 | `ml_platform_and_gpu_infrastructure/ml_platform_and_gpu_infrastructure.md` | 8 | 11 | done | 18 |
| 45a | `ml_platform_and_gpu_infrastructure/gpu_scheduling_and_inference_ops.md` | 8 | - | done | 15 |
| 46 | `event_streaming_operations/event_streaming_operations.md` | 8 | 11 | done | 15 |
| 47 | `performance_and_load_testing/performance_and_load_testing.md` | 8 | 11 | done | 15 |

### Case Study & Cross-Cutting File Status

| File | Chunk | Status |
|------|-------|--------|
| `case_studies/cross_cutting/kubernetes_production_hardening.md` | 9 | done |
| `case_studies/cross_cutting/terraform_state_at_scale.md` | 9 | done |
| `case_studies/cross_cutting/prometheus_cardinality_and_scale.md` | 9 | done |
| `case_studies/cross_cutting/slo_error_budget_math.md` | 9 | done |
| `case_studies/cross_cutting/supply_chain_security_pipeline.md` | 9 | done |
| `case_studies/cross_cutting/multi_cluster_networking.md` | 9 | done |
| `case_studies/design_ci_cd_platform.md` | 9 | done |
| `case_studies/design_kubernetes_platform.md` | 9 | done |
| `case_studies/design_observability_platform.md` | 9 | done |
| `case_studies/design_gitops_delivery_pipeline.md` | 9 | done |
| `case_studies/design_secrets_management_platform.md` | 9 | done |
| `case_studies/design_multi_region_dr_architecture.md` | 9 | done |
| `case_studies/design_autoscaling_platform.md` | 10 | done |
| `case_studies/design_log_aggregation_pipeline.md` | 10 | done |
| `case_studies/design_internal_developer_platform.md` | 10 | done |
| `case_studies/design_incident_response_system.md` | 10 | done |
| `case_studies/design_container_registry.md` | 10 | done |
| `case_studies/design_zero_downtime_infra_migration.md` | 10 | done |
| `case_studies/cross_cutting/gpu_node_lifecycle.md` | 11 | done |
| `case_studies/design_ml_platform_infrastructure.md` | 11 | done |
| `case_studies/cross_cutting/dra_and_device_plugins.md` | - | done |
| `case_studies/design_multi_tenant_platform.md` | - | done |
| `case_studies/design_gpu_training_and_inference_cluster.md` | - | done |
| `case_studies/design_kubernetes_fleet_upgrade_program.md` | 12 | done |

### Conventions Reminder (for future chunk agents)

```
MODULE TEMPLATE — 14-section canonical scheme (matches the rest of the repo):
  ## 1. Concept Overview
  ## 2. Intuition     (> blockquote analogy + Mental model + Why it matters + Key insight)
  ## 3. Core Principles
  ## 4. Types / Architectures / Strategies
  ## 5. Architecture Diagrams            (Mermaid preferred; ASCII only for grids/masks)
  ## 6. How It Works — Detailed Mechanics   (real YAML/HCL/Bash/PromQL/Go, concrete numbers)
  ## 7. Real-World Examples
  ## 8. Tradeoffs                        (comparison tables)
  ## 9. When to Use / When NOT to Use
  ## 10. Common Pitfalls                 (# BROKEN -> # FIX pattern, at least 1 required)
  ## 11. Technologies & Tools            (comparison table)
  ## 12. Interview Questions with Answers  (bold Q, plain A; targets in tables above)
  ## 13. Best Practices
  ## 14. Case Study   (scenario + diagram + real code + BROKEN/FIX + metrics + Discussion Qs)

  The page is named for its folder — `<module>/<module>.md`. A `README.md` below the section
  root is NOT a module page and is invisible to `extract.py`.

QUALITY BAR:
  - 700-1000 lines per module page. Measured 2026-08-25: 30 of 41 modules are under 700, so
    treat this as the target for a NEW deep module, not as a claim about the current section.
  - Q&A floor is 15 per module, repo-wide and hard (root CLAUDE.md). Seven deep modules aim
    for 18+: kubernetes_architecture, kubernetes_networking, kubernetes_security,
    infrastructure_as_code_terraform, observability_metrics_prometheus, sre_principles_and_slos,
    ml_platform_and_gpu_infrastructure. CLAUDE.md's list is the authority; the "Q&A Target"
    column in the status table above restates it and nothing else.
  - Every Q&A carries an authored **Short:** line as the FIRST non-blank line of its answer
    (15-220 chars, self-contained, no code fence, no list). If you change what an answer says,
    update its **Short:** in the same edit — a stale one ships as the CORRECT MCQ option.
  - Version-sensitive claims carry a dated version anchor blockquote under the H1. Pattern:
    observability_tracing_and_otel/opentelemetry_deep_dive.md line 3. This section is the
    repo's most version-exposed; the anchor is what makes the next audit cheap.
  - At least 1 BROKEN->FIX block in §10 and at least 1 in §14
  - AWS as the default cloud; GCP/Azure in comparison tables (see §5 mapping)
  - Concrete numbers everywhere (etcd 2 GiB default --quota-backend-bytes, HPA 15s sync,
    Prometheus 1m default scrape_interval / 2h block, K8s 110 pods/node default,
    cgroup v2 memory.high, etc.) — no "a few"/"some". VERIFY the number before writing it:
    the audit's largest class was wrong numbers in modules nobody suspected.
  - Mermaid diagrams in fenced mermaid blocks, One-Dark classDef on every node, flowchart LR
    default, rounded shapes, short labels wrapped with <br/>. Validate with
    `node scripts/check_render.mjs <file>` — a fence that fails to parse takes the deploy red.
    ASCII stays only for constraint grids, alignment-critical maps and vector geometry.
  - No emojis; --- between every top-level section
  - Em-dash in §6 heading: "## 6. How It Works — Detailed Mechanics"
  - Cross-link to other sections via relative paths, always to the PAGE not the directory:
    ../backend/x/x.md, ../database/x/x.md, ../hld/x/x.md

CASE STUDY TEMPLATE — 11-section principal template (matches llm/ml):
  Reference file: ../llm/case_studies/design_gpu_inference_platform.md
  Intuition -> 1. Requirements -> 2. Scale Estimation -> 3. High-Level Architecture
  -> 4. Component Deep Dives -> 5. Design Decisions & Tradeoffs -> 6. Real-World Implementations
  -> 7. Technologies & Tools -> 8. Operational Playbook -> 9. Common Pitfalls & War Stories
  -> 10. Capacity Planning -> 11. Interview Discussion Points (10+ Q&As)
  900-1100 lines; min 4 cross-refs to cross_cutting/; real code in §4; broken-then-fix once;
  §6 names actual companies; §9 has quantified impact ($/users/SLA).

MAINTENANCE RULE when adding a file:
  1. Add the file's line to the <!-- study-paths --> block in THIS README, tagging the tiers
     it belongs to ("-" = Full path only), IN THE SAME COMMIT. A file on disk missing from the
     block — or listed there and absent from disk — is FATAL under extract.py --strict.
     Content files carry NO structural metadata; never put a study-paths block in a module page.
  2. Add a new MODULE dir to STUDY_ORDER.devops in game/app.js at its phase position. A new
     deep-dive SUB-FILE needs no entry — it groups under its parent via splitModulePath().
  3. Add a row to the tables above
  4. Update case_studies/case_studies.md if new case studies were added
  5. Update root README.md and CLAUDE.md counts if the total changed
  6. Run `python3 game/extract.py --write-paths` (regenerates the tier tables between the
     <!-- study-path-table --> markers — never hand-edit those), then `--strict`, then the
     full scripts/build_banks.sh, whose own verifier runs AFTER --strict and can still fail
```

---

## Getting Started

Recommended order for interview preparation:

1. **Week 1 — Foundations + Containers**: Phase 1, then `containers_and_docker` → `kubernetes_architecture`. The Kubernetes control plane is the single highest-signal interview topic.
2. **Week 2 — Kubernetes depth + CI/CD**: finish Phase 2, then Phase 3 (pipelines, GitOps, deployment strategies).
3. **Week 3 — IaC + Cloud**: Phase 4 (Terraform first), then Phase 5 (AWS-primary).
4. **Week 4 — Observability, SRE, Security**: Phase 6 (Prometheus + SLOs are most-tested), then Phase 7.
5. **Review**: work the case studies end-to-end — see [case_studies/case_studies.md](case_studies/case_studies.md) for the guided path.

Each module follows the standard 14-section template. See [`../llm/foundations_and_architecture/foundations_and_architecture.md`](../llm/foundations_and_architecture/foundations_and_architecture.md) as the format reference, and [`../llm/case_studies/design_gpu_inference_platform.md`](../llm/case_studies/design_gpu_inference_platform.md) for the principal case-study format.
