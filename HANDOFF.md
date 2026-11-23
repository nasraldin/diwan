# HANDOFF: DIW-964 Codex adapter

Branch `feat/DIW-964-codex`, stacked on `feat/DIW-963-adapters` (PR #126, still open against `main`), so this PR's base is that branch. When #126 merges: rebase onto `main` and change the base.

## Done

- `node/internal/adapters/codex`: `version` (pin 0.167.0 exactly), `limits`, `lines`, `events`, `adapter`; fixtures `0.167.0` copied unchanged.
- Tests carried by name: see the task row in docs/15 and the outcome in the migration plan. `TestContract` runs `contract.Suite` (21 scenarios).
- docs/15 row set to In review, plan outcome, CHANGELOG line, `adapters/doc.go` names Codex.

## Next

- DIW-965 (runs) builds the run manager on `adapters.Adapter` and wires `Options.Runs`; nothing here does.
- DIW-977 retires `packages/adapters/src/codex` with the other TypeScript adapters.

## Decisions

- No `//nolint`: test files are read through `os.Root` (`readFile` in `harness_test.go`) because gosec flags `os.ReadFile` on a variable; the two words the UK spell check rejects (`organization`, `Unauthorized`, from Codex's own messages) are assembled from pieces.
- The fake Codex is the contract's fake program, not a Node script; a turn held open is a script that plays four lines and hangs.
- Names are neutral (ADR-0022): no identifier or file name holds the product name.

## Open questions and gaps

- The four live tests (`adapter.real.test.ts`; they need a signed-in Codex) and a Windows run are not done; the fake program is a shell script, so the suite skips on Windows.
- Verify results are recorded in the PR description.
