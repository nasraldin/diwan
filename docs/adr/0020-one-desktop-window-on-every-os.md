# ADR-0020 · One desktop window design on every operating system

**Status:** Proposed — the owner stated the direction on 15 November 2026; it becomes *Accepted target* when the owner approves this record. Nothing here is built beyond what [Context](#context) names.

## Context

The desktop app is an Electron app ([ADR-0004](0004-electron-desktop.md)). On macOS it already hides the system title bar and places the system's own window buttons inside the sidebar (`titleBarStyle: "hiddenInset"` and `trafficLightPosition` in `apps/desktop/src/main/main.ts`; the positions are in [12 §5.1](../12-design-system-and-brand.md#51-sidebar-modes-and-page-layout-desktop)).

Linux and Windows builds are approved (DIW-888–890, [plan](../superpowers/plans/2026-11-14-desktop-platforms-and-e2e-vms.md)). That plan covers builds, process supervision, secrets and paths. It does not say what the window looks like on those systems.

On 15 November 2026 the design system briefly held a draft that gave each system its own title bar above the window, with the system's caption buttons, as well as the controls in the sidebar. The owner rejected it: it showed the window controls twice, and it made three designs out of one.

## Decision

1. **One window design.** The app draws its own window: a frameless window with no system title bar on macOS, Linux and Windows. Layout, spacing, materials and the backdrop are the same on all three. The specification is [desktop window](../platform/desktop-window.md).
2. **One set of window controls, in the sidebar.** Close, minimise and zoom sit at the top of the sidebar on the start side, as they do on macOS today. No second set appears anywhere.
3. **How they are drawn.**
   - macOS keeps the system's own buttons, placed by the app at the designed position (confirmed by the owner, 16 November 2026). They already match the design, and they keep the system's hover symbols, accessibility names and full-screen behaviour.
   - Linux and Windows have no such buttons in a frameless window, so the renderer draws the same three controls (library part *Window Controls*) and the main process performs the action.
4. **What still differs per system** is limited to what the system owns: the text of shortcut labels (⌘ or Ctrl, ⌥ or Alt), the tray or menu-bar icon the system shows, and system dialogs.

## Consequences

- The Linux and Windows runtime tasks (DIW-889, DIW-890) gain a window-chrome part: frameless window, drag regions, drawn controls, resize edges, and the system behaviours a frameless window loses and must get back (snap layouts and Aero Snap on Windows, tiling and the window menu on Linux). These are DIW-894 and DIW-895.
- The same end-to-end tests cover the window on every system ([plan constraint](../superpowers/plans/2026-11-14-desktop-platforms-and-e2e-vms.md#global-constraints)): a platform difference is a tested branch, never a skipped test.
- Drawn controls must be reachable by keyboard and named for screen readers, and the window must still close, minimise and zoom from the system's own shortcuts.
- Windows and Linux users see macOS-style round controls. The owner accepted this on 15 November 2026; a neutral Diwan-styled set is a later design choice that changes one library part and no layout.

## Alternatives considered

- **A system title bar per platform**, with the system's caption buttons. Rejected by the owner: duplicate controls, three designs, and the app's toolbar pushed down by a bar that carries no Diwan content.
- **Draw the controls on macOS too.** Rejected for now: it would replace buttons that already match the design with copies that lose system behaviour. It stays possible, because the position and size are the same.
- **`titleBarOverlay` on Windows** (system buttons over app content). Rejected: the buttons sit at the window's end corner and cannot move into the sidebar or mirror for Arabic.
