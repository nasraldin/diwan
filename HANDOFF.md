# HANDOFF — DIW-113 Desktop shell

Branch `diwan/DIW-113-desktop-shell` (worktree `/Users/nasr/Sources/diwan-wt/DIW-113`), merged with
origin/main f6629e9 (DIW-401 policy engine, runner git hardening #33, Apache-2.0 #37). PR #35: https://github.com/nasraldin/diwan/pull/35 — review fixes R1–R9 done.

AC: sidebar, Home (Running now), Run view with xterm + timeline; start a run on a local folder ·
pause/stop · EN/AR switch · DOM types only in `apps/desktop` and `packages/ui` tsconfigs · page from a
custom protocol and `grantFileProtocolExtraPrivileges` off.

## Done (all committed)
- **One PR, not a split** (changed from the plan: a foundation PR would have shipped an empty Home).
- `packages/ui`: library components mirroring Figma (Icon — all 95 library icons, Nav Item, Sidebar,
  Sidebar Group Header, Runner Item, Glass Icon Button, Breadcrumb, Count Badge, Avatar, Agent Chip,
  Status Badge, Capsule Button, Run Row, Empty State, Banner, Inline Alert, Tabs, Timeline Event,
  Key Value Row, Criteria Progress, Terminal, Text Field, Language Switch, Dialog (Radix)). Plain CSS on
  `--dw-*` tokens; tests: logical CSS only, no raw colours outside `effects.css`, DOM types only here.
- `apps/desktop` main: `diwan://app/` protocol (`src/main/protocol.ts`, CSP header, path guard),
  fuse `grantFileProtocolExtraPrivileges: false`, IPC trust = `diwan://app/index.html` main frame,
  `preferences.json` (language per device), owner session in main (`session.ts`, safeStorage-encrypted
  `session.bin`, refresh, sign-out on 401/locked), API proxy limited to `PAGE_ROUTES`, event stream
  forwarder (`event-stream.ts`), folder picker, traffic lights on the start side (right in Arabic).
- Renderer (React + Vite, `src/renderer`, own tsconfig with DOM): starting surface, S12 sign-in
  (password, wrong password), shell (sidebar expanded/collapsed/auto-collapse overlay, ⌘\, machines),
  Home Running now (rows, empty, loading, error, offline banner, paused rows, Pause per row), Start-run
  dialog, Run view (header across both columns with Pause/Stop, summary, Timeline, Terminal = xterm.js
  transcript, Files changed, Paused + Resume under the tabs, Failed + Retry + log tail with tabs kept,
  details rail), Language Switch EN/AR live.
- Contracts: `RunSpec.folder`, `Run` gains adapter/taskKey/title/branch/folder (workItemId/profileId
  nullable), routes listRuns/startRun/getRun/listRunEvents/pauseRun/resumeRun/stopRun, `run.updated`
  event, error codes runner_unavailable/run_refused/run_not_active, `validation.runRefused*`, OpenAPI.
- Server: `runs` table (migration 0004_runs), pure projection `applyRunEvent`, run routes; resume =
  continuation run on the same branch (paused or failed → handed_off).
- Runner: local folder as main clone (validated: absolute, git top folder, not inside .diwan), base HEAD.
- i18n, docs (03, 04, 13, S01/S04 notes), tests (server, runner, desktop units, e2e).
- Session 2 (this builder): errors are kept as message keys so they follow a live EN/AR switch
  (sign-in, Home, Start a run, Run view — a real bug); e2e now covers Offline for real (kills the
  control plane's server, banner, reconnect), Start a run and Wrong password in all four variants;
  Figma comparison fixes (S04 layout, failed keeps tabs, banners under tabs, folder by name, Arabic
  terminal status isolated + Readex Pro fallback); 52 screenshots (13 states × EN/AR × light/dark);
  packaged app fuses read and diwan:// checked in the packaged build.

## Review fixes (independent review of ee75783, builder 3)
- R1 (blocker): runner emits `paused { reason }` as a paused run's last event; server reconciles on
  hello (`apps/server/src/runs/reconcile.ts`: runs the machine no longer has → paused
  `machine_lost`; runs ended here that it still has → stopped there); revoke pauses its runs
  (`machine_revoked`); Stop ends a run here when the machine lacks it, is revoked or offline
  (chosen: "end without the machine", documented in docs/03 §2.1 Runs); Pause on a run the
  machine lacks pauses it here. Tests: server `routes/runs.test.ts` › "runs whose machine is
  gone (DIW-113 R1)" (7), runner `runs.test.ts` R1 shutdown + recover, e2e "pauses a run its
  machine dropped (the runner restarted)…".
- R2: `runs.machine_done`; resume → 409 `run_still_stopping` until the machine's last event.
- R3: `run.detail.runner` → Machine / الجهاز.
- R4: `RunEvent error.code` (runner failure codes, optional for adapters/older runners); desktop
  maps known codes to `run.error.*` EN/AR, unknown → general sentence + LTR Details block.
- R5: `<bdi>` on titles, activity, timeline free text; `dir="auto"` on Start-a-run title/prompt.
- R6: `run_already_paused`, `run_not_paused`, `run_still_stopping`; `run_not_active` only for ended.
- R7: Tabs aria-controls only on the selected tab; Language Switch roving tabindex + arrows;
  overlay sidebar focus trap + return; Home Pause shows the machine's refusal reason.
- R8: event stream ignores+logs malformed frames; resumes from `event-cursor.json`
  (cursor_ahead probe → 0). Tests `src/main/event-stream.test.ts`.
- R9: Start-a-run copy (branch + worktree in the folder's repository); `RunSpec.newBranch` +
  `branch_exists` refusal; Retry vs Resume prompts; agent names from `account.provider`;
  `..x` check with path semantics. Migration 0004_runs regenerated (unmerged) with
  `pause_reason` + `machine_done`.

## Fix-verification follow-ups (R10–R13, builder 3)
- R10: `paused{rate_limited}` now pauses the run (reason rate_limited, resumable); the banner
  gives the reset time from the last `rate_limited` event. Tests: projection R10, runs.test R10,
  e2e "pauses a run at its account's limit with the reset time, and resumes it (R10)".
- R11: Resume on `machine_revoked` → 409 `run_machine_removed` before creating anything.
- R12: heartbeats' `activeRuns` → runs ended here are stopped on the machine, once per
  connection (`RunnerHub.stopStale`). Test: runs.test R12 (timeout → heartbeat → stop).
- R13: once paused, `question`/`rate_limited` replays don't move the row back. Tests: projection
  R13, runs.test R13.
- Cosmetic: summary strip per pause reason (`run.paused.summary.*`); a paused run's elapsed
  time stops at its last event.
- All six new tests seen failing on the previous code (stash check).
- Merged origin/main twice (25bd950, f6629e9): runner HardenedGit kept with local folders (top
  folder checked by HardenedGit), `newBranch`/`branch_exists`, paused event; i18n/messages from
  both sides; EN/AR text for GIT_REFUSED and GIT_CHANGED; packages/ui keeps Apache-2.0. Merged
  head: `pnpm verify --force` 49/49, shell e2e 9/9, app e2e 1/1 (one earlier run hit the known
  argon2 recovery-codes timeout under load ~57).
- Commits are signed off from now on (`git commit -s`, docs/16 §7).
- Verification: CI green on 26d4c14; shell e2e 9/9 (four runs in a row after the Home-settle
  wait); desktop suite 176 passed / 11 skipped. Local `pnpm verify --force` failed twice on
  desktop control-plane integration tests (start timeouts, different test each time) while the
  machine's load average was ~40 from other agents; they pass alone and in CI.

## Verification (merged head)
- `pnpm verify --force`: 49/49 tasks; `e2e/shell.e2e.test.ts` 7/7; `e2e/app.e2e.test.ts` 1/1.
- Packaged `release/mac-arm64/Diwan.app` (`@electron/fuses` 1.8.0 read): GrantFileProtocolExtraPrivileges
  Disabled, RunAsNode Disabled, OnlyLoadAppFromAsar Enabled, EmbeddedAsarIntegrityValidation Enabled.
  Launched over CDP: page `diwan://app/index.html`, `fetch("file:///etc/hosts")` refused, bridge present,
  no process left after quit.

## Decisions (cost if wrong)
1. Session in the main process, page never holds tokens (cost: DIW-111 must use `window.diwan.session`).
2. Minimal S12 password sign-in built here (overlaps DIW-111; cost: small rework there).
3. Runs on a local folder have no work item/profile; key `RUN-<n>` (cost: migration when the board lands).
4. Resume/Retry = continuation run with `handoffFrom` (runner has no same-run resume).
5. Terminal shows a transcript of run events (no raw-output channel exists; P8 keeps logs on the machine).
6. No embedded runner yet (DIW-112 enrolls this Mac); e2e uses a separately enrolled RunnerDaemon.
7. Plain CSS instead of Tailwind; Figma effect styles kept once in `packages/ui/src/styles/effects.css`
   (effect styles have no token export) and Mono font family literal (`font/mono` not exported yet).
8. Language autonyms (EN / عربي) are fixed in the Language Switch component, as in the library.
9. Offline banner body says “Diwan reconnects on its own” instead of Figma's “Changes are saved and
   sent when the connection is back”: nothing is queued offline yet, so Figma's line would be untrue
   (cost: copy change when an outbox exists).
10. Run details show the folder's name with the full path on hover (a long path wrapped to 7 lines).
11. Stop with the machine offline ends the run here at once ("end without the machine") and the
    machine is told to stop it when it reconnects, rather than a `cancelling` state (cost: an agent
    on a machine that never comes back keeps its sandbox until someone cleans it up).
12. A new run whose branch already exists is refused (`branch_exists`) rather than suffixed: the
    server owns the branch name (cost: one failed start after a data reset; the next start gets a
    new key).
13. A paused run's machine-done flag is internal (not in `Run`); the page learns of a too-early
    Resume from `run_still_stopping` (cost: a button that answers "try again shortly").
14. The terminal transcript keeps the runner's English error text (it is a log, left to right);
    the alert and timeline use the localized text.
15. Migration 0004_runs was regenerated in place (never on main): a dev data folder that ran the
    earlier 0004 must be reset.

## Open questions (owner)
- Figma frames for: Start a run dialog, Language Switch in the app toolbar, signed-out state before an
  owner exists (until DIW-111 the app cannot create the owner).
- Brand aurora colours and effect styles as tokens?

## Next
- Independent review (coordinator), then HANDOFF removal and merge by the coordinator.

## Final state (coordinator, 2026-11-09)
- Independent review: r1 CHANGES REQUIRED (R1 stuck-Running runs + R2–R9) → r2 APPROVE with R10–R13 → r3 APPROVE at 340bb30 (server 376, runner 136, desktop 176, shell e2e 9/9; hostile local-repo probe confirmed #33 git hardening applies to local-folder runs). CI green. Main f6629e9 included.
- Follow-ups: Figma frames for Start-a-run dialog, toolbar Language Switch and the pre-owner signed-out state (owner/design); aurora colours as tokens (owner); event-stream retry loop if the server log is reset while connected; load-related test flakes (totp argon2 timeout, control-plane kill/restart, e2e) → flake fix PR; deferred screens per PR table (DIW-111/112/114/205/212–217/403–408/505/508).
