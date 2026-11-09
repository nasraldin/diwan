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

## Review fixes (fresh-context review, all addressed in this PR)
- B1 frames: 1 MiB server frame limit, runner batches ≤ 512 KiB, event text ≤ 16,384 chars
  (runner shortens). Tests: server “closes a frame over 1 MiB with 1009 …”, “accepts a full batch
  of large events …”; e2e “replays a large backlog after an outage …” (fails without batching).
- B2 torn line without newline: newline restored (test fails without the fix).
- S1 outbox write failure: run still ends, slot freed; outbox refuses further appends but closes
  and removes; `run.refused` stops the run first. S2 every start failure is a typed refusal
  (`secret_missing`, `worktree_failed`, `runner_failed`); `RunSecret.ref` matches the keychain
  name rule. S3 `startRun` never resends a run with events or that ended; runner tombstones.
  S4 a refused run is freed. S5 waiting sockets capped per address (8) + per server (64),
  evicting from the busiest address; docs softened. S6 offline update skipped when a newer
  connection exists; heartbeat restores online. S7 revoke cuts the connection off at once.
  S8 commands run beside the message queue; one queue per socket. N1 probes killed with SIGKILL
  (the regression test does not isolate this on macOS). N2 no second `finished` on recovery.
  N3 missing meta.json tolerated. N4 reserved env names refused for secrets. N5 commands only to
  connections that said hello; connection re-read after assignment.
- Also found: ack cursor write racing outbox removal (serialised now); test agents used
  `process.exit()`, which truncates piped stdout.

## Codex review (R1–R10) and follow-up security findings, all fixed with tests seen failing first
- R1 transport: plain http only to loopback or a node the running local tailscaled lists (tailscale
  status --json); MagicDNS names replaced by the verified peer IP. `transport.test.ts`.
- R2 one redaction point in `RunnerConnection.send` over every secret value the process injected.
  `connection.test.ts` › “R2: redacts …”.
- R3 runner sockets stay pending (and under deadline) through verification; verifications run in
  pending-cap slots. `runners.test.ts` › “R3: …” (25 → ≤ 2 lookups).
- R4 lstat every path component before writes, re-check after mkdir. `home.test.ts` › “R4: …”.
- R5 run reserved synchronously. R6 stop/pause/shutdown reach starting runs. R7 run log errors fail
  the run (RunLog). R10 deleted/empty HANDOFF fails. `runs.test.ts` › “review regressions”.
- R8 bounds: AgentProcess read-ahead 1 MiB with stdout paused; run log waits for drain and stops at
  256 MiB; unacked events capped 64 MiB/run and 256 MiB total → `OUTBOX_FULL` error event + pause;
  outbox compaction (keeps last event) and streaming recovery. Tests in process/outbox/runs.
- R9 terminate kills the group even after the leader exited (grandchild test).
- PGID reuse: live probe before every group signal, group marked gone, never signalled again.
- EPERM fail-closed: one state machine (`alive | denied | gone`, all changes in `observe`).
  EPERM while the leader lives → denied, sticky; only an ESRCH probe after the leader is reaped
  clears it; EPERM after exit turns only `alive` into gone. The leader is SIGKILLed regardless;
  `ProcessGroupError` fails the run when members remain. Tests with a stubbed `process.kill`,
  including EPERM → leader exits → EPERM probe → still refused.
- Found on the way: resuming a closed line reader threw (“readline was closed”); concurrent
  terminate() raced on the refusal state.
