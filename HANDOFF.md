# Handoff · DIW-109 · Adapter: claude-code (headless, events, usage, rate-limit detection)

## Status
Implementation, review fixes (fresh review and Codex R1–R7), two security fixes and docs are done. PR #32 is open.

## Done
- `packages/adapters/src/claude-code/`: `ClaudeCodeAdapter` (adapter.ts), stream-json schemas
  (protocol.ts), message → RunEvent translation (translate.ts), `cut` piece reassembly with a
  16 Mi bound (lines.ts), pinned CLI range `>=2.1.319 <2.2.0` with `ClaudeCodeVersionError`
  (version.ts), and per-run configuration isolation plus project instructions (session.ts).
- Fixtures `fixtures/2.1.319/`: 5 real captures (redacted) and 7 synthesised transcripts,
  labelled. `fixtures/README.md` gives the sources.
- The shared contract suite `src/contract/` (`describeAdapterContract`, fake CLI, harness,
  README for DIW-110). It is not built into dist.
- `diwan-runner start` registers the adapter. The runner integration test is
  `apps/runner/src/claude-code.test.ts`.
- Docs: docs/06 §3 (adapter detail and table, contract suite, usage deltas), docs/03 §2.5,
  docs/14 threat table (configuration isolation).

## Decisions
1. Run the CLI directly, not the Agent SDK package: `claude -p` with stream-json both ways and
   `--permission-prompt-tool stdio`, which is the same protocol the SDK uses (verified in SDK
   0.3.319 `sdk.mjs`). No new dependency, and the process stays inside AgentProcess.
   *Cost if wrong:* the stdio host value isn't in the CLI reference. If it changes, the pinned
   version check and the contract suite catch it.
2. Questions come only through `AskUserQuestion`, routed via the stdio host. `send()` answers
   the oldest open question, or else sends a user message.
   *Cost if wrong:* small; DIW-216 builds the UI loop on these events.
3. Permission mode defaults to `acceptEdits`. Every other permission prompt is denied with a
   reason (fail closed, P3) until DIW-402. *Cost if wrong:* builder runs can't run arbitrary
   shell commands until DIW-402 adds policy-backed approvals.
4. `usage` events are deltas between Claude's cumulative `modelUsage` totals. `exact` is false
   when `apiKeySource` is `none` (subscription or cloud sign-in).
5. Supported CLI range is a minor line (`>=2.1.319 <2.2.0`): Claude ships patch releases almost
   daily. The CLI's own auto-update is off during runs.
6. Configuration isolation (security review): `--setting-sources user`, a Diwan `--settings`
   file, `--strict-mcp-config` with an empty `--mcp-config`, all from a private folder outside
   the worktree. Auto memory is off. Project CLAUDE.md / AGENTS.md go in through
   `--append-system-prompt-file`: bounded, regular files inside the worktree only, one level
   of `@imports`. *Tradeoff:* `.claude/rules`, nested CLAUDE.md, and project skills, commands
   and subagents don't load.
7. The session id is the run id (`--session-id <runId>`), so a later resume can find it.

## Codex review round (R1–R7), fixed with regression tests seen failing first
- R1: run-log writes go through `LogJoiner`. Each whole `cut` line is written in one call, and
  lines over 16 Mi are written in chunks with a 64 Ki overlap, so redaction sees whole secrets.
  The stderr tail is built the same way. Test: “a secret across the 1 Mi line limit reaches
  the run log whole (stdout|stderr)”.
- R2: stop and pause are checked again after `prepareSession` and before the prompt is
  written. Test: “a stop that lands while the agent starts means it never gets the task”.
- R3/R6: loader budget is in UTF-8 bytes with headings reserved. A file that doesn't fit gives
  its beginning. Duplicates are found by real path before the file is opened. Tests: “the first
  rules survive”, “an imported file longer than what is left…”, “counts the budget in UTF-8
  bytes”.
- R4: harness `dispose()` aborts and terminates first, then closes the stream with a bound.
  Test: `contract/harness.test.ts`.
- R5 (CI red): `FakeCli.until()` is a barrier driven by fs.watch. The pause test waits until
  the fake has read the prompt and uses a long grace. Proof: with a fake that starts 1 s late,
  the old test fails and the new one passes.
- R7: the contract start test checks that the registered pids equal the fake's recorded
  starts.

## Codex review round 2, fixed with regression tests seen failing first
The rule: redact the whole text first, then bound or cut the redacted result.
- R1: `LogJoiner` no longer writes chunks of lines over 16 Mi. Such a line is replaced in the
  log by `omittedLine(n)`. Tests: `lines.test.ts` › LogJoiner (secrets placed at the old chunk
  and overlap boundaries); `adapter.test.ts` › “a line over the run log's limit is left out of
  it entirely”.
- R8: seam addition `RunContext.redact(text)`, provided by the runner from the run's
  `Redactor`. The stderr excerpt is redacted before it is cut. Test: “the stderr excerpt in a
  crash error is cut only after redaction” (the reviewer's 600 + secret + 490 case).
- R5: `waitForRecord` counts folder changes with a watcher attached before each read, and
  reads again when a change landed during the read. It falls back to a bounded poll if the
  folder can't be watched (EMFILE, error) and always closes the watcher. Tests:
  `harness.test.ts` › three barrier cases.
- DIW-110 must provide nothing new; it gets `RunContext.redact` from the runner and the
  harness.

## Open questions / follow-ups
- DIW-402: hooks and policy decisions for permission prompts, an audit entry per denial, and
  OS-user isolation. The agent can still edit `~/.claude/settings.json` or the private folder
  as the same user.
- DIW-114: `rate_limit_event` carries `utilization` and `unifiedWindows`, which are not in the
  docs but are observed. These could feed the ≈ remaining figure, but no RunEvent carries them
  yet.
- DIW-216: the answer → resume loop on top of `question` / `send`.

## Verification
See the PR body: `pnpm verify` summary, live checks (`DIWAN_LIVE_CLAUDE=1`), and mutation
checks.

## Final state (coordinator, 2026-11-09)
- Codex review: r1 CHANGES REQUIRED (R1–R7) → r2 (R1, R8, R5 open) → r3 **APPROVE** at 78f47fd. Coordinator uncached verify at 78f47fd: adapters 116 (+2 live skipped), runner 101; CI green; builder live checks vs Claude Code 2.1.319 pass.
- Seam for DIW-110: describeAdapterContract, RunContext.register(agent), RunContext.redact(text), registered pids == started CLIs, `cut` pieces, envAllowlist, usage deltas.
- Residuals (DIW-402): agent runs as the runner's OS user; policy-backed approvals; `.claude/rules` + nested CLAUDE.md not loaded under isolation; Bash command exitCode null.
