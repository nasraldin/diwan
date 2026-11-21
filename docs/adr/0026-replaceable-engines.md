# ADR-0026 · The workflow engine and the knowledge graph sit behind interfaces; Neo4j Community by default

**Status:** Accepted target · 2026-11-22 (owner, DIW-948: all ten records ADR-0023 to ADR-0032 accepted as recommended). Background: Stated by the owner on 21 November 2026 ("Temporal is pluggable, so in future we can replace it"; "for Neo4j we use the open-source version, and a user who has a licence adds it through our licence manager"). It extends [ADR-0002](0002-temporal-for-orchestration.md) and [ADR-0017](0017-platform-data-and-orchestration.md); it does not change which products are chosen. Nothing here is built.

## Context

[ADR-0017](0017-platform-data-and-orchestration.md) fixes the responsibilities: PostgreSQL is the operational authority, Temporal executes durable workflows, Neo4j holds a rebuildable knowledge projection. It left the Neo4j edition, version and terms open, and it describes Temporal as used directly.

Two risks follow from tying the product to a specific engine:

- A workflow engine's programming model reaches into the code that uses it. If business logic is written inside workflow definitions, replacing the engine means rewriting the product.
- Neo4j Community Edition is licensed under GPL version 3 and has no clustering or online backup; the Enterprise Edition needs a commercial licence. A user who owns such a licence should be able to use it.

## Decision

**Workflow engine**

1. Workflow definitions sit behind one narrow internal interface: start, signal, query, timer and cancel.
2. Business logic lives in ordinary services that the workflow calls. A workflow definition only sequences them.
3. The state of record (tasks, runs, approvals, assignments) is in PostgreSQL. It is never held only in the engine's history, so the engine can be emptied and the product still knows where everything stands ([ADR-0017](0017-platform-data-and-orchestration.md)).
4. A conformance test suite defines what an engine must pass: restart in the middle of a workflow, a timer that fires after a restart, an approval that arrives late, cancellation, and at-least-once activities with idempotency keys.
5. **One engine ships: Temporal.** Offering users a choice of engines is a later decision, because each engine doubles the test work.
6. On one machine the node runs Temporal inside its own process against the node's PostgreSQL if the first migration spike proves it on macOS, Linux and Windows; otherwise Temporal runs as a second local program. Team and organisation installations run Temporal as its own service. The development server with SQLite is not used in any installation.

**Knowledge graph**

7. The graph is the product's linked memory: how tasks, runs, code, decisions, documents and people connect. It feeds agent context, impact analysis and routing. Because it is built from the record and not from an agent's session, an agent that is stopped or killed loses no context: the next run reads the same links. It is reached through one internal interface, built from the event log by durable jobs, and can always be rebuilt ([architecture intelligence](../platform/architecture-intelligence.md)).
8. The graph informs; deterministic code decides ([ADR-0003](0003-deterministic-dispatcher.md)). If the graph is stale or stopped, work continues on the record alone. Nothing that must not be lost is stored only in the graph.
9. Access rules are enforced by the API, not by the graph database.
10. **Neo4j Community Edition is the default**, run as a separate managed service ([ADR-0027](0027-modules-and-component-manifest.md)). The node downloads it during setup with its terms shown, or imports it from an offline bundle; it is not linked into the node or shipped inside its binary.
11. A user with a Neo4j commercial licence adds it in Licences ([ADR-0028](0028-system-tools.md)); the node then runs the edition that licence covers.

## Consequences

- Three layers, each with one job: the record (PostgreSQL and the workflow engine), linked memory (Neo4j) and search by meaning (the embeddings store, still an open decision in [target architecture](../architecture/target-architecture.md)).
- Community Edition's missing clustering and online backup are acceptable because the graph is a projection: its backup is the event log.
- A licence review of how Neo4j is distributed is required before the first release that includes it (P01 in the [platform plan](../superpowers/plans/2026-11-10-platform-expansion/README.md)). This record states the engineering position, not a legal conclusion.
- Whether a graph store created under the commercial edition can be read again by the Community edition after a licence expires must be tested. If it cannot, expiry rebuilds the graph from the event log; no operational data is lost either way.
- Neo4j runs on Java and is the heaviest service on one machine. It gets a default size and a user-set limit through Resources, and may be started on demand on a personal installation; the third migration spike measures it.

## Alternatives considered

- **Use Temporal directly everywhere.** Rejected by the owner: a later change of engine would touch all business logic.
- **Ship two workflow engines now.** Rejected: twice the testing for no present need.
- **A lighter or permissively licensed graph database as the default.** Not chosen: the owner selected Neo4j ([ADR-0017](0017-platform-data-and-orchestration.md)). The interface keeps the option open.
- **Keep graph facts in PostgreSQL only.** Rejected in [ADR-0017](0017-platform-data-and-orchestration.md); unchanged.
