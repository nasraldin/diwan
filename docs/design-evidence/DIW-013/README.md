# DIW-013 · iPad layouts — design evidence

Covers DIW-013: S12, S14, S01, S06, S02, S03, S05 and S16 on iPad, in portrait and landscape, plus a Split View check. Rules: [screens/README › iPad layout rules](../../screens/README.md#ipad-layout-rules).

File: *Diwan — iOS & iPadOS* (`QdwuJKU1XuAwM1mKcXFUMS`). Built on 12 November 2026 through the official Figma MCP (Plugin API) from the published *Diwan — Design System* library: component instances, colour variables and the library's iOS text styles. No Figma Agent, no AI generation, nothing published. Figma session `e8f540cb-ffae-4787-972b-60b7fb2afa3f`.

Every row is one state in one orientation, in **EN·Light · EN·Dark · AR·Light · AR·Dark** (columns at x 80, 1616, 3152, 4688 inside the section). Frames are iPad Pro 13": **1376 × 1032** (landscape) and **1032 × 1376** (portrait); the Split View check is **688 × 1032**. Names follow `<Spec> · <Screen> · <State> · <Landscape|Portrait|Half> · <EN|AR> · <Light|Dark>`. Each frame sets the *Color* and *Language* modes, so Arabic frames get Readex Pro from `font/sans` and every text keeps its library style.

## Frames

| Spec | Page | Section | Rows (each in landscape and portrait) | Frames |
|---|---|---|---|---|
| [S12](../../screens/S12-onboarding.md) Pair & sign in | 12 · iPad · First run & overview (S12, S14) | `57:97759` | Welcome (pure brand) · Connect (step 1 of 4) · Scanning · Address checking · Sign in (step 2) · Can't reach it · Wrong password · Locked · Face ID offer (step 3) · Notifications (step 4) · Paired · Welcome back with Face ID — 24 rows | 96 |
| [S14](../../screens/S14-workspace-overview.md) Workspace overview | 12 · iPad · First run & overview (S12, S14) | `58:3128` | Still setting up (read only, continue on your Mac; *Pair your iPad* done) · Dashboard after setup (Needs you, Running now, Projects, Machines & accounts) · Nothing needs you — 6 rows | 24 |
| [S01](../../screens/S01-home.md) Home | 13 · iPad · Home & Inbox (S01, S06) | `48:78` | Default · Swipe on an approval · Question answered inline (badge 3 → 2) · All clear · Pause all confirm · Paused · Offline — 14 rows | 56 |
| [S06](../../screens/S06-notifications.md) Inbox | 13 · iPad · Home & Inbox (S01, S06) | `49:26780` | Needs you · Swipe · Reply inline · Multi-select with batch actions · Updates · Info · Delivery details (popover) · Empty · Quiet hours · Offline · Pull to refresh — 22 rows | 88 |
| [S02](../../screens/S02-board.md) Board | 14 · iPad · Board & Task (S02, S03) | `51:73` | Start of the board · Scrolled to Awaiting you · Drag and drop (not allowed over Review, Backlog highlighted) · Long-press move menu · + menu · Empty project · Project paused — 14 rows | 56 |
| [S03](../../screens/S03-task-detail.md) Task detail | 14 · iPad · Board & Task (S02, S03) | `55:22842` | Overview: approval · question · failed · Runs · Activity · Changes · More menu — 14 rows | 56 |
| [S05](../../screens/S05-approval.md) Approval | 15 · iPad · Approval & Assistant (S05, S16) | `57:56522` | Sheet (high risk) · Expanded with evidence and files · Face ID confirming · Approved (toast, 3 → 2) · Deny with a note · Always allow here · Low risk · Decided elsewhere · Expired — 18 rows | 72 |
| [S16](../../screens/S16-assistant.md) Ask Diwan | 15 · iPad · Approval & Assistant (S05, S16) | `57:77480` | Empty with prompts · Answer with cards and sources · Confirmation card · High risk with Face ID · Push-to-talk listening · Deep mode thinking · Provider switched · Basic mode — 16 rows | 64 |
| Split View ½ | 16 · iPad · Split View check | `59:73` | Home · Inbox · Board (two columns) · Task detail (full width) · Approval sheet · Ask Diwan — 6 rows | 24 |

**536 frames in all (134 rows × 4).** ⅓ width and half of a portrait iPad are compact width, so Diwan uses the iPhone layout there: the iPhone rows on pages 00–10 are those designs (no new frames).

## Layout

- **Shell.** The library *Sidebar* (Expanded, 272) on the start side — on the end side in Arabic — without the Mac window controls. Its five navigation items are Home, **Inbox** (badge = what needs you, following the screen: 3, 2 after an answer, hidden when nothing needs you), Board, Usage and Settings. The workspace is *Work* with Ajrly and Auvra; machines are MacBook Pro and Mac mini. Content starts 24 px after the sidebar.
- **Toolbar** along the content's top edge: *Breadcrumb* at the start; *Toolbar Search* (landscape only), *Pause Button* and *Ask Diwan Button* at the end; screen actions (the Board's +, the Inbox's quiet-hours moon) join them. On iPad, Pause all is a toolbar button, so the iPhone's ⋯ toolbar menu has no iPad row; its confirm dialog does.
- **Home**: landscape has a second column, *Since you last looked* (expanded); portrait stacks it under Running now.
- **Board**: columns side by side in a clipped, horizontally scrolling strip — 4 working columns of 228 in landscape, 3 of 206 in portrait — with Backlog and Done as *Column Rail* instances at the ends and the *Dispatcher Strip* at the foot. Arabic flows right to left (Backlog rightmost). Review (AJR-149) and QA (AJR-144) use the desktop board's tasks; the other columns are the iPhone columns.
- **Drag and drop**: an In progress card (*Task Card* · Dragging) held over Review, which takes an `icon/danger` edge; a *Tooltip* gives the reason (“Review is run by the system. You can only move this task to Backlog.”), and the Backlog rail (*Column Rail* · Drop target) is the allowed target ([S02 behaviour](../../screens/S02-board.md#behaviour)).
- **A failed task** sits in In progress as *Task Card* · Failed, as [05 §7](../../05-agentic-scrumban.md#7-failure-handling) says (tests failed, retries exhausted → Failed + Needs you): AJR-151 on the Task detail *failed* rows.
- **Task detail** is the end column of a split view (470 wide; the start column in Arabic), with Close and More as *Glass Icon Buttons* and the iPhone task content; the board scrolls to the selected card, which gets a `border/focus` ring. In portrait the sidebar collapses to its 72 px rail to make room.
- **Approval** is a centred sheet: the library *Bottom Sheet* · Presentation=Form sheet (600 wide, all corners 38, no grabber), with Face ID on high-risk actions and the system Face ID square above it.
- **Ask Diwan** is a 400 px trailing panel (leading in Arabic) beside Home: *Panel Tabs* (Assistant selected; its close and pop-out are the panel's only window controls), *Assistant Header*, the conversation and the *Composer*. In portrait the sidebar collapses.
- **Pair & sign in**: no sidebar until paired; each step is the iPhone step on a centred 482 × 822 card (`bg/surface`, radius 28). Welcome and Welcome back are pure brand, with no card.
- **Workspace overview**: setup is read only, as on iPhone ([S14 › iOS](../../screens/S14-workspace-overview.md#ios)); *Pair your iPad* is the done item, project items are hidden in the sidebar until the first project exists, and the library *Help Card* explains workspaces. The dashboard adds *Project Card* (Ajrly and Auvra through its text properties, and New project) and *Health Pill* rows for machines and accounts.
- **Split View ½** (688 wide): the sidebar collapses to its rail (the library Sidebar collapses below 1200 px), the board shows two columns, the task opens full width, the Assistant panel covers the content, and the approval sheet stays centred.

## How it was built

Each iPad frame clones the content of the matching iPhone frame (same state, language and theme) and lays it out at iPad widths inside the iPad shell, so copy, Arabic, bidi marks and library instances are identical between iPhone and iPad. The builder is [`scripts/ipad-lib.js`](scripts/ipad-lib.js), loaded on top of the iPhone lib [`../DIW-008/scripts/ios-lib.js`](../DIW-008/scripts/ios-lib.js) (which now exports `mode`, `addKeys`, `theme`, `COLOR` and `LANG` for it). Both are stored on the file root as shared plugin data (`diwan/ios-lib`, `diwan/ipad-lib`).

## Fixes made to the iPhone frames on the way

- **Task Card** `State=Blocked` and `State=Not ready` ignore the ID and Title properties in the library (they always show AJR-142). The iPhone Board *Ready* frames showed AJR-142 twice; their ID and title text now match the properties (16 texts). Library follow-up below.
- The Arabic *Delivery details* popover on the iPhone Inbox page had detached Readex Pro texts; they are back on the library text styles (16 texts), and the iPad copies were fixed the same way (32 texts).

## Library changes (12 November 2026, published)

Found while drawing the iPad layouts, fixed in *Diwan — Design System* and published by the owner (twice: the second publish restored text bindings that variant clones had dropped). The iPad frames were then moved onto them.

- **Status Bar**: new `Device=iPad` (Default / On dark × LTR / RTL): 24 pt, no Dynamic Island, an Auto Layout bar that stretches to the frame (1032, 1376, 688). The iPhone variants are now `Device=iPhone`. The two-piece iPhone bars in all iPad frames were replaced (776 frames).
- **Bottom Sheet**: new `Presentation=Form sheet` (Medium / Large × LTR / RTL): 600 wide, all corners 38, no grabber, height hugs the content. The approval sheets (pages 15 and 16) and Review & publish (page 17) use it.
- **Task Card**: `Blocked` and `Not ready` bind ID, Title and Title AR like every other state; new `State=Failed` with the Failed status badge and a “tests failed” flag.
- **Column Rail** (new, page *Work*): the collapsed Backlog / Done column, `State=Default | Drop target` × LTR / RTL, text properties Name and Name AR, exposed Count. It replaces 212 hand-built rails on pages 14 and 16.
- **Project Card**: text properties Name, Name AR, Initials, Repo, Repo AR, Needs you, Running, Done, Agents, Agents AR, Cost, Cost AR. Auvra uses them (AU, `nasraldin/auvra`, 0 · 1 · 7, Builder and QA, $1.36); Ajrly shows 2 running, as in the sidebar.
- **Progress**: the fill scales with the bar (constraint Scale, no Auto Layout), so a bar of any width shows its value; RTL fills from the right.

- **Bottom Sheet › Sheet content** (later the same day, published): the fixed-height placeholder frame (from DIW-008) is now a native slot, `Sheet content`, shared by all 8 variants. It fills the remaining height in bottom sheets and hugs in form sheets. The two text properties that fed the old placeholder (Content, Content AR) were removed: the first publish attempt was refused with *Invalid assets › Bottom Sheet › Unused properties* because nothing referenced them any more. All 116 sheets in the iOS file (pages 03, 11, 15, 16, 17) now carry their content inside the slot instead of a frame laid over the sheet; the form sheets grew to their content and were re-centred, and the system Face ID square kept its 24 pt gap above them.

## Checks

- Every section has four frames per row (audit by script: 134 rows, 536 frames, no row short).
- No detached text styles in the iPad frames, except the *العربية* option of the Welcome language switch, which keeps Readex Pro in English frames on purpose (as on iPhone).
- Screenshots were looked at for each screen in at least one English and one Arabic frame, light and dark: Home (landscape and portrait default, Arabic portrait, Pause all confirm dark), Inbox (multi-select Arabic, delivery details), Board (start, drag, move menu, Arabic drag), Task detail (approval landscape and portrait, Arabic failed, More menu), Approval (Arabic sheet, Arabic expanded, Always allow), Ask (Arabic answer, listening portrait), Pair & sign in (Arabic sign in, Welcome back portrait), Workspace overview (dashboard, setting up portrait), Split View (Arabic board). Problems seen were fixed in place: status bars under the sidebar, Arabic page titles, the Board's duplicate AJR-139, the Review edge, the sheet grabber, a second close button in the Assistant panel, the Voice block's bottom margin, *Pair your iPhone* on iPad, Auvra's monogram.
- Screenshots are not committed: figma.com is blocked from the session's shell. Node ids above lead to every section.
- After the library publish: screenshots of the Workspace overview dashboard (Auvra card), Task detail *failed* (AJR-151 Failed in In progress), the Arabic Board drag row (Column Rail, Drop target), the Arabic expanded approval sheet and the dark Review & publish sheet (Form sheet).
- After the slot publish: an audit script over the 116 sheets (no empty slot, no content taller than its slot, every sheet inside its frame, no overlay frame left) and screenshots of the iPhone approval sheet, the iPad landscape *Sheet large* (English) and the portrait *Face ID* (Arabic, dark) sheets, the Arabic Split View sheet, the Arabic Review & publish sheet and the Arabic iPhone SE sheet.
- Not checked: Dynamic Type sizes, pointer and keyboard (iPad trackpad hover, ⌘ shortcuts), VoiceOver order, Stage Manager window sizes. These belong to the implementation task or a later design pass.
