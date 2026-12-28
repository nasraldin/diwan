# A replaceable interface for every member

[Diwan](README.md) · FR-125 · Product requirement and proposed contract

Two people watching the same run can use completely different navigation, density, panel structure and visual language. One asks their agent to put approvals in a narrow right column and replace the project tree with a keyboard launcher. Nobody else's layout changes. The run, selection, drafts and approvals survive the switch.

## Independent layers

```mermaid
flowchart TB
    Authority["Project authority"] --> Store["Shared client projections"]
    Store --> Views["Semantic views and actions"]
    Views --> Host["Trusted presentation host"]
    Catalog["Style registry"] --> Host
    Agent["Agent proposal"] --> Preview["Isolated preview and validation"]
    Preview --> Catalog
    Host --> Native["GPUI renderer"]
    Host --> Web["Web renderer"]
```

- Domain modules own IDs, validation, state transitions, action availability and events. No GPUI, React, style names or panel coordinates in their public types.
- The client core owns routes, selected entities, subscription lifetimes, drafts, scroll anchors, editor buffers, undo and terminal session references. Renderers borrow bounded projections. Switching a layout cannot start another run, spawn a shell or replay a command.
- Semantic views declare typed inputs, states, commands, localization keys, accessibility roles, region constraints and test fixtures. A plugin registers a capability and view once. Unfamiliar views get a generic accessible host region.
- A style replaces the shell, navigation model, composition, component variants, typography, motion, tokens, information hierarchy and shortcuts. Each renderer maps the same contract to native controls. Light/dark, language, direction, scale and reduced motion remain independent choices.
- The trusted host owns the real identity, project and machine indicators, emergency stop, authorization dialogs, exact action details, accessibility fallback and safe reset. No style can cover, spoof or intercept them. User-controlled extensions never receive tokens, a database connection, arbitrary shell access or private prompts.

## Four initial directions

Adapt the multi-layout approach used in Marsa. These working names describe behavior. Create original Diwan layouts. No old desktop frame, Figma library or screenshot is a target template.

| Working name | Primary structure | Example use |
|---|---|---|
| Lagoon | Quiet focus view, compact icon rail, one task and a collapsible summary | Follow one long conversation |
| Studio | Dense project tree, document tabs, resizable editor and terminal splits | Implement and compare patches |
| Tide | Horizontal project navigation, swimlanes, project accents with text labels | Coordinate several teams and dependencies |
| Harbor | Persistent navigation, filters, project health and contextual detail | Supervise blocked work and approvals |

Expose all four in onboarding and Settings → Appearance → Workspace style. Show previews with the user's language, scale and theme. Persist a preferred style per user with optional project override and device-specific geometry. Derive the active choice from safe mode, temporary preview, explicit user/project/device preference, user default, workspace suggestion and built-in fallback in that order. Never let a workspace suggestion overwrite a personal choice. Sync portable preferences by revision. Resolve conflicting edits with a diff or fork. Clamp invalid geometry when displays change.

Task lists support tables, grouped projects, cards and workflow graphs without duplicating queries. Keep search, filters, focus, collapsed groups and selection keyed by entity IDs. A compact list is a table density. Restore hidden selections through the command palette. Map a disappearing panel to a visible equivalent and announce focus changes.

## Agent-authored style example

Proposed declarative data, deliberately free of executable code. The host resolves known modules and supplies protected controls outside the layout.

```json
{
  "schema": 1,
  "id": "personal.review-desk",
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
  "fallback": "builtin.harbor"
}
```

1. The user describes a redesign. Give the agent the permitted view catalogue, viewport constraints and a sanitized manifest. Layout generation requires no access to task content.
2. Fork the current revision. Validate schema, origin, compatibility, unique IDs, bounded node count and depth, total weights, allowed views, shortcut conflicts, contrast, resource quotas and accessible paths to all required actions. Reject executable fields, remote resources, unknown commands and reserved regions.
3. Render locally with synthetic fixtures and no effects. Preview the structural diff in English and Arabic, both themes, small windows and large type. Detect clipping, focus traps, missing commands and performance regressions. Keep preview private.
4. Apply under explicit user consent or narrowly delegated personal styling authority. Check the base revision again, persist atomically and swap the view tree. Record author, revision, scope and outcome. Publishing to a team requires a separate permission and review. Each recipient opts in.
5. Dispose old subscriptions and GPU resources after first successful frame. On failure restore the last known good version. On startup crash loop load a built-in safe shell before custom code. Provide keyboard reset, export, import, rollback and uninstall. Migrate preferences on version changes and preserve the original on error.

A genuinely new widget or renderer goes through the reviewed extension path with a versioned interface, isolation and compatibility tests. A layout cannot install native binaries. Product modules can be replaced behind typed contracts with migration and rollback. Runtime authorization never changes as a side effect of visual customization.

## Conformance suite

Run the same create, assign, pause, approve, reject, switch provider, review, recover and cancel flows in every style. Compare command IDs, payloads and server outcomes. Verify keyboard and screen reader access, Arabic mixed with LTR code and logs, visible focus, localization, light and dark, reduced motion and missing extensions. Capture 4 styles × 2 languages × 2 themes × 3 desktop systems per core state. Register a fifth style without changing core code, remove it during a live run and confirm fallback. Switch 100 times while streaming and check selection, unsaved drafts, event cursors, subscription counts, GPU memory and worker counts. See [budgets](performance.md).
