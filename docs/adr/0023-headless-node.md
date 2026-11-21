# ADR-0023 · The node is a headless service; no client owns the system

**Status:** Accepted target · 2026-11-22 (owner, DIW-948: all ten records ADR-0023 to ADR-0032 accepted as recommended). Background: The owner agreed the direction in discussion on 20–21 November 2026 ("the UI is just a wrapper; the system runs fully without the UI; whatever the user can do in the UI he can do in the CLI"). Nothing here is built. It replaces the embedded control plane of [03 §2.7a](../03-architecture.md#27a-embedded-control-plane-appsdesktopsrccontrol-plane-diw-107) and the lifetime rule of [03 §2.7b](../03-architecture.md); those sections stay the description of what is built until the code changes.

## Context

[03 §1](../03-architecture.md#1-three-planes) already says clients hold no business logic. On a server installed with Compose that is true: the control plane runs with no client. On one machine it is not:

| Today, on one machine | Source |
|---|---|
| The desktop app starts PostgreSQL, Temporal and the API server and supervises them | `apps/desktop/src/control-plane` |
| A guard stops all three when the app exits, including a forced quit: "a native program never outlives the app" | `guard.ts`, [03 §2.7a](../03-architecture.md#27a-embedded-control-plane-appsdesktopsrccontrol-plane-diw-107) |
| Session, token refresh and the event stream live in the Electron main process | `apps/desktop/src/main` |
| The command line is an empty scaffold, planned as a subset of the interface | `apps/cli`, [automation interface](../platform/automation-interface.md) |
| The API server holds runner connections in the memory of one process | `apps/server/src/runners/hub.ts` |

So closing the desktop app stops the system, the phone and the web client then have nothing to reach, and a second API server could not reach a runner connected to the first. The owner's product is long-running supervision of agents; it must keep working with every window closed.

## Decision

1. **One program, the node, is the system.** It runs with no window, is installed as a system service (launchd, systemd, a Windows service) and starts at login or boot. It has three roles in one binary: **server** (API, workflows, policy), **runner** (the machine daemon) and **command line**. A machine runs the roles it needs.
2. **Clients are equal and optional.** Desktop, web, mobile, the Notch and the command line reach the node through the same public API ([ADR-0025](0025-schema-first-api.md)). The desktop app connects to the node on its own machine exactly as it connects to a remote server. No client starts, stops or owns the node's services, except through the API's own lifecycle methods.
3. **The lifetime rule is inverted.** Services outlive every client. They stop when the user stops the node, when the service manager stops it, or on a fatal error. The guard, locks and process records of the embedded control plane move into the node's supervisor.
4. **Everything long-lived belongs to the runner role:** agent processes, terminals, development servers, virtual machines and containers. Closing a client ends none of them. This replaces the proposal in [terminal](../platform/terminal.md) that closing the app ends its terminals.
5. **Command-line parity is a rule, checked by the build.** Every API method has a command; a check fails when one has none. The same contract is offered to agents as a Model Context Protocol server. This widens [FR-106](../platform/automation-interface.md).
6. **The API server keeps no state that pins it to one process.** Runner connections are recorded in PostgreSQL and a command for a runner held by another copy is forwarded to it, so several copies can run behind one address. High availability stays Community scope ([23](../23-editions-and-commercial-boundary.md)).
7. **Local clients use a local socket.** On the same machine, clients reach the node through a Unix domain socket or a Windows named pipe protected by the operating system's permissions; the network listener is for other devices.
8. **Identity follows [ADR-0018](0018-node-authority-and-isolated-execution.md) from the first Go schema**: users, memberships and roles. The single-owner tables are not ported and widened later.

## Consequences

- The same binary serves three sizes ([node architecture](../architecture/node-architecture.md)): one machine; a server with Compose and a runner on each machine; several API copies with a workflow cluster, managed PostgreSQL and runner pools.
- `apps/desktop/src/control-plane` and the session and event-stream code in `apps/desktop/src/main` leave the desktop app ([migration plan](../superpowers/plans/2026-11-21-go-node-migration.md)). The desktop becomes a thin shell ([ADR-0029](0029-thin-desktop-shell.md)).
- A user needs a visible way to see and stop what runs in the background. That is the Processes tool ([ADR-0028](0028-system-tools.md)).
- First run changes: installing the product installs the service; the "where it runs" step chooses between the node on this machine and a node elsewhere.
- Upgrades must upgrade a running service, not a closed app. The upgrade order and rollback are part of the node specification ([node service](../platform/node-service.md)).

## Alternatives considered

- **Keep the control plane in the desktop app and add "keep running in the background".** Rejected: the system would still depend on one client's process, on its crashes and on its updates, and other clients would still depend on that client being installed.
- **A separate helper only for long-running runs.** Rejected: it leaves two lifetimes and two supervisors, and the API would still stop with the window.
- **A hosted control plane.** Rejected by P2 and P9 ([01](../01-vision-and-principles.md)): the product is self-hosted.
