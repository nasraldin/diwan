# Node service

**Status:** Proposed — direction agreed by the owner on 20–21 November 2026; not approved as a specification and not built. Community scope. Requirement FR-113. Decisions [ADR-0023](../adr/0023-headless-node.md), [ADR-0024](../adr/0024-go-for-the-node.md), [ADR-0025](../adr/0025-schema-first-api.md), [ADR-0026](../adr/0026-replaceable-engines.md) (all proposed). Tasks DIW-948–978, in the [migration plan](../superpowers/plans/2026-11-21-go-node-migration.md).

**Scope diagram:** [node architecture](../architecture/node-architecture.md).

## Purpose

One answer to "what is running when no window is open, and how do I reach it". The node is the whole system: it can be installed, started, used, upgraded and removed without any graphical client.

## Roles

One binary; a machine enables the roles it needs.

| Role | Does | Needs |
|---|---|---|
| Server | The API, policy, workflows, the event log, the runner hub, the component registry | PostgreSQL; a workflow engine; optionally the knowledge graph |
| Runner | Runs agents, terminals, development servers and environments on this machine; keeps the durable outbox | A connection out to a server role |
| Command line | Every API method as a command; offline commands that work when the node is down | Nothing running, for the offline commands |

On a personal installation the server and runner roles run in one process.

## Lifecycle

| Event | Behaviour |
|---|---|
| Install | Registers a service with the system's service manager (launchd, systemd, a Windows service), for the signed-in user by default and for the machine when asked. Nothing listens on a network address until the user chooses it |
| Start | At login or boot. The supervisor starts managed services in dependency order and reports each one's health |
| Client opens or closes | No effect on the node |
| Stop | By the user (command line, tray, Processes), by the service manager, or on a fatal error. Running agents are paused at a checkpoint first, within a stated time limit |
| Crash | The service manager restarts the node; the supervisor adopts or cleans what it finds from the process records, as the control plane does today |
| Upgrade | A new binary is verified, the node drains (pauses runs at checkpoints), migrates the database forward, and starts. A failed start returns to the previous binary; a forward migration is never reversed automatically, so a migration that cannot be undone needs a backup first and says so |
| Remove | Stops and unregisters the service. Data is kept unless the user asks for it to be deleted |

## Reaching the node

- **On the same machine:** a Unix domain socket or a Windows named pipe, protected by the operating system's permissions. The desktop shell, the Notch and the command line use it.
- **From other devices:** one HTTPS address. The user chooses how it is exposed; Tailscale is supported and not required ([14](../14-security-and-privacy.md)).
- **Runners:** connect outwards to the server role and authenticate with their key ([ADR-0015](../adr/0015-runner-identity-and-channel.md)).
- Every caller is authenticated and every method is checked by policy; being on the same machine grants nothing by itself.

## Command line

- Generated from the API schema: one command per method, with `--json` for scripts.
- A build check fails when a method has no command, or a command has no method.
- Offline commands read the process records and the service manager: status, start, stop, logs, a doctor report, and the process list of [Processes](system-processes.md).
- Its name comes from the brand configuration ([ADR-0022](../adr/0022-product-name-in-one-place.md)).

## Data and state

- PostgreSQL is the only operational database ([ADR-0017](../adr/0017-platform-data-and-orchestration.md)). The node manages a local PostgreSQL on a personal installation and connects to a given one elsewhere.
- The server role keeps no state that ties a caller to one process: sessions, runner connections and stream positions are in PostgreSQL.
- Secrets are sealed as today ([14](../14-security-and-privacy.md)); the key file's handling is unchanged.

## Failure cases the node must handle

| Case | Expected |
|---|---|
| PostgreSQL stops | The API answers "not ready"; the supervisor restarts it; runners keep work in their outbox |
| The workflow engine stops | New workflows wait; the record in PostgreSQL stays correct; the engine resumes workflows when it returns |
| The knowledge graph stops | Work continues on the record; features that need the graph say it is unavailable |
| One of several API copies stops | Its runners reconnect to another copy; no command is lost or run twice |
| The disk fills | The node refuses new runs and says why, before a service fails |
| A second node is started on the same data | Refused by the lock, as today |

## Security

- The node runs as the user, never as an administrator, on a personal installation.
- The local socket's permissions are part of the test suite on each system.
- Upgrade packages are signed and verified before use.
- Nothing in this page weakens a rule in [14](../14-security-and-privacy.md) or [secure development](../engineering/secure-development.md).

## Open decisions

1. Whether Temporal runs inside the node on a personal installation: decided by DIW-949.
2. Whether the event stream uses the schema's streaming method or stays on WebSocket: decided by DIW-950.
3. The service's default scope on Windows and Linux (user or machine): proposed user; decided in DIW-970.
