# ADR-0029 · Electron stays as a thin desktop shell, under written rules and measured budgets

**Status:** Accepted target · 2026-11-22 (owner, DIW-948: all ten records ADR-0023 to ADR-0032 accepted as recommended). Background: The owner approved keeping Electron and the rules below on 21 November 2026, after asking to replace it and reviewing the alternatives. It keeps the choice of [ADR-0004](0004-electron-desktop.md) and replaces its reasons. Nothing new here is built; the security controls marked *built* are in the source today.

## Context

The owner's concern with Electron was speed and long uptime: the product runs for weeks with background work. With [ADR-0023](0023-headless-node.md) and [ADR-0024](0024-go-for-the-node.md) that work leaves the desktop app. ADR-0004's reasons (`node-pty` in process, an in-process runner) no longer apply, so the shell became a free choice and three alternatives were checked on 20 November 2026.

| Alternative | Finding | Decision |
|---|---|---|
| Tauri 2 | Draws with each system's own web engine, so the same page renders differently per system; conflicts with [ADR-0020](0020-one-desktop-window-on-every-os.md). A Chromium-based runtime exists only as an alpha of version 3 | Rejected |
| Wails 3.0.0 | Same engines as Tauri. Its documentation states Linux supports only a solid window background, so the rounded transparent window of [desktop window](../platform/desktop-window.md) cannot be built. Embedding several web views in one window, which [ADR-0021](0021-side-workspace-and-built-in-browser.md) needs with a session per project, is an open pull request without per-view sessions or navigation control. Linux moves to GTK4 with WebKitGTK 6.0 and drops the older stack in 3.1 | Rejected |
| GPUI | Draws its own interface, so desktop and web would be two code bases; its web view is experimental and not available on Linux; right-to-left support was not confirmed | Rejected |

The interface uses `backdrop-filter` for its glass surfaces (`packages/ui/src/styles`). Public reports describe that filter as slow or not drawn on WebKitGTK with some graphics drivers. Only a bundled engine gives the same result on every system.

## Decision

1. **Electron remains the desktop shell**, because it ships the same engine on every system and because the built-in browser ([ADR-0021](0021-side-workspace-and-built-in-browser.md)), the window design ([ADR-0020](0020-one-desktop-window-on-every-os.md)) and passkey sign-in ([ADR-0014](0014-owner-account-and-device-sessions.md)) are specified against it.
2. **The shell holds no business logic.** The main process creates windows, the tray and browser views, and relays calls to the node. It runs no workflow, keeps no session for another client and starts no background work. Anything that must survive a closed window belongs to the node. A test fails the build if the main process imports anything outside an allowed list.
3. **It sleeps when not in use.** Closing the main window destroys its page and ends the desktop process; reopening rebuilds the page from the node's state. The Notch is a separate process ([ADR-0030](0030-standalone-notch-process.md)).
4. **It starts fast.** One bundled file for the main process; screens loaded on demand; the editor, terminal and Database Studio loaded only when opened; the window shown when its first screen is painted.
5. **The page stays light.** Long lists are virtualised; old events are paged from the node, not held in memory; live events are applied once per frame; heavy parsing runs in workers; blur layers are few and never nested; only position and opacity animate.
6. **It survives long sessions.** A hidden page over its memory limit reloads itself; a crashed window is recreated; background browser tabs are suspended and their number is capped.
7. **Security controls.** Built today and kept: sandboxed page with isolated context and no Node access; a content policy under which the page cannot reach the network; tokens held outside the page; a fixed list of callable routes with a sender check; hardened build flags and package integrity; every browser permission refused ([03 §2.7c](../03-architecture.md), [14](../14-security-and-privacy.md)). To add: navigation and new windows blocked in the app page; the local socket of ADR-0023 instead of a network port; signed automatic updates verified before install; Electron kept within its supported versions by automated updates; tests that prove each refusal on every system.
8. **Budgets are measured and enforced.** The build fails when launch time, idle memory with the window open, memory after a 24-hour run with live events, or the frame rate while scrolling a long timeline behind the glass sidebar exceeds its budget. The numbers come from a first measurement on a mid-range machine and are recorded in [desktop shell](../platform/desktop-shell.md).

## Consequences

- The desktop package loses PostgreSQL, Temporal and Node.js; they move to the node's installation.
- `apps/desktop/src/control-plane` and the session and event-stream code in `apps/desktop/src/main` are removed from the app ([migration plan](../superpowers/plans/2026-11-21-go-node-migration.md)).
- The download is still larger than a system-web-view shell and the open window still uses more memory. The owner accepts that for one design on every system.
- The same React interface serves the web client, so it must already be correct in Chromium and in Safari.

## When to look again

A lighter shell is worth a new record when one offers both: embedded web views with a session per view and navigation control; and transparent windows with reliable blur on Linux.

## Alternatives considered

See the table above. A fourth, **no desktop app, web only**, was not chosen: the built-in browser, the system tray, native window behaviour and passkeys bound to the app need a shell.
