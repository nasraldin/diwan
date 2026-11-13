# HANDOFF: DIW-104 realignment with the current docs

Branch `diwan/DIW-104-realign`, from `main` at `33c0599`. Remove this file in a final commit before merge (AGENTS.md §3).

## Done

- **F1 fixed.** `packages/i18n/src/contracts.test.ts` ties `mode.*`, `preset.*`, `risk.*` and `scope.*` to `AutonomyMode`, `PresetId`, `Risk` and `ScopeLevel`: every value has text in both languages, and no key is left over from a removed value.
- **F2 fixed.** `packages/i18n/src/copy.test.ts` now covers every calque in the docs/19 §4 table («الشحن» and «ما يحتاجني» were missing), "powerful" (19 §1) and the button labels 19 §3 rules out ("OK", "Submit", "Yes", "Click here").
- Both catalogs already pass the stricter tests, in every namespace, so no string changed and no namespace is exempt. The new tests were seen failing against a deliberately broken catalog (a removed `scope.run`, an extra `mode.extra`, "OK", "powerful", «ما يحتاجني من الشحن»), then the catalog was restored.
- **Docs.** docs/13 §4 lists every namespace and its owner, says exactly which namespaces are tied to a contract list, and says what `copy.test.ts` checks and what still needs a reader. Traceability names DIW-104's test files. docs/15: DIW-104 is Verified, with the test for each criterion.

## Decisions

- **`approval.*` is not tied to a contract list.** Its three keys are button labels (Approve, Deny, Always allow here); no contract enum has those values. docs/13 said every list namespace was tied; it now says which are. Cost if wrong: one more `it.each` when an approval-action enum exists (DIW-403).
- **Button-label rule matches the whole message.** "Yes" inside a sentence is fine; a message that is only "OK", "Submit" or "Yes" fails, and "Click here" fails anywhere. The test cannot tell a button from a label, so this is the strictest reading that gives no false failures today.
- **Status Verified, not Done.** Each criterion has a named test. How each string reads is not a criterion of this task and no machine checks it.

## Out of scope (recorded for the coordinator)

- ~~docs/15 "None of these is Verified or Done"~~: fixed when `main` was merged in (final review).
- `run.handedOff.title` ends with a full stop on a title: recorded as DIW-884.
- Number, percentage, duration, size and money formatters with fixtures: DIW-858.
- An em-dash limit, exclamation marks, sentence case and the Arabic verbal-noun rule are in docs/19 but are not machine-checked. The DIW-111 audit reports an em dash and spelled-out numbers in `firstRun.*`; DIW-111 owns those strings.
- The traceability row is shared with DIW-103 and DIW-512; only DIW-104's test files were added to it.

## Checks

- `pnpm --filter @diwan/i18n test`: 9 files, 10,981 tests passed (10,209 before).
- `pnpm --filter @diwan/i18n lint`, `typecheck`: clean.
- `pnpm format:check`: clean. `pnpm check:governance`: passed.
- Not run: the full `pnpm verify`, dependents' builds and the desktop end-to-end suite. Only test files and docs changed, so no dependent's input changed; CI runs the full check.

## Final review (13 November 2026)

- `main` merged in after #58 (DIW-105). docs/15 conflict: DIW-104 and DIW-105 each keep their own Verified row, both leave the grouped Implemented row, and the line under the table names both. That resolves the first out-of-scope item above.
- Every cited test exists with that name and checks its clause. The 13 §4 namespace list matches the catalog: 28 namespaces, none missing and none extra.
- 13 §4 said the copy tests cover the words 19 §1 rules out. They cover rule 5 and the §3 list, not rule 4's vague words ("item", "entity", "operation"), which no test can ban because "work item" is a glossary term. 13 §4 now lists every rule that needs a reader.
- The string findings are recorded as **DIW-884** (Proposed): `firstRun.chrome.timeLeft` spells out "two" where 19 §3 asks for digits; whether `run.handedOff.title` keeps its full stop, which 19 §3 does not settle for titles. The em dashes in `firstRun.*` are one per sentence, which 19 §3 allows.
- Checks on the merged tree, Node 26.13.0: `pnpm --filter @diwan/i18n lint`, `typecheck` clean; `test` 9 files, 10,981 tests passed; Prettier clean on the changed test files; `pnpm check:governance` passed. Not run: the full `pnpm verify` and the desktop end-to-end suite (no desktop file changed).

## Next

Review, remove this file, merge. Desktop tasks that rewrite `firstRun.*`, `signIn.*`, `home.*`, `run.*`, `usage.*` or `shell.*` strings are checked by these tests with nothing to switch on.
