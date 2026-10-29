# S03 · Task detail · تفاصيل المهمة

**Purpose:** everything about one work item, with the next action obvious.

## Layout (desktop side sheet 640 px, expandable to full)

```
Header: AJR-142 · Status Badge · Priority · Size · [Primary action by state] · ⋯
Title (Title/L)
Tabs: Overview | Diff | Runs | Activity
Overview:
  Next action banner (by state, e.g. "Waiting for your approval to merge PR #48")
  Description (markdown)
  Acceptance criteria — Checkbox + text + evidence link (test, log, screenshot) · x/y met
  Details: Agent Chip (assigned profile) · Branch (Mono) · PR #48 ↗ · Labels (Tag) · Depends on / Blocks
  Handoff note (rendered HANDOFF.md, collapsible)
  Cost: $1.84 · 3 runs · 2 providers
Diff: file tree + Monaco diff, review comments inline (from Reviewer agent)
Runs: list of runs (stage, agent, provider, duration, cost, outcome) → opens S04
Activity: audit timeline (dispatcher decisions with "Why?", policy decisions, approvals, human actions)
```

## Primary action by state

| Badge | Primary action |
|---|---|
| Needs you (approval) | Review & approve → S05 |
| Needs you (question) | Answer (inline field) |
| Failed | Retry (with optional note) |
| Running | Open live run |
| In review | Open PR |
| Queued | Start now (policy permitting) |
| Done | — (secondary: Reopen) |

## Secondary actions (⋯)
Reassign profile · Change provider for next run · Pause · Split with Planner · Copy branch name · Open in editor · Delete (Backlog only).

## iOS
Full-screen push; tabs become a segmented control (Overview, Runs, Activity); Diff shows file list with per-file unified diff.

## Arabic
Mirrored; criteria text RTL; branch names, file paths, diff content always LTR.
