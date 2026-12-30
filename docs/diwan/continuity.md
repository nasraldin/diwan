# Recovery, handover and operator visibility

[Workflow automation](workflow-recovery.md) · Reconcile effects before recovery or replay.

[Interaction Engine](interaction-continuity.md) · Fence old input and reconcile pending effects before resuming.

[Project delivery](devops-recovery.md) · Verify customer recovery and protect newer writes.

[Quality target](quality-integrity.md) · Retain failed attempts and independently review test repair.

[Environment target](environment-continuity.md) · Fence old writers, reconcile effects and preserve the last verified copy.

[Project target](project-integration.md) · Preserve revisions and require fresh combined evidence before integration.

[Session target](session-recovery.md) · Distinguish live reattachment from verified reconstruction. Hold unresolved effects.

[Workspace target](ui-runtime.md) · Preserve scoped state and cursors through live activation and release obsolete resources.

[Identity target](../diwan/identity-administration.md) · Revoke only affected grants and reconcile outstanding work before reassignment.

[Recovery target](../diwan/recovery-continuity.md) · Fence obsolete writers and reconcile uncertain effects before replay.

[Reliability target](../diwan/self-healing.md) · Protect state, preserve unrelated work and verify progress before closing a recovery.

[Communication target](../diwan/network-recovery.md) · Reconcile effects before retry, check authority on delegation and reject late generations.

[Replay and conflict policy for returning devices](synchronization.md) · ADR-0039

[Resource contract](resource-operations.md) · Use the device withdrawal example to distinguish pressure from a stalled task.

**[Security target](../diwan/security-operations.md).** Classify possible compromise before ordinary retries. Hold uncertain effects and rebuild from independently verified evidence only.

[Mission](supervision.md) · [Authority](teams.md) · [ADR-0036](../adr/0036-supervision.md) · FR-143–148 · Target

## When a live agent stops making progress

![The Mac and its runner are healthy while a permission prompt blocks one task.](visuals/health.svg)

**Illustration** · The Mac and its runner are healthy while a permission prompt blocks one task.

```mermaid
flowchart TD
    Watch["Progress deadline or event"] -.-> Why["Classify blocker and inspect receipts"]
    Why -.->|Uncertain effect| Reconcile["Quarantine until reconciled"]
    Why -.->|Recoverable| Local["Bounded local repair"]
    Local -.->|Failed| Tool["Eligible alternative tool"]
    Tool -.->|Unavailable| Agent["Another local agent"]
    Agent -.->|Unavailable| Device["Another runner"]
    Device -.->|Unavailable| Sandbox["Authorized isolated environment"]
    Sandbox -.->|No safe option| Ask["Escalate affected branch"]
    Local -.->|Fixed| Verify["Verify progress"]
    Tool -.->|Eligible| Transfer["Recheck, fence and restore"]
    Agent -.->|Eligible| Transfer
    Device -.->|Eligible| Transfer
    Sandbox -.->|Ready| Transfer
    Transfer -.-> Verify
    classDef default stroke-dasharray: 4 3
```

Observe device health, runner heartbeat, child process, tool input, verified task progress and independent project progress separately. A live process with a permission prompt and twelve minutes of logs may still be blocked. A long build with advancing phases may be healthy. Each class defines its own progress markers, deadlines, grace period and total elapsed allowance. Prefer structured tool events. Never infer consent from silence or screen text.

| Evidence | Bounded action | Stop condition |
|---|---|---|
| Tool waits for input | Match an exact pre-authorized operation or request another permitted tool. Check project restrictions on every alternative | A required human approval cannot be routed around |
| Heartbeat loss or sleeping host | Wait the configured grace period, fence and restore on an eligible device | No verified accessible checkpoint or no eligible host |
| Repeated command, identical error, oscillating diff, unchanged tests, redundant questions, high token use without progress or plan churn | Compare normalized inputs, evidence deltas and recent outcomes. Compact scoped context, change strategy or consult a specialist | No remaining time, cost or attempt allowance |
| Delegation bounces between agents | Track ancestry and task-wide history, reject cycles and choose a different eligible owner | Escalate if no acyclic path exists |
| Provider timeout, quota, expired credentials or API outage | Back off with jitter, open a circuit breaker, schedule a limited probe or route to an authorized account | Reauthentication or provider uncertainty requires intervention |
| Missing dependency, low disk, resource pressure | Install approved pinned dependencies in isolation, clear only disposable Diwan-owned cache or transfer | Never remove user data to free space |
| Git conflict, failing test or invalidated dependency | Preserve both revisions, create a repair task and independently retest affected outputs | Escalate semantic ambiguity or changed acceptance |
| No reviewer, circular dependency or failed supervisor | Find an independent substitute, correct the dependency plan or recover leadership | Do not waive the gate |

