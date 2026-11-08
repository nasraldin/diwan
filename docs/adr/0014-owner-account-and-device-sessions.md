# ADR-0014 · Owner account and per-device sessions

**Status:** Accepted · 2026-11-08 (owner). Supersedes [ADR-0006](0006-single-user-tailscale.md).

## Context
ADR-0006 chose one user, self-hosted, reachable only over Tailscale, with device pairing tokens instead of accounts. The first-run flow ([17](../17-first-run-and-project-lifecycle.md)) and the security model ([14 §3](../14-security-and-privacy.md)) already assume more: an owner with a password, a passkey (Touch ID / Face ID), recovery codes and optional two-step codes, signing in on several devices. DIW-106 builds that. A pairing token alone cannot give the owner a password, a passkey or a way back in after losing a device, so the account model has to be written down and ADR-0006 retired.

## Decision
1. **Owner account with per-device sessions.** The server has exactly one owner, created at first run and never by a sign-up route afterwards. Each device the owner signs in on gets its own session with a rotating refresh token. The owner lists **devices** and revokes any of them; revoking ends its session and closes its open event stream.
2. **One encryption scheme for secrets that must be read back.** AES-256-GCM from Node `crypto`, for two-step secrets and code-host tokens alike. On a server the key comes from a key file; on the Mac it comes from the macOS Keychain. This replaces the libsodium sealed boxes named in docs/14 §3 and §3a.
3. **Passwords use Node's built-in argon2** (argon2id). No extra dependency.
4. **Breached-password check is offline.** The top 100,000 passwords from HIBP Pwned Passwords (CC BY 4.0; Diwan credits it), stored hashed.
5. **First owner on a non-local server needs a setup code.** The new server prints a one-time **setup code**: single use and expiring. The code is waived only when the server listens on loopback and the request is local (a loopback socket, no proxy headers). A server listening on `0.0.0.0`, as in Compose, or on a Tailscale address always asks for it, because a local forwarder can make a remote client look local.
6. **The server enforces the idle lock** (the server locks a session after 30 idle minutes on desktop, 15 on web and 5 on iOS). Unlocking uses the **passkey** (Touch ID / Face ID), not the password.

### What stays from ADR-0006
- One user and no multi-tenancy. Selling Diwan later still needs a new ADR.
- Self-hosted on the owner's VPS or homelab.
- Reachable only over Tailscale. No public attack surface.

### What changes
- "Device pairing tokens instead of accounts" is replaced by an owner account plus per-device sessions.
- QR pairing is deferred to the iOS pairing work (DIW-303). It will mint a session for a new device through the same `SignInService`, so it adds a way to sign in, not a second kind of credential.

### Terms
**Device** (`device`: «جهاز متصل», plural «الأجهزة المتصلة») is a phone, Mac or browser the owner signs in on. It is not a **Machine** (`runner`: «الجهاز»), which is a computer that runs agents. One Mac can be both, but they are different concepts with different lists. See the [glossary](../glossary.md).

## RP ID
Passkeys need a stable WebAuthn relying party ID (RP ID), and Apple's associated-domains service only trusts one it can fetch over public HTTPS. The owner chose this approach after the feasibility check (plan Task 8b).

- **RP ID.** A public domain the owner controls. It serves only `/.well-known/apple-app-site-association`, with `webcredentials` entries for the iOS app and, on desktop, the signed Mac app. The API server stays Tailscale-only and is never reached through that domain. WebAuthn never contacts the RP ID host during a ceremony.
- **Server config.** `DIWAN_RP_ID` (a bare host) and `DIWAN_RP_ORIGINS`. Set the origins to `https://<rpId>`, which is the origin native Apple clients report. The embedded Mac server and a remote server use the same RP ID, so passkeys survive a move from Mac to server when the database moves with them. Changing the RP ID invalidates every passkey. DIW-106 stays server-side and reads the RP ID from config.
- **Desktop.** Electron 45 or later, with `app.configureWebAuthn({ platformPasskeys: true })` ([electron/electron#51563](https://github.com/electron/electron/pull/51563); the earlier Touch ID support is [#51411](https://github.com/electron/electron/pull/51411)). The app must be signed, with Associated Domains `webcredentials:<rpId>` and an embedded provisioning profile. **Open risk:** Chromium requires an HTTPS renderer origin under the RP ID, and no source confirms that an intercepted origin passes. DIW-111 runs a spike that serves the renderer at `https://app.<rpId>` through `protocol.handle`. The fallback is a native helper that calls `ASAuthorizationController` from the main process. That adds a dependency and needs owner approval.
- **iOS.** Associated Domains `webcredentials:<rpId>`. Apple's CDN fetches the AASA file, not the device, so it must be public ([Supporting associated domains](https://developer.apple.com/documentation/xcode/supporting-associated-domains), [Supporting passkeys](https://developer.apple.com/documentation/authenticationservices/supporting-passkeys)). Use `?mode=developer` in development builds only.
- **Docs.** docs/17 §10 used to say passkeys are re-registered after a move to a server. That was wrong when the RP ID stays the same, and docs/17 now says so.

## Consequences
- Every route is protected except the few marked public (health, first-run owner creation, sign-in and token refresh). The event stream is protected too.
- The lock lives on the server, so a stolen unlocked client cannot keep working past the idle limit.
- A lost device is handled by revoking it; a lost passkey is handled by a recovery code.
- Two-step secrets and host tokens share one key and one code path, so there is one thing to rotate and one thing to audit. Losing the key file loses both.
- docs/03 (§2.1 routes and auth, §2.1a sessions), docs/04, docs/13 and docs/14 (§1, §3, §3a, §3b) are updated to match in the DIW-106 PR; docs/14 §3b is rewritten again once DIW-303 lands.
- Passkey unlock ties the owner experience to platform passkey support. The RP ID section records how that is met.

## Alternatives considered
- **Keep pairing tokens only** (ADR-0006). No password, no passkey, no recovery path. Rejected.
- **libsodium sealed boxes.** An extra dependency with no benefit over AES-256-GCM, which Node already provides.
- **Unlock with the password.** Slower and easier to watch over a shoulder than Touch ID. Rejected by the owner.
- **A hosted identity provider.** Breaks the self-hosted, no-telemetry stance.
