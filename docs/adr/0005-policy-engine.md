# ADR-0005 · Own policy engine, two-layer enforcement

**Status:** Accepted · 2026-10-29

## Context
Autonomy (Off/Ask/Notify/Auto) must be configurable per scope with conditions, and must hold even if an agent is prompt-injected.

## Decision
A small pure-TypeScript policy engine (`decide(action, ctx)`) used by workflows, and compiled into runner-side controls (agent hooks, sandbox modes, command and path guards). Global locks for dangerous actions. Cedar is the upgrade path if rules outgrow the engine.

## Consequences
- Policies are testable and replayable (`policy test`).
- Enforcement does not depend on model compliance.

## Alternatives
Cedar now (more power than needed initially), OPA/Rego (heavier, less ergonomic in TS), prompt-only rules (not a security control).
