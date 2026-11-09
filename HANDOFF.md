# Handoff · DIW-110 · Adapter: codex (exec/SDK, events, usage, rate-limit detection)

## Status
Plan written. Rate-limit and signed-out transcripts captured from the real CLI (0.167.0).

## Plan

### Transport decision: `codex exec --json` through `AgentProcess` (not the Codex SDK)
Verified against the sources at tag `rust-v0.167.0` (`sdk/typescript/src/exec.ts`, `codex-rs/exec/src/{lib,exec_events,event_processor_with_jsonl_output}.rs`, `codex-rs/protocol/src/error.rs`):
- The TypeScript SDK (`@openai/codex-sdk`) is a thin wrapper that spawns `codex exec --experimental-json` itself with `child_process.spawn` (no process group, `readline` with unbounded lines, its own copy of the CLI from `@openai/codex` npm packages). It cannot run under `AgentProcess`, so `RunContext.register`, group termination, the 1 MiB read-ahead cap and `cut` lines would all be bypassed. Its event types are a copy of `exec_events.rs`, so it adds nothing the JSONL does not have.
- So the adapter runs `codex exec --json` directly with `AgentProcess`, and validates every line with Zod schemas written from `exec_events.rs`.
- Tradeoff: we track the JSONL format ourselves (pinned CLI version + fixtures make drift visible). Cost if wrong: small; the mapping module would take SDK events instead of lines, the run lifecycle stays.
- Not chosen: `codex app-server` (JSON-RPC, the IDE protocol). It is the only Codex surface with live approvals and `request_user_input`, but it is a much larger protocol and docs/06 names exec/SDK. Recorded as a follow-up proposal.

### Questions in exec mode
`codex exec` forces `approval_policy = never` and rejects every approval and `request_user_input` request (`handle_server_request` in `exec/src/lib.rs`), so Codex cannot ask mid-turn. The adapter makes the question channel typed instead:
- Every turn runs with `--output-schema` (a JSON Schema for the final message: `{ status: "done" | "question", message }`), and the prompt gets a short Diwan note that explains it.
- The final message is validated with Zod. `question` → `question { questionId, text }`, the run waits; `send(runId, answer)` resumes the same thread (`codex exec … resume <thread_id> -`) with the answer. `done` → `finished { succeeded }` once the process has exited.
- A final message that does not match is treated as `done` (its text becomes an `activity`); the runner's handoff check still applies.
- `send` during a turn (a redirect): SIGINT ends the turn (Codex records it as interrupted), then the thread is resumed with the message.

### Mapping (JSONL → `AdapterEvent`)
| Codex | Diwan |
|---|---|
| first process spawned | `started { adapter: "codex", adapterVersion }` |
| `item.started` command_execution | `activity` "Running `…`" |
| `item.completed` command_execution | `command { command, exitCode }` |
| `item.completed` file_change (completed) | `file_changed` per change (add → added, update → modified, delete → deleted), path relative to the worktree |
| `item.completed` mcp_tool_call / web_search / collab_tool_call | `tool_call { tool, summary }` |
| `item.completed` reasoning, non-final agent_message, todo_list | `activity` |
| `item.*` error (warnings), top-level `error` (`Reconnecting… n/5`) | run log only (non-fatal by Codex's own definition) |
| `turn.completed { usage }` | `usage` (this turn's delta; see below) |
| `turn.failed` usage-limit / quota / 429 text | `rate_limited { resetAt }`, stream ends without `finished` (runner pauses) |
| `turn.failed` 401 / not signed in | `error { retryable: false }` with "run `codex login`", `finished { failed }` |
| other `turn.failed`, non-zero exit without `turn.completed` | `error { retryable: true }`, `finished { failed }` |

Usage: `inputTokens = input_tokens − cached_input_tokens`, `cacheTokens = cached_input_tokens`, `outputTokens = output_tokens` (includes reasoning). `costUsd = 0`, `exact = false`: the adapter does not know the account kind or prices (no `pricing.ts` yet); the server prices tokens. Each `usage` event is what that turn used (UsageRecords are summed).

`resetAt`: Codex prints the reset in the machine's local time (`4:50 AM` same day, or `Nov 10th, 2026 4:50 AM`); parsed in the runner's local time zone (the agent gets the runner's `TZ`). No time → `null`.

### Version pin
`SUPPORTED_CODEX_VERSION = "0.167.0"`. `start` checks `codex --version` first (registered as an agent process); another version → `UnsupportedCodexVersionError` (typed, exported), reported as `error { retryable: false }` with the fix, then `finished { failed }`. `detect()` reports installed / version / signed in (`codex login status`).

### Isolation
- `--ignore-user-config`: the owner's `~/.codex/config.toml` (MCP servers, plugins, notify hooks, features) is not loaded for Diwan runs; policy decides tools, not personal config. Auth still comes from `CODEX_HOME`.
- `--sandbox workspace-write` (default; `read-only` selectable), `-c approval_policy="never"`, network off, `--cd <worktree>`. Never `danger-full-access`.
- `envAllowlist: ["CODEX_HOME"]`. API keys arrive only as run secrets.
- Prompt goes through stdin (`-`), never argv; the output-schema file lives in a private temp folder outside the worktree and is removed after the run.

### Files
- `packages/adapters/src/codex/` — `adapter.ts` (CodexAdapter), `events.ts` (Zod schemas + mapper), `limits.ts` (rate-limit/auth classification, reset parsing), `version.ts`, `lines.ts` (reassembling `cut` pieces, bounded), `fixtures/*.jsonl` (real transcripts, redacted, CLI 0.167.0), tests next to each.
- `packages/adapters/src/index.ts` — export `CodexAdapter`, `UnsupportedCodexVersionError`, `SUPPORTED_CODEX_VERSION`.
- `packages/adapters/package.json` — `zod` (catalog, already used by runner/contracts).
- docs/06 §3 (codex row + question channel), docs/03 §2.5 (usage semantics) — minimal.

### Tests per AC ("same contract tests pass": start, activity, question, usage, rate_limited, finish)
- Unit: mapper over each real fixture; limit parser over every `error.rs` message shape; cut-line reassembly.
- Adapter: a fake `codex` executable (Node script) replaying fixtures under a real `AgentProcess`: start/started, activity, question → send → resume args, usage, rate_limited (stream ends without finished), finish, stop, pause, unsupported version, signed out.
- Shared contract suite: owned by DIW-109 (`packages/adapters/src/contract/`). Once it merges, the codex adapter is wired into it here.

### Unknowns
- Whether `turn.completed.usage` after `resume` counts the whole thread or only the turn (the JSONL processor reports `ThreadTokenUsage.total`). To be measured with a real resume after the limit resets (04:50).

## Done
- Real transcripts: rate limited (with and without user config), signed out.

## Next
- Capture success / command / question / resume transcripts after 04:50.
- Implement, test, docs.

## Decisions
See Plan.

## Open questions
- None yet.

## Follow-up proposals
- `codex app-server` adapter mode for live approvals and `request_user_input` when Diwan needs per-command Ask policies for Codex.
