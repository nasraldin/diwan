# 04 · Domain model

[Workflow automation](diwan/workflow-registry.md) · Reuse effects, approvals and budget records.

[Interaction Engine](diwan/interaction-registry.md) · Reuse session identity and evidence records.

[Infrastructure Engine](diwan/infrastructure-inventory.md) · Preserve scope and provider generations.

[Delivery Engine](diwan/devops-registry.md) · Reuse grants, artifacts and operation receipts.

[Quality Engine](diwan/quality-registry.md) · Reuse authoritative criteria, attempts and receipts.

[Execution environments](diwan/environment-registry.md) · Project 48 views over existing authority, lease and evidence records.

[Project architecture](diwan/projects.md) · Stable tasks link to multiple attempts and repository changes. The beta ER diagram below retains its primary-repository shape.

[Session architecture](diwan/sessions.md) · Keep session and attempt identities distinct.

[Reliability architecture](diwan/reliability-registry.md) · Use shared evidence and one owner per restart boundary.

[Communication architecture](diwan/network-registry.md) · Reference canonical leases, receipts and scoped cursors.

[Extension architecture](diwan/extension-registry.md) · Join tool, package and trust records by scoped identity and revision.

[Canonical AI views](diwan/ai-registry.md) · ADR-0040

[Data ownership and projection contracts](diwan/storage-registry.md) · ADR-0039

[Allocation IDs and resource projections](diwan/resource-registry.md) · ADR-0038

