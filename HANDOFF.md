# HANDOFF — DIW-959 event log and stream

Branch `feat/DIW-959-event-log`. Worktree `/Users/nasr/Sources/diwan-959-events`. Launched by the maintainer to finish the previous agent's uncommitted work.

## Done

- [x] `node/internal/events`: `Log` (append, list, ahead, run-event dedupe), `Notifier` (LISTEN/reconnect), `Follow` (replay → `caught_up` → live + heartbeats).
- [x] `proto/app/events/v1` + generated Go / TypeScript / Swift / OpenAPI: `EventService` (`ListEvents`, `StreamEvents`).
- [x] `node/internal/api`: `EventServer`, `StreamRegistry` (auth `StreamCloser`), `AuthEvents` (device / owner / notification payloads).
- [x] AuthEvents hardened: `auth.Notifier` must return nil or a `proto.Message` (`*domainv1.Notification`); other values fail the append closed.
- [x] Acceptance evidence under `-race` (see PR): DIW-105 cases by name plus multi-copy and AuthEvents cases.
- [x] docs/15 Done, plan Outcome, `docs/architecture/data.md`, CHANGELOG Unreleased, this HANDOFF.

## Not done here (deferred)

- Wire the notifier and EventService into the node's `serve` role — DIW-975 (desktop move to the node).
- HTTP/2 ping / client watchdog — DIW-975 / DIW-976.
- Full auth notification rendering (i18n `AuthNotify` port) — Notify stays nil in production until that lands; a wired Notify that returns `*domainv1.Notification` already publishes.

## Checks run in this worktree

- `go test -race ./internal/events/ ./internal/api/ -count=1` — pass.
- Further gates (`pnpm check:proto`, `pnpm check:go`, governance) — recorded in the PR; say what was not run.

## Next

- Watch [PR #108](https://github.com/nasraldin/diwan/pull/108); green CI; Sonar when configured.
- Before merge: remove this `HANDOFF.md` (`chore(DIW-959): remove HANDOFF.md before merge`).
