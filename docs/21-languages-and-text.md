# 21 · Languages & text · اللغات والنصوص

> **Status: accepted, planned** ([ADR-0012](adr/0012-owner-languages-and-custom-text.md)). This changes the v1 scope in [02](02-product-requirements.md) ("Other languages" moves from out of scope to *owner-added*). Not built yet: design is DIW-018 (desktop done, see [S17](screens/S17-languages.md)); code is DIW-512 – DIW-516 in [15](15-roadmap-and-tasks.md).

Diwan ships two **built-in languages**, English and Arabic, designed in Figma and fully tested. This doc lets the owner do three more things, everywhere Diwan shows text (desktop, web, iOS, CLI, notifications on every channel):

1. **Custom text**: change any string in any language, built-in ones included ("I'd rather this alert said …").
2. **Language packs**: add a new language by translating the standard file themselves, or by asking Diwan to translate it.
3. **Preview and test** every change on the real screens before anyone sees it, then publish it, see its history, and undo it.

## 1. Principles

| # | Rule | Why |
|---|---|---|
| L1 | The built-in catalogs (`packages/i18n`) are never edited at runtime. Custom text and packs are **layers on top**, stored on the server. | An upgrade can always ship new built-in text; a reset is always possible. |
| L2 | One validator, everywhere: the same `validateCatalog` runs in the package tests, the editor (live), the server (on save), the CLI and Diwan's translation loop. | A string that passes in one place passes everywhere. |
| L3 | Nothing reaches other devices or notifications until it is **published**. A draft is yours alone: it is stored on the server as unpublished (so you can continue it on another of your devices), and previewing it changes only the device you preview on. | Preview without risk. |
| L4 | Text is data, never markup. No HTML, no rich-text tags, no bidi overrides. | Text cannot fake a button, a link or a direction (§9). |
| L5 | Agents and the Assistant can only **propose** text changes, through `language.change` (Ask 🔒). Ask is a floor: the action can be locked at Ask or Off, never set to Notify or Auto. | A prompt-injected agent must not be able to relabel *Deny* as *Approve* (P4). |
| L6 | Every published change is in the Activity log with before/after, and can be reverted. | Same as every other setting (07 §9). |
| L7 | Owner-added languages are *the owner's*: Diwan helps (validation, translation, upgrade alerts) but does not promise design review or snapshot tests for them. | Only English and Arabic are designed in Figma. |

## 2. Layers and resolution

For a message key in language `L`, a client shows the first value found:

```
1. Draft            (this device only, while previewing)          §6
2. Custom text      TextOverride(L, key)          published         §4
3. Pack / built-in  LanguagePack(L).messages[key]  or  catalogs[L][key]
4. Fallback         pack.baseLocale, resolved (built-in + your custom text)  — packs only, never for en/ar
```

- **Built-in languages never fall back.** An Arabic screen never shows English (docs/19 §4); the package tests keep `en`/`ar` complete.
- **Packs fall back to their base language** (the one they were translated from), as you see it: the built-in text plus your custom text for that language. The editor counts these as *Untranslated*; the screen shows the base text with no marker, so the UI stays clean.
- The server resolves layers 2–4 into one **bundle** per language (`GET /i18n/bundles/{tag}`), with an `ETag`. Clients cache it and listen for `language.bundle_changed` on the WebSocket, then refetch. Layer 1 is applied by the client.

### 2.1 Upgrades

Each built-in key carries a `sourceHash` (hash of its English and Arabic text in that release). Custom text and pack messages store the `sourceHash` they were written against. After a Diwan upgrade:

| Change in the release | What the owner sees |
|---|---|
| New key | Packs: counted as *New* (falls back meanwhile). Event `language.outdated`. |
| Built-in text changed for a key with custom text | Custom text stays, marked **Source changed**: the editor shows old source, new source and your text; *Keep mine* or *Use new text*. |
| Built-in text changed for a pack message | Marked **Needs review** (the pack text still shows). |
| Key removed | The custom text or pack message is archived (kept in history, no longer shown). |

## 3. The standard file and the translator kit

**Export** (Settings › Languages, or `diwan i18n export <tag>`) gives a zip, the *translator kit*:

