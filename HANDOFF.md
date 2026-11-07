# HANDOFF · DIW-102 contracts

Branch: `diwan/DIW-102-contracts` · Task row: [docs/15](docs/15-roadmap-and-tasks.md) DIW-102 (M).

Acceptance criteria:
1. Zod schemas for all [04](docs/04-domain-model.md) entities, incl. Owner, Device, CodeHostConnection, ProjectClone, ProvisioningRun.
2. OpenAPI emitted.
3. Swift client script.

## Status

- [x] Plan written and agreed (this file).
- [ ] Implementation.
- [ ] Docs updated, review pass, PR.

## Plan

### Dependencies

- `zod` 4.6.7 (exact, pnpm catalog). docs/13 names Zod as the one schema source. No other npm package: OpenAPI 3.1 is built from Zod 4's own `z.toJSONSchema`, because OpenAPI 3.1 schemas are JSON Schema 2020-12.
- Swift (named in docs/13 for iOS): `swift-openapi-generator` 1.14.4, `swift-openapi-runtime` 1.13.4, `swift-openapi-urlsession` 1.4.0, pinned `exact:` in `packages/contracts/swift/Package.swift`.

### Files (`packages/contracts/src`)

| Module | Exports |
|---|---|
| `primitives.ts` | `Id` (uuid), `Timestamp` (ISO 8601 with offset), `Usd`, `TokenCount`, `Locale`, `ClockTime` (HH:MM), `Duration` (`12h`, `10m`) |
| `entities/owner.ts` | `Owner`, `Passkey`, `WorkingHours`, `UpdatePreference`, `Device`, `Platform`, `Session` |
| `entities/workspace.ts` | `Workspace`, `SetupChecklist`, `SetupItem` |
| `entities/code-host.ts` | `CodeHostConnection`, `CodeHostKind`, `WorkspaceCodeHostDefaults` |
| `entities/project.ts` | `Project`, `ProjectKey`, `ProjectClone`, `ProvisioningRun`, `ProvisioningStepId` (P1–P11) |
| `entities/work-item.ts` | `WorkItem`, `WorkItemKey`, `BoardColumn`, `AcceptanceCriterion` |
| `entities/agent-profile.ts` | `AgentProfile`, `AgentRole` |
| `entities/provider-account.ts` | `ProviderAccount`, `ProviderAccountState` |
| `entities/runner.ts` | `Runner` |
| `entities/run.ts` | `Run`, `RunStage`, `RunState`, `RunUsage`, `UsageRecord` |
| `entities/approval.ts` | `Approval`, `ApprovalState`, `Risk` |
| `entities/policy.ts` | `PolicyRule`, `PolicyConditions`, `Scope`, `ScopeLevel`, `AutonomyMode`, `Setting` |
| `entities/notification.ts` | `Notification`, `Severity`, `Delivery`, `Channel` |
| `entities/skill.ts` | `Skill` |
| `entities/assistant.ts` | `AssistantConversation`, `AssistantMessage` |
| `actions.ts` | `ActionId`, `actionCatalog` (07 §4: default mode, Global lock, default-branch override for `git.merge`, typed confirmation for `repo.delete`) |
| `events/run-events.ts` | `RunEvent` discriminated union of the 11 types in 03 §2.5 |
| `events/notification-events.ts` | `NotificationEventId`, `notificationEventCatalog` (08 §3 ids + severities) |
| `events/domain-events.ts` | `DomainEvent` WebSocket envelope: `task.updated`, `run.event`, `approval.created`, `notification.created` (03 §2.1) |
| `settings/define.ts` | `defineSetting`, `SettingDefinition`, `Surface` |
| `settings/catalog.ts` | `settingsCatalog` (documented keys only, see Decisions) |
| `status.ts` | `StatusBadge` enum (04 §4 values) |
| `openapi/document.ts` | `buildOpenApiDocument()` |
| `openapi/emit.ts` | CLI: writes `packages/contracts/openapi/openapi.json` |

Every entity schema registers itself with `.meta({ id })` in one `z.registry`, which feeds the OpenAPI components.

### OpenAPI

- `pnpm --filter @diwan/contracts openapi` writes `openapi/openapi.json` (OpenAPI 3.1.0, `components.schemas`, `paths: {}` until DIW-105 adds endpoints). The file is committed so diffs show API changes.
- A test fails when the committed file differs from a fresh build (OpenAPI conformance per docs/16 §5).

### Swift client

- `packages/contracts/swift/` is a SwiftPM package `DiwanAPI` that runs the OpenAPI generator build plugin (types + client, public).
- `packages/contracts/scripts/generate-swift-client.sh` emits the OpenAPI file, copies it into the Swift target and runs `swift build`. `apps/ios` will depend on this package.
- Not run in CI: CI runs on Ubuntu and this task may not touch `.github/**`. Evidence is the local build log.

### Tests (Vitest, next to the code)

| Criterion | Test |
|---|---|
| 1 | `entities.test.ts`: every 04 entity exported and registered; valid samples parse; bad keys, enums, timestamps rejected |
| 1 | `events.test.ts`: 11 run event types, 19 notification event ids with severities, domain event envelope |
| 1 | `actions.test.ts`, `settings.test.ts`: 07 §4 ids and defaults; setting defaults valid for their type; unique keys |
| 2 | `openapi.test.ts`: 3.1.0 document, a component per entity, every `$ref` resolves, no secret fields, committed file up to date |
| 3 | Local `generate-swift-client.sh` log in the PR |

## Decisions

- **Scope levels** (asked, 2026-11-07): `global` · `workspace` · `project` · `agentProfile` · `workItem` · `run`. Glossary words stay as UI labels.
- **Quiet hours default** (asked): 23:00–07:00, as docs/07 and docs/08. The Figma frame (22:00) is a filled-in example.
- **Settings catalog** (asked): only keys whose name and default the docs state: `notifications.quietHours`, `approvals.timeout` (12h), `approvals.onTimeout` (deny), `approvals.remoteChannels.maxRisk` (medium, so high risk stays in Diwan by default), `agents.stallTimeout` (10m, docs/06). Other S09 settings land with their feature tasks. Action modes live in `actionCatalog`, not as settings.
- **Swift client** (asked): SwiftPM package inside contracts.
- **State identifiers**: docs/04 diagrams use labels; code uses snake_case ids (`in_progress`, `awaiting_you`, `rate_limited`, `handed_off`, `auto_approved` …). Added to docs/04.
- **Setting labels**: user-facing text lives in `packages/i18n` (docs/16 §4), so `defineSetting` takes no literal strings; i18n keys are derived (`settings.<key>.label`, `.description`). docs/07 §1 example updated.
- **Secrets in the API**: OpenAPI exposes public views. `Owner` drops `passwordHash`, `totp`, `recoveryCodes`; `Session` drops its refresh token hash; `CodeHostConnection` drops `secretRef`. Full records stay available to the server.
- **Locale**: docs/04 says "per device", so `locale` sits on `Device`.

## Open questions

None yet.

## Next

Implement the modules above, then tests, OpenAPI file, Swift package, docs updates, review pass, PR.
