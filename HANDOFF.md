# Handoff — Design System & Desktop UI (`feat/design-system-and-desktop-ui`)

## Done
- **Central Design Tokens (`@diwan/tokens`, `DIW-943`)**:
  - Updated Figma variable export (`packages/tokens/figma/variables.json`, 7 collections / 357 variables: `Primitives`, `Accent`, `Color`, `Dimension`, `Language`, `Font options`, `Brand`) with `Readex Pro` (`font/sans`) and `IBM Plex Mono` (`font/mono`).
  - Rebuilt CSS (`tokens.css` with 8 colour modes across light/dark, colour-vision deficiency modes, high contrast, 6 accent palettes, and `:lang(ar)` typography rules), TypeScript (`resolveColor`, `cssVar`, full token maps), and Swift (`Tokens.swift`).
  - Updated unit & Swift tests (`packages/tokens/src/*.test.ts`, `packages/tokens/swift/Tests/DesignTokensTests/TokensTests.swift`).
- **Central UI Library (`@diwan/ui`)**:
  - Removed all `Geist` / `Geist Mono` font dependencies (`pnpm-workspace.yaml`, `packages/ui/package.json`) and updated `NOTICE` with `OFL-1.1` attribution for `IBM Plex Mono`.
  - Implemented Figma CSS & React components across `fonts.css`, `effects.css`, `base.css`, `icons.ts`, `brand-mark.tsx`, `window-controls.tsx`, `window-backdrop.tsx`, `kbd.tsx`, `primitives.tsx`, `shells.tsx`, `side-workspace.tsx`, `composer-controls.tsx`, `appearance.tsx`, `command-palette.tsx`, `menus.tsx`, `charts.tsx`, and `product-cards.tsx` using logical CSS properties and theme tokens only.
  - Added `packages/ui/src/design-system.test.tsx`.
- **i18n (`@diwan/i18n`)**:
  - Added 282 EN + Modern Standard Arabic UI keys (`packages/i18n/src/locales/{en,ar}.json`), argument samples and Arabic glossary forms (`packages/i18n/src/context.json`), and regenerated `packages/i18n/fixtures/icu-format.json`. Renamed UI-only settings keys under `prefs.*` to keep `settings.*` strictly bound to `@diwan/contracts`.
- **Desktop App (`apps/desktop`)**:
  - Added persistent `UiPreferences` schema/IPC (`theme`, `accent`, `colorVision`, `highContrast`, `backdrop`, `backdropImagePath`, `toolbarLabels`, `terminalFontSize`) and window controls / image picker IPC (`apps/desktop/src/main/*`).
  - Implemented `AppShell` (`app-shell.tsx`, `shell-context.tsx`, `side-panels.tsx`) with `WindowBackdrop`, `WindowControls`, `WorkspaceSwitcher`, `MachinesMenu`, `AccountMenu`, toolbar quick actions, `CommandPalette` (`⌘K`), `PauseButton` (`⌘⇧P`), Inbox (`S06`), local-node Assistant (`S16`), and Docked Side Workspace (`S25`).
  - Implemented live-API screens: `home.tsx` (`S01`), `board.tsx` (`S02` + `S03`), `run-view.tsx` (`S04`), `agents.tsx` (`S07`), `usage-view.tsx` (`S08`), `settings-modal.tsx` (`S09` + `S17`), `overview.tsx` (`S14`), `new-project.tsx` (`S15`), `library.tsx` (`S18`), `system.tsx` (`S26`–`S28`).

## Open / Backend Limitations (No Demo Data)
- Dedicated backend RPCs for project task boards/dependencies (`S02`/`S03`), approval resolution queues (`S05`), remote assistant inference (`S16`), multi-day historical usage windows (`S08`), workspace autonomy writes (`S09`), and external skill registries (`S18`) are not exposed yet on the Go node. Those screens read real `runs`, `runners`, `providerAccounts`, `workspaces`, `owner`, `usage`, `devices`, and `health` endpoints and display honest unavailable notices where write/query endpoints do not yet exist.
- Before merging: update the PR link placeholder in `CHANGELOG.md` once the PR is opened, refresh VM e2e screenshots for `docs/user-guide/` if required (`pnpm e2e` + `node scripts/user-guide/copy-screenshots.mjs`) or include the `User guide:` waiver in the PR body, and remove this `HANDOFF.md` in a final commit (`docs/16 §2`).
