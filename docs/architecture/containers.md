# Containers

**Running beta.** [ADR-0062](../adr/0062-clean-cutover.md) limits maintenance of the Go and Electron implementations. The [target](target-architecture.md) uses Rust and GPUI. Planned capabilities below belong to that target.

> C4 level 2. The processes and stores that make up Diwan. Sources: [03 §2](../03-architecture.md#2-components), [13 §2](../13-tech-stack.md#2-repository-layout), the workspace packages and their imports.

```mermaid
flowchart LR
  subgraph clients["Clients"]
    desktop["Desktop app<br/>apps/desktop · Electron, React, Vite<br/>built"]
    ios["iOS and iPadOS app<br/>SwiftUI, packages/contracts/swift<br/>planned"]
    web["Web client<br/>planned"]
    cli["diwan CLI<br/>node/internal/cli"]
  end

  subgraph control["Control plane"]
    node["Go node · Connect API"]
    pg[("PostgreSQL<br/>state and event log<br/>built")]
    workflows["Product workflows<br/>planned"]
  end

  subgraph exec["Execution plane: each machine"]
    runner["diwan runner · outbound channel"]
    agent["Agent CLI process<br/>Claude Code, Codex"]
    home[("Diwan home folder<br/>clones, worktrees, outbox, logs")]
    keychain[("OS keychain<br/>runner key, provider keys")]
  end

  policy["Action policy · node/internal/policy"]

  desktop -- "Generated Connect client<br/>unary calls and StreamEvents" --> node
  node --> pg
  ios -.-> node
  web -.-> node
  cli -->|"Connect"| node
  workflows -.-> policy
  runner -- "outbound WebSocket,<br/>Ed25519 challenge (ADR-0015)" --> node
  runner -- "local authorization and allow-listed environment" --> agent
  runner --> home
  runner --> keychain
  agent -- "works only in its worktree" --> home

  classDef planned stroke-dasharray: 5 5
  class ios,web,workflows planned
```

| Container | State | What it does today | What is missing |
|---|---|---|---|
| Desktop app | Built | First run, sign-in, Home's running runs, the Run view with pause, resume, retry and stop, the Usage view for today by account (DIW-114); installs or finds the node on this Mac and leaves it running on quit (DIW-975) | Workspace overview (DIW-112), the rest of Usage (DIW-507), board and projects (Phase 2) |
| API server | Built | Owner auth, devices and sessions, runner enrollment and channel (`RunnerHub`), runs and their events, usage per run and account (`GetUsage`), workspaces, the event stream | Projects, work items, approvals, notifications, Assistant |
| PostgreSQL | Built | All server state, and the event log every client reads ([data](data.md)) | Platform entities (P04 and later) |
| Workflow engine | Pending decision | No active dependency | DIW-210 requires replay and effect qualification |
| Runner daemon | Built | Enrolls through Connect, scans tools, checks local consent on each launch, runs agents in Git worktrees and keeps a durable outbox | Skill compilation and command/path enforcement through agent hooks (DIW-402) |
| Policy engine | Evaluator tested | Protected floors checked at admission and grant validation | Full execution hooks and team policy remain gated |
| CLI | Built | `diwan` covers every schema method and includes offline commands | DIW-971 |
| iOS, web and code hosts | Planned / scaffold | `packages/codehosts` is a placeholder | Phases 3 and 5 |

The installed beta node answers on the authenticated local endpoint and continues running after the desktop closes. Compose uses the same API with a PostgreSQL service and backup job.
