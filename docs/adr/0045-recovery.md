# ADR-0045 · Backup, restore, disaster recovery and business continuity

Accepted target · 2026-12-30 · DIW-1016 · FR-304–323 · Implementation proposed under DIW-1024

A laptop can disappear with unsynchronized edits. A replica can reproduce a mistaken deletion. A supervisor can lose its local record of a successful deployment. Independent backups, current access controls and reconciliation of external effects address different failures.

## Decision

Extend [ADR-0039](0039-storage.md) and [ADR-0044](0044-distribution.md) with a modular native Rust [recovery engine](../diwan/recovery.md), independent rescue entry point, protected incremental copies, isolated validation and progressive service recovery. Keep [six profiles](../diwan/recovery-profiles.md) independent of device role and resource limits. Use [current trust](../diwan/recovery-trust.md) on every restore. Require [single-writer continuity](../diwan/recovery-continuity.md) even when the original server returns.

## Consequences

Reserve space, bandwidth and key custody independently. Report protection gaps and block unsafe cutovers. An unavailable witness can delay writes. A disconnected device cannot promise off-site protection. Recovery evidence expires when scope, dependencies or trust change. Never trade access control for a better recovery time. Avoid live overwrite as a first step, database-only recovery claims and unconditional job replay.

Extend DS-X9 through [ten features](../diwan/recovery-operations.md) and [48 views](../diwan/recovery-registry.md). Require [qualification](../diwan/recovery-benchmarks.md) and [delivery evidence](../diwan/delivery.md#recovery-evidence-across-gates). No workflow engine selection, production failover or measured service guarantee follows from this decision.