Starting calibration for one failure signature: diagnose after two identical errors, change strategy after three attempts without improvement and transfer or escalate after five failures. Reforecast at 80% of task funds. Stop new paid work at exhaustion. Track consumed retries across models, devices, children and supervisors. A transfer needs remaining allowance. Bound recovery by the earliest deadline, policy limit or cost ceiling. Never retry an uncertain effect blindly.

Rank permissible repairs by privacy, latency, cost and probability of progress. Skip ineligible steps. Before replacement follow the [transfer protocol](transfer.md), including prior-writer fencing, receipt reconciliation and verified artifacts. A fallback container, microVM, VM or dedicated machine needs its own credentials, approved inference source, capacity and expiry. Probe health, execute, collect evidence, scrub and release. Reap orphaned resources under a durable timer. Quarantine any workspace that cannot be cleaned. Stop a failed recovery storm with per-cause backoff and a shared incident queue.

## Restart without a conversation

```mermaid
flowchart TD
    DB["SQLite or PostgreSQL authority"] -.-> Leader["Acquire new leadership epoch"]
    Leader -.-> Load["Load mission, leases, timers and ledger"]
    Load -.-> Replay["Replay from verified checkpoint"]
    Replay -.-> Check{"Unresolved operation?"}
    Check -.->|Yes| Receipts["Inspect receipts or quarantine"]
    Check -.->|No| Ready["Recheck ready work"]
    Receipts -.->|Resolved| Ready
    Ready -.-> Outbox["Persist intent and outbox"]
    Outbox -.-> Runner["Fenced runner"]
    Runner -.->|Evidence and receipts| DB
    classDef default stroke-dasharray: 4 3
```

One active scheduling leader per shard. Leadership is a technical lease distinct from who is assigned to supervise a project. Use monotonic epochs and durable deadlines. On failover reject stale commands at the authority and effect boundary. A lost connection cannot guarantee an external service stopped. For sinks without conditional writes or idempotency, quarantine ambiguous outcomes and require a receipt or manual reconciliation before repetition.

Persist the mission, plan, dependency versions, execution cursor, checkpoints, retry counters, decisions, grants, approvals, reservations, evidence, pending notifications and timer IDs. Process overdue timers once per logical occurrence. Bound catch-up and deduplicate by operation ID. Pin workflow versions through replay, migrate only with tested compatibility and retain a rollback point. During authority loss suspend dispatch and privileged effects. On restore reconcile leases and external receipts before enabling writers. A graph outage delays graph-dependent decisions only. Closing the UI leaves the service running. A single offline machine cannot execute work elsewhere by itself.

## Long-term context

Build a minimal, permission-filtered packet from working state, recent session events, verified project state, decision history, organizational knowledge, graph dependencies, failure patterns, performance history and retained archives. Include evidence references, revision, freshness, gaps, budget, unresolved effects and next permitted action. Recheck permissions on retrieval and delivery. Keep personal context and credentials local. Historical access never implies current authority.

At each milestone or major incident compare expected and actual time, cost per accepted output, defects, repeated blockers and prior repairs. Propose routing, automation, skill or playbook changes with source evidence and scope. Validate candidates independently, version them, monitor regressions and roll back failed promotions. [Shared memory](memory.md) retains permitted project learning after departure. Unreviewed feedback cannot edit a binding rule.

## Operator view and Away mode

![The day 12 snapshot separates verified progress, spending and plan. It is independent of the editable mission.](visuals/dashboard.webp)

