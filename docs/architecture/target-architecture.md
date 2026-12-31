# Target architecture

[ADR-0062](../adr/0062-clean-cutover.md) governs the transition from the [running beta](containers.md). The [cutover register](../diwan/cutover.md) names the last consumer of each implementation and the checks required to replace it.

## Target containers

Deploy one modular Rust core for a local installation or a team authority. Clients use the same generated service contract. Local IPC and authenticated remote connections have different trust boundaries. The boxes inside the authority are responsibilities within one process.

```mermaid
flowchart TD
  desktop["GPUI desktop and diwan CLI"] -->|"Local IPC or authorized remote connection"| api
  clients["Web and iOS"] -->|"Authorized connection"| api
  subgraph core["Rust authority"]
    api["Generated service boundary"] --> policy["Identity and policy"]
    policy --> commands["Domain commands"]
    commands --> jobs["Durable effects and delivery"]
  end
  commands -->|"One transaction"| db[("Local SQLite or team PostgreSQL")]
  db -->|"Committed revisions"| projection[("Neo4j or lightweight relational projection")]
  runner["Enrolled runner"] -->|"Outbound session and ordered events"| api
  jobs -->|"Leased attempt"| runner
  runner -->|"Local admission"| tool["Isolated agent and worktree"]
```

[Storage](../diwan/storage.md) owns durable revisions. [Graph projections](../diwan/graph.md#data-flow) cannot grant permission or schedule work. Qualify a workflow backend against the [delivery gates](../diwan/delivery.md) before adding it to the deployment.

## Supervision components (planned)

```mermaid
flowchart TD
  intent["Proposed action"] --> check{"Current policy and approval valid?"}
  check -->|"No"| stop["Hold or deny"]
  check -->|"Yes"| reserve["Commit revision, reserve and effect key"]
  reserve --> lease["Dispatch one fenced attempt"]
  lease --> result{"Observed outcome"}
  result -->|"Unknown"| reconcile["Reconcile the original effect"]
  reconcile -->|"Still uncertain"| stop
  reconcile -->|"Definitive outcome"| settle
  result -->|"Definitive outcome"| settle["Settle once and append evidence"]
```

Apply the [writer table](../diwan/review-ownership.md#record-writers) and [reservation rules](../diwan/controls.md#reserve-before-dispatch). A missing reply keeps exposure reserved. A retry needs evidence that the previous attempt cannot take effect or a provider guarantee for the same effect key.

## Assistant and notifications (planned)

```mermaid
flowchart LR
  request["Assistant or integration"] --> proposal["Typed proposal"]
  proposal --> policy{"Current policy"}
  policy -->|"Approval required"| review["Authenticated review"]
  review -->|"Bound decision"| policy
  policy -->|"Allowed"| command["Domain command"]
  policy -->|"Denied or expired"| stop["No effect"]
  command --> event["Committed event"]
  event --> notify["Scoped notification"]
```

Delivery receipts never constitute approval. Revalidate identity, scope, revision and expiry when committing a decision. A channel can direct the owner to review a protected action without acquiring permission to approve it.
