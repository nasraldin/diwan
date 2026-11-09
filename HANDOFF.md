# HANDOFF · DIW-111 Desktop first run S12 (A1–B3, sign-in)

Branch `diwan/DIW-111-first-run` from main 8f49f52. AC (docs/15): **US-14 timings; EN/AR; passkey works with Touch ID**.

## Plan

### Scope (docs/screens/S12-onboarding.md v2, Figma Desktop App `hSP2B27tqrvRslqODuVMeU`)
A1 Welcome → A2 Where Diwan runs (On this Mac / On my server: checking · reachable · unreachable · owner exists) → B1 Owner account (filling · weak · breached) → B1b Touch ID (offer · waiting · cancelled/skip) → B1c Recovery codes (not confirmed · saved) → B2 About you → B3 First workspace → B3b Agent freedom (choosing · creating) → Home. Sign in (returning): Touch ID · waiting · password · wrong password · locked · recovery code.
Both layouts from the toolbar: **Conversation** (default; scripted, deterministic: no AI, P2/L1/L2) and **Step by step**. Every state in EN·Light, EN·Dark, AR·Light, AR·Dark.

### Server + contracts (apps/server, packages/contracts)
- `updateOwner` `PATCH /v1/owner` (owner): `UpdateOwnerRequest { timezone?, workingHours?, updatePreference? }` → `Owner`; publishes `owner.updated`. (B2)
- Workspaces: `Workspace` gets `createdAt`; `listWorkspaces` `GET /v1/workspaces`, `createWorkspace` `POST /v1/workspaces` (`CreateWorkspaceRequest { name, color, icon, defaultPresetId }`; colour and icon from the library's swatch and icon sets) → 201 `Workspace`; `workspace.updated` event. Migration `0005_workspaces`. (B3/B3b)
- Tests: route tests on embedded Postgres (auth, validation, event published).

### Desktop main process (apps/desktop/src/main)
- **Connection choice** (A2): `preferences.json` gains `connection: { kind: "this_mac" } | { kind: "server", url }` (null until A2). The embedded control plane starts only for `this_mac`; `server` uses `server-connection` (`checkServer`, `createOwner`) and the session talks to that URL. Bridge: `connection.check(url)`, `connection.choose(...)`.
- **Session** (`OwnerSession`): `createOwner` (embedded fills the setup code itself; remote takes the typed code), `signInWithRecoveryCode`, passkey sign-in, passkey registration (B1b), recovery codes handed to the page once for B1c.
- **Passkeys.** Chromium only runs WebAuthn for an https origin under the RP ID (spike: `rpId localhost` from `https://app.localhost` → SecurityError; `diwan.test` from `https://app.diwan.test` passes the RP ID check). So the page moves from `diwan://app/` to **`https://app.<rpId>/`**, served by `protocol.handle("https")` on the window's own partition (every other host refused; the page has no network: the API goes through IPC). `app.configureWebAuthn({ touchID: { keychainAccessGroup } })` when the build carries one. RP ID: `DIWAN_RP_ID` baked in at packaging (the owner's domain, ADR-0014), `diwan.localhost` in development. The embedded server gets `rpId` and origins `https://app.<rpId>` (Touch ID) + `https://<rpId>` (platform passkeys). The page runs `navigator.credentials.create/get` with options from the main process and hands the response back; tokens never reach the page.
- docs/03 §2.7b updated (custom protocol → intercepted https origin), ADR-0014 RP ID spike outcome recorded in docs (ADR not edited; outcome in docs/14/03).

### Renderer (apps/desktop/src/renderer/first-run/*)
- A pure state machine (`first-run/flow.ts`) for steps, answers and transcript; both layouts render it. Unit tests per transition.
- Layouts: `conversation-layout.tsx` (So-far sidebar, transcript, quick replies 1–9, composer, rich panel), `steps-layout.tsx` (Step Item sidebar, page, Back/Continue ⌘↵).
- Password strength estimate (client hint only; the server decides): length + variety, no dependency.
- Resume: signed in without a workspace → continue at B2.

### packages/ui (mirror the library 1:1; spec from the library file `JxR18l6GTSHFpcfXbFd2I2`)
New: Toolbar Controls, Layout Switch, Logo/Symbol, Diwan Avatar, Chat Bubble, Composer, Step Item, So-far Item, Panel Header, Choice Card, Field Status, Password Strength, Segmented Control (2/3), Checkbox, Recovery Codes, Time Range, Chip, Colour Swatch, Icon Cell, Preset Tile, Section Header, Settings Row, Mode Menu. Extend: Capsule Button (state, loading, focus), Glass Icon Button (MD), Text Field (validating/success/disabled, trailing icon), Inline Alert (info). Unit tests per component.

### Tests per AC
- **US-14 timings**: e2e `first-run.e2e.test.ts` drives A1→B3b on a fresh data folder with the embedded control plane and records each step's time; asserts owner + workspace in < 3 min; numbers in the PR. Resumable: quit after B1c, relaunch → B2.
- **EN/AR**: every state captured in EN·Light, EN·Dark, AR·Light, AR·Dark (Playwright screenshots), compared with the Figma frames; differences listed in the PR.
- **Passkey with Touch ID**: registration (B1b) and sign-in (Sign in · Touch ID) e2e through the real renderer → main → server path, with Playwright's virtual WebAuthn authenticator (`context.credentials`), server verification real (SimpleWebAuthn). Unit tests for the main-process passkey bridge. Real Touch ID needs a Developer ID-signed build with the `keychain-access-groups` (Touch ID) or Associated Domains (platform passkeys) entitlement and a provisioning profile: **owner-blocked**, steps written down.

### Unknowns
- Chromium's CDP virtual authenticator does not service requests inside Electron 45 (spike: NotAllowedError after timeout with focus emulation) → Playwright credentials override instead.
- States without Figma frames become owner design questions (not invented visuals).

## Done
- (nothing yet)

## Next
- Plan commit, then server routes, main process, ui components, flow, e2e.

## Decisions
(see PR)

## Open questions
(see PR)
