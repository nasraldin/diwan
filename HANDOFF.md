# HANDOFF: DIW-102 realignment (`packages/contracts`)

Branch `diwan/DIW-102-realign`, from `main` at `33c0599`. Remove this file in a final commit before merge (AGENTS.md §3).

## Why

The docs were rewritten after DIW-102 was built. A read-only audit compared the package with docs/03, 04, 07, 08 and the ADRs: it matches field for field, with the gaps below. This branch closes them and records evidence for each acceptance criterion.

## Plan

Confirmed in the code before acting:

| # | Finding | Change | Test |
|---|---|---|---|
| F1 | `Run.taskKey` and `RunSpec.taskKey` use `/^[A-Z]{2,5}-…/`, which refuses keys `WorkItemKey` allows (`AJ2-1`) | Both use `WorkItemKey`; OpenAPI regenerated | `entities.test.ts`, `api.test.ts`: a digit-bearing key parses in `Run` and `RunSpec` |
| F2 | `Workspace` accepts any colour, icon and name length; the rules bind only the create request | `WorkspaceColor`, `WorkspaceIcon`, `WorkspaceName` move to `entities/workspace.ts` and the entity uses them | Entity refuses an unknown colour/icon and a 41-character name; server workspace tests still pass |
| F3 | 4 of 10 `DomainEvent` variants have a parse test | All 10 | `events.test.ts` |
| F4 | Package description and docs/13 promise pricing schemas that do not exist | Wording corrected; docs/06 says the price table is a follow-up | — |
| F5 | Exact-field tests stop at top-level entities | Nested shapes added (`Passkey`, `RunnerTool`, `Project.repo`, `Project.context`, `ProvisioningRun.steps[]`, `Notification.deliveries[]`, `Run.usage`) | `entities.test.ts` |
| D1–D8 | Doc corrections that concern contracts | docs/03 route table, docs/04 §1/§2/§5, glossary, docs/06, docs/07 | `pnpm check:governance` |

## Decisions

- **F2: `WorkspaceColor` and `WorkspaceIcon` are lists that grow.** Validated strictly, published in OpenAPI as strings with their known values (as `Provider` is), so an older app still decodes a workspace when a colour or icon is added. Trade-off: clients must handle an unknown value. Cost if wrong: one line each to close them again; no stored data changes.

## Done

- F1–F5 and D1–D8 as planned (commits on this branch). Every audit finding was confirmed in the code first; none was dropped.
- The test fixture itself had drifted (`color: "workspace/teal"`, `icon: "Briefcase"`): corrected to documented values.
- docs/15: DIW-102 has its own row, **Verified**. **Done** is owed the merge.

## Checks run

- `pnpm --filter @diwan/contracts test`: 386 passed (was 354). The new tests were seen failing against the old schemas (5 failures: digit keys in `Run` and `RunSpec`, the workspace rules, the committed OpenAPI).
- `pnpm turbo run build typecheck --filter=...@diwan/contracts`: 16 tasks passed.
- `pnpm turbo run lint test --filter=...@diwan/contracts --filter=!@diwan/desktop`: 16 tasks passed (server 35 files, runner 12, adapters 14, policy 5, i18n 9).
- `@diwan/desktop`: lint passed; `vitest run src/renderer` 197 passed.
- `swift test --package-path packages/contracts/swift`: 15 passed (Swift 6.4.2).
- `pnpm format:check`, `pnpm check:governance`: passed.
- **Not run:** the desktop end-to-end and control-plane integration tests (no desktop source changed; the e2e suite rewrites committed snapshots on macOS, DIW-751). CI runs the full `pnpm verify`.

## Out of scope (recorded for the coordinator)

- `api/runs.ts`: the shared 409 description names only `run_not_active` and `run_refused`; docs/03 §2.1 lists four more codes those routes answer. Route text of DIW-113.
- `UsagePeriod` is `today` only: DIW-507.
- The price table (`packages/contracts/src/pricing.ts`) and the model in `usage` events: a follow-up named in docs/06 §7, with no task key yet.
- `language.*` events and entities, BCP 47 `Locale`, `Notification.title/body` as message keys: DIW-513–516.
- Setting `runs.context.warnAtPercent` (run details), `notch.*` settings (Notch track).
- Platform entities of docs/04 §6: DIW-7xx. Work item storage contracts: P04 (DIW-704). Answer route: DIW-216.
- `Platform` values for iPad and Android (ADR-0010): later client tasks.
- Not checked by the audit and not done here: `api/auth.ts` shapes field by field against docs/14 §3 (DIW-106's audit), server storage against each `*Record` (DIW-105/106).

## Final review (13 November 2026)

Main (with #58 and #59) merged in; checked on the maintainer's Mac.

- docs/15 status rows: DIW-102, DIW-104 and DIW-105 each keep their own **Verified** row; the summary line names all three. The DIW-102 row is worded like the others and cites CI on #60.
- docs/03: the merge left two `getUsage` rows (#58 added one too); the fuller one from `main` stays.
- Out-of-scope findings without a key are now **Proposed** tasks: DIW-885 (price table and the model in `usage` events; docs/06 links it) and DIW-886 (each run route's 409 lists the codes it sends).
- Checks: full `pnpm verify` passed (49/49 tasks, including desktop e2e on macOS; the rewritten screenshots were discarded, DIW-751). `swift test` passed (15). After the doc edits: `pnpm format:check`, `pnpm check:governance` and `pnpm check:mermaid` (77 diagrams) passed.

## Next

CI green on #60, then this file is removed and the maintainer merges.
