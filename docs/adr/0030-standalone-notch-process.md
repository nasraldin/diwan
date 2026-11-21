# ADR-0030 · The Notch is its own process, with one interface on every desktop system

**Status:** Accepted target · 2026-11-22 (owner, DIW-948: all ten records ADR-0023 to ADR-0032 accepted as recommended). Background: Stated by the owner on 21 November 2026 ("the notch should keep running all the time until the user decides to quit"; "we should build one experience on all platforms and it should work without the desktop version; native for each system, one popular framework or Electron, I do not mind, but the same experience and the same interface") and the recommended form accepted the same day. It supersedes [ADR-0013](0013-notch-host.md) on where the Notch runs; ADR-0013's window and native-addon design is kept. Nothing here is built.

## Context

[ADR-0013](0013-notch-host.md) makes the Notch a window of the desktop app with a thin native addon on macOS. That ties it to the desktop app's process: when the app quits, the Notch goes. With [ADR-0029](0029-thin-desktop-shell.md) the desktop process ends when its window closes, so the Notch would disappear exactly when it is most useful.

The Notch views are designed once, in the Notch design file, in English and Arabic and in both modes, and are specified in [22](../22-diwan-notch.md). The owner wants the same experience on macOS, Windows and Linux.

## Decision

1. **One code base.** The Notch views are the React views already specified, with the shared tokens, strings and motion. There is no second implementation per system.
2. **Its own process.** The Notch runs in a notch-only mode of the Electron runtime that the desktop app already installs. No second runtime is shipped. The process has no main window and loads only the Notch bundle.
3. **Started by the node, not by the desktop app.** The node starts it at login when the user has it on, and it runs until the user quits it or turns it off. It appears in Processes ([ADR-0028](0028-system-tools.md)) like any other program.
4. **A client like any other.** It reaches the node through the public API ([ADR-0025](0025-schema-first-api.md)) with its own device session. It holds no business logic.
5. **A small native part per system, for window behaviour only**, as ADR-0013 describes: above the menu bar and non-activating on macOS; topmost without activation on Windows; best effort on Linux, where the window manager decides. The native part never draws the interface.
6. **A gate decides whether this form stays.** While idle the process draws no animation frames and uses close to no processor time, as the [Notch plan](../superpowers/plans/2026-11-08-notch-native-implementation.md) already requires, and stays within a memory budget set from measurement on all three systems. If the gate fails on a system, that system gets a native Notch and this record is revisited.

## Consequences

- The desktop app and the Notch can be open, closed and updated independently.
- An always-on Electron process costs more memory than native code would. The gate makes that cost a measured decision instead of an assumption.
- The Notch's place in the [desktop window](../platform/desktop-window.md) and [shell panels](../platform/shell-panels.md) specifications is unchanged; opening something from the Notch asks the node to open the desktop app at that place.
- On Linux the floating Notch needs a transparent window, which Electron provides where the session has a compositor; without one it falls back to a square panel.

## Alternatives considered

- **A native Notch per system** (SwiftUI, WinUI, GTK). Lowest memory. Rejected as the first form: three implementations of about three hundred designed states would drift apart, against the owner's requirement of one experience. It remains the fallback behind the gate.
- **Keep the Notch inside the desktop app and keep the app running hidden.** Rejected: the whole app's memory stays in use, and the Notch would still stop when the app crashes or updates.
- **A different cross-platform toolkit for the Notch only.** Rejected: one more language and a second copy of tokens, strings and motion.
