# HANDOFF: DIW-102 realignment (`packages/contracts`), deep review

Branch `diwan/DIW-102-realign`. Remove this file in a final commit before merge (AGENTS.md §3).

## Why this round

The maintainer asked for a deep review of the whole package against DIW-102's plan and the docs, not only the PR's diff, and for every finding to be fixed. Three read-only audits (entities vs docs/04; events, settings and actions vs docs/03, 07, 08; routes, OpenAPI and the Swift client vs docs/03, 13, 14, ADR-0015 and the engineering standards), each finding then checked in the code before any change.

## Done (commits `c516d7d`, `b64339b`)

- **Fail closed:** `defaultForAction` gave `ask` for an id not in the catalog; docs/07 §4 says Off. Now Off (`UNKNOWN_ACTION_DEFAULT`).
- **Rules docs/04 states, now enforced:** `pauseReason` only for a paused run; `runnerId` only for `localCli`, whose `secretRef` is `localCli:<runnerId>/<tool>`; a scanned tool's `signedIn` and `version` agree with its `status`; `previousPath` only for a renamed file; answer sources link https pages only; approval and source paths are `RepoPath`s; a policy `provider` condition is a `Provider`; setting scopes run from global down.
- **docs/04 §5 convention:** error `code` is nullable (was optional); nullable `Run` and usage fields default to null. `RunUsageDelta.costUsd` keeps no default on purpose: an adapter must say null (a test requires it).
- **OpenAPI:** every route documents the request guard's 403 (`defineRoute` enforces it); both 429s publish `Retry-After`. The desktop's server check reads a guard 403 as `forbidden` on any route; its session client now shows the forbidden text instead of a generic error.
- **Tests:** all docs/04 nested shapes (24), public views without `secretRef`, every action's baseline risk, the new rules. Swift: all 38 operations, tied to `openapi.json`; `DiwanAPIInfo.openAPIVersion` tied to the document.
- **i18n:** `validation.httpsUrl`, `localCliAccount`, `pauseReason`, `previousPath`, `runnerToolStatus` in English and Arabic; ICU fixture regenerated.
- **Docs:** docs/04 (`?` marks, workspace defaults, visibility, bounds, conditions, Swift CI), docs/03 (step-up, pauseRun 409, previousPath, 403/Retry-After), docs/14 (step-up), docs/08 (quiet hours), lifecycles (Escalated).

## Checks run

Full `pnpm verify` on macOS: 49/49 tasks (contracts 412, server 410, runner 145, adapters 193 + 6 skipped that need real CLIs, policy 403, i18n 11 056, desktop 474 + 11 skipped, desktop e2e). Rewritten screenshots discarded (DIW-751). `swift test`: 16 passed.

## Decision (maintainer, 13 November 2026)

- **Unknown keys in request bodies are refused** (400 `bad_request`, issue `unrecognized_keys`), never dropped. Done in the commit after `4c1c7f2`: every body is a `z.strictObject` and `defineRoute` requires it; OpenAPI closes request bodies only; docs/04 §5 and docs/03 state it; a server test shows the 400 and that nothing is created. The runner channel stays tolerant (a machine can run a newer runner than the server). Full `pnpm verify` 49/49 and `swift test` 16 passed after it.

## Next

CI green, then this file is removed and the maintainer merges.
