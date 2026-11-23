# HANDOFF — DIW-965

## Done

Pull request: https://github.com/nasraldin/diwan/pull/128 (base `main`; rebased after #127 merged as `937419b`).

- `node/internal/runs`: projection, store, reconcile, the start/pause/stop/resume state machine, and the hub callbacks (`Wire`, `OnRevoked`).
- `node/internal/runner/runmgr`: `runner.Runs` (sandbox, secrets, redaction, outbox caps, checkpoint, handoff). `appnode runner start` wires it with the Claude Code and Codex adapters.
- `RunContext.Register` accepts any process the runner can end. `*process.Agent` still implements it.
- Hub callbacks are attached in the API test node and the runner end-to-end server.
- After rebase onto `main`: `go test -count=1 -timeout 180s -race ./internal/runs/ ./internal/runner/runmgr/` passed (`runs` 6.367s, `runmgr` 24.655s). Tip `b8d19fa`.

## Not done

- No run RPC. `appnode serve` still serves only `SystemService` and does not open a hub, so scenarios 3–5 are not executable against it.
- No run route is policy-gated, because there is no product run procedure to gate.
- `pnpm verify` was not run. SonarQube evidence comes from CI on this PR.
- Runner cases not carried are listed in the migration plan's DIW-965 outcome (security scripts, R5, R11, R13, R15, R16, and a few cap and handoff variants).

## Decisions

- The route state machine lives in `runs.Service` and talks to a `Dispatcher`, so pause and resume are tested without HTTP. The hub implements `Dispatcher`.
- The manager is `node/internal/runner/runmgr`, not package `runner`, so `runner` does not import it. `appnode` passes it as `Options.Runs`.
- Checkpoint Git calls use a background context, so a run that was cancelled still commits. The run's own context is what stops the agent.

## Next

- Merge #128 when verify + security (+ Sonar) succeed; remove this `HANDOFF.md` in the final pre-merge commit.
- Then: DIW-972 (MCP), DIW-974 (Compose), multi-copy hub follow-up; DIW-975 after 965 lands (973 already Done).
