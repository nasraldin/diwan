# Components

> C4 level 3. The modules inside the three containers that hold the logic. Sources: `apps/server/src`, `apps/runner/src`, `apps/desktop/src/control-plane`, `packages/policy/src`, and [03 §2](../03-architecture.md#2-components).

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
    program["cli.ts, program.ts<br/>moca-runner enroll, start, scan"]
    daemon["runner.ts<br/>RunnerDaemon"]
    conn["connection.ts, transport.ts<br/>WebSocket, challenge, reconnect,<br/>server URL rules"]
    identity["identity.ts, keystore.ts<br/>Ed25519 key, keychain"]
    scan["scan.ts<br/>agent CLIs, Git, runtimes"]
    manager["runs.ts<br/>RunManager: capacity, secrets,<br/>worktree, adapter, checkpoint"]
    git["git.ts<br/>HardenedGit"]
    home["home.ts<br/>Moca Studio home folder"]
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

## Desktop control plane (`apps/desktop/src/control-plane`)

```mermaid
flowchart LR
  supervisor["supervisor.ts<br/>starts, health-checks and restarts"]
  postgres["postgres.ts<br/>embedded PostgreSQL"]
  temporal["temporal.ts, grpc-health.ts<br/>Temporal dev server"]
  server["server.ts<br/>API server child process"]
  key["secret-key.ts<br/>server secret key in safeStorage"]
  lock["lock.ts<br/>one control plane per data folder"]
  guard["guard.ts<br/>a native program never outlives the app"]

  supervisor --> lock
  supervisor --> postgres
  supervisor --> temporal
  supervisor --> server
  postgres --> guard
  temporal --> guard
  server --> key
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
