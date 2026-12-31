# AI cost, quota and continuity

[Identity target](../diwan/identity-access.md) · Enforce tenant scope and current authority before reads, delivery, billing and effects.

[Reliability target](../diwan/reliability-operations.md) · Attribute failed remediation and repeated work to existing charge IDs.

[ADR-0040](../adr/0040-ai-routing.md) · FR-214–217 · [Mission ledger](controls.md#reserve-before-dispatch) · [Transfer](transfer.md)

## Cost per accepted task

![Two routes for one accepted outcome](visuals/ai-cost.svg)

For a matched cohort divide all attributable expense, including failed attempts and abandoned tasks, by the number of accepted tasks. Show denominator, sample, quality, elapsed time and unresolved costs. With no accepted tasks report unavailable and expose total spend. Never lower quality gates to improve cost. Compare first-pass and final success.

In a synthetic example five $0.50 calls plus $1.50 review and rework and $0.50 infrastructure cost $4.50. One $2 call plus $0.50 review and $0.20 infrastructure costs $2.70, a 40% saving for the same accepted task. Report by request, attempt, task, accepted task, feature, project, agent, provider, connection and model. Break out failures, context transfer, QA, repair and recovery.

```mermaid
flowchart TD
 A[Organization] --> B[Portfolio]
 B --> C[Posta]
 B --> D[Marsa]
 B --> E[Diwan]
 C --> F[Mission]
 F --> G[Planning]
 F --> H[Execution]
 F --> I[Independent QA]
 F --> J[Recovery reserve]
 H --> K[Agent and attempt]
 K --> L[Provider request]
```

Enforce all applicable ceilings in one idempotent admission decision. Protect QA and recovery allocations. Parent rollups do not create extra charges. Available = ceiling − settled − active reservations − uncertain exposure. Never increase a ceiling automatically. Reserve maximum input, output, tools, cache writes, runtime duration and external exposure before dispatch. Require enforceable bounds in strict mode. Reassess at 80% task usage. A timeout after possible dispatch moves the hold to uncertain once. Reconcile receipts across retries, restarts and day boundaries before releasing. On verified overage stop new admissions and notify.

| Category | Accounting boundary |
|---|---|
| Actual | Confirmed billed amount, including applicable fixed subscription fees once |
| Estimated | Forecast or token-rate estimate with source, timestamp and uncertainty |
| Equivalent | Hypothetical API value of subscription use, never added to actual spend |
| Reserved | Authorized live commitment |
| Uncertain | Possible dispatch or charge still awaiting reconciliation |

Use fixed precision, currency and explicit rounding. Pin immutable effective rates by provider, model revision, region, tier, cache TTL and billing unit. Apply changes to future estimates. Preserve historical rates, raw counters, corrections and source. Count API calls, subscription allowance, local GPU time and energy, cloud GPU duration, embeddings, prompt writes and reads, paid tools, storage, network, failed attempts and recovery separately. Distinguish incremental cash cost from allocated infrastructure. Missing usage is unpriced, never free.

## Counter normalization

Map provider input, ordinary input, cache creation, cache read, output, reasoning and media units with explicit inclusion semantics. Subtract subsets only if the provider includes them in the parent. Never bill a reasoning subset twice. Preserve raw counters and derive deltas per connection, session generation and model. Use the [canonical charge identity](controls.md#charge-identity) across all accounting periods. Detect reset, reorder or replay before differencing cumulative totals. Quarantine ambiguous decreases instead of recharging an entire session.

The [beta Claude translator](https://github.com/nasraldin/diwan/blob/a52fee2f/node/internal/adapters/claudecode/translate.go#L385-L414) aggregates cache reads and creation. Separate them at ingestion and through storage, CLI and reports. Keep historical combined counts labeled if no split is known. The [beta usage summary](https://github.com/nasraldin/diwan/blob/a52fee2f/node/internal/usage/summary.go) distinguishes exact, estimated and unpriced. Preserve provenance and verify charges before calling them settled.

The [30-day calculator](visuals/README.md#try-the-ai-examples) uses synthetic prices per million. For N monthly calls, input I, output O, unit prices P and Q, context reduction r, local share l and read share h, baseline = N × (I × P + O × Q) / 1,000,000. Optimized = N × (1 − l) × (I × (1 − r) × P × (1 − 0.9h) + O × Q) / 1,000,000. The hypothetical read discount is 90%. Excludes cache writes, local energy, infrastructure, subscriptions and retries. Validate savings against full accepted outcomes.

## Limits and recovery

Track requests and tokens per minute, daily and rolling windows, subscription allowance, concurrent calls, financial balance, context limit, endpoint health and local capacity. Key shared quotas by actual billing scope including linked models or products. Reserve before dispatch and reconcile usage. Show units, source, timestamp, reset, confidence and uncertainty. Unknown does not mean 0% or 100%. Never expose another member’s private account details.

Prefer structured codes and retry hints. [Codex beta limit detection](https://github.com/nasraldin/diwan/blob/a52fee2f/node/internal/adapters/codex/limits.go) uses text for a pinned CLI version. Keep version-specific fixture tests for any necessary text fallback. Unknown wording or ambiguous reset stays Unknown. Do not infer an entitlement from a message.

| Failure | Response |
|---|---|
| Temporary throttling | Respect retry hint, use bounded exponential backoff and jitter, coalesce retries |
| Allowance exhausted | Cool the affected scope until verified reset or probe. Never rotate accounts to evade limits. |
| Subscription expired or authentication failed | Disable affected route, notify owner and require valid reauthentication |
| Budget exhausted | Refuse new commitments and preserve protected funds |
| Provider outage | Open scoped circuit, admit a bounded half-open probe and restore capacity gradually after evidence |
| Invalid tool, quality failure or full context | Repair only within policy, rebuild permitted input or re-evaluate qualified routes |
| Unknown delivery or external effect | Fence prior writer and reconcile before retry. Block the affected action while uncertain. |

Cap attempts, elapsed retry time, monetary retry budget, failover budget and switch count per mission. Carry counters across providers and leaders. Apply cooldowns and rate-limited health probes with no busy polling.

```mermaid
flowchart TD
 A[Interrupted attempt] --> B[Persist confirmed progress and costs]
 B --> C{Effects reconciled?}
 C -->|No| D[Hold liability and affected action]
 C -->|Yes| E{Fixed route?}
 E -->|Yes| F[Wait for recovery]
 E -->|No| G{Eligible alternative within limits?}
 G -->|No| H[Pause dependent work]
 G -->|Yes| I[Reserve and fence prior writer]
 I --> J[Rebuild context and verify]
 J --> K[Resume same logical run]
 D --> L[Continue unrelated work]
 F --> L
 H --> L
```

## Posta P-128

![A confirmed checkpoint bridges two execution paths](visuals/ai-handoff.svg)

At a safe boundary preserve task, agent, logical run, phase, plan, completed and remaining steps, acceptance criteria, verified checkpoint, Git revision, workspace changes, artifact references, knowledge, pending effects, remaining budget, failures, tool results and switch reason. No credentials, implied approvals or private provider state. Validate destination scope, model fit, isolation and reachable artifacts before enabling a fenced writer. Requalify evidence and run independent review separately.

Synthetic timeline in USD. Planning at 09:00 costs 1.20, implementation at 09:12 costs 3.40. At 09:38 quota stops work at confirmed checkpoint 28. Reconstruct at 09:40 for 0.20, resume via an authorized alternative on Linux at 09:42 for 2.10, test at 10:08 for 0.30 and review independently at 10:14 for 1.80. Acceptance at 10:25 leaves 11 of 20 available only after all 9 settle with no open exposure.
