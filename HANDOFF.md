# HANDOFF · DIW-104 i18n

Branch: `diwan/DIW-104-i18n` · Task row: [docs/15](docs/15-roadmap-and-tasks.md) DIW-104 (S).

Acceptance criteria:
1. `packages/i18n` en/ar catalogs + glossary keys: **all glossary terms**.
2. ICU plurals for Arabic (six forms).
3. Text for every `ValidationMessage` key and every `settings.<key>.label/description` from `@diwan/contracts`, **proved by a test**.

## Status

- [x] Plan (this file).
- [x] Catalogs, runtime, tests (1603 tests; mutation-checked: removing a glossary term, a `ValidationMessage` key or an Arabic plural form each fails).
- [x] Docs: 13 §4 (new), 16 §4, 04 §5, glossary intro, contracts `messages.ts` comment.
- [ ] Independent review; findings fixed.
- [ ] PR opened, CI green.

## Plan

### Sources used for copy

| Strings | Source |
|---|---|
| Glossary terms | `docs/glossary.md` (EN + AR columns, verbatim) |
| Statuses, severities | glossary + docs/08 §2 |
| `settings.*` (5 settings) | Figma Desktop App, S09 Settings: Approvals `113:11953`/`113:12601`, Notifications `113:13490`/`113:14394`, Agents `114:129257`/`114:129954` (rendered text, EN + AR) |
| `risk.*` | Figma S09 Approvals segmented control (Low/Medium/High · منخفضة/متوسطة/عالية) |
| `validation.*`, `count.*` | New copy, written to docs/19 in both languages |

### Files (`packages/i18n`)

| File | Role |
|---|---|
| `src/locales/en.json`, `src/locales/ar.json` | Flat catalogs (key = full dotted id, so contract keys such as `settings.notifications.quietHours.label` match 1:1). ICU MessageFormat values |
| `src/catalogs.ts` | `locales`, `Locale`, `catalogs`, `MessageKey` (derived from `en.json`) |
| `src/locale.ts` | `direction(locale)` → `ltr`/`rtl`; `intlLocale(locale)` → `en-GB` (British, 24 h) / `ar-u-nu-latn` (Western digits, docs/16 §4) |
| `src/validation.ts` | `validationMessageKey(issue)`: a Zod issue → message key (its own `validation.*` key when it carries one, else a generic `validation.issue.<code>`), as `@diwan/contracts` messages.ts promises |
| `src/create.ts` | `createI18n(locale)`: an i18next instance with i18next-icu, flat keys, no English fallback on Arabic screens, Western digits for ICU numbers |

### Key namespaces

`glossary.<codeIdentifier>` (terms) · `mode.*` · `preset.*` · `approval.approve|deny|allowAlways` · `status.<StatusBadge id>` · `severity.<Severity id>` · `nav.*` · `layout.*` · `count.<noun>` (ICU plural) · `risk.*` · `settings.<key>.label|description` · `validation.<key>` · `validation.issue.<zod code>`.

Where the glossary gives one code identifier to two concepts (`runner` = Machine and Runner), the key uses the UI concept: `glossary.machine`, `glossary.runner`.

### Dependencies (docs/13 §1 names i18next + ICU for this layer)

- `i18next` 26.7.2 (27.x is younger than the 24 h `minimumReleaseAge`; Renovate will raise it).
- `i18next-icu` 2.7.0, `intl-messageformat` 12.1.4 (ICU parser/formatter that i18next-icu uses; also used by the tests to parse every message).
- `@diwan/contracts` as a devDependency (tests only).

### Tests (one per criterion, plus guards)

| Test file | Proves |
|---|---|
| `contracts.test.ts` | Every `ValidationMessage` key and every `settingsCatalog` label/description key has text in EN and AR (criterion 3); every Zod issue code has a generic message |
| `glossary.test.ts` | Parses `docs/glossary.md`; every EN/AR term pair exists in the catalogs under one key (criterion 1) |
| `catalogs.test.ts` | EN and AR have the same keys; every message parses as ICU; same arguments in both; every Arabic plural has zero/one/two/few/many/other, English one/other (criterion 2) |
| `create.test.ts` | Formatting: Arabic `count.*` for 0, 1, 2, 3, 11, 100; Western digits; no English fallback; direction |
| `copy.test.ts` | docs/19 checks a machine can do: no Latin in Arabic beyond the allowed names, no Arabic prefix joined to Latin, «» not English quotes, no Arabic-Indic digits, no calques (قم ب / يتم), English curly apostrophes, no banned words |

## Decisions

- Flat keys (`keySeparator: false`): the contracts derive keys with dots inside the setting key; flat JSON keeps them greppable and 1:1.
- English counts use `=0` ("No projects") so both languages say the same thing at zero (docs/19 §1.7).
- Severity labels follow the glossary and docs/08 (Update, Info), not Figma's routing rows (see open questions).

- No i18next `CustomTypeOptions` augmentation: it would change `t()` types for every i18next user in an app globally. Consumers use the exported `MessageKey` type instead; DIW-113 (desktop shell) can add the augmentation in the app.
- `docs/13` gets a new §4 (Message catalogs); Versions policy moves to §5. Nothing linked to the old §4.
- Turbo: `packages/i18n/turbo.json` adds `docs/glossary.md` to the test inputs, so a glossary edit re-runs the sync test instead of hitting the cache.

## Open questions

- Figma S09 Notifications routing rows read "Updates" / «التحديثات» and "FYI" / «للعلم», while the glossary and docs/08 say Update / تحديث and Info / معلومة. Catalog follows the glossary. Either the rows are section labels (then they need their own keys when S09 is built) or Figma should change.
