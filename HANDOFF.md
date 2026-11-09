# HANDOFF — DIW-113 Desktop shell

Branch `diwan/DIW-113-desktop-shell` (worktree `/Users/nasr/Sources/diwan-wt/DIW-113`), merged with
origin/main 77613ab (DIW-109). **No PR yet** — checkpoint at the coordinator's request.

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
  dialog, Run view (header Pause/Stop, summary, Timeline, Terminal = xterm.js transcript, Files changed,
  Paused + Resume, Failed + Retry + log tail, details rail), Language Switch EN/AR live.
- Contracts: `RunSpec.folder`, `Run` gains adapter/taskKey/title/branch/folder (workItemId/profileId
  nullable), routes listRuns/startRun/getRun/listRunEvents/pauseRun/resumeRun/stopRun, `run.updated`
  event, error codes runner_unavailable/run_refused/run_not_active, `validation.runRefused*`, OpenAPI.
- Server: `runs` table (migration 0004_runs), pure projection `applyRunEvent`, run routes; resume =
  continuation run on the same branch (paused or failed → handed_off).
- Runner: local folder as main clone (validated: absolute, git top folder, not inside .diwan), base HEAD.
- i18n: all strings EN + MSA, validateCatalog clean, context args, fixture regenerated.
- Docs: 03 (routes, runs, §2.7b fuse, new §2.7c desktop shell), 04 Run, 13 deps, S01/S04 implementation notes.
- Tests: server `runs.test.ts` (5) + `projection.test.ts`; runner local-folder tests; desktop
  protocol/preferences/ipc/fuses tests; **e2e `apps/desktop/e2e/shell.e2e.test.ts` passed 6/6** (real
  Electron + embedded control plane + real RunnerDaemon with a test-only fake claude-code adapter:
  diwan:// page, file:// refused, sign-in, Home, start a run on a temp git folder, live timeline/terminal/
  files, pause, resume, stop, failed run), screenshots in `apps/desktop/e2e/screenshots/*.jpg`
  (EN/AR × light/dark per state, collapsed sidebar).

## Not verified yet / unfinished
- `pnpm verify` on the merged head: **green, 49/49 tasks** (after adding `folder: null` to the adapters contract harness).
- The e2e was last run before switching screenshots to CSS-scale JPEG and before the Retry change; the
  committed JPGs were down-converted from the 2× PNGs. Re-run the e2e to regenerate them.
- Packaged-app fuse evidence: run `pnpm turbo run package --filter @diwan/desktop` and read the fuses
  (`npx @electron/fuses read --app apps/desktop/release/mac-arm64/Diwan.app`) — not done.
- Figma-vs-screenshot difference list for the PR — not written. Known: toolbar Search/Pause all/Ask
  Diwan, Needs you, Since you last looked, rail, workspace switcher/projects not built (no data source);
  Language Switch placed in the app toolbar (no Figma frame); Start-run dialog composed from library
  parts (no Figma frame); terminal ANSI colours use nearest tokens (lapis/emerald/rose-300) instead of
  Figma's raw hex; aurora uses the Figma SVG assets.
- Independent review pass not done.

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

## Open questions (owner)
- Figma frames for: Start a run dialog, Language Switch in the app toolbar, signed-out state before an
  owner exists (until DIW-111 the app cannot create the owner).
- Brand aurora colours and effect styles as tokens?

## Next (exact)
1. `git fetch && git merge origin/main`, then `pnpm verify` again.
2. `pnpm turbo run build --filter=@diwan/desktop... && cd apps/desktop && rm -rf e2e/screenshots && npx vitest run e2e/shell.e2e.test.ts`; commit screenshots.
3. Package and read fuses (above) for AC evidence.
4. Fresh-context review, Figma comparison list, then open PR `DIW-113 Desktop shell: sidebar, Home, Run view, start a run on a local folder`.
