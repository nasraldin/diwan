# Architecture rules for agents

Required continuation of [AGENTS.md](../../AGENTS.md). Read before changing the corresponding domain.

- [ADR-0055](../adr/0055-workflows.md) FR-504–523, WF-01–48, WF-X1–12. Adaptive. One authority. Persist waits. Reconcile before retry.
- [ADR-0054](../adr/0054-interaction.md) FR-484–503, INT-01–48, INT-X1–12. Adaptive. Isolate input. Redact locally. Fence writers. Verify effects before retry.
- [ADR-0053](../adr/0053-infrastructure.md) FR-464–483, INF-01–48, INF-X1–12. Adaptive, O0. Authorized sources only. Block stale or incomplete impact. Fence writers. Recheck grants and verify recovery.
- [ADR-0052](../adr/0052-delivery.md) FR-444–463, CD-01–48, CD-X1–12. Balanced. Promote exact digests. One writer. Production Ask stays locked. Verify scoped recovery, reconcile unknowns, authorize DB restore separately.
- [ADR-0051](../adr/0051-quality.md) FR-424–443, QA-01–48, QA-X1–12. Balanced default, Performance Critical for Diwan. Require V2+ for code, protect tests and baselines, verify GQ-01–20 on exact combined inputs.
- [ADR-0050](../adr/0050-environments.md) FR-404–423, ENV-01–48, ENV-X1–12. Adaptive, zero idle without demand. Marsa optional. Verify isolation, fence writers, verify export before cleanup. Quarantine unknowns.
- [ADR-0049](../adr/0049-projects.md) FR-384–403, PM-01–48, test PM-X1–12 and six profiles. Scrumban and Balanced default. Isolate attempts, protect edits, fence leases, gate exact candidates and reconcile before retry.
- [ADR-0048](../adr/0048-sessions.md) FR-364–383, SES-01–48. Test SES-X1–12 and six profiles. Balanced default. Bound streams/views. Detach safely. Fence one PTY writer. Never replay input or trust prompts. Verify recovery and [budgets](session-benchmarks.md).
- [ADR-0046](../adr/0046-identity.md) FR-324–343, IAM-01–48. Local vault links, dual proof, no email matching. Preserve four installation roles and last Owner.
- Declare [ownership](identity-sharing.md). Sharing transfers no rights. Default off, then Capability Only. Isolate grants, costs and memory per binding.
- Enforce tenant scope everywhere. Recheck membership, grant, device veto, budget and lease before effects. Test deployment revocation, offline cleanup and IAM-X1–10. Preserve project knowledge and unrelated memberships.
- [ADR-0045](../adr/0045-recovery.md) FR-304–323. Test each persistent component for ownership, rebuild inputs, consistent backup, clean restore, interrupted resume, effect deduplication and later deletions or revocations.
- [DR-01–48](recovery-registry.md) reuse authority. Keep backup and independent Recovery usable without AI, network or graph. Protect signed manifests, full chains, separate key recovery and immutable copies. Separate team and personal data. Isolate drills and verify teardown.
- [Continuity](recovery-continuity.md) requires quarantine and comparison before replacement. Check current policy before reads. Fence old writers, reconcile unknown effects and preserve newer writes. Recover identity without credentials, sessions or leases. Hold ambiguity, continue independent verified work.
- Test [DR-X1–10](recovery-operations.md), [six profiles](recovery-profiles.md) and [qualification](recovery-benchmarks.md). Reserve log capacity. Surface missed drills and RPO breaches. Separate verified essential service time from full hydration. Require measured evidence for every advertised failure domain.
- [ADR-0044](../adr/0044-distribution.md) FR-284–303. Assign DIST-01–48. Document install, size, dependencies, licenses, authority, updates, rollback, uninstall, data and disable impact. Separate role, preset and resource profile.
- Require [one update authority](distribution-updates.md) per component. Verify provenance, freshness, revocation, digest, disk and recovery before activation. Honor managed desired state. Recheck trust on rollback and offline import. Never bypass grants or package managers.
- Drain affected work only. Fence stale writers and reconcile external effects. Prove [migration and restore](distribution-migration.md) preserve committed writes. Keep data by default. Require separate destructive approval and verify ownership. Non-interactive mode conveys no consent.
- Test [DIST-X1–10](distribution-operations.md) and [gates](distribution-benchmarks.md) per target. Label proposed commands and simulated sizes. Promote verified bytes unchanged.
