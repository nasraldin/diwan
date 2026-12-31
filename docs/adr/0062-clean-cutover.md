# ADR-0062 · Replace pre-release internals at cutover

Accepted 31 December 2026 · DIW-1016 · [FR-128](../diwan/delivery.md)

## Decision

[ADR-0033](0033-diwan.md) through [ADR-0061](0061-review-integration.md) govern new work. This amendment supersedes conflicting retention and implementation instructions in ADR-0001, 0002, 0004, 0017, 0024, 0026 and 0029, previous plans and beta parity guidance. Historical records remain evidence of the decisions at their dates.

Use one modular Rust core, GPUI desktop and generated clients over the Protobuf service contract. The running Go node and Electron desktop remain the sole implementations of their current roles while their replacements qualify. Limit maintenance to correctness, removal, safety and verified behavior. Do not add features to those stacks to reach parity. The existing standalone CLI is `diwan`.

Use the [writer table](../diwan/review-ownership.md#record-writers). A catalog view adds no service, table or process. Add an adapter only with a consumer and evidence that the boundary is needed. The workflow engine remains an evidence-based choice. A prototype, dependency patch or historical benchmark never selects it.

## Cutover contract

1. Name the final production consumer, replacement and behavior tests. Keep read-only recordings or a pinned release for comparison.
2. Stop new writes, drain leases and unresolved effects, and verify an independent restore. Reject unsupported data, sessions and peers with an actionable error. Preserve source data.
3. Switch once. Remove old entrypoints, routes, aliases, engines, package roots, generated outputs, installers and CI exceptions together. No fallback switches, silent imports or compatibility readers for pre-release internals.
4. On failure, fence the replacement and restore a verified complete release and its matching data offline. Reapply current policy, revocations and deletions before reopening. Never start a second writer.

A published external support obligation requires an explicit owner, affected releases, end date and acceptance test before using a staged transition. Regenerate internal contracts and change all consumers atomically. Preserve versioned external integrations, authentication, data export and recovery.

## Consequences

The [cutover register](../diwan/cutover.md) tracks removals separately from runtime qualification. The new domain crate owns independent decisions. A library test cannot certify deployment, UI parity, a connector or a restored installation.