| File | Content |
|---|---|
| `<tag>.json` | The file to translate: the same flat keys as `en.json`, with the base-language text as values (or the current pack text when updating a pack). |
| `en.json`, `ar.json` | Both built-in catalogs, for reference. |
| `context.json` | Per key: where it appears (screen id, component), a note for translators, `maxLength` at the designed width, `protected` and its `group` (§9), and its arguments with sample values. Generated from `packages/i18n/src/context.json`. |
| `glossary.json` | The glossary terms (EN, AR, code identifier, meaning), so one concept keeps one name. |
| `README.md` | How to translate: keep `{placeholders}` and ICU syntax, the plural forms the language needs (from `Intl.PluralRules`), no HTML, how to import. In English and Arabic. |

**Format.** Flat JSON, ICU MessageFormat, UTF-8, exactly as in [13 §4](13-tech-stack.md). Messages use only the **ICU subset** Diwan supports on every client: plain arguments, `plural` (cardinal, with CLDR categories and exact-value selectors such as `=0`), `select` and `#`. No number or date skeletons inside messages (dates and amounts are formatted in code with `Intl` and passed in as text). This keeps the Swift formatter small (§8) and the validator simple.

Other formats (XLIFF 2.0, CSV, PO) are not offered: professional tools import JSON + ICU directly. Add one only if an owner asks.

**Import** (`diwan i18n import <tag> file.json`, or drag the file onto Settings › Languages) runs the validator (§5) and shows the **import report** before anything changes: *n accepted · n with warnings · n refused*, each with the key and the reason. The owner imports the accepted ones into a draft, fixes the rest in the editor, then publishes.

## 4. Custom text (any language, built-in included)

The owner changes how any string reads, in any language:

- Pick the string in the **text editor** (S17 §C) or straight on the screen with **Edit text on screen** (S17 §F).
- Write the new text. The editor knows the message's structure: placeholders are chips you can move but not misspell, and a plural message shows one field per form the language needs (Arabic: zero, one, two, few, many, other).
- Check it in the live preview, then **Review & publish**.

A custom text is one `TextOverride` per (language, key). **Reset to built-in** deletes it. Custom text on a pack language is simply an edit of the pack (no separate layer).

Custom text applies everywhere the key is used: every screen, every device, notifications on every channel (§7), the CLI and the Assistant's UI labels. It does not change what the Assistant *writes* in chat (that is generated; §7).

## 5. Validation

