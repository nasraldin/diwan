# Handoff · DIW-108 · Runner daemon

Branch `diwan/DIW-108-runner-daemon` · docs/15 Phase 1 · size M.
Acceptance: FR-53/54 (docs/02); scan table matches installed tools; reconnect without losing events.

## Status
Implemented and tested; docs updated; review pass and PR next.

## Done
- **contracts**: `RunnerTool` gains `kind` + `status` (the S14 C1 rows: signed in / signed out / ready /
  outdated / missing, checked against Figma 66:2726); `RunnerToolName` (extensible);
  `ProviderAccount.runnerId`; events `runner.updated`, `provider_account.updated`; routes
  `createRunnerEnrollment` (step-up), `enrollRunner`, `listRunners`, `revokeRunner` (step-up),
  `listProviderAccounts`; runner channel messages `RunnerMessage` / `ServerMessage`, `RunSpec`;
  `ApiErrorCode.enrollment_invalid`; validation keys `enrollmentToken`, `runnerPublicKey` (EN + AR).
  Fixed a latent contract bug: `ApiIssue.message` refused keys with digits (`validation.base64url`).
- **server**: migration `0003_runners` (`runners`, `runner_enrollments`, `provider_accounts`,
  `runner_runs`); `RunnerStore`; `RunnerHub` (challenge auth, hello/heartbeat/scan, implicit
  `localCli` accounts, offline on disconnect/silence/start, run commands with typed errors,
  exactly-once run event ingestion + acks, `run.refused` for others' runs); routes.
- **adapters**: `AgentAdapter` seam (`AdapterEvent` without envelope, `RunContext`, `envAllowlist`,
  lifecycle contract), `agentEnvironment` allow-list, `AgentProcess` (process group, lines, stdin,
  interrupt, terminate with grace → SIGKILL).
- **runner**: `HomeFolder` (layout, machine.json, worktrees, path guard), `scanTools`, key stores
  (macOS Keychain via `security -i` stdin, Secret Service via `secret-tool`, explicit 0600 file
  store), Ed25519 identity, durable `Outbox` (fsync group commit, ack cursor, torn-line recovery),
  `Redactor`, `RunManager` (capacity, idempotent start, secrets, seq stamping, log file, checkpoint
  commit, HANDOFF.md check, stop/pause/send, recovery of runs left open), `RunnerConnection`
  (challenge, hello, heartbeats, watchdog, backoff, replay), `RunnerDaemon` + `enroll` (library),
  `diwan-runner` CLI (`enroll`, `start`, `scan`), transport rule.
- **docs**: ADR-0015; docs/03 §2.1 routes + §2.4 runner + §2.5 adapter seam; docs/04 Runner,
  RunnerTool, ProviderAccount; docs/06 §2a + §3; docs/13 runner row; docs/14 §1, §2, §3c;
  docs/17 §5 C1 scan table + layout.

## Verification
- AC FR-53 / scan table: `apps/runner/src/scan.test.ts` (exact 12-row table from stand-in CLIs on a
  private PATH; outdated Git, failing and hanging probes; real git/node versions on this machine).
  `diwan-runner scan` on the dev Mac matched `claude/codex/opencode/... --version` and auth probes.
  Implicit accounts: `apps/server/src/routes/runners.test.ts` › “turns signed-in agent CLIs into
  implicit localCli accounts …”.
- AC FR-54: `apps/runner/src/home.test.ts` (layout 0700, worktree under `.diwan/worktrees`, main copy
  untouched, path guard incl. symlink); `runs.test.ts` › “runs an agent in its sandbox …”.
- AC reconnect: `apps/runner/src/reconnect.e2e.test.ts` — server child process SIGKILLed mid-run,
  restarted; 63/63 events stored once in order; second case restarts the runner too. Mutation check:
  making the outbox drop its backlog fails the test.
- Security regressions: forged/idle socket flood still lets the runner in and writes nothing;
  replayed signature refused; agent env allow-list; transport rule table.

## Decisions (tradeoff · cost if wrong)
1. **Runner credential = Ed25519 key in the OS keychain, server keeps the public key** (ADR-0015).
   No bearer secret on the wire; db/backups useless. · Re-enroll machines if replaced.
2. **Per-socket server challenge** (after review): no timestamps (no clock trust), no per-runner
   challenge rows (nothing to clobber), waiting sockets capped at 64 with oldest-first eviction.
   Replaced first a HTTP challenge (lock-out risk) then a signed timestamp (clock trust). · Small.
3. **Transport rule**: https, loopback or Tailscale only. · A LAN-only http setup must use https or
   Tailscale; single-label MagicDNS names are refused (use the full `*.ts.net` name).
4. **Agent env allow-list** is part of the adapter contract (`envAllowlist` for extras). · An
   adapter may need to add variables its CLI reads (DIW-109/110 decide).
5. **Commands over the runner channel via `RunnerHub`**, not Temporal workers on runners. · Only
   transport changes if reversed.
6. **Adapters yield envelope-less events; runner owns seq** (docs/03 §2.5 updated).
7. **Raw output stays local** (`.diwan/logs`); normalised RunEvents stream to the server. Relaying
   raw terminal output to clients is DIW-113's call.
8. **localCli states**: signed out / uninstalled → Error, signed in again → Active, Disabled never
   overridden; account created only once seen signed in.
9. **Pause** ends the stream without `finished` (checkpoint emitted); the workflow decides resume.
10. **Checkpoint + HANDOFF.md check** implemented here (docs/06 §5); DIW-212 still owns pushing
   and anything further.

## Open questions / items
- **DIW-402**: agents run as the runner's OS user and can read the keychain themselves (runner
  key, provider keys). Recorded in docs/14 §2 and ADR-0015; needs a separate user or sandbox.
- Push after checkpoint needs `mintPushCredential` (code hosts, later).
- No HTTP route starts a run yet: workflows/desktop use `hub.startRun` (DIW-2xx, DIW-113).
- Workspace assignment of machines (C2) is not stored; `Runner.workspaces` is `[]`.
- `machine.offline` notification (docs/08) needs the notification service (later).
- Orphaned agent processes after a runner crash are not killed by pgid on restart (pid reuse risk);
  they die on SIGPIPE when they next write.
