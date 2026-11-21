# System › Processes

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
