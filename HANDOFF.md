# HANDOFF · DIW-107 Embedded control plane

Branch `diwan/DIW-107-embedded-control-plane` from `origin/main` 0d1ca92.

Contract (docs/15): "Fresh Mac: app starts everything with no Docker; restart-safe." Duties from
docs/03 §2.1 (supervisor polls `GET /v1/health`, embedded secret key from the macOS Keychain),
docs/14 §3 (setup code shown in the app window when embedded), docs/17 A2 (data in
`~/Library/Application Support/Diwan`). Behaviour as built: docs/03 §2.7a.

## Status

Done; PR #26 open for review. Merged origin/main 4f2f80a (DIW-512: catalog validator) —
new `controlPlane.*` copy passes `validateCatalog`; ICU fixture regenerated. Coordinator handles review, HANDOFF removal and merge.

- [x] Plan (first commit)
- [x] `@diwan/server/embedded` child entry + `requireSetupCode`
- [x] Supervisor, components, guard, lock, state, secret key, logs (`apps/desktop/src/control-plane`)
- [x] Electron layer (`apps/desktop/src/main`): single instance, data dir, safeStorage, IPC, preload
- [x] Vendored Temporal CLI 1.10.0 + Node.js 26.13.0 (SHA-256 pinned)
- [x] i18n `controlPlane.*` EN + AR
- [x] Unit, integration (real processes) and Electron e2e tests
- [x] Docs: 03 §2.1 / §2.7a / §6, 13, 14 §1–§3, 17 A2, `.env.example`
- [x] Coordinator's security findings (setup code always required embedded; Temporal auth
      investigated → named residual risk)

## Decisions (with cost if wrong)

1. **API in a vendored Node.js child, not Electron main.** Electron 45.2.3's runtime (Node
   24.22.2, BoringSSL) throws `Argon2 algorithm not supported`; owner passwords are argon2id
   (ADR-0014). docs/03 said "in-process"; it now says `startServer` runs in-process inside a
   Node child (`@diwan/server/embedded`, options + secret key over IPC). Cost: +~110 MB app size
   for Node.js, one more process. If wrong (e.g. Electron gains argon2), the child can be
   swapped for an in-process call; the protocol is small. Rejected: WASM argon2 (new dependency,
   contradicts ADR-0014), `utilityProcess` / `ELECTRON_RUN_AS_NODE` (same BoringSSL).
2. **Temporal CLI vendored at build/dev time, pinned by SHA-256** (from the release's
   `checksums.txt`; no GitHub attestations exist for temporalio/cli). Verified before extraction,
   nothing downloaded at run time. Rejected: first-run download (needs network on a fresh Mac,
   run-time executable download is attack surface); the TS SDK's ephemeral server
   (`sdk-core/crates/sdk-core/src/ephemeral_server/mod.rs` downloads from
   `https://temporal.download/…` with **no checksum check**, test-oriented, native core-bridge
   dependency). Cost if wrong: upgrading needs a manifest change (version + 4 URLs/SHAs).
3. **Guard process around Postgres and Temporal.** Stops them when the app's IPC channel
   closes, so even SIGKILL / force-quit leaves nothing (tested). Plus start-up reaping of
   leftovers by pid + command line. Cost: two tiny Node processes.
4. **Native Postgres binaries used directly** (resolved through `embedded-postgres`), not its
   class: importing `embedded-postgres` installs process-wide `exit-hook` SIGINT/SIGTERM handlers
   that call `process.exit` and would cut the ordered shutdown short.
5. **Setup code always required embedded** (coordinator decision on finding 1). `startServer`
   option `requireSetupCode`; Compose unchanged. The code goes to the window over the
   sender-checked IPC bridge only, never into a status or log.
