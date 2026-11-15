# ADR-0021 · The side workspace hosts existing tools, and its browser is an isolated view

**Status:** Proposed — the owner asked for the side workspace and a built-in browser on 16 November 2026; this record becomes *Accepted target* when the owner approves it. Nothing here is built.

## Context

The desktop app is an Electron app ([ADR-0004](0004-electron-desktop.md)) whose renderer holds the owner's session and talks to the embedded control plane ([03](../03-architecture.md)). The owner asked for a second working area beside the page, with tabs for a browser, a terminal, the changes of a run and the other tools, which can also fill the page area or open as its own window ([shell panels](../platform/shell-panels.md), FR-110).

Three things in that request are architecture, not layout:

1. **A browser that loads any web page inside the app.** Until now the renderer loads only Diwan's own code. Web content is untrusted, and the same process tree holds the owner's session, the local API and the runner.
2. **The same tool in two places.** The terminal already has a specified home ([S25](../screens/S25-terminal.md)); Database Studio, files and review have theirs. A side workspace that reimplemented them would create a second authority for each.
3. **A second window.** The app has had one window.

## Decision

1. **The side workspace is a host.** Each tab mounts the tool's existing component with a reference to its subject (a terminal session, a run, a file, a connection). Permissions, policy actions and audit entries are the tool's own and are checked where they are already checked. The side workspace adds no API of its own beyond remembering which tabs are open.
2. **The built-in browser is a separate view owned by the main process**, not content inside the renderer and not the `<webview>` tag. The main process creates one web contents view per browser tab and positions it over the tab's area. For every such view:
   - sandboxed, context-isolated, no Node integration, no preload script from the app;
   - a session partition of its own per project, sharing nothing with the app's session or with agents' browser sessions (FR-83);
   - navigation and requests limited to `http` and `https`; `file:`, the app's own scheme and the embedded control plane's addresses and ports are refused;
   - permission requests denied by default; new windows and downloads refused in the first version;
   - the address shown to the owner comes from the main process, never from the page.
3. **The renderer never receives the page.** It sends intentions (open this address, go back, reload) over a narrow, validated channel and receives state (address, title, loading, security state). Schemas for that channel live in `packages/contracts`.
4. **The own window is a second window of the same app** that loads the same renderer in a side-workspace-only mode. It has the same content security policy, the same lock and sign-out behaviour, and no capability the main window lacks. Tabs move between the two windows; a terminal session or a browser view is re-parented, not restarted.
5. **Everything about panels and the browser is per device.** No width, tab, address, cookie or history entry is sent to the server.

## Consequences

- The main process gains view management: bounds that follow the tab's area as panels resize, hiding the view when a modal, a menu or an approval must be on top (a native view sits above the renderer), and moving a view between windows.
- Menus, tooltips and the resize handle near the browser area need care, because the renderer cannot draw over a native view. The plan gives this its own step.
- The end-to-end tests must cover the browser's refusals (app API, local files, control-plane ports, permissions, windows, downloads) on every desktop system.
- Each hosted tool must be mountable outside its original page. For the terminal this is already required ([companion tools](../platform/companion-tools.md), FR-108); for the others it is a constraint on tasks not yet started.
- A second window means window state, focus and the idle lock are handled for a set of windows, not one.
- If the pinned Electron version does not offer the view API named above, the implementing task stops and says so; it does not fall back to `<webview>` or an `<iframe>`.

## Alternatives considered

- **An `<iframe>` in the renderer.** Rejected: the page would share the renderer's process and origin boundary with the app, many sites refuse to be framed, and the address could not be trusted.
- **The `<webview>` tag.** Rejected: Electron advises against it, and it places the guest's lifetime and attributes in the renderer's hands.
- **Open links in the system browser only.** Simpler and safe, and it stays available as *Open in the system browser*. Rejected as the whole answer because the owner asked to see the page beside the work.
- **Reuse the agents' browser sessions (FR-83).** Rejected: it would give the owner's browsing the agents' accounts and the agents the owner's cookies.
- **A second implementation of each tool for the side workspace.** Rejected: two authorities for one tool.
