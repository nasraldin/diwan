# Test integrity and defect reproduction

[Quality Engine](quality.md) · FR-426–429

## Sixteen integrity checks

Compare trusted base and candidate discovery manifests, test sources, configuration, expected assertions, snapshots, invocation and reports. Analyze framework semantics, including helpers, implicit assertions, fixtures and asynchronous completion. Preserve the original, identify the affected criterion, and request independent evidence when intent is unclear. A heuristic is a finding to investigate. Unauthorized bypass or missing required proof blocks acceptance.

| Signal | Required response |
|---|---|
| No effective assertion | Trace helper and framework checks to an observed outcome |
| Constant or tautological assertion | Require a meaningful negative control |
| Entire subject mocked | Exercise the real path against a controlled boundary |
| Deleted test | Map replacement coverage or approved retirement |
| Skip or disabled case | Compare discovered IDs and expose missing evidence |
| Focused only filter | Compare planned, selected and executed sets |
| Weakened assertion | Independently review old and new expected behavior |
| Ignored exception | Verify unexpected errors fail the case |
| Automatically accepted snapshot | Review the visual delta separately |
| Hard-coded response replaces real result | Vary fixture inputs and observe the real output |
| Coverage floor reduced | Reject unauthorized policy change |
| CI configuration bypass | Compare trusted workflow, command and required checks |
| Retry until green | Preserve all attempts and classify intermittent behavior |
| Successful empty run | Require positive expected inventory or documented inapplicability |
| Altered or stale report | Validate provenance, run identity and freshness |
| Different function exercised | Trace the entry point to the required behavior |

For example, `expect(true).toBe(true)` after a send proves no recipient delivery. A mock returning success can test caller behavior but cannot establish provider behavior. An empty catch hides delivery failure. For POS-142 inject response loss after the fixture accepts the message. Reconnect and assert recipient count and reconciliation state from outside the implementation.

## Mutation and coverage

![Observed mutation outcomes](visuals/qa-mutation.svg)

Inject small changes only in disposable copies with synthetic data and bounded resources. For a retry limit of three, replace `retry_count < 3` with `retry_count <= 3`. Exercise counts two, three and four. Require the correct test to pass on the unmodified candidate and fail for the changed boundary. Record exact operator, location, seed, compiled artifact and failing test.

With 100 mutations, 80 detected, 15 surviving and five unresolved, raw detection is 80%. Report killed, survived, reviewed equivalent, non-compiling, timed out and infrastructure failures separately. Calculate a qualified score only over validated, non-equivalent, conclusive mutants and disclose exclusions. Never count a timeout as detection by default. A surviving critical behavior blocks until independently resolved even with 100% line coverage. Target changed sensitive logic first, expand in background and before major releases. Reuse only explicitly eligible identical evidence.

## Test before fix

```mermaid
flowchart TD
  A[Reported defect] --> B{Reproduced on base?}
  B -->|No| C[Collect diagnostics]
  C --> D{Budget and fixture available?}
  D -->|Yes| B
  D -->|No| E[Record gap and escalate]
  B -->|Yes| F[Freeze failing case]
  F --> G[Repair and rerun]
  G --> H{Independent pass?}
  H -->|No| I[Diagnose within limits]
  I --> D
  H -->|Yes| J[Check combined candidate]
```

For a terminal leak repeat 1,000 attach and close cycles, drain, and record retained RAM, handles, processes and subscriptions. Pin seed, workload, environment, event order and measurement windows. Capture a failing witness on the original revision and a passing one on the repair. Retain the case. For intermittent or inaccessible hardware record uncertainty and alternative diagnostics. Never invent a reproduction.

## Failure classification

![Twenty attempts retain distinct results](visuals/qa-history.svg)

| Class | Supervisor action |
|---|---|
| Application defect | Open linked defect, preserve witness and assign product repair |
| Test defect | Propose separate test repair, independently validate oracle and rerun both revisions |
| Infrastructure failure | Bound retry on healthy authorized runner and retain original failure |
| Flaky test | Replay same seed and schedule, vary environment and track frequency |
| Missing capability | Find qualified runner or leave pending |
| Authorization failure | Stop the affected operation and request the correct grant |

Set attempt, elapsed time and spend limits before dispatch. Keep a quarantine owner, rationale, deadline, affected criteria and exit test. Quarantine never satisfies a mandatory case. Preserve skipped, cancelled, timed-out, not-run, unsupported, failed and passed outcomes. Capture sanitized inputs and dependencies for deterministic replay. Record nondeterminism that replay cannot control. A subsequent pass does not erase the original failure.
