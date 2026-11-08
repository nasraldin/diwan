# HANDOFF · DIW-106 Owner auth

Branch `diwan/DIW-106-owner-auth` from `main` at `2c2d2a3`. Task row: docs/15 › DIW-106. Plan: [docs/superpowers/plans/2026-11-08-diw-106-owner-auth.md](docs/superpowers/plans/2026-11-08-diw-106-owner-auth.md).

Depends on PR #21 (Phase 1 follow-ups: `error.*` keys, DIW-106 row duties), still open on 2026-11-08; its branch is merged in (`5732b2a`). Merge or rebase on `main` once #21 merges, before opening this PR.

## Status
- [x] Plan written (11 tasks)
- [x] Owner approved the plan (2026-11-08); run subagent-driven
- [x] Tasks 1–11 (Task 11: docs match the build; Compose-path check passed, see Evidence)
- [x] Final whole-branch review; its findings fixed (2026-11-08, see "Decisions made during the run")
- [ ] PR, CI green, review, HANDOFF removed

## Next
Final review fixes are done (`pnpm verify` green). Next: the owner merges #21 and #23; then merge `main` into this branch, and open PR "DIW-106 Owner auth" (AC checklist below, Compose-path log lines in the PR body). Remove this file in a final commit once CI is green and the review is done.

## Evidence (docs/15 › DIW-106 acceptance criteria → tests)
- US-13 owner creation, first run only: `routes/owner.test.ts` › "creates the owner and signs in on the first device", "status before and after owner creation".
- No sign-up after the owner exists: `routes/owner.test.ts` › "no sign-up after the owner exists", "two concurrent creates: one 201, one 409".
- New-device Critical event: `routes/auth.test.ts` › "a new device signing in emits a Critical auth.new_device notification"; `routes/owner.test.ts` › "creating the owner emits no new-device notification".
- TOTP secret encrypted at rest, only `secretRef` stored: `routes/totp.test.ts` › "TOTP secret is encrypted at rest; only secretRef is stored", "the pending secret is encrypted at rest too".
- Loopback-only restriction lifted: `server.test.ts` › "starts on 0.0.0.0"; setup code beyond loopback: `routes/owner.test.ts` › "a server listening beyond loopback asks loopback requests for the setup code too", "a proxied first-owner request needs the setup code", "the setup code expires after 60 minutes".
- Every route protected, stream included: `auth/hook.test.ts` › "every non-public route answers 401 without a token", "an unknown route needs a session too, so it reveals nothing", "health stays open", "the event stream refuses an upgrade without a token".
- Revoking a device closes its stream: `routes/devices.test.ts` › "revoking a device closes its open event stream"; `routes/events.test.ts` › "an open stream closes with 4401 at the next ping once its device is revoked by any path".
- Idle lock / unlock / step-up: `auth/hook.test.ts` › "after 30 idle minutes on macos, owner routes answer session_locked and session routes still work", "ios locks after 5 idle minutes", "listEvents does not count as activity", "a step-up operation answers reauth_required 11 minutes after sign-in, and works within 10"; `routes/passkeys.test.ts` › "unlock with the passkey after the idle lock", "unlock needs a passkey"; `routes/events.test.ts` › "an open stream closes with 4423 once the session idles past its lock".
- Failed-attempt lock: `routes/auth.test.ts` › "five wrong passwords lock for a minute", "consecutive locks escalate 1, 5, 15, then 60 minutes", "a successful sign-in resets the escalation"; `routes/passkeys.test.ts` › "passkey sign-in works while password sign-in is locked".
- Refresh grace: `auth/sessions.test.ts` › "refresh grace: the previous token within 60 s from the same device rotates again", "refresh reuse after 60 s revokes the session and closes its stream".
- Compose path (Task 11, manual, 2026-11-08): `postgres@sha256:e3d24f69…3c42`, `DIWAN_HOST=0.0.0.0`: stderr `diwan-server: setup code <redacted> (valid until …)`; health 200; `GET /v1/events` without token 401; stream upgrade without token 401; `getAuthStatus` `{ownerExists:false,setupCodeRequired:true}`; `createOwner` without code 403 `setup_code_required`, with it 201; `getOwner` with the access token 200; second create 409 `owner_exists`; SIGTERM → "shutting down", exit 0.
- Docs synced (Task 11): docs/03 §2.1/§2.1a, docs/04, docs/08 §3, docs/13 §1, docs/14 §1–§3b, docs/17 §4 B1 and §10, ADR-0014, README Develop, `.env.example`.

