# 05 · Agentic Scrumban workflow

[Workflow automation](diwan/workflow-runtime.md) · Preserve checkpoints and typed signals.

[Interaction Engine](diwan/interaction-continuity.md) · Verify the outcome independently.

[Infrastructure Engine](diwan/infrastructure-benchmarks.md) · Require separate fleet qualification.

[Delivery Engine](diwan/devops-pipelines.md) · Record technical verification and release acceptance separately.

[Quality Engine](diwan/quality-review.md) · Require current independent evidence before accepting code.

[Project architecture](diwan/projects.md) · The default columns project internal workflow states. Apply integration gates to code and equivalent evidence to other deliverables.

Apply [supervisor authority](diwan/teams.md) to every board transition. A blocked attempt pauses only dependent work. Preserve review independence when changing models and keep board events linked to the logical run and its attempts.

Diwan's way of working combines:

- **Kanban** — continuous flow, visible columns, WIP limits;
- **Scrum** — periodic planning, prioritisation and retrospectives, *without* mandatory sprints;
- **XP** — tests first where it fits, continuous integration, automated tests, code review on every change;
- **Human gates** — architecture, security-sensitive changes and production releases need you.

## 1. Board columns

| # | Column | Arabic | Entry rule | Exit rule | Default WIP |
|---|---|---|---|---|---|
| 1 | **Backlog** | المهام المؤجلة | Anything captured | Meets Definition of Ready | ∞ |
| 2 | **Ready** | جاهزة | DoR met, dependencies known | Dispatcher starts a run | 10 |
| 3 | **In Progress** | قيد التنفيذ | Authorized attempt started | PR or artifact submitted with passing local checks | per provider concurrency |
| 4 | **Review** | المراجعة | PR or artifact open | Review agent approves (0 blocking comments) | 4 |
| 5 | **QA** | ضمان الجودة | Review passed | Required checks pass and every criterion has evidence | 4 |
| 6 | **Awaiting You** | بانتظارك | A gate resolves to **Ask** | Resume gated step on approval or return for replanning | — |
| 7 | **Done** | مكتملة | Verified integration or accepted non-code delivery | — | — |

Boards read **right-to-left in Arabic**: Backlog is the rightmost column.

## 2. Definition of Ready (DoR)

A work item can enter **Ready** only when:

1. Title states the outcome, not the activity.
2. Acceptance criteria exist (2–7 checkable statements).
3. Dependencies are linked (or explicitly "none").
4. Size is **S** or **M** (L must be split; the Planner proposes a split).
5. Labels that affect policy are set (`security`, `infra`, `migration`, `docs`…).
6. It belongs to a project with an eligible execution profile and all resources required for this delivery type.

The board shows a DoR checklist on items that fail it; "Plan this" asks the Planner to fix the gaps.

## 3. Definition of Done (DoD)

QA checks the following evidence. For non-code delivery, use the exact versioned artifact, independent acceptance record and applicable checks. Only policy can mark code-specific gates inapplicable. The integration receipt or accepted artifact is required before closing the task.

- [ ] Current [quality gates](diwan/project-integration.md) pass on the exact code candidate or applicable non-code artifact.
- [ ] Review agent approved; no unresolved blocking comments.
- [ ] Every acceptance criterion has evidence (test name, CI log line, screenshot, or explicit manual check by you).
- [ ] No secrets detected (secret scan step).
- [ ] Diff within project limits (default ≤ 800 changed lines; larger requires approval).
- [ ] `HANDOFF.md` updated and docs touched if public behaviour changed.
- [ ] Gate decisions recorded (who, when, which device).

## 4. Roles in the flow

| Stage | Default agent role | Provider rule | Output |
|---|---|---|---|
| Planning | **Planner** | Any; prefers strongest reasoning model available | Proposed child items (JSON, validated) |
| Implementation | **Builder** | Fallback chain of the profile | Branch, commits and PR or scoped artifact |
| Review | **Reviewer** | **Must differ from the Builder's provider** when possible | PR review comments, approve/request changes |
| Security review | **Security** | Triggered by labels/paths/policy | Findings on PR; blocks on high severity |
| Architecture review | **Architect** | Triggered by labels/paths (e.g. new service, schema) | ADR draft or approval |
| QA | **QA** | Any | Criteria → evidence table, CI result |
| Docs | **Docs** | When public behaviour changes | Doc updates on the same PR |
| Supervision | **Manager** | On demand | Daily catch-up, triage, re-plan proposals |
| Decisions | **You** | — | Approvals, answers, priorities |

