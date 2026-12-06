# Frontend Platform: Case Studies Learning Path

Five platform case studies. In each one the browser and the delivery pipeline are the
system under design, and no framework is in the problem statement. Each follows the
repository's 11-section principal template. React-shaped client design studies are in
[`../../react/case_studies/`](../../react/case_studies/case_studies.md).

> **Case-study Q&As never enter the quiz bank.** `extract.py` skips every `case_studies/`
> path. A case study's questions are discussion prompts tied to one scenario.

---

## Quick Start

If you only have time for three, read these:

1. **[Hold a Core Web Vitals Win Across Four Teams](hold_a_core_web_vitals_win_across_four_teams.md)**: the entry to the performance chain. It sets the vocabulary (field versus lab, p75, per-team budgets) that the third-party and RUM studies use.
2. **[Migrate a 40-Package Monorepo to Vite 8](migrate_a_40_package_monorepo_to_vite_8.md)**: a migration run as a project, with parity checks, a rollback trigger and a package that never moves.
3. **[Remediate to WCAG 2.2 AA Under a Legal Deadline](remediate_to_wcag_2_2_aa_under_a_legal_deadline.md)**: triage against a fixed date. It needs no other case study first.

---

## Full Learning Path

### Performance and Third-Party Cost (Phase 4, Quality & Delivery)

| Case Study | Primary Engineering Concern | What It Teaches |
|------------|----------------------------|----------------|
| [Hold a Core Web Vitals Win Across Four Teams](hold_a_core_web_vitals_win_across_four_teams.md) | Keeping a performance win after the tuning pass | How to settle a CrUX versus lab disagreement, per-team budgets as a Lighthouse CI ratchet, LoAF attribution for a tag that ships without a deploy, and why grading at p75 instead of p50 changes which fix you pick. |
| [Govern the Third-Party Scripts on a Commercial Site](govern_the_third_party_scripts_on_a_commercial_site.md) | Code from other companies on your page | A tag registry with an owner per script, per-tag INP and byte attribution, facades and Partytown, a CSP `connect-src` generated from the registry, a consent gate that blocks the tag until consent, and a tag budget agreed with marketing. |

### Delivery and Observability (Phase 4, Quality & Delivery)

| Case Study | Primary Engineering Concern | What It Teaches |
|------------|----------------------------|----------------|
| [Design a Client Observability and RUM Pipeline](design_a_client_observability_and_rum_pipeline.md) | Client telemetry under volume quotas | Sampling by session and by flow value, PII scrubbing in the browser and again in the collector, source maps keyed to releases, same-origin trace propagation to avoid the preflight, alerts on a p75 histogram, and label allowlists for cardinality control. |

### Build and Toolchain (Phase 3, Runtimes, Build & Toolchain)

| Case Study | Primary Engineering Concern | What It Teaches |
|------------|----------------------------|----------------|
| [Migrate a 40-Package Monorepo to Vite 8](migrate_a_40_package_monorepo_to_vite_8.md) | A bundler change with a schedule and a rollback | Strangler sequencing with dual builds, parity by module inventory and chunk-hash stability, the plugin gaps found in week 3, Turborepo cache keys during cutover, rollback as a routing change, and the one package fenced off with an owner and a deletion date. |

### Accessibility (Phase 4, Quality & Delivery)

| Case Study | Primary Engineering Concern | What It Teaches |
|------------|----------------------------|----------------|
| [Remediate to WCAG 2.2 AA Under a Legal Deadline](remediate_to_wcag_2_2_aa_under_a_legal_deadline.md) | Accessibility triage against a date | 41 audit findings grouped into 13 root causes, triage against team capacity, the six A and AA criteria new in 2.2, axe in CI as a ratchet, a screen-reader test protocol, and a VPAT 2.5Rev ACR that makes a true claim. |

---

## Cross-Cutting / Shared Primitives

