# Containers

> C4 level 2. The processes and stores that make up Moca Studio. Sources: [03 §2](../03-architecture.md#2-components), [13 §2](../13-tech-stack.md#2-repository-layout), the workspace packages and their imports.

```mermaid
flowchart LR
  subgraph clients["Clients"]
    desktop["Desktop app<br/>apps/desktop · Electron, React, Vite<br/>built"]
    ios["iOS and iPadOS app<br/>SwiftUI, packages/contracts/swift<br/>planned"]
    web["Web client<br/>planned"]
    cli["moca CLI<br/>apps/cli · scaffold"]
  end

  subgraph control["Control plane"]
    server["API server<br/>apps/server · Fastify, REST and WebSocket<br/>built"]
    pg[("PostgreSQL<br/>state and event log<br/>built")]
    temporal["Temporal service<br/>started; no workflows<br/>partial"]
    tsql[("Temporal's own store<br/>SQLite file on the desktop;<br/>PostgreSQL databases under Compose")]
    workflows["Workflow worker<br/>apps/workflows · scaffold"]
  end

  subgraph exec["Execution plane: each machine"]
    runner["Runner daemon<br/>apps/runner · moca-runner<br/>built"]
    agent["Agent CLI process<br/>Claude Code, Codex"]
    home[("Moca Studio home folder<br/>clones, worktrees, outbox, logs")]
    keychain[("OS keychain<br/>runner key, provider keys")]
  end

  policy["Policy engine<br/>packages/policy<br/>built, not called by any app"]

  desktop -- "HTTPS + session token;<br/>event stream over WebSocket" --> server
  ios -.-> server
  web -.-> server
  cli -.-> server
  server -- "Drizzle" --> pg
  temporal --> tsql
  workflows -.-> temporal
  workflows -.-> policy
  runner -- "outbound WebSocket,<br/>Ed25519 challenge (ADR-0015)" --> server
  runner -- "spawns with an allow-listed environment" --> agent
  runner --> home
  runner --> keychain
  agent -- "works only in its worktree" --> home

  classDef planned stroke-dasharray: 5 5
  class ios,web,cli,workflows planned
```

| Container | State | What it does today | What is missing |
|---|---|---|---|
| Desktop app | Built | First run, sign-in, Home's running runs, the Run view with pause, resume, retry and stop, the Usage view for today by account (DIW-114); starts the embedded control plane | Workspace overview (DIW-112), the rest of Usage (DIW-507), board and projects (Phase 2) |
| API server | Built | Owner auth, devices and sessions, runner enrollment and channel (`RunnerHub`), runs and their events, usage per run and account (`GET /v1/usage`), workspaces, the event stream | Projects, work items, approvals, notifications, Assistant |
| PostgreSQL | Built | All server state, and the event log every client reads ([data](data.md)) | Platform entities (P04 and later) |
| Temporal | Partial | The desktop starts `temporal server start-dev`, which keeps its history in a SQLite file in the data folder (`apps/desktop/src/control-plane/temporal.ts`); Compose runs the Temporal service on its own PostgreSQL databases ([deployment](deployment.md)) | No workflow runs on it; run handling is server code (DIW-210) |
| Runner daemon | Built | Enrolls, connects, scans tools, runs agents in hardened Git worktrees, keeps a durable outbox | Skill compilation and command/path enforcement through agent hooks (DIW-402) |
| Policy engine | Built, unused | `decide()` is a pure, tested function | No app imports `@repo/policy`, so no run, push or merge is policy-gated yet (P03, DIW-402/403) |
| iOS, web, CLI | Planned / scaffold | `apps/cli` and `packages/codehosts` are placeholder packages | Phases 3 and 5 |

The desktop app runs the API server as a child Node process over IPC (`@repo/server/embedded`), not inside Electron, because Electron's runtime has no argon2 ([03 §2.7a](../03-architecture.md#27a-embedded-control-plane-appsdesktopsrccontrol-plane-diw-107)). The runner runs as its own process on each machine; the desktop uses only its transport rules.
