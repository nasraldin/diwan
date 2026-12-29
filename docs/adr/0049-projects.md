# ADR-0049 · Project management, Git, worktrees and code collaboration

Accepted target · 2026-12-30 · DIW-1016 · FR-384–403 · Delivery proposed under DIW-1028

## Decision

Adopt a modular Rust [project engine](../diwan/projects.md) with optional repositories, Scrumban by default, a transactional dependency DAG and disposable board projections. Use [six execution profiles](../diwan/project-operations.md), default Balanced, independently of product edition and authority. Extend ADR-0033, ADR-0034, ADR-0036–0039 and ADR-0041–0048.

Use [hardened Git and scoped forge adapters](../diwan/project-git.md). Default to trunk-based development with short-lived branches. Give every writing attempt an [independent writable workspace](../diwan/project-worktrees.md) within an enforced execution boundary. Protect the user’s clone. Predict overlap and [repair conflicts](../diwan/project-conflicts.md) without discarding either side. Require [independent evidence and verified integration](../diwan/project-integration.md) before advancing a protected target. A provider without the required guarantee cannot auto-merge.

## Consequences

A task survives replacement of all execution resources. Non-code delivery uses its own acceptance evidence. Uncertain external effects hold the affected path while independent work continues. Multi-repository delivery requires ordered verification and compensation. Ordinary boards, Git, worktrees, reviews and safety remain Community. Enterprise may add advanced centralized cross-organization governance.

Adopt [48 logical views](../diwan/project-registry.md), twelve features and [qualification criteria](../diwan/project-benchmarks.md). Compare Git CLI and gix on read workloads before choosing an optimized reader. No change to the prior workflow-engine qualification or the graph decision. Preserve beta evidence and [gate the rollout](../diwan/delivery.md#project-evidence-across-gates). This record grants no permission to merge this PR.
