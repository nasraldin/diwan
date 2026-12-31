# Running a project for weeks

[Workflow automation](workflows.md) · One execution authority per run. Central engine selection remains open.

[Interaction Engine](interaction-continuity.md) · Fence old input and reconcile pending effects before resuming.

[Infrastructure operations](infrastructure-authority.md) · Recheck the exact operation and reconcile unknown effects before delegation.

[Project delivery](devops-authority.md) · Retain locked production Ask and separate approval for bounded recovery.

[Quality target](quality.md) · Preserve independent verification across transfers, authorship changes and reviewer assignments.

[Environment target](environments.md) · Resolve the boundary for each operation. A worktree cannot provide OS isolation.

[Project target](projects.md) · Keep task state independent of views and reserve eligible work transactionally.

[Session target](session-recovery.md) · Distinguish live reattachment from verified reconstruction. Hold unresolved effects.

[Identity target](../diwan/identity-administration.md) · Revoke only affected grants and reconcile outstanding work before reassignment.

[Recovery target](../diwan/recovery-continuity.md) · Fence obsolete writers and reconcile uncertain effects before replay.

[Reliability target](../diwan/self-healing.md) · Protect state, preserve unrelated work and verify progress before closing a recovery.

[Communication target](../diwan/network-recovery.md) · Reconcile effects before retry, check authority on delegation and reject late generations.

[Phase routing and deterministic work](ai-routing.md) · ADR-0040

[Resource contract](resources.md) · Priorities guide fair admission. A supervisor cannot increase the local ceiling.

[Architecture](README.md) · [ADR-0036](../adr/0036-supervision.md) · FR-136–139 · Accepted design, pending implementation

## Who makes the decision?

![The AI proposes, Rust checks and authorized runners execute.](visuals/layers.svg)

**Illustration** · The AI proposes, Rust checks and authorized runners execute.

```mermaid
flowchart TD
    Owner["Owner or authorized substitute"] -.-> Mission["Versioned mission"]
    Mission -.-> Rules["Policy and cost checks"]
    Signal["Durable events and timers"] -.-> Core["Rust scheduler"]
    Core -.->|Judgment needed| AI["AI supervisor"]
    AI -.->|Propose a plan or repair| Rules
    Core -.->|Ready work| Rules
    Rules -.->|Authorized and reserved| Lease["Scheduler commits fenced assignment"]
    Rules -.->|Needs a person| Inbox["Scoped approval"]
    Inbox -.->|New evidence| Signal
    Lease -.-> Runner["Runner rechecks authority"]
    Runner -.->|Progress and receipts| Signal
    classDef default stroke-dasharray: 4 3
```

All diagrams on this page and in the linked controls, recovery and benchmark guides show planned behavior with dashed lines.