**Interactive example** · [Open the lab instructions](visuals/README.md#try-the-posta-example). The day 12 snapshot separates verified progress, spending and plan. It is independent of the editable mission.

Use Marsad for the overview and expose equivalent commands in Majlis, Rukn, Studio and installed layouts. Project from durable cursors, paginate history, coalesce progress and label stale or disconnected views. Show mission revision, day and deadline, critical path, verified progress versus plan, task counts, first-pass acceptance, active capacity, actual spend, holds, uncertainty, forecast range and approval backlog. Drill from Tasks, Decisions or Recovery to evidence and policy. Separate confirmed state from pending commands.

Pause, resume, cancel, redirect, change priority, request a budget amendment, change model, move work, replace the supervisor, request an explanation, take over manually, return to automation or emergency-stop within scope. Authenticate each command and audit its expected revision, outcome and acknowledgments. Emergency stop blocks new admissions immediately at the authority, signals active runners and shows unreachable or in-flight work until fenced or reconciled. Never show an unacknowledged stop as complete.

| Channel priority | Delivery |
|---|---|
| Silent | Record routine activity for authorized inspection |
| Digest | Group progress, evidence, costs, fixes, forecast and pending choices on the selected local schedule |
| Important | Notify the designated person or authorized substitute within the escalation window |
| Critical | Send immediately on approved channels, track acknowledgment and retry with deduplication |

Record Away start, end, timezone, quiet hours, escalation deadline, substitute and channels. Recheck access when sending and opening an action link. Keep sensitive evidence behind authenticated views. Coalesce duplicates per incident. Expire approvals even during absence. When nobody can approve, park only affected work. Example digest for day 12: 11 tasks accepted, four reviews, three recoveries, $12.40 today, 64% verified and one production approval outstanding. Include the unresolved risk, next step and direct link.

### Daily briefing

![A digest highlights accepted work, recoveries, spend and the single outstanding release approval.](visuals/digest.svg)

**Illustration** · A digest highlights accepted work, recoveries, spend and the single outstanding release approval.

## Eight additional capabilities

| ID | Feature | Behavior and acceptance fixture |
|---|---|---|
| X1 | Parallel Solution Exploration | Bound candidates, workers and spend upfront. Use isolated worktrees with the same input and gates. Independently evaluate, promote one compatible winner and clean up losing branches. Prove losers cannot publish or exhaust review funds |
| X2 | Project Time Machine | Reconstruct plan, code, cost, approvals and evidence at a selected cursor. Fork a scoped workspace or request a verified restore. Keep real charges, current grants and external history intact. Reject stale approvals and surface missing artifacts |
| X3 | What-If Simulation | Compare staffing, deadline, model and budget scenarios against a frozen snapshot with explicit assumptions and uncertainty. Show changes to cost, finish range and risk. Verify no production reservation, assignment or mutation |
| X4 | Shadow Supervisor | Sample high-impact decisions under a separate read-only identity, privacy filter and review budget. Record disagreements for authorized review. Verify it cannot dispatch, approve or modify the active plan |
| X5 | Goal Drift Detection | Compare changed scope, work and spend against the pinned mission. Flag unrequested features and repeated low-value work, isolate the deviation and propose a correction. Verify it cannot rewrite success criteria |
| X6 | Deadline Recovery | Recompute critical path and slack, reallocate authorized capacity and parallelize independent tasks. Show optional deferrals for approval. Preserve mandatory QA and report an infeasible deadline honestly |
| X7 | Opportunistic Execution | Use opt-in idle devices and cheaper windows subject to owner schedules, energy, temperature, privacy and quotas. On user return or revocation yield safely, fence and resume elsewhere if eligible |
| X8 | Project Replay | Replay recorded events, timers, decisions and model outputs in an isolated test namespace. Compare a candidate policy against historical outcomes with effects stubbed. Prove zero real network writes, notifications, charges or live dispatch |

```mermaid
flowchart TD
    History["Authorized history"] -.-> Snapshot["Read-only snapshot"]
    Snapshot -.-> Time["X2 Inspect or fork"]
    Snapshot -.-> Sim["X3 Compare scenarios"]
    Snapshot -.-> Replay["X8 Replay with stubbed effects"]
    Live["Live decisions"] -.-> Shadow["X4 Independent sample"]
    Live -.-> Drift["X5 Scope comparison"]
    Shadow -.-> Review["Review proposals under mission policy"]
    Drift -.-> Review
    Sim -.-> Review
    Review -.->|Approved plan| Deadline["X6 Replan critical path"]
    Deadline -.-> Parallel["X1 Bounded candidates"]
    Deadline -.-> Idle["X7 Opt-in idle capacity"]
    classDef default stroke-dasharray: 4 3
```

Keep historical reconstruction, hypothetical forecasting and deterministic replay distinct. Recorded model outputs make replay reproducible. A fresh model evaluation is a separately authorized, bounded experiment and cannot overwrite history.
