# ADR-0046 · Multi-user identity, organizations, teams and administration

Accepted target · 2026-12-30 · DIW-1016 · FR-324–343 · Delivery proposed under DIW-1025

Ahmed wants one personal agent to work for two organizations. A team needs continuity after he leaves. Neither team needs his account inventory, personal memory or control of his device.

## Decision

Use a [local identity vault](../diwan/identity.md) across independently authenticated self-hosted servers. Resolve current membership for every organization. Keep [four ownership forms](../diwan/identity-sharing.md) separate from scoped sharing. Apply [one authorization decision](../diwan/identity-access.md) with local refusal at execution. Enforce [administrative separation and offboarding](../diwan/identity-administration.md) through the same controls on every surface.

Retain the four installation roles of [ADR-0032](0032-member-roles.md). Organization templates never elevate an installation role. Extend ADR-0037, ADR-0039 and ADR-0045. Keep ordinary team use, multi-organization isolation and local audit in [Community](../23-editions-and-commercial-boundary.md).

## Consequences

No mandatory Diwan cloud account, global public person identifier, automatic linking by email or implicit transfer of ownership. Separate sessions and storage consume resources. Bound inactive contexts while preserving server work. Lost authority can pause protected actions. A disconnected unmanaged copy cannot be recalled reliably. Do not promise confidentiality against a host operator who controls plaintext.

See [operations](../diwan/identity-operations.md), [48 views](../diwan/identity-registry.md), [benchmarks](../diwan/identity-benchmarks.md) and [delivery gates](../diwan/delivery.md#identity-evidence-across-gates). Acceptance records the design. Runtime enforcement still requires evidence.
