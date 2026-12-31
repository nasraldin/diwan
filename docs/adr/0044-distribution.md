# ADR-0044 · Deployment, installation, updates, distribution and releases

Accepted target · 2026-12-30 · DIW-1016 · FR-284–303 · Delivery proposed under DIW-1023

A personal laptop needs a small install. A managed fleet needs reproducible rollout and a disconnected site must recover without contacting a publisher. An update can interrupt work that has already changed the outside world. Reinstalling yesterday’s executable alone cannot establish recovery.

## Decision

Adopt a modular native installer, explicit package ownership, one update authority per component and verified, resumable activation. Keep binaries, authoritative data and disposable caches separate. Keep [preset and role](../diwan/distribution.md) independent. Ship the same verified release through [managed, direct and offline paths](../diwan/distribution-deployment.md). Require [transaction and recovery evidence](../diwan/distribution-updates.md) before activation and [continuity of writes](../diwan/distribution-migration.md) before any cutover.

## Consequences

Budget for a second slot, journal, staged dependencies and tested recovery. Refuse a change when storage or trust is insufficient. A fleet can pause at mixed versions only within tested ranges. Keep unsupported interfaces out of development builds. Reject whole-stack replacements for a widget change, competing updaters, unconditional database downgrade and automatic deletion on uninstall.

Use the [operations contract](../diwan/distribution-operations.md), [48 views](../diwan/distribution-registry.md), [qualification plan](../diwan/distribution-benchmarks.md) and [delivery gates](../diwan/delivery.md#distribution-evidence-across-gates). These extend ADR-0035, ADR-0037–0039 and ADR-0041–0043. The [current guide](../user-guide/update-and-uninstall.md) remains authoritative for users.
