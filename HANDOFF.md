# HANDOFF · DIW-107 Embedded control plane

Branch `diwan/DIW-107-embedded-control-plane` from `origin/main` 0d1ca92.

Contract (docs/15): "Fresh Mac: app starts everything with no Docker; restart-safe." Duties from
docs/03 §2.1 (supervisor polls `GET /v1/health`, embedded secret key from the macOS Keychain),
docs/14 §3 (setup code shown in the app window when embedded), docs/17 A2 (data in
`~/Library/Application Support/Diwan`).

## Findings that change the documented design

1. **The API server cannot run inside Electron's main process.** Electron 45.2.3 ships Node
   24.22.2 on BoringSSL; `crypto.argon2` exists but throws `Argon2 algorithm not supported`
   (checked with `ELECTRON_RUN_AS_NODE=1 electron t.cjs`). Owner passwords are argon2id from
   `node:crypto` (ADR-0014, no extra dependency), so `startServer` in Electron main would fail at
   the first `createOwner`. docs/03 §2.1 says "the desktop app's embedded control plane calls
   [`startServer`] in-process". **Decision:** the embedded control plane still calls
   `startServer({ databaseUrl, … })` in-process, but in a supervised child process running the
   official Node.js binary (pinned, SHA-256-verified, same version as `.nvmrc`), started through a
   new `@diwan/server/embedded` entry that takes its options (secret key included) over the Node
   IPC channel and exits when the channel closes. docs/03 and docs/13 are updated.
   Alternatives rejected: a WASM argon2 dependency (contradicts ADR-0014's "no extra dependency",
   changes server crypto for everyone); `utilityProcess` / `ELECTRON_RUN_AS_NODE` (same BoringSSL).
2. **Temporal's HTTP API accepts any `Host` by default** (DNS-rebinding exposure: a web page could
   rebind to 127.0.0.1 and start or terminate workflows). Checked: with
   `--dynamic-config-value 'frontend.httpAllowedHosts=["127.0.0.1:<port>"]'` a forged Host gets
   403 `Host not allowed`, loopback still gets 200. The supervisor always sets it, runs
   `--headless` (no Web UI) and binds every Temporal port to 127.0.0.1.

## Plan

### Packages and files
- `apps/server`
  - `src/embedded.ts` (new entry, export `@diwan/server/embedded`): child-process mode. Receives
    `EmbeddedStart` over IPC (Zod-validated), calls `startServer`, replies `listening` /
    `setup_code` / `failed`; logs (pino, server redaction) to stdout; stops on `stop`, SIGTERM or
    IPC disconnect (parent died → no orphan).
  - `src/logger.ts`: `createLogger` gains an optional `service` name; exported from the index.
- `apps/desktop`
  - `src/control-plane/` — plain Node, **no Electron import**, unit + integration tested:
    - `layout.ts` data-dir layout; `state.ts` persisted `control-plane/state.json` (ports,
      Postgres password, init flags; 0600, atomic writes).
    - `lock.ts` data-dir lock (`control-plane/lock`, pid; stale lock taken over).
    - `rotating-log.ts` size-bounded rotating log files (pino destination + child output).
    - `guard.ts` tiny Node script every native child runs under: forwards the stop signal,
      SIGKILLs after a grace period, and stops the child when the parent's IPC channel closes
      (Electron force-quit → no orphan Postgres/Temporal).
    - `processes.ts` spawn-through-guard, pid liveness, `ps` command lookup, orphan reaping.
    - `postgres.ts` initdb on first run (marker written after success; half-initialised
      PGDATA without the marker is removed and re-initialised), stale `postmaster.pid` handling
      (orphan postgres on our PGDATA → fast shutdown; pid reused by another program → file
      removed), TCP-only on 127.0.0.1 (`unix_socket_directories=''`), `diwan` database created
      idempotently, health = `SELECT 1`.
    - `temporal.ts` `temporal server start-dev --db-filename <dataDir>/…/temporal.db --ip
      127.0.0.1 --headless` + allowed hosts; ports chosen once and kept (re-chosen if taken);
      orphan reaping by recorded pid + command line; health = gRPC `grpc.health.v1.Health/Check`
      over `node:http2` (no new dependency).
    - `server.ts` the API child (`node <@diwan/server/embedded>`), health = `GET /v1/health`.
    - `secret-key.ts` 32-byte key generated once, stored encrypted by an injected
      `KeyProtector`; never regenerated over an unreadable file (typed error instead).
    - `supervisor.ts` `ControlPlane`: ordered start (postgres → temporal → server), readiness
      gates with timeouts, periodic health checks (dependants are not judged while a dependency
      is down), restart with exponential backoff (1 s → 30 s cap), crash-loop cut-off (5 restarts
      in 5 min → `failed` with `crash_loop`), `retry()`, ordered stop (server → temporal →
      postgres), status stream (`subscribe`), setup code kept out of status and logs.
    - `status.ts` typed `ControlPlaneStatus`, `ControlPlaneErrorCode`, i18n message keys.
    - `vendor.ts` + `vendor.json` pinned Temporal CLI 1.10.0 and Node 26.13.0 per platform
      (archive SHA-256 from upstream `checksums.txt` / `SHASUMS256.txt`, plus extracted-binary
      SHA-256); download → verify → extract → verify. `pnpm --filter @diwan/desktop vendor`.
  - `src/main/` — thin Electron layer: `main.ts` (single-instance lock, data dir
    `DIWAN_DATA_DIR` override, "Diwan Dev" name/data dir when not packaged, wiring, ordered quit
    on `before-quit`/SIGTERM/SIGINT), `safe-storage.ts` (`KeyProtector` on
    `safeStorage.encryptStringAsync`/`decryptStringAsync`, refuses Linux `basic_text`),
    `ipc.ts` (sender-checked handlers), `preload.cts` (`window.diwan.controlPlane`:
    `getStatus`, `onStatus`, `retry`, `getSetupCode`), `api.ts` (types for DIW-113/111).
    The window loads an empty page; DIW-113 owns the renderer.
