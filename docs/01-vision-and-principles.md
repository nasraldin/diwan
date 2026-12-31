# 01 · Vision & principles

[Resource ownership and device autonomy](diwan/resources.md) · ADR-0038

[Long-running missions](diwan/supervision.md) preserve the owner’s goal, bounded spending and independent verification when people, agents or devices change.

## Vision

Diwan keeps project work independent of any one person, device, model or interface. Start privately, share selected capabilities and keep verified knowledge with the project. Each person can choose or generate a complete workspace layout. [Current architecture](diwan/README.md)

> Give developers and teams a complete AI software engineering platform they can run themselves: plan the work, delegate to agents, understand the code, test the result and deliver it with evidence.

A *diwan* (ديوان) was the office where the work of the state was recorded, assigned and decided. Diwan does the same for AI coding agents: work is registered on a board, assigned to the right agent, tracked to completion, and brought to you for the decisions that matter.

## Who it is for

Diwan Community serves individual developers, startups, open-source teams and organisations that want to run their own engineering platform. A person should be able to start on one machine and later collaborate across local and remote nodes without buying a different edition.

Diwan Enterprise serves organisations that need central identity, governance, compliance, fleet administration and supported operations. It builds on Community rather than reserving essential engineering tools for paying customers. The [edition boundary](23-editions-and-commercial-boundary.md) defines that commitment.

The current code still has one owner per server. Team access, shared project authority and the broader engineering tools are planned; changing the vision does not change that implementation. See the [implementation snapshot](15-roadmap-and-tasks.md#current-implementation-snapshot).

## Product commitments

- **A complete Community product.** Agents, autonomy, isolation, project management, collaboration, code intelligence, Database Studio, QA, delivery, integrations, sync and migration stay open source.
- **Own your installation.** Both editions support local, on-premises and air-gapped deployment. No mandatory Diwan cloud, hosted orchestration, telemetry or paid infrastructure tier.
- **Bring your own intelligence.** Discover installed agents and connect the user's chosen providers. Support local models for offline AI; deterministic setup and controls work without a model. Model judgement does not replace the dispatcher or policy engine.
- **No commercial scale caps in Community.** Users, projects, environments, nodes and remote runners are not paid entitlements. Capacity and safety limits remain explicit technical settings.
- **One platform.** Community builds independently; commercial modules use public extension APIs and live in a separate repository. Data stays portable. Enterprise licence expiry must not destroy it or disable basic Community access.

[ADR-0016](adr/0016-community-and-enterprise.md) records how this replaces the earlier personal-only scope.

## Problems we solve (and how we measure)

| Problem today | Diwan outcome | Measure |
|---|---|---|
| One terminal per agent, no overview | One board + one live view of every run | Zero terminals needed to know status |
| Agent hits limit → work stalls until reset | Automatic checkpoint + handoff to another provider | Median stall after a limit < 2 min |
| Can't follow up away from the machine | iOS app + Telegram with questions, approvals, live runs | Any approval answerable in < 30 s from phone |
| Skills/rules configured per agent | One skills registry compiled into each agent's format | One edit updates every agent |
| No view of credits and tokens | Usage per provider, project, task and agent | Every run has tokens and cost attached |
| Can't trust that work is "really done" | Mechanical verification before anything reaches you | 100% of "Awaiting you" items have green CI + review + criteria evidence |

## Principles (rules we never break)

### P1 · Persistent identities and replaceable execution
The project owns confirmed checkpoints, evidence and decisions. Preserve agent identity across model and device changes. Reassignment records a different agent. Expose unsynced work and reconcile uncertain effects before retrying.

### P2 · Flexible supervision with deterministic enforcement
Assignment, concurrency, retries, failover and budgets are decided by the dispatcher (plain code + workflow engine). LLMs are called for *judgement* — planning, re-planning, triage, summaries — and their output is data that the dispatcher validates.

### P3 · Autonomy is explicit and enforced
Every action has a mode: **Off · Ask · Notify · Auto**. Modes resolve through scopes (global → workspace → project → agent → task) and are enforced at two layers: the workflow engine *and* the runner (agent hooks, sandbox, command allow-lists). An instruction in a prompt is never a security control.

### P4 · Agents can never raise their own permissions
Agents may read settings and propose changes. Any policy change is itself an action whose mode is **Ask, locked at global scope**.

### P5 · Verification over trust
"Done" means: CI green, independent review passed (different agent, ideally a different provider), every acceptance criterion linked to evidence, no secret leaked, diff within limits. The QA agent proves; it does not claim.

### P6 · Attention first, data second
Every screen answers, in order: *what needs me → what is running → what changed since I looked.* Raw logs are always one click away and never the first thing shown.

### P7 · One concept, one name, two languages
Arabic and English are equal. Every concept has one name in each language ([glossary](glossary.md)). Layout mirrors for Arabic; code, IDs, logs and costs stay left-to-right.

### P8 · Local secrets, remote control
Provider credentials stay on the machines authorised to use them; server-side connection secrets stay in the server secret store. Source, indexes, database results and artifacts are accessed only through explicit project permissions and declared storage locations. A remote client or model receives only the data its action requires. New intelligence and artifact services must document their data boundaries before implementation.

### P9 · Calm by default
Few colours, generous space, one primary action per surface, notifications grouped per task, quiet hours respected. Diwan should lower stress, not add a new dashboard to babysit.

### P10 · Build it with itself
Use Diwan to build Diwan as its capabilities become usable. Once the board and supervisor ship, manage the project's work there and use real engineering work to verify each delivery milestone.

## Non-goals

- Making Community a trial, charging for ordinary collaboration or requiring Enterprise to complete an engineering workflow.
- Replacing Git or inventing check results. Code hosts and CI remain authoritative for their records; work-system sync has explicit field authority and supports migration into Diwan.
- Training a foundation model. Diwan supports its own native agent loop alongside third-party tools.
- A general-purpose project-management tool for non-code work.
- Claiming desktop parity without evidence on macOS, Windows and Linux.
- Android before Phases 0–5 are complete — native Android (phone + tablet) is planned as Phase 6, on hold ([ADR-0010](adr/0010-ipad-and-android.md)).

## Approved platform direction

Follow [ADR-0033](adr/0033-diwan.md). Rust and GPUI are migration targets. [Personal Balanced](diwan/setup.md) starts with SQLite, [Neo4j](adr/0034-knowledge-graph.md) on demand and Majlis. Lite defaults to relational tables and permits Neo4j. Pro and shared authorities default to PostgreSQL. Durable execution is required. The workflow implementation remains open. See the [delivery gates](diwan/delivery.md).
