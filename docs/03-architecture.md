# 03 · Architecture

> **Accepted target, 22 November 2026:** [ADR-0023](adr/0023-headless-node.md) to [ADR-0031](adr/0031-release-1-scope.md) decide a headless node written in Go, one schema-first API and a thin desktop shell ([node architecture](architecture/node-architecture.md)). The node is moving to Go; none of it is built. This document stays the description of what is built, and each section is rewritten in the task that ports it ([migration plan](superpowers/plans/2026-11-21-go-node-migration.md)).

> **Implementation status:** this document includes the target architecture. The [roadmap snapshot](15-roadmap-and-tasks.md#current-implementation-snapshot) separates existing source from planned features. In particular, Temporal workflows, code-host connectors, the Assistant and general notification delivery are not implemented; the policy engine is standalone.

## 1. Three planes

```mermaid
flowchart TB
  subgraph Clients
    D[Desktop app<br/>Electron + React]
    I[iOS app<br/>SwiftUI]
    W[Web<br/>React]
    C[CLI<br/>diwan]
    T[Telegram / WhatsApp / Email]
  end

  subgraph CP[Control plane · self-hosted]
    API[API server<br/>Fastify · REST + WebSocket]
    WF[Workflow engine<br/>Temporal]
    POL[Policy engine]
    NOTI[Notification service]
    DB[(PostgreSQL<br/>state + events)]
  end

  subgraph RUN[Execution plane · runners]
    R1[Runner · MacBook]
    R2[Runner · VPS]
    R3[Runner · Work PC]
  end

  GH[(Code hosts<br/>GitHub · GitLab<br/>repos · PR/MR · CI)]
  APNS[APNs]

  D & I & W & C <--> API
  T <--> NOTI
  API <--> DB
  API <--> WF
  WF <--> POL
  WF --> NOTI
  NOTI --> APNS --> I
  R1 & R2 & R3 <-- outbound WebSocket --> API
  %% Runners receive commands through the API RunnerHub, not as Temporal workers.
  R1 & R2 & R3 <--> GH
  API <-- webhooks --> GH
```

| Plane | Responsibility | Holds secrets? | Holds code? |
|---|---|---|---|
| **Clients** | Views and controls. No business logic beyond presentation. | Device token only | No |
| **Control plane** | Source of truth: board, runs, events, policies, approvals, notifications, usage. Orchestrates workflows. | Channel tokens (Telegram, APNs, SMTP), code host credentials (GitHub App key, GitLab tokens) | No (only diffs/summaries for review) |
| **Execution plane** | Runs agent CLIs/SDKs in isolated worktrees, enforces runtime policy, streams events. | Provider API keys, git credentials (OS keychain) | Yes |

**Rule:** desktop, iOS and web never talk to each other. They all talk to the control plane, which is why they always show the same thing.

## 2. Components

### 2.1 API server (`apps/server`)
- REST (OpenAPI generated from Zod schemas in `packages/contracts`) + WebSocket stream of events.
- Current auth: one owner account with a session per device ([ADR-0014](adr/0014-owner-account-and-device-sessions.md), §2.1a), deployed privately using the documented network controls. Team access and deployment options follow [ADR-0016](adr/0016-community-and-enterprise.md) and §7; they are not implemented yet.
- Publishes each state change it makes as an event on the WebSocket. Today these are `owner.updated`, `device.updated`, `runner.updated`, `provider_account.updated`, `workspace.updated`, `run.updated`, `run.event` and `notification.created` (the new-device and failed-attempt notifications, §2.1a). `DomainEvent` in `packages/contracts` also defines `task.updated` and `approval.created`; nothing emits them yet, because work items and approvals are not built (P04, P03 and DIW-403).
- Planned, not built: APNs pushes (DIW-304) and webhooks for code hosts (GitHub, GitLab; DIW-201, DIW-202, DIW-214) and Telegram (DIW-308). No such route is registered today ([snapshot](15-roadmap-and-tasks.md#current-implementation-snapshot)).

**Routes are contracts.** Each endpoint is declared once in `packages/contracts/src/api` with `defineRoute` (operation id, path, query/params/body and one schema per status). The server registers it from that definition, validates the request with it, and serialises the response through it; the OpenAPI document lists it under `paths`, and the Swift client gets a method per `operationId`. Bodies and responses must be published components, and server-only `*Record` schemas are never published, so a route can only answer with a public view. Serialising through the view also drops record-only fields (`secretRef`, hashes) if a handler passes a full record. A body that breaks its own schema becomes a `500`, never a malformed response.

Each route declares who may call it (`auth` in `defineRoute`): **public** (anyone), **session** (a signed-in session, even an idle-locked one) or **owner** (an unlocked session). A route with no contract, a 404 included, counts as owner. Non-public routes publish bearer security and document 401. Every route documents the request guard's 403 (below), and a 429 publishes its `Retry-After` header. A request body is a strict object: an unknown key is a 400, never dropped ([04 §5](04-domain-model.md#5-code-identifiers-packagescontracts)).

| Operation | Route | Auth | Answers |
|---|---|---|---|
| `getHealth` | `GET /v1/health` | public | `Health`: 200 when the database is reachable and fully migrated, 503 otherwise. The embedded supervisor (DIW-107) and Compose health checks poll it |
| `listEvents` | `GET /v1/events?after=<seq>&limit=<1–500>` | owner | `EventPage { events, lastSeq, hasMore }`, oldest first; for clients that cannot keep a socket open (iOS in the background) |
| — | `GET /v1/events/stream?after=<seq>` (WebSocket) | owner | One `EventStreamFrame` per message: every event after `after` in order, then `{ kind: "caught_up", lastSeq }`, then each new event as it is written |
| `getAuthStatus` | `GET /v1/auth/status` | public | `AuthStatus { ownerExists, setupCodeRequired }` |
| `createOwner` | `POST /v1/owner` | public | 201 `CreateOwnerResult` (signs in, returns the first 10 recovery codes once); 403 `setup_code_required`; 409 `owner_exists` |
| `getOwner` | `GET /v1/owner` | owner | `Owner` |
| `updateOwner` | `PATCH /v1/owner` | owner | `Owner` with the `timezone`, `workingHours` or `updatePreference` sent (first run B2, Settings); publishes `owner.updated`; 400 `validation.nothingToUpdate` for an empty body |
| `signInWithPassword` | `POST /v1/auth/sign-in/password` | public | `SignInResult`; 401 `unauthorized` or `totp_required`; 429 `too_many_attempts` |
| `signInWithRecoveryCode` | `POST /v1/auth/sign-in/recovery-code` | public | `SignInResult` (uses the code up); 401; 429 |
| `getPasskeySignInOptions` | `POST /v1/auth/sign-in/passkey/options` | public | `PasskeySignInOptions { challengeId, options }`; 429 `challenge_rate_limited` after 60 anonymous challenges in a rolling 60 s |
| `signInWithPasskey` | `POST /v1/auth/sign-in/passkey` | public | `SignInResult`; works during a failed-attempt lock |
| `refreshSession` | `POST /v1/auth/refresh` | public | `TokenPair`; 401 for an expired, revoked or reused token or another device |
| `signOut` | `POST /v1/auth/sign-out` | session | The ended `Session` |
| `getUnlockOptions` | `POST /v1/auth/unlock/options` | session | `PasskeySignInOptions`; 409 `no_passkey` |
| `unlockSession` | `POST /v1/auth/unlock` | session | The unlocked `Session` |
| `getPasskeyRegistrationOptions` | `POST /v1/auth/passkeys/options` | owner, step-up | `PasskeyRegistrationOptions` |
| `addPasskey` | `POST /v1/auth/passkeys` | owner, step-up | 201 `Passkey` |
| `startTotpEnrolment` | `POST /v1/auth/totp` | owner, step-up | `TotpEnrolment { otpauthUri, secret }`, once; 409 `two_step_enabled` |
| `confirmTotp` | `POST /v1/auth/totp/confirm` | owner, step-up | `Owner` with `twoStepEnabled` |
| `disableTotp` | `POST /v1/auth/totp/disable` | owner, step-up | `Owner` without `twoStepEnabled` |
| `regenerateRecoveryCodes` | `POST /v1/auth/recovery-codes` | owner, step-up | `RecoveryCodeSet` (10 new codes, once) |
| `listDevices` | `GET /v1/devices` | owner | `DeviceList`, revoked devices included |
| `revokeDevice` | `POST /v1/devices/{deviceId}/revoke` | owner, step-up | The revoked `Device` |
| `confirmDevice` | `POST /v1/devices/{deviceId}/confirm` | owner | The `Device` (answers “It was me”) |
| `createRunnerEnrollment` | `POST /v1/runners/enrollments` | owner, step-up | 201 `RunnerEnrollment { token, expiresAt }`: a one-time `dwe_…` token, 15 minutes, shown once |
| `enrollRunner` | `POST /v1/runners` | public | 201 `Runner`; uses up the token and registers the runner's Ed25519 public key; 401 `enrollment_invalid`; 400 when the key is not Ed25519 |
| `listRunners` | `GET /v1/runners` | owner | `RunnerList`: every machine not revoked, with its last tool scan |
| `revokeRunner` | `POST /v1/runners/{runnerId}/revoke` | owner, step-up | The `Runner`, offline; closes its channel with 4401 and disables its `localCli` accounts |
| `listProviderAccounts` | `GET /v1/provider-accounts` | owner | `ProviderAccountList`, implicit `localCli` accounts included |
| `listRuns` | `GET /v1/runs?scope=active\|recent` | owner | `RunList`: runs still going (Home › Running now), oldest first, or the latest 50 |
| `startRun` | `POST /v1/runs` | owner | 201 `Run`: a run on a local folder (`StartRunRequest { runnerId, providerAccountId, folder, title, prompt }`); the `localCli` account picks the agent. 404 for an unknown machine or account; 409 `run_refused` (issue `validation.runRefused*` with the machine's reason; the run is failed); 502 `runner_unavailable` |
| `getRun` | `GET /v1/runs/{runId}` | owner | `Run` |
| `listRunEvents` | `GET /v1/runs/{runId}/events?after=<seq>&limit=<1–500>` | owner | `RunEventPage`: the run's timeline, oldest first |
| `pauseRun` | `POST /v1/runs/{runId}/pause` | owner | The paused `Run`; 409 `run_not_active` when it already ended, `run_already_paused` when it is paused |
| `resumeRun` | `POST /v1/runs/{runId}/resume` | owner | 201: a new `Run` on the same branch, sandbox and machine that continues from the paused or failed run's checkpoint and `HANDOFF.md` (`handoffFrom`); the old run becomes `handed_off` (S04 Resume and Retry) |
| `stopRun` | `POST /v1/runs/{runId}/stop` | owner | The `Run`; it ends `cancelled` when the machine reports it. A paused run (no agent left) is cancelled at once |
| `listWorkspaces` | `GET /v1/workspaces` | owner | `WorkspaceList`, oldest first (empty until first run B3) |
| `createWorkspace` | `POST /v1/workspaces` | owner | 201 `Workspace` (`CreateWorkspaceRequest { name, color, icon, defaultPresetId }`: a `tile/*` colour and an icon of the B3 picker); 409 `workspace_exists` when a workspace has that name, ignoring case (each has its folder `~/Moca Studio/<Workspace>`); publishes `workspace.updated` |
| `getUsage` | `GET /v1/usage?period=today` | owner | `UsageSummary`: tokens and cost in the period by provider account, with the runs that cost the most (S08, DIW-114). The only period is `today`, the owner's calendar day in `Owner.timezone`; more come with DIW-507. Does not count as activity for the idle lock (§2.1a) |
| — | `GET /v1/runners/connect` (WebSocket) | runner key | The runner channel ([§2.4](#24-runner-appsrunner), [ADR-0015](adr/0015-runner-identity-and-channel.md)) |

Every error is an `ApiError { code, issues[], retryAfterSeconds }`; `ApiErrorCode` lists the codes (`bad_request` · `forbidden` · `not_found` · `cursor_ahead` · `unavailable` · `internal` · `unauthorized` · `session_locked` · `owner_exists` · `too_many_attempts` · `challenge_rate_limited` · `totp_required` · `setup_code_required` · `no_passkey` · `reauth_required` · `two_step_enabled` · `enrollment_invalid` · `runner_unavailable` · `run_refused` · `run_not_active` · `run_already_paused` · `run_not_paused` · `run_still_stopping` · `run_machine_removed` · `workspace_exists`). `issues[].message` is an i18n key (`validation.*`, picked with `validationMessageKey`), never English. A stream cursor is checked before the WebSocket upgrade: invalid → 400; past the end of the log (the database was restored or reset) → 409 `cursor_ahead`, and the client starts again from 0. `listEvents` answers the same 409. A stored event that no longer matches `DomainEvent` stops readers with a logged `StoredEventError` (500 / close 1011) rather than being skipped.

**Bearer tokens.** Clients send `Authorization: Bearer <accessToken>`. Browsers cannot set headers on a WebSocket, so the stream upgrade may carry the token as a subprotocol instead: the client offers both `studio` and `studio.bearer.<accessToken>`, and the server selects `studio` (it never echoes the token-bearing one). The auth hook runs before the upgrade, so a stream without a valid, unlocked session is never opened (401 or `session_locked`). An open stream closes with **4401** when its session ends (signed out, revoked, expired or a reused refresh token): sign in again. It closes with **4423** when the session idle-locks: unlock, then reconnect with the last `seq` received. Revoke and sign-out close streams at once; expiry and the idle lock are checked when the stream opens and at every ping.

**Request guard** ([14 §2](14-security-and-privacy.md)). Every request, including the WebSocket upgrade, is refused with 403 `forbidden` when it carries an `Origin` that is not in `APP_ALLOWED_ORIGINS` (default none), because browsers do not apply CORS to WebSockets and any open page could otherwise read the stream. Native clients send no `Origin`. A `Host` the server does not serve is refused too (DNS rebinding): loopback names always pass, as do the listen address (unless it is `0.0.0.0`/`::`), the hosts of allowed origins and `APP_ALLOWED_HOSTS` (e.g. the Tailscale IP and MagicDNS name). An upgrade answered with an error has its socket ended by the server, so no client can hold it open and stall shutdown.

**Runs** (`apps/server/src/runs`, DIW-113). The `runs` table keeps one row per run (`Run`). A run's row follows its run events in the same transaction that stores them (`applyRunEvent`, pure and idempotent by `lastEventSeq`): `started` and progress events → `running`, `question` → `waiting`, `rate_limited`, `checkpoint`, summed `usage`, `paused { reason }` → `paused` (a machine that paused the run by itself, a provider limit included), `finished` → its outcome. Each `usage` event also becomes a usage record (`usage_records`: time, account, tokens, cost in micro-dollars or null when unpriced) and each `rate_limited` a limit event (`limit_events`), in the same transaction; `GET /v1/usage?period=today` sums them in the owner's calendar day (`Owner.timezone`) by provider account, in one read-only snapshot ([06 §7](06-agents-and-providers.md), DIW-114). Once a run is paused, only the machine's `paused` or `finished` changes it: a `question` or `rate_limited` replayed later (a crashed runner's outbox) does not move it back. The owner's pause is the server's own state change after the machine confirms it (`pauseReason: requested`). Every change publishes `run.updated` with the `Run`.

A run never stays Running for a machine that no longer has it (`apps/server/src/runs/reconcile.ts`):
- **The machine's last event.** `paused` and `finished` are the last event a machine sends for a run, after its checkpoint; the row marks the machine done (`machine_done`). *Resume*/*Retry* wait for it (409 `run_still_stopping`), so a continuation never shares the worktree with a run still writing its checkpoint.
- **Hello.** A runner's `hello` lists the runs it still has. Each run on that machine whose last event has not come in and that it does not list becomes `paused` (`machine_lost`, resumable; an owner-paused one just has its machine marked done), in the hello's transaction. Events the machine still holds replay after the hello and win (`paused { runner_stopping }` replaces `machine_lost`). Runs it lists that ended here meanwhile are stopped on it.
- **Revoked machine.** Revoking a machine pauses its active runs (`machine_revoked`); they can only be stopped (*Resume* answers 409 `run_machine_removed` before creating anything: a continuation goes to the same machine).
- **Heartbeat.** Each heartbeat lists the runs the machine still has; any that ended here (a Stop that timed out on a slow machine) is stopped on it, once per connection.
- **Stop never depends on the machine.** A paused run, a run the machine answers it doesn't have (`unknown_run`), a run on a revoked machine, and a run whose machine is offline or doesn't answer are ended here as `cancelled` at once; a machine that comes back with the run is told to stop it, and its late `finished` no longer changes the row. *Pause* on a run the machine doesn't have pauses it here (`machine_lost`); on an offline machine it is 502 `runner_unavailable` (the agent may still be working).
- **Refusals say what is wrong:** `run_not_active` (ended), `run_already_paused`, `run_not_paused` (resume of a run still going), `run_still_stopping`, `run_machine_removed`.
- **New runs, new branches.** A new run sends `RunSpec.newBranch: true`: a machine whose repository already has that branch or sandbox (a `RUN-<n>` used again after the server's data was reset) refuses with `branch_exists` instead of continuing another run's work. A continuation reuses the branch; its prompt says whether it resumes a paused run or retries a failed one. A run started on a local folder has no work item or agent profile (`workItemId`, `profileId` null) and gets the key `RUN-<n>`; the machine uses the folder (`RunSpec.folder`, a git repository's top folder) as the main clone and `HEAD` as the base, and the agent still works only in its sandbox under `.diwan/worktrees`.

**Event log.** `EventLog.append` (server code, and later Temporal activities) validates each event with `DomainEvent`, then writes it to the append-only `events` table. `seq` grows by one per event with no gaps: appends take a lock on a one-row counter (`event_log_head`) until they commit, so events become visible in `seq` order and a rolled-back append leaves no hole. An append can join the caller's transaction, so a state change and its event commit together. A run event already in the log (same `runId` and `seq`, replayed by a reconnecting runner) is not written twice. A trigger refuses `UPDATE`, `DELETE` and `TRUNCATE` on `events`.

**Stream delivery.** Each commit sends `pg_notify('diwan_events', seq)`. The server keeps one `LISTEN` connection (reconnecting with backoff) and wakes the open streams; each stream then reads the log from its own cursor. Nothing is buffered per client, a slow client only slows itself, and a lost notification cannot lose an event. Clients resume after a disconnect by reconnecting with the last `seq` they received. The server pings every 30 s and drops a client that misses a pong; on shutdown streams close with code 1001 (a client that does not answer within 2 s is cut off), on a database failure with 1011.

**Modes.** `startServer({ databaseUrl })` starts the API in the process that calls it, and both modes go through it. The desktop app's embedded control plane calls it with its embedded Postgres from a Node.js child process (`@repo/server/embedded`), never from Electron's main process: Electron's runtime is built on BoringSSL and has no argon2, which owner passwords need. The child gets its options over the Node IPC channel (the secret key included, never through argv, the environment or a file), reports `listening`, the setup code and typed failures back, and exits when the channel closes. Embedded, it always sets `requireSetupCode` (§2.7, [14 §3](14-security-and-privacy.md)). `node dist/main.js` is the Compose process, configured by `DATABASE_URL`, `APP_HOST` (default `127.0.0.1`), `APP_PORT` (default `4310`), `APP_LOG_LEVEL`, `APP_ALLOWED_ORIGINS`, `APP_ALLOWED_HOSTS`, `APP_SECRET_KEY_FILE`, `APP_RP_ID` and `APP_RP_ORIGINS` (`.env.example` explains each); `node dist/main.js migrate` only migrates and needs no key file. Both apply pending Drizzle migrations (`apps/server/drizzle`) before the port opens, under a Postgres advisory lock so processes that start together never race. Any listen address is allowed (`0.0.0.0`, a Tailscale address): every route except the public ones needs owner auth. While no owner exists, the server prints a one-time setup code at start (stderr in Compose; embedded, it goes to the app window over IPC) for creating the owner ([14 §3](14-security-and-privacy.md)). Compose waives it for a local request to a loopback-only server; embedded (`requireSetupCode`) never waives it.

### 2.1a Auth (`apps/server/src/auth`)
- One owner, created once by `createOwner` and never by a sign-up route afterwards ([ADR-0014](adr/0014-owner-account-and-device-sessions.md)). Password (argon2id), passkeys (WebAuthn via SimpleWebAuthn), optional TOTP, 10 recovery codes. Rules and limits: [14 §3](14-security-and-privacy.md).
- **Devices and sessions.** Every sign-in names its device (`DeviceInfo`). A device's first sign-in creates it and returns a device key (`dwd_…`, shown once); later sign-ins send it as `DeviceCredential` to show the device is known. Each device has one session: signing in again revokes its earlier one. A session holds an access token (`dwa_…`, 15 minutes) and a rotating refresh token (`dwr_…`, single use; the session ends 30 days after the last refresh). The server stores only SHA-256 hashes of tokens and device keys.
- **Refresh.** `refreshSession` needs the refresh token and the session's own device credential, and returns a new pair. The token it just replaced is accepted once more within 60 s of the rotation, with the same device credential, so a client whose answer was lost can retry. Any other reuse, or a reuse after 60 s, revokes the session and closes its streams. Expiry and grace are checked against the time after the session row lock is acquired, so a request waiting behind a concurrent write cannot extend either deadline. Clients should still serialise refreshes (one at a time per session).
- **Idle lock, enforced by the server.** A session locks after `idleLockMinutes` without activity: macOS 30, web 15, iOS 5, CLI 30 (`idleLockMinutes` in `packages/contracts`). Activity is any request to an owner route except the event routes (`listEvents` and the stream) and `getUsage`, which the desktop refreshes on its own, so polling or a stream left open never holds off the lock. A locked session gets 401 `session_locked` on owner routes and its streams close with 4423; session routes (unlock, sign-out) still work.
- **Anonymous challenge budget.** Sign-in options permit at most 60 new challenges per rolling 60 seconds across every process sharing the database. Existing challenge rows (used ones included) are the budget; a transaction advisory lock makes the check and insertion atomic. Requests over budget write no row and answer 429 `challenge_rate_limited` with `retryAfterSeconds` and `Retry-After`. This is separate from the password failure lock, authenticated unlock/registration, and verification of an already issued challenge. Expired challenges are pruned on insertion; the 5-minute TTL bounds anonymous rows to 300.
- **Unlock by passkey only.** `getUnlockOptions` + `unlockSession` verify a passkey (Touch ID / Face ID) and keep the same session and device. An owner with no passkey gets 409 `no_passkey` and signs in again with the password on the same device; that is a known device, so there is no new-device alert.
- **Step-up.** Operations that change sign-in credentials, and revoking a device (`STEP_UP_OPERATIONS`: passkey registration, TOTP start, confirm and turn-off, regenerating recovery codes, `revokeDevice`, and for machines `createRunnerEnrollment` and `revokeRunner`, [ADR-0015](adr/0015-runner-identity-and-channel.md)) need a sign-in or passkey unlock on the session in the last 10 minutes (`Session.authenticatedAt`); otherwise 401 `reauth_required`.
- **Authorization at commit.** Credential/device mutations and authenticated challenge creation repeat the request’s access rule inside their write transaction, after locking owner → caller device → caller session. They reject a session that was revoked, signed out, expired, idle-locked, refreshed to a different access token, or lost recent authentication while waiting. The locks stay held until the change and its events commit. Public sign-in and refresh keep their own credential checks; ordinary reads keep the early request check.
- Auth changes publish `device.updated` and `owner.updated` on the event stream, and the new-device and failed-attempt notifications ([08 §3](08-notifications.md)).
- The embedded control plane on a Mac uses the same auth; its secret key comes from the macOS Keychain (DIW-107).

### 2.1b Code host connectors (`packages/codehosts`)
`CodeHost` interface implemented by `github` (Octokit, GitHub App), `gitlab` (REST v4, cloud or self-hosted) and `local`:

```ts
interface CodeHost {
  createRepo(spec): Promise<RepoRef>;           // repo.create
  protectBranch(repo, branch, rules): Promise<void>;
  syncLabels(repo, labels): Promise<void>;
  ensureWebhooks(repo): Promise<void>;
  openChangeRequest(repo, head, base, body): Promise<ChangeRequestRef>; // PR / MR
  getChecks(repo, sha): Promise<CheckStatus[]>;
  merge(cr, method): Promise<void>;
  driftReport(repo): Promise<DriftItem[]>;
  mintPushCredential(repo, ttl): Promise<ShortLivedCredential>; // per-run
}
```

### 2.1c Assistant service (`apps/server/assistant`)
Conversation store, per-message routing (quick/deep, account selection, fallback), MCP tool host for the Assistant tools, basic-mode intent grammar. See [18](18-assistant.md).

### 2.2 Workflow engine (`apps/workflows`, Temporal)
- One **TaskWorkflow** per work item that enters Ready: `assign → implement → review → qa → gate → merge → done`, with retries, timers and signals.
- One **DispatcherWorkflow** per project: watches dependency-ready tasks and capacity; starts TaskWorkflows.
- **ApprovalWorkflow**: waits on a signal (approve/deny) or a timer (timeout behaviour).
- **ProviderCooldownWorkflow**: timer until reset time, then marks account Active and nudges dispatcher.
- **PlannerWorkflow**: invokes the planner agent, validates its JSON proposal, waits for user acceptance.
- **ProjectProvisionWorkflow**: steps P1–P11 of [17 §6.3](17-first-run-and-project-lifecycle.md), each idempotent, retry from failed step.
- **CloneWorkflow**: ensures a project clone exists on a machine before its first run there.
- **DriftCheckWorkflow**: daily host-settings check per project.
- Planned server-side activities send agent/git commands through `RunnerHub`; runners execute them over their outbound WebSocket and are not Temporal workers ([ADR-0015](adr/0015-runner-identity-and-channel.md)). Policy, notification and code-host activities run on the server. `apps/workflows` is currently a scaffold.

### 2.3 Policy engine (`packages/policy`)
- Pure, total function `decide(action, context, rules) → Decision { mode, risk, ruleId, scope, lock, chain, refusal, … }`; `explain(decision, t)` renders it; `checkPolicyChange` vets proposed rule changes ([07 §6](07-settings-and-policies.md)).
- Used by workflows before every step and compiled into runner-side rules (see [07](07-settings-and-policies.md)).

### 2.4 Runner (`apps/runner`)
- Node daemon per machine, built as a library (`RunnerDaemon`, `enroll`) so the desktop app can embed it, with the `moca-runner` CLI (`enroll`, `start`, `scan`) for launchd/systemd. It connects outbound to the server and registers its capabilities (adapters installed, OS, max concurrency, tool scan).
- **Identity** ([ADR-0015](adr/0015-runner-identity-and-channel.md)): `moca-runner enroll --server <url> --token <dwe_…>` makes an Ed25519 key pair, keeps the private key in the OS keychain and registers the public key; `.diwan/machine.json` records the runner id, server URL and key name (no secrets). The server URL must be https, loopback, or a node the local tailscaled confirms (docs/14 §3c).
- **Runner channel** (`GET /v1/runners/connect`, WebSocket, one JSON message per frame; `RunnerMessage` / `ServerMessage` in `packages/contracts`): `challenge` → `auth` (signature over the socket's nonce) → `welcome { heartbeatSeconds }` → `hello` (capabilities, tools, active runs). Then `heartbeat` every 15 s (answered `heartbeat.ack`; the server drops a runner silent for 60 s and marks it offline, the runner reconnects after three silent heartbeats), `scan` after a re-scan, `run.events` batches (≤ 100 events and ≤ 512 KiB, in seq order, one batch per run in flight; frames are capped at 1 MiB and every event text field at 16,384 characters, which the runner shortens) answered `run.ack { runId, seq }`, and `command.result` for the server's `run.start` · `run.send` · `run.pause` · `run.stop` · `scan.request`. A newer connection of the same runner replaces the older (4409); a revoked runner is closed with 4401; a malformed message with 4400. Reconnects back off from 0.5 s to 30 s with jitter.
- **Server side:** `RunnerHub` (`apps/server/src/runners`) keeps the connections, writes hello/scan into `runners`, publishes `runner.updated`, marks every runner offline when the server starts, records which runner a run was sent to (`runner_runs`; events for anyone else's run get `run.refused`) and stores run events through `EventLog.append`, so a replay is stored once. Workflows (DIW-2xx) and the desktop (DIW-113) call `hub.startRun(runnerId, spec)`, `sendToRun`, `pauseRun`, `stopRun`, `requestScan`; each waits for the runner's `command.result` and fails with a typed error (`RunnerUnavailableError`, `RunnerCommandFailedError { code }`, `RunOwnershipError`, `RunnerCommandTimeoutError`). `startRun` is safe to retry: a run that has stored events or ended is not sent again, and a run its runner refused is freed for another runner. Runner refusal codes: `at_capacity` · `unknown_adapter` · `unknown_run` · `invalid_run` (already ended on that machine) · `worktree_failed` · `secret_missing` · `adapter_failed` · `runner_failed` · `run_not_ready` · `branch_exists` · `git_unsupported` (the machine's Git is older than 2.41 or missing; checked before anything is created).
- **Tool scan** on start and on `scan.request`: agent CLIs with sign-in state, Git (≥ 2.41, required for the hardened checkout’s `--attr-source`), code host helpers and runtimes, the S14 C1 table ([17 §5](17-first-run-and-project-lifecycle.md)). Each signed-in agent CLI becomes an implicit `localCli` account ([06 §2a](06-agents-and-providers.md)).
- Owns the machine's **Moca Studio home folder** (default `~/Moca Studio`): main clones at `<Workspace>/<project>`, per-task worktrees at `.moca/worktrees/<project>/<TASK-KEY>-<slug>` ([17 §5](17-first-run-and-project-lifecycle.md)). A run's worktree is made from the main clone (whose working tree is never touched) and every run directory must resolve inside `.diwan/worktrees`.
- **Run lifecycle** (`RunManager`): checks the adapter and capacity, checks that the first `git` on the runner's PATH is at least 2.41 (`MIN_GIT_VERSION`; `git --version`; a passing Git is remembered per binary and asked again when PATH finds another file or the file changes, a refusal, and any answer from macOS's `/usr/bin/git` shim (it runs whichever Git `xcode-select` points at), is never remembered; older or missing Git is refused as `git_unsupported` before the keychain is read or any sandbox, log or outbox file is created, and `HardenedGit` checks again before any call that uses `--attr-source`), fills `RunSpec.secrets` from the keychain, prepares the worktree, starts the adapter with an allow-listed environment, stamps each event with `runId`, the run's next `seq` and `at`, redacts the run's secret values, and appends it to the durable **outbox** (`.diwan/outbox/<runId>/events.jsonl`, fsynced) before it is sent. Raw output goes to `.moca/logs/<project>/<run-id>.log`, redacted. When the agent ends: a checkpoint commit of anything left uncommitted (`checkpoint { sha }`), then a check that `HANDOFF.md` changed during the run (a successful run that did not update it is failed); a cancelled run is left as it is; a paused or rate-limited run ends without `finished`. Runs a previous runner process left open are closed on start as failed, retryable (unless their last event was already `finished`). A removed outbox leaves a tombstone (`.diwan/outbox/.ended/<runId>`, 30 days), so a late start of a finished run is refused. **The worktree is untrusted input to Git** (docs/14 §2): the runner runs Git only through `HardenedGit` (`apps/runner/src/git.ts`), which names the repository on every call (`--git-dir` = the sandbox's admin folder `<mainClone>/.git/worktrees/<name>`, found from the main clone's records, and `--work-tree`), never through the worktree's `.git` file; checks before and after every call that the sandbox's `.git` is still a plain file with the `gitdir:` line Git wrote and that the main clone's record points back at it (else the run fails `GIT_REFUSED`, not retryable, and a reused sandbox is refused as `worktree_failed`); gives Git a fixed environment (PATH, a runner-owned HOME under `.diwan/cache/git-home`, no system or global settings or attributes, `GIT_ALLOW_PROTOCOL` empty so no transport is allowed whatever a setting says, `GIT_NO_LAZY_FETCH=1`), never the runner's; and locks the settings that run a program under a fixed name (fsmonitor, hooks, pager, editor, external diff, signing, auto gc, submodule recursion) at command scope, which outranks every file Git reads. Drivers have names the repository chooses, so they are handled per call: right before each call, every filter, diff and merge driver named in the settings Git reads or in the `filter`, `diff` and `merge` attributes of the paths the call touches is set to empty at command scope, which turns it off; every value an attribute reports counts as a driver name, built-in names included; right after, the settings, those attributes and the list of paths are read again, and if they changed or a path appeared during the call the run fails `GIT_CHANGED` (not retryable). A new sandbox is made with `git worktree add --no-checkout --no-track` and its files are then written by the sandbox's own `HardenedGit` (attributes from HEAD for both Git and the runner's check; a repository's `attr.tree` is ignored), so the checkout gets the same treatment. A sandbox an earlier start left before its files were written is filled in only if it holds nothing but its `.git` file; otherwise the start is refused (`worktree_failed`) and the folder kept. A checkpoint that would need a filter (Git LFS) is refused with `CHECKPOINT_FAILED` rather than stored wrong, and new sandboxes hold LFS pointer files, not their content. **Not covered until DIW-402:** the runner reads settings and attributes, then Git reads them again itself. Another process running as the owner's user (the agent of another run on the same repository, or a process that outlived its run) can name a new driver in both the settings and the attributes in that gap, or add a file whose attributes name it, and Git then runs that driver; the check after the call notices a change only if it is still there when the call ends. The root fix is DIW-402's: agents must not be able to write the shared gitdir's `config`, `config.worktree`, `info/` or `hooks/`. A run's secrets may not set the agent's base variables or loader controls (`PATH`, `HOME`, `NODE_OPTIONS`, `LD_*`, `DYLD_*`, `GIT_*`, …). Pushing the branch needs a per-run push credential (`mintPushCredential`) and comes with it.
- **Bounds:** see docs/14 §2 for the exact guarantees. Unacked run events are capped per run (64 MiB) and in all (256 MiB), checked before every append: over a cap the run gets an `error` (retryable, “Moca Studio paused this run…”), is paused, and nothing more is read from it until acks bring it under; if that takes longer than 30 s the run is stopped (`finished { failed }`) and its remaining output dropped. Acked events are compacted out of the outbox (after 1,000), keeping the last event so recovery still knows whether the run finished; recovery reads the file as a stream; renames and new files are made durable with an fsync of their folder. The run log stops at 256 MiB with one notice and its writes wait for the disk; a log that cannot be written fails the run with the path and the reason, never the runner. A run is reserved before anything is awaited, so two starts of one run never both go ahead; stop, pause and shutdown reach runs that are still starting (their agent never starts), and a message sent to a starting run is refused as `run_not_ready`. Every component of the sandbox path is checked with `lstat` before writes (not proof against a same-user process racing the check, DIW-402). A `HANDOFF.md` that was deleted or left empty does not count as updated. Everything the runner sends, and everything it logs, is scrubbed of every secret value it injected.
- **No lost events:** the outbox survives disconnects, server restarts and runner restarts; on every connection the runner resends what was not acked, and the server's run-event dedupe (runId + seq) stores each event once.
- Compiles skills and enforces command/path rules via agent hooks and its own wrapper (DIW-402).

### 2.5 Adapters (`packages/adapters/*`)
Uniform interface, one per agent:

```ts
interface AgentAdapter {
  id: 'claude-code' | 'codex' | 'opencode' | 'gemini-cli' | string;
  version: string;                             // pinned per runner
  envAllowlist?: readonly string[];            // extra variables the CLI needs
  detect(): Promise<AdapterInfo>;              // installed? version? auth ok?
  start(run: RunSpec, context: RunContext): AsyncIterable<AdapterEvent>; // headless execution
  send(runId: string, message: string): Promise<void>; // answer / redirect
  pause(runId: string): Promise<void>;
  stop(runId: string): Promise<void>;
}
```

`packages/adapters` holds the seam. An adapter yields `AdapterEvent`s (type and payload); the runner adds `runId`, `seq` and `at`, because only it can keep `seq` gap-free and durable. `RunContext` gives the worktree, the agent's whole environment (an allow-list of the runner's variables plus the run's secrets, never the runner's own environment), a sink for raw output (the run log) and an abort signal. The stream ends when the agent process has exited; `stop` ends with `finished { cancelled }`, `pause` without `finished`, and a stream that ends otherwise without `finished` is recorded as failed. `AgentProcess` runs a CLI in its own process group with line output (lines over 1 Mi characters arrive in pieces marked `cut`; at most 1 MiB plus one line is read ahead, then the CLI's stdout is paused), stdin, `interrupt` (SIGINT) and `terminate`: SIGTERM, grace, SIGKILL to the whole group even after the leader exited, never to a group already found empty, and `ProcessGroupError` when members could not be signalled (docs/14 §2 lists what this does not cover). `RunContext.output` returns a promise that resolves when the run log has room; adapters await it. `RunContext.register(agent)` registers each agent process. `RunContext.redact(text)` replaces the run's secret values the way events are redacted: an adapter that shortens or cuts agent output itself redacts the whole text first and cuts the result, never the other way round. Every run ends through one `finalizeRun`, in fixed steps that each always run whatever happened before: (1) close the adapter's stream, catching a synchronous throw and a rejection alike, waiting at most 10 s; (2) terminate every registered process group; (3) note a run log that could not be written; (4) checkpoint commit and handoff check (not for a clean cancel; a cancelled run that also failed is checkpointed, so its work is kept); (5) one `error` per failure, primary first, then exactly one `finished`. The `error` message is the reason in English (run log, fallback text); the failure's code goes to the runner log and in the event's `code`, which clients turn into their own text (`RUNNER_RESTARTED`, `RUNNER_FAILED` and `OUTBOX_FULL_PAUSED` too). Failures are only ever added, never replaced or dropped, and each is logged: `OUTBOX_FULL` · `ADAPTER_FAILED` · `CLEANUP_FAILED` · `CLEANUP_TIMEOUT` · `PROCESS_GROUP` · `LOG_FAILED` · `NO_FINISH` · `HANDOFF_MISSING` · `CHECKPOINT_FAILED` · `GIT_REFUSED` (the sandbox's Git link was changed; not retryable) · `GIT_CHANGED` (the repository's Git settings or attributes changed while the runner was using Git; not retryable). An adapter's `usage` outside the bounds of [06 §7](06-agents-and-providers.md) is not sent: it becomes an `error` with code `USAGE_OUT_OF_RANGE` (not retryable; the run goes on). A run succeeded only when its adapter said so and the list is empty. A paused run (owner pause, rate limit, runner shutdown, outbox full) ends without `finished`, with `paused { reason }` as its last event after the checkpoint, and stays resumable: a missing handoff or a checkpoint that fails is reported as a retryable `error`, and the handoff is required again when the run eventually finishes. The adapter's iterator is opened inside the same protection as reading it, so an adapter that cannot even open its stream fails the run (`ADAPTER_FAILED`) with its registered processes still ended; a fault in the runner's own bookkeeping ends the run as failed and still ends them.

Every adapter passes the shared contract suite (`packages/adapters/src/contract`, fake CLI transcripts) and pins the CLI versions it supports; a run on any other version fails with a non-retryable error. A `question` is answered through `send(runId, answer)` while the run stays alive; `usage` events are deltas (their sum is the run's usage); `rate_limited` is followed by the stream ending without `finished`. The `claude-code` adapter is described in [06 §3](06-agents-and-providers.md).

Normalised `RunEvent` types: `started`, `activity` (plain-language summary), `tool_call`, `file_changed`, `command`, `question`, `usage`, `rate_limited { resetAt }`, `checkpoint`, `paused { reason }`, `finished { outcome }`, `error`.

Every event carries `runId`, `seq` and `at`, plus a typed `payload` (`packages/contracts`, `RunEvent`):

| Type | Payload |
|---|---|
| `started` | `adapter`, `adapterVersion` |
| `activity` | `summary` |
| `tool_call` | `tool`, `summary` |
| `file_changed` | `path`, `change` (added · modified · deleted · renamed), `previousPath?` (set for `renamed`, and only then) |
| `command` | `command`, `exitCode?` |
| `question` | `questionId`, `text` |
| `usage` | `inputTokens`, `outputTokens`, `cacheTokens` (each at most 1 billion), `costUsd` (at most $100,000; null when the tokens have no known price), `exact` ([06 §7](06-agents-and-providers.md)) |
| `rate_limited` | `resetAt?` (null when the provider gave no time) |
| `checkpoint` | `sha` |
| `paused` | `reason` (requested · runner_stopping · outbox_full · rate_limited): the run stopped at a safe point without ending; its last event |
| `finished` | `outcome` (succeeded · failed · cancelled) |
| `error` | `message` (English, the run log's reason), `retryable`, `code?` (the failure code, e.g. `HANDOFF_MISSING`; clients show their own text for codes they know) |

### 2.6 Notification service (`apps/server/notifications`)
Subscribes to domain events, applies routing rules, renders per-channel templates (EN/AR), delivers through channel adapters, records delivery log, handles inbound replies (Telegram callbacks, email links). See [08](08-notifications.md).

### 2.7 Clients
- **Desktop** (`apps/desktop`): Electron + React. Can host an **embedded control plane** (server + Postgres + Temporal as managed child processes) and a local runner, so a single MacBook works without a server.

#### 2.7a Embedded control plane (`apps/desktop/src/control-plane`, DIW-107)
Plain Node (no Electron import); the Electron main process (`src/main`) only passes in the Keychain protector, the paths of the vendored programs and the IPC bridge.

| Part | Process | Ready when | Health check |
|---|---|---|---|
| `postgres` | `postgres` from `embedded-postgres`, PGDATA in the data folder, initdb on the first run (scram-sha-256, password in a 0600 file), TCP on 127.0.0.1 only, no Unix socket | `SELECT 1` answers; the `diwan` database exists | `SELECT 1` |
| `temporal` | `temporal server start-dev` (pinned CLI) with `--db-filename` in the data folder, every port on 127.0.0.1, `--headless`, HTTP API limited to its own loopback `Host` (`frontend.httpAllowedHosts`) | gRPC `grpc.health.v1.Health/Check` answers SERVING | the same |
| `server` | `startServer` in a vendored Node.js child (§2.1 Modes), 127.0.0.1, port 4310 if free; if the chosen port is taken when the API binds it (any `EADDRINUSE`: another program, or a leftover process of ours, since the API listens only after its migrations), the start moves to another free port, up to 3 ports, and records it | it reports `listening` | `GET /v1/health` is 200 |

- **Order.** Start postgres → temporal → server, each behind its readiness gate (120 s limit, then `start_timeout`); stop in reverse. Before the first part starts: create the data folder (0700), take its lock, load the secret key.
- **Supervision.** Health checks every 5 s; a part is only judged while everything before it is ready. A part that exits, or fails 3 checks in a row, restarts after a backoff of 1 s × 2ⁿ⁻¹ (at most 30 s), once the parts it needs are ready. More than 5 restarts of one part in 5 minutes is a crash loop: everything stops and the status is `failed` with `crash_loop` until the owner chooses **Try again** (`retry()`).
- **Status.** `ControlPlaneStatus { phase, components[], serverUrl, error, setupCodeAvailable }`, pushed to the window on every change. `phase` is `stopped · starting · ready · degraded · failed · stopping`; `error.code` is one of `data_dir_locked · data_dir_unwritable · binary_missing · secret_key_unavailable · secret_key_unreadable · start_timeout · crash_loop · port_unavailable · start_failed`, and `error.messageKey` its `controlPlane.error.*` text. The setup code is fetched separately (`getSetupCode()`), so it is never in a status that might be logged.
- **Bridge.** The sandboxed preload exposes `window.diwan.controlPlane` (`getStatus`, `onStatus`, `retry`, `getSetupCode`); the main process answers only the app's own page in its main frame.
- **No orphans.** Postgres, Temporal and first-run `initdb` run under a small guard process that stops them (stop signal, then SIGKILL after a grace period) when the app's IPC channel closes, so even a force-quit app leaves nothing running; the API child exits on the same signal. The guard installs its stop handlers before it spawns anything; right after the spawn it reads the program's start time and publishes a record `{ pid, startedAt, command }` atomically (temporary file, fsync, rename) to its own file, `control-plane/run/<part>.<random id>.json`, so no two guards ever share a path. The guard never deletes its record: the app that owns it removes it once the guard has exited, and with the app gone it stays for the next start's recovery. If it cannot read the start time or publish the record, it stops the program and exits non-zero, so it never leaves a program it cannot account for. The same holds when its report to the app fails because the app died meanwhile: every IPC send has a callback, IPC errors are handled, and the guard then stops the program and exits non-zero (leaving its record for recovery). The API child does likewise: a broken channel stops the server. If a guard itself dies, the app stops its program. A start cut off by its timeout is awaited before the part is stopped. Only when the app and a guard are killed at the same moment can a program outlive them; the next start on that folder stops it from the record (below).
- **Identity before every signal.** A process is signalled only if it still is exactly the one we started: its whole command line (`ps -ww -o command=`) equals the one rebuilt from the exact argv we spawn (vendored absolute program path and arguments, never read back from a record), and its start time (`ps -o lstart=`, `LC_ALL=C`) equals the recorded one. Both are checked again before each signal, SIGKILL included. Limits: `lstart` is to the second and in local time, so a pid reused within the same second by the same program with the same arguments cannot be told apart, and a time-zone change makes stored identities stop matching; in that case the process is left alone and never signalled (fail-safe). macOS `ps` joins argv with spaces, so two different argvs can print the same (a path with a space versus two arguments); that cannot happen for argv we build ourselves.
- **One per data folder.** Electron's single-instance lock, plus a lock the kernel holds: an exclusive `flock` taken by `open(2)` with `O_EXLOCK` on the `control-plane` folder (macOS; an abstract Unix socket on Linux, for tests). The kernel drops it when the process exits however it exits, so there is no stale lock to judge or take over.
- **Restart-safe.** Ports are chosen on the first run and kept (replaced only when another program took one), so URLs survive restarts. When the API does move to another port, its URL changes, and the desktop's event-stream cursor (`event-cursor.json`, kept per server URL) no longer matches: the next stream starts from the beginning of the event log, which is complete but re-reads it once. A PGDATA without the ready marker (initdb was cut off) is moved aside, never deleted, and initialised again. Before that, an initdb still running from the cut-off first run is stopped from its records (`run/initdb.*.json`) if its identity still matches; Postgres and Temporal are found the same way (`run/postgres.*.json`, `run/temporal.*.json`, checked against the ports recorded in `state.json`, before new ports are chosen). Recovery goes through every record of a part (regular files only: a folder or link with a record's name is skipped, never removed): an exact match is stopped, a record whose program is gone is removed, and a record whose program still runs but is not exactly what we would start is kept and never signalled. A record whose pid now runs a process that cannot be shown to be the recorded one (a reused pid, a time-zone change, a failed `ps` read) is removed without a signal; if that process was in fact ours, it is no longer tracked — the accepted fail-safe residual of the identity check below. A guard's temporary record (`<record>.<guard pid>.tmp`) left by a kill between write and rename is removed by the next recovery pass of its part when it is older than that pass. A live process named by `postmaster.pid` that mentions this PGDATA but is not exactly ours is left alone (Postgres then refuses to start and says why); one that is an unrelated program, or gone, has the stale file removed.
- **Secret key.** 32 random bytes, made once, stored only as `safeStorage.encryptStringAsync` output (its key is in the macOS Keychain). A key file that cannot be decrypted stops the start with `secret_key_unreadable`; a new key is never made over it, because that would lose every secret the old one encrypted.
- **Logs.** pino, with the server's redaction, to `logs/control-plane.log`; each child's output to `logs/<part>.log`. Each file rotates at 10 MB and keeps 3 old ones.
#### 2.7b Packaged desktop app (`apps/desktop/electron-builder.config.mjs`, DIW-107b)
`pnpm turbo run package --filter @repo/desktop` builds the workspaces, fetches the pinned programs (`vendor`) and runs electron-builder: `apps/desktop/release/mac-<arch>/Moca Studio.app` for the build Mac's architecture (bundle id `com.nasraldin.mocastudio`).

| Where in `Moca Studio.app/Contents/Resources` | What | Why there |
|---|---|---|
| `app.asar` | Electron main process, preload, renderer page | Read by Electron only |
| `app.asar.unpacked/dist/control-plane/` | The control plane, the guard | The vendored Node.js runs the guard; it cannot read an asar |
| `app.asar.unpacked/node_modules/` | `@repo/server` and its dependencies, the package's own `@embedded-postgres/<os>-<arch>` (Windows: `windows-x64` on both CPUs) | The vendored Node.js runs the API; spawn(2) runs Postgres |
| `vendor/<tool>/<version>/<os>-<arch>/` (`darwin`, `linux`, `win32`; `.exe` on Windows) | Node.js, Temporal CLI (§2.7a) | `vendorRoot()` when packaged |

- The main process maps each path it hands to another program from `app.asar/…` to `app.asar.unpacked/…` (`unpackedPath`); runs from source are unchanged.
- Workspace packages are copied without sources, tests, build logs or caches (`.turbo`), only what their `files` publish.
- The lowest macOS is the highest `minos` of the vendored programs and Postgres (`src/packaging/macho.ts`; today 13.5, from Node.js 26), written to `LSMinimumSystemVersion`: an older macOS gets Apple's "not supported" message instead of a control plane that cannot start.
- Packaging uses only the pinned programs: each one already in `vendor/` is checked against its own SHA-256 (`programSha256`) before electron-builder copies and signs it, so a stale or altered copy fails the build.
- Electron fuses: no `ELECTRON_RUN_AS_NODE`, no `NODE_OPTIONS`, no `--inspect`, the app loads only from its asar and checks the asar's integrity, cookies encrypted.
- The asar integrity check covers only `app.asar`. The unpacked parts (the guard and the rest of the control plane, `@repo/server` and its dependencies, Postgres) and `vendor/` rely on the app's code signature instead: they are sealed resources of the bundle, so `codesign --verify --deep --strict` fails, and a notarised build is refused by Gatekeeper, if one changes.
- `grantFileProtocolExtraPrivileges` is off (DIW-113): the window's page is served by the main process at `https://app.<rpId>/` (§2.7c), never from `file://`, so no page gets the privileges Chromium gives `file://`.
- **Passkeys** (DIW-111) only in a build the owner signs with a provisioning profile: `APP_RP_ID`, `APP_TEAM_ID` and `APP_PROVISIONING_PROFILE` together (with `CSC_NAME`) give the app bundle `com.apple.application-identifier`, the team identifier and `keychain-access-groups` `<TEAM_ID>.com.nasraldin.mocastudio.webauthn` (Touch ID), plus Associated Domains `webcredentials:<rpId>` with `APP_PLATFORM_PASSKEYS=1` (iCloud Keychain passkeys; `APP_ASSOCIATED_DOMAINS_DEVELOPER=1` adds `?mode=developer`), embed the profile, and write the RP ID and keychain group under `diwan` in the app's package.json (`src/packaging/passkeys.ts`). Without them the build has password and recovery codes only. [14 §5](14-security-and-privacy.md) has the owner's steps.
- Signing and Gatekeeper: [14 §5](14-security-and-privacy.md). `apps/desktop/scripts/fresh-mac-check.sh` is the check for a fresh Mac (no Homebrew, Node.js or Docker; start, quit, start again, force-quit, start again).
- Limits: one architecture per build (the vendored programs are fetched for the build Mac). The Postgres libraries are copied as files, not links (their package ships them that way), so the app is about 875 MB unpacked, 333 MB zipped.

#### 2.7c Desktop shell (`apps/desktop/src/renderer`, DIW-113)
- **Page.** React + Vite, built to `dist/renderer` and served at `https://app.<rpId>/` from that folder only. The window has its own session partition (`persist:diwan-app`) whose `https` handler answers only that origin (`src/main/protocol.ts`: another origin, a path that leaves the folder or a type the page never loads is a 404; `http` is refused) and every answer carries the CSP `default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; connect-src 'none'`, so the page reaches no network: the API goes through the IPC bridge. Behind the CSP, the partition cancels every request that is not its own origin or a `data:` image (`webRequest.onBeforeRequest`, WebSockets included, which `protocol.handle` does not see) and refuses every browser permission (camera, location, notifications, devices, clipboard read). The origin is https under the WebAuthn RP ID because Chromium runs `navigator.credentials` only there: a custom scheme (`diwan://`, DIW-113) is refused, and so is the RP ID `localhost` from `https://app.localhost` (DIW-111 spike). The RP ID comes from `APP_RP_ID` (development), else `diwan.rpId` in the packaged package.json, else `moca.localhost`, a name that never leaves the Mac (`src/main/relying-party.ts`); the embedded API accepts ceremonies from `https://app.<rpId>` (Touch ID: Chromium reports the page's origin) and `https://<rpId>` (platform passkeys: Apple reports the associated domain). The route lives in the hash (`#/`, `#/runs/<id>`), so the page URL never changes; the IPC bridge answers only `https://app.<rpId>/index.html` in the main frame. Fonts (Geist, Geist Mono, Readex Pro) are bundled. DOM types are in `src/renderer/tsconfig.json` and `packages/ui` only.
- **Session.** The owner's session belongs to the main process (`src/main/session.ts`): the device key and the rotating refresh token are kept encrypted with `safeStorage` in `session.bin` in the data folder, the access token in memory. The page signs in with the password (`window.diwan.session`), calls only the owner routes in `PAGE_ROUTES` (`window.diwan.api.call`; the main process adds the bearer token, refreshes it once on 401 and signs out when the session is gone or locked) and never sees a token. The main process keeps one event stream (`src/main/event-stream.ts`, token as a subprotocol) and forwards `run.event`, `run.updated` and `runner.updated`; while it is down the page shows Offline. Its position is kept in `event-cursor.json` (per server URL), so a start reads only what it missed; a saved position past the log's end (`cursor_ahead`: the log was reset) starts again from 0. A frame that is not valid JSON or not a frame is logged and ignored.
- **Errors and free text.** A run `error` with a known `code` shows the desktop's own text in both languages (`run.error.<code>`); any other shows a general sentence with the original English under *Details*, as a left-to-right block. Titles, activity and timeline text from the owner or the agent are isolated (`<bdi>`), so either language reads in its own direction. A paused run's banner gives its `pauseReason`.
- **Language.** EN/AR is per device (`preferences.json` in the data folder, the Mac's language at first); the Language Switch changes `<html lang dir>` live, and the window controls move to the start side (top right in Arabic).
- **First run** (S12, DIW-111, [17 §3–4](17-first-run-and-project-lifecycle.md)). The window decides what to show from three things the main process owns: where Moca Studio runs (`connection` in `preferences.json`: none until A2, `this_mac` or `server` with its checked URL; `src/main/connection.ts`), the API's `getAuthStatus`, and the session. No choice yet → A1; no owner → B1 on the chosen place; signed in without a workspace (`listWorkspaces` empty) → B2; owner but signed out → Sign in; otherwise the shell. **The embedded control plane starts only once the owner picks "On this Mac"** (and at every launch after that), so a Mac that uses a server never runs one; the owner fills in B1 while it starts. On this Mac the app hands the embedded server's setup code to `createOwner` itself; on a server the owner types the one `docker compose logs server` printed. The page creates the owner, signs in with a recovery code, and runs the passkey ceremonies through the bridge (`session.createOwner`, `signInWithRecoveryCode`, `passkeySignInOptions` → `navigator.credentials.get` in the page → `signInWithPasskey`, `passkeyRegistrationOptions` → `navigator.credentials.create` → `addPasskey`); the challenge id stays in the main process. The recovery codes reach the page once, for B1c, and are saved through the macOS save panel or the clipboard (`dialog.saveText`, `dialog.copyText`). Signed out, `session.bin` keeps the device credential and the owner's preferred name without a refresh token, so signing in again is a known device and Sign in greets the owner by name. The flow is one state (`src/renderer/first-run/flow.ts`) rendered as a scripted Conversation or as Step by step; nothing in it talks to an AI.
- **Not yet:** the embedded runner on this Mac (runs go to any enrolled machine; DIW-112 scans and enrolls this Mac), the composer and Take over (S04), Pause all.

- **Web** (`apps/web`): the same React app (shared `packages/ui`) built for the browser; no terminals.
- **iOS** (`apps/ios`): SwiftUI; generated Swift client from OpenAPI; APNs; ActivityKit; WidgetKit.
- **CLI** (`apps/cli`): thin client over the same API.

## 3. Key flows

### 3.1 Task execution

```mermaid
sequenceDiagram
  participant Disp as Dispatcher
  participant TW as TaskWorkflow
  participant Pol as Policy
  participant Run as Runner+Adapter
  participant GH as Code host
  participant U as You

  Disp->>TW: start(task) when dependency-ready & capacity
  TW->>Pol: decide(agent.run.start)
  Pol-->>TW: auto
  TW->>Run: implement(task, profile=Builder)
  Run-->>TW: events… checkpoint, finished(success)
  TW->>Run: git.push + open PR
  TW->>Run: review(task, profile=Reviewer, other provider)
  Run->>GH: PR review comments
  GH-->>TW: CI status (webhook)
  TW->>Run: qa(task, profile=QA) → criteria evidence
  TW->>Pol: decide(git.merge, branch=main)
  Pol-->>TW: ask (locked at Global)
  TW->>U: Approval card (all clients + push/Telegram)
  U-->>TW: approve (Face ID)
  TW->>GH: merge
  TW-->>Disp: task Done → unblock dependants
```

### 3.2 Rate limit & handoff
1. Adapter emits `rate_limited { resetAt }`.
2. Runner checkpoints: commit WIP, update `HANDOFF.md`, push branch.
3. Workflow marks provider account **Cooling until resetAt** (ProviderCooldownWorkflow).
4. Policy `provider.fallback` decides: Auto/Notify → next provider in chain; Ask → approval; Off → task waits.
5. New run starts on the same branch with the handoff note as its first context.
6. Notification (Info by default): *"Claude limit reached — Codex took over AJR-142."*

### 3.3 Question from an agent
Adapter emits `question` → run status *Waiting* → task shows **Needs you** → notification with inline answer (iOS, Telegram) → answer delivered via `adapter.send` → run resumes. Other tasks keep running.

## 4. Data & storage

| Store | Content | Retention |
|---|---|---|
| PostgreSQL | Workspaces, projects, work items, runs, approvals, policies, settings (versioned), notifications, usage, audit events | Forever (small) |
| PostgreSQL `events` table | Append-only event log (source for projections and audit) | Forever; run logs compacted after 90 days |
| Object storage (local disk / MinIO) | Full run logs, screenshots, artifacts | 90 days default |
| Temporal | Workflow histories | Per Temporal retention (30 days) |
| Runner disk | Worktrees, local logs | Cleaned after merge |

## 5. Deployment (personal)

**Temporal in production.** The open-source Temporal Service supports self-hosted production deployment; neither production use nor choosing Moca Studio Enterprise requires a paid Temporal licence. Consumers may optionally use Temporal Cloud. The desktop’s current `temporal server start-dev` configuration is a development service, distinct from the self-hosted server deployment below. Moving to production means configuring and operating the service appropriately, not activating an Enterprise licence. See [Temporal’s production guide](https://docs.temporal.io/production-deployment) and [the stack’s licensing notes](13-tech-stack.md#temporal-production-use-and-licensing). This does not certify Moca Studio’s unfinished workflows or deployment as production-ready.

```
homelab / VPS (Docker Compose, deploy/docker-compose.yaml)
├─ postgres       (moca, temporal, temporal_visibility)
├─ temporal       (temporalio/server, Postgres persistence) + temporal-ui (optional, loopback)
├─ moca-server   (Go node API; workers for server-side activities and notifications are planned and not yet in the Compose server)
├─ backup         (nightly pg_dump sets)
└─ minio          (optional, artifacts; not yet in the Compose file)

each dev machine
└─ moca-runner  (launchd service) — or embedded in the desktop app

network: Tailscale tailnet (server, runners, iPhone, laptop)
```

**Compose stack** ([deploy/README.md](../deploy/README.md), DIW-115). `docker compose up -d --wait` in `deploy/` is the whole install: a one-shot `secrets` step makes the Postgres superuser and role passwords (hex) and the server secret key (base64 of 32 bytes) as files in the `secrets` volume, each owned by the one image user that reads it; Postgres creates the roles `diwan` and `temporal` (neither superuser nor CREATEDB) and their databases; one-shot admin-tools steps create or upgrade Temporal's schemas and its `default` namespace (30-day retention, §4); the server image is the Go node (multi-stage, non-root uid 10001); it applies its migrations before it listens and is healthy only when `GET /v1/health` is 200. No secret is ever in the Compose file, the environment Docker shows or the logs: the server's entrypoint and Temporal's wrapper read the password files into their own process. Every image is pinned by version and digest; long-running services run with a read-only root filesystem, no capabilities and `no-new-privileges`. Postgres and Temporal are on an internal network with no published port; the API alone is published, on `127.0.0.1:4310` by default (any address but loopback or a Tailscale one, `0.0.0.0` included, is refused unless `APP_PUBLISH_ALL_INTERFACES=yes`). Clients reach it over Tailscale: `tailscale serve` (https on the MagicDNS name, recommended) or publishing on the tailnet IP (http, which clients and runners accept only for a node the local tailscaled lists, [14 §3c](14-security-and-privacy.md)). Either way the name or IP goes in `APP_ALLOWED_HOSTS`.

**Backups.** The `backup` service writes one nightly set a night (`APP_BACKUP_AT`, local time in `TZ`, default 02:30 UTC; a time the clocks skip runs at the first minute after the change, a doubled one once), and a catch-up set at start when there is none, the newest is older than 26 hours or a night was missed: a custom-format `pg_dump` of each of the three databases, each read back with `pg_restore --list`, plus `SHA256SUMS` and `MANIFEST`, renamed into place only when complete. It keeps the newest 14 nightly sets, and labelled sets (manual, pre-restore) under their own limit so they never push out the nightly history, and is unhealthy when the newest is older than 26 hours; it does not wait for the server, so backups continue while the server is unhealthy. Each dump is consistent per database; for one snapshot across the three, stop the server and Temporal first. `moca-restore` holds the backup lock for its whole run, verifies a set (optionally against an operator-kept SHA-256 of its `SHA256SUMS`, since a checksum inside the set catches corruption, not tampering), closes the databases to their roles (`REVOKE CONNECT`; reopened on exit or a catchable signal, and by the `db-access` step of the next `up` after a kill), refuses while the server or Temporal is still connected, saves the current databases as a `pre-restore` set, then re-creates each database and loads it with `pg_restore` connected as the database's own role, never the superuser. The server secret key is never in a set: it is kept apart and imported into a fresh stack before its first start. Copying the sets to the homelab backup target is the operator's (`APP_BACKUP_DIR`).

**Connecting a desktop** (A2 "On my server", [17 §3](17-first-run-and-project-lifecycle.md)). `checkServer(url)` in `apps/desktop/src/server-connection` applies the runner's transport rule (`resolveServerUrl`, ADR-0015) to the URL, then calls `getHealth` and `getAuthStatus` through their contract routes and answers `create_owner` (with `setupCodeRequired`) or `sign_in`, or a typed `ServerConnectionError` (`invalid_url · insecure_url · unreachable · tls_failed · not_app_server · not_ready · forbidden`). B1 then creates the owner through the owner session (`apps/desktop/src/main/session.ts`), with the setup code from the server's stderr. The rule is checked again before every request and before the event stream connects (a tailnet URL's verdict is kept for 30 s), because Tailscale can stop between A2, B1 and a relaunch: while it refuses, nothing is sent (no password, setup code or token) and the server shows as offline.

## 6. Failure modes

| Failure | Behaviour |
|---|---|
| Runner machine sleeps/offline | Runs on it pause (heartbeat timeout); dispatcher may resume on another runner from the last checkpoint if the repo is available there |
| Server restarts | Temporal resumes workflows; runners reconnect and replay buffered events |
| Provider outage / limit | Cooling + fallback per policy |
| Planner output invalid | Rejected by schema validation; retried with a different provider; never applied partially |
| Code host unavailable | PR/MR/merge steps retry with backoff; task shows *Waiting on GitHub/GitLab* |
| Provisioning step fails | Workflow stops at the step with a fix-it action; retry resumes from it; created repos are never auto-deleted |
| Phone offline | Approvals wait; escalation to the next channel per routing |
| Embedded part crashes or hangs (Mac mode) | Restarted with backoff; a crash loop stops everything with `crash_loop` and **Try again** (§2.7a) |
| Desktop app force-quit or crashes (Mac mode) | Guards stop Postgres and Temporal, the API exits; the next start cleans up anything left (§2.7a) |

## 7. Community platform direction

[ADR-0016](adr/0016-community-and-enterprise.md) extends the personal control plane into a complete Community engineering platform. The three-plane separation remains useful: clients present work, the control plane accepts authoritative changes, and runners execute authorised work. The single-owner API and storage boundaries described above are the current foundation, not the final collaboration design.

| Concern | Ownership and next design |
|---|---|
| Collaboration | Project membership, human roles and authority across nodes: [collaboration](platform/collaboration-and-authority.md). A runner is not a second project authority. |
| Intelligence and databases | Revision-aware code graphs/search and scoped database access: [intelligence and Database Studio](platform/intelligence-and-databases.md). Define index locations and data access before implementation. |
| Execution, QA and delivery | Isolated runtime adapters, test cases/evidence and environment-specific deployments: [quality and environments](platform/quality-and-environments.md). Worktree isolation alone does not satisfy OS isolation. |
| External systems | Versioned authority mappings, connector state, sync and migration: [integrations](platform/integrations-sync-and-migration.md). External task state cannot overwrite Git/CI evidence. |
| Files and evidence | Editors/viewers and permission-checked artifacts: [documents](platform/documents-and-artifacts.md). Declare storage, preview and export boundaries. |
| Enterprise | Optional modules through public APIs; no private imports in Community: [extensions and distributions](24-extensions-and-distributions.md). |

Retain TypeScript, pnpm/Turborepo, Fastify, Zod, PostgreSQL/Drizzle, Temporal and the existing adapter seam. The approved target selects Neo4j for graph knowledge and capability-based environment providers in ADR-0017/0018. pgvector remains proposed; replication protocols, exact provider support and extension loading need their own implementation designs. Do not interpret a selected product tool as an already installed dependency.

Community must function as a standalone installation without a vendor cloud. Team use adds authenticated access and explicit project authority, not an assumption that every installation replicates everything. Resolve node identity, conflicts, authority transfer and revocation before distributed writes ship. Enterprise adds organisation-wide control without replacing Community's project-level permissions or execution path.

## 8. Approved platform ownership

PostgreSQL owns transactional work and events; Temporal owns durable workflow history; Neo4j holds rebuildable architecture knowledge projected through durable jobs/outbox. Runners own scoped process/environment/device execution. Server services own membership, grants, authoritative state and reconciliation. Clients render and request typed actions; neither an LLM nor a renderer is an authorisation boundary.

See [execution](platform/execution-environments.md), [collaboration](platform/collaboration-and-authority.md), [architecture graph](platform/architecture-intelligence.md), [QA](platform/quality-engine.md), [delivery](platform/deployment-and-releases.md) and [sync](platform/connector-sync-and-migration.md) for domain contracts and evidence. These extend the architecture above without claiming its scaffold workflows are implemented.
