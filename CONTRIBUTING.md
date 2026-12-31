# Contributing to Diwan

Thanks for your interest in Diwan. This guide explains how to set up the project, how changes get from your branch to `main`, and what every contribution needs.

Diwan is in early development (Phase 1 of the [roadmap](docs/15-roadmap-and-tasks.md)), and one maintainer, [Nasr Aldin](https://nasraldin.com) ([`@nasraldin`](https://github.com/nasraldin), [ns@nasraldin.com](mailto:ns@nasraldin.com)), reviews every change. Expect the docs to move faster than the code, and expect questions on your pull request.

## Before you start

- **Read the vision first.** [docs/01](docs/01-vision-and-principles.md) sets out principles P1–P10. They decide most design arguments, and they override convenience.
- **Docs are the source of truth.** Behaviour, names and screens are specified in [`docs/`](docs/) before they are built. If your change alters behaviour, update the matching doc in the same pull request ([16 §1](docs/16-conventions.md)).
- **Open an issue before large work.** For a bug fix or a docs correction, a pull request is enough. For a new feature, a new dependency or anything that changes a documented decision, open an issue first so we can agree on the approach before you spend time on it.
- **Security problems are never public issues.** Follow the [security policy](SECURITY.md).

## Set up

You need Node (version in `.nvmrc`) and pnpm 12. The Swift packages also need a Swift 6 toolchain (Xcode on macOS).

```sh
git clone https://github.com/<your-account>/diwan.git   # your fork
cd diwan
nvm use                 # or any Node manager that reads .nvmrc
npm install -g pnpm@12  # pnpm then switches to the version in packageManager
pnpm install
pnpm check:quality      # see the engineering quality policy
pnpm verify             # format check, then build, lint, typecheck and test in every workspace
```

Server tests start an embedded Postgres by themselves, so you don't need Docker or a database. The [README](README.md#quick-start-for-contributors) lists more commands, such as regenerating OpenAPI, tokens and migrations.

## Workflow

1. **Fork and branch.** Branch from `main`. Name the branch by [16 §2](docs/16-conventions.md): `<type>/<slug>` for your own work (for example `fix/runner-reconnect` or `docs/glossary-typo`), or `diwan/<KEY>-<slug>` when you work on a task from the [roadmap](docs/15-roadmap-and-tasks.md) (for example `diwan/DIW-111-first-run`).
2. **Commit in small steps** with [Conventional Commits](https://www.conventionalcommits.org): `feat(runner): …`, `fix(server): …`, `docs: …`, `chore: …`. Put the task key in the body when there is one. Sign off every commit (see [below](#developer-certificate-of-origin-dco)).
3. **Run `pnpm verify`** and apply [Engineering Excellence & Zero Technical Debt](docs/engineering/quality.md) before you push. It is the same check CI runs.
4. **Open a pull request** against `main`. Title it `<KEY> <title>` for roadmap tasks, or `<type>: <title>` otherwise. Fill in the [pull request template](.github/pull_request_template.md): what changed, the issue or task it closes, and evidence for every acceptance criterion (a test name, a CI log line or a screenshot).
5. **CI runs** the `verify` job (format and governance checks, then build, lint, typecheck and test for what your change affects), the `security` job (secret scan, dependency and licence scan, Actions/shell/Dockerfile lint, and a DCO check on the commits you introduce), and, when `packages/contracts` changes, the Swift client job ([16 §8](docs/16-conventions.md)). Required jobs must be green; a job your change does not need is skipped and counts as green.
6. **Review.** The maintainer reviews the change against the docs and the Definition of Done. Answer comments with commits on the same branch; don't force-push over a branch under review unless you are asked to, for example to add a missing sign-off.
7. **Merge.** The maintainer merges once CI is green and review is done.

### Definition of Done

From [AGENTS.md §6](AGENTS.md#6-definition-of-done), which applies to people too:

- Tests added or updated, and passing locally and in CI.
- Lint and typecheck clean; `pnpm check:governance` and `pnpm check:mermaid` clean. Diwan-specific Semgrep rules run in CI (`pnpm check:semgrep`).
- UI changes: EN-LTR and AR-RTL snapshots updated, no hard-coded strings, and CSS logical properties only.
- Every new or changed string passes the checklist in [docs/19 §6](docs/19-voice-and-copy.md) in both languages.
- Docs, [architecture diagrams](docs/architecture/README.md) and the [glossary](docs/glossary.md) updated where needed.

## Coding and writing rules

- **Standards:** [engineering standards](docs/engineering/engineering-standards.md) (one feature per pull request, evidence) and [secure development](docs/engineering/secure-development.md) apply to every change.
- **Conventions:** [docs/16](docs/16-conventions.md) covers repository layout, code, git, i18n, tests and naming.
- **Names:** entities, fields, action ids and event ids come from [docs/04](docs/04-domain-model.md), [docs/07 §4](docs/07-settings-and-policies.md) and [docs/08 §3](docs/08-notifications.md). UI terms come from the [glossary](docs/glossary.md), in English and Arabic.
- **User-facing text:** every string goes into both `packages/i18n` catalogues, English and Arabic, in the same commit. Write it by [docs/19](docs/19-voice-and-copy.md): natural British English, and natural Modern Standard Arabic with no dialect and no word-for-word translation. If you don't write Arabic, say so in the pull request and the maintainer will help.
- **Dependencies:** only those [docs/13](docs/13-tech-stack.md) names for each layer, pinned exactly. Discuss any new one in an issue first.
- **Protected paths:** changes to `infra/**`, `.github/**`, `deploy/**` or database migrations need the maintainer's agreement first.
- **Architecture:** a new architectural choice needs an ADR in [docs/adr](docs/adr/README.md). Never edit an accepted ADR; propose one that supersedes it.
- **Secrets:** never commit, log or paste credentials, tokens or personal data, including in issues, pull requests and test fixtures.

## Contributions made with AI agents

You may use AI coding agents. Diwan is built that way. Agents follow the same rules as people, written for them once in [AGENTS.md](AGENTS.md); `CLAUDE.md`, `GEMINI.md`, `.github/copilot-instructions.md` and `.cursor/rules/` only point there. The session workflow is in [docs/prompts/agent-session.md](docs/prompts/agent-session.md), and which models may change the repository is in [agent governance](docs/engineering/agent-governance.md). Third-party agent skills need the [skills review](docs/engineering/ai-skills.md) before anyone adds them.

An agent branch keeps a `HANDOFF.md` at the repository root with what is done, what is next, decisions and open questions. Remove it in a final commit before merge ([16 §2](docs/16-conventions.md)).

You are responsible for everything you submit, whoever or whatever wrote it. An agent can't certify the DCO for you: the sign-off on each commit must be yours, and it means you have reviewed the change and have the right to submit it. A `Co-Authored-By` trailer naming the agent is welcome.

## Developer Certificate of Origin (DCO)

Diwan uses the [Developer Certificate of Origin 1.1](https://developercertificate.org) instead of a contributor licence agreement. By adding a `Signed-off-by` line to a commit, you certify the statements in the DCO: in short, that you wrote the change or otherwise have the right to submit it under the project's open-source licence, and that you understand the contribution and your sign-off are public and kept permanently.

Read the [full text](https://developercertificate.org) before your first contribution.

### Sign off a commit

Add `-s` (or `--signoff`) when you commit:

```sh
git commit -s -m "fix(runner): reconnect after a dropped socket"
```

Git adds a line built from your `user.name` and `user.email`:

```text
Signed-off-by: Your Name <you@example.com>
```

Use a name and an email address that identify you. Every commit in a pull request needs its own sign-off.

### Fix a missing sign-off

For the last commit:

```sh
git commit --amend --signoff --no-edit
git push --force-with-lease
```

For every commit on your branch:

```sh
git fetch origin
git rebase --signoff origin/main
git push --force-with-lease
```

Force-push only your own branch, never `main`.

## Licensing and the open-core boundary

Diwan is licensed under the [Apache License 2.0](LICENSE). By contributing, you agree that your contribution is licensed under Apache-2.0, as section 5 of the licence describes. You keep the copyright in your contribution.

This is the Community repository. Everything here, including contributions, the public extension SDK and Community-owned connectors, remains Apache-2.0. Enterprise implementation belongs in a separate commercially licensed repository. Follow the accepted [edition boundary](docs/23-editions-and-commercial-boundary.md) and [extension architecture](docs/24-extensions-and-distributions.md): Community must build and run independently, and collaboration, QA, integrations and other core engineering capabilities must not depend on Enterprise code or a licence check. Third-party code keeps its own compatible licence and attribution.

## Code of Conduct

Everyone taking part in Diwan follows the [Code of Conduct](CODE_OF_CONDUCT.md). To report a problem, contact the maintainer, [Nasr Aldin](https://nasraldin.com) ([`@nasraldin`](https://github.com/nasraldin), [ns@nasraldin.com](mailto:ns@nasraldin.com)).
