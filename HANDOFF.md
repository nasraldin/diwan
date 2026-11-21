# Handoff: headless node, Go core, modules and thin shell (DIW-948)

Branch `docs/DIW-948-headless-node-and-go-core`. Documents only; no code, configuration or dependency is changed.

## Done

- Nine proposed decision records, ADR-0023 to ADR-0031, from the owner's decisions of 20–21 November 2026.
- Six specification pages in `docs/platform/`: node service, modules, System › Processes, Resources and Licences, desktop shell.
- One diagram page, `docs/architecture/node-architecture.md`, listed in the diagram index.
- Three implementation plans in `docs/superpowers/plans/` dated 2026-11-21, with sixty-one tasks, DIW-948 to DIW-1008: the Go node migration (what happens to each built part), modules and System tools, and the desktop shell, Notch and web client.
- A page that keeps what was agreed about the five project tools (`docs/platform/project-tools.md`), two screen specifications for the release 1 surfaces (`docs/screens/S26`, `S27`), the design request in `docs/design/HANDOFF.md`, and an index of every open and deferred item in `docs/15`.
- Roadmap sections and task rows in `docs/15`, requirements FR-113 to FR-119, glossary terms, the ADR index, the README map, the traceability map, and a "proposed change" note on the five documents the proposal would change.

- Design (DIW-995): the desktop screens for S26, S27 and S28 are drawn, 188 frames, with every listed state; the library has the App-level Sidebar and four new shared parts, all published. Frame maps are in the two screen pages; what is left is in `docs/design/HANDOFF.md`.

## Checks

- `node scripts/governance/check.mjs`: passed.
- `scripts/governance/check-mermaid.mjs` with `mermaid` 12.3.0: 88 diagrams parsed.
- Not run: `pnpm verify`, because Node 26.13 is not available in this session (Node 22 is), so `pnpm install` refuses. `node --test scripts/governance/` fails on Node 22 on `main` as well, for the same reason. CI runs both.
- CI on `1044071`: `verify` failed in `packages/i18n/src/glossary.test.ts`, because the glossary's Structure table had gained Admin, Member and Viewer without catalog keys. Fixed by listing the three as planning terms instead; they join the table with their keys in the task that builds membership (ADR-0032).
- SonarQube: the CI job could not reach the server (`sonar.ajrly.com`, "Failed to query server version"), so no analysis ran. That is the server, not this change; the owner needs to bring it back and re-run the job.
- Desktop e2e (macOS): queued, never started; it waits for the self-hosted macOS runner.
- Owner's decision, 21 November 2026: SonarQube and the macOS e2e are not required for this pull request, because it changes documents only and the code they cover is to be rebuilt. Neither ran; neither is reported as passing.

## Next

1. DIW-948: the owner reads and accepts or changes the ten records (ADR-0023 to ADR-0032).
2. DIW-949, DIW-950 and DIW-951: the three spikes, which can run in parallel.
3. DIW-995: the owner's review. Desktop (204 frames) and web (656 frames) are drawn with every listed state.

## Decisions taken while writing

- One pull request for all nine records, because they link to each other and the link check needs them together.
- Task keys start at DIW-948 and records at ADR-0023, after the numbers pull request 89 uses.
- Users and memberships need no new record: ADR-0018 already decides them; ADR-0023 says the Go schema follows it from the start.
- Existing tasks that continue inside the node keep their keys (the migration plan lists them).

## Open questions for the owner

- None blocks this pull request. The three choices left to measurement are in the spikes.
- Design: none open. *System* is at the app level and the pending library changes are published.
