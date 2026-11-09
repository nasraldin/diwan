# Handoff · DIW-110 · Adapter: codex (exec/SDK, events, usage, rate-limit detection)

## Status
The codex adapter is built and tested against real Codex CLI 0.167.0 transcripts. **Waiting for DIW-109** to merge the shared contract suite (`packages/adapters/src/contract/`). After that, wire `CodexAdapter` into it (see Next) and open the PR.

## Done
- `packages/adapters/src/codex/`:
  - `adapter.ts`: `CodexAdapter` (id `codex`, version `1.0.0+codex-cli.0.167.0`, `envAllowlist: ["CODEX_HOME"]`), plus the typed `CodexNotInstalledError`.
  - `version.ts`: `SUPPORTED_CODEX_VERSION = "0.167.0"` and the typed `UnsupportedCodexVersionError`.
  - `events.ts`: Zod schemas from `exec_events.rs`, `CodexTurnMapper`, `usageSince` and `usageEvent`.
  - `limits.ts`: classifies limit and sign-in messages and parses the reset time.
  - `lines.ts`: `JsonlAssembler`, which puts `cut` pieces back together with bounded memory (8 Mi characters).
  - `fixtures/`: real redacted transcripts, `fake-codex.mjs` and a README.
- Exported from `index.ts`. `zod` (catalog 4.6.7) added to `@diwan/adapters`.
- Docs: docs/06 §3 row and the new §3a; docs/14 §2 has a row on repository agent config.
- Real CLI, real account. These were captured: rate limited (while the owner's account was at its limit), signed out (empty `CODEX_HOME`), command (read-only), question → answer (resume), file change (workspace-write, apply_patch). Also checked with the real CLI: a repo `.codex/config.toml` asking for `danger-full-access` + writable roots + MCP server + self-trust, plus `.codex/hooks.json`, can't loosen anything. The agent's write outside the worktree was refused ("Operation not permitted"), and no hook or MCP marker appeared.

## Next
1. When DIW-109 is on main: `git fetch origin && git merge origin/main`, then add `CodexAdapter` to the shared contract suite. It should run on the fake CLI: `fixtures/fake-codex.mjs` with `FAKE_CODEX_TURNS`, `FAKE_CODEX_LOG`, `FAKE_CODEX_HOLD`, transcripts `command`, `question` + `answer`, `rate-limited`, `signed-out`. Then make "start, activity, question, usage, rate_limited, finish" pass for codex.
2. `pnpm verify` on the merged result, then open the PR (`DIW-110 Adapter: codex (exec/SDK, events, usage, rate-limit detection)`).
3. Usage rule already agreed with DIW-109 (PR #32): per-turn deltas that sum to the run total, `exact: false` when price or account kind is unknown (their docs/06 §7 and docs/03 §2.5). On merge, align docs/06 §3a wording with theirs.
4. If the runner's hardened git helper (fix/runner-git-untrusted-worktree) lands, nothing changes here: the adapter runs no git.

## Decisions (tradeoff · cost if wrong)
1. **`codex exec --json` under `AgentProcess`, not the Codex SDK.** At `rust-v0.167.0`, the SDK spawns `codex exec --experimental-json` itself: no process group, an unbounded `readline`, and its own CLI copy from npm. So `RunContext.register`, group termination and the read-ahead cap would all be bypassed. Its event types are a copy of `exec_events.rs`. *Tradeoff:* we track the JSONL ourselves (version pin + fixtures). *Cost if wrong:* small; only the line source changes.
2. **Questions through `--output-schema`.** Exec forces `approval_policy=never` and refuses every approval and `request_user_input` request (`exec/src/lib.rs` `handle_server_request`). So each turn's final message must be `{status: done|question, message}` (Zod-checked). A question waits for `send`, then resumes the thread. A non-matching final message counts as `done`. *Tradeoff:* Codex can't ask mid-command or get per-command approvals. *Cost if wrong:* move to `codex app-server` (follow-up), and the mapper stays.
3. **A message sent mid-turn interrupts it** (SIGINT; Codex records the turn as interrupted) and resumes with the message. *Alternative:* queue it until the turn ends.
4. **Isolation (P4).** `--ignore-user-config`, `--sandbox workspace-write|read-only`, `-c approval_policy="never"`, network off, prompt via stdin, exact argv asserted in tests. In the 0.167 loader (`codex-rs/config/src/loader/mod.rs`), CLI flags sit above project layers. Project `.codex` config/hooks/rules load only for trusted projects, and trust comes only from user config (ignored) or managed config, never from the repo. *Not* `--ignore-rules`: the owner's execpolicy rules are the owner's, and project rules are trust-gated. *Residual:* the owner's `CODEX_HOME` hooks and plugin skills still load (seen in the command transcript), and `$TMPDIR` and `/tmp` are writable (Codex's sandbox design; seen in a real run).
5. **Usage**: `inputTokens = input − cached`, `cacheTokens = cached`, `outputTokens = output` (reasoning included). `costUsd 0`, `exact false`, because the adapter knows neither the account kind nor prices (no `pricing.ts` yet). Codex reports the thread's running total, as the real question/answer transcripts show (23,764 → 47,574 input). So the adapter emits per-turn deltas.
6. **Rate limits**: usage limit (reset parsed in local time; Codex prints `4:50 AM` or `Nov 10th, 2026 4:50 AM`), credits, spend cap, quota and 429 all become `rate_limited`, and the stream ends without `finished`. 401, an expired refresh token or a plan without Codex become a non-retryable `error` (“run `codex login`”). `Reconnecting… n/5` errors are not terminal and go to the log only.
7. **Version pin is exact (0.167.0)**, per docs/13 (“upgraded only after adapter contract tests pass”). *Cost:* each Codex upgrade needs an adapter bump.
8. **Nothing runs in the worktree from the runner process except Codex itself** (no git). The version probe runs with `cwd = os.tmpdir()`.

## Verification (so far)
- `pnpm verify`: `Tasks: 49 successful, 49 total`; `@diwan/adapters:test  Tests 71 passed | 4 skipped (75)`.
- `DIWAN_REAL_CODEX=1 vitest run src/codex/adapter.real.test.ts`: all 4 real cases passed on 0.167.0.
- Mutation checks: dropping the usage delta, rate-limit handling, or string or escape tracking in the JSONL scanner each fails a test.

## Open questions
- None for the owner.

## Follow-up proposals
- `codex app-server` mode (JSON-RPC) for live approvals and `request_user_input`, when Codex needs per-command Ask policies.
- A runner-owned `CODEX_HOME`, if owner hooks and plugin skills should not reach Diwan runs. It needs a way to share sign-in without copying refresh tokens.
