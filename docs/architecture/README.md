# Architecture diagrams

## Current target diagrams

### Security and execution isolation

[ADR-0037](../adr/0037-security.md) · [SEC01–60](../diwan/registries.md#security-views) · [Qualification](../diwan/security-benchmarks.md)

| Question | Planned diagram |
|---|---|
| What can a team access on a laptop? | [Local enforcement](../diwan/security.md#enrollment-and-local-control) |
| Which rule wins? | [Authorization](../diwan/security.md#permission-resolution) |
| What if the VM is missing? | [Provider selection](../diwan/isolation.md#provider-selection) |
| Who holds the token? | [Broker sequence](../diwan/data-trust.md#credential-broker) |
| Can a file leave the project? | [Egress checks](../diwan/data-trust.md#network-policy) |
| What if a lesson is wrong? | [Knowledge states](../diwan/data-trust.md#knowledge-integrity) |
| Can an update expand access? | [Extension lifecycle](../diwan/data-trust.md#extensions-and-protected-views) |
| Which work continues during containment? | [Incident recovery](../diwan/security-operations.md#the-unattended-laptop) |
| What happens during a network partition? | [Stop and revoke](../diwan/security-operations.md#stop-and-revoke) |


[Visual guide with 221 illustrated examples](../diwan/visuals/README.md) · [Try the bilingual Posta simulation](../diwan/visuals/README.md#try-the-posta-example)

[ADR-0038](../adr/0038-resources.md) · [Adaptive admission](../diwan/resources.md) · [Lifecycle](../diwan/resource-lifecycle.md) · [Ten features and CLI](../diwan/resource-operations.md) · [48 resource views](../diwan/resource-registry.md) · [Performance goals and evidence](../diwan/performance.md) · [Interactive resource guide](../diwan/visuals/README.md#try-the-resource-examples)

[ADR-0039](../adr/0039-storage.md) · [Storage engine](../diwan/storage.md) · [Lifecycle and recovery](../diwan/data-lifecycle.md) · [Adaptive Sync](../diwan/synchronization.md) · [Retrieval](../diwan/retrieval.md) · [Ten features and CLI](../diwan/storage-operations.md) · [48 storage views](../diwan/storage-registry.md) · [Benchmarks](../diwan/storage-benchmarks.md) · [Storage lab](../diwan/visuals/README.md#try-the-storage-examples)

[ADR-0040](../adr/0040-ai-routing.md) · [AI providers](../diwan/ai-providers.md) · [Balanced routing](../diwan/ai-routing.md) · [Context and local models](../diwan/ai-context.md) · [Cost and recovery](../diwan/ai-economics.md) · [Features and CLI](../diwan/ai-operations.md) · [48 AI views](../diwan/ai-registry.md) · [Evaluation](../diwan/ai-benchmarks.md) · [AI lab](../diwan/visuals/README.md#try-the-ai-examples)

[ADR-0041](../adr/0041-extensions.md) · [Extensions](../diwan/extensions.md) · [Tools and MCP](../diwan/tooling.md) · [Skills](../diwan/skills.md) · [Features and CLI](../diwan/extension-operations.md) · [48 extension views](../diwan/extension-registry.md) · [Benchmark](../diwan/extension-benchmarks.md) · [Extension lab](../diwan/visuals/README.md#try-the-extension-examples)

[ADR-0042](../adr/0042-communication.md) · [Communication and API](../diwan/communication.md) · [Recovery](../diwan/network-recovery.md) · [Events and transfers](../diwan/network-streams.md) · [Profiles and CLI](../diwan/network-operations.md) · [48 network views](../diwan/network-registry.md) · [Qualification](../diwan/network-benchmarks.md) · [Network lab](../diwan/visuals/README.md#try-the-network-examples)

[ADR-0043](../adr/0043-observability.md) · [Health](../diwan/observability.md) · [Telemetry](../diwan/telemetry.md) · [Self-healing](../diwan/self-healing.md) · [SLOs and CLI](../diwan/reliability-operations.md) · [48 reliability views](../diwan/reliability-registry.md) · [Performance Inspector](../diwan/reliability-benchmarks.md) · [Reliability lab](../diwan/visuals/README.md#try-the-reliability-examples)

[ADR-0044](../adr/0044-distribution.md) · [Installation](../diwan/distribution.md) · [Deployment](../diwan/distribution-deployment.md) · [Updates](../diwan/distribution-updates.md) · [Migration](../diwan/distribution-migration.md) · [Operations](../diwan/distribution-operations.md) · [48 distribution views](../diwan/distribution-registry.md) · [Release gates](../diwan/distribution-benchmarks.md) · [Distribution lab](../diwan/visuals/README.md#try-the-distribution-examples)

[ADR-0045](../adr/0045-recovery.md) · [Backup](../diwan/recovery.md) · [Profiles and HA](../diwan/recovery-profiles.md) · [Keys and drills](../diwan/recovery-trust.md) · [Continuity](../diwan/recovery-continuity.md) · [Recovery Center](../diwan/recovery-operations.md) · [48 recovery views](../diwan/recovery-registry.md) · [Benchmark](../diwan/recovery-benchmarks.md) · [Recovery lab](../diwan/visuals/README.md#try-the-recovery-examples)

[ADR-0046](../adr/0046-identity.md) · [Identity](../diwan/identity.md) · [Agent ownership and sharing](../diwan/identity-sharing.md) · [Access](../diwan/identity-access.md) · [Administration](../diwan/identity-administration.md) · [Workspace and CLI](../diwan/identity-operations.md) · [48 identity views](../diwan/identity-registry.md) · [Benchmark](../diwan/identity-benchmarks.md) · [Identity lab](../diwan/visuals/README.md#try-the-identity-examples)

[ADR-0047](../adr/0047-workspace.md) · [Design system](../diwan/ui-design.md) · [Agent packages](../diwan/ui-packages.md) · [Live switching](../diwan/ui-runtime.md) · [12 features](../diwan/ui-operations.md) · [48 UI views](../diwan/ui-registry.md) · [Benchmark](../diwan/ui-benchmarks.md) · [Workspace lab](../diwan/visuals/README.md#try-the-workspace-examples)

[ADR-0048](../adr/0048-sessions.md) · [Sessions](../diwan/sessions.md) · [Chat](../diwan/session-chat.md) · [Streams](../diwan/session-streams.md) · [Terminal](../diwan/session-terminal.md) · [Recovery](../diwan/session-recovery.md) · [12 features and 6 profiles](../diwan/session-operations.md) · [48 session views](../diwan/session-registry.md) · [Benchmark](../diwan/session-benchmarks.md) · [Session lab](../diwan/visuals/README.md#try-the-session-examples)

[ADR-0049](../adr/0049-projects.md) · [Projects and boards](../diwan/projects.md) · [Git](../diwan/project-git.md) · [Worktrees](../diwan/project-worktrees.md) · [Conflicts](../diwan/project-conflicts.md) · [Integration](../diwan/project-integration.md) · [12 features and 6 profiles](../diwan/project-operations.md) · [48 project views](../diwan/project-registry.md) · [Benchmark](../diwan/project-benchmarks.md) · [Project lab](../diwan/visuals/README.md#try-the-project-examples)

[ADR-0050](../adr/0050-environments.md) · [Execution environments](../diwan/environments.md) · [Providers and Marsa](../diwan/environment-providers.md) · [Provisioning](../diwan/environment-provisioning.md) · [Resources](../diwan/environment-resources.md) · [Continuity](../diwan/environment-continuity.md) · [12 features and 6 profiles](../diwan/environment-operations.md) · [48 environment views](../diwan/environment-registry.md) · [Benchmark](../diwan/environment-benchmarks.md) · [Environment lab](../diwan/visuals/README.md#try-the-environment-examples)

[ADR-0051](../adr/0051-quality.md) · [Quality Engine](../diwan/quality.md) · [Integrity](../diwan/quality-integrity.md) · [Regression](../diwan/quality-regression.md) · [Review and evidence](../diwan/quality-review.md) · [Platform testing](../diwan/quality-platforms.md) · [12 features and 6 profiles](../diwan/quality-operations.md) · [48 quality views](../diwan/quality-registry.md) · [Benchmark](../diwan/quality-benchmarks.md) · [Quality lab](../diwan/visuals/README.md#try-the-quality-examples)

[ADR-0052](../adr/0052-delivery.md) · [Delivery Engine](../diwan/devops.md) · [CI/CD and releases](../diwan/devops-pipelines.md) · [Infrastructure](../diwan/devops-infrastructure.md) · [Authority](../diwan/devops-authority.md) · [Health and recovery](../diwan/devops-recovery.md) · [12 features and 6 profiles](../diwan/devops-operations.md) · [48 delivery views](../diwan/devops-registry.md) · [Benchmark](../diwan/devops-benchmarks.md) · [Delivery lab](../diwan/visuals/README.md#try-the-delivery-examples)

[ADR-0053](../adr/0053-infrastructure.md) · [Infrastructure Engine](../diwan/infrastructure.md) · [Inventory](../diwan/infrastructure-inventory.md) · [Platforms](../diwan/infrastructure-platforms.md) · [Forecasts and costs](../diwan/infrastructure-intelligence.md) · [Authority](../diwan/infrastructure-authority.md) · [12 features and 6 profiles](../diwan/infrastructure-operations.md) · [48 views](../diwan/infrastructure-registry.md) · [Benchmark](../diwan/infrastructure-benchmarks.md) · [Operations lab](../diwan/visuals/README.md#try-the-infrastructure-examples)

[ADR-0054](../adr/0054-interaction.md) · [Interaction Engine](../diwan/interaction.md) · [Browser and desktop](../diwan/interaction-surfaces.md) · [Privacy and control](../diwan/interaction-authority.md) · [Visual QA](../diwan/interaction-vision.md) · [Verification and recovery](../diwan/interaction-continuity.md) · [Learning and profiles](../diwan/interaction-operations.md) · [48 views](../diwan/interaction-registry.md) · [Benchmark](../diwan/interaction-benchmarks.md) · [Interaction lab](../diwan/visuals/README.md#try-the-interaction-examples)

[ADR-0055](../adr/0055-workflows.md) · [Workflow Engine](../diwan/workflows.md) · [Authoring](../diwan/workflow-authoring.md) · [Triggers](../diwan/workflow-events.md) · [Schedules](../diwan/workflow-scheduling.md) · [Runtime](../diwan/workflow-runtime.md) · [Recovery](../diwan/workflow-recovery.md) · [Authority](../diwan/workflow-authority.md) · [Center](../diwan/workflow-operations.md) · [48 views](../diwan/workflow-registry.md) · [Benchmark](../diwan/workflow-benchmarks.md) · [Lab](../diwan/visuals/README.md#try-the-workflow-examples)

[Security architecture](../diwan/security.md) · [Try device sharing, permissions and isolation](../diwan/visuals/README.md#try-the-security-examples)

### Supervisor and task orchestration

[Decision](../adr/0036-supervision.md) · [21-day exercise](../diwan/supervision.md#a-21-day-acceptance-exercise) · [48 supervisor views](../diwan/registries.md#supervisor-views)

| Question | Diagram |
|---|---|
| Who decides and who executes? | [Who makes the decision?](../diwan/supervision.md#who-makes-the-decision) |
| Which supervisor owns each level? | [Delegation and accountability](../diwan/supervision.md#delegation-and-accountability) |
| When does a plan change? | [Rolling plans](../diwan/supervision.md#rolling-plans) |
| What can run while the engine is blocked? | [Parallel work and integration](../diwan/supervision.md#parallel-work-and-integration) |
| How do attempts reach acceptance? | [Task transitions](../diwan/supervision.md#task-transitions) |
| Can a proposed action run? | [Can Diwan act?](../diwan/controls.md#can-diwan-act) |
| How is double spending prevented? | [Reserve before dispatch](../diwan/controls.md#reserve-before-dispatch) |
| What proves completion? | [Evidence gates](../diwan/controls.md#evidence-gates) |
| How does the supervisor repair a stall? | [When a live agent stops making progress](../diwan/continuity.md#when-a-live-agent-stops-making-progress) |
| How does a successor recover? | [Restart without a conversation](../diwan/continuity.md#restart-without-a-conversation) |
| Where do the eight extra capabilities fit? | [Eight additional capabilities](../diwan/continuity.md#eight-additional-capabilities) |
| How do we qualify a release? | [Run sequence](../diwan/supervisor-benchmarks.md#run-sequence) |

### Installation and configuration · ADR-0035

| Question | Diagram |
|---|---|
| How do I start or join a team? | [First launch](../diwan/setup.md#first-launch) |
| Which starting point fits my work? | [Six presets and Custom](../diwan/setup.md#choose-a-preset) |
| Which settings can I change? | [Defaults, overrides and policy](../diwan/setup.md#what-a-preset-actually-changes) |
| How do imports, AI and packages enter the same flow? | [Six configuration features](../diwan/setup.md#six-configuration-features) |
| Which module manages each step? | [Twelve responsibilities](../diwan/lifecycle.md#who-owns-a-change) |
| When does the graph start and stop? | [Neo4j on demand](../diwan/lifecycle.md#when-does-neo4j-run) |
| How does Diwan react to pressure? | [Hardware and resources](../diwan/lifecycle.md#hardware-and-resource-pressure) |
| Can I change deployments safely? | [Migration and rollback](../diwan/lifecycle.md#change-configuration-without-starting-over) |

### Architecture and execution

- [Primary Neo4j and lightweight Relational Graph projections](../diwan/graph.md#data-flow)

- [System and authority boundaries](../diwan/system.md)
- [Fenced transfer between runners](../diwan/transfer.md)
- [Presentation layers and style preview](../diwan/workspaces.md)

## Baseline diagrams and earlier proposals

> **Status:** added 11 November 2026 (PR #49), drawn from the source at that date. The text docs stay the specification: [03](../03-architecture.md) for components and flows, [04](../04-domain-model.md) for entities, [14](../14-security-and-privacy.md) for security. When a diagram and a doc disagree, the doc wins and the diagram is fixed.

Each diagram marks what exists:

- **built**: in the source and covered by tests;
- **partial**: in the source, with part of its documented behaviour missing;
- **planned**: specified, not built. Planned elements use dashed lines.
- **proposed**: depends on a decision that is still open. The page names the decision; today that is the embeddings store ([platform features](platform-features.md#architecture-intelligence-and-retrieval)) and the open items listed under [target containers](target-architecture.md#target-containers).

The [implementation snapshot](../15-roadmap-and-tasks.md#current-implementation-snapshot) has the evidence for each status.

| Diagram | Shows | Level |
|---|---|---|
| [System context](system-context.md) | Diwan, the people who use it and the systems around it | C4 level 1 |
| [Containers](containers.md) | The processes and stores that make up Diwan, built and planned | C4 level 2 |
| [Components](components.md) | Inside the server, the runner and the desktop control plane | C4 level 3 |
| [Deployment](deployment.md) | Where each container runs: one Mac, a server with Compose, and the multi-node target | Deployment |
| [Data](data.md) | The PostgreSQL tables that exist today and how they relate; every store and what it is the authority for | Entity–relationship, data flow |
| [Security](security.md) | Trust boundaries and what crosses them; where authorisation is enforced; where each secret lives; how agents that change this repository are controlled | Trust boundaries |
| [Lifecycles](lifecycles.md) | Built: run, runner connection, session. Planned: work item, approval, provider account. Process: task status | State machines |
| [Scenarios](scenarios.md) | An index of every primary journey; built: first run, enrolling a machine, starting a run, pause and resume, a lost machine, an agent question; planned: creating a project, approval, provider handoff, offline use | Sequence, flowchart |
| [Target architecture](target-architecture.md) | The approved target: containers, the supervision components, the Assistant and notifications. Planned | C4 levels 2 and 3 |
| [Node architecture](node-architecture.md) | Proposed: every client on one API, the node and its roles, the same binary at three sizes, and the one manifest that Processes, Resources, Licences and Modules read. Planned | C4 level 2, deployment |
| [Platform feature scope](platform-features.md) | One diagram per platform domain: policy and grants, execution environments, collaboration, quality, files and databases, intelligence, delivery, connectors, editions. Planned | Mixed |
| [Public site](../../website/README.md#build-and-boundary) | Static generation and GitHub Pages publication on main (DIW-1015) | Data flow |
| [Traceability](traceability.md) | Component → specification → plan → task → tests, and the scope diagram of every platform task | Tables |

Other diagrams stay with the text they illustrate: the three planes and the target task flow in [03 §1](../03-architecture.md#1-three-planes) and [03 §3.1](../03-architecture.md#31-task-execution), the full target entity map in [04 §1](../04-domain-model.md#1-entity-map), the first-run steps in [17](../17-first-run-and-project-lifecycle.md), the platform plan's task graph in [15](../15-roadmap-and-tasks.md#plan-dependency-graph), and, for two approved features that are not built, the [run details data flow](../platform/run-details-and-context.md#how-the-data-flows) and the [two ways to share a run](../platform/run-sharing.md#the-two-ways-to-share) and [what each composer control reads and sets](../platform/composer.md#what-each-control-reads-and-sets), [where each setting is stored and enforced](../platform/settings.md#where-each-setting-is-stored-and-enforced) [where activity and Library data comes from](../platform/activity-and-library.md#where-the-data-comes-from) and [how an extension gets from a marketplace to a run](../platform/extensions.md#from-a-marketplace-to-a-run).

## How to read them

Start at the [system context](system-context.md), then [containers](containers.md) for what exists and [target architecture](target-architecture.md) for where it is going. For a task, open [traceability](traceability.md): it names the components the task owns and its scope diagram. Then read the [lifecycle](lifecycles.md) and [scenario](scenarios.md) for the states and flows it touches, and [security](security.md) for the boundaries it crosses. The notation and rules are in [documentation standards §4](../engineering/documentation-standards.md#4-diagrams).

## Keeping them current

- A pull request that changes a container, a component boundary, a table, a state or a flow updates the diagram in the same pull request ([engineering standards §8](../engineering/engineering-standards.md#8-before-you-open-or-update-a-pull-request)).
- Diagrams are Mermaid in Markdown, so they render on GitHub and diff as text. `pnpm check:governance` checks that each block starts with a known diagram type, that this index lists every page, that every platform specification and task links a diagram, and that the data diagram names the latest migration. `pnpm check:mermaid` parses every block. Neither renders for review: look at a changed diagram before you push.
- Name things as the code and [glossary](../glossary.md) do.
