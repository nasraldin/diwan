# Branch protection and push protection

> Checklist for DIW-745 and DIW-748. GitHub Settings cannot be changed from a pull request: the owner applies these once the repository is public. Until then `main` is unprotected and agents may push as the maintainer ([agent governance §5.1](agent-governance.md#51-nothing-reaches-main-without-the-maintainer-diw-748)).

## 1. Make the repository public (owner only)

Owner decision, 11 November 2026: protection waits for a public repository. On a private free plan, required status checks and CodeQL Advanced Security are not available.

1. Settings → General → Danger Zone → Change visibility → Public.
2. Confirm the new URL and that Actions still run on the self-hosted pool.

## 2. Protect `main` (DIW-748)

Settings → Branches → Add branch protection rule → Branch name pattern: `main`.

| Setting | Value |
|---|---|
| Require a pull request before merging | On |
| Require approvals | 1 |
| Dismiss stale pull request approvals when new commits are pushed | On |
| Require review from Code Owners | On ([`CODEOWNERS`](../../.github/CODEOWNERS)) |
| Require status checks to pass before merging | On |
| Require branches to be up to date before merging | On |
| Status checks that are required | `repo verify (linux)`, `repo security (linux)`, `contracts swift (linux)` |
| Require conversation resolution before merging | On |
| Do not allow bypassing the above settings | On (applies to administrators) |
| Allow force pushes | Off |
| Allow deletions | Off |

Do **not** require the CodeQL job until the repository is public and [`codeql.yml`](../../.github/workflows/codeql.yml) has produced at least one successful `repo codeql (linux)` run: a required check that has never reported leaves pull requests blocked.

Optional later: require the CodeQL `repo codeql (linux)` check once it is green on `main`.

## 3. Secret scanning and push protection (DIW-745)

History scanning already runs in CI (`gitleaks` in the `repo security (linux)` job). Push protection needs GitHub Secret Scanning on a public repository (or Advanced Security on a private one).

1. Settings → Code security → Secret scanning → Enable.
2. Push protection → Enable (blocks pushes and pull-request commits that match known secret patterns).
3. Leave the working-tree allowlist in [`config/secret-scan-allowlist.json`](../../config/secret-scan-allowlist.json) for made-up test values; do not add real secrets there.

## 4. Agent GitHub identity (DIW-748)

Agents must not push with the maintainer's account: GitHub refuses an author approving their own pull request, so "requires review" cannot work while they share the maintainer's identity.

1. Create a machine user (or GitHub App installation) used only for agent pushes.
2. Grant it write access to task branches, not admin on `main`.
3. Document the account name in the pull request that enables protection, and stop using the maintainer's credentials in agent sessions.

## 5. After public: confirm Scorecard and CodeQL ran

1. Confirm [`.github/workflows/scorecard.yml`](../../.github/workflows/scorecard.yml) and [`.github/workflows/codeql.yml`](../../.github/workflows/codeql.yml) each produced a successful run on `main` (they are skipped while private).
2. Optional: add a fine-grained PAT with `contents: read` as `SCORECARD_TOKEN` and pass it as `repo_token` in the Scorecard workflow for deeper Branch-Protection checks.

## 6. Done when

- [ ] Repository is public.
- [ ] The rule in §2 is active and an administrator cannot merge with failing checks.
- [ ] Secret scanning and push protection in §3 are on.
- [ ] Agents push with a non-maintainer identity (§4).
- [ ] Scorecard and CodeQL have at least one green run on `main` (§5).
- [ ] Update [docs/15](../15-roadmap-and-tasks.md#audit-follow-up-tasks) rows DIW-745 and DIW-748 to Done, and the "not protected" note in [architecture/security.md](../architecture/security.md).
