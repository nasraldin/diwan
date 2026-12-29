# ADR-0043 · Observability, diagnostics, reliability and self-healing

Accepted target · 29 December 2026 · Community · DIW-1016 · FR-264–283

A connected runner can be blocked. A healthy database can coexist with a frozen view. Raw memory growth can reflect a cache or a growing history. Operators need evidence that distinguishes these cases, even offline, with no AI, no graph service and no open dashboard.

## Decision

Build one resource-governed [Rust observability engine](../diwan/observability.md). Adopt structured Rust tracing, OpenTelemetry interoperability, optional OTLP export and six [diagnostic profiles](../diwan/telemetry.md) with Adaptive as default. Use bounded local recordings, time-limited investigations and a separate mandatory audit path. Require component health contracts and change impact evidence. Separate project planning, deterministic service supervision and external liveness checks.

Authorize only reviewed, versioned [recovery playbooks](../diwan/self-healing.md). Protect work, fence old writers, verify real progress after remediation and stop repeated repairs. Keep personal diagnostics private. Share only reviewed knowledge. Keep the seven recovery modes and diagnostic CLI accessible independently of the main UI where supported.

## Consequences

Bounded capture can miss detail. Expose dropped signals, sampling state and stale evidence. Reserve diagnostic overhead inside existing platform limits. An unavailable exporter cannot block execution. Mandatory audit failures still block actions requiring that record. Avoid a compulsory monitoring stack, a separate daemon per logical engine and routine model calls.

[Operator features and SLOs](../diwan/reliability-operations.md) · [48 views](../diwan/reliability-registry.md) · [Performance Inspector and qualification](../diwan/reliability-benchmarks.md) · [DIW-1022](../diwan/delivery.md#reliability-evidence-across-gates)

Acceptance covers architecture. The beta observations are narrower. Budgets, retention defaults and SLOs require calibration before enforcement.
