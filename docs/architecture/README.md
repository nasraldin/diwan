# Architecture diagrams

> **Status:** added 11 November 2026 (PR #49), drawn from the source at that date. The text docs stay the specification: [03](../03-architecture.md) for components and flows, [04](../04-domain-model.md) for entities, [14](../14-security-and-privacy.md) for security. When a diagram and a doc disagree, the doc wins and the diagram is fixed.

Each diagram marks what exists:

- **built**: in the source and covered by tests;
- **partial**: in the source, with part of its documented behaviour missing;
- **planned**: specified, not built. Planned elements use dashed lines.

The [implementation snapshot](../15-roadmap-and-tasks.md#current-implementation-snapshot) has the evidence for each status.

| Diagram | Shows | Level |
|---|---|---|
| [System context](system-context.md) | Diwan, the people who use it and the systems around it | C4 level 1 |
| [Containers](containers.md) | The processes and stores that make up Diwan, built and planned | C4 level 2 |
| [Components](components.md) | Inside the server, the runner and the desktop control plane | C4 level 3 |
| [Deployment](deployment.md) | Where each container runs: one Mac, a server with Compose, and the multi-node target | Deployment |
| [Data](data.md) | The PostgreSQL tables that exist today, and how they relate | Entity–relationship |
| [Security](security.md) | Trust boundaries, what crosses them, and which controls are enforced | Trust boundaries |
| [Lifecycles](lifecycles.md) | Run state as implemented; work item and approval states as planned | State machines |
| [Scenarios](scenarios.md) | First run, starting a run, pause and resume, a lost machine, an agent question | Sequence |

Other diagrams stay with the text they illustrate: the three planes and the target task flow in [03 §1](../03-architecture.md#1-three-planes) and [03 §3.1](../03-architecture.md#31-task-execution), the full target entity map in [04 §1](../04-domain-model.md#1-entity-map), the first-run steps in [17](../17-first-run-and-project-lifecycle.md), and the platform plan's task graph in [15](../15-roadmap-and-tasks.md#plan-dependency-graph).

## Keeping them current

- A pull request that changes a container, a component boundary, a table, a state or a flow updates the diagram in the same pull request ([engineering standards §3](../engineering/engineering-standards.md#3-before-you-open-or-update-a-pull-request)).
- Diagrams are Mermaid in Markdown, so they render on GitHub and diff as text. `pnpm check:governance` checks that each block starts with a known diagram type and that this index lists every page.
- Name things as the code and [glossary](../glossary.md) do.
