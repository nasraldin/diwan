# S04 · Run (live) · التشغيل

**Purpose:** watch, steer or stop one agent run. FR-13–FR-18.

## Layout (desktop)

```
Header: Agent Chip (Builder · Codex) · Status Badge · AJR-147 title · elapsed 12:41 · $0.42 · [Pause] [Stop] ⋯
Summary strip: activity line ("Writing tests for refund rules") · Progress 3/5 criteria · checkpoint a3f9c21 · runner MacBook
Main (tabs): Timeline | Terminal | Files changed
  Timeline: human-readable steps (read files, edited cancel.ts, ran tests ✓ 42 / ✗ 1, asked a question…), tool calls collapsed
  Terminal: xterm.js live view (desktop only); "Take over" opens interactive input with confirmation
  Files changed: list + mini diff
Footer composer: "Send a message to the agent…" (redirect) — Enter to send
```

## Special states
- **Waiting (question):** amber card at top of Timeline with the question and answer field.
- **Rate limited:** "Claude limit reached · resets 14:00 · Codex continues from checkpoint a3f9c21" with link to the new run.
- **Paused:** banner with Resume.
- **Failed:** error summary + last 20 log lines + Retry.

## iOS
Timeline only (plus Files); composer at bottom; Pause/Stop in toolbar; starting a Live Activity is automatic for runs you open.

## Arabic
UI mirrored; terminal, file paths, commands and logs LTR.
