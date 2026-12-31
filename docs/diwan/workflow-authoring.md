# Authoring and compilation

[Workflow Engine](workflows.md) · [Builder simulation](visuals/README.md#try-the-workflow-examples)

## One definition, five entry points

Use drag and drop, Arabic or English instructions, YAML or JSON, SDK or CLI, or [reviewed demonstrations](interaction-operations.md). Compile to one typed intermediate representation (IR). Stable node IDs, versioned ports, typed edges, expressions, input and output schemas, bindings, policy references, pinned component digests and control limits determine the canonical plan digest. Store positions, comments, colors, collapsed groups and viewport separately. Moving a node must preserve execution identity. Round-trip all supported fields across surfaces. Fail explicitly on unsupported semantics.

![Compiler](visuals/wf-compiler.svg)

Extract intent and inputs/outputs. Identify triggers, discover eligible tools, analyze grants, plan dependencies, estimate cost, define recovery, classify sensitive effects, generate IR, validate statically, simulate, obtain review and approval, then activate. Resolve ambiguous recipients before enabling a report. Model output and demonstrations are untrusted drafts. Never execute generated text directly.

Natural-language edits can limit weekdays, choose local models, insert security review, parallelize UI and backend, restrict alerts to critical incidents, cap monthly spend at $100 or change approvers. Show the semantic diff, permissions, cost, gate changes and impact on active runs. Changing an approver requires governance authority. Keep publication separate from execution.

## Posta issue resolution

On an issue in nasraldin/posta, classify and reproduce the bug. Delegate to backend or UI under a $10 ceiling, require independent QA and gate merge. Route an unclear issue to clarification. Bound each repair cycle and rerun QA on the new candidate. Exhaustion holds the change.

```mermaid
flowchart TD
  A[GitHub issue] --> B{Classification}
  B -->|Unclear| H[Clarify]
  B -->|Bug| R[Reproduce in isolation]
  R --> T{Owner}
  T --> U[UI agent]
  T --> D[Backend agent]
  U --> Q[Independent QA]
  D --> Q
  Q -->|Failed| F{Repair budget left}
  F -->|Yes| T
  F -->|No| X[Hold]
  Q -->|Passed| G[Merge policy gate]
  G --> N[Report result]
```

Proposed file layout under `.diwan/` includes `workflows/issue-resolution.yaml`, `workflows/daily-maintenance.yaml`, `workflows/release.yaml`, `schedules/daily.yaml`, `components/independent-qa.yaml`, `policies/production.yaml` and `tests/issue-resolution.test.yaml`. Store references only for credentials. This abbreviated happy path illustrates syntax. Bind failure paths, identities, receipt keys and destinations before activation.

```yaml
apiVersion: diwan.dev/v1
kind: Workflow
metadata:
  id: posta-issue-resolution
  name: Posta Issue Resolution
  version: 3
trigger:
  type: diwan.github.issue.opened.v1
  repository: nasraldin/posta
execution:
  timeout: 6h
  max_parallelism: 4
  concurrency_key: "${event.data.issue}"
  overlap: queue_one
budget:
  currency: USD
  max_cost: 10
steps:
  - {id: classify, type: agent.task, agent: triage-agent}
  - {id: reproduce, type: environment.run, needs: [classify]}
  - id: implement
    type: supervisor.delegate
    needs: [reproduce]
    retry: {max_attempts: 3}
  - {id: verify, type: quality.verify, needs: [implement], independent: true}
  - {id: merge, type: git.merge, needs: [verify], approval: policy}
  - {id: report, type: notification.send, needs: [merge]}
```

Compile against the [versioned envelope](workflow-events.md). The trigger must match exactly and the concurrency expression must resolve to a positive integer. Missing or invalid values reject the event before queuing. Here the key is `127`. The source binding resolves repository and project scope before evaluation.

## Sixteen node groups

| Group | Examples |
|---|---|
| Trigger | Manual, schedule, webhook, event |
| Agent | Task, reasoning, classification |
| Supervisor | Delegate, review, replan |
| Logic | If, switch, match, filter |
| Flow control | Parallel, join, loop, wait |
| Data | Transform, map, merge, validate |
| Integration | HTTP, API, MCP, connector |
| Communication | Email, Telegram, notification |
| Storage | File, database, object storage |
| Knowledge | Search, memory, graph query |
| Development | Git, pull request, build, test |
| Infrastructure | Health, capacity, runbook |
| Interaction | Browser, desktop, visual check |
| Human | Approval, form, manual task |
| Recovery | Retry, compensation, escalation |
| Observability | Metrics, audit, evidence |

Every node declares input and output schemas, permissions, side effects, timeout, retry policy, idempotency support, resource requirements, estimated cost, compensation strategy, verification contract and supported environments. Generated nodes enter isolated extension review. Resolve versions before activation. Reject invalid ports, orphan dependencies, undeclared effects, recursive expansion without bounds, incompatible data classifications and unbounded execution. Expressions use a deterministic, resource-limited evaluator without ambient I/O or arbitrary code.

## Control semantics

![Execution patterns](visuals/wf-patterns.svg)

Use a DAG for ordinary dependencies. Represent loops explicitly with an exit condition and time, iteration and cost bounds. Model indefinite processes as checkpointed cycles. Cap nested sub-workflows, dynamic tasks and fan-out. Persist generated child IDs before dispatch. Map over stable item identities and reduce in deterministic order. Parallel and conditional joins declare eligible branches, skipped paths, timeout and failure policy. Wait for all, any, a quorum, a correlated event or an authorized human or agent result. In a race commit one winner atomically, cancel other branches safely and reconcile their pending effects. A cancelled branch may already have changed external state.

## Editor at scale

Support infinite canvas, zoom, pan, multi-select, copy/paste, undo/redo, auto layout, snapping, minimap, grouping, collapsible sub-workflows, search, comments, mentions, live collaboration, breakpoints, execution overlays, redacted data inspection, version comparison, keyboard shortcuts, RTL/LTR and an accessible tree or list. Detect conflicting edits by revision. Revalidate reusable components in the destination project. All layouts use the same IR.

![Viewport](visuals/wf-viewport.svg)

Use a specialized canvas with qualified GPU rendering where available, spatial index, viewport culling, level of detail, incremental layout, batched edges, virtual property panels, background layout workers and lazy subgraphs. Keep validation independent of visibility. Discard stale layout results by revision and release subscriptions when the editor closes.