6. **Temporal dev server has no auth** (finding 2). Checked `temporalio/cli@v1.10.0`
   `internal/devserver/server.go`: `conf.Global.Authorization` and TLS are never set from flags
   (no-op authorizer), `start-dev --help` has no TLS flags, listening is TCP via `--ip` only.
   No real control is possible without a custom Temporal build, so it is recorded as a named
   residual risk in docs/14 §2, tied to DIW-402 (runner sandbox must block agents from loopback
   control-plane ports and the data folder) with a follow-up proposal (mTLS on a custom
   `go.temporal.io/server` build, or a Unix-socket-only frontend). Implemented what is possible:
   loopback-only on every port (tested per pid with lsof), `--headless`, HTTP API limited to its
   own loopback Host (`frontend.httpAllowedHosts`, tested: forged Host → 403), data folder 0700.
7. **Dev runs use `Diwan Dev`** (app name and data folder) so running from source never touches
   the real `Diwan` data or its Keychain item.
8. **Electron needs no `allowBuilds` entry:** 45.x has no install script; it downloads lazily on
   first use and verifies against the bundled `checksums.json`.
9. **Ports**: chosen on first run and persisted (API prefers 4310), re-chosen only if taken.
10. **Half-initialised PGDATA is moved aside, never deleted** (`postgres.incomplete-<ts>`).

