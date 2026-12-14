# DIW-976 · Run and machine RPCs

The twelve [operations and tests](docs/superpowers/plans/2026-11-21-go-node-migration.md#diw-976-the-desktop-main-process-uses-the-generated-client) build on PR #165. Generated clients, CLI and MCP are wired. API, CLI and MCP race tests, targeted lint and 101 TypeScript client tests passed. Full verification and CI Sonar are pending. The first full run exposed missing registration rate limiting and an outdated step-up inventory. Both were corrected and the targeted tests passed. The channel authentication suite passed in isolation after a full-run failure. A macOS x64 build also passed separately after an interrupted verification attempt.

The external node lacked the run service. Both modes now use `AssembleRuns`. The external CLI regression, assembled API lifecycle and membership tests passed under the race detector. A local overlay also passed the lifecycle against a separate external node process. Packaged desktop verification remains open.

The non-Git folder and cross-transport revocation tests passed under the race detector. The RPC only returns documented refusal keys. The migration plan tracks the remaining legacy HTTP differences and scenario checks.

Access is limited to owners and administrators while the stores are installation-wide. Machine registration uses a one-use code. Finish DIW-975 before moving the desktop, generating its allow-list and verifying token isolation and stream recovery. Keep the HTTP client until then.

## DIW-965 · Go migration evidence

## Completed on 14 December 2026

- Reconciled the roadmap, README and seven implementation plans against main at `19b2937`, PRs #124–131, #142, #148–149 and #160, and [beta.82](https://github.com/nasraldin/diwan/releases/tag/v0.1.0-beta.82).
- Added seven run manager regression tests for R5, R6, R10, R11, R13 and R15. No production behaviour changed.
- All 20 runner, adapter and runs packages passed under the Go race detector on macOS arm64. The Linux keyring test skipped. Four HTTP and channel tests passed separately. The final run manager suite passed with all new cases. See the [evidence and remaining cases](docs/superpowers/plans/2026-11-21-go-node-migration.md#diw-965-runs).

## Follow-up in [PR #165](https://github.com/nasraldin/diwan/pull/165)

- All 20 packages passed under the race detector. Both adapters now use identical versioned fixture data to their TypeScript counterparts. A targeted Codex rerun passed after the file-change fixture and replay paths were aligned.
- Go lifecycle, checkpoint, outbox, real process and heap tests passed locally. See the [verification table](docs/superpowers/plans/2026-11-21-go-node-migration.md#diw-965-runs). Confirm the packaged node path and remaining HTTP parity before retiring TypeScript.
- The maintainer authorized draft CI for Sonar after local project access returned 403. Keep the PR in draft while checks run. Full local verification passed on the initial revision. The additions passed targeted race tests, lint of the API and run manager, and Semgrep. No local Windows or live provider run.
- The maintainer requested a separate change for the twelve RPCs. The desktop cutover still depends on DIW-975. No migration or deletion of the existing HTTP client is included here.
