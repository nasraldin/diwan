# ADR-0061 · Final cross-domain audits

Accepted target · 2026-12-30 · DIW-1016 · FR-574–583

## Context

The beta uses Go and Electron. The repository contains overlapping registry names, earlier single-owner decisions, migration experiments and a much larger target platform. Confusing any of these with shipped behavior would make cutover unsafe.

## Decision

Use one authority per scoped write, versioned projections, the existing G0–G6 dependency graph and independent evidence before promotion. Adopt the [ownership matrix](../diwan/review-ownership.md) and retain beta behavior as comparison fixtures. The design audit is complete. Release qualification remains pending.

The ten [contracts and failure cases](../diwan/review-integration.md) define the target. [Review IDs](../../ARCHITECTURE_REVIEW_TRACKER.md#review-history) use the tracker namespace, independent of platform plan IDs.

## Alternatives and consequences

A simultaneous rewrite would remove legacy names quickly but make regressions hard to isolate. Compare read-only results, switch one authority at a time, remove replaced pre-release paths at cutover and keep a tested reversal outside the active write path.

## Verification and reversal

Follow [the qualification protocol](../diwan/reviews.md#qualification-protocol) under DIW-1040. Disable a failing capability at admission, retain its journal and reconcile in-flight effects before restoring the previous reader. Architecture acceptance grants no deployment or data access.
