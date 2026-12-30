# ADR-0051 · Quality assurance, testing, review and verification

Accepted target · 2026-12-30 · DIW-1016 · FR-424–443 · Community

## Context

A builder can misunderstand a requirement, test that misunderstanding, and report success. A green branch can also fail when combined with its predecessor. More model votes or a higher line coverage percentage cannot establish either behavioral correctness or the identity of the published result.

## Decision

Adopt a modular Rust [Quality Engine](../diwan/quality.md) for independent planning, execution coordination, evidence validation and gate evaluation. Preserve [GQ-01–20](../diwan/project-integration.md#twenty-quality-gates) as the single gate catalogue. Integration Authority alone conditionally publishes an eligible candidate. Keep technical verification, integration, business acceptance, release and deployment distinct.

Use [Balanced](../diwan/quality-operations.md) for new projects and Performance Critical for Diwan. Require independent verification for code changes. Keep mandatory controls across every preset, budget, retry and transfer. Test requirements independently of implementation, challenge test integrity, compare verified baselines and invalidate stale evidence. Keep core functionality in Community, including offline review with one authorized model and separate sessions where policy permits.

## Consequences

Independent runs and protected baselines cost time and storage. Bound scope using measured [selection and regression checks](../diwan/quality-regression.md) and expand on uncertainty. Missing authority or evidence can delay a change. Keep independent work moving. Correct confirmed defects at source. Retire obsolete pre-release behavior through a reviewed contract change.

Extend FR-68, DIW-406 and DIW-716–718. [DIW-1030](../diwan/delivery.md#quality-evidence-across-gates) tracks qualification including queued CI. The [48 views](../diwan/quality-registry.md), [12 features](../diwan/quality-operations.md), [benchmarks](../diwan/quality-benchmarks.md) and lab describe the target. This record enables no runtime, branch protection or release permission.
