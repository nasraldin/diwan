# HANDOFF — desktop window, shell panels and project navigation documents

Branch `design/desktop-window-and-backdrop`. Documents only; no code, no dependency, no task key (the tasks it proposes are DIW-892–899, DIW-900–910 and DIW-911–917).

## Done
- **Desktop window and backdrop:** ADR-0020 (proposed), specification `docs/platform/desktop-window.md` (FR-109), plan `docs/superpowers/plans/2026-11-16-desktop-window-and-backdrop.md`.
- **Shell panels (notifications and the side workspace):** ADR-0021 (proposed), specification `docs/platform/shell-panels.md` (FR-110), plan `docs/superpowers/plans/2026-11-16-shell-panels.md`.
- **Project navigation:** specification `docs/platform/project-navigation.md` (FR-111, and FR-112 as a placeholder for SEO), plan `docs/superpowers/plans/2026-11-16-project-navigation.md`. No ADR.
- Rows in docs/15, FR-109 to FR-112 in docs/02, traceability rows, README map, pointers in docs/08, docs/10, docs/12 §5.1, S06, S25 and settings › Appearance, parts in docs/20, design status in `docs/design/HANDOFF.md`.

## Next
- Owner: approve or change ADR-0020, ADR-0021, both specifications and both plans. DIW-899, DIW-900 and DIW-911 are decisions and go first.
- Glossary terms are not added here: they enter with their catalog keys.

## Decisions
- Repository documents keep the Diwan names (owner, 16 November 2026).
- The shell panels documents are in this pull request, not a second one, at the owner's request (16 November 2026). The project navigation documents were added the same way. It therefore carries three proposed features.
- Panel widths confirmed by the owner (16 November 2026): notifications 400–560; side workspace 560 default, 400 minimum, page keeps 480.

## Open questions
- For the owner, in `docs/platform/project-navigation.md` › Open: replacing the 11 November project tabs in docs/10 §2; the section list, groups and defaults; DevOps and Operations; whether SEO is built.
- For the owner, in `docs/platform/shell-panels.md` › Open: whether S25's bottom terminal panel becomes the side workspace docked along the bottom; Settings as a tab or the modal; which tools ship first; what archive and clear mean; the bottom heights.

## Not run
- `pnpm verify`, `pnpm check:governance` and `pnpm check:mermaid`: the session has Node 22 and the repository needs the version in `.nvmrc`; `pnpm install` is refused. Links and the two Mermaid diagrams were checked by hand only.
