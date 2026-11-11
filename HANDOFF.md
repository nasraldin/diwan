# HANDOFF — DIW-859 Window controls centred over the collapsed sidebar

## Done
- `apps/desktop/src/main/window-buttons.ts`: pure `windowButtonInset` / `windowButtonPosition`.
  Expanded 24 px; collapsed 18 px (8 + (72 − 52) / 2); Arabic measures the same inset from the
  right edge.
- Bridge: `window.diwan.window.setSidebarMode(mode)` on channel `diwan:window:set-sidebar-mode`
  (`registerWindowIpc`, zod enum, page guard). No new dependency.
- `main.ts` keeps the mode and calls `placeWindowButtons` on mode change, resize and locale
  change. A new window starts expanded.
- `AppShell` reports the drawn mode, and `expanded` when it unmounts (screens without the shell
  have no rail). Narrow window: rail → collapsed; open overlay → expanded (`drawnMode`).
- `docs/12-design-system-and-brand.md` §5.1: new "Window controls" bullet.
- Tests: `window-buttons.test.ts`, `ipc.test.ts` (registerWindowIpc), `paths.test.ts` (preload
  channel), `sidebar-mode.test.ts`; `e2e/shell.e2e.test.ts` asserts the real button position
  (expanded, collapsed, Arabic, after resize).

## Not done / next
- The e2e runs on macOS only and was **not run** in the cloud session (Linux). Run
  `pnpm --filter @diwan/desktop test` on a Mac and check the new assertions in
  "Home shows Running now…".
- Screenshots under `e2e/screenshots/` are page captures without the native controls, so none
  changed.
- Commits carry no `Signed-off-by`: an agent cannot certify the DCO (CONTRIBUTING.md). The owner
  must add the sign-off before merge.

## Decisions
- The layout sizes repeat `layout/window-inset` and `layout/sidebar-collapsed` in the main
  process (it does not load `@diwan/tokens` at run time); a test keeps them equal to the tokens.
- The vertical position stays 24 px in both modes.

## Open questions
- DIW-859 has no row in `docs/15-roadmap-and-tasks.md` on `main` (no "Audit follow-up tasks"
  section there). This branch does not add one.
