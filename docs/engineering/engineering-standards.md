# Engineering standards

> **Status:** adopted 11 November 2026 (PR #49). For people and agents alike, whatever tool they use. Code, git, i18n and test conventions stay in [16](../16-conventions.md); security rules are in [secure development](secure-development.md); how documents, diagrams and tasks are written is in [documentation standards](documentation-standards.md). This page sets the quality bar and the shape of a change.

Diwan is in its foundation stage: nothing is released, so a wrong plan, task or design is corrected, not preserved. That freedom is for making the foundation right. It is not for building things nobody asked for.

[Engineering Excellence & Zero Technical Debt](quality.md) applies to every change. Review the automated checks and record evidence for the decisions that require human judgment.

## 1. Principles

1. **Docs first.** Behaviour, names and screens are specified in [`docs/`](../../README.md#documentation-map) before they are built, and a change that alters behaviour updates its doc in the same pull request.
2. **Evidence over assertion.** A claim that something works names the test, CI log line or screenshot that shows it. "Should work" is not evidence. Never report a check as passing unless it ran and passed; say what was not run and why.
3. **The simplest design that meets the requirement** ([§2](#2-keep-it-simple)).
4. **Deterministic where it matters.** State changes, policy decisions and the supervisor are plain code with tests ([P2](../01-vision-and-principles.md)), never a model's judgement.
5. **Fail closed.** Missing configuration, an unknown input or an unavailable dependency produces a safe refusal with a clear reason, never a silent default that grants more.
6. **Leave it clearer.** Fix what you touch when it is wrong; record what you saw but did not fix as a task.

## 2. Keep it simple

Build the smallest correct thing that meets the approved requirement, its security boundary and its real operating needs.

- **Look first.** Before writing code, search the workspace for a utility, package, component or pattern that already does the job, and use it.
- **Simple over clever.** Prefer plain, explicit code to metaprogramming, and a function to a framework. Do not add a pattern because it is popular.
- **Only what is approved.** No speculative features, unused extension points, plugin systems, provider abstractions or configuration options without a requirement that needs them today. No optimisation, cache or scaling work without a measurement that calls for it.
- **Approved foundations.** Preserve self-hosting, isolation and durable recovery. Follow [ADR-0033](../adr/0033-diwan.md) for storage, workflow evaluation and migration. Apply [ADR-0034](../adr/0034-knowledge-graph.md) to graph work from the first slice and [ADR-0035](../adr/0035-installation-presets.md) to installation, activation and migration.
- **Project supervision.** Apply [ADR-0036](../adr/0036-supervision.md). Verify stale-leader rejection, reservation races, ambiguous receipts and independent acceptance before enabling autonomous work.
- **Security boundary.** Apply [ADR-0037](../adr/0037-security.md). Require evidence for the exact provider, platform, isolation restrictions and lifecycle, including stop, revocation and cleanup.
- **Repeat before you abstract.** Share a rule when it is truly one rule (validation, authorisation, a state transition). Two pieces of code that merely look alike stay separate: a little repetition costs less than a wrong shared abstraction.
- **Clear ownership.** One module owns one responsibility and states its dependencies. Keep domain logic, orchestration, infrastructure, persistence, API contracts, UI and security enforcement apart ([03](../03-architecture.md)). Do not split a module into interfaces, factories and adapters that have one implementation, and do not add a service without an isolation, deployment or ownership reason.
- **No compatibility layers for unreleased code.** Nothing is released, so change an internal interface and its callers together. Contracts that other components depend on (`packages/contracts`, the runner channel, the event log) change only when the task says so.

### Before adding a dependency, package, service or layer

Answer these in the pull request. If an answer is weak, do not add it.

1. Which approved requirement needs it, now?
2. Can existing code or an existing dependency do it? A small, plain function beats a new package; a mature library beats a large home-made framework.
3. What does it cost to maintain, and who maintains it upstream?
4. What security and supply-chain risk does it bring (install scripts, transitive dependencies, network use)?
5. Is its licence compatible with Apache-2.0, and does it keep Community self-hostable and usable offline ([16 §9](../16-conventions.md#9-product-status-and-edition-boundaries))?

A new dependency also needs [13](../13-tech-stack.md) to name it and an exact pinned version ([secure development §2](secure-development.md#2-rules-for-every-change)). A new architectural choice needs an ADR.

## 3. Code quality

The rules in [16 §3–§6](../16-conventions.md#3-code) apply. In addition:

- **Readable.** Descriptive names from the [glossary](../glossary.md); small functions that do one thing; shallow control flow; no magic values; no hidden side effects. A comment explains why, never what the code already says.
- **Typed.** No `any` and no cast that silences an error. External data is `unknown` until its Zod contract has parsed it; internal types are trusted only after that.
- **Errors.** Handle the errors you expect, by name. Never swallow an exception or catch broadly to hide a failure. Retries are bounded, back off, and only repeat an operation that is safe to repeat; say what makes it idempotent. Keep enough context to diagnose, without secrets.
- **Performance.** No query in a loop, no unbounded read, list or concurrency: page or stream. Measure before any complex optimisation.
- **Refactoring.** Refactor when it makes the change correct, safe or clear. Unrelated refactoring is its own pull request. Delete code a change makes obsolete.

## 4. User interface

Apply the [workspace contract](../diwan/workspaces.md). Keep commands, selection and drafts independent of layouts. Test loading, empty, error, offline, blocked and success states with keyboard, visible focus, English and Arabic, light and dark. Compare behavior across styles and restore a known good layout on failure.

## 5. Tests

Test at the level where the risk is ([16 §5](../16-conventions.md#5-testing)):

| Level | Use it for |
|---|---|
| Unit | Logic that can be wrong on its own: decisions, projections, parsers, formatters |
| Contract | Every interface another component depends on: adapters, API routes, the runner channel |
| Integration | Behaviour that needs a real database, process or socket |
| End to end | The user journeys in the [scenarios](../architecture/scenarios.md) |
| Abuse case | Each trust boundary a change touches ([security](../architecture/security.md)): the refused input, the missing permission, the replay |
| Regression | Every confirmed defect, before its fix |

Not every change needs every level, and a trivial change needs no new test infrastructure. Test behaviour, not implementation details. Never skip, delete or weaken a test to get a green run.

## 6. One feature per pull request

A pull request delivers **one** reviewable unit: a roadmap task, a bug fix, or a docs correction. It names that unit (task key, issue or advisory), its acceptance criteria and the evidence for each.

1. Pick one **Ready** task ([§9](#9-task-lifecycle)) and confirm its dependencies and acceptance criteria.
2. Branch (`diwan/<KEY>-<slug>`, [16 §2](../16-conventions.md#2-git)) and change only what the task needs: its code, its tests, its migration, its docs and diagrams.
3. Run the checks in [§8](#8-before-you-open-or-update-a-pull-request), then open one pull request with the [template](../../.github/pull_request_template.md) filled in.
4. Merge only after review and green CI. An agent never merges.

- Split a change that needs several unrelated explanations. Refactoring that a feature needs may ride with it; unrelated refactoring is its own pull request.
- Out-of-scope findings become tasks (Proposed in [docs/15](../15-roadmap-and-tasks.md#task-status)), not extra commits.
- A change that truly cannot be split says why in its description. Foundation work, such as PR #49, may span many documents when it serves one purpose; its description states that purpose and what it excludes.

No check can tell whether a pull request holds exactly one feature. The template asks; the reviewer decides.

## 7. Self-review

Before asking for review, read your own diff as a reviewer would and fix what you find. Record only what matters in the pull request; a small change needs a line, not a report.

| Ask | Check |
|---|---|
| Simple? | Is there a simpler correct solution? Any abstraction, option or dependency nothing needs yet? Anything duplicated that already exists? |
| Architecture? | Does it follow the ADRs and the [diagrams](../architecture/README.md)? Are package boundaries and contracts respected, with no new coupling? |
| Secure? | Is input validated at the boundary, access checked on the server, and nothing secret logged or returned ([secure development §2](secure-development.md#2-rules-for-every-change))? Is everything an agent read or produced treated as data? |
| Reliable? | Are errors handled, retries bounded, state consistent, and the failure and recovery cases tested? |
| Delivered? | Does every acceptance criterion have evidence? Do docs, diagrams and the task status match the code? Is anything left behind: debug output, commented code, a TODO without a task? Is it one feature? |

## 8. Before you open or update a pull request

Do **not** open a pull request until every item below is true. Agents treat this as a hard gate ([AGENTS.md §3](../../AGENTS.md#3-how-to-work)).

- `pnpm verify` passes locally, or the pull request says which part could not run and why (never claim a check passed unless it ran).
- `pnpm check:governance` and `pnpm check:mermaid` pass when you changed docs, agent instructions, the policy or a Mermaid diagram.
- Tests cover the new behaviour, including the failure paths, not only the happy path. A timed-out or failing test is fixed at the root cause (budget, race, hook, code) — not re-run until green and ignored.
- Docs, the [glossary](../glossary.md) and the [architecture diagrams](../architecture/README.md) match the change.
- The self-review in [§7](#7-self-review) is done and every finding is fixed.
- **SonarQube (when configured):** every issue and Quality Gate failure introduced on new code is cleared by fixing the code — no `NOSONAR`, no rule suppressions, no "fix after the PR". Push the branch, run a local scanner and/or wait for the `sonarqube` CI job, then open or update the PR only when the branch is clean ([sonarqube.md](sonarqube.md#5-agents-before-a-pull-request)).

## 9. Task lifecycle

A task's status in [docs/15](../15-roadmap-and-tasks.md#task-status) changes only with evidence: **Implemented** needs merged code, **Verified** needs the acceptance evidence, **Done** needs both plus docs. Merged code is not a finished task.

A task is **done** when all of these hold:

- [ ] It follows the approved architecture, or the deviation is recorded in an ADR.
- [ ] Every acceptance criterion has evidence, and the tests, lint, type-check, `pnpm check:governance` and `pnpm check:mermaid` pass in CI.
- [ ] SonarQube (when configured) Quality Gate is green for the change; no new open issues left for a follow-up.
- [ ] Security and authorisation rules for the boundaries it touches are tested.
- [ ] The self-review is done and what it found is fixed.
- [ ] Contracts other components use are unchanged, or the task approved the change and every caller is updated.
- [ ] Docs, diagrams and the glossary describe what was built; UI strings pass [19 §6](../19-voice-and-copy.md) in both languages.
- [ ] The task's status and evidence are updated, and anything unfinished is recorded as a task.

A task that turns out wrong, even one already Done, is marked **Needs rework** or **Superseded** with the reason and a link to what replaces it; it is not silently edited into something else, and it is not left Done because code was merged. Equally, working code is not marked defective without evidence of a defect.
