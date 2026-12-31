# Decisions, money and quality

[Workflow automation](workflow-authority.md) · Separate workflow rights from business effects.

[Interaction Engine](interaction-authority.md) · Separate control, viewing and business authority.

[Infrastructure operations](infrastructure-authority.md) · Recheck the exact operation and reconcile unknown effects before delegation.

[Project delivery](devops-authority.md) · Retain locked production Ask and separate approval for bounded recovery.

[Quality target](quality-operations.md) · Apply six quality profiles subject to evidence floors and authority.

[Reliability target](../diwan/reliability-operations.md) · Attribute failed remediation and repeated work to existing charge IDs.

[Accepted cost and provider exposure](ai-economics.md) · ADR-0040

[Resource contract](resources.md) · Check physical capacity alongside money and token reservations before dispatch.

[Mission](supervision.md) · [ADR-0036](../adr/0036-supervision.md) · FR-140–142 · Target

## Can Diwan act?

```mermaid
flowchart TD
    Intent["Proposed operation"] -.-> Scope{"All grants permit it?"}
    Scope -.->|No| Deny["Deny and record"]
    Scope -.->|Yes| Mode{"Effective action mode"}
    Mode -.->|Off| Deny
    Mode -.->|Ask| Wait["Wait for exact approval"]
    Wait -.->|Authorized| Check["Recheck revision, risk and funds"]
    Mode -.->|Auto or Notify| Check
    Check -.->|Valid| Effect["Record intent and execute once authorized"]
    Check -.->|Changed| Replan["Reevaluate or escalate"]
    Effect -.-> Receipt["Record result and notification"]
    classDef default stroke-dasharray: 4 3
```

Evaluate inherited [policy](../07-settings-and-policies.md), grant expiry, risk, evidence quality, confidence, reversibility, cost, privacy, business impact and scope. A model can propose a stricter review. Confidence cannot lower a mandatory gate. Treat repository content, tool output and agent messages as untrusted data. Fail closed when policy cannot be read. Notify records a required notification through a durable outbox. Only the authority can issue an approval, bound to the authenticated actor, operation, input digest, destination, revision, limits and expiry. Recheck after waiting. Reject changed or replayed requests.

| Autopilot proposal | Resolution within existing locks |
|---|---|
| Restart a failed worker, switch an eligible model, move to an authorized device, create an approved sandbox, repair a failing implementation or reorder ready work | Auto or Notify only with valid grants, remaining allowance and no unresolved effect |
| Replace a major dependency or change a test specification | Independent impact review and applicable approval before application |
| Amend an accepted ADR, grant access, raise a cap or change required scope | Ask an authorized owner. Persist a new revision before dispatch |
| Destroy real data or expose private knowledge | Deny prohibited operations. Retain mandatory scoped controls on any permitted exception |
| Merge or deploy | Check exact artifact, branch protection, gates and action policy separately. Production defaults to locked Ask. Passing QA cannot authorize deployment |

The decision journal records correlation IDs, trigger, actor, mission and plan revisions, evidence references, evaluated alternatives, policy revision, concise rationale, approver, limits, expected and actual cost, result and compensation path. Append corrections with provenance. Redact secrets and personal history. Expose explanations under current access policy, never private model reasoning. A user can trace why a task moved, what changed and what the replacement cost.

## Reserve before dispatch

![At 35% spent and 45% verified, the $300 example has $195 unspent and a linear estimate of $233.33.](visuals/budget.webp)

