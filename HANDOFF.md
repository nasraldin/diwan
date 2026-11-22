# HANDOFF — DIW-973 local socket and named pipe

## Done

- `node/internal/local`: listen/dial for a Unix domain socket (macOS, Linux) and a Windows named pipe; HTTP client helper; owner-only permissions.
- `appnode serve` serves the API on the local endpoint by default; optional `127.0.0.1:<port>` only when `install --port` is set.
- `node.json`: `local` (required after install), optional `listen`, optional `accessSid` (Windows installer SID for the service pipe ACL).
- `status` / install health dial the local endpoint by default (`TestStatusUsesTheLocalSocketByDefault`).
- Docs: plan outcome, docs/15 Done row, `node-service.md`, `desktop-shell.md` note.

## Assumptions (under-specified in the plan)

1. **Default has no TCP listen.** ADR-0023 / node-service say local clients use the socket and nothing listens on a network address until the user chooses it. Install without `--port` writes only `local`. Legacy configs with `listen` and no `local` still load (`local` is derived from the data folder).
2. **Unix socket path is short**, under `$XDG_RUNTIME_DIR` or `$TMPDIR/appnode-<uid>/`, with a fingerprint of the data folder — macOS `sun_path` is 104 bytes; a path under a long temp/data folder fails to bind.
3. **Windows pipe** is `\\.\pipe\appnode`, ACL: SYSTEM, Administrators, the process user, plus `accessSid` from install. Synchronous (non-overlapped) CreateNamedPipe so `os.File` works; Close unblocks Accept by dialling itself.
4. **Desktop “uses the socket by default”** means the node exposes the endpoint and dial helpers; Electron wiring is DIW-975 (out of scope). CLI already uses the local endpoint for status/health.
5. **“Browser cannot reach”** is proven by the default not being TCP and no TCP listen unless `--port` is set; browsers cannot dial Unix sockets or named pipes.

## Evidence

```text
go test -race ./internal/local/ ./internal/supervisor/service/ ./cmd/appnode/
# TestAnotherUserOnTheMachineCannotConnect
# TestABrowserPageCannotReachTheNode
# TestTheAPIAnswersOverTheLocalEndpoint
# TestDefaultIsALocalEndpointNotTCP
# TestStatusUsesTheLocalSocketByDefault
# TestTheAPIListensOnLoopbackOnly (updated)
```

Windows ACL test is compiled (`GOOS=windows go test -c`); not executed on this Mac.

## Next

- DIW-975: desktop dials `local` from `node.json` / `local.Default`.
- Optional: e2e VM case that another OS user cannot connect (unit tests cover permissions).
- `pnpm verify` / Sonar: run in CI; Sonar not confirmed configured locally.

## Open questions

None blocking. Whether a future “expose on the network” UX sets `listen` or a separate HTTPS listener is outside this task.
