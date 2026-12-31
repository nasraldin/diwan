# Infrastructure, environments and releases

[ADR-0053](../adr/0053-infrastructure.md) governs continuous operations between releases. Apply [field ownership](../diwan/infrastructure-platforms.md) and [runbook gates](../diwan/infrastructure-authority.md).

[ADR-0052](../adr/0052-delivery.md) extends FR-69 with [project pipelines](../diwan/devops-pipelines.md), [production controls](../diwan/devops-authority.md) and [qualification](../diwan/devops-benchmarks.md).

[Distribution target](../diwan/distribution-deployment.md) · For hosting Diwan itself, follow the installation owner and fleet plan.

**Status:** approved target requirements; not implemented. Community scope. This specification does not claim runtime support.

**Scope diagram:** [platform feature scope](../architecture/platform-features.md#delivery-and-releases). Tasks and their components: [traceability](../architecture/traceability.md#platform-plan-tasks).

## Distinct concepts

| Concept | Meaning |
|---|---|
| Execution environment | Disposable coding/build/test runtime |
| Delivery environment | Logical DEV/QA/UAT/PP/staging/PROD or custom stage |
| Infrastructure target | Actual cluster, host, container platform, cloud service or distribution destination |
| Connection | Scoped credentials, network path and eligible execution node |
| Binding | Component → stage → target/connection/deployment strategy |
| Release | Immutable source/build/artifact/signing identity and promotion history |

A QA stage may span Kubernetes, a VPS and a managed database. One cluster may host multiple stages. Templates suggest suitable stages without creating permanent infrastructure unnecessarily. Native app production may mean distributing an installer rather than hosting a server. All ordinary environments/gates remain Community without quotas.

## Connect and operate

Connect existing targets in observe mode, provision new resources through reviewable plans or execute through a private-network node. Initial slices cover Kubernetes, SSH/systemd and Docker/Podman. Windows/PowerShell, Proxmox, OpenTofu, Ansible and cloud/PaaS adapters are staged extensions.

Separate provisioning/configuration/deployment. Each adapter declares discover, validate, plan, apply, observe, verify and recovery capabilities. Serialise conflicting component deployments; recheck grants/version immediately before side effects. On uncertain response reconcile before retrying a potentially completed step.

Respect deployment authority. Argo CD/Flux-managed workloads change through reviewed desired state in Git; controller reconciliation and target health must match before success. A credential capable of direct mutation is not permission to compete with GitOps. Unknown ownership needs mapping.

## Promotion

Build once and promote the same digest with stage-specific configuration/secrets separate. Bind source, test evidence, schema compatibility, policy version and approvals. New material inputs require reevaluation. Model recommendation cannot authorise production mutation or a protected release. Store implementation verified, QA passed, deployed, rollout verified and business accepted separately.

Partial multi-target release remains partial. Preserve per-step outcome, rollback or forward-recovery strategy and evidence. Do not invent rollback where a provider cannot supply it. Test data and production credentials must not flow into arbitrary coding sandboxes.

Acceptance: mixed-target stage, immutable artifact promotion, GitOps ownership, stale approval denial, deployment contention and interrupted-operation recovery. Tasks: DIW-731–734.
