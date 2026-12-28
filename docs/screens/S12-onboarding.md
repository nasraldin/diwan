# S12 · First run (Parts A–B) · التشغيل الأول

**Target flow** · See [first launch, customization and saved configurations](../diwan/setup.md) and [safe changes](../diwan/lifecycle.md). Preserve the beta evidence below.

> **Beta screen reference.** Preserve the actions, states and evidence that remain applicable. [Workspace styles](../diwan/workspaces.md) own layout, navigation and visual design. The frame below is not a template for new work.

> **Current flow:** this spec covers the existing single-owner foundation. Community team onboarding, membership and distributed project authority are accepted product scope but need separate screen designs ([17 §11](../17-first-run-and-project-lifecycle.md#11-community-setup-and-team-growth)). Do not infer a permanent one-user product limit from these screens.

> **v2 — Direction D, macOS 27 language (ADR-0011).** Same journey and copy as v1 (A1 → A2 → A2 server → B1 → B1b → B1c → B2 → B3 → Sign in), plus **B3b Agent freedom**. Two layouts, switchable from the toolbar: **Conversation** (default — Diwan asks, answers arrive as quick replies or inline choice cards, rich panels open on the right) and **Step by step** (same steps as pages). Both show the same "So far" list in the glass sidebar: Runs on, Your account, About you and First workspace, each with the owner's answer as soon as it is given, "Waiting for your answer…" while it is asked, and a dash before it. Welcome and Sign in are pure brand — no card.

**Purpose:** create the owner and the first workspace with the fewest possible questions, then hand over to the workspace Overview (S14). Flow and rules: [17 · First run & project lifecycle](../17-first-run-and-project-lifecycle.md).

Desktop window: centred card 560–600 px on `bg/canvas`, lockup top-start, the language menu (globe Locale Trigger) top-end, step indicator "Step N of 4" (A2 = 1, B1 incl. Touch ID and recovery codes = 2, B2 = 3, B3 = 4; A1 is not counted), Back / Continue. Card + top bar + footer must fit 1440 × 900 in both languages (Arabic lines are taller — keep descriptions to ≤ 2 lines). No sidebar until B3 is done.

## A1 · Welcome · مرحبًا
- Logo/Lockup (EN/AR), tagline "Your council of agents" / "مجلس وكلائك".
- Language segmented control: **English | العربية** → applies immediately (layout mirrors live).
- Primary: **Get started**.

## A2 · Where should the app run? · أين يعمل التطبيق؟
Two selectable cards (radio):
- 💻 **On this Mac** — "Start now. Everything stays on this computer. You can move to a server later." *(Recommended badge)*
- 🖥️ **On my server** — "Keep agents working when this Mac is closed." → URL Input (`https://diwan.<tailnet>.ts.net`) + **Check connection** (states: checking, reachable ✓, unreachable ✕ with help link, owner exists → "Sign in instead").
- Primary: **Continue**.

## B1 · Create your owner account · إنشاء حساب المالك
Fields: Full name · What should the app call you? · Email · Password (strength meter) · Confirm.
Then **Set up Touch ID / passkey** (recommended) → system sheet.
Then **Recovery codes** sheet: 10 codes, *Download* / *Copy* / checkbox "I saved my codes" (required).
Optional link: "Add authenticator app (2FA)".
Error states: weak password, breached password, passkey cancelled (can skip).

## B2 · About you · عنك
- Timezone (auto, editable). Arrow keys move the highlight through the suggestions. The pointer moves it only when the user moves the mouse over an option.
- Working days + hours (segmented: Sun–Thu / Mon–Fri / custom; time range) → caption "Outside these hours only critical alerts will reach you."
- "How much do you want to hear?" — 3 radio cards: *Only what needs me* · *Balanced* (default) · *Everything*.

## B3 · Your first workspace · أول مساحة عمل
- Name (suggestions as chips: Work · Home · Personal), colour swatches, icon picker.
- "How much freedom should agents have here?" — 3 cards: **Supervised** · **Balanced** (recommended) · **Autopilot**, each with a one-line explanation (it can be changed later per project; S09 says so).
- Primary: **Create workspace** → transition into S14 with the sidebar appearing.

## Sign-in (returning)
Card: lockup, "Welcome back, Nasr" · **Sign in with Touch ID** (primary) · "Use password" · "Use recovery code". After 5 failed attempts: a lock (1 minute, longer if it happens again) + Critical notification to other devices.

## iOS / web
Same steps for **server pairing**: iOS starts with A1 → "Connect to your Diwan" (scan the QR code from desktop Settings › Sign-in and security › Devices and sessions › *Pair a device*, or enter server URL + sign in) → Face ID enable → notifications permission. iOS never creates the owner.


### iPhone design (Figma — iOS & iPadOS › 00 · Pair & sign in)
Section `18:117`, every row in EN·Light · EN·Dark · AR·Light · AR·Dark: Welcome (pure brand) · Connect (scan the code from the Mac, or enter the server address) · Scanning · Address checking · Reachable, sign in · Can't reach it (Tailscale help) · Wrong password · Locked after 5 tries · Face ID offer · Notifications before the system asks · Paired · Returning, sign in with Face ID. Steps: 1 Connect · 2 Sign in · 3 Face ID · 4 Notifications. [DIW-008 evidence](../design-evidence/DIW-008/README.md).
### iPad design (Figma — iOS & iPadOS › 12 · iPad · First run & overview)
Section `57:97759`, every row in landscape and portrait and in EN·Light · EN·Dark · AR·Light · AR·Dark: the twelve iPhone steps on a centred card, with Welcome and Welcome back as pure brand and no sidebar until paired. [DIW-013 evidence](../design-evidence/DIW-013/README.md).
### Web design (Figma — Diwan — Web › 01 · Device pairing & sign-in)
At 1440, 1024, 768 and 390, every row in EN·Light · EN·Dark · AR·Light · AR·Dark: Sign in · Two-step code · Wrong password · Locked (the passkey still works) · Passkey, waiting for the browser · Recovery code · Pair this browser with a one-time code from the Mac (Settings › Devices) · Code expired or used · Signed in · Welcome back · No owner yet (set up on your Mac first). The web app is served by the owner's server, so there is no address step, and the web never creates the owner. Centred 440 px card on 1440–768, full width on 390. [DIW-011 evidence](../design-evidence/DIW-011/README.md).
## Arabic
All mirrored; step dots run right-to-left; email/URL inputs LTR.

## Design v2 (Figma — Desktop App › 00a · First run & sign-in (S12))
Built only from the published *Diwan — Design System* library (instances, variables, text/effect styles). Every row ships in **EN·Light · EN·Dark · AR·Light · AR·Dark**. 184 frames.

| Section | Node | Rows (states) |
|---|---|---|
| A1 · Welcome | `46:1596` | Conversation · Default / Keyboard focus; Step by step · Default / Keyboard focus |
| A2 · Where Diwan runs | `47:2226` | Conversation · Asking / Answered “On this Mac”; Step by step |
| A2 · Server · Conversation | `48:3675` | Checking · Reachable · Unreachable · Owner already exists |
| A2 · Server · Step by step | `48:9416` | Checking · Reachable · Unreachable · Owner already exists |
| B1 · Owner account · Conversation | `49:7805` | Filling · Weak password · Breached password (owner form as rich panel) |
| B1 · Owner account · Step by step | `49:12271` | Filling · Weak password · Breached password |
| B1b · Touch ID · Conversation | `50:10848` | Offer · Waiting for fingerprint · Cancelled (can skip) |
| B1b · Touch ID · Step by step | `50:14410` | Offer · Waiting · Cancelled |
| B1c · Recovery codes · Conversation | `50:16645` | Not confirmed (Continue disabled) · Saved |
| B1c · Recovery codes · Step by step | `50:19092` | Not confirmed · Saved |
| B2 · About you | `51:15276` | Conversation · Working hours / How much to hear; Step by step |
| B3 · First workspace | `52:17024` | Conversation · Naming (name/colour/icon panel); Step by step · single agreed page |
| B3b · Agent freedom | `53:18269` | Conversation · Choosing (rich panel) / Creating; Step by step · Fine-tune / Creating |
| Sign in (returning) | `54:22689` | Touch ID · Waiting · Password · Wrong password · Locked (5 fails) · Recovery code |

Copy follows [19 · Voice & UI copy](../19-voice-and-copy.md).

Library gaps found while building:
- **Text Field** `State=Success` / `Validating` had no text-property bindings. Fixed in the library (pending publish).
- **Recovery Codes** button labels were fixed text. Now exposed as `Download label` / `Copy label` (pending publish).
- **Password Strength** labels are per variant with no Arabic property. Arabic is set as local overrides in the frames.
- Selected segment was invisible in dark mode. New `material/selected` token (pending publish).

## Design v1 (superseded, kept for reference)
Section *S12 · v1 reference (agreed card design, superseded)* `19:1475`, below the v2 sections.
Section *S12 · First run & sign-in — EN/AR × Light/Dark*. Rows: **EN·Light**, **EN·Dark**, **AR·Light**, **AR·Dark**. Each row: A1 Welcome · A2 Where Diwan runs · A2 server · B1 Owner account · B1b Touch ID · B1c Recovery codes · B2 About you · B3 First workspace · Sign in.

| Frame | EN·Light | EN·Dark | AR·Light | AR·Dark |
|---|---|---|---|---|
| A1 Welcome | `10:544` | `12:63` | `16:391` | `19:783` |
| A2 Where Diwan runs | `10:589` | `12:108` | `16:446` | `19:828` |
| A2 server | `10:665` | `12:177` | `16:563` | `19:897` |
| B1 Owner account | `10:755` | `12:261` | `16:699` | `19:981` |
| B1b Touch ID | `11:246` | `12:353` | `16:849` | `19:1073` |
| B1c Recovery codes | `11:306` | `12:415` | `16:927` | `19:1135` |
| B2 About you | `11:386` | `12:497` | `16:1028` | `19:1216` |
| B3 First workspace | `11:531` | `12:611` | `16:1208` | `19:1330` |
| Sign in | `11:647` | `12:721` | `16:1370` | `19:1440` |

Arabic copy notes: write "جهاز Mac هذا" (never "الـMac" — bidi breaks it); product names (Touch ID, Secure Enclave, Tailscale, `main`) stay Latin; URLs, codes, times stay LTR.

## Implementation (DIW-111)
Desktop: `apps/desktop/src/renderer/first-run/` (one flow state in `flow.ts`, rendered by `conversation-layout.tsx` or `steps-layout.tsx`; form bodies in `forms.tsx`), Sign in in `sign-in.tsx`. Bridge and main process: [03 §2.7c](../03-architecture.md). Screenshots of every state in EN·Light, EN·Dark, AR·Light and AR·Dark: `apps/desktop/e2e/screenshots/s12-*` (from `e2e/first-run.e2e.test.ts`).

The conversation sidebar and inspector scale down with the window so the chat remains readable. The inspector footer wraps its actions when needed, and the returning sign-in greeting can use the full width of its message area. The 9 December comparison used sample bridge responses to open all 29 previously unchecked first-run and sign-in entries in both languages and themes. [Frame audit](../design/desktop-frame-audit.md#00a--first-run--sign-in-s12)

- **Scripted conversation.** Diwan's messages, quick replies and the "So far" sidebar are derived from the flow state (`transcript.ts`); nothing goes to an AI (P2, [17 L1–L2](../17-first-run-and-project-lifecycle.md)). Typed text answers the open free-text question (the owner's name in B1, the server address in A2, the workspace name in B3); a digit (`1–9` / `١–٩`), a reply's label, or a clear natural-language English or Arabic phrasing matching a single offered reply (e.g. "on mac", "على الماك", "my server", "skip", "sun to thu") picks that reply; anything else gets one fixed answer pointing to Step by step. During B1–B1c, once the name is given, unrecognised typed text is neither shown back nor kept (it could be a password typed in the wrong box; L2) and gets its own fixed answer. Nothing in the copy offers free questions ("ask me anything"). Switching layouts keeps every answer and chat aside, and returning to Conversation after using Back in Step by step (without changing an earlier choice) resumes at the furthest step reached so the full conversation history stays intact. The log stays anchored at its newest message when it grows, reflows or changes language, unless the owner scrolled up.
- **A2.** The embedded control plane starts in the background when the owner picks *On this Mac*, and the sidebar displays live progress with short plain-language stage updates (*Checking*, *Installing*, *Configuring*, *Starting*, *Connecting*, *Ready*) plus an inline *Try again* action on failure. B1 never blocks the owner from moving ahead to B2 and B3 while the local service starts; if the owner continues before startup finishes, the account and preferences sync automatically as soon as the service is ready, and the flow offers Touch ID and asks the owner to save the recovery codes before it creates the workspace. *On my server* checks the URL (`checkServer`); each `ServerConnectionErrorCode` has its own message.
- **B1.** In Conversation, the panel opens once the name is given and the focus moves to its first empty field. Weak (< 12 characters) is checked as the owner types; *breached* is the server's answer (the bundled list), shown on the field and, in Conversation, as a Diwan message. On a server that asks for it, a setup-code field appears (no Figma frame).
- **B1b.** Touch ID through WebAuthn in the page (`webauthn.ts`), the passkey is added with `addPasskey`. Cancelled (the sheet was closed) offers *Try again* and *Skip for now*. A build without Touch ID (unsigned) says so and offers *Skip for now* only.
- **B1c.** The server's 10 codes (`XXXXX-XXXXX`), *Download .txt* through the macOS save panel, *Copy* to the clipboard; Continue only after the box is ticked. Shown once: a restart before they are confirmed shows new codes ([17 Resuming](../17-first-run-and-project-lifecycle.md)).
- **Re-authentication.** Adding a passkey (B1b) or new codes (B1c) needs a recent sign-in; when the server answers `reauth_required`, the step asks for the password ("Confirm it’s you") and retries.
- **B2–B3b.** `updateOwner` saves timezone, hours and how much to hear (the answer picked); `createWorkspace` creates the workspace with its colour, icon and preset, then the window opens Home (S14 comes with DIW-112). A suggested workspace name follows a language switch, B3b included. In Step by step, B3 holds the three presets, *Fine-tune actions* (opens B3b) and *Create workspace*; the B3b page shows the preset tiles, *Building* and *Shipping* with *Reset to Balanced*, and *Protected · Locked in every preset*, then *Create “name”*. In Conversation, B3b's panel shows the same actions as one list, *What agents do alone*.
- **Names.** As in Figma, the first run calls the product "the app" (window title, A2, B1's preferred name, B2's lead) and A1's hero gives the assistant's name from Diwan (`assistant.name`: "Hi, I’m Robot from Diwan."). The panel overline is "Opened by the assistant" and B2 asks how much to hear from the assistant; in Arabic both use the glossary's «المساعد» where Figma says «التطبيق».
- **Window subtitle.** About two minutes left (steps 1–2), about a minute (step 3), almost done (step 4).
- **Session ended mid-flow.** Sign in covers the flow as a modal dialog (`role="dialog"`, labelled "Sign in again to carry on setting up Diwan"); the flow is `inert` and its shortcuts stand down; focus goes into the dialog and back after; the flow keeps its step (docs/17 §4). No Figma frame (owner question).
- **Resume without a record on this Mac** goes on at B2 with "your recovery codes were set up on another device"; codes are replaced only when this Mac showed them and they were never confirmed, or this window's own create went unanswered.
- **Sign in.** Touch ID first when this build can use it and a passkey of the owner's is bound to this Mac, else the password (and after `no_passkey`). A two-step code field appears after a right password when the server asks for it (`totp_required`). Wrong password, the lock (with its length from `retryAfterSeconds`; Touch ID stays available because the server allows passkey sign-in during a lock; recovery codes are locked like the password), recovery code.

**Differences from Figma** (each also in the DIW-111 PR):
- B3b's action modes come from the docs/07 §4 catalog and §8 presets (`presetMode`) and are read-only there: `deploy.production` is Ask (Figma shows Off), and *Merge to main* shows its lock (locked at Global). Copy does not point to *Settings › Policies* (not built): the Step by step page's footer says "You can change this later.", and the Conversation's caption keeps "Only you can unlock them.".
- Not shown because nothing answers them yet: the toolbar *More* button, the panel close button, the composer's attach and microphone buttons (the composer keeps "Type or pick an answer…": basic mode answers no free questions), and the replies *Why only one account?*, *Where should I keep them?*, *How do I set up Tailscale?*. B3b no longer invites free text ("just tell me…").
- Sign in shows no "attempts left" or "codes left" counts (the server does not expose them).
- Real recovery codes are `XXXXX-XXXXX` (Figma samples `XXXX-XXXX`); the timezone shows its IANA name without the offset.
- New copy without a Figma frame (owner design questions): password mismatch, setup code, Touch ID unavailable, the six other server errors, custom working days (weekday chips), Sign in on this Mac ("This Mac"), Back to password, wrong recovery code, passkey failures, the lock body with its length, the Conversation fallback answer, the private fallback answer (B1–B1c), the resume lines (welcome back, new codes, "Waiting for codes to be saved…"), new codes loading, the re-authentication prompt, "About a minute left", the two-step code field (glossary copy), the session-ended cover, "codes set up on another device".
- Not built: the B1 "Add authenticator app (2FA)" link (owner question).
