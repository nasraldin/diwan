# Handoff — security policy

## Task

Unplanned documentation maintenance requested by the owner: create `SECURITY.md`
with accurate maintainer and reporting information, and fill only verifiable CVP
application details. No task key was supplied.

## Done

- Added `SECURITY.md`, naming Nasr Aldin (`@nasraldin`) as security maintainer,
  describing reporting, scope, development support and handling expectations.
- Linked the policy from README and the security and privacy documentation.
- Verified GitHub reports the repository as private with no detected licence;
  root `package.json` declares `UNLICENSED`.
- Owner plans to make the repository public. Removed temporary visibility and
  licensing-status wording from the policy so it stays accurate after publication.
  No licence or visibility change was made in this PR.
- Inspected the portal: the current account is the Console organisation, and the
  Evidence step requires open-source maintainer and adoption evidence. Left the
  fields unchanged; a new policy cannot establish open-source status or adoption.

## Decisions

- No licence, visibility, account or security-setting changes.
- No unverified reporting email or claim that GitHub private reporting is enabled.
  Reporters use a previously agreed private channel, or request one without
  disclosing vulnerability details.
- No adoption, certification, CVE, bounty or response-time claims.

## Verification

- Prettier check passed for all 4 changed Markdown files.
- Local Markdown links resolve in all 3 documentation files (Python path check).
- Reviewed policy content: maintainer and development status documented, with no
  licence or adoption claims.
- `git diff --check` passed; documentation content and links reviewed.
- Fetched `origin` and merged `origin/main` on 2026-11-09: already up to date
  at `27194ff`. An ancestry check confirms the branch contains that main commit.
- No runtime behaviour changed; application tests are not needed for these docs.

## Next

- Opened PR #37 against `main`; branch is `docs/security-policy`.
  CI passed at `8b904d1`; checks for the latest update and independent review are
  pending. Use the PR's hosted policy link for
  review only; the policy is not on `main` yet.
- CVP application remains unsubmitted. The owner needs qualifying evidence or
  clarification from Anthropic about eligibility for a project under development.
- Before describing Diwan as open source, the owner needs to choose an open-source
  licence and publish the repository. External adoption evidence remains separate.
- Remove this root handoff in a final commit only when the PR is otherwise ready
  to merge, as required by `AGENTS.md`.
