# 22 · Moca Studio Notch · شريط موكا استوديو

> **Accepted target, 22 November 2026:** [ADR-0030](adr/0030-standalone-notch-process.md) decides that the Notch runs as its own process, started by the node, with the same interface on macOS, Windows and Linux. The views specified here do not change.

## Purpose

Moca Studio Notch is an optional, living Mac desktop surface for supervising AI work. It stays compact at the top edge, opens into focused activity pages and returns to rest. It answers what needs you, what is running and what changed without requiring the full app to stay open.

**Design source:** [Moca Studio — Notch](https://www.figma.com/design/95jc4vO80BbLmGU7KTux93). This is the only file for notch screens, startup poses and settings. Shared brand, tokens and controls continue to come from Moca Studio — Design System. Activity specimens are proposed UI, not implemented functionality.

## Product boundaries

- Mac desktop overlay and in-app entry point share the existing Assistant, conversation and context. Web keeps the in-app Assistant; it cannot present a system overlay. iOS retains its specified Assistant/system surfaces.
- The notch presents control-plane and runner state. It does not create a second task board, policy engine, model, conversation store or notification authority.
- Existing docs/04 state mappings, docs/07 policies, docs/08 routing, docs/14 security and docs/18 Assistant rules apply.
- Settings, attachments and mutations are explicit. Decorative motion never approves, sends, resumes or deletes anything.
- Widgets are a future extension. No music, hydration, clipboard monitoring or unrelated desktop utilities are included.

## Brand and materials

The D symbol in `brand/svg/moca-symbol-color.svg` remains the product logo. The notch character reuses its eye proportions inside its own soft graphite body; attached character views do not use the D silhouette as a face. Use the library `bg/accent` for primary actions and selected controls. All status highlights bind to existing semantic tokens: Running `status/running` (lapis), Needs you `status/needs-you` (saffron), In review `status/review` (violet), Done `status/done` (emerald), Failed `status/failed` (rose), Paused/Queued `status/idle` (ink).

The physical camera anchor and the top band of every notch surface stay black in both themes, so the notch reads as part of the hardware. Below the band the surface is frosted dark glass in both themes, with light text. See *Notch system* below.

## Notch system

Every notch surface is one `Notch shell` instance (page *00 · Notch system*, `274:54`): Style (Attached, Floating) × Size × Glow. Do not draw notch backgrounds, rims or halos by hand.

| Size | Dimensions | Used for |
|---|---|---|
| Resting | 224×44 | eyes only (rest, dock, hover, compact interaction) |
| Peek | 472×136 | title and one line: resting, running, progress, question, completed, locked |
| Expanded | 672×320 | details and actions: approvals, questions, budget, provider, failure, attachments, Ask Moca Studio |
| Panel | 672×520 | settings, search, workflows; long content scrolls inside |

Material: a solid black band exactly as tall as the macOS menu bar (30 px), then frosted dark glass (translucent, background blur 44) with a light edge that only appears in the lower half and a soft shadow. Attached shells join the menu bar with 12 px shoulders; Floating shells are fully rounded and sit below the menu bar.

Grid (every size): the eyes or avatar are centred in the black band (avatar at most 40 px tall); a 1 px light line sits 12 px below the band (y 42); content starts 16 px below the line (y 58; y 56 in Peek); 24 px sides and bottom; 16 px between sections; 4 px title→status; cards radius 16 at 6% white. Actions sit in a footer pinned 24 px from the bottom, with at most one Prominent `Capsule Button` at the end (right in English, left in Arabic); a helper note sits 12 px above the footer. Every block spans the full content width (624 px, 424 in Peek) and aligns to the reading start edge.

State glow: Working cyan, Open indigo, Attention amber, Success green, Error red, None. It is a soft halo outside the box, strongest along the bottom and clipped to the outside of the shape, plus a faint wash inside the lowest 40% (≤ 7%). It never reaches the black band or the menu bar. Built from layers, never coloured shadows. State → glow: resting, paused, locked None; running, progress, timers, pipeline, agents, tool, tests Working; question, approval, agent question, blocked, budget, cooldown, basic mode, confirm attachment Attention; completed, review ready, task summary Success; offline, failure, upload failed Error; credit usage, handoff, attachments, Ask Moca Studio, settings, search, widgets Open.

The owner controls the look in **Settings › Character** (all on device, see the settings table): State glow on/off, Glow colours (by state or the character colour) and Notch material (frosted glass or solid). With the macOS *Reduce transparency* setting on, the material is always solid; with *Reduce motion* on, glows don't animate.

## Surface model

Four presentation forms share one shell: resting, compact activity, expanded page and pinned expanded page. Each supports loading, empty, stale/offline, locked/redacted and failure states. The shell has concave shoulder joins, rounded lower corners and a fixed top-centre anchor. Content expands progressively; long answers or evidence open the full app.

Hover previews without activating a window. Click/keyboard opens interactive content. Escape closes transient UI and restores focus. Do not auto-collapse while a field has focus, a question/review is active, the pointer remains inside or the owner pins the page. Use existing ⌘J semantics; global registration must handle conflicts. Open/close geometry must remain within the selected display's safe placement bounds.

## Required activity cases

| Family | Cases and useful actions | Data and honesty rules |
|---|---|---|
| Resting/presence | Static Moca Studio symbol or character; startup; awake/blink; locked | No continuous idle loop; no private task text on lock |
| Compact activity | Running agents, one process, incoming question, completed process, failed process | One current summary; source ID and action open exact run/task |
| Session time | Elapsed active session, paused session, current stage, elapsed versus wall time | Authoritative started/paused timestamps; label the clock's meaning |
| Task timing | Elapsed task, optional estimate, actual deadline when one exists, overdue deadline | Estimates are marked; never invent a finish countdown from an LLM guess |
| Process progress | Repository scan/index, provisioning, tests, upload, command/tool execution | Percentage only from completed/total or trusted provider progress; unknown total uses indeterminate state |
| Pipeline | Prepare/build/verify/review/handoff; current/completed/waiting/failed stages | Render actual workflow stages; no fake evenly spaced work percentage |
| Parallel agents | Multiple active runs, per-run activity, queued run and capacity wait | Each row opens its run; no merged logs or contradictory counts |
| Tool activity | Search/read, editing, commands, tests; tool waiting or failure | Plain-language summaries, safe details on demand; no sensitive command output in the notch |
| Questions | Unanswered, drafting reply, sending, answered elsewhere, closed/expired | Revalidate question before sending; preserve draft on failure |
| Approvals | Pending action, evidence ready, expired, already resolved, denied, high risk | Policy enforced server-side; high risk opens authenticated S05; stale versions cannot execute |
| Blocked work | Dependency, missing input, runner unavailable, capacity, network/code-host wait | Explain the cause; other work continues; retry only where authorised |
| Usage | Per account/session/project, exact spend, estimated allowance, missing quota | Units and period visible; unknown quota is unavailable, not 0%; estimates stay labelled |
| Budgets | Near limit, reached, policy-paused, continuation request | Never imply larger budget without approval; percentages use the stated denominator |
| Provider availability | Cooling/reset known, reset unknown, fallback/handoff, exhausted, auth failure | Server-provided reset only; fallback does not replay mutations or discard conversation |
| Basic/offline | Deterministic commands with no model; disconnected control plane; reconnect | Basic and offline are distinct; cached state has timestamp; no offline authoritative action |
| Attachments | Empty drop zone, staged files, choose agent/task, confirmation, uploading, done, failed/oversize/disallowed | Stage first; no transmission before explicit recipient/scope confirmation; validation on server/runner |
| Task outcomes | Verified done, completed process, pending next, review needed, partial failure | Process success does not mean task Done; CI/review/evidence gates still apply |
| Recovery | Retryable failure, permanent failure, preserved checkpoint, cancelled response, paused/resuming | Cancellation never claims a committed action was undone |
| Conversation | Compose, thinking, streaming, source chips, answered-by, provider switch | Same stored conversation across notch/S16; no invented chain of thought or live-state answers from memory |
| Extension | Future configurable widgets and activity ordering | Built-in declarative registry first; no remote executable widgets |

The Figma Activities page has 30 cases in EN/AR and Light/Dark (120 MacBook views). This table defines additional transition/error requirements; a representative specimen does not certify every state or runtime interaction.

## Time, progress and stages

Use separate typed values: elapsed duration, estimated remaining duration, scheduled deadline, provider reset and measured progress. Every clock has a label and source timestamp. Active elapsed time excludes paused intervals; wall time includes them and must be called wall time. Countdown calculations use server time offset and refresh after reconnect. A provider that supplies no reset cannot show a fabricated countdown.

Measured progress uses `{ completed, total, unit, updatedAt }`; reject invalid totals and impossible ranges. Unknown totals show activity plus elapsed time. Aggregate progress across runs only when the denominator is meaningful and documented; otherwise show counts and stages. A ring and colour communicate the same state as the text. Avoid generic success-green rings for running processes.

## Search and command entry

Search is a first-class notch page, using the existing command-palette contract (S10). ⌘K opens search; ⌘J keeps Ask Moca Studio. Search targets work items, run activity and catalogued commands. Conversational questions can continue to the existing Assistant. It does not silently search unrelated desktop files or clipboard contents.

Design empty suggestions, focused typing/caret, grouped typed results, task/project scope, no matches and disconnected/error states. Results expose their kind and stable reference; command selection opens the appropriate policy review rather than executing on hover. Enter opens the selected result, arrows change selection, Escape dismisses and restores focus. Scope is explicit and removable. Preserve the query through transient disconnect, debounce query dispatch and discard stale result responses by request sequence. Locked state hides results and queries.

Search has 24 dedicated MacBook views (6 states × EN/AR × Light/Dark). Prototype result navigation is illustrative; runtime input, search API and keyboard behaviour require implementation tests.

## Attention and event ordering

Use docs/04 status precedence and docs/08 severity/routing, grouped by task. Coalesce bursty updates, never suppress an unresolved question by a routine completion. Optional peeks respect quiet hours and Away mode. Critical delivery remains independent of visual animation. A peek disappearing does not acknowledge or answer it.

Each event presentation has a stable ID, task/run reference, sequence/version and expiry. Reconnect fetches authoritative state, discards stale transient updates and deduplicates events. Startup may finish or skip when attention arrives, but must not lose it. Lock redacts immediately, including tooltip and accessibility text.

## Startup and motion

A 2600 ms deterministic startup sequence: brand-accent glow, soft character outline, eyes wake, awake hold, blink/reopen, body contraction/flattening, upward travel, docking and settled eyes. The eye pair remains continuous as the body becomes the attached notch. Hover shifts eyes slightly toward the pointer; press softens eyelids; thinking uses a finite asymmetric blink; readiness returns to an attentive pose. Meaningful status also remains available as text. It runs once per enabled app launch; settings replay is isolated to a preview. The desktop remains visible throughout startup. The MacBook illustration is presentation context, never a native full-screen curtain or replacement wallpaper. Native mode never changes or captures the real desktop. See the [startup implementation plan](superpowers/plans/2026-11-08-notch-startup.md) for exact keyframes and geometry.

The geometry and character remain centred in either language. Opening starts from current pose; interrupting an animation does not snap to its old initial state. Animation work stops on settle/hide/lock/unmount/sleep. Reduced motion settles immediately and preserves all useful content. No perpetual RAF or polling for decorative idle motion.

## Settings

Notch settings replaces content inside the existing attached shell, preserving the eye anchor and shoulder geometry. It never opens a separate preferences window. Four tabs switch sections; return restores the previous activity. Preferences save on change. S09 may link to this same destination:

- Presence: enable, display, attached/floating safe fallback, global shortcut, full-screen behaviour and startup animation.
- Activities: visible pages/order; sessions, tools, usage, attachments and task summaries. Future widgets remain unavailable until implemented.
- Character/motion: character picker (Robot, Smiling robot, Monkey, Donkey, Omar, Mariam, Talin), static brand symbol, follow system/reduce motion, replay in preview, and the notch style picker (Notch, Floating). See [Characters and notch styles](#characters-and-notch-styles).
- Attention/privacy: allowed peeks, task grouping, notification routing/quiet-hours links, lock redaction and attachment recipient requirements.

Device presentation preferences live in a versioned local store validated through narrow IPC. They are not a new policy scope. Authoritative routing and policies remain in the central settings model. Changing appearance never changes provider budgets, tool permissions or account selection. Corrupt values fall back safely; a removed display resolves to an available display.

## Architecture and packages

| Layer | Stack / package responsibility |
|---|---|
| Desktop host | Electron + TypeScript in `apps/desktop`; BrowserWindow, screen, globalShortcut, powerMonitor, nativeTheme; validated preload bridge. macOS notch metrics, window level and non-activating panel come from the thin native addon `@repo/notch-native` ([ADR-0013](adr/0013-notch-host.md)) |
| Rendering | React + Vite, shared `packages/ui`; existing Tailwind/shadcn/Radix controls, TanStack Query for server state, Zustand for presentation |
| Motion | SVG paths from pure geometry functions (`@repo/notch-geometry`), driven by spring/tween scalars and finite RAF/WAAPI/CSS animation. The `motion` package (approved) provides springs |
| Contracts | Zod schemas and OpenAPI in `packages/contracts`; stable activity, metric, attachment and preference contracts |
| Backend | Fastify/WebSocket in `apps/server`; PostgreSQL/Drizzle for durable existing domain state; never persist pose frames as business state |
| Actions | Temporal activities/workflows and runner enforcement; existing action catalog and Assistant MCP tools |
| Assistant | Existing provider adapters; planned routing/basic mode and Community local-model support; conversation continuity and source chips |
| Foundations | `@repo/tokens`, `@repo/i18n`, ICU/Intl; semantic colours, logical CSS and bidi isolation |
| Verification | Vitest, Playwright/Electron tests, real Mac placement/focus/performance evidence; pino/OpenTelemetry with content redaction |

The full native implementation plan, covering macOS, Windows, Linux and the iOS Live Activity, with tasks, packages and acceptance evidence, is [2026-11-08-notch-native-implementation.md](superpowers/plans/2026-11-08-notch-native-implementation.md). The desktop shell, embedded control plane, server, runner and standalone policy engine have implementations; `apps/workflows` remains a scaffold, and the Assistant and Notch are not implemented. See the [implementation snapshot](15-roadmap-and-tasks.md#current-implementation-snapshot). Reuse those foundations while respecting the remaining integration dependencies. Dependencies stay pinned in the existing pnpm catalog; no new dependency or migration is authorised merely by this document.

## Delivery track

1. Desktop shell feasibility, brand and rendering foundations; read-only compact/expanded activity with reconnect and lock handling.
2. Startup, session clocks and measured/indeterminate process presentations; per-run stage integration.
3. Questions, conversations and policy-gated actions, dependent on existing Assistant and Phase 4 enforcement.
4. Attachment staging/recipient confirmation and safe delivery; settings, accessibility and interruption coverage.
5. Daily-use validation, owner sign-off, then optional future widget registry. Do not delay core reliability for widget breadth.

## Acceptance evidence

| Requirement | Evidence required |
|---|---|
| Brand consistency | Logo-source check, semantic bindings and rendered Running/Needs-you/Done/Failed variants |
| Timer truth | Tests for pauses, reconnect clock offset, unavailable reset, estimate labels and deadline expiry |
| Progress truth | Tests for unknown total, invalid ranges, task/process distinction and stale updates |
| Safety | Tests for policy denial, stale/double approval, answered-elsewhere question, recipient confirmation and no mutation replay |
| Continuity | Notch/S16 conversation, draft and context preserved across fallback/reconnect |
| Native integration | Notched/unnotched Mac, Retina/external display, negative origins, click-through margins, focus and Spaces/full-screen recordings |
| Localisation | EN/AR text/geometry checks; light/dark desktop context; long strings and mixed-direction IDs |
| Motion | Startup phase captures, cancellation/reduced-motion/sleep tests and measured playback, not stills alone |
| Accessibility | Keyboard-only flow, focus restoration, screen-reader summaries, no decorative repeated announcements |
| Completion | Appropriate local checks and CI, independent review, acceptance evidence linked before merge |

## Character material

The floating startup character uses satin graphite shading, broad rounded corners and a shallow curved top. Body gradient: #30304C → #1E2437 → #0F1824 → #09121A. A 1.2px edge light follows native brand hues (#B36BF5, #6A7DF6, #2FC8F0, #22D3EE), with restrained inner highlights, a soft cast shadow and a finite indigo/cyan halo. Eye fill grades from #E7FDFF through #71EFF9 to brand cyan #22D3EE.

During docking, the surface settles into a black upper attachment and dark graphite lower surface. Docked and expanded surfaces share the character border gradient: violet RGB179/107/245 →indigo106/125/246 →blue-cyan47/200/240 →cyan34/211/238, with stop alphas .6/.7/.75/.45, 1.2px stroke and .7 layer opacity. A separate filled silhouette behind the opaque shell casts the visible surrounding halo: indigo .30 alpha/44px blur and cyan .25/40px, both spread6px, x offsets−12/+12 and y8, layer opacity .8. Docked poses use 28px/26px blur,4px spread and .28/.24 alpha. This broad ambient light remains at rest; it must not be replaced with a barely visible stroke shadow. Geometry keeps the same curve-command topology during flattening. Material never masks status colours or changes permissions. Reduced motion uses the settled material immediately. These values are design specifications; production semantic material tokens and runtime performance/playback verification remain required.

## Consistent identity and layout

Every notch surface uses the local `Notch Identity` component set (`112:826`, Character = Robot v1 / Monkey v1 / Donkey v1) centred horizontally in a reserved top band. The face never competes with the title as a leading icon. Settings views show the same resting identity in the camera attachment. Docking finishes on the same vertical eye anchor used by expanded content. Product status remains a separate semantic dot/label.

Geometry follows *Notch system* above; native placement still adapts to safe screen bounds. Document tiles share the width equally with 12 px gaps and mirror their order in Arabic; numeric progress shares one row with its count (percentage at the start edge).

Use auto-layout for header rows, detail lists, document tiles, search results and action footers. Keep body text at readable sizes and grow/scroll the content region for long content; never compress type or overlap the footer to preserve a specimen height. The layout rule applies equally across both themes and languages. Completed/remaining/total counts replace decorative charts where a historical series has no meaning.

### Shared MacBook attachment

Activities is the reference for every attached surface. All mockups place the display and attachment at y36, centred at x720. The camera housing comes from `Device/MacBook` in Moca Studio — Mockups (184×20). Notch v1 covers it, so `Show camera housing` is off; Floating v1 leaves it visible. Activity, search and settings share outward upper shoulder joins and lower curves. Expanded width is 672px; content determines height. Compact activity deliberately retains 472px width.

Settings uses the Panel size with section tabs under the header, grouped controls that scroll inside the body (an alpha fade at the bottom; a 4 px scrollbar sits in the side margin 8 px beyond the list on the end side, never over the rows, which keep the full content width), a helper note and a trailing return action pinned to the bottom. Return is right in EN, left in AR.

The resting notch is the Resting shell (224×44) attached under the menu bar. In Notch v1 it covers the hardware. Floating v1 is the user-selected alternative described below. Floating character poses transition to the chosen geometry without resizing physical hardware.

### Action buttons

Notch actions are Design System `Capsule Button` instances with no visual overrides: only Label / Label AR, Icon, Show icon, Show key, Variant and Direction change. One Prominent button per view (the default action, trailing); other actions use Glass. Arabic screens use `Direction=RTL`. Footers hug the button height and sit 24 px from the bottom. Do not restyle buttons per screen; change the library instead.

### Button label balance

All notch action buttons are40px high with intrinsic single-line label width,18px side padding and centred alignment. Labels use14px type/20px line height. Keep text auto-width; a fixed label box can wrap even short commands. Use equal8px top/bottom padding and geometric centring, with no per-screen optical offset. Preserve locale-aware trailing placement. Audit actual rendered labels in both fonts, not just the button rectangle.

### Control geometry and screen audit

Switch tracks are44×24 with18×18 thumbs and equal3px insets at the active endpoint and vertically. Use fixed track dimensions,3px padding on every side and centred cross-axis layout. Mirror the endpoint for Arabic and preserve on/off semantics. Do not rescale the switch or position its thumb using independent offsets. Settings rows remain44px high with16px side insets and controls centred vertically. Tabs use centred labels; search result rows centre labels vertically.

Every MacBook screen uses the `Device/MacBook` component from *Moca Studio — Mockups* (Language = English/Arabic), with `Screen` / `Screen AR` set to the matching `Screen/macOS Desktop` variant (Appearance × Language). Don't hand-build bezel, display, base or camera layers; change the device once in Mockups and accept the library update. The notch surface sits above the device at the y36 display edge, and `Show camera housing` is off because the notch covers it.

Each screen is a 1920×1080 stage, following the Mockups scenes: a light stage for every screen, Dark included: a `Stage · background` layer pinned to the Light mode of `bg/canvas` with one blurred indigo glow (mirrored for Arabic). The device sits at 240,80, and the screen frame keeps its Dark or Light mode for the device and notch. Never put a device on a flat black or white box, or on a dark stage: the dark device disappears against it. Each state is one Section with four screens in a fixed order: EN Dark, EN Light, AR Dark, AR Light. Page 02 has a Reference section, then one Character startup and one Interaction section per character (Robot v1, Monkey v1, Donkey v1), stacked in a column per character. Notch surfaces inside screens are frames, not components. Mark a Section Ready for dev when the state is final.

Consistency checks must traverse every current screen: hardware anchor, child containment, action label centring and intrinsic width, switch dimensions/insets, tab centring and search row centring. Pair geometry checks with enlarged control renders and representative bilingual/theme compositions. A bounds check alone does not certify optical spacing.

### Seamless top attachment

The top band stays black and continuous with the Mac bezel and menu bar; no edge line or glow is drawn there.

Activities uses the same40px action height,18px horizontal padding and equal8px vertical padding as Settings. Validate all 96 Activities actions across both languages/themes using a rendered control sheet as well as geometry checks.

## Workflow expansion

The existing Moca Studio Notch shell now supports the following designed journeys. They extend the content and navigation model; they do not replace the character, materials, control styles or geometry. In the same Figma file, **05 · Workflows** (`59:14`) contains 27 states ×EN/AR ×Light/Dark = 108 MacBook views. Start from the linked journey index (`61:773`). Example records and numerical values are design fixtures, not live workspace data.

| Journey | Designed sequence | Ownership and behaviour |
|---|---|---|
| Change requests | Inbox → request details → evidence → approval handoff | GitHub/GitLab own request/CI state. Evidence binds to the exact commit. High-risk merge continues through authenticated S05; the notch never merges merely by navigating. |
| Checks and recovery | Pipeline → failed check → confirm recovery task → created | Show safe failure summary. Explicit, idempotent task creation; task creation does not start a run or automatically retry a command. |
| Agent activity | Agents → run detail → tool timeline → usage | Stable run IDs, source timestamps, reported tool actions only. Input/output/cache are separate; subscription allowance remains labelled estimated. |
| Notifications | Grouped inbox → agent question → reply draft → delivered; failed-send draft | Existing severities/thread grouping and current question version. Preserve drafts on failure; revalidate before send and after reconnect. No arbitrary OS-app notification capture. |
| Daily progress | Done/remaining summary → next task → relevant checks | Derived from board status and dependencies. No other-app screen-time tracking or invented completion countdown. |
| Machine resources | Local readings → offline/stale machine detail | CPU, memory, free disk, run capacity, connectivity and runner transfer, all scoped to the selected machine and observed time. Separate from AI cost/credits. Unsupported readings are unavailable, never zero. |
| Feedback | Local bug-report draft → review included data → saved locally | No diagnostics included by default. No support destination is assumed. Nothing is sent until a destination exists and the owner explicitly confirms the exact report/attachments. |
| Shared states | Empty review inbox, disconnected cache, locked/redacted | All private text/accessibility labels redact on lock. Offline writes are unavailable; saved drafts remain local. |

Details use the current 672×520 in-notch surface, a reserved eye band, context line at y80 and body at y116. Header/footer remain stable while the body scrolls as required. One primary action stays trailing, with Back on the opposite side. All controls inherit the corrected equal-padding contract. The side/bottom halo is clipped below the display edge and the border path remains open at the top.

The prototype has 228 local navigation links, 4 links to existing S05 approval designs, and 44 journey-index entry links. All 108 screens are reachable from the index. It demonstrates navigation and representative outcomes, not actual text entry, network delivery, authentication, machine monitoring or action execution. Loading, stale evidence, resolved-elsewhere, dynamic long-content and runtime accessibility remain implementation acceptance cases, not implied certifications from these specimens.

Implementation ownership, typed contracts, tests and delivery order are in [the workflow implementation plan](superpowers/plans/2026-11-08-notch-workflows.md). Desktop/server entry points are implemented, but these Notch journeys and their missing board, Assistant, code-host and policy integrations remain planned. Design specimens do not establish runtime functionality. Slack/external messaging, Jira sync, broad desktop analytics, remote widget execution and configured support delivery remain outside this extension.

## Canonical control and icon contract

The shared Capsule Button main components centre their visible content group, including when the instance has a fixed width or fills its parent. Do not rely on per-screen alignment overrides to compensate for a start-aligned master. The source correction applies to all 72 variants of the existing library family; it does not introduce a separate button family.

Notch product actions use 40px height,18px side padding,8px vertical padding,14px Medium type with 24px leading, and intrinsic single-line labels. An optional16px icon is separated from the label by 8px. Centre the complete group geometrically. English uses Geist; Arabic uses Readex Pro. Set language mode explicitly. Recreate legacy scaled instances from the clean master; do not rescale text-bearing controls or allow label changes to restore old font overrides. Preserve the label property, intent, reaction and logical trailing placement when migrating. Documentation index controls may use 36px height with 6px vertical padding.

Use existing Moca Studio icon components to communicate content roles: change requests, CI, runs, tools, time, usage, attachments, notifications, privacy and machine resources. Include a header role icon, row icons where they improve scanning, and a directional affordance for navigable rows. Use a single16/20px sizing scale and the existing foreground token. Icons supplement visible text; never replace state labels or create new meanings through colour alone. Mirror only directional glyphs in Arabic.

When a row or header names a known provider or tool (for example the agent on a run), its role badge may show that product's `Brand/*` mark from the Design System, always `Appearance=Dark` because the notch is black in both themes. Brand marks keep their own colours: do not apply `text/on-accent` or any Moca Studio tint, do not add status dots inside the badge, and never mirror them. Actions, change requests, CI and other content types keep functional `Icon/*` glyphs. See [12 §5.2](12-design-system-and-brand.md).

Metric value/caption stacks share one alignment anchor. Arabic numeric blocks align right while preserving the order of numbers/code. Rebuild inherited overlapping metric stacks as fresh auto-layout groups. Account for icon width before assigning label width; do not compress text to preserve a specimen height.

Required regression evidence now includes fixed and parent-fill widths, label changes after creation, correct family/size/leading in both languages, visible-group centring, sibling-overlap detection and the existing locale/theme layouts. The current evidence is in `docs/design-evidence/NOTCH/consistency/`; earlier box-only audits do not substitute for these checks.

## Characters and notch styles

Owners choose how the notch looks in **Settings → Character and motion**. Both choices are device presentation preferences (see Settings): they never change permissions, routing or behaviour.

| Setting | Key | Values | Default |
|---|---|---|---|
| Character · الشخصية | `notch.character` | `robot-v1`, `robot-v2`, `monkey-v1`, `donkey-v1`, `omar-v1`, `mariam-v1`, `talin-v1` | `robot-v1` |
| Notch style · نمط الشريط | `notch.style` | `notch-v1`, `floating-v1` | `notch-v1` |
| Character colour · لون الشخصية | `notch.characterColour` | `graphite`, `indigo`, `violet`, `ocean` | `graphite` |
| Roam the screen · التجول على الشاشة | `notch.roam` | `true`, `false` | `true` |
| Prayer time reminders · التذكير بأوقات الصلاة | `notch.prayerReminders` | `true`, `false` | `false` |
| State glow · توهج الحالة | `notch.stateGlow` | `true`, `false` | `true` |
| Glow colours · ألوان التوهج | `notch.glowColours` | `by-state`, `character-colour` | `by-state` |
| Notch material · مادة الشريط | `notch.material` | `frosted-glass`, `solid` | `frosted-glass` |

| Option | English | Arabic |
|---|---|---|
| `robot-v1` | Robot | روبوت |
| `robot-v2` | Smiling robot | روبوت مبتسم |
| `monkey-v1` | Monkey | قرد |
| `donkey-v1` | Donkey | حمار |
| `omar-v1` | Omar | عمر |
| `mariam-v1` | Mariam | مريم |
| `talin-v1` | Talin | تالين |
| `notch-v1` | Notch | ملتصق |
| `floating-v1` | Floating | عائم |

**Characters.** `Notch Character` (`111:870`, 240×220) and `Notch Identity` (`112:826`, 44×28) have one variant per character. Every character shares the satin-graphite body, the 1.2px spectral rim, the brand glow and the two Moca Studio eyes at the same spacing, so the startup choreography and the eye anchor work unchanged. Robot v1 is the original body. Monkey v1 has a round head, side ears, a lighter heart-shaped face mask, nostrils and a small smile. Donkey v1 has tall tilted ears with lighter inner ears, a forelock, a long face and a lighter muzzle with nostrils. Face masks, inner ears and muzzles use one lighter satin gradient (RGB 84/89/133 → 51/59/87 → 26/33/51) with a soft upper highlight. In the 44×28 identity, Monkey adds two round ear outlines beside the eyes and Donkey two tilted ear outlines above them, both in the spectral rim stroke.

**Human characters.** Omar v1 and Mariam v1 use their own soft toy style (owner reference), not the satin material: warm skin, brown hair, large glossy coloured eyes with white highlights, rounded clay shading. Omar v1 has cream skin, curly hair, heavy brows, round ears, a full beard and an "o" mouth, with black eyes. Mariam v1 has deep brown skin, a top bun, a flower clip, a pink nose, blush, an open smile and orange eyes. For the humans, `Colour` changes only clothing and the flower; Graphite is the reference look (teal tee, coral top). Their eyes are larger than the Moca Studio eyes and do not sit on the shared eye anchor, so their startup closes the eyes as lids (sleeping) until Eyes waking, blinks with lids, and docks to the identity mark.

**Robot v2.** Robot v1 with a glowing cyan smile under the eyes (same eye gradient). Robot v1 stays mouthless.

**New characters in the notch.** `Notch Identity` adds Robot v2 (cyan eyes with a cyan smile), Omar v1 (cream eyes with dark pupils, curly-hair and beard outlines in the spectral rim stroke) and Mariam v1 (glowing orange eyes, a bun outline and a small coral flower). `Notch Avatar` has Idle, Listening, Thinking and Speaking for all six characters, using the same tilt and bob as Robot v1. Page 02 has Character startup and Interaction sections for Robot v2, Omar v1 and Mariam v1 (Dark and Light), and *06 · Character styles & Ask Moca Studio* has their Ask Moca Studio interaction and colour sections. The Character picker in settings shows seven chips in two rows, in this order: Talin, Mariam, Omar, Robot, then Smiling robot, Monkey, Donkey (Arabic mirrors the order, reading right to left). Rows align to the row's outer edge (right in English, left in Arabic, in reversed order).

**Talin v1.** A younger girl in the same toy style as Omar and Mariam: dark hair with rounded bangs and two pigtails with coral bows, big glossy green eyes with lashes, freckles, blush and a gap-tooth smile. Full body: a pinafore over a white tee, knee socks with a stripe and red sneakers; `Colour` changes the pinafore (Graphite = mustard). She has every view the other humans have (Identity, Avatar, startup, interaction, motion guide, emotions, side view with a pink prayer outfit, prayer positions, side moves).

**Faces.** Noses sit just below the eyes and mouths below the nose, like a cartoon baby face. Human mouths are a `Mouth` group masked by the lip shape, so teeth and tongue stay inside the lips. In profile the nose and chin are part of one head silhouette; Omar has a moustache over a small mouth inside the beard, and Mariam's and Talin's lips sit on the face outline.

**Figma file map.** The Notch design is split into two files. *Moca Studio — Characters* is the character library: Cover, *Characters · 01 · Faces & notch marks* (`Notch Character`, `Notch Identity`, `Notch Avatar`), *02 · Full body & rig*, *03 · Motion guide*, *04 · Emotions & reactions*, *05 · Side view*, *06 · Masjid & prayer* (assets, prayer positions, storyboard), *07 · Speech bubble* (`Character bubble`), *99 · Archive*. *Moca Studio — Notch* holds use cases and screens and uses the characters from that library: Cover, *01 · Activities*, *02 · Character startup & interaction*, *03 · Settings*, *04 · Search & commands*, *05 · Workflows*, *06 · Character styles & Ask Moca Studio*, *07 · Characters on screen*. Sections are numbered in story order (for example `02.03a · Startup · Monkey v1`, `06.06 · Ask Moca Studio · Robot v1`, `C06.2 · Prayer positions`). Until the split is finished, both page groups live in *Moca Studio — Notch*.

**Characters on screen.** Page *07 · Characters on screen* shows the character leaving the notch and living on the whole display as a personal assistant, on the Mockups `Device/MacBook` (8 scenes) and `Device/iPhone` (6 scenes): greeting from the notch or Dynamic Island, walking to what needs the owner and pointing, celebrating a finished run, puzzled at a failure, playing with the pointer or a tap, napping when idle, reacting to clicks and drags, laughing in chat, and prayer time (opt-in). The *Interaction rules* board maps each user action to a reaction. Reduce motion or Do not disturb keeps the character in the notch; full-screen apps and screen sharing hide it. `notch.roam` lets the character leave the notch (off keeps it in the notch). `notch.prayerReminders` is a separate opt-in and only applies to Omar, Mariam, Talin and the Robots. With the two new rows the Character and motion list is taller than the 672×520 notch, so it scrolls: a fade at the bottom and a thin scrollbar on the end side show it. Page 07 has every scene in English and Arabic (RTL: mirrored layout, characters face and walk the other way, Arabic copy with Western digits).

**Platforms.** What each platform allows decides where the character can be:

| Platform | Where the character lives |
|---|---|
| macOS | The notch, and (with `notch.roam`) anywhere on the display: a transparent, click-through, always-on-top window the size of the character, on every Space and beside full-screen apps. No Dock icon or app window is required. |
| iPhone | Inside the Moca Studio app, which is the character's space (a Moca Studio scene, or the user's own photo with a blur). Outside the app: **Pop out** (Picture in Picture, opt-in) shows the character and its current message in a small floating window over other apps; the Dynamic Island and a Lock Screen Live Activity show its face and pose while a run is active; widgets show its mood and counts; notifications use the character as the sender. iOS does not let an app draw over the home screen or read the wallpaper, and pauses it in the background, so the character never roams outside the app. |
| Android | Inside the Moca Studio app, and over other apps when the user grants *Display over other apps*: a window the size of the character that can be dragged and tucked to an edge, with an ongoing notification (Hide for 1 hour, Change character) while it is on screen. Without the permission, a notification bubble with the character's face opens a small Moca Studio window. |

iPhone settings add **Background** (Moca Studio scene, My photo), **Blur** and **Pop out when I leave**. Page *07 · Characters on screen* has the iPhone app (every state, sheets, background, Pop out), *07.4* iPhone outside the app and *07.5* Android, all in English and Arabic.

**The character speaks in a bubble.** Every message from a character on screen uses the `Character bubble` component (*Characters · 07 · Speech bubble*): a speech bubble with a tone dot (Info, Success, Attention, Error, Prayer), a title, an optional body, progress bar and a Design System `Capsule Button` (Prominent, MD, no key hint). Shape: corner radius 22 with no outline; the tail is drawn in the same fill and flows out of the corner nearest the character (radius 6) with a rounded tip, so bubble and tail read as one shape. Theme: `Light` on light screens and `Dark glass` (translucent dark glass with background blur and a hairline edge, matching the notch) on dark screens. Placement is always the same: the tail tip sits 12 px beside the head at 60% of the head's height; the bubble is on the right in English (`Direction=LTR`) and on the left in Arabic (`RTL`), and moves with the character. It must stay inside the screen (24 px margin on desktop, 12 px on iPhone, below the status bar); if it doesn't fit, the character moves, never the bubble onto the face. One bubble per screen. Width 300 on desktop, 250 on iPhone.

**Every state.** Page 07 *Every state* draws all 30 notch states (Resting through Future widgets) with a character on screen, in English and Arabic, on MacBook and iPhone (120 screens). Copy is the approved notch copy from page 01; each state has a matching pose or expression (for example Typing while running, Point for an approval, Sad when offline, Celebrate when tests finish). The character shown rotates through all seven so each one is seen in many states; in the product the owner's chosen character speaks.

**Emotions and reactions.** Board *Characters · Emotions & reactions* (`233:7551`): every front character in 13 emotions (happy, laughing, love, shy, proud, excited, sad, crying, angry, scared, confused, bored, sleepy) and 10 reactions (greeting with the hand on the heart, clap, shrug, nod, head shake, hug, dance, facepalm). An expression is a body pose plus a face overlay (eyes, brows, mouth) and props (hearts, tears, anger mark, steam, sweat, question mark, Zzz, sparkles, music notes). The original eyes and mouth hide while it plays. Robot v1 stays mouthless.

**Side view, masjid and prayer.** `Notch Character · Side` (`234:10253`) draws Omar, Woman, Robot v1 and Robot v2 in profile on a side rig with a spine joint, for walking and running across the display and for prayer. Outfit=Prayer dresses the Omar in a thobe and kufi and the Mariam in a hijab and prayer robe, both barefoot. Prayer is offered only for Omar, Mariam and Robot. *Characters · Prayer positions* (`237:9306`) shows Takbir, Qiyam, Ruku, I'tidal, Sujud, Jalsa, Tashahhud, Taslim and Du'a on a prayer mat; *Characters · Going to the masjid* (`239:9587`) shows walking to the masjid, shoes off at the door, wudu, the men's rows and the women's area, and du'a. The masjid, prayer mat (side and top) and wudu tap are scene assets in `235:9484`. Every angle is in the rig JSON.

**Full body and motion.** `Notch Character · Full body` (`169:3229`, 240×420, ground y380) puts each linked head on one shared jointed rig, so every character moves the same way: root (hips), neck, shoulder → elbow → wrist, hip → knee → ankle, plus a tail for Monkey and Donkey. Each joint is a `Rig · …` frame whose origin is the pivot; rotate it to move everything below it. Arms are drawn in front of the head, legs behind the torso. The board *Characters · Motion guide* (`216:3480`) shows all six characters in 13 key poses (idle, walk A/B, run, jump crouch/air, wave, point, celebrate, think, typing, surprised, tired). Pivots, sign rules and every pose angle are in `docs/design-evidence/NOTCH/rig/notch-character-rig.json`; implementations read angles from there, never by eye. The rig is front-facing: travel left/right uses the walk/run loop plus translation and a small root lean. A side view is not designed.

**Idle versus interacting.** At rest and in passive peeks (Resting, Running peek, progress, completion), the notch shows only the eyes (`Notch Identity`). As soon as the owner interacts (hover, press, Ask Moca Studio, typing, a question reply), the eyes grow into the full character (`Notch Avatar`, `119:944`). In the notch it is shown at 64×58, centred in a top band that grows from 44px to 66px; the content below moves down 22px and the shell outline is redrawn at the new height (never stretched). The face then follows the real conversation state:

| Pose | When | Motion |
|---|---|---|
| Idle | Interaction just started (hover) | Full face, upright |
| Listening | The owner is typing or speaking | Tilts −6° toward the owner, lifts 1px |
| Thinking | The agent is working on the answer | Tilts +5°; eyes shorten to 70% (looking up) |
| Speaking | The answer is streaming | Lifts 1.5px; eyes at 82%, alternating with Listening |

Transitions use a 320ms ease-in-out between poses (Smart Animate in the Figma prototype). The pose is driven by state, never by a timer: the Figma prototype loops Listening → Thinking → Speaking only as a preview. When interaction ends, the face settles back into the eyes. Reduced motion shows the poses without tilt or travel. The small faces keep the character glow (55%) and a 1.1px rim so they stay readable on the black shell. The settings picker chips show the same faces at 24px.

**Character colour.** Owners pick one of four preset colours; there is no free colour picker. Only the body and its lighter face parts (mask, inner ears, forelock, muzzle) change. The cyan eyes, the spectral rim and the brand glow stay the same in every colour, so the character stays recognisably Moca Studio. Status hues (saffron, emerald, rose) are excluded so a character colour never reads as a task status.

| Colour | English | Arabic | Body gradient (4 stops) | Face parts (3 stops) |
|---|---|---|---|---|
| `graphite` | Graphite | جرافيت | #30304C → #1E2437 → #0F1824 → #09121A | #545985 → #333B57 → #1A2133 |
| `indigo` | Indigo | نيلي | #3A4096 → #242A68 → #151942 → #0C0F2A | #6A74D6 → #444CA0 → #262C64 |
| `violet` | Violet | بنفسجي | #54348C → #382262 → #21143E → #140C28 | #966AD6 → #6644A0 → #3C2664 |
| `ocean` | Ocean | أزرق محيطي | #1C5668 → #123E4E → #0B2834 → #071820 | #4096AA → #28687A → #163E4C |

`Notch Character` has a `Colour` variant (Graphite, Indigo, Violet, Ocean), and `Notch Avatar` exposes its nested character, so a screen sets the colour on the avatar directly. In settings, the colour row shows four 20px swatches in 28px targets, with a 1.5px spectral ring on the selected one. Each swatch has its colour name as its accessible label. The row icon is `Icon/Paint Board` from the Design System; until the next library publish, the Notch file shows the sparkle icon in its place.

**Startup and compact interaction per character.** Monkey v1 and Donkey v1 follow the Robot v1 startup timeline (2600 ms, eleven poses) and its compact interaction states. Each animal's eyes sit exactly on the Robot's eye positions in every pose, so the eye anchor never moves between characters.

- **Before → Reopen:** the full animal uses the Robot's body opacity, rim opacity, glow and eye geometry for that pose.
- **Compress:** the animal scales uniformly with its eyes (eye height 19 of 27).
- **Rise:** the animal (eye height 15 of 27, 60% opacity) cross-fades over the black attachment (50%).
- **Dock and Rest:** only the attachment remains, with that character's `Notch Identity` (eyes plus ear outlines).

The compact interaction states (hover gaze, pressed, asymmetric blink, answer ready, reduced motion) change only the identity eyes. The full avatar appears when the notch opens (click, shortcut, Ask Moca Studio or a question), as described above.

**Notch styles.** Notch v1 is the attached shell described above. Floating v1 keeps the same content, width, height, materials and controls, and changes only the shell:

- the top shoulders are removed; the shell runs between the shoulder joins (20px in from each side);
- the top corners use the same radius as the bottom corners;
- the shell sits 40px below the display top, which is 10px below the 30px menu bar;
- the spectral rim is a closed path, and the ambient halo is not clipped, so glow and border run all the way round;
- the identity sits at y8 instead of y4;
- the Mac camera housing stays visible above the shell.

Figma page **06 · Characters & styles** holds the component sets, one Awake screen per character (Dark and Light), Ask Moca Studio with each character in Listening, Thinking and Speaking (EN/AR × Dark/Light), and Floating v1 versions of Resting, Running peek, Question peek and Character and motion in EN Dark, EN Light, AR Dark and AR Light. The Character and motion screens on page 03 show the pickers with Robot and Notch selected. Every other state uses the same Floating v1 shell rules.
