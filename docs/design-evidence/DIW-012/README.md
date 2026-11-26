# DIW-012 · Prototypes F0, F1–F3, F7 — design evidence

Covers DIW-012: clickable prototypes of the key flows in [10 §4](../../10-ux-and-information-architecture.md#4-key-flows-design-these-as-prototypes). **Every flow runs end to end**, in EN·Light · EN·Dark · AR·Light · AR·Dark, with one starting point per variant.

Files: *Diwan — Desktop App* (`hSP2B27tqrvRslqODuVMeU`) and *Diwan — iOS & iPadOS* (`QdwuJKU1XuAwM1mKcXFUMS`). Built on 12 November 2026 through the official Figma MCP (Plugin API). No Figma Agent, no AI generation, nothing published. Figma session `1384346f-3599-4284-8e04-da9fd362370a`.

## What was done

1. **Checked each flow against its specs** (10 §4, 17, 18, 05, 07, S01–S16) and against the frames that existed. The existing screens were drawn one at a time with different example content, so no flow could run end to end. The missing steps and the contradictions are listed per flow below.
2. **Drew the missing steps** as new rows in the four variants, on the page of the screen they belong to, in a section named `<Screen> · Flow states (DIW-012)` (iPad: `S16 · iPad · Flow states (DIW-012)`). Each new frame is a copy of an existing frame of the same variant, changed only with library instances, component properties and text: no hand-drawn layers, no detached styles. The composer is [`scripts/compose-lib.js`](scripts/compose-lib.js).
3. **Corrected the plan example** so F1 works as written (below), and fixed the defects found on the way.
4. **Wired the prototypes** on each file's *Flows & Prototype* page from copies of the frames (prototypes link only frames on one page; owner-approved). The builder is [`scripts/proto-lib.js`](scripts/proto-lib.js) and the flow specs are [`scripts/flows.js`](scripts/flows.js). Each copy records its source frame (`diwan` / `proto` shared plugin data), so a flow can be rebuilt after its source frames change: `clone()` each variant, then `wire()`.

## Flows

Starting points are named `<Flow> · <title> · <platform> · <EN|AR> · <Light|Dark>` and listed in that order in the prototype view (desktop 12, iOS 20). Ids below are EN·Light; the other variants sit beside them.

### F0 · First run — desktop · section `376:6816` · start `389:46676` · 23 frames

A1 *Let’s start* (or *تحدث معي بالعربية*, which continues in the Arabic row) → A2 *On this Mac* → answered → B1 owner account → B1b Touch ID → waiting → B1c recovery codes (download or copy) → saved → B2 working hours → how much to hear (*Balanced*) → B3 workspace *Home* → B3b *Go with Balanced* → creating → S14 C1 *Save and continue* → Assistant joins (C2 *Continue*) → C3 *Save account* → C4 *Install GitHub App* → C5 → *Ask Diwan* (or ⌘J) → **C5 asked the Assistant** → *Open the draft* → **D7 Review** → *Create project* → **provisioning** → **ready** → *Open the board* → **Ajrly’s empty board** (“Start with your first feature”).

New states (bold): `386:15289` S14 C5 with the Assistant panel (“Create a private GitHub project called Ajrly, Next.js” and the filled draft), page 00b; `386:25471` D7, `386:27147` provisioning, `386:28639` ready, all over the Home workspace’s overview with the Next.js template and the clone on This Mac only, page 00c; `386:47514` the empty board in the Home workspace (setup 5 of 6, Ajrly the only project, Board active), page 02.

Why they were needed: every S15 frame and the Assistant-filled draft were in the *Work* workspace with the Node template and a Mac mini, while F0 creates the *Home* workspace on This Mac and asks for Next.js.

### F1 · From idea to running tasks — desktop · section `376:519` · start `389:16962` · 9 frames

Home → ⌘K (or the toolbar search) → palette → *Plan a feature…* → **Plan a feature** dialog (the feature for Ajrly written in) → *Plan this* → S11 drafting → review → *Accept all* → accepted → *Open board* → **board with the plan accepted** → **the dispatcher starts AJR-154 and AJR-155** → *Home* → **Home with both under Running now**.

New states: `385:17993` the dialog (from the S11 re-plan dialog) over Home, page 08; `385:31796` the board with AJR-154…158 in Ready (8/10) and AJR-159 in Backlog, AJR-149 moved to Review so In progress has room; `385:34596` AJR-154 and AJR-155 running (In progress 3/3, Ready 6/10), page 02; `385:46525` Home with five running, page 01.

Plan correction: S11 made every task wait for P-1, so the dispatcher could start only one task, not the two F1 asks for. P-2 *Stripe client and keys* no longer depends on P-1 (edge `P-1 → P-2` removed, “no dependencies” in every S11 row and variant). The palette’s *Plan a feature…* is the “New item → write feature” entry of 10 §4 (copy rule: verb first).

### F7 · Ask Diwan — desktop · section `376:4476` · start `389:37300` · 6 frames; iPhone `88:7301` · start `94:14467`; iPad landscape `88:8500` · start `94:17999`; iPad portrait `88:11297` · start `94:28055`

Home → ⌘J or *Ask Diwan* (iPhone: *Ask* beside the tab bar) → empty Assistant → **“Why is AJR-142 blocked?”**: Builder on Claude stopped after the cancellation tests failed three times; source chips AJR-142 and run 7f3c; suggestion *Give it to Codex* → **confirmation card** “Give AJR-142 to Builder on Codex”, policy `assistant.act → Ask · Workspace` ([07](../../07-settings-and-policies.md)), *Give to Codex* → **done**: AJR-142 with Builder on Codex, run 8a21 from checkpoint a3f9c21 → later, **“How is AJR-142 doing?”** answered by Codex · Claude back at 14:00.

New states: desktop `383:24567`, `384:25419`, `384:26491`, `384:27645` (page 09); iPhone `90:1982`, `90:2418`, `90:2750`, `90:3170` (page 10); iPad landscape `90:29805`, `90:31093`, `90:32253`, `90:33525` and portrait `90:34629`, `90:35909`, `90:37061`, `90:38325` (page 15). On desktop and iPad the Home behind the panel shows the branch-deletion approval (AJR-133) instead of the merge of #48, so nothing behind the conversation contradicts it.

### F2 · Agent asks a question — iPhone · section `88:6804` · start `94:6758` · 6 frames

Lock screen → long-press *Builder is asking about AJR-142* → reply field → **“Soft delete” typed** → send → **lock screen without the question** → open Diwan → **Inbox: answered from the notification** (2 need you, tab badge 2) → the item → **run on AJR-142 resumed** (“Builder asked: soft or hard delete?”, “You answered from the notification: Soft delete”, “Adding soft delete to cancellations”).

New states: `92:836`, `92:992` (page 09), `92:6154` (page 02), `92:9290` (page 04). The system keyboard is not drawn: it is iOS’s own.

### F3 · Approve a merge from the phone — iPhone · section `88:2` · start `94:9717` · 6 frames

Lock screen → tap *Merge change request #48 into main* → medium sheet → risk line or drag → large sheet (CI ✓, review ✓, 5/5, +184 −32, $1.84) → *Approve with Face ID* → Face ID → “Merged #48 into main” → *Board* tab → **Done column with AJR-142 on top** (15 done, Awaiting you 0). New state: `92:16267` (page 05).

### Not wired, by definition

F0 and F1 are Mac flows (owner setup with Touch ID, ⌘K and the plan review; S11 is not drawn on iOS). F2 and F3 are phone flows that start from a lock-screen notification; iPad and desktop are not in them.

## Transitions and triggers

Smart Animate between same-size frames that share at least 80 % of their top-level layer names; otherwise Dissolve 250 ms. The iPhone Ask screen moves in from the bottom. Automatic steps (an answer appearing, Touch ID, workspace creation, Planner drafting, provisioning, dispatcher, Face ID) advance after a timeout. ⌘K and ⌘J are key triggers beside the toolbar controls. Long-press is a 500 ms press. Dragging the approval sheet expands it.

## Found and fixed on the way

- S11 *Accepted*, Arabic: the six task rows had lost their titles and role chips; they were replaced by the matching Review rows.
- S11 Arabic: P-6’s role chip read “Docs”; now «التوثيق» (14 places).
- S10 Arabic palette: the language command’s subtitle read “Language”; now «اللغة».
- S02 Arabic: Ready cards named the Planner («المخطِّط») where English says Builder; now «المنفّذ» (36 cards).
- S16 Arabic *Confirm action*: the confirmation card showed the English policy line; now «السياسة run.pause ← تلقائي · مساحة العمل».

## Arabic chat bubbles (done 13 November)

Arabic bubbles used to wrap at the width of the RTL variant's short default message (112 px), so Arabic Assistant answers rendered as a narrow column. After the owner published the library's Chat Bubble `Width=Compact` (wraps at 290 px; Regular stays 420) and the Task Card defaults that say “change request”, [`scripts/compact-bubbles.js`](scripts/compact-bubbles.js) switched every bubble in a 400 px Assistant panel or on iPhone to Compact: desktop 09 · Assistant (92) and 00b (12), iOS 10 · Ask (84), 15 · iPad (168), 16 · Split View (8), and both *Flows & Prototype* pages (44 and 96). Wide layouts (S12 conversation, S16 full view) stay Regular.

The files held an older copy of the Compact variants whose message text was not bound to `Message` / `Message AR`, so the first switch showed the default question in every switched bubble (the messages were kept in the properties). Every Chat Bubble on those pages and on 00a was then moved to the latest published variant with its properties set again (desktop 618, iOS 356). Checks: every bubble's shown text equals its `Message` (LTR) or `Message AR` (RTL), no Compact text is wider than 290 px and none Regular wider than 420, no bubble leaves its panel, and Figma's server render shows Arabic answers wrapping at full width on desktop, iPhone and iPad (old and new frames, and the prototype copies). (On 12 November this session had briefly set every variant to 280 px, then restored 420 and 290 as the component's description specifies.)

## Checks

- A script stepped through every flow from all 32 starting points following every link: every frame of each flow is reached, no link points at a missing frame, and only the A1 language switch crosses rows (by design).
- Every hotspot was read back with its text in Arabic (and English): each is the intended control. Two Arabic layers needed a text hint because the position match picked a neighbour (*Plan a feature…* in the palette, *Open the draft*); the hint is in `flows.js`.
- Every new state was looked at in screenshots in English and Arabic (at least one theme each); problems seen were fixed in place (texts left from the source frame, “PR” copy, the review card status, tab strip scrolled to Done, active nav item, sidebar progress, Arabic breadcrumb position).
- Screenshots are not committed: figma.com is blocked from this session’s shell. Node ids lead to every frame.
- Played in presentation view by the owner on 13 November.

## Pitfalls

- `findAll` on a frame of a page that is not loaded misses layers inside slots; the builders load each page (`loadAsync`) and walk children themselves.
- Text bound to a component property must be set through `setProperties`; `compose-lib.js` does this for any bound layer.
- A layer inside an instance cannot be resized or given a max width; widen it in the library.
- Exact text replacement skips substring matches when an exact match exists elsewhere in the frame: give longer strings their own pair.
- `AFTER_TIMEOUT` and the press delay are milliseconds; transition durations are seconds.

## Cleanup (done 13 November)

The owner play-tested the prototypes on 13 November. The builder libraries were then removed from both file roots (`diwan/proto-lib`, `diwan/compose-lib`); the scripts stay in [`scripts/`](scripts/) and would have to be stored again (see the header of each file) to rebuild a flow. The per-frame records stay: each prototype copy keeps its source frame id (`diwan` / `proto`) and each flow-state frame its base frame (`diwan` / `state`, `state-base`), so every frame can be traced to where it came from.

## Prototype regression check, 26 November 2026

The live files had lost click targets after the original play-through. On desktop, F1 stopped at the command palette and F7 stopped at the empty Assistant. On iPhone, F3 reached the merge confirmation but the Board tab did not open the Done column.

Restored 28 desktop click targets and four iPhone Board tab links in the existing prototype frames. The desktop controls were search, the plan command, the planning dialog's primary action, Home, Ask and the Assistant composer. Each destination stays in the source language and appearance. Keyboard and timed reactions remain on their original layers.

Checked by following the stored reactions recursively through component children and slots, starting at each named flow entry. All 12 desktop starts reached their expected states (23 for F0, nine for F1 and six for F7). All 20 mobile starts reached six states each. This checks graph reachability. The last recorded presentation-mode play-through by the owner remains 13 November.
