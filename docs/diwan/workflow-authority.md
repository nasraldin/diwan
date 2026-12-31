# Workflow identity and human decisions

[Workflow Engine](workflows.md) · [Identity](identity.md) · [Production controls](devops-authority.md)

Each workflow has an execution identity bound to a personal, project, team or organization owner. Separate definition access, editing, activation, running, history, sensitive data inspection and approval. Intersect current membership, execution grants, project policy, tool scope, device owner veto, data destination and budget. Check again at dispatch and on resume. A workflow cannot grant access to another user's account or Production.

## Twenty-four scopes

| Scope | Boundary |
|---|---|
| workflow.read | Read visible definition metadata |
| workflow.create | Create a draft |
| workflow.edit | Modify a draft |
| workflow.publish | Publish an immutable revision |
| workflow.delete | Retire within retention and active-run rules |
| workflow.share | Bind authorized recipients |
| workflow.export | Export a sanitized definition |
| workflow.import | Stage an inert draft |
| workflow.execute | Request a run subject to business permissions |
| workflow.pause | Suspend dispatch |
| workflow.resume | Request revalidation |
| workflow.cancel | Fence and settle pending effects |
| workflow.retry | Request a gated retry |
| workflow.replay | Reconstruct history without live effects |
| workflow.simulate | Run isolated fixtures |
| workflow.migrate | Request an approved mapping |
| schedule.manage | Manage windows and occurrence policies |
| trigger.manage | Configure eligible activation conditions |
| event.publish | Submit a typed event to an allowed source |
| event.subscribe | Read an allowed filtered stream |
| workflow.approve | Decide a specific assigned gate |
| workflow.audit | Review scoped audit history |
| workflow.inspect_data | Inspect authorized redacted values |
| workflow.manage_policy | Administer allowed constraints without self-escalation |

## Human approvals

Support single, multiple, sequential, parallel, quorum, role-based, escalation-chain, delegated, expiring and conditional decisions. Count distinct eligible principals, enforce separation of duties and bind decisions to plan digest, target, inputs, artifact, environment, action, policy version and expiry. Store signed or authenticated decision evidence and prevent duplicate consumption. Revocation and material changes invalidate affected decisions. Timeout never means approval.

![Release review](visuals/wf-approval.svg)

For the Posta 2.4.0 example, Engineering Lead, Security Reviewer and Release Manager must approve the exact candidate and independent QA must pass. Completion permits a final policy check only. Preserve globally locked production Ask. Escalate to a preauthorized alternate if unavailable. Release workers during the wait.

Prefer project service identities for long-lived shared work. When Ahmed leaves, revoke his bindings and sessions, preserve project-owned definitions and approved knowledge, stop dependent effects, then seek a separately authorized service binding. Do not copy his secrets or transfer personal observations. Other projects and independent branches continue.
