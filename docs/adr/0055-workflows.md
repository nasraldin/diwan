# ADR-0055 · Workflow automation, scheduling, triggers and event-driven execution

Accepted target · 2026-12-30 · DIW-1016 · Community · FR-504–523

## Context

Posta needs a daily review even when the owner's laptop is offline. A release can wait weeks for approval. A repeated webhook or lost response must not create a second business action. Keeping workers alive during waits consumes resources and ties progress to devices.

## Decision

Adopt the [Workflow Engine](../diwan/workflows.md) and a single typed workflow contract for visual, natural-language, file, programmatic and demonstration authoring. Pin immutable versions, persist events and waits, fence writers, release idle workers and verify effects independently. Default to Adaptive and Queue One for writes with explicit semantics for distinct work. Automation can run without AI. Preserve [supervision](0036-supervision.md), [security](0037-security.md), [storage](0039-storage.md), [recovery](0045-recovery.md), [delivery](0052-delivery.md) and [interaction](0054-interaction.md) decisions.

## Alternatives and consequences

A scheduler alone cannot reconstruct unresolved effects. Blind replay duplicates actions. A second dispatch authority creates conflicting writers. Accept persistent receipts, explicit review of uncertain outcomes and bounded history rotation. Availability depends on an authorized running host.

Keep the [ADR-0033](0033-diwan.md) engine experiment open. Evaluate embedded Rust/SQLite for personal use and compare Rust/PostgreSQL with Temporal under the [same qualification protocol](../diwan/workflow-benchmarks.md). Record the production selection in a later ADR. No live dual dispatch. No mandatory Temporal dependency for personal installations.

[Delivery evidence](../diwan/delivery.md#workflow-evidence-across-gates) separates the architecture from implementation. Samples and simulations do not establish runtime support.
