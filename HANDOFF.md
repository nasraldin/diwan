# HANDOFF — DIW-928 (user guide)

Design and plan: see DIW-927's HANDOFF (Task 7). Stacked on DIW-926 (PR #73).

## Done
- `checkGuide` in `scripts/governance/pull-request.mjs` (+ tests), run by `check.mjs` with the files the PR changed.
- The guide in `docs/user-guide/`: index (which download), install on macOS (with "Open Anyway"), Windows (SmartScreen; on my server for now), Linux (.deb, AppImage with FUSE 2, the keyring), first run, everyday use, update and uninstall. App screenshots from the e2e via `scripts/user-guide/copy-screenshots.mjs`; first windows on Ubuntu and Windows from the VMs (16 November).
- `sources.json` maps each page to its code; `copy-screenshots.test.mjs` keeps the map, the pages and the images consistent.
- AGENTS.md rule; README link.

## Next
1. CI green; review; remove this file before merge.
2. After the first release (DIW-927): the Gatekeeper ("Open Anyway") and SmartScreen screenshots from fresh VMs, then docs/15 DIW-928 → Implemented.

## Open questions
- None.
