# Delivery registry

[Delivery Engine](devops.md) · FR-461 · [Shared registration contract](registries.md#registration-contract)

Eight groups expose 48 logical views. Reuse scoped identity, audit, secret, evidence, budget and resource records. Carry stable ID, tenant and project scope, authoritative owner, revision, freshness and retention. Recheck disclosure on reads and invalidate revoked projections. A view grants no control and requires no dedicated service or table.

## Environments

| ID | Registry | Acceptance check |
|---|---|---|
| CD-01 | Delivery Environment | Preserve custom stage history on retirement |
| CD-02 | Environment Type | Distinguish execution sandboxes from delivery stages |
| CD-03 | Environment Template | Preview a topology without side effects |
| CD-04 | Environment Binding | Match component to approved stage, target and route |
| CD-05 | Environment Configuration | Invalidate stale configuration approvals |
| CD-06 | Environment Profile | Apply Balanced without weakening production Ask |

## Infrastructure

| ID | Registry | Acceptance check |
|---|---|---|
| CD-07 | Infrastructure Provider | Refuse unsupported capabilities |
| CD-08 | Infrastructure Target | Verify cluster identity beyond its display name |
| CD-09 | Connection | Revoke a private runner path without disclosing credentials |
| CD-10 | Infrastructure Plan | Reject changed state after approval |
| CD-11 | Infrastructure State | Match actual provider revision |
| CD-12 | Drift Record | Retain conflicting manual edits |

## Pipelines

| ID | Registry | Acceptance check |
|---|---|---|
| CD-13 | Pipeline Definition | Reject dependency cycles |
| CD-14 | Pipeline Template | Pin nested versions and bound expansion |
| CD-15 | Pipeline Run | Resume without repeating completed effects |
| CD-16 | Pipeline Stage | Keep skipped prerequisites unresolved |
| CD-17 | Pipeline Job | Bound timeout, attempts and spend |
| CD-18 | Pipeline Trigger | Deduplicate replayed provider events |

## Build and artifacts

| ID | Registry | Acceptance check |
|---|---|---|
| CD-19 | Build Definition | Pin source and toolchain inputs |
| CD-20 | Build Execution | Link verified output to attempt |
| CD-21 | Artifact | Reject a mismatched deployed digest |
| CD-22 | Artifact Repository | Scope access and retain recovery objects |
| CD-23 | Build Provenance | Verify origin and builder identity |
| CD-24 | SBOM | Bind inventory to platform-specific bytes |

## Releases

| ID | Registry | Acceptance check |
|---|---|---|
| CD-25 | Release | Distinguish partial delivery from release success |
| CD-26 | Release Component | Respect cross-service dependencies |
| CD-27 | Release Version | Reject ambiguous or conflicting versions |
| CD-28 | Release Channel | Contain distribution to approved audiences |
| CD-29 | Release Manifest | Verify all sealed component references |
| CD-30 | Promotion | Reuse the verified digest across compatible stages |

## Deployment

| ID | Registry | Acceptance check |
|---|---|---|
| CD-31 | Deployment Plan | Recheck destination, policy and window |
| CD-32 | Deployment Execution | Reconcile lost replies before retry |
| CD-33 | Deployment Strategy | Reject routing without required capacity |
| CD-34 | Rollout | Prevent progression on missing health |
| CD-35 | Traffic Policy | Confirm actual exposure before increasing it |
| CD-36 | Feature Flag | Reject out-of-scope audiences |

## Verification and recovery

| ID | Registry | Acceptance check |
|---|---|---|
| CD-37 | Health Check | Reject stale or missing samples |
| CD-38 | Health Policy | Enforce sample and dwell requirements |
| CD-39 | Deployment Evidence | Link provider and independent observations |
| CD-40 | Recovery Plan | Refuse expired or incompatible fallback |
| CD-41 | Rollback Execution | Persist attempt consumption across restart |
| CD-42 | Migration Plan | Block rollback below the schema floor |

## Governance

| ID | Registry | Acceptance check |
|---|---|---|
| CD-43 | Deployment Policy | Keep global production protection under Autopilot |
| CD-44 | Approval Grant | Reject revoked or replayed decisions |
| CD-45 | Maintenance Window | Handle time zone shifts and expiration |
| CD-46 | Delivery Incident | Link recovery and unresolved root cause |
| CD-47 | Delivery Budget | Prevent concurrent double reservation |
| CD-48 | Delivery Benchmark | Keep observed timings separate from targets |
