# Communication and integrations

[Review index](reviews.md) · [ADR-0058](../adr/0058-review-connections.md) · FR-544–553 · [DIW-1037](../15-roadmap-and-tasks.md#active-direction) · Accepted design, qualification pending

A supervisor asks for a decision while the assignee is offline. The same request may appear in chat, email and the web client while the source ticket changes.

Give one decision record multiple delivery receipts. Use the existing command authority for replies, per-field ownership for sync, and scoped projections for reports. Accept optional voice capture and calendar availability with separate consent.

Treating every reply as a command makes forwarding dangerous. Treating every update as last-write-wins loses business ownership. A conflict queue costs operator time but preserves both versions.

![One decision across channels](visuals/review-connections.svg)

[Try this example offline](visuals/README.md#try-the-cross-domain-examples) · A delivery receipt acknowledges transport. Authority records the decision.

## A blocked review on three channels

```mermaid
sequenceDiagram
 participant S as Supervisor
 participant I as Inbox
 participant C as Channel
 participant A as Authority
 S->>I: Open request for revision 7
 I->>C: Deliver scoped reference
 S->>A: Replace target with revision 8
 C->>A: Reply to revision 7
 alt Stale or revoked
 A-->>I: Explain and refresh
 else Current and permitted
 A-->>I: Commit once and close siblings
 end
 I-->>S: Report authoritative status
```

| Mode | Work owner | Allowed outbound data |
|---|---|---|
| Read-only | Source | None |
| External-managed | Source | Configured progress |
| Collaborative | Field map | Only locally owned fields |
| Diwan-managed | Diwan | Selected projections |
| Migrated | Diwan after verified cutover | Explicit new integrations |

Do not use a provider timestamp as a global sequence. Store the source revision, local base, last published fingerprint and direction separately. A change event that matches the recorded export is an acknowledgement. A different body with a reused ID is an integrity conflict.

## Verification matrix

Each review below defines an independently testable slice. Gate numbers identify the first fixture, including simulated dependencies. Live qualification waits for the owning services and [integrated checks](reviews.md#qualification-protocol). All examples are synthetic.

## P21

**Notifications, attention and escalation management** · R79 · FR-544 · G3 · [Autonomous decision-making](controls.md) · [Reliability and self-healing](self-healing.md)

_How do quiet hours, urgency, deduplication and substitutes interact?_

**Attention router.** Group events by tenant, object, condition and severity. Store one accountable recipient, deadline and acknowledgement state. Respect quiet hours and digest preferences. Only explicitly configured urgent routes may interrupt. An acknowledgement never approves an action.

**Registry links.** [NET-16 message priority](network-registry.md) · [NET-17 message delivery](network-registry.md) · [S23 escalation](registries.md).

**Fixture fields.** incident, recipient, route, escalation deadline, acknowledgement.

**Failure and recovery.** Suppress repeat deliveries until a severity change or escalation deadline. Route to an eligible substitute when unavailable, then hold affected work. Recover from a missed push by polling the inbox.

**Acceptance.** Route one unacknowledged alert during an outage without a storm. Simulate a burst of 1,000 duplicates, one severity change and two offline devices. Count one open incident.

**Additional test.** Cross a quiet-hours boundary with a burst of duplicate events. Inspect each escalation deadline.

## P22

**Telegram, WhatsApp, email and messaging integration** · R80 · FR-545 · G3 · [Communication and networking](communication.md) · [Multi-user and organizations](identity.md)

_How are senders bound to tenants and sensitive commands confirmed?_

**Channel adapter.** Bind a channel account to a signed-in identity by explicit challenge. Scope callbacks to membership, conversation, request, revision and expiry. Allow only permitted low or medium risk Telegram answers. Use authenticated email links and notification-first WhatsApp delivery. Keep sensitive approvals in a trusted client.

**Registry links.** [IAM-04 identity binding](identity-registry.md) · [NET-17 message delivery](network-registry.md) · [S24 approval](registries.md).

**Fixture fields.** channel binding, actor, reply nonce, request expiry.

**Failure and recovery.** Drop forwarded, edited or expired actions and challenge again on rebinding. Treat message bodies as untrusted drafts. Never put secrets or bearer approvals in previews.

**Acceptance.** Reject spoofed replies and duplicate callbacks. Race two replies with an in-app decision. Verify only the current authorized command changes state.

**Additional test.** Forward a legitimate reply to a second channel and expire the original binding. Neither copy may approve.

## P23

**Voice, speech and multimodal interaction** · R81 · FR-546 · G3 · [Conversation and chat](session-chat.md) · [Computer use and visual intelligence](interaction-vision.md)

_Should recording, transcription and voice controls be supported?_

**Capture coordinator.** Accept optional push-to-talk with visible recording state, local transcription first and explicit per-session consent before remote processing. Stage text and attachments in a reviewable draft. Voice identity alone confers no authority.

**Registry links.** [SES-13 content block](session-registry.md) · [SEC37 data classification](registries.md).

**Fixture fields.** capture consent, media scope, transcript revision, retention.

**Failure and recovery.** On withdrawal stop capture and pending uploads, purge temporary media and track downstream removal receipts. Mark outstanding deletion honestly. Preserve separately authorized published records under retention rules.

**Acceptance.** Demonstrate consent withdrawal and transcript deletion. Check microphone release on backgrounding and zero actions on ambiguous transcripts.

**Additional test.** Withdraw consent while a transcription request is queued. Verify local cancellation and external deletion status separately.

## P24

**External integrations and connector SDK** · R82 · FR-547 · G3 · [Prior specification](../platform/integrations-sync-and-migration.md)

_What are connector lifecycle, scopes, quotas and recovery contracts?_

**Connector host.** Declare supported operations, modes, field schemas, pagination, rate policy and secret references in a versioned manifest. Run isolated adapters with tenant-specific cursors. Commit inbox records and checkpoint together after validation.

**Registry links.** [EXT-04 extension version](extension-registry.md) · [DS-25 sync protocol](storage-registry.md) · [NET-22 event cursor](network-registry.md).

**Fixture fields.** installation, cursor, page digest, adapter version, next retry.

**Failure and recovery.** On throttling honor retry windows, back off with jitter and enforce per-provider fairness. Stop on revoked credentials. Resume from the last committed page with duplicate suppression.

**Acceptance.** Rotate credentials during a throttled sync and resume. Inject a crash after page receipt and verify no missing records or repeated exports.

**Additional test.** Repeat the last page after an upgrade and check exactly one projection per external revision.

## P25

**Jira, Linear, ClickUp and project system integration** · R83 · FR-548 · G3 · [Prior specification](../platform/connector-sync-and-migration.md)

_Who owns field mappings and conflict resolution?_

**Work item bridge.** Map installation, external project, type and stable ID independently from display title. Begin read-only. Record status transitions, hierarchy and field ownership before enabling writes. Keep Jira Cloud and Data Center capabilities distinct from Linear and ClickUp.

**Registry links.** [PM-47 external sync](project-registry.md) · [DS-28 conflict resolution](storage-registry.md).

**Fixture fields.** external key, source revision, last common base, field owner.

**Failure and recovery.** Three-way compare against the last common revision. Merge disjoint owned fields and queue conflicting edits with both originals. Keep unmapped fields on the source. Never schedule unready imports.

**Acceptance.** Resolve simultaneous edits without sync loops. Verify a renamed issue keeps identity and technical subtasks stay local unless mapped.

**Additional test.** Edit priority in Diwan and state externally. Then modify the same owned field on both sides.

## P26

**GitHub, GitLab, Bitbucket and code host integration** · R84 · FR-549 · G3 · [Code collaboration](project-integration.md) · [DevOps and CI/CD](devops-pipelines.md)

_Which review and branch guarantees differ per host?_

**Host adapter.** Separate work API access from repository, check and merge rights. Normalize pull or merge requests to repository, base, head and policy revision. Discover protected-branch rules per host and require fresh checks on the exact candidate.

**Registry links.** [PM-41 integration candidate](project-registry.md) · [PM-45 approval evidence](project-registry.md).

**Fixture fields.** repository, base, candidate head, check run, merge permission.

**Failure and recovery.** After reordered hooks refetch current state. Invalidate approvals after force updates. When a host lacks an enforceable precondition, require manual integration through its protected path.

**Acceptance.** Handle a force update, stale status and redelivered hook. Prove a green result for the old head cannot merge a new one on any adapter.

**Additional test.** Deliver a green result for an abandoned head after a force update. Require fresh evidence for the new head.

## P27

**Import, export and external data migration** · R85 · FR-550 · G3 · [Prior specification](../platform/connector-sync-and-migration.md)

_How are identifiers, ownership and partial imports reconciled?_

**Migration coordinator.** Start with a dry-run manifest containing source IDs, schema, counts, digest, restrictions and unresolved mappings. Support CSV and structured JSON with a separate attachment manifest. Stage deterministic upserts and capture a final source delta before cutover.

**Registry links.** [DS-35 snapshot](storage-registry.md) · [PM-47 external sync](project-registry.md).

**Fixture fields.** batch ID, source mapping, digest, applied revision, cutover cursor.

**Failure and recovery.** Quarantine ambiguous ownership or missing permissions. Revert only unchanged batch-owned objects, retain edits and keep the old source authoritative until totals and references agree.

**Acceptance.** Interrupt and repeat an import, then verify a round trip. Compare IDs, attachments, ACLs and tombstones. Report lossy fields rather than silently dropping them.

**Additional test.** Re-import 10,000 mixed records twice and reconcile missing attachments separately from successful rows.

## P28

**Real-time human collaboration and discussions** · R86 · FR-551 · G3 · [Prior specification](../platform/discussion.md)

_How are mentions, presence and concurrent comments scoped?_

**Discussion service.** Use durable threaded comments with revision history and expiring presence. Support single-owner notes immediately. Start with plain text. Resolve mentions within the current scope and route agent mentions through composer policy. Defer reactions and rich formatting.

**Registry links.** [SES-11 message revision](session-registry.md) · [NET-20 event stream](network-registry.md).

**Fixture fields.** thread, author, client action ID, comment revision, mention target.

**Failure and recovery.** Deduplicate offline sends by author and client action. Recheck visibility before fan-out, suppress revoked mentions and surface conflicting edits without overwriting another author.

**Acceptance.** Reconnect offline participants after membership changes. Ensure reconnect restores order and a revoked participant receives neither presence nor snippets.

**Additional test.** Reconnect two editors after one author loses access. Verify mentions cannot schedule work under the other author.

## P29

**Calendar, meetings and time management** · R87 · FR-552 · G3 · [Project management and Scrumban](projects.md) · [Scheduling and triggers](workflow-scheduling.md)

_Should schedules consume availability and meeting outcomes?_

**Calendar adapter.** Accept optional read-only free/busy windows by default after consent. Store zone, recurrence and instance identity separately from display time. Meeting summaries become private drafts until reviewed. Writing invitations needs a distinct grant.

**Registry links.** [WF-18 overlap policy](workflow-registry.md) · [WF-23 event correlation](workflow-registry.md).

**Fixture fields.** calendar reference, zone, series ID, occurrence, exception.

**Failure and recovery.** Handle cancellations and exceptions before expansion. Ask for a policy on ambiguous local times. Preserve the original meeting if rescheduling fails and reconcile outbound invitations.

**Acceptance.** Reschedule across daylight saving changes without leaking private events. Check hidden calendars reveal no titles or attendees and a moved instance creates one reminder.

**Additional test.** Expand a series over a clock change and a cancelled instance. Count unique reminders and hidden metadata.

## P30

**Reports, dashboards and business intelligence** · R88 · FR-553 · G5 · [Prior specification](../platform/forecasting.md)

_Which definitions and access rules govern aggregates?_

**Reporting service.** Version metric definitions, denominator, source watermark, time zone and exclusions. Compute scoped rollups with drill-down rights checked separately. Forecast from at least 20 comparable completed items and show p50, p85 and p95 with sample and assumptions.

**Registry links.** [S41 forecast](registries.md) · [OBS-15 trace definition](reliability-registry.md).

**Fixture fields.** metric version, watermark, inclusion rule, eligible sample.

**Failure and recovery.** Below threshold show insufficient history. Mark partial data and invalidate cached exports after revocation. Recompute affected buckets on late events without counting a retry as another completed task.

**Acceptance.** Reconcile a filtered dashboard with its underlying authorized records. Compare totals before and after a late correction, with 19 and 20 eligible observations.

**Additional test.** Move one task between cohorts and recompute both windows. Compare against a raw authorized query.
