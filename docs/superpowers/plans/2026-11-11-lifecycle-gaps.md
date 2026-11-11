# Lifecycle Gaps Implementation Plan

> **For whoever implements this:** follow [`AGENTS.md`](../../../AGENTS.md) and the [engineering standards](../../engineering/engineering-standards.md). One task is one pull request, made by the session that owns it. No skill is required: none is adopted ([AI skills](../../engineering/ai-skills.md)). Steps use checkbox (`- [ ]`) syntax.

**Goal:** close the ten gaps in the [coverage of the software lifecycle](../../platform/lifecycle-coverage.md), so Diwan covers a product from the first idea to operating it.

**Specs:** [security of the projects diwan builds](../../platform/project-security.md) (FR-97), [automations](../../platform/automations.md) (FR-98), [specifications](../../platform/specifications.md) (FR-99), [operating the delivered product](../../platform/operations.md) (FR-100), [documentation, change logs and release notes](../../platform/documentation-and-release-notes.md) (FR-101), [how well agents do](../../platform/agent-performance.md) (FR-102), [discussion](../../platform/discussion.md) (FR-103), [design handoff](../../platform/design-handoff.md) (FR-104), [estimating and forecasting](../../platform/forecasting.md) (FR-105), [an automation interface](../../platform/automation-interface.md) (FR-106).

**Plan status:** approved in direction by the owner on 11 November 2026 ("apply all your recommendations"). Nothing is built. Each specification lists open decisions that its first task settles before code.

**Architecture:** no new foundation. Scans and visual checks are executions in the quality engine (P16) with evidence (P26); schedules are durable workflows (ADR-0002); figures and forecasts are projections of the event log; specifications and runbooks live in the project's repository; every new capability is an action in the policy catalog (P03).

## Global constraints

