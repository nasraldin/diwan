# DIW-008 · iOS core (iPhone) — design evidence

Covers DIW-008 (iOS core, iPhone) and DIW-009 (S13 system surfaces).

File: *Diwan — iOS & iPadOS* (`QdwuJKU1XuAwM1mKcXFUMS`). Built on 12 November 2026 through the official Figma MCP (Plugin API) from the published *Diwan — Design System* library: component instances, colour variables and text styles. No Figma Agent, no AI generation, nothing published. Figma session `6f0017f8-2147-4d76-bb0c-388e657aa37f`.

Every row is in **EN·Light · EN·Dark · AR·Light · AR·Dark** (columns at x 80, 602, 1124, 1646 inside the section). Frames are iPhone 16 Pro, 402 × 874, named `S<nn> · <Screen> · <State> · <EN|AR> · <Light|Dark>`. Each frame sets the *Color* collection mode (Light or Dark) and the *Language* collection mode (English or العربية), so Arabic frames get Readex Pro through `font/sans` and every text keeps its library style.

## Frames

| Spec | Page | Section | Rows (states) |
|---|---|---|---|
| [S12](../../screens/S12-onboarding.md) Pair & sign in | 00 · Pair & sign in (S12) | `18:117` | Welcome (pure brand) · Connect, choose how (step 1 of 4) · Scanning the code · Server address checking · Reachable, sign in (step 2) · Can't reach it · Wrong password · Locked after 5 tries · Face ID offer (step 3) · Notifications before the system asks (step 4) · Paired · Returning, sign in with Face ID — 12 rows, 48 frames |
| [S01](../../screens/S01-home.md) Home | 01 · Home | `12:104` | Default · Scrolled, Since you last looked expanded · Swipe on an approval · Question answered inline (count 3 → 2) · All clear · Toolbar menu (Pause all) · Pause all confirm · Paused · Offline · Still setting up (checklist, continue on your Mac) — 10 rows, 40 frames |
| [S06](../../screens/S06-notifications.md) Inbox | 02 · Inbox | `20:4980` | Needs you · Swipe · Reply inline · Multi-select, approve low-risk together · Updates with a collapsed thread · Info · Delivery details (long-press) · Empty · Quiet hours · Offline · Pull to refresh — 11 rows, 44 frames |
| [S05](../../screens/S05-approval.md) Approval | 03 · Approval flow | `22:73` | Medium sheet (high risk) · Large sheet with evidence and files · Face ID confirming · Approved (toast, count 3 → 2) · Deny with a required note · Always allow here (the rule and a dry run) · Low risk without Face ID · Decided elsewhere · Expired — 9 rows, 36 frames |
| [S04](../../screens/S04-run.md) Run | 04 · Live run | `24:73` | Timeline running · Waiting for an answer · Files changed · File diff · Stop confirm · Handed off (finished, no composer) · Paused · Failed with Retry and the log tail — 8 rows, 32 frames |
| [S16](../../screens/S16-assistant.md) Ask | 10 · Ask (S16) *(new page)* | `25:2926` | Empty with example prompts · Answer with cards, sources and *answered by* · Confirmation card · High risk with Face ID · Push-to-talk listening · Deep mode thinking · Provider switched · Basic mode — 8 rows, 32 frames |
| [S02](../../screens/S02-board.md) Board | 05 · Board | `30:708` | In progress (column pager) · Ready (WIP, not ready, blocked) · Awaiting you · Long-press move menu (allowed targets only) · + menu · Empty project · Project paused — 7 rows, 28 frames |
| [S03](../../screens/S03-task-detail.md) Task detail | 05 · Board | `31:4396` | Overview: approval, question, failed (primary action by state) · Runs · Activity with *Why?* · Changes (file list) · More menu — 7 rows, 28 frames |
| [S08](../../screens/S08-usage.md) Usage | 06 · Usage | `33:73` | Last 7 days (KPIs, cost per day) · Accounts (active, cooling, limit reached) · Top tasks and budgets as lists · Loading · Couldn't load — 5 rows, 20 frames |
| [S09](../../screens/S09-settings.md) Settings | 07 · Settings | `34:73` | The iOS subset · Preset · Notifications (channels, severities, quiet hours) · Devices · Language · Away mode on — 6 rows, 24 frames |
| [S13](../../screens/S13-ios-system.md) Live Activities, Dynamic Island, widgets | 08 · Live Activity & Widgets | `42:1068` | Lock screen with Live Activities running and needing you · Live Activities ended (done, failed) · Dynamic Island compact on the Home Screen with the Medium and Small widgets · Dynamic Island expanded with Pause · Lock Screen widget with a running Live Activity — 5 rows, 20 frames |
| [S13](../../screens/S13-ios-system.md) Push notifications | 09 · Notifications (push) | `34:4647` | Lock screen, one per task (high risk without actions) · Approval (Approve, Deny, low risk) · Question (Reply) · Failure (Retry, Open) · Update (Open) — 5 rows, 20 frames |

