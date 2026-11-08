# 14 · Security & privacy

Diwan executes code-writing agents with access to repositories and credentials. Security is a product feature, not an add-on.

## 1. Assets

| Asset | Where it lives | Protection |
|---|---|---|
| Provider API keys, git credentials | Runner OS keychain | Never sent to the control plane; injected per run as env vars; redacted from logs |
| Source code | Runner disks, GitHub | Never stored on the control plane (only diffs/summaries for review UI) |
| Channel tokens (APNs, Telegram, SMTP, WhatsApp) | Server secrets (SOPS / Docker secrets) | Not exposed to agents |
| GitHub App private key, GitLab tokens | Server secrets (encrypted at rest) | Agents only get short-lived repo-scoped push credentials |
| Owner TOTP secret | Server secrets (encrypted at rest); `OwnerRecord.totp.secretRef` points to it | Never sent to any client after enrolment; never logged |
| Approvals & audit | PostgreSQL | Append-only events; nightly backups |

## 2. Threats and mitigations

| Threat | Mitigation |
|---|---|
| **Prompt injection** in repo content, issues or web pages instructs an agent to exfiltrate secrets or push to main | Policies enforced outside the model (runner hooks, sandbox, path/command guards); `secrets.read` Off 🔒; `git.force_push` Off 🔒; merge to default branch Ask 🔒; network egress Ask |
| Agent escalates its own permissions | Agents can only *propose* policy changes (Ask 🔒) — P4 |
| Agent edits outside its worktree | Worktree jail + path guard; runner rejects writes outside |
| Secret leakage in commits/logs | Secret scanning in QA gate; log redaction of known secret values |
| Remote approval spoofing (Telegram/email) | Telegram bound to owner chat id; email links signed, single-use, 15-min expiry; high-risk approvals only in-app with Face ID |
| Stolen phone | Face ID for high-risk; device tokens revocable from desktop; Away mode can require re-auth |
| Exposed control plane | No public ports; Tailscale only; mutual auth with device tokens |
| A web page in the owner's browser calls the local API (cross-site WebSocket hijacking, DNS rebinding) | Server refuses any `Origin` not in `DIWAN_ALLOWED_ORIGINS` and any `Host` that is not loopback, the listen address or in `DIWAN_ALLOWED_HOSTS` ([03 §2.1](03-architecture.md)) |
| Malicious dependency added by agent | `deps.add` Ask; Security review on dependency changes |
| Supply chain of adapters/CLIs | Pinned versions per runner; contract tests before upgrade |
| Relabelled safety controls or malicious text (custom text, imported language files) *(planned)* | Protected keys, validator (no markup, no bidi overrides, size limits), `language.change` Ask 🔒, built-in labels on remote approval buttons, audit + revert, fixed-text *Use built-in text* switch — [21 §9](21-languages-and-text.md) |

## 3. Owner authentication
- One owner per server; created only at first run (no sign-up endpoint afterwards).
- Password: argon2id, ≥ 12 chars, offline breached-password check. Passkeys (Touch ID / Face ID) recommended as default sign-in. Optional TOTP. 10 hashed single-use recovery codes.
- TOTP secret: encrypted at rest the same way as code host tokens (libsodium sealed box, key from the server secret, §3a), because it cannot be hashed: the server must read it to check each code. The owner record stores only a reference (`secretRef`). The secret is shown once, as the enrolment QR code, and never again.
- TOTP setup: starting it stores a new secret as pending (replacing any earlier pending one) and returns it once. Two-step sign-in turns on only when a code from that secret confirms it. While it is on, setup answers 409 `two_step_enabled`: replacing the secret means turning it off first, which needs a current code. Each code works once: the step it matched is recorded, so neither it nor an earlier step is accepted again, for sign-in, confirming or turning off. A wrong, used or unmatched code on setup or turn-off answers 400 `bad_request` with an issue at `body.code` (`validation.twoStepCodeWrong`); these routes are step-up routes, so their wrong codes are not counted toward the sign-in lock.
- Regenerating recovery codes deletes every old code, used or not, and returns 10 new ones once; only their hashes are stored.
- Sessions per device with rotating refresh tokens; idle lock (desktop 30 min, web 15 min, iOS on app background > 5 min for approval screens).
- 5 failed password, two-step-code or recovery-code attempts in a row → sign-in lock + one Critical notification per lock. Consecutive locks last 1, 5, 15, then 60 minutes (60 from the 4th on); a successful sign-in resets the count and the escalation. A locked attempt answers 429 `too_many_attempts` with `retryAfterSeconds` and `Retry-After`, without checking the password. Asking for the two-step code is not a failure. Passkey sign-in still works during a lock; its failures are not counted, and a passkey sign-in resets the count and the escalation like any other. New-device sign-in → Critical notification with Revoke.
- Passkeys (WebAuthn): the server checks the rpID from `DIWAN_RP_ID` and only the origins in `DIWAN_RP_ORIGINS` (none configured → every passkey check fails), always with user verification. Each challenge lasts 5 minutes, works once (a failed check uses it up), and belongs to one purpose (`sign_in`, `unlock`, `register`); unlock and registration challenges also belong to the session that asked for them. Creating a challenge deletes the expired ones. An assertion that carries a user handle must carry the owner's. Unlock keeps the same session and device and counts as a fresh sign-in for step-up; an owner with no passkey gets 409 `no_passkey` and signs in again with the password.
- Revoking a device ends its sessions, closes its event streams with 4401, and deletes its single-device passkeys; synced passkeys stay, because they live on the owner's other devices. It publishes `device.updated` (and `owner.updated` when a passkey went). A device can revoke itself, which signs it out; revoking a revoked device changes nothing. Confirming a new device (“It was me”) sets `confirmedAt` once; a revoked device is left as it is.
- The Assistant never reads or fills auth fields, tokens or secrets.

## 3a. Code host credentials
- Host tokens/app keys encrypted at rest on the server (libsodium sealed boxes, key from server secret).
- Agents never see host tokens: each run gets a **short-lived, repo-scoped push credential** (GitHub App installation token ≤ 1 h; GitLab project access token rotated per run).
- Machine enrollment tokens: single use, 15-minute expiry.

## 3b. Device pairing

1. Desktop (already on the tailnet) shows a pairing QR containing a one-time code.
2. iOS/web scans/enters it → receives a long-lived device token bound to device id.
3. Devices listed in **Settings → Devices** with last seen, revocable instantly.

## 4. Privacy

- Single user; no telemetry leaves your infrastructure.
- Provider data handling follows each provider's terms; Diwan shows which provider saw which task.
- Logs retained 90 days by default; configurable.
