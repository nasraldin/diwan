# HANDOFF — DIW-960

Stacked PR #115 on #108 (DIW-959).

## Done
- `node/internal/runner/channel` store + hub (ADR-0015)
- API routes + WebSocket connect
- Tests: `go test ./internal/runner/channel/ ./internal/api/` PASS locally

## Still open
- Confirm multi-copy hub acceptance (command via one API copy reaches runner on another)
- Retarget PR to main after #108 merges
- Docs/CHANGELOG updated in follow-up commit
