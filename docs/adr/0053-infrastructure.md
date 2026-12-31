# ADR-0053 · Infrastructure intelligence and operations

Accepted target · 2026-12-30 · DIW-1016 · FR-464–483 · Community

## Context

A service can degrade weeks after deployment. An offline developer, a stale graph or a persuasive diagnostic message must never determine permission to change a shared system.

## Decision

Adopt the [Infrastructure Engine](../diwan/infrastructure.md) for continuous awareness of explicitly connected infrastructure. Start at Observe Only with Adaptive collection. Keep durable decisions in Core and enforce field ownership at the destination. Use [bounded runbooks](../diwan/infrastructure-authority.md) with independent outcome evidence. Preserve [production Ask](0052-delivery.md), [security boundaries](0037-security.md) and [local diagnostics](0043-observability.md).

## Consequences

This requires versioned inventory, partial coverage indicators, per-operation receipts and reconciliation after interruptions. An always-privileged agent, unconditional polling and a second controller writing GitOps fields would respectively broaden access, consume idle capacity and create oscillation. Accept a delayed recommendation when evidence expires. Continue unrelated work. Provider support requires [qualification](../diwan/infrastructure-benchmarks.md) for each capability. [Delivery gates](../diwan/delivery.md#infrastructure-evidence-across-gates) track implementation separately.
