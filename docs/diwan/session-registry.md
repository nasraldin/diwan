# Session registry

[ADR-0048](../adr/0048-sessions.md) · [Shared catalogue](registries.md) · [Features](session-operations.md)

These are logical views. Each references its canonical owner, stable scoped ID, schema, revision, generation, visibility, validity, dependencies and acceptance evidence. Apply authorization before listing, invalidate cached projections on change and reject stale revisions. No independent service, table, subscription or second policy evaluator per view.

## Session management

Source · Session manager and scoped attachment grants.

| ID | Registry | Acceptance check |
|---|---|---|
| SES-01 | Session Type | Reject unsupported capability combinations. |
| SES-02 | Session Instance | Resolve one logical identity across devices. |
| SES-03 | Session Lifecycle | Detach without terminating a healthy process. |
| SES-04 | Session Profile | Default to Balanced and enforce aggregate caps. |
| SES-05 | Session Ownership | Keep owner distinct from observer and writer. |
| SES-06 | Session Attachment | Expire only the affected device connection. |

## Conversation management

Source · Messaging authority and immutable revisions.

| ID | Registry | Acceptance check |
|---|---|---|
| SES-07 | Conversation | Restrict history to the authorized scope. |
| SES-08 | Thread | Resolve the parent without exposing a hidden message. |
| SES-09 | Branch | Fork by reference at an exact revision. |
| SES-10 | Message Type | Validate the schema before rendering. |
| SES-11 | Message Revision | Preserve both sides of a concurrent edit. |
| SES-12 | Conversation Participant | Recheck membership before delivery. |

## Content and rendering

Source · Workspace catalogue and scoped artifacts.

| ID | Registry | Acceptance check |
|---|---|---|
| SES-13 | Content Block | Reject excessive or executable payloads. |
| SES-14 | Message Renderer | Provide an accessible fallback for unknown types. |
| SES-15 | Interactive Card | Invalidate approval after any material edit. |
| SES-16 | Artifact Presentation | Fetch scoped previews before originals. |
| SES-17 | Code Presentation | Highlight changed regions only. |
| SES-18 | Virtualization Policy | Bound overscan and preserve scroll anchor. |

## Streaming

Source · Communication scheduler and sync journal.

| ID | Registry | Acceptance check |
|---|---|---|
| SES-19 | Stream | Order chunks within an authorized generation. |
| SES-20 | Stream Subscription | Release old filters on context change. |
| SES-21 | Stream Priority | Deliver stop during a terminal flood. |
| SES-22 | Stream Buffer | Limit bytes, age and item count. |
| SES-23 | Stream Cursor | Advance only with contiguous committed data. |
| SES-24 | Backpressure Policy | Throttle one producer without starving others. |

## Terminal

Source · Runner host and device policy.

| ID | Registry | Acceptance check |
|---|---|---|
| SES-25 | Terminal Session | Reattach to the original live process. |
| SES-26 | Terminal Backend | Match screen fixtures across renderers. |
| SES-27 | PTY Adapter | Exercise Unix PTY and ConPTY resize and exit. |
| SES-28 | Shell Profile | Resolve allowed templates without exporting secrets. |
| SES-29 | Terminal Control | Reject input from the previous writer epoch. |
| SES-30 | Terminal Recording | Stop capture on withdrawal and enforce retention. |

## Interactive execution

Source · Adapter descriptors and execution ledger.

| ID | Registry | Acceptance check |
|---|---|---|
| SES-31 | Interactive Adapter | Advertise only verified resume capabilities. |
| SES-32 | Input Request | Bind reply to request, actor and deadline. |
| SES-33 | Prompt Detection | Treat screen cues as advisory. |
| SES-34 | Interactive Action | Reauthorize the exact target before dispatch. |
| SES-35 | Intervention | Pause safely and log who redirected work. |
| SES-36 | Execution Receipt | Reconcile a missing outcome before retry. |

## Context and continuity

Source · Memory sources and verified runner manifests.

| ID | Registry | Acceptance check |
|---|---|---|
| SES-37 | Context Source | Remove revoked evidence from derivative summaries. |
| SES-38 | Context Budget | Retokenize on provider change. |
| SES-39 | Context Snapshot | Record permitted coverage and exclusions. |
| SES-40 | Session Checkpoint | Verify referenced artifacts before publication. |
| SES-41 | Session Transfer | Fence old attempts before new effects. |
| SES-42 | Session Recovery | Report the strongest proven recovery level. |

## Governance and quality

Source · Security, resource and evidence authorities.

| ID | Registry | Acceptance check |
|---|---|---|
| SES-43 | Session Permission | Deny implicit terminal access through agent sharing. |
| SES-44 | Session Retention | Preserve holds while rotating segments. |
| SES-45 | Session Audit | Record interventions without raw credentials. |
| SES-46 | Session Resource | Separate measured UI and runner usage. |
| SES-47 | Session Health | Distinguish inactivity from a hang. |
| SES-48 | Session Benchmark | Require reproducible samples and drift checks. |
