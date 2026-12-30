# 19 · Component coverage and screen ownership

[Workflow automation](diwan/workflow-benchmarks.md) · Test engine parity in isolated fixtures.

[Interaction Engine](diwan/interaction-vision.md) · Verify supported layout combinations.

[Infrastructure Engine](diwan/infrastructure-operations.md) · Exercise the scoped operations projection.

[Delivery Engine](diwan/devops-operations.md) · Verify all Deployment Center projections.

[Quality Engine](diwan/quality-platforms.md) · Qualify actual journeys and visual evidence.

[Execution environments](diwan/environment-benchmarks.md) · Qualify each platform independently.

[Project architecture](diwan/projects.md) · Exercise board parity across styles and input methods.

[Session architecture](diwan/session-operations.md) · Test Session Center parity.

[Workspace architecture](diwan/ui-design.md) · Verify every required action across styles and devices.

**Historical component inventory.** New implementations measure [semantic action and style parity](diwan/workspaces.md) across renderers. Prior component names and coordinates document beta work only.

Task `DESIGN-REFINE` · audited 2026-10-29. This maps the documented product to the live Figma library; it is not a claim that every screen or interaction is implemented.

## What belongs where

| Layer | Belongs in the design-system library | Examples |
|---|---|---|
| Foundations | Shared visual and interaction vocabulary | Color/Dimension/Language variables, typography, status semantics, focus and density guidance |
| Controls | Small reusable controls with a stable API | Button, Input, Select, secure field, disclosure, attachment chip |
| Diwan patterns | Repeated domain content or controls, including patterns required explicitly by an accepted ADR | Question Card, Approval Card, Account Meter, policy-resolution row, registry item, rich-panel shell |
| Screen compositions | Belongs in Desktop, iOS & iPadOS, or Web design files; composed from library instances | Complete Home, seven-column Board, Settings, Assistant, onboarding and project creation |
| Native/embedded surfaces | Library defines framing, content tokens and integration states; platform/runtime owns the native interaction | Face ID, passkeys, camera/QR scanning, share sheet, OS permissions, Monaco, xterm |

