# System › Processes

Show sleeping, starting, catching up, ready, degraded and stopped services. Remote endpoints have connection status without local start or stop controls. See [setup](../diwan/setup.md) and [component lifecycle](../diwan/lifecycle.md).

**Status:** Proposed — requested by the owner on 20 November 2026; the name accepted on 21 November 2026; not approved as a specification and not built. Community scope. Requirement FR-115. Decision [ADR-0028](../adr/0028-system-tools.md) (accepted target, 22 November 2026). Tasks DIW-986–987, in the [modules and System plan](../superpowers/plans/2026-11-21-modules-and-system-tools.md).

**Scope diagram:** [node architecture](../architecture/node-architecture.md#one-manifest-four-readers).

## Purpose

Show the user everything the platform is running and let him control it, including when the platform itself is not responding. The operating system's task manager cannot do this: it shows unrelated processes with no link to a project or a run.

This is not [Activity](activity-and-library.md), which is the feed of events.

## What is listed

| Group | Examples |
|---|---|
| Core services | API, workflow engine, PostgreSQL, knowledge graph, artifact store |
| Runners | The runner role on this machine; connected machines, read-only |
| Work | Agent processes, terminals, development servers, virtual machines, containers |
| Modules | Each installed module's programs |
| Clients on this machine | The desktop shell, the Notch |

## What each row shows

State (starting, running, unhealthy, stopping, stopped, disabled); processor and memory use, now and over the last hour; how long it has run; the limit that applies ([Resources](system-resources.md)); and what it belongs to: project, task and run, each a link.

## Actions

| Action | On | Notes |
|---|---|---|
| Stop | Anything | For an agent: pauses its run at a checkpoint, so it can resume |
| Force stop | Anything that did not stop in time | Says what may be lost |
| Restart | Services, modules, runners | |
| Enable or disable | Background services and modules | Disabling a core service lists what stops working, and needs confirmation |
| Start at login | The node, the Notch | |
| Pause all | Every agent | The same action as *Pause all* in the toolbar |
| Clean up | Programs left by a crash | Only those whose record proves the platform started them |

Every action is policy-checked (`system.process.stop` and its siblings) and recorded in the event log with who did it.

## When the node is down

The command line still lists and stops the platform's programs. It reads the process records on disk and asks the system's service manager; it does not need the API. This is the path for a platform that will not start or will not answer.

### Process records

Built in DIW-969 (`node/internal/supervisor`, `records.go`). The supervisor writes one file per program it starts, in `<data folder>/supervisor/run/` as `<service>.<pid>.json`, readable by the node's user only, written to a temporary file and renamed so a reader never sees half of one. Format 1:

```json
{
  "format": 1,
  "service": "postgres",
  "pid": 41837,
  "command": ["/…/postgres/bin-18.7.0-darwin-arm64v8/bin/postgres", "-D", "/…/postgres/data"],
  "startedAtUnixMs": 1795301234567
}
```

| Field | Meaning |
|---|---|
| `format` | The record format; a reader refuses any other value |
| `service` | The managed service it belongs to (`postgres`, `initdb` while the first run creates the cluster) |
| `pid` | The process id when it was started |
| `command` | Its exact argument vector, element by element |
| `startedAtUnixMs` | When it started, in milliseconds since the Unix epoch (a point in time, so a time-zone change does not alter it) |

If the node starts PostgreSQL but cannot write its process record, it shuts down that instance before returning the startup error. After the record folder is writable again, the node can start using the same database.

A program is the recorded one only if its id is alive, its argument vector equals `command` exactly, and its start time equals `startedAtUnixMs`. A reader also checks `command` against the one the node would start, rebuilt from the data folder, never trusted from the file. A record that is incomplete, of another format, or whose process is gone or is now something else is removed without a signal; a record of a running program that is not what the node would start is kept and never signalled. The supervisor passes the pinned PostgreSQL executable path to `pg_ctl` so it matches the same path in the recorded command, including when the data folder has an alias. When the node starts it adopts the one running copy that matches and stops any duplicate (`Adopt`). The data folder itself is locked by the kernel while a node runs (`supervisor/`: an exclusive `flock` on macOS and Linux, a lock file opened with no sharing on Windows), so two nodes never manage the same records. The node creates its identity after the supervisor has obtained that lock. If the identity cannot be read or created, the node stops PostgreSQL before returning the startup error.

The node creates an empty private `data.init` directory under its prepared PostgreSQL folder. This lets `initdb` initialize the cluster without walking back up to create existing parent folders outside the service account’s access, including Windows `AppData`. The node moves the completed cluster into place after writing its configuration.

On Windows, the node runs first-time PostgreSQL initialization in a job object that ends the initializer and its child processes when the node exits. A restart can then discard the incomplete cluster and start again. The running PostgreSQL service has its own lifetime and is still adopted after a node crash.

## Safety rules

- Only a program the platform started can be touched. The record holds its identity (start time and command, not only a process id), and identity is checked before every signal, as the control plane does today.
- A signal is never sent to a process group the platform did not create.
- Stopping work in progress asks first by default.
- On a team or organisation installation, a member sees and controls only what his role allows ([collaboration and authority](collaboration-and-authority.md)).

## Clients

The same view on desktop and web; the command line by parity; a short status in the tray and the Notch. Strings in both languages; the layout mirrors in Arabic.

## Open decisions

1. How much history each row keeps: proposed one hour at one-minute detail, on the machine only.
2. Whether a remote machine's processes can be stopped from here or only viewed: proposed viewed, with stop through that machine's runner under policy.
