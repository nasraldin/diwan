# Engineering standards

> **Status:** adopted 11 November 2026 (PR #49). For people and agents alike. Code, git, i18n and test conventions stay in [16](../16-conventions.md); security rules are in [secure development](secure-development.md). This page sets the quality bar and the shape of a change.

## 1. Principles

1. **Docs first.** Behaviour, names and screens are specified in [`docs/`](../../README.md#documentation-map) before they are built, and a change that alters behaviour updates its doc in the same pull request.
2. **Evidence over assertion.** A claim that something works names the test, CI log line or screenshot that shows it. "Should work" is not evidence. Never report a check as passing unless it ran and passed; say what was not run and why.
3. **The simplest design that meets the requirement.** Extend the existing module before adding a package, a service or an abstraction. A new layer needs a reason in the pull request; a new architectural choice needs an ADR ([adr](../adr/README.md)).
4. **Deterministic where it matters.** State changes, policy decisions and the supervisor are plain code with tests ([P2](../01-vision-and-principles.md)), never a model's judgement.
5. **Fail closed.** Missing configuration, an unknown input or an unavailable dependency produces a safe refusal with a clear reason, never a silent default that grants more.
6. **Leave it clearer.** Fix what you touch when it is wrong; record what you saw but did not fix as a task.

## 2. One feature per pull request

A pull request delivers **one** reviewable unit: a roadmap task, a bug fix, or a docs correction. It names that unit (task key, issue or advisory), its acceptance criteria and the evidence for each.

- Split a change that needs several unrelated explanations. Refactoring that a feature needs may ride with it; unrelated refactoring is its own pull request.
- Out-of-scope findings become tasks (Proposed in [docs/15](../15-roadmap-and-tasks.md#task-status)), not extra commits.
- Foundation work, such as PR #49, may span many documents when it serves one purpose. Its description states that purpose and what it excludes.

## 3. Before you open or update a pull request

- `pnpm verify` passes locally, or the pull request says which part could not run and why.
- `pnpm check:governance` passes when you changed docs, agent instructions or the policy.
- Tests cover the new behaviour, including the failure paths, not only the happy path.
- Docs, the [glossary](../glossary.md) and the [architecture diagrams](../architecture/README.md) match the change.
- Self-review the diff as a reviewer would: scope, names, error handling, security ([secure development §2](secure-development.md#2-rules-for-every-change)), and anything left behind (debug output, commented code, TODOs without a task).

## 4. Task lifecycle

A task's status in [docs/15](../15-roadmap-and-tasks.md#task-status) changes only with evidence: **Implemented** needs merged code, **Verified** needs the acceptance evidence, **Done** needs both plus docs. A task that turns out wrong is marked **Needs rework** or **Superseded** with a link to what replaces it; it is not silently edited into something else.
