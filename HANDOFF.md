# HANDOFF — DIW-975 (PR #131)

## Done

- Desktop uses `appnode` on the local socket; embedded control plane removed.
- LocalNode status poll / install keep-going; e2e stop between suites; argon2 90 s; lockout e2e.
- Sign-in (U9): password actions render while UVPA is still probing when `passkeyHere` is false
  (macOS e2e hung on Password after deleting `session.bin` because actions stayed null).
- Outbox `Close` tolerates a concurrent `Remove` that deletes the run folder before the closed
  marker rename (verify flake: `renameat closed.*.tmp closed: no such file or directory`).

## Next

- Green CI on #131 → remove this file → squash-merge.
- Close Renovate #95/#96 as superseded.
- Verify `main` CI green.

## Open

- None for the known CI failures above; waiting on the next push.
