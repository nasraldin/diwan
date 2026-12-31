# ADR-0060 · Administration and ecosystem

Accepted target · 2026-12-30 · DIW-1016 · FR-564–573

## Context

An institution may go offline during renewal, revoke a device and replace a supervisor in the same week. Safety and access to project records must survive removal of commercial extensions.

## Decision

Keep [Community](../23-editions-and-commercial-boundary.md) autonomous. Isolate commercial entitlement checks from user authorization. Preserve the authentication baseline of [ADR-0014](../adr/0014-owner-account-and-device-sessions.md) including controlled bootstrap, per-device sessions, revocation, credential protections and idle locking. For the target, explicitly supersede its single-user and Tailscale-only restrictions under ADR-0016, ADR-0042 and ADR-0046. The beta retains its existing restrictions.

The ten [contracts and failure cases](../diwan/review-governance.md) define the target. [Review IDs](../../ARCHITECTURE_REVIEW_TRACKER.md#review-history) use the tracker namespace, independent of platform plan IDs.

## Alternatives and consequences

An online license service would simplify immediate revocation but break disconnected operation. Local verification accepts bounded staleness. Use explicit freshness policies for sensitive actions and an offline recovery path. A VPN is optional and never substitutes for identity.

## Verification and reversal

Follow [the qualification protocol](../diwan/reviews.md#qualification-protocol) under DIW-1039. Disable a failing capability at admission, retain its journal and reconcile in-flight effects before restoring the previous reader. Architecture acceptance grants no deployment or data access.
