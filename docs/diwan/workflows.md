# Workflow automation and durable execution

[ADR-0055](../adr/0055-workflows.md) · FR-504–523 · Community design target · [Illustrations and offline simulations](visuals/README.md#try-the-workflow-examples)

## A day across three projects

At 08:00 Asia/Dubai, review authorized issues, pull requests and infrastructure for Posta, Marsa and Diwan. Partition work by project. Let the supervisor dispatch urgent fixes within scope. At 18:00 a separate durable timer requests an authorized summary of completed work, outstanding approvals, spend and unknown results. A slow branch cannot suppress the briefing. Deduplicate reports per local day, audience and purpose. An online central host can continue when Nasr closes his laptop. A fully offline installation applies its missed-run policy on return.

![Workflow architecture](visuals/wf-engine.svg)

## Ownership

| Owner | Decision |
|---|---|
| Workflow | Declare dependencies, success criteria, branches and termination |
| Supervisor | Plan and assign eligible work within grants |
| Agent | Perform a specialized step and submit evidence |
| Scheduler | Materialize eligible occurrences, timers and windows |
| Trigger | Specify which conditions can request a run |
| Event Engine | Validate, retain, correlate and route facts |
| Policy Engine | Authorize each read, transfer and effect |
| Resource Manager | Reserve capacity, budget and placement |
| Verification Engine | Check outcomes independently of the actor |
| Recovery Engine | Reconcile pending effects and coordinate safe continuation |

Use one logical Rust orchestration layer. Business processes, schedules, event automations, delivery pipelines and interaction workflows reuse the same versioned start, signal, timer, cancellation, checkpoint, replay and query contract. Existing supervisors, project stages, infrastructure runbooks and interaction controls retain their domain rules. Use deterministic nodes for ordinary transformations and checks. Pay for model calls only when needed. A local, central or distributed deployment has exactly one active execution authority per run.

![Runtime candidates](visuals/wf-runtime.svg)

## Runtime candidates

| Preset | Placement to evaluate |
|---|---|
| Personal Lite | Embedded Rust with SQLite |
| Personal Balanced | Embedded Rust with SQLite |
| Personal Pro | Rust with PostgreSQL or Temporal |
| Team Server | Compare Rust with PostgreSQL and Temporal |
| Distributed | Test coordination and failover on the Team Server candidates |
| Local AI | Follow the selected execution authority |
| Custom | Validate the requested combination before activation |

## Contracts and examples

[Builder and typed definitions](workflow-authoring.md) · [Events and triggers](workflow-events.md) · [Scheduling](workflow-scheduling.md) · [Durability and versions](workflow-runtime.md) · [Effects and recovery](workflow-recovery.md) · [Access and approvals](workflow-authority.md) · [Workflow Center and intelligence](workflow-operations.md) · [48 registry views](workflow-registry.md) · [Benchmarks and failure gates](workflow-benchmarks.md)
