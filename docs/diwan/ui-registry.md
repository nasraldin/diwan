# Workspace and UI registry

[ADR-0047](../adr/0047-workspace.md) · [Shared catalogue](registries.md) · [Features](ui-operations.md)

Project these 48 views from existing client state, package manifests, extension descriptors, command catalogue, policy, resource reservations and evidence records. Keep stable scoped IDs, owner, revision, validity, visibility and dependency references. Reuse existing command and permission authorities. No table, daemon or duplicate data subscription per view.

## Workspace

| ID | View | Acceptance check |
|---|---|---|
| UI-01 | Workspace Style | Resolve one immutable ID across languages. |
| UI-02 | Workspace Instance | Keep separate project and membership context. |
| UI-03 | Workspace Preference | Retain explicit selection across upgrades. |
| UI-04 | Workspace Profile | Separate device choices from installation presets. |
| UI-05 | Workspace Revision | Reject stale base and preserve the last healthy revision. |
| UI-06 | Workspace Template | Fork without mutating built-ins. |

## Layout

| ID | View | Acceptance check |
|---|---|---|
| UI-07 | Layout Definition | Validate a complete bounded tree. |
| UI-08 | Layout Primitive | Map each of sixteen primitives to supported renderers. |
| UI-09 | Layout Constraint | Reject impossible minimum and maximum sizes. |
| UI-10 | Layout Breakpoint | Switch to an accessible narrow variant. |
| UI-11 | Layout Preset | Apply arrangement without changing authority. |
| UI-12 | Layout Migration | Keep the source intact on failure. |

## Components

| ID | View | Acceptance check |
|---|---|---|
| UI-13 | Component | Declare stable typed inputs and actions. |
| UI-14 | Component Variant | Preserve command semantics when appearance changes. |
| UI-15 | Component Contract | Verify all required loading and error fixtures. |
| UI-16 | Component State | Keep unsaved content outside disposable views. |
| UI-17 | Component Dependency | Reject missing required dependencies before activation. |
| UI-18 | Component Lifecycle | Release subscriptions on disposal. |

## Widgets

| ID | View | Acceptance check |
|---|---|---|
| UI-19 | Widget | Verify descriptor version before creation. |
| UI-20 | Widget Instance | Scope state to project and window. |
| UI-21 | Widget Data Source | Share only compatible authorized projections. |
| UI-22 | Widget Action | Recheck permission at the effect boundary. |
| UI-23 | Widget Permission | Deny ambient credentials and unrequested access. |
| UI-24 | Widget Resource Budget | Contain an over-budget instance without halting runs. |

## Design system

| ID | View | Acceptance check |
|---|---|---|
| UI-25 | Design Token | Reject alias cycles and type mismatches. |
| UI-26 | Theme | Preserve layout and current selection on switch. |
| UI-27 | Color Palette | Check readable foreground and background pairs. |
| UI-28 | Typography | Verify Arabic shaping and technical spans. |
| UI-29 | Icon Set | Resolve local assets with accessible names. |
| UI-30 | Motion Policy | Honor reduced motion independently of style. |

## Navigation

| ID | View | Acceptance check |
|---|---|---|
| UI-31 | Route | Preserve typed destinations during layout replacement. |
| UI-32 | Navigation Model | Keep required actions reachable. |
| UI-33 | Command | Preserve canonical payload and outcome across shells. |
| UI-34 | Keyboard Shortcut | Reject conflicts with emergency recovery. |
| UI-35 | Context Menu | Respect action availability in every variant. |
| UI-36 | Focus Policy | Announce a visible equivalent when a panel disappears. |

## Rendering

| ID | View | Acceptance check |
|---|---|---|
| UI-37 | Renderer | Qualify platform-specific interaction and parity. |
| UI-38 | Render Plan | Bind compiled plan to digest and host capabilities. |
| UI-39 | Render Cache | Bound retained bytes and invalidate incompatible entries. |
| UI-40 | Window | Close without terminating independent tasks. |
| UI-41 | Display | Restore safely after scale or monitor changes. |
| UI-42 | Rendering Capability | Explain unsupported features and fallbacks. |

## Governance

| ID | View | Acceptance check |
|---|---|---|
| UI-43 | UI Validation | Reject executable fields and reserved regions. |
| UI-44 | UI Package | Verify content, origin and distribution signature. |
| UI-45 | UI Compatibility | Pin dependency range and test rollback. |
| UI-46 | UI Performance | Track latency, retained memory and observer overhead. |
| UI-47 | UI Recovery | Escape a startup loop without custom assets. |
| UI-48 | UI Benchmark | Record workload, environment and raw results. |
