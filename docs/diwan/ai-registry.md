# AI provider and routing registry

[ADR-0040](../adr/0040-ai-routing.md) · FR-221 · [Registration contract](registries.md#registration-contract)

Each group names the accountable owner for its six logical views. Register ID, version, canonical record, scope, permitted readers, evidence, freshness, lifecycle, cost reference, release and failure hooks. Exercise denial, stale input and disposal on every row. Reject duplicates and missing owners. Use existing runtime attempts, security grants, mission reservations, DS-42 retrieval and RM budgets by reference.

## Providers and connections

Owner · Provider manager

| ID | Registry | Acceptance check |
|---|---|---|
| AI-01 | Provider | Reject a disabled provider even if cached as healthy |
| AI-02 | Provider Adapter | Return explicit unsupported operations and release handles on cancellation |
| AI-03 | Connection | Revoke one connection without leaking its private account identity |
| AI-04 | Authentication Method | Keep owner credentials in the broker through transfer |
| AI-05 | Provider Entitlement | Reject an unverified automated use of a personal subscription |
| AI-06 | Provider Compatibility | Block incompatible runtime and endpoint revisions |

## Models and capabilities

Owner · Model catalogue

| ID | Registry | Acceptance check |
|---|---|---|
| AI-07 | Model | Resolve an owner-supplied ID without treating it as verified |
| AI-08 | Model Version | Detect alias drift and pin resolved version in evidence |
| AI-09 | Model Capability | Reject a route lacking required tool or schema support |
| AI-10 | Model Modality | Reject an image on a text-only route before upload |
| AI-11 | Tokenizer | Recompute serialized context with the destination tokenizer |
| AI-12 | Model Deprecation | Warn before known retirement and pause withdrawn Fixed routes |

## Routing and selection

Owner · Deterministic router

| ID | Registry | Acceptance check |
|---|---|---|
| AI-13 | Routing Policy | Default to Balanced and apply Local Only to every profile |
| AI-14 | Task Classification | Route a heartbeat to native checks without inference |
| AI-15 | Model Eligibility | Deny a high-scoring route outside the approved region |
| AI-16 | Routing Score | Reproduce normalized weights and deterministic ties |
| AI-17 | Fallback Strategy | Continue unrelated tasks when no eligible alternative exists |
| AI-18 | Model Switching | Preserve identity and fenced ownership through checkpoint 28 |

## Context engineering

Owner · Context engine

| ID | Registry | Acceptance check |
|---|---|---|
| AI-19 | Context Assembly | Reuse DS-42 with source citations and destination checks |
| AI-20 | Context Budget | Protect mandatory policy and the output reserve |
| AI-21 | Prompt Template | Pin template and tool revisions for reproduction |
| AI-22 | Context Compression | Retrieve original evidence from a bounded summary |
| AI-23 | Context Dependency | Invalidate derived inputs when a source is withdrawn |
| AI-24 | Prompt Cache | Separate reads and writes and reject cross-scope reuse |

## Cost and quotas

Owner · Mission ledger

| ID | Registry | Acceptance check |
|---|---|---|
| AI-25 | Model Pricing | Replay old charges using their original price version |
| AI-26 | Token Accounting | Handle inclusive cache counters and reasoning subsets once |
| AI-27 | Subscription Usage | Keep equivalent value outside actual spend |
| AI-28 | Provider Quota | Bound concurrent reservations across a shared allowance |
| AI-29 | Cost Estimation | Reject unbounded exposure in strict mode |
| AI-30 | Cost Reconciliation | Apply a delayed receipt exactly once after failover |

## Reliability and availability

Owner · Provider health manager

| ID | Registry | Acceptance check |
|---|---|---|
| AI-31 | Provider Health | Limit concurrent probes across idle connections |
| AI-32 | Rate Limit | Return Unknown for unsupported CLI wording |
| AI-33 | Circuit Breaker | Allow a bounded probe before reopening traffic |
| AI-34 | Retry Policy | Keep retry count and cost ceilings across leader changes |
| AI-35 | Stream Recovery | Resume confirmed chunks and reconcile ambiguous effects |
| AI-36 | Provider Incident | Separate auth, quota and outage without disclosing prompts |

## Local inference

Owner · Local model manager

| ID | Registry | Acceptance check |
|---|---|---|
| AI-37 | Local Inference Engine | Keep core controls available without a runtime |
| AI-38 | Local Model Artifact | Reject a corrupt download before loading |
| AI-39 | Hardware Compatibility | Check peak host and device memory before launch |
| AI-40 | Quantization | Qualify quality and fit for each weight format |
| AI-41 | Inference Resource | Reuse RM allocations without double charging shared pages |
| AI-42 | Model Residency | Unload idle weights only after sessions drain |

## Evaluation and optimization

Owner · Evaluation service

| ID | Registry | Acceptance check |
|---|---|---|
| AI-43 | Model Evaluation | Separate model errors from device and policy failures |
| AI-44 | Evaluation Dataset | Verify fixture authorization, version and isolation |
| AI-45 | Quality Metrics | Report denominators, uncertainty and incomplete work |
| AI-46 | Model Benchmark | Compare identical inputs and preserve raw evidence |
| AI-47 | Routing Feedback | Prevent feedback from changing grants or bypassing review |
| AI-48 | Optimization Recommendation | Reject cheaper proposals violating any quality gate |
