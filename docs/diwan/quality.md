# Independent quality assurance

[Workflow automation](workflow-benchmarks.md) · Require correctness before weighted engine comparison.

[Interaction Engine](interaction-vision.md) · Require independent baseline review and protected evidence.

[Project delivery](devops-pipelines.md) · Promote the verified digest. Passing QA does not authorize production.

[ADR-0051](../adr/0051-quality.md) · FR-424–443 · [Try the quality examples](visuals/README.md#try-the-quality-examples) · Accepted Community target

![Independent roles and authority](visuals/qa-roles.svg)

## Ownership and trust

| Role | Owns | Constraint |
|---|---|---|
| Owner or delegate | Requirements, expected behavior, policy, budget and approvals | Resolve ambiguous intent before acceptance |
| Supervisor | Schedule, fund, reassign, diagnose and escalate | Cannot change failed outcomes or waive a mandatory control |
| Builder | Candidate and local checks | Cannot accept own contribution or edit authoritative evidence |
| QA Agent | Independent scenarios, fixtures and expected observations | Derive expected behavior from reviewed requirements before seeing the proposed solution where possible |
| Reviewer | Findings and evidence-backed dispositions | Distinct principal, session, authority and conflict check |
| Quality Engine | Plan validation, trusted dispatch, receipt checks and gate computation | Treat repository files, instructions, model output and submitted reports as untrusted inputs |
| Integration Authority | Protected queue and conditional publication | Recheck current authority and exact combined candidate at the write boundary |

Use Rust modules in the shared runtime. Persist criteria, plans, attempts, decisions and receipt references in the operational store. Store large artifacts through scoped storage. Build graph and UI projections from those records. Keep deterministic checks available without inference. Load test adapters only on demand. A trusted runner reports separately from the sandbox running project code.

## Six verification levels

| Level | Verification | Minimum evidence |
|---|---|---|
| V0 · Self Check | Builder feedback | Advisory local result only |
| V1 · Automated | Deterministic tools | Independent execution and verified receipt |
| V2 · Independent Agent | Distinct verifier attempt | Fresh session, separate permissions, no contribution conflict |
| V3 · Cross-Model | Different model for review | Verified separation plus permitted routing |
| V4 · Multi-Reviewer | Multiple qualified specialists | All required independent decisions |
| V5 · Human Required | Authorized human decision | Scoped approval on current inputs alongside technical gates |

Apply cumulative obligations by risk. Require at least V2 for code integration. Track authorship across agent identity, delegation, session, model, device and attempt history. Recheck before assignment and publication. A reviewer who edits the fix becomes a contributor. Replace that reviewer. Never buy another provider by default. With one model use separate contexts and deterministic checks at V2. If a policy allows an alternative to V3, record the actual method and authority. Never claim cross-model evidence from identical models. Wait for any unavailable mandatory reviewer.

## Requirement-first planning

Bind each versioned requirement to criteria, plan, suite, case, execution task, attempt, observations, defects and disposition. Record oracle source, preconditions, inputs, expected observable result, negative case, supported targets and required evidence. Permit manually authored cases, reviewed natural language suggestions and automated cases. An unknown expected behavior becomes a question for the owner. Keep drafts inert until authorized.

![Five verified criteria leave three open](visuals/qa-criteria.svg)

Posta POS-142 asks for offline delivery without duplicates. Example initial review follows.

| ID | Expected observation | Initial result |
|---|---|---|
| AC-01 | Offline send persists a queued message | Passed |
| AC-02 | Attachment bytes survive and match the manifest | Passed |
| AC-03 | Restart restores the queue and pending state | Passed |
| AC-04 | Reconnection delivers the intended message | Passed |
| AC-05 | UI reflects queued, confirmed or unresolved delivery | Passed |
| AC-06 | Lost provider response never causes blind repeat delivery | Failed |
| AC-07 | Expired account pauses and permits authorized recovery | Not run |
| AC-08 | Cancelling a pending message prevents later delivery | Not run |

Five of eight leaves integration blocked even after 500 unrelated passes. Use an independent recipient fixture and inspect delivery count. If the provider cannot establish the outcome, retain an unresolved operation and require reconciliation. Avoid promising exactly-once delivery without provider support.

## Overnight supervisor exercise

![Nightly handoff and recovery](visuals/qa-night.svg)

At 23:00 freeze eight criteria and assign independent tests. At 00:20 the builder reports 128 local passes. At 00:28 QA identifies an untested lost response. At 00:40 reproduce duplicate delivery in isolation and retain the failing witness. At 00:45 dispatch repair and continue unrelated work. At 01:15 the laptop disappears. Fence the old writer, reconcile pending effects, and authorize a qualified replacement from the last verified checkpoint. At 02:10 independently repeat the witness and complete missing cases. At 02:35 compare baselines and test the combined result. At 03:00 publish only with valid delegation and all required gates. At 08:00 report receipts, cost, failures, repairs, gaps and decisions. Exercise a second run with approval withheld. Expect a pending merge and continued unrelated progress.

Continue with [test integrity](quality-integrity.md), [regression](quality-regression.md), [review and evidence](quality-review.md), [platform execution](quality-platforms.md), [operations](quality-operations.md), [registry](quality-registry.md) and [qualification](quality-benchmarks.md).
