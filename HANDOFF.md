# HANDOFF — DIW-975 (PR #131)

## Done

- Desktop uses `appnode` on the local socket; embedded control plane removed.
- Runner hello/scan camelCase; event stream WS 4401/4423; otel govulncheck/osv allowlist.
- Usage JSON emits `null` for unset `lastLimit` / `remaining` / `resetAt` (Zod).
- Shell e2e kills `appnode serve` (not the old `--diwan-data-dir embedded` process).
- First-run resume waits for B1 + control plane ready before quit/relaunch (6 min budget).
- govulncheck capture uses 64 MiB maxBuffer (CI was truncating -json and failing the Go step).
- Hub test `Until` default 15s (online-after-hello was timing out under `-race` on loaded CI).
- `serve` finishes migrate on a stop that arrives during PostgreSQL bring-up, then exits so Restart=on-failure can recover.
- Shell e2e re-focuses the language radio before ArrowLeft (rtl→ltr flake).
- E2e stops each isolated node when a suite finishes (and on failure via `finally`); global teardown uninstalls. Mid-run uninstall reloaded systemd and canceled later Linux bring-ups; stop-only between suites avoids that.
- Password / recovery / create-owner requests allow 90 s for argon2 under host load.
- `too_many_attempts` without `retryAfterSeconds` still shows the locked alert (default 60 s).
- macOS e2e green on `983c1c3` / `a52375c`.
- LocalNode polls `appnode status` after install/start when the unit is running/stopped but not yet answering (Linux `enable --now` race left Continue disabled with `start_timeout` while node logs showed serving). Spawn timeout uses SIGTERM then SIGKILL and keeps parsed Health.
- Install keeps waiting when `enable --now` errors but the unit is already running.
- Verify unused `stopNode` import removed from `app.e2e.test.ts`.

## Next

- Green CI on #131 (macOS step-by-step Continue timeout raised) → remove this file → squash-merge.
- Close Renovate #95/#96 as superseded (Temporal still on otel 1.45; allowlist on main via this PR).
- Verify `main` CI green; fix/push until clean.

## Open

- macOS e2e: step-by-step `next()` Continue click timed out at 30 s while the node was still
  starting; raised to 150 s to match Conversation `continueOwner`.