- **None of this is ahead of the foundation.** [What to build next](../../15-roadmap-and-tasks.md#what-to-build-next) is unchanged; most tasks here wait for the platform work named in their row.
- Not run is not passed; unknown is not healthy; too little data is not a figure.
- No model decides a gate, a trigger, a figure or a forecast. A model may draft and propose; a person approves.
- Text from outside (issues, comments, alerts, scanner output, design files) is data, never an instruction.
- No dependency is added without the decision record its task names. If a task finds it needs one, it stops and says why.
- Open-source, self-hosted tools only; everything works offline where the specification says so.
- UI text in English and Modern Standard Arabic by [19](../../19-voice-and-copy.md); every frame in four variants.

## Order

```mermaid
flowchart LR
  subgraph first["First: needs the least"]
    G10["Automation interface<br/>DIW-854–857"]
    G1["Specifications<br/>DIW-826–830"]
  end
  subgraph quality["With the quality engine"]
    G4["Project security<br/>DIW-816–820"]
    G2["Design handoff<br/>DIW-848–850"]
  end
  subgraph flow["With workflows and releases"]
    G6["Automations<br/>DIW-821–825"]
    G7["Docs and release notes<br/>DIW-837–839"]
    G5["Operations<br/>DIW-831–836"]
  end
  subgraph history["With history and teams"]
    G8["Agent performance<br/>DIW-840–842"]
    G3["Forecasting<br/>DIW-851–853"]
    G9["Discussion<br/>DIW-843–847"]
  end
  G4 -.->|"scheduled re-scans"| G6
  G6 -.->|"alert triggers"| G5
  G1 -.->|"changed-requirement flags reused"| G2
  G7 -.->|"both need releases"| G5
```

The order in which the gaps matter (security first) is in the [coverage map](../../platform/lifecycle-coverage.md#the-gaps-in-the-order-i-recommend). The order in which they can be **built** follows their dependencies, shown above: the decision records (DIW-817, DIW-854) and the design tasks need nothing and can start now.

---

## DIW-816: Design the security views

**Depends on:** none
**Traceability:** FR-97; DIW-010; [spec](../../platform/project-security.md)
**Review unit:** one Figma change set and the screen spec.

### Files and ownership

- Figma: Desktop App › a Security tab on the project, the finding detail, the held gate, project security settings
- `docs/screens/` (the screen spec named in the task), `docs/design/HANDOFF.md`, `docs/design-evidence/DIW-816/`

### Interfaces

- **Consumes:** the specification and the library.
- **Produces:** frames with node ids.

### Acceptance cases

- findings_list: by severity and state; empty; scanner not installed; data stale.
- finding_detail: location, scanner, revision, linked work item; accept with reason and expiry; dismiss.
- gate_held: names the findings that hold it.
- secret_blocked_push: on the run, with the kind and location and never the value.
- four_variants for every frame.

### Implementation steps

- [ ] **1.** Read the specification, [12](../../12-design-system-and-brand.md) and `docs/design/HANDOFF.md`.
- [ ] **2.** Add any missing part to the library, with its states, before using it.
- [ ] **3.** Draw every state in EN·Light, EN·Dark, AR·Light and AR·Dark; write the copy in both languages against [19 §6](../../19-voice-and-copy.md).
- [ ] **4.** Record node ids in the screen spec and the design handoff; store evidence in `docs/design-evidence/<KEY>/`.

### Failure and recovery boundary

Design only.

---

## DIW-817: Choose the scanners and define findings and scans

**Depends on:** none
**Traceability:** FR-97; P16, P26; DIW-809 for how a tool is reviewed; [spec](../../platform/project-security.md)
**Review unit:** a decision record and contracts; no scanner runs yet.

### Files and ownership

- `docs/adr/` (a new decision record: the scanners, their licences, how their data is updated offline)
- `packages/contracts/src/entities/` (`SecurityFinding`, `SecurityScan`)
- `docs/platform/project-security.md`, `docs/glossary.md`

### Interfaces

- **Consumes:** the quality engine's execution and evidence contracts (P16, P26).
- **Produces:** the decision record; the two schemas; a scanner adapter interface with one fixture adapter.

### Acceptance cases

- candidates_recorded: each with licence, maintenance state, offline data path and output format.
- no_mandatory_vendor: every chosen scanner is open source and self-hosted.
- finding_schema_round_trips: every state, including accepted with who, why and until.
- scanner_output_is_parsed_by_schema: malformed or oversized output is a failed scan, never clean.
- fingerprint_never_holds_a_secret.

### Implementation steps

- [ ] **1.** Tests first, from the acceptance cases.
- [ ] **2.** Contracts in `packages/contracts`, reviewed before the code that uses them.
- [ ] **3.** The implementation, behind the policy check where the task names an action.
- [ ] **4.** Update the specification, the diagram and the glossary terms with their catalog keys; `pnpm verify`.

### Failure and recovery boundary

A decision that cannot be made (no candidate passes the licence check for a kind) is recorded as such and that kind is left out, not filled with a stand-in.

---

## DIW-818: Scan for secrets before every push

**Depends on:** DIW-817; DIW-402
**Traceability:** FR-97; DIW-402; [spec](../../platform/project-security.md)
**Review unit:** runner check and one refusal reason.

### Files and ownership

- `apps/runner/src/` (the pre-push check)
- `packages/contracts/src/` (the refusal reason on `git.push`)
- `apps/desktop/src/renderer/` (the run's blocked-push state, from DIW-816)

### Interfaces

- **Consumes:** the secret scanner adapter; the runner's push path.
- **Produces:** a push refused with kind and location; a finding with a fingerprint.

### Acceptance cases

- credential_in_a_file_blocks_the_push.
- value_appears_in_no_event_log_or_finding.
- scanner_missing_blocks_the_push_and_says_so.
- allowlisted_test_fixture_does_not_block: by path rule the owner set.
- agent_cannot_bypass: no flag or environment variable skips the check.

### Implementation steps

- [ ] **1.** Tests first, from the acceptance cases.
- [ ] **2.** Contracts in `packages/contracts`, reviewed before the code that uses them.
- [ ] **3.** The implementation, behind the policy check where the task names an action.
- [ ] **4.** Update the specification, the diagram and the glossary terms with their catalog keys; `pnpm verify`.

### Failure and recovery boundary

The check fails closed: a crashed or missing scanner refuses the push. The commit stays local so nothing is lost.

---

## DIW-819: Dependency, code and licence scans, findings and their work items

**Depends on:** DIW-817; P16, P26, DIW-214, P04
**Traceability:** FR-97; P16, P26; [spec](../../platform/project-security.md)
**Review unit:** scan executions, the findings store, the Security tab.

### Files and ownership

- `apps/server/src/` (findings store and routes), `apps/server/src/db/schema.ts` and one additive migration
- `apps/runner/src/` (running scanners in the run's environment)
- `apps/desktop/src/renderer/` (the Security tab)

### Interfaces

- **Consumes:** scanner adapters; change requests; work items.
- **Produces:** findings per revision; a linked work item at or above the threshold; `getFindings(project, filters)`.

### Acceptance cases

- vulnerable_dependency_creates_finding_and_work_item.
- rescan_of_fixed_revision_closes_the_finding: never the agent's statement.
- same_finding_on_a_new_revision_is_one_finding.
- stale_data_marks_the_check_stale.
- works_offline_from_imported_data.
- deleted_file_closes_its_findings_on_the_next_scan.

### Implementation steps

- [ ] **1.** Tests first, from the acceptance cases.
- [ ] **2.** Contracts in `packages/contracts`, reviewed before the code that uses them.
- [ ] **3.** The implementation, behind the policy check where the task names an action.
- [ ] **4.** Update the specification, the diagram and the glossary terms with their catalog keys; `pnpm verify`.

### Failure and recovery boundary

A scan that fails is recorded as failed with its output as evidence. Findings are rebuilt from scan evidence if the store is lost.

---

## DIW-820: Gates on findings, waivers and the bill of materials

**Depends on:** DIW-819; P18, P34, P03
**Traceability:** FR-97; P18, P34; [spec](../../platform/project-security.md)
**Review unit:** gate rule, two policy actions, one release artifact.

### Files and ownership

- `packages/policy/src/` and `packages/contracts/src/` (`security.finding.accept`, `security.finding.dismiss`)
- `apps/server/src/` (the gate rule; the bill of materials stored with the release)
- `apps/desktop/src/renderer/` (the held gate; project security settings)

### Interfaces

- **Consumes:** findings; the gate engine (P18); releases (P34).
- **Produces:** a gate that closes on open findings at or above its level; waivers with expiry; a bill of materials per release.

### Acceptance cases

- open_high_finding_closes_the_release_gate.
- not_run_is_not_passed.
- waiver_needs_person_reason_expiry_and_reopens_the_gate_when_it_expires.
- agent_can_propose_and_cannot_accept.
- bill_of_materials_lists_a_fixture_dependency.
- threshold_change_is_a_recorded_policy_change.

### Implementation steps

- [ ] **1.** Tests first, from the acceptance cases.
- [ ] **2.** Contracts in `packages/contracts`, reviewed before the code that uses them.
- [ ] **3.** The implementation, behind the policy check where the task names an action.
- [ ] **4.** Update the specification, the diagram and the glossary terms with their catalog keys; `pnpm verify`.

### Failure and recovery boundary

If the gate cannot read findings it stays closed. A waiver whose author is removed stays valid until its expiry and is listed.

---

---

## DIW-821: Design automations

**Depends on:** none
**Traceability:** FR-98; DIW-010; [spec](../../platform/automations.md)
**Review unit:** one Figma change set and the screen spec.

### Files and ownership

- Figma: Desktop App › an Automations screen: list, editor, run history, templates
- `docs/screens/` (the screen spec named in the task), `docs/design/HANDOFF.md`, `docs/design-evidence/DIW-821/`

### Interfaces

- **Consumes:** the specification and the library.
- **Produces:** frames with node ids.

### Acceptance cases

- list: next run, last result, paused, at budget, failing.
- editor: schedule with time zone; event with conditions; each action; limits.
- history: what each firing started, skipped with the reason, refused by policy.
- templates: turn on a ready-made automation.
- four_variants for every frame.

### Implementation steps

- [ ] **1.** Read the specification, [12](../../12-design-system-and-brand.md) and `docs/design/HANDOFF.md`.
- [ ] **2.** Add any missing part to the library, with its states, before using it.
- [ ] **3.** Draw every state in EN·Light, EN·Dark, AR·Light and AR·Dark; write the copy in both languages against [19 §6](../../19-voice-and-copy.md).
- [ ] **4.** Record node ids in the screen spec and the design handoff; store evidence in `docs/design-evidence/<KEY>/`.

### Failure and recovery boundary

Design only.

---

## DIW-822: The automation model and its policy actions

**Depends on:** P03
**Traceability:** FR-98; P03; [spec](../../platform/automations.md)
**Review unit:** contracts, store and routes; nothing fires yet.

### Files and ownership

- `packages/contracts/src/entities/` (`Automation`, `AutomationRun`)
- `packages/policy/src/` (`automation.run`; `automation.change` as a policy change)
- `apps/server/src/` (store, routes), `apps/server/src/db/schema.ts` and one additive migration

### Interfaces

- **Consumes:** the action catalog and scopes.
- **Produces:** create, change, pause, list; every change recorded and step-up protected.

### Acceptance cases

- automation_cannot_exceed_its_creator.
- change_needs_policy_permission_and_recent_sign_in.
- invalid_schedule_or_condition_is_refused_with_the_field_named.
- pause_all_covers_automations.

### Implementation steps

- [ ] **1.** Tests first, from the acceptance cases.
- [ ] **2.** Contracts in `packages/contracts`, reviewed before the code that uses them.
- [ ] **3.** The implementation, behind the policy check where the task names an action.
- [ ] **4.** Update the specification, the diagram and the glossary terms with their catalog keys; `pnpm verify`.

### Failure and recovery boundary

A stored automation that no longer validates after an upgrade is paused and listed, never run.

---

## DIW-823: Schedules on the workflow engine

**Depends on:** DIW-822; the first running workflow (DIW-206)
**Traceability:** FR-98; ADR-0002; [spec](../../platform/automations.md)
**Review unit:** one durable schedule per timed automation.

### Files and ownership

- `apps/workflows/src/` (the schedule workflow)
- `apps/server/src/` (starting and removing schedules with the automation)

### Interfaces

- **Consumes:** timed automations.
- **Produces:** firings at the right local time; an `AutomationRun` for each, including skipped ones.

### Acceptance cases

- fires_at_local_time_across_a_daylight_saving_change.
- missed_time_runs_once_or_skips_as_set: never once per missed time.
- deleting_or_pausing_removes_the_schedule.
- restart_does_not_double_fire.

### Implementation steps

- [ ] **1.** Tests first, from the acceptance cases.
- [ ] **2.** Contracts in `packages/contracts`, reviewed before the code that uses them.
- [ ] **3.** The implementation, behind the policy check where the task names an action.
- [ ] **4.** Update the specification, the diagram and the glossary terms with their catalog keys; `pnpm verify`.

### Failure and recovery boundary

The schedule's state lives in the workflow engine; after a restart it is reconciled with the stored automations and differences are repaired and logged.

---

## DIW-824: Event triggers, with loop and duplicate protection

**Depends on:** DIW-822; DIW-214 for code host events
**Traceability:** FR-98; [spec](../../platform/automations.md)
**Review unit:** event matching on append; webhook verification.

### Files and ownership

- `apps/server/src/` (matching on event append; the incoming-event verifier)
- `packages/contracts/src/` (the trigger and condition schemas)

### Interfaces

- **Consumes:** events from Diwan, code hosts and connectors.
- **Produces:** one firing per matching event id; origin marks on started work.

### Acceptance cases

- duplicate_webhook_fires_once.
- unsigned_or_badly_signed_event_triggers_nothing.
- own_work_does_not_refire_the_automation.
- chain_stops_at_depth_three.
- event_text_reaches_the_run_marked_untrusted.
- no_model_decides_a_match.

### Implementation steps

- [ ] **1.** Tests first, from the acceptance cases.
- [ ] **2.** Contracts in `packages/contracts`, reviewed before the code that uses them.
- [ ] **3.** The implementation, behind the policy check where the task names an action.
- [ ] **4.** Update the specification, the diagram and the glossary terms with their catalog keys; `pnpm verify`.

### Failure and recovery boundary

Matching is idempotent on the event id, so replaying the log after a crash fires nothing twice.

---

## DIW-825: Actions, limits, budgets and templates

**Depends on:** DIW-823, DIW-824; P04, DIW-507
**Traceability:** FR-98; [spec](../../platform/automations.md)
**Review unit:** the five actions, the limits, the Automations screen.

### Files and ownership

- `apps/server/src/` (action dispatch, limits)
- `apps/desktop/src/renderer/` (the Automations screen from DIW-821)
- `docs/platform/automations.md`

### Interfaces

- **Consumes:** firings from schedules and events.
- **Produces:** work items, runs, test plans, scans and notices started under policy; limits enforced; templates.

### Acceptance cases

- each_action_passes_the_same_policy_as_a_person_s.
- at_budget_stops_and_notifies_without_spending_the_project_s_budget.
- minimum_gap_and_concurrency_hold.
- five_consecutive_failures_pause_it.
- pause_all_stops_every_automation_within_ten_seconds.
- refused_by_policy_is_recorded_and_leaves_it_active.

### Implementation steps

- [ ] **1.** Tests first, from the acceptance cases.
- [ ] **2.** Contracts in `packages/contracts`, reviewed before the code that uses them.
- [ ] **3.** The implementation, behind the policy check where the task names an action.
- [ ] **4.** Update the specification, the diagram and the glossary terms with their catalog keys; `pnpm verify`.

### Failure and recovery boundary

A firing is recorded before its action starts; an action that did not start after a crash is retried once with the same key.

---

---

## DIW-826: Design specifications

**Depends on:** none
**Traceability:** FR-99; DIW-010; [spec](../../platform/specifications.md)
**Review unit:** one Figma change set and the screen spec.

### Files and ownership

- Figma: Desktop App › a Specifications view on the project: list, document with requirements, coverage, changed-requirement flags
- `docs/screens/` (the screen spec named in the task), `docs/design/HANDOFF.md`, `docs/design-evidence/DIW-826/`

### Interfaces

- **Consumes:** the specification and the library.
- **Produces:** frames with node ids.

### Acceptance cases

- list: by status.
- document: requirements with ids and criteria; what could not be read.
- coverage: requirement, work, test, result; none yet.
- flagged_work_item: specification changed, confirm it still holds.
- four_variants for every frame.

### Implementation steps

- [ ] **1.** Read the specification, [12](../../12-design-system-and-brand.md) and `docs/design/HANDOFF.md`.
- [ ] **2.** Add any missing part to the library, with its states, before using it.
- [ ] **3.** Draw every state in EN·Light, EN·Dark, AR·Light and AR·Dark; write the copy in both languages against [19 §6](../../19-voice-and-copy.md).
- [ ] **4.** Record node ids in the screen spec and the design handoff; store evidence in `docs/design-evidence/<KEY>/`.

### Failure and recovery boundary

Design only.

---

## DIW-827: The convention and the index

**Depends on:** DIW-205
**Traceability:** FR-99; P04; [spec](../../platform/specifications.md)
**Review unit:** a parser, the index and one route.

### Files and ownership

- `packages/contracts/src/entities/` (`Specification`, `Requirement`)
- `apps/server/src/` (indexer over the project's repository; routes), `apps/server/src/db/schema.ts` and one additive migration
- `docs/platform/specifications.md` (the convention, written down)

### Interfaces

- **Consumes:** Markdown in the project's repository at a revision.
- **Produces:** indexed specifications and requirements; a list of what could not be read.

### Acceptance cases

- this_repository_s_own_documents_index_correctly: the convention is the one used here.
- unreadable_part_is_listed_and_never_guessed.
- duplicate_ids_are_refused.
- index_can_be_rebuilt_from_the_repository.
- readable_without_diwan: the files need nothing Diwan adds.

### Implementation steps

- [ ] **1.** Tests first, from the acceptance cases.
- [ ] **2.** Contracts in `packages/contracts`, reviewed before the code that uses them.
- [ ] **3.** The implementation, behind the policy check where the task names an action.
- [ ] **4.** Update the specification, the diagram and the glossary terms with their catalog keys; `pnpm verify`.

### Failure and recovery boundary

The repository is the authority; the index is rebuilt from it.

---

## DIW-828: Draft with the Assistant, review and approve

**Depends on:** DIW-827; DIW-217, DIW-214
**Traceability:** FR-99; DIW-217; [spec](../../platform/specifications.md)
**Review unit:** one Assistant flow and the approval step.

### Files and ownership

- `apps/server/src/` (the drafting flow; approval route)
- `apps/desktop/src/renderer/` (the Specifications view from DIW-826)

### Interfaces

- **Consumes:** the owner's description; the Assistant.
- **Produces:** a draft as a change request; an approval recorded with the person and revision.

### Acceptance cases

- unknowns_become_open_questions_not_requirements.
- only_a_person_approves.
- draft_is_a_change_request_like_any_other.
- approval_is_tied_to_a_revision: a later edit is Proposed again for the changed requirements.

### Implementation steps

- [ ] **1.** Tests first, from the acceptance cases.
- [ ] **2.** Contracts in `packages/contracts`, reviewed before the code that uses them.
- [ ] **3.** The implementation, behind the policy check where the task names an action.
- [ ] **4.** Update the specification, the diagram and the glossary terms with their catalog keys; `pnpm verify`.

### Failure and recovery boundary

A draft is a branch; abandoning it loses nothing else.

---

## DIW-829: From an approved specification to linked work

**Depends on:** DIW-828; DIW-405, P04
**Traceability:** FR-99; DIW-405; [spec](../../platform/specifications.md)
**Review unit:** planner input and the implements link.

### Files and ownership

- `apps/server/src/` (planner input; link storage)
- `packages/contracts/src/` (the link kinds)

### Interfaces

- **Consumes:** approved requirements.
- **Produces:** proposed work items with criteria from the requirements and links to them.

### Acceptance cases

- only_approved_requirements_become_startable_work.
- criteria_match_the_requirement_s.
- owner_accepts_the_proposal_as_today.
- test_cases_link_to_requirements: when P16 exists.

### Implementation steps

- [ ] **1.** Tests first, from the acceptance cases.
- [ ] **2.** Contracts in `packages/contracts`, reviewed before the code that uses them.
- [ ] **3.** The implementation, behind the policy check where the task names an action.
- [ ] **4.** Update the specification, the diagram and the glossary terms with their catalog keys; `pnpm verify`.

### Failure and recovery boundary

A proposal is not applied until accepted; a partial apply is rolled back.

---

## DIW-830: Change flags and coverage

**Depends on:** DIW-829
**Traceability:** FR-99; [spec](../../platform/specifications.md)
**Review unit:** one event, one flag, one view.

### Files and ownership

- `apps/server/src/` (`specification.changed`; the flag on work items; coverage query)
- `apps/desktop/src/renderer/` (coverage; the flag)

### Interfaces

- **Consumes:** index changes between revisions.
- **Produces:** flags on linked work; the coverage table.

### Acceptance cases

- changed_requirement_flags_its_work_and_removes_ready.
- done_work_is_flagged_for_a_check_not_reopened.
- removed_id_keeps_the_link_with_the_last_text.
- coverage_shows_a_requirement_with_no_test.
- a_model_s_statement_changes_no_status.

### Implementation steps

- [ ] **1.** Tests first, from the acceptance cases.
- [ ] **2.** Contracts in `packages/contracts`, reviewed before the code that uses them.
- [ ] **3.** The implementation, behind the policy check where the task names an action.
- [ ] **4.** Update the specification, the diagram and the glossary terms with their catalog keys; `pnpm verify`.

### Failure and recovery boundary

Flags are derived from the index and the links, so they are recomputed after any failure.

---

---

## DIW-831: Design health, incidents and runbooks

**Depends on:** none
**Traceability:** FR-100; DIW-010; [spec](../../platform/operations.md)
**Review unit:** one Figma change set and the screen spec.

### Files and ownership

- Figma: Desktop App › environment health, the incident view with its timeline, a runbook being followed, the review draft
- `docs/screens/` (the screen spec named in the task), `docs/design/HANDOFF.md`, `docs/design-evidence/DIW-831/`

### Interfaces

- **Consumes:** the specification and the library.
- **Produces:** frames with node ids.

### Acceptance cases

- health: healthy, unhealthy, unknown; never healthy when unreachable.
- incident: each state; timeline; linked release and work item.
- runbook_step_awaiting_approval.
- review_draft: what the record shows; what is not known.
- four_variants for every frame.

### Implementation steps

- [ ] **1.** Read the specification, [12](../../12-design-system-and-brand.md) and `docs/design/HANDOFF.md`.
- [ ] **2.** Add any missing part to the library, with its states, before using it.
- [ ] **3.** Draw every state in EN·Light, EN·Dark, AR·Light and AR·Dark; write the copy in both languages against [19 §6](../../19-voice-and-copy.md).
- [ ] **4.** Record node ids in the screen spec and the design handoff; store evidence in `docs/design-evidence/<KEY>/`.

### Failure and recovery boundary

Design only.

---

## DIW-832: Signals: health checks and alert webhooks

**Depends on:** P33
**Traceability:** FR-100; P33; [spec](../../platform/operations.md)
**Review unit:** two read-only signal sources.

### Files and ownership

- `packages/contracts/src/entities/` (`Signal`)
- `apps/server/src/` (health polling; the alert webhook with signature check)

### Interfaces

- **Consumes:** deployment targets (P33).
- **Produces:** health per target tied to its release; verified alerts.

### Acceptance cases

- unreachable_is_unknown_never_healthy.
- unsigned_alert_is_refused.
- signal_is_tied_to_the_release_running_there_when_known.
- logs_are_fetched_on_request_bounded_and_redacted_before_a_model_sees_them.

### Implementation steps

- [ ] **1.** Tests first, from the acceptance cases.
- [ ] **2.** Contracts in `packages/contracts`, reviewed before the code that uses them.
- [ ] **3.** The implementation, behind the policy check where the task names an action.
- [ ] **4.** Update the specification, the diagram and the glossary terms with their catalog keys; `pnpm verify`.

### Failure and recovery boundary

Polling failures back off and show unknown; nothing is inferred.

---

## DIW-833: Incidents and their lifecycle

**Depends on:** DIW-832; P03
**Traceability:** FR-100; [spec](../../platform/operations.md)
**Review unit:** model, routes, the state machine.

### Files and ownership

- `packages/contracts/src/entities/` (`Incident`)
- `packages/policy/src/` (`incident.open`, `incident.resolve`)
- `apps/server/src/` (store, routes), `apps/server/src/db/schema.ts` and one additive migration

### Interfaces

- **Consumes:** alerts and people.
- **Produces:** incidents with recorded state changes.

### Acceptance cases

- states_follow_the_documented_machine: illegal moves are refused.
- repeat_alert_joins_the_open_incident.
- alert_without_a_release_opens_one_and_says_so.
- every_change_records_who_and_when.

### Implementation steps

- [ ] **1.** Tests first, from the acceptance cases.
- [ ] **2.** Contracts in `packages/contracts`, reviewed before the code that uses them.
- [ ] **3.** The implementation, behind the policy check where the task names an action.
- [ ] **4.** Update the specification, the diagram and the glossary terms with their catalog keys; `pnpm verify`.

### Failure and recovery boundary

Incident state is rebuilt from its events.

---

## DIW-834: Timeline and the linked work item

**Depends on:** DIW-833; P04, P34
**Traceability:** FR-100; [spec](../../platform/operations.md)
**Review unit:** a timeline query and one link.

### Files and ownership

- `apps/server/src/` (timeline from the event log; work item creation)
- `apps/desktop/src/renderer/` (the incident view from DIW-831)

### Interfaces

- **Consumes:** the event log; releases; work items.
- **Produces:** a timeline; a linked work item.

### Acceptance cases

- timeline_includes_the_preceding_release.
- resolving_the_incident_does_not_close_the_work_and_the_reverse.
- failed_health_after_promotion_opens_an_incident_linked_to_that_release.

### Implementation steps

- [ ] **1.** Tests first, from the acceptance cases.
- [ ] **2.** Contracts in `packages/contracts`, reviewed before the code that uses them.
- [ ] **3.** The implementation, behind the policy check where the task names an action.
- [ ] **4.** Update the specification, the diagram and the glossary terms with their catalog keys; `pnpm verify`.

### Failure and recovery boundary

The timeline is a query, not a store.

---

## DIW-835: Runbooks, starting with rollback

**Depends on:** DIW-833; P34, P03
**Traceability:** FR-100; P34; [spec](../../platform/operations.md)
**Review unit:** runbook reading, step actions, one shipped runbook.

### Files and ownership

- `packages/contracts/src/entities/` (`Runbook`)
- `packages/policy/src/` (`runbook.step` with the environment as a condition; production locked at Ask)
- `apps/server/src/` (running steps)

### Interfaces

- **Consumes:** runbook documents in the project's repository; rollback (P34).
- **Produces:** steps run under policy; the rollback runbook.

### Acceptance cases

- production_step_always_asks.
- failed_step_stops_the_runbook.
- rollback_mitigates_and_the_incident_follows_when_health_recovers.
- production_credentials_never_enter_a_coding_sandbox.

### Implementation steps

- [ ] **1.** Tests first, from the acceptance cases.
- [ ] **2.** Contracts in `packages/contracts`, reviewed before the code that uses them.
- [ ] **3.** The implementation, behind the policy check where the task names an action.
- [ ] **4.** Update the specification, the diagram and the glossary terms with their catalog keys; `pnpm verify`.

### Failure and recovery boundary

A runbook that stops leaves a record of the last step done; nothing later runs without a person.

---

## DIW-836: The incident review draft

**Depends on:** DIW-834; DIW-217
**Traceability:** FR-100; [spec](../../platform/operations.md)
**Review unit:** one Assistant flow.

### Files and ownership

- `apps/server/src/` (the draft from the timeline)
- `apps/desktop/src/renderer/` (the review editor)

### Interfaces

- **Consumes:** the timeline.
- **Produces:** a draft a person edits and accepts.

### Acceptance cases

- draft_contains_only_timeline_events.
- unknowns_are_marked.
- accepting_moves_the_incident_to_reviewed.

### Implementation steps

- [ ] **1.** Tests first, from the acceptance cases.
- [ ] **2.** Contracts in `packages/contracts`, reviewed before the code that uses them.
- [ ] **3.** The implementation, behind the policy check where the task names an action.
- [ ] **4.** Update the specification, the diagram and the glossary terms with their catalog keys; `pnpm verify`.

### Failure and recovery boundary

A failed draft leaves the incident resolved and says the draft could not be made.

---

---

## DIW-837: The documentation map and the Definition of Done criterion

**Depends on:** DIW-406, P04
**Traceability:** FR-101; DIW-406; [spec](../../platform/documentation-and-release-notes.md)
**Review unit:** a project setting, one criterion, a stale list.

### Files and ownership

- `packages/contracts/src/` (the map setting)
- `apps/server/src/` (matching changed paths; the criterion; the stale list)
- `apps/desktop/src/renderer/` (the stale list on the project)

### Interfaces

- **Consumes:** a change request's paths; the map.
- **Produces:** a criterion result; stale documents listed.

### Acceptance cases

- mapped_code_changed_without_its_document_fails.
- a_recorded_reason_passes_and_reaches_the_reviewer.
- no_map_skips_and_tells_the_project.
- stale_list_shows_the_changes_since.

### Implementation steps

- [ ] **1.** Tests first, from the acceptance cases.
- [ ] **2.** Contracts in `packages/contracts`, reviewed before the code that uses them.
- [ ] **3.** The implementation, behind the policy check where the task names an action.
- [ ] **4.** Update the specification, the diagram and the glossary terms with their catalog keys; `pnpm verify`.

### Failure and recovery boundary

The criterion is computed from the diff, so it is recomputed on every revision.

---

## DIW-838: The change log

**Depends on:** P34, P04
**Traceability:** FR-101; P34; [spec](../../platform/documentation-and-release-notes.md)
**Review unit:** one generated artifact per release.

### Files and ownership

- `packages/contracts/src/entities/` (`ChangeLog`)
- `apps/server/src/` (generation; writing the file in the repository)

### Interfaces

- **Consumes:** the work items and change requests in a release.
- **Produces:** a change log grouped by kind.

### Acceptance cases

- lists_every_work_item_in_the_release_and_nothing_else.
- no_kind_goes_under_changed.
- security_entries_follow_the_disclosure_choice.
- no_model_is_called.

### Implementation steps

- [ ] **1.** Tests first, from the acceptance cases.
- [ ] **2.** Contracts in `packages/contracts`, reviewed before the code that uses them.
- [ ] **3.** The implementation, behind the policy check where the task names an action.
- [ ] **4.** Update the specification, the diagram and the glossary terms with their catalog keys; `pnpm verify`.

### Failure and recovery boundary

Regenerated from the release at any time.

---

## DIW-839: Release notes: draft, edit, approve

**Depends on:** DIW-838; DIW-217
**Traceability:** FR-101; [spec](../../platform/documentation-and-release-notes.md)
**Review unit:** one Assistant flow and its screens, designed in this task.

### Files and ownership

- Figma: Desktop App › the release view (notes draft and approval), four variants
- `packages/contracts/src/entities/` (`ReleaseNotes`)
- `apps/server/src/`, `apps/desktop/src/renderer/`

### Interfaces

- **Consumes:** the change log.
- **Produces:** notes per language, approved by a person.

### Acceptance cases

- sentence_without_a_change_log_entry_is_rejected.
- english_and_arabic_from_the_same_log.
- nothing_leaves_diwan_without_approval.

### Implementation steps

- [ ] **1.** Tests first, from the acceptance cases.
- [ ] **2.** Contracts in `packages/contracts`, reviewed before the code that uses them.
- [ ] **3.** The implementation, behind the policy check where the task names an action.
- [ ] **4.** Update the specification, the diagram and the glossary terms with their catalog keys; `pnpm verify`.

### Failure and recovery boundary

A failed draft leaves the change log, which needs no approval.

---

---

## DIW-840: Design the agent figures and suggestions

**Depends on:** none
**Traceability:** FR-102; DIW-010; [spec](../../platform/agent-performance.md)
**Review unit:** one Figma change set and the screen spec.

### Files and ownership

- Figma: Desktop App › the Agents screen: figures by profile, model and kind of work; a suggestion
- `docs/screens/` (the screen spec named in the task), `docs/design/HANDOFF.md`, `docs/design-evidence/DIW-840/`

### Interfaces

- **Consumes:** the specification and the library.
- **Produces:** frames with node ids.

### Acceptance cases

- figures_with_sample_sizes.
- not_enough_work_yet.
- rebuilding.
- suggestion: its evidence; accept; dismiss.
- four_variants for every frame.

### Implementation steps

- [ ] **1.** Read the specification, [12](../../12-design-system-and-brand.md) and `docs/design/HANDOFF.md`.
- [ ] **2.** Add any missing part to the library, with its states, before using it.
- [ ] **3.** Draw every state in EN·Light, EN·Dark, AR·Light and AR·Dark; write the copy in both languages against [19 §6](../../19-voice-and-copy.md).
- [ ] **4.** Record node ids in the screen spec and the design handoff; store evidence in `docs/design-evidence/<KEY>/`.

### Failure and recovery boundary

Design only.

---

## DIW-841: The performance roll-up and figures

**Depends on:** DIW-840; DIW-760, DIW-406
**Traceability:** FR-102; DIW-760; [spec](../../platform/agent-performance.md)
**Review unit:** one projection, one route, one view.

### Files and ownership

- `apps/server/src/` (the roll-up and its rebuild), `apps/server/src/db/schema.ts` and one additive migration
- `packages/contracts/src/api/`
- `apps/desktop/src/renderer/`

### Interfaces

- **Consumes:** run, review, test, handoff and intervention events.
- **Produces:** figures per profile, model and kind of work.

### Acceptance cases

- figures_equal_a_recount_from_events.
- nine_items_show_no_percentage_ten_do.
- unreported_model_counts_under_the_profile_only.
- rebuild_gives_the_same_figures.
- no_model_is_called.

### Implementation steps

- [ ] **1.** Tests first, from the acceptance cases.
- [ ] **2.** Contracts in `packages/contracts`, reviewed before the code that uses them.
- [ ] **3.** The implementation, behind the policy check where the task names an action.
- [ ] **4.** Update the specification, the diagram and the glossary terms with their catalog keys; `pnpm verify`.

### Failure and recovery boundary

The roll-up is a projection; while behind, the screen says it is rebuilding.

---

## DIW-842: Suggestions for a profile's chain

**Depends on:** DIW-841
**Traceability:** FR-102; 06; [spec](../../platform/agent-performance.md)
**Review unit:** a fixed rule and one action.

### Files and ownership

- `apps/server/src/` (the suggestion rule)
- `apps/desktop/src/renderer/`

### Interfaces

- **Consumes:** the figures.
- **Produces:** a suggestion with its evidence; a recorded change when accepted.

### Acceptance cases

- suggestion_names_its_figures_and_samples.
- nothing_changes_until_accepted.
- comparison_is_within_one_kind_of_work.
- accepting_goes_through_the_settings_path.

### Implementation steps

- [ ] **1.** Tests first, from the acceptance cases.
- [ ] **2.** Contracts in `packages/contracts`, reviewed before the code that uses them.
- [ ] **3.** The implementation, behind the policy check where the task names an action.
- [ ] **4.** Update the specification, the diagram and the glossary terms with their catalog keys; `pnpm verify`.

### Failure and recovery boundary

A suggestion is recomputed from figures; dismissing one is remembered for that evidence.

---

---

## DIW-843: Design threads, comments and mentions

**Depends on:** none
**Traceability:** FR-103; DIW-010; [spec](../../platform/discussion.md)
**Review unit:** one Figma change set and the screen spec.

### Files and ownership

- Figma: Desktop App › threads on a work item, a run and a diff line
- `docs/screens/` (the screen spec named in the task), `docs/design/HANDOFF.md`, `docs/design-evidence/DIW-843/`

### Interfaces

- **Consumes:** the specification and the library.
- **Produces:** frames with node ids.

### Acceptance cases

- thread: open, resolved, on a line.
- comment: edited, deleted, from an agent, from a code host.
- mention_picker: people and agents.
- no_access: the author is told.
- four_variants for every frame.

### Implementation steps

- [ ] **1.** Read the specification, [12](../../12-design-system-and-brand.md) and `docs/design/HANDOFF.md`.
- [ ] **2.** Add any missing part to the library, with its states, before using it.
- [ ] **3.** Draw every state in EN·Light, EN·Dark, AR·Light and AR·Dark; write the copy in both languages against [19 §6](../../19-voice-and-copy.md).
- [ ] **4.** Record node ids in the screen spec and the design handoff; store evidence in `docs/design-evidence/<KEY>/`.

### Failure and recovery boundary

Design only.

---

## DIW-844: Threads and comments

**Depends on:** DIW-843; P04
**Traceability:** FR-103; [spec](../../platform/discussion.md)
**Review unit:** model, routes, one component.

### Files and ownership

- `packages/contracts/src/entities/` (`Thread`, `Comment`)
- `apps/server/src/` (store, routes), `apps/server/src/db/schema.ts` and one additive migration
- `packages/ui` (the thread component), `apps/desktop/src/renderer/`

### Interfaces

- **Consumes:** subjects: work item, run, change request, specification, incident.
- **Produces:** threads with anchors; edits and deletions recorded.

### Acceptance cases

- access_follows_the_subject.
- markup_cannot_run_or_change_the_page.
- edit_keeps_the_original_for_the_activity_log.
- anchor_survives_a_new_revision_or_says_it_is_outdated.
- works_for_a_single_owner.

### Implementation steps

- [ ] **1.** Tests first, from the acceptance cases.
- [ ] **2.** Contracts in `packages/contracts`, reviewed before the code that uses them.
- [ ] **3.** The implementation, behind the policy check where the task names an action.
- [ ] **4.** Update the specification, the diagram and the glossary terms with their catalog keys; `pnpm verify`.

### Failure and recovery boundary

Comments are events; the thread view is rebuilt from them.

---

## DIW-845: Mentions of people

**Depends on:** DIW-844; DIW-301, P14
**Traceability:** FR-103; 08; [spec](../../platform/discussion.md)
**Review unit:** mention parsing and notification events.

### Files and ownership

- `apps/server/src/` (mentions; notification events)

### Interfaces

- **Consumes:** comments; members.
- **Produces:** notifications through the existing rules.

### Acceptance cases

- mentioned_person_without_access_is_not_notified_and_the_author_is_told.
- quiet_hours_and_rules_apply.
- a_mention_in_an_edit_notifies_once.

### Implementation steps

- [ ] **1.** Tests first, from the acceptance cases.
- [ ] **2.** Contracts in `packages/contracts`, reviewed before the code that uses them.
- [ ] **3.** The implementation, behind the policy check where the task names an action.
- [ ] **4.** Update the specification, the diagram and the glossary terms with their catalog keys; `pnpm verify`.

### Failure and recovery boundary

Notification delivery follows 08; a failed delivery does not lose the comment.

---

## DIW-846: Mentions of an agent

**Depends on:** DIW-844; P03, DIW-773
**Traceability:** FR-103; composer; [spec](../../platform/discussion.md)
**Review unit:** one path into the composer's send.

### Files and ownership

- `apps/server/src/` (routing a mention as a composer message)

### Interfaces

- **Consumes:** a comment that mentions an agent profile.
- **Produces:** a run started or steered, or a refusal.

### Acceptance cases

- author_who_may_not_start_runs_starts_nothing.
- goes_through_the_same_policy_as_a_composer_message.
- comment_text_from_others_reaches_the_agent_as_data.

### Implementation steps

- [ ] **1.** Tests first, from the acceptance cases.
- [ ] **2.** Contracts in `packages/contracts`, reviewed before the code that uses them.
- [ ] **3.** The implementation, behind the policy check where the task names an action.
- [ ] **4.** Update the specification, the diagram and the glossary terms with their catalog keys; `pnpm verify`.

### Failure and recovery boundary

A refused mention says why in the thread.

---

## DIW-847: Code host comments, both ways

**Depends on:** DIW-844; DIW-214
**Traceability:** FR-103; connector sync; [spec](../../platform/discussion.md)
**Review unit:** sync of review comments.

### Files and ownership

- `apps/server/src/` (comment sync through the code host connector)

### Interfaces

- **Consumes:** review comments on change requests.
- **Produces:** one thread on both sides.

### Acceptance cases

- host_comment_appears_once.
- reply_appears_on_the_host_once: under the agent's own identity for an agent.
- host_unreachable_keeps_and_sends_later.
- connector_mode_is_respected.

### Implementation steps

- [ ] **1.** Tests first, from the acceptance cases.
- [ ] **2.** Contracts in `packages/contracts`, reviewed before the code that uses them.
- [ ] **3.** The implementation, behind the policy check where the task names an action.
- [ ] **4.** Update the specification, the diagram and the glossary terms with their catalog keys; `pnpm verify`.

### Failure and recovery boundary

Sync is keyed by the host's comment id, so retries do not duplicate.

---

---

## DIW-848: Design references on work items

**Depends on:** DIW-807, P04, P26
**Traceability:** FR-104; extensions; [spec](../../platform/design-handoff.md)
**Review unit:** model, the stored image, the run's context; its screens are designed in this task.

### Files and ownership

- Figma: Desktop App › the work item (a design reference; the difference view), four variants
- `packages/contracts/src/entities/` (`DesignReference`)
- `apps/server/src/`, `apps/desktop/src/renderer/`

### Interfaces

- **Consumes:** a frame link through the design connector.
- **Produces:** a reference with a version and a stored image, given to the run.

### Acceptance cases

- reference_keeps_its_version_and_image.
- tool_unreachable_uses_the_stored_image_and_marks_it_unrefreshed.
- run_receives_the_image_and_structure.
- connector_is_read_only.

### Implementation steps

- [ ] **1.** Tests first, from the acceptance cases.
- [ ] **2.** Contracts in `packages/contracts`, reviewed before the code that uses them.
- [ ] **3.** The implementation, behind the policy check where the task names an action.
- [ ] **4.** Update the specification, the diagram and the glossary terms with their catalog keys; `pnpm verify`.

### Failure and recovery boundary

The stored image is an artifact; the reference works without the design tool.

---

## DIW-849: The visual check

**Depends on:** DIW-848; P16, P17
**Traceability:** FR-104; P16; [spec](../../platform/design-handoff.md)
**Review unit:** one test kind.

### Files and ownership

- `apps/server/src/` and `apps/runner/src/` (capture in the same size, language and theme; the comparison)
- `packages/contracts/src/` (the test kind and its evidence)

### Interfaces

- **Consumes:** a reference; the built screen.
- **Produces:** a difference image and a figure as evidence.

### Acceptance cases

- difference_above_threshold_fails_and_shows_it.
- capture_failure_is_not_run_never_passed.
- size_mismatch_fails_naming_both.
- both_directions_and_themes_where_the_design_has_them.
- result_says_what_it_did_not_cover.

### Implementation steps

- [ ] **1.** Tests first, from the acceptance cases.
- [ ] **2.** Contracts in `packages/contracts`, reviewed before the code that uses them.
- [ ] **3.** The implementation, behind the policy check where the task names an action.
- [ ] **4.** Update the specification, the diagram and the glossary terms with their catalog keys; `pnpm verify`.

### Failure and recovery boundary

The comparison is deterministic; rerunning on the same inputs gives the same figure.

---

## DIW-850: Accepted differences and changed designs

**Depends on:** DIW-849
**Traceability:** FR-104; [spec](../../platform/design-handoff.md)
**Review unit:** one decision and one flag.

### Files and ownership

- `apps/server/src/`, `apps/desktop/src/renderer/`

### Interfaces

- **Consumes:** a failed check; a new frame version.
- **Produces:** an acceptance recorded against a version; flags on work.

### Acceptance cases

- accepted_difference_stops_failing_for_that_version_only.
- changed_frame_flags_the_work_that_used_the_old_one.
- acceptance_needs_a_person.

### Implementation steps

- [ ] **1.** Tests first, from the acceptance cases.
- [ ] **2.** Contracts in `packages/contracts`, reviewed before the code that uses them.
- [ ] **3.** The implementation, behind the policy check where the task names an action.
- [ ] **4.** Update the specification, the diagram and the glossary terms with their catalog keys; `pnpm verify`.

### Failure and recovery boundary

Flags are derived from versions and recomputed.

---

---

## DIW-851: Cycle-time history

**Depends on:** P04, DIW-209
**Traceability:** FR-105; 05 §8; [spec](../../platform/forecasting.md)
**Review unit:** one projection.

### Files and ownership

- `apps/server/src/` (the roll-up and its rebuild), `apps/server/src/db/schema.ts` and one additive migration

### Interfaces

- **Consumes:** work item column changes.
- **Produces:** time in each column by type and size.

### Acceptance cases

- equals_a_recount_from_events.
- reopened_work_is_counted_once_with_its_full_time.
- rebuild_gives_the_same_history.

### Implementation steps

- [ ] **1.** Tests first, from the acceptance cases.
- [ ] **2.** Contracts in `packages/contracts`, reviewed before the code that uses them.
- [ ] **3.** The implementation, behind the policy check where the task names an action.
- [ ] **4.** Update the specification, the diagram and the glossary terms with their catalog keys; `pnpm verify`.

### Failure and recovery boundary

A projection of the event log.

---

## DIW-852: Forecasts as ranges, with capacity

**Depends on:** DIW-851; DIW-772
**Traceability:** FR-105; [spec](../../platform/forecasting.md)
**Review unit:** a fixed method, one route, one view designed in this task.

### Files and ownership

- Figma: Desktop App › the sprint and release views (the forecast range; not enough history), four variants
- `packages/contracts/src/entities/` (`Forecast`)
- `apps/server/src/`, `apps/desktop/src/renderer/`

### Interfaces

- **Consumes:** history; account limits and machines.
- **Produces:** three dates for a work set, with the history and capacity used.

### Acceptance cases

- same_history_same_range: the replay is seeded.
- below_the_minimum_no_date.
- forecast_names_its_capacity.
- changed_limit_marks_it_out_of_date.
- never_one_date.
- no_model_is_called.

### Implementation steps

- [ ] **1.** Tests first, from the acceptance cases.
- [ ] **2.** Contracts in `packages/contracts`, reviewed before the code that uses them.
- [ ] **3.** The implementation, behind the policy check where the task names an action.
- [ ] **4.** Update the specification, the diagram and the glossary terms with their catalog keys; `pnpm verify`.

### Failure and recovery boundary

Recomputed on request; nothing depends on a stored forecast.

---

## DIW-853: Size suggestions

**Depends on:** DIW-851
**Traceability:** FR-105; [spec](../../platform/forecasting.md)
**Review unit:** one suggestion on a work item.

### Files and ownership

- `apps/server/src/`, `apps/desktop/src/renderer/`

### Interfaces

- **Consumes:** finished work of the same type.
- **Produces:** a suggested size with the items it came from.

### Acceptance cases

- suggestion_cites_its_items.
- person_decides.
- too_little_history_suggests_nothing.

### Implementation steps

- [ ] **1.** Tests first, from the acceptance cases.
- [ ] **2.** Contracts in `packages/contracts`, reviewed before the code that uses them.
- [ ] **3.** The implementation, behind the policy check where the task names an action.
- [ ] **4.** Update the specification, the diagram and the glossary terms with their catalog keys; `pnpm verify`.

### Failure and recovery boundary

A suggestion is computed when asked.

---

---

## DIW-854: Decide token authentication and the compatibility rule

**Depends on:** none
**Traceability:** FR-106; ADR-0014; [spec](../../platform/automation-interface.md)
**Review unit:** a decision record and one contract test.

### Files and ownership

- `docs/adr/` (a new decision record: tokens beside sessions; the `/v1` compatibility rule and notice period)
- `packages/contracts/src/` (a test that fails on a removed or retyped field in a published response or event)

### Interfaces

- **Consumes:** ADR-0014 and the published OpenAPI document.
- **Produces:** the decision record; the compatibility test with a stored baseline.

### Acceptance cases

- removing_a_field_fails_the_test.
- adding_an_optional_field_passes.
- the_record_says_what_a_token_can_never_do.

### Implementation steps

- [ ] **1.** Tests first, from the acceptance cases.
- [ ] **2.** Contracts in `packages/contracts`, reviewed before the code that uses them.
- [ ] **3.** The implementation, behind the policy check where the task names an action.
- [ ] **4.** Update the specification, the diagram and the glossary terms with their catalog keys; `pnpm verify`.

### Failure and recovery boundary

No code path changes in this task.

---

## DIW-855: Access tokens

**Depends on:** DIW-854; P03
**Traceability:** FR-106; [spec](../../platform/automation-interface.md)
**Review unit:** one table, three routes, the auth check, a Settings section designed in this task.

### Files and ownership

- Figma: Desktop App › Settings › Security (access tokens: list, create, shown once, revoke), four variants
- `packages/contracts/src/entities/` (`AccessToken`)
- `apps/server/src/auth/`, `apps/server/src/db/schema.ts` and one additive migration
- `apps/desktop/src/renderer/`

### Interfaces

- **Consumes:** a signed-in person with a recent sign-in.
- **Produces:** scoped, expiring, hashed tokens; requests recorded as the token.

### Acceptance cases

- run_scope_starts_a_run_and_cannot_change_a_setting.
- no_scope_reaches_credentials_policy_or_tokens.
- revoked_token_fails_on_the_next_request.
- expired_and_revoked_have_different_codes.
- value_is_shown_once_and_stored_only_as_a_hash.
- token_cannot_satisfy_step_up_or_unlock_a_session.
- longer_than_a_year_is_refused.

### Implementation steps

- [ ] **1.** Tests first, from the acceptance cases.
- [ ] **2.** Contracts in `packages/contracts`, reviewed before the code that uses them.
- [ ] **3.** The implementation, behind the policy check where the task names an action.
- [ ] **4.** Update the specification, the diagram and the glossary terms with their catalog keys; `pnpm verify`.

### Failure and recovery boundary

Token checks fail closed: an unreadable token store refuses every token request.

---

## DIW-856: The command line

**Depends on:** DIW-855; DIW-407
**Traceability:** FR-106; DIW-407; [spec](../../platform/automation-interface.md)
**Review unit:** the first commands.

### Files and ownership

- `apps/cli/src/`
- `README.md` (commands)

### Interfaces

- **Consumes:** the API with a token or a device session.
- **Produces:** status, runs and approvals from a terminal, readable by people and by scripts.

### Acceptance cases

- every_command_maps_to_a_published_route.
- script_output_is_stable_and_covered_by_the_compatibility_test.
- token_is_read_from_the_keychain_or_environment_and_never_printed.
- a_missing_scope_names_the_scope.

### Implementation steps

- [ ] **1.** Tests first, from the acceptance cases.
- [ ] **2.** Contracts in `packages/contracts`, reviewed before the code that uses them.
- [ ] **3.** The implementation, behind the policy check where the task names an action.
- [ ] **4.** Update the specification, the diagram and the glossary terms with their catalog keys; `pnpm verify`.

### Failure and recovery boundary

The CLI holds no state beyond its sign-in.

---

## DIW-857: Outgoing webhooks

**Depends on:** DIW-854; DIW-301
**Traceability:** FR-106; 08; [spec](../../platform/automation-interface.md)
**Review unit:** endpoints, deliveries, a log; a Settings section designed in this task.

### Files and ownership

- Figma: Desktop App › Settings (webhooks: list, add, delivery log), four variants
- `packages/contracts/src/entities/` (`WebhookEndpoint`, `WebhookDelivery`)
- `apps/server/src/`, `apps/server/src/db/schema.ts` and one additive migration
- `apps/desktop/src/renderer/`

### Interfaces

- **Consumes:** events from the log.
- **Produces:** signed deliveries with retries and a log.

### Acceptance cases

- private_address_is_refused_after_name_resolution_on_every_attempt.
- allowed_host_is_delivered_once_per_event_id.
- signature_verifies_with_the_documented_method.
- slow_receiver_times_out_and_never_blocks_diwan.
- retries_stop_after_a_day_and_are_listed.
- payload_holds_no_secret.

### Implementation steps

- [ ] **1.** Tests first, from the acceptance cases.
- [ ] **2.** Contracts in `packages/contracts`, reviewed before the code that uses them.
- [ ] **3.** The implementation, behind the policy check where the task names an action.
- [ ] **4.** Update the specification, the diagram and the glossary terms with their catalog keys; `pnpm verify`.

### Failure and recovery boundary

Deliveries are a queue derived from the log; after a crash, undelivered events are sent again with the same id.