372 frames in all (93 rows × 4).

## Decisions

- **Ask** is the D button that sits beside the floating tab bar (the library *Tab Bar*), on Home and Inbox; it opens Ask full screen.
- **Approval sheet content.** The real content (risk, *Why it needs you* policy line, evidence, files) goes in the library *Bottom Sheet*'s `Sheet content` slot (until 12 November it was laid over a fixed-height placeholder; see Later changes). Sheet titles wrap; the sheet stays anchored to the bottom edge.
- **Face ID** uses the new `Icon/Face ID`; the system Face ID confirmation is drawn as a glass square over the sheet.
- **Question items** in the Inbox show *Answer* and *Open*, never *Deny* (S06 decision).
- **Inbox badge** on the tab bar follows the screen: 3 by default, 2 after an answer or approval, hidden when nothing needs you.
- **Setting up on iPhone** is read only: checklist items keep their state but lose their desktop actions, with one note to continue on the Mac (S14 › iOS).
- **Copy.** “Change request”, never “PR”, including where library defaults said “PR #48” (Push Notification, Bottom Sheet, Swipe Row and Notification Item text was overridden). Arabic lines that start with a Latin key or name start with U+200F; dollar amounts in Arabic text are isolated (U+2066 … U+2069), [19 §4](../../19-voice-and-copy.md#4-arabic--العربية). No Arabic prefix is joined to a Latin word.

## Library changes (12 November 2026, published)

Made in *Diwan — Design System*, page *iOS & iPadOS* unless noted, and published by the owner the same day. After the publish, every iPhone frame's hand-drawn status bar and home indicator (352 of each) was replaced by the library Status Bar and Home Indicator (Default, or On dark on the Lock Screen and camera), and the Face ID stand-ins (the S12 Face ID offer, the S05 Face ID confirmation, the sheet's Face ID button) use Icon/Face ID.

- **Live Activity** (`93:1209`): `Direction=LTR/RTL` (8 variants). The RTL variants are mirrored, set the Language mode to Arabic and carry Arabic copy for every state. New text properties: Key, Title, Title AR, Meta, Meta AR. The status pill and action button were solid white with white text (their 14% opacity had been lost); they are translucent again. “PR #51” became “Change request #51”.
- **Dynamic Island** (`93:1249`): `Direction=LTR/RTL` (4 variants), text properties Key, Activity, Activity AR, Meta, Meta AR, Action, Action AR; the Pause button is translucent again.
- **Widget** (`93:1306`): `Direction=LTR/RTL` (6 variants) with Arabic copy; the Lock Screen widget is translucent white again (it rendered as a blank white card); the Medium widget's rows fit its 170 pt height; “Merge PR #48” became “Merge change request #48”.
- **Status Bar** (new, `392:1340`): Style Default / On dark × Direction LTR / RTL, 402 × 54 with the Dynamic Island cut-out and a Time text property.
- **Home Indicator** (new, `392:1345`): Style Default / On dark.
- **Icon/Face ID** (new, page *Icons*, `391:6418`): 20 × 20, 1.25 stroke, `icon/default`. Bottom Sheet's *Approve with Face ID* now uses it instead of Icon/Fingerprint.
- **Bottom Sheet**: the title fills and wraps; default title “Merge change request #48” / «دمج طلب التغيير #48»; the context line uses iOS/Subheadline instead of Mono (Mono has no Arabic letters, so Arabic context lines showed only the key). The Arabic sheets in the iOS file already override it to Readex Pro; *accept the library update* in the iOS file to replace that override.
- **Swipe Row**, **Push Notification** and **Notification Item** (page *Notifications*): English defaults say “change request”, not “PR”.
- **Inline Alert** (page *Feedback & Overlays*): the title fills and wraps in every variant.
- **Task Card** (page *Cards*): `State=Dragging` now uses the ID and Title properties like the other states.

