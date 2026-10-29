# 01 · Vision & principles

## Vision

> One calm place where I hand work to a council of AI agents, see exactly what each of them is doing, and step in only when my judgement is needed — from my desk or my phone, in Arabic or English.

A *diwan* (ديوان) was the office where the work of the state was recorded, assigned and decided. Diwan does the same for AI coding agents: work is registered on a board, assigned to the right agent, tracked to completion, and brought to you for the decisions that matter.

## Who it is for

Exactly one user: a senior engineer and DevOps lead who uses several coding agents every day across work and personal projects. That single-user scope is a feature:

- no multi-tenancy, billing, sign-up or admin console;
- one private control plane on infrastructure the user owns (VPS / homelab), reached over Tailscale;
- every design decision can optimise for **one person's attention**.

## Problems we solve (and how we measure)

| Problem today | Diwan outcome | Measure |
|---|---|---|
| One terminal per agent, no overview | One board + one live view of every run | Zero terminals needed to know status |
| Agent hits limit → work stalls until reset | Automatic checkpoint + handoff to another provider | Median stall after a limit < 2 min |
| Can't follow up away from the machine | iOS app + Telegram with questions, approvals, live runs | Any approval answerable in < 30 s from phone |
| Skills/rules configured per agent | One skills registry compiled into each agent's format | One edit updates every agent |
| No view of credits and tokens | Usage per provider, project, task and agent | Every run has tokens and cost attached |
| Can't trust that work is "really done" | Mechanical verification before anything reaches you | 100% of "Awaiting you" items have green CI + review + criteria evidence |

## Principles (rules we never break)

### P1 · Agents are disposable, state is not
The board, git and the handoff note are the source of truth. An agent session can die, run out of credits or be replaced at any moment without losing work. **Every run must leave a checkpoint commit and an updated `HANDOFF.md`.**

### P2 · The supervisor is deterministic code
Assignment, concurrency, retries, failover and budgets are decided by the dispatcher (plain code + workflow engine). LLMs are called for *judgement* — planning, re-planning, triage, summaries — and their output is data that the dispatcher validates.

### P3 · Autonomy is explicit and enforced
Every action has a mode: **Off · Ask · Notify · Auto**. Modes resolve through scopes (global → workspace → project → agent → task) and are enforced at two layers: the workflow engine *and* the runner (agent hooks, sandbox, command allow-lists). An instruction in a prompt is never a security control.

### P4 · Agents can never raise their own permissions
Agents may read settings and propose changes. Any policy change is itself an action whose mode is **Ask, locked at global scope**.

### P5 · Verification over trust
"Done" means: CI green, independent review passed (different agent, ideally a different provider), every acceptance criterion linked to evidence, no secret leaked, diff within limits. The QA agent proves; it does not claim.

### P6 · Attention first, data second
Every screen answers, in order: *what needs me → what is running → what changed since I looked.* Raw logs are always one click away and never the first thing shown.

### P7 · One concept, one name, two languages
Arabic and English are equal. Every concept has one name in each language ([glossary](glossary.md)). Layout mirrors for Arabic; code, IDs, logs and costs stay left-to-right.

### P8 · Local secrets, remote control
Code and credentials stay on the runner machines. The control plane stores metadata, events and logs — never API keys or repository contents beyond diffs needed for review.

### P9 · Calm by default
Few colours, generous space, one primary action per surface, notifications grouped per task, quiet hours respected. Diwan should lower stress, not add a new dashboard to babysit.

### P10 · Build it with itself
From phase 1 onward, Diwan's own backlog is managed in Diwan. If the tool does not help build itself, it will not help anywhere else.

## Non-goals

- Selling Diwan, supporting other users or teams.
- Replacing GitHub or GitLab (change requests, CI and protection stay on the host; Diwan configures and drives them).
- Writing its own coding agent or model. Diwan orchestrates existing agents.
- A general-purpose project-management tool for non-code work.
- Windows-native apps (web covers them).
- Android before Phases 0–5 are complete — native Android (phone + tablet) is planned as Phase 6, on hold ([ADR-0010](adr/0010-ipad-and-android.md)).
