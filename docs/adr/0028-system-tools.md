# ADR-0028 · The System area: Processes, Resources and Licences give the user control of everything the node runs

**Status:** Accepted target · 2026-11-22 (owner, DIW-948: all ten records ADR-0023 to ADR-0032 accepted as recommended). Background: Stated by the owner on 20–21 November 2026 ("a small utility to manage all running processes for our platform, so the user can control them"; "the user has full control over everything he runs, so he can size it to the hardware he has, and this is how it should be from the first day"; "a licence manager, designed for any app we use that has a licence"). The names *System*, *Processes*, *Resources*, *Licences* and *Modules* were accepted on 21 November 2026. Nothing here is built.

## Context

With [ADR-0023](0023-headless-node.md) the node runs many programs with no window open: its own services, runners, agents, terminals, development servers, virtual machines, modules and the Notch. The operating system's task manager shows them as unrelated processes with no link to a project, a task or a run, and gives no safe way to stop one.

The repository bounds resources in one sentence each for execution environments and Neo4j ([execution environments](../platform/execution-environments.md), [architecture intelligence](../platform/architecture-intelligence.md)) and gives the user no control. Licences are specified only for the platform's own Enterprise edition ([24](../24-extensions-and-distributions.md)).

## Decision

A **System** area in every client, and in the command line, holds four parts. It belongs to the installation, not to a workspace: in the interface it sits at the app level of the sidebar ([S28](../screens/S28-app-level.md)), and its commands take no workspace argument. Each reads the component manifest of [ADR-0027](0027-modules-and-component-manifest.md).

**Processes** ([specification](../platform/system-processes.md))

1. The node keeps one registry of every program the platform started.
2. Each entry shows its state, processor and memory use, how long it has run, and what it belongs to: project, task, run.
3. Actions: stop, restart, force stop, enable or disable a background service, start at login on or off, pause all.
4. It works when the node is down: the command line reads the process records on disk and the system's service manager.
5. Only programs the platform started can be touched, and identity is checked before every signal, as the control plane does today. Stopping an agent pauses its run at a checkpoint. Disabling a core service says what stops working. Every action is recorded.
6. It finds programs left behind by a crash and offers to clean them.

**Resources** ([specification](../platform/system-resources.md))

7. Every component declares a resource profile: memory, processor, disk, concurrency, and GPU where relevant.
8. At setup the node reads the hardware and proposes sizes suited to personal use, keeping headroom for the machine.
9. The user can change any value, per component or with a preset. A value below a component's minimum is refused; a total above the hardware is warned; a change that needs a restart says so.
10. Enforcement is stated honestly per system: control groups on Linux and job objects on Windows are hard limits; macOS has no general hard memory limit for a process, so there the node uses each component's own settings and monitoring that warns, pauses or restarts.

**Licences** ([specification](../platform/system-licences.md))

11. A component may declare a licence slot: what a licence unlocks, its form, and how it is checked.
12. The user adds a licence once. It is stored encrypted with the platform's other secrets, applied by the node, and shown with its status and expiry.
13. Checks are offline first. Without a licence the open edition keeps working. Expiry never deletes data.
14. The platform's own Enterprise licence appears in the same place.
15. Adding a licence on your own node is Community. Distributing licences across many nodes is an Enterprise capability.

**Modules** is the fourth part: what is installed, from where, with which permissions ([modules](../platform/modules.md)).

## Consequences

- The view named *Processes* is not *Activity*: [activity and Library](../platform/activity-and-library.md) keeps that name for the event feed.
- Stopping, sizing and licensing are policy-checked actions with new catalogue entries (`system.process.stop`, `system.resource.set`, `system.licence.add`), default Ask for anything that stops work in progress.
- The supervisor's process records become a public, documented format, because the command line reads them when the node is down.
- These three tools are the first modules, so they are also the test of the module interfaces ([ADR-0027](0027-modules-and-component-manifest.md)).
- New screens are needed on desktop and web in both languages and both modes ([design handoff](../design/HANDOFF.md)).

## Alternatives considered

- **Leave process control to the operating system.** Rejected by the owner: it shows no link to projects or runs, and it cannot stop an agent safely.
- **Fixed sizes chosen by the product.** Rejected by the owner: the user decides what the platform may use on his hardware.
- **A licence field in each component's own settings.** Rejected: every licensed component would invent its own storage, checks and expiry behaviour.
