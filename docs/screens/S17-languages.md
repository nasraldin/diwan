# S17 · Languages & text · اللغات والنصوص

> **Beta screen reference.** Preserve the actions, states and evidence that remain applicable. [Workspace styles](../diwan/workspaces.md) own layout, navigation and visual design. The frame below is not a template for new work.

> **Status: accepted, planned** ([21](../21-languages-and-text.md), [ADR-0012](../adr/0012-owner-languages-and-custom-text.md)). Designed in DIW-018 on desktop and in the iOS & iPadOS subset: see *Design* at the end. Not built yet (DIW-513).

**Purpose:** add languages, change any text in any language, preview it on the real screens and publish it safely.

**Where:** Settings › **Languages & text**, a new section after *Appearance & language* in the S09 section list. *Appearance & language* keeps the device's language choice, which now lists active language packs too.

## A · Languages (section home)

Title "Languages & text", one-line description "Languages Diwan speaks, and your own wording for any text". Primary action: **Add language**.

| Row | Content | Actions |
|---|---|---|
| English · Built-in | "Built-in" tag · *n custom texts* if any · "Used on this Mac" if it is the device language | Edit text · Export |
| العربية · Built-in | same | Edit text · Export |
| Français · Language pack | completeness bar (*75%*), *12 new strings* / *8 need review* chips, status (Active / Draft / Disabled) | Edit text · Translate new strings with Diwan · Export · Disable · Delete |

- Below the list: **History** (last 3 publishes, *See all*), and the switch **Use built-in text on this device** (§9 of doc 21).
- Pending agent proposals (via `language.change`) show as an Approval Card at the top.

## B · Add language (Step by step layout, ADR-0011)

1. **Which language?** Searchable list of languages with native and current-language names ("Français · French"), and region variants (`pt-BR`, `pt-PT`). Shows direction and script ("Right to left · Arabic script").
2. **Start from** English or Arabic (default: English; Arabic for right-to-left languages).
3. **Who translates?** Three choices:
   - *I'll translate it* → **Download translator kit**, then *Import the file when it's ready*.
   - *Diwan translates it* → estimate (strings, account, ≈ cost) → *Start* → H.
   - *I have a file* → drop zone → import report (I).
4. **Review** → the pack is created as *Draft* (not offered as a device language until activated). *Activate* lives in the pack's header.

## C · Text editor (main working screen)

Three panes; the content column uses the full width (not the 1280 px reading width).

