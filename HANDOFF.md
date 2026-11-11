# Handoff · DIW-860 The terminal follows the theme

Branch `claude/upbeat-ritchie-o168j1`, draft pull request https://github.com/nasraldin/diwan/pull/52, stacked on `docs/implementation-status-alignment` (PR #49), because the task's row, specification and plan exist only there. Everything under the next top-level heading is PR #49's own handoff, unchanged. When PR #49 merges, rebase this branch onto `main` and keep only this section.

## Done
- `packages/ui/src/styles/run.css`: the Terminal part takes every colour from theme tokens (surface `bg/surface`, border `border/default`, header `bg/subtle`, status `text/secondary`, dot `status/running` or `status/idle`).
- `apps/desktop/src/renderer/terminal-theme.ts` (new): the xterm.js theme from tokens, a fallback to the text colour, and `onThemeChange`. `terminal-view.tsx` rebuilds the theme in place when the theme or an accent changes; the buffer is untouched.
- `transcript.ts`: tool-call lines are bright black (SGR 90, `text/secondary`), not faint (SGR 2), which was 3.43:1 on the light surface.
- Tests: `terminal-theme.test.ts` (contrast in every theme the tokens define, token mapping, fallback, no fixed colour, theme-change wiring), `styles.test.ts` (the Terminal's CSS tokens), a DIW-860 block in `shell.e2e.test.ts`.
- Docs: `docs/platform/terminal.md` (what is built), `docs/screens/S04-run.md`, the plan's steps, docs/15, `docs/design-evidence/DIW-860/`.

## Next
- **On a Mac:** run `pnpm --filter @diwan/desktop test`, check the DIW-860 block in `shell.e2e.test.ts` passes (it has never run), and commit the `s04-*` snapshots only. Then tick step 4 in the plan and move DIW-860 on in docs/15.
- Remove this section (or the file, after the rebase) in a final commit before merge.

## Decisions
- Stacked on PR #49 instead of branching from `main`: docs/15 has no DIW-860 row on `main`.
- The xterm.js colours the transcript never writes take the text colour, so no xterm.js default colour remains. The full sixteen-colour palette belongs to DIW-866.
- The theme is rebuilt on the OS appearance, the OS contrast setting and any attribute change of the root element. How an accent will be applied is not decided (Settings, FR-93); if it is applied some other way (for example a style sheet swapped in), `onThemeChange` needs that signal too.

## Open questions
- The colour-vision and high-contrast themes are not in `packages/tokens`, so every_theme is checked for Light and Dark only. The test reads the theme list from the tokens and covers new ones without a change.
- In the dark theme the live dot is now `status/running` (blue), as the library part has it, where the built component had green.

---

# Handoff · Documentation, platform plan and repository foundation

## Status
PR #49 carries three pieces of owner-approved work, all documentation, governance and checks; no application code, dependency, deployment or migration changes:

1. Implementation-status corrections and the Community/Enterprise vision (ADR-0016, docs/23–24).
2. The approved platform plan: ADR-0017–0019, FR-64–89, the `docs/platform/` specifications, DIW-701–744 and plans P01–P44.
3. The repository foundation audit (11 November 2026, two passes): one agent instruction source, model authorisation policy, engineering and secure-development standards, skills governance, architecture diagrams, roadmap status and dependency graph, the PR template and `pnpm check:governance` in CI.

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

## Done in the second audit pass (11 November 2026)

A second session audited the first pass against the full mission and closed these gaps:

- **Plans no longer require an unreviewed skill.** All 17 plan files told the implementer to use a third-party skill set, and the platform plans recommended subagent-driven development, against the skills policy and the no-delegated-writes rule. The headers now point at `AGENTS.md`; a check rejects a plan that requires a skill.
- **Standards.** `engineering-standards.md` now carries the simplicity rules, the dependency questions, code quality, test levels, the self-review and the Definition of Done. New `documentation-standards.md`: where each kind of truth lives, which document wins, statuses, what a ready task contains, and the diagram rules.
- **Agent rules.** `AGENTS.md` gains the before/while/after procedure (find the task, read its plan and diagrams, check the tree), the stop rule for an unauthorised session, and multi-agent ownership. `agent-governance.md` gains the order of authority, how each tool loads the rules and what was verified, the candidate model table, authorisation by kind of work, the policy test table and its limits, and how to add a tool or scoped instructions (none needed today).
- **Model policy.** Candidates now record the owner's three intended flagship lines by family; none is authorised. 16 policy tests (was 11).
- **Diagrams.** New pages: `target-architecture.md` (target containers, supervision, Assistant and notifications), `platform-features.md` (one scope diagram per platform domain) and `traceability.md` (component → specification → plan → task → tests, with a scope diagram for each of P01–P44). Added: a scenario index and four planned scenarios; provider account, runner connection, session and task status lifecycles; where authorisation is enforced, where each secret lives and the repository's own agent trust model; data ownership. Every platform specification links its diagram. 51 diagrams in all.
- **Roadmap.** docs/15 gains statuses for the phase tasks (nothing is Verified), "What to build next", and follow-up tasks DIW-745–756.
- **Checks.** `pnpm check:governance` now also checks heading anchors in links, Mermaid keyword node names, plan task completeness, task and specification links to diagrams, scoped instruction files, and scans tracked files for credentials in well-known formats. CI runs `pnpm audit --prod`.
- **ADR-0017–0019:** each had the same copied "Alternatives considered"; they now name the alternatives their own context mentions.

## Owner decisions applied (11 November 2026)

The owner accepted the audit's recommendations, and they are applied in docs/15 and the plans:

- **Overlapping tasks (DIW-752, done).** Each piece of work is delivered once. No earlier task was covered in full by a platform task, so scopes are divided: DIW-216 is the first slice of P06 and DIW-217 of P05; DIW-209 is narrowed to the board screen on P04; DIW-402 and DIW-403 follow P03; DIW-406 keeps the reviewer stage, and its QA stage and gate are superseded by P18, which gained that criterion.
- **P03 corrected:** its approval step named states that are not in the contract; it now uses the existing `ApprovalState` values.
- **DIW-113 is Implemented, not Needs rework.** The audit's first reading was wrong: the unbuilt sections of S01 and S04 belong to later tasks, now mapped in docs/15. DIW-753 is cancelled.
- **Build order approved:** docs/15 › What to build next.
- **CI changes approved** (dependency audit, wider governance check), and follow-up tasks DIW-745–756 approved; DIW-748 stays blocked on the GitHub plan.

- **Enforcement path decided.** The repository will be made public and `main` protected then; until then the owner works alone. Agent governance §5 now sets out both halves: §5.1 protection, `CODEOWNERS` (its own pull request) and a separate agent identity; §5.2 three levels for knowing the model (declared, attested, restricted) and what each proves. DIW-757 (declared model check) is new. Both DIW-749 and DIW-757 wait for the owner to pin exact model ids.

## New features: run details, step durations and sharing a run

The owner asked whether Diwan shows, per run, what coding tools show for their sessions (environment, context usage, loaded tools, memory files, connectors, outputs, changes). It does not, beyond the agent, machine, folder, branch, checkpoint and cost already in the Run details rail. Added, all **Proposed** and awaiting approval: the specification `docs/platform/run-details-and-context.md` (FR-90), the plan `docs/superpowers/plans/2026-11-11-run-details-and-context.md`, and tasks DIW-758–764 in docs/15. Three terms are proposed in the specification, not yet in the glossary: a test requires each glossary term to have catalog keys, which belong to DIW-763; their Arabic needs the owner's review. What each agent can actually report is unverified until the adapter tasks record transcripts; the spec says so.

The owner then asked for two more session features. Both are also **Proposed**: the Timeline showing each step's state and duration (added to the same specification as its Activity section, task DIW-764), and sharing a run (`docs/platform/run-sharing.md`, FR-91, plan `2026-11-11-run-sharing.md`, DIW-765–768). The sharing spec proposes an export file first and a link second, because a link needs the first public route for owner data and so an ADR.

**Owner approval, 11 November 2026:** FR-90 and FR-91 are approved with the recommended decisions, now recorded in each specification: warn at 80% by a setting, no notification, no percentage when the window size is unknown, desktop first, the three Arabic terms as written; export file approved with the Timeline and file names on by default; share links (DIW-768) deferred. DIW-758–767 are Approved and scheduled beside the Phase 1 Run view work. None is built, and what each agent CLI can report is still unverified.

## New feature: the composer

The owner asked whether Diwan's chat input has what coding tools have around theirs (environment, repository, model and effort, plan limits, attachments, slash commands, connectors, permission mode, microphone), noting that Diwan's is the supervisor's input, so its model list depends on the provider in use. A basic `Composer` exists and S16 designs the Assistant's; the rest was not specified. Added, and **approved by the owner on 11 November 2026** with the recommended decisions recorded in the specification: `docs/platform/composer.md` (FR-92), the plan `2026-11-11-composer.md` and tasks DIW-769–775. How each CLI lists models, sets effort and reports limits is unverified until DIW-771 records it.

## Settings, activity, Library and extensions

The owner shared about fifty screenshots of other products' settings, profile, security, data, plugin and code screens, and asked for them to be validated against Diwan and specified where missing, organised for Diwan and with Settings as a modal. Added, and **approved by the owner on 11 November 2026** with the decisions recorded in the specification (custom themes with an editor, streaks included, passkey unlock, network address, commit signing approved, three auto-fix rounds): `docs/platform/settings.md` (FR-93) with the plan `2026-11-11-settings.md` (DIW-776–801), and `docs/platform/activity-and-library.md` (FR-94, FR-95) with the plan `2026-11-11-activity-and-library.md` (DIW-802–805). DIW-780 is the first slice of DIW-407. Two product gaps found on the way, both in DIW-784: there is no way to change the password, and no way to list or remove a passkey.

The owner also asked for a full extension system aligned with the market: `docs/platform/extensions.md` (FR-96, DIW-806–813) adopts the existing skill, tool-server and plugin formats and marketplaces; DIW-806 must confirm the formats against their published specifications before any code, because this was written without access to them. DIW-797 is superseded by DIW-809; DIW-814 (custom theme editor) is new.

`docs/platform/lifecycle-coverage.md` is a gap analysis from idea to operations. The owner then said to apply every recommendation, so all ten gaps are specified: `project-security.md` (FR-97), `automations.md` (FR-98), `specifications.md` (FR-99), `operations.md` (FR-100), `documentation-and-release-notes.md` (FR-101), `agent-performance.md` (FR-102), `discussion.md` (FR-103), `design-handoff.md` (FR-104), `forecasting.md` (FR-105), `automation-interface.md` (FR-106), with 42 tasks (DIW-816–857) in `docs/superpowers/plans/2026-11-11-lifecycle-gaps.md`. They are approved in direction; each specification ends with open decisions (which scanners, default thresholds, token lifetime and so on) that its first task settles. None moves ahead of the foundation in docs/15 "What to build next". The specifications were written from Diwan's own documents; no vendor documentation was consulted, so tool choices are deliberately left to the decision records DIW-817 and DIW-854.

**Design work requested and not started in the repository:** the owner asked for the Figma files (Design System, Desktop App, Notch) to be audited and brought in line with everything approved in this pull request. That is the design tasks DIW-758, 765, 769, 776–778, 802 and the frames they name; status goes in `docs/design/HANDOFF.md`.

## Verification
- First pass, macOS: `pnpm install --frozen-lockfile && pnpm verify` passed before and after its changes (49 of 49 Turborepo tasks).
- Second pass, Linux container as root, Node 26.13.0: `pnpm check:governance` passes (137 Markdown files, 44 plan tasks, 16 of 16 policy tests); `pnpm audit --prod` reports no known vulnerabilities; all 51 Mermaid diagrams parse and render with Mermaid 11 in Chromium (run from a scratch folder, not a dependency), and the new ones were looked at. See the PR description for the build, lint, typecheck and test result in that container: the server tests cannot start their embedded PostgreSQL as root (DIW-756), which this branch does not change.
- `pnpm verify` on macOS rewrites about 200 desktop snapshot images; they were restored, not committed (DIW-751).

## Decisions
- Owner update, 10 November 2026: keep PostgreSQL and the embedded Temporal development-server foundation; select Neo4j for architecture/project knowledge. PostgreSQL remains operational authority. Temporal production deployment, Neo4j edition/version/packaging and pgvector remain scoped follow-up details.
- Community stays complete, Apache-2.0, self-hostable and free of commercial user/project/environment/node/runner quotas. Enterprise implementation stays outside this repository.
- Both editions target local/on-premises and air-gapped use. Core deterministic controls need no model or hosted service.
- No model is authorised in the policy file: no available source can prove a model's identity. The PR #49 bootstrap authorisation covers only the session the maintainer launched, ends with this PR and is not a policy entry.
- No third-party skill adopted; `owasp-security` is the first candidate (DIW-750).

## Next
- Owner review of PR #49: https://github.com/nasraldin/diwan/pull/49.
- Start the next task from docs/15 › What to build next, each in its own pull request.
- Design (Figma): the library is published and the Desktop App file uses it. Drawn so far, each task still in progress: the Settings modal, its states and the account menu, with the account row on every sidebar (DIW-776); the default state of all 17 Settings sections (DIW-777, 778); three composer states (DIW-769); three states of the run details rail (DIW-758); the export dialog (DIW-765); five extension screens (DIW-815); Activity and the Library (DIW-802). After the library update every Arabic instance lost its text and was restored from the stored values; the Notch file was checked and lost nothing. Themes and accents exist as Figma variables with their checks (DIW-779) and need the library published again. The six lifecycle-gap design tasks (DIW-816, 821, 826, 831, 840, 843) each have a first screen on a new Figma page, 10 · Lifecycle. The whole Desktop App file is on the published colour variables, so any frame takes a theme or accent by setting its mode; 18 trial frames show it. Five new library parts are published and the frames use them (839 instances swapped). The theme and accent pickers are drawn. Icons that rendered incomplete after the variable move were repaired file-wide. The library parts are published and in use, except Settings Modal and Sheet, which are the reference for the build and for new screens (their content slot does not suit existing frames). Tile colours for the colour-vision themes are right on screen in light and dark. The composer part's Filled and Answering states are published and in use; eight composer states are drawn. The custom theme editor's first state is drawn (DIW-814). Still to draw: the remaining states and navigation of every design task; each `docs/design-evidence/<KEY>/README.md` lists what its task still owes.
- Latest design session: the library's collapsed Sidebar now centres the window controls (needs one publish by the owner; the app-side fix is DIW-859, its own pull request); three more extension states (DIW-815); the Library's Images tab and no-results state, and `docs/screens/S18-library.md` (DIW-802). A thread on a line of a run's diff is drawn (DIW-843). The Library's item menu and refused delete are drawn, and forty banners and dialogs that wrongly showed the pause icon are corrected. Next to draw: the Library list view and viewer and item actions, the remaining Settings sub-screens.
- Terminal and companion tools: specified on 11 November 2026 in `docs/platform/terminal.md` (FR-107) and `docs/platform/companion-tools.md` (FR-108), with the plan `docs/superpowers/plans/2026-11-11-terminal.md` (DIW-860–871). The plan could not read two references from this session (the freedesktop BiDi recommendation and the xterm.js character joiner documentation); DIW-862 reads them first. The library Terminal part now follows the theme; the built component is DIW-860.
- Re-verify the Codex, Gemini CLI, Copilot and Cursor rows in agent governance §1 (DIW-755): only Claude Code's was checked against its documentation.
- Remove root `HANDOFF.md` in a final commit once the PR is otherwise ready to merge.

## Open implementation decisions
- Team identity and membership schema; authority topology/transfer, conflicts and disconnected revocation.
- Graph/vector storage, environment/tool support matrix, database drivers and file-preview isolation.
- Public extension loading/versioning, Enterprise licence format/recovery/grace policy and downgrade behaviour for in-flight commercial workflows.
- Enterprise pricing and commercial contract terms.
