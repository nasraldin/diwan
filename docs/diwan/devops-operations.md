# Deployment Center, profiles and CLI

[Delivery Engine](devops.md) · FR-459–460 · [Offline simulations](visuals/README.md#try-the-delivery-examples)

## Six deployment profiles

| Profile | Routing | Production and recovery |
|---|---|---|
| Personal | Local or VPS, direct or rolling | Manual approval, scoped recovery and mandatory basics |
| Balanced | Mixed targets, rolling or canary | Explicit approval, quality and health gates, approved recovery plan |
| GitOps | Controller-managed resources | Protected desired-state approval, reconcile revision and health |
| Continuous Delivery | Automated progressive pipelines | Approved release scope, continuous verification and bounded recovery |
| Enterprise Controlled | Governed fleet | Multiple approvals, change controls and audited recovery |
| Mission Critical | Multi-region, canary or blue-green | Separate authorities, rehearsed recovery, SLO and business checks |

Default `deployment.profile=balanced`. Preserve global Ask, Off settings and existing user choices. Keep `installation.preset=personal-balanced`, `performance.profile=adaptive`, `environment.profile=adaptive`, `quality.profile=performance-critical` for Diwan and supervisor autonomy independent. A GitOps project may select Autopilot for coordination while retaining required production approval. No preset expands authority.

## Twelve features

| ID | Feature | Acceptance check |
|---|---|---|
| CD-X1 | AI DevOps Architect | Produce a reviewable topology with costs, assumptions and risks without allocating resources |
| CD-X2 | Visual Pipeline Builder | Round-trip YAML and visual edits through one validated DAG and show semantic changes |
| CD-X3 | Automatic Preview Environments | Bind an authenticated preview to a PR and verify scoped cleanup after expiry |
| CD-X4 | Environment Cloning | Recreate permitted topology with synthetic or verified sanitized data, fresh secrets and isolated routes |
| CD-X5 | Intelligent Canary Analysis | Distinguish sustained candidate failure from shared outage and telemetry loss |
| CD-X6 | Autonomous Safe Rollback | Restore only the approved target once and verify business recovery |
| CD-X7 | Deployment Time Machine | Reconstruct historical artifacts, settings and topology in isolation without live credentials |
| CD-X8 | Infrastructure Drift Detection | Preserve manual changes and detect competing desired-state updates |
| CD-X9 | Cloud Cost Optimizer | Flag idle resources and quantify savings without unauthorized resizing |
| CD-X10 | Smart Deployment Windows | Check expected traffic, maintenance, on-call coverage, timezone and daylight-saving transitions |
| CD-X11 | Autonomous Incident Response | Contain within grants, retain evidence and assign independent repair |
| CD-X12 | Release Readiness Certificate | Bind evidence, changes, risks, approval and recovery plan to the exact release and mark stale on drift |

## Deployment Center

Share authorized projections with Quality Center, supervisor and resource views. Majlis summarizes projects, approvals and problems. Rukn prioritizes personal essentials. Studio exposes the editable DAG. Marsad presents live fleet health. Installed styles consume the same contracts. Virtualize historical rows, subscribe only to visible data, bound live logs and stop subscriptions on detach without interrupting work.

Drill from portfolio to project, release, component, stage, target, health windows, spend, operation receipts and incident. Show actual versus desired versions, approvals, outstanding risk and recovery eligibility. The lab uses fictional monthly estimates of $86 for Posta, $32 for Marsa and $114 for Diwan. An approval must display exact destination, diff, impact, window, required authority and separate recovery constraints before submission.

## Proposed CLI

Use `diwan deploy` for hosting Diwan itself, `diwan env` for execution environments and `diwan delivery environment` for project stages. The commands below illustrate proposed contracts with an authorized project selected. Require explicit immutable targets in automation. Enforce the same policy, receipts and concurrency checks as the UI and API. Return structured pending, denied, partial and unknown outcomes.

```text
diwan delivery environment list
diwan delivery environment inspect production
diwan target list
diwan target inspect cluster-01
diwan target health cluster-01
diwan pipeline list
diwan pipeline validate release
diwan pipeline run release
diwan pipeline logs run-1842
diwan release list
diwan release inspect 2.4.0
diwan release promote 2.4.0 --to staging
diwan delivery plan --project posta --to production
diwan delivery status deployment-1842
diwan delivery pause deployment-1842
diwan rollout status deployment-1842
diwan rollout verify deployment-1842
diwan rollback plan deployment-1842
diwan rollback verify recovery-1842
diwan infrastructure plan
diwan infrastructure drift
diwan incident list
diwan incident inspect INC-2048
```
