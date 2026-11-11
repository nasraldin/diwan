# Run details and context usage Implementation Plan

> **For whoever implements this:** follow [`AGENTS.md`](../../../AGENTS.md) and the [engineering standards](../../engineering/engineering-standards.md). One task is one pull request, made by the session that owns it. No skill is required: none is adopted ([AI skills](../../engineering/ai-skills.md)). Steps use checkbox (`- [ ]`) syntax.

**Goal:** show, for every run, where it runs, which model it is, how full its context is, what it loaded and what it changed, and say plainly what an agent does not report.

**Spec:** [run details and context usage](../../platform/run-details-and-context.md) (FR-90). Screen: [S04](../../screens/S04-run.md).

**Plan status:** proposed on 11 November 2026; no task starts before the owner approves the specification and settles its [open decisions](../../platform/run-details-and-context.md#open-decisions).

**Architecture:** no new container, store or channel. Adapters read more of what the agent already prints; the runner adds what it knows about the worktree; three new run event types travel the existing outbox; the projection stores the latest of each on the run; the Run details rail renders them.

## Global constraints

- Additive contract changes only. `RunState`, the existing run events and `Run.usage` keep their meaning.
- A value is reported or absent. No estimate is presented as a fact; anything derived is marked approximate.
- Reporting never blocks, fails or slows a run: a failure here degrades to "not reported".
- Agent-reported text is untrusted: validated, capped, redacted, rendered inertly.
- No dependency is added. If a task finds it needs one, it stops and says why ([engineering standards §2](../../engineering/engineering-standards.md#before-adding-a-dependency-package-service-or-layer)).
- UI text in English and Modern Standard Arabic by [19](../../19-voice-and-copy.md), with the [glossary](../../glossary.md) terms.

## Order

```mermaid
flowchart LR
  T758["DIW-758<br/>design the rail sections"]
  T759["DIW-759<br/>contracts and projection"]
  T760["DIW-760<br/>Claude Code adapter"]
  T761["DIW-761<br/>Codex adapter"]
  T762["DIW-762<br/>runner: instruction files,<br/>diff statistics, throttle"]
  T763["DIW-763<br/>desktop rail"]
  T759 --> T760
  T759 --> T761
  T759 --> T762
  T764["DIW-764<br/>Timeline steps:<br/>state and duration"]
  T758 --> T763
  T758 --> T764
  T759 --> T763
  T762 --> T763
  T760 --> T763
```

DIW-758 and DIW-759 can start together: one is Figma, the other is `packages/contracts` and the server projection. DIW-760, DIW-761 and DIW-762 can then run in parallel: each owns a different folder and all consume the contract DIW-759 merged. DIW-763 is last. DIW-764 (steps on the Timeline) needs only the design: it touches the two existing events and the Timeline, not the new ones, so it can run beside the others as long as it and DIW-759 do not edit `run-events.ts` at the same time; whichever merges second rebases. DIW-761 does not block DIW-763: the rail must already handle an agent that reports nothing.

---

## DIW-758: Design the Run details sections

**Depends on:** the specification approved
**Traceability:** FR-90; S04; DIW-007
**Review unit:** one Figma change set and its screen-spec update.

### Files and ownership

- Figma: Desktop App › 04 · Agents & Runs, the S04 rail
- `docs/screens/S04-run.md`
- `docs/design/HANDOFF.md`
- The [proposed terms](../../platform/run-details-and-context.md#proposed-terms) in the specification: confirm the Arabic. They enter `docs/glossary.md` in DIW-763, with their catalog keys

### Interfaces

- **Consumes:** the content and states table in the specification; existing library parts (Key Value Row, Progress, Status Badge, Inline Alert).
- **Produces:** frames for every section and state, with node ids recorded in S04, that DIW-763 builds from.

### Acceptance cases

- timeline_steps_have_frames: a running step pinned with elapsed time, a finished step with duration and result, the steps filter, a step with no duration.
- every_section_and_state_has_a_frame: Environment, Context (exact, approximate, not reported, near limit, final), Loaded (reported, not reported, a failed tool server), Instruction files, Changes (none, counts).
- four_variants: EN·Light, EN·Dark, AR·Light, AR·Dark; numbers, paths and model ids stay left to right in Arabic.
- library_parts_only: no new component unless the library lacks one; a new one is added to the library first ([20](../../20-component-coverage.md)).
- long_values_do_not_break_the_rail: a 60-character model id and a 200-tool list.

### Implementation steps

- [ ] **1.** Read S04, [12](../../12-design-system-and-brand.md) and `docs/design/HANDOFF.md`.
- [ ] **2.** Lay out the sections in the 320 px rail; decide what is collapsed by default.
- [ ] **3.** Write the copy for each state in both languages against the [19 §6](../../19-voice-and-copy.md) checklist, including "not reported by this agent".
- [ ] **4.** Record node ids and decisions in S04 and the design handoff.

### Failure and recovery boundary

Design only. If a state cannot be expressed with library parts, stop and propose the library addition; do not improvise a one-off.

---

## DIW-759: Contracts and projection for session, context and changes

**Depends on:** the specification approved
**Traceability:** FR-90; DIW-102, DIW-105, DIW-113
**Review unit:** contracts, the projection and their tests; no adapter and no UI.

### Files and ownership

- `packages/contracts/src/entities/run.ts`
- `packages/contracts/src/events/run-events.ts`
- `packages/contracts/openapi/openapi.json` and the Swift client (generated, never hand-edited)
- `apps/server/src/runs/projection.ts`, `projection.test.ts`
- `apps/server/src/db/schema.ts` and one additive Drizzle migration
- `docs/03-architecture.md` (§2.5 event table), `docs/04-domain-model.md` (Run)

This task adds a migration: three nullable JSON columns on `runs`. It is in scope here and nowhere else in this plan.

### Interfaces

- **Consumes:** `Run`, `RunEvent`, `applyRunEvent(run, event)`.
- **Produces:** `RunSession`, `RunContextUsage`, `RunChanges`; run events `session`, `context`, `changes`; `Run.session`, `Run.context`, `Run.changes` (all nullable). Shapes are in the [specification](../../platform/run-details-and-context.md#domain-and-contracts); field names are settled in this task's contract review.

### Acceptance cases

- new_events_validate_and_cap: over-long names, too many tools and a path outside the worktree shape are rejected by the schema.
- projection_keeps_latest_by_seq: a later `context` replaces an earlier one; an out-of-order or replayed event changes nothing.
- ended_run_is_not_changed: the events do not move a run's state, and an ended run keeps its last values.
- older_clients_still_parse: the new fields are optional in OpenAPI; the Swift client builds and decodes a run without them.
- existing_runs_migrate: the migration applies to a database with runs, embedded and in Compose, and those runs read back with `null`.

### Implementation steps

- [ ] **1.** Write the schema and projection tests from the cases above; see them fail.
- [ ] **2.** Add the entities and event types; regenerate OpenAPI and the Swift client.
- [ ] **3.** Add the columns and the migration; extend `applyRunEvent`.
- [ ] **4.** Run `pnpm --filter @diwan/contracts test`, `pnpm --filter @diwan/server test`, then `pnpm verify`.
- [ ] **5.** Update 03 §2.5 and 04; record evidence in the pull request.

### Failure and recovery boundary

An invalid event is rejected at the channel as today and never reaches the projection. The migration is additive and needs no backfill; rolling the server back leaves unused nullable columns.

---

## DIW-760: Claude Code adapter reports session and context

**Depends on:** DIW-759
**Traceability:** FR-90; DIW-109
**Review unit:** `packages/adapters/src/claude-code` only.

### Files and ownership

- `packages/adapters/src/claude-code/protocol.ts`, `translate.ts`, `adapter.ts`
- `packages/adapters/src/claude-code/fixtures/` (new recorded transcripts)
- `packages/adapters/src/adapter.ts` (the `AdapterEvent` union gains the three kinds)
- `packages/adapters/src/contract/` (contract cases for the new events)
- `docs/06-agents-and-providers.md` (§3, what this adapter reports)

### Interfaces

- **Consumes:** the CLI's session-start and message output; `RunSession`, `RunContextUsage`.
- **Produces:** `AdapterEvent`s `session` and `context`, and the adapter's declared capabilities.

### Acceptance cases

- reports_model_tools_and_servers_from_a_recorded_start: values equal those in the fixture.
- context_rises_with_the_transcript: used tokens follow the recorded messages; `exact` is true only for values the CLI states.
- window_unknown_gives_no_percentage: when no window size is reported, `windowTokens` is null.
- server_address_and_secrets_never_emitted: a fixture with a credential in a tool-server address yields only the name and state.
- missing_fields_degrade: a supported version without these fields reports the capability as unsupported and the run proceeds.

### Implementation steps

- [ ] **1.** Record a real transcript with the pinned CLI version and confirm which fields exist. Update the "what each agent can report" table in the specification with what was found; if context usage is not derivable, declare it unsupported and stop there for that value.
- [ ] **2.** Write the tests from the cases against the fixture; see them fail.
- [ ] **3.** Extend the protocol schemas and the translator; emit `session` once and `context` per message.
- [ ] **4.** Run the adapter and contract suites, then `pnpm verify`.

### Failure and recovery boundary

Parsing these fields never throws into the run: a value that fails validation is dropped and counted. The existing version pin still refuses an unknown CLI version.

---

## DIW-761: Codex adapter reports session and context

**Depends on:** DIW-759
**Traceability:** FR-90; DIW-110
**Review unit:** `packages/adapters/src/codex` only.

### Files and ownership

- `packages/adapters/src/codex/events.ts`, `adapter.ts`
- `packages/adapters/src/codex/fixtures/`
- `docs/06-agents-and-providers.md` (§3)

### Interfaces

- **Consumes:** Codex's event stream; `RunSession`, `RunContextUsage`.
- **Produces:** the same `AdapterEvent`s, with capabilities declared honestly.

### Acceptance cases

- reports_what_the_stream_states: the model and any context figures present in a recorded transcript.
- spend_is_not_presented_as_occupancy: the running usage total is never emitted as `usedTokens`.
- unsupported_is_declared: every value the stream lacks is declared unsupported; no event invents it.

### Implementation steps

- [ ] **1.** Record a transcript with the pinned version; list which values exist and update the specification's table.
- [ ] **2.** Tests first, from the cases.
- [ ] **3.** Emit what exists; declare the rest unsupported.
- [ ] **4.** Run the adapter and contract suites, then `pnpm verify`.

### Failure and recovery boundary

As DIW-760. If nothing beyond the model is available, this task ends with capabilities declared and documentation updated; that is a complete result.

---

## DIW-762: Runner reports instruction files and change statistics

**Depends on:** DIW-759
**Traceability:** FR-90; DIW-108, DIW-211
**Review unit:** `apps/runner` only.

### Files and ownership

- `apps/runner/src/runs.ts` (`RunManager`)
- `apps/runner/src/git.ts` (`HardenedGit`: diff statistics)
- `apps/runner/src/redact.ts`
- their tests
- `docs/03-architecture.md` (§2.4)

### Interfaces

- **Consumes:** adapter `session` and `context` events; the worktree; the run's base and checkpoint commits.
- **Produces:** run events `session` (with `instructionFiles` and `supplied` added), `context` (throttled), `changes` (after each checkpoint).

### Acceptance cases

- lists_instruction_files_inside_the_worktree_only: root and nested files with sizes; a symlink that leaves the worktree is dropped.
- throttles_context: many adapter `context` events in a second produce one run event carrying the latest.
- changes_match_git: counts equal `git diff --shortstat` for base to checkpoint, through `HardenedGit`.
- diff_failure_does_not_fail_the_checkpoint: the checkpoint succeeds and no `changes` event is sent.
- output_is_redacted_and_capped: an injected secret in a tool name is scrubbed; a list over the cap is cut with its true count kept.
- outbox_limits_hold: the new events respect the per-run and total outbox caps.

### Implementation steps

- [ ] **1.** Tests first, from the cases.
- [ ] **2.** Scan the worktree for instruction files with the existing path checks; record what Diwan supplied to the run.
- [ ] **3.** Add diff statistics to `HardenedGit` with its fixed environment and locked settings; call it after each checkpoint.
- [ ] **4.** Throttle `context` in `RunManager`; pass `session` through redaction and caps.
- [ ] **5.** Run `pnpm --filter @diwan/runner test`, then `pnpm verify`.

### Failure and recovery boundary

Every step here is best effort around the run: a failure is logged without content and the run continues. No new process is started for the scan; Git is called only through `HardenedGit`.

---

## DIW-763: Run details rail in the desktop app

**Depends on:** DIW-758, DIW-759, DIW-760, DIW-762
**Traceability:** FR-90; S04; DIW-113
**Review unit:** `apps/desktop` renderer, i18n strings and snapshots.

### Files and ownership

- `apps/desktop/src/renderer/run-view.tsx` and a new `run-details/` folder beside it
- `packages/i18n/src/locales/en.json`, `ar.json`
- `docs/glossary.md`: the three proposed terms, in the same commit as their `glossary.*` keys (the i18n glossary test requires both)
- `packages/contracts/src/settings/` (the `runs.context.warnAtPercent` setting, if open decision 1 keeps it)
- `apps/desktop/e2e/` and its screenshots
- `docs/screens/S04-run.md` (Implementation section)

### Interfaces

- **Consumes:** `Run.session`, `Run.context`, `Run.changes` from `run.updated`; the frames from DIW-758.
- **Produces:** the rail sections; no new IPC channel and no new API call.

### Acceptance cases

- every_state_renders: exact, approximate, not reported, near limit and final, in EN-LTR and AR-RTL, light and dark (snapshots).
- unreported_is_said_in_words: a run with `session: null` shows each section's "not reported" text and no zero.
- updates_live: a new `context` value moves the bar without reloading the view.
- untrusted_names_are_inert: a tool name with control characters or markup renders as visible text.
- keyboard_and_screen_reader: sections expand by keyboard; the bar has a text equivalent with the same numbers.
- direction_is_kept: token counts, paths and model ids stay left to right inside Arabic text.

### Implementation steps

- [ ] **1.** Tests and snapshots first, from the cases, with fixture runs for each state.
- [ ] **2.** Build the sections from `packages/ui` parts, as designed; no new component outside the library.
- [ ] **3.** Add the strings in both languages in the same commit; run the [19 §6](../../19-voice-and-copy.md) checklist.
- [ ] **4.** Run `pnpm --filter @diwan/desktop test`, then `pnpm verify`; commit snapshots only for the screens this task changes.
- [ ] **5.** Update S04's Implementation section and the [roadmap snapshot](../../15-roadmap-and-tasks.md#current-implementation-snapshot).

### Failure and recovery boundary

The rail is a view of the run row. If a section's data is missing or malformed it shows "not reported" and the rest of the Run view is unaffected.

---

## DIW-764: Timeline steps with state and duration

**Depends on:** DIW-758
**Traceability:** FR-90 (Activity); DIW-109, DIW-110, DIW-113
**Review unit:** one vertical slice: two event fields, both adapters, the Timeline.

### Files and ownership

- `packages/contracts/src/events/run-events.ts` (`command`, `tool_call`: `stepId`, `phase`, `durationMs`, `failed`)
- `packages/adapters/src/claude-code/translate.ts`, `packages/adapters/src/codex/events.ts`, their fixtures and the contract suite
- `apps/desktop/src/renderer/run-view.tsx` (Timeline), i18n strings, snapshots
- `docs/03-architecture.md` (§2.5 event table), `docs/screens/S04-run.md`

### Interfaces

- **Consumes:** each CLI's start and end of a tool call or command.
- **Produces:** paired `started` and `finished` events sharing a `stepId`; no new event type, no new stored field.

### Acceptance cases

- old_events_still_valid: an event without the new fields parses as a finished step with no duration.
- pair_gives_duration: a recorded tool call yields `started` then `finished` with the same `stepId` and a `durationMs` equal to the recorded gap.
- unpaired_start_is_closed: when the run pauses or ends, a step still running is shown as cancelled, never as running forever.
- single_report_has_no_duration: an agent that reports a step once produces one `finished` event with `durationMs` null.
- running_steps_pinned_and_counted: the Timeline pins running steps, shows elapsed time that updates, and the filter groups Running and Finished, in EN-LTR and AR-RTL, light and dark.

### Implementation steps

- [ ] **1.** Record transcripts with a long-running command in both CLIs; note what each reports at start and end.
- [ ] **2.** Tests first, from the cases.
- [ ] **3.** Add the fields; regenerate OpenAPI and the Swift client.
- [ ] **4.** Emit pairs from each adapter, measuring with the adapter's own clock between the CLI's start and end messages.
- [ ] **5.** Build the Timeline states from the DIW-758 frames; strings in both languages.
- [ ] **6.** Run the adapter, contract and desktop suites, then `pnpm verify`.

### Failure and recovery boundary

Pairing is presentation: if a `finished` never arrives, the run's own end closes the step. Nothing here can block a run or change its state.
