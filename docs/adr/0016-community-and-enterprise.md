# ADR-0016 · Community and Enterprise editions

**Status:** Accepted · 2026-11-10 · Owner: Nasr. Product decision `ADR-PRODUCT-001`, recorded in the repository's numbered ADR series.

## Context

Diwan began as one engineer's private control room. The current implementation has one owner per server. The owner has now adopted a broader vision: a complete, offline-first AI software engineering platform for developers and teams, with an open-source Community Edition and optional commercial Enterprise modules.

The old single-user scope and “nothing about Enterprise is decided” wording no longer describe the product direction. Changing the vision must not imply that collaboration, new engineering tools or commercial modules already exist.

## Decision

1. Community is a complete Apache-2.0 product: agents, autonomous execution, isolated environments, work management, collaboration, code intelligence, Database Studio, QA, delivery, integrations, sync, migration and file tools.
2. Community has no commercial user, project, environment, node or runner quotas. Authentication, project roles, approvals, secret protection and local audit/export remain Community capabilities.
3. Enterprise adds organisation-wide identity/governance, portfolio management, fleet administration, compliance programmes, central integration administration and commercial support. It does not remove Community engineering capabilities.
4. Community builds and runs independently. Enterprise implementation lives in a separate commercial repository and uses public, versioned extension APIs. This repository stays Apache-2.0.
5. Both editions support local, on-premises and air-gapped installations. Community has no licence check; Enterprise supports offline activation and renewal. Expiry cannot destroy data or disable basic Community project access/export.
6. Core operation requires no hosted Diwan service or paid infrastructure tier. Users choose their own paid providers or locally available models. Offline AI requires a local model/runtime; deterministic controls do not.
7. Build Community first. Prepare extension boundaries early; implement Enterprise after Community foundations and real organisational needs are established. Prices and commercial contract details remain open.

Detailed allocation: [23](../23-editions-and-commercial-boundary.md). Technical boundary: [24](../24-extensions-and-distributions.md). Delivery: [15](../15-roadmap-and-tasks.md#community-and-enterprise-delivery-track).

## Earlier decisions affected

| Earlier decision | Effect of this ADR |
|---|---|
| ADR-0001, TypeScript monorepo | Retained. New logical capabilities do not authorise package renames or another language stack. |
| ADR-0003, deterministic dispatcher | Retained. The supervisor uses models for judgement; deterministic code owns scheduling, retries and permissions. |
| ADR-0006, private single-user deployment | Already superseded by ADR-0014. Its single-user and Tailscale-only limits are no longer product-wide requirements. |
| ADR-0008, project lifecycle | Retained for repository management; external work-system sync and migration add explicit authority mappings rather than replacing Git/CI truth. |
| ADR-0009, Assistant | Retained. Local-model support belongs in Community; installing a model remains the user's choice. |
| ADR-0014, owner and device sessions | Partially superseded for target scope: one owner is the current bootstrap/account model, not a permanent prohibition on additional users. Password, passkey, session and recovery controls remain the baseline. |
| ADR-0015, runner identity/channel | Retained. Distributed project authority is a new concern, not permission to bypass runner identity or existing transport checks. |

Accepted ADR files remain historical records. Their index points here where target scope has changed. No account schema, route or transport behaviour changes in this documentation update.

## Alternatives

- **Keep a personal-only product:** simpler, but excludes the adopted collaboration and organisational use cases.
- **Put core collaboration or engineering tools behind a licence:** creates an incomplete Community product and conflicts with the owner's boundary.
- **Maintain separate Community and Enterprise products:** duplicates the runtime and encourages incompatible data models.

One shared platform with optional Enterprise modules preserves a complete Community product and gives organisations a reason to buy governance and support.

## Consequences

The next design work must cover membership, project authority, permission scopes, offline installation, extension compatibility and data portability. The current single-owner implementation remains a valid starting point; it is not evidence that these requirements are complete. Mandatory Community dependencies need licence and self-hosting review. No dependency, migration or commercial licence text is approved merely by naming a capability here.
