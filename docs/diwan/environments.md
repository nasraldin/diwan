# Execution environments

[Interaction Engine](interaction-surfaces.md) · Keep personal input separate and prove reset before reuse.

[Infrastructure operations](infrastructure.md) · Distinguish external fleet operations from task sandboxes and host budgeting.

[Project delivery](devops.md) · Separate project stages from build sandboxes and installation of Diwan.

[Quality target](quality-platforms.md) · Keep required hardware evidence distinct from emulation.

[ADR-0050](../adr/0050-environments.md) · FR-404–423 · Accepted target · [Interactive examples](visuals/README.md#try-the-environment-examples)

## Twelve agents across three projects

![Portfolio and separate execution paths](visuals/env-portfolio.svg)

| Project | Concurrent agents | Plan when work becomes eligible |
|---|---|---|
| Posta | 5 | Rust with PostgreSQL and Redis, React with Node, Xcode on an approved Mac |
| Marsa | 3 | Rust and GPUI, Linux VM build tools, host-specific checks |
| Diwan | 4 | Rust, Node, Neo4j and scoped test services |

Count active operations separately from agents. A reviewer reading text needs no guest. Two writers get [independent attempt roots](project-worktrees.md). Two reviewed jobs can share a verified base. Keep Python 3.9 and 3.14 in separate locked environments. Give Java Spring and Kafka integration tests scoped service bindings. Opening chat starts no VM, container engine or project database. Opening a graph feature can request its own on-demand Neo4j instance under [setup policy](setup.md). Closing a viewer leaves execution intact.

## Choose a boundary per operation

![Boundary selection examples](visuals/env-levels.svg)

Apply the [seven security profiles and six levels](isolation.md) independently of [six environment profiles](environment-operations.md). Start with required behavior, trust, residency and device consent. Verify the complete control set. Rank only eligible choices by cost and completion time. Record rejected candidates and missing evidence.

| Floor | Operation | Test before dispatch |
|---|---|---|
| L0 | Read authorized inert text | Broker bytes only. No active preview, execution or arbitrary API calls |
| L1 | Edit reviewed source | OS confines paths, network and children. Reject unknown scripts |
| L2 | Run reviewed tests | Verify non-privileged identity, narrow mounts, syscall restrictions, hard caps and egress. Kernel shared |
| L3 | Execute external PR or unknown dependency | Disposable independent kernel, isolated devices and storage, brokered I/O, no inherited credentials |
| L4 | Test desktop GUI or unknown installer | Independent OS, test account and verified driver. Disable host shares and clipboard |
| L5 | Hardware or dedicated trust domain | Approved exclusive device, constrained network, separate account and reset proof |

If a reviewed build discovers an unknown install hook, stop before the hook, invalidate the plan and request a fresh independent boundary. Keep unrelated work moving. No user preference, supervisor retry or cheaper provider can waive a control.

## Eighteen logical Rust modules

Group responsibilities inside the modular runtime. Load adapters on demand. A module boundary requires no separate daemon or database.

| Responsibility | Modules and handoff |
|---|---|
| Resolve | Environment Resolver normalizes intent. Provider Manager discovers enabled adapters. Capability Detector verifies fresh evidence |
| Prepare | Placement Scheduler reserves capacity. Image Manager verifies layers. Template Manager resolves reviewed versions |
| Start | Provisioning Engine materializes the plan. Lifecycle Manager journals transitions. Guest Agent proves operation readiness |
| Bind | Dependency Manager verifies locks. Network Manager applies routes. Volume Manager scopes mounts |
| Preserve | Secret Broker vends temporary references. Snapshot Manager seals checkpoints. Environment Pool holds eligible clean capacity |
| Reconcile | Cleanup Manager checks ownership. Evidence Collector verifies receipts. Health Monitor detects stalls and drift |

```mermaid
flowchart TD
  A[Operation and grant] --> B{Controls proven?}
  B -->|No| C[Explain gap or reroute]
  B -->|Yes| D[Reserve and provision]
  D --> E{Guest and tools ready?}
  E -->|No| F[Reconcile resources]
  E -->|Yes| G[Run under lease]
  G --> H[Collect and verify export]
  H --> F
  F --> I{Safe to release?}
  I -->|Yes| J[Confirm cleanup]
  I -->|Unknown| K[Quarantine]
```

Follow [providers](environment-providers.md), [declarations and caches](environment-provisioning.md), [budgets and services](environment-resources.md), [transfer and cleanup](environment-continuity.md), [operations](environment-operations.md), [registry](environment-registry.md) and [benchmarks](environment-benchmarks.md).
