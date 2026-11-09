# 16 · Conventions

## 1. Documentation
- Docs are the source of truth. A change that alters behaviour updates the relevant doc **in the same PR**.
- New concept → add to the [glossary](glossary.md) first (EN + AR + code identifier).
- Architectural choices → new ADR in `docs/adr/` (never edit an accepted ADR; supersede it).
- Screen changes → update the spec in `docs/screens/`.

## 2. Git
- Trunk: `main` (protected; merges via PR only).
- Branches: `diwan/<KEY>-<short-slug>` for task work by agents (e.g. `diwan/DIW-109-claude-adapter`), `<type>/<slug>` for human work and for unplanned maintenance or security fixes that have no task key (e.g. `fix/minimatch-ghsa-g3hv`). Those PRs are titled `<type>: <title>` and link the advisory or issue instead of a task key.
- Commits: Conventional Commits — `feat(runner): …`, `fix(server): …`, `docs: …`, `chore: …`. Reference the task key in the body.
- Every commit is signed off under the [Developer Certificate of Origin](https://developercertificate.org) (`git commit -s` adds `Signed-off-by:`). There is no CLA. The sign-off belongs to the person who submits the change, even when an agent wrote it ([CONTRIBUTING.md](../CONTRIBUTING.md#developer-certificate-of-origin-dco)).
- PR title: `<KEY> <title>`; description follows the [pull request template](../.github/pull_request_template.md) and includes an acceptance-criteria checklist with evidence.
- Every agent branch carries an up-to-date `HANDOFF.md`. When the PR is otherwise ready to merge, the agent removes it in a final commit and pushes, so it never reaches `main`.
- Design work (Figma screens, design system, iOS design) keeps its status in [`docs/design/HANDOFF.md`](design/HANDOFF.md). That file is permanent on `main`, is updated by every design PR, and is never removed on merge.

## 3. Code
- TypeScript strict mode; no `any` in exported APIs.
- All external input validated with `packages/contracts` Zod schemas.
- No business logic in clients; clients render server state and call API actions.
- Pure functions for policy and dispatcher decisions; side effects in Temporal activities only.
- Every adapter implements the `AgentAdapter` interface and passes the contract test suite.
- Logs via pino with `runId`, `taskKey`, `workflowId` fields; never log secret values.

## 4. UI & i18n
- Use only components and tokens from `packages/ui` / `packages/tokens` (mirrors the Figma library).
- No hard-coded user-facing strings; keys in `packages/i18n` (`src/locales/en.json`, `src/locales/ar.json`, [13 §4](13-tech-stack.md)). A new string goes in both files in the same commit.
- Write every string by the rules in [19 · Voice & UI copy](19-voice-and-copy.md): natural English (British spelling), and natural Modern Standard Arabic (no dialect, no word-for-word translation).
- CSS logical properties only (`margin-inline-start`, never `margin-left`).
- Wrap code, keys, paths, costs in bidi isolation (`<bdi dir="ltr">`). Inside Arabic catalog messages, use U+2066 … U+2069 instead ([13 §4](13-tech-stack.md)).
- Western digits; dates/times formatted with `Intl` per locale, using `intlLocale(locale)` from `@diwan/i18n` (`en-GB`, `ar-u-nu-latn`).
- Every screen has Playwright snapshots for EN-LTR and AR-RTL, light and dark.

## 5. Testing
- Unit: Vitest next to the code.
- Contract: adapters (fake CLI transcripts), API (OpenAPI conformance).
- Workflow: Temporal test environment with time skipping for cooldowns/timeouts.
- E2E: Playwright on desktop/web; XCUITest smoke on iOS.

## 6. Naming
- Entity and field names exactly as in [04](04-domain-model.md).
- Action ids exactly as in [07 §4](07-settings-and-policies.md).
- Event ids exactly as in [08 §3](08-notifications.md).

## 7. Licence
- Diwan is licensed under [Apache-2.0](../LICENSE); see [NOTICE](../NOTICE). Every `package.json` declares `"license": "Apache-2.0"` and keeps `"private": true`, which only stops the packages being published to npm.
- Contributions are accepted under Apache-2.0 (section 5 of the licence). Everything in this repository is Apache-2.0. Any future enterprise-edition code lives in a separate repository under its own commercial licence, never in this one ([README](../README.md#licence)).
- Code copied from elsewhere keeps its licence and attribution; check it is compatible with Apache-2.0 before you add it, and say where it came from in the PR.
