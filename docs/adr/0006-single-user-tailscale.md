# ADR-0006 · Single user, self-hosted, Tailscale-only

**Status:** Accepted · 2026-10-29

## Decision
One user, one control plane on the owner's VPS/homelab, reachable only over Tailscale. Device pairing tokens instead of accounts. No multi-tenancy.

## Consequences
Simpler auth and data model; no public attack surface. Selling Diwan later would need a new ADR.