- **Start pane (filters):** language picker (and *compare with*: shows a second language as the source column), search (key and text, both columns), namespaces as a tree (Navigation, Statuses, Settings, Validation, Notifications, Assistant…), filters with counts: *All · Custom · Untranslated · New · Needs review · Source changed · Warnings · Protected*.
- **Centre (table):** Key (Geist Mono, `<bdi dir="ltr">`), Source text, Text (yours), state chips. Inline edit for single-line text; selecting a row opens the inspector. Multi-select → *Suggest with Diwan* · *Reset to built-in*.
- **End pane (inspector)** for the selected string:
  - **Editor.** Placeholders as chips that can't be misspelt; a plural message shows one field per form the language needs, labelled with an example count ("one · 1", "few · 3", "many · 11"); character count against `maxLength`.
  - **Preview.** The string rendered in its real component (from `context.json`) at the designed width, with sample values and a count stepper (0, 1, 2, 3, 11, 100), in light and dark, with truncation shown.
  - **Checks.** Validator result for this string, live.
  - **Context.** Where it appears (screen ids, link *Show on screen*), translator note, protected badge with its warning.
  - **Actions.** *Suggest with Diwan* (three alternatives with a reason each) · *Reset to built-in* · *Send a test* (notification strings) · *History* (this string's publishes, Revert).
- **Draft bar** (bottom, sticky): *5 changes not published · Preview in app · Review & publish · Discard*.

## D · Source changed (after an upgrade)

In the inspector: three stacked texts, *Old source* (struck), *New source*, *Your text*, with **Keep mine** · **Use new text**. A banner on A and C counts them.

## E · Review & publish

Full page (or modal on small widths): changes grouped by language, each *before → after* with key; validator summary (*Errors* block with *Fix* links; *Warnings* need one tick); for protected keys an extra line "This changes a safety label on approvals". **Publish** (primary) · *Back to editing*. After publishing: Undo toast (10 s), and the History entry.

## F · Preview in app (this device)

The whole app uses the draft. A banner stays on top of every screen: *Previewing 5 text changes · Publish · Exit preview*. Toggle **Edit text on screen**: every string gets a hover outline; clicking one opens a small popover editor (key, text, plural fields, *Open in editor*). The change goes to the draft and the screen updates at once.

## G · History

List of publishes: when, by (*You · MacBook Pro* or *Diwan · approved on iPhone*), languages, number of strings. Open → its changes, before/after → **Revert** (creates a new publish). Filter by language and by key.

## H · Diwan translates (job view)

Header: language, account, *≈ $1.20 · $0.40 so far*, **Pause** / **Cancel**.

1. *Estimating* → *Start*.
2. **Terms first:** the core terms in a compact table (English · Arabic · New language), each editable, with *Continue with these terms*. Nothing else runs until the owner confirms.
3. Progress by namespace (bars), live count of flagged strings.
4. Done → *Review 148 strings* opens C filtered to *Needs review* first, then everything in the draft.

States: waiting for a provider (cooling; *Needs you* notification), failed batch with *Retry*, cancelled (draft keeps what was done).

## I · Import report

Summary *136 accepted · 9 with warnings · 3 refused*; refused rows show key and reason (e.g. "`{count}` is missing"); **Import accepted strings to draft** · *Download report*.

## States (every section)

Empty (no packs: A shows the two built-ins and a short "Add a language" explainer) · loading (skeleton rows) · offline (read-only; editing and publishing disabled with the reason) · error (retry) · conflict (*Changed on iPhone 2 minutes ago · Keep mine · Use iPhone’s text*) · locked (an agent proposal awaiting approval locks those keys) · pack disabled · source changed after upgrade.

## Platforms

- **Desktop & web:** everything above.
- **iOS & iPadOS:** A (list, switch device language, *Use built-in text*), single-string edit with preview and publish, H progress and *Terms first*, approvals of Diwan's proposals. No bulk editor or import (use desktop/web or CLI).
- **CLI:** `diwan i18n …` (doc 21 §10).

## Copy and design notes

- All strings of this screen follow [19](../19-voice-and-copy.md) and are themselves editable (they are ordinary keys), except the *Use built-in text* switch, its ⌘K command and the preview banner, which are fixed text that can’t be overridden ([21 §9](../21-languages-and-text.md)).
- Keys, ICU syntax and placeholders always LTR in `<bdi dir="ltr">` / Geist Mono, also in Arabic.
- Components: mostly existing (Input, Toggle, Tab, Tag, Status Badge, Approval Card, Progress). New candidates, to confirm in DIW-018 per [20](../20-component-coverage.md): *String Row*, *Plural Field Group*, *Placeholder Chip*, *Preview Frame*, *Draft Bar*.

## Design (Figma — Desktop App › 06b · Languages & text (S17))

Section `162:3` on page `162:2`, every row in **EN·Light · EN·Dark · AR·Light · AR·Dark**. 20 rows, 80 frames. Frames are built from the S09 Settings screen (same sidebar, toolbar, settings list and theme modes); the settings list gains **Languages & text** after *Appearance & language*. All numbers match the real catalog: 148 strings, 26 protected keys (counted in [21 §9](../21-languages-and-text.md)).

| Row | Shows | Frames (EN·L, EN·D, AR·L, AR·D) |
|---|---|---|
| A · Languages | English, العربية, Français (75 %, 12 new, 8 need review), History, *Use built-in text* | `163:3` `163:384` `163:748` `163:1129` |
| C · Text editor | Filters and sections with counts, strings table, inspector with the six Arabic plural fields, preview with counts 0–100, checks, draft bar | `165:958` `165:1428` `165:1889` `165:2359` |
| D · Source changed | Update banner; old source, new source, new built-in Arabic, your text; *Keep mine* · *Use new text* | `167:1524` `167:1928` `167:2328` `167:2731` |
| E · Review & publish | Two Arabic changes before → after, protected-label note, checks with the width warning ticked | `167:3131` `167:3437` `167:3736` `167:4041` |
| F · Preview in app | The real Approvals screen with the preview banner, an outlined string, the inline editor and the *Edit text on screen* switch | `168:2807` `168:2963` `168:3105` `168:3266` |
| B · Add language (step 3) | Who translates: yourself, Diwan (recommended, cost), a file | `168:3414` `168:3687` `168:3954` `168:4227` |
| G · History | Publishes with Revert; one open with its changes | `169:4359` `169:4685` `169:5005` `169:5331` |
| H · Diwan translates | Steps, cost so far, Pause/Cancel, core terms table with one edited term | `169:5652` `169:5980` `169:6305` `169:6633` |
| I · Import report | 136 accepted · 9 warnings · 3 refused (= 148), reasons, *Import 145 strings to draft* | `169:6959` `169:7261` `169:7563` `169:7865` |
| J · Conflict | *Changed on iPhone 2 minutes ago* · *Use iPhone’s text* · *Keep mine* | `171:6511` `171:6867` `171:7221` `171:7557` |
| K · Offline | Offline banner, every control disabled | `171:7892` `171:8110` `171:8320` `171:8538` |
| L · Empty | Built-ins only, *Add a language* help card | `171:8749` `171:8927` `171:9102` `171:9280` |
| M · Add language (step 1) | Which language: search, native and current-language names, region variants (`fr-CA`, `pt-BR`, `pt-PT`), direction and script, a right-to-left example (فارسی) | `366:9624` `366:9915` `366:10206` `366:10497` |
| N · Add language (step 2) | Start from English (default) or العربية, with the chosen language and *Change* | `366:10861` `366:11114` `366:11366` `366:11619` |
| O · Add language (step 4) | Review: language, start from, who translates, estimate (148 strings · ≈ $0.70); what happens next; *Create draft pack* | `366:11944` `366:12221` `366:12494` `366:12771` |
| P · Loading | Skeleton rows for languages and history; *Add language* disabled; *This device* stays usable | `366:13117` `366:13283` `366:13448` `366:13614` |
| Q · Error | *Couldn’t load languages* with *Try again*; published text still shows; *This device* stays usable | `366:14312` `366:14463` `366:14613` `366:14764` |
| R · Locked | Editor: Diwan’s proposal for `settings.approvals.timeout.label` as an Approval Card above the editor; the row tagged *Waiting for approval*; the field disabled with the proposed text and its reason | `367:13786` `367:14190` `367:14592` `367:14999` |
| S · Pack disabled | Français disabled: not offered as a device language, translations kept, *Enable* · *Delete*; the disable in History | `367:15402` `367:15732` `367:16059` `367:16389` |
| T · S09 Appearance & language | The language control lists the built-ins and the active packs (English, العربية, Français) and *Manage languages…*; *Languages & text* in the settings list | `367:17486` `367:17814` `367:18131` `367:18460` |

Decisions made in the design:
- **The editor and Review hide the settings list** and use the full content width (three panes need it); every other row keeps it.
- **State tags sit under the key** in the strings table instead of a fourth column, so both language columns stay readable.
- **Language names** are native in the Languages list (English, العربية, Français) and in the UI language elsewhere (tags, History).
- **Arabic examples inside sentences** carry U+2066 … U+2069, as in `ar.json`.
- **Icon:** the menu item uses `Icon/Message` until the library has a translate icon (library candidate, not published).
- **Add language** uses the library *Radio* in every step (step 3's drawn circles were replaced on 12 November 2026). Step 1 shows a list, not a typed query, so a right-to-left language is in view.
- **Locked:** the proposal's Approval Card sits above the editor (the inspector is too narrow for it); the locked string can't be edited, suggested or reset until the proposal is approved or denied.
- **Pack disabled** keeps the translated strings; *Enable* makes it a device language again, *Delete* removes it.
- **S09 *Appearance & language*:** the EN | عربي switch becomes a select, because packs make the list longer than two. Draft and disabled packs are not listed.
- Every section and state above is designed on desktop; nothing in S17 is left undrawn.
- No new library components. The candidates from the section above (*String Row*, *Plural Field Group*, *Draft Bar*, *Preview Frame*) are frames in the file for now; promote them when code starts (DIW-513).

## Design (Figma — iOS & iPadOS › 17 · Languages & text (S17))

The iOS & iPadOS subset from *Platforms*, on page `64:83`, built from the published library. Every row is in **EN·Light · EN·Dark · AR·Light · AR·Dark**; iPad rows come in landscape and portrait. [Evidence](../design-evidence/DIW-018/README.md#ios--ipados-subset-12-november-2026).

| Section | Node | Rows |
|---|---|---|
| iPhone | `64:84` | Settings (*Languages & text* in You) · A Languages (built-ins, French pack 75 %, this device, History) · A with Diwan's proposal to approve · Language on this iPhone (built-ins and active packs) · *Use built-in text on this device* on · Edit text (search, All · Drafts · Custom, strings, draft bar) · Single string (field, preview, checks, Suggest with Diwan, Reset) · Plural string (Arabic's six forms, count preview) · E Review & publish (sheet) · Published (Undo toast, History) · D Source changed · Conflict (changed on the Mac) · Locked (proposal waits for approval) · H Terms first · H Progress by section · H Waiting for a provider, failed batch · Offline · Loading · Couldn't load · French pack disabled · Empty — 21 rows, 84 frames |
| iPad | `68:6775` | The same 21 states in the iPad shell (Settings in the sidebar, breadcrumb, content 720 wide, Review & publish as a centred sheet), landscape and portrait — 42 rows, 168 frames |

Decisions:
- No *Add language*, import or bulk editor on iOS: a note on A sends them to the Mac or the web, and the empty state's help card says where.
- On iPhone, *This device* sits above History, so the device language and *Use built-in text* are in view without scrolling.
- Single-string editing is pushed from the strings list; the draft bar floats above the tab bar and opens Review & publish as a sheet.
- A string Diwan proposes to change is locked: its field is disabled and the proposal's Approval Card sits above it.
- An Arabic value in a text field is right-aligned in English screens too: the field follows its text, not the screen.

## Desktop UI on this branch

Language settings opens the catalog design preview. It includes the Languages & Text list, a full-page four-step wizard, a three-column editor with a live plural example, publish review, history, a translation review and an import report. The approval wording preview lets you edit a draft in place. Imported wording remains searchable under Customised after publication. Export keeps the published strings and includes any newer draft changes. Appearance & language shows the sample active packs. The preview shows the loading, error, offline, conflict, source changed, locked, disabled and empty states with local sample data.

The desktop frame audit records the comparison of all 20 S17 entries in English and Arabic in both themes at 1440 × 900 and 1000 × 760. [Frame audit](../design/desktop-frame-audit.md#06b--languages--text-s17)

Export in the desktop preview saves the language overrides as JSON, including wording already published and unpublished edits. The native save dialogue opens with the JSON file type.
