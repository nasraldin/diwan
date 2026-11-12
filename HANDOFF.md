# HANDOFF — `ci/security-scanners`

## Done

- **DIW-754:** `pnpm check:mermaid` parses all 77 fenced Mermaid diagrams with pinned `mermaid@12.3.0`. DOMPurify stub via `module.registerHooks`. In `verify` / CI.
- **DIW-747:** [`.github/workflows/codeql.yml`](.github/workflows/codeql.yml) — TypeScript, `security-extended`, `ubuntu-26.04`, public-gated.
- **DIW-745 / DIW-748:** Owner checklist in [`docs/engineering/branch-protection.md`](docs/engineering/branch-protection.md). Still blocked on making the repository public.
- **Syft + Cosign:** Scaffold for first distributed build (`.github/scripts/sbom-and-sign.sh`, Cosign v3 `--bundle`).
- **Trivy:** Scaffold [`.github/scripts/trivy-scan-image.sh`](.github/scripts/trivy-scan-image.sh) (Trivy 0.76.2, `vuln` + `misconfig`). Wire when Compose/desktop images are release artifacts; lockfile vulns stay with osv + `pnpm audit`.
- **OpenSSF Scorecard:** [`.github/workflows/scorecard.yml`](.github/workflows/scorecard.yml) — `ossf/scorecard-action` v2.5.0, `ubuntu-26.04`, public-gated (same as CodeQL).
- **Semgrep (Diwan rules):** [`config/semgrep/diwan.yml`](config/semgrep/diwan.yml) — no raw `git` outside HardenedGit; no logging secret-like fields. `pnpm check:semgrep` / security job via pinned Semgrep 1.185.0 (uv-managed).
- **SonarQube:** [`.github/workflows/sonarqube.yml`](.github/workflows/sonarqube.yml) + [`sonar-project.properties`](sonar-project.properties) + owner checklist [`docs/engineering/sonarqube.md`](docs/engineering/sonarqube.md). Pinned `sonarqube-scan-action` v8.4.1. Skipped until `SONAR_PROJECT_KEY` is set.
- Docs updated (15, 16, secure-development, agent-governance, branch-protection, documentation-standards, architecture, CONTRIBUTING, AGENTS.md, CODEOWNERS).
- **Author:** every `package.json` has `"author": "Nasr Aldin <ns@nasraldin.com> (https://nasraldin.com)"`; NOTICE/SECURITY/CONTRIBUTING aligned; governance enforces it.

## Next

- Owner: add `SONAR_TOKEN` (secret) and `SONAR_PROJECT_KEY` / `SONAR_ORGANIZATION` (variables) per [sonarqube.md](docs/engineering/sonarqube.md); confirm the `sonarqube` job uploads an analysis.
- Owner: make the repository public, then apply [branch-protection.md](docs/engineering/branch-protection.md) (push protection + branch protection); confirm Scorecard + CodeQL green on `main`.
- When packaging publishes an image: call `trivy-scan-image.sh` and `sbom-and-sign.sh` from that workflow.
- Open / update the PR for this branch when ready; remove this `HANDOFF.md` in the final pre-merge commit.

## Decisions

- CodeQL and Scorecard stay public-gated.
- Trivy is not run on the working tree for lockfile vulns (already covered).
- Semgrep ships only Diwan-specific rules (no registry packs); CodeQL owns general SAST.
- Semgrep wheel SHA is verified; pip still resolves its runtime deps (no static binary release).

## Open questions

- None for this slice. Optional `SCORECARD_TOKEN` PAT after public for deeper Branch-Protection checks.
