# HANDOFF — DIW-967

## Done

- Ported `packages/policy` `decide()` into `node/internal/policy` (catalog, conditions, resolution, fail-closed refusals).
- Implemented P03 `Authorise` / `ValidateGrant` with the four named acceptance cases.
- Wired `node/internal/api` so procedures registered with `SetGatedProcedure` must `RecordAuthorisation` before sending; missing decision fails closed.
- Updated `docs/15` DIW-967 row and the migration plan Outcome; snapshot policy row.

## Evidence

- `go test ./internal/policy/ -race` — pass
- `go test ./internal/api/ -race -run 'Gated|RequireAuthorisation'` — pass
- `golangci-lint run ./internal/policy/... ./internal/api/...` — 0 issues

## Next

- DIW-965 (and later run/action routes) should call `SetGatedProcedure` for each action method and `RecordAuthorisation` after `policy.Authorise`.
- Optional follow-ups: port `explain` / `checkPolicyChange`; persist grants/approvals.

## Decisions

- Auth/session methods are not policy-gated; access rules (DIW-958) remain sufficient.
- Mandatory constraints are a separate intersection after `Decide`, not a change to scope resolution.
- No new Go module dependencies.

## Open questions

- None blocking merge.
