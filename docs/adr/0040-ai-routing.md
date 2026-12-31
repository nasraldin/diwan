# ADR-0040 · AI providers, model routing, context and cost

Accepted target · 28 December 2026 · DIW-1016 · FR-204–223

## Decision

Agent identity belongs to Diwan. Models and providers are replaceable execution dependencies. Adopt an in-process Rust AI engine in Community. Core operations require no cloud intelligence. A deterministic router chooses an eligible route per phase. It must not depend on a paid model to decide whether to make a call.

- [Providers](../diwan/ai-providers.md) separate eight entities, authorization, entitlement, capabilities and version evidence. Preserve native CLI controls. No credential sharing or quota circumvention.
- [Routing](../diwan/ai-routing.md) starts in **Balanced**. Local Only is an independent hard constraint. Fixed waits when unavailable. Eligibility precedes scoring, atomic admission and execution.
- [Context and local inference](../diwan/ai-context.md) extend [ADR-0039](0039-storage.md) and [ADR-0038](0038-resources.md) with provider-aware budgeting, progressive retrieval, cache accounting and on-demand local models.
- [Economics and recovery](../diwan/ai-economics.md) optimize cost per accepted task, preserve confirmed state and retain outstanding liability under [ADR-0036](0036-supervision.md) and [ADR-0037](0037-security.md).
- [Operations](../diwan/ai-operations.md), [AI-01–48](../diwan/ai-registry.md) and [qualification](../diwan/ai-benchmarks.md) cover ten features, CLI parity, evaluation and rollout.

## Consequences

A single vendor session would tie continuity to that vendor. Portable evidence costs storage and transfer time but lets another authorized runtime reconstruct confirmed work. Price-only selection can reward failed attempts. Count retries, review and rework. A weighted comparison cannot override access or quality. Wait when no eligible choice exists, and continue unrelated work.

This supersedes Automatic as the initial composer route, implicit fallback for pinned models and static price assumptions. Automatic remains selectable. Historical beta behavior is evidence only. No silent upgrades, automatic budget increases or newly authorized data flows. Targets and simulations do not establish shipped integrations. Track [delivery gates](../diwan/delivery.md#ai-evidence-across-gates).
