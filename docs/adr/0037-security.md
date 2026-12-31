# ADR-0037 · Device ownership, least privilege and isolated execution

Accepted target · 28 December 2026 · DIW-1016 · FR-152–167

## Context

A shared laptop runs project work alongside private accounts. A planner may be wrong, a tool may return hostile content, a delegated run may lose its coordinator and an approved dependency may change. Neither a trusted model nor a private network makes arbitrary execution safe.

## Decision

Adopt zero trust, least privilege, just-in-time grants, separation of duties, continuous authorization, explicit scoped trust, layered defenses, secure defaults and fail-closed protected operations. Assume compromise of individual components. Require independent project and local enforcement before enabling unattended execution. Protect the human's ability to stop sharing. Keep the full baseline, seven profiles, ten security features and security center in Community without mandatory paid infrastructure.

- [Authority](../diwan/security.md) preserves [ADR-0005](0005-policy-engine.md), [runner identity](0015-runner-identity-and-channel.md) and [installation roles](0032-member-roles.md). Agent output is a request. Authorization belongs to trusted code.
- [Isolation](../diwan/isolation.md) refines [ADR-0018](0018-node-authority-and-isolated-execution.md). Only an enforced OS or stronger boundary qualifies as an execution sandbox. A Git worktree organizes changes within a workspace. L0 performs no workload execution. Select verified controls by risk, never by availability alone.
- [Data and AI safeguards](../diwan/data-trust.md) govern providers, knowledge, tools and presentation. [Incident operations](../diwan/security-operations.md) constrain [autonomous recovery](0036-supervision.md). Denials follow the protected resource across handoff.
- Use [SEC01–60](../diwan/registries.md#security-views) as projections of existing authorities. Require [qualification evidence](../diwan/security-benchmarks.md) before advertising enforcement.

## Consequences and alternatives

A prompt-only defense leaves tool effects uncontrolled. Central-only checks cannot enforce a device owner's narrower rules. One VM per read wastes resources. Prefer a text broker for inert reads and verified isolation for execution. Unsupported restrictions exclude the runner. Recovery may wait for trustworthy evidence or an authorized human. Neither a compromised host administrator nor an uncooperative external service can be made safe by a local checkbox. Remove affected resources from eligibility.

No runtime migration ships with this decision. Retain beta behavior and reference fixtures. Evaluate native Rust, Cedar and OPA/Rego against the same decisions before selecting an implementation. Keep provider versions, thresholds, wire formats and support claims subject to evidence. Do not weaken policy during migration or enable two writers.
