# ADR-0048 · Conversation, chat, terminal and interactive sessions

Accepted target · 2026-12-30 · DIW-1016 · FR-364–383 · Delivery proposed under DIW-1027

## Decision

A member can close the Mac, follow an authorized Posta run from a tablet and resume from a phone while the execution host remains available. Separate [logical sessions](../diwan/sessions.md), [conversation history](../diwan/session-chat.md), [stream delivery](../diwan/session-streams.md), [interactive processes](../diwan/session-terminal.md) and device attachments. Use modular Rust libraries within Diwan Core and a supervised runner-side terminal host. Keep presentation disposable. Extend ADR-0033 and the boundaries in ADR-0036 through ADR-0047.

Choose a managed isolated runner for unattended work when placement, grants and cost permit. Keep local execution available and surface its availability limits. Give each PTY one fenced writer. Authorize observation, control, recording and transfer separately. Preserve committed work through scoped replay. [Recover](../diwan/session-recovery.md) at the strongest verified level and reconcile ambiguous effects before attempting them again.

Adopt [six profiles and twelve features](../diwan/session-operations.md), [48 registry views](../diwan/session-registry.md) and [qualification](../diwan/session-benchmarks.md). Default ordinary sessions to Balanced independently of installation and performance settings.

## Consequences

A detached process still costs resources. A terminal transcript cannot reconstruct arbitrary process memory. Avoid a shell per agent, an unbounded client log or a mandatory multiplexer installation. Qualify terminal libraries, adapter capabilities, accessibility and cross-platform behavior before release. Keep the beta console read-only until control gates pass. DIW-1017 remains open. [G0–G6](../diwan/delivery.md#session-evidence-across-gates) require separate implementation and measured evidence.
