# 06 · Agents & providers

[Workflow automation](diwan/workflow-authoring.md) · Review generated plans before activation.

[Interaction Engine](diwan/interaction-authority.md) · Screen content cannot grant authority.

[Infrastructure Engine](diwan/infrastructure-authority.md) · Default to O0.

[Delivery Engine](diwan/devops-authority.md) · Agents cannot grant production access.

[Quality Engine](diwan/quality.md) · Check contribution history across agents and models.

[Execution environments](diwan/environment-continuity.md) · Journal each attempt and verify durable export before destruction.

[Project architecture](diwan/project-worktrees.md) · A candidate has an independent writable attempt root.

[Session architecture](diwan/session-terminal.md) · Negotiate actual interaction and recovery capabilities.

[Extension architecture](diwan/skills.md) · Resolve portable methods independently of model choice.

[Provider contracts and entitlement](diwan/ai-providers.md) · ADR-0040

[Agent residency and process cleanup](diwan/resource-lifecycle.md) · ADR-0038

A model change must preserve [data routing constraints](diwan/data-trust.md#data-classification). Credentials stay with a scoped broker. A new adapter cannot inherit the personal session of a prior worker.

[Worker selection](diwan/supervision.md#choosing-a-worker) filters grants and capacity before comparing candidates. [Model routing](diwan/controls.md#route-by-accepted-outcome) accounts for retries, transfers and independent review.

> Agent execution, discovery and supervision belong to Community ([23](23-editions-and-commercial-boundary.md)). The existing Claude Code/Codex adapters are implemented; provider orchestration and the broader working styles below remain planned. See the [implementation snapshot](15-roadmap-and-tasks.md#current-implementation-snapshot).

## 1. Concepts

Use [persistent identities](diwan/runtime.md), [scoped team grants](diwan/teams.md) and [portable state](diwan/transfer.md). A provider supplies inference. A runtime manages a session. A runner executes on a device. A profile pins instructions and skills. A logical run can span multiple attempts. Earlier adapter names and provider chains below describe beta mappings and candidate routing preferences only.

## 2. Built-in agent profiles

Candidate examples do not impose vendor priority. Apply [Balanced selection](diwan/ai-routing.md) unless explicitly overridden.

| Profile | Role | Purpose | Illustrative candidates | Default tool rules |
|---|---|---|---|---|
| **Planner** | planner | Break down epics/stories into DoR-ready tasks with criteria and dependencies; re-plan | Claude → Codex → Gemini | Read-only repo access; no shell writes |
| **Builder** | builder | Implement a task on a branch; write tests; keep `HANDOFF.md` updated | Claude → Codex → opencode | Edit files in worktree, run tests/linters; no network installs without policy |
| **Reviewer** | reviewer | Review PRs for correctness, maintainability, conventions | Codex → Claude (must differ from Builder) | Read-only; PR comments |
| **Security** | security | Threats, secrets, auth, injection, dependency risk | Claude → Codex | Read-only; run scanners |
| **Architect** | architect | Design decisions, ADRs, schema/API changes | Claude → Gemini | Read-only; write `docs/adr/*` |
| **QA** | qa | Map criteria to evidence, run test suites, check regressions | Codex → Claude | Run tests; read CI logs |
| **Docs** | docs | Update READMEs/docs when behaviour changes | Gemini → Claude | Edit `docs/**`, `*.md` |
| **Manager** | manager | Catch-ups, triage, retro, re-plan proposals | Claude → Gemini | Read-only on everything; writes proposals only |
| **Assistant** | assistant | The agent you talk to: answers, acts via confirmation cards, guides setup ([18](18-diwan-assistant.md)) | Claude → Codex → Gemini → (local model) | Diwan MCP tools only; actions via policy |

You can create custom profiles (e.g. "Swift specialist", "Terraform builder") by cloning one and changing instructions, skills or chain.

## 2a. Implicit local CLI accounts
A signed-in agent CLI found by the machine scan (Claude Code, Codex, …) is registered as a `localCli` provider account (`local:claude-code@MacBook`, `runnerId` set). It is a discovery candidate only. Require owner consent, current entitlement, policy and verified capabilities before use, including first run.

The server keeps it in step with each scan: a CLI that signs out or is uninstalled turns the account to **Error**, and signing in again turns it back to **Active**. A **Disabled** account (the owner's choice, or a revoked machine) is never changed by a scan. The account is created only once its CLI is seen signed in. Tools that map to providers: `claude-code` → claude, `codex` → codex, `opencode` → opencode, `gemini-cli` → gemini.

## 3. Adapters

| Adapter | Mode | Notes |
|---|---|---|
| `claude-code` | `claude -p` with stream-json in and out and the stdio permission host (the protocol the Claude Agent SDK uses); Claude Code `>=2.1.319 <2.2.0` | Questions via `AskUserQuestion`; permission mode `acceptEdits` by default, other prompts denied until policy decides them; hooks (`PreToolUse`, `PostToolUse`) for policy enforcement come with DIW-402 |
| `codex` | `codex exec --json` (Codex CLI pinned to 0.167.0) | Sandbox mode set from policy; approvals off (exec cannot ask); questions through the final-message schema (see “`codex` in detail” below) |
| `opencode` | opencode server mode + SDK | Multiple underlying models |
| `gemini-cli` | Headless mode | |
| `pty-generic` | PTY wrapper | Fallback for interactive-only tools; limited event fidelity |

Adapters must translate every agent-specific output into the normalised `RunEvent` stream ([03 §2.5](03-architecture.md)). They implement `AgentAdapter` from `packages/adapters` and run their CLI with `AgentProcess`; the runner owns `seq`, the outbox, the run log, secrets and the checkpoint. The agent gets only the environment the runner gives it (an allow-list plus the run's secrets); an adapter names any extra variable its CLI needs in `envAllowlist`. Adapters register every agent process with `RunContext.register` as soon as it starts, await `RunContext.output` (backpressure from the run log) and end every run with `AgentProcess.terminate()`, which stops everything left in the agent's process group or fails the run with `ProcessGroupError`; a process that left the group on purpose (`setsid`) is not reached (docs/14 §2, DIW-402). The runner does not rely on that: when a run ends it closes the adapter's stream, waits up to 10 s for its cleanup, then terminates every registered process group itself. A cleanup that fails (`CLEANUP_FAILED`, also for a synchronous throw from `return()`), does not finish in time (`CLEANUP_TIMEOUT`), or a group that cannot be stopped (`PROCESS_GROUP`, one per group, with its id) fails the run, and every such failure is reported, never hidden behind another ([03 §2.5](03-architecture.md)); a run is only reported as succeeded once its registered groups are confirmed gone. Adapter versions are pinned per runner and shown in **Agents → Runners**.

> Agent CLIs change quickly. Each adapter passes the shared contract suite (`packages/adapters/src/contract`: start, activity, question, usage, rate limit, finish, and the failure paths) against transcripts of its CLI, captured from the pinned version, on every change and before every CLI upgrade. Each adapter pins the CLI versions it supports and fails a run on any other version with an error that says what to install.

**`claude-code` in detail.** The runner starts `claude -p --input-format stream-json --output-format stream-json --verbose --permission-prompt-tool stdio --permission-mode <mode> --session-id <runId>` in the worktree, after `claude --version` confirms a supported version (else a non-retryable error naming the version to install). The prompt is the first stdin message, never an argument. The adapter reads output while writing startup messages. Messages entered during startup follow the prompt in order. Claude Code's own auto-update and auto memory are off for the run (`DISABLE_AUTOUPDATER=1`, `CLAUDE_CODE_DISABLE_AUTO_MEMORY=1`).

Claude Code takes no configuration from the repository: it starts with `--setting-sources user` (the owner's own `~/.claude` settings only, never the worktree's `.claude/settings.json`, `settings.local.json`, `.mcp.json`, skills, commands or subagents), a Diwan-written `--settings` file and `--strict-mcp-config --mcp-config` with no servers, both in a private folder (0700) outside the worktree that is removed when the run ends. So nothing an agent or a repository writes can add hooks, allow rules or MCP servers to a run (P4); DIW-402 puts Diwan's enforcement hooks in that settings file. The repository's instructions still reach the agent: `CLAUDE.md` and `.claude/CLAUDE.md` at the worktree root (or `AGENTS.md` when there is neither), with `@path` import lines expanded one level, go into the system prompt through `--append-system-prompt-file`. Only regular files inside the worktree are read, each at most once, at most 32 imports, 256 KiB (UTF-8) in all, headings included; a file that doesn't fit gives its beginning and the rest is left out with a note. `.claude/rules` and nested CLAUDE.md files are not loaded. It translates:

| Claude Code | RunEvent |
|---|---|
| assistant text | `activity` |
| tool use | `tool_call` (summary from the tool's input: description, path relative to the worktree, pattern, URL) |
| Bash result (not denied) | `command` (`exitCode` null: Claude Code doesn't report it) |
| Write / Edit / MultiEdit / NotebookEdit result | `file_changed` (added for a new file, else modified) |
| `can_use_tool` request for `AskUserQuestion` | `question`; the owner's answer (`send`) goes back as the tool's answer: one question takes the text, or option numbers mapped to their labels; several questions take it as one free reply |
| any other permission request | denied, with a reason telling the agent not to work around it |
| `result.modelUsage` | `usage`: the change since the previous `usage`; `exact` false when no API key pays (`apiKeySource: none`) |
| `rate_limit_event` `rejected`, assistant `error: rate_limit`, or HTTP 429 | `rate_limited { resetAt }`; the stream then ends without `finished`, so the run pauses |
| error result (signed out, max turns, …) | `error` (not retryable for sign-in and account errors), `finished { failed }` |

Once a turn's result is in and no question is open, the adapter closes stdin and Claude Code exits. `pause` and `stop` send Claude Code's `interrupt` control request and close stdin; a CLI still running after the grace period is terminated. Long stdout lines are put back together from their `cut` pieces up to 16 Mi characters; longer ones are dropped. A reader can stop waiting for output without consuming the next line or stopping the process. The run log also gets whole lines, each in one write, so the runner's redaction sees each secret whole; nothing of a line over 16 Mi characters is logged, only `[Diwan left out a line of N characters: …]`. Agent output the adapter itself cuts down (the stderr excerpt in a crash's error) is redacted with `RunContext.redact` first and cut afterwards. A stop or pause that arrives while the run is starting is checked again right before the agent starts and before the prompt is written: a stopped run's agent never gets the task.

**`codex` in detail.** The `codex` adapter runs `codex exec --json` under `AgentProcess`, one process per turn, and resumes the same Codex thread (`codex exec … resume <thread id> -`) to deliver an answer or a redirect. It does not use the Codex SDK: the SDK spawns the CLI itself (no process group, unbounded lines, its own copy of the CLI), so the runner could not register or bound it, and its events are the same JSONL.

- **Pinned CLI.** Only Codex CLI 0.167.0 is accepted. `start` checks `codex --version` first; any other version, or no Codex on PATH, fails the run with an error that says what to install (`UnsupportedCodexVersionError`, `CodexNotInstalledError`). Real transcripts of that version are the adapter's test fixtures.
- **Isolation (P4).** Only owner- and Diwan-controlled config applies; the repository cannot grant its agent anything. Runs use `--ignore-user-config`: the owner's `config.toml` (its MCP servers, plugin switches, notify hooks, model and features) is not read; sign-in still comes from `CODEX_HOME`, the one extra allow-listed variable, and so do the owner's hooks (`hooks.json`) and installed plugin skills there, which still load (seen in the `command` capture, docs/14 §2), `--sandbox workspace-write` (or `read-only`) with network off, and `approval_policy="never"`. Command-line flags sit above every project config layer, and a repository's `.codex/` config, hooks, MCP servers and rules load only for a trusted project, which only the owner's config or managed config can declare (never the repository; checked with the real CLI, docs/14 §2). `AGENTS.md` still reaches Codex, as instructions. The prompt goes through stdin. Codex keeps `.git` read-only in its sandbox, so the runner's checkpoint commit is what saves its work. Its `workspace-write` sandbox also lets commands write in `$TMPDIR` and `/tmp` (Codex's default; tools need it). The adapter runs nothing in the worktree except Codex itself (the version probe and each turn); no git.
- **Questions.** `codex exec` refuses every approval and user-input request, so Codex cannot ask mid-turn. Each turn runs with `--output-schema`: the final message is `{ status: "done" | "question", message }`, checked with Zod. `question` becomes a `question` event and the run waits for `send`; a final message that does not match counts as `done`. A message sent during a turn interrupts it (SIGINT) and resumes the thread with that message.
- **Events.** Commands → `command` (with `activity` when they start), file changes → `file_changed` (paths relative to the worktree), MCP tools, web search and sub-agents → `tool_call`, reasoning, plan updates and interim messages → `activity`. Codex's own retries and warnings go to the run log only.
- **Usage.** One `usage` per turn: the change since the previous `usage` (Codex reports the thread's running total, so a resumed turn is the difference): input without cached input, cached input as `cacheTokens`, output (reasoning included). `costUsd` is null (no known price) and `exact` false: Codex reports no model, so neither the adapter nor the server can price its tokens, and an unknown cost is never shown as $0.00 (DIW-114).
- **Limits and sign-in.** Codex prints no error codes, so the adapter reads its messages (`codex-rs/protocol/src/error.rs`): a usage limit, out of credits, spend cap, quota or HTTP 429 → `rate_limited` with the reset time Codex printed (its local time; `null` when none), and the stream ends without `finished`; HTTP 401 or an expired sign-in → a non-retryable `error` that says to run `codex login`.
- **Run log.** Raw output goes to the run log in whole lines (a line cut into pieces is joined first, so redaction sees each secret whole; a line over 16 Mi characters is replaced by a note), and agent text is redacted before the adapter shortens it into a summary.
- **Pause / stop.** Pause sends SIGINT (terminated after 10 s); stop terminates the process group and ends with `finished { cancelled }`.

## 4. Context given to every run

1. Task: title, description, acceptance criteria, labels, linked items.
2. `HANDOFF.md` from the branch (if continuing).
3. Profile instructions + compiled skills ([09](09-skills-and-plugins.md)).
4. Project conventions (`AGENTS.md` / `CLAUDE.md` of the repo).
5. Diwan contract: *"Commit early. Update HANDOFF.md before you stop. Ask a question instead of guessing on product decisions. Never edit outside the worktree."*

## 5. Handoff contract (`HANDOFF.md`)

For repository work this human-readable note accompanies the structured checkpoint. A commit alone cannot transfer the execution ledger. Example for a task branch follows.

```markdown
# Handoff · AJR-142 · Add booking cancellation endpoint

## Status
Implementing refund rules; endpoint and validation done. 3/5 criteria met.

## Done
- POST /bookings/{id}/cancel with 409 on already-cancelled (tests: cancel.spec.ts)
- Validation of cancellation window

## Next
- Partial refund calculation for < 24h cancellations
- Update OpenAPI spec

## Decisions
- Soft delete (status = cancelled), confirmed by Nasr on 2026-10-29

## Open questions
- None

## Last run
codex · Builder · run 7f3c… · checkpoint a3f9c21
```

The runner refuses to finish a run without a checkpoint commit and an updated `HANDOFF.md`: a run that reports success without them fails. A run that pauses (owner pause, rate limit, runner shutdown) without them is not failed: it stays paused and resumable, with a retryable error saying what is missing, and the requirement applies again when it finishes. When there is no configured Git author email, the runner uses a placeholder address. Machine names with no ASCII letters or digits use `runner@machine.diwan.invalid`.

## 6. Failover

| Trigger | Detection | Action |
|---|---|---|
| Rate limit | Structured hints first, versioned CLI fallback or Unknown | Cool the affected scope. Fixed waits. Otherwise re-evaluate authorized alternatives after reconciliation. |
| Auth failure | Confirmed authentication error | Disable the affected route and notify the owner. Never copy credentials. |
| Budget hit | Usage roll-up crosses budget | Policy `budget.exceed` |
| Stall | Task-specific progress timeout | Diagnose, bound repair attempts and transfer or escalate |
| Runner offline | Heartbeat lost 60 s | Run → Paused; may continue on another runner from checkpoint |

Filter candidates by permission, capability, remaining budget, user routing mode and reviewer independence before ranking. Wait or escalate when no eligible reviewer exists. Reconcile uncertain operations before any retry.

## 7. Usage & credits

| Account kind | Consumed | Remaining |
|---|---|---|
| API key | Confirmed receipt or versioned estimate | Ledger balance after reservations and uncertainty |
| Subscription | Reported allowance and separate estimated API equivalent | Reported reset, labeled estimate with confidence or Unknown |

Normalize counters into idempotent usage deltas. Preserve raw provenance, price revision and separate cache reads and creation. Aggregate by attempt, task, project, workspace, profile, connection and day under [AI accounting](diwan/ai-economics.md).

**As built (DIW-114).** The server keeps one `usage_records` row per `usage` event (its time, account, tokens and cost in micro-dollars) and one `limit_events` row per `rate_limited`, written with the event (its time is the event's, on the runner's clock: a machine whose clock is off moves usage near midnight into the next or previous day). A cost is one of three things, and every surface says which: **exact** (`exact: true`, billed per token by an API key), an **estimate** (`exact: false`, a subscription's cost-equivalent, shown with ≈), or **no price** (`costUsd: null`; Codex today, whose events carry no model, so there is nothing to price; the tokens are still counted and shown). A run with no usage yet shows that, not $0.00. A signed-in CLI (`localCli`) counts as an API account when its latest usage was exact and as a subscription otherwise. A subscription's remaining is always shown with ≈: from a learned `LimitEstimate` when there is one (“≈ 58% left in the last 5 hours · learned from 6 limits”), otherwise as “≈ Remaining: not known yet” with how many limits it has reached. Runners before DIW-114 sent Codex usage as `costUsd: 0, exact: false`; the server reads that as no price too. Learning the estimates (and Cooling) is DIW-213; the price table and the model in `usage` events are a follow-up, [DIW-885](15-roadmap-and-tasks.md#found-by-the-phase-1-realignment-12-november-2026) (until then nothing is priced by the server).

**Bounds.** Usage comes from agent output, which is untrusted. One `usage` event may carry at most 1 billion tokens of each kind and $100,000 (`USAGE_EVENT_MAX_TOKENS`, `USAGE_EVENT_MAX_COST_USD`: far beyond one real turn). The runner checks each one: usage outside the bounds, or not a count at all, is not sent; it becomes an `error` with code `USAGE_OUT_OF_RANGE` on the run's timeline, and a warning with the figures reported in the runner log (the figures are agent output, so they stay off the timeline). The server sums usage as Postgres `numeric` and reads sums as exact integers; a sum past 2^53 − 1, the largest whole number a JSON client holds exactly, is sent at that cap with `capped: true` and shown with ≥ (a run's own sums stop there too, `runs.usage_capped`).

## 8. Concurrency & isolation

- Each Git writing attempt gets an independent worktree under `.diwan/worktrees/<project>/<repo>/<attempt>`. Protect the user checkout and shared metadata.
- Two runs never write the same branch at the same time.
- Dispatcher compares planned and actual overlap. Coordinate independent edits and serialize exclusive changes.
- Each provider account has a max-concurrency setting (subscriptions often allow few parallel sessions).

## 9. Working styles and offline intelligence

Community supports assisted, supervised and autonomous work. These describe how much work the person delegates, not a second set of permission modes. Keep action-level Off/Ask/Notify/Auto and the existing Supervised/Balanced/Autopilot presets; any UI mapping between working styles and presets needs a specific design.

Discover installed agents, show which are usable and let the user choose provider/model chains. Use an available capable model for planning and judgement, while the deterministic dispatcher owns assignment, retries, concurrency and budgets. No persistent model session owns project state.

Local-model support is a Community requirement. Installing models is optional; offline AI works only when a compatible local runtime and model are available. Setup and deterministic basic controls still work without either. Never silently switch to a paid API or download large model files without the user's explicit choice and applicable policy. Enterprise can administer approved configurations centrally; it cannot make discovery, delegation or autonomous execution paid-only.

## Supervisor and execution placement

Discover installed supported agents and compatible local/provider models during setup. A model adapter supplies reasoning; a coding-agent adapter owns a tool/session lifecycle. Preserve existing Claude Code/Codex CLI process controls rather than replacing them merely because SDKs exist.

Users select the supervisor model. Disclose capability-changing fallback and require the accepted policy/consent; retain deterministic basic-mode answers when intelligence is unavailable. Full offline reasoning needs a prepared compatible local model. Planning uses [project evidence](platform/knowledge-and-retrieval.md); commands use typed policy-checked tools.

Provision agents into authorised [execution environments](platform/execution-environments.md) or connect controlled runtimes. Host discovery does not expose host credentials/files to every guest. Each adapter declares actual resume, terminal, usage, image, tool and permission capabilities; unsupported behaviour is explicit.
