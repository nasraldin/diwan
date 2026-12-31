# Agent governance

> **Status:** adopted for this repository on 11 November 2026 (PR #49). It governs the AI agents that change **this repository**. Diwan the product governs the agents it runs through its own policy engine ([07](../07-settings-and-policies.md)); this page does not change product behaviour.

## 1. One instruction source

[`AGENTS.md`](../../AGENTS.md) holds every rule an agent follows here. Tool-specific files only load it and add what that tool needs to find it; they never restate, change or weaken a rule.

The order of authority is: the [model policy](../../config/agent-policy.json) (who may write) → `AGENTS.md` and the standards it links (how to work) → the tool's adapter → a package's scoped instructions ([§9](#9-adding-a-tool-or-scoped-instructions)) → the task's specification, plan and diagrams. A lower level may add a constraint; it never removes one from a higher level. This is the repository's order. A tool applies its own precedence and enforces none of it, which is why the adapters are kept to pointers.

| Tool | File it reads | What the file does | How it loads the rules |
|---|---|---|---|
| Codex | `AGENTS.md` | The rules | Reads it directly: one file per directory from the repository root down to the working directory, joined in that order. The joined text is capped (32 KiB by default), and an `AGENTS.override.md` in a directory replaces that directory's `AGENTS.md`, so this repository must never contain one |
| Claude Code | `CLAUDE.md` | Imports `@AGENTS.md` | The import puts `AGENTS.md` in context. By default Claude Code reads `AGENTS.md` by itself only when no `CLAUDE.md` exists, so while this file exists the import is required |
| Gemini CLI | `GEMINI.md` | Imports `@AGENTS.md` | The import is resolved into context. A user can also make Gemini CLI read `AGENTS.md` directly with `context.fileName` in their own settings; the repository does not rely on that |
| GitHub Copilot | `AGENTS.md` and `.github/copilot-instructions.md` | The rules; and a pointer that repeats the points most often missed | The cloud agent, Copilot CLI, code review on GitHub.com and VS Code chat read `AGENTS.md` directly. Chat on GitHub.com and in Visual Studio, JetBrains, Xcode and Eclipse read only `copilot-instructions.md`, and a Markdown link in it is not an import, so the repeated points are the fallback there |
| Cursor | `AGENTS.md` and `.cursor/rules/project.mdc` (always applied) | The rules; and a pointer that repeats the points most often missed | Cursor reads `AGENTS.md` directly, at the root and in subdirectories. The rule is always in context, but a file it names is **not** included: the agent has to open it. That is why the rule repeats the essential points in its own body |

**What was verified.** Every row was checked against the vendor's documentation on 12 November 2026 (DIW-755): [Claude Code](https://code.claude.com/docs/en/memory), [Codex](https://learn.chatgpt.com/docs/agent-configuration/agents-md), [Gemini CLI](https://geminicli.com/docs/cli/gemini-md/), [GitHub Copilot](https://docs.github.com/en/copilot/reference/custom-instructions-support) and [Cursor](https://cursor.com/docs/rules). The check found two rows wrong: Cursor does not include a file that a rule names, and several Copilot surfaces now read `AGENTS.md`. Vendors change this behaviour without notice, so check a tool's current documentation before relying on its row, and after upgrading the tool. No tool is claimed to follow these rules: loading a file is not obeying it ([§3](#3-enforced-and-advisory-controls)).

If a rule differs between tools, `AGENTS.md` wins and the adapter is fixed.

## 2. Which models may change the repository

[`config/agent-policy.json`](../../config/agent-policy.json) is the allowlist. A model may change files, run commands or commit **only** when all of these hold:

1. it is listed in `authorizedModels` by **exact** provider and model id, with status `approved` and the approver named. Families, prefixes and wildcards are rejected;
2. its identity comes from a source listed in `trustedIdentitySources`: something the agent cannot set itself, such as a runner that launched the model, or a CI identity;
3. the policy file is valid.

Anything else is denied: an unknown model, a missing or self-declared identity, a newer version of an approved model, an invalid policy. Faster, cheaper or "equivalent" models are not substitutes. A newly released model is `proposed` at most until the maintainer approves it in a reviewed pull request.

Model entries move `proposed → approved → deprecated → revoked`. Only the maintainer approves, deprecates or revokes, by a pull request that changes the policy file, and an agent never edits `authorizedModels` or `trustedIdentitySources` for itself.

The maintainer's intended flagship models are recorded as `candidateModels`. A candidate authorises nothing, whatever its name:

| Provider | Intended model | State |
|---|---|---|
| OpenAI | The flagship GPT model, through Codex | Proposed. Authorised only after the exact model id is verified and pinned |
| Anthropic | Claude Opus 5 | Proposed. Not authorised until the maintainer verifies its availability and pins an exact id |
| Fable | Fable 5 | Proposed. Not authorised until the provider, the model identity and its availability are verified |

A tool name (Codex, Cursor, Copilot, Claude Code, Gemini CLI), a subscription tier or a provider is never proof of the model behind it, and none is an identity source.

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
| Code owners cover the agent rules, the model policy, the governance checks and CI | Enforced in CI (the file); **not enforced** as a review rule | `pnpm check:governance` checks that [`CODEOWNERS`](../../.github/CODEOWNERS) lists them. It requires a review only once `main` is protected ([§5.1](#51-nothing-reaches-main-without-the-maintainer-diw-748)) |
| CI must pass before merge; no direct pushes to `main` | **Not enforced** | Nothing yet. The owner protects `main` when the repository becomes public ([§5.1](#51-nothing-reaches-main-without-the-maintainer-diw-748)); until then the maintainer merges by hand |
| No credential in a well-known format in a tracked file | Enforced in CI, in part | `pnpm check:governance` scans the working tree for known key formats. The `scanners` job runs a pinned `gitleaks` history scan with `.gitleaks.toml`. GitHub push protection waits on the public-repository checklist ([branch protection §3](branch-protection.md#3-secret-scanning-and-push-protection-diw-745); DIW-745 / DIW-748) |
| Check production and development dependencies | Enforced in CI | `pnpm audit` in the `verify` job (DIW-746). The `scanners` job also runs a pinned `osv-scanner` with `osv-scanner.toml` |
| Dependency licences stay on the allowlist | Enforced in CI | `osv-scanner --licenses` against `config/license-allowlist.txt` in the `scanners` job |
| Workflows, shell scripts and the server Dockerfile stay lint-clean | Enforced in CI | `actionlint`, `zizmor --offline`, `shellcheck` and `hadolint` in the `scanners` job |
| DCO sign-off on every commit | Enforced in CI | `check-dco.sh` in the `scanners` job; every non-merge commit introduced by the change needs `Signed-off-by:` |
| Diwan-specific unsafe patterns (raw runner `git`, logging secret fields) | Enforced in CI | `pnpm check:semgrep` / Semgrep with [`config/semgrep/project.yml`](../../config/semgrep/project.yml) in the `scanners` job |
| Static analysis (CodeQL) and OpenSSF Scorecard | Enforced in CI when public | the `codeql` job of [`security.yml`](../../.github/workflows/security.yml) and the `scorecard` job of [`security.yml`](../../.github/workflows/security.yml); skipped while private (DIW-747 / DIW-748) |
| SonarQube / SonarQube Cloud analysis upload | Enforced in CI when the owner configures the project | the `sonarqube` job of [`quality.yml`](../../.github/workflows/quality.yml); skipped until `SONAR_PROJECT_KEY` is set ([sonarqube.md](sonarqube.md)) |
| Clear Sonar new-code issues before opening a PR | Advisory for agents; merge gate only if the owner requires the Sonar check / Quality Gate | [AGENTS.md §3](../../AGENTS.md#3-how-to-work), [sonarqube.md §5](sonarqube.md#5-agents-before-a-pull-request). Agents must not open a PR with new Sonar debt; CI does not yet block the open itself |
| Engineering / secure-development standards (no shortcuts, fix root causes) | Advisory | [AGENTS.md §3](../../AGENTS.md#3-how-to-work), [engineering standards](engineering-standards.md); agent's compliance |
| Plan tasks complete; specifications and tasks linked to diagrams | Enforced in CI | `pnpm check:governance` |
| Diagrams parse and read well | Enforced in CI | `pnpm check:mermaid` parses every fenced diagram with pinned `mermaid@12.3.0` (DIW-754). `check:governance` still checks the diagram type and keywords without a dependency ([documentation standards §4](documentation-standards.md#4-diagrams)) |
| Every `package.json` names the owner | Enforced in CI | `pnpm check:governance` requires `"author": "Nasr Aldin <ns@nasraldin.com> (https://nasraldin.com)"` |
| Diagrams and the snapshot match the code | Advisory, except one case | Review. CI checks only that the data diagram names the latest migration. DIW-114 merged on 11 November 2026 with the data, container and component diagrams and the README left behind; the follow-up of 12 November corrected them |
| One feature per pull request | Advisory | The template asks; the reviewer decides |

Never describe an advisory control as enforced, in docs, pull requests or reports.

## 4. Bootstrap authorization (ended)

The maintainer explicitly authorised the agent session they launched to perform the repository foundation audit and add these controls in PR #49. That authorisation was temporary and task-scoped: not proof of the model's identity, not an entry in the policy file, and not extended to subagents. **It ended when PR #49 merged on 11 November 2026.**

No later task inherits it. Each session since, including the one that made the follow-up corrections of 12 November 2026, works on the same basis as any other: the maintainer launched it for a named task. Until a trusted identity source exists, a session works because the maintainer launched and supervises it, and every change still goes through review; the policy remains deny-all and nothing may add an exception for itself.

## 5. What would make it enforced

Two separate things have to be true before the allowlist is a real control: nothing reaches `main` without the maintainer, and the model that did the work is known from something other than the agent's word.

### 5.1 Nothing reaches `main` without the maintainer (DIW-748)

**Owner decision, 11 November 2026:** the repository will be made public, and `main` is protected at that moment. Until then the maintainer works alone and merges by hand, and accepts that nothing blocks a direct push.

When the repository is public, follow the step-by-step checklist in [branch protection](branch-protection.md):

1. Protect `main`: require a pull request, the `verify`, `security` and `swift client` checks, and review from code owners; block force-pushes and deletion; apply the rule to administrators too.
2. [`CODEOWNERS`](../../.github/CODEOWNERS) names the maintainer as owner of the agent rules, the model policy, the governance checks and CI, so a change to any of them needs the maintainer's review.
3. Agents push with their own GitHub identity, never the maintainer's. GitHub does not let an author approve their own pull request, so while agents push as the maintainer, "requires review" either blocks every pull request or has to be bypassed. With a separate identity, only the maintainer can approve and merge.
4. Enable GitHub secret scanning and push protection (DIW-745).

Contributors do not need an agent identity: their agents push to their own fork under their own account, and the pull request is reviewed like any other.

### 5.2 Knowing which model did the work (DIW-749, DIW-757)

A model cannot be asked what it is: it may not know, and the model that serves a session can differ from the one that was selected. The identity has to come from whatever launched the agent. That is possible in some places and not in others, so there are three levels, and each says exactly what it proves.

| Level | Where it applies | Where the identity comes from | What it proves | Task |
|---|---|---|---|---|
| **Declared** | Any session, including an interactive one on the maintainer's machine | A commit trailer, `Agent-Model: <provider>/<exact-model-id>`, taken from the tool's own session data where it has any, otherwise from what the maintainer selected | That the model the session **reported** is on the allowlist. It catches the real everyday mistake: a session started on the wrong model, a silent fallback to a lesser one, a new tool. It does not stop an agent that lies | DIW-757 |
| **Attested** | Agents started by a launcher: a CI workflow, or Diwan's runner | The launcher: the model pinned in a workflow file that code owners protect, or the runner's own record of what it started, in a run event the agent cannot write | That the launcher **started** that model. The agent's word is not involved | DIW-749 |
| **Restricted** | Any agent that uses an API key | The provider, where it can limit a key to named models | That the key **cannot call** any other model | With DIW-749 |

How each is checked:

- **Declared.** CI reads the trailers of every commit in the pull request. A commit that an agent wrote (it carries an agent `Co-Authored-By` trailer, or comes from the agent identity) must declare a model, and the model must be in `authorizedModels`. The policy's `enforcement` becomes `declared`: more than advisory, and honest that the identity is not proven.
- **Attested.** The launcher becomes a `trustedIdentitySources` entry. CI calls the preflight (`scripts/governance/authorize.mjs`) with the identity the launcher recorded, and fails the pull request when it is denied. Only then may `enforcement` be `enforced`.
- **An interactive session can never be attested.** Nothing outside the session sees which model a desktop tool is talking to. For that work the declared level, the maintainer's review and §5.1 are the controls, and the documents say so.

Before any level can be switched on, the maintainer pins the **exact** model ids in `authorizedModels`, by pull request. No agent does that for itself ([§2](#2-which-models-may-change-the-repository)). Until then every check would deny everything, which is why none is enabled.

Neither level is worth much without §5.1: an agent that can push to `main`, or edit the policy, bypasses both.

## 6. Authorisation by kind of work

Every change an agent makes by itself needs an authorised model ([§2](#2-which-models-may-change-the-repository)) and the permission the work itself requires. Reading needs neither.

| Work | Needs |
|---|---|
| Reading and analysis, with no file, Git or remote change | Nothing |
| Documentation; source code; tests | An authorised model, and an approved task |
| Architecture: an ADR, a contract in `packages/contracts`, a package boundary | The above, and the task must ask for it; a new decision is a new ADR for the maintainer to accept |
| Commits and pushes to a task branch; opening a pull request | The above. Never to `main`, never a force-push over someone else's work |
| Dependencies, `.github/**`, `deploy/**`, `infra/**`, migrations | The above, and the task must name the path ([AGENTS.md §3](../../AGENTS.md#3-how-to-work)) |
| The model policy, trusted sources, these rules | The maintainer, by reviewed pull request. An agent may draft the change when the task asks; it never authorises itself |
| Merging, releases, signing, production credentials | The maintainer only. No agent does these |

When the check fails, or cannot be made, the answer is **deny**: stop before changing any file, apply no patch, run nothing that writes, do not commit or push, say why, and ask to be run by an authorised model. Today that check always fails ([§2](#2-which-models-may-change-the-repository)), so a session may write only because the maintainer launched and supervises it for a named task ([§4](#4-bootstrap-authorization-ended)).

## 7. Subagents and delegation

- Use subagents only for read-only investigation or tightly isolated work.
- Never delegate a write (file change, commit, push, comment) to a model whose identity and permissions cannot be verified. Do that work yourself. Delegation never widens what is allowed, and a subagent does not delegate further.
- A subagent's report, like any other agent's output, is input, not evidence: check its claims before relying on them.

When several agents work at once:

- **One owner per task.** A task has one branch and one agent or person responsible for it; that owner runs the checks and answers for the pull request, including anything it delegated.
- **Separate write areas.** Two tasks run in parallel only when they change different files and do not both depend on a contract that is still being decided ([documentation standards §3](documentation-standards.md#3-tasks)). The task that defines a shared contract goes first, and the others build on what it merged.
- **No silent overlap.** Never edit, revert or reformat another task's uncommitted or unmerged work. A conflict is raised with the maintainer, not resolved by overwriting.
- **Handoff in writing.** `HANDOFF.md` on the branch says what is done, what is next and what is undecided, so another agent, on another tool or model, can continue. Do not assume it has your tools, context or environment.

## 8. Automated checks

`pnpm check:governance` runs `scripts/governance/check.mjs` and the policy tests. It checks that:

- `AGENTS.md` exists and stays under the 32 KiB that Codex reads, no `AGENTS.override.md` exists, and each adapter in §1 exists, points at `AGENTS.md` and stays short;
- a scoped `AGENTS.md` links the root one and stays short;
- `CODEOWNERS` gives every rule an owner and lists the files that govern agents;
- instruction files name only root `pnpm` scripts that exist;
- the policy file is valid and fails closed;
- local Markdown links resolve, including in files whose names contain Arabic characters;
- every Mermaid block starts with a known diagram type, and the [architecture index](../architecture/README.md) lists every diagram page (parsing is a separate step: `pnpm check:mermaid`, DIW-754);
- the [data diagram](../architecture/data.md) names the latest migration in `node/internal/store/migrations`;
- every platform specification links its diagram, and every platform task is complete and has a row in the [traceability map](../architecture/traceability.md);
- the [delivery gates](../diwan/delivery.md) and platform plan are acyclic, review and requirement IDs resolve, and shared records have a single writer. The retirement suite checks removed packages, engines and CI hooks;
- no plan requires a third-party skill;
- no tracked file holds a credential in a well-known format ([secure development §4](secure-development.md#4-controls-in-the-order-they-become-necessary)).

Pull request checks compare the changelog and user guide with Git's verified base commit. If the base is unavailable, the command reports the missing revision and fails alongside any repository-wide findings.

CI runs it in the `verify` job, then `pnpm check:mermaid`, which parses every fenced Mermaid diagram with a pinned `mermaid` (needs `pnpm install`; the keyword check above stays dependency-free). These checks prove the files are consistent. They do not prove that an agent obeys them, and they cannot stop an agent that has write access.

### Policy tests

`scripts/governance/policy.test.mjs` covers the decision function:

| Case | Result |
|---|---|
| Approved model, identity from a trusted source | Allowed |
| Unapproved or unknown model; another version, case or prefix of an approved id | Denied |
| Missing identity; self-declared identity; a tool name offered as the source | Denied |
| Unsupported provider | Denied |
| Future or candidate model, including every candidate in the repository policy | Denied |
| Wildcard or family in `authorizedModels`; an entry that is not approved or has no approver | Policy invalid, everything denied |
| Missing or invalid policy; `defaultDecision` other than deny; enforced without a trusted source | Everything denied |

**What these tests cannot show.** They prove the function decides correctly for the identity it is given. Nothing here can tell whether that identity is true: a spoofed identity is denied only when it names a source that is not trusted, and a caller that lies about a trusted source would pass. Closing that needs a launcher or CI identity the agent cannot write ([§5.2](#52-knowing-which-model-did-the-work-diw-749-diw-757), DIW-749). An agent with write access can also skip the preflight or edit the policy; only review and branch protection (DIW-748) stand in the way.

## 9. Adding a tool or scoped instructions

**A new coding tool:**

1. Read its documentation: which file it loads, whether it can import another file, and whether it can restrict writes or run a hook before them.
2. Add one adapter that loads or points at `AGENTS.md`, in the shape of the others, and list it in [§1](#1-one-instruction-source) and in `ADAPTERS` in `scripts/governance/check.mjs`.
3. Record what the tool can enforce in [§3](#3-enforced-and-advisory-controls). If it can prove the model it runs, propose it as a trusted identity source for the maintainer to approve.

Nothing else changes: the rules stay in `AGENTS.md`.

**Scoped instructions.** A package may have its own `AGENTS.md` when it has rules an agent would otherwise get wrong: its own commands, generated files, or a safety rule. It links the root file, adds constraints and never relaxes one. Today there is none: each package's commands are in its `package.json` and [README](../../README.md#more-commands), and its design is in [03](../03-architecture.md). Add one when a real mistake shows the need, not for symmetry.
