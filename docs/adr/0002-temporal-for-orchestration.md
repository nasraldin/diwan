# ADR-0002 · Temporal for durable orchestration

**Status:** Accepted · 2026-10-29

## Context
Tasks run for minutes to days, wait for human approvals, wait for rate-limit resets, retry, and must survive crashes of any process.

## Decision
Model each task, approval, provider cooldown and planner proposal as a Temporal workflow (TypeScript SDK). Agent work runs as activities on runners; approvals are signals; cooldowns are timers.

## Consequences
- No hand-written retry/timer/state code; workflows resume after restarts.
- Built-in UI for debugging workflow history.
- One more service to run (Temporal + its DB) — acceptable for a DevOps owner.

## Alternatives
DBOS (durable workflows on Postgres, lighter — fallback option), BullMQ (queues, not workflows), Inngest/Restate (hosted-first or younger).
