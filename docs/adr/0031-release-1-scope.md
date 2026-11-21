# ADR-0031 · Release 1 is the core; the project tools are later modules

**Status:** Accepted target · 2026-11-22 (owner, DIW-948: all ten records ADR-0023 to ADR-0032 accepted as recommended). Background: The owner approved this scope on 21 November 2026 ("for the detailed specification, after we finish the core and release 1 we can revisit; the core is what we should have"; scope list approved; web client in release 1 and the iOS app after it accepted). It orders work; it cancels nothing that is specified.

## Context

The repository specifies far more than can ship first: the lifecycle gaps, the platform plan's forty-four tasks and the project sections ([lifecycle coverage](../platform/lifecycle-coverage.md), [15](../15-roadmap-and-tasks.md)). No release scope was written. The move to a headless node in Go ([ADR-0023](0023-headless-node.md), [ADR-0024](0024-go-for-the-node.md)) is itself a large piece of work, and the owner wants the first release to be the part everything else stands on.

## Decision

**In release 1**

1. The node: server, runner and command line in one binary, installed as a service ([ADR-0023](0023-headless-node.md)).
2. The API with generated clients, full command-line coverage and the MCP server ([ADR-0025](0025-schema-first-api.md)).
3. Users, memberships, sign-in and policy ([ADR-0018](0018-node-authority-and-isolated-execution.md), [ADR-0005](0005-policy-engine.md)).
4. Workspaces, projects, the board, tasks, runs, agents and approvals.
5. Workflows, the event log and the knowledge graph ([ADR-0026](0026-replaceable-engines.md)).
6. The module mechanism and the System area: Processes, Resources, Licences, Modules ([ADR-0027](0027-modules-and-component-manifest.md), [ADR-0028](0028-system-tools.md)).
7. The desktop shell and the Notch ([ADR-0029](0029-thin-desktop-shell.md), [ADR-0030](0030-standalone-notch-process.md)).
8. The web client. It uses the same interface as the desktop and gives access from anywhere, including from a phone through its responsive layout.

**After release 1**

9. The iOS and iPadOS app. It is a separate native code base; building it beside the Go port would slow the core.
10. The five project tools, as first-party tool modules: **Database**, **Design**, **DevOps**, **Security** and **SEO**. Their detailed specifications are revisited then, together with: whether Design covers handoff only or also agents producing designs; the SEO specification, which does not exist ([FR-112](../02-product-requirements.md)); and the order they are built in.

**On hold:** Android, as [ADR-0010](0010-ipad-and-android.md) already says.

**Rule.** Release 1 does not contain the five tools, and it must leave room for them. The extension points they need are part of the release 1 module interfaces and are proved by the System tools: a project section in the navigation; commands and API methods; tools for agents; findings that become work items; links written to the knowledge graph; schedules; a switch per project.

## Consequences

- The existing specifications for those tools stay as written and keep their status: [Database Studio](../platform/database-studio.md), [design handoff](../platform/design-handoff.md), [deployment and releases](../platform/deployment-and-releases.md) and [operations](../platform/operations.md), [project security](../platform/project-security.md). Their tasks are not started before release 1.
- [Project navigation](../platform/project-navigation.md) still shows those sections; in release 1 a section whose tool is not installed is absent, not empty.
- How the five fit the module architecture, and what is left to decide, is kept in [project tools](../platform/project-tools.md).
- Each tool is two layers: one tool module and small provider modules underneath (a driver per database engine, a scanner per kind of finding), which is what lets other people extend a tool without rebuilding it.
- Tools supply checks and views; the core enforces. Gates, deploy approvals and database write permissions stay in the policy engine and the quality engine, so a module cannot weaken a gate.
- The phase plan in [15](../15-roadmap-and-tasks.md) is not rewritten by this record. The [migration plan](../superpowers/plans/2026-11-21-go-node-migration.md) says which existing tasks continue, which are re-homed in the Go node and which wait.

## Alternatives considered

- **Ship the tools inside release 1.** Rejected by the owner: it delays the core.
- **Build the tools into the core later.** Rejected: [ADR-0027](0027-modules-and-component-manifest.md).
- **Ship iOS in release 1.** Not chosen: the responsive web client covers the phone until the native app follows.
