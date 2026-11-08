# Diwan Notch native implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Allocate board task keys (`COMPANION-…` or a new `NOTCH-…` prefix) when work is scheduled; the IDs below (N0.1…N9.4) are plan references.

**Goal:** Ship the Diwan Notch as a real desktop surface. It covers:
- the attached (Notch v1) and Floating (Floating v1) shells;
- the Robot, Monkey and Donkey characters in four colours;
- eyes at rest that grow into the full animated character while the owner interacts;
- the startup sequence, settings, activity and workflow content.

It ships on macOS first, then Windows and Linux, with an iOS Live Activity companion.

**Architecture** ([ADR-0013](../../adr/0013-notch-host.md)):
- **Window:** one extra Electron window (frameless, transparent, sandboxed, non-activating panel).
- **Rendering:** the shared React UI.
- **Native plumbing:** a thin Objective-C++ addon for macOS-only work (notch metrics, window level, panel focus). The addon never renders UI.
- **Character and shell:** SVG produced by pure geometry functions from one generated source. TypeScript and Swift both consume that source.
- **Motion:** springs and tweens drive a small set of scalars (width, height, crest, tilt, eye scale). The geometry functions turn those scalars into paths every frame, only while something is moving.

**Specs:**
- [22 · Diwan Notch](../../22-diwan-notch.md), the requirements, including *Characters and notch styles*;
- [startup plan](2026-11-08-notch-startup.md), the startup choreography;
- [workflows plan](2026-11-08-notch-workflows.md), the content journeys.

This plan does not repeat those; it adds the native host, the character system, interaction motion, platforms and release.

