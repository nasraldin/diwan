# ADR-0013 · Notch host: an Electron panel window with a thin native addon

**Status:** Proposed · 2026-11-08. Extends [ADR-0004](0004-electron-desktop.md); does not replace it. Becomes Accepted when spike N0.2 of the [notch implementation plan](../superpowers/plans/2026-11-08-notch-native-implementation.md) meets its gates.

## Context
The Diwan Notch ([22](../22-diwan-notch.md)) is a small always-on-top surface at the top centre of the display. It sits over the menu bar and the camera housing on notched Macs, floats below the menu bar in Floating v1, and expands into conversation, settings, search and workflow views. It hosts an animated character (Robot, Monkey, Donkey; four colours; Idle, Listening, Thinking and Speaking poses). The rest of the desktop app is Electron + React (ADR-0004), and the notch reuses that app's UI, tokens, i18n, state and IPC.

Electron alone cannot do four things the notch needs. It cannot read the notch geometry (`NSScreen.safeAreaInsets`, `auxiliaryTopLeftArea`, `auxiliaryTopRightArea`). It cannot reliably place a window at y0 over the menu bar. It cannot guarantee a non-activating panel that takes keyboard focus without activating the app. And it cannot set every Spaces and full-screen collection behaviour.

## Decision
- The notch is a **second Electron BrowserWindow** in the desktop app: frameless, transparent, sandboxed and non-activating. It renders the same React packages as the main window.
- A **thin native addon**, `@diwan/notch-native`, written in Objective-C++ with node-addon-api, exposes only:
  - display notch metrics;
  - window level and collection behaviour;
  - the non-activating panel style mask;
  - display-change notifications.
  
  It never renders UI and never reads screen contents.
- Character and shell are **SVG driven by pure geometry functions**, with spring/tween scalars. Geometry comes from one generated source shared with Swift (iOS Live Activity).
- **Windows and Linux** use the same window with platform-specific placement and click-through, without the addon. Floating v1 is their default.

## Consequences
- The app gains one native module, so builds need Xcode command-line tools and per-architecture (arm64, x64) prebuilds. CI must build the addon on macOS.
- All notch UI is shared TypeScript; there is no second UI codebase.
- Fidelity and frame pacing are bounded by Chromium compositing in a transparent window. The spike measures this before the plan proceeds.
- New dependencies need owner approval through the pnpm catalog (listed in the plan).

## Alternatives considered
- **Pure Electron, no addon:** no notch metrics, unreliable menu-bar placement and focus behaviour on macOS. Rejected unless the spike shows the Electron APIs alone pass.
- **Native SwiftUI helper app** (NSPanel + SwiftUI, talking to Electron over XPC or a local socket): best native motion and 120Hz. But it duplicates every notch view (about 300 designed states) in Swift, which ADR-0004 rejected for the main UI. Kept as the fallback if the spike fails its performance or focus gates.
- **Tauri:** rejected in ADR-0004; no change.
