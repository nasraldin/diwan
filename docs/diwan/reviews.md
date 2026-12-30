# Cross-domain reviews

[Tracker](../../ARCHITECTURE_REVIEW_TRACKER.md) · [Requirements](../02-product-requirements.md) · [Traceability](../architecture/traceability.md) · [Proposed delivery work](../15-roadmap-and-tasks.md#active-direction)

Review P01 means the cost review here. Historical platform plan P01 has a different namespace. Use the FR number for joins, the R number for review history and the DIW key for delivery. Each linked decision covers ten separately testable contracts, without creating ten services or new copies of the [registry catalogue](registries.md).

[Six bilingual offline simulations](visuals/README.md#try-the-cross-domain-examples) · [Ownership matrix](review-ownership.md)

Each fixture lists the minimum scenario-specific fields to vary alongside the shared envelope. These are test inputs, not new public schemas. Registry links identify views to inspect. Authority stays with the owning service.

## Qualification protocol

1. Pin input revision, seeded dataset, calendar, device class, OS and provider fixtures. Run a clean control and a candidate with the same permissions and budgets. Use a disposable tenant and simulated external services. Never replay production writes for comparison.
2. Exercise the success case, the failure named in the slice, revoked access and restart with an unresolved action. Store allowed actor, object revision, action ID, outcome and redacted evidence reference. Reject cross-tenant reads, stale writes, unbounded work or a second effect even when latency improves.
3. Apply [resource limits](performance.md) to the combined host. Record cold start, p50/p95/p99 latency, idle and peak CPU, resident memory, GPU pressure, disk growth, network bytes and return to idle. Include raw sample counts, skipped platforms, errors and denominator. An unmet or missing budget blocks promotion for the affected capability.
4. At the first gate use fixtures. At G6 repeat with approved integration targets and the [release witness](delivery.md#end-to-end-release-witness). Record revision, operator, independent verifier, result, residual risk, reversal and retained report in the roadmap. A proposed task or diagram supplies no runtime evidence.
5. Roll out per capability and cohort. Stop admission on regression, keep read and export paths available where authorized, drain leases, reconcile outstanding writes and restore a compatible reader or tested snapshot. Re-run the failing fixture before resumption.

## Decision index

| Contracts | Decision | Requirements | Qualification |
|---|---|---|---|

| [Intelligence, economics and agents](review-intelligence.md) | [ADR-0056](../adr/0056-review-intelligence.md) | FR-524–533 | DIW-1035 |
| [Workspace tools and authoring](review-tools.md) | [ADR-0057](../adr/0057-review-tools.md) | FR-534–543 | DIW-1036 |
| [Communication and integrations](review-connections.md) | [ADR-0058](../adr/0058-review-connections.md) | FR-544–553 | DIW-1037 |
| [Clients and experience](review-clients.md) | [ADR-0059](../adr/0059-review-clients.md) | FR-554–563 | DIW-1038 |
| [Administration and ecosystem](review-governance.md) | [ADR-0060](../adr/0060-review-governance.md) | FR-564–573 | DIW-1039 |
| [Final cross-domain audits](review-integration.md) | [ADR-0061](../adr/0061-review-integration.md) | FR-574–583 | DIW-1040 |
