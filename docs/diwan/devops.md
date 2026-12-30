# Delivery Engine

[ADR-0052](../adr/0052-delivery.md) · FR-444–463 · Accepted Community target · [Bilingual simulations](visuals/README.md#try-the-delivery-examples)

![Delivery authority](visuals/cd-engine.svg)

The supervisor proposes work, coordinates independent jobs and investigates failures. The Delivery Engine checks policy, reserves resources, journals operations and validates results. Models cannot issue approvals or certify their own effects. Use the shared Rust runtime, durable operational store, scoped artifacts, outbox and renewable leases. Load adapters on demand. These responsibilities require no permanent process per module.

## Eighteen modules

| Module | Responsibility and evidence |
|---|---|
| Environment Manager | Version stage definitions and eligible component routes |
| Infrastructure Manager | Record reviewed plans, ownership and drift |
| Connection Manager | Resolve target identity, private path and eligible runner |
| Pipeline Engine | Validate dependency graphs and journal attempts |
| Build Manager | Pin build inputs and capture provenance |
| Artifact Manager | Verify content identity, access and retention |
| Release Manager | Seal manifests and preserve component history |
| Promotion Engine | Check exact artifact and destination gates |
| Deployment Controller | Fence writers and reconcile provider receipts |
| Strategy Engine | Validate rollout capabilities and exposure limits |
| Configuration Manager | Version stage overlays separately from builds |
| Secret Broker | Bind short-lived scoped access without exposing values |
| Health Evaluator | Compare cohorts and classify missing evidence |
| Rollback Manager | Validate recovery eligibility and actual outcome |
| Migration Manager | Protect data transitions and compatibility floors |
| Approval Engine | Check authenticated scope, expiry and revocation |
| Delivery Scheduler | Respect windows, capacity, dependencies and budgets |
| Evidence Collector | Validate source, operation and fresh observations |

## Delivery model

A disposable [execution environment](environments.md) builds or tests software. A delivery environment represents a logical stage. A target is an actual cluster, host, cloud resource, registry or distribution destination. A connection describes scoped credential references, network path and eligible execution node. A binding maps a component and stage to a target, connection, owner and strategy. A release identifies immutable outputs. A deployment is one application of that release. A rollout controls exposure over time.

One stage may span multiple targets. Multiple stages may share a cluster only with verified isolation of identities, networking, secrets, storage and quotas. A namespace alone is insufficient evidence. Keep production secrets and real data out of coding sandboxes. Templates suggest topology without provisioning resources. Add, retire or reorder named stages per component under policy. Validate dependencies before removing a stage and preserve deployment history.

## Twelve environment types

| Type | Intent |
|---|---|
| Local | Private developer feedback |
| Preview | Temporary authenticated PR endpoint with expiry |
| Development | Daily integration |
| Integration | Cross-service contracts |
| QA | Independent verification |
| UAT | Business acceptance by authorized users |
| Performance | Controlled load and regression |
| Pre-Production | Final operational checks |
| Staging | Representative rehearsal |
| Production | Protected live delivery |
| Disaster Recovery | Qualified continuity and failover |
| Custom | Reviewed project-specific stage |

![Project delivery paths](visuals/cd-projects.svg)

Posta can route Rust to Kubernetes, web to a CDN, PostgreSQL to a managed database and iOS through TestFlight and the App Store. Marsa can deliver signed macOS DMG, Windows MSI or EXE, Linux DEB or RPM and an update channel. Diwan can publish an OCI core, native desktop packages, service runners and CLI binaries. Each component has its own required evidence, dependencies, compatibility window and recovery plan. A single release composes them without masking partial outcomes.

Follow [pipelines](devops-pipelines.md), [infrastructure](devops-infrastructure.md), [production authority](devops-authority.md), [rollout and recovery](devops-recovery.md), [operations](devops-operations.md), [registry](devops-registry.md) and [qualification](devops-benchmarks.md).
