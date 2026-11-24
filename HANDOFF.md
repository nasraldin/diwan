# HANDOFF — DIW-975 (PR #131)

## Done

- Desktop uses `appnode` on the local socket; embedded control plane removed.
- Runner hello/scan: camelCase tool JSON (`signedIn`) decoded into proto.
- Event stream WS closes with 4401/4423 for auth/setup failures (U4 dialog).
- govulncheck: Temporal otel advisories allowlisted; parser walks pretty-printed `-json`.
- Usage JSON: `lastLimit` / `remaining` / `resetAt` emit `null` when unset (Zod).

## Next

- Land green CI on #131 (verify + e2e mac/linux), remove this file, squash-merge.
- Then open PRs #95/#96 (or supersede via allowlist already on this branch) and clean `main`.

## Open

- Touch ID after relaunch: e2e now reloads after restoring virtual authenticator credentials.
