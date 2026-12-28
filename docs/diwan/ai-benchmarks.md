# AI evaluation and qualification

[ADR-0040](../adr/0040-ai-routing.md) · FR-219, FR-222–223 · [Performance protocol](performance.md) · [Delivery](delivery.md#ai-evidence-across-gates)

## Platform overhead

Proposed local p95 targets. Pin fixture size, build, hardware, tokenizer, profile, concurrency, cache state, sample count and seed. Report median, p95, p99, failures, retained memory and raw samples. Exclude external inference, network and loading weights from overhead. Publish end-to-end including queues, cold start, time to first token, generation, retries, verification and recovery separately.

| Operation | Target |
|---|---:|
| Cached model lookup | < 1 ms |
| Eligibility for 100 models | < 5 ms |
| Routing decision for 100 models | < 10 ms |
| Small input token estimate | < 10 ms |
| Local budget reservation | < 10 ms |
| Warm local context assembly | < 100 ms |
| Process a small streaming event | < 2 ms |
| Fallback routing decision | < 20 ms |
| Local usage aggregation | < 10 ms |
| In-memory provider status | < 2 ms |

Define exact byte, token and row counts before qualification. Apply the [regression gates](performance.md#endurance-and-regression-gates). No measured AI performance is asserted here.

## Quality and attribution

Use versioned, permission-cleared fixtures for Rust, TypeScript, React, GPUI, PostgreSQL, SQLite optimization, unit and integration testing, debugging, architecture, code review, documentation, Arabic, mixed Arabic/English, long context, structured output, tool selection, multi-step planning, failure recovery and context transfer.

Measure first-attempt success, final acceptance, test pass rate, review rejection, human corrections, rework, unsupported claims, tool call accuracy, instruction adherence, completion time, cost per accepted task, context efficiency, recovery success and regressions. Track incomplete work, blockers and failed attempts. Publish sample size, uncertainty, risk, phase, task difficulty, version and observation window. Require predeclared minimum evidence and comparable cohorts before changing ranking. Keep private evaluation evidence scoped. Do not pool customer content or promote feedback into permissions.

| Failure | Attribute after evidence |
|---|---|
| Incorrect implementation | Distinguish model, agent role and faulty instructions |
| Network loss or device sleep | Network or node, separate from model quality |
| Quota exhausted | Provider allowance |
| Memory pressure | Resources and placement |
| Missing evidence | Context assembly |
| Broken tool | Runtime or tool adapter |
| Permission denied | Policy |
| Flaky test | Test infrastructure |
| Incomplete plan | Supervisor or planner |

Keep ambiguous cases unresolved. Report system-level failures even when excluded from model attribution. Compare skill, model, runtime, device and combination separately. Detect drift behind aliases. Re-run representative fixtures before replacing any version. Record candidate, old version, price, latency, context use, tools, errors, reviewer decision and rollback target. Retain the prior qualified version when available. Stop affected Fixed work if withdrawn.

## Model Playground

![Four isolated candidates for one task](visuals/ai-playground.svg)

Use isolated workspaces, the same base commit, input, tools, budgets, environment and independently authored tests. Vary one factor at a time across models, versions, prompt templates, context strategy, reasoning level, local/cloud and equivalent CLI/API capabilities. Capture differences when parity is impossible. Repeat stochastic runs. No production mutations, real deployments, notifications or external effects. Mock tools and providers by default. A paid comparison requires an approved test budget, authorized dataset and explicit opt-in. Avoid sending sensitive inputs for evaluation.

Illustrative Rust cursor pagination fixture. A scores 96 at 47 seconds and $1.28 with 24/24 tests. B scores 89 at 32 seconds and $0.62 with 22/24. Local scores 84 at 78 seconds and $0.12 with 21/24. D scores 94 at 56 seconds and $0.94 with 24/24. With all tests mandatory, quality floor 90 and cost prioritized between passing candidates, D wins. This fixture does not benchmark real providers.

## Load and failure suite

| Exercise | Required result |
|---|---|
| 100 connections and 1,000 model definitions | No busy polling, bounded memory and measured selection overhead |
| 10,000 switches across models and devices | Stable identity and confirmed state, one writer, no repeated effect |
| 100,000 usage records | Exact rollup of known charges, cache split, duplicates ignored and unknown exposure retained |
| Stream outage, lost receipt and CLI counter reset | Resume confirmed chunks, reconcile liability and avoid double charging |
| Quota, subscription expiry, unknown limit messages and auth errors | Correct classification, cooldown or wait with no prohibited reroute |
| Price change, cache mismatch and missing usage | Preserve historical revisions and never count missing cost as zero |
| Context overflow, revoked data and incompatible tools | Rebuild within limits or refuse without policy loss |
| Local device loss and GPU pressure | Fenced authorized transfer or pause, no unauthorized cloud spillover |
| 90 continuous days | Check retained memory, latency drift, handles, orphan processes and queue bounds under matched load |

Add short deterministic mock cases to PR CI with each implementation slice. Keep saturation, real provider tests and long runs separate. Integrity, data disclosure, duplicate effects and bypassed quality gates block immediately. Publish failed and inconclusive runs alongside passing evidence.

## Dashboard fixtures

Example capability card for a synthetic reasoning model. Context 128K, output 32K, structured output, vision and caching supported, local execution unavailable. Scores out of 100 are engineering 96, architecture 94, review 92, tool calling 95, Arabic 89, speed 68 and cost efficiency 61. Replace examples with scoped evidence and timestamps in production.

Illustrative Posta Rust dashboard over 30 days. These values demonstrate presentation only.

| Candidate | Accepted | USD per acceptance | Average seconds | Tasks |
|---|---:|---:|---:|---:|
| A | 96% | 2.70 | 124 | 184 |
| B | 91% | 1.40 | 83 | 215 |
| Local C | 84% | 0.30 | 155 | 127 |
| D | 79% | 1.10 | 65 | 96 |

Use [the router lab](visuals/README.md#try-the-ai-examples) as a separate deterministic scoring fixture. At floor 80 with tools required, Balanced selects Cloud Fast (87.70), Quality selects Cloud Reasoning (90.65), Fastest selects Cloud Fast (90.75) and Economy selects Local Coding (88.35). With Local Only, floor 87 excludes all candidates. The lab demonstrates four weighting examples within the nine policies.
