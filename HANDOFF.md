# HANDOFF · DIW-111 Desktop first run S12 (A1–B3, sign-in)

Branch `diwan/DIW-111-first-run` from main 8f49f52. AC (docs/15): **US-14 timings; EN/AR; passkey works with Touch ID**.

## Plan

### Scope (docs/screens/S12-onboarding.md v2, Figma Desktop App `hSP2B27tqrvRslqODuVMeU`)
A1 Welcome → A2 Where Diwan runs (On this Mac / On my server: checking · reachable · unreachable · owner exists) → B1 Owner account (filling · weak · breached) → B1b Touch ID (offer · waiting · cancelled/skip) → B1c Recovery codes (not confirmed · saved) → B2 About you → B3 First workspace → B3b Agent freedom (choosing · creating) → Home. Sign in (returning): Touch ID · waiting · password · wrong password · locked · recovery code.
Both layouts from the toolbar: **Conversation** (default; scripted, deterministic: no AI, P2/L1/L2) and **Step by step**. Every state in EN·Light, EN·Dark, AR·Light, AR·Dark.

### Server + contracts (apps/server, packages/contracts)
- `updateOwner` `PATCH /v1/owner` (owner): `UpdateOwnerRequest { timezone?, workingHours?, updatePreference? }` → `Owner`; publishes `owner.updated`. (B2)
- Workspaces (the table keeps `created_at` for ordering; the `Workspace` entity is unchanged): `listWorkspaces` `GET /v1/workspaces`, `createWorkspace` `POST /v1/workspaces` (`CreateWorkspaceRequest { name, color, icon, defaultPresetId }`; colour and icon from the library's swatch and icon sets) → 201 `Workspace`; `workspace.updated` event. Migration `0005_workspaces`. (B3/B3b)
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
- Server/contracts: `updateOwner`, `listWorkspaces`, `createWorkspace`, migration `0005_workspaces`, `workspace.updated`, `workspace_exists` (commit 3acb5d0; `apps/server/src/routes/workspaces.test.ts`).
- packages/ui: the 23 first-run library components + Capsule Button / Glass Icon Button / Text Field / Inline Alert extensions (commit 97dc94a).
- Main process: page at `https://app.<rpId>/` on its own partition (`protocol.ts`, `relying-party.ts`), `Connections` (A2; control plane starts only on "On this Mac"), `OwnerSession` create-owner / recovery code / passkey ceremonies, remembered device after sign-out, new IPC + preload, packaging passkey entitlements (`src/packaging/passkeys.ts`). Unit tests: relying-party, connection, ipc, preferences, passkeys.
- Renderer foundation: `first-run/flow.ts` (+tests), `use-first-run.ts`, `webauthn.ts` (+tests), `app.tsx` routing, `first-run/chrome.tsx`.
- Docs: 03 §2.1 routes, §2.7b, §2.7c; 04 Workspace; 14 §5 owner passkey steps; 17 A2 + resume.

- Screens: Step by step + A1 + forms, Conversation, Sign in; e2e `first-run.e2e.test.ts` (US-14 timings, every state × EN/AR × light/dark, passkey via virtual authenticator, resume, restart); S12 "Implementation (DIW-111)".

## Next
- Owner: signed build to prove real Touch ID (docs/14 §5). Follow-ups: Settings › Account to regenerate recovery codes; B3b per-action lists once docs/07 §8 defines them.

## Decisions (cost if wrong)
1. **Page origin `https://app.<rpId>/`** (replaces `diwan://app/`), intercepted on the window's own partition; every other request 404. Spike: Chromium refuses WebAuthn from a custom scheme and refuses RP ID `localhost` from `https://app.localhost`; `diwan.test`/`diwan.localhost` from `https://app.<rpId>` pass the RP ID check. Cost: none known; the `diwan://` fuse rationale is unchanged (no file://).
2. **Development RP ID `diwan.localhost`**; a signed build carries the owner's domain (`DIWAN_RP_ID` at packaging → package.json `diwan.rpId`). Cost if wrong: passkeys made in dev builds don't carry over (expected).
3. **Embedded control plane starts only after A2 "On this Mac"**, then at every launch. Cost: the first run waits for it at B1 (filled in meanwhile).
4. **Signed out keeps the device credential + preferred name** in `session.bin` (no refresh token): "Welcome back, Nasr" after restart and no new-device alert. Cost: a device key stays on disk encrypted (it already did until restart).
5. **Conversation is scripted from state** (no AI, P2/L1/L2). Typed text answers only the current question (name, server address, workspace name); other text gets a fixed reply.
6. **B3b shows preset tiles + the Protected (locked) actions only**; per-action modes for Supervised/Autopilot are not defined in docs/07 §8 and the Figma rows disagree with the docs/07 §4 catalog (owner question).
7. **Password hint**: Weak < 12, Strong ≥ 16 or ≥ 12 with 3 kinds, Fair otherwise; Continue enabled at ≥ 12 (the server's rule) when not breached and confirmed.
8. **Sign in**: no "attempts left" / "codes left" counts (the server does not expose them); Touch ID stays enabled while locked (the server allows passkey sign-in during a lock).
9. Virtual authenticator: Chromium's CDP virtual authenticator does not service requests in Electron 45 (spike); the e2e uses Playwright 1.65 `context.credentials` (real P-256 keys, origin = page origin; server verification real).

10. **A saved device credential belongs to one place** ("this_mac" or the server URL, `Stored.place`; `credentialPlace` in memory). Any move to another place forgets it before a request goes out, also through "no place" (A → reset → B; security review of 3eebbf8). A → reset → A keeps the remembered device and name: same Diwan, no new-device alert. Regression: `src/main/session.test.ts` (seen failing first).
11. **Review fixes R1–R12** (fresh-context review): bridge refusals instead of throws, settled actions on failure, page permissions refused, restoring session state, unreachable surface, expired setup code message, folder-safe workspace names (NFC), auth re-check in createWorkspace, packaged RP ID, resume e2e, docs drift.

## Open questions (owner)
- Real Touch ID proof needs the owner's Developer ID build with a provisioning profile (docs/14 §5 steps).
- Figma has no frames for: confirm-password mismatch, setup-code field on a server, Touch ID unavailable, server errors other than unreachable, B2 custom days, sign-in on this Mac (no host), the toolbar "More" menu.

## Verification (merged with origin/main a8d0471)
```
pnpm verify
 Tasks:    49 successful, 49 total
@diwan/desktop:test:  ✓ e2e/first-run.e2e.test.ts (13 tests)
@diwan/desktop:test:  ✓ e2e/shell.e2e.test.ts (9 tests)
@diwan/desktop:test:  ✓ e2e/app.e2e.test.ts (1 test)
@diwan/desktop:test:       Tests  324 passed | 11 skipped (335)
@diwan/server:test:       Tests  382 passed (382)
US-14 timings (s from launch): {"windowShown":0.8,"whereAnswered":0.9,"ownerCreated":3.8,"touchIdAdded":3.9,"aboutSaved":4,"workspaceCreated":4.2}
```

After merging a8d0471: `pnpm verify` green except one run of the DIW-113 shell e2e "pauses a run its machine dropped (R1)": ENOENT on the restarted runner's `.diwan/outbox/<run>/events.jsonl` under full-suite load. The same file passed 2/2 in isolation right after (`Tests 9 passed (9)` twice). Not touched by DIW-111; a runner outbox/restart race to look at (follow-up). US-14 under full-suite load: workspace created 11.6 s after launch.

## Reviews of PR #46 @6be601f (security/backend S1–S7, UI/product U1–U12) — fixes
| # | Fix | Evidence |
|---|---|---|
| S1 | `setServer` serialised; `generation` drops answers (refresh, sign-in, call) after a place change; no place change while a saved session is checked | `src/main/session.test.ts` › "never lets A's refresh, finishing after a move to B…" (deferred fetch; seen failing: state signed_in at B) |
| S2/U11 | Root cause: `launch()` reloaded the page after `firstWindow()`; under load the reload landed while the test drove A1 (detached "Let’s start"). Now waits for the first load and installs the authenticator on the current page | full `pnpm verify --force` under CPU load (`yes` × ncpu/2, trap-killed) — see Verification |
| S3 | docs/14 §5 says what the virtual authenticator does and does not prove; new `e2e/webauthn-origin.e2e.test.ts` runs Chromium's real RP ID check (diwan.localhost accepted; localhost, example.com, other subdomain → SecurityError). Custom-scheme refusal stays a manual spike | that e2e |
| S4 | `webRequest.onBeforeRequest` cancels everything but the page origin (WebSockets included) | `protocol.test.ts` › pageRequestAllowed; `shell.e2e` › fetch API / external, WebSocket, Notification, clipboard all refused (CSP already blocked fetch/ws, so the e2e passes without the filter too: defence in depth) |
| S5 | createOwner on `owner_exists`: same password signs in, regenerate codes; createWorkspace treats its own `workspace_exists` as done | `session.test.ts` › "createOwner after a lost answer (S5)" (written with the fix, not seen failing); `sameWorkspace` helper |
| S6 | typed refusals for page-typed input (URLs → invalid_url, route input → 400, save/copy → false); rule documented in ipc.ts | `ipc.test.ts` › "answers a route input of the wrong shape with 400…", saveText refusals |
| S7 | `isMainApp` judged inside the bundle; clipboard cleared after 2 min if unchanged | `passkeys.test.ts` (Contents output folder), `clipboard.test.ts` |
| U1 | `saveAbout({ hear })` | e2e US-14 picks Everything, every-state run picks Only what needs me; `getOwner` asserted |
| U2 | control-plane failure + Try again and "Diwan is starting…" in Conversation B1 | forms/conversation unit test "B1 on this Mac waits for Diwan to start (U2)" |
| U3 | ResizeObserver + locale re-anchor | screenshots s12-b1c-conv-unsaved.ar.dark, s12-a2-server-conv-unreachable.ar.light, s12-b3b-conv-choosing.ar.light checked |
| U4 | password re-auth prompt for step-up (B1b, B1c); Sign in over the flow when the session ends (`.dw-flow-reauth`) | forms.test re-auth; overlay not e2e-tested (no cheap way to end the session mid-flow) |
| U5 | [D] progress per place in preferences.json `firstRun`; resume re-offers Touch ID, replaces unconfirmed codes (regenerate, step-up) | e2e "resumes after a restart…" (B1 / B1b → new codes ≠ old → B2) |
| U6 | focus first empty B1 field; no echo of typed text during B1–B1c | transcript.test "never shows back…" |
| U7 | placeholder / hint / changeLater rewritten (no AI promised) | catalogs |
| U8 | [D] no Fine-tune page; no Settings › Policies promises | catalogs, steps-layout tests |
| U9 | Touch ID first only with `passkeyHere`; two-step code at sign-in; 2FA link at B1 left unbuilt (owner question) | sign-in.test (3 reducer tests); TOTP not e2e (TOTP routes not in PAGE_ROUTES) |
| U10 | focus shots keep focus; all-Arabic e2e; workspace name follows language | e2e "…in Arabic…", s12-a1-*-focus |
| U12 | AR nits, h23, time left per step, shared radio keys | packages/ui radio-keys.test |

"Checklist resumable" (US-14 / FR-52, docs/17 §5) is S14 Part C = DIW-112; this PR proves first-run resume.

### Verification after the review fixes (merged with origin/main 840226d)
`pnpm verify --force` with `yes` × ncpu/2 loading the CPU (trap-killed, 0 left):
```
 Tasks:    49 successful, 49 total (0 cached)
@diwan/desktop:test:  ✓ e2e/first-run.e2e.test.ts (14 tests)
@diwan/desktop:test:  ✓ e2e/shell.e2e.test.ts (10 tests)
@diwan/desktop:test:  ✓ e2e/app.e2e.test.ts (1 test)
@diwan/desktop:test:  ✓ e2e/webauthn-origin.e2e.test.ts (1 test)
@diwan/desktop:test:       Tests  411 passed | 11 skipped (422)
@diwan/server:test:       Tests  382 passed (382)
@diwan/i18n:test:       Tests  9481 passed (9481)
@diwan/ui:test:       Tests  62 passed (62)
US-14 timings under load (s from launch): workspaceCreated 12.5
```

## Fix-verification round (@f60dbef): N1, N2, nit, UI-N1–N4
| # | Fix | Evidence |
|---|---|---|
| N1 | `save()` takes the generation and keeps nothing if the place changed while encrypting/writing; refresh re-checks after the save before `useTokens`; `call()` re-checks before and after the retry | `session.test.ts` › "a refresh whose save is still running when the session moves (N1)" (held encrypt; seen failing: B got `Bearer dwa_a…`) |
| N2 + UI-N3 [D] | Rotating codes on `owner_exists` only after this window's own create went unanswered (`unansweredCreate`); resume with no record on this Mac goes to B2 with "codes set up on another device", never rotating | `session.integration.test.ts` on the real embedded server: other device (seen failing: it rotated), lost answer, second-Mac sign-in keeps the codes; `flow.test.ts`, `transcript.test.ts` |
| nit (re-auth orphan) | No change needed: re-auth signs in with this Mac's device credential and the server replaces that device's session (`sessions.ts` `issueIn` → `revokeSessions({deviceId})`; server test `sign-in.test.ts` › "a sign-in that replaces a device's previous session…") | `session.integration.test.ts`: after a second sign-in the Mac is one device |
| UI-N1 | `SessionCover`: flow `inert` + `data-flow-blocked`, every window key handler checks `flowOwnsKey`, cover is `role="dialog"` `aria-modal` labelled, focus in and back | `session-cover.test.ts`; e2e "covers the flow with Sign in when the session ends mid-flow…" (device revoked from a second device; "1" and ⌘↵ change nothing on the server; focus in the dialog; sign in → same step) |
| UI-N2 | docs/17 §4 and S12 Implementation describe the cover | docs |
| UI-N4 | EN `unknownPrivate` "While you set up your account…"; AR `timeLeft` «تتبقّى دقيقتان» | catalogs |

Decision (UI-N3, cost if wrong): a Mac with no first-run record for a place never rotates codes; if the owner in fact never saved the codes shown on another device, they must regenerate them later (Settings › Account, not built yet) — cheaper than silently invalidating codes someone saved.

### Verification after N1/N2/UI-N1–N4 (merged with origin/main 840226d)
`pnpm verify --force` with `yes` × ncpu/2 (trap-killed, 0 left): Tasks 49 successful, 49 total (0 cached); desktop ✓ first-run.e2e (15) ✓ shell.e2e (10) ✓ app.e2e (1) ✓ webauthn-origin.e2e (1) ✓ session.integration (2) ✓ session.test (7), Tests 419 passed | 11 skipped; server 382; i18n 9520; ui 62. US-14 under load: workspace created at 14.4 s.

## Final verification round (@913a72e): R3-1…R3-5
| # | Fix | Evidence |
|---|---|---|
| R3-1 [D] | `OwnerSession` option `onOwnerCreated(place)`: main writes the first-run record (preferences.json, fsync + rename) before `createOwner` answers ok; a failed write fails visibly (no session kept; retry = lost answer). Touch ID added/skipped and codes confirmed are written before the flow moves on (same race made the resume e2e flaky). "Set up elsewhere" only with no record. | `session.test.ts` › "createOwner records 'created here' before it answers (R3-1)" (red first); resume e2e reads the record the moment B1b shows; 2/2 green at load 17.8 |
| R3-2 | codesElsewhere copy hedged EN/AR (no promised screen, no «متصل»); AR timeLeft «تتبقّى دقيقتان تقريبًا» | catalogs |
| R3-3 | non-S12 shots restored to main; S12 shots whose screen didn't change restored (ImageMagick RMSE < 0.004) | git diff of screenshots |
| R3-4 | stale server check overwrote a newer result (app fix: only the latest check sets the status); unreachable via a closed port; click "Set up Touch ID" once enabled. `electron.launch` 60 s kept: fails only with several Electron suites from different checkouts at once | e2e |
| R3-5 | PR body updated | PR |
| focus | cover returns focus to the element focused before the flow went inert | e2e "covers the flow…" (composer refocused) |

### Final verification (R3, merged with origin/main 840226d)
Machine shared with other worktrees (embedded Postgres, a VM). `pnpm format:check && turbo run build lint typecheck test --force --continue`, load 5.5 at start → 15.8 at the end (peak ~20):
- desktop: ✓ first-run.e2e (15) ✓ app.e2e (1) ✓ webauthn-origin.e2e (1) ✓ session.integration (2) ✓ session.test (9); shell.e2e 9/10 — the DIW-113 test "pauses a run its machine dropped (R1)" failed (runner outbox ENOENT after its restart; seen before on this machine, not touched by DIW-111). Tests 420 passed | 1 failed | 11 skipped.
- server 382, runner 144, i18n 9520, ui 62 passed. US-14 under load: workspace at 10.0 s.
Earlier runs at load 23–32: runner `runs.test.ts` hook/heap tests timed out (different test each run; runner untouched here, 144/144 when run alone); PR #44's control-plane port-move test and an Electron launch in a 180 s `beforeAll` timed out once. CI on the pushed head is the clean run.
Screenshots: non-S12 restored to main; S12 shots with RMSE < 0.004 to their last committed version restored (70 restored, 134 changed: copy/time-left/new states; B1c and recovery-code shots also differ by their random codes).

## Last UI round (@42655a7): R4-1…R4-3
| # | Fix | Evidence |
|---|---|---|
| R4-1 | B1 (Conversation every state) clicks Continue only once it is not busy and enabled, i.e. the embedded control plane is ready | e2e |
| R4-2 | Lost-answer retry records "created here" before replacing codes; a failed write signs this Mac out, keeps the old codes, answers `internal` | `session.test.ts` › "records 'created here' before replacing the codes, and stops if it cannot (R4-2)" (red first) |
| R4-3 | "creating" intent written before createOwner is sent; replaced by the record on 201, removed on a definite refusal, kept when unanswered; resume with the intent goes sign-in → new codes. Clearing failure fails visibly (a stale intent could rotate someone else's codes) | `session.test.ts` › "notes the intent to create before the request goes out (R4-3)" (red first); `session.integration.test.ts` › "the app dies between the server's commit and the final record (R4-3, real server)"; docs/17 §4 |

### Verification (R4, merged with origin/main 840226d)
`pnpm format:check && turbo run build lint typecheck test --force --continue`, load 21.2 at start (verify's own parallel tasks + other worktrees) → 7.1 at the end:
- desktop: ✓ first-run.e2e (15) ✓ session.integration (3) ✓ session.test (11) ✓ app.e2e ✓ webauthn-origin.e2e; under that load DIW-113 shell "Offline" and DIW-115 `checkServer` "unreachable … in time" failed. Both then passed alone at load 3.0–3.5 (`Test Files 2 passed`, `Tests 24 passed`). Totals 422 passed | 2 failed | 11 skipped.
- runner R16 heap test failed under load; `@diwan/runner` 144/144 alone right after (load 7.1). server 382, i18n 9520, ui 62 passed. US-14: workspace at 4.1 s.

### Coordinator check of 36c9fd8: intent cleared after a lost answer
`createOwner`, `owner_exists && lostEarlier` with a password that does not sign in: no longer falls through to clearing the "creating" intent (the lost request may have committed, so the owner may be ours). The intent and `unansweredCreate` stay; the answer is `unauthorized` (or `too_many_attempts`), shown on the password field as "Diwan may have created your account already. Type the password you used a moment ago". The intent is cleared only on a definite refusal with no unanswered request before it. Evidence: `session.test.ts` › "keeps the creating intent when the retry after a lost answer has another password" (seen failing: the intent was cleared); the older unit test now asserts `unauthorized` in that case (plain `owner_exists` for another device stays covered by the real-server test). Checks run: session.test 12, session.integration 3, renderer units (14 files, 181 tests total with the session files), desktop lint + typecheck, i18n 9533.
