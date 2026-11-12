# HANDOFF: DIW-104 realignment with the current docs

Branch `diwan/DIW-104-realign`, from `main` at `33c0599`. Remove this file in a final commit before merge (AGENTS.md §3).

## Plan

Audit input: `audit-DIW-101-103-104.md` (DIW-104 section). The audit found the catalogs aligned and every acceptance criterion tested; two test gaps and doc drift remain.

Confirmed findings and what this branch does:

- **F1** `mode.*`, `preset.*`, `risk.*` and `scope.*` have no test tying them to `AutonomyMode`, `PresetId`, `Risk` and `ScopeLevel`, although docs/13 §4 says each list namespace is tied to its contract list. Add the four cases and a left-over check to `packages/i18n/src/contracts.test.ts`.
- **F2** `copy.test.ts` covers part of the docs/19 lists. Add the missing calques («الشحن», «ما يحتاجني»), the missing banned word ("powerful") and the banned button labels ("OK", "Submit", "Yes", "Click here"). The bare-Latin-run rule stays in the DIW-512 validator.
- **Docs** docs/13 §4: namespace list and the two over-broad claims; docs/architecture/traceability.md: name the test files per task; docs/15: DIW-104 status with its evidence.

Files: `packages/i18n/src/contracts.test.ts`, `packages/i18n/src/copy.test.ts`, catalogs only if a stricter rule fails outside the desktop namespaces, `docs/13-tech-stack.md`, `docs/architecture/traceability.md`, `docs/15-roadmap-and-tasks.md`.

Not touched: DIW-512's files (`validate.ts`, `icu.ts`, `skeleton.ts`, `context.*`, fixtures), `packages/contracts`, `packages/tokens`, root config, `.github/**`.

Strings under `firstRun.*`, `signIn.*`, `home.*`, `run.*`, `usage.*`, `shell.*` belong to DIW-111/113/114. If a new rule fails there, the string is not edited here: it is listed below and the rule is switched off for that namespace by name until its task fixes it.

## Acceptance criteria and the tests that prove them

| Criterion | Test |
|---|---|
| All glossary terms | `glossary.test.ts` |
| ICU plurals for Arabic | `catalogs.test.ts`, `create.test.ts` |
| Text for every `ValidationMessage` key and `settings.<key>.label/description` (test) | `contracts.test.ts` |
