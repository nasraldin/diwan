# HANDOFF — DIW-961 Runner role on the Go node

Branch `feat/DIW-961-runner-role`, PR #122.

## Done
- `node/internal/runner/{program,keystore,identity,transport,home,outbox,wsclient,redact,connection}`, `runner.Enroll`, `runner.Start`.
- `appnode runner enroll|start` (`node/cmd/appnode/runner.go`).
- Tests carry the `apps/runner` cases by name; end-to-end tests run the node as a child process on PostgreSQL 18 and kill it with SIGKILL (`node/internal/runner/e2e`).
- docs/15 row, plan outcome and CHANGELOG line written.

## Decisions
- WebSocket client and SHA-1 (for the accept key) are hand-written: no new dependency, no `crypto/sha1` (gosec), no suppressions.
- The daemon takes `Runs` and `Scan` as options; default is `NoRuns` until DIW-962/963/965. No stubs on production paths: with no run manager the runner connects, reports its adapters/scan as empty and refuses run commands.
- Flags only, no environment variables.
- Keychain service names are values in `runner.go` until `config/brand.json` exists (ADR-0022).

## Not done (gaps)
- Windows keychain; outbox size caps and `WaitUntil`; the node `serve` role starting the runner (DIW-975).
- Worktrees, Git, scan, `Redactor`/`SecretRegistry`: DIW-962. Adapters: DIW-963. Runs: DIW-965.

## Next
- Review feedback; Sonar when configured.
- Remove this file in a final commit before merge: `chore(DIW-961): remove HANDOFF.md before merge`.

## Open questions
- None blocking. `docs/15` DIW-960 row still says "In progress" though #115 is merged (not touched here).
