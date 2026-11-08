# 06 · Agents & providers

## 1. Concepts

- **Provider** — a tool/vendor that can execute coding work: Claude Code, OpenAI Codex, Gemini CLI, opencode, and others later (Antigravity when it offers a headless mode).
- **Provider account** — one way to pay for a provider: a subscription (e.g. Claude Max) or an API key.
- **Agent profile** — *who* does the work: a role, instructions, skills, tool permissions and an ordered **provider chain**.
- **Run** — one profile working on one task through one provider account on one runner.

## 2. Built-in agent profiles

| Profile | Role | Purpose | Default chain | Default tool rules |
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
A signed-in agent CLI found by the machine scan (Claude Code, Codex, …) is registered as a `localCli` provider account (`local:claude-code@MacBook`, `runnerId` set). It is usable immediately — including by the Assistant during first run — and can later be converted into a named account with limits and labels.

The server keeps it in step with each scan: a CLI that signs out or is uninstalled turns the account to **Error**, and signing in again turns it back to **Active**. A **Disabled** account (the owner's choice, or a revoked machine) is never changed by a scan. The account is created only once its CLI is seen signed in. Tools that map to providers: `claude-code` → claude, `codex` → codex, `opencode` → opencode, `gemini-cli` → gemini.

## 3. Adapters

| Adapter | Mode | Notes |
|---|---|---|
| `claude-code` | Claude Agent SDK / `claude -p --output-format stream-json` | Hooks (`PreToolUse`, `PostToolUse`) used to enforce policies; permission modes set from policy |
| `codex` | Codex SDK / `codex exec --json` | Sandbox + approval modes set from policy |
| `opencode` | opencode server mode + SDK | Multiple underlying models |
| `gemini-cli` | Headless mode | |
| `pty-generic` | PTY wrapper | Fallback for interactive-only tools; limited event fidelity |

Adapters must translate every agent-specific output into the normalised `RunEvent` stream ([03 §2.5](03-architecture.md)). They implement `AgentAdapter` from `packages/adapters` and run their CLI with `AgentProcess`; the runner owns `seq`, the outbox, the run log, secrets and the checkpoint. The agent gets only the environment the runner gives it (an allow-list plus the run's secrets); an adapter names any extra variable its CLI needs in `envAllowlist`. Adapters register every agent process with `RunContext.register` as soon as it starts, await `RunContext.output` (backpressure from the run log) and end every run with `AgentProcess.terminate()`, which stops everything left in the agent's process group or fails the run with `ProcessGroupError`; a process that left the group on purpose (`setsid`) is not reached (docs/14 §2, DIW-402). The runner does not rely on that: when a run ends it closes the adapter's stream, waits up to 10 s for its cleanup, then terminates every registered process group itself. A cleanup that fails (`CLEANUP_FAILED`, also for a synchronous throw from `return()`), does not finish in time (`CLEANUP_TIMEOUT`), or a group that cannot be stopped (`PROCESS_GROUP`, one per group, with its id) fails the run, and every such failure is reported, never hidden behind another ([03 §2.5](03-architecture.md)); a run is only reported as succeeded once its registered groups are confirmed gone. Adapter versions are pinned per runner and shown in **Agents → Runners**.

> Agent CLIs change quickly. Each adapter has a contract test suite (fake run, question, limit, finish) that runs on every adapter upgrade.

## 4. Context given to every run

1. Task: title, description, acceptance criteria, labels, linked items.
2. `HANDOFF.md` from the branch (if continuing).
3. Profile instructions + compiled skills ([09](09-skills-and-plugins.md)).
4. Project conventions (`AGENTS.md` / `CLAUDE.md` of the repo).
5. Diwan contract: *"Commit early. Update HANDOFF.md before you stop. Ask a question instead of guessing on product decisions. Never edit outside the worktree."*

## 5. Handoff contract (`HANDOFF.md`)

Kept at the repository root of the task branch, rewritten by every run:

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

The runner refuses to finish a run without a checkpoint commit and an updated `HANDOFF.md`: a run that reports success without them fails. A run that pauses (owner pause, rate limit, runner shutdown) without them is not failed: it stays paused and resumable, with a retryable error saying what is missing, and the requirement applies again when it finishes.

## 6. Failover

| Trigger | Detection | Action |
|---|---|---|
| Rate limit | Adapter `rate_limited` event (parsed limit message, HTTP 429, CLI exit code) | Account → Cooling until `resetAt`; policy `provider.fallback` |
| Auth failure | Adapter `error{auth}` | Account → Error; Critical notification; fallback |
| Budget hit | Usage roll-up crosses budget | Policy `budget.exceed` |
| Stall | No events for 10 min | Nudge → restart from checkpoint → Failed |
| Runner offline | Heartbeat lost 60 s | Run → Paused; may continue on another runner from checkpoint |

Fallback picks the next **Active** account in the profile chain. For Reviewer, it skips providers equal to the Builder's provider unless none remain.

## 7. Usage & credits

| Account kind | Consumed | Remaining |
|---|---|---|
| API key | Exact: tokens × price table per model | Exact against your budget |
| Subscription | Exact tokens/cost-equivalent from agent output and local logs | **Estimated**: learned from observed limit events and reset windows; shown with "≈" and a confidence hint |

Usage is attached to every run and rolled up per task, project, workspace, profile, provider account and day. The price table lives in `packages/contracts/pricing.ts` and is updated by a scheduled check.

## 8. Concurrency & isolation

- One worktree per task under `~/Diwan/.diwan/worktrees/<project>/<KEY>-<slug>`, one branch per task (`diwan/AJR-142-cancel-booking`); the main clone at `~/Diwan/<Workspace>/<project>` is never written by agents.
- Two runs never write the same branch at the same time.
- Dispatcher avoids parallel tasks whose declared paths overlap (Planner declares expected paths; conflicts → sequential).
- Each provider account has a max-concurrency setting (subscriptions often allow few parallel sessions).
