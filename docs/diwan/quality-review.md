# Code review and verified integration

[Project delivery](devops-pipelines.md) · Promote the verified digest. Passing QA does not authorize production.

[Quality Engine](quality.md) · FR-433–436 · [Canonical GQ-01–20](project-integration.md#twenty-quality-gates)

## Sixteen specialties

Select from actual changes and transitive impact. Combine compatible specialties under qualified reviewers. Preserve independence and mandatory human approvals. Recompute on every revision.

| Specialty | Evidence |
|---|---|
| Functional | Requirement and negative-case outcomes |
| Architecture | Dependency boundaries and ADR compliance |
| Security | Grant, privacy and isolation checks |
| Performance | Matched measurements |
| Memory | Retention and disposal traces |
| Concurrency | Interleavings, cancellation and lock order |
| Database | Query plans, migration and recovery |
| API | Contract and consumer checks |
| UI | Interaction and layout checks |
| Accessibility | Keyboard and semantic tree |
| Localization | Locale, direction and fallback |
| Test | Oracle quality and independent reproduction |
| Dependency | Provenance, locks and licenses |
| Infrastructure | Deployment and rollback evidence |
| Maintainability | Complexity, coupling and ownership |
| Documentation | Accurate examples and supported behavior |

Record severity, exact location, candidate, evidence, rationale, owner and resolution. Critical data loss or privilege violations and High functional failures block immediately. Resolve Medium and Low findings as well. Diwan requires every confirmed new defect fixed before integration. Suggestions are optional. An independent reviewer may dismiss a false positive with evidence. Preserve history and reopen affected findings on revision changes. On disagreement require a reproducible claim, independent experiment, baseline comparison, then third specialist or owner for unresolved intent. Model majority cannot substitute for evidence.

## Trusted evidence

![Receipt validation](visuals/qa-evidence.svg)

A worker cannot approve its own report. Issue an attempt-specific challenge to an enrolled runner or trusted CI source. Separate the collector from writable project output. Match the signed or authenticated receipt to the challenge, authority, policy, exact inputs and artifact digests. Fetch authoritative results independently and compare expected IDs with discovered, selected, executed and terminal sets. Reject duplicate, replayed, truncated, expired, untrusted and unrelated results. An imported XML file alone is an unverified claim. For sensitive device-originated work require reproduction on an independent organization runner when policy specifies.

| Record | Required fields |
|---|---|
| Scope | Organization, project, task, criterion, suite, attempt, run and operation IDs |
| Actors | Builder, reviewer, authenticated manual tester or CI identity, runner trust and device |
| Candidate | Base, ordered heads, full commit and tree, artifact identity and environment lock |
| Execution | Plan, case inventory, command, framework, versions, configuration, selection, seeds and policy revision |
| Receipt | Start and end times, outcomes, prior attempts, resources, costs, source identity and integrity proof |
| Attachments | Scoped logs, reports, screenshots, video where necessary, object references and verified digests |

Example EV-2026-01482, POS-142 attempt 04, abbreviated a8c4f21, Linux ARM64 runner 03, L3 microVM, cargo test, plan v12, 1,284 expected and executed, all passed with zero skips in 42.8 seconds. This verifies one suite only. Manual results also require observed environment, steps and authenticated tester. Redact before storage, authorize each disclosure, retain pinned evidence and audit expiry. Missing required artifacts invalidate dependent decisions.

## Gate evaluation and publication

```mermaid
flowchart TD
  A[Pin policy and candidate] --> B{Receipt trusted?}
  B -->|No| C[Hold and investigate]
  B -->|Yes| D{Required evidence complete?}
  D -->|No| E[Repair or obtain proof]
  E --> A
  D -->|Yes| F{Current refs and authority?}
  F -->|No| G[Invalidate dependent evidence]
  G --> A
  F -->|Yes| H[Conditional publication]
  H --> I{Host receipt matched?}
  I -->|Yes| J[Integrated]
  I -->|Unknown| K[Reconcile before retry]
```

Apply the existing twenty gates once. GQ-01–04 cover build and static checks, 05–07 test execution, 08–11 security and supply chain, 12–14 performance, memory and architecture, 15–19 independent review, acceptance, documentation, recovery and platform coverage. GQ-20 verifies the combined result. Resolve applicability before dispatch. Record pass, fail, missing, stale or explicitly inapplicable with reviewed rationale. A scoped exception needs an authorized issuer, reason, expiry and compensating evidence where policy permits. It cannot turn a failure into a pass or override a mandatory floor. No builder, supervisor or UI supplies the eligible flag.

![Two passing branches can fail together](visuals/qa-queue.svg)

Test authentication A and permissions B separately and on main v120 + A + B. A session-permission failure blocks that combination. Reproduce the smallest conflicting set. Retain valid predecessors and rebuild independent successors without failed dependencies. Recheck reviewer eligibility, unresolved comments, grant, head, base, policy, environment, test revision and exact tested tree before the protected write. Follow [conditional promotion, final receipt and rollback](project-integration.md#integration-queue). A changed input invalidates dependent approvals even at 20/20.

At the reviewed baseline `7d19f75`, `.github/workflows/ci.yml` lacks `merge_group`. Before enabling native GitHub queues, DIW-1030 must add and exercise required checks on the actual merge group, validate event-specific refs, permissions, filters and stable check names, and prove a failed or missing required check prevents publication. Test base drift and predecessor removal. Until qualified keep native automatic promotion disabled. This architecture update does not change CI triggers.
