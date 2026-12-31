# Operating the delivered product

**[Security target](../diwan/security-operations.md).** Exercise revocation during partitions and recovery from backup before restoring affected capabilities.

**[Supervision target](../diwan/supervisor-benchmarks.md).** Capture leader epochs, unresolved receipts, outstanding reservations and restoration evidence during fault drills.

Require dry runs, recoverable backups and verified cutover for authority or storage changes. Preserve project identity and reconcile external writes before rollback. See [setup](../diwan/setup.md) and [component lifecycle](../diwan/lifecycle.md).

Include the [graph runbook](../diwan/graph.md#operations) in readiness and restore checks. Restore authority, policy and revocations first. Rebuild from scoped evidence before enabling graph-dependent results.

**Status:** approved in direction by the owner on 11 November 2026 (lifecycle gap G5); not implemented. Community scope. Requirement FR-100. Tasks DIW-831–836, in the [implementation plan](../superpowers/plans/2026-11-11-lifecycle-gaps.md). The open decisions at the end are settled in each task before code.

**Scope diagram:** [incident lifecycle](#incident-lifecycle) below; it continues from [delivery and releases](../architecture/platform-features.md#delivery-and-releases).

## Purpose

Diwan's plan ends when a release is promoted. A product's life does not. This closes the loop: Diwan sees whether what it deployed is healthy, turns an alert into an incident tied to the release that caused it, and turns the incident into work.

## What exists today

The desktop Operations example validates the monitor URL before returning to the environment list. Checking staging in the example leaves the production status independent.

| | Today |
|---|---|
| Deploying and verifying a rollout | Specified (P31–P34) |
| Observability of Diwan itself | Specified (P44) |
| Signals from the deployed product, incidents, runbooks | Not specified |

## What it adds

### Signals

Diwan reads, and does not replace, the monitoring a team already has. Through connectors it takes in:

- **health** of each target a release was deployed to;
- **alerts** from the team's alerting system, by webhook or polling;
- **logs and metrics** on request, for a time window, when someone or an agent investigating needs them.

Everything is read-only by default. Each signal is tied to an environment and, where it can be known, to the release running there.

### Incidents

- An alert, or a person, opens an **incident**: what, where, since when, how severe, which release.
- States: open, acknowledged, mitigated, resolved, reviewed. Each change records who and when.
- An incident has a timeline assembled from the event log: the release that preceded it, alerts, actions, messages.
- It creates a linked **work item** for the fix, and the fix goes through the normal flow. Resolving the incident does not close the work, and the reverse.
- After it is resolved, the Assistant drafts a review from the timeline for a person to edit. It states what the record shows and marks what is not known.

### Runbooks

A runbook is a document of steps for a known problem, kept in the project's repository. An agent may follow one, and every step that changes anything in an environment is an action under policy. Production changes default to Ask and are locked at Global, as merges are. Rolling back to the previous release is the first runbook Diwan ships, using what P34 already provides.

### Rules

- Diwan is not an on-call paging product. It notifies through the existing channels and escalation ([08](../08-notifications.md)).
- A model may propose a diagnosis; only evidence closes an incident.
- Production credentials never enter a coding sandbox ([deployment and releases](deployment-and-releases.md)).

## Domain and contracts

Additive; names are settled in each task's contract review.

- **`Signal`**: source connector, environment, target, kind, time, payload reference.
- **`Incident`**: severity, state, environment, release, timeline, linked work items.
- **`Runbook`**: repository path, the problem it is for, steps with the action each needs.
- **Actions:** `incident.open`, `incident.resolve`, `runbook.step` with the environment as a condition.

## Incident lifecycle

```mermaid
stateDiagram-v2
  [*] --> Open: alert or person
  Open --> Acknowledged: someone takes it
  Acknowledged --> Mitigated: impact stopped, for example a rollback
  Open --> Mitigated
  Mitigated --> Resolved: cause fixed and verified
  Acknowledged --> Resolved
  Resolved --> Reviewed: review written and accepted
  Resolved --> Open: it recurs
  Reviewed --> [*]
```

## Security

- Signal connectors are read-only unless a runbook step is explicitly allowed.
- Logs can hold personal data and secrets: they are fetched on request, bounded, redacted before a model sees them, and not stored beyond the incident.
- Every runbook step in production needs approval and is recorded.
- Alert webhooks are verified by signature.

## Failure behaviour

| Failure | Behaviour |
|---|---|
| The alerting system is unreachable | Health shows *unknown*, never healthy |
| An alert cannot be tied to a release | The incident opens without one and says so |
| A runbook step fails | The runbook stops; nothing later runs; the incident records it |
| The same alert repeats | It joins the open incident instead of opening another |

## Acceptance evidence

- A failing health check after a promotion opens an incident linked to that release.
- The rollback runbook asks for approval, runs, and the incident becomes mitigated when health recovers.
- The incident creates a work item, and closing either does not close the other.
- A drafted review contains only events from the timeline.
- With monitoring unreachable, no environment is shown as healthy.

## Open decisions

1. **Which monitoring systems** first. Proposed: a generic webhook for alerts and an HTTP health check, then the common open-source ones as extensions.
2. **Automatic rollback** on a failed rollout. Proposed: offered as a policy the owner may set to Auto for non-production; production stays Ask.

## Out of scope

Building a monitoring or logging system. Paging and on-call rotas. Service-level reporting (Enterprise).
