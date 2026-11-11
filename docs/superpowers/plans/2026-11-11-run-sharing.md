# Sharing a run Implementation Plan

> **For whoever implements this:** follow [`AGENTS.md`](../../../AGENTS.md) and the [engineering standards](../../engineering/engineering-standards.md). One task is one pull request, made by the session that owns it. No skill is required: none is adopted ([AI skills](../../engineering/ai-skills.md)). Steps use checkbox (`- [ ]`) syntax.

**Goal:** let the owner give someone a read-only copy of what a run did, first as a file, and only if the owner wants it as a link on their own server.

**Spec:** [sharing a run](../../platform/run-sharing.md) (FR-91). Screen: [S04](../../screens/S04-run.md).

**Plan status:** proposed on 11 November 2026; no task starts before the owner approves the specification and settles its [open decisions](../../platform/run-sharing.md#open-decisions). DIW-768 additionally needs an accepted ADR.

**Architecture:** one snapshot builder on the server, used by both ways of sharing. Export adds no route a stranger can call. The link adds one table and one public route that serves stored snapshots only.

## Global constraints

- A snapshot is a copy. No share reads live run state, and no share leads to any other data.
- Nothing is shared without the owner's explicit confirmation and a recent sign-in. No agent or Assistant tool can share.
- Shared pages contain no script and make no network request. Agent text is rendered inertly.
- Redaction is best effort and the product says so; sensitive parts are off by default.
- No dependency is added. If a task finds it needs one, it stops and says why.
- UI text in English and Modern Standard Arabic by [19](../../19-voice-and-copy.md).

## Order

```mermaid
flowchart LR
  T765["DIW-765<br/>design the share dialog<br/>and the shared page"]
  T766["DIW-766<br/>snapshot builder,<br/>action and events"]
  T767["DIW-767<br/>export to a file"]
  ADR["ADR: a public<br/>read-only route"]
  T768["DIW-768<br/>share links"]
  T765 --> T767
  T766 --> T767
  T767 --> T768
  ADR --> T768

  classDef later stroke-dasharray: 5 5
  class ADR,T768 later
```

DIW-765 (Figma) and DIW-766 (server and contracts) can start together. DIW-767 needs both. DIW-768 is a separate decision: it is not started unless the owner asks for links, and not before its ADR is accepted.

---

## DIW-765: Design the share dialog and the shared page

**Depends on:** the specification approved
**Traceability:** FR-91; S04
**Review unit:** one Figma change set and its screen-spec update.

### Files and ownership

- Figma: Desktop App › 04 · Agents & Runs (the dialog); a new frame set for the shared page
- `docs/screens/S04-run.md`, `docs/design/HANDOFF.md`

### Interfaces

- **Consumes:** the contents table and rules in the specification; library dialog, checkbox, Inline Alert and Timeline parts.
- **Produces:** frames with node ids for the dialog and the shared page.

### Acceptance cases

- dialog_states: nothing shared yet; options chosen with counts; private-project warning with its acknowledgement; saving; saved; failed.
- link_states_drawn_but_marked_later: create, active with expiry, revoked, and "who can reach this link".
- shared_page: header, Timeline, files, the "snapshot taken at" line, truncated notice; readable with no script.
- four_variants: EN·Light, EN·Dark, AR·Light, AR·Dark.

### Implementation steps

- [ ] **1.** Read S04, [12](../../12-design-system-and-brand.md) and the design handoff.
- [ ] **2.** Draw the dialog and the shared page from library parts.
- [ ] **3.** Write the warning and the "cannot be withdrawn" copy in both languages against [19 §6](../../19-voice-and-copy.md).
- [ ] **4.** Record node ids and decisions.

### Failure and recovery boundary

Design only.

---

## DIW-766: Run snapshot builder, the `run.share` action and its events

**Depends on:** the specification approved
**Traceability:** FR-91; DIW-105, DIW-113, DIW-401
**Review unit:** contracts and server; no UI.

### Files and ownership

- `packages/contracts/src/entities/run-share.ts` (new: `RunSnapshot`)
- `packages/contracts/src/actions.ts` (`run.share`), `packages/contracts/src/events/domain-events.ts` (`run.shared`)
- `packages/contracts/src/api/` (`createRunSnapshot`), generated OpenAPI and Swift client
- `apps/server/src/runs/snapshot.ts`, `snapshot.test.ts` (new)
- `apps/server/src/routes/runs.ts`
- `docs/07-settings-and-policies.md` (§4), `docs/08-notifications.md` (§3 if the event is listed there), `docs/03-architecture.md` (route table)

### Interfaces

- **Consumes:** the run row and its run events; the existing step-up rule (`STEP_UP_OPERATIONS`).
- **Produces:** `buildRunSnapshot(run, events, includes): RunSnapshot`, pure; route `createRunSnapshot` (owner, step-up); event `run.shared`.

### Acceptance cases

- excludes_what_the_spec_forbids: a fixture run with an injected secret, an absolute home path, a machine name and the owner's email yields none of them.
- options_are_respected: diffs, terminal output, prompt and cost appear only when asked for.
- bounded_and_marked: a run over the limits is cut from the oldest end with `truncated` set.
- pure_and_deterministic: the same inputs give the same snapshot; no clock or I/O inside the builder.
- needs_step_up_and_records: without a recent sign-in the route answers `reauth_required`; a success writes `run.shared` in the same transaction.
- unknown_action_stays_closed: `decide("run.share")` exists in the catalog with default Ask; every catalog test still passes.

### Implementation steps

- [ ] **1.** Tests first, from the cases, with fixture events.
- [ ] **2.** Define `RunSnapshot` and the route; add the action and the event; regenerate OpenAPI and the Swift client.
- [ ] **3.** Write the builder as a pure function; wire the route with step-up.
- [ ] **4.** Run `pnpm --filter @diwan/contracts test`, `pnpm --filter @diwan/policy test`, `pnpm --filter @diwan/server test`, then `pnpm verify`.
- [ ] **5.** Update 07 §4, 03 and the roadmap snapshot.

### Failure and recovery boundary

The builder cannot fail a run: it only reads. A run with no events yields an empty, valid snapshot.

---

## DIW-767: Export a run to a file

**Depends on:** DIW-765, DIW-766
**Traceability:** FR-91; S04
**Review unit:** desktop only.

### Files and ownership

- `apps/desktop/src/renderer/run-view.tsx` and a new `share/` folder beside it
- `apps/desktop/src/main/ipc.ts`, `api-shapes.ts` (one typed channel: save a file through the system dialog)
- `apps/desktop/src/main/` (the HTML renderer for a snapshot, with its tests)
- `packages/i18n/src/locales/en.json`, `ar.json`
- `apps/desktop/e2e/`, `docs/screens/S04-run.md`

### Interfaces

- **Consumes:** `createRunSnapshot`; the DIW-765 frames.
- **Produces:** `renderSnapshotHtml(snapshot, locale): string`, pure; a Share action on the Run view.

### Acceptance cases

- file_is_self_contained: the output has no `<script>`, no external URL and no inline event handler (asserted on the string).
- agent_text_is_inert: markup and control characters in a step render as visible text.
- private_project_needs_acknowledgement: the Save button is disabled until the warning is acknowledged.
- renderer_never_touches_the_filesystem: the save goes through the main process and the system dialog; a cancelled dialog records nothing.
- both_languages_and_themes: dialog snapshots in EN-LTR and AR-RTL, light and dark; the exported page follows the app's language and direction.

### Implementation steps

- [ ] **1.** Tests and snapshots first.
- [ ] **2.** Write the pure HTML renderer with a strict content security policy in a `<meta>` tag.
- [ ] **3.** Add the typed IPC channel and the dialog from the designed frames.
- [ ] **4.** Strings in both languages; run the [19 §6](../../19-voice-and-copy.md) checklist.
- [ ] **5.** Run `pnpm --filter @diwan/desktop test`, then `pnpm verify`.

### Failure and recovery boundary

If saving fails the owner sees why and can retry. `run.shared` is already recorded by the server when the snapshot was created; the dialog says a snapshot was created even if the file was not saved.

---

## DIW-768: Share links (only if the owner asks for them)

**Depends on:** DIW-767; an accepted ADR for a public read-only route; the owner's decision
**Traceability:** FR-91; [14](../../14-security-and-privacy.md)
**Review unit:** server route, one table, desktop link management. Split if it exceeds a focused pull request.

### Files and ownership

- `docs/adr/<next>` (proposed first, in its own pull request)
- `packages/contracts/src/entities/run-share.ts` (`RunShare`), API routes, events
- `apps/server/src/db/schema.ts` and one additive migration (`run_shares`)
- `apps/server/src/shares/` (new), `apps/server/src/routes/`
- `apps/desktop/src/renderer/share/`
- `docs/14-security-and-privacy.md`, `docs/architecture/security.md`, `docs/03-architecture.md`

### Interfaces

- **Consumes:** `buildRunSnapshot`, `renderSnapshotHtml` (moved to a shared place only if both sides need it).
- **Produces:** `createRunShare`, `listRunShares`, `revokeRunShare` (owner); `getSharedRun` (public).

### Acceptance cases

- unknown_expired_revoked_look_the_same: identical status, body and timing class.
- token_is_never_stored: only its hash is in the database and in logs.
- public_route_serves_stored_snapshot_only: no query of live run state; a deleted run's link stops.
- rate_limited: repeated guesses are refused without revealing whether a link exists.
- headers_are_strict: content security policy, `no-referrer`, `noindex`, no cookie.
- revocation_is_immediate: the next request after revoke is refused.
- dialog_says_who_can_reach_it: from the server's allowed hosts, never "anyone" on a loopback-only server.

### Implementation steps

- [ ] **1.** Write and get accepted the ADR: why a public route, its exact shape, and what it can never do.
- [ ] **2.** Abuse tests first, from the cases.
- [ ] **3.** Table, routes and the public handler, isolated from session routes.
- [ ] **4.** Link management in the Run view.
- [ ] **5.** Update 14, the security diagram and 03; `pnpm verify`.

### Failure and recovery boundary

The public route fails closed: any error answers as an unknown link. Turning the feature off removes the route; existing links then answer as unknown.