[Identity and trust](diwan/security.md#identity-and-trust) distinguish enrollment, principal, runner, workload, session, attempt and grant. Bind receipts to the policy revision and resource. A trust tier alone carries no authority.

A [mission](diwan/supervision.md#mission-contract) owns versioned goals and bounds. Its plan references logical tasks, each with immutable attempts. Correlate approval, operation, reservation, receipt and evidence by scoped IDs. A revised plan does not reset consumed limits.

[Installation state](diwan/lifecycle.md) separates a template revision, user overrides, mandatory policy, resolved plan and observed runtime. A project keeps its ID across preset and graph changes. Agent identity, authority epoch and style selection have separate lifetimes.

## Target model and compatibility

The [runtime contract](diwan/runtime.md) separates agent identity, profile revision, task, logical run, attempt, grant and lease. One task can have multiple successor runs. Each run can have multiple immutable attempts. Only one epoch can commit a given effect. Map each legacy run to its original attempt without changing external references. A [checkpoint](diwan/transfer.md) belongs to an attempt and references scoped artifacts. A knowledge revision keeps its own ownership and source policy after a run ends.

A [graph projection](diwan/graph.md) references canonical IDs, source revision, scope, verification class and extraction version. Its generation and cursor describe derived state. Replacing the graph must not alter canonical entity IDs, permissions or ownership.

## Beta schema reference

> **Scope:** these fields describe the existing contract baseline and earlier feature schemas. [ADR-0016](adr/0016-community-and-enterprise.md) adds Community collaboration and engineering capabilities; it does not add their entities to the code. The single-owner restriction remains implemented until a reviewed auth/domain migration replaces it. [Future domain work](#6-community-domain-evolution) is separate below.

Entities, their key fields, and the state machines every client renders. Field names here are the canonical code identifiers (`packages/contracts`).

## 1. Entity map

```mermaid
erDiagram
  WORKSPACE ||--o{ PROJECT : contains
  PROJECT ||--|| REPO : "primary repository"
  PROJECT ||--o{ WORK_ITEM : has
  WORK_ITEM ||--o{ WORK_ITEM : "parent of"
  WORK_ITEM }o--o{ WORK_ITEM : "depends on"
  WORK_ITEM ||--o{ RUN : "attempted by"
  WORK_ITEM ||--o{ APPROVAL : "gated by"
  AGENT_PROFILE ||--o{ RUN : executes
  PROVIDER_ACCOUNT ||--o{ RUN : "billed to"
  RUNNER ||--o{ RUN : hosts
  RUN ||--o{ RUN_EVENT : emits
  RUN ||--o{ USAGE_RECORD : records
  POLICY_RULE }o--|| SCOPE : "defined at"
  NOTIFICATION }o--|| WORK_ITEM : "about"
  SKILL }o--o{ AGENT_PROFILE : "used by"
  OWNER ||--o{ DEVICE : "signs in on"
  DEVICE ||--o{ SESSION : "signs in with"
  WORKSPACE ||--o{ CODE_HOST_CONNECTION : "uses"
  WORKSPACE }o--o{ RUNNER : "runs on"
  PROJECT ||--o{ PROJECT_CLONE : "cloned as"
  RUNNER ||--o{ PROJECT_CLONE : "holds"
  PROJECT ||--o{ PROVISIONING_RUN : "provisioned by"
  OWNER ||--o{ ASSISTANT_CONVERSATION : "talks in"
```

## 2. Entities

### Owner
| Field | Type | Notes |
|---|---|---|
| `id` | uuid | Exactly one per server |
| `fullName`, `preferredName` | string | Greetings and notifications use `preferredName` |
| `email` | string | Notifications, recovery |
| `passwordHash` | argon2id | |
| `passkeys[]` | `Passkey` | WebAuthn credentials, public material only: `id`, `name` (“MacBook”, 1–64 characters), `publicKey`, `counter`, `transports[]`, `deviceId?`, `deviceType` (`singleDevice` · `multiDevice` = synced), `backedUp`, `createdAt`, `lastUsedAt?` |
| `totp` | { secretRef, confirmedAt, lastUsedStep? }? | Optional 2FA. The secret is encrypted at rest ([14 §3](14-security-and-privacy.md)); the record holds only a reference. `lastUsedStep` is the last 30 s step a code was accepted for, so no code works twice |
| `twoStepEnabled` | bool | Public view only, derived from `totp` |
| `recoveryCodes[]` | { hash, usedAt? } | Single use; `hash` is HMAC-SHA256 keyed from the server secret key ([14 §3](14-security-and-privacy.md)) |
| `failedAttempts`, `lockCount`, `lockedUntil?` | int, int, timestamp | Failed password, TOTP or recovery-code attempts; consecutive locks since the last success; sign-in locked until then ([14 §3](14-security-and-privacy.md)) |
| `timezone`, `workingHours` | | Default quiet hours |
| `updatePreference` | `needs_me_only` · `balanced` · `everything` | Initial routing preset |
| `createdAt` | timestamp | |
| `locale` | — | Chosen per device, so it is stored on `Device`, not on Owner |

### Device / Session
`Device`: `id`, `name`, `platform` (macos · ios · web · cli), `locale` (`en` · `ar`), `lastSeenAt`, `revokedAt?`, `createdAt`, `confirmedAt?` (when its first sign-in completed). `DeviceRecord` adds `keyHash` (SHA-256 of the device key).

`Session`: `id`, `deviceId`, `createdAt`, `lastActiveAt` (last request; the idle lock counts from here), `authenticatedAt` (last sign-in or passkey unlock; step-up counts from here), `expiresAt` (30 days after the last refresh), `idleLockMinutes`. `SessionRecord` adds `accessTokenHash`, `accessExpiresAt`, `refreshTokenHash` (the rotating refresh token), `previousRefreshTokenHash?` (the token it replaced, accepted once within the refresh grace), `refreshedAt` and `revokedAt?`. Token hashes are SHA-256. See [03 §2.1a](03-architecture.md).

### SetupChecklist
`workspaceId`, `items[]` ({ id: C1…C6, state: pending · active · done · skipped · locked, completedAt? }).

### CodeHostConnection
| Field | Type | Notes |
|---|---|---|
| `id`, `kind` | `github` · `gitlab` · `local` | |
| `baseUrl` | string? | gitlab.com or self-hosted URL; api.github.com; null for `local` (and only then) |
| `account` | string | Installation/user/group the connection acts for |
| `scopes` | string[] | Granted permissions |
| `secretRef` | string | Encrypted token / app key reference (server-side) |
| `state` | `connected` · `error` · `revoked` | |

Workspace defaults (`WorkspaceCodeHostDefaults`): `workspaceId`, `defaultHostId`, `defaultOwner` (user/org/group), `defaultVisibility` (`private` · `internal` · `public`), `defaultBranch`.

### Workspace
| Field | Type | Notes |
|---|---|---|
| `id` | uuid | |
| `name` | string | "Work", "Home"; 1–40 characters, safe as a folder name (`WorkspaceName`), unique ignoring case (each workspace has its folder `~/Diwan/<Workspace>`) |
| `color`, `icon` | token, icon name | Sidebar identity: a `tile/*` token (`WorkspaceColor`: `tile/indigo`, `tile/green`, `tile/orange`, `tile/red`, `tile/teal`, `tile/blue`, `tile/gray`) and an icon of the first-run picker (`WorkspaceIcon`: `Home`, `Board`, `Folder`, `Rocket`, `Sparkle`, `Terminal`). The entity carries the same rules as the create request; both lists grow ([§5](#5-code-identifiers-packagescontracts)) |
| `defaultPresetId` | id | Supervised / Balanced / Autopilot |
| `archivedAt` | timestamp? | |

### Project
| Field | Type | Notes |
|---|---|---|
| `id`, `workspaceId` | uuid | |
| `key` | string(2–5) | Prefix for item IDs: `AJR` → `AJR-142` |
| `name`, `color` | | |
| `source` | `created` · `imported` · `local` | How the project started |
| `repo` | { hostId, fullName, url?, defaultBranch, visibility: private · internal · public } | Primary repository (`hostId` = local for local-only, whose `url` is null) |
| `context` | { summary, stack[], commands{install?, build?, test?, lint?, run?}, environments[], sensitivePaths[], rules } | Written to AGENTS.md/CLAUDE.md |
| `machines[]` | runnerId | Allowed machines (default: workspace machines) |
| `provisioning` | { state, lastRunId? } | `pending` · `running` · `ready` · `failed` |
| `defaultAgents` | map role → profileId | |
| `wipLimits` | map column → int | |
| `budget` | { daily?, monthly? } USD | Null: no limit |
| `state` | `active` · `paused` · `archived` | |

### WorkItem
| Field | Type | Notes |
|---|---|---|
| `id`, `projectId`, `key` | | `key` = `AJR-142` |
| `type` | `epic` · `story` · `task` · `bug` | |
| `title`, `description` | text | Markdown |
| `acceptanceCriteria[]` | { id, text, evidence? } | Evidence = link to test/log/screenshot |
| `labels[]` | string | Used by policies (e.g. `security`, `docs`) |
| `priority` | `P0`…`P3` | |
| `size` | `S` · `M` · `L` | `L` must be split before Ready |
| `parentId`, `dependsOn[]` | | |
| `column` | see §3.1 | Board position |
| `assignedProfileId` | id? | Optional pin to an agent profile |
| `branch`, `prNumber` | string?, int? | Set once a run has a branch and a pull request |
| `flags` | { blocked, needsYou, failed } | Derived, see §4 |
| `cost` | USD | Sum of runs |

### AgentProfile
| Field | Type | Notes |
|---|---|---|
| `id`, `name` | | "Builder", "Reviewer", custom names allowed |
| `role` | `planner` · `builder` · `reviewer` · `security` · `architect` · `qa` · `docs` · `manager` · `assistant` | |
| `instructions` | markdown | System prompt fragment |
| `skills[]` | skill ids | |
| `providerChain[]` | providerAccountId ordered | Fallback order |
| `allowedTools`, `deniedCommands` | | Compiled into runner rules |
| `maxConcurrentRuns` | int | |
| `budget` | USD/day? | Null: no limit |
| `scope` | global · workspace · project | Where it's available |

### ProviderAccount
| Field | Type | Notes |
|---|---|---|
| `id`, `provider` | `claude` · `codex` · `gemini` · `opencode` · … | |
| `kind` | `subscription` · `apiKey` · `localCli` | `localCli` = implicit account from a signed-in CLI on a runner |
| `label` | "Claude Max (personal)" | |
| `state` | see §3.4 | |
| `resetAt` | timestamp? | When Cooling ends |
| `limits` | `LimitEstimate[]` { window, limit, unit: tokens · requests · usd, confidence 0–1 } | Learned window/limit estimates |
| `secretRef` | string | Points to runner keychain, never the secret. For `localCli`: `localCli:<runnerId>/<tool>`, naming the CLI's own sign-in on that machine |
| `runnerId` | id? | The machine whose signed-in CLI this is; set only for `localCli` |

### Runner (machine)
`id`, `name` ("MacBook"), `os` (`macos` · `linux` · `windows`), `homeFolder` (default `~/Diwan`), `tools[]`, `adapters[]` (with versions), `maxConcurrency`, `workspaces[]`, `state` (`online` · `offline` · `draining`), `lastHeartbeatAt?`. The server also keeps the runner's Ed25519 public key, its runner version and `revokedAt` ([ADR-0015](adr/0015-runner-identity-and-channel.md)); revoked runners are not listed.

`RunnerTool` is one row of the machine scan (S14 C1): `name` (`claude-code` · `codex` · `opencode` · `gemini-cli` · `git` · `gh` · `glab` · `node` · `pnpm` · `python` · `dotnet` · `swift`; a list that grows), `kind` (`agent` · `git` · `helper` · `runtime`), `version` (null when missing), `signedIn` (true only for a signed-in agent CLI) and `status`: `signed_in` · `signed_out` (an installed agent CLI) · `ready` (any other installed tool) · `outdated` (Git before 2.41) · `missing`.

### ProjectClone
`projectId`, `runnerId`, `path` (`<home>/<Workspace>/<project>`), `headSha?`, `state` (`cloning` · `ready` · `dirty` · `error`), `lastSyncedAt?`. `dirty` = the owner has local changes; Diwan will not fast-forward it.

### ProvisioningRun
`id`, `projectId`, `plan[]` (step ids P1–P11 with text), `steps[]` ({ id, state: pending · running · done · failed · skipped, error?, startedAt?, endedAt? }), `createdRepo?`.

### AssistantConversation / AssistantMessage
Conversation: `id`, `title`, `context` (workspace/project/task), `pinned`, `createdAt`. Message: `id`, `conversationId`, `role` (user · assistant · tool), `content`, `cards[]` (task, approval, confirmation, usage), `sources[]` (typed: a work item, a run, a file in a project by its repository path, or an https page), `answeredBy` ({ providerAccountId, model, tier: quick · deep · basic }), `usage`, `createdAt`.

### Run
| Field | Type | Notes |
|---|---|---|
| `id`, `workItemId`, `profileId`, `providerAccountId`, `runnerId` | | `workItemId` and `profileId` are null for a run started on a local folder (DIW-113, before the board) |
| `adapter` | string | The AgentAdapter id (`claude-code`) |
| `taskKey`, `title` | `WorkItemKey`, string(1–200) | The work item's key and title; a run on a folder has its own (`RUN-12`) |
| `branch` | string | `diwan/<taskKey>-<slug>` |
| `folder` | path? | The local folder of a run on a folder |
| `stage` | `plan` · `implement` · `review` · `qa` · `fix` | |
| `state` | see §3.2 | |
| `activity` | string | Latest plain-language summary ("Writing tests for refund rules") |
| `criteriaProgress` | { met, total } | |
| `startedAt`, `endedAt`, `durationMs` | timestamp?, timestamp?, int? | |
| `usage` | { inputTokens, outputTokens, cacheTokens, costUsd?, exact: bool, capped: bool } | `costUsd` null when any of the run's usage has no known price; `exact` false when any is an estimate; `capped` when a sum stopped at 2^53 − 1 ([06 §7](06-agents-and-providers.md)) |
| `handoffFrom` | runId? | Previous run this continues |
| `checkpointSha` | string? | |
| `pauseReason` | `requested` · `runner_stopping` · `outbox_full` · `rate_limited` · `machine_lost` · `machine_revoked`? | Why a paused run is paused; null otherwise (§3.2) |

### RunEvent
Append-only: `runId`, `seq`, `type` (see [03 §2.5](03-architecture.md)), `payload`, `at`.

### Approval
`id`, `workItemId?`, `runId?`, `action` (catalog id), `context` (branch?, paths (repository paths), diff stats?, cost?), `risk` (`low` · `medium` · `high`), `policyRuleId?` (null when the catalog default applied), `lockedAt?`, `state` (§3.3), `decidedBy?` ({ deviceId?, channel }), `decidedAt?`, `note?`, `expiresAt?`.

### PolicyRule
`id`, `scope` ({ level, refId }), `action`, `conditions` (branch, paths, labels, diffLines, filesChanged, costUsd, provider, profile, timeWindow, risk; [07 §5](07-settings-and-policies.md#5-rules-with-conditions)), `mode`, `requireReview[]` (roles that must pass review first, default none), `perTaskUsd?` (per-task limit for `budget.exceed`), `locked: bool`, `version`, `createdBy` (`user` · `approval:allowAlways` · `approval:proposal`, set by the server from who asked, never by the proposal), `createdAt`. These carry the per-rule options of the [07 §5](07-settings-and-policies.md) config.

### Setting
`key` (schema id), `scope`, `value`, `locked`, `version`. The key must be in the settings catalog, the value must match that setting's type and the scope must be one it allows. Effective value resolved per [07](07-settings-and-policies.md).

### Notification
`id`, `event` (catalog id), `severity` (`critical` · `needs_you` · `update` · `info`), `title`, `body` (each `{ en, ar }`, so every device shows its own language), `workItemId?`, `deviceId?` (the device it is about, on auth notifications), `threadKey` (group per task), `actions[]` ({ id, labelKey }), `readAt?`, `deliveries[]` ({ channel, state: pending · sent · delivered · failed, at, error? }). `severity` must be one the event carries in [08 §3](08-notifications.md). *Planned ([21 §11](21-languages-and-text.md)): `title`/`body` become `{ messageKey, params }`, rendered per device and per channel (each channel gets a `language`), so custom text and added languages reach notifications.*

### Skill
`id`, `name`, `description`, `content` ({ markdown, files[] of { path, content } }), `scope`, `targets` (which adapters), `version`.

### UsageRecord
`runId`, `providerAccountId`, `at`, `tokens` (`inputTokens`, `outputTokens`, `cacheTokens`), `costUsd?` (null: no known price), `exact`. One per `usage` run event (the server keys it by the event's `runId` and `seq`); the Usage view sums them by the owner's day and by account (`UsageSummary`, DIW-114).

## 3. State machines

### 3.1 WorkItem column

```mermaid
stateDiagram-v2
  [*] --> Backlog
  Backlog --> Ready: Definition of Ready met
  Ready --> InProgress: dispatcher starts run
  InProgress --> Review: PR opened
  Review --> InProgress: changes requested
  Review --> QA: review passed
  QA --> InProgress: criteria/CI failed
  QA --> AwaitingYou: gate = ask
  QA --> Done: gate = auto/notify (merged)
  AwaitingYou --> Done: approved & merged
  AwaitingYou --> InProgress: denied with note
  Done --> [*]
```

### 3.2 Run state

Transitions are implemented (`apps/server/src/runs/projection.ts` and the run routes) unless labelled planned. The [run lifecycle diagram](architecture/lifecycles.md#run) lists the rule behind each transition.

```mermaid
stateDiagram-v2
  [*] --> Queued: dispatcher (planned)
  [*] --> Starting: owner starts or resumes
  Queued --> Running
  Starting --> Running
  Starting --> Failed: machine refused or unreachable
  Running --> Waiting: question (approval planned)
  Waiting --> Running: progress
  Running --> Paused: owner / runner stopping / outbox full / machine lost or removed
  Running --> RateLimited: provider limit
  RateLimited --> Paused: machine pauses it
  RateLimited --> HandedOff: fallback run started (planned, DIW-213)
  Paused --> HandedOff: resume, a new run continues it
  Failed --> HandedOff: retry, a new run continues it
  Paused --> Cancelled: stop
  Running --> Succeeded
  Running --> Failed
  Running --> Cancelled
  HandedOff --> [*]
  Succeeded --> [*]
  Failed --> [*]
  Cancelled --> [*]
```

A run never goes back to Running after Paused: resume and retry start a **new** run on the same branch from the old run's checkpoint (`handoffFrom`), and the old one ends as HandedOff. Answering a question needs an API route that does not exist yet: the runner channel supports `run.send`, but no client can call it (DIW-216).

A paused run records why (`pauseReason`): the owner (`requested`), its runner shutting down (`runner_stopping`), the outbox cap (`outbox_full`), a provider limit (`rate_limited`), its machine coming back without it (`machine_lost`) or being removed (`machine_revoked`). A machine pausing at a provider limit pauses the run with `rate_limited` (its banner gives the reset time when the provider said). It can be resumed once its machine has sent its last event (or holds nothing of it), except on a removed machine, where it can only be stopped ([03 §2.1 Runs](03-architecture.md)).

### 3.3 Approval

`Pending → Approved | Denied | Expired → (timeout behaviour: Denied | AutoApproved | Escalated → Pending)`

### 3.4 Provider account

`Active ⇄ Cooling (until resetAt) · Active → Exhausted (monthly cap) · any → Disabled (user) · any → Error (auth failed) → Active (fixed)`

## 4. UI status mapping (single source for every client)

The **Status Badge** has 7 values. Every client maps work items and runs to them with this exact table:

| Badge | Work item when… | Run when… |
|---|---|---|
| **Needs you** | has a Pending approval **or** an unanswered question **or** column = Awaiting You | state = Waiting |
| **Failed** | last run Failed and no new run queued **or** retries exhausted | state = Failed |
| **Running** | column ∈ In Progress, QA and a run is Running/Starting | Starting, Running |
| **In review** | column = Review | stage = review and Running |
| **Paused** | project paused **or** run Paused **or** waiting on Cooling with fallback Off | Paused, RateLimited |
| **Queued** | column = Ready **or** In Progress with no active run | Queued |
| **Done** | column = Done | Succeeded, HandedOff |

Priority when several apply: **Needs you > Failed > Running > In review > Paused > Queued > Done.**

Backlog items show no badge.

## 5. Code identifiers (`packages/contracts`)

The diagrams above use labels. Code uses these identifiers, exactly:

| Concept | Identifiers |
|---|---|
| Board column (§3.1) | `backlog` · `ready` · `in_progress` · `review` · `qa` · `awaiting_you` · `done` |
| Run state (§3.2) | `queued` · `starting` · `running` · `waiting` · `paused` · `rate_limited` · `handed_off` · `succeeded` · `failed` · `cancelled` |
| Approval state (§3.3) | `pending` · `approved` · `denied` · `expired` · `auto_approved` · `escalated` |
| Provider account state (§3.4) | `active` · `cooling` · `exhausted` · `disabled` · `error` |
| Status Badge (§4), priority order | `needs_you` · `failed` · `running` · `in_review` · `paused` · `queued` · `done` |
| Scope level ([07 §2](07-settings-and-policies.md)) | `global` · `workspace` · `project` · `agentProfile` · `workItem` · `run` |

Conventions:

- A field marked `?` above is **nullable**. The server always sends it (`null` when unset). A client may leave it out of a request, which means `null`; Swift's encoder drops nil keys, so this keeps it working.
- Timestamps are ISO 8601 strings with an offset, with or without fractional seconds. ids are UUIDs; money is USD; time zones are IANA names (`Asia/Dubai`).
- URLs in the API are `http`/`https` only, because clients render them as links.
- **Unknown fields.** A request body with a key its schema does not know is refused (400 `bad_request`, issue `unrecognized_keys`), never dropped: a misspelt optional field would otherwise become its default without a word. Request bodies are therefore closed in OpenAPI (`additionalProperties: false`); a client sends only fields the server it talks to knows. Everything the server sends stays open, so an older client skips fields added later. The runner channel stays tolerant, because a machine can run a newer runner than the server.
- **Lists that grow** (`Provider`, `Channel`, `ActionId`, `NotificationEventId`, `RunnerToolName`, `ApiErrorCode`, `WorkspaceColor`, `WorkspaceIcon`) are validated strictly by the server but published in OpenAPI as strings with their known values, so an older app keeps working when one is added. Clients must handle unknown values. Other lists (states, modes, roles) are closed enums.
- **Event unions** (`RunEvent`, `DomainEvent`, `EventStreamFrame`, `AssistantSource`) carry an OpenAPI `discriminator`, so generated clients get one named case per variant (`RunEventRateLimited` → Swift `.rateLimited`).
- **Validation messages are i18n keys** (`ValidationMessage`, e.g. `validation.clockTime`), never English text. Their English and Arabic text lives in `packages/i18n`; clients pick the key with `validationMessageKey(issue)` ([13 §4](13-tech-stack.md)).
- Working hours and policy time windows share one shape, `WeeklyWindow`; token counts share `TokenUsage` and `RunUsage`.
- **Public views.** The API never returns secret material. `Owner` leaves out `passwordHash`, `totp`, `recoveryCodes` and the lock state (`failedAttempts`, `lockCount`, `lockedUntil`); `Device` leaves out `keyHash`; `Session` leaves out the token hashes, `accessExpiresAt`, `refreshedAt` and `revokedAt`; `CodeHostConnection` and `ProviderAccount` leave out `secretRef`. The server uses the full records (`OwnerRecord`, `DeviceRecord`, `SessionRecord`, `CodeHostConnectionRecord`, `ProviderAccountRecord`).
- The OpenAPI document is `packages/contracts/openapi/openapi.json` (OpenAPI 3.1, one component per schema, and a path per route in `apiRoutes`, [03 §2.1](03-architecture.md)). Regenerate it with `pnpm --filter @diwan/contracts openapi`; a test fails when it is out of date. The Swift client (`packages/contracts/swift`, product `AppAPI`) is built from it with `pnpm --filter @diwan/contracts swift`, and CI builds and tests it (job `swift client`) on every pull request that changes `packages/contracts`. Apps create the client with `Configuration.diwan`, which reads timestamps with or without milliseconds.

## 6. Community domain evolution

The expanded product needs models for membership and human roles, participating nodes and project authority, code indexes/graphs, database connections, test cases/executions, delivery environments, external record mappings/conflicts, documents/artifacts and extension compatibility. Their requirements live in the [platform documents](02-product-requirements.md#217-community-platform-expansion).

Do not add speculative fields to `Owner`, treat an `AgentProfile` as a user role, or turn `Runner` into an authority node. Each implementation must define ownership, identifiers, state transitions, permissions, event versions, retention and export before adding contracts or migrations. Migrate existing owner/device sessions explicitly; do not silently convert them into team-wide permissions.

Enterprise modules may add organisational policy and reporting records through public contracts. Community records must remain readable and exportable when those modules are absent. The edition is not a field that bypasses project authorisation.

## Approved platform entity boundaries

| Planned concept | Responsibility |
|---|---|
| Node / membership / project authority | Independent installation, authenticated human scope and one shared coordinator |
| Assignment / execution grant | Versioned work attempt, lease/fence/epoch and exact permitted action inputs |
| Execution environment / workspace / device | Managed runtime, persistent/source checkout identity and reserved test device |
| Artifact / evidence | Immutable content digest and revision/run/environment-bound proof |
| Test plan / case / execution | Requirements, expected results and independent manual/automated outcomes |
| Delivery environment / target / connection / binding / release | Logical stage, actual infrastructure, access route, component mapping and immutable delivery record |
| Graph snapshot / edge / knowledge result | Exact revision/configuration, verified/inferred relationship and permission-aware retrieval |
| External link / sync cursor / migration report | Stable provider identity, field authority/common baseline and reconciled cutover |

These are target boundaries, not exported schemas already present. Existing WorkItem/BoardColumn/RunState remain current. Business status must not be inferred solely from a run exiting successfully. Schemas and additive migrations belong to [the mapped implementation tasks](15-roadmap-and-tasks.md#approved-platform-implementation-backlog).
