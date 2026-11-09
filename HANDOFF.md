# Handoff — open-source Diwan (PR #37)

## Task

Owner request: prepare nasraldin/diwan to go public as an open-source project. Extends the
earlier security-policy work on this branch. No task key.

## Owner decisions (final)

- Licence Apache-2.0, open-core: a planned enterprise edition (SSO, team/org management,
  audit export, hosted service) lives apart (own repo or `ee/` folder) under a commercial
  licence. No pricing, dates or feature promises.
- Contributions under the DCO (`git commit -s`); no CLA.
- Security reports through GitHub private vulnerability reporting; no email published.

## Done

- `LICENSE`: unmodified Apache-2.0 text from apache.org (SHA-256 `cfc7749b…3d30`), identical to
  the SPDX text after whitespace normalisation. Appendix template left as is; the copyright
  line lives in `NOTICE`.
- `NOTICE`: Diwan, Copyright 2026 Nasr Aldin, Apache-2.0 pointer, third-party and trademark notes.
- 14 `package.json` files: `"license": "Apache-2.0"`, `"private": true` kept.
- `README.md` rewritten for newcomers: pitch, status, what works today, quick start, docs map,
  contributing, security, licence and open-core note.
- `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md` (Contributor Covenant 2.1 verbatim, contact = maintainer
  on GitHub), `SECURITY.md` (GitHub private reporting, `main` supported).
- `.github/ISSUE_TEMPLATE/` (bug, feature, config with blank issues off and a security link) and
  `.github/pull_request_template.md`. Workflows untouched.
- docs/16 §2 DCO and PR template lines, new §7 Licence; docs/14 link text.

## Decisions

- `ee/` wording: "Everything else in this repository is Apache-2.0" so an `ee/` folder stays
  possible; cost if wrong: one sentence in README, CONTRIBUTING and docs/16.
- CoC keeps the upstream US spelling (verbatim text); only the contact placeholder changed.
- CLAUDE.md / AGENTS.md not changed (agent config); docs/16 carries the DCO rule.

## Verification

See the PR description.

## Next

- Owner-only: make the repo public, enable private vulnerability reporting, optionally the DCO
  GitHub App and branch protection.
- CVP application remains unsubmitted (from the earlier security-policy work); it needs
  qualifying evidence or clarification from Anthropic about eligibility.
