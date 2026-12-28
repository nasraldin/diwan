# Components

**[Supervision target](../diwan/supervision.md).** Separate AI judgment, scheduling authority and runner enforcement.

**Baseline reference.** Use [the modular architecture](../diwan/system.md) for new work.

> C4 level 3. The modules inside the three containers that hold the logic. Sources: `apps/server/src`, `apps/runner/src`, `apps/desktop/src/node`, `packages/policy/src`, and [03 §2](../03-architecture.md#2-components).

## API server (`apps/server`)

```mermaid
flowchart TB
  subgraph server["apps/server"]
    http["http/<br/>route registration, Zod validation,<br/>origin and host checks, error codes"]
    auth["auth/<br/>password, passkeys, TOTP, recovery codes,<br/>sessions, secrets, setup code"]
    routes["routes/<br/>auth, owner, devices, runners, runs,<br/>usage, workspaces, events, system"]
    hub["runners/hub.ts<br/>RunnerHub: connections, commands,<br/>run ownership"]
    runs["runs/<br/>store, projection (applyRunEvent),<br/>reconcile"]
    events["events/<br/>EventLog.append, notifier"]
    usage["usage/<br/>store, summary by day and account,<br/>period"]
    workspaces["workspaces/<br/>store"]
    db["db/<br/>Drizzle schema, migrations"]
    embedded["embedded/<br/>child-process entry for the desktop"]
  end
  contracts[["packages/contracts<br/>Zod schemas, OpenAPI"]]

  http --> routes
  routes --> auth
  routes --> runs
  routes --> hub
  routes --> usage
  routes --> workspaces
  usage --> db
  workspaces --> db
  hub --> events
  hub --> runs
  runs --> events
  events --> db
  auth --> db
  runs --> db
  http -.uses.-> contracts
  hub -.uses.-> contracts
```

A run event from a runner is stored by `EventLog.append`, and the `runs` row is updated from it by `applyRunEvent` in the same transaction, so the projection can never drift from the log. A replayed event (same `runId` and `seq`) is stored once and changes nothing ([lifecycles](lifecycles.md#run)).

## Runner (`apps/runner`)

```mermaid
flowchart TB
  subgraph runner["apps/runner"]
    program["cli.ts, program.ts<br/>diwan-runner enroll, start, scan"]
    daemon["runner.ts<br/>RunnerDaemon"]
    conn["connection.ts, transport.ts<br/>WebSocket, challenge, reconnect,<br/>server URL rules"]
    identity["identity.ts, keystore.ts<br/>Ed25519 key, keychain"]
    scan["scan.ts<br/>agent CLIs, Git, runtimes"]
    manager["runs.ts<br/>RunManager: capacity, secrets,<br/>worktree, adapter, checkpoint"]
    git["git.ts<br/>HardenedGit"]
    home["home.ts<br/>Diwan home folder"]
    outbox["outbox.ts<br/>durable, fsynced event outbox"]
    redact["redact.ts<br/>scrubs injected secrets"]
  end
  adapters[["packages/adapters<br/>AgentAdapter: claude-code, codex,<br/>process supervision"]]

  program --> daemon
  daemon --> conn
  daemon --> scan
  daemon --> manager
  conn --> identity
  manager --> git
  manager --> home
  manager --> adapters
  manager --> redact
  redact --> outbox
  outbox --> conn
```

## Desktop and the node on this Mac (`apps/desktop/src/node`)

```mermaid
flowchart LR
  main["main.ts<br/>starts LocalNode on this Mac"]
  local["local-node.ts<br/>status, install or start"]
  client["@diwan/api-client/desktop<br/>session, refresh, generated routes and StreamEvents"]
  socket["socket.ts<br/>streaming HTTP on the local socket or pipe"]
  node["appnode<br/>service; quit does not stop it"]

  main --> local
  local --> node
  main -->|"guarded IPC and sleep events"| client
  client -->|"save credentials before reading the profile"| vault["Encrypted session.bin<br/>device key and refresh token"]
  client --> socket
  client -->|"verified address"| remote["Remote Go node"]
  socket --> node
```

## Policy engine (`packages/policy`)

```mermaid
flowchart LR
  input["action id + context<br/>(packages/contracts)"] --> decide["decide.ts<br/>pure decision"]
  rules["policy rules by scope"] --> decide
  decide --> outcome["a mode: off · ask · notify · auto,<br/>with the rule and any lock,<br/>or a refusal: unknown action, invalid context or policy"]
  decide --> explain["explain.ts<br/>human-readable reason"]
  change["change.ts<br/>checkPolicyChange: may this change be made"] --> rules
```

Nothing calls `decide()` yet: wiring it into run start, push and merge is plan P03, with runner-side enforcement (DIW-402) and approvals (DIW-403).