A pattern can belong to the library even if it is specific to Diwan. A complete screen does not become a library component merely because it contains many reusable parts. A container may be an editable screen frame; its reusable contents must come from the library. This implements the library-first rule in [12 §1](12-design-system-and-brand.md#1-figma-files), not a prohibition on screen layout frames.

## Audit method and baseline

- Reviewed all 16 screen specifications and the vision, requirements, UX, domain, workflow, agents, policy, notification, registry, security, first-run and Assistant documents; checked accepted layout/platform ADRs against legacy screen framing.
- Read live component masters on all 14 active component pages. Inspected state/property contracts for likely gaps instead of treating a name match as complete coverage.
- Baseline: **131 families** = 129 component sets + two standalone components; **868 variants/standalone components**. Icons, brand assets, Archive, review instances and screen compositions are excluded from this count. [Captured inventory](design-evidence/DESIGN-COVERAGE/library-inventory.json).
- Published-library searches were combined with local-master inspection. New unpublished masters take precedence over stale published search results. The existing **Kit check** page was inspected and left intact; it contains two screen frames, not reusable masters.

Presence means an asset exists. It does **not** certify all states, properties, accessibility, native behavior, or full-screen coverage.

## Added from documented requirements

New masters are on **Product Patterns** (`116:14`). Review instances are on **Coverage · Review** (`118:14`), in EN/AR × Light/Dark. No assets were published.

| Family / master | Contract added | Why it belongs in the library / source |
|---|---|---|
| Disclosure Row `116:47` | Expanded False/True × LTR/RTL; editable title and body | Shared progressive disclosure for description/HANDOFF and collapsed tool calls. [S03:13](screens/S03-task-detail.md), [S04:11](screens/S04-run.md#layout-desktop), [UX U4](10-ux-and-information-architecture.md#1-ux-principles). |
| Question Card `116:94` | Waiting/Answered × LTR/RTL; question, context, answer and receipt; nested Text Field and Button | Same question/answer content appears in Home, task detail and live runs. [S01:25](screens/S01-home.md), [S03:28](screens/S03-task-detail.md), [S04:18](screens/S04-run.md#special-states), [F2](10-ux-and-information-architecture.md#f2--agent-asks-a-question-away-from-desk). |
| Attachment Chip `116:137` | Task/File/Screenshot × LTR/RTL; editable LTR identifier; remove action | Reusable content selected by the Assistant composer, not a second composer system. [S16:10](screens/S16-assistant.md#desktop--web-panel). |
| Device Session Row `116:156` | LTR/RTL; name, last-seen metadata, Revoke action | Device list and new-device notification follow-up use the same identity. Confirmation/auth flow stays at screen level. [Domain:49](04-domain-model.md#device--session), [S09:17](screens/S09-settings.md#structure), [security §3b](14-security-and-privacy.md#3b-device-pairing). |
| Delivery Row `116:167` | LTR/RTL; channel, status, time, optional error; status is text, not a newly invented delivery-state enum | Required delivery log and notification details. [08:11](08-notifications.md), [S06:18](screens/S06-notifications.md). |
| Registry Item `116:208` | Skill/Rule/MCP/Command × LTR/RTL; name, visible kind, description, scope/targets, version | Shared registry and picker content. [09 §2](09-skills-and-plugins.md#2-registry), [S07:7](screens/S07-agents.md), [S09:15](screens/S09-settings.md#structure). |
| Budget Meter `116:225` | LTR/RTL; project/profile context, consumed/limit, remaining, policy label and progress specimen | Budgets appear in Usage and agent/profile configuration. [S08:11](screens/S08-usage.md#layout), [S07:7](screens/S07-agents.md), [07:104](07-settings-and-policies.md). |
| Policy Resolution Row `116:250` | Effective/Inherited/Ignored × LTR/RTL; scope, value, explanation | Shared Explain chain shows origins and ignored overrides without duplicating the entire Settings screen. [07 §2](07-settings-and-policies.md#2-scopes-inheritance-locks), [S09:22–24](screens/S09-settings.md#interaction-rules). |
| Secret Field `116:307` | Hidden/Revealed/Error × LTR/RTL; editable label, masked/example value, storage hint and validation text | Auth/provider/host forms need a secure control; Assistant transcripts must not own credentials. [S12:17–25](screens/S12-onboarding.md), [17 C3/C4](17-first-run-and-project-lifecycle.md), [security §3](14-security-and-privacy.md#3-owner-authentication). |
| Panel Shell `116:381` | Side/Page × LTR/RTL; nested Panel Header; replaceable Content instance; close visible only for Side | ADR explicitly requires one shared panel body for Conversation and Step by step. [ADR-0011:22–23](adr/0011-layout-variants-and-rich-panels.md#decision). |
| Account Meter `88:1011` | Extended from three to **five** documented states × LTR/RTL: Active/Cooling/Exhausted/Disabled/Error | FR-11 and S07 explicitly require Disabled and Error. The added specimens show usage unavailable, not a fabricated 0%. [PRD FR-11](02-product-requirements.md#23-agents-providers--runs), [S07:8](screens/S07-agents.md), [06:85–98](06-agents-and-providers.md). |

Result: **141 families**, **916 variants/standalone components** in the same counting scope: ten new families / 44 variants, plus four Account Meter variants. These are editable design assets, not functional implementations. Budget-bar geometry is a specimen; application code must derive bar width from numeric data. Secret-field fixtures contain only bullets or `[example value]`; the storage hint must be overridden for code-host credentials, which are encrypted on the server rather than stored like provider credentials.

## Existing assets to reuse, not rebuild

| Requirement | Existing family / master | Coverage assessment |
|---|---|---|
| Canonical statuses, risk, identity, keyboard hints | Status Badge `7:32`, Tag `7:85`, Avatar `7:61`, Agent Chip `15:173`, Kbd `7:90` | Present; distinguish domain state, visual status and structural card state. |
| Shared forms, selectors, validation, time/date, paths | Text Field `42:104`, Select `81:924`, Field Status `82:1001`, Time Range `82:937`, Date Range `82:956`, Path Field `82:1576`, Tree Row `82:1733` | Text Field supports Validating and Success. A field's validation message is announced alongside other guidance, such as password strength. Folder, repository and timezone pickers combine these controls and rows. |
| Owner onboarding and pairing controls | Password Strength `42:302`, Recovery Codes `82:1065`, Token Countdown `82:1114`, QR Block `82:1555` | Present; native auth/pairing behavior is not replaced by custom Figma UI. |
| Task/review/approval content | Task Card `10:186`, compact `91:1329`; Approval Card `15:874`, compact `91:1356`; Evidence Row `86:1156`, Acceptance Criterion `86:1111` | Present; expanded approval already covers Pending, Deny with note, Decided and Expired. Action-specific rule/command editing still needs screen composition. |
| Notifications, threads and reply | Notification Item `11:122`, Thread Count `91:1495`, Channel Chip `11:183` | Present; Notification Item already has Selected and Reply modes. Question Card supports reuse outside the Inbox row. |
| Feedback and overlays | Banner `78:968`, Inline Alert `78:1077`, Toast `78:1124`, Empty State `79:1004`, Error State `79:1045`, Skeleton `79:1065`, Dialog `79:1128`, Tooltip `80:1394`, Popover `80:1451` | Present; use contextual copy/actions instead of adding a unique component for each error. Toast material and complete focus/disabled contracts remain interaction-audit work. |
| App shell, menu and command palette | Workspace Switcher `83:910`, Runner Item `83:984`, Panel Tabs `83:1148`, Command Result `83:1322`, Command Preview `83:1361`, Command Palette `83:1438` | Present. Full desktop/mobile navigation arrangements belong in product files. |
| Board/table/run/diff primitives | Column Header `85:940`, Dispatcher Strip `85:991`, Table Row `85:1115`, Run Row `85:1208`, Timeline Event `85:1337`, Diff File Row `86:984`, Diff Line `86:1006`, Review Comment `86:1031`, Terminal `86:1064` | Present. Live terminal/editor behavior and DAG layout are runtime/screen concerns. |
| Provider fallback ordering | Chain Row `86:1336` | Present; Default and Dragging in both directions. Do not replace with an unordered Avatar Stack. |
| Setup and provisioning | Checklist Item `87:1319`, Setup Progress `87:1168`, Provisioning Step `87:1402`, Health Pill `87:1486`, Repo Row `87:1546`, Template Tile `87:1575`, Project Card `87:1461` | Present. Checklist already has Pending/Active/Done/Skipped/Locked; provisioning already has Pending/Running/Done/Failed/Skipped. |
| Assistant content and confirmation | Assistant Header `87:1003`, Confirmation Card `87:1076`, Source Chip `87:1111`, Answered By `87:1134`, Suggestion Chip `87:1147`, Chat Bubble `70:1237`, Composer `70:1268` | Present. Composer attachment/voice/busy presentation still needs integration states and real interaction design. |
| Both guided-flow layouts | Layout Switch `68:1289`, Language Switch `68:1314`, Toolbar Controls `68:1414`, Step Item `70:1317`, Choice Card `50:185`, So-far Item `50:275`, Preset Tile `70:1541`, Settings Row `70:1373` | Existing names cover many ADR aliases. Flow Top Bar is assembled from Toolbar Controls; Quick Reply uses the existing choice/capsule patterns. Do not add duplicate names just to match wording. |
| Policies and settings | Autonomy Control `8:63`, Scope Switcher `88:1286`, Override Indicator `88:1343`, Rule Row `88:1430`, Policy Line `86:1169`, Settings Row `70:1373` | Present but partial contract coverage: complete conditional-rule editor, config-key copy, dry-run preview and audit/revert composition need detailed screen work. |
| Native iOS content | Bottom Sheet `92:1239`, Push Notification `92:1582`, Swipe Row `92:1284`, Live Activity `93:1209`, Dynamic Island `93:1249`, Widget `93:1306` | Present. S13 specifies Compact/Expanded island content; it does not require a new Minimal variant. Platform presentation/biometrics remain native. |

## Screen-by-screen ownership

All listed compositions belong in their product design files, with all required states and four language/theme combinations. This audit does not mark a screen complete because its parts exist.

| Spec | Reuse from library | Screen design still owns |
|---|---|---|
| [S01 Home](screens/S01-home.md) | Approval/Question/Task cards, Run Row, Account Meter, Banner, Empty State | Attention ordering, five-item cutoff, running/catch-up sections, wide-screen right rail, first-run integration |
| [S02 Board](screens/S02-board.md) | Task Card, Column Header, Dispatcher Strip, Table Row, filters and menus | Seven columns, WIP/drop affordances, list mode, selection, mobile column pager, DoR rejection flow |
| [S03 Task detail](screens/S03-task-detail.md) | Sheet header, tabs, criteria/evidence, disclosure, run/timeline/diff rows, Policy Line | 640px sheet/full view, primary action by task state, tab contents, diff navigation and responsive composition |
| [S04 Run](screens/S04-run.md) | Agent Chip, progress, Run Row, Question Card, timeline, Terminal framing, banners, Composer | Live timeline/terminal/files arrangements, takeover confirmation, redirect, fallback/run links and retry flow |
| [S05 Approval](screens/S05-approval.md) | Approval Card, evidence, Dialog, policy-resolution rows, Bottom Sheet | Diff beside review, Always allow rule editor, Edit & approve command editor, required denial note, biometric handoff |
| [S06 Inbox](screens/S06-notifications.md) | Notification Item, thread/channel, Delivery Row, Question Card, menus | 380px panel, Needs you/Updates/Info, filtering/routing entry, batch actions, keyboard/swipe behavior |
| [S07 Agents](screens/S07-agents.md) | Agent identity, Table/Run/Chain/Registry/Device rows, Account Meter, controls | Live/profile/account/runner views; profile editor, ordered fallback editor, account wizard, Drain/Upgrade flows |
| [S08 Usage](screens/S08-usage.md) | KPI Tile, Account/Budget Meter, Bar Chart, dates/filters, Table Row | Scope/period filtering, chart datasets/legends, expensive-task table, responsive list and budget editor |
| [S09 Settings](screens/S09-settings.md) | Settings Row, Autonomy Control, scope/override/resolution, Rule Row, Registry/Device/Delivery rows | Section navigation, schema-driven forms, structured conditions, dry-run counts, routing, audit/change history and revert |
| [S10 Command palette](screens/S10-command-palette.md) | Command Palette/Result/Preview, Input, Kbd | Contextual groups, mixed-language matching, natural-language preview and execution logic |
| [S11 Plan proposal](screens/S11-plan-proposal.md) | Proposed Task Row, Graph Node, inputs, criteria, banners | DAG connections/layout, editable proposal, overlap/infra warnings, accept/discard/replan; iOS read-only composition |
| [S12 First run](screens/S12-onboarding.md) | Flow controls, step/choice/chat, secure/validated forms, recovery codes, Panel Shell | Both complete layouts, deployment/owner/passkey/preferences/workspace sequence, auth system sheets |
| [S13 iOS system](screens/S13-ios-system.md) | Push categories, Live Activity, Dynamic Island, Widget content | Actual system presentations, App Intent action handling, notification payloads and native accessibility |
| [S14 Workspace](screens/S14-workspace-overview.md) | Setup/checklist, status/table/tree, Repo/Project cards, health, QR/token/code blocks | C1–C6 inline panels, detection/connection flows, unlock rules, setup-to-dashboard transition, Assistant help |
| [S15 New project](screens/S15-new-project.md) | Rich panels, pickers/rows, Template Tile, Step Item, forms, Provisioning Step | New/import/local branching, D1–D8, context/commands, review action plan, P1–P11 retry/cancel/completion flow |
| [S16 Assistant](screens/S16-assistant.md) | Header/chat, attachments, Composer, source/answered-by, confirmation and rich domain cards | Docked/pop-out/full-screen arrangement, conversation history, context, quick/deep, voice, fallback/basic/setup integration |

iPad regular-width templates, compact-width collapse and keyboard/multitasking checks are platform screen work. Android remains Phase 6/on hold. Do not add Android-specific library gaps to the current deliverable ([ADR-0010](adr/0010-ipad-and-android.md)).

## Follow-up contracts, not duplicate components

Before marking the whole kit production-ready, verify these in actual screen construction:

1. **Composer:** attached context, multiline growth, dictation, send/busy/disabled behavior. Attachment Chip supplies content, not the interaction model.
2. **Settings:** complete scoped control row with config-key copy, Undo, lock explanation; conditions editor, replay results and audit before/after/revert. Existing primitives and the new resolution row are building blocks, not finished editors.
3. **Machine/tool detection:** adapter name/version/auth state and Install action can use table/status primitives. Promote a Tool Scan Row only if the same API is required by C1 and Runner detail; do not make a one-off screen section into a new family by default.
4. **Picker composites:** searchable repository, owner/group, branch, timezone and folder panels; reuse Select/Menu/Repo Row/Tree Row/Path Field. Native folder permissions and authentication stay native.
5. **Full state and density audit:** focus/pressed/disabled/error contracts for all controls, loading/empty/offline/paused screen compositions, compact density, long Arabic text, native mobile hit targets and Dynamic Type. Four-mode pattern screenshots do not replace these checks.
6. **Charts:** existing Bar Chart is a starting point. Dataset, legend, period and responsive variants must be designed for S08; a new chart family is justified only by a different reusable chart grammar.

## Documentation decisions still open

These are behavior conflicts; this pass records them rather than silently selecting a new product rule.

| Conflict | Evidence | Treatment in this pass |
|---|---|---|
| Home catch-up appears after ≥1 hour vs ≥4 hours | [S01:27](screens/S01-home.md), [05:81](05-agentic-scrumban.md) | No timing encoded in a library component. |
| Expired approval copy always says denied, but policy can deny, auto-approve or escalate | [S05:24](screens/S05-approval.md), [domain §3.3](04-domain-model.md), [07](07-settings-and-policies.md) | Outcome must be data-driven; no new timeout behavior. |
| Task Card “all 5 states” vs seven badge values, structural states and badge-free Backlog | [S02:15](screens/S02-board.md), [domain §4](04-domain-model.md) | Preserve existing Task Card; separate badge meaning from card structure in implementation. |
| Six policy resolution scopes vs four scopes visible in Settings | [07:31](07-settings-and-policies.md#2-scopes-inheritance-locks), [S09:6](screens/S09-settings.md#structure) | Resolution Row can show each scope; no new navigation for Work item/Run overrides. |
| Legacy onboarding/wizard framing versus accepted dual-layout ADR | [S12](screens/S12-onboarding.md), [S15:5](screens/S15-new-project.md), [ADR-0011](adr/0011-layout-variants-and-rich-panels.md) | Accepted ADR requires both layouts and shared panels; old frame maps are not a reason to build duplicate form-only components. |
| Paused task primary action, mobile Diff entry, biometric fallback, setup-progress counting are underspecified | [S03](screens/S03-task-detail.md), [S14](screens/S14-workspace-overview.md), [07](07-settings-and-policies.md) | Keep these as open screen/behavior decisions, not invented library states. |

## Evidence and limits

[Coverage review and screenshots](design-evidence/DESIGN-COVERAGE/README.md) cover all new variant axes in both languages/themes, plus optional delivery error content and Disabled/Error account specimens. Master IDs and counts are recorded above. No Figma Agent, Figma AI generation, dependency changes, publishing or production-code changes were used.

The new families define visual composition and editable properties. Their buttons do not execute actions; secure input, keyboard/disclosure semantics, policy evaluation, formatting, status changes and dynamic numeric geometry require application implementation and tests. At the time of this 2026-10-29 audit, the repository had no executable app/test configuration; no runtime/lint/type-check/CI pass was claimed for that design work. Current implementation status is in the [roadmap snapshot](15-roadmap-and-tasks.md#current-implementation-snapshot).

## Owner screenshot references · approved and built

The owner supplied 13 reference screenshots after the documentation audit. They clarify a second gap: richer appearance controls, analytics grammar and grouped information displays. The references establish visual patterns, not automatically new Diwan product features. The initial reference-mapping pass created no Figma assets. The owner subsequently approved implementation with “go ahead and build them correctly”; the delivered scope is recorded below.

Targeted live readback confirmed Option Card, Help Card, Disclosure Row, Date Range, Select, checked Menu Item, KPI Tile, Progress and Skeleton APIs. At that audit, Bar Chart `88:1073` had one static variant and no exposed component properties. The implementation below extends the same set and retains its original master ID.

| Owner reference | Library treatment | Screen / product boundary |
|---|---|---|
| 1 · System/Light/Dark appearance previews | Add **Theme Option Card** built on selection conventions: visual preview, label and exactly one selected option. Support default/hover/focus/selected/disabled and LTR/RTL. | The Appearance page composes the three choices. Respect OS theme as a real option, not an additional palette. |
| 2 · Illustrated feature/help cards | Extend **Help Card** with optional icon, badge and supporting metric, reusing existing icon/tile assets. | Help/onboarding content and any marketing page remain screen/content work. Reference claims about offline processing do not become Diwan claims. |
| 3 · Grouped FAQ | Extend **Disclosure Row** with leading icon, chevron, header hit area and grouped separators; compose an Accordion group from its instances. | FAQ wording and number of questions belong to the screen. Preserve the existing family rather than creating a duplicate FAQ-only row. |
| 4 · Machine information and resource bars | Add **Key Value Row / Description List** and a reusable **Resource Meter** composition. Optional icon, value, unit, progress, link/action and long-value wrapping. | Adapt to documented machine health/concurrency/adapters. CPU, RAM, disk, IP and uptime telemetry need a separate product requirement before becoming Diwan features. |
| 5 · Date presets and large usage metrics | Add **Period Filter** from Date Range + selectable presets. Extend **KPI Tile** with optional delta, unit and compact/large presentation. | S08 owns the selected period, queries and arrangement. Presets are configurable labels/values, not separate components per date. |
| 6 · Stacked usage history and value legends | Extend/replace the static **Bar Chart** specimen with a configurable chart family. Add shared **Chart Frame**, **Legend Item / Metric Legend**, **Chart Tooltip** and period navigation. | The Usage screen supplies datasets, grouping and date windows. Preserve chronological left-to-right time axes in Arabic. |
| 7 · Checked grouping dropdown | Reuse **Select**, **Menu**, and **Menu Item Type=Checkmark**; verify selected-value, focus, keyboard and disabled contracts. | The screen supplies grouping dimensions; no new dropdown family is required. |
| 8–10 · Credits/tool/message line and bar charts | Add **Line Chart** using the same frame/axes/legend/tooltip grammar as Bar Chart; reuse segmented controls for grouping. Include one/multiple series, zero/empty/loading/error states. | Credits, message counts and tool activity are datasets, not separate chart families. Any new tracked metric requires data/requirements work. |
| 11 · Avatar, metric strip, empty state, activity heatmap and insights | Reuse Avatar + Empty State; add **Metric Group** from KPI primitives and **Activity Heatmap** as a candidate analytics grammar; reuse Key Value Row for insights. | Full profile/showcase layout, streak rules and lifetime-stat definitions are separate product decisions. The screenshot is not authorization to add a public profile product. |
| 12 · Used/available donut | Add **Donut Chart / Capacity Summary** sharing legend, units and tooltip conventions. Show total, used and remaining distinctly. | Use only for a meaningful part-of-whole relationship with known data. Unknown capacity is not zero; do not imply a measured quota that is only estimated. |
| 13 · Branded workspace startup loader | Add **Branded Loading Surface** using Diwan's existing mark, stage text and determinate/indeterminate progress, plus reduced-motion guidance. | Startup/connection is a screen state. Keep content loading on existing skeleton patterns; platform behavior and animation need implementation. |

Recommended order: appearance/accordion/KPI extensions and period controls; then shared chart scaffolding, bar/line/donut families and key/value/resource displays; then optional heatmap/metric grouping and the branded startup surface. Build these in the incumbent Diwan visual language, with EN/AR and Light/Dark parity.

Analytics acceptance must cover more than filled charts: single/multiple series, zero versus unknown versus empty, errors/loading, selected periods, tooltips/focus, label collisions, long Arabic labels, currency/units, and compact layouts. Introduce dedicated `chart/*` series tokens if needed; categorical chart colours must not change the meaning of task status colours. Complete reference dashboards remain screen compositions assembled from these library assets.


### Screenshot inventory implementation · 2026-10-29

Built **12 new public families / 168 variants**, plus 51 variants in Bar Chart, KPI Tile and Disclosure Row; Help Card gains optional properties without replacing its two masters. Comparable public total: **153 families / 1,135 variants or standalone components**. Internal `.Chart/Plot` adds 24 editable geometry variants outside that count.

Masters are on **Analytics & Appearance** (`135:14`), with Disclosure Row on Product Patterns and Help Card in Assistant & Setup. Bar Chart and KPI Tile moved to the new master page to make room for their expanded matrices; their set IDs and original component IDs are retained. **Analytics · Review** (`139:2363`) has 20 linked sheets across EN/AR × Light/Dark.

Delivered: Theme Option Card; Period Filter with optional previous/next navigation; Key Value Row with icon, unit, action and stacked/inline layouts; Resource Meter; Metric Group; Branded Loading Surface; Legend Item; Chart Tooltip; shared Chart Frame; Line Chart; Donut Chart; Activity Heatmap. The existing families now have optional Help icon/badge/metric, KPI density/delta/unit, and Disclosure chevrons/icons/grouping/focus/disabled.

Chart types have explicit outer `State` axes (Ready, Focus, Zero, Empty, Loading, Error, Unavailable) over shared nested scaffolding. This small wrapper matrix prevents currency defaults from appearing on capacity or activity states. Bar/Line support single and stacked/multiple series; geometry stays editable and time axes remain LTR. Numeric labels, tooltip values and plotted geometry must still be authored from the same fixture; Figma text properties are not a data engine.

See [the asset table, state contracts and evidence](design-evidence/DESIGN-ANALYTICS/README.md). Structural verification returned no problems, expected fonts, no image-filled nodes, preserved original IDs, valid chart/direction/data states, and exact 25% capacity at 360px. Six categorical series have at least 5.18:1 foreground-to-surface contrast in the tested modes; focus boundaries are 6.28:1 Light / 5.02:1 Dark. These numbers are design evidence, not runtime accessibility certification.

Full usage/profile/appearance pages remain screen compositions. This pass adds no CPU/RAM/IP telemetry, public profile, streak calculations, new tracked business metrics, dependencies or application behavior. No publishing, Figma Agent or AI generation was used. Broader visual redesign follows owner review of the live enhancements.

Final independent review repairs distinguish empty capacity from unknown measurements, localize Arabic period dates and add a contiguous three-row Accordion specimen in every mode. [Review closeout](design-evidence/DESIGN-ANALYTICS/review-closeout.md) records the failed-then-passing assertions and implementation limits.

Owner consistency follow-up: exposed chart bar tops use radius/xs (4px), theme previews radius/lg (12px), and card surfaces radius/xl (16px), with existing material/group and material/hairline tokens. Grouped rows retain flat joins within rounded containers. See the [consistency evidence](design-evidence/DESIGN-ANALYTICS/README.md#consistency-follow-up).

## Added on 11 November 2026 (PR #49 design work)

Counted by script in the library on 11 November 2026, in the same scope as above: **167 component sets with 1,526 variants, 4 standalone components, 97 icons, 99 brand marks.** Some of this is waiting for the owner to publish the library; [the design handoff](design/HANDOFF.md) says which.

New parts, on the library page *Parts · Settings, composer, library*:

| Part | Node | Variants | For |
|---|---|---|---|
| Settings Control Row | `332:42459` | 14 | A settings row with one control: none, toggle, select, button, value, mode, segmented |
| Checkbox | `332:42508` | 12 | Lists with several choices |
| Control Pill | `332:42533` | 4 | The composer's model, effort and place controls |
| Context Bar | `332:42554` | 4 | A labelled meter for the percentage of the context window in use, with an associated warning when supplied |
| Library Item | `332:42575` | 4 | A file tile, with *Show more* and *Favourite* |
| Theme Card | `337:42430` | 4 | The theme picker |
| Accent Swatch | `337:42439` | 2 | The accent picker |
| Sheet | `337:42470` | 2 | A panel with a title and a content slot |
| Settings Modal | `338:42660` | 2 | The Settings frame with a content slot |
| Composer With Controls | `338:42863` | 12 | The composer and its states |
| Slot | `337:42440` | 1 | The placeholder a Sheet or Settings Modal swaps |

Changed parts:

| Part | Node | Change |
|---|---|---|
| Terminal | `86:1064` | Every colour is a theme token; the font is Cascadia Code, standing in for CaskaydiaCove Nerd Font |
| Diff Line | `86:1006` | *Show thread* marks a line that has a thread |
| Banner | `78:968` | An *Icon* property, and wrapping text. Its default icon is the pause icon: set it on every use |
| Timeline Event | `85:1337` | Kinds *Failed* and *Cancelled* |
| Sidebar | `200:3667` | Collapsed: the window controls are centred in the rail |
| Icons | — | `Icon/Stop`, `Icon/Star` |

Themes: Red–green, Blue–yellow and High contrast, each light and dark, and six accents ([evidence](design-evidence/DIW-779/README.md)). These exist as Figma variables only; `packages/tokens` has Light and Dark (DIW-779).

Known gaps, each recorded where it was found:

- **Terminal has no text properties.** Its status line and its lines are edited as overrides on each instance. Decided on 11 November 2026: leave it. Adding a *Status* property would mean rebinding the layer under about a hundred customised instances for no change a reader of the screens would see.
- **Menus are built in place**, which is the library's own rule: the Menu part (`80:1365`) is an assembled example, and its description says to build a menu from Menu Items and hairline separators in a thick-glass container, radius 12. The menus drawn this week were checked against it on 11 November 2026: eight had a different corner radius and eight lacked the separator before a destructive item; both are corrected. This is not a gap.
- **The terminal panel's tab bar, the colour picker and the Library viewer** are local frames, not parts.
- **Activity Heatmap's empty text** assumes a period was chosen. The screens override it for a new installation; the part itself still has the period wording as its default.
- **Chart parts have sample shapes and no text properties.** Where a screen needs a chart of real data (Activity weekly and cumulative), it is drawn in place with theme colours and library text styles.
- Settings Modal and Sheet are not applied to the frames drawn before them.

## Desktop window and appearance parts (15–16 November 2026)

Added to the unpublished design system file while cleaning it for publication and drawing the desktop window ([specification](platform/desktop-window.md), [design handoff](design/HANDOFF.md#desktop-window-backdrop-and-appearance-controls-2026-11-16)). Nothing here is in code.

New parts:

| Part | Page | Node | Variants | For |
|---|---|---|---|---|
| Window Backdrop | App Shell | `599:4622` | 8 | Style Glow, Wallpaper, Image, Plain × Direction. The artwork behind every desktop window |
| Backdrop Card | Foundations · Themes & accents | `610:2193` | 18 | A choice in the background picker: Glow, Waves, Your image, Plain (each selected or not) and Browse, LTR and RTL |
| Window Controls | App Shell | `563:2954` | 2 | The one set of window controls, LTR and RTL. Used by Sidebar and by every example window |
| Tray Menu | App Shell | `563:3350` | 2 | The tray or menu-bar menu, LTR and RTL |

Changed parts:

| Part | Node | Change |
|---|---|---|
| Toolbar Search | `83:1026` | New `Display` (Icon and text, Icon only); 36 high (was 40); default placeholder "Search or ask…" / «ابحث أو اسأل…» |
| Pause Button | `83:1047` | New `Display`; icon 16 (was 14); gap 8 (was 6) |
| Ask Diwan Button | `83:1070` | New `Display`; 36 high (was 34). The part is named *Ask Ergonda Button* in the file |
| Sidebar | `200:3667` | Its window controls are now Window Controls instances |
| Theme Option Card | `137:1680` | Selected radio matches the Radio part: accent circle with a centred dot |
| Theme Card, Accent Swatch | `337:42430`, `337:42439` | Moved from *Parts* to *Foundations · Themes & accents* |
| Checkbox (with label) | `332:42508` | Renamed **Checkbox Field**; the bare control on Inputs & Controls keeps the name Checkbox |
| iOS and Android parts | — | Every iOS part is `iOS/…`; Android parts are `Android/…` (were `And/…`) |

Removed: the per-system *Window Title Bar* part and the Windows and Linux variants of Window Controls and Tray Menu, drawn on 14–15 November and rejected by the owner ([ADR-0020](adr/0020-one-desktop-window-on-every-os.md)).

New variables and styles: `glow/iris`, `glow/teal`, `glow/rose`, `backdrop/scrim`, sixteen `wallpaper/*` colours ([values](platform/desktop-window.md#tokens)); effect styles *Shadow/Accent*, *Shadow/Pressed*, *Glass/Bar*, *Blur/Ambient*, *Blur/Soft*.

Example frames (section `563:2919`, 20 windows): icon and text, icon only, wallpaper backdrop, sidebar collapsed and full screen, each in EN·Light, AR·Light, EN·Dark, AR·Dark. Appearance panel (section `610:2036`): the same four variants.

Known gaps, recorded as DIW-898:

- *Your image* shows a gradient placeholder: the Figma API used cannot place a picture. Its replace, remove and refused states are not drawn.
- No Slider part, so no dim or blur control; no picture icon in the icon set.
- Foundations · Icons, Tokens and Bilingual & RTL have a Light board only.
- About 60 colour-vision and high-contrast values are raw in the Color collection, with no primitives behind them. *Shadow/Accent* is fixed at the default accent.
- Parts that may overlap and were not merged: Theme Card and Theme Option Card; Colour Swatch and Accent Swatch; Settings Row and Settings Control Row; Composer and Composer With Controls; Language Switch and Locale Trigger.
- The eight guided-flow windows on the Flows page start their toolbar at x 304, not the documented 296.

## Shell panel parts (16 November 2026)

Added to the unpublished design system file for the notifications panel and the side workspace ([specification](platform/shell-panels.md), [design handoff](design/HANDOFF.md#shell-panels-notifications-and-the-side-workspace-2026-11-16)). Nothing here is in code.

New parts, all on App Shell:

| Part | Node | Variants | For |
|---|---|---|---|
| Toolbar Icon Button | `614:7164` | 12 | Kind Notifications, Side workspace, Sidebar × State Default, Active × Direction; boolean *Unread* for the count badge. 36 × 36, icon 16 |
| Workspace Tab | `614:7197` | 4 | Selected or not × Direction; label (EN, AR) and icon are properties. 28 high, icon 14 |
| Tool Tile | `614:7222` | 6 | State Default, Hover, Focus × Direction; label and icon are properties. 88 high, fills its row |
| Notifications Panel | `614:7711` | 4 | State Default, Empty × Direction. 400 × 884, resizable to 560 |
| Side Workspace | `615:8587` | 8 | View New tab, Browser, Terminal, Changes × Direction. 560 × 884; resizable; also used along the bottom, in full view and in its own window |
| Panel Resize Handle | `625:20154` | 6 | State Default, Hover, Dragging × Orientation Vertical, Horizontal |

New icons on Foundations · Icons: Expand `627:254`, Collapse `627:259`, New Window `627:264`, Panel Bottom `630:254`.

Changed parts:

| Part | Node | Change |
|---|---|---|
| Sidebar | `200:3667` | Its show and hide control is a Toolbar Icon Button (Kind=Sidebar). The eight guided-flow windows on Flows use the same. New `Level` (Workspace, Project): eight variants, Level × Mode × Direction; the project level has a back row, the project as switcher, and sections in groups ([project navigation](platform/project-navigation.md)) |
| Diff Line | `86:1006` | Code never wraps: one line, clipped. The Context variant is a fixed 22 high like Add and Del |
| Skeleton (Shape=Row) | — | Its bars shrink in a narrow container; their earlier widths are the maximum |
| Notifications Panel, Empty | `614:7711` | The Inbox count is hidden |

Project navigation adds eight windows to the same section (*Project sidebar*, expanded and collapsed), 88 in all.

Example frames (section `563:2919`, 60 more windows, 80 before the project windows), each in EN·Light, AR·Light, EN·Dark, AR·Dark: notifications open, all caught up, wide (560); side workspace on New tab, Browser, Terminal, Changes; with the sidebar collapsed; narrow (400) and wide (640) with the handle; along the bottom; full view; own window (960 × 720); full screen with each panel. Boards: *Shell panels · Light* `614:7129` and *Shell panels · Dark* `620:11852`.

Known gaps, recorded as DIW-910:

- The browser's loading, failed, certificate, refused and crashed states are not drawn. Its page is a skeleton placeholder.
- No confirmation for *Clear all*; no "no longer available" item; the too-narrow behaviour is not drawn.
- Toolbar Icon Button has no hover, pressed, focus or disabled look; Workspace Tab has no hover or focus; many tabs are not drawn.
- The five workspace views, Files, Editor, Database, Review and Runs are tiles with no view behind them.
- Along the bottom only the Terminal view is drawn.
- The notifications header still has the earlier open-externally button; the Assistant tab is not drawn at the resized widths.
- *Mark all read* (heading) and *Mark all as read* (menu) are two wordings of one action.
- The Mockups and Desktop App files still show the earlier sidebar toggle and the S06 rail.

## Final audit before publishing (16 November 2026)

A last pass over every page of the design system file ([design handoff](design/HANDOFF.md#final-audit-before-publishing-2026-11-16)). Nothing here is in code.

| Change | Where | Detail |
|---|---|---|
| Third-party marks follow the colour mode | Variable `brand/appearance` in the Color collection (Light or Dark per mode); all 544 `Brand/*` instances bind their `Appearance` to it | Before, 358 of 380 marks used the light version wherever they were, so a dark mark such as GitHub's disappeared on dark surfaces |
| Registry Item | `116:208` | The kind chip has an icon: Skill, Rule, Command from the icon set; MCP uses the MCP mark |
| Assistant Header | `87:1003` | The provider line shows the provider's mark (Quick and Deep) |
| Setup Wizard, step 4 | `467:1760` | Summary rows: the GitHub mark, a folder icon and an agent icon before each label; the Claude Code and Codex marks beside the agents |
| iOS/Live Activity | `93:1209` | The activity line shows the provider's mark |
| Notifications ⋯ menu | App Shell, both boards | *Archive all* and *Clear all* have icons, like the other two items |
| Icons | Foundations · Icons | New: Archive, Trash (with Expand, Collapse, New Window, Panel Bottom: 110 icons) |
| App Shell · Light | section `463:6191` | Resized to contain its board |

Audit results: no stray layer at page level, no overlapping section or board, no item outside its section, no broken instance, no part without a description, no duplicate part name, on any page.

Left as they are, on purpose:

- **Chart legends** (Legend Item, used by Bar Chart, Line Chart, Chart Frame, Chart Tooltip) name Claude and Codex with a colour key only. The key is what ties a label to its series; a mark there needs three swap properties on Legend Item (DIW-898).
- **Sentences** that mention a provider (notification titles and bodies, push notifications, the task card's handoff line) keep their severity or status icon; a mark inside prose is not added.
- **iOS/Dynamic Island** is too small for a second mark.
- 488 of the 498 third-party marks are not used by any part. They are the catalogue the product draws from, not dead layers.
- Eleven `Brand/*` paint styles and the *Blur/Soft* effect style are not applied to any layer; they are the brand palette as styles and are kept for publishing.

## App shells and shared names (17 November 2026)

Added to the design system file and **published** on 17 November 2026 ([specification](platform/app-shells.md), [design handoff](design/HANDOFF.md#app-shells-shared-names-and-the-file-conversion-2026-11-17), tasks DIW-932–941). Nothing here is in code. The specification describes each part; this table is where to find it.

| Part | Page | Node | Component key | Variants or properties |
|---|---|---|---|---|
| App Shell | App Shell | `690:28216` | `a0613c4e28675f742d8d6fae69b30bd945ea128b` | Sidebar (Expanded, Collapsed, None) × Direction (LTR, RTL) |
| Web Shell | App Shell | `696:31481` | `f84118148df6dab873dd8aa4e64d03594022d23a` | Breakpoint (1440, 1024, 768, 390) × Direction; text *Page title*, *Page title AR* |
| Setup Panel | Assistant & Setup | `696:30178` | `adfa0c9691408f0168b539c0a96f4af3f3e1e89e` | Direction; text *Progress*, *Privacy title*, *Privacy body* and their Arabic; six exposed So-far Item steps |
| Logo/Wordmark | Brand · Logo | `659:1010` | — | Language × Tone (Auto, Ink, Off-white, White) |
| Logo/Lockup | Brand · Logo | `28:38` | `0a7ffa2fbf0a8b38494041fcfb386956a5ed882e` | Language; rebuilt in place with the live wordmark |
| Logo/Platform | Brand · Logo | `660:1493` | `28a4e76d316c8c86c6f2575a07376cda6a550424` | Platform (Desktop, Web, iOS, iPadOS, Android) × Layout (Inline, Stacked) × Language |
| Assistant Character | Flows | `667:4574` | — | The default character (Robot v2 · Graphite, an instance from the character library) |
| Scan Viewfinder | iOS & iPadOS | `704:4746` | `06177724da54ffc5dc70a5bb887a8e12d24e1815` | One component, resizable; corners pinned |

Changed parts:

- **Sidebar** `200:3667`: boolean `Window controls` (default on), linked in all eight variants; off inside Web Shell.
- **Checklist Item** `87:1319`: `Show brand` now defaults to off. The ten *Connect GitHub* examples keep it on.
- **Assistant Avatar** `48:73` shows Assistant Character.
- **Assistant Header**: the title is bound to the assistant's name (was the product name), six variants.

Variables: collection **Brand** (`name/latin`, `name/arabic`, `assistant/latin`, `assistant/arabic`), read through the Language variables `brand/name`, `brand/name-latin`, `brand/name-arabic`, `assistant/name`, `assistant/name-latin`, `assistant/name-arabic`. These are text, not tokens: `packages/tokens` does not export them; code reads the name from the brand configuration (DIW-918) and the assistant's name from the character (DIW-933).

Gaps, each in DIW-940: the Web Shell's toolbar at 768 and 390 uses Glass Icon Button; there are no App Shell variants for the project level of the sidebar; the character art lives in another library.

### Added on 18 November 2026

Published with the fourth library update of 18 November 2026. Keys and exact property keys for every row: [part catalogues](design-evidence/APP-SHELLS/README.md).

| Part | Page | Node | What it is |
|---|---|---|---|
| iPhone Shell | iOS & iPadOS | `731:6398` | Device (402, 375) × Nav × Bottom × Direction; content slot |
| iPad Shell | iOS & iPadOS | `732:10771` | Size × Sidebar (Expanded, Collapsed, None) × Direction; content slot |
| Scroll Edge | iOS & iPadOS | `727:4751` | The fade at a scroll edge, on every platform |
| Modal Shell | Feedback & Overlays | `733:1935` | Nine sizes × Direction; eyebrow, footer actions, scrim; content slot |
| Side Sheet Shell | Feedback & Overlays | `734:1809` | 600, 640 × Direction; content slot |
| Side Panel Shell | Feedback & Overlays | `734:2231` | Assistant, Inbox × Docked, Full page × Direction; content slot |
| Auth Card | Cards | `737:10425` | Sign-in card; optional icon tile; title with the bound product name |
| Icon Tile | Cards | `737:10414` | 48, 32 × Accent, Warning, Neutral, Success |
| Command Palette | App Shell | `742:29346` | Results, Empty, No results, Task key × Direction; rows and groups can be hidden |
| Cover | Cover | `744:207` | One cover for every file; optional status chip |
| Charts | Analytics & Appearance | — | Chart Frame, Bar, Line, Donut, Heatmap rebuilt to take real data; Chart Bar, Chart Point, Chart Axis Label parts |

Also new: Group Card, Divider, Digest Card, Diff Container, Table Cell, Table Row Generic, Table Header Row, Colour Picker, Colour Row, Inline Field, Filter Row, Wizard Steps Rail, Day Popover, Keyboard Hint Row, Menu Separator, and the small iOS parts (section title, page title, menu, compact row, lock-screen clock, system prompt, app icon, push-to-talk, iPad step card, task detail and assistant panel).

Extended, keys kept: Menu (1–9 items), Section Header (title style), Settings Modal (content slot, Terminal section, Back), Approval Card (narrow layout), Approval Card Compact (stacked), Task Card (per-tag switches), Column Header (`Show count`), Column Rail (status dot), Locale Row (info line, progress, actions, delete, radio), Progress (5% steps), Code Block (Arabic), Error State (library button), Setup Panel (four rows), every button set (height locked).

Tokens: `overlay/scrim`, `overlay/scrim-subtle`, `bg/system-dark`, `text/on-dark`, `text/on-dark-secondary`, `material/on-dark-fill-subtle`, `border/on-dark`, `material/glass-dark`, `bg/neutral-subtle`, `text/running`, `material/hardware`, fixed tokens for the window buttons and the logo petals. Styles: `Wordmark/Latin`, `Wordmark/Arabic`, `iOS/Clock`, `Cover/*`, effects `Glass/Notch` and `Glow/Push To Talk`.

