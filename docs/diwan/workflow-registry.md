# Workflow registry

[Workflow Engine](workflows.md) · [Registration contract](registries.md#registration-contract)

Each logical view inherits the authoritative record's owner, tenant, revision, retention, grants and audit. Reuse existing policy, event, cost, effect and evidence records. Never create a second dispatch authority, independent balance or credential store.

## Workflow definition

| ID | Registry | Acceptance check |
|---|---|---|
| WF-01 | Workflow Definition | Resolve a stable owner-scoped identity |
| WF-02 | Workflow Version | Pin a published digest |
| WF-03 | Workflow Schema | Reject unsupported input versions |
| WF-04 | Workflow Template | Stage imported triggers disabled |
| WF-05 | Workflow Component | Reject a recursive component cycle |
| WF-06 | Workflow Profile | Change scheduling without granting rights |

## Nodes and logic

| ID | Registry | Acceptance check |
|---|---|---|
| WF-07 | Node Type | Validate declared side effects |
| WF-08 | Node Instance | Bind stable ports to one revision |
| WF-09 | Workflow Edge | Reject incompatible data types |
| WF-10 | Expression | Reject ambient I/O |
| WF-11 | Condition | Hold an unknown required predicate |
| WF-12 | Data Mapping | Preserve sensitivity labels |

## Scheduling

| ID | Registry | Acceptance check |
|---|---|---|
| WF-13 | Schedule | Keep original timezone and anchor |
| WF-14 | Calendar | Recalculate unclaimed holidays |
| WF-15 | Time Window | Reject starts outside the window |
| WF-16 | Durable Timer | Wake once after recovery |
| WF-17 | Schedule Occurrence | Deduplicate two scheduler claims |
| WF-18 | Overlap Policy | Bound backlog without losing obligations |

## Events and triggers

| ID | Registry | Acceptance check |
|---|---|---|
| WF-19 | Event Source | Authenticate the tenant binding |
| WF-20 | Event Schema | Reject an incompatible envelope |
| WF-21 | Event Subscription | Advance only its own cursor |
| WF-22 | Trigger | Recheck the activation predicate |
| WF-23 | Event Correlation | Isolate different release digests |
| WF-24 | Event Deduplication | Return the existing receipt on replay |

## Execution

| ID | Registry | Acceptance check |
|---|---|---|
| WF-25 | Workflow Run | Keep logical identity across segments |
| WF-26 | Step Execution | Commit one winning revision |
| WF-27 | Execution Branch | Preserve independent progress |
| WF-28 | Execution Context | Exclude secrets from snapshots |
| WF-29 | Workflow Signal | Resolve early delivery without loss |
| WF-30 | Execution Checkpoint | Restore a validated bounded tail |

## Recovery and reliability

| ID | Registry | Acceptance check |
|---|---|---|
| WF-31 | Retry Policy | Enforce shared limits after reassignment |
| WF-32 | Idempotency Record | Reject same key with different intent |
| WF-33 | Effect Receipt | Reconcile a lost response |
| WF-34 | Compensation Plan | Preserve newer writes |
| WF-35 | Recovery Plan | Fence the original writer |
| WF-36 | Dead Letter | Redrive under the original key |

## Governance

| ID | Registry | Acceptance check |
|---|---|---|
| WF-37 | Workflow Identity | Detach departing users |
| WF-38 | Workflow Permission | Refuse business effects without grants |
| WF-39 | Approval Gate | Invalidate expired or changed inputs |
| WF-40 | Workflow Budget | Reserve once across parallel branches |
| WF-41 | Workflow Migration | Carry unread signals and timers forward |
| WF-42 | Workflow Audit | Filter historical evidence by current access |

## Intelligence and operations

| ID | Registry | Acceptance check |
|---|---|---|
| WF-43 | Workflow Simulation | Block all live destinations |
| WF-44 | Workflow Test | Reproduce pinned fixture decisions |
| WF-45 | Workflow Optimization | Reject lower verification requirements |
| WF-46 | Workflow Telemetry | Bound cardinality and redact payloads |
| WF-47 | Workflow Dependency | Invalidate changed components |
| WF-48 | Workflow Benchmark | Reproduce results from the manifest |
