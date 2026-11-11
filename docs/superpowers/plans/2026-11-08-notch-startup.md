# Diwan notch startup implementation plan

> **For whoever implements this:** follow [`AGENTS.md`](../../../AGENTS.md) and the [engineering standards](../../engineering/engineering-standards.md), task by task in order. No skill is required: none is adopted ([AI skills](../../engineering/ai-skills.md)). Steps use checkbox (`- [ ]`) syntax.

**Goal:** Implement Diwan’s character wake-up → contraction → upward travel → attached-notch sequence with deterministic, interruptible animation.

**Architecture:** A pure TypeScript pose sampler drives an editable SVG character and an explicitly bounded startup overlay. React renders presentation; Electron main owns window placement/focus/lifecycle. The startup sequence is independent of Assistant service readiness and never makes tool calls.

**Tech stack:** TypeScript, React, SVG, CSS, requestAnimationFrame only while animating, Electron, Vitest and Playwright. Existing pnpm/Turborepo, tokens and bilingual catalogs. No animation package is required.

**Spec:** ../../22-diwan-notch.md. This plan implements the startup portion of the Diwan Notch requirements.

## Global constraints

- Work in task worktree; no changes to infra, deployment, CI or migrations for startup animation.
- The Electron/React shell and embedded control plane are implemented (DIW-107/113), with first run/sign-in (DIW-111). The Notch host, geometry and motion remain planned. Reuse the existing shell and validated IPC; do not treat a mock as proof of native behaviour. See the [implementation snapshot](../../15-roadmap-and-tasks.md#current-implementation-snapshot).
- Node 26.13.0 and pnpm 12.18.0 are current repository pins; versions stay catalogued/locked.
- No new package for SVG morphing. If React/Electron dependencies are not yet integrated, use the existing foundation tasks rather than silently broadening this change.
- English Geist, Arabic Readex Pro; code Geist Mono. Character and top-centre geometry do not mirror in RTL.
- Every added visible string goes into both catalogs. Use existing generated tokens and export any approved new notch/motion tokens from Figma through the established pipeline.
- Character assets contain data and SVG geometry, never scripts. Only Diwan-owned bundled assets are used.

## Normalised motion contract

The default notch character is a soft satin graphite body with Diwan’s eye proportions, not the D glyph. The product logo asset is unchanged. Derive eye aspect 26:58 and paired spacing from the logo; render the eyes independently in brand cyan (#22D3EE). Use a subtle finite cyan glow. Keep status colours outside eye colour.

The following 2600 ms timeline uses preview centre x720 in a 1440×980 MacBook composition. Native placement maps normalised phases to device-independent display bounds.

| Time ms | Phase | Body w×h | Preview top | Eye scale | Crest factor | Glow opacity |
|---|---|---|---|---|---|---|
| 0 | hidden | 240×170 | 330 | 0 | 1 | 0 |
| 150 | glow | 240×170 | 330 | 0 | 1 | .18 |
| 350 | soft outline | 240×170 | 330 | 0 | 1 | .35 |
| 650 | eyes waking | 240×170 | 330 | .2 | 1 | .45 |
| 900 | awake | 240×170 | 330 | 1 | 1 | .45 |
| 1200 | blink | 240×170 | 330 | .1 | 1 | .35 |
| 1400 | reopen | 240×170 | 330 | 1 | 1 | .35 |
| 1650 | contract | 232×110 | 300 | 1 | .6 | .25 |
| 1900 | rise | 228×64 | 125 | 1 | .2 | .15 |
| 2200 | dock | 224×46 | 37 | 1 | 0 | .05 |
| 2600 | rest | 224×44 | 36 | 1 | 0 | 0 |

Body uses the same Bézier command topology in every pose. For width w, height h and crest c:

`M0,.40h C0,.13hc .05w,.04hc .18w,.06hc C.32w,.09hc .34w,.15hc .5w,.15hc C.66w,.15hc .68w,.09hc .82w,.06hc C.95w,.04hc w,.13hc w,.40h Lw,.65h Cw,.91h .94w,h .74w,h L.26w,h C.06w,h 0,.91h 0,.65h Z`.

The crest factor flattens the top continuously into the camera attachment. Do not crossfade to a disconnected card. The camera/enclosure stays black; Light-mode expanded content keeps the continuous black-to-charcoal material defined in docs/22. Desktop remains visible.

Use an eye expansion scalar independent of body width:0 at rest,1 fully awake. Eye height is `14 + 13.2*eyeExpansion`, width is height ×26/58 and centre separation is `17.5 + 17.7*eyeExpansion`. Interpolate the eye scalar with phase progress, rather than deriving it from body width. Eye centre y is `.55h` inside the floating body, interpolating to18px below the attached top during docking so it matches the expanded identity band. Scale eyelid height around that centre, independently of body flattening. Clamp motion/intermediate inputs. Final eye height14, width≈6.28, separation17.5. Hover shifts both eyes up to1.5px; press height multiplier .45; thinking briefly closes one eye to .2. Reduced motion uses the settled body/eyes and no intro loop.

Interpolate body geometry, placement, opacity and eye scalars with one finite monotonic-clock RAF. All numeric values are design requirements, not existing runtime implementation.

## Review focus

- Display removed mid-animation: cancel and settle on the surviving display without an offscreen window.
- Late animation callback after close/unmount: must not resurrect overlay or schedule another frame.
- Reduced motion enabled mid-sequence: settle immediately with no flash or second startup.
- Critical/Needs-you event while waking: retain authoritative event, complete or skip intro, then show the correct activity state once.
- Suspend/resume or a large timestamp jump: settle by elapsed monotonic time, without replaying missed frames.

## Task 1: Pure timeline and geometry

**Create:** `packages/ui/src/companion/startup-timeline.ts`, `startup-timeline.test.ts`, `brand-geometry.ts`, `brand-geometry.test.ts`.

**Interfaces:** `sampleStartup(elapsedMs: number, reducedMotion: boolean): StartupPose`; `brandGeometry(pose: StartupPose): BrandGeometry`. Pose includes phase, width/height, centre/top, eye scale/opacity, brand opacity, outline opacity, glow opacity, enclosure fraction and settled flag. Time must be finite and clamped to 0…2600; negative time means hidden. Reduced motion immediately returns settled.

- [ ] Write failing Vitest cases: sample at every table boundary; eye reopen at 1400; negative time hidden; 2600 and later settled; reduced motion settled at 0; NaN rejected; no discontinuity around 1650/1900/2200; original brand proportions and native eye bounds preserved.
- [ ] Run `pnpm --filter @diwan/ui test -- src/companion/startup-timeline.test.ts`; confirm missing-module failure before implementation.
- [ ] Implement the typed sampler and interpolation functions from the table. Keep one constant timeline shared by preview/native; no scattered component timeouts.
- [ ] Test equal body path topology across poses, native eye aspect/spacing, invalid dimensions, crest flattening and gap-free final attachment.
- [ ] Implement numeric body control points, placement and independent eye geometry; keep the product logo asset unchanged.
- [ ] Run both focused tests, package typecheck/lint; commit `feat(COMPANION): define deterministic notch startup poses`.

## Task 2: Startup renderer and lifecycle

**Create:** `packages/ui/src/companion/NotchStartup.tsx`, `notch-startup.css`, `startup-controller.ts`, `startup-controller.test.ts`. **Modify:** `packages/ui/src/index.ts` for exports; DOM/JSX config only as part of authorised React foundation integration.

**Interfaces:** `NotchStartup({ mode: 'preview' | 'native', reducedMotion: boolean, onSettled: () => void })`; controller `start(clock, scheduler)`, `cancel()`, `settle()` with injected monotonic clock/scheduler. `onSettled` fires once, including the reduced-motion path.

- [ ] Write failing tests: start only once; cancel removes pending frame; unmount never invokes callbacks; reduced-motion change settles once; jump from 200→5000 settles immediately; one pending frame maximum.
- [ ] Implement one RAF loop while running, sampling `performance.now() - startedAt`. Cancel RAF on unmount, close, lock and motion-disable. No timer chain and no idle RAF.
- [ ] Render soft character body, Diwan-proportioned eyes, enclosure, outline and glow as distinct layers with fixed names matching Figma. Glow is behind the satin character body; eye geometry is centred while scaling. Use a bounded blur and disable it after settling.
- [ ] Preview-only component places the animation over its editable MacBook desktop. Native mode paints transparent outside the brand and enclosure, without covering or replacing the desktop.
- [ ] Mark decoration hidden from assistive tech. Announce only meaningful app readiness via established UI, never every pose. UI locale changes cannot restart animation.
- [ ] Run controller tests, typecheck/lint; commit `feat(COMPANION): render interruptible startup animation`.

## Task 3: Electron overlay placement and interruption

**Depends on:** working Electron foundation tasks; do not add an alternative native client.

**Create:** `apps/desktop/src/companion/startup-window.ts`, `startup-window.test.ts`, `startup-placement.ts`, `startup-placement.test.ts`.

**Interfaces:** `resolveStartupPlacement(displayBounds, workArea, scaleFactor, reservedInset): StartupPlacement`; `createStartupWindow(deps): { start(), settle(), close() }`. Explicit inset input avoids guessing physical cutout bounds. Reuse the shell's validated narrow IPC bridge; no new renderer access to Node APIs.

- [ ] Write failing placement tests: 1×/2×, negative monitor coordinates, missing preferred display, small work area, removed display. Work in device-independent pixels; never treat physical pixels as Mac screen points.
- [ ] Implement a frameless, transparent, sandboxed, non-activating startup surface bounded to the character's animation envelope. Do not grab keyboard focus. Prove transparent margins do not eat app clicks; do not assume a transparent window provides shape hit-testing automatically.
- [ ] At completion, shrink/reposition the window to compact notch bounds with inverse shoulders; no old giant invisible input area. Transfer to compact/activity renderer in the same lifecycle without a white frame or remount flash.
- [ ] Test display removal/lock/full-screen/sleep closes or settles the intro according to shell visibility rules; resume never replays it. Use a cancellation generation so stale promises cannot re-show it.
- [ ] Queue incoming notification presentation until intro settles; latest server state wins. Critical notification routing remains independent. No model or network wait controls the animation clock.
- [ ] Run `pnpm --filter @diwan/desktop test`, typecheck/lint; capture real-device focus/click-through/display evidence; commit `feat(COMPANION): integrate startup overlay lifecycle`.

## Task 4: Preview, preferences and verification

**Create:** `apps/desktop/src/companion/startup-preview.tsx`, `startup.e2e.ts`; test location may follow the Electron shell's E2E convention when available. **Modify:** existing companion settings route and versioned local preferences once implemented. Add explicit “Replay startup” / «إعادة عرض البداية» keys to both catalogs only when that control is built.

**Interfaces:** `replayStartupPreview()` operates only inside settings preview; startup policy input `enabled`, `reduceMotion`, `hasShownThisLaunch`. Native startup runs once per app launch if enabled; never on conversation switch, account fallback or routine reconnect. Character-disabled preference uses static symbol and skips intro. These are implementation defaults to review alongside the startup design.

- [ ] Add deterministic Playwright captures with injected clock at all table times plus 1400 ms, in both interface locales. Character geometry is identical in Arabic; no text in the animation itself requires mirrored geometry.
- [ ] Assert native mode never creates a wallpaper/backdrop layer. Test preference changes, replay spam and rapid close/reopen cancel previous preview instances.
- [ ] Capture a real-time 60 fps render and compare character geometry/eyes/enclosure at phase boundaries against the specified poses. Record actual measured timings and deviations; Figma stills do not certify interpolation fidelity.
- [ ] Measure animation frame pacing and idle RAF count on identified hardware. After settled: 0 active animation callbacks; blink must be finite, scheduled sparsely and suppressed when hidden/reduced-motion. Record measured CPU/memory figures on the test hardware.
- [ ] Run focused tests plus repository `pnpm verify` after dependencies/foundation are available, collect CI evidence, independent review and owner visual sign-off. Commit `test(COMPANION): verify startup choreography and interruptions`.

## Design and evidence

[Diwan — Notch](https://www.figma.com/design/95jc4vO80BbLmGU7KTux93), page 02 · Character startup & interaction (`2:147`). Dark startup begins `13:563`; Light begins `13:865`. Each has eleven automatic poses, hover/press/thinking/readiness, a reduced-motion specimen and a same-page search endpoint. Search & commands live on page04 (`12:292`). Soft body and eyes are separate editable layers.

Runtime motion still requires a captured playback comparison against this contract. Startup is independent of Assistant backend, search implementation, metrics, attachment delivery and task execution; their requirements are in docs/22-diwan-notch.md.

## Satin material implementation

Use the Character material section of docs/22 for gradient, rim, eye and shadow values. Render rim as a separate stroke-only path sharing the body geometry; never clone its body fill into the rim. Fade the large intro halo during docking; retain the static coloured rim specified in docs/22 on resting and expanded surfaces. Remove all active decorative frame callbacks after settle. Keep a static fallback for reduced motion. Verify both light and dark desktop contexts, not just a dark studio background.

## Shared identity integration

Use one reusable SatinEyes component in expanded, compact, search and settings attachment views. Centre its 44×28 design box in the top band. Final startup gaze and subsequent expansion share a single anchor; test that swapping from settled startup to activity has no gaze jump. Apply the layout contract in docs/22 for content/footer spacing and locale-aware trailing actions.

## Shared attachment and settings

Follow docs/22 hardware and shoulder geometry. Settings is a content state of the same attached surface (672×520), not another window. Search shares 672px width and the eye anchor. Runtime transition tests must cover activity→settings→section change→return in both themes and directions, without a detached intermediate surface or gaze jump.
