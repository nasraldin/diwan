# HANDOFF — DIW-113 Desktop shell

Branch `diwan/DIW-113-desktop-shell` (worktree `/Users/nasr/Sources/diwan-wt/DIW-113`), merged with
origin/main 27194ff (DIW-110). PR open (see the PR for AC → evidence and the Figma difference list).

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

## Open questions (owner)
- Figma frames for: Start a run dialog, Language Switch in the app toolbar, signed-out state before an
  owner exists (until DIW-111 the app cannot create the owner).
- Brand aurora colours and effect styles as tokens?

## Next
- Independent review (coordinator), then HANDOFF removal and merge by the coordinator.
