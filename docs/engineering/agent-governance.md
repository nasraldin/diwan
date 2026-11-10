# Agent governance

> **Status:** adopted for this repository on 11 November 2026 (PR #49). It governs the AI agents that change **this repository**. Diwan the product governs the agents it runs through its own policy engine ([07](../07-settings-and-policies.md)); this page does not change product behaviour.

## 1. One instruction source

[`AGENTS.md`](../../AGENTS.md) holds every rule an agent follows here. Tool-specific files only load it and add what that tool needs to find it; they never restate or change a rule.

| Tool | File it reads | What the file does |
|---|---|---|
| Codex, Jules, Amp and other `AGENTS.md` readers | `AGENTS.md` | The rules |
| Claude Code | `CLAUDE.md` | Imports `@AGENTS.md` |
| Gemini CLI | `GEMINI.md` | Imports `@AGENTS.md` |
| GitHub Copilot | `.github/copilot-instructions.md` | Points at `AGENTS.md` and the standards |
| Cursor | `.cursor/rules/diwan.mdc` (always applied) | Points at `AGENTS.md` and the standards |

A new tool gets a new adapter in the same shape, listed here and in the check below. If a rule differs between tools, `AGENTS.md` wins and the adapter is fixed.

## 2. Which models may change the repository

[`config/agent-policy.json`](../../config/agent-policy.json) is the allowlist. A model may change files, run commands or commit **only** when all of these hold:

1. it is listed in `authorizedModels` by **exact** provider and model id, with status `approved` and the approver named. Families, prefixes and wildcards are rejected;
2. its identity comes from a source listed in `trustedIdentitySources`: something the agent cannot set itself, such as a runner that launched the model, or a CI identity;
3. the policy file is valid.

Anything else is denied: an unknown model, a missing or self-declared identity, a newer version of an approved model, an invalid policy. Faster, cheaper or "equivalent" models are not substitutes. A newly released model is `proposed` at most until the maintainer approves it in a reviewed pull request.

Model entries move `proposed → approved → deprecated → revoked`. Only the maintainer approves, deprecates or revokes, by a pull request that changes the policy file, and an agent never edits `authorizedModels` or `trustedIdentitySources` for itself.

**Today both lists are empty, so every request is denied.** No source available to this repository can prove which model is running: a model's own statement is not evidence. The policy stays fail-closed until a trusted source exists ([§5](#5-what-would-make-it-enforced)).

## 3. Enforced and advisory controls

Instructions alone do not stop an agent that ignores them. This table is the honest state; keep it current.

| Control | State | What enforces it |
|---|---|---|
| Rules in `AGENTS.md` and adapters | Advisory | The agent's compliance |
| Model allowlist and preflight (`scripts/governance/authorize.mjs`) | Advisory | The agent's compliance; any caller can pass any identity |
| Policy file stays fail-closed (no wildcards, no unapproved entries) | Enforced in CI | `pnpm check:governance` in the `verify` job |
| One instruction source, adapters point at `AGENTS.md` | Enforced in CI | `pnpm check:governance` |
| Format, build, lint, typecheck and tests | Enforced in CI | `verify` job |
| CI must pass before merge; no direct pushes to `main` | **Not enforced** | Branch protection is unavailable on the repository's current GitHub plan; the maintainer merges by hand |
| DCO sign-off on every commit | Advisory | Review; no DCO check runs |
| Secrets never committed | Advisory | Review; no secret scanning runs |

Never describe an advisory control as enforced, in docs, pull requests or reports.

## 4. Bootstrap authorization (PR #49 only)

The maintainer explicitly authorised the agent session they launched to perform the repository foundation audit and add these controls in PR #49. That authorisation is temporary and task-scoped. It is not proof of the model's identity, not an entry in the policy file, and it ends when PR #49 is merged or closed. It does not extend to subagents.

No later task inherits it. Until a trusted identity source exists, a session works because the maintainer launched and supervises it, and every change still goes through review; the policy remains deny-all and nothing may add an exception for itself.

## 5. What would make it enforced

These are the controls that would turn the allowlist into an enforced rule, in the order they become useful. Each is a follow-up task, not part of this policy.

1. **Branch protection or a ruleset on `main`** requiring the `verify` job and a review: needs a GitHub plan that supports it, or a public repository.
2. **A trusted launcher.** Diwan's own runner launches agents and knows which adapter and model it started ([06](../06-agents-and-providers.md)). When the runner records that identity in a run event the agent cannot write, that runner becomes a `trustedIdentitySources` entry.
3. **A CI identity check**: CI calls the preflight with the identity the launcher recorded, and fails the pull request when it is denied.

## 6. Subagents and delegation

- Use subagents only for read-only investigation or tightly isolated work.
- Never delegate a write (file change, commit, push, comment) to a model whose identity and permissions cannot be verified. Do that work yourself.
- A subagent's report is input, not evidence: check its claims before relying on them.

## 7. Automated checks

`pnpm check:governance` runs `scripts/governance/check.mjs` and the policy tests. It checks that:

- `AGENTS.md` exists and each adapter in §1 exists, points at it and stays short;
- instruction files name only root `pnpm` scripts that exist;
- the policy file is valid and fails closed;
- local Markdown links resolve;
- every Mermaid block starts with a known diagram type, and the [architecture index](../architecture/README.md) lists every diagram page;
- the platform plan's task graph is complete and acyclic, and matches the [docs/15](../15-roadmap-and-tasks.md) backlog.

CI runs it in the `verify` job.
