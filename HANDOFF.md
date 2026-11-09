# HANDOFF — DIW-113 Desktop shell

Branch `diwan/DIW-113-desktop-shell` (DIW-113a). Task row: docs/15 DIW-113.

AC: sidebar, Home (Running now), Run view with xterm + timeline; start a run on a local folder ·
pause/stop · EN/AR switch · DOM types only in `apps/desktop` and `packages/ui` tsconfigs · page served
from a custom protocol and `grantFileProtocolExtraPrivileges` off (docs/03 §2.7b).

## Plan

### Split (recorded in docs/15 as DIW-113a / DIW-113b)
Two sequential PRs, each green on its own:

- **DIW-113a — renderer foundation and shell** (this branch)
  - `diwan://app/` custom protocol (`protocol.registerSchemesAsPrivileged` standard + secure,
    `protocol.handle` reading only files under `dist/renderer`, path-escape refused, explicit
    content types, CSP as a response header); `grantFileProtocolExtraPrivileges: false` in
    `electron-builder.config.mjs`; the IPC trust check moves from an exact `file://` URL to the
    `diwan://app` origin + main frame (the page routes by hash); navigation stays blocked.
  - Renderer: React + Vite (`apps/desktop/src/renderer`, built to `dist/renderer` by `vite build`),
    its own `tsconfig.renderer.json` with `lib: ["dom"]` + `types: []`; `packages/ui` tsconfig gets
    DOM lib. `tsconfig.base.json` untouched (test checks).
  - i18n/RTL plumbing: `createI18n` from `@diwan/i18n`, `<html lang dir>`, `data-theme` follows the
    OS; EN/AR switch per device (Device.locale is per device, docs/04), remembered by the main
    process in `preferences.json` in the data folder and exposed on the bridge.
  - `packages/ui`: library components the shell needs, mirroring Figma names/variants/props
    (Sidebar Mode=Expanded/Collapsed, Nav Item, Sidebar Group Header, Runner Item, Button,
    Icon Button, Status Badge, Agent Chip, Progress, Tab, Count Badge, Kbd, Banner/Alert…), tokens
    only, logical CSS only.
  - Shell: sidebar (272/72, ⌘\ toggle, auto-collapse < 1200 px as overlay), toolbar
    (breadcrumb, Pause all), content column (max 1280), routing Home / Run.
  - Evidence: Playwright (`playwright-core` `_electron`) snapshots EN·Light/EN·Dark/AR·Light/AR·Dark,
    expanded + collapsed, compared with Figma frames; test that the page is `diwan://app/…`, that a
    `file://` load and path escapes are refused, and the packaged fuse is off (fuse read from the
    packaged binary with `@electron/fuses` read API or the builder config test).

- **DIW-113b — runs: API, local runner, Home Running now, Run view, start a run**
  - contracts: `listRuns`, `getRun`, `listRunEvents`, `startRun`, `pauseRun`, `stopRun`
    (owner auth, OpenAPI), `StartRunRequest { runnerId, adapter, folder, title, prompt }`.
  - server: `runs` table (Drizzle migration) projected from run events in the same transaction as
    `EventLog.append`; `startRun` → `RunnerHub.startRun`; pause/stop → hub.
  - desktop main: owner session store (tokens encrypted with safeStorage) + API proxy so the
    renderer never holds a token; embedded local runner (enrolled through the owner session).
  - renderer: Home Running now (+ paused/offline/all-clear states), Run view (header, summary strip,
    Timeline / Terminal (xterm.js) / Files changed tabs, paused + failed states), Start run dialog
    with the native folder picker.
  - e2e: start a run on a temp git folder against the embedded control plane + runner with a
    test-only fake adapter; pause; stop.

### Decisions (with cost if wrong)
1. **Split in two PRs** — reviewability; cost: one more review round.
2. **Plain CSS files with `--dw-*` tokens, no Tailwind** — docs/13 names Tailwind+shadcn, but the
   tokens are already CSS variables and logical properties are easier to enforce in plain CSS; fewer
   deps. Cost if wrong: a later migration of component styles to Tailwind classes.
3. **Hash routing, origin-based IPC trust** — the URL changes with the route; trusting
   `diwan://app` + main frame keeps the bridge locked to our own page (only our handler serves that
   origin). Cost: none known.
4. **Language per device, kept by the main process** — Device.locale is per device; the shell needs
   it before sign-in. Cost: syncing it to the server's Device record later (DIW-111 sign-in sends it).
5. **Home and sidebar render only what has a data source today.** Needs you, Since you last looked,
   Usage today, Ready queue, workspace switcher and projects have no API before DIW-2xx/DIW-114;
   they are left out (not faked). Recorded per screen in the PR.

### Unknowns / open questions
- How a run is resumed (runner has no resume command; docs/04 §3.2 has Paused → Running). 113b.
- Run entity needs `workItemId`/`profileId`, which do not exist before the board (DIW-209). 113b.
- Signed-out state of the shell before DIW-111 lands. 113b.

## Done
- (nothing yet)

## Next
- 113a implementation.

## Verification
- (pending)
