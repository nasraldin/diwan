# Project tools: Database, Design, DevOps, Security and SEO as modules

**Status:** Proposed — the owner decided on 21 November 2026 that these five tools are added to the architecture as tools and that their detailed specifications are revisited after release 1. Community scope; not built. Decision [ADR-0031](../adr/0031-release-1-scope.md) (accepted target, 22 November 2026), built on [ADR-0027](../adr/0027-modules-and-component-manifest.md). No new task: each tool's existing tasks keep their keys and wait for release 1. This page does not replace any tool's specification; it says how the five fit the module architecture and what is still to decide.

**Scope diagram:** [one manifest, four readers](../architecture/node-architecture.md#one-manifest-four-readers); the tools are components of the *tool* kind.

## Purpose

Keep in one place what was agreed about the five tools, so nothing is lost between now and the work after release 1.

## Where each one stands

| Tool | Specification today | State | Gap |
|---|---|---|---|
| Database | [Database Studio](database-studio.md), [intelligence and databases](intelligence-and-databases.md) (FR-66–67) | Accepted Community scope; not built | None found |
| Design | [Design handoff](design-handoff.md) (FR-104): a design file to work items, and a visual check of the built screen against its frame | Approved in direction; not built | The specification covers handoff. Agents producing designs in the design tool, shown in the project, is not specified |
| DevOps | [Deployment and releases](deployment-and-releases.md); [operations](operations.md) (FR-100) | Delivery specified; operations approved in direction; not built | None found |
| Security | [Project security](project-security.md) (FR-97), open-source scanners only | Approved in direction; not built; first screen drawn (DIW-816) | None found |
| SEO | [FR-112](../02-product-requirements.md), a placeholder | No specification | Everything: DIW-916 writes it or records that it is dropped |

All five live inside each project, and the sidebar becomes the project's navigation when a project opens ([project navigation](project-navigation.md)).

## How each is built

Each tool has two layers, so adding a database engine or a scanner means writing one small provider and not a whole tool.

| Tool | Tool module: views, commands, tools for agents | Provider modules underneath |
|---|---|---|
| Database | Studio, schema view, query runner | One driver per database engine |
| Design | Frames linked to work items, visual comparison | Design connectors |
| DevOps | Environments, releases, health, incidents | Delivery targets, monitoring connectors |
| Security | Findings, bill of materials, gates | Scanners for dependencies, secrets and code |
| SEO | Site health, findings as work items | Crawlers and audit engines |

## What every tool gets from the core

These are the extension points release 1 must provide ([modules](modules.md#what-a-tool-can-add), DIW-984):

- A project section in the navigation, from one view bundle on desktop and web.
- Commands and API methods, by the parity rule ([ADR-0023](../adr/0023-headless-node.md)).
- Tools for agents: an agent can read a schema, fetch a frame, check a deployment or read findings through the same module. A tool only people can use misses the purpose of the platform.
- Findings that become work items with their evidence.
- Links written to the knowledge graph: this finding belongs to that release, that code and that work item ([ADR-0026](../adr/0026-replaceable-engines.md)).
- Schedules, through [automations](automations.md).
- A switch per project, and sizes in [Resources](system-resources.md).

## What stays in the core

Tools supply checks and views; the core enforces.

- Security gates, deploy approvals and database write permissions go through the policy engine and the quality engine. A module cannot weaken a gate or approve its own action.
- Scans and database queries run in the isolated environments, with secrets scoped to the task.
- A tool that is not installed leaves no empty section in the project navigation.

## Decided to revisit after release 1

| Question | Recommendation recorded on 21 November 2026 |
|---|---|
| The detailed specification of each tool | Review each against the module interfaces once they exist |
| Design scope: handoff only, or also agents producing designs | Not decided. The second is a larger feature with its own specification |
| The SEO specification | Write it first of all: what it audits, how findings become work items, and which projects it applies to |
| The order the tools are built in | Security first, because agents ship code fast and vulnerabilities ship with it; then DevOps, Database, Design, and SEO last |
