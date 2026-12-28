# Data

**[Supervision target](../diwan/controls.md#reserve-before-dispatch).** Keep the ledger, mission revision and dispatch intent consistent at one authority. Graph projections cannot allocate funds.

> The PostgreSQL tables that exist today, from `apps/server/src/db/schema.ts` and migrations `0000`–`0006` in `apps/server/drizzle`, and in the Go node from migrations `0000`–`0010` in `node/internal/store/migrations` (DIW-955: the same `0000`–`0006`, plus `roles`, `users` and `memberships` in `0007`, and its own `schema_migrations`; DIW-956: `devices.user_id`, `user_credentials`, `sign_in_attempts` and `invitations` in `0008`; DIW-957: `passkeys.user_id`, `recovery_codes.user_id` and two-step sign-in in `user_credentials` in `0010`; the TypeScript server does not have them). The full target model, including projects, work items and approvals, is [04](../04-domain-model.md#1-entity-map); this diagram shows only what is built. Solid lines are foreign keys; dotted lines are references the database does not enforce.

```mermaid
erDiagram
  owner {
    smallint id PK "always 1: one owner per server"
    uuid owner_id
    text email
    uuid totp_secret_ref FK
    uuid totp_pending_secret_ref FK
  }
  secrets {
    uuid id PK
    text purpose "totp, totp_pending, code_host"
    text key_id "which server key encrypted it"
    bytea ciphertext "AES-256-GCM"
  }
  recovery_codes {
    uuid id PK
    text hash "HMAC-SHA256"
    uuid user_id FK "Go node, 0010; required"
  }
  devices {
    uuid id PK
    text platform
    text key_hash
    uuid user_id FK "Go node, 0008; required"
  }
  sessions {
    uuid id PK
    uuid device_id FK
  }
  passkeys {
    text id PK
    uuid device_id FK "set null on delete"
    uuid user_id FK "Go node, 0010; required"
  }
  webauthn_challenges {
    uuid id PK
    uuid session_id FK
  }
  runners {
    uuid id PK
    text public_key "Ed25519"
  }
  runner_enrollments {
    uuid id PK
    uuid device_id FK
    uuid runner_id FK
  }
  provider_accounts {
    uuid id PK
    uuid runner_id FK
    text tool "claude-code, codex"
  }
  runner_runs {
    uuid run_id PK
    uuid runner_id FK
  }
  runs {
    uuid id PK
    integer number "RUN-number key"
    uuid runner_id FK
    uuid provider_account_id
    uuid handoff_from
    text state
    text pause_reason
    integer last_event_seq
    boolean machine_done
  }
  usage_records {
    uuid run_id PK, FK "with seq"
    integer seq PK "the usage event's run seq"
    uuid provider_account_id
    bigint cost_micro_usd "null when no known price"
    boolean exact
  }
  limit_events {
    uuid run_id PK, FK "with seq"
    integer seq PK "the rate_limited event's run seq"
    uuid provider_account_id
    timestamptz reset_at "null unless the provider said"
  }
  workspaces {
    uuid id PK
    text name "unique ignoring case"
  }
  events {
    bigint seq PK "gap-free, one log"
    text type
    jsonb payload
    uuid run_id
    integer run_seq "unique with run_id"
  }
  event_log_head {
    smallint id PK "always 1"
    bigint seq
  }
  roles {
    text id PK "owner, admin, member, viewer"
  }
  users {
    uuid id PK
    text email "unique ignoring case"
    text role FK
    timestamptz removed_at
  }
  step_results {
    text key PK "a step invocation's idempotency key"
    text step
    bytea result
    timestamptz created_at
  }
  memberships {
    uuid id PK
    uuid user_id FK
    uuid workspace_id FK "or project_id"
    uuid project_id "or workspace_id"
    uuid granted_by FK
    timestamptz revoked_at
  }
  user_credentials {
    uuid user_id PK "and FK"
    text password_hash "argon2id"
    integer failed_attempts
    timestamptz locked_until
    uuid totp_secret_ref FK "0010"
    uuid totp_pending_secret_ref FK "0010"
  }
  sign_in_attempts {
    text address_hash PK "SHA-256 of the address"
    integer failed_attempts
    integer lock_count
    timestamptz locked_until
    timestamptz last_failed_at "indexed"
  }
  invitations {
    uuid id PK
    text email "one open per address"
    text role FK
    uuid invited_by FK
    text token_hash "SHA-256, used once"
    timestamptz expires_at
    uuid accepted_by FK
  }
  schema_migrations {
    integer version PK "the Go node's migrations"
    text name
    text checksum "SHA-256 of the file"
  }

  secrets ||--o| owner : "TOTP secret"
  devices ||--o{ sessions : "signs in with"
  devices |o--o{ passkeys : "created on"
  sessions ||--o{ webauthn_challenges : "unlock"
  devices |o--o{ runner_enrollments : "created by"
  runners |o--o{ runner_enrollments : "enrolled through"
  runners ||--o{ provider_accounts : "has signed-in CLIs"
  runners ||--o{ runner_runs : "was sent"
  runners ||--o{ runs : "hosts"
  provider_accounts |o..o{ runs : "billed to"
  runs |o..o{ runs : "continues (handoff_from)"
  runs ||..o{ events : "run.event rows"
  runner_runs |o..|| runs : "same run id"
  runs ||--o{ usage_records : "one per usage event"
  runs ||--o{ limit_events : "one per rate_limited event"
  provider_accounts ||..o{ usage_records : "used by"
  provider_accounts ||..o{ limit_events : "limit reached on"
  roles ||--o{ users : "held by"
  users ||--o{ memberships : "has access through"
  workspaces ||--o{ memberships : "granted to"
  users ||--o{ memberships : "granted"
  users |o--o{ devices : "owns"
  users ||--o| user_credentials : "signs in with"
  users ||--o{ passkeys : "signs in with"
  users ||--o{ recovery_codes : "recovers with"
  secrets ||--o| user_credentials : "TOTP secret"
  roles ||--o{ invitations : "offered"
  users ||--o{ invitations : "invited"
  users |o--o| invitations : "accepted"
```

## Notes

- **The event log is the source of change.** Every state change the server publishes is one `events` row, with a gap-free `seq` handed out under the `event_log_head` lock, so clients replay in order. A run event also carries its own `(run_id, run_seq)`, unique, so a runner's replay after a reconnect is stored once ([03 §4](../03-architecture.md#4-data--storage)). The Go node appends the same way (`node/internal/events`, DIW-959) and notifies the channel `events_appended` when an append commits (the TypeScript server's channel carries the product's name); every copy of the node listens on it, so a stream on any copy sees an event whichever copy wrote it.
- **`runs` is a projection** of its run events, updated by `applyRunEvent` in the same transaction ([lifecycles](lifecycles.md#run)).
- **Secrets are encrypted at rest** with AES-256-GCM under the server secret key, which never enters the database ([14 §3](../14-security-and-privacy.md)). Runner and provider keys never reach the server: they stay in each machine's keychain.
- **`usage_records` and `limit_events` are projections too** (DIW-114): one row per `usage` and per `rate_limited` run event, written in the transaction that stores the event and deleted with their run. The Usage view sums them by day and account ([S08](../screens/S08-usage.md#implementation-diw-114--today-by-account)).
- `runs.work_item_id` and `runs.profile_id` exist for planned work items and agent profiles; no table backs them yet.
- `owner` and `event_log_head` hold exactly one row, enforced by a check. Team accounts (FR-64) need a reviewed auth migration ([04](../04-domain-model.md)).
- **People and access (Go node, `0007`).** `users` holds one role each from `roles` (the four of [ADR-0032](../adr/0032-member-roles.md); a table, so Enterprise can add rows). Triggers keep an Owner: the first account is an Owner, and the last Owner who has not been removed can be neither removed, deleted nor given another role, even when no one else is left. Every change to `users` takes a transaction lock first and the check locks the Owner rows, so two transactions that each take away a different Owner cannot both succeed: under READ COMMITTED the second is refused by the rule, under REPEATABLE READ and SERIALIZABLE with a serialisation failure. Two first accounts made at once as Owners are both kept (ADR-0032 allows several Owners; one first account is the single-use setup code's rule, DIW-956). `memberships` grants one workspace or one project, never both (a check); at most one is in force per person and scope (partial unique indexes). `project_id` has no foreign key until projects have a table. The single-owner tables keep their meaning until sign-in is ported (DIW-956).
- **People who are not the first account (Go node, `0008`; DIW-956).** Every device belongs to one person (`devices.user_id`, required). `0008` makes an installation's one owner a row of `users` too and gives it every device made before; a device with no owner to give it to stops the migration. Removing a person revokes their devices and ends their sessions; a device signs in only for its own person. An invited person's password and failed-attempt lock are in `user_credentials`, as the first account's are in `owner`. An address with no active account (unknown, or its person removed) has the same lock in `sign_in_attempts`, keyed by the SHA-256 of the lower-cased, trimmed address (the address is never stored), so sign-in answers do not say whether an address has an account. Every lock forgets after a quiet day: a failure more than 24 hours after the one before starts the count and the escalation again (24 times the longest, 60-minute, lock, so waiting never helps a guesser). A `sign_in_attempts` row past that window and not locked holds nothing, so each sign-in that writes a row deletes up to 100 such rows in the same statement; a locked row, or one inside its window, is never deleted; the first account is also a row of `users` with the same id and the role `owner`. An Owner or Admin invites an address with a role ([ADR-0032](../adr/0032-member-roles.md)); only the SHA-256 of the invitation's token is stored, it is used once, and it lapses after seven days; one invitation is open per address.
- **Second factors (Go node, `0010`; DIW-957).** Every passkey and recovery code belongs to one person (`user_id`, required; `0010` gives those made before to the first account, and stops when there are some and no owner). An invited person's two-step sign-in is in `user_credentials` (`totp_secret_ref`, `totp_confirmed_at`, both or neither, `totp_last_used_step` and `totp_pending_secret_ref`), as the first account's is in `owner`; both secrets are `secrets` rows, never plain. A recovery code is stored as its keyed hash and works once. Removing a person deletes their passkeys, recovery codes and two-step secrets; revoking a device deletes the single-device passkeys bound to it. A change to a person's credentials locks their credentials row first (`owner` or `user_credentials`), then the person, then the device or passkey, the same order as a sign-in.
- **Workflow steps (Go node, `0009`; DIW-968).** `step_results` records each step invocation that has done its work, keyed by the invocation's idempotency key (`flows.Call.Key`, the same on every attempt). A step writes its business rows and this row in one transaction (`flows.Once`), so the at-least-once runs of the workflow engine change the record exactly once. It references nothing: the engine's history may be deleted and the record still stands ([ADR-0026](../adr/0026-replaceable-engines.md) point 3).
- **The Go node's migrations** run forward only, each in its own transaction, recorded in `schema_migrations` with their SHA-256; one node migrates at a time (an advisory lock: a second is refused), and a database migrated by a newer node, or with an edited migration, is refused ([store](../../node/internal/store/migrate.go)).

## Who owns which data

Every store, what it is the authority for, and how data moves between them. Sources: [03 §4](../03-architecture.md#4-data--storage), [03 §8](../03-architecture.md#8-approved-platform-ownership), [ADR-0017](../adr/0017-platform-data-and-orchestration.md). Solid: built. Dashed: planned.

```mermaid
flowchart LR
  subgraph machine["Runner machine: owns code and provider credentials"]
    wt[("Worktrees and main clones")]
    outbox[("Run-event outbox<br/>durable, fsynced")]
    logs[("Run logs")]
    kc[("OS keychain")]
  end
  subgraph cp["Control plane: owns operational state"]
    events[("events<br/>append-only, gap-free seq")]
    state[("State tables<br/>projections of the log")]
    temporal[("Temporal history<br/>30-day retention")]
    objects[("Artifact store")]
    kgraph[("Primary Neo4j or lightweight relational projection")]
  end
  clients["Clients<br/>hold a device token and a cursor, nothing else"]
  host["Code host<br/>owns branches, pull requests, CI"]

  outbox -->|"run.events batch, acked,<br/>stored once per (run, seq)"| events
  events -->|"same transaction"| state
  events -->|"stream from the cursor<br/>of the active connection"| clients
  wt -.->|"push with a short-lived token"| host
  logs -.-> objects
  state -.->|"outbox, idempotent jobs"| kgraph
  temporal -.->|"activities write through the server"| events

  classDef planned stroke-dasharray: 5 5
  class objects,kgraph,host planned
```

| Data | Authority | Consistency rule |
|---|---|---|
| Work, runs, policy, approvals, assignments | PostgreSQL | A state change and its event commit in one transaction |
| What happened, in order | The `events` table | Append-only; a trigger refuses update, delete and truncate |
| Source code and uncommitted work | The runner's worktree, then Git | A run checkpoints before it pauses or ends; a disposable environment exports before cleanup (P08) |
| Run output in flight | The runner's outbox | Resent until acked; the server stores each `(run, seq)` once |
| Workflow progress | Temporal (planned) | Side effects only in activities; history is not the business record |
| Architecture knowledge | [Neo4j primary or Relational Graph](../diwan/graph.md) | Derived from authorized revisions. Task state, leases and permissions stay in the operational authority. |
| Provider and runner keys | Each machine's keychain | Never sent to the server |

No other store, queue or cache is approved. Adding one needs a requirement and an ADR.
