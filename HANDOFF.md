# Handoff · DIW-109 · Adapter: claude-code (headless, events, usage, rate-limit detection)

## Status
Plan written; implementation next.

## Plan

### Verified interface (Claude Code 2.1.319, primary docs + real runs)
- Run: `claude -p --input-format stream-json --output-format stream-json --verbose
  --permission-prompt-tool stdio --permission-mode <mode> --session-id <runId>`; the prompt goes
  in as the first stdin `user` message (never argv). This is exactly how the official Agent SDK
  (0.3.319, `sdk.mjs`) drives the CLI.
- Output: one JSON message per line (`system/init`, `assistant`, `user`, `result`,
  `rate_limit_event`, `control_request`, `control_response`, hook/status/… system messages).
  Documented in code.claude.com/docs/en/headless and agent-sdk/typescript (`SDKMessage`).
- Question: with the stdio permission host, `AskUserQuestion` (offered in `-p` only when a
  permission host exists, hooks doc “Defer a tool call”) arrives as
  `control_request { subtype: "can_use_tool", tool_name: "AskUserQuestion", input.questions }`.
  The answer is `control_response { behavior: "allow", updatedInput: { questions, answers } }`
  (agent-sdk/user-input “Response format”). Verified with a real run.
- Other permission prompts (e.g. a Bash command outside the mode) arrive the same way; the
  adapter denies them (fail closed, P3) until DIW-402 brings policy-backed decisions.
- Interrupt: `control_request { subtype: "interrupt" }` → result `error_during_execution`
  (`terminal_reason: aborted_streaming`), exit 1 once stdin closes (real run).
- Usage: `result.modelUsage` (per-model, cumulative per process) → token counts and
  `costUSD` (client-side estimate). `apiKeySource: "none"` in `system/init` = subscription or
  cloud sign-in → `exact: false`.
- Rate limit: `rate_limit_event.rate_limit_info.status === "rejected"` (+ `resetsAt` epoch s);
  also `assistant.error === "rate_limit"` / `result.api_error_status === 429`.
- Exit: 0 on success, non-zero on failure; SIGTERM → 143 without a result.

### Files
- `packages/adapters/src/claude-code/` — `adapter.ts` (`ClaudeCodeAdapter`), `protocol.ts`
  (Zod schemas for the messages we read), `translate.ts` (message → AdapterEvents, usage deltas,
  rate-limit and error classification), `lines.ts` (reassembles `cut` pieces, bounded),
  `version.ts` (pinned range, `ClaudeCodeVersionError`), tests, `fixtures/2.1.319/*.jsonl`.
- `packages/adapters/src/contract/` — the shared, adapter-agnostic contract suite:
  `describeAdapterContract(subject)`, `fake-cli.ts` (scripted fake CLI that replays transcripts,
  records argv/cwd/env/stdin), `README.md` (how DIW-110 plugs in).
- `apps/runner/src/cli.ts` — register `ClaudeCodeAdapter` in `diwan-runner start`.
- Docs: docs/06 §3 (claude-code row + contract suite), docs/03 §2.5 (usage deltas, question
  answer, pinned CLI), glossary only if a new term appears.

### Public interface
```ts
class ClaudeCodeAdapter implements AgentAdapter {
  constructor(options?: { executable?: string; permissionMode?: ClaudePermissionMode;
    model?: string; interruptGraceMs?: number });
}
const SUPPORTED_CLAUDE_CODE: { min: "2.1.319"; below: "2.2.0" };
class ClaudeCodeVersionError extends Error { found: string | null }
describeAdapterContract(subject: AdapterContractSubject): void   // contract suite
```

### Tests per acceptance criterion (contract suite, fake CLI transcripts)
- start: `started` first; prompt reached the CLI; cwd = workdir; env = RunContext.env only;
  process registered; raw lines in the run log.
- activity: assistant text → `activity`, tool use → `tool_call`/`command`/`file_changed`.
- question: `question { questionId, text }`; `send()` answers it; the run continues to success.
- usage: `usage` events equal the transcript's totals (deltas, sum = run total).
- rate_limited: `rate_limited { resetAt }`, stream ends without `finished`, process gone.
- finish: `finished { succeeded }` last; nothing after it.
- failure paths: CLI missing, unsupported version, agent error (signed out), crash without
  result, malformed line, long line in `cut` pieces, cancel (`stop`), pause, unknown run.
- Unit tests: translate (usage deltas, rate-limit precedence), line reassembly bounds, version
  parsing. One opt-in live smoke test against the real CLI (`DIWAN_LIVE_CLAUDE=1`), not in CI.

### Decisions (see Decisions below as they firm up)
1. CLI, not the Agent SDK package: same protocol, no new dependency, and the run stays inside
   `AgentProcess` (own process group, `cut` lines, `register`).
2. Permission mode default `acceptEdits`; every other prompt denied with a reason to the agent.
3. `usage` events are deltas since the previous one; the run total is their sum.
4. Supported CLI range `>=2.1.319 <2.2.0`; the CLI's own auto-update is disabled for the run.

### Unknowns
- Real rate-limit rejection output can't be produced on demand: the transcript is synthesised
  from the documented `SDKRateLimitEvent` / `SDKAssistantMessageError` / errors-page formats and
  labelled as such.