## 5. Who picks the next task?

**The dispatcher assigns; agents never self-select.** For each project, in order:

1. Collect Ready items whose dependencies are Done.
2. Use [eligible-work ranking](diwan/projects.md#scheduling) with P0 first and age, size and stable ID as deterministic tie-breakers.
3. For each item, pick the profile: pinned profile → project default for the role.
4. For provider work, pick an active eligible account under budget and concurrency limits.
5. Pick a runner that is online, has authorized inputs and the required adapter.
6. Check `agent.run.start` policy (Auto/Notify/Ask/Off).
7. Recheck authority and reserve WIP, resources, budget and leases atomically. Reload on a competing claim.

This keeps work predictable, coordinates [overlapping edits](diwan/project-conflicts.md), and makes every assignment explainable ("why did Codex get this?" is answered in the task's Activity).

## 6. Ceremonies (automated, never mandatory)

| Ceremony | When | What happens | Output |
|---|---|---|---|
| **Catch-up** | When you open Home after ≥ 4 h away, and 08:00 daily | Manager summarises since last look | "Since you last looked" card + optional email digest |
| **Planning** | On demand ("Plan this") or weekly on Sunday 09:00 | Planner proposes next items, splits, priorities | Proposal you accept/edit |
| **Replenish** | When Ready < 3 items | Notification: "Ready is running low" | — |
| **Retro** | Weekly | Throughput, lead time, failures by cause, cost per task, provider performance | Retro report + suggested policy changes (as proposals) |

## 7. Failure handling

These examples are configurable local thresholds under [task-wide recovery limits](diwan/continuity.md). Classify the blocker and reconcile effects before retry. A stricter limit wins. Retrying or changing agent never resets the global allowance.

| Situation | Automatic response | When you are involved |
|---|---|---|
| Tests fail in QA | Back to In Progress with failure summary; Builder retries (max 2) | After retries exhausted → **Failed** + Needs you |
| Review requests changes | Builder addresses comments (max 3 rounds) | After 3 rounds → Needs you |
| Provider limit | Checkpoint + fallback per policy | If policy is Ask, or no provider left |
| Progress deadline missed for this task class | Inspect tool input, evidence deltas and receipts. Follow the recovery ladder | No safe eligible alternative |
| Conflicting changes with main | Preserve both revisions, classify impact and repair under policy. Rebase only when authorized | If conflicts touch gated paths |

## 8. Metrics shown in Usage / Retro

Lead time (Ready → Done), cycle time per column, throughput/week, first-pass QA rate, review rounds per PR, cost per task, cost per provider, handoffs per task, human interventions per task (goal: trending down).

## 9. Team planning and sprints

Community work management includes optional sprints as well as the continuous Scrumban board (FR-75). A team can group and review work in a sprint without forcing the dispatcher into a timebox. Readiness, dependencies, capacity and policies still determine execution.

Sprint completion must not mark unfinished tasks Done, erase evidence or reset their run history. Apply [planning permissions and explicit carry-over](diwan/projects.md#workflow-and-board-projections). Enterprise portfolio views may aggregate project plans; ordinary boards, epics, tasks, sprints and dependencies stay Community.

## Extended engineering work

The native board keeps its seven current columns. Epics/stories/tasks/bugs, iterations, WIP limits, dependencies and readiness remain the work-management foundation. QA plans/cases/runs/defects link to requirements and work items rather than overloading agent run status. Reject dependency cycles and concurrent exclusive claims.

Imported work retains human ownership, hierarchy and custom fields. Missing acceptance criteria, blocked dependencies or excluded permissions prevent automatic assignment. External workflow transitions follow explicit [field/status mappings](platform/connector-sync-and-migration.md); implementation verification, QA, release, deployment and business acceptance are different events.
