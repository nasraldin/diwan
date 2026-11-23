# HANDOFF — DIW-965

## Done

Pull request: https://github.com/nasraldin/diwan/pull/128 (stacked on #127, `feat/DIW-964-codex`).

- `node/internal/runs`: projection, store, reconcile, the start/pause/stop/resume state machine, and the hub callbacks (`Wire`, `OnRevoked`).
- `node/internal/runner/runmgr`: `runner.Runs` (sandbox, secrets, redaction, outbox caps, checkpoint, handoff). `appnode runner start` wires it with the Claude Code and Codex adapters.
- `RunContext.Register` accepts any process the runner can end. `*process.Agent` still implements it.
- Hub callbacks are attached in the API test node and the runner end-to-end server.
- `go test -race` passed for `node/internal/runs` and `node/internal/runner/runmgr`.

## Not done

- No run RPC. `appnode serve` still serves only `SystemService` and does not open a hub, so scenarios 3–5 are not executable against it.
- No run route is policy-gated, because there is no product run procedure to gate.
- `pnpm verify` was not run. SonarQube is not part of this change's evidence.
- Runner cases not carried are listed in the migration plan's DIW-965 outcome (security scripts, R5, R11, R13, R15, R16, and a few cap and handoff variants).

## Decisions

- The route state machine lives in `runs.Service` and talks to a `Dispatcher`, so pause and resume are tested without HTTP. The hub implements `Dispatcher`.
- The manager is `node/internal/runner/runmgr`, not package `runner`, so `runner` does not import it. `appnode` passes it as `Options.Runs`.
- Checkpoint Git calls use a background context, so a run that was cancelled still commits. The run's own context is what stops the agent.

## Next

- A `RunService` (or the existing HTTP shape) on `appnode serve`, then scenarios 3–5 against it.
- Gate that service with the policy engine.
- Carry the remaining `runs.test.ts` cases, especially the Git security scripts.
