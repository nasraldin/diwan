# ADR-0057 · Workspace tools and authoring

Accepted target · 2026-12-30 · DIW-1016 · FR-534–543

## Context

A user opens a remote workbook while a runner renames its directory. An editor buffer, a generated preview and a persistent artifact have different owners and lifetimes.

## Decision

Resolve authorized references on the owning node. Separate temporary views from immutable artifacts and version-checked writes. Tools use the existing project module boundary. Accept API Studio as an optional Community tool after the first release.

The ten [contracts and failure cases](../diwan/review-tools.md) define the target. [Review IDs](../../ARCHITECTURE_REVIEW_TRACKER.md#review-history) use the tracker namespace, independent of platform plan IDs.

## Alternatives and consequences

Copying the whole workspace simplifies local reads but leaks unrelated files and creates stale edits. Remote ranges cost round trips. Prefetch only adjacent visible ranges under the same authorization and memory budget.

## Verification and reversal

Follow [the qualification protocol](../diwan/reviews.md#qualification-protocol) under DIW-1036. Disable a failing capability at admission, retain its journal and reconcile in-flight effects before restoring the previous reader. Architecture acceptance grants no deployment or data access.
