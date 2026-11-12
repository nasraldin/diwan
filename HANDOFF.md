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

## Out of scope (recorded for the coordinator)

See the pull request.

## Next

Implement in the order above, run the checks, open the pull request.
