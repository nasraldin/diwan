# HANDOFF · DIW-106 Owner auth

Branch `diwan/DIW-106-owner-auth` from `main` at `2c2d2a3`. Task row: docs/15 › DIW-106. Plan: [docs/superpowers/plans/2026-11-08-diw-106-owner-auth.md](docs/superpowers/plans/2026-11-08-diw-106-owner-auth.md).

Depends on PR #21 (Phase 1 follow-ups: `error.*` keys, DIW-106 row duties). Rebase on `main` once #21 merges, before Task 2.

## Status
- [x] Plan written (11 tasks)
- [x] Owner approved the plan (2026-11-08); run subagent-driven
- [ ] Tasks 1–11
- [ ] PR, CI green, review, HANDOFF removed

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

## Open questions
- None blocking. Risk for DIW-111: WebAuthn Touch ID inside Electron needs checking early.
