# ADR-0056 · Intelligence, economics and agents

Accepted target · 2026-12-30 · DIW-1016 · FR-524–533

## Context

A project can spend its last funds twice if a disconnected runner treats a forecast as credit. A highly ranked agent may also have learned from material another team cannot read.

## Decision

Keep one mission ledger for admission and settlement. Bind prompts, retrieval, feedback and evaluation to revisions and scopes. Competence influences selection only among authorized candidates.

The ten [contracts and failure cases](../diwan/review-intelligence.md) define the target. [Review IDs](../../ARCHITECTURE_REVIEW_TRACKER.md#review-history) use the tracker namespace, independent of platform plan IDs.

## Alternatives and consequences

Independent per-agent wallets hide concurrent obligations. Sharing raw conversations would simplify training but leaks private experience. Scoped evidence adds review time and can leave a task waiting for a priced route.

## Verification and reversal

Follow [the qualification protocol](../diwan/reviews.md#qualification-protocol) under DIW-1035. Disable a failing capability at admission, retain its journal and reconcile in-flight effects before restoring the previous reader. Architecture acceptance grants no deployment or data access.
