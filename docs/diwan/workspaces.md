# A replaceable interface for every member

[Workflow automation](workflow-authoring.md) · Compile reviewed workflows into one typed plan.

[Interaction Engine](interaction-operations.md) · Review learned workflows and preserve scoped session views.

[Infrastructure operations](infrastructure-operations.md) · Use one scoped projection across layouts.

[Project delivery](devops-operations.md) · Use one scoped deployment projection across styles.

[Quality target](quality-operations.md) · Apply six quality profiles subject to evidence floors and authority.

[Environment target](environment-operations.md) · Keep the six environment profiles independent of layout and viewing.

[Project target](projects.md) · Keep task state independent of views and reserve eligible work transactionally.

[Session target](session-operations.md) · Use the Session Center across styles and keep Balanced independent of installation.

[ADR-0047](../adr/0047-workspace.md) · [Design system](ui-design.md) · [Agent packages](ui-packages.md) · [Live switching](ui-runtime.md) · [12 features](ui-operations.md) · [48 UI views](ui-registry.md) · [Benchmark](ui-benchmarks.md) · [Workspace lab](visuals/README.md#try-the-workspace-examples)

[Identity target](../diwan/identity-operations.md) · Isolate context per window and reject stale responses.

[Reliability target](../diwan/self-healing.md) · Protect state, preserve unrelated work and verify progress before closing a recovery.

[Communication target](../diwan/network-streams.md) · Commit only contiguous authorized deltas and keep control responsive under bulk load.

[Extension contract](skills.md) · Generated widgets require isolated tests and owner approval before activation.

[Bounded previews and immutable conversation branches](storage.md) · ADR-0039

[Resource contract](resource-lifecycle.md) · All styles share bounded subscriptions, visible rows and teardown rules, including agent-built layouts.

**[Security target](../diwan/data-trust.md#extensions-and-protected-views).** The trusted host controls confirmation, warnings and emergency stop even if an installed style fails.

**[Supervision target](../diwan/continuity.md).** Marsad presents project oversight. Preserve equivalent controls and pending acknowledgment states in every style.

[Diwan](README.md) · FR-125 and FR-344–363 · Accepted target · DIW-1026

Two people watching the same run can use completely different navigation, density, panel structure and visual language. One asks their agent to put approvals in a narrow right column and replace the project tree with a keyboard launcher. Nobody else's layout changes. The run, selection, drafts and approvals survive the switch.

## Independent layers

```mermaid
flowchart TB
    Authority["Project authority"] --> Store["Shared client projections"]
    Store --> Views["Semantic views and actions"]
    Views --> Host["Trusted presentation host"]
    Catalog["Style registry"] --> Host
    Agent["Agent proposal"] --> Preview["Isolated preview and validation"]
    Preview --> Install["User installs a revision"]
    Install --> Catalog
    Host --> Native["GPUI renderer"]
    Host --> Web["Web renderer"]
    Host --> Mobile["Mobile renderers"]
```

- Domain modules own IDs, validation, state transitions, action availability and events. No GPUI, React, style names or panel coordinates in their public types.
- The client core owns routes, selected entities, subscription lifetimes, drafts, scroll anchors, editor buffers, undo and terminal session references. Renderers borrow bounded projections. Switching a layout cannot start another run, spawn a shell or replay a command.
- Semantic views declare typed inputs, states, commands, localization keys, accessibility roles, region constraints and test fixtures. A plugin registers a capability and view once. Unfamiliar views get a generic accessible host region. Block activation if any required action remains unreachable.
- A style replaces the shell, navigation model, composition, component variants, typography, motion, tokens, information hierarchy and shortcuts. Each renderer maps the same contract to native controls. Light/dark, language, direction, scale and reduced motion remain independent choices.
- The trusted host owns the real identity, project and machine indicators, emergency stop, authorization dialogs, exact action details, accessibility fallback and safe reset. No style can cover, spoof or intercept them. User-controlled extensions never receive tokens, a database connection, arbitrary shell access or private prompts.

## Built-in workspace styles

![Majlis, Rukn, Studio and Marsad show the same project in different ways.](visuals/styles.svg)

**Illustration** · Majlis, Rukn, Studio and Marsad show the same project in different ways.

**Approved for Diwan on 28 December 2026.** These names and the default settle the naming proposal in [ADR-0033](../adr/0033-diwan.md). The identifiers and installation flow below are adopted in ADR-0047. Use original Diwan layouts.

| English | العربية | Stable ID | Use |
|---|---|---|---|
| **Majlis** | **مجلس** | `builtin.majlis` | Default team workspace with horizontal project navigation, swimlanes and dependencies |
| Rukn | ركن | `builtin.rukn` | Focus on one task or conversation with a compact rail and collapsible summary |
| Studio | استديو | `builtin.studio` | Build and compare changes in a project tree, tabs, editor splits and terminals |
| Marsad | مرصد | `builtin.marsad` | Supervise work with persistent navigation, filters, project health and approvals |

Preselect Majlis on first use independently of [installation presets](setup.md). Changing the active preset must not reset a style, draft or layout. Never reset an existing preference on upgrade. Onboarding, Settings → Appearance → Workspace style and the quick switcher read one registry. Localize labels and keep selection by stable ID across language changes. Theme, scale and geometry are independent. Resolve the active style in order of safe mode, temporary preview, project override, device preference, personal default, then Majlis. Prefer organization-specific personal values within each level. [Workflow routing](ui-operations.md#effective-selection) is temporary and off by default. Suggestions never change preferences. Sync portable preferences by revision, resolve conflicts by diff or fork and clamp geometry after display changes.

## Install a style from an agent

Compare [Saha](ui-packages.md) with Review Desk. Here a member asks for a review workspace with the diff in the middle and pending approvals beside it. The agent returns a named **Review Desk** draft in the conversation. The user never needs to copy files into the application.

1. **Preview** shows a private, reversible rendering. Allow rename, request changes, cancel or install. A draft is absent from the installed list.
2. **Install** validates the selected revision, saves the manifest in the user's library and registers its ID atomically. **Install and use** also selects it after a successful render. Installing alone preserves the current layout.
3. **Choose** the new entry next to Majlis, Rukn, Studio and Marsad. Mark its origin as personal or shared. The same selector supports search, live switching and making it the personal default. Refresh open selectors without restarting or rebuilding Diwan. Persist across restarts.
4. **Manage** from the style menu. Edit with an agent, rename, duplicate, update, export, import, roll back, disable or remove a custom entry. Fork built-ins instead of overwriting them. Keep personal styles private until intentionally shared. Recipients install their own copy.
5. **Recover** by restoring the previous working revision when an update fails. If an active style is removed, clear dangling preferences and use Majlis without ending a run. Missing packages on another device show an unavailable entry and offer installation. A synced preference cannot install code.

Reserve the built-in namespace. Key entries by owner and immutable ID. Reinstalling identical content is a no-op. Resolve a conflicting name by asking for another label, never overwriting a style. Require a matching base revision to update. An invalid, incompatible or interrupted install leaves the catalogue and current selection unchanged. Keep the trusted reset shell accessible without custom assets.

Task lists support tables, grouped projects, cards and workflow graphs without duplicating queries. Keep search, filters, focus, collapsed groups and selection keyed by entity IDs. A compact list is a table density. Restore hidden selections through the command palette. Map a disappearing panel to a visible equivalent and announce focus changes.

## Agent-authored style example

Illustrative declarative data, deliberately free of executable code. The host resolves known modules and supplies protected controls outside the layout.

```json
{
  "schema": 1,
  "id": "personal.review-desk",
  "displayName": {"en": "Review Desk", "ar": "مكتب المراجعة"},
  "revision": 3,
  "baseRevision": 2,
  "scope": "user",
  "hostApi": 1,
  "navigation": "command-palette",
  "root": {
    "kind": "split",
    "axis": "horizontal",
    "weights": [2, 5, 2],
    "children": [
      {"kind": "view", "id": "tasks.filtered"},
      {"kind": "tabs", "views": ["review.diff", "run.timeline", "run.terminal"]},
      {"kind": "view", "id": "approvals.queue"}
    ]
  },
  "tokens": {"density": "compact", "accent": "sea"},
  "fallback": "builtin.majlis"
}
```

1. The user describes a redesign. Give the agent the permitted view catalogue, viewport constraints and a sanitized manifest. Layout generation requires no access to task content.
2. Create a new draft or fork the current revision. Validate schema, origin, compatibility, unique IDs, bounded node count and depth, total weights, allowed views, shortcut conflicts, contrast, resource quotas and accessible paths to all required actions. Reject executable fields, remote resources, unknown commands and reserved regions.
3. Render locally with synthetic fixtures and no effects. Preview the structural diff in English and Arabic, both themes, small windows and large type. Detect clipping, focus traps, missing commands and performance regressions. Keep preview private.
4. Apply under explicit user consent or narrowly delegated personal styling authority. Check the base revision again, persist atomically and swap the view tree. Record author, revision, scope and outcome. Publishing to a team requires a separate permission and review. Each recipient opts in.
5. Dispose old subscriptions and GPU resources after first successful frame. On failure restore the last known good version. On startup crash loop load a built-in safe shell before custom code. Provide keyboard reset, export, import, rollback and uninstall. Migrate preferences on version changes and preserve the original on error.

A genuinely new widget or renderer goes through the reviewed extension path with a versioned interface, isolation and compatibility tests. A layout cannot install native binaries. Product modules can be replaced behind typed contracts with migration and rollback. Runtime authorization never changes as a side effect of visual customization.

## Conformance suite

Run the same create, assign, pause, approve, reject, switch provider, review, recover and cancel flows in every style. Compare command IDs, payloads and server outcomes. Verify keyboard and screen reader access, Arabic mixed with LTR code and logs, visible focus, localization, light and dark, reduced motion and missing extensions. Capture 4 styles × 2 languages × 2 themes × 3 desktop systems per core state. Start a fresh profile in Majlis. Preview and cancel a draft, then install Review Desk twice. Expect five entries, one custom ID and no activation until selected. Set it as default, restart, switch language and verify selection. Reject a broken update and a reserved ID. Remove the active style during a live run and verify Majlis, four remaining entries and uninterrupted output. Switch 100 times while streaming and check selection, unsaved drafts, event cursors, subscription counts, GPU memory and worker counts. See [budgets](performance.md).
