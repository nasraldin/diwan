# ADR-0019 · Evidence, automation tools and integration authority

**Status:** Accepted target decision — owner approved the implementation plan on 10 November 2026. Runtime implementation remains planned.

## Context

Extends ADR-0003/0005/0008/0016 without replacing existing enums or policy semantics silently. Numeric retry defaults, risk taxonomy changes and full provider matrices remain explicit implementation designs, not inferred approvals.

## Decision

Models propose through typed tools; deterministic policy services commit. Assisted/Supervised/Autonomous are presets over existing Off/Ask/Notify/Auto. Mandatory restrictions intersect with current scope rules/locks; lower scopes cannot weaken them.

## Consequences

Keep source/revision-bound requirements, tests, artifacts, graph evidence and release state. Playwright and optional ego-lite are browser tools under common controls; LibreOffice processes Office files. Five connector modes use explicit field authority and durable three-way sync. Imported work needs readiness; migration needs reconciliation and an explicit cutover.

## Alternatives considered

- **Letting a model's output or a tool's exit code count as completion.** Rejected: only evidence bound to a revision counts, and deterministic services commit changes.
- **New autonomy modes** in place of Off, Ask, Notify and Auto. Rejected: presets over the existing modes add no second permission system.
- **Last-write-wins synchronisation.** Rejected: it silently loses one side's change; authority is explicit per field.

See [platform requirements](../02-product-requirements.md) and the [implementation plan](../superpowers/plans/2026-11-10-platform-expansion/README.md).
