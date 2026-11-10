<!--
Title: `<KEY> <title>` for a roadmap task (for example `DIW-111 Desktop first run`),
or `<type>: <title>` otherwise (for example `fix: reconnect the runner after a dropped socket`).
See docs/16 §2 and CONTRIBUTING.md.
-->

## What and why

<!-- What this changes and why. Keep it short. -->

## Task or issue

<!-- One of: the roadmap task key (DIW-…), `Fixes #…`, or the advisory this fixes. -->

## Acceptance criteria and evidence

<!-- One line per criterion, from the task row in docs/15 or from the issue.
     Evidence is a test name, a CI log line or a screenshot path. -->

- [ ] Criterion — evidence

## Checklist

- [ ] `pnpm verify` passes locally.
- [ ] Tests added or updated for the change.
- [ ] Docs and the glossary updated where behaviour or names changed (docs/16 §1).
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

<!-- Decisions and their trade-offs, dependencies added (with exact versions), known limitations. -->
