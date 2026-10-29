# ADR-0009 · Diwan Assistant with provider fallback and deterministic basic mode

**Status:** Accepted · 2026-10-29

## Context
The user wants to ask Diwan anything and act through conversation, including during first run, and the Assistant must not fail when provider credits run out.

## Decision
- The Assistant is a built-in agent profile with a provider chain, per-message tiering (quick vs deep) and transparent fallback; conversations are stored in Diwan, not in providers.
- Signed-in local agent CLIs detected on runners act as implicit accounts so the Assistant works from first run step C1.
- A deterministic **basic mode** (intent grammar, no model) covers core commands when no provider is available; an optional local model can be the last chain step.
- The Assistant fills forms and proposes actions; every action passes the policy engine and a confirmation card unless Auto. It never handles auth or secret fields.

## Consequences
Always-available help; predictable cost; one more grammar to maintain in EN/AR.

## Alternatives
Chat-only onboarding (fails with no provider, unsafe for credentials); no assistant (weaker UX). Rejected.