- DIW-107 (#26) supervises programs with a guard process that kills them even on SIGKILL of the
  parent; reusing it for agents would close the “orphans after a runner crash” limitation
  (follow-up, not done here).

## Codex round 2 (all fixed with tests seen failing first, or documented as decided)
- R3 verification waiters leave the queue with their socket (evict, deadline, close, stop).
  `runners.test.ts` › "R3: waiters for a verification slot go when their socket goes, and on stop".
- R8 (a) own line splitter: lines over 1 Mi chars arrive in `cut` pieces; partial lines count
  toward the 1 MiB read-ahead (`process.test.ts` › "R8: a line with no newline …", 8 MiB line).
  (b) hard outbox cap: no reads while over it; stopped with OUTBOX_FULL after 30 s grace
  (`runs.test.ts` › "R8: the outbox cap is hard even when the agent ignores the pause").
- R11 the logger itself scrubs every injected secret (`redactingLogger` + `SecretRegistry`).
  `runs.test.ts` › "R11: the runner's own log …"; `connection.test.ts` › "R11: …".
- R12 folder fsync after renames and new files (`durability.syncDirectory`). `outbox.test.ts` › "R12".
- R13 send to a starting run → `run_not_ready`; only stop/pause/shutdown end it. `runs.test.ts` › "R13".
- PG2 EPERM never means gone; after reaping, re-probe up to 1 s (real zombie grandchildren answer
  EPERM on macOS, shown by the R9 real-process test), then `ProcessGroupError`. `process.test.ts` › "PG2".
- R1 TUN mode required; tailscale CLI only at fixed install paths. `transport.test.ts`.
- Documented residual risks (DIW-402 / decided): same-user replacement of the tailscale CLI or
  socket (R1), same-user symlink swap between check and `git worktree add` (R4), PGID reuse before
  the next probe (PG1: needs pid wrap to that id within the termination window; probe→signal has no
  await in between). Docs corrected: docs/14 §2/§3c, ADR-0015, docs/03 §2.4/§2.5, docs/06.

## Codex round 3 (fixed, tests failing first)
- R14 adapter stream always closed (iterator.return) on finished/break/error/stop; agent process
  ends. `runs.test.ts` › "R14: after finished, the adapter's cleanup runs…".
- R8a per-stream unfinished lines; limit checked before a newline is taken; "paused ⇒ queue not
  empty" enforced in the data path and in output(). `process.test.ts` › "R8: unfinished lines on
  both streams never stall…", "R8: no piece is longer than the line limit…", "R8: a reader that
  drained everything queued still gets the rest while output is paused".
- R8b cap deadline starts when a cap is crossed (after append and by a periodic check), pause()
  not awaited, deadline races next(). `runs.test.ts` › "R8: the stop deadline holds even when
  pause() never answers" and "… when the agent stops yielding after the cap".
- IPv6 addresses compared in canonical form (`transport.test.ts` › "matches IPv6 … however spelt").
- D1 docs/14 PG1 window wording corrected (no fixed bound; nothing probes at leader exit).

## Codex round 4 (fixed, tests failing first)
- R15 a cleanup that rejects fails the run with its (redacted) reason; one that hangs past 10 s
  aborts the run and fails it with `CLEANUP_TIMEOUT`; afterwards the runner always terminates
  every process group the adapter registered (`RunContext.register`, new in the seam).
  `runs.test.ts` › "R15: a cleanup that fails…", "R15: a cleanup that never ends…".
- R16 the cap deadline is an AbortSignal; each await adds and removes one listener, no reaction
  per event. `runs.test.ts` › "R16: a long run's heap does not grow…" (old: +837 KB over 3,000
  events; runner tests run with --expose-gc).

## Codex round 5 (restructured, tests failing first)
- One `finalizeRun` with fixed steps that always run (close stream → terminate registered groups →
  log failure → checkpoint/handoff → one `error` per failure, then exactly one `finished`);
  failures are a list (`RunFailure`, typed codes), never overwritten or suppressed, each logged.
- R17 a synchronous throw from `return()` is caught (return() is called inside an async function).
- R18 every group refusal is its own `PROCESS_GROUP` failure, even after a timeout or OUTBOX_FULL.
- `runs.test.ts` › "finalizeRun fault matrix (R17, R18)": 9 cases (clean, sync throw, reject,
  hang, group refusal, and combinations with timeout and OUTBOX_FULL); exactly one `finished`,
  every expected code present, the registered group terminated once. 8 of 9 failed on 446ca26.
- Observed: "replays a large backlog after an outage" hit its 30 s test timeout 2 times in ~24
  local runs while the machine was loaded; 0 in 20 runs afterwards. Not reproduced with logging.

## Review round 6 (fresh Claude reviewer)
- R19 iterator opened inside consume(); a throw there is ADAPTER_FAILED, registered groups still
  ended; the RUNNER_FAILED fallback also ends them. `runs.test.ts` › "R19: …" (failed on 970ed67).
- R20 a paused run with a missing handoff or a failed checkpoint stays paused, retryable error, no
  finished. `runs.test.ts` › "R20: …" ×2 (failed on 970ed67). docs/03 §2.5, docs/06 §5.
- R21 event messages carry no internal codes (codes in the log; fault matrix reads them there);
  final outbox-full reason `OUTBOX_FULL_STOPPED` asks for a retry; `CLEANUP_TIMEOUT` no longer
  claims processes were ended. These are runner-produced English event texts, not catalog
  strings (no i18n change).
- R22 docs/03: a cancelled run that also failed is checkpointed.
- E2E harness: pg clients with connectionTimeoutMillis, deadlines on server start and
  `runs.settled`, timeouts print stored count, last event types and per-phase timings.

## Merge with DIW-107 (origin/main a7777c8)
- Merged, no rebase. Conflicts in apps/server/src/app.ts, server.ts and test/server.ts were two
  independent additions (DIW-107's `requireSetupCode`, this branch's runner hub): both kept.
- No migration collision (DIW-107 adds none; ours stays 0003_runners).
- Runner ↔ Temporal: not wired. Per ADR-0015 §7 runs reach runners through the server's
  `RunnerHub`, so the runner needs no `temporalAddress()`. Follow-up: when workflows (DIW-2xx)
  start runs, their server-side activity calls `hub.startRun`. DIW-107's guard process could also
  end agents left behind by a runner crash (follow-up).

## Environment note
- While this branch was tested, 4 embedded Postgres and 4 Temporal dev servers from the DIW-107
  worktree were left running (ppid 1). Server tests intermittently saw “Connection terminated
  unexpectedly” then; a later full run passed 333/333. Not touched (another builder's worktree).

## Open questions / items
- **DIW-402**: agents run as the runner's OS user and can read the keychain themselves (runner
  key, provider keys). Recorded in docs/14 §2 and ADR-0015; needs a separate user or sandbox.
- Push after checkpoint needs `mintPushCredential` (code hosts, later).
- No HTTP route starts a run yet: workflows/desktop use `hub.startRun` (DIW-2xx, DIW-113).
- Workspace assignment of machines (C2) is not stored; `Runner.workspaces` is `[]`.
- `machine.offline` notification (docs/08) needs the notification service (later).
- Orphaned agent processes after a runner crash are not killed by pgid on restart (pid reuse risk);
  they die on SIGPIPE when they next write. DIW-107's guard process could close this (follow-up).
- A child that leaves its process group on purpose (`setsid`) escapes terminate (DIW-402).

## Final state (coordinator, 2026-11-09)
- Round 7 independent review at 2c2607d: **APPROVE** (seven rounds; R1–R22 + PG1–PG3 resolved or accepted as documented DIW-402 residuals).
- Coordinator verification at 2c2607d, uncached: server 352, runner 99, desktop 110 pass; reconnect e2e 12/12 (coordinator) + 12/12 (reviewer); CI green.
- Follow-ups (non-blocking): N1 docs/14 §2 should say failure codes appear in the runner log only; N2 drop the redundant `retryable` on paused notes. DIW-109/110 seam: adapters call `RunContext.register(agent)`, handle `cut` line pieces, declare `envAllowlist`. DIW-2xx workflow activities start runs via `hub.startRun`. Consider DIW-107's guard for agents orphaned by a runner crash.
