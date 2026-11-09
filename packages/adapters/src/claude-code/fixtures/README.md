# Claude Code transcripts

Fake-CLI scripts (format: `../../contract/fake-cli.ts`) for the claude-code adapter. Folder name =
the Claude Code version they come from.

## 2.1.319

Captured on 2026-11-09 on macOS with Claude Code 2.1.319, signed in with a subscription, model
`haiku`, in an empty scratch git repo, driven exactly as the adapter drives it:

```
claude -p --output-format stream-json --verbose --input-format stream-json \
  --permission-prompt-tool stdio --model haiku --no-session-persistence [--permission-mode acceptEdits]
```

Redacted: hook output (one hook pair kept), plugin, MCP, skill, agent and command lists, home and
working-folder paths (`{{CWD}}`, `/Users/owner`), thinking signatures, credential expiry. Nothing
else was changed.

| File                                    | Source      | What                                                                                                                                                                                                                                                                                            |
| --------------------------------------- | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ok.jsonl`                              | captured    | “Reply with exactly: OK”: init, one assistant text, `rate_limit_event` (allowed), result with usage                                                                                                                                                                                             |
| `question.jsonl`                        | captured    | `AskUserQuestion` through the stdio permission host, answered “Tea”                                                                                                                                                                                                                             |
| `tools.jsonl`                           | captured    | `acceptEdits`: a `Write` the mode allows, a `Bash` command denied through the host                                                                                                                                                                                                              |
| `interrupt.jsonl`                       | captured    | the `interrupt` control request mid-turn: `error_during_execution`, exit 1                                                                                                                                                                                                                      |
| `signed-out.jsonl`                      | captured    | empty `CLAUDE_CONFIG_DIR`: `authentication_failed`, “Not logged in · Please run /login”                                                                                                                                                                                                         |
| `rate-limited.synthesised.jsonl`        | synthesised | usage limit: `rate_limit_event` `rejected` with `resetsAt` (SDKRateLimitEvent), assistant `error: "rate_limit"` (SDKAssistantMessageError), result `is_error`, `api_error_status: 429`, text from the errors page (“You've hit your session limit · resets …”); shapes copied from the captures |
| `crash.synthesised.jsonl`               | synthesised | the real start, then exit 1 with stderr and no result                                                                                                                                                                                                                                           |
| `malformed-line.synthesised.jsonl`      | synthesised | `ok.jsonl` plus one non-JSON stdout line                                                                                                                                                                                                                                                        |
| `long-line.synthesised.jsonl`           | synthesised | `ok.jsonl` with a 1.5 Mi-character assistant text (arrives in `cut` pieces)                                                                                                                                                                                                                     |
| `usage-two-turns.synthesised.jsonl`     | synthesised | `ok.jsonl`, then a second turn after stdin closed (background work) with larger cumulative `modelUsage`                                                                                                                                                                                         |
| `unresponsive.synthesised.jsonl`        | synthesised | the real start, then the CLI ignores the interrupt and stdin closing                                                                                                                                                                                                                            |
| `unsupported-version.synthesised.jsonl` | synthesised | `claude --version` says 2.0.5                                                                                                                                                                                                                                                                   |

Sources for the protocol: code.claude.com/docs/en/headless, /agent-sdk/typescript (`SDKMessage`,
`SDKResultMessage`, `SDKRateLimitEvent`, `SDKAssistantMessageError`, tool input/output types),
/agent-sdk/user-input (AskUserQuestion answers), /hooks (AskUserQuestion needs a permission host in
`-p`), /errors (usage-limit messages), and the Agent SDK 0.3.319 `sdk.mjs` (`--permission-prompt-tool
stdio`, the `control_request` / `control_response` envelope, `interrupt`).
