# Agent identity, capabilities and runtime

[Workflow automation](workflow-runtime.md) · Release workers on durable waits and pin running versions.

[Interaction Engine](interaction-continuity.md) · Fence old input and reconcile pending effects before resuming.

[Environment target](environments.md) · Resolve the boundary for each operation. A worktree cannot provide OS isolation.

[Project target](project-worktrees.md) · Protect the personal checkout and isolate each writing attempt.

[Session target](sessions.md) · Separate logical session, provider run, runner attempt and device attachment.

[Identity target](../diwan/identity-sharing.md) · Keep owner, scoped binding and execution identity distinct. Sharing never transfers ownership.

[Recovery target](../diwan/recovery-continuity.md) · Fence obsolete writers and reconcile uncertain effects before replay.

[Reliability target](../diwan/observability.md) · Keep lifecycle, liveness, readiness and trust separate. Assign one restart owner per component.

[Communication target](../diwan/communication.md) · Use local IPC or an authorized remote service. Enroll runners outbound and fence leadership on failover.

[Extension contract](tooling.md) · Filter discovery before loading schemas and reauthorize effects after delegation.

[Balanced starts model selection. Fixed waits and Local Only binds every route.](ai-routing.md) · ADR-0040

[Resource contract](resource-lifecycle.md) · Account for the full process tree and release idle execution state independently of identity.

**[Security target](../diwan/security.md).** Identity survives an eligible move. Temporary authorization and personal credentials do not travel.

**[Supervision target](../diwan/controls.md).** Charge every attempt to the same mission ledger. A new model or replacement worker does not inherit approvals or independent reviewer status.

[Diwan](README.md) · FR-122 · Proposed runtime contract under ADR-0033

## Identity and ownership

| Record | Lifetime and invariant |
|---|---|
| Agent | Permanent ID, owner, tenant, role, supervisor and lifecycle. Never reuse the ID. A personal agent may disappear while project work survives. |
| Profile revision | Versioned responsibilities, language, style, skills, instructions and autonomy defaults. Pin the revision per attempt. Record every change. |
| Memory binding | Scoped references to approved experience. Resolve again on each use. |
| Capability grant | Expiring intersection of declared, discovered, verified and allowed features. |
| Model | Inference provider, model ID, region and limits. Replaceable independently of identity. |
| Runtime | Native loop or external CLI, SDK or remote adapter. May support only coarse-grained checkpoints. |
| Environment | Device, OS, architecture, sandbox, workspace and provisioned tools. |
| Execution | Logical task and run, immutable attempts, current step, budget and [checkpoint](transfer.md). |

A migration keeps the agent, task and logical run. Reassignment keeps the task, records the predecessor, creates a run for the successor and never impersonates the previous agent. Record external provider IDs on each attempt for audit. Drain or reconcile active beta runs before [cutover](cutover.md). Reject unsupported run state and preserve the source for offline recovery.

Keep independent state machines. A registered agent can be ready, dormant, draining or archived. A task can be queued, active, waiting, blocked, completed or cancelled. An attempt can start, run, pause, checkpoint, recover, transfer, finish, fail or be fenced. Provider outages and runner connectivity have separate health. One blocked attempt does not freeze the agent's inbox. Dormant agents retain metadata without a live process.

## Adapter contract

Expose discover, probe, start, stream, request approval, interrupt, snapshot, resume, reconcile, cancel and dispose. Return unsupported explicitly. Report ordered events, usage provenance, finish reason and errors. Test compatible session restore on a fresh process. A CLI without controlled approval or isolation is ineligible for unattended effects. Python and Node tools can run as isolated workers. Support Claude Code, Codex, Gemini CLI, direct provider APIs, local models, remote agents, MCP and custom adapters through this boundary. Container and VM describe placement, independent of model.

Native Rust execution loads a scoped context, requests the next action, validates structured outputs, authorizes tools, records intent, invokes and verifies, then advances or stops. Bound iterations, time, messages and costs. Never treat model output as policy. Share bounded Tokio capacity, cache immutable profiles, reclaim idle children and limit per-agent resources. Account for child processes separately.

## Match first, rank second

Probe eight groups with expiry and evidence. Intelligence covers context, vision and reasoning. Engineering covers skills and languages. Execution covers shells and SDKs. Infrastructure covers container and deployment tools. Platform covers OS, ABI and toolchains. Hardware covers CPU, RAM, GPU and storage. Integration covers connectors. Authorization covers allowed actions. Re-probe on version or policy change. An iOS build must wait for a compatible Mac even when Linux is idle.

Reject ineligible placements before scoring, including region, licensing, account sharing, required isolation, cost ceiling and review independence. Suggested starting weights are skill fit 30, prior success 20, speed 15, capacity 15, cost 10 and context familiarity 10. Normalize available measures, distinguish missing from failed, retain the policy version and explain the decision. Separate agent, model, runtime, device, skill and combination results to avoid penalizing an agent for a device crash.

## Routing and continuity

Fixed, automatic, fastest, quality, economy, balanced, local-first, privacy-first and custom modes all obey hard privacy constraints. Fixed must wait if unavailable. Switch models within a provider, change providers, switch runtimes or move devices independently. Prefer a compatible native session when allowed. Otherwise reconstruct from Diwan state. Planning, implementation, tests, independent review and documentation can each use a different eligible model.

Switch on user intervention, phase change, quotas, incompatible tools, repeated failures, latency, context exhaustion or budget pressure. Interrupt at a safe boundary, charge spent usage, cap switch count and apply cooldowns. Reserve cost for unknown usage. A new model may behave differently. Recheck evidence and acceptance criteria.

## Extensions included in the review

| Feature | Required guard |
|---|---|
| Clone or fork a permanent, specialist, reviewer or supervisor profile | Fresh ID, explicit knowledge export, no inherited grants or credentials |
| Parallel exploration with temporary subagents | Separate worktrees, shared budget, benchmark and independent quality gates before selection |
| Time travel | Branch from a checkpoint. External effects remain in the journal. |
| Shadow comparison | Authorized sample, isolated read-only replay, no duplicate writes or external notifications |
| Self-assessment | Requests for expertise, compute or context are checked by policy and telemetry |
| Portable agent package | Versioned manifest, profile, instructions, skills, allowed memory, requirements, policy hints and benchmark history. Validate compatibility, authorship and content before import. Regrant access locally. |

System agents perform narrowly scoped maintenance. Expire temporary identities after evidence capture. Never promote temporary access by cloning.
