# ADR-0035 · Configurable installations and on-demand services

Accepted target · 28 December 2026 · DIW-1016 · FR-47, FR-84, FR-116, FR-129–135

## Decision

Offer six starting presets and Custom. For a new personal installation preselect **Personal Balanced**, **Neo4j on demand** and **Majlis**. Keep the existing settings of upgraded users. A recommendation can explain why another preset fits the hardware better. It cannot silently override a choice.

Separate licence edition, deployment topology, preset and per-component configuration. A preset supplies editable starting values. It grants no authority, fixes no layout and creates no paid tier. Users can select Neo4j during Personal Lite setup or later. Show the result as Personal Lite (customized). Keep SQLite unless the user separately changes the operational store.

Adopt the [setup and preset contract](../diwan/setup.md), including custom presets, configuration transfer, organization presets, an AI configuration assistant, a component marketplace and portable offline installation. The [lifecycle engine](../diwan/lifecycle.md) owns change planning, safe activation and recovery. These are product decisions. The precise manifest fields, example limits and interface wording remain implementation proposals.

## Relationship to earlier decisions

- [ADR-0033](0033-diwan.md) retains one operational authority. Personal SQLite is the normal starting point. Personal Pro starts with PostgreSQL. Team and distributed authorities require PostgreSQL.
- [ADR-0034](0034-knowledge-graph.md) retains primary Neo4j and lightweight Relational Graph. This record replaces the earlier Personal Advanced label and fixed profile descriptions. Managed Neo4j starts on demand by default. An operator may explicitly pin a server service. A remote endpoint remains under its owner's control.
- [ADR-0027](0027-modules-and-component-manifest.md) and [ADR-0028](0028-system-tools.md) provide component manifests and resource controls. Use those boundaries. Sizing suggestions and the FR-81 autonomy presets remain independent of installation presets.
- [Workspace styles](../diwan/workspaces.md) stay independent. Changing a preset preserves the user's chosen layout, agent identities, project history and grants.

## Consequences

Test defaults and supported overrides rather than building seven products. Disclose missing dependencies, operating costs, restarts and limits before activation. Reject unsafe combinations and preserve the working revision on failure. No graph comparison or workflow engine decision follows from this record. The beta installer and published binaries are unchanged.
