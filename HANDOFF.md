# HANDOFF · DIW-512 · validateCatalog, context.json, ICU subset

Branch `diwan/DIW-512-validate-catalog`. Spec: docs/21 §3, §5, §8.1, §9; ADR-0012; docs/15 row DIW-512.

## Plan

### Files
- `packages/i18n/src/icu.ts` — parse a message with intl-messageformat (`ignoreTag`, no forced `other`), walk the AST:
  arguments, plurals/selects with their selectors, features outside the ICU subset, and the *variants* (every path
  through plural/select branches) used by the text checks. Replaces `icu.test-helper.ts`.
- `packages/i18n/src/context.json` + `src/context.ts` — per-key translator context: `where`, `note`, `maxLength`,
  `protected` + `group`, `args` (sample values), `unrelatedTerms`; per glossary key `forms` (other accepted forms of
  the term, e.g. Arabic broken plural). Typed, exported as `catalogContext`, and `@diwan/i18n/context.json`.
- `packages/i18n/src/validate.ts` — `validateCatalog(tag, messages, { base, context?, resolved? })` →
  `{ errors, warnings }`; each issue `{ key, code, reason, params? }`, `reason` = `textCheck.<code>` (a catalog key).
- `packages/i18n/src/locales/{en,ar}.json` — `textCheck.*` reason strings (docs/19), plus catalog fixes the
  validator finds.
- `packages/i18n/fixtures/icu-format.json` — language-neutral fixture (inputs → expected outputs) for DIW-516.
- Tests: `validate.test.ts` (one test per §5 error and warning, plus built-ins pass with none), `fixture.test.ts`,
  `context.test.ts`; `catalogs.test.ts` and `copy.test.ts` use `validateCatalog` / `parseMessage` instead of the
  ad-hoc helper, keeping every stricter built-in rule.
- Docs: docs/21 (§3 subset details, §5 issue shape and codes, fixture location), docs/13 §4, docs/16 if needed.

### Decisions (see below as they are made)

## Done
- (nothing yet)

## Next
- Implement, test, docs, PR.

## Decisions
- Glossary terms of docs/21 §12 are **not** added here: docs/15 assigns them to DIW-513 (the §12 heading said
  DIW-512; corrected to DIW-513 to match the roadmap and the glossary test that needs a key per term).

## Open questions
- None yet.

## Verification
- (pending)