This section has no `cross_cutting/` directory. The shared primitives are modules in this
section. The table maps each one to the case study that first needs it.

| Primitive | First needed by | Owning module | Phase |
|---|---|---|---|
| LCP, INP and CLS at p75, CrUX, LoAF | Core Web Vitals win | [`../web_performance_and_core_web_vitals/`](../web_performance_and_core_web_vitals/web_performance_and_core_web_vitals.md) | 4 |
| Lighthouse CI and CI budget gates | Core Web Vitals win | [`../frontend_testing_and_ci/`](../frontend_testing_and_ci/frontend_testing_and_ci.md) | 3 |
| CSP `connect-src` and the client threat model | Third-party scripts | [`../browser_security_and_the_client_threat_model/`](../browser_security_and_the_client_threat_model/browser_security_and_the_client_threat_model.md) | 2 |
| Moving script work off the main thread | Third-party scripts | [`../web_workers_and_client_threading/`](../web_workers_and_client_threading/web_workers_and_client_threading.md) | 1 |
| CORS preflight for a non-safelisted header | RUM pipeline | [`../cors_cookies_and_the_same_origin_model/`](../cors_cookies_and_the_same_origin_model/cors_cookies_and_the_same_origin_model.md) | 2 |
| RUM, source-map upload, client OpenTelemetry | RUM pipeline | [`../frontend_delivery_and_observability/`](../frontend_delivery_and_observability/frontend_delivery_and_observability.md) | 4 |
| Rolldown, code splitting, content hashes | Vite 8 migration | [`../modules_bundling_and_the_build_pipeline/`](../modules_bundling_and_the_build_pipeline/modules_bundling_and_the_build_pipeline.md) | 3 |
| Workspaces and task-graph caching | Vite 8 migration | [`../package_management_and_supply_chain/`](../package_management_and_supply_chain/package_management_and_supply_chain.md) | 3 |
| WCAG 2.2 AA, the accessibility tree, axe in CI | WCAG remediation | [`../accessibility_and_wcag/`](../accessibility_and_wcag/accessibility_and_wcag.md) | 4 |

---

## Dependency Map

Each root is a module. An indented case study builds on the line above it.

```text
web_performance_and_core_web_vitals  (module, §14 is the single tuning pass)
└── hold_a_core_web_vitals_win_across_four_teams
    ├── govern_the_third_party_scripts_on_a_commercial_site
    └── design_a_client_observability_and_rum_pipeline
            (also builds on the frontend_delivery_and_observability module)

modules_bundling_and_the_build_pipeline  (module)
└── migrate_a_40_package_monorepo_to_vite_8

accessibility_and_wcag  (module, §14)
└── remediate_to_wcag_2_2_aa_under_a_legal_deadline
```

Read the Core Web Vitals study before the third-party and RUM studies. Both link back to it
for the budget and the p75 grading. The Vite 8 and WCAG studies stand alone.

---

## Interview Prep Shortcuts

| "Design X" question | Best case study |
|---|---|
| "How do you keep a performance win from regressing?" | [Hold a Core Web Vitals Win Across Four Teams](hold_a_core_web_vitals_win_across_four_teams.md) |
| "Design governance for third-party tags / marketing scripts on a commercial site" | [Govern the Third-Party Scripts on a Commercial Site](govern_the_third_party_scripts_on_a_commercial_site.md) |
| "Design RUM and front-end observability" | [Design a Client Observability and RUM Pipeline](design_a_client_observability_and_rum_pipeline.md) |
| "Migrate a large monorepo to a new bundler" | [Migrate a 40-Package Monorepo to Vite 8](migrate_a_40_package_monorepo_to_vite_8.md) |
| "Plan a WCAG 2.2 AA remediation against a legal deadline / write an ACR" | [Remediate to WCAG 2.2 AA Under a Legal Deadline](remediate_to_wcag_2_2_aa_under_a_legal_deadline.md) |
