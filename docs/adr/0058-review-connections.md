# ADR-0058 · Communication and integrations

Accepted target · 2026-12-30 · DIW-1016 · FR-544–553

## Context

A supervisor asks for a decision while the assignee is offline. The same request may appear in chat, email and the web client while the source ticket changes.

## Decision

Give one decision record multiple delivery receipts. Use the existing command authority for replies, per-field ownership for sync, and scoped projections for reports. Accept optional voice capture and calendar availability with separate consent.

The ten [contracts and failure cases](../diwan/review-connections.md) define the target. [Review IDs](../../ARCHITECTURE_REVIEW_TRACKER.md#review-history) use the tracker namespace, independent of platform plan IDs.

## Alternatives and consequences

Treating every reply as a command makes forwarding dangerous. Treating every update as last-write-wins loses business ownership. A conflict queue costs operator time but preserves both versions.

## Verification and reversal

Follow [the qualification protocol](../diwan/reviews.md#qualification-protocol) under DIW-1037. Disable a failing capability at admission, retain its journal and reconcile in-flight effects before restoring the previous reader. Architecture acceptance grants no deployment or data access.