## Review round 2 (Codex review at 772c33c + R4)
- **R1** lock takeover race → replaced the file-content lock with a kernel-held lock
  (macOS `open(2)` `O_EXLOCK|O_NONBLOCK` flock on `control-plane/`, `O_EXLOCK` = 0x20 from the
  SDK's `sys/fcntl.h`; Linux abstract Unix socket). No takeover path exists any more.
  `lock.regression.test.ts` reproduces the interleaving (A holds, B moves A's lock file
  aside, C acquires); old code let C in, new code refuses. `lock.test.ts`: 3 processes contend
  → one holder; holder killed -9 → free at once.
- **R2** initdb runs under the guard as a tracked child; `stop()`, the abort signal and a
  start timeout end it; the supervisor awaits a cut-off start before stopping. Tests (all
  failed on the old code): start timeout during slow initdb → no process + lock free after
  stop + next launch moves the folder aside and starts; `stop()` during initdb; app SIGKILL
  during initdb → nothing left.
- **R3** RotatingLog forgets its fd before closing it (also inside rotation), `close()` is
  idempotent and never throws, a failed rotation reopens on the next write. Tests: no EBADF;
  a reused fd number is never closed.
- **R4** root cause: my integration test "recovers after an unclean exit" SIGKILLs the app
  **and** both guards to create real orphans; in four early runs (23:25–23:27) it failed on an
  assertion before the recovering control plane ran, so nothing reaped them (each folder's log
  ends at `phase ready`, no stop). Gaps fixed: (1) if a guard dies, `spawnGuarded` now stops
  its program itself (pid checked against the command line) and `exited` resolves only after;
  tests failed first. (2) Test teardown is kill-safe: all test folders live under one per-run
  root; global teardown stops and reports anything still running under it, then deletes it;
  the orphaning test also cleans up in `onTestFinished`. The 8 orphans were killed and their
  folders removed. Residual (documented, docs/03 §2.7a): if the app and a guard are killed
  at the same moment, the program lives until the next start on that folder reaps it.

- Observed once: `vendor.test.ts` › *downloads, verifies…* timed out connecting to its own
  127.0.0.1 HTTP server (undici 10 s connect timeout) during a full `pnpm verify` on a heavily
  shared machine; it passed 5/5 in isolation and in the next full `verify`. If it recurs in CI,
  give that test's fetch more time rather than retrying.

## Review round 3 (Codex at e9e7742: R5–R7)
- **R5** teardown selected by `command.includes(root)`. Now `test/teardown.ts`
  `selectLeftovers`: only programs the tests start (node, postgres, temporal, `/bin/sh`) with a
  path argument inside the run root (path boundary), and each signal re-checks the identity
  (pid + `lstart` + program + exact path argument). `test/teardown.test.ts` failed on the old
  rule (selected `<root>-outside` and a `tail -f` observer).
- **R6** guard-death cleanup checked only `command.includes(program)`. `ProcessIdentity`
  (processes.ts): pid, start time captured at spawn, program (first word, or second after an
  interpreter), and a whole-word data-folder marker; `terminateIdentified` re-validates before
  every signal including SIGKILL. Used by the guard-death cleanup, the stop fallback, postgres and
  temporal reaping and test teardown. Test *never signals a process that runs the same program
  for another data folder* failed on the old code.
- **R7** an initdb orphaned when the app and its guard both die. The guard writes the initdb pid
  to `run/initdb.json` synchronously at spawn (`--record`); the app adds the start time; the
  next start reaps it (identity-checked) before judging or moving PGDATA. Integration test *is
  stopped before the next start moves PGDATA aside and initialises again* failed on the old
  code. Residual window: between `spawn()` returning in the guard and its synchronous write
  (microseconds).
- **CI skip:** the one skipped desktop test on ubuntu is the Electron e2e
  (`e2e/app.e2e.test.ts`, `describe.skipIf(process.platform !== "darwin")`, logs
  `app.e2e: skipped on linux; the embedded control plane is macOS-only`). Legitimate: embedded
  mode is the Mac mode (docs/13) and needs the Keychain via safeStorage, which on Linux would
  use the `basic_text` fallback that the app refuses; the runner also has no display. Covered
  locally on macOS (evidence in the PR).

## Review round 4 (Codex at 003966e: R5, R6, R8, R9, R10) — coordinator decisions applied
- **R6** identity = pid + exact whole command line + start time. The command line is rebuilt
  from the exact argv we spawn (`commandLine(program, args)`, the same argv builders used for
  spawning postgres, initdb and temporal) and compared for equality with `ps -ww -o command=`;
  no markers, no interpreter rule. Records must carry pid, startedAt and command (no PID-only
  record path); the reaper also requires `record.command === expected`. `postmaster.pid`: exact
  ours → stop; mentions our PGDATA but not exact → left alone; unrelated or gone → stale file
  removed. On the old API the probe stopped the other folder's process.
- **R8** `spawnGuarded`: identity arrives with the guard's `spawned` message; both derived
  promises are handled; a program that cannot start surfaces once via `exited` (guard 127).
  Test runs in plain Node; failed on old code (caller exit 1).
- **R9** guard installs stop handlers before spawning; captures its child's start time itself;
  publishes the record atomically (temp in the same 0700 folder, fsync, rename, folder fsync);
  on any failure stops and awaits the child and exits 70. Also fixed: the guard's own
  `disconnect` after a normal exit no longer overwrote the program's exit code. Tests failed on
  old code (exit 1, no stop).
- **R5** teardown stops only registered identities: fixtures (helpers append to
  `<testRoot>/registry.jsonl`) and programs with a guard record under the root; scanning is
  report-only. Test: a registered and a recorded process are stopped, an independent Node
  observer of a file under the root is not; the old selection picked that observer.
- **R10** documented in docs/03 §2.7a; test shows a stored start time from another time zone
  never matches and nothing is signalled (fail-safe).
- Tests now build two tiny C helpers with `cc` (a waiter and an initdb stand-in) so `ps`
  shows exactly the argv; a shell script would show `/bin/sh <script> …`.

## Review round 5 (Codex at b91301d: R11)
- **R11** the app dying while the guard read its child's identity made the guard's
  `process.send` fail asynchronously (EPIPE) with no handler: the guard crashed and left its
  program. Now the guard installs `process.on("error")`, sends only while `process.connected`,
  with a callback, and any IPC failure takes the stop path (program stopped, record removed when
  no app is left to do it, exit 71). Audit of every IPC write: the API child (`apps/server`
  embedded main) sends only while connected with a callback, and `runEmbedded` stops on `error`;
  the app side (`server.ts`) keeps a persistent `error` listener on the API child and sends
  `start`/`stop` with callbacks (a failed `stop` falls back to SIGTERM).
  Regression tests failed first: guarded.test *the guard stops its program and exits instead of
  crashing on the dead IPC channel* (parent SIGKILLed while a preload holds the guard inside its
  `ps` call; old code left the program alive), and server run.test *stops the server on an IPC
  error event instead of crashing* (old code threw EPIPE).

## Review round 6 (Codex at ea17e6a: R12)
- **R12** a guard whose app died removed its record on exit; after a restart that path could
  already hold the replacement guard's record. Now the guard never deletes a record; only the
  owning app removes it after the guard has exited. Each guard gets its own path,
  `run/<part>.<uuid>.json` (chosen by the app), and recovery (`reapRecords`) scans every
  record of a part: exact match → stop; program gone → remove; still running but not what we
  would start → keep, never signal. Regression test (failed first): guarded.test *leaves a
  replacement guard's record at the same path untouched* (reviewer's interleaving, both guards
  given the same path on purpose, a preload pinning the old guard at any removal).

