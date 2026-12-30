# ADR-0052 · DevOps, CI/CD, deployment and release management

Accepted target · 2026-12-30 · DIW-1016 · FR-444–463 · Community

## Context

A passing build can still fail under real traffic. A release can span a database, cluster, CDN and store, each with different ownership and recovery options. A successful API reply cannot establish customer recovery. A lost reply cannot justify a second write.

## Decision

Adopt a modular Rust [Delivery Engine](../diwan/devops.md). Keep unlimited named stages and ordinary delivery gates in Community. Support [native, external and hybrid pipelines](../diwan/devops-pipelines.md), a shared YAML and visual plan, immutable per-platform artifacts and one writer per resource. Honor [GitOps and infrastructure ownership](../diwan/devops-infrastructure.md). Default to Balanced.

Preserve global locked Ask for production under [action policy](../07-settings-and-policies.md). A human may approve a specific release and separately authorize a bounded [recovery plan](../diwan/devops-recovery.md) at the same review. Recheck every effect. Automated recovery requires current approval coverage, verified health evidence and compatible data. Database restore requires its own authority.

## Consequences

Retaining working capacity and artifacts costs money. Incomplete evidence may delay promotion. Protect newer writes, prefer verified containment, expose partial delivery and reconcile unknown effects. A supervisor can reassign investigation without expanding grants. Separate [hosting Diwan](../diwan/distribution-deployment.md) from delivering projects.

Extend FR-69 and DIW-731–734. [DIW-1031](../diwan/delivery.md#delivery-engine-evidence-across-gates) tracks cross-provider qualification, [48 views](../diwan/devops-registry.md), [12 features and six profiles](../diwan/devops-operations.md) and [benchmark evidence](../diwan/devops-benchmarks.md). No adapter, production grant, pipeline execution or runtime support is enabled by this record.
