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
```

## 2. Entities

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
| `repos[]` | Repo | GitHub owner/name, default branch, CI provider |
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
| `role` | `planner` · `builder` · `reviewer` · `security` · `architect` · `qa` · `docs` · `manager` | |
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
| `kind` | `subscription` · `apiKey` | Decides exact vs estimated credits |
| `label` | "Claude Max (personal)" | |
| `state` | see §3.4 | |
| `resetAt` | timestamp? | When Cooling ends |
| `limits` | learned window/limit estimates | |
| `secretRef` | string | Points to runner keychain, never the secret |

### Runner
`id`, `name` ("MacBook"), `os`, `adapters[]` (with versions), `maxConcurrency`, `reposAvailable[]`, `state` (`online` · `offline` · `draining`), `lastHeartbeatAt`.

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
