# ADR-0041 · Tooling, MCP, skills and plugins

Accepted target · 28 December 2026 · Community · DIW-1016 · FR-224–243

Teams need to attach private tools, share methods and change integrations while projects run for weeks. Loading every implementation into Core ties startup, availability and authority to the least reliable dependency. Injecting every tool into every prompt leaks inventory and consumes context.

## Decision

Adopt one versioned public extension boundary across distributions. Use a [hybrid runtime and reversible package lifecycle](../diwan/extensions.md), a [Universal Tool Broker and bidirectional MCP](../diwan/tooling.md), and [portable skills with reviewed promotion](../diwan/skills.md). Resolve only authorized metadata, activate on demand and recheck each effect. Supervisor delegation conveys no additional rights. Keep the original package format and store normalized policy metadata separately.

## Consequences

Pay for schema validation, scoped grants and isolation at the boundary. Manage that cost through bounded discovery, idle release and [qualification](../diwan/extension-benchmarks.md). No arbitrary native plugin ABI, mandatory marketplace, implicit repository edits or trust by publisher name. Wasmtime remains a candidate. DIW-806 verifies formats and protocol revisions. DIW-1020 tracks [delivery evidence](../diwan/delivery.md#extension-evidence-across-gates) for [48 views](../diwan/extension-registry.md) and [ten features](../diwan/extension-operations.md). This record does not certify runtime support.
