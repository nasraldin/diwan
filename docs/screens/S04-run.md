# S04 · Run (live) · التشغيل

**[Target supervision behavior](../diwan/continuity.md).** Distinguish heartbeat, meaningful progress and an uncertain effect. Link to the last confirmed checkpoint.

> **Beta screen reference.** Preserve the actions, states and evidence that remain applicable. [Workspace styles](../diwan/workspaces.md) own layout, navigation and visual design. The frame below is not a template for new work.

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

## Run details rail: approved additions
Approved on 11 November 2026, not yet designed or built: the rail gains Environment (with the model the agent reports), Context usage, Loaded tools and tool servers, Instruction files and Changes. The Timeline gains each step's state and duration. Content and states: [run details and context usage](../platform/run-details-and-context.md) (FR-90, DIW-758–764). A Share action (export to a file) is approved separately: [sharing a run](../platform/run-sharing.md) (FR-91, DIW-765–768).

## Special states
- **Waiting (question):** amber card at top of Timeline with the question and answer field.
- **Rate limited:** "Claude limit reached · resets 14:00 · Codex continues from checkpoint a3f9c21" with link to the new run.
- **Paused:** banner with Resume.
- **Failed:** error summary + last 20 log lines + Retry.

## iOS
Timeline only (plus Files); composer at bottom; Pause/Stop in toolbar; starting a Live Activity is automatic for runs you open.


Design (Figma — iOS & iPadOS › 04 · Live run), section `24:73`, every row in the four variants: Timeline running · Waiting for an answer · Files changed · File diff (LTR in Arabic) · Stop confirm · Handed off · Paused · Failed. [DIW-008 evidence](../design-evidence/DIW-008/README.md).
## Arabic
UI mirrored; terminal, file paths, commands and logs LTR.

## Design (Figma — Desktop App › 04 · Agents & Runs)
Section `101:53202`, with every row in **EN·Light · EN·Dark · AR·Light · AR·Dark**:
- Timeline · running
- Waiting for an answer (the Question Card sits at the top of the timeline)
- Terminal · live (LTR in Arabic too)
- Terminal · Arabic text: Arabic file names, a commit message and output, joined and ordered inside the left-to-right frame ([terminal](../platform/terminal.md#arabic))
- Files · thread on a line: an open thread between two lines of the diff ([discussion](../platform/discussion.md))
- Terminal · take over, with a confirm dialog
- Files changed (file list and the diff of the selected file)
- Rate limited · handed off (Handoff alert with *Open new run*; the timeline ends with the decision)
- Paused (warning banner; *Resume* is the only resume action, and the header drops *Pause*)
- Failed (error alert with *Retry* and the read-only log tail)

Layout:
- **Header** (full width): Agent Chip, status and provider on the start side; elapsed time, cost, *Pause*, *Stop* and ⋯ on the end side.
- Below the header: the title with its Mono key, then a summary strip (activity, criteria progress, checkpoint, runner).
- **Columns:** the main column is 760 px (tabs, content, composer). The 320 px end rail holds the acceptance criteria and the run details.
- **Finished runs** (handed off or failed) hide the composer and the *Pause* and *Stop* controls.

Arabic diff stats are written as words («أُضيف 125 سطرًا وحُذف 21») instead of signed number runs, which don't keep their order in RTL.


**Sidebar collapsed** ([12 §5.1](../12-design-system-and-brand.md)): an extra row at the end of the section, in all four variants, with the 72 px icon rail. Frame names include “Collapsed”. Here the timeline column grows from 760 to 928; the rail stays 320.

## Implementation (DIW-113)
Built in `apps/desktop` from section `101:53202`: header across both columns (Agent Chip, Status Badge, elapsed, cost, *Pause*, *Stop*), title with its Mono key, summary strip (activity, criteria when there are any, checkpoint, machine), Timeline (one Timeline Event per run event), Terminal (xterm.js, read-only, in the app theme and recoloured in place when it changes ([terminal › theme](../platform/terminal.md#theme)), left to right in Arabic: the run's commands, tool calls and errors — raw agent output stays in the run log on the machine; agent text is shown inertly, its control characters as visible symbols, one row per line with `…` where it is cut, so it cannot move the cursor, rewrite earlier lines or fake a result or a row; the Timeline shows agent text without the bidi controls that would reorder it, [14 §2](../14-security-and-privacy.md#2-threats-and-mitigations)), Files changed (the list; no diff yet), Paused (banner with *Resume* under the tabs, its body giving the reason — the owner, the runner shutting down, the outbox cap, the limit, the machine restarted or removed; no *Resume* on a removed machine; a new run continues on the same branch from the checkpoint once the machine has sent its last event), Failed (Inline Alert with *Retry* under the tabs and the log tail on Timeline; Terminal and Files changed stay reachable). Run errors show the desktop's own EN/AR text for the failure codes it knows, otherwise a general sentence with the original English under *Details*, the run details rail (the folder by name, its full path on hover), EN/AR × Light/Dark. Not yet: the composer, Take over, Waiting for an answer, the handoff alert with *Open new run*, acceptance criteria (folder runs have none) and the file diff. Screenshots: `apps/desktop/e2e/screenshots/s04-*`.

## Implementation (DIW-114)
The header's cost and the run details show the run's usage: *Tokens* (input · output · cache) and *Cost so far* with how sure it is: `$0.42 · exact` (API), `≈ $0.42 · estimate` (a subscription's cost-equivalent), *No price for these tokens* (Codex reports no model), or *No usage reported yet* (never “$0.00”). Home's Running now rows show the same in one short line. Usage an agent reports outside the bounds ([06 §7](../06-agents-and-providers.md)) shows on the timeline as an error with its own EN/AR text. Screenshot: `apps/desktop/e2e/screenshots/s04-run-unpriced.*`.

**Flow states (DIW-012):** iOS & iPadOS › 04 · Live run, section *S04 · Flow states (DIW-012)*: the AJR-142 run resumed after an answer from the notification (F2, `92:9290`). Every row is in EN·Light · EN·Dark · AR·Light · AR·Dark; prototypes: [DIW-012 evidence](../design-evidence/DIW-012/README.md).

## Desktop UI on this branch

The run design preview covers the timeline, terminal transcript, changed files, run details, handoff, pause, failure and question states.

In the durations view, the timeline ends at the last event included by the selected filter.

The Run design preview shows the activity strip, timeline and durations, acceptance criteria and run details. Files changed opens a diff and its line discussion. The terminal uses example output and the takeover dialog switches that example to editable input. Paused, failed and handoff runs use their own banners and actions. [Frame audit](../design/desktop-frame-audit.md#04--agents--runs)

In the Run preview, opening the replacement run after a provider handoff keeps the same work item, branch, checkpoint and acceptance criteria. The Details tab shows the replacement provider.