- `packages/i18n`: `controlPlane.state.*` and `controlPlane.error.*` keys, EN + AR (docs/19 §6),
  tests tie them to `ControlPlaneErrorCode`.
- Docs: docs/03 §2.1 Modes + §2.7 + §6, docs/13 (embedded row, allowBuilds, vendored
  binaries), docs/14 (secret key, loopback), docs/17 A2 (layout), `.env.example`
  (`DIWAN_DATA_DIR`).

### Dependencies (docs/13 names each for this layer)
- `electron` 45.2.3 (exact; ADR-0014 needs ≥ 45). `allowBuilds: electron: true`: its postinstall
  downloads the Electron zip and verifies it against `checksums.json` inside the npm tarball,
  whose integrity the lockfile pins.
- `playwright-core` 1.65.0 (exact; Playwright, docs/13 Tests) for the Electron launch e2e;
  no install script, no browsers.
- `pg`, `pino`, `embedded-postgres` (already in the catalog) for `@diwan/desktop`.

### Tests per acceptance criterion
| AC / duty | Test |
|---|---|
| Fresh data dir → everything starts, no Docker | `supervisor.integration.test.ts` "starts postgres, temporal and the server on an empty data dir"; e2e `app.e2e.test.ts` "starts the control plane in the app" |
| Restart-safe: data + workflow state persist | integration "keeps the owner and a running workflow across a restart on the same data dir" |
| Health supervision + restart with backoff | integration "restarts temporal after kill -9", "restarts postgres after kill -9", "restarts the server after kill -9"; unit `supervisor.test.ts` backoff/crash-loop with fake components |
| Crash-loop cut-off → typed error | unit "fails with crash_loop after 5 restarts in 5 minutes", "retry() starts again" |
| No orphans after shutdown | integration "stop leaves no child process"; "children exit when the parent is killed -9" (supervisor in a child Node process) |
| Unclean-exit recovery | integration "reaps an orphan postgres and temporal", "removes a postmaster.pid left by another program", "re-initialises a half-initialised data dir" |
| Single instance per data dir | unit `lock.test.ts`; integration "a second control plane on the same data dir fails with data_dir_locked" |
| Secret key from Keychain | unit `secret-key.test.ts` (generate once, reuse, unreadable → typed error, never logged); e2e checks the key file is encrypted (no plain base64 key in it) |
| Setup code surfaced to the app | integration "hands the setup code to the app, never to the log"; e2e reads it through `window.diwan.controlPlane.getSetupCode()` |
| Logs bounded, no secrets | `rotating-log.test.ts`; integration greps every log file for the password, key and setup code |
| Vendored binaries verified | `vendor.test.ts` (checksum mismatch refuses, never executes) |

CI (ubuntu): integration tests run with the linux-x64 Temporal binary fetched (pinned + verified)
by the test setup. The Electron e2e runs on macOS only (embedded mode is Mac-only and needs the
Keychain); it skips elsewhere with a logged reason. Local evidence goes in the PR.

## Open questions / follow-ups
- Packaging (electron-builder task): copy `vendor/` binaries into `Resources/`, `asarUnpack` the
  guard, embedded-postgres binaries and `@diwan/server`; sign the vendored Node, Temporal and
  Postgres binaries with the app identity for notarisation.
- WebAuthn RP ID / allowed origins for the embedded server are left at server defaults; DIW-111
  sets them with the renderer origin.

## Status
- [x] Plan
