# DIW-011 · Web (responsive) — design evidence

File: *Diwan — Web* (`ZFszKuWVvrpmZtWZzb3Pf7`). Built on 12 November 2026 through the official Figma MCP (Plugin API) from the published *Diwan — Design System* library: component instances, colour variables, text styles and effect styles. No Figma Agent, no AI generation, no image fills, nothing published. Figma session `e529662a-9d31-4b2f-a747-02b8c19142fd`.

Every state is drawn at the four web widths in [screens/README](../../screens/README.md#frame-sizes) — **1440 × 900, 1024 × 768, 768 × 1024, 390 × 844** — and in **EN·Light · EN·Dark · AR·Light · AR·Dark** (columns at x 80, 1620, 3160, 4700 in each section). One section per screen and width, ordered 1440, 1024, 768, 390 from the top. Frames are named `S<nn> · <Screen> · <State> · <width> · <EN|AR> · <Light|Dark>`. Each frame sets the *Color* and *Language* collection modes, so Arabic frames take Readex Pro from the text styles (no text has `fontName` set by hand).

## Frames

| Spec | Page | Sections (1440 · 1024 · 768 · 390) | Rows (states) |
|---|---|---|---|
| [S12](../../screens/S12-onboarding.md) Sign-in & pairing | 01 · Device pairing & sign-in (`1:3`) | `20:181` · `20:732` · `20:964` · `20:299` | Sign in (password, passkey, recovery code or a pairing code) · Two-step code · Wrong password · Locked after 5 tries (the passkey still works) · Passkey waiting for the browser · Recovery code · Pair this browser with a code from the Mac · Code expired or used · Signed in (this browser is now a device) · Welcome back (passkey first) · No owner yet — 11 rows, 176 frames |
| [S01](../../screens/S01-home.md) Home | 02 · Home (responsive) (`1:4`) | `11:78` · `12:2618` · `11:2537` · `11:2273` | Default · Question answered inline (3 → 2) · All clear · Paused · Offline · Pause all confirm · Loading · Navigation (collapsed on 1440, open over the content on 1024 and 768, drawer on 390) — 8 rows, 128 frames |
| [S02](../../screens/S02-board.md) Board + [S03](../../screens/S03-task-detail.md) Task detail | 03 · Board (responsive) (`1:5`) | `13:78` · `13:4131` · `13:6545` · `13:1548` | Default · Task detail open (a question for you) · Moving a task (drag to the Backlog rail; Move to menu on 390) · Backlog open, In progress over its WIP limit · Loading · Empty project · Project paused — 7 rows, 112 frames |
| [S05](../../screens/S05-approval.md) Approvals | 04 · Approvals (`1:6`) | `15:181` · `15:3685` · `15:5903` · `15:1163` | Review · Confirm with your passkey (high risk) · Deny with a note · Always allow here (rule, scope, dry run) · Approved (Home 3 → 2, toast) · Decided elsewhere · Expired — 7 rows, 112 frames |
| [S16](../../screens/S16-assistant.md) Assistant | 07 · Assistant (responsive) (`18:181`, new) | `18:182` · `18:3137` · `18:5015` · `18:1001` | Empty with suggestions · Answer with cards and sources · Confirm action · Deep thinking · Provider switched · Basic mode — 6 rows, 96 frames |

624 frames in all (39 rows × 4 widths × 4 variants). The *Breakpoints* page (`1:10`) holds the responsive rules as a reference card. Pages *05 · Usage* and *06 · Settings* stay empty: DIW-011 doesn't include them. *Flows & Prototype* is for DIW-012.

## Responsive rules (decided here)

Docs gave the four widths and the desktop sidebar rules ([12 §5.1](../../12-design-system-and-brand.md)) but no web layout per width; these were decided under the owner's instruction that web is fully responsive.

| Width | Range | Shell | Content |
|---|---|---|---|
| 1440 | ≥ 1200 | Expanded sidebar (272, inset 8); toolbar: breadcrumb · search (300, ⌘K) · Pause all · Ask Diwan | Reading pages max 1280, start-aligned. Home: rail beside the main column from 1280 (content ≥ 960); one column at 1200–1279 and when the Assistant is docked. Board: five columns fill between the Backlog and Done rails. Inbox | Assistant panel docked at the end edge (400). Review modal 1040, side by side. Task sheet 600 below the toolbar |
| 1024 | 1024–1199 | 72 rail (auto-collapse below 1200); search 220, no shortcut hint | Home one column, meters side by side. Board: 248 columns scroll sideways. Panel and task sheet over the content at the end edge, no scrim. Review modal 900, side by side |
| 768 | 768–1023 | 72 rail; search becomes an icon | Board header on two rows. Panel and sheets over a scrim. Review modal 640, stacked, scrolls inside |
| 390 | < 768 | No rail: top bar with navigation, page title, search, Inbox (count) and Ask; the sidebar is a drawer over a scrim | Home: the approval stacks its title and actions; running work as compact task rows. Board: column pager (tabs with counts) over one column, Move to menu instead of drag. Panel, task detail and review full screen; confirm dialogs at the bottom. Sign-in without a card |

**How it is responsive in Figma.** Every frame is auto layout from the root: *Sidebar holder | Main | Panel holder* (reversed in Arabic), *Main* = toolbar over a clipped *Scroll* frame, content filling it. Each frame has min/max widths for its range (1440: 1200+, 1280+ where Home keeps its rail; 1024: 1024–1199; 768: 768–1023; 390: 320–767), so resizing it inside the range reflows the content. Scrims, dialogs, drawers, panels over content, empty states and toasts are absolute layers with stretch constraints. Checked by resizing clones: Home 1440 → 1200 (before the 1280 rule, which it led to) and Home 390 → 520 in Arabic.

## Decisions

- **Sign-in on the web.** The web app is served by the owner's server, so there is no address step, and the web never creates the owner (S12 › iOS / web): a server with no owner shows *Set up Diwan on your Mac first*. Ways in: password (then the two-step code when the server asks), passkey, recovery code, or a one-time pairing code from a signed-in Mac (*Settings › Devices › Pair a browser*, [14 §3b](../../14-security-and-privacy.md#3b-device-pairing)). During the lock the passkey stays available (S12 sign-in rules). No expiry time is shown for the pairing code because none is specified. Emails, passwords and codes are left-to-right inputs in Arabic too.
- **High risk on the web** asks for the passkey before the merge goes ahead (iOS uses Face ID). The dialog uses Icon/Fingerprint.
- **Always allow here** shows the rule for the merge being approved (`git.merge`, project Ajrly, Auto); the library Rule Row's example (`git.push`, `release/*`) was overridden.
- **Moving a task** shows an allowed move only: Ready → the Backlog rail (`Drop target`). On 390 the Move to menu lists Backlog and shows In progress disabled with the reason (system-owned, [S02](../../screens/S02-board.md)).
- **Inbox** stays in the end-edge panel on the web ([10 §2](../../10-ux-and-information-architecture.md)); on 390 it is a top-bar button with the Needs-you count.
- **Sheets and panels are opaque** (`bg/surface`, Shadow/MD): the glass material let the board show through and hurt legibility.
- **Copy.** “Change request”, never “PR”: the Task Card's *In review* line and the Approval Card title were overridden. Arabic follows [19 §4](../../19-voice-and-copy.md#4-arabic--العربية) (agent roles «المنفّذ»، «المراجِع»، «ضمان الجودة»; U+200F before lines that start with a Latin key). New strings: the web sign-in and pairing set above, the passkey dialog, the Move to menu.

## Fixes after review (12 November 2026)

### Library (*Diwan — Design System*): published 13 November
- **Chat Bubble**: new `Width=Regular|Compact` property (8 variants). Compact wraps the message at 290 px for 400 px panels, iPhone and the web on 390. A message can't be resized in an instance (Figma ignores it), which is why Arabic answers wrapped at 112 px.
- **Task Card**: *Handoff* now binds ID and Title (EN) / Title AR (RTL); the *In review* and *Done* lines say “Change request #48”.
- **Approval Card** and **Approval Card Compact**: title defaults say “change request”; the compact card's title and context wrap instead of running out of the card.
- **Toast**: default message says “change request”.
- **Rule Row**: new text properties *Condition 1*, *Condition 2*, *Condition 1 AR*, *Condition 2 AR*; the dry-run line wraps. Narrow widths: see below.
- **Dialog**: new *Icon* instance-swap property (Confirm keeps Icon/Pause, Destructive keeps Icon/Alert).
- **Sidebar**: Nav Item *Label AR* defaults per item, the second project is Auvra/«أوفرا» in every variant, the machines header is «الأجهزة».

Published on 13 November (twice; the second round added Rule Row `Layout` and rebound the Compact bubbles). The web was rebuilt on the published parts: all Assistant rows (Compact bubbles, so Arabic answers wrap at the panel width) and the Approvals *Passkey* (Icon/Fingerprint through the Dialog's *Icon* property) and *Always allow* rows (Rule Row conditions `git.merge` / project Ajrly, *Stacked* on 390). Audit after the rebuild: 112 + 96 frames, no unstyled text, no “PR #”, no strays. The owner accepted the update in the Web, Desktop and iOS files on 13 November; checked: existing frames use the new Approval Card Compact (wrapping title), Task Card *Handoff* (bound ID and title) and Task Card copy (“Change request #48”).

### Follow-through in the other files (13 November)
- **Desktop S16** (`77:2`): all 76 Chat Bubbles use `Width=Compact`, so Arabic answers in the 400 px panel wrap at the panel's width instead of 112 px (the original cause). iPhone and iPad bubbles were already Compact.
- **Arabic role names on desktop:** 74 Arabic texts still used the English names (Builder, Reviewer, Planner, Manager), on pages 02b, 03, 06, 08, 09 and *Flows & Prototype*. They now use the names fixed in the [design handoff](../../design/HANDOFF.md): «المنفّذ»، «المراجِع»، «المخطِّط»، «المدير». The Web and iOS files had none.

### Desktop (*Diwan — Desktop App*, page 06 · Settings & Policies, section `113:188`)
- Two new rows in the four variants: *Devices and sessions · Pair a device* (a *Pair a device* row at the top of the list) and *Devices and sessions · Pairing code* (a dialog with the QR Block for an iPhone, the one-time code `7Q4-K2M` for a browser, “Works once” and “Waiting for the other device…”).

### iOS & iPadOS and web copy
- Every “Settings › Devices … Pair iPhone” line on iPhone (pages 00 and 07) and iPad (page 12) now says *Settings › Devices and sessions › Pair a device* (41 texts), and «يتم إقران…» became «يُقرَن الجهاز الجديد…» (no يتمّ calque, [19 §4](../../19-voice-and-copy.md#4-arabic--العربية)). The web *Pair this browser*, *Code expired* and *Signed in* rows use the same path.
- *Moving a task* on the web now drags a running task (AJR-147) to the Backlog rail, so the library's *Dragging* card (a running card) matches the task.

### Rule Row in Arabic on narrow widths (13 November 2026)
- **Why wrapping can't work:** Figma's auto layout always fills left to right, and an RTL variant is a mirrored copy. Wrapping the mirrored row moves the Arabic «عندما» (“when”) to the second line. In code, CSS `flex-wrap` under `dir="rtl"` gets this right, but a single Figma component can't show it.
- **Fix:** a new `Layout=Wide|Stacked` property (8 variants). *Wide* is the one-line rule for desktop dialogs and settings; wrapping is off again in every Wide variant. *Stacked* puts each clause on its own line in reading order, with a label column: **When** [condition 1] / **and** [condition 2] / **then** [mode] ⋯. Arabic mirrors it: «عندما» / «و» / «فإن» on the right, chips after them. Use Stacked below about 480 px, in both languages, so English and Arabic stay structurally the same.
- **Also fixed:** in the Arabic variants the dry-run check mark now sits at the start (right).
- **Bindings:** copying variants inside a set, or moving a bound text into a new frame, drops its property reference, so the Stacked chips and the *Compact* chat bubbles (published unbound on 12 November) were rebound and tested with real instances.
- **Run Row** needs about 600 px, so narrow layouts use Task Card Compact for running work. That's a choice, not a defect.

## Checks

- Structural audit of every section: 624 frames (176 · 128 · 112 · 112 · 96), 0 texts without a library text style outside instances, 0 image fills, 0 “PR #” strings, no stray nodes on the pages (16 orphan *Meters* frames from the Home loading state were removed and the builder fixed).
- Screenshots looked at, at least one EN and one AR per screen and width group: Home 1440 (EN Light, AR Dark, Paused), 1024 (EN Light, All clear AR), 768 (EN Dark, Navigation), 390 (AR Light, Pause confirm AR Dark, Navigation, Approved); Board 1440 (Default, Task detail, Moving, Backlog AR), 1024 (AR Light, Paused), 768 (Task detail Dark, Empty), 390 (Default AR, Task detail AR, Move to menu AR, Loading AR); Approvals 1440 (Review, Always allow EN and AR, Expired AR Dark), 1024 (Passkey, Deny, Review AR Dark), 768 (Review AR Dark), 390 (Review AR, Passkey AR, Always allow, Approved); Assistant 1440 (Answer EN, AR), 1024 (Answer AR, Provider switched), 768 (Empty), 390 (Answer AR Dark, Confirm, Basic mode Dark); Sign-in 1440 (Sign in), 1024 (Passkey Dark), 768 (Pair AR), 390 (Locked AR Dark, No owner). Problems seen were fixed in place: approval modal height, task sheet transparency and position, Run Row and approval overflow on 390 and 1024, Arabic action alignment, LTR input values in Arabic, the drag target, the Move to menu card, the rule row content, the toolbar beside the docked panel.
- Screenshots are not committed: figma.com is blocked from this session's shell. Node ids above lead to every frame.
- Not checked: keyboard focus order, screen reader names, browser zoom, and the real browser passkey prompt (drawn as Diwan's waiting state only). These belong to DIW-503.

## Builder

Scripts in [`scripts/`](scripts/): `web-lib.js` (helpers, shell, breakpoints) and one builder per screen (`signin.js`, `home.js`, `board.js`, `approvals.js`, `assistant.js`). They are stored in the Web file as shared plugin data `diwan/web-lib`, `web-home`, `web-board`, `web-approvals`, `web-assistant`, `web-signin` (identical to the repo copies apart from comments), plus `diwan/web-style-samples` and `diwan/web-effects`, with a hidden *Builder · text style samples* frame on the Archive page. A row script loads them like this:

```js
const L = await (new Function('return (' + figma.root.getSharedPluginData('diwan','web-lib') + ')'))()();
const HOME = (new Function('return (' + figma.root.getSharedPluginData('diwan','web-home') + ')'))()(L);
await HOME.row(0, 'xl');   // row index, width key (xl, l, m, s); builds the four language/theme frames
```

Remove the plugin data and the samples frame when the web design work is finished.

## Pitfalls

- Effect style ids imported in one call were not found in a later one (“Cannot find style”): the lib re-imports effect styles by key at load and falls back to the library Menu's shadow.
- `resize()` on an auto-layout frame sets both axes to fixed: modals and dialogs need `primaryAxisSizingMode = 'AUTO'` again, or they collapse to 100 px.
- A guard such as `!s.includes('git.merge')` before patching a stored builder can be true for an unrelated reason; check for the exact text being inserted.
- Building in a loading state left unused nodes on the page: remove anything created but not appended.
