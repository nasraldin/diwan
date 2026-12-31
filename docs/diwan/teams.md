# Supervisors, delegated work and recovery

[Workflow automation](workflow-authority.md) · Separate workflow rights from business effects.

[Interaction Engine](interaction-authority.md) · Separate control, viewing and business authority.

[Infrastructure operations](infrastructure-authority.md) · Recheck the exact operation and reconcile unknown effects before delegation.

[Project delivery](devops-authority.md) · Retain locked production Ask and separate approval for bounded recovery.

[Quality target](quality.md) · Preserve independent verification across transfers, authorship changes and reviewer assignments.

[Environment target](environment-providers.md) · Marsa is optional. Verify provider controls, device consent and scoped placement.

[Project target](project-worktrees.md) · Protect the personal checkout and isolate each writing attempt.

[Session target](session-terminal.md) · Require independent terminal grants. A shared agent grants no shell access.

[Workspace target](ui-operations.md) · Preserve independent style preferences across devices, memberships and installation presets.

[Identity target](../diwan/identity-sharing.md) · Keep owner, scoped binding and execution identity distinct. Sharing never transfers ownership.

[Reliability target](../diwan/self-healing.md) · Protect state, preserve unrelated work and verify progress before closing a recovery.

[Communication target](../diwan/network-recovery.md) · Reconcile effects before retry, check authority on delegation and reject late generations.

[Extension contract](tooling.md) · Filter discovery before loading schemas and reauthorize effects after delegation.

[Share capabilities without sharing personal subscriptions](ai-providers.md) · ADR-0040

[Offline grants and withdrawal](synchronization.md) · ADR-0039

[Resource contract](resources.md) · Device owners can lower available capacity while team work is running.

**[Security target](../diwan/security.md).** Apply device vetoes locally and centrally. A scope change needs a fresh capability.

[Diwan](README.md) · FR-121 · Target

## Share capabilities, keep control

A member enrolls a device, reviews detected tools and explicitly shares selected capabilities. Discovery alone grants nothing. Bind each grant to its owner, tenant, allowed projects and supervisors, tool profile, file roots, permitted actions, network destinations, schedule, unattended flag, expiry and maximum concurrency, CPU, RAM, GPU, token and spend limits. Allow immediate withdrawal from the device or authority. Show pending work, last use, usage and an emergency stop.

Use separate sessions, configuration roots, credentials and worktrees for each trust domain. Require OS enforcement, sandboxing or a dedicated machine when a CLI reads ambient configuration. Deny sharing when isolation cannot be established. A personal subscription requires provider permission for the intended use. A sandbox needs its own authorized inference source. No personal key travels with a job.

The scheduler intersects installation role, tenant, project, delegator, agent, task, device, runtime and provider restrictions. Runners recheck before each effect. A missing grant denies. Retain Off, Ask, Notify and Auto per action. A human, supervised or autonomous operating mode supplies defaults within these limits. Notify still requires authority. Approval binds the actor, operation, input digest, scope and expiry. A changed command or destination invalidates it. Silence never means consent.

## Who manages work

Preserve [installation roles](../adr/0032-member-roles.md). Assign supervisors per team, project or workflow with a recorded substitute. Humans can select the assignee and intervene. AI supervisors propose decisions within policy. Both submit changes through the [same record writers](review-ownership.md#record-writers). Use the [hybrid supervisor](supervision.md) by default with Balanced automation. Explicit Autopilot still enforces every mandatory restriction. A portfolio lead can delegate to engineering, QA and operations leads. Children inherit ceilings, deadlines and escalation paths. Reject cycles and reserve shared cost before fan-out.

1. Turn the request into acceptance criteria, a dependency DAG, owners, milestones and evidence requirements. Expose ambiguity early. Keep independent branches runnable.
2. The scheduler matches [eligible capacity](runtime.md), verifies the budget reservation and commits the assignment and lease. Present a board, task timeline, live output, projected cost and an explanation of the choice.
3. Track progress and blockers. Allow authorized pause, cancel, redirect, reassignment, manual takeover and return to automation through the same fenced protocol.
4. Collect commits, artifacts, tests and independent review. Reopen failed criteria. A completion claim alone never passes a gate. Report unresolved work and actual consumption.

Agents have scoped inboxes, task discussions and team channels. Support ask, consult, delegate, collaborate, review and handoff. Route messages by project and task with sender, recipient, correlation ID, TTL, reply depth and scoped artifact references. Validate recipient access at delivery. Deduplicate retries and bound message count, recursion, cost and concurrent children. Messages cannot grant authority. A QA agent can file a bug, request a backend fix and continue unrelated tests.

## Health and autonomous recovery

| Signal | Diagnosis | Permitted response |
|---|---|---|
| Device heartbeat lost or resource pressure | Check lease and last sync, disk, RAM, GPU | Grace period, shed low priority work, fence and restore |
| Runner alive, child silent | Check process, tool deadlines, pending input and progress age | Obtain structured blocker, interrupt at a safe boundary or restart |
| Permission prompt | Distinguish missing authority from interactive tool confirmation | Relay an exact pre-authorized approval or use a permitted alternative. Escalate mandatory human decisions. |
| Provider stalled, quota exhausted or auth expired | Classify timeout, rate limit and account eligibility | Backoff with jitter, circuit breaker, eligible reroute or request reauthentication |
| No meaningful progress | Compare milestones, repeated failures, test results, context pressure and tool loops | Compact context, request help, change approach or transfer |
| Dependency deadlock or reviewer unavailable | Trace blocked edges, cycle and review independence | Replan, substitute eligible reviewer, keep independent branches moving |
| Supervisor unavailable | Check persisted plan, budget and leadership epoch | Replacement supervisor resumes. Deterministic scheduling continues within approved bounds. |

Timeouts depend on task class. A long build emitting progress differs from an unanswered permission prompt. Preserve a diagnostic reason, retry allowance, elapsed time and next action. Try a bounded local repair, another eligible tool on the same device, another runner, then provision an isolated container, microVM, VM or dedicated machine. Permit policy to reorder by latency, privacy and cost. Provision, validate, execute, collect evidence, scrub and release. Bound warm pools. Stop retrying on exhausted budget, unsafe uncertainty or missing mandatory authorization. Notify the responsible person with a direct path to the blocked action.

**Acceptance scenario.** Simulate a member away from their keyboard, a blocked tool and a second independent task. Verify no prompt is blindly accepted, other work advances, the intervention is audited, a permitted replacement finishes when possible and the protected action waits when required.
