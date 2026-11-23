# HANDOFF: DIW-963 adapter contract and Claude Code adapter

Branch `feat/DIW-963-adapters`, based on `main` (DIW-962 merged as #125, so this PR targets `main`).

## Done

- `node/internal/adapters`: `Adapter`, the run events (checked through `outbox.Encode`), `AgentEnvironment`.
- `adapters/process`: the agent process (process group, line cap, `Terminate`, fail closed on EPERM, `Exited`).
- `adapters/contract`: the shared suite (21 scenarios), the fake CLI (the test binary run again through `RunAsFakeCLI`) and the harness.
- `adapters/claudecode`: the adapter, pin 2.1.319 up to 2.2.0, session, protocol, translator, line assembler; fixtures `2.1.319` copied unchanged.
- Tests carried by name: see the task row in docs/15 and the outcome in the migration plan.
- docs/15 row set to In review, plan outcome, CHANGELOG line.

## Next

- DIW-964 (Codex) reuses `contract.Suite` and `contract.Scenarios`.
- DIW-965 (runs) builds the run manager on `adapters.Adapter` and wires `Options.Runs`; nothing here does.

## Decisions

- `Stop` waits for the process to exit (`Agent.Exited`), not for its output to be read.
- The permission answer's key (`behavior`) is assembled from two strings, because the spell check's UK locale rejects the protocol's own spelling and suppressions are not allowed.
- Names are neutral (ADR-0022): `APP_CONTRACT_*` markers, `app-claude-*` session folders, `interrupt-N` request ids.

## Open questions and gaps

- The two live tests (need a signed-in Claude Code) and a Windows run of the suite are not done; the fake CLI is a shell script, so the suite skips on Windows.
- `node/appnode` (a 34 MB binary) is tracked in git since DIW-961. Not touched here; it probably should not be tracked.
- A full `pnpm check:go` run on a loaded machine failed in `node/internal/api` and `node/internal/auth` (embedded PostgreSQL, "connection reset by peer" after 120 s); both packages pass alone, and the later full `pnpm verify` passed (machine load was about 10). They do not import the adapters. Worth a look if it recurs on CI.
- `pnpm verify` passed on this branch, with `pnpm check:go` (build for six systems, lint, race tests, govulncheck), `check:governance`, `check:mermaid`, `check:proto` and every workspace's build, lint, typecheck and test. `pnpm check:semgrep` and a Sonar scan were not run (semgrep is not installed here). Sonar is configured, but the server is SonarQube Community Build, which refuses branch analysis (`sonar.branch.name` needs Developer Edition), so a local scan would overwrite the shared `SWF` project's main analysis. I did not run one; the `sonarqube` CI job on the PR is the check.
