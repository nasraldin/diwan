# Modules

Resolve manifests before loading optional components. Inspect compatibility and ownership, then stage and verify independent upgrades. See [setup](../diwan/setup.md) and [component lifecycle](../diwan/lifecycle.md).

**[Current contract](../diwan/graph.md).** Register Neo4j as primary from the first graph milestone. Declare managed, remote or lightweight placement in the manifest. Start and stop only services owned by this installation. Check adapter compatibility before activation.

**Status:** Proposed — direction stated by the owner on 21 November 2026; not approved as a specification and not built. Community scope; Enterprise modules use the same mechanism from the commercial repository ([24](../24-extensions-and-distributions.md)). Requirement FR-114. Decision [ADR-0027](../adr/0027-modules-and-component-manifest.md) (accepted target, 22 November 2026). Tasks DIW-979–985 and DIW-992–994, in the [modules and System plan](../superpowers/plans/2026-11-21-modules-and-system-tools.md). It builds on [extensions](extensions.md), which stays the specification of agent content.

**Scope diagram:** [one manifest, four readers](../architecture/node-architecture.md#one-manifest-four-readers).

## Purpose

Let anyone add a tool, a provider or a service to the platform without rebuilding it, and let the platform's own utilities be built the same way.

## Names

| Name | Meaning |
|---|---|
| Component | Anything the node manages: a core service, a module, a runner, the Notch |
| Module | A component that someone installs to extend the platform |
| Plugin | A bundle of agent content, as in [extensions](extensions.md). A plugin is one kind of module |
| Manifest | The file in which a component declares itself |

## The manifest

| Field | Says |
|---|---|
| Identity | Name, publisher, version, licence of the module itself, source |
| Compatibility | The API versions it works with |
| Kind | Agent content, provider, service or tool |
| Programs | What it runs, how each is started and stopped, and its health check |
| Resource profile | Default, minimum and adjustable limits ([Resources](system-resources.md)) |
| Licence slot | What a licence unlocks and how it is checked ([Licences](system-licences.md)) |
| Permissions | The API methods, project scopes, secrets, network destinations and files it asks for |
| Contributions | Views, commands, API methods, tools for agents, Notch activities, and which extension points it implements |

The manifest is validated against the schema in the API contract. An unknown field is refused, not ignored.

## Kinds

| Kind | Examples | How it is called |
|---|---|---|
| Agent content | Skills, rules, commands, connectors | Compiled for each agent at run start ([09](../09-skills-and-plugins.md)) |
| Provider | Agent adapter, execution environment, code host, notification channel, delivery target, scanner, database driver, design connector | The node calls the interface the provider implements |
| Service | PostgreSQL, Temporal, Neo4j, the artifact store, a local model runtime | The supervisor installs, sizes, starts and watches it |
| Tool | Processes, Resources, Licences; later the project tools | Its views and commands call its own API methods |

## What a tool can add

| Contribution | Where it appears |
|---|---|
| Project section | The project's navigation ([project navigation](project-navigation.md)) |
| Side workspace tab | The side workspace ([shell panels](shell-panels.md)) |
| Settings page | Settings |
| Commands | The command line, under the module's name |
| API methods | The API, in the module's namespace |
| Tools for agents | The MCP server, checked by policy like any connector tool |
| Notch activity | The Notch ([22](../22-diwan-notch.md)) |

Extension points that release 1 must provide, because the later project tools need them ([ADR-0031](../adr/0031-release-1-scope.md)): a project section; findings that become work items with evidence; links written to the knowledge graph; schedules through [automations](automations.md); a switch per project.

## Views

- A view is a web bundle that the node serves and the client shows in an isolated frame. The same bundle works on desktop and web.
- The frame receives the design tokens, the language, the direction and the colour mode, and nothing else from the host page.
- A view reaches data only through the module's own API methods, with the signed-in user's permissions narrowed to the module's grant.
- A view that does not support both languages and both modes is marked as such in Modules and in the review step.

## Installing

The four steps of [extensions](extensions.md#installing-review-then-trust) apply to every module: fetch to staging where nothing runs; show what it contains, including every program and permission; approve, as the policy-checked action `module.install`; pin to the digest of what was shown. An update is a new review. Sources are a folder or archive, a Git repository, and the platform's bundled set.

## Running

- Each module runs as its own program, started by the supervisor, with its resource limits applied.
- It receives a token scoped to its granted permissions. The token cannot be widened by the module.
- A module that fails its health check is restarted with a delay that grows, then stopped and reported.
- Removing a module stops its programs, revokes its token and removes its contributions. Its stored data is kept or deleted as the user chooses.

## Security

- A module is untrusted code. The boundary is the API: every call is authenticated as the module, checked against its grant and against policy, and recorded.
- A module never receives a user's session, another module's token, or the node's keys.
- Secrets reach a module only by the scopes it was granted, at the moment of use.
- Text a module supplies (names, descriptions, view titles) is rendered inertly and bounded, as a source's listing is.
- Lockdown stops every module that is not built in ([settings](settings.md)).
- Enterprise modules get no private path ([ADR-0016](../adr/0016-community-and-enterprise.md)).

## Open decisions

1. The permission vocabulary: proposed in DIW-981 before any third-party module is accepted.
2. Whether views may load remote content: proposed no, as for agent content.
3. A registry that the project hosts: later, and optional, as [extensions](extensions.md#marketplaces) says of the store.