`validateCatalog(tag, messages, { base, context })` in `@diwan/i18n` returns `{ errors[], warnings[] }`, each with key and reason (i18n keys themselves, so the report shows in the owner's language).

**Errors** (block publish and import):

- Unknown key; not valid ICU; outside the ICU subset (§3).
- Arguments differ from the source (a missing or misspelt `{count}`).
- A plural lacks a category that `Intl.PluralRules(tag)` requires, or `other`.
- Markup or rich-text tags: a `<` followed by a letter, `/` or `!` (`<b>`, `</a>`, `<!--`). A `<` before a digit, space or `=` (`<50`, `<=`) is ordinary text.
- Bidi overrides or embeddings (U+202A – U+202E). Isolates (U+2066 – U+2069) only in balanced pairs. The zero-width non-joiner and joiner (ZWNJ U+200C, ZWJ U+200D) are allowed: Persian and others need them.
- Empty text; longer than 1,000 characters; the whole pack larger than 2 MB.
- A **protected** key (§9) empty, or equal to another key in its `group` (*Approve* and *Deny* the same). This check runs on the resolved bundle (built-in + custom text + the draft), not only on the submitted file.

**Warnings** (shown, acknowledged once, never block):

- Same text as the source (maybe untranslated).
- Longer than `maxLength` from `context.json` (will truncate or wrap at the designed width).
- A glossary term is not used consistently: an English source that contains a glossary term, translated without that term's chosen translation.
- RTL languages: a Latin, code or symbol run not wrapped in U+2066 … U+2069 (the same check as `ar.json`).
- Different ending punctuation from the source (setting descriptions have no full stop).

Built-in catalogs must pass with zero errors and zero warnings in CI (that is what today's tests check).

## 6. Draft, preview, publish, history

```
edit ─▶ Draft (this device) ─▶ Preview in app ─▶ Review & publish ─▶ Published (all devices)
                                                                        │
                                                       History ◀────────┘── Revert
```

- **Draft.** Every edit goes to a draft stored on this device and synced to the server as *unpublished* (so a crash loses nothing, and you can continue on another device of yours). A bar shows *5 changes not published · Preview in app · Review & publish · Discard*.
- **Preview in app.** The whole app on this device uses the draft. A banner stays on top: *Previewing 5 text changes · Publish · Exit preview*. Other devices and notifications still use published text. Walk through the real screens, switch light/dark and language, and try counts.
- **Review & publish.** One page lists every change (before → after, per language) and the validator result. Errors block; warnings need a tick. **Publish** applies everything at once (one `TextPublish` record), all devices update live, and an Undo toast appears for 10 seconds.
- **History.** Every publish is listed (who: *You* on which device, or *Diwan* via which approval; when; how many strings). Open one to see its changes; **Revert** creates a new publish that restores the previous values. A single string also has its own history in the editor.
- **Conflicts.** Each key has a `version`. If the same string was published elsewhere since the draft started: *Changed on iPhone 2 minutes ago · Keep mine · Use iPhone’s text* (the other device’s name).
- **Test a notification.** From the editor of a notification string: *Send a test* delivers it to a channel you choose, rendered with sample values, in that language.

## 7. Where text shows

| Surface | How it gets text | Change needed |
|---|---|---|
| Desktop, web | Bundle from the server, `createI18n(tag)` + bundle; device language in Settings › Appearance & language | `createI18n` accepts a bundle; language list includes active packs |
| iOS & iPadOS | Same bundle, cached in the app group for widgets and Live Activities | Swift ICU-subset formatter (§8) |
| CLI | Same bundle, cached in `~/.diwan` | `--lang` flag; `diwan i18n …` commands (§10) |
| Notifications (push, Telegram, email, webhook) | Rendered by the server **at delivery**, in the channel’s `language` (default: the language of the device that connected the channel) | `Notification` stores `messageKey` + `params` instead of pre-rendered `{ en, ar }`; channels get `language` (§11) |
| WhatsApp | Outside the 24-hour window WhatsApp only sends pre-approved templates, which exist for English and Arabic ([08 §5](08-notifications.md)). WhatsApp messages therefore use the built-in text of the channel’s language, or of the pack’s base language; custom text and packs don’t apply there. | — |
| Diwan Assistant | UI labels from the bundle. Chat replies are generated in the language of your message (any language the model knows); answers in a pack language follow the pack's glossary terms. Basic mode (no model) understands English and Arabic only, and says so. | Assistant system prompt gets the pack's `glossary.*` values |
| Approvals on remote channels | Same as notifications, except the action buttons: *Approve* and *Deny* on push, Telegram and email always use the built-in label of the channel’s language (or the pack’s base language), never custom text | — |

### 7.1 Fonts, direction, numbers

A pack has, besides its messages:

| Field | Default | Owner can change |
|---|---|---|
| `tag` | chosen in Add language (BCP 47: `fr`, `pt-BR`, `fa`) | no |
| `name` | native name from `Intl.DisplayNames(tag)` ("Français") | yes |
| `direction` | from the language's script (`Intl.Locale(tag).getTextInfo()`; RTL for Arabic, Hebrew, Persian, Urdu…) | no |
| `metrics` | `latin` or `arabic`: which `Language` token set to use (font, line height, letter-spacing). Arabic-script languages get `arabic`; every other language, Hebrew included, gets `latin` | yes |
| `digits` | `latn` (Western), as in docs/16 §4 | yes: the language's native digits (Persian ۱۲۳) |
| `baseLocale` | `en`, or `ar` for RTL languages | yes |

- **Fonts.** Geist and Readex Pro cover Latin and Arabic-script languages. For other scripts (Cyrillic, Greek, Hebrew, Devanagari, CJK, Thai…) the font stack ends in the platform's system font, which has the glyphs. Tokens: `--dw-font-sans` gets the system fallback; no new font files are shipped.
- **Tokens.** Today the `Language` tokens follow direction (`[dir="rtl"]`, [13 §3](13-tech-stack.md)). Metrics independent of direction need the selector to move to `[data-metrics="latin"|"arabic"]`, set next to `dir`; Swift picks `DWLanguage` from `metrics` too. Part of DIW-514.
- `intlLocale` keeps `en-GB` and `ar-u-nu-latn` for the built-in languages. For a pack it is the tag plus `-u-nu-<digits>-hc-h23` (24-hour clock in data, docs/19 §3); when the tag already has a `-u-` extension, its own `nu`/`hc` keys are replaced, not duplicated.

## 8. Diwan translates a language

**Ask Diwan to translate** (S17 §H, or in chat: "translate Diwan into French", which answers with the same estimate as a confirmation card) starts the `TranslateLanguageWorkflow` (Temporal) only when you press *Start*:

1. **Estimate.** Strings to translate, the account it will use (the Assistant's chain, docs/18 §4) and the estimated cost. *Start* is the owner's button.
2. **Terms first.** Diwan translates the `glossary.*`, `status.*`, `mode.*`, `nav.*` and `severity*` keys (83 strings today) and stops: the owner checks and edits these core terms, because every other string uses them. *Continue*.
3. **Everything else**, in batches by namespace. Each batch gets the source (EN and AR), `context.json` notes and length limits, the confirmed terms, and the voice rules (docs/19 §1 and §2, written for any language). Each result goes through `validateCatalog`. Errors are sent back for one fix attempt, then flagged.
4. **Result = a draft**, never published. Flagged strings come first in the editor (*Needs review*: validator warnings, low confidence, over length). The owner reviews, previews, publishes.

- **New strings after an upgrade.** *Translate 12 new strings* runs steps 3–4 for those keys only.
- **One string.** In the editor, *Suggest with Diwan* gives three alternatives with a one-line reason each ("shorter", "more formal", "uses the glossary term"). Works for built-in languages too ("make this alert calmer").
- **Pause, resume, cancel**; it survives restarts (Temporal), shows cost so far (Usage), and pauses with a `language.translation_paused` (*Needs you*) notification if every provider is cooling down.
- **Policy.** Starting a translation is always your decision (the *Start* button or the confirmation card), and its result is your draft. If the Assistant or an agent proposes text changes on its own, they are held as a `TextProposal` and go through `language.change` (Ask 🔒, §9), shown as an approval with the diff; approving it publishes them.

### 8.1 iOS formatting

Foundation has neither ICU MessageFormat nor a public API for CLDR plural categories. `DiwanI18n` (Swift package next to `DiwanTokens`) implements the ICU subset (arguments, cardinal `plural` with exact-value selectors, `select`, `#`) and ships CLDR plural rules as data, generated from the CLDR version Node uses. It is tested against the same fixture file as the TypeScript tests, so both platforms give identical output for every built-in message and plural sample. iOS edits are checked by the server (`POST /text/validate`), so iOS needs no copy of the validator.

## 9. Safety

| Threat | Mitigation |
|---|---|
| Relabelling a safety control (*Deny* shown as *Approve*) | **Protected keys** (`protected: true` and a `group` in `context.json`). Today 26: `approval.*` (3), `mode.*` (4), `risk.*` (3), `status.*` (7), `severity.*` (4), `severityGroup.*` (4) and `glossary.pauseAll`; sign-in and recovery strings join them when those screens are built. Only the owner edits them, with a warning on the edit; the validator refuses empty values and duplicates within a group. The approval sheet and the sign-in screen always show the built-in label too when a custom one is set (small, secondary), and remote approval buttons always use the built-in label (§7). |
| An agent or the Assistant rewrites text | `language.change` is Ask 🔒 at Global. Agents have no tool that writes text; the Assistant can only create a draft and propose it. |
| Malicious file imported | Validator §5: no markup, no bidi overrides, size limits, unknown keys refused. Text is rendered as text (React text nodes, SwiftUI `Text(verbatim:)`); Telegram/email renderers escape it. |
| A bad bundle makes the app unreadable | **Use built-in text** switch: on the sign-in screen, in the ⌘K palette ("Reset text on this device"), and `diwan i18n reset --device`. It ignores drafts, custom text and language packs on that device and shows the built-in catalog: English or Arabic as set, or the pack’s base language on a pack-language device. The switch, its ⌘K command and the preview banner are **fixed text**: they can’t be overridden, so the way back always reads correctly. |
| Hidden changes | Every publish and revert is in Activity (`audit`) with before/after; `language.text_published` event. |

## 10. CLI

```
diwan i18n list                         # languages, completeness, outdated counts
diwan i18n export <tag> [-o kit.zip]    # translator kit (§3)
diwan i18n validate <file.json> --lang <tag>
diwan i18n import <tag> <file.json>     # into a draft; prints the import report
diwan i18n get <tag> <key>
diwan i18n set <tag> <key> "text"       # into a draft
diwan i18n diff <tag>                   # draft vs published
diwan i18n publish <tag>                # validator must pass
diwan i18n reset <tag> [key]            # back to built-in (draft)
diwan i18n translate <tag>              # Diwan translates (asks before starting)
```

## 11. Data model (to add to [04](04-domain-model.md) when built)

- **LanguagePack** `tag` (id, BCP 47), `name`, `direction`, `metrics`, `digits`, `baseLocale`, `messages` (map key → ICU text), `messageMeta` (key → { `sourceHash`, `state`: `translated` · `needs_review` · `new`, `origin`: `owner` · `import` · `assistant` }), `status` (`draft` · `active` · `disabled`), `version`, `createdAt`, `updatedAt`.
- **TextOverride** `id`, `locale`, `key`, `value`, `sourceHash`, `version`, `updatedAt`. Built-in languages only (pack edits change the pack).
- **TextDraft** `id`, `locale`, `key`, `value | null` (null = reset), `baseVersion`, `updatedBy` (device id), `updatedAt`. One draft per owner, synced; preview is per device.
- **TextProposal** `id`, `approvalId`, `source` (`assistant` · `agent:<runId>`), `changes[]` ({ `locale`, `key`, `value | null` }), `createdAt`. Applied as a publish when its `language.change` approval is approved.
- **TextPublish** `id`, `at`, `by` (`owner:<deviceId>` · `approval:<id>`), `changes[]` ({ `locale`, `key`, `before`, `after` }), `revertOf?`.
- **TranslationJob** `id`, `locale`, `scope` (`all` · `new` · keys), `state` (`estimating` · `awaiting_terms` · `running` · `paused` · `done` · `failed` · `cancelled`), `costUsd`, `workflowId`.
- **Notification** (change): `title` and `body` become `{ messageKey, params }`; delivery renders them per channel language. Existing `{ en, ar }` stays readable for old rows.
- **Channel config** gets `language` (a `Locale`), used to render that channel’s notifications (§7).
- **Device** `locale` accepts any active `LanguagePack.tag` besides `en`/`ar`. `Locale` in `@diwan/contracts` (today `z.enum(["en", "ar"])`) becomes a BCP 47 string validated by the server against the built-ins and active packs. Pack tags are only known at runtime, so OpenAPI publishes `Locale` as a plain string, not as a list of known values (unlike the lists in 04 §5).

API: `GET /languages` · `POST /languages` · `PATCH /languages/{tag}` · `DELETE /languages/{tag}` · `GET /languages/{tag}/kit` · `POST /languages/{tag}/import` (returns the report) · `GET|PUT|DELETE /text/{tag}/{key}` (drafts) · `GET /text/{tag}/drafts` · `POST /text/publish` · `GET /text/publishes` · `POST /text/publishes/{id}/revert` · `GET /i18n/bundles/{tag}` · `POST /languages/{tag}/translations` · `POST /text/validate` (validator for clients without it, such as iOS).

## 12. Terms (to add to the glossary with their `packages/i18n` keys in DIW-512)

| English | Arabic | Code | Meaning |
|---|---|---|---|
| Built-in language | لغة مدمجة | `builtInLanguage` | English or Arabic, shipped with Diwan |
| Language pack | حزمة لغة | `languagePack` | A language the owner added |
| Custom text | نص مخصّص | `textOverride` | The owner's own wording for one string |
| Source text | النص الأصلي | `sourceText` | The built-in text a translation or custom text was written from |
| Draft | مسودة | `textDraft` | Unpublished text changes on one device |
| Publish | نشر | `publish` | Make text changes live on every device |
| Translator kit | ملفات الترجمة | `translatorKit` | The export zip (§3) |
| Use built-in text | استخدام النصوص المدمجة | `builtInTextOnly` | Safety switch that ignores custom text on a device |

(They are listed here rather than in the glossary now because the glossary test requires every term to have a catalog key, and the keys come with the screens.)
