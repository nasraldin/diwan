# Components

**[Supervision target](../diwan/supervision.md).** Separate AI judgment, scheduling authority and runner enforcement.

**Baseline reference.** Use [the modular architecture](../diwan/system.md) for new work.

## API server

```mermaid
flowchart TD
  D["Desktop and CLI"] --> C["Connect API"]
  C --> A["Session and scope checks"]
  A --> R["Run control"]
  A --> I["Inventory and enrollment"]
  R --> E["Journal and outbox"]
  I --> E
  E --> P["PostgreSQL"]
  E --> S["Authorized event stream"]
  S --> D
```

The live service resides under `node/internal/api`. The [generated service contracts](../../proto/AGENTS.md) describe the caller boundary. Earlier HTTP routes cannot be used as a fallback.

## Runner

```mermaid
flowchart TD
  H["Authenticated channel"] --> Q{"Eligible account"}
  Q -->|Yes| G{"Local per-run consent"}
  Q -->|No| R["Refuse"]
  G -->|No| R
  G -->|Yes| M["Go run manager"]
  M --> W["Git worktree"]
  W --> A["CLI adapter"]
  A --> O["Persistent outbox"]
  O --> H
```

The Go runner owns device admission and tool execution. Its [attempt lifecycle](../03-architecture.md#24-runner) holds uncertain effects and acknowledges only contiguous durable events.

## Desktop and the node on this Mac (`apps/desktop/src/node`)

```mermaid
flowchart LR
  main["main.ts<br/>starts LocalNode on this Mac"]
  local["local-node.ts<br/>status, install or start"]
  client["@diwan/api-client/desktop<br/>session, refresh, generated routes and StreamEvents"]
  socket["socket.ts<br/>streaming HTTP on the local socket or pipe"]
  node["diwan<br/>service; quit does not stop it"]

  main --> local
  local --> node
  main -->|"guarded IPC and sleep events"| client
  client -->|"save credentials before reading the profile"| vault["Encrypted session.bin<br/>device key and refresh token"]
  client --> socket
  client -->|"verified address"| remote["Remote Go node"]
  socket --> node
```

## Policy engine

[Protected actions](../07-settings-and-policies.md) require an authenticated decision. The beta Go evaluator and Rust decision library have independent qualification tests. [ADR-0062](../adr/0062-clean-cutover.md) forbids two writers.
