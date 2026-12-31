# Deployment authority and bounded recovery

[Workflow automation](workflow-authority.md) · Separate workflow rights from business effects.

[Infrastructure operations](infrastructure-authority.md) · Recheck the exact operation and reconcile unknown effects before delegation.

[Delivery Engine](devops.md) · FR-452–453 · [Global action policy](../07-settings-and-policies.md)

Preserve globally locked Ask for `deploy.production`, including Autopilot. Passing QA cannot authorize production. The following proposed scopes narrow actions within existing policy. They create no permissions on their own. Each decision intersects authority, tenant, project, component, environment, target, resource, actor, release, window and operation. Preserve staging notification requirements.

## Seventeen operation scopes

| Scope | Boundary |
|---|---|
| deployment.observe | Read permitted health, revisions and redacted history |
| deployment.plan | Prepare a non-executable preview |
| deployment.execute | Apply the approved release to exact bindings |
| deployment.pause | Stop an active provider rollout when explicitly permitted |
| deployment.resume | Revalidate before continuing a paused rollout |
| deployment.abort | Cancel a specified operation and reconcile effects |
| deployment.rollback | Apply only the named recovery target and strategy |
| traffic.shift | Limit route, direction and exposure steps |
| feature.toggle | Restrict flag, audience and allowed values |
| service.restart | Restart the specified service within disruption bounds |
| service.scale | Bound replicas, spend and minimum availability |
| infrastructure.plan | Produce a versioned infrastructure diff |
| infrastructure.apply | Apply only the reviewed state transition |
| database.migrate | Run a specific approved migration |
| database.restore | Separate data recovery authorization and consistency plan |
| release.publish | Restrict platform, artifact, channel and audience |
| production.emergency | Enumerate exact emergency actions, expiry and constraints |

## Example authority matrix

![Permissions vary by operation and stage](visuals/cd-permissions.svg)

Assume valid base grants. Development permits scoped observation, deploy, pause, rollback, restart, scale and approved additive migration. Restore and infrastructure deletion require separate human review. Staging permits scoped observation, deployment with notification, pause, rollback and restart. Ask for scale, migration or restore. Deny infrastructure deletion. Production allows scoped observation, asks for deployment, restart, scale and migration, and permits provider pause or rollback only under explicit approval coverage. Deny automatic data restore and infrastructure deletion. No supervisor may change its own policy in any stage.

Withholding the next Diwan dispatch is always possible. Pausing an external controller, shifting traffic, disabling a feature or restarting a service is a separate effect. Confirm safe stop semantics before starting a rollout that could progress unattended. If a controller cannot hold at a checkpoint, require a qualified external safety mechanism or deny unattended execution.

## Pre-authorized recovery plan

At approval show separate forward and recovery decisions. Example Posta backend, one named production cluster and route, canary 2.4.0, known-good 2.3.0 only. Bind full immutable digests, configuration and schema bounds, intended resource revisions, exact health triggers, available capacity, owner, approved traffic return, actor, policy version, operation IDs and expiry. Allow one recovery attempt within 60 minutes of rollout start, subject to any earlier expiry. Forbid deletion, infrastructure writes, database restore and unrelated services.

Human approval must cover each protected effect under current policy. A plan reference only requests validation. If the authority cannot represent bounded approval or still requires a fresh Ask, wait for that approval. Recheck the grant, recovery evidence and remaining allowance immediately before each effect, including on resume. Revocation blocks remaining writes. Record in-flight effects for reconciliation.

## Exactly one active deployment owner

Serialize overlapping component, resource and traffic writes. Persist intent with idempotency key, expected version, attempt, lease epoch, plan digest and budget hold. Atomically consume the relevant allowance with dispatch intent. Fence stale writers at the trusted write boundary. On lost acknowledgment inspect provider operation ID, current route, workload digest and controller revision. Never issue a second unconfirmed side effect. Restarting the supervisor does not replenish recovery attempts. Keep ambiguous operations quarantined, retain evidence and allow independent work to continue.
