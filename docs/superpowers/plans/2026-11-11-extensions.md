# Extensions Implementation Plan

> **For whoever implements this:** follow [`AGENTS.md`](../../../AGENTS.md) and the [engineering standards](../../engineering/engineering-standards.md). One task is one pull request, made by the session that owns it. No skill is required: none is adopted ([AI skills](../../engineering/ai-skills.md)). Steps use checkbox (`- [ ]`) syntax.

**Goal:** install, review, govern, build and publish skills, connectors and plugins in the formats the market already uses, from the marketplaces that already exist.

**Spec:** [extensions](../../platform/extensions.md) (FR-96). It extends [09](../../09-skills-and-plugins.md) and the registry task DIW-501.

**Plan status:** approved in direction by the owner on 11 November 2026. DIW-806 confirms the formats and records the decision before any other task starts. Nothing is built.

**Architecture:** no new format and no hosted service. The registry of [09](../../09-skills-and-plugins.md) gains sources, bundles and a digest pin; installation is a staged, reviewed, policy-checked action; connector tools are policy actions.

## Global constraints

- Diwan reads and writes existing formats unchanged. Its own data (scope, targets, policy) lives beside an extension, never inside it.
- Nothing from an extension runs before the owner approves it, and what runs is what was shown, by digest.
- An extension grants no permission. Every connector tool passes the policy engine; skills are text.
- Everything works offline from a folder source. No source is contacted without the owner adding it.
- Extension content is untrusted: bounded, rendered inertly, never an instruction to Diwan.
- No dependency is added without the questions in [engineering standards §2](../../engineering/engineering-standards.md#before-adding-a-dependency-package-service-or-layer).

## Order

```mermaid
flowchart LR
  T806["806<br/>confirm formats,<br/>record the decision"]
  D501["DIW-501<br/>registry and compilation"]
  T807["807<br/>extension model:<br/>bundles, sources, pin"]
  T808["808<br/>sources and Discover"]
  T809["809<br/>staged install<br/>with review and pin"]
  T810["810<br/>connector tools<br/>as policy actions"]
  T811["811<br/>updates and withdrawals"]
  T812["812<br/>author, package, publish"]
  T813["813<br/>Diwan's own store<br/>deferred"]
  T806 --> T807
  D501 --> T807
  T807 --> T808
  T808 --> T809
  T807 --> T810
  T809 --> T811
  T807 --> T812
  T812 -.-> T813

  classDef other stroke-dasharray: 5 5
  class D501,T813 other
```

DIW-806 is documentation and can start now. Everything else follows the registry (DIW-501). DIW-810 also needs policy in the run path (P03, DIW-402). DIW-808 and DIW-812 own different folders and can run in parallel after DIW-807.

---

## DIW-806: Confirm the extension formats and record the decision

**Depends on:** none
**Traceability:** FR-96; [09](../../09-skills-and-plugins.md); ADR-0005
**Review unit:** one decision record and the specification's table; no code.

### Files and ownership

- `docs/adr/<next>` (proposed, for the owner to accept)
- `docs/platform/extensions.md` (the standards table, with versions)
- `docs/09-skills-and-plugins.md`

### Interfaces

- **Consumes:** the published specifications of the skill format, the Model Context Protocol, the plugin manifest and the marketplace index, and each supported agent's documentation of what it loads.
- **Produces:** the exact formats and versions Diwan reads and writes, what each agent can load, and what is out of scope.

### Acceptance cases

- each_format_is_cited_to_its_published_specification_with_a_version.
- each_agent_s_support_is_stated_from_its_own_documentation: or marked not supported.
- nothing_is_assumed: a detail that cannot be confirmed is recorded as open.
- licences_of_the_specifications_allow_implementing_them.

### Implementation steps

- [ ] **1.** Read each specification and each agent's documentation.
- [ ] **2.** Write the ADR: context, the formats chosen, consequences, alternatives (a Diwan format; one vendor's only).
- [ ] **3.** Correct the specification's table from what was found.

### Failure and recovery boundary

Documentation only. If a format cannot be confirmed, that kind is left out of the first delivery and the ADR says so.

---

## DIW-807: The extension model: bundles, sources and the digest pin

**Depends on:** DIW-806; DIW-501
**Traceability:** FR-96; DIW-501
**Review unit:** contracts and the registry's storage.

### Files and ownership

- `packages/contracts/src/entities/skill.ts` (and a new `extension.ts`), `actions.ts`
- the registry in `apps/server` (from DIW-501), one additive migration
- `docs/04-domain-model.md`, `docs/09-skills-and-plugins.md`

### Interfaces

- **Consumes:** the registry entry of DIW-501.
- **Produces:** `Extension` (kind, format version, source, revision, content digest, trust level, licence), `Plugin` as a bundle of entries, `ExtensionSource`; the action `extension.install`.

### Acceptance cases

- entry_is_identified_by_source_and_digest.
- a_plugin_installs_and_removes_its_entries_together.
- trust_level_is_derived_never_set_by_the_extension.
- existing_registry_entries_migrate.
- unknown_format_version_is_refused_by_the_schema.

### Implementation steps

- [ ] **1.** Tests first.
- [ ] **2.** Contracts and migration; regenerate clients.
- [ ] **3.** Registry storage; `pnpm verify`.
- [ ] **4.** Update 04 and 09.

### Failure and recovery boundary

Additive migration; a failed install writes nothing.

---

## DIW-808: Sources and Discover

**Depends on:** DIW-807
**Traceability:** FR-96
**Review unit:** server, runner fetch and the Discover screen.

### Files and ownership

- `apps/server/src/` (sources, listing cache)
- `apps/runner/src/git.ts` (fetching an index through `HardenedGit`)
- `apps/desktop/src/renderer/settings/registry/discover/`

### Interfaces

- **Consumes:** a folder, a Git repository, a marketplace index.
- **Produces:** add and remove a source; a cached, searchable listing with categories; the source's own figures shown as the source's.

### Acceptance cases

- no_source_is_contacted_until_added.
- folder_source_works_offline.
- listing_text_is_bounded_and_inert.
- unreachable_source_shows_its_last_copy_and_time.
- removing_a_source_keeps_installed_entries_marked_untracked.
- an_index_that_fails_its_format_is_refused_whole.

### Implementation steps

- [ ] **1.** Tests first.
- [ ] **2.** Source storage and the fetch path.
- [ ] **3.** Listing cache and search.
- [ ] **4.** The Discover screen; `pnpm verify`.

### Failure and recovery boundary

A source failure never affects installed extensions.

---

## DIW-809: Staged install with review and pin

**Depends on:** DIW-808; DIW-796
**Traceability:** FR-96; supersedes DIW-797
**Review unit:** the install flow.

### Files and ownership

- `apps/server/src/` (staging, digest, install)
- `apps/desktop/src/renderer/settings/registry/install/`
- `docs/09-skills-and-plugins.md`

### Interfaces

- **Consumes:** a listed or local extension.
- **Produces:** fetch to staging, a review that lists instructions, scripts, tools, access, licence and revision, approval through `extension.install`, and a pin to the digest shown.

### Acceptance cases

- nothing_runs_before_approval.
- installed_equals_shown: a test swaps content between review and install and the install is refused.
- run_time_remote_instructions_are_refused.
- scope_and_targets_are_chosen_at_approval.
- review_hints_never_hide_content.
- cancel_leaves_nothing_installed.

### Implementation steps

- [ ] **1.** Abuse tests first.
- [ ] **2.** Staging and digest.
- [ ] **3.** The review screen.
- [ ] **4.** Install under policy; `pnpm verify`; update 09.

### Failure and recovery boundary

Staging is discarded on any failure.

---

## DIW-810: Connector tools as policy actions

**Depends on:** DIW-807; P03 (DIW-703), DIW-402
**Traceability:** FR-96; [07](../../07-settings-and-policies.md)
**Review unit:** policy, runner enforcement and credentials.

### Files and ownership

- `packages/contracts/src/actions.ts`, `packages/policy/src/`
- `apps/runner/src/` (connector start, tool gate, keychain)
- `docs/07-settings-and-policies.md` (§4), `docs/14-security-and-privacy.md`

### Interfaces

- **Consumes:** a connector's declared tools.
- **Produces:** each tool as an action with a risk; the default by risk and the per-connector override enforced when an agent calls a tool; credentials held on the machine.

### Acceptance cases

- off_tool_is_refused_with_the_rule.
- ask_tool_waits_for_approval.
- a_wider_lock_holds.
- an_undeclared_tool_is_refused.
- credentials_never_reach_a_model_or_a_log.
- lockdown_turns_every_connector_off.

### Implementation steps

- [ ] **1.** Abuse tests first.
- [ ] **2.** Risk classification and the action mapping.
- [ ] **3.** The gate in the runner.
- [ ] **4.** Credentials in the keychain; `pnpm verify`; update 07 and 14.

### Failure and recovery boundary

A connector that cannot be gated does not start.

---

## DIW-811: Updates, withdrawals and removal

**Depends on:** DIW-809
**Traceability:** FR-96
**Review unit:** the update check and its review.

### Files and ownership

- `apps/server/src/` (update check)
- `apps/desktop/src/renderer/settings/registry/`

### Interfaces

- **Consumes:** a pinned extension and its source.
- **Produces:** an update notice with what changed, a new review, and warnings for a withdrawn or missing revision.

### Acceptance cases

- nothing_updates_itself.
- update_shows_the_difference_and_asks_again.
- declined_update_keeps_the_pin.
- withdrawn_upstream_warns_and_keeps_the_copy.
- removal_removes_compiled_files_from_future_runs_only.

### Implementation steps

- [ ] **1.** Tests first.
- [ ] **2.** The check and difference.
- [ ] **3.** The screens; `pnpm verify`.

### Failure and recovery boundary

A failed check changes nothing.

---

## DIW-812: Author, validate, package and publish

**Depends on:** DIW-807
**Traceability:** FR-96
**Review unit:** authoring in the desktop app and export.

### Files and ownership

- `apps/desktop/src/renderer/settings/registry/author/`
- `apps/server/src/` (validator, packager)
- `docs/09-skills-and-plugins.md`

### Interfaces

- **Consumes:** the formats from DIW-806.
- **Produces:** templates, a format validator, a test run against a chosen agent, packaging into a plugin, export to a folder or archive, and publishing to a Git repository the owner controls with an index entry.

### Acceptance cases

- exported_folder_loads_in_the_reference_agent_without_diwan.
- validator_names_the_rule_that_failed.
- publish_pushes_only_to_a_repository_the_owner_chose_and_asks_first.
- no_diwan_only_field_is_written_into_the_extension.
- versions_are_semantic_and_recorded_on_runs.

### Implementation steps

- [ ] **1.** Tests first.
- [ ] **2.** Validator and packager.
- [ ] **3.** The authoring screens.
- [ ] **4.** Publish through the hardened Git path under policy; `pnpm verify`; update 09.

### Failure and recovery boundary

A failed publish leaves the local extension unchanged.

---

## DIW-813: Diwan's own store

**Depends on:** deferred by the specification ([distribution boundaries](../../platform/extensions.md#distribution-boundaries)); DIW-812
**Traceability:** FR-96
**Review unit:** a separate decision first. **Deferred.**

### Files and ownership

- a decision record on hosting, moderation and who may publish
- then an index in the format DIW-806 confirmed

### Interfaces

- **Consumes:** the publish flow of DIW-812.
- **Produces:** an optional source like any other.

### Acceptance cases

- the_store_is_never_required.
- it_uses_the_same_index_format_and_the_same_review_on_install.

### Implementation steps

- [ ] **1.** Write and get accepted the decision record.
- [ ] **2.** Only then plan the work.

### Failure and recovery boundary

Not started.

---

## DIW-815: Design the extension screens

**Depends on:** DIW-776 (the Settings modal); DIW-806 for the names of formats and sources
**Traceability:** FR-96; S09
**Review unit:** one Figma change set and the screen-spec update.

### Files and ownership

- Figma: Desktop App › 06 · Settings & Policies (Skills and connections) and a new page for Discover, install and authoring
- `docs/screens/S09-settings.md`, `docs/design/HANDOFF.md`

### Interfaces

- **Consumes:** the specification; the registry rows drawn in DIW-778.
- **Produces:** frames with node ids for every screen and state below.

### Acceptance cases

- yours_and_discover: tabs by kind, search, filter, sort, empty, a source unreachable with its last copy.
- sources: add a folder, a Git repository, a marketplace; remove with what stays installed.
- review_before_install: instructions, scripts, tools and access, licence, revision, hints, approve with scope and targets, refused content mismatch.
- installed_entry: pinned version, trust level, update available with what changed, withdrawn upstream.
- connector: tools with risk and mode, the override, needs sign-in, failed.
- authoring: template, validator errors, test run, package, export, publish with its confirmation.
- four_variants for every frame.

### Implementation steps

- [ ] **1.** Read S09, [12](../../12-design-system-and-brand.md) and the design handoff.
- [ ] **2.** Draw each screen from library parts; add what is missing to the library first.
- [ ] **3.** Write the review and warning copy in both languages against [19 §6](../../19-voice-and-copy.md).
- [ ] **4.** Record node ids and decisions.

### Failure and recovery boundary

Design only.