## Dependencies added (exact, catalog)
- `electron` 45.2.3 (desktop dev dependency; docs/13 Desktop; ADR-0014 needs ≥ 45)
- `playwright-core` 1.65.0 (desktop dev dependency; docs/13 Tests: Playwright)
- Desktop now also uses existing catalog entries: `embedded-postgres`, `pg`, `pino`, `zod`,
  `@types/pg`, workspace `@diwan/server`, `@diwan/i18n` (test).
- Vendored (not npm): Temporal CLI 1.10.0, Node.js 26.13.0 — `src/vendor/manifest.ts`.

## Open questions / follow-ups
- **Packaging → DIW-107b** (new docs/15 row, coordinator decision; the fresh-Mac part of
  DIW-107's AC moves there, DIW-107 covers the control plane from source): copy `apps/desktop/vendor/<tool>/<version>/<platform>`
  into `Resources/vendor`; `asarUnpack` the guard, `embedded-postgres` binaries and
  `@diwan/server` (+ its node_modules) so the vendored Node can run them; sign the vendored
  Node, Temporal and Postgres binaries with the app identity for notarisation (they are
  ad-hoc/linker-signed upstream). Until then the app runs from source only.
- **True fresh-Mac run** (no Homebrew/Node/Docker) in a Tart VM → DIW-107b; evidence here is
  from this Mac with an empty `DIWAN_DATA_DIR`. Notarised signing stays with the owner.
- **DIW-111** must set `allowedOrigins` / `webauthn` (renderer origin, RP ID) on
  `EmbeddedControlPlane`; they are passed through but unset today.
- **DIW-108** gets Temporal's address from `EmbeddedControlPlane.temporalAddress()`.
- **Residual risk** (docs/14 §2): same-user processes can reach Temporal on loopback; closed by
  DIW-402 sandboxing; mTLS / custom Temporal build is a proposed follow-up task.
- The dev Electron binary created a Keychain item `Diwan Dev Safe Storage` on this Mac during
  the e2e run (and a `Diwan Probe DIW-107 Safe Storage` item from an early feasibility probe).

## Evidence
See the PR description (test names, e2e status transitions, `pnpm verify` summary).

## Final state (coordinator, 2026-11-09)
- Round 6 independent review at bcccc89: **APPROVE**. R1–R12 resolved across six rounds.
- Coordinator verification at bcccc89: desktop 15 files / 110 tests pass (no skips, macOS); server 324 pass at ea17e6a; CI green.
- Non-blocking follow-ups carried to DIW-107b:
  - R13 (nit): `records.ts:55` — a directory named like a record (`run/<part>.*.json`) makes `rm` throw and aborts that part's start; skip non-files in the scan. Also clean old `<record>.<pid>.tmp` files.
  - R14 (nit, docs): docs/03 §2.7a should say a record is also removed when its pid now runs something else (reused pid, timezone change, `ps` failure) — the accepted fail-safe residual.
- Owner-only: notarised signing; fresh-Mac VM run of the packaged app (DIW-107b); delete Keychain item "Diwan Probe DIW-107 Safe Storage".
