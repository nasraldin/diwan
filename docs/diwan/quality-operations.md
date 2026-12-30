# Quality profiles, budgets and operations

[Quality Engine](quality.md) · FR-439–440 · [Interactive Quality Center](visuals/README.md#try-the-quality-examples)

## Six quality profiles

| Profile | Review | Mutation scope | Test and performance policy |
|---|---|---|---|
| Fast Feedback | V2 for integration | Risk-triggered | Affected first, expand when required |
| Balanced | V2 or higher | Changed sensitive logic | Affected and integration, periodic performance |
| Strict | V3 or authorized independent alternative | Expanded | Full suite per policy, performance before merge |
| Performance Critical | V3 | Sensitive logic | Integration, matched performance and memory mandatory |
| High Assurance | V4 plus V5 for protected actions | Expanded with independent disposition | Full independent isolation and recovery checks |
| Release | V4 and required human release approvals | Approved report | Full release matrix, endurance and verified restore |

Default `quality.profile=balanced` for new projects. Adopt Performance Critical as Diwan's target. Recommend Performance Critical for Marsa and Strict for Posta with High Assurance for account and data operations. No external project setting changes here. Preserve existing project choices and separate autonomy, environment, performance, layout and test execution settings.

Intersect the selected profile with [evidence floors](controls.md#evidence-gates). Draft prohibits release promotion. Standard requires independent review. Production adds relevant integration and operational checks. Critical requires separate principals and independently authored tests. Custom is versioned and subject to project floors. Apply the union of obligations and strictest constraints. The supervisor may escalate on new risk. Require policy authorization for any reduction and never drop a mandatory floor. No preset grants release authority.

## Cost and scheduling

![Review routing by evidence need](visuals/qa-cost.svg)

Run deterministic static checks, then automated suites, targeted AI review, relevant specialist review and full qualification as required. Reserve compute, storage, model and retry costs through the shared ledger. Use incremental tests, content-addressed results, trusted shared build caches, duplicate run prevention, weighted sharding and parallel execution. Cancel superseded work after checking shared consumers. Apply adaptive sampling only to optional coverage. Route reviews within privacy and spend constraints and schedule background verification with bounded resources.

Key results by authorized domain, exact source, base and candidate inputs, selected test code, oracle, configuration, fixture, seed, toolchain, environment, policy and freshness window. Refuse stale, nondeterministic or unauthorized reuse. Preserve mandatory fresh runs. On exhaustion try equivalent cheaper qualified capacity. Otherwise emit `Blocked: Verification Budget`, request the necessary decision and continue independent tasks.

## Quality Center

Expose the same authorized projection through Majlis, Rukn, Studio, Marsad and installed styles. Page history, virtualize long lists and subscribe only to visible updates. Show planned, executed, passed, failed and skipped counts separately, open PRs, coverage, mutation outcomes and missing proof. Drill from issue to criterion, candidate diff, runner, reviewer, redacted logs, resource delta, artifacts, attempt history and impact on dependencies. Keep manual observations attributed. The UI cannot write gate success. A task needs verified acceptance and its applicable delivery receipt before closure.

## Twelve features

| ID | Feature | Acceptance check |
|---|---|---|
| QA-X1 | AI Test Architect | Draft a requirement-linked plan and surface ambiguous outcomes without dispatch |
| QA-X2 | Test Integrity Analyzer | Flag an ineffective assertion and accept a verified framework helper |
| QA-X3 | Mutation Testing Engine | Expose a surviving retry boundary mutation in an isolated copy |
| QA-X4 | Regression Time Machine | Narrow a reproducible first regression and report inconclusive history |
| QA-X5 | Intelligent Test Selection | Explain affected tests and expand on an incomplete graph |
| QA-X6 | Visual Regression Studio | Detect a clipped RTL label without automatic reference update |
| QA-X7 | Autonomous Test Repair | Require independent oracle review before accepting a repaired case |
| QA-X8 | Deterministic Replay | Restore permitted seed and schedule, disclose uncontrolled variance |
| QA-X9 | Independent Review Panel | Reject contributor self-approval despite a model switch |
| QA-X10 | Quality Trend Intelligence | Compare monthly latency, failures, complexity and cost with sample sizes |
| QA-X11 | Synthetic Test Data Studio | Regenerate representative volume and edge cases from a seed without private records |
| QA-X12 | Verified Definition of Done | Reject closure with any missing required criterion or receipt |
