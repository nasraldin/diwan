# AI skills

> **Status:** adopted 11 November 2026 (PR #49). Which third-party agent skills this repository uses, and how one is adopted. These are skills for agents that **build Moca Studio**; skills Moca Studio offers to the agents it runs are [09](../09-skills-and-plugins.md).

## 1. Policy

- **No skill is adopted yet.** The rules agents need are in [`AGENTS.md`](../../AGENTS.md) and the [engineering](engineering-standards.md) and [secure development](secure-development.md) standards, which every tool reads. A skill may add depth; it never replaces a rule there.
- **Skills are third-party code.** A skill can carry prompt injection or executable scripts. Adopt one only after the review in §2, one skill per pull request, pinned to the reviewed commit and stored in the repository with its licence.
- **Never run an unreviewed skill's scripts** with access to the filesystem, the network or secrets. A skill that fetches its instructions at run time cannot be reviewed and is not adopted.
- **Skills are not a security boundary.** A review skill's findings and patches are input for a person and the tests; they never replace permissions, tests, static analysis or review.
- **Every tool or none.** A skill that supports a rule for all agents must be usable by all of them; where a tool cannot load skills, the equivalent instruction goes in the standards.
- Skills a developer installs for their own tool, outside the repository, are their own choice. They cannot change the repository's rules.
- The plans in [`docs/superpowers/plans/`](../superpowers/plans/) were written with a developer's own planning skill set, and used to tell the implementer to use it. That set is not adopted and was not reviewed, so the plans no longer require it: they follow `AGENTS.md`, and `pnpm check:governance` rejects a plan that requires a skill.

## 2. Review before adoption

Record each item in the pull request that adds the skill:

1. Source, maintainer and the exact commit reviewed.
2. Licence, compatible with Apache-2.0 for anything stored here.
3. The full `SKILL.md` and every reference file read: no instruction to ignore or override repository rules, hide actions, or reach secrets.
4. Every bundled script read: filesystem writes, subprocesses, network access and environment variables listed.
5. External dependencies and new toolchains (this repository uses TypeScript and, for the Apple clients, Swift: [13](../13-tech-stack.md)).
6. Which agents can load it, and the equivalent instruction for those that cannot.
7. Overlap with existing skills and standards, and who maintains it.

## 3. Evaluation, 11 November 2026

Reviewed at the commit shown, from the [Snyk security](https://snyk.io/articles/top-claude-skills-cybersecurity-hacking-vulnerability-scanning/) and [UI/UX](https://snyk.io/articles/top-claude-skills-ui-ux-engineers/) lists and [alirezarezvani/claude-skills](https://github.com/alirezarezvani/claude-skills). The review read each `SKILL.md` and scanned its scripts; adopting any of them needs the full §2 review.

| Area | Skill (source @ commit) | Licence | What the review found | Decision |
|---|---|---|---|---|
| Secure development | `owasp-security` ([agamm/claude-code-owasp](https://github.com/agamm/claude-code-owasp) @ `1ae29cb`) | MIT | Instructions and reference files only, no scripts; covers OWASP Top 10:2025, ASVS 5.0 and the agentic Top 10, which [secure development §1](secure-development.md#1-baseline) uses | **Defer**: the strongest candidate. Adopt in its own pull request after the full review |
| Security review | `differential-review`, `codeql` ([trailofbits/skills](https://github.com/trailofbits/skills) @ `e4dd0bb`) | CC BY-SA 4.0 | `codeql` needs Python and `uv` and runs shell scripts; share-alike licence cannot be stored in this Apache-2.0 repository | **Defer** the skill copy: CodeQL itself runs in CI when the repository is public ([`codeql.yml`](../../.github/workflows/codeql.yml), DIW-747); the share-alike skill stays developer-local only |
| Architecture | `senior-architect` ([alirezarezvani](https://github.com/alirezarezvani/claude-skills) @ `91a1dda`) | MIT | Bundles Python generators; overlaps ADRs and [architecture](../architecture/README.md) | **Defer** |
| Code simplicity | `zero-hallucination-coder` (same @ `91a1dda`) | MIT | Instructions only; overlaps [engineering standards §1](engineering-standards.md#1-principles) | **Defer** |
| Agent governance | `coding-agent-rollout` (same @ `91a1dda`) | MIT | Claude Code managed settings only; Python scripts | **Reject**: not tool-neutral. Its idea of denying secret paths in managed settings is noted |
| Agent governance | `human-gate` (same @ `91a1dda`) | MIT | Python subprocesses, opens a browser, offers a pinned `npx` download | **Defer**: review stays in pull requests |
| Verification | `agent-run-forensics` (same @ `91a1dda`) | MIT | Python; reads local agent transcripts, which can hold private data | **Defer** |
| Frontend | `vercel-react-best-practices` ([vercel-labs/agent-skills](https://github.com/vercel-labs/agent-skills) @ `1a2c79d`) | MIT (skill) | Instructions only; much of it targets Next.js server rendering; Moca Studio's UI is Electron, React and Vite ([13](../13-tech-stack.md)) | **Defer** until web UI work |
| Design | `web-design-guidelines` (same @ `1a2c79d`) | None stated | Fetches its rules from the web each run, so what runs is not what was reviewed | **Reject** |
| Accessibility | [AccessLint/skills](https://github.com/AccessLint/skills) | None | No licence; cannot be stored here | **Reject**; accessibility stays in [10](../10-ux-and-information-architecture.md) and [12](../12-design-system-and-brand.md) |
