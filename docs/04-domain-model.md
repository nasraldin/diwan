# 04 · Domain model

Entities, their key fields, and the state machines every client renders. Field names here are the canonical code identifiers (`packages/contracts`).

## 1. Entity map

```mermaid
erDiagram
  WORKSPACE ||--o{ PROJECT : contains
  PROJECT ||--o{ REPO : links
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
| `passkeys[]` | WebAuthn credentials | |
| `totp` | secret? | Optional 2FA |
| `recoveryCodes[]` | hashed | Single use |
| `timezone`, `workingHours` | | Default quiet hours |
| `updatePreference` | `needs_me_only` · `balanced` · `everything` | Initial routing preset |
| `locale` | per device | `en` · `ar` |

### Device / Session
`Device`: `id`, `name`, `platform` (macos · ios · web · cli), `lastSeenAt`, `revokedAt`. `Session`: `deviceId`, rotating refresh token, `expiresAt`, `idleLockMinutes`.

### SetupChecklist
`workspaceId`, `items[]` ({ id: C1…C6, state: pending · active · done · skipped · locked, completedAt }).

### CodeHostConnection
| Field | Type | Notes |
|---|---|---|
| `id`, `kind` | `github` · `gitlab` · `local` | |
| `baseUrl` | string | gitlab.com or self-hosted URL; api.github.com |
| `account` | string | Installation/user/group the connection acts for |
| `scopes` | string[] | Granted permissions |
| `secretRef` | string | Encrypted token / app key reference (server-side) |
| `state` | `connected` · `error` · `revoked` | |

Workspace defaults: `defaultHostId`, `defaultOwner` (user/org/group), `defaultVisibility`, `defaultBranch`.

### Workspace
| Field | Type | Notes |
|---|---|---|
| `id` | uuid | |
| `name` | string | "Work", "Home" |
| `color`, `icon` | token, icon name | Sidebar identity |
| `defaultPresetId` | id | Supervised / Balanced / Autopilot |
| `archivedAt` | timestamp? | |

### Project
| Field | Type | Notes |
|---|---|---|
| `id`, `workspaceId` | uuid | |
| `key` | string(2–5) | Prefix for item IDs: `AJR` → `AJR-142` |
| `name`, `color` | | |
| `source` | `created` · `imported` · `local` | How the project started |
| `repo` | { hostId, fullName, url, defaultBranch, visibility } | Primary repository (`hostId` = local for local-only) |
| `context` | { summary, stack[], commands{install,build,test,lint,run}, environments[], sensitivePaths[], rules } | Written to AGENTS.md/CLAUDE.md |
| `machines[]` | runnerId | Allowed machines (default: workspace machines) |
| `provisioning` | { state, lastRunId } | `pending` · `running` · `ready` · `failed` |
| `defaultAgents` | map role → profileId | |
| `wipLimits` | map column → int | |
| `budget` | { daily, monthly } USD | |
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
| `branch`, `prNumber` | | |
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
| `budget` | USD/day | |
| `scope` | global · workspace · project | Where it's available |

### ProviderAccount
| Field | Type | Notes |
|---|---|---|
| `id`, `provider` | `claude` · `codex` · `gemini` · `opencode` · … | |
| `kind` | `subscription` · `apiKey` · `localCli` | `localCli` = implicit account from a signed-in CLI on a runner |
| `label` | "Claude Max (personal)" | |
| `state` | see §3.4 | |
| `resetAt` | timestamp? | When Cooling ends |
| `limits` | learned window/limit estimates | |
| `secretRef` | string | Points to runner keychain, never the secret |

### Runner (machine)
`id`, `name` ("MacBook"), `os`, `homeFolder` (default `~/Diwan`), `tools[]` (name, version, signedIn), `adapters[]` (with versions), `maxConcurrency`, `workspaces[]`, `state` (`online` · `offline` · `draining`), `lastHeartbeatAt`.

### ProjectClone
`projectId`, `runnerId`, `path` (`<home>/<Workspace>/<project>`), `headSha`, `state` (`cloning` · `ready` · `dirty` · `error`), `lastSyncedAt`. `dirty` = the owner has local changes; Diwan will not fast-forward it.

### ProvisioningRun
`id`, `projectId`, `plan[]` (step ids P1–P11 with text), `steps[]` ({ id, state: pending · running · done · failed · skipped, error?, startedAt, endedAt }), `createdRepo?`.

### AssistantConversation / AssistantMessage
Conversation: `id`, `title`, `context` (workspace/project/task), `pinned`, `createdAt`. Message: `role` (user · assistant · tool), `content`, `cards[]` (task, approval, confirmation, usage), `sources[]`, `answeredBy` ({ providerAccountId, model, tier: quick · deep · basic }), `usage`.

### Run
| Field | Type | Notes |
|---|---|---|
| `id`, `workItemId`, `profileId`, `providerAccountId`, `runnerId` | | |
| `stage` | `plan` · `implement` · `review` · `qa` · `fix` | |
| `state` | see §3.2 | |
| `activity` | string | Latest plain-language summary ("Writing tests for refund rules") |
| `criteriaProgress` | { met, total } | |
| `startedAt`, `endedAt`, `durationMs` | | |
| `usage` | { inputTokens, outputTokens, cacheTokens, costUsd, exact: bool } | |
| `handoffFrom` | runId? | Previous run this continues |
| `checkpointSha` | string | |

### RunEvent
Append-only: `runId`, `seq`, `type` (see [03 §2.5](03-architecture.md)), `payload`, `at`.

### Approval
`id`, `workItemId?`, `runId?`, `action` (catalog id), `context` (branch, paths, diff stats, cost), `risk` (`low` · `medium` · `high`), `policyRuleId`, `lockedAt?`, `state` (§3.3), `decidedBy` (device id/channel), `decidedAt`, `note`, `expiresAt`.

### PolicyRule
`id`, `scope` ({ level, refId }), `action`, `conditions` (paths, labels, branch, diffLines, costUsd, timeWindow), `mode`, `locked: bool`, `version`, `createdBy` (`user` · `approval:allowAlways`), `createdAt`.

### Setting
`key` (schema id), `scope`, `value`, `locked`, `version`. Effective value resolved per [07](07-settings-and-policies.md).

### Notification
`id`, `event` (catalog id), `severity` (`critical` · `needs_you` · `update` · `info`), `title`, `body` (per locale), `workItemId?`, `threadKey` (group per task), `actions[]`, `readAt`, `deliveries[]` ({ channel, state, at, error }).

### Skill
`id`, `name`, `description`, `content` (markdown + files), `scope`, `targets` (which adapters), `version`.

### UsageRecord
`runId`, `providerAccountId`, `at`, `tokens` (in/out/cache), `costUsd`, `exact`.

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

```mermaid
stateDiagram-v2
  [*] --> Queued
  Queued --> Starting
  Starting --> Running
  Running --> Waiting: question / approval
  Waiting --> Running: answered
  Running --> Paused: user / policy / runner offline
  Paused --> Running: resume
  Running --> RateLimited: provider limit
  RateLimited --> HandedOff: fallback run started
  RateLimited --> Running: reset reached (same provider)
  Running --> Succeeded
  Running --> Failed
  Running --> Cancelled
  HandedOff --> [*]
  Succeeded --> [*]
  Failed --> [*]
  Cancelled --> [*]
```

### 3.3 Approval

`Pending → Approved | Denied | Expired → (timeout behaviour: Denied | AutoApproved | Escalated→Pending)`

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
