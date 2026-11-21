# ADR-0027 · Modules extend the platform, and one manifest describes everything the node manages

**Status:** Accepted target · 2026-11-22 (owner, DIW-948: all ten records ADR-0023 to ADR-0032 accepted as recommended). Background: Direction stated by the owner on 21 November 2026 ("we build the core features and the most important utilities from the first day; anyone who wants to extend the platform builds his tool or plugin and installs it, he does not rebuild the app") and the names accepted the same day. Nothing here is built. It gives the mechanism that [24](../24-extensions-and-distributions.md) left open and builds on [extensions](../platform/extensions.md) (FR-96).

## Context

What the repository has today:

| Area | State |
|---|---|
| Agent content (skills, rules, commands, connectors, bundled as plugins) with sources, review, pinning and policy | Specified ([extensions](../platform/extensions.md), [09](../09-skills-and-plugins.md)); not built |
| The agent adapter interface | Built (`packages/adapters`) |
| Providers chosen by capability: execution environments, devices, scanners, delivery targets, connectors | Specified as adapters; not built |
| Enterprise modules through public, versioned extension interfaces | Requirements only ([24](../24-extensions-and-distributions.md)); mechanism open |
| Extending the platform itself with a new tool, view, command or service | Missing |

So agents can be extended on paper and the platform cannot. Separately, the node now supervises many programs ([ADR-0023](0023-headless-node.md)), and the user must be able to see, size and license each of them ([ADR-0028](0028-system-tools.md)).

## Decision

**Names.** A **module** is any extension of the platform, in the Community or the Enterprise edition, through one mechanism. **Plugin** keeps its meaning from [extensions](../platform/extensions.md): a bundle of agent content.

**One manifest.** Every thing the node manages, built in or added, declares itself in a manifest: identity and version; the API versions it works with; its kind; the programs it runs and their health checks; its resource profile; any licence slot; the permissions it asks for; and what it contributes. Processes, Resources, Licences and module installation all read this one manifest.

**Four kinds.**

| Kind | Examples | Extends |
|---|---|---|
| Agent content | Skills, rules, commands, connectors | What agents know and can call ([extensions](../platform/extensions.md)) |
| Provider | Agent adapter, execution environment, code host, work system, notification channel, delivery target, scanner, database driver, design connector, workflow engine, graph store | An interface the platform already calls |
| Service | PostgreSQL, Temporal, Neo4j, the artifact store, a local model runtime | A third-party program the node installs, sizes and supervises |
| Tool | Processes, Resources, Licences; later Database, Design, DevOps, Security, SEO | A utility with its own views, commands and API methods |

**Rules.**

1. **Out of process.** A module runs as its own program and talks to the node only through the public API ([ADR-0025](0025-schema-first-api.md)), with its own scoped token. It is never loaded into the node.
2. **Any language.** Module SDKs are generated from the schema; Go and TypeScript first.
3. **Contributions.** A tool may add views (project navigation entries, side workspace tabs, Settings pages), commands, API methods in its own namespace, tools for agents, and Notch activities. A view is a web bundle served by the node and shown in an isolated frame, the same on desktop and web.
4. **No power by installing.** A module holds only the permissions it declared and the user approved. Every action still passes the policy engine ([ADR-0005](0005-policy-engine.md)) and is recorded.
5. **One install path.** Fetch to staging, show contents and permissions, approve, pin by digest; an update is a new review; folder and Git sources work offline. This is the path [extensions](../platform/extensions.md) already specifies.
6. **First-party tools use the public API.** Processes, Resources and Licences are built as bundled modules. That proves the interfaces before anyone else depends on them.
7. **The core stays the core.** Authentication, policy, the event log, the supervisor and the registry are not modules and cannot be replaced by one.
8. **An extension point is published only when the platform uses it itself.** A public interface is a compatibility promise.
9. **Edition boundary unchanged.** Enterprise modules live in the commercial repository and use the same mechanism with no private access ([ADR-0016](0016-community-and-enterprise.md)).

## Consequences

- The project tools (Database, Design, DevOps, Security, SEO) become tool modules with small provider modules underneath, so adding a database engine or a scanner means writing one provider ([ADR-0031](0031-release-1-scope.md)).
- Release 1 must contain the extension points those tools need, proved by the System tools: a project section, commands and methods, tools for agents, findings that become work items, links written to the knowledge graph, schedules, and a switch per project.
- Each module is one more process. Resources bounds them; Processes shows them.
- Views in isolated frames cost some polish compared with built-in screens. The frame's styling contract (tokens, direction, mode) is part of the module specification ([modules](../platform/modules.md)).
- The policy catalogue gains `module.install` and a permission vocabulary for modules, defined before any third-party module is accepted.

## Alternatives considered

- **Load extensions into the node as libraries.** Rejected: one faulty extension could crash or corrupt the platform, and Go has no safe in-process plugin model across platforms.
- **A separate mechanism for Enterprise modules.** Rejected: two mechanisms to secure, and [24](../24-extensions-and-distributions.md) already requires one public contract.
- **Build every tool into the core.** Rejected by the owner: the platform would have to be rebuilt to add anything.
- **Run extension code in the interface (as browser extensions do).** Rejected: an extension would then work in one client only, and the command line and agents could not use it.
