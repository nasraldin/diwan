# Independent review and verified integration

[Project delivery](devops-pipelines.md) · Promote the verified digest. Passing QA does not authorize production.

[Quality target](quality-review.md) · Validate trusted receipts and current approvals on the exact combined candidate.

[Projects](projects.md) · [Conflict policy](project-conflicts.md) · [Queue simulator](visuals/README.md#try-the-project-examples)

## Review contract

Link each PR or MR to the task, change set, repository, affected paths, criteria, implementation commits, risk, author, base, test environment, checks and rollback plan. A draft is progress only. Preserve blocking comments until independently resolved. Reviewers have distinct identities, sessions and permissions from builders. Detect delegated self-approval and conflicts of interest across model changes. Prefer another model or provider when available. An isolated reviewer on a small team still needs explicit authority and budget. If no independent reviewer is available, wait or reassign without waiving the gate.

Select functional, architecture, security, performance, database, concurrency, API compatibility, infrastructure, accessibility, localization, documentation, dependency and license, test coverage, maintainability and resource usage reviews from actual changes and policy. Preserve mandatory reviews and human gates. Recompute risk on each revision.

![PR 184 blocked by outstanding review](visuals/pm-review.svg)

## Twenty quality gates

| ID | Gate | Required witness |
|---|---|---|
| GQ-01 | Build Success | Reproducible build and artifact identity |
| GQ-02 | Formatting | Clean formatter check |
| GQ-03 | Zero Lint Warnings | No warnings or hidden suppressions |
| GQ-04 | Type Safety | Strict checks for applicable languages |
| GQ-05 | Unit Tests | Named passing suites |
| GQ-06 | Integration Tests | Verified component and contract results |
| GQ-07 | End-to-End Tests | Critical journeys on the candidate |
| GQ-08 | Security Checks | Required reviews and finding dispositions |
| GQ-09 | Secret Scanning | Clean authorized scan without exposing matches |
| GQ-10 | Dependency Checks | Locked versions, provenance and vulnerability disposition |
| GQ-11 | License Compliance | Policy-compatible inventory |
| GQ-12 | Performance Regression | Matched baseline and candidate samples |
| GQ-13 | Memory & Resource Regression | Peak, steady state and teardown evidence |
| GQ-14 | Architecture Compliance | Enforced module boundaries and relevant decisions |
| GQ-15 | Independent Review | Eligible reviewer and no unresolved blocking comments |
| GQ-16 | Acceptance Criteria Evidence | Every required criterion linked to proof |
| GQ-17 | Documentation Consistency | Affected contracts, examples and user guidance aligned |
| GQ-18 | Migration & Recovery Safety | Verified restore, rollback or repair-forward plan |
| GQ-19 | Cross-platform Compatibility | Applicable platform matrix and parity results |
| GQ-20 | Final Integration Verification | Exact combined candidate verified under current policy |

Gate states are Pending, Running, Passed, Failed, Blocked, Stale and Not Applicable. Only Passed and policy-authorized Not Applicable with recorded justification satisfy a gate. A builder cannot select exemptions. Treat missing, skipped, cancelled, unknown or expired evidence as incomplete. Never disable tests, alter policy or raise a budget to turn failure into success.

Record immutable evidence references with trusted issuer, environment, tool and version, criterion revision, exact inputs, timestamp, expiry and policy revision. Example projection with synthetic revision labels follows.

```json
{
  "task_id": "POS-142",
  "repository_id": "posta-core",
  "head_sha": "example-head-4",
  "base_sha": "example-base-2",
  "candidate_sha": "example-combined-7",
  "policy_revision": 12,
  "checks": {
    "build": "passed",
    "unit_tests": "passed",
    "integration": "passed",
    "security_review": "pending"
  },
  "acceptance_evidence": {"required": 5, "verified": 4},
  "merge_eligible": false
}
```

Recompute eligibility from the evidence authority, never from a submitted boolean. A new head invalidates dependent checks and approvals. Re-evaluate policy changes, changed environment, reviewer revocation and base drift. Carry evidence forward only for explicitly permitted identical inputs.

## Integration queue

![Failure of B invalidates its dependent candidate](visuals/pm-queue.svg)

Use one merge authority per target. Prefer a qualified [GitHub merge queue](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/configuring-pull-request-merges/managing-a-merge-queue) or [GitLab merge train](https://docs.gitlab.com/ci/pipelines/merge_trains/). Verify required GitHub Actions checks run on `merge_group` for queued changes. Distinguish single merged-result pipelines from tests of ordered cumulative changes. When native support is missing, use a Diwan-managed queue only with enforced target protection, serialized conditional publication and verifiable results.

1. Order by dependencies, risk, priority and age. Pin target, ordered PR heads, strategy, policy and environment. Bound speculative candidates by resources.
2. Build an isolated candidate on the current base plus eligible predecessors. Record its object ID, tree and exact inputs. Run applicable tests on that combined result.
3. If A passes, A+B fails and A+B+C is waiting, hold B for diagnosis. Keep A only if still valid. Rebuild C without B only when independent. A failure in combination does not prove B alone is defective.
4. At publication, refresh grants, unresolved comments, exact heads, base, approvals and gate evidence. Reject stale candidates atomically. An independent target update invalidates affected candidates. A verified predecessor landing exactly as planned can retain matching evidence.
5. For direct candidate promotion require exact identity. For allowed squash or rebase, require proven tree equivalence, intended parent lineage and approved method. If checks depend on commit metadata, require exact revision verification. Disable automatic merge when equivalence or atomic preconditions cannot be guaranteed.
6. Record the operation ID and reconcile host receipt, final ref, tree, actor and policy. A lost reply is an unknown outcome. Inspect the provider before retry. A mismatch freezes further integration, raises an incident and starts authorized recovery. Mark Integrated only after confirmation. Done also requires complete task evidence.

```mermaid
sequenceDiagram
    participant Q as Queue
    participant H as Host
    participant CI as Checks
    participant P as Policy
    Q->>H: Pin base and ordered heads
    Q->>CI: Test combined candidate
    CI-->>Q: Evidence for exact inputs
    Q->>P: Recheck grants and approvals
    P-->>Q: Current eligibility
    Q->>H: Conditional promotion if eligible
    alt Changed references
        H-->>Q: Reject and rebuild
    else Confirmed
        H-->>Q: Verify receipt and content
    else Unknown
        Q->>H: Reconcile before any retry
    end
```

## Seven recovery boundaries

![Preserve shared history through a verified repair](visuals/pm-rollback.svg)

| Record | Recovery scope |
|---|---|
| Working Snapshot | Authorized uncommitted edits and file-level restore |
| Task Checkpoint | Context, task state, workspace and pending effects |
| Git Commit | Known code revision and unpushed work |
| Review Snapshot | Exact reviewed revision, findings and approvals |
| Integration Snapshot | Tested combination, tree and parent references |
| Release Snapshot | Signed or verified artifacts and manifest |
| Deployment Record | Environment, release identity and external receipts |

Stage and compare before restoring files or worktrees. Never erase newer local changes. Reverse shared commits or merges through an independently tested corrective change preserving history. Verify the correct merge parent. Restore releases through verified artifacts. Database repair and deployment reversal require separate authorization, consistency checks and receipts. Reverting code cannot undo external effects.
