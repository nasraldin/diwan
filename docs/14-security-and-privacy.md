# 14 · Security & privacy

Diwan executes code-writing agents with access to repositories and credentials. Security is a product feature, not an add-on.

## 1. Assets

| Asset | Where it lives | Protection |
|---|---|---|
| Provider API keys, git credentials | Runner OS keychain | Never sent to the control plane; injected per run as env vars; redacted from run logs and run events |
| Runner private key (Ed25519) | Runner OS keychain (a 0600 file only when `--key-store file` is chosen on a headless server) | Never leaves the machine; the server keeps only the public key ([ADR-0015](adr/0015-runner-identity-and-channel.md)) |
| Source code | Runner disks, GitHub | Never stored on the control plane (only diffs/summaries for review UI) |
| Channel tokens (APNs, Telegram, SMTP, WhatsApp) | Server secrets (SOPS / Docker secrets) | Not exposed to agents |
| GitHub App private key, GitLab tokens | Server secrets (encrypted at rest) | Agents only get short-lived repo-scoped push credentials |
| Owner TOTP secret | PostgreSQL, encrypted at rest with AES-256-GCM under the server secret key (§3); `OwnerRecord.totp.secretRef` points to it | Never sent to any client after enrolment; never logged |
| Server secret key | Key file (`DIWAN_SECRET_KEY_FILE`) on a server; macOS Keychain on the Mac (DIW-107) | Never in the database or its backups; never logged |
| Owner password, recovery codes, tokens, device keys | PostgreSQL, hashed only (argon2id for the password; HMAC-SHA256 keyed from the server secret key for recovery codes, §3; SHA-256 for random tokens and device keys) | Plain values are shown once and never stored |
| Approvals & audit | PostgreSQL | Append-only events; nightly backups |

## 2. Threats and mitigations

| Threat | Mitigation |
|---|---|
| **Prompt injection** in repo content, issues or web pages instructs an agent to exfiltrate secrets or push to main | Policies enforced outside the model (runner hooks, sandbox, path/command guards); `secrets.read` Off 🔒; `git.force_push` Off 🔒; merge to default branch Ask 🔒; network egress Ask |
| Agent escalates its own permissions | Agents can only *propose* policy changes (Ask 🔒) — P4 |
| Agent edits outside its worktree | Worktree jail + path guard; runner rejects writes outside |
| Agent reads what the runner holds | Agents get an allow-listed environment, never the runner's own (`agentEnvironment`); secrets reach a run only as the variables `RunSpec.secrets` names. **Open (DIW-402):** the runner and its agents run as the same OS user, so an agent can still ask the keychain (`security`, `secret-tool`) for the runner's key or another run's provider key. The default macOS ACL trusts `/usr/bin/security`, which the runner itself uses; `-T ""` would prompt on every read and stop an unattended daemon. Isolation needs a separate OS user or a sandbox profile that denies keychain access to agents |
| Someone impersonates a runner, or replays its connection | Ed25519 key that never leaves the machine; the server signs nothing and stores no secret for it; a fresh nonce per socket, signed by the runner; every failure looks alike (4401); nothing is stored before a signature checks; waiting sockets are capped with the oldest dropped first ([ADR-0015](adr/0015-runner-identity-and-channel.md)) |
| Runner traffic read or relayed on the network | The runner talks only to `https`, loopback or Tailscale (100.64.0.0/10, fd7a:115c:a1e0::/48, `*.ts.net`) server URLs, checked at enrollment and at every start |
| Secret leakage in commits/logs | Secret scanning in QA gate; log redaction of known secret values |
| Remote approval spoofing (Telegram/email) | Telegram bound to owner chat id; email links signed, single-use, 15-min expiry; high-risk approvals only in-app with Face ID |
| Stolen phone | Face ID for high-risk; the server idle-locks its session (iOS after 5 min) and unlocking needs the passkey; revoke the device from any other one; Away mode can require re-auth |
| Exposed control plane | No public ports; Tailscale only; every route except health, sign-in and first-run setup needs an owner session (§3) |
| A web page in the owner's browser calls the local API (cross-site WebSocket hijacking, DNS rebinding) | Server refuses any `Origin` not in `DIWAN_ALLOWED_ORIGINS` and any `Host` that is not loopback, the listen address or in `DIWAN_ALLOWED_HOSTS` ([03 §2.1](03-architecture.md)) |
| Malicious dependency added by agent | `deps.add` Ask; Security review on dependency changes |
| Supply chain of adapters/CLIs | Pinned versions per runner; contract tests before upgrade |
| Relabelled safety controls or malicious text (custom text, imported language files) *(planned)* | Protected keys, validator (no markup, no bidi overrides, size limits), `language.change` Ask 🔒, built-in labels on remote approval buttons, audit + revert, fixed-text *Use built-in text* switch — [21 §9](21-languages-and-text.md) |