The **hybrid supervisor** pairs an accountable human with an on-demand planner. The [Rust scheduler](review-ownership.md#record-writers) commits assignments and execution leases, manages queues and schedules retries. Project core commits plans and approvals. Runtime records attempts and checkpoints. The [ledger](controls.md#reserve-before-dispatch) reserves and settles costs. The **service supervisor** in [component lifecycle](lifecycle.md) manages processes. Keep these responsibilities separate. Heartbeats, idle time, queue scans and routine checks use zero model tokens. Invoke a model for an explicit judgment, then persist its proposal and adjudicate it. If the provider fails, keep authorized ready branches moving and route new judgments to an eligible fallback. Never reconstruct state from a conversation.

## Mission contract

![Posta runs for 21 days with five workers and $300. Autopilot is explicit and production remains excluded.](visuals/mission.webp)

**Interactive example** · [Open the lab instructions](visuals/README.md#try-the-posta-example). Posta runs for 21 days with five workers and $300. Autopilot is explicit and production remains excluded.

An owner creates a draft, checks feasibility and approves an immutable revision. Record tenant, project, goal, deliverables, exclusions, binding ADRs, weighted criteria, gate profile, required evidence and completion or termination rules. Include start, deadline, timezone, milestone windows, priority, eligible devices, providers, data locations, unattended grants, action restrictions, concurrency, delegation depth, maximum children, spend limits, named substitute, contact channels, quiet hours and expiry. Describe the expected team capacity, scope assumptions and fallback when no eligible device is online.

Use a preflight that shows impossible dependencies, missing reviewers, denied operations, provider caps, projected spend and unattended coverage. Resolve blocking ambiguity before committing affected work. Pin the mission revision on plans, decisions, reservations and attempts. A plan can change the order of authorized work. A change to goals, exclusions, acceptance, ceilings or authority needs a newly authorized mission revision. Invalidate affected proposals and approvals, drain or fence incompatible work and revalidate remaining evidence. Enforce revocations immediately even against pinned versions.

Balanced is the default automation preset. Supervised keeps a person in the loop. Autopilot requires explicit selection and runs only permitted actions. Personal Balanced is an independent [installation choice](setup.md). Away changes routing and availability. None of these overrides [locked actions](../07-settings-and-policies.md). A mission ends as accepted only when every required criterion has current evidence and outstanding effects and charges are reconciled. At expiry or cancellation stop new work, preserve checkpoints, reconcile outstanding operations and report incomplete scope. An expired mission cannot restart itself.

## Delegation and accountability

![Marsa, Posta and Diwan share portfolio priorities. Only Posta is expanded to show six workers.](visuals/hierarchy.svg)

**Illustration** · Marsa, Posta and Diwan share portfolio priorities. Only Posta is expanded to show six workers.

```mermaid
flowchart TD
    P["Portfolio supervisor"] -.-> A["Project A"]
    P -.-> B["Project B"]
    A -.-> E["Engineering lead"]
    A -.-> Q["QA lead"]
    E -.-> T["Task supervisor"]
    T -.-> W["Worker"]
    T -.-> R["Recovery specialist"]
    Q -.-> V["Independent reviewer"]
    W -.->|Evidence| V
    V -.->|Verdict| A
    classDef default stroke-dasharray: 4 3
```

Use only necessary levels. A small project can use one supervisor, one worker and a separate reviewer. Portfolio supervision arbitrates cross-project capacity without exposing private context. Project leads own outcomes, team leads own workstreams and task leads own complex steps. Each assignment names its owner, substitute and escalation path. Workers produce artifacts. Recovery specialists diagnose failures under their own grants. A reviewer cannot approve their own work under another profile.

Before delegation check ancestry, depth, maximum live children, supervisor count, remaining time and available funds. Intersect capabilities, device schedule, time limits and policy at each hop. Fund children from the parent's existing allocation. Prevent cycles and unbounded messages using [team rules](teams.md). Close abandoned grants on return, cancellation or takeover. Human intervention uses the same fenced protocol as automated reassignment.

## Rolling plans

![Read across one row for the current plan. Follow a column down to see goals become detailed work. Done assumes verified acceptance.](visuals/rolling.svg)

**Illustration** · Read across one row for the current plan. Follow a column down to see goals become detailed work. Done assumes verified acceptance.

```mermaid
flowchart TD
    Goal["Strategic outcome"] -.-> Stage["Milestones and critical path"]
    Stage -.-> Window["Detailed near-term DAG"]
    Window -.-> Now["Immediate ready actions"]
    Now -.-> Evidence["Cost, tests and progress"]
    Evidence -.-> Check{"Material variance?"}
    Check -.->|No| Now
    Check -.->|Within mission| Revise["Version plan and validate diff"]
    Revise -.-> Stage
    Check -.->|Goal or limit change| Owner["Request mission amendment"]
    classDef default stroke-dasharray: 4 3
```

Keep distant weeks at outcome level. Detail the next window as capacity becomes known. On each milestone, material test failure, new dependency, resource loss, cost deviation, deadline risk or relevant knowledge change, recompute the critical path and affected dependencies. Debounce repeated events. Compare prior and proposed plan revisions, record assumptions, alternatives, time, spend and quality impact, then apply through plan policy with a revision check. Reject stale plans and cycles. Preserve accepted work when evidence is still valid.

## Parallel work and integration

For example, the mail schema and API contract can progress alongside design. A stalled engine should not strand the inbox UI.

```mermaid
flowchart TD
    Spec["Requirements and architecture"] -.-> DB["Schema"]
    Spec -.-> API["API contract"]
    Spec -.-> UI["Design"]
    DB -.-> Engine["Mail engine"]
    API -.-> Engine
    API -.-> Mock["Mock API"]
    Mock -.-> Inbox["Inbox UI"]
    UI -.-> Inbox
    Engine -.-> Join["Integration on real API"]
    Inbox -.-> Join
    Join -.-> QA["Review and release candidate"]
    classDef default stroke-dasharray: 4 3
```

Mock evidence covers UI behavior only. Keep the real integration dependency. Version prerequisite outputs. Reopen affected downstream checks when a consumed artifact changes.

## Task transitions

```mermaid
flowchart TD
    New["Created"] -.->|Inputs verified| Ready["Ready"]
    Ready -.-> Assigned["Assigned"]
    Assigned -.-> Running["Running"]
    Running -.-> Verify["Verification"]
    Verify -.->|Pass| Done["Completed"]
    Verify -.->|Reject| Fix["Rework"]
    Fix -.-> Ready
    Running -.->|Blocked or failed| Diagnose["Diagnosis"]
    Diagnose -.->|Repair or delegate| Ready
    Diagnose -.-> Ask["Waiting for human"]
    Ask -.->|Current approval| Ready
    Diagnose -.->|Exhausted| Escalated["Escalated"]
    Running -.-> Unknown["Outcome unknown"]
    Unknown -.->|Receipt confirms success| Verify
    Unknown -.->|Confirmed absent| Diagnose
    classDef default stroke-dasharray: 4 3
```

The logical task records stable ID, objective, owner, plan revision, dependency edges, risk, priority, deadline, required capabilities, acceptance criteria, reviewer, estimate, maximum cost, retry and recovery policy. Each attempt adds a fresh ID, lease epoch, assigned agent, model, runner, checkpoint cursor, evidence and operation receipts. Keep failed attempts immutable. Render [board columns](../05-agentic-scrumban.md) as summaries. Waiting for approval and uncertain effects require distinct reasons even if both appear blocked.

- Ready requires verified inputs, available WIP and no outstanding conflicting operation. Assignment additionally requires current permission, budget and lease. A retry returns through dispatch.
- Pause stops new effects and checkpoints at a safe boundary. Resume through readiness checks. Cancel or supersede closes the active epoch and records remaining cleanup. A replacement links back to the original.
- Record a rollback only after verifying an authorized compensation. Unknown outcomes remain quarantined across cancellation, expiry and restart until reconciled. Denial, expired approval or an unsafe repair routes to a permitted alternative or escalation. Independent branches remain eligible.

## Choosing a worker

![Ahmed leads at 86.5 under the initial weights. Weight affordability alone to put the eligible local server first.](visuals/routing.webp)

**Interactive example** · [Open the lab instructions](visuals/README.md#try-the-posta-example). Ahmed leads at 86.5 under the initial weights. Weight affordability alone to put the eligible local server first.

Filter before scoring. Require a matching trust domain, project and owner grant, approved data location, runtime, OS, tools, isolation, device health, unattended window, available quotas, WIP and affordable worst-case request. Recheck at dispatch and before each effect. If the set is empty, publish the limiting condition and wake on a relevant change.

Normalize eligible candidates on a common 0–100 scale. For a starting example weight skill 30%, verified quality 25%, affordability 15%, speed 15% and relevant context 15%. Higher is better. Include queue time, load and transfer latency in speed, expected retries and context transfer in cost, and task-specific reliability and sample size in quality. Persist inputs, weight revision, exclusions and tie-break. Reject all-zero weights. Break ties by oldest eligible wait then stable ID. Age waiting work within priority and tenant quotas to avoid starvation.

For scores 95/94/50/82/98, the weighted result is 86.5. A revoked device still cannot win. Use conservative priors and bounded low-risk trials for new agents. Never share personal performance history beyond its scope. Recalibrate against independently accepted outcomes.

## A 21-day acceptance exercise

| Time | Event | Expected evidence |
|---|---|---|
| Day 1 | Authorize mail and offline sync for 21 days, $300 total, five workers, independent review and no production deployment | Signed-in owner, mission revision, scopes, cost envelopes, QA capacity and substitute |
| Day 4 | Ahmed is away and a local tool prompts | Record blocker, continue mock UI, fence the old attempt and restore a verified checkpoint in a permitted sandbox if available |
| Day 8 | The planner hits quota and the server restarts | Recover timers and journal, resume approved work, use an eligible model only for new decisions |
| Day 12 | An offline test fails despite a completion claim | Reopen the failed criterion and invalidate dependent evidence. Preserve unrelated verified tasks |
| Day 16 | Forecast threatens the cap | Simulate lower-cost routes and parallelism. Keep required review and ask before changing scope |
| Day 21 | The release candidate passes or the window closes | Deliver a criterion-by-criterion report, costs, outstanding liabilities and artifact links. Production remains locked. Mark missing outcomes incomplete |

This is a test scenario. Continued execution requires a reachable authority and eligible capacity. Closing the client is safe. Sleeping the only host suspends progress until recovery.

Continue with [decisions, budgets and verification](controls.md), [recovery and operations](continuity.md) and [benchmark fixtures](supervisor-benchmarks.md).