## Owner decisions (2026-11-08, verbatim)
1. Owner account + rotating per-device sessions; write a new ADR superseding ADR-0006 and fix docs/03 and docs/14; QR pairing later.
2. AES-256-GCM from Node crypto, for TOTP secrets and code-host tokens alike; key from a key file on servers, macOS Keychain on the Mac.
3. Node’s built-in argon2.
4. The top 100,000 from HIBP Pwned Passwords (CC BY 4.0, credit it), stored hashed.
5. One-time setup code for non-local first-owner creation, single-use and expiring.
6. Server enforces the idle lock (30/15/5 min); unlock uses the passkey (Touch ID / Face ID), not the password.
7. Device is «جهاز متصل» / «الأجهزة المتصلة»; Machine keeps «الجهاز».

## Owner changes to the plan (2026-11-08, verbatim)
1. Refresh grace: the immediately previous refresh token, reused within 60 s from the same device, rotates again instead of revoking; reuse after that still revokes. Add a test.
2. Lockout escalates 1 → 5 → 15 → 60 min, resetting on success, still one notification per lock; delete expired WebAuthn challenges.
3. Before Task 9: check whether the planned Electron version supports Touch ID platform passkeys on macOS, and write the RP ID approach into ADR-0014: a public domain the owner controls, hosting the apple-app-site-association file for iOS; the server stays Tailscale-only. Keep DIW-106 server-side with RP ID from config, and report back if desktop or iOS passkeys aren’t feasible, because unlock-by-passkey depends on it. (Plan Task 8b.)

## Decisions made in the plan (owner may overrule)
- TOTP: RFC 6238 on `node:crypto` instead of otplib (no extra dependency; RFC test vectors). Only new dependency: `@simplewebauthn/server`.
- Breached list: the NCSC top-100k (derived from Pwned Passwords) via SecLists, since the NCSC link is gone. Only the 1,212 entries of ≥ 12 characters matter (shorter ones fail the length rule), so only their SHA-1s ship.
- A device proves it is known with a device key (`dwd_…`) issued at first sign-in; TOTP is asked only for password sign-in on a new device (docs/17 §4).
- Passkey sign-in still works during the 1-minute failed-attempt lock, so a stranger cannot lock the owner out.
- Owner without a passkey whose session idle-locks signs in again with password on the same device (no new-device alert); unlock itself is passkey-only.
- Stream closes with 4401 (session ended) or 4423 (idle-locked); the event routes don't count as activity.
- `createOwner` takes timezone; working hours and update preference get defaults until DIW-111 adds the B2 update.

## Decisions made during the run (final review, 2026-11-08)
- Logged errors never carry query parameters: the logger's `err` serializer keeps only the type, SQL text and scrubbed cause of a drizzle `DrizzleQueryError`, and only the code and names (constraint, table, column) of a Postgres error (`logger.test.ts` › "logs a failed query's SQL and cause code, never its parameters").
- Controller ruling: recovery codes are stored as HMAC-SHA256 hex under `HKDF-SHA256(secretKey, no salt, info "diwan:recovery-code", 32 bytes)`, derived once at start, instead of plain SHA-256. No migration (no live data). docs/14 §3, docs/04 and the plan updated.
- Controller ruling, reversed after a security review: revoking a device deletes every `singleDevice` passkey bound to it, whatever transports it claims. A transport filter (keep usb/nfc/ble/smart-card keys) was tried and reverted, because transports are unauthenticated client hints; a hardware security key used on a revoked device must be registered again.
- Controller ruling: `revokeDevice` is a step-up operation (`STEP_UP_OPERATIONS`); 401 `reauth_required` after 10 minutes. The new-device notification's Revoke therefore asks for the passkey first on an older session (docs/03, docs/08, docs/14).
- Unlock applies the same user-handle check as passkey sign-in; sign-out reads the ended session whatever its device's state, so a concurrent device revoke cannot turn it into a 500.

## Open questions
- None blocking. Risk for DIW-111: WebAuthn Touch ID inside Electron needs checking early.
