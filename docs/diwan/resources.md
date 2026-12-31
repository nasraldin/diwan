# Resource management and admission

[Infrastructure operations](infrastructure.md) · Distinguish external fleet operations from task sandboxes and host budgeting.

[Environment target](environment-resources.md) · Reserve host headroom and verify hard limits before admission.

[Project target](project-worktrees.md) · Protect the personal checkout and isolate each writing attempt.

[Session target](session-benchmarks.md) · Compare fixed visible work across histories and measure runner costs separately.

[Workspace target](ui-benchmarks.md) · Measure staging peaks, latency and post-disposal drift across styles.

[Identity target](../diwan/identity-sharing.md) · Keep owner, scoped binding and execution identity distinct. Sharing never transfers ownership.

[Reliability target](../diwan/reliability-benchmarks.md) · Account for monitoring inside resource budgets. Test retention and release against matched workloads.

[Communication target](../diwan/network-streams.md) · Commit only contiguous authorized deltas and keep control responsive under bulk load.

[Extension contract](extensions.md) · Stage reviewed packages, account for idle release and preserve scoped state through reversible upgrades.

[Admission for local inference and session memory](ai-context.md) · ADR-0040

[ADR-0038](../adr/0038-resources.md) · FR-168–172, FR-176–177 · [Lifecycle](resource-lifecycle.md) · [Operations](resource-operations.md) · [Interactive examples](visuals/README.md#try-the-resource-examples)

**Every resource must have an owner, a budget, a lifecycle, an observable cost and a release mechanism.** A stored project or agent identity does not require a live process, database connection, UI tree or watcher.

![Central priorities meet local enforcement on each machine](visuals/resources.svg)

## Who decides

| Participant | Authority | Failure behavior |
|---|---|---|
| Supervisor | Rank authorized work, deadlines, dependencies and independent alternatives | A model can propose a placement. It cannot change a grant or limit. |
| Global Resource Manager | One active scheduling epoch per authority. Maintain expiring device offers, fair queues, project shares, reservations and capacity audit. | On leadership change fence the former writer and reconcile outstanding attempts before reuse. |
| Local Resource Manager | One host accounting authority shared by local service, desktop and runners. Enforce owner policy, current pressure and process-tree cleanup. | Withdraw capacity immediately. Refuse a stale, oversized or unsupported grant. Keep local stop available offline. |
| ResourceBackend | Probe, apply, verify, sample and release actual OS or guest controls. Return evidence per resource. | Report unknown or unsupported explicitly. Never silently relax isolation. |

In personal mode the two roles can run in one authority with SQLite transactions. In team mode PostgreSQL serializes shared reservations. Multiple clients on one host reference one device ledger. Do not duplicate its free capacity across workspaces. Reuse shared Rust libraries inside the existing processes. No additional always-on coordinator is required.

## Budgets and ownership

A descriptor carries resource ID, owner, organization, team, project, device, agent, task, attempt, tool, sandbox, model and component references where applicable. Include policy revision, lease ID, allocation epoch, units, steady and peak demand, minimum safe allocation, current use, sample age, confidence, enforcement evidence, release hook and deadline. Expose measured, estimated, reserved and unavailable values separately.

| Scope | Example responsibility |
|---|---|
| Organization → team → project | Aggregate entitlement, fair share, parallel runs and shared worker pools |
| Device | User ceiling, OS headroom, interactive UI, foreground applications, battery and thermal constraints |
| Agent → task → attempt | Children, memory peaks, per-attempt CPU time, tools, retry overlap and checkpoint space |
| Tool and sandbox | Process count, guest startup, browser children, disk scratch and outbound throughput |
| Model and component | Resident weights, per-session context, GPU allocations, database pools, indexes and caches |

Budget CPU in core-time per interval, memory and storage in bytes, bandwidth in bytes per second, I/O also in operations per second, processes and concurrency in slots. Label percentages with their denominator. Count shared physical pages and unified GPU allocations once per host. Charge shared model weights once with reference counts and account for each session separately. Separate physical charge from project cost attribution. Money, tokens, provider quotas and security remain independent gates.

- **Soft limit** starts reclaim and warns. **Hard limit** blocks admission and requires verified enforcement where policy demands it.
- **Reserved capacity** protects OS, input, control traffic and critical operations. **Emergency reserve** covers journals, durable checkpoints and safe recovery. Neither is lendable.
- **Burst limit** permits a named, expiring increase above a soft share only inside hard ceilings. Record repayment, cooling period and revocation path. Never borrow credentials or bypass a local veto.

## Admission and fairness

For each resource dimension take the minimum remaining allowance across applicable scopes. Subtract each commitment exactly once. Compute physical free space separately from quota balances. If free memory already excludes resident bytes, subtract only unconsumed reservations and outstanding safety margins from that figure. Include startup spikes and temporary overlap during transfer. An unknown mandatory dimension cannot be treated as unlimited.

Example — a project allows 32 GiB and Ahmed allows 4 GiB. If the device allowance already commits 2 GiB and reserves another 0.5 GiB, at most 1.5 GiB remains before other constraints. A 2 GiB build waits or moves. A 256 MiB remote request still needs CPU, network, isolation and an eligible credential.

```mermaid
flowchart TD
  A[Authorized task] --> B[Estimate steady and peak demand]
  B --> C{Fresh eligible offer?}
  C -->|No| Q[Queue or try another device]
  C -->|Yes| D[Reserve shared quotas atomically]
  D -->|Conflict| Q
  D -->|Lease| E{Local checks pass?}
  E -->|No| F[Release provisional hold]
  F --> Q
  E -->|Yes| G[Bind limits and verify]
  G -->|Rejected| F
  G -->|Confirmed| H[Start fenced attempt]
  H --> I[Reconcile actual use and release]
```

1. Filter by current grants, isolation class, region, model capability and owner limits. Publish only consented capacity bands, expiry, enforcement support and a device-scoped ID. Keep private process names and file paths local.
2. Estimate demand from task kind, tool version, model, input size and hardware class. Separate remote API, build, local inference and guest startup. Start conservatively for unseen classes. Compare forecasts with measured peaks after each run. Expire stale estimates and exclude interrupted runs from normal completion statistics.
3. Choose between ready projects using weighted fair shares of their most constrained resource. Protect small interactive work, account for deadlines and age waiting tasks. Apply project concurrency ceilings. Avoid starvation by reserving a future window for a large eligible job. Never let a blocked queue head stop independent work.
4. Reserve all shared dimensions in one transaction keyed by operation and attempt. The host checks a fresh sample, serializes local holds, verifies backend controls and acknowledges once. Repeating the same request returns the same hold. A rejected or expired provisional hold releases both sides. No external effect before confirmed authority.
5. Renew running allocations with the task lease. On disconnect expire availability, stop new privileged work and reconcile uncertain effects. Expired scheduling authority does not prove a process exited. Keep physical use charged until verified exit or containment. On completion reconcile costs, close children and release idempotently.

## Six live profiles

These are independent of [installation](setup.md), [automation](supervision.md), [security](security.md) and [workspace style](workspaces.md). Every installation starts with **Adaptive** unless explicitly configured. The percentages below reproduce the planning examples as soft shares of host CPU capacity and physical RAM. They are neither measured defaults nor permission to consume that much.

| Profile | CPU / RAM example | Intent and response |
|---|---|---|
| Eco | 20% / 20% | Battery first. Defer indexing, shrink warm pools and batch optional work. |
| Quiet | 30% / 30% | Protect calls and foreground applications. Suppress optional bursts and noisy builds. |
| Adaptive | 50% / 40% | Default. Adjust concurrency, caches and activation to measured headroom and UI latency. |
| Performance | 75% / 65% | Prioritize throughput and prewarm eligible work inside the owner ceiling. |
| Dedicated | 90% / 85% | Explicit operator selection for workers or servers. Maintain control and recovery reserves. |
| Custom | User-defined | Validate minima, maximums, burst duration, shared and per-component limits. Explain infeasible combinations before saving. |

Preview the effective diff, capacity loss, affected work and any component restart. Save a versioned choice per authorized device or server scope. Reject stale writes. Apply live controls immediately, drain non-resizable workloads to a safe boundary and report pending changes. Revert to the last valid choice on failure under current policy. Never switch presets, install software, alter autonomy or widen permissions. Temporary Quiet or battery reductions expire back to the saved choice.

Valid combinations include Personal Lite with Performance, Personal Balanced with Eco or Adaptive, Personal Pro with Quiet and Team Server with Dedicated. Lite may still select Neo4j explicitly. A preset selects components, a profile sizes work.

## Five pressure states

![Escalation and gradual recovery with separate thresholds](visuals/pressure.svg)

Use OS pressure, available RAM, swap rate, CPU saturation, GPU memory, disk latency and free space, temperature, power, queue age and input-to-frame latency. Sample slowly when idle and react to OS signals. Escalate promptly on a critical signal. Use lower exit thresholds, a stable interval and a cooldown for each recovery step. Missing sensors lower confidence. Show the triggering signal and effective adjustment.

| State | Immediate action | Protect |
|---|---|---|
| Normal | Admit eligible work within budgets | Fair shares and interactive headroom |
| Elevated | Trim unused caches and speculative prefetch | Active contexts |
| High | Defer downloads, indexing and heavy admissions. Recall loans. | Input, approvals and existing writes |
| Critical | Checkpoint eligible work and reassign with fresh authorization | Nonportable private state and unresolved effects |
| Emergency | Block nonessential work, preserve journals and contain unsafe processes | Owner stop, revocations and recovery capacity |

Restore one pool or concurrency increment at a time after a stable interval. Back off again on renewed pressure. Bound retries, quarantine repeat offenders and expose a human override within policy. Never restart continuously to disguise leaks.

## Operating system contract

| Backend candidate | Observe | Enforce when verified |
|---|---|---|
| macOS | Mach process and VM statistics, pressure notifications, Metal and power signals | QoS, application budgets and managed VM sizing. Verify a stronger boundary when hard limits are mandatory. |
| Windows | Process counters, performance APIs and DXGI | Job Objects for supported CPU, memory and child limits. Check nesting, escape and teardown. |
| Linux | procfs, PSI, cgroup counters and supported GPU vendor telemetry | Delegated cgroups v2 controllers for CPU, memory, processes and supported I/O. Verify membership and permissions. |
| Managed guests or cluster | Guest limits and host attribution | Verify actual runtime quotas and admission. Separate requests from enforced limits. |

For every dimension display **enforced**, **advisory** or **unsupported** with probe time and evidence. Verify child inheritance, GPU visibility, permissions and limit behavior using fixtures on the actual OS. If a hard requirement cannot be enforced, move to an eligible isolated target or refuse. [Isolation rules](isolation.md) always apply.
