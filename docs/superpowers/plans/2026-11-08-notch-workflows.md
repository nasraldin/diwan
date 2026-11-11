# Diwan Notch Workflows Implementation Plan

> **For whoever implements this:** follow [`AGENTS.md`](../../../AGENTS.md) and the [engineering standards](../../engineering/engineering-standards.md), task by task in order. No skill is required: none is adopted ([AI skills](../../engineering/ai-skills.md)). Steps use checkbox (`- [ ]`) syntax.

**Goal:** Deliver the approved change-request, agent, notification, daily-progress, resource and feedback journeys inside the existing notch.

**Architecture:** Keep one presentation shell and a typed navigation stack. Read existing domain projections; route every write through existing action/policy enforcement. Code hosts own change requests and CI, the board owns task status, and the runner owns local measurements.

**Tech Stack:** TypeScript, Electron BrowserWindow/preload IPC, React/Vite, shared UI/tokens/i18n, TanStack Query, Zod/OpenAPI, Fastify/WebSocket, Temporal, PostgreSQL/Drizzle, Vitest and Playwright/Electron. Reuse pinned pnpm packages. No new dependency or migration is implied.

**Spec:** `docs/22-diwan-notch.md`, workflow extension; Figma Notch page59:14, index61:773. Bilingual design copy/state fixtures: `docs/design-evidence/NOTCH/workflows/copy-and-states.json`; resolved frames in `frames.json`.

## Global Constraints

- Existing shell, centred eyes, black top attachment, open spectral outline, side/bottom halo and glass controls remain the visual source. Do not redesign the shell.
- Same672px expanded width; current flow specimens are520px high. Honour real display bounds; scroll the body when needed. Header, footer and focused draft remain stable.
- Actions are explicit and policy enforced. High-risk merges open authenticated S05; CI/review/acceptance evidence is bound to an exact commit and invalidated by new commits.
- EN/AR are equal. Technical identifiers and figures use bidi isolation. Copy must pass docs/19 §6; prototype fixture strings are not a production localization implementation.
- No desktop-app surveillance, arbitrary notification interception, private-reasoning display or automatic diagnostic upload. Machine metrics are distinct from AI usage.
- Loading, empty, failure, stale/offline, already-resolved and locked/redacted states must remain honest. Do not infer unavailable readings, estimates or completion times.

## Current implementation evidence

