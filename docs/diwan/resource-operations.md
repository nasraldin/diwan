# Resource operations and user controls

[Reliability target](../diwan/reliability-benchmarks.md) · Account for monitoring inside resource budgets. Test retention and release against matched workloads.

[ADR-0038](../adr/0038-resources.md) · FR-176–181 · [Resource lab](visuals/README.md#try-the-resource-examples) · [Device policy](../platform/system-resources.md)

## Ten features

These are accepted product targets. Each row has an observable outcome and a failure check.

| ID | Feature | Behavior and acceptance |
|---|---|---|
| RM-X1 | Resource Inspector | Drill down from fleet to authorized device, project, agent, model, component, plugin, task and sandbox. Show current, peak, cap, confidence and enforcement. Reconcile totals without double counting. Hide private process details. |
| RM-X2 | Smart Sleep | Hibernate an eligible agent or idle project. Verify one wake after duplicate signals and no unsafe suspension during a write. |
| RM-X3 | Performance Time Machine | Inspect a slow interval against bounded, downsampled CPU, allocation, queue and latency history. Show missing samples and expiry. Never retain prompts, tokens, private filenames or raw logs by default. |
| RM-X4 | Predictive Resource Planning | Preview peak demand, expected wait and placement alternatives. Mark uncertainty on a cold model. Compare forecasts with actuals and expire stale estimates. |
| RM-X5 | Battery-aware Execution | Unplug a laptop during indexing. Throttle locally, move eligible work only with grants, restore gradually on power. No surprise remote execution. |
| RM-X6 | Quiet Mode | Apply temporary low-noise limits for meetings or foreground apps. Restore the saved profile on expiry. Preserve input, notifications requiring action and lease renewal. |
| RM-X7 | Resource Anomaly Detection | Compare with matched task, model and device cohorts. Explain drift, bound retries, quarantine persistent faults and verify normal workloads are not repeatedly restarted. |
| RM-X8 | Resource Borrowing | Lend spare project shares with explicit owner, amount, TTL and recall. Never lend protected reserves. Test lender demand, borrower refusal and double accounting after failover. |
| RM-X9 | Performance Guard for Custom Interfaces | Test startup, memory, frame time, GPU cleanup, subscription release and layout complexity before activation. On repeated failure restore Majlis, preserve design and preferences for repair and keep protected controls reachable. |
| RM-X10 | Automatic Performance Regression Detection | Compare against a pinned compatible baseline. Rerun a suspected regression on a clean worker and block a confirmed breach. Do not rewrite the baseline automatically. |

## Ahmed’s device under pressure

![Two eligible tasks leave a constrained workstation while private work stays local](visuals/rebalance.svg)

The example begins with Nasr on macOS (64 GiB, five agents), Ahmed on Windows (16 GiB, four agents) and a Linux build server (128 GiB, eight agents). CPU and memory figures are synthetic host observations. Admission uses verified headroom, not the illustrated percentages alone.

```mermaid
sequenceDiagram
    participant A as Ahmed device
    participant S as Supervisor
    participant T as Eligible target
    A->>S: Withdraw capacity and report pressure
    S->>A: Request safe checkpoint
    A-->>S: Confirm digest and scoped cursor
    S->>T: Reserve destination and verify policy
    T-->>S: Confirm isolation and capacity
    S->>A: Fence prior writer
    S->>T: Issue new attempt epoch
    T-->>S: Verify resumed progress
    S->>A: Release remaining old resources
```

First reclaim unused cache, refuse new heavy work and classify the blocked tasks. Check the same device, another enrolled runner and an approved isolated server environment. Reserve transfer overlap. Reauthorize data, capabilities, credentials and money at the destination. Transfer only scoped state. Before committing effects, enforce one writer at the authority and tool boundary. If the source disappears, reconcile or wait for provable fencing. A missing heartbeat alone proves neither failure nor revocation.

On successful transfer the agent counts become **5 / 2 / 10**. Re-measure CPU and memory. If the destination fails, release its hold, retain the last verified checkpoint and retry within budget under a fresh epoch. Never reactivate an old writer. A private dependency stays on Ahmed’s device or waits for its owner. Unrelated projects continue. See [transfer](transfer.md) and [incident containment](security-operations.md).

## CLI and client parity

Target command surface only. These commands do not ship through this documentation change. Check the installed version with `diwan --help`. All clients use the same typed operations, scoped authorization, audit and redaction. Include `--json` on each command for stable versioned machine output. Use bounded pages, explicit units, cursor, revision, sample age, reason and enforcement mode. Show unknown separately from zero. Keep diagnostics on stderr and exclude secrets.

| Proposed command | Effect and check |
|---|---|
| `diwan resources` | Summary of effective profile, host reserve and pressure |
| `diwan resources top` | Rate-limited live view. Cancel subscription on exit. |
| `diwan resources devices` | Authorized offers with freshness and capability bands |
| `diwan resources agents` | Separate identity count from active slots |
| `diwan resources projects` | Show fair shares, outstanding loans and queue age |
| `diwan resources budgets` | Explain effective ceiling, limiting scope and capacity reserved |
| `diwan resources pressure` | Current state, reason, actions and recovery window |
| `diwan resources history` | Bounded, scoped historical samples and gaps |
| `diwan resources inspect <id>` | Owner, measured use, peak, children and release status |
| `diwan performance status` | Report baseline identity and unavailable evidence |
| `diwan performance profile` | Read current and pending values. An explicit profile change requires policy, revision and preview. |
| `diwan performance benchmark` | Run an authorized fixture on an eligible isolated target with a resource and cost budget |
| `diwan performance report` | Export scoped redacted results and exclusions |
| `diwan cache status` | Usage and reclaimable bytes by scope |
| `diwan cache inspect` | Show eviction eligibility and pinning without exposing payloads |
| `diwan cache clean --dry-run` | Preview only. A separate authorized apply must recheck ownership and active references. |
| `diwan agents hibernate <id>` | Request safe suspension or explain refusal |
| `diwan agents resume <id>` | Obtain fresh capacity and permission. Deduplicate repeated requests. |

Reject stale mutations with the current revision and a safe retry path. Integration tests compare the same principal, operation, grant and outcome in GUI, CLI and automation. Include authorized, denied, offline, cancelled and duplicate requests. A style or model cannot approve its own budget change.
