# HANDOFF — DIW-948: the owner accepts the decision records

Branch `docs/DIW-948-accept-the-records`. Documents only.

## Done

- The owner accepted ADR-0023 to ADR-0032 as recommended on 22 November 2026.
- Each record's status line: *Accepted target · 2026-11-22* (ADR-0032: *Accepted*), with the earlier background kept.
- The ADR index: the ten statuses; ADR-0001 and ADR-0013 marked superseded in part and ADR-0004 marked "choice kept, reasons replaced". Those three files are not edited.
- The note that the node is moving to Go: `AGENTS.md` §7, `docs/03`, `docs/13`; the "proposed change" notes on `docs/22`, the automation interface, the terminal, the node architecture page, the traceability map and the README now say "accepted target".
- FR-113 to FR-119: Approved, not built.
- `docs/15`: DIW-948 is Done; *What to build next* is revised (spikes and the Go toolchain first; steps that change server, runner or contract continue in the Go node).
- The three plans say the records are accepted; the roles are accepted in the glossary, S27 and the collaboration page.

## Not changed, on purpose

- No implementation task is approved by this change. DIW-949 to DIW-952 are unblocked and each still needs the owner's approval before it starts.
- The specification pages in `docs/platform/` stay *Proposed* as specifications; only their link to the record says "accepted target".
- Admin, Member and Viewer stay planning terms in the glossary until the membership task adds their catalog keys.

## Checks

- `node scripts/governance/check.mjs`: passed.
- Not run locally: `pnpm verify` (Node 26.13 is not available in this session). CI runs it.
- SonarQube: not applicable to a documents-only change; the CI job could not reach the server on the previous pull request.

## Next

1. The owner approves the spikes DIW-949, DIW-950, DIW-951 and the toolchain task DIW-952.
2. The owner reviews the release 1 designs and the Arabic copy (DIW-995).
3. Remove this file in a final commit before merge.