Updated by source inspection on 2026-11-10 (`aceb2d0`): the desktop exports the embedded control plane and connection APIs; the server exports `startServer`, events and `RunnerHub`. The React renderer implements first run, sign-in, Home and Run views. `apps/workflows` and `packages/codehosts` are still scaffolds; the Assistant, board and Notch are not implemented, and the standalone policy engine is not integrated into apps. Use the [roadmap snapshot](../../15-roadmap-and-tasks.md#current-implementation-snapshot) and screen implementation sections for current boundaries. All proposed Notch files below remain new implementation targets.

## Proposed ownership

| Area | Target | Responsibility |
|---|---|---|
| Navigation | `apps/desktop/src/notch/workflows/navigation.ts` | Typed routes with stable entity IDs, back stack, focus/query/draft restoration |
| Views | `apps/desktop/src/notch/workflows/{review,agents,notifications,day,resources,feedback}/` | Small view modules reusing the shared notch shell |
| Projections | `packages/contracts/src/notch/workflows.ts` | Explicit view snapshots and typed commands derived from existing entity/event schemas |
| API | `apps/server/src/notch/workflows.ts` | Authorized projections, cursor paging and versioned mutations; no duplicate business state |
| Code hosts | `packages/codehosts/src/` | GitHub/GitLab state adapter under existing ownership; no platform-specific state in UI |
| Measurements | `apps/runner/src/telemetry/resources.ts` | Bounded local CPU/memory/disk/capacity sample with timestamp and availability |
| Drafts | `apps/desktop/src/notch/workflows/drafts.ts` | Per-account/per-entity local drafts, retention and explicit clearing |
| Copy | `packages/i18n` existing catalog structure | Stable `notch.workflows.*` keys, ICU plurals and natural AR strings |

## Review focus

1. New commits while evidence is open: never approve an older revision; task1 owns the regression.
2. A question is answered elsewhere during composition: preserve the draft and prevent duplicate send; task3 owns it.
3. Reconnect receives out-of-order events: preserve sequence/version ordering and honest stale labels; task2 owns it.
4. Lock occurs with an open private draft: redact immediately without losing the retained draft; task3 owns it.
5. Telemetry/support destination is unavailable: show unavailable/save locally, never claim a measurement or delivery; tasks5/6 own it.

### Task 1: Change-request review and failed-check recovery

- [ ] Add failing contract/UI tests for a commit changing after evidence loads, a missing code-host permission, unknown CI state and a repeated recovery-create click.
- [ ] Run these tests and confirm the intended failures before implementation.
- [ ] Implement `review-inbox → request-detail → review-evidence → approval-handoff`, linked by request/commit/task IDs. Project CI, independent-review and criterion evidence separately. Never substitute request state for task status.
- [ ] Implement `ci-pipeline → check-failure → recovery-confirm → recovery-created`. Require explicit create, idempotency key and current failure version. Creation does not start a run or silently retry a tool command.
- [ ] Link high-risk merge to authenticated S05 and revalidate commit, gates, policy and expiry at execution time. Surface already-decided/expired outcomes without replay.
- [ ] Pass tests, EN/AR snapshots, lint/type-check and matching contract generation checks; commit with COMPANION task key.

### Task 2: Agent and run projections

- [ ] Add failing tests for out-of-order events, cache-token double counting, missing subscription quota, absent stage totals and selected-run removal.
- [ ] Confirm the failures; implement `agent-inbox → run-detail → tool-timeline → run-usage` using existing Run/Usage/event contracts and stable IDs.
- [ ] Each projection carries source/version and observed time. Show provider-reported actions, safe paths and redacted tool events; never infer hidden reasoning. Separate input/output/cache, reported cost and estimated account allowance.
- [ ] Retain event ordering and deduplicate after reconnect. Pause refresh when hidden; resume from authoritative snapshot. Detail starts from the selected run, never the first row.
- [ ] Pass tests/snapshots and required checks; commit.

### Task 3: Task-grouped notifications and replies

- [ ] Add failing tests for answered-elsewhere, expired question, send timeout with unknown outcome, repeated send, lock redaction and failed-send draft restoration.
- [ ] Confirm failures; implement existing notification severity/thread grouping from docs/08 and `notification-inbox → question-detail → reply-draft → reply-sent`, plus `reply-failed`.
- [ ] Resolve actions from catalog IDs and server versions. Reply requires current question version and idempotency key. Query status before retry after ambiguous timeout. Preserve local draft until delivery is confirmed.
- [ ] Restore selection/scroll on Back, prevent collapse while editing, and restore keyboard focus on close. Hide text and accessible labels on lock; quiet hours affect peeks rather than unresolved entries.
- [ ] Pass meaningful tests and bilingual snapshots; commit.

### Task 4: Daily progress derived from board state

- [ ] Add failing tests for reopened tasks, inconsistent counts, absent deadlines/estimates and a removed next task.
- [ ] Confirm failures; implement `day-overview → next-task → relevant checks/question` from canonical board statuses and actual dependencies. Label period/timezone; do not sum sessions as completed tasks.
- [ ] Use completed/remaining counts rather than decorative productivity charts. Do not collect other-app usage or invent a finish countdown.
- [ ] Pass tests/snapshots/checks; commit.

### Task 5: Local machine resources

- [ ] Add failing tests for offline runner, unsupported metric, stale sample, invalid numeric values and differing source/receipt clocks.
- [ ] Confirm failures; implement bounded runner-local `ResourceSample` with machine ID, observedAt, CPU percent, used/total memory, free disk, run capacity and nullable runner-transfer rate. Validate units and availability explicitly.
- [ ] Expose through narrow authorized IPC/API. Refresh only while visible using an agreed resource budget; stop on hide/sleep/lock. No process inventory, screen capture or other-app monitoring.
- [ ] Implement `resource-overview → resource-detail`; distinguish stale last-known from current and unavailable from zero. Never derive AI credits from hardware readings.
- [ ] Pass tests, native lifecycle verification and bilingual snapshots; commit.

### Task 6: Privacy-preserving feedback drafts

- [ ] Add failing tests for absent support destination, restart/draft restoration, locked draft, cancellation and attachment-selection changes during review.
- [ ] Confirm failures; implement `feedback-compose → feedback-review → feedback-saved` locally. Support bug/general/feature categories through one schema rather than separate ad hoc forms.
- [ ] Default included diagnostics to none. Review an exact immutable manifest before any future sharing. No endpoint is configured by this plan: save locally, do not claim sent. A later configured delivery adapter needs explicit destination, confirmation, redaction and separate tests.
- [ ] Pass tests/snapshots/checks; commit.

### Task 7: Integrate, verify and record evidence

- [ ] Localize fixture copy into production catalog keys with ICU plurals; review AR naturally, isolate code/branches/currency and preserve keyboard navigation.
- [ ] Exercise all 108 design variants as reference states, plus loading, long text, stale gates, answered-elsewhere and authenticated handoff. Prototype clicks are not evidence of real text input or backend effects.
- [ ] Verify every control’s rendered alignment:40px action height,18px side padding, equal8px vertical padding, intrinsic single-line labels; switches44×24 with18px thumbs and equal3px endpoint/vertical inset.
- [ ] Verify top outline is open; halo never paints across the black display attachment. Check both macOS appearances, hardware-notch and fallback displays, RTL, keyboard/VoiceOver and reduced motion.
- [ ] Run package-specific tests, required lint/type-check/CI and contract/client generation checks. Attach test names, screenshots and performance/focus evidence to every criterion; obtain independent review before merge.

## Control regression requirement

The latest canonical contract in docs/22 supersedes earlier20px-leading action specimens. Use 14px Medium/24px leading,16px action icons,8px gap and 40px product-action height. Mirror icon placement and preserve explicit language modes. Add renderer tests for short/long label changes at intrinsic, 240px, 400px and 584px fill widths, checking complete icon-label group bounds, AR font identity and unintended sibling overlap. Do not inherit/rescale old Figma text geometry into production. Source/Notch design regression evidence lives in `docs/design-evidence/NOTCH/consistency/`.
