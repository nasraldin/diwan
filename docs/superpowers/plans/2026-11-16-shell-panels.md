# Shell panels Implementation Plan

> **For whoever implements this:** follow [`AGENTS.md`](../../../AGENTS.md) and the [engineering standards](../../engineering/engineering-standards.md). One task is one pull request, made by the session that owns it. No skill is required: none is adopted ([AI skills](../../engineering/ai-skills.md)). Steps use checkbox (`- [ ]`) syntax.

**Goal:** the desktop window has a notifications panel and a side workspace on its end side, opened from the toolbar, resizable, in English and Arabic, light and dark. Notifications can be marked read, archived and cleared. The side workspace shows the built-in browser, the terminal, changes and the other tools in tabs, and the workspace's own views, in tabs, and can be docked at the side or along the bottom, fill the page area or be its own window.

**Spec:** [shell panels](../../platform/shell-panels.md) (FR-110). Decision: [ADR-0021](../../adr/0021-side-workspace-and-built-in-browser.md). The window they live in: [desktop window](../../platform/desktop-window.md) (FR-109).

**Plan status:** proposed on 16 November 2026 from the owner's stated direction of the same day. The design is drawn in the design system and not published ([design handoff](../../design/HANDOFF.md#shell-panels-notifications-and-the-side-workspace-2026-11-16)). No task is approved and nothing is built. DIW-900 is a decision and goes first.

**Architecture:** no new container, store or service. The panels are regions of the Electron renderer's shell. The built-in browser is a view the main process owns, and the side workspace's own window is a second window of the same app ([ADR-0021](../../adr/0021-side-workspace-and-built-in-browser.md)). Layout, tabs and browsing data are per-device (`preferences.json` and a session folder in the data folder, [03](../../03-architecture.md)). The only server change is the archived and cleared state of a notification (DIW-903).

## What exists today

