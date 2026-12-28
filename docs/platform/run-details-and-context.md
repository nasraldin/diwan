# Run details and context usage

**[Supervision target](../diwan/continuity.md#long-term-context).** Show current decision evidence and checkpoint freshness. Recheck access before opening references.

**[Current contract](../diwan/README.md).** Keep one timeline across attempts. Label local pending changes separately from confirmed progress. Prior implementation choices below apply only where compatible.

**Status:** approved target requirements (owner, 11 November 2026); not implemented. Community scope. Requirement FR-90. Tasks DIW-758–764, in the [implementation plan](../superpowers/plans/2026-11-11-run-details-and-context.md).

**Scope diagram:** [how the data flows](#how-the-data-flows) below; it extends [starting a run](../architecture/scenarios.md#3-starting-a-run-on-a-local-folder-built) and the [runner components](../architecture/components.md#runner-appsrunner).

## Purpose

While an agent works, the owner should be able to see what that agent is working **with**: where it runs, which model it is, how full its context window is, which tools and instruction files it loaded, and what it has changed so far. Coding tools show this in a side panel for their own sessions. Diwan should show it for every run, whichever agent runs it, in one place and in the same words.

It answers four questions a supervisor asks during a long run:

1. **Is this run close to its context limit?** A run near the limit is about to compact or degrade, and is a good moment to checkpoint or hand off.
2. **Is it the agent and model I meant?** The model the agent reports, not the one that was requested.
3. **What can it reach?** The tools and tool servers it loaded, and the instruction files it read.
4. **What has it produced?** Files changed, lines added and removed, and, once code hosts exist, the change request and its checks.

## What exists today

The Run view ([S04](../screens/S04-run.md)) has a details rail with the agent, machine, folder, branch, checkpoint, start time and cost. `Run.usage` holds summed token counts and cost. Nothing else on this page exists:

| Information | Today | Why |
|---|---|---|
| Agent, machine, folder, branch, checkpoint, cost | **Built** | `Run` fields; rail in `apps/desktop/src/renderer/run-view.tsx` |
| Tokens used by the run so far | **Built** as a sum | `usage` run events; this is spend, not how full the context is |
| Model the agent reported | Not built | The `started` event carries the adapter and its version only |
| Context window: used and size | Not built | No event carries it; adapters do not read it |
| Context by category (messages, tools, instructions…) | Not built | Agent CLIs do not report it in their headless output today |
| Tools and tool servers loaded | Not built | Claude Code reports them at start; the adapter ignores those fields |
| Instruction files in effect | Not built | The runner knows the worktree; nothing lists them |
| Files changed | **Built** as a list | `file_changed` events; no line counts, no diff |
| Lines added and removed | Not built | The runner checkpoints but reports no diff statistics |
| Change request and checks | Not built | Needs code hosts (DIW-201/202) and DIW-214 |
| Steps with their state and duration | Not built | The Timeline lists commands and tool calls, but a `command` or `tool_call` event has no duration and nothing pairs its start with its end |

## Principles

- **Report, never guess.** Every value comes from the agent's own output, the runner's own knowledge of the worktree, or Git. A value Diwan cannot get is shown as *not reported by this agent*. It is never filled with a plausible number.
- **Exact or approximate, always labelled.** A value the agent states is exact. A value Diwan derives (for example a token estimate for a file) is marked "≈", as [usage](../06-agents-and-providers.md#7-usage--credits) already does.
- **Each adapter declares what it can report.** The panel shows the same sections for every agent and says which ones this agent supports ([06 · Supervisor and execution placement](../06-agents-and-providers.md#supervisor-and-execution-placement): unsupported behaviour is explicit).
- **Read-only.** The panel changes nothing. Compacting, clearing context or changing the model are separate actions that would need their own policy entries; none is proposed here.
- **Agent-reported text is untrusted.** Tool names, server names and file paths come from a process Diwan does not trust. They are length- and count-capped, redacted like all run output, and rendered inertly ([14 §2](../14-security-and-privacy.md#2-threats-and-mitigations)).

## What the panel shows

The existing **Run details** rail on S04 gains sections. The layout, components and copy are a design task (DIW-758); this section fixes the content and its states, not the visuals.

| Section | Content | Source | States |
|---|---|---|---|
| **Environment** | Machine, project or folder, branch, isolation (worktree today), agent, **model as reported** | `Run`, runner, adapter | Model: reported · not reported |
| **Context** | Used and window size in tokens, the percentage, and a bar. Where the agent reports it: the breakdown by category | Adapter | exact · approximate · not reported · not started |
| **Loaded** | Tools (count, expandable list), tool servers with their state (connected, failed, needs sign-in), skills | Adapter | reported · not reported |
| **Instruction files** | The instruction files in the worktree that agents read (`AGENTS.md`, `CLAUDE.md`, `GEMINI.md` and nested ones), each with its size; and what Diwan itself supplied to the run ([06 §4](../06-agents-and-providers.md#4-context-given-to-every-run)) | Runner | Always available for a started run |
| **Changes** | Files changed, lines added and removed against the run's base. Later: the change request, its state and its checks | Runner (Git); later the code host | no changes · counts · later: change request |

Not in this feature: a list of "outputs" separate from Files changed. Deliverables other than source changes are [artifacts](documents-and-artifacts.md) (P26) and appear here when that exists.

### Activity: what the agent is doing, and how long each step took

Coding tools list a session's background steps with a state and a duration. In Diwan this belongs on the **Timeline**, which already shows each command and tool call; it is not a second list.

- A step that has started and not finished is **running**: it is pinned at the top of the Timeline with its elapsed time, and the header shows how many are running.
- A finished step shows its **duration** and its result: succeeded, failed (with the exit code for a command) or cancelled.
- A filter narrows the Timeline to steps only, grouped as Running and Finished, newest first.
- Durations come from the agent's own start and end of each step, measured by the adapter. Where an agent reports a step only once, the step has no duration and none is invented.

Contract, additive: `command` and `tool_call` run events gain `stepId` (nullable; the same on a step's start and its end), `phase` (`started` · `finished`, default `finished` so today's events keep their meaning), `durationMs` (nullable) and, for `tool_call`, `failed` (nullable). The projection stores nothing new: the Timeline derives the list from the run's events, as it does today.

### Context states

- **Approaching the limit.** At or above a threshold the bar changes to the warning tone and the section says so in words. The threshold is a setting, `runs.context.warnAtPercent`, default 80 ([decision 1](#decisions)). No notification is sent in the first version: this is information on a screen the owner is already looking at.
- **Compacted.** When an agent reports that it compacted its context, the timeline records it and the bar drops. If the agent does not report it, Diwan does not infer it.
- **Finished run.** The panel shows the last values, marked as final.

### What each agent can report

To be confirmed by recorded transcripts in the adapter tasks; until then this table is **unverified**. Approval of this specification does not confirm it.

| Value | Claude Code | Codex |
|---|---|---|
| Model | Expected at session start | Expected from configuration or turn events |
| Context used | Expected from per-message usage (the input side of the latest request) | Unknown: the running usage total is spend, not occupancy |
| Context window size | Unknown: needs a reported value or a per-model table | Unknown |
| Breakdown by category | Not in headless output, as far as is known | Not known |
| Tools, tool servers, skills | Expected at session start | Not known; runs do not load the owner's own configuration today |

Where a value is "unknown" and turns out to be unavailable, the adapter declares it unsupported and the panel says so. The feature is still useful with the Environment, Instruction files and Changes sections alone, which need nothing from the agent.

## Domain and contracts

Additive changes to `packages/contracts`; no existing field changes meaning.

- **`RunSession`** (new, on `Run.session`, nullable until reported): `model` (string, nullable), `capabilities` (which of `context`, `contextBreakdown`, `tools`, `toolServers`, `skills` this adapter reports), `tools` (names, capped), `toolServers` (`name`, `state`), `skills` (names), `instructionFiles` (`path` inside the worktree, `bytes`), `supplied` (what Diwan gave the run: kind and bytes).
- **`RunContextUsage`** (new, on `Run.context`, nullable): `usedTokens`, `windowTokens` (nullable), `exact` (boolean), `breakdown` (nullable list of `category`, `tokens`), `compactions` (count), `at`.
- **`RunChanges`** (new, on `Run.changes`, nullable): `files`, `additions`, `deletions`, `baseSha`, `headSha`.
- **Run events** (new types, same envelope and ordering rules as today): `session` (carries `RunSession`; sent once after `started`, and again only if it changes), `context` (carries `RunContextUsage`; rate-limited by the runner to at most one every few seconds, latest wins), `changes` (carries `RunChanges`; sent with each checkpoint).
- The projection (`applyRunEvent`) stores the latest of each on the run row. A replayed event changes nothing, as today. `run.updated` already carries the `Run`, so clients need no new stream.

The reported model is also the value that [agent governance §5.2](../engineering/agent-governance.md#52-knowing-which-model-did-the-work-diw-749-diw-757) needs from a launcher (DIW-749). This feature surfaces it; using it as a trusted identity is that task's decision.

## How the data flows

```mermaid
sequenceDiagram
  participant A as Agent CLI
  participant Ad as Adapter
  participant R as Runner
  participant API as API server
  participant App as Desktop app
  A-->>Ad: session start (model, tools, tool servers)
  Ad->>R: session (what it could read, and what it cannot report)
  R->>R: add instruction files and what Diwan supplied, cap and redact
  R->>API: run event: session
  loop while the agent works
    A-->>Ad: message with token usage
    Ad->>R: context (used, window, exact or approximate)
    R->>R: keep the latest, send at most one every few seconds
    R->>API: run event: context
  end
  R->>R: checkpoint, then git diff statistics against the base
  R->>API: run event: changes
  API->>API: applyRunEvent stores the latest of each on the run
  API-->>App: run.updated
  App->>App: Run details rail shows each section, or says it is not reported
```

All three events travel through the existing outbox, acknowledgement and replay path. Nothing new crosses a trust boundary: the same channel, validation and redaction apply ([security](../architecture/security.md), boundaries B3 and B4).

## Security and privacy

- The panel shows names and sizes, never contents: no file content, no environment values, no tool-server addresses or credentials. A tool server's address can carry a token, so only its name and state are stored.
- Instruction file paths must resolve inside the run's worktree; anything else is dropped.
- Lists are capped (200 tools, 50 tool servers, 100 instruction files, 120 characters a name); the event stays within the existing frame and field limits ([03 §2.4](../03-architecture.md#24-runner-appsrunner)).
- When teams exist, this data follows the run's own permissions: a member who may not see the run may not see its details ([collaboration](collaboration-and-authority.md)).

## Failure behaviour

| Failure | Behaviour |
|---|---|
| The agent reports nothing for a section | The section says it is not reported by this agent; the run is unaffected |
| A reported value fails validation | The adapter drops that value, logs it without content, and the section stays as it was |
| The agent changes its output format | The adapter's pinned versions already refuse unknown versions ([03 §2.5](../03-architecture.md#25-adapters-packagesadapters)); a supported version with a missing field degrades to not reported |
| Git cannot produce diff statistics | `changes` is not sent; the checkpoint still succeeds, and the section keeps the last value |
| Events arrive late or twice | The latest by `seq` wins; a replay changes nothing |

Reporting never blocks or fails a run. A run that works without this feature works with it.

## Acceptance evidence

- A Claude Code run shows its reported model, its tools and its context usage; the percentage rises as the run proceeds, from a recorded transcript.
- A Codex run shows the sections it supports and "not reported by this agent" for the rest, with no invented number.
- A run in a folder with `AGENTS.md` and a nested one lists both with sizes; a file outside the worktree never appears.
- After a checkpoint the Changes section shows file, addition and deletion counts that match `git diff --shortstat` for the same range.
- A tool-server address or secret in the agent's output never reaches the server.
- A long-running command appears as running with a rising elapsed time, then as finished with a duration that matches the recorded transcript; a step reported once shows no duration.
- English left-to-right and Arabic right-to-left, light and dark, for every state; numbers, paths and model ids keep their direction.

## Approved terms

The owner approved these terms and their Arabic on 11 November 2026. They join the [glossary](../glossary.md) with the task that adds their catalog keys (DIW-763): a test requires every glossary term to have a key with exactly its English and Arabic text.

| Concept | English (UI) | Arabic (UI) | Code identifier | Meaning |
|---|---|---|---|---|
| Context window | Context window | نافذة السياق | `context` | How much text a model can hold in view at once, in tokens |
| Context usage | Context usage | استهلاك السياق | `RunContextUsage` | How much of a run's context window is in use. Not the same as Usage, which is spend |
| Instruction file | Instruction file | ملف التعليمات | `instructionFiles` | A file in the repository that agents read as rules: `AGENTS.md`, `CLAUDE.md`, `GEMINI.md` |

## Decisions

Decided by the owner on 11 November 2026.

1. **Warning threshold.** A setting, `runs.context.warnAtPercent`, default 80.
2. **Notification on a near-full context.** None. Reconsider when dispatch can act on it, for example by handing off before the limit.
3. **Window size the agent does not state.** Show used tokens only, with no percentage. No per-model table is kept.
4. **Phone.** Desktop first. iOS shows the Context line only, with the iOS work (DIW-303).

## Out of scope

Compacting or clearing context from Diwan; changing a run's model; per-category breakdown that Diwan estimates itself; the change request and its checks (DIW-214, P06); artifacts (P26); budgets by context size.
