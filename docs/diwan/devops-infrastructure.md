# Delivery adapters, GitOps and infrastructure

[Infrastructure operations](infrastructure-platforms.md) · Respect field ownership and reconnect boundaries.

[Delivery Engine](devops.md) · FR-450–451 · Candidate integrations, pending qualification

## Capability contract

Connect existing resources in observe mode. Provision new ones only through approved plans. Route private workloads through enrolled in-network nodes. Declare discover, validate, plan, apply, observe, verify and recovery capabilities independently by version, target and operation. Require identity proof, fresh capability evidence, dry-run support where needed, scoped credential binding, quotas, timeout, cancellation semantics and outcome lookup. Reject unavailable mandatory capabilities. Separate infrastructure provisioning, configuration and application deployment.

| Family | Target adapters |
|---|---|
| CI/CD | GitHub Actions, GitLab CI, Jenkins, Azure DevOps |
| Additional CI | CircleCI, Buildkite, Bitbucket Pipelines, TeamCity |
| GitOps | Argo CD, Flux |
| Containers | Docker, Podman, optional Marsa |
| Orchestration | Kubernetes, Helm, K3s, OpenShift, Nomad |
| Infrastructure as code | OpenTofu, Terraform, Ansible, Pulumi |
| Virtualization | Proxmox, KVM, Hyper-V |
| Cloud | AWS, Azure, GCP, OCI |
| Hosting | VPS, bare metal, NAS, restricted SSH/systemd, Windows/PowerShell |
| PaaS | Cloudflare, Vercel, Railway, Render |
| Artifacts | GHCR, GitLab Registry, Harbor, Nexus, Artifactory |
| Monitoring | Prometheus, Grafana, OpenTelemetry, Loki |
| Mobile | App Store Connect, Google Play Console |
| Desktop | GitHub Releases, package repositories, update servers |

Use the [optional Marsa Bridge](environment-providers.md#optional-marsa-bridge) for eligible OCI builds, local tests, authenticated previews, trusted layer reuse, authorized container measurements and opening the owned environment. No global context changes, engine restart or unscoped cleanup. Standalone operation remains supported.

## One writer per resource

![GitOps control and feedback](visuals/cd-gitops.svg)

Resolve ownership at resource and field level. For Argo CD or Flux, prepare a desired-state diff in the reviewed Git repository, evaluate policies, obtain approvals, conditionally update the intended revision and observe controller reconciliation. Verify the actual revision, targets, workloads and business health. A direct credential does not authorize competing writes. For recovery promote the authorized previous desired state through the same owner and verify convergence. Respect [Argo CD automated sync constraints](https://argo-cd.readthedocs.io/en/stable/user-guide/auto_sync/). Do not assume a direct rollback is available.

For direct management, claim an exclusive renewable lease and validate resource version before applying a conditional change. If ownership is unknown, contested or changes while waiting, stop mutation and reconcile. Scope separate traffic ownership explicitly. Keep the platform controller in charge of its delegated fields.

## Plan, cost and drift

![Staging cost preview](visuals/cd-plan.svg)

Example request to model Staging at half production capacity under $100 per month. Show four creates, two updates and zero destroys. Illustrative costs are $36 application, $22 database, $8 storage, $9 networking and $5 monitoring. Total $80 leaves $20 for variability. Verify live price source, region, units, estimate horizon, egress, idle replicas, taxes where applicable and contingency before approval. Half the capacity need not halve the price. Surface uncertain usage and block when a required ceiling cannot be enforced. Do not provision from a suggestion.

Pin plan digest, provider and state revision, inventory, policy, owner, price timestamp and maximum spend. Reserve capacity before apply. Invalidate on material drift. Compare desired, last applied and actual state. If actual alone changed, preserve manual work and ask whether to adopt or revert. If desired alone changed, plan the reviewed delta. If both diverge, surface conflict by field and block until resolved. Record approved emergency changes back into the authoritative source. Classify replacement and destruction separately. Verify actual effects and reconciled spend after completion.