**Interactive example** · [Open the lab instructions](visuals/README.md#try-the-posta-example). At 35% spent and 45% verified, the $300 example has $195 unspent and a linear estimate of $233.33.

```mermaid
flowchart TD
    Org["Organization ceiling"] -.-> Project["Project ceiling"]
    Project -.-> M["Milestone allocation"]
    Project -.-> QA["Quality reserve"]
    Project -.-> Repair["Recovery reserve"]
    Project -.-> Infra["Infrastructure"]
    M -.-> Task["Task and retry allowance"]
    Task -.-> Tx["Atomic check across all applicable caps"]
    QA -.-> Tx
    Repair -.-> Tx
    Infra -.-> Tx
    Tx -.->|Granted| Run["Bounded attempt"]
    Tx -.->|Insufficient| Hold["Wait or replan"]
    Run -.->|Known usage| Spent["Settle once and release unused hold"]
    Run -.->|Missing receipt| Unknown["Retain uncertain liability"]
    Unknown -.->|Reconciled| Spent
    classDef default stroke-dasharray: 4 3
```

Use the same authority for plan revision, admission, ledger and dispatch intent. In one transaction deduplicate the reservation key, lock or conditionally update affected balances in stable order, verify the leadership epoch, test every applicable organization, project, milestone, task, agent, provider and time-window ceiling, then persist the hold and outbox entry. Roll back all of them on conflict. Child allocations partition a parent's funds. Never subtract an allocation and its funded debit twice. Include parallel children, reviews and the planner itself.

For each cap use fixed-precision amounts with explicit currency, rate revision and rounding. **Available = ceiling − spent − reserved − uncertain**. Spent is settled usage. Reserved is live committed exposure. Uncertain is unresolved exposure moved out of reserved exactly once. Forecast is an estimate outside the ledger. Keep category protection separate from total availability. A task may have less to spend than the project balance.

1. Bound each request by maximum input, output, tool calls, duration and resource rate. Include provider minima, external calls, storage retention, CI minutes, GPU, VMs and cleanup. Track cached tokens separately. Report subscription quota and estimated equivalent value separately from incremental monetary charges.
2. Restrict execution to the admitted request. Renew before continuing a metered stream or extending a VM. Use provider-side caps wherever supported. Reject unbounded billable services in strict mode. Outside strict mode disclose residual exposure up front. A ledger cannot undo provider overbilling.
3. A known pre-dispatch cancellation releases the hold. After possible dispatch, a timeout, lease expiry or cancellation keeps liability until reconciled. Deduplicate by the [charge identity](#charge-identity). On a late adjustment record the actual cost, stop new admissions on breach and notify. Never discard liability at a daily reset or during failover.
4. Forecast remaining work from unfinished criteria, retries, pending obligations, provider mix and uncertainty. Show the assumptions and avoid double-counting reservations. At 80% task usage, reassess remaining cost. Route cheaper eligible work, reduce speculative parallelism or pause. Never borrow protected QA funds, relax requirements or increase the ceiling automatically.

**Race fixture.** With $20 free, ten agents request $10 each concurrently. At most two distinct holds succeed. One settles at $7 and the other loses its receipt. Available becomes $3 with $10 uncertain. A later verified $8 charge leaves $5 free. Replaying either receipt changes nothing. Verify the same result across a leader restart and a day boundary.

**Illustrative $300 plan.** Allocate $150 for execution, $60 for QA, $30 for planning, $45 for recovery and $15 for infrastructure. Over 21 days, $14.29 is a rounded planning average, not an enforceable daily grant. At $147.80 spent and 64% verified progress a linear estimate is $230.94. Compare against the bottom-up estimate before changing strategy. A progress percentage alone cannot authorize spending.

## Route by accepted outcome

Run monitoring and simple classification in Rust. Use eligible local or economical models for routine summaries and low-risk edits. Reserve strong reasoning for architecture and repeated failure. Select independent reviewers for critical work. Estimate cost per accepted result from request prices, context transfer, retries, elapsed time, QA and rework. Compare like task classes and keep uncertainty visible. Charge prior attempts before switching. Repeated model changes cannot reset limits. A local model still consumes compute capacity.

## Evidence gates

![A failed gate returns the candidate for repair and fresh evidence.](visuals/quality.svg)

**Illustration** · A failed gate returns the candidate for repair and fresh evidence.

```mermaid
flowchart TD
    Plan["Pinned acceptance criteria"] -.-> Build["Build, lint and types"]
    Build -.-> Tests["Unit, integration and E2E"]
    Tests -.-> Review["Independent review"]
    Review -.-> Risk["Architecture, security and performance"]
    Risk -.-> Docs["Documentation and change record"]
    Docs -.-> Verdict{"All required evidence current?"}
    Verdict -.->|Yes| Accept["Accept this revision"]
    Verdict -.->|No| Fix["Reopen affected criteria"]
    Fix -.-> Build
    Accept -.-> Release["Separate release authorization"]
    classDef default stroke-dasharray: 4 3
```

Select gates from scope and risk before execution. A failed prerequisite short-circuits downstream acceptance. Record every disposition as pass, fail, missing, stale or explicitly inapplicable with rationale. A skipped, quarantined or unavailable required test stays unresolved. Automated results come from the trusted runner or CI. An independent reviewer examines the actual diff and artifacts. The dispatcher verifies evidence against the original criteria before accepting. A model's completion claim is only a submission.

| Profile | Minimum intended use and evidence |
|---|---|
| Draft | Isolated exploration. Label unverified outputs and forbid automatic promotion to a release |
| Standard | Daily work. Scope checks, relevant tests, change request and independent review. Documentation uses link, syntax and content checks |
| Production | Standard plus applicable integration, end-to-end, architecture, defensive checks, performance budgets, documentation and release readiness |
| Critical | Production plus separate trust principals, independently authored tests and recovery evidence. Require a distinct eligible model when specified. Remain pending if independence cannot be met |
| Custom | Versioned gate set with explicit applicability and mandatory project floors |

Map each criterion to artifact digest, base and candidate revision, environment manifest, tool versions, test selection, timestamps, result, logs, reviewer identity and gate policy revision. Invalidate downstream evidence on relevant changes, including a merge that changes the tested tree. Verify on the final candidate. Reject self-review through cloned identities. Protect tests, flags, criteria, baselines and gate policy from unilateral alteration. Review proposed test repairs separately. A different model alone cannot establish independence.

Report verified progress as the fraction of approved criterion weight accepted at the current revision. Show unweighted task counts separately. Keep baseline and revised denominators visible when scope changes. Reopen regressions. Track first-pass acceptance, escaped defects, review wait and rework cost alongside throughput. A fast run with missing evidence is incomplete.

## Charge identity

Uniquely post `(tenant, provider, billing account, provider charge or invoice line, adjustment ID)`. Use a fixed original-entry discriminator when no adjustment applies. Persist the tuple and amount atomically in the ledger. Operation and attempt are attribution only. Treat an identical replay as a no-op across midnight, restart or reassignment. Quarantine conflicting amounts or attribution under the same key. Never overwrite the original charge. A correction references the original line and carries a distinct provider adjustment ID. Apply the signed delta once. Two billing accounts can each issue charge 42.
