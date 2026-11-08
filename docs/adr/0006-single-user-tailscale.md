# ADR-0006 · Single user, self-hosted, Tailscale-only

**Status:** Superseded by [ADR-0014](0014-owner-account-and-device-sessions.md) · 2026-11-08

## Decision
One user, one control plane on the owner's VPS/homelab, reachable only over Tailscale. Device pairing tokens instead of accounts. No multi-tenancy.

## Consequences
Simpler auth and data model; no public attack surface. Selling Diwan later would need a new ADR.
