# HANDOFF — `ci/security-scanners`

## Done

- **DIW-754:** `pnpm check:mermaid` parses all 77 fenced Mermaid diagrams with pinned `mermaid@12.3.0` (current stable). DOMPurify is stubbed via `module.registerHooks` (`scripts/governance/dompurify-stub.mjs`). Wired into `verify` / CI after `check:governance`.
- **DIW-747:** [`.github/workflows/codeql.yml`](.github/workflows/codeql.yml) — TypeScript / `javascript-typescript`, `security-extended`, digests pinned, `runs-on: ubuntu-26.04` (current Ubuntu LTS). Job `if: repository.visibility == 'public'` so private free plan stays green.
- **DIW-745 / DIW-748:** Owner checklist in [`docs/engineering/branch-protection.md`](docs/engineering/branch-protection.md). Settings cannot ship in a PR; still blocked on making the repository public.
- **Syft + Cosign:** Scaffold [`.github/scripts/install-release-tools.sh`](.github/scripts/install-release-tools.sh) + [`sbom-and-sign.sh`](.github/scripts/sbom-and-sign.sh) (Syft 1.57.1, Cosign 3.1.4, checksum-pinned; Cosign v3 `--bundle` / `.sigstore.json`). Wire into packaging when the first distributed artifact exists; not run on every PR.
- Docs / roadmap rows updated (15, 16, secure-development, agent-governance, documentation-standards, architecture, CONTRIBUTING).

## Next

- Owner: make the repository public, then apply [branch-protection.md](docs/engineering/branch-protection.md) (DIW-745 push protection + DIW-748).
- When packaging produces a release artifact: call `sbom-and-sign.sh` from that workflow with `id-token: write` for keyless Cosign (or `COSIGN_PRIVATE_KEY`).
- After public: confirm CodeQL `analyze` runs once on `main` before optionally requiring it as a status check.
- Open / update the PR for this branch when ready; remove this `HANDOFF.md` in the final pre-merge commit.

## Decisions

- CodeQL stays public-gated (licence / free Code Security); no paid GHAS assumed.
- Mermaid parse is a separate script/script entry so `check.mjs` stays dependency-free.
- Release SBOM/sign is a script scaffold, not a dormant empty workflow.

## Open questions

- None for this slice. Agent GitHub identity account name is for the owner when enabling §4 of branch-protection.md.
