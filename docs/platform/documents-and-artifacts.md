# Documents, files and artifacts

**[Current contract](../diwan/README.md).** Scope deduplication and derived indexes to authorized readers. Verify artifact integrity before checkpoint acknowledgement. Prior implementation choices below apply only where compatible.

**Status:** accepted Community scope; not implemented as a general file workspace. Requirement FR-71. [Edition boundary](../23-editions-and-commercial-boundary.md).

**Scope diagram:** [platform feature scope](../architecture/platform-features.md#files-documents-and-database-studio). Tasks and their components: [traceability](../architecture/traceability.md#platform-plan-tasks).

## Purpose

Engineering work includes specifications, office documents, screenshots, logs and test recordings as well as code. Community must let users inspect and compare those files in the context of their projects.

## Community requirements

| Surface | Responsibility |
|---|---|
| Code/text editor | Monaco-based viewing/editing and diffs, with project and branch context |
| Office documents | LibreOffice integration for supported formats, with conversion/editing capabilities stated explicitly |
| PDF and media | View supported PDFs, images, audio and video without treating embedded content as instructions |
| Artifact browser | Trace build/test evidence and other outputs to their project, source revision and producing run |
| Export | Export files and metadata through documented formats without an Enterprise dependency |

An editor or viewer must respect project membership and the selected file's authority. Editing a repository file follows branch/worktree and approval rules. Opening an artifact is not permission to overwrite its source or send it to an agent/provider.

Keep active content, macros, external links, document conversion and preview rendering behind explicit security boundaries. Validate format and size, restrict temporary files, and preserve the original when conversion fails. Office integration may run as a separate process or service; that choice, packaging and redistribution need review before implementation.

## Enterprise additions

Enterprise may apply central document-governance and retention programmes. Ordinary storage, viewing, editing, diffs, artifact access controls and export stay Community. Commercial licence expiry must not remove access to project artifacts or block their export.

## Acceptance evidence

Verify permission checks for preview and download, a repository edit on the correct branch, safe handling of a malformed or oversized file, conversion failure with the original preserved, evidence linked to its exact execution, and a portable export. Do not treat a rendered thumbnail as proof of a complete editor or format round trip.

## Approved file and Office design

Use an authorised file reference containing project, owning node, workspace/repository/artifact source, path and revision. Resolve on the owning node; use bounded/range streaming for large files and expected-version writes. Recheck access on cached previews and reject traversal/symlink escapes. No whole-workspace copy is required for a preview.

Monaco is the code/diff engine, with language services in the project environment. LibreOffice is the Office processing engine in isolated workers, with PDF.js as the formatted-viewer candidate and evaluated UNO extraction for workbook cells/formulas. PDF output is not an interactive spreadsheet. SheetJS is not mandatory. Preview/edit/annotation/compare/lossless save are separate capabilities; collaborative Office editing remains deferred.

Provide safe image/media/PDF/Markdown/diagram/report viewers and metadata fallbacks for archives/installers. Never execute a previewed binary, macro or external link automatically. Bound converter resources, use separate temporary profiles and preserve originals. Store immutable digest-addressed artifacts and link comments/defects/evidence to exact revisions. Tasks: DIW-721–723/726.