## Library follow-ups still open

- **Push Notification** and **Notification Item** have fixed text per variant (no text properties); their copy is set by overriding the text layers.
- **Chat Bubble** wraps at 420 px and its max width cannot be overridden in an instance: on iPhone the message is resized to 290 px.
- **Checklist Item** has no read-only (no action) variant for iPhone.


## Pitfalls

- `importStyleByKeyAsync` started failing for every text style of the library half-way through the session (“Unable to create style for key …”), while components, variables and effect styles still imported. `getStyleByIdAsync` also returned null for styles already in use. Workaround: a hidden frame *Builder · text style samples* on the Archive page holds one styled text per style; the builder clones it, which keeps the style. Remove that frame and the shared plugin data keys `diwan/ios-lib`, `diwan/ios-styles` and `diwan/ios-style-samples` when the iOS work is finished.
- Setting `fontName` on a styled text detaches its style. The first rows set Readex Pro by hand in Arabic frames; they were moved back onto the styles (60 texts on page 00, 80 on page 01) by cloning the matching sample.
- `node.maxWidth` cannot be overridden in an instance.
- Reading a property on a returned node (`r.c`) throws in the plugin sandbox; check `r.type` instead.

## Checks

- Every row has its four frames (372 = 93 rows × 4).
- Screenshots were looked at for at least one EN and one AR frame of each row group (Home rows 0–9, S12 rows 0, 1, 4, 5, 9, 11, Inbox rows 0, 3, 4, 6–8, Approval rows 0, 1, 4, 5, 7, Run rows 0, 1, 3, 5, 7, Ask rows 0, 1, 3, 4, 7, Board rows 0, 2, 3, Task detail rows 0, 3, Usage rows 0, 3, Settings rows 0, 2, Push rows 0, 1, 2). Problems seen were fixed in place: clipped sheet titles, an overflowing policy line, Arabic font overrides, Capsule Arabic labels, chat bubble widths, the desktop actions in the checklist, the Inbox badge on empty and answered states.
- Screenshots are not committed: the session's network policy blocks figma.com, so images could not be downloaded. Node ids above lead to every frame.
- **iPhone SE (375 × 667)**: page *11 · iPhone SE check* (section `44:164`) reflows the four densest screens (Home, Inbox, the Approval sheet, Run) to 375 × 667 in the four variants, with the bottom bars lifted and no Dynamic Island. Everything fits; the Approval sheet's title wraps to two lines and the content below the fold scrolls. Since the sheet content moved into the library slot (12 November), the Arabic Approval sheet is 35 pt taller so its *Always allow here…* link is not cut off.
- Not checked: Dynamic Type sizes, VoiceOver order. These belong to the implementation task (DIW-303) or a later design pass.

## Builder

[`scripts/ios-lib.js`](scripts/ios-lib.js) is the helper library every row script loaded (see its header for how).

## Later changes (DIW-013, 12 November 2026)

- The lib now also exports `mode`, `addKeys`, `theme`, `COLOR` and `LANG` for the iPad builder ([DIW-013 evidence](../DIW-013/README.md)); the iPhone rows are unaffected.
- Board *Ready* frames (section `30:708`): the second and third Task Cards showed AJR-142, because the library's `State=Blocked` and `State=Not ready` ignore the ID and Title properties. Their ID and title text now match the properties (AJR-152, AJR-153).
- Inbox *Delivery details* in Arabic (section `20:4980`): the popover's texts had detached Readex Pro; they are back on the library text styles.
- Status Bar and Bottom Sheet gained iPad variants in the library (`Device=iPad`, `Presentation=Form sheet`); the iPhone builder now asks for `Device=iPhone` and `Presentation=Bottom sheet` explicitly. Task Card *Blocked* and *Not ready* now bind ID and Title in the library, so the text fixes on the Board *Ready* frames match the properties.
- Bottom Sheet's content area is now a native slot, `Sheet content` (published). The 36 iPhone sheets (pages 03 and 11) moved their content into it, and the builder's `sheet()` fills the slot. On iPhone SE the Arabic approval title wraps to two lines, so the content no longer fitted the medium detent: those two sheets are 35 pt taller (a custom detent), and `sheet()` now grows any sheet whose content is taller than its detent.
