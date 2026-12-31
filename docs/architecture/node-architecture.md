# Node architecture

[ADR-0062](../adr/0062-clean-cutover.md) governs replacement of the running beta. The [target architecture](target-architecture.md) uses a modular Rust core and GPUI desktop. The Go node and Electron client below serve existing consumers until the [cutover gates](../diwan/cutover.md) pass. Their maintenance covers correctness, safety, removal and behavior verification.

## Clients, node and runners

The installed desktop service survives closing the window. The desktop connects over authenticated local IPC or a verified remote connection. The CLI uses the same generated Protobuf services for online commands.

```mermaid
flowchart TD
  desktop["Electron desktop"] -->|"Generated client"| api
  cli["diwan CLI"] -->|"Generated client"| api
  subgraph node["Running Go node"]
    api["Connect services and StreamEvents"] --> runs["Run control"]
    runs --> hub["Runner hub"]
  end
  api --> db[("PostgreSQL")]
  hub -->|"Ordered run events"| db
  runner["Enrolled runner"] -->|"Outbound authenticated channel"| hub
  runner -->|"Per-attempt authorization"| agent["Agent in its worktree"]
```

The [health probe](containers.md) and [runner channel](components.md#runner) have separate consumers. Enrollment uses Connect. The node rejects an incompatible runner protocol before accepting its inventory.

## Deployment boundaries

The [deployment diagrams](deployment.md) distinguish the installed Mac service and Compose from planned placements. The earlier three-size proposal appeared in [ADR-0023](../adr/0023-headless-node.md). Its engine experiment supplied historical measurements only. Qualify replay, cancellation, timers and effect recovery under the [workflow requirements](../diwan/workflow-runtime.md) before selecting a backend.

The [target authority](../diwan/system.md) owns operational writes. [Graph views](../diwan/graph.md) are derived from authorized revisions. During replacement, drain outstanding work, verify restore and fence the old writer before switching. Recovery restores a verified release and its matching data offline.

## One manifest, four readers

[ADR-0027](../adr/0027-modules-and-component-manifest.md) described sharing component metadata across these views. The diagram records that proposal. A view alone justifies no extra process, service, table or adapter.

```mermaid
flowchart LR
  manifest["Component manifest"] -.-> processes["Processes"]
  manifest -.-> resources["Resources"]
  manifest -.-> licences["Licences"]
  manifest -.-> modules["Modules"]
```

See the [record writers](../diwan/review-ownership.md#record-writers) for current ownership and [component lifecycle](../diwan/lifecycle.md) for qualification.
