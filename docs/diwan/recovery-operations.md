# Recovery Center and CLI

[ADR-0045](../adr/0045-recovery.md) · [Offline examples](visuals/README.md#try-the-recovery-examples) · [Shared views](recovery-registry.md)

Extend DS-X9 in Majlis, Rukn, Studio and Marsad. Keep the recovery service independent of style. Overview shows coverage by failure domain, last usable point, protected and stored bytes, latest drill, key status and unresolved gaps. Backups filters by project, time, type, scope and verification. Recovery shows the diff, dependency status, approvals and observed time by stage. Expose the same authorized operations through shared client contracts.

![Recovery Center example](visuals/dr-center.svg)

Example Team Server protects 286.4 GB in 94.8 GB. The off-site point ages from two to 47 minutes during disconnection. Local copying continues. Retry with backoff, alert on the five-minute Business deadline and verify catch-up before clearing the incident. A three-day-old drill cannot clear a live gap. Example serial drill stages of 4m12s, 38s, 12s and 24s total 5m26s.

## Ten capabilities

| ID | Feature | Acceptance exercise |
|---|---|---|
| DR-X1 | Backup Time Machine | Select only covered instants and show excluded time. |
| DR-X2 | Smart Backup Advisor | Explain policy, capacity and destination gaps without requiring AI. |
| DR-X3 | Recovery Sandbox | Restore safely with production effects denied and verified teardown. |
| DR-X4 | Recovery Diff Viewer | Identify newer work and preview selective merge before replacement. |
| DR-X5 | Continuous Agent Protection | Recover a checkpoint after device loss without inheriting live authority. |
| DR-X6 | Disaster Recovery Simulator | Rehearse host and zone loss with a returning old leader. |
| DR-X7 | Backup Storage Optimizer | Forecast growth and compact chains without losing retained points. |
| DR-X8 | Recovery Readiness Score | Show passed applicable checks over total, dates and exclusions. Missing keys, failed integrity or stale critical evidence override any positive score. |
| DR-X9 | Emergency Recovery Mode | Start verified recovery without the primary UI, AI or graph. |
| DR-X10 | Smart Recovery Assistant | Explain evidence and execute only delegated, audited playbooks. |

## Target commands

Design grammar only. See the [beta deployment guide](../../deploy/README.md) for current scripts. Share one plan, authorization check and journal across UI, CLI and automation.

```text
diwan backup create
diwan backup create --full
diwan backup create --incremental
diwan backup create --project posta
diwan backup create --agent backend
diwan backup list
diwan backup inspect <backup-id>
diwan backup verify
diwan backup status
diwan backup history
diwan backup restore --plan
diwan backup restore --latest --dry-run
diwan backup restore --project posta --at 2026-12-29T14:34:00+04:00 --isolated
diwan backup restore --agent backend --plan
diwan recovery status
diwan recovery assess
diwan recovery plan
diwan recovery verify
diwan recovery drill
diwan recovery resume
diwan recovery report
diwan backup destinations list
diwan backup destinations test
diwan backup policy list
diwan backup policy inspect
diwan backup retention preview
diwan backup storage estimate
diwan ha status
diwan ha health
diwan ha failover --plan
diwan ha failback --plan
```

Support `--json` for redacted machine output, `--dry-run` and `--plan` for nonmutating review, `--offline` to prohibit network and `--non-interactive` to fail on missing consent where applicable. Reject ambiguous targets. Bind resume and approval to plan digest, manifest, expiry, expected generation and principal. Return operation ID, scope, coverage gaps and safe next action.
