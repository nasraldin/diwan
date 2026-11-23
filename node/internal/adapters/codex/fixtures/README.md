# Codex CLI transcripts

Real `codex exec --json` stdout, one folder per Codex CLI version. The adapter's tests replay
them through the contract suite's fake program (`../../contract/fakecli.go`), a stand-in executable,
so they run under a real `process.Agent`.
When the pinned version changes (`SupportedVersion`), capture a new folder and keep the
tests green on it before switching.

## 0.167.0 (captured 9 November 2026, macOS, ChatGPT sign-in)

| File                             | How it was made                                                                                                                                              |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `rate-limited.jsonl`             | The account was at its usage limit. `codex exec --json --ignore-user-config --skip-git-repo-check --ephemeral -s read-only "Reply with the single word: ok"` |
| `rate-limited-user-config.jsonl` | The same, without `--ignore-user-config`: the owner's config adds a warning item (`item.completed` with `type: "error"`)                                     |
| `signed-out.jsonl`               | `CODEX_HOME` set to an empty folder: Codex retries the 401 ten times (`error` “Reconnecting… n/5”), then `turn.failed`                                       |
| `command.jsonl`                  | `adapter.real.test.ts` › “runs a command in a read-only sandbox”                                                                                             |
| `question.jsonl`, `answer.jsonl` | `adapter.real.test.ts` › “asks a question, takes the answer”: the first turn, then the resumed turn with the answer                                          |
| `file-change.jsonl`              | `adapter.real.test.ts` › “changes a file in a workspace-write sandbox”                                                                                       |

Redacted before committing: the home folder (`/Users/<name>/` → `~/`), the scratch folder path,
Cloudflare ray ids and OpenAI request ids. Nothing else identifies the account (Codex prints no
email or account id in exec output). Thread ids are kept: the resume test needs them.
