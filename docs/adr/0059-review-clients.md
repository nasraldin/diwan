# ADR-0059 · Clients and experience

Accepted target · 2026-12-30 · DIW-1016 · FR-554–563

## Context

An owner starts a task on Linux, reviews it from a phone and returns to a customized Arabic desktop. The run, approvals and accessibility guarantees must survive changes in presentation.

## Decision

Share versioned semantic actions and scoped projections across clients. Render using the [presentation contract](../diwan/ui-design.md). Keep the desktop shell, optional companion and execution service independently restartable. Use responsive web for phone access in release one.

The ten [contracts and failure cases](../diwan/review-clients.md) define the target. [Review IDs](../../ARCHITECTURE_REVIEW_TRACKER.md#review-history) use the tracker namespace, independent of platform plan IDs.

## Alternatives and consequences

A pixel-identical shell forces desktop gestures onto phones. Separate implementations of policy drift when clients reconnect. Test behavioral parity against recorded state transitions and expose unavailable capabilities explicitly.

## Verification and reversal

Follow [the qualification protocol](../diwan/reviews.md#qualification-protocol) under DIW-1038. Disable a failing capability at admission, retain its journal and reconcile in-flight effects before restoring the previous reader. Architecture acceptance grants no deployment or data access.
