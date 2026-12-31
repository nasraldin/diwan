# Project execution profiles and operations

[Quality target](quality-operations.md) · Apply six quality profiles subject to evidence floors and authority.

[ADR-0049](../adr/0049-projects.md) · [Project lab](visuals/README.md#try-the-project-examples) · [Registry](project-registry.md)

## Six project profiles

| Profile | Builders | Reviewers | Candidates | Ready per worker | Merge policy |
|---|---:|---:|---:|---:|---|
| Personal | 2 | 1 | 1 | 2 | Manual by default |
| Balanced | 5 | 1 | 2 | 3 | Policy-based |
| Parallel | 16 | 2 | 4 | 5 | Policy-based |
| Quality First | 4 | 2 | 1 | 3 | Strict gates |
| Governed | 8 | 2 | 2 | 3 | Organization policy |
| Autonomous | 8 | 1 | 3 | 5 | Delegated authority |

Use **Balanced** by default. Personal supports individual development. Parallel favors independent tasks. Quality First and Governed suit sensitive changes and formal oversight. Autonomous supports long missions. Governed is independent of commercial edition. Keep execution profile separate from installation, performance, session settings and autonomy. Default workflow remains Scrumban.

Numbers are initial tuning targets. Builders and speculative candidates are ceilings. Reviewer counts are planned independent coverage subject to stricter gates. If capacity is lower, schedule review later or sequentially. Never reduce required coverage. Ready per worker guides replenishment within board WIP. Enforce the tightest mission, project, device, provider and policy limits. A profile never grants authority.

## Twelve features

| ID | Feature | Acceptance exercise |
|---|---|---|
| PM-X1 | AI Project Planner | Turn a brief into requirements, roadmap, architecture proposals, milestones, tasks, dependency graph and cost and time ranges. Review scope before dispatch. |
| PM-X2 | Autonomous Backlog Management | Detect gaps, repeated failures and duplicates. Keep proposals outside approved scope until authorized. |
| PM-X3 | Predictive Conflict Detection | Predict overlapping symbols, refresh after edits and replan affected work. |
| PM-X4 | Smart Worktree Pool | Prepare likely demand within caps, then release idle resources without crossing trust boundaries. |
| PM-X5 | Parallel Solution Exploration | Run bounded independent candidates from one base and promote one verified winner. |
| PM-X6 | Automatic PR Repair | Diagnose CI, preserve failures, repair and retest under original retry limits without weakening gates. |
| PM-X7 | Intelligent Merge Queue | Isolate failed combinations and requalify affected successors. |
| PM-X8 | Project Time Machine | Reconstruct authorized tasks, agents, code, decisions, costs, issues and releases at a watermark. Fork a private experiment without replaying effects. |
| PM-X9 | Cross-Repository Change Sets | Halt dependent steps after partial success and reconcile each receipt. |
| PM-X10 | Automated Documentation Synchronization | For a CLI change review README, user guide, API and architecture docs, AGENTS.md, examples, website, tests and changelog. Verify links and affected examples on the same PR. |
| PM-X11 | Project Health & Delivery Forecast | Show verified progress, uncertainty, critical blockers and risk of missing the deadline. |
| PM-X12 | Continuous Project Maintenance | Under explicit monthly authority, open bounded repair tasks and PRs. Disable future dispatch on withdrawal. |

Reuse the supervisor’s [parallel exploration](continuity.md) and the [session handoff](session-operations.md). Enforce one parent budget across all candidates. Use identical inputs, fixtures and evaluation gates. Exclude failed solutions first. Normalize higher-is-better performance, quality, memory and cost efficiency. Record raw evidence and approved weights. Do not automatically change objectives to select a preferred candidate. Retain losing evidence and verify safe cleanup.

| Example ranking | Speed | Quality | Memory | Cost |
|---|---:|---:|---:|---:|
| Balanced | 30% | 35% | 20% | 15% |
| Speed | 60% | 20% | 15% | 5% |
| Quality | 15% | 65% | 15% | 5% |
| Cost | 10% | 20% | 20% | 50% |

![Illustrative day 12 forecast](visuals/pm-forecast.svg)

Posta day 12 has 128 of 200 equally weighted tasks verified, $156 of $300 spent, three blocked tasks, 91% first-pass QA and twelve repaired conflicts. A day 20–23 estimate crosses day 21. Show deadline risk. Recompute using observed throughput by task class, critical path, outstanding dependencies, reviewer capacity, retries and cost. Publish sample size and assumptions. With insufficient history show unknown instead of fabricated precision.

Maintenance covers dependency updates, security advisories, CI failures, performance regressions, memory leaks, deprecated APIs, broken documentation, flaky tests, unused code, architecture drift, open issues and technical debt. Set a schedule, scope, monthly spend cap, stop conditions, approval rules and escalation owner. Deduplicate findings. No automatic release authority follows from maintenance.

## Target CLI

Proposed commands under the public `diwan` executable. See the [beta guide](../user-guide/README.md#command-line) for shipped behavior. Require explicit server, organization, project and repository context for automation and sensitive operations. Resolve ambiguous task, worktree or PR IDs before acting. Provide JSON results, stable errors, non-interactive refusal, idempotency and dry-run plans for destructive operations. Apply the same authority and audit as the UI.

```bash
diwan project list
diwan project create posta
diwan project inspect posta
diwan project health posta
diwan project plan posta

diwan task list --project posta
diwan task show POS-142
diwan task assign POS-142 --agent atlas
diwan task dependencies POS-142
diwan task evidence POS-142
diwan task retry POS-142

diwan board show --project posta
diwan board backlog --project posta
diwan board blocked --project posta

diwan repo list
diwan repo status posta-core
diwan repo sync posta-core

diwan worktree list
diwan worktree inspect POS-142
diwan worktree checkpoint POS-142
diwan worktree cleanup --dry-run

diwan pr list
diwan pr inspect 184
diwan pr review 184
diwan pr checks 184

diwan merge queue
diwan merge inspect 184
diwan project benchmark posta
```