## 3. Owner authentication
Decided in [ADR-0014](adr/0014-owner-account-and-device-sessions.md) (supersedes ADR-0006). Routes and session mechanics: [03 §2.1, §2.1a](03-architecture.md).

- One owner per server; created only at first run (no sign-up endpoint afterwards: `createOwner` answers 409 `owner_exists` once there is one).
- **Setup code.** While no owner exists, the server prints a one-time setup code at start (`XXXX-XXXX-XXXX`, on stderr in Compose, in the app window when embedded). It is valid for 60 minutes and once; the server keeps only its hash, in memory, and a restart prints a new one. `createOwner` needs it (403 `setup_code_required` otherwise) unless both: the server listens only on loopback, and the request is local, meaning it came over a loopback socket and carries none of `X-Forwarded-For`, `Forwarded`, `X-Real-IP` or `Tailscale-User-Login`. A server listening on `0.0.0.0` or a Tailscale address always asks for the code, because a local forwarder (`ssh -L`, socat, `tailscale serve`) can make a remote client look local. `getAuthStatus` says whether the code is needed.
- **Password.** argon2id from `node:crypto` (`m=65536, t=3, p=4`, 16-byte salt), 12 to 1,024 characters (Unicode code points after NFC). It is checked against a bundled breached-password list: the SHA-1s of the 1,212 passwords of 12 or more characters in the NCSC top 100,000, which is derived from **Pwned Passwords by Troy Hunt (haveibeenpwned.com), CC BY 4.0**. Shorter ones already fail the length rule. The check is offline; nothing leaves the server.
- Passkeys (Touch ID / Face ID) recommended as default sign-in. Optional TOTP. 10 hashed single-use recovery codes.
- **Encryption at rest.** Secrets the server must read back are encrypted with **AES-256-GCM** from `node:crypto` (random 12-byte nonce, 16-byte tag): the TOTP secret now, code-host tokens later (§3a). The key is 32 random bytes. On a server it is read from `DIWAN_SECRET_KEY_FILE`, a file holding its base64 (`openssl rand -base64 32`); on the Mac it comes from the macOS Keychain (DIW-107). Only `serve` needs it (`migrate` runs without), and the server does not start without a valid one. Keep the key apart from database backups: anyone with both can read the secrets. Losing the key loses them.
- TOTP secret: encrypted at rest as above, because it cannot be hashed: the server must read it to check each code. The owner record stores only a reference (`secretRef`). The secret is shown once, as the enrolment QR code, and never again. TOTP is RFC 6238 (SHA-1, 6 digits, 30 s) on `node:crypto`.
- **When TOTP is asked.** Only for password sign-in on a new device (one without a valid `DeviceCredential`), when two-step sign-in is on. Without the code, the answer is 401 `totp_required` and nothing is counted. A known device, a passkey and a recovery code sign in without it.
- TOTP setup: starting it stores a new secret as pending (replacing any earlier pending one) and returns it once. Two-step sign-in turns on only when a code from that secret confirms it. While it is on, setup answers 409 `two_step_enabled`: replacing the secret means turning it off first, which needs a current code. A confirmation checks the code against the time after acquiring the owner lock, so a request queued behind another transaction cannot use an expired code. Each code works once: the step it matched is recorded, so neither it nor an earlier step is accepted again, for sign-in, confirming or turning off. A wrong, used or unmatched code on setup or turn-off answers 400 `bad_request` with an issue at `body.code` (`validation.twoStepCodeWrong`); these routes are step-up routes, so their wrong codes are not counted toward the sign-in lock.
- **Recovery codes** are stored as HMAC-SHA256 of the normalised code under a key derived from the server secret key (HKDF-SHA256, no salt, info `diwan:recovery-code`, 32 bytes). A 50-bit code is short enough to search for under a plain hash; keyed, a database dump alone does not give the codes away. Regenerating recovery codes deletes every old code, used or not, and returns 10 new ones once; only their hashes are stored.
- **Sessions** per device with rotating refresh tokens (access 15 minutes, refresh 30 days from the last refresh; reusing a replaced refresh token revokes the session, except one retry within 60 s from the same device). Hashes only are stored. Refresh checks session expiry and the retry grace against the time after acquiring the session lock, so waiting behind another write cannot extend either deadline.
- **Idle lock, enforced by the server**: macOS 30 min, web 15, iOS 5, CLI 30. Activity is any owner request except the event routes. A locked session can only unlock or sign out; its streams close with 4423. Unlock needs the passkey; without one the owner signs in again with the password on the same device (no new-device alert). A stolen unlocked client stops working once the lock is due.
- **Step-up.** Passkey registration, TOTP start, confirm and turn-off, regenerating recovery codes, and revoking a device need a sign-in or passkey unlock on this session in the last 10 minutes; otherwise 401 `reauth_required`. A stolen session that is still unlocked cannot mint lasting credentials or revoke the owner's other devices. The Revoke action of a new-device notification therefore asks for the passkey first when the session signed in or unlocked longer ago.
- **Concurrent changes.** The early HTTP auth check is repeated under owner → device → session locks before credential/device changes or authenticated challenge creation. A revoke, sign-out, token rotation, expiry, idle lock or expired step-up that takes effect first prevents the write and its events (401). A credential change that commits first remains a completed action; device revoke then deletes its single-device passkeys. The lock order serialises these decisions, including self-revoke.
- **Failed attempts.** 5 failed password, two-step-code or recovery-code attempts in a row → sign-in lock + one Critical `auth.failed_attempts` notification per lock. Consecutive locks last 1, 5, 15, then 60 minutes (60 from the 4th on). A successful sign-in resets the count and the escalation, but a lock that is still running keeps applying to passwords until it ends. A locked attempt answers 429 `too_many_attempts` with `retryAfterSeconds` and `Retry-After`, without checking the password. Asking for the two-step code is not a failure. The failed-attempt lock does not block passkey sign-in (anonymous challenge issuance has its separate resource budget below); its failures are not counted, and a passkey sign-in resets the count and the escalation like any other.
- **New device.** A device's first sign-in → Critical `auth.new_device` notification with its `deviceId` and the actions It was me · Revoke ([08 §3](08-notifications.md)).
- Passkeys (WebAuthn): the server checks the rpID from `DIWAN_RP_ID` and only the origins in `DIWAN_RP_ORIGINS` (none configured → every passkey check fails), always with user verification. The RP ID is a public domain the owner controls, serving only `apple-app-site-association`; the API stays Tailscale-only and the same RP ID is used embedded and on a server ([ADR-0014 › RP ID](adr/0014-owner-account-and-device-sessions.md#rp-id)). Each challenge lasts 5 minutes, works once (a failed check uses it up), and belongs to one purpose (`sign_in`, `unlock`, `register`); unlock and registration challenges also belong to the session that asked for them. Creating a challenge deletes the expired ones. Anonymous sign-in challenge creation is limited to 60 per rolling 60 seconds across all processes sharing the database, atomically checked under a transaction advisory lock. Used challenges also count, so consuming one does not free its budget. Rejected requests create no row and return 429 `challenge_rate_limited` with `retryAfterSeconds` and `Retry-After`. The existing 5-minute TTL bounds anonymous challenge rows to 300; authenticated unlock and registration, and verification of already issued challenges, stay available. The budget survives server restarts and is independent of the failed-password lock. As a global resource cap, it can temporarily delay a fresh passkey sign-in during sustained challenge flooding; it does not guarantee sign-in availability against a client that can already reach the Tailscale-only API. An assertion that carries a user handle must carry the owner's. Unlock keeps the same session and device and counts as a fresh sign-in for step-up; an owner with no passkey gets 409 `no_passkey` and signs in again with the password.
- Revoking a device ends its sessions, closes its event streams with 4401, and deletes every single-device passkey bound to it, whatever transports it claims: transports are unauthenticated client hints, so a hardware security key used on that device must be registered again. Synced passkeys stay, because they live on the owner's other devices. It publishes `device.updated` (and `owner.updated` when a passkey went). A device can revoke itself, which signs it out; revoking a revoked device changes nothing. Confirming a new device (“It was me”) sets `confirmedAt` once; a revoked device is left as it is.
- The Assistant never reads or fills auth fields, tokens or secrets.

## 3a. Code host credentials
- Host tokens/app keys encrypted at rest on the server with the same AES-256-GCM scheme and server secret key as the TOTP secret (§3): one key, one code path.
- Agents never see host tokens: each run gets a **short-lived, repo-scoped push credential** (GitHub App installation token ≤ 1 h; GitLab project access token rotated per run).
- Machine enrollment tokens: single use, 15-minute expiry (§3c).

## 3b. Device pairing

QR pairing is deferred to the iOS pairing work (DIW-303, [ADR-0014](adr/0014-owner-account-and-device-sessions.md)). Until then a new device signs in like any other: password (with a two-step code if it is on), passkey or recovery code, and gets its own session and device key. Pairing will add a way to sign in, not a second kind of credential:

1. A signed-in device (desktop, already on the tailnet) shows a pairing QR containing a one-time code.
2. iOS/web scans or enters it → the server creates a session for the new device through the same sign-in path, with the usual new-device notification.
3. Devices are listed in **Settings → Devices** with last seen, revocable instantly.

## 3c. Runner credentials
Decided in [ADR-0015](adr/0015-runner-identity-and-channel.md).

- **Enrollment token.** `createRunnerEnrollment` (owner, step-up: an enrolled machine runs agents) returns a `dwe_…` token once; the server stores its SHA-256. It works once and expires after 15 minutes. A wrong, used or expired token answers 401 `enrollment_invalid`.
- **Key.** The runner makes an Ed25519 key pair at enrollment; the private key goes to the OS keychain through stdin (never a process argument) and the public key to the server. `.diwan/machine.json` names the key and holds no secret.
- **Connecting.** On `/v1/runners/connect` the server sends a fresh 32-byte nonce; the runner answers with its id and a signature over `diwan-runner-connect:v2\n<runnerId>\n<nonce>` within 5 s. Nothing is signed with a timestamp, so neither clock matters. Unknown runner, revoked runner, wrong signature, garbage or silence: all close with 4401. At most 64 sockets may wait for their answer per server; beyond that the oldest waiting socket is dropped, so idle sockets cannot keep a runner out.
- **Transport.** The runner refuses a server URL that is plain http unless it is loopback (the embedded control plane) or a Tailscale address or `*.ts.net` name, because WireGuard encrypts those end to end; anywhere else it needs https. A signature over a nonce can be relayed by whoever sits in the middle of an open path.
- **Revoking** a runner (step-up) closes its channel with 4401, stops its key from working and disables its `localCli` accounts. To use the machine again, enroll it with a new token.

## 4. Privacy

- Single user; no telemetry leaves your infrastructure.
- Provider data handling follows each provider's terms; Diwan shows which provider saw which task.
- Logs retained 90 days by default; configurable.
