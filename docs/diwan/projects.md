# Project management and task boards

[Project delivery](devops.md) · Separate project stages from build sandboxes and installation of Diwan.

[Quality target](quality.md) · Preserve independent verification across transfers, authorship changes and reviewer assignments.

[Environment target](environment-provisioning.md) · Use reviewed locks, separate writable roots and trust-scoped caches.

[ADR-0049](../adr/0049-projects.md) · [Interactive examples](visuals/README.md#try-the-project-examples) · [48 views](project-registry.md) · [Delivery evidence](project-benchmarks.md)

Nasr delegates Posta 1.0 for 21 days with a $300 ceiling and at most eight concurrent agents. Permit safe merges under policy. Require human authorization for production. Inspect existing repositories, decisions and documentation, identify gaps and propose epics, features, tasks and dependencies. Reserve capacity for review within the cap. A plan with eight builders must release seats before starting reviewers. Show blocked work, remaining funds and delivery uncertainty. Deliver an evidence-linked report and updated documentation.

![From objective to verified integration](visuals/pm-team.svg)

## Project model

Use one Rust domain for software, DevOps and infrastructure, research, documentation, marketing, business operations and personal work. Keep hierarchy optional. A personal project can start with a single task. A project has zero or more repository bindings, an optional primary, a scoped owner, workflow revision, profile and budget. A portfolio coordinates capacity without disclosing unrelated tenant data.

![Optional project hierarchy](visuals/pm-hierarchy.svg)

| Work item type | Outcome |
|---|---|
| Objective | Measurable strategic result |
| Initiative | Coordinated work across projects |
| Milestone | Dated delivery checkpoint |
| Epic | Related features |
| Feature | Complete capability |
| Story | User need |
| Task | Verifiable unit of work |
| Subtask | Bounded portion with owner and evidence |
| Bug | Reproduction and regression proof |
| Incident | Containment and verified recovery |
| Spike | Time-boxed experiment and findings |
| Technical Debt | Identified defect with repair owner and exit test |
| Security Finding | Restricted finding and independent verification |
| Improvement | Measured before and after |
| Decision | Accepted rationale and supersession |
| Release | Pinned deliverables and release evidence |

Register additional types by schema, scope, version, required fields, allowed transitions and fixtures. Validate migrations on existing work. Keep task identity stable across reassignment, model, device, branch, worktree, run and PR changes. Preserve budget and retry history through handoff.

## Task specification

![POS-142 acceptance and execution](visuals/pm-task.svg)

| Group | Required contract or Posta example |
|---|---|
| Identity | Tenant, project, stable ID, display key POS-142 and revision |
| Objective | Refresh an expired OAuth token exactly once under concurrent demand |
| Scope | Allowed modules and paths, excluded secrets and protected targets |
| Context | Authorized conversations, knowledge and accepted decisions |
| Acceptance | Refresh, provider errors, race protection, integration tests and security review |
| Dependencies | POS-130 complete, POS-158 waits on verified output |
| Assignment | Owner, eligible capabilities, Atlas and independent reviewer |
| Execution | Runner 03, attempt, workspace, branch and fenced lease |
| Budget | $3.42 spent of $10, deadline and resource limits |
| Security | Risk, required permissions, policy revision and vetoes |
| Quality | Required checks, tests, reviews and evidence freshness |
| Recovery | Checkpoint, wake condition, retry and reconciliation limits |
| Evidence | Three of five criteria verified at implementation time |
| History | Ordered plan, assignment, intervention and execution events |
| Delivery | Change set, PR 184, tested candidate, merge receipt and release |

The later [review example](project-integration.md) has four verified criteria. A checked box alone cannot prove delivery. Preserve original criteria and version any scope amendment.

## Workflow and board projections

Use [Scrumban readiness, WIP and completion rules](../05-agentic-scrumban.md). The seven default columns remain a presentation of internal states. Ready includes reserved assignments before start. In Progress includes repair work. Review and QA expose their gates. QA also shows ready-to-merge, queued and integrated work awaiting final evidence. Awaiting You overlays any human gate and returns to the suspended step. Done requires verified completion. Record a declined item as a distinct disposition and exclude it from delivered counts.

```mermaid
flowchart TD
    Backlog --> Ready --> Assigned --> Work["In Progress"]
    Work --> Review --> QA --> ReadyMerge["Ready to Merge"]
    Work --> Blocked --> Work
    Review --> Changes["Changes Requested"]
    QA --> Changes
    Changes --> Work
    ReadyMerge --> Approval["Awaiting Approval"]
    Approval --> Queue["Merge Queue"]
    ReadyMerge --> Queue
    Queue --> Failed["Integration Failed"]
    Failed --> Work
    Queue --> Integrated --> Done
    QA -->|Verified non-code delivery| Done
```

Evaluate required approvals before each effect, including non-code delivery. A denial returns to replanning or an explicit closure. Paused, Deferred, Waiting for Resources and Waiting for Dependencies retain a resume target. Failed requires a recorded cause. Cancelled and Duplicate close with disposition and links. Reopened creates a new evidence cycle. Archived preserves authorized history. Validate every transition with current actor, expected revision, state, evidence, WIP reservation and idempotency key. Commit the event, state and outbox atomically. Reject stale moves and reload the affected projection.

| View | Use |
|---|---|
| Kanban | Stage and WIP |
| Table | Paged bulk operations |
| List | Compact table density |
| Timeline | Plan over time |
| Gantt | Schedule and prerequisites |
| Calendar | Due dates and time zones |
| Dependency Graph | Bounded neighborhoods and cycles |
| Agent Workload | Assignments and available capacity |
| Sprint Board | Sprint scope and carry-over |
| Roadmap | Milestones and objectives |
| Matrix | Urgency versus importance |
| Portfolio | Permitted cross-project summaries |

Views share query, command and permission contracts across Majlis, Rukn, Studio, Marsad and user layouts. Preserve filters, selection, keyboard access and scroll anchors. Mirror column order in Arabic. Virtualize rows and graph neighborhoods. Suspend hidden views and apply deltas by revision.

Support **Scrumban** by default, Kanban, Scrum, Continuous Delivery, Milestone Driven, Research Driven, Personal Tasks and Custom Workflow. An agent may propose a versioned workflow. Preview mappings for in-flight tasks, simulate dead ends and protected gates, then apply under authorized change control with rollback. A customized transition cannot bypass mandatory evidence.

Planning permission controls sprint scope, dates, goal and capacity. Capture the initial baseline and record additions and removals. On close preserve unfinished task IDs, spend, attempts and evidence. Carry forward explicitly or return to backlog. Never reset work or inflate velocity. Report lead time, stage time, throughput, first-pass QA, review rounds, handoffs, failure causes, interventions and cost per accepted result.

## Scheduling

![Parallel implementation after contract approval](visuals/pm-dag.svg)

```mermaid
flowchart TB
    Contract["Accepted API contract"] --> Backend
    Contract --> Frontend
    Contract --> Tests
    Backend --> Join["Integration tests"]
    Frontend --> Join
    Tests --> Join
    Join --> Security["Security review"]
    Join --> Performance
    Security --> Release["Release candidate"]
    Performance --> Release
```

Normalize Blocks, Depends On and Must Run Before to prerequisite edges. Requires Approval, Requires Artifact and Requires Environment bind explicit predicates. Parent / Child expresses containment. Related To, Duplicate Of, Conflicts With, Supersedes and Can Run In Parallel are descriptive or coordination links. A parallel hint never defeats a prerequisite. Reject cyclic ordering and containment edits transactionally, return the cycle path and validate concurrent graph edits against the current revision. Invalidate descendants when required evidence changes.

Keep the operational DAG in SQLite or PostgreSQL. Update ready indexes incrementally. Use Neo4j for advanced relationship analysis when available. Scheduling remains operational without graph startup. The dispatcher first filters by scope, capability, authority, device veto, availability, WIP, dependency evidence, risk, resources and budget. Rank eligible assignments by business priority, critical path, deadline, dependencies unlocked, capability fit, historical quality, failure rate, cost, capacity, expected finish, conflict probability and waiting time. Record the ranking inputs and version. Use aging and stable IDs for ties. Recheck and reserve atomically. A competing dispatcher must reload after losing the claim.

Continue with [Git and synchronization](project-git.md), [worktrees](project-worktrees.md), [impact](project-conflicts.md), [quality and integration](project-integration.md) and [operations](project-operations.md).
