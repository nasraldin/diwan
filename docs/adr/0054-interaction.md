# ADR-0054 · Browser automation, computer use and visual intelligence

Accepted target · 2026-12-30 · DIW-1016 · Community · FR-484–503

## Context

Some products expose only a graphical interface. Testing a customer journey also requires the real presentation surface. A page can misdirect input, expose private data or acknowledge a click before committing a change. An interrupted purchase request can be duplicated by a second runner.

## Decision

Adopt the [Interaction Engine](../diwan/interaction.md) for authorized browser, desktop and visual work. Prefer structured access where the task allows it. Start isolated, Adaptive and local first. Personal desktop access requires explicit approval. Recording defaults off. Treat displayed content as data. Require one fenced controller and independent evidence of the requested outcome.

Apply [security](0037-security.md), [resources](0038-resources.md), [model routing](0040-ai-routing.md), [identity](0046-identity.md), [sessions](0048-sessions.md), [environment isolation](0050-environments.md) and [verification](0051-quality.md) at every handoff. Preserve [production controls](0052-delivery.md) and [infrastructure ownership](0053-infrastructure.md). No interaction permission can authorize a business effect by itself.

## Alternatives and consequences

A shared personal browser exposes unrelated accounts. Pixel-only control pays for repeated inference and can target a stale control. Replaying input after failure risks duplicate effects. Accept the cost of isolated workers, evidence collection and occasional human reconciliation. Continue unrelated work when an affected step is held. A missing capability or insufficient isolation is an explicit refusal.

The [qualification plan](../diwan/delivery.md#interaction-evidence-across-gates) tracks pending implementation. Examples, named technologies and [targets](../diwan/interaction-benchmarks.md) establish no shipping or performance claim.
