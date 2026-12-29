# Live rendering, isolation and recovery

[Session target](session-streams.md) · Commit contiguous authorized deltas and bound presentation independently of execution.

[ADR-0047](../adr/0047-workspace.md) · [Packages](ui-packages.md) · [Qualification](ui-benchmarks.md)

## Ownership across switches

![Shared state and disposable views](visuals/ui-state.svg)

| State | Owner | Lifetime |
|---|---|---|
| Domain | Diwan Core | Projects, runs, agents, approvals, downloads and authorized effects survive visual changes |
| Shared client | Scoped client core | Navigation, selection, unsent drafts, editor buffers, undo/redo, terminal references and contiguous event cursors |
| Workspace | Workspace manager | Project route, filters, search, tab groups, collapsed nodes and scroll anchors |
| Window | Window manager | Display, scale, focus return path and visible regions |
| Component | Component runtime | Disposable view-local expansion and measurements |
| Transient visual | Renderer | Hover, animation and frame scratch |

Share by verified server, organization, principal, project and compatible query scope only. Drafts and unsaved edits use stable document identities outside disposable trees. A view cannot spawn a shell or replay a command on mount. Keep a hidden terminal reachable through the palette under its existing resource policy. Preserve pending approvals in the trusted host and never move a confirmation between contexts.

## Compile once per compatible revision

Parse the declarative input, validate schema, resolve components, check security and accessibility, solve constraints, optimize the tree, compile a render plan, cache it and incrementally render the visible subset. Cache keys include immutable content digest, schema, engine, renderer, dependency versions, platform capabilities and relevant metric inputs. Separate layout caches from authorization and private data. Invalidate affected plans when inputs change. A cached plan confers no authority. Keep even a 500-style library to paged metadata and a bounded hot set. Never parse the manifest on each frame.

![Frame-boundary switch](visuals/ui-switch.svg)

```mermaid
sequenceDiagram
  participant H as Trusted host
  participant S as Scoped client state
  participant C as Candidate
  participant R as Registry
  H->>S: Pin state handles and event cursor
  H->>C: Stage changed regions within reserved budget
  S-->>C: Bind current projections without effects
  C-->>H: Report first frame and focus coverage
  alt Healthy and base still current
    H->>R: Commit expected revision and preference
    R-->>H: Confirm durable generation
    H->>H: Swap at frame boundary
    H->>S: Release old references after render fence
  else Failure or drift
    H->>C: Cancel workers and dispose staged resources
    H->>S: Retain old tree and cursor
  end
```

Keep the old interface interactive during preparation. Reserve temporary CPU, memory and GPU space. Reuse compatible nodes by semantic ID, renderer and scope. Stage only changed regions, avoid two full live trees and defer when overlap is unsafe. Candidate bindings are passive until activation. Before committing, reconcile streamed deltas, revision, current organization, capabilities and input composition. Never restore a stale copy over a new edit. Cancel late candidates by generation.

Only one generation receives input. Confirm shortcuts, visible focus, state and output after the first frame. On failure reverse the selection to the last healthy revision and dispose the failed generation. Keep the previous confirmed digest until stability is proven. After a crash between commit and display verify pending activation on restart or restore the prior good choice. No Diwan restart, rebuild, duplicate subscription or restarted run is required for compatible style changes.

## Bounded rendering

![Windowed messages](visuals/ui-window.svg)

Window messages, tasks, agent lists, project trees, tables, terminal output, logs, notifications, search and graph neighborhoods. Use stable IDs, visible rows and bounded overscan. For graphs cap visible nodes, edges and traversal. Update only the affected projection and dependent visuals. Never rebuild or sort all history for an ordered append. Keep old projects on disk. See [DIW-1017](performance.md#run-history-evidence).

```mermaid
flowchart TD
  A[Authorized ordered stream] --> B[Shared scoped subscription]
  B --> C{Contiguous delta?}
  C -->|No| D[Resync from committed cursor]
  D --> B
  C -->|Yes| E[Bounded projection]
  E --> F[Visible widget selectors]
  E --> G[Status summary]
  F --> H[Batch dirty regions per frame]
  G --> H
```

Ten widgets with identical scope, filters, permission revision and data shape can share a ref-counted query. Do not coalesce distinct audiences. At 30 agents × 100 tokens/s, ingest 3,000 tokens/s in order, batch presentation at the available refresh rate and prioritize input, cancellation and approval. Bound queues and recover gaps from durable history. Coalescing paint must never discard authoritative events.

| Widget state | Work permitted |
|---|---|
| Registered | Metadata only |
| Loaded | Resolve bounded assets and compatible plan |
| Mounted | Attach passive bindings |
| Visible | Subscribe and draw dirty regions |
| Background | Keep only necessary low-rate summaries |
| Suspended | Stop optional visual work |
| Evicted | Release recoverable caches and allocations |
| Disposed | Cancel timers, requests, listeners, subscriptions and workers |
| Failed | Isolate the error and offer a trusted fallback |

Budget texture atlases, glyph and icon caches, decoded images and offscreen surfaces. Decode lazily, reuse compatible resources and evict cold assets after GPU completion. Measure shared memory once, including Apple Silicon. Stop continuous redraw when idle. After GPU device loss recreate the renderer from trusted state, restore visible resources first and use safe presentation on repeated failure.

## Governor and trusted surface

![Trusted controls](visuals/ui-trust.svg)

Keep authentic user, organization, project and target machine indicators, emergency stop, login, password and secret entry, exact command details, warnings, approval semantics, safe mode and reset under host control. A style can show the approvals queue but cannot cover, intercept, imitate or replace the trusted confirmation surface. Reserve a host keyboard recovery path independent of custom shortcuts and assets. Route actions through [current authorization](identity-access.md). A UI permission never grants execution.

![Cost attribution example](visuals/ui-inspector.svg)

Attribute sampled CPU, frame work, memory and retained resources to widget revisions where measurable. Label shared or unknown costs. In order, reduce refresh, suppress optional effects, lower detail, shrink caches, suspend the offender, restart its isolated worker, revert its revision, disable the extension and return to Majlis if the whole layout fails. Bound retries, use cooldowns, preserve critical warnings and record sanitized evidence in [observability](observability.md). Never hide a regression by silently raising limits.

```mermaid
flowchart TD
  A[Start trusted shell] --> B{Selection compatible?}
  B -->|Yes| C[Try first frame]
  C --> D{Healthy and below retry limit?}
  D -->|Yes| E[Confirm workspace]
  D -->|No| F[Try last good revision]
  B -->|No| F
  F --> G{Recovered?}
  G -->|Yes| E
  G -->|No| H[Quarantine package and restore Majlis]
  H --> I[Independent minimal shell if necessary]
```

Persist crash-loop evidence across restarts. Offer diagnostics, export, rollback, disable and reset even if the custom renderer cannot open. Reset presentation preferences only, preserving projects, drafts, tasks and execution.
