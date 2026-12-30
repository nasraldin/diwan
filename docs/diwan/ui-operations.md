# Workspace operations, scenes and routing

[Workflow automation](workflow-operations.md) · Use a scoped, virtualized Workflow Center.

[Interaction Engine](interaction-operations.md) · Review learned workflows and preserve scoped session views.

[Infrastructure operations](infrastructure-operations.md) · Use one scoped projection across layouts.

[Project delivery](devops-operations.md) · Use one scoped deployment projection across styles.

[Quality target](quality-operations.md) · Apply six quality profiles subject to evidence floors and authority.

[Environment target](environment-operations.md) · Keep the six environment profiles independent of layout and viewing.

[Project target](projects.md) · Keep task state independent of views and reserve eligible work transactionally.

[ADR-0047](../adr/0047-workspace.md) · [Workspace lab](visuals/README.md#try-the-workspace-examples) · [Registry](ui-registry.md)

## Twelve features

| ID | Feature | Acceptance exercise |
|---|---|---|
| UI-X1 | AI Workspace Designer | Generate Saha with sanitized descriptors and no private task content. |
| UI-X2 | Visual Workspace Builder | Resize, detach, reorder, undo and redo with keyboard and pointer. |
| UI-X3 | Live Workspace Switching | Switch while streaming without losing drafts, selection or terminal references. |
| UI-X4 | Workspace Time Machine | Compare immutable revisions, reject stale updates and roll back a bad revision. |
| UI-X5 | Widget Studio | Preview fixtures, unavailable data and resource limits without effects. |
| UI-X6 | Design System Playground | Change tokens independently and reject unreadable combinations. |
| UI-X7 | UI Performance Inspector | Attribute a regression, propose a diff and compare matched before/after evidence. |
| UI-X8 | Smart Adaptive Layout | Adapt desktop, pen and phone variants without hiding mandatory actions. |
| UI-X9 | Workspace Marketplace | Review origin, permission changes and compatibility. Require recipient opt-in. |
| UI-X10 | Workspace Recovery Center | Escape a startup crash loop without loading failing assets. |
| UI-X11 | Workflow-Specific Workspaces | Enable explicit routing rules without interrupting editing or confirmation. |
| UI-X12 | Workspace Scenes | Restore Morning Review across displays and safely remap a missing monitor. |

## Effective selection

![Preference resolution](visuals/ui-preferences.svg)

Resolve safe mode, temporary preview, project override, device preference, personal default, then built-in Majlis. At each saved preference level prefer the current organization's personal value over the corresponding general one. Never cross membership boundaries. An installation preset, role change, language switch or upgrade cannot silently replace a preference.

Workflow routing starts **off**. Use only enabled personal rules and a valid installed revision. A route is a temporary choice for an eligible window. Safe mode, manual preview and explicit manual selection take precedence. Give a visible reason, cancel and pin options. Defer during typing, composition, dragging, unsaved transitions and sensitive approvals. Re-evaluate the latest activity after the interruption. Repeated events must not cause oscillation or recursive switching. Resolve conflicting rules by explicit user order and surface ambiguities.

| Activity or context | Example style | Priority content |
|---|---|---|
| Coding or Marsa | Studio | Editor, terminal and explorer |
| Planning or Posta | Majlis | Tasks, team and dependencies |
| Monitoring | Marsad | Health, approvals and costs |
| Long conversation | Rukn | Chat and compact context |
| Code review | Saha if installed | Diff, tests and reviews |
| Tablet | User-selected adaptive variant | Touch and pen |

```mermaid
flowchart TD
  A[Activity change] --> B{Routing enabled and eligible?}
  B -->|No| C[Keep current style]
  B -->|Yes| D{Protected interaction or pin?}
  D -->|Yes| E[Defer or cancel]
  D -->|No| F{Installed compatible revision?}
  F -->|No| G[Offer installation without mutation]
  F -->|Yes| H[Stage reversible switch]
  H --> I{Confirmed?}
  I -->|Yes| J[Remember temporary choice]
  I -->|No| C
```

## Windows and scenes

![Multi-monitor workspace](visuals/ui-scene.svg)

A scene saves a set of window roles, style IDs, scoped route references, panel groups, relative geometry and display preferences. **Morning Review** opens Marsad for permitted projects, Rukn for the Supervisor summary and an approvals queue. Opening a scene cannot approve, submit a prompt, start a terminal or trigger execution. Show unavailable windows with reasons and retain the prior working scene for undo. Reopening the same scene reuses matching windows.

Support multiple windows per project, separate organizations, detachable terminals and moving panels between compatible windows. Recheck target scope and reject cross-organization state moves. Keep independent focus, navigation and drafts where appropriate. Reuse subscriptions only within the same trust boundary. Closing a window releases local references without cancelling authorized background work. Verify five windows share the eligible Core.

Restore across DPI changes, unplugged displays, sleep and wake. Clamp to visible safe bounds, consolidate detached panels as tabs and offer restoration on reconnect. Sync portable references, tokens, themes, layout definitions and permitted widget preferences by revision. Sync shortcuts only where supported. Keep exact coordinates, monitor arrangement and GPU settings local. Resolve conflicts by diff or fork, preserve originals on migration failure and revalidate grants. A missing package is an unavailable entry. Never install executable extensions from preference sync.

## Target CLI

Proposed commands. See [current CLI](../user-guide/README.md#command-line) for beta availability.

```text
diwan ui safe-mode
diwan ui reset
diwan ui doctor
diwan ui styles list
diwan ui styles use builtin.majlis
diwan ui styles install saha.diwan-ui
diwan ui styles validate saha.diwan-ui
diwan ui styles rollback personal.saha
diwan ui styles disable personal.saha
diwan ui widgets list
diwan ui performance
```

Apply the host's current scope and validation on every surface. Preview reset impact and confirm destructive preference changes. A performance suggestion such as reducing graph detail must include a reversible preview and measured evidence before claiming improvement.
