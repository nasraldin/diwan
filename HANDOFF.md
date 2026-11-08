# Handoff · DIW-108 · Runner daemon

Branch `diwan/DIW-108-runner-daemon` · docs/15 Phase 1 · size M.
Acceptance: FR-53/54 (docs/02); scan table matches installed tools; reconnect without losing events.

## Status
Plan written; implementation not started.

## Plan

### Public interfaces

**`packages/contracts`**
- `RunnerTool` gains `kind` (`agent` · `git` · `helper` · `runtime`) and `status`
  (`signed_in` · `signed_out` · `missing` · `ready` · `outdated`): exactly the S14 C1 table rows
  (Figma 66:2726: “Signed in”, “Not installed”, “Ready”). `name` is a tool id
  (`claude-code`, `codex`, `opencode`, `gemini-cli`, `git`, `gh`, `glab`, `node`, `pnpm`, `python`,
  `dotnet`, `swift`), `version` null when missing, `signedIn` kept.
- `ProviderAccount.runnerId` (nullable): the machine a `localCli` account lives on.
- Domain events `runner.updated` (Runner) and `provider_account.updated` (ProviderAccount).
- Routes: `createRunnerEnrollment` (owner, step-up) → one-time enrollment token `dwe_…`, 15 min;
  `enrollRunner` (public, needs the token) registers a runner with its Ed25519 public key;
  `createRunnerChallenge` (public) → single-use nonce, 60 s; `listRunners` (owner);
  `revokeRunner` (owner, step-up); `listProviderAccounts` (owner).
- Runner channel (WebSocket `GET /v1/runners/connect`, not in OpenAPI paths, like the event stream):
  `RunnerMessage` (runner → server: `hello`, `heartbeat`, `scan`, `run.events`, `run.accepted`,
  `run.rejected`) and `ServerMessage` (server → runner: `welcome`, `heartbeat.ack`, `ack`,
  `run.start`, `run.send`, `run.pause`, `run.stop`, `scan.request`). `RunSpec`.
- New `ApiErrorCode` `enrollment_invalid` (+ `error.enrollment_invalid` EN/AR).

**`apps/server`**
- Migration 0003: `runners`, `runner_enrollments`, `runner_challenges`, `provider_accounts`,
  `runner_runs` (which runner a run was dispatched to; event ingestion is refused for runs a runner
  does not own).
- `RunnerHub`: authenticates connections (challenge signed with the runner's private key), records
  hello/scan/heartbeat, upserts implicit `localCli` accounts, marks runners offline after 60 s
  without a heartbeat or on disconnect, ingests run events through `EventLog.append` (dedupe by
  runId+seq, already in DIW-105) and acks the highest stored seq; `startRun/sendToRun/pauseRun/
  stopRun` for the workflow layer (DIW-2xx) and the desktop (DIW-113).

**`packages/adapters`**
- `AgentAdapter` seam: `id`, `detect()`, `start(spec, context) → AsyncIterable<AdapterEvent>`
  (events without the envelope; the runner stamps `runId`, `seq`, `at`), `send`, `pause`, `stop`.
- `AgentProcess`: spawn in its own process group, line reader, interrupt, terminate
  (SIGTERM → grace → SIGKILL to the whole group), exit promise. Real process lifecycle, used by
  DIW-109/110.

**`apps/runner`** (library + `diwan-runner` CLI; embeddable by the desktop app, or launchd)
- `HomeFolder`: creates `~/Diwan` + `.diwan/{worktrees,logs,cache,outbox}` + `machine.json`
  (identity, no secrets); per-task worktrees under `.diwan/worktrees/<project>/<KEY>-<slug>` from the
  main clone; refuses any run directory outside them (FR-54).
- `scanTools()`: real probes (`--version`, `claude auth status --json`, `codex login status`,
  `opencode auth list`, Gemini credentials file / env, git ≥ 2.40), timeouts, no stdin, macOS
  `/usr/bin` shims checked with `xcode-select -p` first so no install dialog pops up.
- Identity: Ed25519 key pair from `node:crypto`; private key in the OS keychain (macOS `security`
  via stdin, Linux `secret-tool`); explicit `file` store (0600) for headless servers only.
- `Outbox`: durable per-run JSONL (fsync, group commit), ack cursor, replay after reconnect or
  restart; torn last line tolerated.
- `RunManager`: max concurrency, idempotent start, seq stamping, log file
  `.diwan/logs/<project>/<run-id>.log`, secret injection from the keychain + redaction of their
  values from logs and events, checkpoint commit + HANDOFF.md check on finish, cancel/pause/exit,
  unfinished runs from a previous process finalised as failed (retryable).
- `RunnerConnection`: challenge → signed WebSocket, hello, heartbeat 15 s, reconnect with backoff
  and jitter, replay outbox.

### Tests per acceptance criterion
- FR-53 / scan table: `scan.test.ts` with fake executables on a private PATH (installed, signed
  out, missing, outdated git) → exact table; plus a host test that the real `git`/`node` versions
  match. Server: signed-in agent → implicit `localCli` account `local:<tool>@<machine>`, signed out
  → state `error`.
- FR-54: `home.test.ts` creates the layout; worktree created from a real git main clone; main
  clone untouched; run dir outside worktrees refused.
- Reconnect: `reconnect.e2e.test.ts` — real embedded Postgres, server as a child process killed
  with SIGKILL mid-run, run keeps producing events, server restarted, runner reconnects, every
  event stored exactly once in order; second case restarts the runner from its outbox while the
  server is down.
- Auth: enrollment single use/expiry, signature replay refused, revoked runner closed.

### Decisions (with cost if wrong)
- **Runner credential = Ed25519 key pair, challenge-response** (no bearer secret on the wire after
  enrollment; the server stores only the public key). Enrollment token single use, 15 min, hash only
  (docs/14 §3a). New ADR-0015. Cost if wrong: replace the connect handshake; tables stay.
- **Commands travel over the runner WebSocket** via `RunnerHub`, not Temporal workers on runners.
  Cost if wrong: transport change only; RunManager unchanged.
- **Adapters yield events without envelope**; the runner owns `seq` (durable). docs/03 §2.5 updated.
- **Raw terminal output stays local** (`.diwan/logs`), normalised RunEvents stream to the server.
  Relay of raw output to clients is DIW-113's call (open question).

### Unknowns
- Push after checkpoint needs a per-run push credential (`mintPushCredential`, later); the runner
  commits the checkpoint locally only.
