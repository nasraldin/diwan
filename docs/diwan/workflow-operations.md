# Workflow Center, templates and intelligence

[Workflow Engine](workflows.md) · [Interactive Center](visuals/README.md#try-the-workflow-examples)

## Six profiles

| Profile | Preference |
|---|---|
| Lightweight | Bound active workers, memory and background activity |
| Adaptive | Default. Adjust to load and authorized capacity |
| High Throughput | Batch eligible events with tenant fairness |
| Long Running | Prioritize durable waits and history rotation |
| Cost Optimized | Choose permitted lower-cost windows and deterministic steps |
| Mission Critical | Increase verification and recovery readiness |

`workflow.profile=adaptive` is independent of installation preset, agent autonomy, permissions and host resource profile. A Personal Balanced user can assign different profiles per workflow.

## Twelve capabilities

| ID | Feature | Acceptance check |
|---|---|---|
| WF-X1 | Natural Language Workflow Builder | Produce a reviewed bilingual draft and clarify ambiguous recipients |
| WF-X2 | Visual Workflow Studio | Preserve IR digest after moving nodes |
| WF-X3 | Workflow Time Machine | Reconstruct a checkpoint without live effects |
| WF-X4 | Workflow Digital Twin | Simulate outage, cost and recovery against isolated fixtures |
| WF-X5 | Self-Healing Workflows | Stop at the persisted retry cap |
| WF-X6 | Intelligent Scheduling | Preserve deadlines and calendars when moving work |
| WF-X7 | Workflow Optimization Advisor | Report quality and cost deltas before publication |
| WF-X8 | Reusable Workflow Components | Recheck destination permissions and versions |
| WF-X9 | Cross-Device Execution | Reject stale writers after transfer |
| WF-X10 | Teach by Demonstration | Remove personal data from reusable procedures |
| WF-X11 | Workflow Debugger | Inspect redacted input and output at a breakpoint |
| WF-X12 | Autonomous Process Discovery | Require opt-in and never activate a suggestion automatically |

## Operations and debugging

Use one authorized projection across all layouts. Filter definitions, runs, schedules, subscriptions, approvals and dead letters. Show the timeline, failed steps, attempts, costs, resource usage, version history, audit and optimization suggestions. Page on the server, virtualize rows and subscribe to visible deltas only. Label progress estimates when work can expand.

![Run timeline](visuals/wf-timeline.svg)

Posta run 4821 receives issue 127 at 08:00, classifies it one second later and commits reproduction checkpoint 18 at 08:03:20. Runner 03 disconnects at 08:14:09. Seven seconds later reconcile pending effects and check eligibility. Reassign to runner 07 at 08:14:32. Work continues at 08:18:43 with verified progress intact. Times are illustrative.

Breakpoints and single-step inspection use scoped redacted inputs and outputs. Mock missing services, offline agents and expired grants. Compare versions and fork checkpoints with a new identity. Replay rebuilds recorded state without new commands. Simulation executes test scenarios with mocked destinations, blocked egress and no live credentials. Real re-execution requires a new authorized request and business-effect reconciliation.

## Learning and optimization

With explicit opt-in, discover recurring patterns only in permitted task history. Seventeen repetitions of GitHub review, infrastructure checks, spend analysis, assignment and reporting may suggest a draft. No background personal screen surveillance. Show steps, evidence, grants and estimated cost. Review before activation.

Detect wait bottlenecks, failing steps, cheaper qualified models, independent branches, duplicate workflows, unnecessary browser use, resource peaks, approval delays, expensive loops and deterministic alternatives. Compare a shadow candidate on identical isolated inputs without live effects. Preserve security and quality gates. Require reviewed publication.

![Optimization](visuals/wf-optimization.svg)

Synthetic comparison per run goes from 42 to 23 minutes, 18 to 7 model calls, $3.80 to $1.60 and 840 to 510 MiB peak. For 1,000 runs the estimated difference is $2,200 before transition costs. Validate actual savings after rollout.

## Template library

| Collection | Example templates |
|---|---|
| Software engineering | Issue to PR, code review, dependency updates, security review, release management, regression testing |
| DevOps and infrastructure | Kubernetes health, certificate expiry, backup verification, incident response, cloud cost review, environment provisioning |
| Business | Invoice processing, monthly reporting, onboarding, approvals, document processing, support triage |
| Personal | Daily briefing, email organization, research assistant, knowledge capture, scheduled reports, file organization |

Stage marketplace imports as inert drafts. Verify origin, version, integrity, tools, bindings, inputs, permissions and cost. Strip personal data. Reject hidden triggers and require review before activation.

## Proposed CLI

Share Core contracts with UI, SDK, MCP and API. Authorization and evidence semantics are identical. Interaction workflows use the same namespace.

```text
diwan workflow list
diwan workflow inspect daily-review
diwan workflow create
diwan workflow validate daily-review
diwan workflow simulate daily-review
diwan workflow publish daily-review
diwan workflow run daily-review
diwan workflow runs
diwan workflow status run-4821
diwan workflow pause run-4821
diwan workflow resume run-4821
diwan workflow cancel run-4821
diwan workflow retry run-4821
diwan workflow replay run-4821
diwan workflow history run-4821
diwan schedule list
diwan schedule inspect daily-review
diwan schedule next daily-review
diwan schedule pause daily-review
diwan schedule resume daily-review
diwan trigger list
diwan trigger inspect github-issue
diwan event list
diwan event inspect evt-4821
diwan event subscriptions
diwan workflow approvals
diwan workflow costs
diwan workflow benchmark
diwan workflow doctor
```
