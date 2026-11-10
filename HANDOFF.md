# Handoff · Documentation, platform plan and repository foundation

## Status
PR #49 carries three pieces of owner-approved work, all documentation, governance and checks; no application code, dependency, deployment or migration changes:

1. Implementation-status corrections and the Community/Enterprise vision (ADR-0016, docs/23–24).
2. The approved platform plan: ADR-0017–0019, FR-64–89, the `docs/platform/` specifications, DIW-701–744 and plans P01–P44.
3. The repository foundation audit (11 November 2026): one agent instruction source, model authorisation policy, engineering and secure-development standards, skills governance, architecture diagrams, roadmap status and dependency graph, the PR template and `pnpm check:governance` in CI.

Branch: `docs/implementation-status-alignment` (worktree `~/Sources/diwan-wt/pr-49`). Open, not merged.

## Done in the foundation audit
- **Agent instructions:** `AGENTS.md` is the single rule source; `CLAUDE.md` and `GEMINI.md` import it, `.github/copilot-instructions.md` and `.cursor/rules/diwan.mdc` point at it. `docs/prompts/claude-code-build.md` became the tool-neutral `docs/prompts/agent-session.md`; its obsolete DIW-101 first-session part was removed.
- **Model authorisation:** `config/agent-policy.json` is deny-all (no authorised models, no trusted identity source) and advisory; `scripts/governance/policy.mjs` validates and evaluates it, `authorize.mjs` is the preflight. Rules, the enforced-versus-advisory table and the PR #49 bootstrap authorisation are in `docs/engineering/agent-governance.md`.
- **Standards:** `docs/engineering/engineering-standards.md` (evidence, one feature per PR, task lifecycle), `secure-development.md` (rules, controls in order of need), `ai-skills.md` (policy, review checklist and an evaluation of ten candidate skills at pinned commits: none adopted).
- **Diagrams:** `docs/architecture/` with system context, containers, components, deployment, data (ER of the 15 real tables), security (trust boundaries), lifecycles and scenarios, each marked built, partial or planned.
- **Corrections:** docs/04 §3.2 run states now match the code (resume and retry create a new run; the old one is handed off). docs/16 no longer claims `main` is protected. All 11 platform plans: the private conversation link is no longer cited as the spec, and the stale "do not run tests" constraint and PR #49 statements are fixed. P27 added to gate G2 (P29 depends on it).
- **Roadmap:** docs/15 gains "How to read the roadmap", task statuses, a status column for DIW-701–744 (701/702 In progress, the rest Approved), the generated P01–P44 dependency graph and Proposed follow-ups DIW-745–751.
- **Checks:** `pnpm check:governance` (in `pnpm verify` and the CI `verify` job) checks instruction adapters, root scripts named in instructions, the policy, local Markdown links, Mermaid blocks, the diagram index and the plan graph; 11 `node:test` cases cover the policy.
- **PR template:** requirement/ADR/diagram links, scope and exclusions, self-review, security, and the agent and model used.

## Verification
- Baseline before the audit changes: `pnpm install --frozen-lockfile && pnpm verify` passed (49 of 49 Turborepo tasks, exit 0, 5 min 20 s, macOS).
- After the changes: see the PR #49 description for the final `pnpm verify` and `pnpm check:governance` results.
- All 24 new or changed Mermaid diagrams rendered with `@mermaid-js/mermaid-cli` 11 (run once with npx outside the repository, not a dependency); the run lifecycle and dependency graph were checked visually.
- `pnpm verify` on macOS rewrites about 200 desktop snapshot images; they were restored, not committed (DIW-751).

## Decisions
- Owner update, 10 November 2026: keep PostgreSQL and the embedded Temporal development-server foundation; select Neo4j for architecture/project knowledge. PostgreSQL remains operational authority. Temporal production deployment, Neo4j edition/version/packaging and pgvector remain scoped follow-up details.
- Community stays complete, Apache-2.0, self-hostable and free of commercial user/project/environment/node/runner quotas. Enterprise implementation stays outside this repository.
- Both editions target local/on-premises and air-gapped use. Core deterministic controls need no model or hosted service.
- No model is authorised in the policy file: no available source can prove a model's identity. The PR #49 bootstrap authorisation covers only the session the maintainer launched, ends with this PR and is not a policy entry.
- No third-party skill adopted; `owasp-security` is the first candidate (DIW-750).

## Next
- Owner review of PR #49: https://github.com/nasraldin/diwan/pull/49.
- Owner decisions on Proposed tasks DIW-745–751 (secret scanning, dependency audit, CodeQL, branch protection, trusted agent identity, the OWASP skill, snapshot churn).
- Remove root `HANDOFF.md` in a final commit once the PR is otherwise ready to merge.

## Open implementation decisions
- Team identity and membership schema; authority topology/transfer, conflicts and disconnected revocation.
- Graph/vector storage, environment/tool support matrix, database drivers and file-preview isolation.
- Public extension loading/versioning, Enterprise licence format/recovery/grace policy and downgrade behaviour for in-flight commercial workflows.
- Enterprise pricing and commercial contract terms.
