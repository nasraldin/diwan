# Modules and System tools Implementation Plan

> **For whoever implements this:** follow [`AGENTS.md`](../../../AGENTS.md) and the [engineering standards](../../engineering/engineering-standards.md). One task is one pull request, made by the session that owns it. No skill is required: none is adopted ([AI skills](../../engineering/ai-skills.md)). Steps use checkbox (`- [ ]`) syntax.

**Goal:** everything the node manages declares itself in one manifest; anyone can add a module without rebuilding the platform; and the user can see, size and license every program the platform runs, through Processes, Resources and Licences, which are themselves the first modules.

**Spec:** [modules](../../platform/modules.md) (FR-114), [Processes](../../platform/system-processes.md) (FR-115), [Resources](../../platform/system-resources.md) (FR-116), [Licences](../../platform/system-licences.md) (FR-117). Decisions: [ADR-0026](../../adr/0026-replaceable-engines.md), [ADR-0027](../../adr/0027-modules-and-component-manifest.md), [ADR-0028](../../adr/0028-system-tools.md). Diagram: [one manifest, four readers](../../architecture/node-architecture.md#one-manifest-four-readers).

**Plan status:** proposed on 21 November 2026 from the owner's decisions of 20–21 November; the records it rests on were accepted on 22 November 2026 (DIW-948). No implementation task is approved yet and nothing is built. Every task here needs the Go node of the [migration plan](2026-11-21-go-node-migration.md); the first dependency of each names the task it waits for.

**Architecture:** a component registry in the node, fed by manifests; a module host that installs, runs and scopes modules as separate programs; three bundled tool modules built only on the public API; the knowledge graph as a managed service behind an interface.

## What exists today

| Area | Today | Source |
|---|---|---|
| Agent content: registry, sources, review, pinning | Specified; not built (DIW-501, DIW-806–813) | [extensions](../../platform/extensions.md), [09](../../09-skills-and-plugins.md) |
| Supervision of PostgreSQL, Temporal and the API, with process records | Built, inside the desktop app | `apps/desktop/src/control-plane` |
| Enterprise extension interfaces | Requirements; mechanism open (P40) | [24](../../24-extensions-and-distributions.md) |
| Resource limits | One sentence each | [execution environments](../../platform/execution-environments.md), [architecture intelligence](../../platform/architecture-intelligence.md) |
| Third-party licences | Nothing | — |
| Knowledge graph | Specified (P28–P30); not built | [architecture intelligence](../../platform/architecture-intelligence.md) |

## Global constraints

- **The System tools use only the public API.** A first-party tool that needs a private call is a defect in the API: fix the API, do not add the private call. A test fails when a bundled tool imports anything from the node's internal packages.
- **Out of process, scoped, policy-checked.** No module code runs inside the node. Every module call is authenticated as the module, checked against its grant and against policy, and recorded.
- **One install path.** Modules use the staging, review, approve and pin steps of [extensions](../../platform/extensions.md). No task adds a second path.
- **Honest limits.** Resources never shows a limit as harder than the operating system makes it.
- **Both languages, both modes, three systems.** Every view ships EN-LTR and AR-RTL snapshots in light and dark; every process, limit and service action has a tested branch for macOS, Linux and Windows.
- **Neutral names** ([ADR-0022](../../adr/0022-product-name-in-one-place.md)); strings by [19](../../19-voice-and-copy.md); new terms in the [glossary](../../glossary.md) with their catalog keys.
- **Release 1 leaves room for the project tools** without containing them ([ADR-0031](../../adr/0031-release-1-scope.md)).

## Order

```mermaid
flowchart LR
  T969["DIW-969<br/>supervisor"]
  T967["DIW-967<br/>policy"]
  T951["DIW-951<br/>Neo4j spike"]
  T995["DIW-995<br/>System designs"]
  T979["DIW-979<br/>manifest and registry"]
  T980["DIW-980<br/>module host"]
  T981["DIW-981<br/>module permissions"]
  T982["DIW-982<br/>views in frames"]
  T983["DIW-983<br/>commands, methods,<br/>agent tools"]
  T984["DIW-984<br/>extension points for<br/>project tools"]
  T985["DIW-985<br/>managed services"]
  T986["DIW-986<br/>Processes"]
  T987["DIW-987<br/>Processes views"]
  T988["DIW-988<br/>Resources"]
  T989["DIW-989<br/>Resources views"]
  T990["DIW-990<br/>Licences"]
  T991["DIW-991<br/>Licences views"]
  T992["DIW-992<br/>knowledge graph"]
  T993["DIW-993<br/>module SDKs"]
  T994["DIW-994<br/>Modules view"]

  T969 --> T979
  T979 --> T980
  T967 --> T981
  T980 --> T981
  T981 --> T982
  T981 --> T983
  T983 --> T984
  T979 --> T985
  T979 --> T986
  T982 --> T987
  T986 --> T987
  T985 --> T988
  T982 --> T989
  T988 --> T989
  T985 --> T990
  T982 --> T991
  T990 --> T991
  T951 --> T992
  T985 --> T992
  T983 --> T993
  T982 --> T994
  T995 --> T987
  T995 --> T989
  T995 --> T991
  T995 --> T994

  classDef other stroke-dasharray: 5 5
  class T969,T967,T951,T995 other
```

Dashed tasks belong to other plans. After DIW-979, the registry-only parts (DIW-985, DIW-986, DIW-988, DIW-990) and the module host line (DIW-980–984) own different folders and may run in parallel.

## DIW-979: Component manifest and registry

**Outcome:** every managed program is in one registry, described by one manifest. **Depends on:** DIW-969. **Size:** M. **Files:** `proto/` (manifest and registry messages), `node/internal/components`.

**Interfaces:** the manifest fields of [modules](../../platform/modules.md#the-manifest); registry methods to list, read and watch components.

**Acceptance cases**

- The node's own services (API, PostgreSQL, workflow engine) appear in the registry from built-in manifests.
- A manifest with an unknown field, a missing minimum or a malformed version is refused with a stable error key.
- The registry survives a restart and matches the supervisor's process records.

## DIW-980: Module host: install, review, pin and run

**Outcome:** a module can be installed from a folder or a Git repository and runs as its own program. **Depends on:** DIW-979. **Size:** M. **Files:** `node/internal/modules`. It implements the staging and pinning model of DIW-807 and DIW-809 for modules; it does not replace those tasks for agent content.

**Acceptance cases**

- Nothing from a module runs before approval; the review lists every program and permission from the manifest.
- What runs is the pinned digest; a changed file is refused.
- A module gets a token scoped to its grant; the token cannot call a method outside it.
- A failing module is restarted with growing delay, then stopped and reported; removing it revokes its token and removes its contributions.

## DIW-981: Module permissions in the policy catalogue

**Outcome:** a written vocabulary of what a module may ask for, and `module.install` as an action. **Depends on:** DIW-967, DIW-980. **Size:** S. **Files:** `node/internal/policy`, [07](../../07-settings-and-policies.md), [modules](../../platform/modules.md).

**Acceptance cases:** each permission kind (methods, project scopes, secrets, network destinations, files) has a refusal test; a lock at a wider scope holds over a module's grant; Lockdown stops every module that is not built in.

## DIW-982: Views in isolated frames

**Outcome:** a module's view appears on desktop and web from one bundle. **Depends on:** DIW-981. **Size:** M. **Files:** `packages/ui` (the frame host), `apps/desktop`, the web client.

**Acceptance cases**

- The frame receives tokens, language, direction and mode, and nothing else from the host page; a view cannot read the host page or another view.
- A view reaches data only through its module's methods, with the user's permissions narrowed to the module's grant.
- Text the module supplies is rendered inertly and bounded.
- Snapshots in both languages and both modes for a sample view.

## DIW-983: Commands, API namespace and tools for agents

**Outcome:** a module can add commands, methods in its own namespace and MCP tools. **Depends on:** DIW-981. **Size:** M. **Files:** `node/internal/modules`, `node/internal/cli`.

**Acceptance cases:** a module's method is reachable only under its namespace and passes policy; its commands appear under its name and disappear when it is removed; its agent tools are listed only to callers allowed to use them and are gated like connector tools (DIW-810).

## DIW-984: Extension points the project tools will need

**Outcome:** release 1 can host the later Database, Design, DevOps, Security and SEO tools without a change to the core. **Depends on:** DIW-983. **Size:** M. **Files:** `proto/`, `node/internal/modules`, [project navigation](../../platform/project-navigation.md).

**Acceptance cases:** a sample tool module, kept in the test suite, adds a project section, creates a work item with evidence from a finding, writes a link to the knowledge graph, registers a schedule, and is switched off for one project; each through public methods only.

## DIW-985: Managed services as components

**Outcome:** PostgreSQL, the workflow engine, Neo4j and the artifact store are installed, started and watched from manifests. **Depends on:** DIW-979. **Size:** M. **Files:** `node/internal/supervisor`, built-in manifests.

**Acceptance cases**

- A service that is downloaded at setup shows its terms first, is verified by checksum, and can be imported from an offline bundle with no network.
- Each service has a health check, a start order and a stop order.
- A user-owned installation is reused without a silent update ([execution environments](../../platform/execution-environments.md)).

## DIW-986: Processes

**Outcome:** list, measure and control every program the platform started. **Depends on:** DIW-979. **Size:** M. **Files:** a bundled tool module `modules/processes`; `node/internal/cli` for the offline commands.

**Acceptance cases**

- Every group of [system processes](../../platform/system-processes.md#what-is-listed) is listed with state, processor, memory, uptime and its project, task and run.
- Stop on an agent pauses its run at a checkpoint and the run resumes; force stop says what may be lost.
- Disabling a core service lists what stops working and needs confirmation.
- With the node stopped, the command line lists and stops the platform's programs from the records on disk.
- A process whose identity does not match its record is never signalled; leftovers after a crash are found and offered for cleaning.
- Every action is recorded with who did it.

## DIW-987: Processes views

**Outcome:** the Processes view on desktop and web. **Depends on:** DIW-982, DIW-986, DIW-995. **Size:** S. **Acceptance cases:** built from design system components; a virtualised list; EN-LTR and AR-RTL snapshots in light and dark; the tray and Notch show the short status.

## DIW-988: Resources

**Outcome:** proposed sizes, user changes and enforcement. **Depends on:** DIW-985. **Size:** M. **Files:** a bundled tool module `modules/resources`; `node/internal/supervisor/limits`.

**Acceptance cases**

- At setup, sizes are proposed from the machine's hardware with headroom, and the total is shown; the [approved presets](../../diwan/setup.md) support individual overrides. Verify [pressure recovery](../../diwan/lifecycle.md#hardware-and-resource-pressure) and enforce hard safety constraints.
- A value below a minimum is refused; a total above the hardware is warned; a change needing a restart says so.
- Linux control groups and Windows job objects enforce a memory limit in a test that exceeds it; on macOS the component's own setting is applied and the over-limit action fires.
- The view states which enforcement applies on this machine.
- A module cannot change its own limits.

## DIW-989: Resources views

**Outcome:** the Resources view on desktop and web. **Depends on:** DIW-982, DIW-988, DIW-995. **Size:** S. **Acceptance cases:** as DIW-987.

## DIW-990: Licences

**Outcome:** add, validate, store, apply and expire a licence for any component with a licence slot. **Depends on:** DIW-985. **Size:** M. **Files:** a bundled tool module `modules/licences`; `node/internal/components/licence`.

**Acceptance cases**

- A licence is validated by the component's declared check, stored sealed, never returned in full and never logged.
- Applying a Neo4j commercial licence moves the graph to the edition it covers; removing it returns to Community Edition; expiry follows the declared behaviour and deletes nothing.
- An online check asks first and names the address; refusal keeps the open edition.
- A malformed or oversized licence file is refused.
- The platform's own Enterprise licence slot is declared and shows "none installed" in Community.

## DIW-991: Licences views

**Outcome:** the Licences view on desktop and web. **Depends on:** DIW-982, DIW-990, DIW-995. **Size:** S. **Acceptance cases:** as DIW-987.

## DIW-992: Knowledge graph interface and Neo4j implementation

[ADR-0034](../../adr/0034-knowledge-graph.md) requires Neo4j in the first graph slice. Include Relational Graph as the lightweight option. The [operating contract](../../diwan/graph.md) supersedes older placement assumptions. Apply the Rust target to new implementation work.

**Outcome:** the graph as linked memory, built from the event log and rebuildable. **Depends on:** DIW-951, DIW-985. **Size:** M. **Files:** `node/internal/graph`. It provides the store that P28–P30 of the [platform plan](2026-11-10-platform-expansion/README.md) build features on.

**Acceptance cases**

- Projection jobs build links for tasks, runs, changes and decisions from the event log; deleting the graph and rebuilding gives the same result.
- With the graph stopped, runs start, complete and are recorded; features that need the graph report it as unavailable.
- Check every traversed node, edge, cache and result under current scope. Revocation applies even before projection catches up.
- Verify managed start, idle shutdown, remote disconnect, lightweight startup without Neo4j, bounded replay and safe generation rollback.
- No package outside `graph` imports the Neo4j driver.

## DIW-993: Module SDKs and a template

**Outcome:** a module can be written in Go or TypeScript from a template. **Depends on:** DIW-983. **Size:** M. **Acceptance cases:** the template builds, installs and runs with one command; the sample tool of DIW-984 is built with each SDK; a guide page explains the manifest, permissions and views.

## DIW-994: Modules view

**Outcome:** what is installed, from where, with which permissions, and the review step. **Depends on:** DIW-982, DIW-995. **Size:** S. **Acceptance cases:** as DIW-987; the review shows every program and permission before approval.

## Failure and recovery boundary

- A module that crashes, hangs or exceeds its limit affects only itself; the node and other modules keep working. A test kills each bundled tool while a run is in progress.
- If a System tool cannot be built on the public API, the API is extended in its own pull request first.
- If Neo4j cannot be sized for a personal machine (DIW-951), it starts on demand there; nothing else in this plan changes.
