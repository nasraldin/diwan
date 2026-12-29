# ADR-0047 · Workspace, UI architecture, design system and customization

Accepted target · 2026-12-30 · DIW-1016 · FR-344–363 · Delivery proposed under DIW-1026

A user should be able to ask an agent for a new workspace, install it alongside Majlis, Rukn, Studio and Marsad, then switch during a live run. A layout change must preserve edits, event order, security controls and the session. The current beta's history processing already illustrates why merely replacing the renderer would be insufficient.

## Decision

Keep [semantic views and actions](../diwan/workspaces.md) independent from the shell. Use a Rust shared client core and [declarative layout engine](../diwan/ui-design.md). Validate [inert packages](../diwan/ui-packages.md), compile cached render plans and [switch at a frame boundary](../diwan/ui-runtime.md) without restarting or rebuilding Diwan. Reserve identity, consent and recovery for the trusted host.

Adopt [twelve features](../diwan/ui-operations.md), including optional workflow routing and Workspace Scenes, and [48 registry views](../diwan/ui-registry.md). Majlis remains the initial default. Automatic routing starts off. No commercial limit on personal styles. Extend ADR-0033, ADR-0037, ADR-0038, ADR-0041 and ADR-0046.

## Consequences

A layout can replace navigation, composition and visual language within the renderer's supported primitives. Custom behavior beyond those capabilities requires reviewed isolation or an independent client. Never inject generated native libraries or scripts into the host. Budget for temporary staging and suspend activation if safe overlap cannot fit. Validate web WebAssembly reuse and extension runtimes separately before selecting them.

[Benchmarks](../diwan/ui-benchmarks.md) and [delivery gates](../diwan/delivery.md#workspace-evidence-across-gates) define the evidence required. Mockups, example contracts and targets do not establish runtime support. DIW-1017 stays open.
