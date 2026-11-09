# Handoff · DIW-110 · Adapter: codex (exec/SDK, events, usage, rate-limit detection)

## Status
Merged origin/main (DIW-109, 77613ab). `CodexAdapter` passes the shared contract suite (`src/codex/contract.test.ts`, 21 cases). PR #34 is open, and the review findings R1–R5 are fixed.

## Done
- `packages/adapters/src/codex/`:
  - `adapter.ts`: `CodexAdapter` (id `codex`, version `1.0.0+codex-cli.0.167.0`, `envAllowlist: ["CODEX_HOME"]`), plus the typed `CodexNotInstalledError`.
  - `version.ts`: `SUPPORTED_CODEX_VERSION = "0.167.0"` and the typed `UnsupportedCodexVersionError`.
  - `events.ts`: Zod schemas from `exec_events.rs`, `CodexTurnMapper`, `usageSince` and `usageEvent`.
  - `limits.ts`: classifies limit and sign-in messages and parses the reset time.
  - `lines.ts`: `JsonlAssembler`, which puts `cut` pieces back together with bounded memory (8 Mi characters).
  - `fixtures/`: real redacted transcripts, `fake-codex.mjs` and a README.
- Exported from `index.ts`. `zod` (catalog 4.6.7) added to `@diwan/adapters`.
- Docs: docs/06 §3 row and "`codex` in detail"; docs/14 §2 has a row on repository agent config.
- Real CLI, real account. These were captured: rate limited (while the owner's account was at its limit), signed out (empty `CODEX_HOME`), command (read-only), question → answer (resume), file change (workspace-write, apply_patch). Also checked with the real CLI: a repo `.codex/config.toml` asking for `danger-full-access` + writable roots + MCP server + self-trust, plus `.codex/hooks.json`, can't loosen anything. The agent's write outside the worktree was refused ("Operation not permitted"), and no hook or MCP marker appeared.

## Next
- Re-review of the fixes below; then the coordinator removes HANDOFF.md and merges.

## Review fixes (Codex review of c90cbea)
- **R1:** `stop` and `send` that land while the last turn's events are being read are no longer lost. They are read again right before `finished`: a stop finishes `cancelled`, a message resumes the thread. Tests: `adapter.test.ts` › "a stop that lands while the last turn's usage is delivered…" and "a message that lands while the final summary is delivered…", both seen failing first.
- **R2:** `send` mid-turn uses the pause path: SIGINT, then the group is terminated after `interruptGraceMs`, then the thread resumes. Test: "a message sent mid-turn reaches a Codex that ignores SIGINT" (`FAKE_CODEX_IGNORE_SIGINT`), seen failing first (it hung).
- **R3:** the docs/06 adapter table had conflict markers. It now has DIW-109's claude-code row and this codex row. `git diff --check` and a grep for markers are clean.
- **R4:** docs/06 and the adapter comment now say what `--ignore-user-config` really does. The owner's `config.toml` is not read, but `hooks.json` and plugin skills in `CODEX_HOME` still load, which matches docs/14.
- **R5:** `waitForRecord` (shared harness) always looks again after at most `POLL_MS`. A watcher notification only wakes it early, so a watcher that misses an event no longer waits out the whole deadline. This fixes DIW-109's flaky "readiness barrier" test on main. Tests: "…when a working watcher stays silent" (seen failing at 5 s) and "…after a change reported during a deferred read", with an injectable `watch`.

## Merge with DIW-109 (what changed here)
- Seam: `RunContext.redact` is used before every cut. The mapper redacts agent text and then summarises it, and error excerpts are redacted the same way (`events.test.ts` › "redaction before shortening", mutation-checked).
- Run log: whole lines through DIW-109's `LogJoiner` (imported from `claude-code/lines.ts`). A line over 16 Mi characters is left out, with a note in its place.
- `started` is reported once the first turn's Codex is running and registered, so the contract's stop/pause cases end a real process.
- Version probe runs in the worktree again. The contract requires every CLI start to run in `RunContext.workdir`, and `codex --version` reads nothing there.
- Shared suite, two minimal additions:
  - `fake-cli.ts` gets `when` sections (`argsInclude` / `argsExclude`), so one script can play each turn of a one-process-per-turn CLI.
  - The usage case takes an optional `answer`, because Codex reports usage once per turn and only starts a second turn when the owner answers. Both are documented in contract/README.md.
- Contract scripts are built in `contract.test.ts` from the real captures in `fixtures/0.167.0/`. The crash, malformed-line, long-line, hang and other-version cases are those captures with one step changed, and each says so in its header.
- docs/06: the codex section follows DIW-109's "in detail" style and its usage wording ("the change since the previous `usage`").

## Decisions (tradeoff · cost if wrong)
1. **`codex exec --json` under `AgentProcess`, not the Codex SDK.** At `rust-v0.167.0`, the SDK spawns `codex exec --experimental-json` itself: no process group, an unbounded `readline`, and its own CLI copy from npm. So `RunContext.register`, group termination and the read-ahead cap would all be bypassed. Its event types are a copy of `exec_events.rs`. *Tradeoff:* we track the JSONL ourselves (version pin + fixtures). *Cost if wrong:* small; only the line source changes.
2. **Questions through `--output-schema`.** Exec forces `approval_policy=never` and refuses every approval and `request_user_input` request (`exec/src/lib.rs` `handle_server_request`). So each turn's final message must be `{status: done|question, message}` (Zod-checked). A question waits for `send`, then resumes the thread. A non-matching final message counts as `done`. *Tradeoff:* Codex can't ask mid-command or get per-command approvals. *Cost if wrong:* move to `codex app-server` (follow-up), and the mapper stays.
3. **A message sent mid-turn interrupts it** (SIGINT; Codex records the turn as interrupted) and resumes with the message. *Alternative:* queue it until the turn ends.
4. **Isolation (P4).** `--ignore-user-config`, `--sandbox workspace-write|read-only`, `-c approval_policy="never"`, network off, prompt via stdin, exact argv asserted in tests. In the 0.167 loader (`codex-rs/config/src/loader/mod.rs`), CLI flags sit above project layers. Project `.codex` config/hooks/rules load only for trusted projects, and trust comes only from user config (ignored) or managed config, never from the repo. *Not* `--ignore-rules`: the owner's execpolicy rules are the owner's, and project rules are trust-gated. *Residual:* the owner's `CODEX_HOME` hooks and plugin skills still load (seen in the command transcript), and `$TMPDIR` and `/tmp` are writable (Codex's sandbox design; seen in a real run).
5. **Usage**: `inputTokens = input − cached`, `cacheTokens = cached`, `outputTokens = output` (reasoning included). `costUsd 0`, `exact false`, because the adapter knows neither the account kind nor prices (no `pricing.ts` yet). Codex reports the thread's running total, as the real question/answer transcripts show (23,764 → 47,574 input). So the adapter emits per-turn deltas.
6. **Rate limits**: usage limit (reset parsed in local time; Codex prints `4:50 AM` or `Nov 10th, 2026 4:50 AM`), credits, spend cap, quota and 429 all become `rate_limited`, and the stream ends without `finished`. 401, an expired refresh token or a plan without Codex become a non-retryable `error` (“run `codex login`”). `Reconnecting… n/5` errors are not terminal and go to the log only.
7. **Version pin is exact (0.167.0)**, per docs/13 (“upgraded only after adapter contract tests pass”). *Cost:* each Codex upgrade needs an adapter bump.
8. **Nothing runs in the worktree from the runner process except Codex itself** (the version probe and the turns). There is no git.

