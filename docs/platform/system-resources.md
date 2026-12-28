# System › Resources

**[Security target](../diwan/security.md).** Local owner constraints bound all team workloads including children and warm environments.

Use the [adaptive resource flow](../diwan/lifecycle.md#hardware-and-resource-pressure) for automatic adjustments inside approved limits. Distinguish runtime pressure responses from persistent configuration changes.

For [managed Neo4j](../diwan/graph.md), report process memory, heap, page cache, transaction limits, concurrent queries, disk and backlog separately. Remote endpoints expose only permitted telemetry. Lightweight graph tables share the authority database budget.

**Accepted target** under [ADR-0038](../adr/0038-resources.md). The [six live profiles](../diwan/resources.md#six-live-profiles) start in Adaptive. Component sizing below describes planned settings within those limits. Report hard limits only where verified. See [operator controls](../diwan/resource-operations.md). Community scope. Requirement FR-116. Decision [ADR-0028](../adr/0028-system-tools.md) (accepted target, 22 November 2026). Tasks DIW-988–989, in the [modules and System plan](../superpowers/plans/2026-11-21-modules-and-system-tools.md).

**Scope diagram:** [node architecture](../architecture/node-architecture.md#one-manifest-four-readers).

## Purpose

Give every program the platform runs a sensible size for the machine it is on, and let the user change any of them.

## The resource profile

Each component declares, in its manifest ([modules](modules.md#the-manifest)):

| Field | Meaning |
|---|---|
| Kinds | Which of memory, processor, disk, concurrency and GPU apply |
| Minimum | Below this the component does not work |
| Default rule | How its proposed size follows from the hardware |
| Adjustable settings | What the user may change, and whether a change needs a restart |
| Behaviour at the limit | Refuse new work, slow down, or restart |

## Proposing sizes

- At setup the node reads the machine: memory, processor cores, free disk, and GPU where present.
- It proposes a size for every component from its default rule, keeps headroom for the machine's own use, and shows the total.
- [Six editable installation presets and Custom](../diwan/setup.md) replace the old three-way installation sizing choice. Personal Balanced is the initial personal selection. Per-component overrides remain independent of autonomy and workspace style.
- The sizes for a personal installation are set from measurement, not guessed; the third migration spike measures the knowledge graph, which is the heaviest service.
- The proposal is re-offered, never applied silently, when the hardware changes.

## Changing sizes

- Any value can be changed, for one component or by preset, from every client and the command line.
- Below a component's minimum: refused, with the minimum shown.
- Warn about soft overcommit and explain the projected peak. Reject combinations that violate hard minimums, safety rules or platform limits.
- A change that needs a restart says so and offers to restart now or at the next start.
- Concurrency (how many agents, environments or builds run at once) is a resource like the others and is set here.

## Enforcing limits

| System | How |
|---|---|
| Linux | Control groups: hard limits on memory, processor and process count |
| Windows | Job objects: hard limits on memory and processor |
| macOS | No general hard memory limit exists for a process. The node sets each component's own controls (database buffers, the Java heap, a virtual machine's size, the number of concurrent agents) and watches use; over the limit it warns, then pauses or restarts by the component's declared behaviour |
| Kubernetes | The same values become requests and limits |

The view says which kind of enforcement applies on this machine, so a limit is never shown as harder than it is.

## Relation to existing rules

- [Execution environments](execution-environments.md) already requires bounds on processor, memory, disk, GPU and concurrency, and headroom for the host. This page is where the user sets them.
- Budgets in money and tokens are a different subject and stay in Usage ([settings](settings.md)).
- Battery, heat and pressure signals may lower concurrency for a while; the user's settings are the ceiling, never raised automatically.

## Security

Changing a limit is policy-checked (`system.resource.set`). A module cannot change its own limits. Authorized administrators may constrain shared work. The device owner retains a veto and the local ceiling always applies.

## Open decisions

1. The default rules per component: set after measurement (DIW-951, DIW-988).
2. Calibrate weights and minimum shares for fair project admission within the node ceiling (DIW-988).
