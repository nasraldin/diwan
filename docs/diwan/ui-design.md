# Design system and layout composition

[ADR-0047](../adr/0047-workspace.md) · [Styles](workspaces.md) · [Playground](visuals/README.md#try-the-workspace-examples)

## Platform contract

Use Rust for the domain, shared client core and layout engine. Keep semantic view types and versioned JSON contracts renderer-neutral. Map them to GPUI on macOS, Windows and Linux, React with TypeScript on web, SwiftUI on iOS and Kotlin with Jetpack Compose on Android. Use Zustand for local web UI state where useful. Read domain data from scoped projections over the existing command, query and event interfaces. Keep portable preferences in managed SQLite on native clients and negotiate supported web storage. Compare compute-heavy Rust layout or processing via WebAssembly with native web implementations on cold load, bundle size, memory and interaction latency before adoption. A simple page must not require a large auxiliary runtime.

![Replaceable presentation layers](visuals/ui-layers.svg)

## Eight customization levels

| Level | What changes | Boundary |
|---|---|---|
| Design Tokens | Color, type, spacing and corners | Typed values |
| Themes | Light, dark and high contrast | Semantic mapping |
| Component Variants | Buttons, tables and cards | Approved variants |
| Widgets | Functional surfaces | Versioned data and action contract |
| Layouts | Arrangement and sizing | Bounded primitives |
| Navigation | Routes, launchers and shortcuts | Host-reserved actions remain reachable |
| Workspace Styles | Shell, hierarchy and visual language | Installable revision |
| Custom Clients | Independent experience | Versioned Diwan API with unchanged authority |

## Token resolution

```mermaid
flowchart TD
  A[Foundation values] --> B[Semantic roles]
  B --> C[Component tokens]
  C --> D[Component variants]
  D --> E[Workspace style]
  F[Personal choices] --> E
  E --> G[Validate accessibility and protected regions]
  G --> H{Supported?}
  H -->|Yes| I[Platform renderer]
  H -->|No| J[Explain conflict and retain safe values]
```

| Category | Resolution and checks |
|---|---|
| Color | Map surfaces, foregrounds and accent to readable pairs |
| Typography | Font fallback, weight, line height and Arabic shaping |
| Spacing | Logical padding, margin and gap |
| Radius | Bound curvature to available size |
| Elevation | Keep shadows within permitted layers |
| Borders | Preserve distinguishable separators |
| Motion | Honor reduced motion and bound animation time |
| Density | Compact through comfortable with usable targets |
| Icons | Scalable local symbols with accessible names |
| Opacity | Check contrast after compositing |
| Focus | Visible ring and predictable order |
| Syntax | Preserve distinctions under both themes |
| Chart | Add labels or patterns beyond hue |
| Terminal | Validate foreground, background and selection |
| Status | Pair success, warning and error with text or symbols |

Keep style, theme, palette, typography, density, language, direction, scale, motion and accessibility independent. Resolve typed aliases with cycle checks. Export and share token sets independently. Invalidate affected paint, metrics or layout dependencies only. Changing an accent must not reopen a terminal or invalidate domain queries.

## Sixteen layout primitives

| Primitive | Semantics |
|---|---|
| Row | Logical inline arrangement |
| Column | Block arrangement |
| Grid | Explicit tracks and bounded gaps |
| Split | Adjustable positive weights with minimum and maximum sizes |
| Stack | Ordered children and declared stacking context |
| Tabs | One active page per group with retained state references |
| Dock | Anchored panels with reversible moves |
| Rail | Compact primary navigation |
| Drawer | Temporary side panel with focus return |
| Accordion | Keyboard-operated collapsible regions |
| Canvas | Bounded free placement with accessible linear alternative |
| Flow | Wrapping layout |
| Overlay | Temporary content below trusted host surfaces |
| Floating Panel | Movable, constrained and keyboard recoverable |
| Virtual List | Visible rows and bounded overscan |
| Virtual Grid | Windowed rows and columns with stable identities |

The visual builder supports dragging, resizing, snap, auto layout, breakpoints, pinning, collapse, multiple tab groups and detaching. Give every edit a keyboard equivalent. Store reversible edits and named revision history. Solve logical constraints against actual viewport, scale and safe insets. On shortage collapse optional panels, expose their actions in a drawer or launcher and announce the new focus. Reject unsatisfiable required content. Never silently hide approvals.

## Responsive parity

![One agent directory on three devices](visuals/ui-devices.svg)

| Surface | Desktop | Tablet | Mobile |
|---|---|---|---|
| Navigation | Sidebar or tabs | Collapsible rail | Bottom navigation |
| Agent directory | Table | Cards or table | Compact cards |
| Project details | Split | Adaptive split | Full screen |
| Inspector | Side panel | Drawer | Sheet |
| Commands | Keyboard launcher | Search overlay | Search |
| Rearrangement | Pointer and keyboard | Touch and pen | Touch with accessible alternatives |
| Context actions | Secondary click | Long press | Long press |

Ship size-specific variants inside one package. A mobile variant can prioritize approvals and conversations. Use an accessible generic view or compatible built-in when no variant fits. Keep command identity, availability, authorization and outcomes equivalent wherever supported. Explain unsupported host capabilities.

Apply [language rules](../21-languages-and-text.md) during live switching. Mirror logical geometry, preserve independent paragraph direction and isolate technical spans. In an Arabic Atlas message keep `src/engine/synchronization.rs`, `cargo test --workspace`, logs and terminal output LTR. Localize dates and numbers without changing literal commands. Test shaping, screen readers, visible focus, keyboard traversal, high contrast, non-color indicators, reduced motion, large type and retained input composition.
