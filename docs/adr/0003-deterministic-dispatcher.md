# ADR-0003 · Deterministic dispatcher, LLM planner on demand

**Status:** Accepted · 2026-10-29

## Context
A long-running "manager agent" holding project state fails exactly when it runs out of credits, and its decisions are hard to explain or test.

## Decision
Assignment, concurrency, retries, failover and budgets are decided by deterministic code (DispatcherWorkflow). LLM agents (Planner, Manager) are invoked per decision, read state from the database, and return validated proposals. Agents never self-select tasks.

## Consequences
- No single agent can strand the project; any model can act as planner.
- Every assignment is explainable and testable.
- Planner output must follow a JSON schema; invalid output is rejected.

## Alternatives
Pull-based agents picking from the backlog (races, duplicate work, poor role fit); persistent manager agent (credit exhaustion, opaque state).