## Verification (so far)
- `pnpm verify`: `Tasks: 49 successful, 49 total`; `@diwan/adapters:test  Tests 71 passed | 4 skipped (75)`.
- `DIWAN_REAL_CODEX=1 vitest run src/codex/adapter.real.test.ts`: all 4 real cases passed on 0.167.0.
- Mutation checks: dropping the usage delta, rate-limit handling, or string or escape tracking in the JSONL scanner each fails a test.

## Open questions
- None for the owner.

## Follow-up proposals
- `codex app-server` mode (JSON-RPC) for live approvals and `request_user_input`, when Codex needs per-command Ask policies.
- A runner-owned `CODEX_HOME`, if owner hooks and plugin skills should not reach Diwan runs. It needs a way to share sign-in without copying refresh tokens.

## Final state (coordinator, 2026-11-09)
- Codex review r1 CHANGES REQUIRED (R1–R5) → r2 **APPROVE** at 47d5ccb (incl. edge cases: stop+message, repeated messages, bounded group termination). Coordinator uncached verify at 47d5ccb: adapters 193 (+6 opt-in skipped), runner 101; harness readiness test 15/15 standalone (was 2/15 failing on main → fixed here, R5). CI green.
- Residuals (DIW-402): owner hooks.json + plugin skills in CODEX_HOME still load; sandbox allows $TMPDIR//tmp writes; sandbox/network/model are adapter options until policy compiles them.
