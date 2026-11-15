# HANDOFF — desktop window, backdrop and shell panels documents

Branch `design/desktop-window-and-backdrop`. Documents only; no code, no dependency, no task key (the tasks it proposes are DIW-892–899 and DIW-900–910).

## Done
- **Desktop window and backdrop:** ADR-0020 (proposed), specification `docs/platform/desktop-window.md` (FR-109), plan `docs/superpowers/plans/2026-11-16-desktop-window-and-backdrop.md`.
- **Shell panels (notifications and the side workspace):** ADR-0021 (proposed), specification `docs/platform/shell-panels.md` (FR-110), plan `docs/superpowers/plans/2026-11-16-shell-panels.md`.
- Rows in docs/15, FR-109 and FR-110 in docs/02, traceability rows, README map, pointers in docs/08, docs/10, docs/12 §5.1, S06, S25 and settings › Appearance, parts in docs/20, design status in `docs/design/HANDOFF.md`.

## Next
- Owner: approve or change ADR-0020, ADR-0021, both specifications and both plans. DIW-899 and DIW-900 are decisions and go first.
- Glossary terms are not added here: they enter with their catalog keys.

## Decisions
- Repository documents keep the Diwan names (owner, 16 November 2026).
- The shell panels documents are in this pull request, not a second one, at the owner's request (16 November 2026). It therefore carries two proposed features.
- Panel widths confirmed by the owner (16 November 2026): notifications 400–560; side workspace 560 default, 400 minimum, page keeps 480.

## Open questions
- For the owner, in `docs/platform/shell-panels.md` › Open: whether S25's bottom terminal panel becomes the side workspace docked along the bottom; Settings as a tab or the modal; which tools ship first; what archive and clear mean; the bottom heights.

## Not run
- `pnpm verify`, `pnpm check:governance` and `pnpm check:mermaid`: the session has Node 22 and the repository needs the version in `.nvmrc`; `pnpm install` is refused. Links and the two Mermaid diagrams were checked by hand only.
