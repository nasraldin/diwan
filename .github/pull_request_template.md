<!--
Title: a Conventional Commit, `<type>(<KEY>): <title>` for a roadmap task (for example
`feat(DIW-111): desktop first run`), or `<type>: <title>` otherwise (for example
`fix: reconnect the runner after a dropped socket`). feat, fix and perf release a version.
See docs/16 §2 and CONTRIBUTING.md.

A feat, fix or perf pull request (or one with !) with no CHANGELOG.md line says why, on a line of its own:
Changelog: not needed — <reason>
-->

## What and why

<!-- What this changes and why. Keep it short. -->

## Task or issue

<!-- One of: the roadmap task key (DIW-…), `Fixes #…`, or the advisory this fixes.
     Also link the requirement (FR-…), ADR and architecture diagram it implements or changes. -->

## Scope

<!-- One feature per pull request (docs/engineering/engineering-standards.md §6).
     In scope: …  Out of scope (recorded as tasks): … -->

## Acceptance criteria and evidence

<!-- One line per criterion, from the task row in docs/15 or from the issue.
     Evidence is a test name, a CI log line or a screenshot path. -->

- [ ] Criterion — evidence

## Checklist

- [ ] [Engineering Excellence & Zero Technical Debt](https://github.com/nasraldin/diwan/blob/main/docs/engineering/quality.md) reviewed. List evidence for dependency use, dead code removal, retired names and any narrow exception.

- [ ] `pnpm verify` passes locally (it includes `pnpm check:governance`).
- [ ] Tests added or updated for the change, including failure paths; timeouts and failures fixed at the root cause (not dismissed as flakes).
- [ ] SonarQube (when configured): Quality Gate green on this branch; no new open issues; no `NOSONAR`/suppressions (docs/engineering/sonarqube.md §5). Cleared **before** this PR was opened.
- [ ] `CHANGELOG.md`: a line under Unreleased for what people using the app will notice, with this PR's link (docs/16 §2).
- [ ] Docs, diagrams and the glossary updated where behaviour or names changed (docs/16 §1).
- [ ] Self-reviewed the diff: simple, follows the architecture, secure, reliable, nothing left behind (docs/engineering/engineering-standards.md §7).
- [ ] The task's status in docs/15 matches the evidence above.
- [ ] Security: input validated at boundaries, deny by default, no new permission without a reason (docs/engineering/secure-development.md §2).
- [ ] No secrets, tokens or personal data in the code, tests, logs or this description.
- [ ] Every commit is signed off (`git commit -s`) under the [DCO](https://developercertificate.org).
- [ ] Agent branches only: `HANDOFF.md` is current, and removed in a final commit before merge.

### UI changes (delete if none)

- [ ] EN-LTR and AR-RTL snapshots updated, light and dark.
- [ ] No hard-coded strings; new strings in both `en.json` and `ar.json` in the same commit.
- [ ] Every new or changed string passes the docs/19 §6 checklist in English and Arabic.
- [ ] CSS logical properties only.

## Test plan

<!-- List the checks you ran and their results, plus any manual steps for reviewers.
     If a check was not run, say why and what still needs verification. -->

- [ ] Check or manual step — result

## Notes for the reviewer

<!-- Decisions and their trade-offs, dependencies added (with exact versions and the reason, engineering-standards §2),
     tasks this depends on, breaking changes to a shared contract, risks and known limitations. -->

## Agent (delete if none)

<!-- The tool and exact model that wrote the change, who launched it, and any subagents used
     (read-only only). See docs/engineering/agent-governance.md. -->

- Tool and model: …
- Launched and supervised by: …
