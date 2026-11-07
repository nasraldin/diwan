# ADR-0012 · Owner-added languages and custom text, layered over the built-in catalogs

**Status:** Accepted · 2026-11-08. Extends [ADR-0007](0007-bilingual-rtl.md); does not replace it.

## Context
Diwan ships English and Arabic (ADR-0007, `packages/i18n`). The owner wants to (1) reword any string in any language, (2) add languages by translating the standard file or by asking Diwan to translate it, and (3) preview and test changes before they go live, on every client and channel. v1 scope listed "other languages" as out of scope ([02](../02-product-requirements.md)).

## Decision
- English and Arabic stay **built-in**: designed in Figma, complete, tested in CI, never edited at runtime.
- The owner's changes are **layers stored on the server**: custom text (per language and key) and language packs (whole languages), resolved with the built-ins into one bundle per language that every client loads ([21 §2](../21-languages-and-text.md)).
- One validator (`validateCatalog` in `@diwan/i18n`) guards built-ins in CI and owner text at runtime. Messages use an ICU subset (arguments, cardinal plural with exact values, select) that every client, Swift included, can format.
- Changes go draft → preview on the device → publish (audited, revertible). Safety labels are protected; agents and the Assistant can only propose text changes through `language.change` (Ask 🔒).
- Notifications store a message key and parameters and are rendered at delivery, so custom text and packs reach every channel.

## Consequences
- `Locale` in the contracts becomes an open BCP 47 tag (built-ins + active packs); `Notification.title/body` change shape; new entities `LanguagePack`, `TextOverride`, `TextDraft`, `TextPublish`, `TranslationJob`.
- New screen S17, new action `language.change` (Ask is a floor), notification events `language.outdated`, `language.translated` and `language.translation_paused`, and domain events `language.text_published` and `language.bundle_changed`.
- Notification channels get a `language`; WhatsApp stays on its pre-approved English and Arabic templates.
- Owner-added languages get validation and preview, not Figma design or snapshot tests. Scripts other than Latin and Arabic use the system font.
- The built-in English and Arabic quality bar is unchanged.

## Alternatives considered
- **Ship more languages ourselves:** heavy design and QA cost for every language; does not let the owner reword built-in text.
- **Edit the built-in JSON files on the machine:** lost on every upgrade, no preview, no audit, doesn't reach iOS or notifications.
- **A third-party translation service (Crowdin, Lokalise):** a cloud dependency and account for a single-user, self-hosted product (ADR-0006); the JSON + ICU format keeps that option open for an owner who wants it.
