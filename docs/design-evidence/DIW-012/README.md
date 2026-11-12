# DIW-012 · Prototypes F0, F1–F3, F7 — design evidence

Covers DIW-012: clickable prototypes of the key flows in [10 §4](../../10-ux-and-information-architecture.md#4-key-flows-design-these-as-prototypes), wired from frames that already exist. **Status: started, not finished.** Every flow is wired as far as its frames go and stops at the first step that has no frame (the owner's rule for this task, 12 November 2026). What is missing is listed per flow below and in an annotation on the last frame of each wired flow.

Files: *Diwan — Desktop App* (`hSP2B27tqrvRslqODuVMeU`) and *Diwan — iOS & iPadOS* (`QdwuJKU1XuAwM1mKcXFUMS`). Built on 12 November 2026 through the official Figma MCP (Plugin API). No Figma Agent, no AI generation, nothing drawn, nothing published. Figma session `1384346f-3599-4284-8e04-da9fd362370a`.

## How the prototypes are built

- **Copies on the *Flows & Prototype* page.** Figma links prototype frames only within one page, and every flow crosses pages, so each flow is made from copies (`clone()`) of the existing frames on the file's *Flows & Prototype* page (desktop `1:12`, iOS `1:13`; both were empty). The owner approved this. The original frames are unchanged and carry no interactions.
- **The copies go stale when the originals change.** Each copy stores its source frame id in shared plugin data (`diwan` / `proto`). To refresh a flow, run `clone()` for each variant and then `wire()` with the spec in [`scripts/flows.js`](scripts/flows.js); the builder is [`scripts/proto-lib.js`](scripts/proto-lib.js), also stored on each file root as shared plugin data (`diwan` / `proto-lib`).
- **One section per flow and platform**, four rows: EN·Light, EN·Dark, AR·Light, AR·Dark, steps left to right. Copies are named `<Flow> · <step> · <source frame name>`.
- **One starting point per variant**, named `<Flow> · <title> · <platform> · <EN|AR> · <Light|Dark>` (desktop 12, iOS 20). They are listed in that order in the prototype view.
- **Hotspots** are the existing buttons, cards and notifications of each frame. The EN·Light layer is named in the spec; the builder finds the same layer in the other three variants by name and position (mirrored in Arabic) and checked that each match is the right control (see Checks).
- **Transitions.** Smart Animate only between frames of the same size whose top-level layers share at least 80 % of their names (state changes of one screen); otherwise Dissolve, 250 ms ease-out. The iPhone Ask screen moves in from the bottom (350 ms), as a full-screen modal. Automatic steps (an answer appearing, Touch ID waiting, a workspace being created, Face ID) advance after a timeout.
- **Triggers.** Click; ⌘K and ⌘J as key triggers on desktop (key codes 91 + 75 / 74) beside a click on the toolbar control; long-press on iPhone notifications is a 500 ms press (Figma has no long-press trigger); dragging the approval sheet expands it.

## Flows

### F0 · First run — desktop (section `376:6816`)

18 frames per variant. Starting points: EN·Light `376:6864`, EN·Dark `376:11975`, AR·Light `376:18428`, AR·Dark `376:24918`. The Conversation path (the default):

| # | Frame (source, EN·Light) | Hotspot → next |
|---|---|---|
| 1 | A1 Welcome · Conversation · Default `46:1604` | *Let’s start* → 2. *تحدث معي بالعربية* goes to step 2 of the Arabic row of the same theme (Arabic rows: *Talk to me in English* → English row) |
| 2 | A2 Where Diwan runs · Asking `47:2234` | *On this Mac* card → 3 |
| 3 | A2 · Answered `47:3545` | after 1.5 s → 4 |
| 4 | B1 Owner account · Filling `49:7813` | *Continue* → 5 |
| 5 | B1b Touch ID · Offer `50:10856` | *Set up Touch ID* (reply chip or panel button) → 6 |
| 6 | B1b Touch ID · Waiting `50:11975` | after 1.5 s → 7 |
| 7 | B1c Recovery codes · Unsaved `50:16653` | the codes panel (Download, Copy) → 8 |
| 8 | B1c Recovery codes · Saved `50:17826` | *Continue* → 9 |
| 9 | B2 About you · Hours `51:15284` | *Sun–Thu, 9 to 6* or *Continue* → 10 |
| 10 | B2 About you · Hearing `51:16587` | *Balanced* or *Continue* → 11 |
| 11 | B3 First workspace `52:17032` | *Home* or *Continue* → 12 |
| 12 | B3b Agent freedom · Choosing `53:18277` | *Go with Balanced* or *Create “Home”* → 13 |
| 13 | B3b Agent freedom · Creating `53:20913` | after 2 s → 14 |
| 14 | S14 C1 This machine `66:2726` | *Save and continue* → 15 |
| 15 | S14 Assistant joins (C2 Machines active) `66:4507` | *Continue* → 16 |
| 16 | S14 C3 Agent accounts `67:7818` | *Save account* → 17 |
| 17 | S14 C4 Code hosts `67:10247` | *Install GitHub App* → 18 (the GitHub App is installed on github.com, outside Diwan) |
| 18 | S14 C5 First project `67:14785` | **end** |

**Gap (stops here):** C5 said to the Assistant (“Create a private GitHub project called Ajrly, Next.js”) in the *Home* workspace, S15 filled in by it, D7 *Create*, provisioning and the Board's first-feature prompt. The only Assistant-filled draft (*09 · S16 · Fills new project* `77:11835`) is on the *Work* workspace's Home screen and uses the Node template; every S15 frame (D1–D7, provisioning, ready) is in the *Work* workspace. To finish F0: draw C5 with the Assistant panel and that request in the Home workspace, and S15 D7, provisioning and ready for Ajrly in the Home workspace with the Next.js starting point. The *Step by step* path of S12 is not wired.

### F1 · From idea to running tasks — desktop (section `376:519`)

2 frames per variant. Starting points: `376:780`, `376:1756`, `376:2762`, `376:3738`.

| # | Frame | Hotspot → next |
|---|---|---|
| 1 | S01 Home `79:15` | ⌘K, or the toolbar search → 2 |
| 2 | S10 Palette · Open `119:41245` | **end** |

**Gap:** *New item* with the feature written and **Plan this**: no item editor frame exists (S03 has none, and the palette's *Add item* opens nothing drawn). After it, S11 exists (Drafting, Review, Accepted) but plans a *Payments epic*, and no Board shows those tasks in Ready and no Home shows two of them under *Running now*. To finish F1: the new-item editor with Plan this; a Board with the accepted tasks in Ready; Home with two of them running.

### F7 · Ask Diwan — desktop (section `376:4476`)

2 frames per variant. Starting points: `376:4477`, `376:5070`, `376:5644`, `376:6234`.

| # | Frame | Hotspot → next |
|---|---|---|
| 1 | S01 Home `79:15` | ⌘J, or *Ask Diwan* → 2 |
| 2 | S16 Empty `77:15` | **end** |

**Gap:** “Why is AJR-142 blocked?” and its answer with source chips; “Give it to Codex” with its confirmation card; the task reassigned; later “answered by Codex · Claude back at 14:00”. The S16 frames that exist answer other questions (*What needs me today?*, *Pause everything on Work*, *Explain change request #48 simply*), so none of them continues this conversation.

### F2 · Agent asks a question — iPhone (section `88:6804`)

2 frames per variant. Starting points: `88:6805`, `88:6931`, `88:7051`, `88:7177`.

| # | Frame | Hotspot → next |
|---|---|---|
| 1 | S13 Push · Lock screen `34:4655` | long-press *Builder is asking about AJR-142* → 2 |
| 2 | S13 Push · Question (Reply) `34:5202` | **end** |

**Gap:** the reply typed in the notification (“Soft delete”), the AJR-142 run resuming, and the Inbox item marked answered on all devices. *Home · Answered* (`14:2111`) exists but shows an answer given on Home, not from the notification, and no Inbox frame shows an answered question.

### F3 · Approve a merge from the phone — iPhone (section `88:2`)

5 frames per variant. Starting points: `88:99`, `88:4690`, `88:5425`, `88:6136`.

| # | Frame | Hotspot → next |
|---|---|---|
| 1 | S13 Push · Lock screen `34:4655` | tap *Merge change request #48 into main* → 2 |
| 2 | S05 Sheet medium `22:81` | the risk line (*5 checks passed · $1.84*) or dragging the sheet → 3; *Approve with Face ID* → 4 |
| 3 | S05 Sheet large, evidence and files `22:727` | *Approve with Face ID* → 4 |
| 4 | S05 Face ID `22:1502` | after 1.2 s → 5 |
| 5 | S05 Approved, “Merged #48 into main” `22:2023` | **end** |

The evidence in step 3 matches the flow: CI passed, review approved, criteria 5/5, +184 −32, $1.84. **Gap:** AJR-142 moving to Done; no iPhone Board or task frame shows it in Done after the merge.

### F7 · Ask Diwan — iPhone (section `88:7301`) and iPad (landscape `88:8500`, portrait `88:11297`)

2 frames per variant and orientation.

| Platform | Frames | Starting points |
|---|---|---|
| iPhone | Home Default `14:500` → *Ask* (beside the tab bar) → Ask · Empty `25:2934` | `88:7355`, `88:7677`, `88:7980`, `88:8292` |
| iPad landscape | Home Default `49:7245` → *Ask Diwan* → Ask · Empty `57:77533` | `88:8711`, `88:9385`, `88:10139`, `88:10810` |
| iPad portrait | Home Default `49:8014` → *Ask Diwan* → Ask · Empty `57:78506` | `88:11416`, `88:12132`, `88:12785`, `88:13501` |

**Gap:** the same as desktop F7. The Ask frames that exist answer *What needs me today?*, confirm *Pause everything on Work* and *Summarise today*, not this conversation.

### Not wired

| Flow | Platform | Why |
|---|---|---|
| F0 | iPhone, iPad | F0 is the Mac owner setup (A2 *On this Mac*, B1 owner, Touch ID). iOS never creates the owner; its first run is pairing (S12 iOS), which is not one of the requested flows. |
| F1 | iPhone, iPad | Starts with ⌘K and the plan review; S11 is not drawn on iOS. |
| F2, F3 | iPad | The first step is a push notification; no iPad lock screen or notification frame exists. |
| F2, F3 | Desktop | Phone flows by definition (“away from desk”, “from the phone”). |

## Checks

- Every flow was stepped through from each of its 32 starting points by a script that follows every link: each reaches all its frames, no link points at a missing frame, and no row links into another row except the A1 language switch (by design).
- The hotspot of every link was read back with its text in EN·Light and AR·Light: each is the intended control (for example *حفظ ومتابعة* on C1, *الموافقة باستخدام Face ID* on the sheet, the mirrored *Ask* button in Arabic). EN·Dark and AR·Dark have the same counts of frames and links. The one match at more than 6 % distance (C1 *Save and continue* in Arabic, 0.063) is the right button; the other capsule there is *Re-scan*.
- Links per variant: F0 23, F1 2, F7 2 (desktop); F2 1, F3 6, F7 1 per orientation (iOS). Each last frame carries an annotation with its gap.
- Screenshots of the three desktop sections and of the F3 section were looked at: rows are in order, nothing overlaps, the copies render as their sources. They are not committed: figma.com is blocked from this session's shell.
- Not checked: playing the prototypes in Figma's presentation view (the API cannot), so the feel of the timeouts and Smart Animate is unreviewed; the transition between the desktop Home and the palette is a Dissolve because their layer names differ.

## Pitfalls

- `findAll` on a frame of a page that is not loaded misses layers inside slots (the Bottom Sheet's *Sheet content*). The builder loads each source page (`loadAsync`) and walks children itself.
- Reactions can be set on layers inside instances and slots (the sheet's *Approve with Face ID*, the tab bar's *Ask*); they are stored as overrides on the copy.
- `AFTER_TIMEOUT` and the press delay are in milliseconds; transition durations are in seconds.

## Cleanup

Remove the shared plugin data `diwan/proto-lib` from both file roots when the prototypes are finished (with the other builder keys listed in [HANDOFF](../../design/HANDOFF.md)).