**Design source:** [Diwan — Notch](https://www.figma.com/design/95jc4vO80BbLmGU7KTux93):
- pages 01–05: states, startup, settings, search and workflows;
- page **06 · Characters & styles**:
  - `Notch Character` `111:870` (Character × Colour);
  - `Notch Identity` `112:826` (eyes);
  - `Notch Avatar` `119:944` (Character × Pose, with Smart Animate prototype links);
  - the Floating v1 states, interaction and colour sections.

---

## 1. Global constraints

- Follow AGENTS.md / CLAUDE.md: task branch only, Conventional Commits with the task key, HANDOFF.md current, EN/AR equal, docs updated with behaviour.
- **Dependencies:** every package in §3 marked *new* needs owner approval. Add them to the pnpm `catalog:` with exact versions at least 24 hours old (`minimumReleaseAge`). No floating ranges.
- **Install scripts:** packages with install scripts must be listed in `allowBuilds` deliberately.
- **Security:** the notch renderer uses `sandbox: true`, `contextIsolation: true`, `nodeIntegration: false` and a strict CSP. It loads no remote content and gets no Node APIs. Every IPC message is validated with Zod on both sides against an allow-list of channels.
- **Privacy:** the notch never captures the screen, reads other apps, or needs Screen Recording or Accessibility permission. Lock redacts text and accessible names immediately (docs/22).
- **Performance budget (macOS, Apple silicon):**
  - while idle: 0 active animation frames and < 0.3% CPU;
  - interacting: 60 fps sustained, 120 fps on ProMotion where Chromium delivers it, and no long tasks > 16 ms during motion;
  - memory: ≤ 60 MB for the notch renderer.
- **Motion truth:** poses follow real state (typing, waiting, streaming), never a timer loop. Every animation is finite and cancellable. Reduced motion removes tilt and travel.
- **Geometry truth:** shell and character paths come from the geometry functions and generated character data, never from hand-placed SVG copied out of screenshots.

## 2. System overview

```
Figma (Notch file + variables)
  │  export (script, CI-checked)
  ▼
packages/tokens ── notch material, character palette, motion tokens ─► CSS vars · TS · Swift
packages/notch-geometry (new) ── shell paths, character layers, pose transforms ─► TS · Swift (codegen)
  │
  ├─► packages/ui/src/notch/  React: <NotchShell> <NotchCharacter> <NotchAvatar> <NotchIdentity>, pose engine, presence store
  │        │ IPC (Zod-validated, allow-listed)
  └─► apps/desktop/src/notch/  Electron main: window manager, placement, click-through, preferences, lifecycle
           │
           └─► packages/notch-native (new, macOS) ── N-API addon: notch metrics, window level, panel style, display events
apps/ios ── Live Activity + Dynamic Island using the Swift output of notch-geometry and DiwanTokens
```

| Layer | Owns | Never owns |
|---|---|---|
| `packages/notch-geometry` | Pure functions: `notchPath`, character layer paths, pose transforms, startup sampler; generated data | DOM, timers, state |
| `packages/ui/src/notch` | Rendering, motion scalars, presence/pose state machine, accessibility | Window placement, persistence |
| `apps/desktop/src/notch` | Windows, displays, focus, click-through, preferences store, shortcuts, power/lock events | Drawing |
| `packages/notch-native` | macOS AppKit calls the Electron API lacks | UI, screen contents, networking |
| `packages/contracts` | Zod schemas for device preferences and IPC payloads | Runtime behaviour |

## 3. Packages and tools

| Purpose | Package / tool | Status | Notes |
|---|---|---|---|
| Desktop host | `electron` | Foundation (roadmap Phase 1) | Needs `BrowserWindow` `type: 'panel'` (macOS), `setAlwaysOnTop(level)`, `setVisibleOnAllWorkspaces`, `setIgnoreMouseEvents({forward})`, `setShape` (Win/Linux), `screen`, `powerMonitor`, `globalShortcut`, `nativeTheme` |
| UI | `react`, `react-dom`, `vite`, `@vitejs/plugin-react` | Foundation | Shared `packages/ui` |
| Presentation state | `zustand` | Foundation (docs/22) | Presence store; the pure reducer lives beside it |
| Motion scalars | `motion` (motion.dev, MIT; `motion/react`) | **New, approved** | Springs, `useSpring`, `animate`, `AnimatePresence`, WAAPI-accelerated transforms. Drives scalars only; paths come from our geometry. Alternative if not approved: a ~150-line in-house critically damped spring (task N3.4) |
| Native addon | `node-addon-api`, `node-gyp-build` | **New, approved** | Runtime loader for the prebuilt addon |
| Native build | `prebuildify` (dev), `@electron/rebuild` (dev), Xcode CLT, `node-gyp` | **New, approved** | Per-arch prebuilds (darwin-arm64, darwin-x64); `allowBuilds` entry |
| Packaging | `electron-builder`, `@electron/notarize` | Foundation (docs/13) | dmg + zip (mac), NSIS or MSIX (Windows), AppImage + deb + rpm (Linux) |
| Updates | `electron-updater` | **New, approved** | Signed update feed; notch keeps preferences across updates |
| Tests | `vitest`, `@playwright/test` (Electron mode), `pixelmatch` (dev) | Vitest existing; Playwright foundation; **pixelmatch new, approved** | Visual diffs of rendered poses against Figma exports |
| Figma export | Figma REST API (`GET /v1/images`, `GET /v1/files/:key/nodes`), personal access token from the OS keychain | Tooling | Script in `packages/notch-geometry/scripts`; never commit the token |
| Swift codegen | Swift 6, `DiwanTokens`, generated `DiwanNotchGeometry` Swift package | Existing pattern (tokens) | For iOS Live Activity and any future native host |
| Profiling | Chrome DevTools Performance, `chrome://tracing`, Instruments (Core Animation, Time Profiler), Windows PIX/ETW (optional) | Tooling | Evidence for the budgets in §1 |
| Considered, not chosen | Rive (`@rive-app/react-canvas`), Lottie / dotLottie, XState | — | Rive suits illustrated rigs with lip-sync, but adds a proprietary editor and a second source of truth beside Figma. Revisit if characters gain mouths, ear physics or hand-drawn frames. XState is optional; a typed reducer is enough for the states below |

## 4. Platform matrix

| Capability | macOS (notched) | macOS (no notch / external) | Windows 10/11 | Linux X11 / XWayland | Linux Wayland (native) |
|---|---|---|---|---|---|
| Default style | Notch v1 | Notch v1 (simulated attachment at top centre) | Floating v1 | Floating v1 | Not supported as overlay (see N7.3) |
| Notch v1 available | Yes, sized from hardware notch | Yes, design size | Yes, attached to top edge | Yes, attached to top edge | No |
| Placement over menu/top bar | Addon level `.statusBar`/above menu, y0 | Same | Top of work area | `_NET_WM_STATE_ABOVE`, top of work area | Compositor decides |
| Non-activating focus | NSPanel non-activating (addon) | Same | `focusable:false` → `WS_EX_NOACTIVATE`; toggled for typing | `type: 'notification'`/`'dock'` hints; best effort | — |
| Click-through outside shape | `setIgnoreMouseEvents(true,{forward:true})` + renderer hit-test | Same | Same | `setShape(rects)` input region | — |
| All Spaces / full-screen | Collection behaviour `canJoinAllSpaces`, `fullScreenAuxiliary` per preference | Same | Per-monitor, hides on full-screen apps by preference | Per workspace hint | — |
| Packaging | dmg + zip, notarised, hardened runtime | — | NSIS or MSIX, Authenticode / Trusted Signing | AppImage, deb, rpm | — |

## 5. Motion and interaction contract

All values are in device-independent pixels at the design size. They scale with the shell.

### 5.1 Presence states

```
Hidden ─show─► Resting(eyes) ─event─► Peek(eyes) ─timeout─► Resting
   ▲                │ hover/click/shortcut/question
   │                ▼
   └──lock/hide── Interacting{ Idle ⇄ Listening ⇄ Thinking ⇄ Speaking } ─end+4s─► Resting
                    │ open settings/search/workflow keeps Interacting; style switch animates shell only
```

| Trigger | Transition |
|---|---|
| Pointer enters the compact notch | Gaze only: identity eyes follow the pointer (≤ 1.5 px); no avatar |
| Click on the notch, global shortcut, Ask Diwan opens, or a question needs the owner | Resting → Interacting.Idle (eyes grow into the avatar) |
| Input focused and a keystroke within 1.5 s, or voice input active | → Listening |
| Message sent, awaiting first token or tool result | → Thinking |
| Tokens streaming | → Speaking (eye flicker follows token cadence, at most 6 Hz) |
| Stream done | → Idle; after 4 s with no pointer, focus or input → Resting (avatar shrinks back into the eyes) |
| Lock, sleep, display removed, notch disabled | Any → Hidden or Resting immediately, no animation, redacted |
| Reduced motion | Same states; no tilt, lift or travel; cross-fade ≤ 120 ms |

### 5.2 Timings

| Motion | Spec |
|---|---|
| Eyes → avatar (grow) | 300 ms spring (stiffness 420, damping 34, mass 1). Body scales 0.6 → 1 and fades in around the eye-pair centre. Identity eyes (6×14) settle into the avatar eye rects (scaled master eyes). The top band grows 44 → 66 px in the same spring; content below moves 22 px |
| Avatar → eyes (shrink) | 240 ms ease-out, reverse path |
| Pose change | 320 ms ease-in-out (Figma Smart Animate). Listening: tilt −6°, lift 1/40 of avatar height. Thinking: tilt +5°, eyes 70% height (top-anchored). Speaking: lift 1.5/40, eyes 82% |
| Shell expand (compact → expanded/settings) | Spring (stiffness 380, damping 32). Width and height animate as scalars; `notchPath` regenerates per frame; content fades in after 60% progress |
| Shell collapse | 260 ms ease-out |
| Style switch (Notch v1 ⇄ Floating v1) | 360 ms. Shoulder width 20 → 0 and top radius 0 → bottom radius; shell y 0 → 40; rim closes; halo unclips at the end |
| Blink | 120 ms close + 160 ms open. Only while Interacting or Resting and visible; random 4–9 s; never while hidden, locked or reduced motion |
| Gaze | Eyes shift up to 1.5 px toward the pointer while hovering; spring back on leave |
| Startup | As in the startup plan (2600 ms, deterministic sampler) |

### 5.3 Geometry functions (`packages/notch-geometry`)

- `notchPath({ width, height, style, shoulder = 20, radius = 32, closed })` returns path data.
  - **attached:** concave shoulders and an open rim (no top edge);
  - **floating:** equal top and bottom radius and a closed rim;
  - it matches the paths written in Figma by the shell-grow helper (docs/22).
- `characterLayers(character, colour)` returns typed layers (body, rim, face parts, nostrils, smile, eyes, glow) with paths and gradient stops from tokens.
- `poseTransform(pose, size)` returns tilt, lift and per-eye scale.
- `identityToAvatar(progress)` interpolates eye rects and body scale for the grow transition.
- The existing `sampleStartup` and `brandGeometry` from the startup plan move into this package.

## 6. Tasks

Sizes: S ≈ ≤1 day, M ≈ 2–3 days, L ≈ 4–6 days. "Done" always includes the Definition of Done in CLAUDE.md §3: tests, lint, type-check, EN-LTR/AR-RTL snapshots, copy checklist, docs, HANDOFF.

### Phase 0 · Decisions and spike

#### N0.1 Approve ADR-0013 and dependencies (S)
- [x] Owner reviews [ADR-0013](../../adr/0013-notch-host.md) and §3. Approved 2026-11-08; packages recorded in the ADR.
- [ ] Add approved packages to `pnpm-workspace.yaml` `catalog:` with exact versions; add `allowBuilds` entries for the addon toolchain only.

#### N0.2 Native host spike on real hardware (M) — gates ADR-0013
**Create:** `spikes/notch-host/` (not shipped; deleted after the decision, findings copied into the ADR).
- [ ] Transparent frameless panel at y0 over the menu bar on a notched MacBook and on a non-notched external display.
- [ ] Measure the hardware notch via a minimal addon call (`safeAreaInsets.top`, `auxiliaryTopLeftArea`, `auxiliaryTopRightArea`).
- [ ] Verify:
  - hover and click on the shape without activating the app;
  - typing into an input inside the panel;
  - click-through outside the shape;
  - Spaces and full-screen behaviour;
  - Mission Control;
  - sleep and wake;
  - display hot-plug.
- [ ] Render the avatar pose loop and the shell expand at the target sizes. Record fps, frame-time p95, CPU and memory (Instruments + DevTools).
- [ ] **Gate:** every row of §4 for macOS passes, and the budgets in §1 hold. If either fails, record why and switch to the SwiftUI helper alternative in ADR-0013 before continuing.

### Phase 1 · Shared foundations

#### N1.1 Notch tokens from Figma (M)
**Modify:** Figma Notch file variables, `packages/tokens` generator inputs, `docs/13`.
- [ ] In Figma, create variables with code syntax for:
  - notch material (black → charcoal stops, rim gradient stops, halo colours and alphas);
  - the character palette (`character/{graphite|indigo|violet|ocean}/body-1..4`, `face-1..3`);
  - eye colours;
  - motion (`motion/notch/expand`, `pose`, `grow`, `blink` durations and spring constants as numbers).
  
  Bind the page-06 components to them.
- [ ] Export through the existing pipeline. The generator test fails on any variable without code syntax. Output: CSS vars, TS constants, Swift `DiwanTokens`.
- [ ] Test: the four palettes match the hex table in docs/22; contrast of eyes against each body ≥ 3:1.

#### N1.2 `packages/notch-geometry` (new package) (L)
**Create:** `src/notch-path.ts`, `src/character.ts`, `src/pose.ts`, `src/identity-to-avatar.ts`, `src/startup/*` (moved from the startup plan), tests beside each.
- [ ] Failing tests first:
  - `notchPath` matches the Figma path data for compact (472×136), expanded (672×320/520/572) and floating variants within 0.01 px;
  - the rim is open for attached and closed for floating;
  - invalid or NaN sizes throw;
  - topology is identical across sizes, so morphs interpolate.
- [ ] Implement pure functions, with no DOM and no timers.
- [ ] Pose tests: transforms for each pose at 44, 64 and 240 px; reduced-motion pose has zero tilt and lift.
- [ ] `identityToAvatar(0)` equals identity eye rects and `identityToAvatar(1)` equals avatar eye rects; the curve is monotonic.

#### N1.3 Character data pipeline from Figma (M)
**Create:** `packages/notch-geometry/scripts/import-figma.ts`, `data/characters.json` (generated, committed), `scripts/codegen-swift.ts` → `swift/Sources/DiwanNotchGeometry/Characters.swift`.
- [ ] The script reads `Notch Character` variants via the Figma REST API. It needs a token from the keychain or an env var, never committed.
- [ ] It extracts per layer: name, vector path data, bounds and fill role (body / face / nostril / smile / eye / glow / rim), normalised to a 240×220 box. Colours resolve to token names, not hex.
- [ ] Generated JSON is reviewed in PRs. A CI check (`pnpm --filter @diwan/notch-geometry check:figma`, optional, needs a token) fails if Figma and the JSON drift.
- [ ] Swift codegen emits `Path` builders and palette references for iOS.
- [ ] Test: every character has body, rim and two eyes; the eye-pair centre and spacing are identical across characters (the shared anchor in docs/22).

#### N1.4 Device preferences contract and store (M)
**Modify:** `packages/contracts/src/settings/*` (device preference schema), `packages/i18n` (labels and descriptions), `docs/22`.
**Create:** `apps/desktop/src/notch/preferences.ts` with a test.
- [ ] Zod schema, versioned (`v: 1`):
  - `notch.enabled`, `notch.display` (`main` | `notched` | `cursor` | displayId);
  - `notch.style` (`notch-v1` | `floating-v1`), `notch.character`, `notch.characterColour`;
  - `notch.startupAnimation`, `notch.staticBrandSymbol`, `notch.followSystemMotion`;
  - `notch.hideInFullScreen`, `notch.shortcut`.
- [ ] Defaults:
  - style is `notch-v1` on macOS and `floating-v1` on Windows and Linux;
  - character `robot-v1`, colour `graphite`.
- [ ] Store in the main process: a JSON file in `app.getPath('userData')` with atomic write (temp + rename) and Zod parse on read. Corrupt or unknown versions fall back to defaults with a logged warning. A migration function is used for future versions.
- [ ] i18n: `settings.<key>.label|description` in EN and AR (the catalog test requires both). Arabic per docs/19; option names per the docs/22 table.
- [ ] Tests: round trip, corrupt file, unknown version, a removed display resolving to an available one.

#### N1.5 IPC bridge for the notch (S)
**Create:** `apps/desktop/src/notch/ipc.ts`, `apps/desktop/src/notch/preload.ts`, `packages/contracts/src/notch/ipc.ts`.
- [ ] Allow-listed channels:
  - `notch:prefs:get|set|changed`;
  - `notch:hit-test` (renderer → main: inside shape yes/no);
  - `notch:focus:request|release`;
  - `notch:metrics` (main → renderer: display, notch rect, scale, style);
  - `notch:presence` (debug only in dev).
- [ ] Every payload is parsed with Zod; unknown channels are rejected. Test with a fake `ipcRenderer`/`ipcMain`.

### Phase 2 · macOS native host

#### N2.1 `packages/notch-native` addon (L)
**Create:** `binding.gyp`, `src/notch.mm`, `index.ts` (typed wrapper, `node-gyp-build` loader), `prebuilds/` (CI artefacts, not committed), tests (`vitest`, macOS-only, skipped elsewhere).

API:

```ts
getDisplays(): Array<{
  id: number;
  frame: Rect;
  visibleFrame: Rect;
  scale: number;
  notch: { rect: Rect; height: number } | null;
}>;
configurePanel(handle: Buffer, opts: {
  level: 'aboveMenuBar' | 'floating';
  joinAllSpaces: boolean;
  fullScreenAuxiliary: boolean;
  nonActivating: boolean;
}): void;
setFrameExact(handle: Buffer, rect: Rect): void;   // bypasses frame constraining for y0 placement
onDisplaysChanged(cb: () => void): () => void;
```

- [ ] Use `NSScreen.safeAreaInsets` with `auxiliaryTopLeftArea`/`auxiliaryTopRightArea` (macOS 12+). Notch width is the screen width minus both auxiliary widths. Return `null` when there is no notch.
- [ ] Window handle from `BrowserWindow.getNativeWindowHandle()` (`NSView*`) → `window`. Set the level (status/menu level), `collectionBehavior` (`canJoinAllSpaces`, `stationary`, `fullScreenAuxiliary`, `ignoresCycle`) and the non-activating panel style mask.
- [ ] Defensive: every call checks the main thread and the handle; there are no exceptions across the N-API boundary.
- [ ] Build: `prebuildify --napi` for darwin-arm64 and darwin-x64 in CI; `@electron/rebuild` for local dev. Document in `docs/13` (macOS build needs Xcode CLT).
- [ ] Tests: metrics shape on the CI mac runner, a non-notched result on a VM, and the wrapper refuses calls on non-darwin platforms.

#### N2.2 Notch window manager (L)
**Create:** `apps/desktop/src/notch/window.ts`, `placement.ts`, `hit-test.ts`, `lifecycle.ts`, tests.
- [ ] `resolvePlacement(display, prefs, metrics)`:
  - Notch v1 is centred on the notch rect, or on the top centre when there is none, at y0;
  - Floating v1 sits at the menu-bar bottom + 10 px (docs/22: 40 px below the display top).
  
  The window is a fixed **envelope** (shell max size plus halo margin, about 832×(max content + 120)), so it is never resized per frame. Tests cover 1×/2×, negative origins, a small work area and a removed display.
- [ ] Create the window with:
  - `frame:false`, `transparent:true`, `hasShadow:false`, `resizable:false`, `movable:false`;
  - `skipTaskbar:true`, `type:'panel'` (macOS), `focusable` toggled;
  - `webPreferences`: sandbox, contextIsolation, the preload above, `backgroundThrottling:false` only while animating.
- [ ] Then call `configurePanel` and `setFrameExact` via the addon. `showInactive()` for presence; `focus()` only on `notch:focus:request` (input focused); release on Esc or blur.
- [ ] Click-through: `setIgnoreMouseEvents(true, { forward: true })` by default. The renderer hit-tests `mousemove` against the current shell path (`SVGGeometryElement.isPointInFill`) and sends `notch:hit-test`; main toggles ignore off while inside, debounced at 16 ms.
- [ ] Lifecycle (`powerMonitor`, `screen`, `nativeTheme`):
  - lock → redact and hide;
  - suspend → cancel motion;
  - resume → settle, never replay startup;
  - display added, removed or metrics changed → re-place;
  - theme → push to the renderer;
  - full-screen app → hide or keep per `hideInFullScreen`.
- [ ] Global shortcut from prefs (`globalShortcut`); a conflict shows a settings warning.
- [ ] Tests: unit tests with fake Electron and addon. A real-device evidence checklist (screen recordings) is attached to the PR.

### Phase 3 · Renderer, character and motion

#### N3.1 `<NotchShell>` (M)
**Create:** `packages/ui/src/notch/NotchShell.tsx`, `notch-shell.css`, tests.
- [ ] Props: `style`, `width`, `height`, `topBand` (44 | 66), `theme`.
- [ ] Renders the material fill, the rim (spectral gradient, open or closed) and the halo, all from `notchPath`. Light theme uses the black-to-charcoal material.
- [ ] Halo: a static `drop-shadow` filter on its own layer. During morphs, transform a cached halo layer instead of re-filtering every frame, and verify with a DevTools paint profile.
- [ ] The content slot uses logical CSS and `dir` from i18n. Shell geometry never mirrors.
- [ ] Playwright snapshots against Figma exports for compact, expanded, settings and floating, in EN/AR × Light/Dark.

#### N3.2 Character components (M)
**Create:** `NotchCharacter.tsx` (full, any size), `NotchIdentity.tsx` (eyes, ear outlines for Monkey/Donkey), `NotchAvatar.tsx` (avatar with pose), `character.css`.
- [ ] Render from `characterLayers(character, colour)`: gradients via `<linearGradient>` with token stops, rim as a separate stroke path (never a cloned fill), glow toggle, and the rim stroke clamped to ≥ 1 px at small sizes (docs/22: 1.1 px at 44–64 px, glow 55%).
- [ ] Decorative layers are `aria-hidden`. The accessible name comes from the presence state (for example, "Diwan, listening" / «ديوان يستمع»), announced on state change, debounced, never per frame.
- [ ] Snapshot tests for every Character × Colour × Pose at 24, 44, 64 and 240 px against Figma exports (pixelmatch threshold agreed in N9.1).

#### N3.3 Presence and pose state machine (M)
**Create:** `packages/ui/src/notch/presence.ts` (pure reducer), `presence-store.ts` (Zustand), `assistant-pose-bridge.ts`, tests.
- [ ] Reducer of `(state, event) → state` for §5.1. Events:
  - `pointerEnter`, `pointerLeave`, `shortcut`, `inputFocus`, `keystroke`;
  - `send`, `firstToken`, `token`, `done`, `idleTimeout`;
  - `lock`, `hide`, `reducedMotionChanged`.
- [ ] Bridge: subscribe to the Assistant stream (existing contracts) and map events to presence events. Token cadence is throttled to ≤ 6 Hz for eye flicker.
- [ ] Tests:
  - every transition in the §5.1 table;
  - lock from any state;
  - `done` while hovered stays Interacting;
  - idle timeout only without pointer or focus;
  - reduced motion keeps the states.

#### N3.4 Motion driver (M)
**Create:** `packages/ui/src/notch/motion.ts`, tests.
- [ ] Scalars:
  - shell: `width`, `height`, `topBand`, `shoulder`, `topRadius`, `offsetY`;
  - character: `tilt`, `lift`, `eyeScaleL`, `eyeScaleR`, `grow`;
  - eyes: `gazeX`, `gazeY`.
- [ ] Animate with `motion` springs/tweens (§5.2 constants from tokens). If `motion` is not approved, a local critically damped spring with the same API.
- [ ] One frame loop only while some scalar is moving; it stops at rest (assert 0 pending frames). Cancels on lock, hide, unmount and reduced-motion change. Blink scheduler with `setTimeout`, suspended when not visible.
- [ ] Tests with an injected clock: settle times, cancellation, no frames after rest, reduced motion.

#### N3.5 Eyes ⇄ avatar grow transition (M)
- [ ] Compose `NotchIdentity` and `NotchAvatar` with the `grow` scalar via `identityToAvatar`. The eye-pair centre stays fixed throughout, so the gaze never jumps.
- [ ] Top band 44 → 66 and content offset 22 in the same spring. The shell path regenerates (no stretch).
- [ ] Playwright captures at grow 0, 0.25, 0.5, 0.75 and 1 for each character, in EN/AR × Light/Dark. Compare 1.0 with the page-06 interaction frames.

#### N3.6 Startup per character (M) — extends the startup plan
- [x] **Design:** Monkey v1 and Donkey v1 startup (eleven poses) and compact interaction states are on page 02, Dark and Light, built on the Robot eye anchor (docs/22, *Startup and compact interaction per character*). Owner sign-off pending.
- [ ] Implement the startup plan tasks 1–4 inside `notch-geometry` and `ui`. Monkey and Donkey scale uniformly through Compress, then cross-fade into the shared attachment during Rise (1650–2200 ms), ending with their identity mark.
- [ ] The startup ends in Resting (eyes) of the selected character and colour.

#### N3.7 Settings: character, colour, style (M)
**Modify:** the notch settings view (docs/22 Settings), `packages/i18n`.
- [ ] Character chips with live 24 px faces, colour swatches (20 px in 28 px targets, spectral ring on the selected one, accessible names), and style chips with shape glyphs, all as in Figma page 03.
- [ ] Changes apply instantly with animation:
  - colour cross-fades the gradient stops in 200 ms;
  - character cross-fades the silhouette with the eyes held;
  - style runs the §5.2 style switch and re-places the window via IPC.
- [ ] Keyboard: roving tabindex within each group; arrows move the selection; RTL reverses the arrow keys.
- [ ] Tests: persistence round trip; keyboard in EN/AR; a screen-reader name for each option.

#### N3.8 Content integration (L) — links the workflows plan
- [ ] Host the activity, Ask Diwan, search, settings and workflow views from the workflows plan inside `<NotchShell>` with the expand and collapse morph.
- [ ] Interaction views reserve the 66 px top band (avatar); passive peeks keep the 44 px band (eyes).

### Phase 4 · Windows and Linux

#### N4.1 Windows host (M)
- [ ] Placement: Floating v1 by default at the work-area top + 12 px, centred. Notch v1 attaches to the display's top edge (simulated).
- [ ] `type:'toolbar'` (no Alt-Tab), `skipTaskbar`, `focusable:false` (`WS_EX_NOACTIVATE`) by default, toggled for typing. `setAlwaysOnTop(true,'screen-saver')`. Hide over full-screen apps by preference.
- [ ] Click-through with `setIgnoreMouseEvents(true,{forward:true})` and the same hit-test protocol. Per-monitor DPI (DIP coordinates). Test a top-docked taskbar and mixed-DPI monitors.
- [ ] Packaging: NSIS (or MSIX) with code signing (Authenticode or Azure Trusted Signing), and `electron-updater`.
- [ ] Evidence: recordings on Windows 11 (100%, 150% and 200% scale), click-through, focus and typing.

#### N4.2 Linux host (M)
- [ ] Support matrix: X11, and XWayland via `--ozone-platform=x11` when the notch is enabled. Native Wayland disables the overlay: the notch features fall back to the main window plus a tray icon, with a settings note.
- [ ] Placement at the work-area top (respecting the GNOME or KDE panel). `type:'notification'` or `'dock'` hints; always on top.
- [ ] Click-through: `setShape([shellRect])` input region, updated on morph end (not per frame); `forward` is unsupported on Linux.
- [ ] Packaging: AppImage, deb and rpm. Optional later: Flatpak; a layer-shell helper for wlroots/KDE Wayland.
- [ ] Evidence: GNOME (X11), KDE (X11) and GNOME Wayland fallback behaviour.

### Phase 5 · iOS and iPadOS companion (optional, after the desktop)

#### N5.1 Live Activity and Dynamic Island (L)
**Modify:** `apps/ios` (ActivityKit and WidgetKit already in docs/13).
- [ ] Dynamic Island:
  - compact leading: the character's eyes, from the Swift `DiwanNotchGeometry` output;
  - compact trailing: run status;
  - minimal: eyes;
  - expanded: avatar (selected character and colour) + task title + status + one action deep link.
- [ ] Animations are limited to system Live Activity transitions; the pose updates on state changes (Thinking, Speaking, Done) via ActivityKit updates or APNs. Keep the payload ≤ 4 KB, with no private text when locked.
- [ ] Preferences sync: character and colour from the server settings model, if the owner chooses to sync them across devices; otherwise the iOS defaults.

### Phase 6 · Verification and release

#### N6.1 Visual regression against Figma (M)
- [ ] An export script renders the Figma reference PNGs (Figma REST images API) for each state in page 06 and pages 01/03. Playwright renders the same states with injected fixtures.
- [ ] Pixelmatch with agreed thresholds (text excluded, or with font hinting tolerance). Matrix: style × character × colour × pose × EN/AR × Light/Dark (sampled; full matrix nightly).

#### N6.2 Motion verification (M)
- [ ] Deterministic captures with an injected clock at each §5.2 keyframe, plus real-time screen recordings (macOS `screencapture -v`) of grow, poses, expand and style switch.
- [ ] Measure fps and frame-time p95 (DevTools trace and Instruments), and idle CPU (Activity Monitor or `powermetrics`) against the §1 budgets. Attach the numbers to the PR.

#### N6.3 Accessibility and localisation (S)
- [ ] VoiceOver (macOS), Narrator (Windows) and Orca (Linux) on the expanded views. Focus is trapped in the expanded notch and restored on collapse; Esc collapses.
- [ ] Reduce motion, reduce transparency (solid materials) and increase contrast (stronger rim).
- [ ] Arabic: content RTL, shell and character unmirrored, bidi isolation for IDs, docs/19 §6 checklist.

#### N6.4 Release (M)
- [ ] macOS: hardened runtime, notarisation and stapling. No Screen Recording or Accessibility entitlements; login item via `app.setLoginItemSettings`.
- [ ] Feature flag `notch.enabled` default off until owner sign-off; dogfood for one week of daily use (docs/15: phases are used daily before the next).
- [ ] Release notes in EN/AR, updated docs/22 and docs/13, and ADR-0013 marked Accepted.

## 6a. Test machines and VMs

This Mac has [Tart](https://tart.run) 2.41 and UTM installed. Apple's Virtualization framework (Tart) runs macOS and Linux guests only, so Windows uses UTM.

| Target | Tool | Setup |
|---|---|---|
| macOS (notched) | This MacBook | Real hardware is required for notch metrics, ProMotion and focus evidence |
| macOS (clean, no notch) | Tart macOS image (`ghcr.io/cirruslabs/macos-tahoe-xcode`, already pulled) | Fresh-install, permission and notarisation checks; the virtual display has no notch, so it tests the simulated attachment |
| Ubuntu (latest LTS) | Tart | `tart clone ghcr.io/cirruslabs/ubuntu:latest diwan-ubuntu`, then install a desktop (`ubuntu-desktop-minimal`) to test GNOME Wayland, the XWayland opt-in and the tray fallback |
| Fedora Workstation (latest) | Tart | `tart create --linux diwan-fedora`, then `tart run diwan-fedora --disk <Fedora Workstation aarch64 ISO>` to install. GNOME on Fedora is Wayland-only, so it tests the XWayland path and the fallback |
| Windows 11 | UTM (Windows 11 on ARM) | Build `win-arm64` and `win-x64`; x64 runs under Windows emulation. Sign off on one real x64 PC before release |

Linux and Windows images are created when Phase 4 starts; they are not part of the repository. Record each image version in the test evidence.

## 7. Dependency order

```
N0.1 ─► N0.2 ─┬─► N2.1 ─► N2.2 ─────────────┐
              │                              ▼
N1.1 ─► N1.2 ─┼─► N1.3 ─► N3.2 ─► N3.5 ─► N3.6
              │            ▲                 │
N1.4 ─► N1.5 ─┘   N3.1 ────┤                 ▼
                  N3.3 ─► N3.4 ─────────► N3.7 ─► N3.8 ─► N4.1 / N4.2 ─► N6.x ─► N5.1 (optional)
```

Shared foundations (N1.x) and the macOS spike (N0.2) can run in parallel. Windows and Linux start after the renderer is stable on macOS.

## 8. Risks

| Risk | Mitigation |
|---|---|
| Chromium in a transparent always-on-top window misses 120 Hz or drops frames during blur | Spike gate N0.2; cached halo layer; scalars-only animation; SwiftUI helper fallback in ADR-0013 |
| macOS changes window constraining near the menu bar | `setFrameExact` in the addon, plus a re-place on display change; tested on each new macOS beta |
| Click-through toggling lags and eats clicks near the edge | Hit-test against the real path, 16 ms debounce, forward events; tests with recorded pointer paths |
| Wayland cannot overlay | Documented fallback (main window + tray); XWayland opt-in |
| Figma and code drift | Generated geometry JSON with a CI drift check; pixelmatch suite |
| Character names in Arabic («حمار» reads as an insult) | Owner decision recorded in docs/22; chips can show the face only in Arabic |
| New dependencies refused | In-house spring alternative (N3.4); addon is required for macOS Notch v1 (else Floating-only on macOS) |

## 9. Acceptance evidence (per docs/22, extended)

| Requirement | Evidence |
|---|---|
| Placement | Recordings: notched Mac, non-notched external display, negative origins, hot-plug, Spaces, full-screen |
| Focus and click-through | Recording of typing in Ask Diwan without activating the main window; clicks through the halo margin reach the app beneath |
| Characters and colours | Pixelmatch report for the Character × Colour × Pose matrix at 24/44/64/240 px |
| Interaction motion | Clock-injected captures at §5.2 keyframes, plus measured fps/CPU numbers |
| Settings | Persistence tests, keyboard and screen-reader recordings in EN and AR |
| Windows / Linux | Recordings per §4 rows on Windows 11 and GNOME/KDE X11; Wayland fallback screenshot |
| Release | Notarisation log, signed installers, feature-flag default off |
