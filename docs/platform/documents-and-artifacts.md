# Documents, files and artifacts

**Status:** accepted Community scope; not implemented as a general file workspace. Requirement FR-71. [Edition boundary](../23-editions-and-commercial-boundary.md).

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