Checked on 16 November 2026 against `main` (17254bb). The longer table is in the [specification](../../platform/shell-panels.md#what-exists-today).

| Area | Today | Task that owns it |
|---|---|---|
| Notification service and read state | Planned; event contracts exist (`packages/contracts/src/events/notification-events.ts`) | DIW-301 |
| Desktop notifications panel (S06) | Designed, planned | DIW-302 |
| Terminal component, sessions and "open anywhere" | Approved; the read-only transcript is built | DIW-864–869 |
| Toolbar controls at one height, two displays | Proposed | DIW-896 |
| Sidebar toggle | Built as a bare icon in the sidebar | DIW-016 |
| Panel resizing, toolbar icon buttons, side workspace, built-in browser, a second window | Do not exist in code or in any earlier document | this plan |

## Global constraints

- **Host, do not reimplement.** A side workspace tab mounts a tool's existing component. No task here adds a second terminal, diff view, file view or database view, or a second permission check for one.
- **Per device, never to the server.** Widths, open panel, layout, tabs, recent items and all browsing data stay on the device. A test asserts no request carries them.
- **The browser is untrusted content** and follows [ADR-0021](../../adr/0021-side-workspace-and-built-in-browser.md) without exception. A task that cannot meet a rule there stops and says so.
- **A pending approval or question is never hidden** by archive, clear, a panel, a browser view or a second window.
- **Tokens only; both languages, both modes.** No hex value; logical CSS properties; EN-LTR and AR-RTL snapshots in light and dark for every UI change; strings by [19](../../19-voice-and-copy.md), with new terms in the [glossary](../../glossary.md) in the same commit as their catalog keys.
- **Keyboard and screen reader parity** for every pointer action, as the [specification](../../platform/shell-panels.md#accessibility) lists.
- **No dependency is added.** If a task finds it needs one, it stops and says why.
- **One design on every system** ([ADR-0020](../../adr/0020-one-desktop-window-on-every-os.md)): each task's e2e runs on macOS, and on Linux and Windows once DIW-889 and DIW-890 land.

## Order

```mermaid
flowchart LR
  T900["DIW-900<br/>settle the open decisions"]
  T901["DIW-901<br/>toolbar icon buttons"]
  T902["DIW-902<br/>panel area and resizing"]
  T903["DIW-903<br/>archive and clear contracts"]
  T904["DIW-904<br/>notifications panel changes"]
  T905["DIW-905<br/>side workspace: tabs and New tab"]
  T906["DIW-906<br/>Terminal and Changes tabs"]
  T907["DIW-907<br/>the remaining tools"]
  T908["DIW-908<br/>built-in browser"]
  T909["DIW-909<br/>full view and own window"]
  T910["DIW-910<br/>design follow-ups"]
  T896["DIW-896<br/>toolbar labels"]
  T301["DIW-301<br/>notification service"]
  T302["DIW-302<br/>notifications panel S06"]
  T866["DIW-866, 869<br/>terminal component, open anywhere"]

  T900 --> T901 --> T902
  T896 --> T901
  T900 --> T903
  T301 --> T903
  T902 --> T904
  T903 --> T904
  T302 --> T904
  T902 --> T905 --> T906
  T866 --> T906
  T905 --> T907
  T905 --> T908
  T905 --> T909
  T908 --> T909
  T910 --> T908

  classDef other stroke-dasharray: 5 5
  class T896,T301,T302,T866 other
```

Dashed tasks belong to other plans. DIW-901, DIW-902 and DIW-905 need nothing from the server and can be built before the notification service exists. DIW-910 can start as soon as it is approved.

## DIW-900: Settle the open decisions

**Why first:** the specification's [Open](../../platform/shell-panels.md#open) list changes what the other tasks build. This task changes documents only.

### Acceptance cases

- [ ] Each item under *Open* has the owner's answer written into the specification, with the date, and is removed from *Open*.
- [ ] **Terminal placement** is decided, and [S25](../../screens/S25-terminal.md), [terminal](../../platform/terminal.md) and [10 §2](../../10-ux-and-information-architecture.md#2-navigation) say the same thing as the specification.
- [ ] **First tools** are named; DIW-907 lists only the rest. Settings as a tab or as the modal, and whether one view may be open in the page and in a tab at once, are answered.
- [ ] **The bottom heights** (320, 200, page keeps 240) are confirmed or corrected.
- [ ] **Archive and clear** meanings are confirmed or corrected; [08](../../08-notifications.md) and [S06](../../screens/S06-notifications.md) carry them.
- [ ] Shortcuts are checked against [S10](../../screens/S10-command-palette.md) and the shortcut map in the design system; a clash is resolved in the documents.
- [ ] ADR-0021 is accepted or changed by the owner. The status of this plan and its rows in [15](../../15-roadmap-and-tasks.md) follow.

## DIW-901: Toolbar icon buttons

**Depends on:** DIW-900; DIW-896 for the 36-high toolbar it joins.

### Files and ownership

`packages/ui` (a `ToolbarIconButton` component), `apps/desktop/src/renderer` (the toolbar and the sidebar header), `packages/i18n` catalogs, their tests and e2e screenshots.

### Interfaces

`ToolbarIconButton` takes `kind: "notifications" | "sideWorkspace" | "sidebar"`, `pressed: boolean`, an optional `count`, a label and a shortcut for the tooltip. It renders a real button with `aria-pressed`.

### Acceptance cases

- [ ] The sidebar's show and hide control is this button, at the documented place in expanded and collapsed modes, and behaves as the bare icon did.
- [ ] The toolbar ends with the notifications button and the side workspace button, in that order, after *Ask Diwan*; mirrored in Arabic.
- [ ] Each is 36 × 36 with a 16 icon in both *Toolbar labels* displays.
- [ ] The Sidebar and Side workspace glyphs mirror with direction, so the filled column is on the side of the panel it controls.
- [ ] The bell shows the *Needs you* count, hides the badge at zero, and its accessible name includes the count.
- [ ] Tooltip with shortcut; visible focus ring; the macOS window buttons still sit where [12 §5.1](../../12-design-system-and-brand.md#51-sidebar-modes-and-page-layout-desktop) puts them.

### Implementation steps

- [ ] **1.** Add the component with its three glyphs from the icon set (Bell, Sidebar and its mirror); unit tests for pressed state, count and names.
- [ ] **2.** Replace the sidebar toggle. Update the sidebar e2e screenshots.
- [ ] **3.** Add the two toolbar buttons, wired to shell state that DIW-902 will read. Until DIW-902 they toggle state only.
- [ ] **4.** Strings and glossary entries in the same commit as the catalog keys.

### Failure and recovery boundary

A count that cannot be loaded hides the badge; it never shows a stale number.

## DIW-902: Panel area and resizing

**Depends on:** DIW-901.

### Files and ownership

`packages/ui` (a `ShellPanel` region and a `PanelResizeHandle`), `apps/desktop/src/renderer` (the shell layout), `apps/desktop/src/main` (reading and writing the preference), `packages/contracts` (the preference schema), their tests and e2e screenshots.

### Interfaces

Per-device preference, validated by a `packages/contracts` schema and failing closed to defaults:

```ts
type ShellPanels = {
  open: "none" | "notifications" | "sideWorkspace";
  notificationsWidth: number; // 400–560, default 400
  sideWorkspaceWidth: number; // 400–max, default 560
  sideWorkspaceDock: "side" | "bottom";
  sideWorkspaceHeight: number; // 200–max, default 320 (bottom)
  sideWorkspaceLayout: "docked" | "full" | "window";
};
```

`ShellPanel` takes `kind`, `dock`, `size`, `min`, `max`, `onResize` and its content. `PanelResizeHandle` takes an orientation and is a separator with `aria-valuenow`, `aria-valuemin` and `aria-valuemax`.

### Acceptance cases

- [ ] One panel at a time on the end side, 8 from the window edge, with the 16 gutter; the start side in Arabic.
- [ ] Widths obey the [table](../../platform/shell-panels.md#panel-area-and-resizing); the side workspace's maximum is recomputed on window resize so the page keeps 480.
- [ ] The side workspace docked along the bottom spans the page area from the sidebar to the window edge, under the page; its height obeys the table and its maximum is recomputed so the page keeps 240. The notifications panel is never at the bottom.
- [ ] Dragging the gutter resizes; the grip shows on hover and turns accent while dragging; the pointer is the column-resize cursor.
- [ ] Arrow keys change the size by 16 (left and right at the side, up and down along the bottom), Home and End reach the limits, Enter or a double-click returns to the default.
- [ ] Width and open state survive a restart; an out-of-range or unreadable value falls back to the default.
- [ ] The page's toolbar is icon-only under 880 and follows *Toolbar labels* above it.
- [ ] Too narrow for page 480 plus panel minimum: the sidebar collapses first; if still too narrow the panel covers the page and the page is inert.
- [ ] No request to the server carries any of this (a test on the request log).
- [ ] Reduce motion: no animation on open, close or resize.

### Implementation steps

- [ ] **1.** The preference schema, its read and write in the main process, and tests for clamping and bad input.
- [ ] **2.** `ShellPanel` and the layout with an empty panel body, at the side and along the bottom; four-variant snapshots at minimum, default and maximum, sidebar expanded and collapsed.
- [ ] **3.** `PanelResizeHandle`: pointer, keyboard and double-click; e2e that drags and restarts.
- [ ] **4.** The 880 rule in the toolbar and the too-narrow behaviour.

### Failure and recovery boundary

A failed write of the preference keeps the current width for the session and logs once; the window never fails to open because of panel state.

## DIW-903: Archive and clear in the notification contracts

**Depends on:** DIW-900; DIW-301 (the notification service that stores read state).

### Files and ownership

`packages/contracts` (the notification entity, the API operations, events and OpenAPI), `apps/server` (the handlers and the migration, **which this task is asked to add**), [04](../../04-domain-model.md) and [08](../../08-notifications.md), their tests.

### Interfaces

- The notification gains `archivedAt?` and `clearedAt?` beside its read state.
- Operations, scoped to the signed-in owner: mark read for a filter; archive all read; clear all. Each returns the number of items changed and the number left because they are waiting.
- Events so every device updates, as read state does.

### Acceptance cases

- [ ] *Archive all* changes only read items that are not waiting for an answer. *Clear all* changes every item that is not waiting for an answer.
- [ ] A waiting approval or question is never changed by either, **enforced on the server**: a request that names one is refused, and the test proves it for both operations.
- [ ] Nothing is deleted: the notification, its delivery log (FR-37) and its audit entry remain.
- [ ] A second device receives the change without a refresh.
- [ ] Input is validated with the contracts' schemas and denied by default; each operation is audited.
- [ ] The inbox query excludes archived and cleared items; the delivery log and activity still list them.

### Implementation steps

- [ ] **1.** Contracts, OpenAPI and the generated Swift client; fixtures.
- [ ] **2.** Migration and handlers with tests against real Postgres.
- [ ] **3.** Events, and a two-client test.
- [ ] **4.** Update [04](../../04-domain-model.md) and [08](../../08-notifications.md).

### Failure and recovery boundary

Each operation is one transaction: it changes every eligible item or none. A repeated request is safe.

## DIW-904: Notifications panel changes

**Depends on:** DIW-902, DIW-903; DIW-302 builds the panel of [S06](../../screens/S06-notifications.md) that this changes. If DIW-302 has not started when this is approved, the two are one task and its owner says so in [15](../../15-roadmap-and-tasks.md).

### Files and ownership

`apps/desktop/src/renderer` (the notifications panel), `packages/ui` (the ⋯ menu's items and the empty state, if not already parts), `packages/i18n`, [S06](../../screens/S06-notifications.md), their tests and e2e screenshots.

### Acceptance cases

- [ ] The bell opens and closes the panel; the rail of S06 is gone; focus moves in on open and back to the bell on close.
- [ ] Filters *All · Needs you · Updates · Info*, *All* by default; *Today* and *Earlier* headings; counts as S06 decides.
- [ ] Selecting an item opens its subject in the page, keeps the panel open and marks the item read. Inline actions work without leaving the panel.
- [ ] ⋯ menu: *Mark all as read*, *Archive all*, *Notification settings*, and *Clear all* set apart; *Clear all* asks first and says how many items.
- [ ] After *Clear all* with a waiting approval in the list, the approval is still there and the panel says why.
- [ ] Empty state in *All*; the existing per-tab empty states, quiet hours and offline states still show.
- [ ] The panel reflows from 400 to 560 with no clipped tab or action, in both languages.
- [ ] S06's keyboard actions still work; new items are announced as the specification says.

### Implementation steps

- [ ] **1.** Opening from the bell and focus handling; remove the rail.
- [ ] **2.** The *All* filter and the day headings.
- [ ] **3.** Item opens its subject; routing for each kind of notification, with a test per kind.
- [ ] **4.** The menu and the confirmation, on DIW-903's operations; one wording chosen for *Mark all as read*.
- [ ] **5.** Empty state; snapshots at 400 and 560 in the four variants; update S06.

### Failure and recovery boundary

A failed archive or clear leaves the list unchanged and says so; an item whose subject no longer exists opens a short "no longer available" state, not an error page.

## DIW-905: Side workspace: tabs and New tab

**Depends on:** DIW-902.

### Files and ownership

`packages/ui` (`WorkspaceTab`, `ToolTile`), `apps/desktop/src/renderer` (the side workspace, its tab model and the New tab view), `apps/desktop/src/main` and `packages/contracts` (the per-project tab preference), `packages/i18n`, their tests and e2e screenshots.

### Interfaces

A tab is `{ id, tool, subject }` where `tool` is one of the registered tool ids and `subject` is that tool's own reference (a session id, a run id, a file reference, an address). A tool registers `{ id, icon, label, canOpen(), mount(subject) }`; a tool whose `canOpen()` is false shows no tile.

### Acceptance cases

- [ ] The side workspace button opens the panel on a New tab the first time, and on the last tabs after that.
- [ ] Tab strip: tabs 28 high with icon, name and close; *New tab*; then *Dock position*, *Expand*, *Open in window* (the last two disabled until DIW-909). No close button: the toolbar button closes the panel. Mirrored in Arabic.
- [ ] *Dock position* moves the panel between the side and the bottom and back, keeping every tab and its state; its icon shows where it will go.
- [ ] Tabs are a tab list: arrow keys move, ⌘W closes and focus goes to the neighbour, ⌘T opens a New tab.
- [ ] New tab: the field, the *Workspace* and *Tools* tiles in rows of four, and *Recent*. The block fills up to 456 and centres above it.
- [ ] Only tools that can open show a tile. With none registered the New tab says so.
- [ ] Tabs and *Recent* are kept per project on the device and restored; a tab whose subject is gone says so and offers to close.
- [ ] Tabs shrink, then scroll, when there are too many.
- [ ] Nothing here is sent to the server.

### Implementation steps

- [ ] **1.** The tool registry and the tab model with tests.
- [ ] **2.** The tab strip and `WorkspaceTab`; snapshots in the four variants.
- [ ] **3.** The New tab view and `ToolTile` (default, hover, focus).
- [ ] **4.** Persistence per project and restore.

### Failure and recovery boundary

A tool that throws while mounting shows an error state inside its tab with *Close tab*; the other tabs and the page keep working.

## DIW-906: Terminal and Changes tabs

**Depends on:** DIW-905; DIW-866 and DIW-869 for the terminal component and opening a terminal anywhere; DIW-900's decision on terminal placement.

### Files and ownership

`apps/desktop/src/renderer` (two tool registrations and their mounts). No change to `packages/terminal` or to the diff view beyond what makes them mountable in a second place; such a change belongs to the task that owns the component and is asked for there.

### Acceptance cases

- [ ] A Terminal tab is the terminal component of [S25](../../screens/S25-terminal.md): same session model, same `terminal.open` policy check, same activity entry, same states, including *Take over* in a run's workspace.
- [ ] Its frame stays left to right inside the mirrored panel in Arabic; lines do not wrap; the terminal's own test suite passes when mounted here.
- [ ] If DIW-900 decided that the dock and the side workspace share sessions, a session moves between them without restarting.
- [ ] A Changes tab shows the changed files of a run or change request and the selected file's diff, read from the same source as the run screen; code is left to right, lines do not wrap.
- [ ] A refused policy shows the tool's refusal state in the tab.
- [ ] Both reflow from 400 to the maximum.

### Implementation steps

- [ ] **1.** Register and mount the terminal; e2e that opens one, resizes the panel and restarts.
- [ ] **2.** Register and mount Changes for a run and for a change request.
- [ ] **3.** Snapshots in the four variants at the minimum and default widths.

### Failure and recovery boundary

As each tool defines it. Closing a tab with a running program asks first, as the terminal does.

## DIW-907: The remaining tools

**Depends on:** DIW-905 and, for each tool, the task that builds it: the workspace views Home, Board, Agents, Usage and Settings (each must show the same live state as the page, and Settings follows DIW-900's answer on tab or modal), Files and Editor ([documents and artifacts](../../platform/documents-and-artifacts.md)), Database ([Database Studio](../../platform/intelligence-and-databases.md#2-database-studio)), Review (FR-22), Runs ([S04](../../screens/S04-run.md)).

This is a tracking task: each tool is registered by the pull request that makes its component mountable, with the same acceptance cases as DIW-906 (same component, same checks, reflow, both languages, refusal state). A tile appears only when its tool is registered. This task closes when every tool DIW-900 named is registered or explicitly dropped.

## DIW-908: Built-in browser

**Depends on:** DIW-905; ADR-0021 accepted; DIW-910 steps 1–2 (the browser's states drawn).

### Files and ownership

`apps/desktop/src/main` (view management, the session, the request and navigation guards), `packages/contracts` (the channel schemas), `apps/desktop/src/renderer` (the browser tab's chrome), `packages/i18n`, [14](../../14-security-and-privacy.md), their tests and e2e.

### Interfaces

Renderer to main, validated: `open(tabId, address)`, `back`, `forward`, `reload`, `stop`, `close`, `setBounds`, `openInSystemBrowser`, `clearBrowsingData(projectId)`. Main to renderer: `{ tabId, address, title, loading, canGoBack, canGoForward, security, error? }`.

### Acceptance cases

- [ ] A browser tab loads an `http` or `https` address in a view created by the main process: sandboxed, context-isolated, no Node integration, no app preload, in a session partition for the project.
- [ ] The view's bounds follow the tab's area through panel resize, full view and window resize, and it is hidden whenever a menu, a modal or an approval must be on top.
- [ ] Refused, each with a test and a one-line message: `file:` and other schemes; the app's own scheme; the embedded control plane's addresses and ports; permission requests; new windows; downloads.
- [ ] A page cannot read the app's storage or tokens or call its API (tests from a hostile test page).
- [ ] The address field shows the main process's address after redirects and history changes, left to right in Arabic, with the connection state. A certificate error blocks the page with no way through.
- [ ] `localhost` and private addresses load.
- [ ] States: loading, failed with *Try again*, crashed with *Reload*.
- [ ] *Clear browsing data* removes the project's session folder; removing the project removes it too. Nothing from the browser is in a support bundle or a request to the server.
- [ ] [14](../../14-security-and-privacy.md) has a threat-model row for the built-in browser.

### Implementation steps

- [ ] **1.** Confirm the pinned Electron version provides the view API of ADR-0021. If not, stop and report.
- [ ] **2.** The session partition and the guards (schemes, addresses, permissions, windows, downloads) with unit tests, before any UI.
- [ ] **3.** View creation, bounds and hiding; the channel and its schemas.
- [ ] **4.** The chrome: navigation buttons, address field, security state, open in the system browser.
- [ ] **5.** States and messages; the hostile-page e2e; the threat-model row.

### Failure and recovery boundary

Every guard fails closed: an address or request that cannot be classified is refused. A crashed view never takes the window with it.

## DIW-909: Full view and own window

**Depends on:** DIW-905; DIW-908 if browser tabs must move between windows in the first version (DIW-900 says).

### Files and ownership

`apps/desktop/src/main` (the second window, its state, lock and close behaviour), `apps/desktop/src/renderer` (the full view layout and the side-workspace-only mode), `packages/i18n`, their tests and e2e screenshots.

### Acceptance cases

- [ ] *Expand* fills the page area; the sidebar and the shell toolbar stay; the button becomes *Collapse* and returns to docked at the remembered width.
- [ ] *Open in window* moves the tabs to a second window, 960 × 720 at first, with the window controls and the project breadcrumb in a title row, by the one window design ([ADR-0020](../../adr/0020-one-desktop-window-on-every-os.md)). The main window's page takes the full width.
- [ ] In its own window the strip shows *Dock back* only; it returns the tabs to the main window, where they were docked.
- [ ] A terminal session and a browser view survive each move without restarting.
- [ ] The second window follows theme, language, direction and backdrop; keeps the 960 × 640 minimum; remembers size and position per device; reopens on a display that still exists.
- [ ] Idle lock and sign-out lock or close both windows. Closing the main window closes the second. Closing the second asks first if a tab has a running program.
- [ ] The second window has the same content security policy as the main window and no extra capability (a test on its web preferences).
- [ ] Each action has a key or a command.

### Implementation steps

- [ ] **1.** Full view in the shell layout; snapshots in the four variants.
- [ ] **2.** The side-workspace-only renderer mode and the second window; window state.
- [ ] **3.** Moving tabs, sessions and views between windows.
- [ ] **4.** Lock, sign-out and close behaviour for a set of windows; e2e.

### Failure and recovery boundary

If the second window cannot be created, the side workspace stays docked and says so. If it closes unexpectedly, its tabs return docked on the next open.

## DIW-910: Design follow-ups in the design system

A design task: status in [`docs/design/HANDOFF.md`](../../design/HANDOFF.md), not here.

- [ ] **1.** Draw the browser's states: loading, failed, certificate problem, refused download, window and permission, crashed.
- [ ] **2.** Draw the confirmation for *Clear all*, the note that waiting items stay, and a "no longer available" item.
- [ ] **3.** Draw the too-narrow behaviour where the panel covers the page.
- [ ] **4.** Hover, pressed, focus and disabled for Toolbar Icon Button; hover and focus for Workspace Tab; many tabs (shrunk, scrolled).
- [ ] **5.** Views for the five workspace views, Files, Editor, Database, Review and Runs in a tab, or remove their tiles, as DIW-900 decides. Browser, Changes and New tab docked along the bottom (only Terminal is drawn there).
- [ ] **6.** The Assistant tab at the resized widths; decide the open-externally button in the notifications header.
- [ ] **7.** Bring Desktop App › 07 · Notifications (S06) and S25 in line with DIW-900's answers; replace the old sidebar toggle in the Mockups and Desktop App files.
- [ ] **8.** Loading, offline and error states for a side workspace tab; a Figma mark if a Figma tile is wanted.

## Risks

| Risk | Mitigation |
|---|---|
| Web content inside the app is the largest new attack surface this product has taken on | ADR-0021's rules, guards written and tested before any UI (DIW-908 step 2), a hostile-page e2e, a threat-model row; the first version refuses downloads, windows and permissions |
| A native browser view sits above the renderer, so menus, tooltips and approvals can be covered | The view is hidden while anything must be on top; an acceptance case in DIW-908 |
| The terminal ends up in two places with two behaviours | DIW-900 decides placement first; DIW-906 mounts the one component |
| Tools drawn as tiles depend on features that are not built | A tile shows only when its tool is registered; DIW-907 tracks them |
| Clearing notifications hides something that needs the owner | Enforced on the server (DIW-903), tested for both operations |
| Two windows complicate lock, focus and state | One acceptance case each in DIW-909; the second window gets no capability of its own |
| The panel at its maximum makes the page unusable | The page keeps 480; under 880 the toolbar is icon-only; snapshots at the limits |
