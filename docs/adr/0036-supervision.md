# ADR-0036 · Durable project supervision and autonomous decisions

Accepted target · 28 December 2026 · DIW-1016 · FR-19–23, FR-29, FR-40, FR-81, FR-121, FR-136–151

## Context

A project must outlive its planner session, individual agents and client connections. A live runner can be blocked, simultaneous workers can overspend a shared cap and a successful tool return may leave required evidence missing. Previous [architecture](0033-diwan.md), [graph](0034-knowledge-graph.md) and [installation](0035-installation-presets.md) decisions stand.

## Decision

Adopt [hybrid supervision](../diwan/supervision.md) in Community for personal and team work. Version each mission, delegate only within inherited ceilings and refine a dependency DAG in rolling windows. Use Rust for deterministic transitions, authorization, durable timers and accounting. Invoke replaceable AI supervisors for judgment on demand. Balanced is the automation default. Unattended Autopilot is explicit. Neither Away nor an installation preset expands access.

Require [admission, financial reservations and independent evidence](../diwan/controls.md), [bounded recovery, operator intervention and all eight additional capabilities](../diwan/continuity.md), [48 logical supervisor views](../diwan/registries.md#supervisor-views) and [scale, chaos and endurance qualification](../diwan/supervisor-benchmarks.md). These contracts refine earlier planning, Scrumban, notification and budget descriptions where they differ. Existing mandatory approvals and policy locks remain in force.

## Preset terminology

This amends only the preset names in [ADR-0019](0019-evidence-and-platform-automation.md). Use Supervised, Balanced (default) and Autopilot over Off, Ask, Notify and Auto. Assisted and autonomous describe working styles. Do not infer a stored permission from the ambiguous historical label “Supervised”. Read versioned effective action rules and require explicit resolution when old data is ambiguous. Never silently broaden access.

## Alternatives and consequences

A single long model session loses durable coordination when the provider fails. Polling a model wastes idle tokens. Unchecked parallel dispatch races on shared limits. An independent dispatcher requires persisted state, receipt reconciliation and controlled workflow upgrades. Accept that complexity at the authority. Keep personal operation lightweight. When safe authority, evidence or capacity is missing, defer affected work and expose the reason. Unconfirmed local edits and ambiguous external effects cannot be guaranteed recoverable.

The workflow engine remains open pending [comparative fixtures](../diwan/delivery.md#required-experiments) and a separate ADR. Keep one writer. Example thresholds, scores, costs, schedules and measurement goals require calibration. This decision changes no beta behavior. Promote through [G0–G6](../diwan/delivery.md) with rollback evidence.
