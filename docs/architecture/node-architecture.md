# Node architecture

[Current graph placement](../diwan/graph.md) permits managed or remote Neo4j, with a lightweight relational path. No separate graph service runs on team clients.

[System boundaries](../diwan/system.md) retain headless clients and versioned contracts. Rust replaces the planned Go expansion and GPUI replaces the Electron target.

<details>
<summary>Earlier design and beta reference · retained for traceability only</summary>

> **Status:** accepted target, 22 November 2026. The diagrams show the accepted design ([ADR-0023](../adr/0023-headless-node.md) to [ADR-0031](../adr/0031-release-1-scope.md)) across both built and planned components. This page is the target and replaces the parts of [target architecture](target-architecture.md) it contradicts; [containers](containers.md) and [deployment](deployment.md) remain the description of what is built until the ports land.
>
> **Level:** C4 level 2 and deployment. **Sources:** the nine records above; [node service](../platform/node-service.md), [modules](../platform/modules.md), [Processes](../platform/system-processes.md), [Resources](../platform/system-resources.md), [Licences](../platform/system-licences.md), [desktop shell](../platform/desktop-shell.md). **Tasks:** DIW-948–1008 ([migration](../superpowers/plans/2026-11-21-go-node-migration.md), [modules and System](../superpowers/plans/2026-11-21-modules-and-system-tools.md), [desktop shell, Notch and web](../superpowers/plans/2026-11-21-desktop-shell-notch-and-web.md)). **Requirements:** FR-113–FR-119.

## Clients, node and runners

Every client reaches the node through one API. No client starts or owns a service. The diagrams show the target relationships. The desktop main process connects to the local node over a Unix socket or Windows named pipe (DIW-975). The [migration task rows](../15-roadmap-and-tasks.md#headless-node-go-core-and-one-api-21-november-2026) track each implementation and its evidence.

```mermaid
flowchart TB
  subgraph clients["Clients: no business logic"]
    cli["Command line"]
    desktop["Desktop shell<br/>Electron"]
    notch["Notch process"]
    web["Web client"]
    mobile["iOS and iPadOS<br/>after release 1"]
    mcp["Agents through MCP"]
  end

  subgraph node["Node: one Go binary, runs with no window"]
    api["API<br/>Connect including RunService and RunnerService<br/>HTTP compatibility routes"]
    policy["Policy engine"]
    flows["Workflow interface"]
    sup["Supervisor and<br/>component registry"]
    hub["Runner hub"]
  end

  pg[("PostgreSQL<br/>record and event log")]
  temporal["Temporal<br/>embedded or service"]
  graphdb[("Neo4j<br/>linked memory")]
  modules["Modules<br/>out of process"]
  runner["Runner role<br/>agents, terminals, environments"]

  cli -->|"Local socket or Windows named pipe, or remote API"| api
  desktop -->|"Generated Connect client and StreamEvents"| api
  notch --> api
  web --> api
  mobile --> api
  mcp --> api
  api --> policy
  api --> flows
  api --> pg
  flows --> temporal
  api --> graphdb
  sup --> pg
  sup --> temporal
  sup --> graphdb
  sup --> modules
  modules --> api
  runner --> hub
  hub --> api

  classDef planned stroke-dasharray: 5 5
  class notch,web,mobile,graphdb,modules planned
```

- The runner connects outwards to the hub ([ADR-0015](../adr/0015-runner-identity-and-channel.md)); nothing connects in to a machine.
- A module talks to the node only through the API, with its own scoped token ([ADR-0027](../adr/0027-modules-and-component-manifest.md)).
- The supervisor starts, sizes and stops every managed program, and is what Processes and Resources read ([ADR-0028](../adr/0028-system-tools.md)).
- The local PostgreSQL supervisor escapes the log path when writing its configuration. On restart it repairs an older node-generated block with an unescaped path and preserves other settings.

## The same binary at three sizes

```mermaid
flowchart LR
  subgraph personal["Personal: one machine"]
    p_node["Node<br/>server and runner roles"]
    p_pg[("PostgreSQL")]
    p_graph[("Neo4j<br/>may start on demand")]
    p_node --> p_pg
    p_node --> p_graph
  end

  subgraph team["Team: a server and machines"]
    t_node["Node<br/>server role, Compose"]
    t_pg[("PostgreSQL")]
    t_temporal["Temporal service"]
    t_runner["Node<br/>runner role, one per machine"]
    t_node --> t_pg
    t_node --> t_temporal
    t_runner --> t_node
  end

  subgraph organisation["Organisation: Kubernetes"]
    o_lb["One address"]
    o_api["Node<br/>server role, several copies"]
    o_pg[("Managed PostgreSQL")]
    o_temporal["Temporal cluster"]
    o_store[("Object storage")]
    o_pool["Runner pools"]
    o_lb --> o_api
    o_api --> o_pg
    o_api --> o_temporal
    o_api --> o_store
    o_pool --> o_lb
  end

  classDef planned stroke-dasharray: 5 5
  class p_graph,o_lb,o_api,o_pg,o_temporal,o_store,o_pool planned
```

- **Personal.** DIW-949 tested both arrangements on macOS, Linux and Windows arm64. The accepted personal configuration places Temporal inside the node ([ADR-0026](../adr/0026-replaceable-engines.md)).
- **Organisation.** Several API copies need the runner hub to record connections in PostgreSQL and forward commands between copies ([ADR-0023](../adr/0023-headless-node.md)). This is Community scope.

## One manifest, four readers

```mermaid
flowchart LR
  manifest["Component manifest<br/>identity, programs, resource profile,<br/>licence slot, permissions, contributions"]
  registry["Component registry<br/>in the node"]
  processes["Processes"]
  resources["Resources"]
  licences["Licences"]
  mods["Modules"]

  manifest --> registry
  registry --> processes
  registry --> resources
  registry --> licences
  registry --> mods

  classDef planned stroke-dasharray: 5 5
  class manifest,registry,processes,resources,licences,mods planned
```

## What this page does not show

Inside the server and the runner, the built components are in [components](components.md) and keep their boundaries when they are ported. Trust boundaries are in [security](security.md); the new boundary this proposal adds is between the node and each module, and it is described in [modules](../platform/modules.md#security).

</details>
