# Desktop shell: rules and budgets

Follow the [workspace composition contract](../diwan/workspaces.md). Preserve user intent and accessible actions across layouts. Treat the old frame, component coordinates and technology choices as historical evidence.

<details>
<summary>Earlier design and beta reference · retained for traceability only</summary>

**Status:** Proposed — the rules were approved by the owner on 21 November 2026; not approved as a specification, and nothing new is built. Community scope. Requirements FR-118 (shell) and FR-119 (the Notch on every system). Decisions [ADR-0029](../adr/0029-thin-desktop-shell.md) and [ADR-0030](../adr/0030-standalone-notch-process.md) (accepted target, 22 November 2026). Tasks DIW-995–1008, in the [desktop shell, Notch and web plan](../superpowers/plans/2026-11-21-desktop-shell-notch-and-web.md). What the window looks like is in [desktop window](desktop-window.md); this page says what the shell may do and how fast it must be.

**Scope diagram:** [clients, node and runners](../architecture/node-architecture.md#clients-node-and-runners).

## Purpose

Keep the desktop app fast and safe for as long as the product exists, by writing down what it is allowed to contain and measuring it on every build.

## What the shell is

| Part | Allowed | Not allowed |
|---|---|---|
| Main process | Create windows, the tray and browser views; relay calls to the node; hold this device's session; system integration (file pickers, the URL scheme, updates) | Business logic; workflows; background work; state another client needs; starting or stopping the node's services |
| Page | The interface | Network access; Node access; tokens |
| Notch process | The Notch views; its own device session | Anything the desktop window owns |

A test fails the build when the main process imports a package outside its allowed list.

## Rules

**Sleep when not in use**

- Closing the main window destroys its page and ends the desktop process. Reopening rebuilds the page from the node.
- While a window is hidden it does not hold the live event stream; counts for the tray come from a light call.

**Start fast**

- The main process is one bundled file.
- Screens load on demand. The editor, the terminal and Database Studio load when first opened.
- The window is shown when its first screen is painted, not before.

**Stay light**

- Every long list is virtualised: run timeline, board, logs, Processes.
- Old events are paged from the node; the page holds a bounded window.
- Live events are applied once per frame.
- Diffs, syntax highlighting and other heavy parsing run in workers.
- Blur layers are few and never nested; a lint rule counts them per screen.
- Only position and opacity animate.

**Survive long sessions**

- A hidden page over its memory limit reloads itself.
- A crashed window is recreated at the same place.
- Background browser tabs are suspended, and the number kept live is capped.

## Security

| Control | State |
|---|---|
| Sandboxed page, isolated context, no Node access | Built |
| Content policy: the page cannot reach any network | Built |
| Tokens outside the page | Built |
| Fixed list of callable routes, with a sender check | Built |
| Hardened build flags, package integrity, no `file://` page | Built |
| Every browser permission refused | Built |
| Navigation and new windows blocked in the app page | To add (DIW-1000) |
| The local socket to the node, no network port | Node endpoint built (DIW-973); desktop uses it in DIW-975 |
| Signed automatic updates, verified before install | To add (DIW-1000; signing itself is DIW-927) |
| Electron within its supported versions, updated automatically | To add (DIW-1000) |
| Tests that prove each refusal on macOS, Linux and Windows | To add (DIW-1000) |

## Budgets

Each is measured in CI on a fixed, mid-range machine profile and fails the build when exceeded. The values are filled in by DIW-1001 from a first measurement; no number is written here before it is measured.

| Budget | Measured how |
|---|---|
| Launch to a usable first screen | From process start to first interaction, cold and warm |
| Memory, window open and idle | All of the app's processes, after five minutes idle on Home |
| Memory, window closed | Zero for the desktop process; the Notch process against its own budget |
| Memory after 24 hours | With a recorded stream of live events replayed |
| Frame rate while scrolling | A long run timeline with the glass sidebar visible |
| Notch idle | No animation frames; processor time near zero |

## The Notch process

- Runs in a notch-only mode of the installed runtime; no second runtime is shipped.
- Started at login by the node when the user has it on; runs until he quits it or turns it off.
- The same views on macOS, Windows and Linux, from [22](../22-diwan-notch.md); a small native part per system handles window behaviour only.
- If it fails its budget on a system, that system gets a native Notch ([ADR-0030](../adr/0030-standalone-notch-process.md)).

## Open decisions

1. The budget values: DIW-1001.
2. The cap on live browser tabs: proposed four.

</details>
