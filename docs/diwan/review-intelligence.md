# Intelligence, economics and agents

[Review index](reviews.md) · [ADR-0056](../adr/0056-review-intelligence.md) · FR-524–533 · [DIW-1035](../15-roadmap-and-tasks.md#active-direction) · Accepted design, qualification pending

A project can spend its last funds twice if a disconnected runner treats a forecast as credit. A highly ranked agent may also have learned from material another team cannot read.

Keep one mission ledger for admission and settlement. Bind prompts, retrieval, feedback and evaluation to revisions and scopes. Competence influences selection only among authorized candidates.

Independent per-agent wallets hide concurrent obligations. Sharing raw conversations would simplify training but leaks private experience. Scoped evidence adds review time and can leave a task waiting for a priced route.

## Posta · a delayed bill

Use [fixed-precision balances](controls.md#reserve-before-dispatch) per currency. A $300 ceiling with $180 settled, $45 protected for recovery and $25 held leaves $50 for ordinary work. Two $40 requests compete. The winner times out after dispatch. Its hold becomes uncertain and the other request still cannot spend it. A final $32 receipt releases $8, leaving $18 ordinary capacity. Duplicate receipts change nothing. A bill above the hold is recorded in full and freezes affected admissions.

```mermaid
flowchart TD
 A[Two requests] --> B{Atomic cap check}
 B -->|Insufficient| C[Queue losing request]
 B -->|Admitted| D[Hold and outbox]
 D --> E{Final receipt}
 E -->|Timeout| F[Uncertain exposure]
 F -->|Reconcile| E
 E -->|Unique| G[Settle actual usage]
 G --> H[Recalculate availability]
 C --> H
```

## Learning boundary

```mermaid
flowchart TD
 A[Verified outcome] --> B{Reuse allowed}
 B -->|No| C[Keep private]
 B -->|Yes| D[Redact and test]
 D --> E{Independent review}
 E -->|Reject| C
 E -->|Pass| F[Versioned project lesson]
 F --> G[Scoped retrieval]
 F -->|Withdraw| H[Invalidate dependent indexes]
```

## Verification matrix

Each review below defines an independently testable slice. Gate numbers identify the first fixture, including simulated dependencies. Live qualification waits for the owning services and [integrated checks](reviews.md#qualification-protocol). All examples are synthetic.

## P01

**Cost management, FinOps, token economics and budget intelligence** · R59 · FR-524 · G3 · [Autonomous decision-making](controls.md) · [AI providers, models and intelligent routing](ai-routing.md)

_Who reserves shared spend across projects, providers and concurrent retries?_

**Mission ledger.** Commit plan revision, hold and dispatch intent together under a leadership epoch. Key settlement by provider account and receipt, map it to the attempt and retain rate revision, units, cache reads and writes. Project token, currency and device limits independently. Forecast remaining accepted work using recent comparable tasks.

**Failure and recovery.** Unknown usage stays unpriced with bounded exposure. Require a ceiling or pause. Retry only after a new admission, preserve the original liability and never reset caps on transfer.

**Acceptance.** Reconcile a timeout, late invoice, cache hit and duplicate charge against one cap. Reproduce the $18 balance above and reject billing the parent twice.

## P02

**Agent intelligence, learning and continuous improvement** · R60 · FR-525 · G5 · [Shared intelligence and organizational memory](memory.md) · [Agent runtime, identity and capabilities](runtime.md)

_Which feedback may become durable knowledge and who can reverse it?_

**Knowledge steward.** Promote a sanitized method from verified outcomes through candidate, isolated replay, reviewer approval and limited release. Track source grants, revision, evaluation cohort and expiry. Keep profile preferences local unless explicitly shared.

**Failure and recovery.** A revoked source invalidates derived lessons, embeddings and prompt caches. Quarantine affected suggestions, retain permitted audit references and re-evaluate independently sourced versions.

**Acceptance.** Retract a bad lesson without exposing private examples. Assert no newly assembled context includes the withdrawn lesson.

## P03

**Agent performance, evaluation and leaderboards** · R61 · FR-526 · G5 · [Prior specification](../platform/agent-performance.md)

_How are quality, latency and cost normalized across tasks?_

**Evaluation service.** Compare matched task families, difficulty, budgets and tool access on held-out fixtures. Publish sample size, first-pass acceptance, regression rate, time and cost per accepted result. Keep ranks installation-local, opt-in and separate from personnel decisions.

**Failure and recovery.** Suppress ordering for insufficient evidence or overlapping uncertainty. Exclude self-grading and flag leaked fixtures for fresh evaluation.

**Acceptance.** Compare blind reruns and flag small samples or manipulated scores. Swap agent labels and confirm the verdict follows evidence. Zero accepted tasks produces no cost ratio.

## P04

**Agent creation, configuration and personality** · R62 · FR-527 · G1 · [Agent runtime, identity and capabilities](runtime.md) · [Teams, identity and administration](identity-sharing.md)

_Which settings inherit from a template and which belong to the owner?_

**Agent directory.** Instantiate an immutable template revision into a fresh identity. Merge allowed defaults and owner preferences under organization restrictions. Personality changes tone only. Show resolved model, language, tools and memory scope before activation.

**Failure and recovery.** Invalid overrides keep the previous revision. Retirement stops new leases, drains work and transfers only authorized project artifacts.

**Acceptance.** Clone, edit and retire an agent without inheriting secrets. Verify distinct identity, empty private memory and unchanged team grants after editing tone.

## P05

**Prompt engineering, prompt registry and versioning** · R63 · FR-528 · G5 · [Context management and token optimization](ai-context.md) · [Tooling, MCP, skills and plugins](extensions.md)

_How are prompts composed, reviewed, pinned and rolled back?_

**Prompt catalog.** Store typed variables, locale, provenance, digest and tests per revision. Compose protected instructions separately from quoted data. Pin resolved revision, model and tool schema in each run. Resolve secrets only at the authorized effect boundary.

**Failure and recovery.** Rollback moves the default pointer for future runs. Quarantine unsafe pins and require explicit replan for affected work. Never copy raw private inputs into the catalog.

**Acceptance.** Reproduce a run with a previous prompt and capture redacted differences. Check injection fixtures cannot promote quoted content to policy and compare assembled digests.

## P06

**Multi-agent communication, negotiation and consensus** · R64 · FR-529 · G5 · [Supervisor and task orchestration](supervision.md) · [API, RPC and real-time events](network-streams.md)

_Who resolves contradictory assignments and deadlocks?_

**Project supervisor.** Exchange correlated proposals with task revision, dependencies, lease epoch, expiry and cost. Allow bounded counteroffers. Independent reviewers may disagree. Only the supervisor commits an assignment after current policy checks.

**Failure and recovery.** On a cycle, stop negotiations and choose an eligible bid deterministically by constraints, cost and stable ID. Escalate tied safety disputes. Fence the old lease before takeover.

**Acceptance.** Partition peers and converge on one authorized assignment. Reject stale votes and verify a single live writer after reconnect.

## P07

**Planning, reasoning and problem-solving strategies** · R65 · FR-530 · G4 · [Supervisor and task orchestration](supervision.md) · [Workflow automation](workflows.md)

_When should a plan split, replan or terminate?_

**Planner.** Use deterministic steps for known procedures and a bounded planner for new dependencies. Record goals, evidence, assumptions, acceptance tests and alternatives. Charge planning time and calls to the mission. Expand only ready work.

**Failure and recovery.** When progress stalls or a premise changes, invalidate descendants, retain verified outputs with matching inputs and cap replans by time and cost. Escalate unchanged failures.

**Acceptance.** Invalidate a dependency mid-run and preserve valid completed work. Introduce a dependency cycle and verify zero dispatch from the invalid plan.

## P08

**Human-in-the-loop, feedback and intervention** · R66 · FR-531 · G3 · [Autonomous decision-making](controls.md) · [Interactive sessions and continuation](sessions.md)

_How do pause, correction, delegation and expiry interact?_

**Intervention service.** Separate pause, stop, correction and approval. Bind consent to actor, effect digest, target, limits, expiry and plan version. A substitute needs their own current grant. Keep unrelated tasks runnable.

**Failure and recovery.** Serialize takeover and approval against one revision. Reject obsolete answers, reconcile dispatched effects and require fresh approval for a changed target.

**Acceptance.** Race an expired approval against a user takeover. Check one winning transition and an explained rejection on the other device.

## P09

**Knowledge retrieval, RAG, embeddings and semantic search** · R67 · FR-532 · G5 · [Prior specification](../platform/knowledge-and-retrieval.md)

_How are retrieval quality, index freshness and embedding upgrades evaluated?_

**Retrieval service.** Authorize candidates before lexical, vector and graph search. Fuse ranks, deduplicate by source revision and pack cited chunks under the context budget. Key indexes by scope, embedding revision and dimension.

**Failure and recovery.** Build replacement indexes alongside old ones, replay changes including tombstones and switch only after recall and isolation checks. Fall back to authorized lexical results during rebuild.

**Acceptance.** Measure multilingual recall and revoked-source exclusion after reindexing. Report recall at ten and tail latency on Arabic and English queries with zero forbidden hits or snippets.

## P10

**Local AI, GPU, inference and model management** · R68 · FR-533 · G4 · [Resource management and performance](resources.md) · [AI providers, models and intelligent routing](ai-routing.md)

_How are model downloads, placement, eviction and offline fallback controlled?_

**Local model manager.** Validate license, source, digest and storage before staging weights. Reserve weights, per-session KV cache, scratch memory and thermal headroom. Count unified memory once. Prefer warm eligible routes within [local capacity](ai-context.md).

**Failure and recovery.** Evict idle caches first, reduce parallelism and pause if still over budget. Never route private prompts remotely to recover capacity. Resume from a validated checkpoint.

**Acceptance.** Run under memory pressure with no permitted cloud fallback. Measure cold load, tokens per second and reclamation after cancellation. Reject any outbound inference request.
