# ADR-0038 · Resource management, performance and long-running reliability

Accepted target · 28 December 2026 · DIW-1016 · FR-127, FR-168–183

## Context

A personal desktop can host the authority and a runner. A team desktop may have neither. A laptop can withdraw capacity mid-run. Counting agents alone cannot distinguish a remote request from a local model, build or VM. Rebuilding an entire history on each event makes the cost of the same interaction grow with project age.

## Decision

**Every resource must have an owner, a budget, a lifecycle, an observable cost and a release mechanism.** Bound resident work by active demand and explicit limits. Measure the same interaction under matched load over time.

- Adopt the [global and local managers](../diwan/resources.md) as shared Rust modules under [ADR-0033](0033-diwan.md). The supervisor proposes priorities. The project authority reserves shared capacity. The device owner retains a local veto. A resource reservation conveys no permission to act.
- Ship six independent, live performance profiles. **Adaptive** is the initial performance choice across installations. [Personal Balanced](0035-installation-presets.md), Majlis, automation Balanced and on-demand Neo4j keep their distinct roles.
- Use [bounded execution and presentation](../diwan/resource-lifecycle.md), [RM-01–48](../diwan/resource-registry.md), [RM-X1–10 and CLI](../diwan/resource-operations.md). These are Community capabilities. Preserve the [supervisor](0036-supervision.md) and [security](0037-security.md) contracts through pressure and recovery.
- Adopt [performance goals and qualification](../diwan/performance.md). Calibrate per-platform thresholds before blocking on timing. Integrity, ownership and isolation failures block immediately. Record the [run history finding](../diwan/performance.md#run-history-evidence) separately.

## Consequences

Reject static agent counts as the only admission test, unbounded resident histories and automatic restarts as a substitute for cleanup. A global-only scheduler cannot see a sudden change on a device. A local-only scheduler cannot guarantee project fairness. Separate budgets and two checks cost coordination time. Measure that time, reservation expiry and unused capacity.

This supersedes the proposed single node-wide concurrency limit in [System resources](../platform/system-resources.md). Numerical examples are planning inputs. Implementation, target qualification and rollout remain subject to [G0–G6](../diwan/delivery.md#resource-evidence-across-gates).
