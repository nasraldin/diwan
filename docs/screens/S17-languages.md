# S17 · Languages & text · اللغات والنصوص

> **Status: proposed** ([21](../21-languages-and-text.md), [ADR-0012](../adr/0012-owner-languages-and-custom-text.md)). Not designed in Figma yet: DIW-014.

**Purpose:** add languages, change any text in any language, preview it on the real screens and publish it safely.

**Where:** Settings › **Languages & text**, a new section after *Appearance & language* in the S09 section list. *Appearance & language* keeps the device's language choice, which now lists active language packs too.

## A · Languages (section home)

Title "Languages & text", one-line description "Languages Diwan speaks, and your own wording for any text". Primary action: **Add language**.

| Row | Content | Actions |
|---|---|---|
| English · Built-in | "Built-in" tag · *n custom texts* if any · "Used on this Mac" if it is the device language | Edit text · Export |
| العربية · Built-in | same | Edit text · Export |
| Français · Language pack | completeness bar (*94 %*), *12 new strings* / *8 need review* chips, status (Active / Draft / Disabled) | Edit text · Translate new strings with Diwan · Export · Disable · Delete |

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
2. **Terms first:** the core terms in a compact table (English · Arabic · New language), each editable, with *Looks right, continue*. Nothing else runs until the owner confirms.
3. Progress by namespace (bars), live count of flagged strings.
4. Done → *Review 214 strings* opens C filtered to *Needs review* first, then everything in the draft.

States: waiting for a provider (cooling; *Needs you* notification), failed batch with *Retry*, cancelled (draft keeps what was done).

## I · Import report

Summary *286 accepted · 9 with warnings · 3 refused*; refused rows show key and reason (e.g. "`{count}` is missing"); **Import accepted strings to draft** · *Download report*.

## States (every section)

Empty (no packs: A shows the two built-ins and a short "Add a language" explainer) · loading (skeleton rows) · offline (read-only; editing and publishing disabled with the reason) · error (retry) · conflict (*Changed on iPhone 2 minutes ago · Keep mine · Use theirs*) · locked (an agent proposal awaiting approval locks those keys) · pack disabled · source changed after upgrade.

## Platforms

- **Desktop & web:** everything above.
- **iOS & iPadOS:** A (list, switch device language, *Use built-in text*), single-string edit with preview and publish, H progress and *Terms first*, approvals of Diwan's proposals. No bulk editor or import (use desktop/web or CLI).
- **CLI:** `diwan i18n …` (doc 21 §10).

## Copy and design notes

- All strings of this screen follow [19](../19-voice-and-copy.md) and are themselves editable (they are ordinary keys), except the *Use built-in text* switch and the preview banner, which are protected.
- Keys, ICU syntax and placeholders always LTR in `<bdi dir="ltr">` / Geist Mono, also in Arabic.
- Components: mostly existing (Input, Toggle, Tab, Tag, Status Badge, Approval Card, Progress). New candidates, to confirm in DIW-014 per [20](../20-component-coverage.md): *String Row*, *Plural Field Group*, *Placeholder Chip*, *Preview Frame*, *Draft Bar*.
